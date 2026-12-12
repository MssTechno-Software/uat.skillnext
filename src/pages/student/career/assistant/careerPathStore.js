// ============================================================================
// EXPLORE CAREERS – SELECTED CAREER (POST /api/chatbot/career-path)
//
// Holds the career a student explores on the Career Roadmap Visualizer (any
// profession, also outside their enrolled courses). Request:
// FieldCareerRequest { message: <career name, 2–200 chars> }; the reply is a
// ChatbotOut, kept with only Canadian (CAD, yearly) wage data like the other
// chatbot replies (canadaOnlyAnswer).
//
// - Replies are cached in memory per career name for the session, so selecting
//   a career again does not call the backend again.
// - Only the latest selection is shown: a newer selection aborts the previous
//   request and late replies are ignored (no race between quick selections).
// - The selected career is also read by the AI Career Assistant drawer to
//   offer questions about it.
// ============================================================================

import { useSyncExternalStore } from "react";
import { CAREER_PATH_MAX_LENGTH, CAREER_PATH_MIN_LENGTH, getCareerPath } from "../../../../api/chatbot.api";
import { canadaOnlyAnswer } from "../canadaMarket";
import { getApiErrorMessage } from "../../../../utils/apiErrorHandler";

const idle = Object.freeze({ career: "", status: "idle", data: null, error: "", errorStatus: null });

let state = idle;
let latest = 0;
let controller = null;
const cache = new Map();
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
  const key = cacheKey(career);

  if (!force && cacheKey(state.career) === key && (state.status === "loading" || state.status === "ready")) return;

  controller?.abort();
  controller = null;
  const request = ++latest;

  if (!force && cache.has(key)) {
    setState({ ...idle, career, status: "ready", data: cache.get(key) });
    return;
  }

  const current = new AbortController();
  controller = current;
  setState({ ...idle, career, status: "loading" });

  try {
    // Only Canadian (CAD) wage data is kept, shown per year; see canadaMarket.js.
    const data = canadaOnlyAnswer(await getCareerPath(career, { signal: current.signal }));
    cache.set(key, data);
    if (request === latest) setState({ ...idle, career, status: "ready", data });
  } catch (failure) {
    if (request !== latest || current.signal.aborted) return;
    setState({
      ...idle,
      career,
      status: "error",
      error: failure?.isEmptyResponse
        ? failure.message
        : getApiErrorMessage(failure, "Career information could not be loaded right now."),
      errorStatus: failure?.response?.status ?? null,
    });
  } finally {
    if (controller === current) controller = null;
  }
}

/** Back to the course-based roadmaps (the cache is kept). */
export function clearExploredCareer() {
  controller?.abort();
  controller = null;
  latest += 1;
  if (state !== idle) setState(idle);
}
