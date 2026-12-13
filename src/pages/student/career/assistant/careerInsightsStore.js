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
//   no request is sent.
// - Every request hides the copy on screen: the views show their loading
//   skeleton (the same as on the first load) until the reply arrives, then the
//   new data, or the error state with "Try again" if it fails. An error is not
//   kept forever: opening the page again retries.
// - Event-based refresh: a successful change to the data the analysis is built
//   from (invalidateStudentData – course enrolled / left, module completed /
//   restarted, assessment submitted, academic profile details changed, also
//   when made in another open tab) drops the copy at once and cancels a
//   request already running. A career view that is open (Career Roadmap, Skill
//   Gap, the assistant's insights – see watchCareerAnalysis) shows its loading
//   skeleton immediately and requests it again after INVALIDATION_SETTLE_MS,
//   so several changes made close together cause one request; otherwise the
//   next view that opens does.
// - A full browser reload starts with an empty memory: nothing saved is shown,
//   the existing loading state appears, and data is shown only after a
//   successful backend reply. Nothing of the analysis is written to browser
//   storage.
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

// status: idle | loading (skeleton, nothing shown) | ready (data shown) | error (nothing shown)
const idle = Object.freeze({ status: "idle", data: null, error: "", errorStatus: null, savedAt: 0 });
const loading = Object.freeze({ ...idle, status: "loading" });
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
// request is cancelled and the copy is dropped at once. An open career view
// shows its loading skeleton now and asks again once no further change came
// for INVALIDATION_SETTLE_MS; otherwise the next one to open does. The Roadmap
// and Skill Gap read this one reply, so both are refreshed together.
onStudentDataInvalidated(() => {
  stopRequest();
  const next = viewers > 0 ? loading : idle;
  if (state.analysis !== next) setState({ analysis: next });

  clearTimeout(refetchTimer);
  refetchTimer = setTimeout(() => {
    refetchTimer = null;
    if (viewers > 0) void loadCareerAnalysis();
    else if (!running && state.analysis === loading) setState({ analysis: idle });
  }, INVALIDATION_SETTLE_MS);
});

async function load(student) {
  const requestGeneration = generation;
  const current = new AbortController();
  controller = current;

  // The copy on screen (if any) is hidden: the loading skeleton until the reply.
  setState({ analysis: loading });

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

    // The existing error state (with "Try again" except for 401).
    setState({ analysis: { ...idle, status: "error", error, errorStatus } });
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
 * - Copy fetched earlier in this page load (in-app navigation): shown at once
 *   while younger than FRESH_FOR_MS; otherwise requested again.
 * - Nothing in memory (first visit, or after a browser reload): loading state,
 *   then the backend reply.
 * - force (Try again): always requested again.
 * - Every request shows the loading state until its reply (see load).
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
