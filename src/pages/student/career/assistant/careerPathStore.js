// ============================================================================
// EXPLORE CAREERS – SELECTED CAREER (POST /api/chatbot/career-path)
//
// Holds the career a student explores on the Career Roadmap Visualizer (any
// profession, also outside their enrolled courses). Request:
// FieldCareerRequest { message: <career name, 2–200 chars> }; the reply is a
// ChatbotOut, kept with only Canadian (CAD, yearly) wage data like the other
// chatbot replies (canadaOnlyAnswer).
//
// - Replies are cached in memory per career name for the signed-in student
//   (owner check) during this page load, so selecting a career again during
//   in-app navigation does not call the backend again. An entry is kept for
//   CACHE_TTL_MS and at most CACHE_MAX_ENTRIES are kept (the least recently
//   used goes first). Nothing is written to browser storage: after a full
//   browser reload the career is requested again and shown only when the
//   backend replies (loading state meanwhile).
// - After a student data change (invalidateStudentData) the career on screen
//   stays visible, marked `refreshing`, until its new reply arrives.
// - Only the latest selection is shown: a newer selection aborts the previous
//   request and late replies are ignored (no race between quick selections).
// - The selected career is also read by the AI Career Assistant drawer to
//   offer questions about it.
// ============================================================================

import { useSyncExternalStore } from "react";
import { CAREER_PATH_MAX_LENGTH, CAREER_PATH_MIN_LENGTH, getCareerPath } from "../../../../api/chatbot.api";
import { canadaOnlyAnswer } from "../canadaMarket";
import { getApiErrorMessage } from "../../../../utils/apiErrorHandler";
import { getAccessToken, getUserId } from "../../../../services/authSession";
import {
  INVALIDATION_SETTLE_MS,
  onStudentDataInvalidated,
  onStudentSessionEnd,
} from "../../../../services/studentSessionCache";

// refreshing: the career on screen is being requested again while it stays visible.
const idle = Object.freeze({ career: "", status: "idle", data: null, error: "", errorStatus: null, refreshing: false });

// A cached career is reused for this long, and this many are kept.
const CACHE_TTL_MS = 10 * 60 * 1000;
const CACHE_MAX_ENTRIES = 20;

let state = idle;
let latest = 0;
let controller = null;
const cache = new Map(); // key → { data, savedAt }, for cacheOwner only, oldest use first
let cacheOwner = null; // student id the cache belongs to
// Bumped when the session ends or the student's data changes: replies of
// requests started before that are never cached.
let sessionGeneration = 0;
let refetchTimer = null; // pending request after an invalidation
const listeners = new Set();

function setState(next) {
  state = next;
  listeners.forEach((listener) => listener());
}

const subscribe = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export function useCareerPath() {
  return useSyncExternalStore(subscribe, () => state, () => state);
}

const cacheKey = (career) => career.toLowerCase().replace(/\s+/g, " ");

/** The signed-in student, or null while authentication is not ready. */
function currentStudent() {
  const id = String(getUserId() ?? "").trim();
  return getAccessToken() && id ? id : null;
}

/** The cached reply, or null when missing or older than CACHE_TTL_MS (then removed). */
function cacheGet(key) {
  const entry = cache.get(key);
  if (!entry) return null;
  cache.delete(key);
  if (Date.now() - entry.savedAt >= CACHE_TTL_MS) return null;
  cache.set(key, entry); // most recently used last
  return entry.data;
}

/** Caches a reply; past CACHE_MAX_ENTRIES the least recently used are removed. */
function cachePut(key, data) {
  cache.delete(key);
  cache.set(key, { data, savedAt: Date.now() });
  while (cache.size > CACHE_MAX_ENTRIES) cache.delete(cache.keys().next().value);
}

/** Makes the in-memory cache belong to this student (another student's replies are dropped). */
function adoptStudentCache(student) {
  if (cacheOwner === student) return;
  cache.clear();
  cacheOwner = student;
}

/** The career name as sent to the API (trimmed, single spaces, at most 200 characters). */
export const normalizeCareer = (value) => String(value || "").trim().replace(/\s+/g, " ").slice(0, CAREER_PATH_MAX_LENGTH);

