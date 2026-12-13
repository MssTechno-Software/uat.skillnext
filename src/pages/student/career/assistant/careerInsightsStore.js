// ============================================================================
// AI CAREER ASSISTANT – SHARED CAREER ANALYSIS (Performance / Roles & Pay / Roadmaps)
//
// Source: the existing chatbot endpoint, POST /api/chatbot/ask (askChatbot),
// with the documented ChatRequest { message: "", fullAnalysis: true }. The
// full-analysis reply (ChatbotOut) carries every section the three tabs need:
//   Performance → performance, enrolledCourses, improvements
//   Roles & Pay → careerRoadmaps / suggestedRoles (with Job Bank CAD wage bands),
//                 skillSuggestions, recommendedCourses
//   Roadmaps    → careerRoadmaps, exploreRoles
// The backend builds this reply from the signed-in student's own enrolments and
// progress, so it is the source of truth; this store only caches it.
//
// Lifecycle (one shared state for the Career Roadmap Visualizer, Skill Gap page
// and the assistant drawer):
// - Only requested when the access token and student id exist (never before
//   authentication is ready) and only for that student.
// - Cached in memory only, for the signed-in student (owner check), so it is
//   reused during in-app navigation: within FRESH_FOR_MS of the backend reply
//   no request is sent; an older copy stays visible while it is refreshed in
//   the background.
// - Event-based refresh: a successful change to the data the analysis is built
//   from (invalidateStudentData – course enrolled / left, module completed /
//   restarted, assessment submitted, academic profile details changed, also
//   when made in another open tab) marks the copy out of date and cancels a
//   request already running. A career view that is open (Career Roadmap, Skill
//   Gap, the assistant's insights – see watchCareerAnalysis) requests it again
//   after INVALIDATION_SETTLE_MS, so several changes made close together cause
//   one request; otherwise the next view that opens does. Meanwhile the copy
//   stays on screen marked `refreshing` (no full skeleton), and it is replaced
//   only by the next successful backend reply.
// - A full browser reload starts with an empty memory: nothing saved is shown,
//   the existing loading state appears, and data is shown only after a
//   successful backend reply. A failed first request shows the error with
//   "Try again" (never older data). Nothing of the analysis is written to
//   browser storage.
// - During in-app navigation a failed background refresh keeps the copy that
//   is on screen, with the error reported next to it ("Showing your last saved
//   roadmap."). An error with nothing to show is not kept forever: opening the
//   page again retries.
// - Simultaneous calls share one request. A request that is no longer wanted
//   (logout, session expiry, another student, out of date) is cancelled, and a
//   reply that still arrives is discarded (generation + owner check).
// - Logout, session expiry and a new login reset everything
//   (onStudentSessionEnd, called from clearAuthSession).
//
// Custom chat questions use careerAssistantStore (fullAnalysis:false) and never
// change this analysis.
// ============================================================================

import { useSyncExternalStore } from "react";
import { askChatbot } from "../../../../api/chatbot.api";
import { canadaOnlyAnswer } from "../canadaMarket";
import { getApiErrorMessage } from "../../../../utils/apiErrorHandler";
import { getAccessToken, getUserId } from "../../../../services/authSession";
import {
  INVALIDATION_SETTLE_MS,
  onStudentDataInvalidated,
  onStudentSessionEnd,
  removeStudentCache,
} from "../../../../services/studentSessionCache";

export const INSIGHT_TABS = [
  { id: "performance", label: "Performance" },
  { id: "roles", label: "Roles & Pay" },
  { id: "roadmaps", label: "Roadmaps" },
];

/** The full-analysis request (ChatRequest). */
export const FULL_ANALYSIS_REQUEST = Object.freeze({ message: "", fullAnalysis: true });

// Entry written to sessionStorage by an earlier version of this store; removed
// so no copy of the analysis is left in browser storage.
const LEGACY_CACHE_NAME = "careerAnalysis";
// An analysis fetched less than this long ago is reused during in-app navigation.
export const FRESH_FOR_MS = 10 * 60 * 1000;

// status: idle | loading (nothing to show yet) | ready (data shown) | error (nothing to show)
// refreshing: a background request is running while `data` stays visible.
// error / errorStatus with status "ready": the last refresh failed; `data` is the last good copy.
const idle = Object.freeze({ status: "idle", data: null, error: "", errorStatus: null, refreshing: false, savedAt: 0 });
const initial = Object.freeze({ tab: "performance", course: "all", analysis: idle });

let state = initial;
const listeners = new Set();

let owner = null; // student id the current analysis belongs to
let generation = 0; // bumped on reset: late replies of an older generation are dropped
let running = null;
let controller = null; // cancels the running request
let refetchTimer = null; // pending request after an invalidation
let viewers = 0; // career views on screen (watchCareerAnalysis)

function setState(patch) {
  state = { ...state, ...(typeof patch === "function" ? patch(state) : patch) };
  listeners.forEach((listener) => listener());
}

const subscribe = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export function useCareerInsights() {
  return useSyncExternalStore(subscribe, () => state, () => state);
}

export function setInsightTab(tab) {
  if (INSIGHT_TABS.some((item) => item.id === tab) && tab !== state.tab) setState({ tab });
}

export function setInsightCourse(course) {
  setState({ course: course == null ? "all" : course });
}

