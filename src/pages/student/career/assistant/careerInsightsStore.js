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
//
// The analysis is requested ONCE, when the Career Assistant (or a career page
// that shows the same data) first opens, and kept here for the session in
// memory (not in storage: it is personal performance data). Switching tabs,
// filtering by course and opening sections only read this state. It is
// requested again only by an explicit Refresh, and simultaneous calls share
// the request that is already running.
//
// Custom chat questions use careerAssistantStore (fullAnalysis:false) and never
// change this analysis.
// ============================================================================

import { useSyncExternalStore } from "react";
import { askChatbot } from "../../../../api/chatbot.api";
import { canadaOnlyAnswer } from "../canadaMarket";
import { getApiErrorMessage } from "../../../../utils/apiErrorHandler";

export const INSIGHT_TABS = [
  { id: "performance", label: "Performance" },
  { id: "roles", label: "Roles & Pay" },
  { id: "roadmaps", label: "Roadmaps" },
];

/** The full-analysis request (ChatRequest). */
export const FULL_ANALYSIS_REQUEST = Object.freeze({ message: "", fullAnalysis: true });

const idle = { status: "idle", data: null, error: "", errorStatus: null };

let state = {
  tab: "performance",
  course: "all",
  // The single full-analysis reply shared by every tab and career page.
  analysis: idle,
};

const listeners = new Set();
let running = null;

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

async function load() {
  setState({ analysis: { ...idle, status: "loading" } });

  try {
    // Only Canadian (CAD) wage data is kept; see canadaMarket.js.
    const data = canadaOnlyAnswer(await askChatbot(FULL_ANALYSIS_REQUEST));
    setState({ analysis: { ...idle, status: "ready", data } });
  } catch (failure) {
    setState({
      analysis: {
        ...idle,
        status: "error",
        error: failure?.isEmptyResponse
          ? failure.message
          : getApiErrorMessage(failure, "This information could not be loaded right now."),
        errorStatus: failure?.response?.status ?? null,
      },
    });
  }
}

/**
 * Loads the full career analysis once. With force (Refresh / Try again) it is
 * requested again. A request that is already running is never duplicated.
 */
export function loadCareerAnalysis({ force = false } = {}) {
  if (running) return running;
  if (!force && state.analysis.status !== "idle") return Promise.resolve();

  running = load().finally(() => {
    running = null;
  });
  return running;
}