/** "" when the name can be explored, otherwise the validation message. */
export function careerValidation(value) {
  return normalizeCareer(value).length < CAREER_PATH_MIN_LENGTH ? "Type at least 2 characters." : "";
}

/**
 * Shows the career's information, from the cache or POST /api/chatbot/career-path.
 * With force (Try again / Refresh) it is requested again.
 */
export async function exploreCareer(value, { force = false } = {}) {
  const career = normalizeCareer(value);
  if (careerValidation(career)) return;
  const student = currentStudent();
  if (!student) return; // authentication not ready: nothing is requested or shown
  adoptStudentCache(student);
  const key = cacheKey(career);

  if (!force && cacheKey(state.career) === key && (state.status === "loading" || state.status === "ready")) return;

  controller?.abort();
  controller = null;
  const request = ++latest;
  const generation = sessionGeneration;

  const cached = force ? null : cacheGet(key);
  if (cached) {
    setState({ ...idle, career, status: "ready", data: cached });
    return;
  }

  const current = new AbortController();
  controller = current;
  // Requesting the career already on screen again keeps it visible.
  const shown = cacheKey(state.career) === key && state.status === "ready" && state.data ? state : null;
  setState(shown ? { ...shown, refreshing: true, error: "", errorStatus: null } : { ...idle, career, status: "loading" });

  try {
    // Only Canadian (CAD) wage data is kept, shown per year; see canadaMarket.js.
    const data = canadaOnlyAnswer(await getCareerPath(career, { signal: current.signal }));
    // Session ended or the student's data changed meanwhile: the reply is out of date.
    if (generation !== sessionGeneration || currentStudent() !== student) return;
    cachePut(key, data);
    if (request === latest) setState({ ...idle, career, status: "ready", data });
  } catch (failure) {
    if (request !== latest || current.signal.aborted) return;
    const error = failure?.isEmptyResponse
      ? failure.message
      : getApiErrorMessage(failure, "Career information could not be loaded right now.");
    const errorStatus = failure?.response?.status ?? null;
    // A temporary failure while refreshing keeps the career on screen with the error.
    if (shown && errorStatus !== 401 && errorStatus !== 403) {
      setState({ ...shown, refreshing: false, error, errorStatus });
    } else {
      setState({ ...idle, career, status: "error", error, errorStatus });
    }
  } finally {
    if (controller === current) controller = null;
  }
}

// Logout, session expiry or a new login: explored careers belong to the
// previous student. Abort the running request (bumping `latest` also drops a
// late reply) and empty the cache.
onStudentSessionEnd(() => {
  controller?.abort();
  controller = null;
  latest += 1;
  sessionGeneration += 1;
  clearTimeout(refetchTimer);
  refetchTimer = null;
  cache.clear();
  cacheOwner = null;
  if (state !== idle) setState(idle);
});

// The student's enrolments / progress changed (invalidateStudentData): an
// explored career's roles can show progress and the student's courses, so
// cached replies are dropped, and a reply on its way is not cached. A career
// on screen (Career Roadmap ?career=) stays visible, marked `refreshing`, and
// is requested again once no further change came for INVALIDATION_SETTLE_MS;
// others when next selected.
onStudentDataInvalidated(() => {
  sessionGeneration += 1;
  controller?.abort();
  controller = null;
  cache.clear();
  if (state.career && state.status === "ready") setState({ ...state, refreshing: true, error: "", errorStatus: null });

  clearTimeout(refetchTimer);
  refetchTimer = setTimeout(() => {
    refetchTimer = null;
    if (state.career && (state.status === "ready" || state.status === "loading")) {
      void exploreCareer(state.career, { force: true });
    }
  }, INVALIDATION_SETTLE_MS);
});

/** Back to the course-based roadmaps (the cache is kept). */
export function clearExploredCareer() {
  clearTimeout(refetchTimer);
  refetchTimer = null;
  controller?.abort();
  controller = null;
  latest += 1;
  if (state !== idle) setState(idle);
}