/** The signed-in student, or null while authentication is not ready. */
function currentStudent() {
  const id = String(getUserId() ?? "").trim();
  return getAccessToken() && id ? id : null;
}

const isAnalysis = (data) => Boolean(data) && typeof data === "object" && !Array.isArray(data);

/** Cancels the running request; a reply that still arrives is dropped. */
function stopRequest() {
  generation += 1;
  running = null;
  controller?.abort();
  controller = null;
}

/** Forget everything (logout, session expiry, new login, another student). */
function reset() {
  stopRequest();
  clearTimeout(refetchTimer);
  refetchTimer = null;
  owner = null;
  if (state !== initial) setState(initial);
}

onStudentSessionEnd(reset);

// Data the analysis is built from changed (see the header). The copy is out of
// date, and so is a reply already on its way (it may predate the change): that
// request is cancelled. A copy on screen stays visible, marked `refreshing`
// and no longer fresh; nothing else is shown until a new reply arrives. An
// open career view asks again once no further change came for
// INVALIDATION_SETTLE_MS; otherwise the next one to open does. The Roadmap and
// Skill Gap read this one reply, so both are refreshed together.
onStudentDataInvalidated(() => {
  stopRequest();
  const { analysis } = state;
  if (analysis.status === "ready" && isAnalysis(analysis.data)) {
    setState({ analysis: { ...analysis, savedAt: 0, refreshing: viewers > 0, error: "", errorStatus: null } });
  } else if (analysis !== idle) {
    setState({ analysis: idle });
  }

  clearTimeout(refetchTimer);
  refetchTimer = setTimeout(() => {
    refetchTimer = null;
    if (viewers > 0) void loadCareerAnalysis();
    else if (!running && state.analysis.refreshing) setState({ analysis: { ...state.analysis, refreshing: false } });
  }, INVALIDATION_SETTLE_MS);
});

async function load(student) {
  const requestGeneration = generation;
  const previous = state.analysis;
  const hasData = previous.status === "ready" && isAnalysis(previous.data);
  const current = new AbortController();
  controller = current;

  // With something on screen, refresh in the background and keep it visible.
  setState({
    analysis: hasData
      ? { ...previous, refreshing: true }
      : { ...idle, status: "loading" },
  });

  const superseded = () => requestGeneration !== generation || currentStudent() !== student;

  try {
    // Only Canadian (CAD) wage data is kept; see canadaMarket.js.
    const data = canadaOnlyAnswer(await askChatbot(FULL_ANALYSIS_REQUEST, { signal: current.signal }));
    if (superseded()) return; // logged out / another student / out of date meanwhile

    const savedAt = Date.now();
    setState({ analysis: { ...idle, status: "ready", data, savedAt } });
  } catch (failure) {
    if (superseded()) return;

    const errorStatus = failure?.response?.status ?? null;
    const error = failure?.isEmptyResponse
      ? failure.message
      : getApiErrorMessage(failure, "This information could not be loaded right now.");

    // 401 / 403: the account may no longer see this data; do not keep showing it.
    if (errorStatus === 401 || errorStatus === 403) {
      setState({ analysis: { ...idle, status: "error", error, errorStatus } });
      return;
    }

    // Temporary failure (network, timeout, 5xx, empty reply): keep a usable copy.
    setState({
      analysis: hasData
        ? { ...state.analysis, status: "ready", refreshing: false, error, errorStatus }
        : { ...idle, status: "error", error, errorStatus },
    });
  } finally {
    if (controller === current) controller = null;
  }
}

/**
 * For a career view while it is on screen: loads the analysis now and keeps it
 * current after data changes (see onStudentDataInvalidated). Returns the
 * cleanup for useEffect: useEffect(() => watchCareerAnalysis(), []).
 */
export function watchCareerAnalysis() {
  viewers += 1;
  void loadCareerAnalysis();
  return () => {
    viewers = Math.max(0, viewers - 1);
  };
}

/**
 * Shows the career analysis for the signed-in student.
 * - Copy fetched earlier in this page load (in-app navigation): shown at once;
 *   refreshed in the background when older than FRESH_FOR_MS.
 * - Nothing in memory (first visit, or after a browser reload): loading state,
 *   then the backend reply.
 * - force (Refresh / Try again): always requested again; the copy stays visible.
 * - Nothing happens while authentication is not ready, and a request that is
 *   already running is never duplicated.
 */
export function loadCareerAnalysis({ force = false } = {}) {
  const student = currentStudent();
  if (!student) return Promise.resolve();

  // Another student's (or no) data in memory: start clean. Nothing is restored
  // from browser storage, so a reload always waits for the backend.
  if (owner !== student) {
    reset();
    owner = student;
    removeStudentCache(LEGACY_CACHE_NAME, student);
  }

  if (running) return running;

  // Fresh = fetched from the backend during this page load, not marked out of
  // date, and younger than FRESH_FOR_MS.
  const { status, savedAt } = state.analysis;
  const fresh = status === "ready" && savedAt > 0 && Date.now() - savedAt < FRESH_FOR_MS;
  if (!force && fresh) return Promise.resolve();

  const request = load(student).finally(() => {
    if (running === request) running = null;
  });
  running = request;
  return request;
}
