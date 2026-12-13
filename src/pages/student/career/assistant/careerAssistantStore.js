// ============================================================================
// CAREER ASSISTANT – CONVERSATION STATE
//
// One conversation for the Career Assistant page (in memory only, so it is kept
// while the student moves around the app but not written to storage, because
// answers may contain personal performance data). The backend endpoint is
// stateless, so each question is sent on its own.
//
// The question is sent exactly as the student wrote it. The backend answers
// from the signed-in student's own data (ChatRequest: { message, fullAnalysis }),
// so the frontend adds no extra context to the message.
// ============================================================================

import { useSyncExternalStore } from "react";
import { askChatbot, CHATBOT_MESSAGE_MAX_LENGTH } from "../../../../api/chatbot.api";
import { canadaOnlyAnswer } from "../canadaMarket";
import { getApiErrorMessage } from "../../../../utils/apiErrorHandler";
import { onStudentSessionEnd } from "../../../../services/studentSessionCache";

let state = {
  pending: false,
  draft: "",
  messages: [],
};

const listeners = new Set();

function setState(patch) {
  state = { ...state, ...(typeof patch === "function" ? patch(state) : patch) };
  listeners.forEach((listener) => listener());
}

function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const getSnapshot = () => state;

export function useCareerAssistant() {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

const newId = () => `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

export function setAssistantDraft(draft) {
  setState({ draft });
}

/** Adds recognised speech to the question box (the student reviews it before sending). */
export function appendAssistantDraft(text, maxLength = CHATBOT_MESSAGE_MAX_LENGTH) {
  const addition = String(text || "").trim();
  if (!addition) return;
  setState((current) => {
    const base = current.draft.trimEnd();
    return { draft: (base ? `${base} ${addition}` : addition).slice(0, maxLength) };
  });
}

export function clearConversation() {
  if (state.pending) return;
  setState({ messages: [] });
}

// Bumped when the student session ends; replies of an earlier session are dropped.
let sessionGeneration = 0;

// Logout, session expiry or a new login: the conversation belongs to the
// previous student and is removed.
onStudentSessionEnd(() => {
  sessionGeneration += 1;
  setState({ pending: false, draft: "", messages: [] });
});

async function request(question, replaceId = null) {
  const requestGeneration = sessionGeneration;
  setState((current) => ({
    pending: true,
    messages: replaceId
      ? current.messages.filter((message) => message.id !== replaceId)
      : current.messages,
  }));

  try {
    // Only Canadian (CAD) wage data is kept; see canadaMarket.js.
    const data = canadaOnlyAnswer(await askChatbot({ message: question, fullAnalysis: false }));
    if (requestGeneration !== sessionGeneration) return;
    setState((current) => ({
      pending: false,
      messages: [...current.messages, { id: newId(), role: "assistant", data }],
    }));
  } catch (error) {
    if (requestGeneration !== sessionGeneration) return;
    const text = error?.isEmptyResponse
      ? error.message
      : getApiErrorMessage(error, "The assistant could not answer right now.");

    setState((current) => ({
      pending: false,
      messages: [
        ...current.messages,
        {
          id: newId(),
          role: "error",
          text,
          status: error?.response?.status ?? null,
          retry: { question },
        },
      ],
    }));
  }
}

/**
 * Sends a question. Returns a validation message when the question is empty
 * or a request is already running (duplicate submission guard).
 */
export function sendCareerQuestion(question) {
  const trimmed = String(question || "").trim().slice(0, CHATBOT_MESSAGE_MAX_LENGTH);

  if (state.pending) return "Please wait for the current answer.";
  if (!trimmed) return "Please type a question.";

  setState((current) => ({
    draft: "",
    messages: [...current.messages, { id: newId(), role: "user", text: trimmed }],
  }));

  void request(trimmed);
  return "";
}

export function retryCareerQuestion(messageId) {
  const failed = state.messages.find((message) => message.id === messageId);
  if (!failed?.retry || state.pending) return;
  void request(failed.retry.question, messageId);
}
