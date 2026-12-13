import API from "./axiosInstance";
import { getTranslationSession, translateDisplayTexts } from "../services/apiContentTranslation";
import { chatbotDisplayTexts } from "../services/chatbotDisplayText";

// Maximum message length accepted by POST /api/chatbot/ask (ChatRequest.message).
export const CHATBOT_MESSAGE_MAX_LENGTH = 1000;

// AI answers can take longer than the client's default 30 s timeout.
const CHATBOT_TIMEOUT_MS = 60000;

/**
 * Ask the Skill Next career chatbot.
 * Request:  { message: string (<= 1000 chars), fullAnalysis: boolean }
 * Response: ApiResponse<ChatbotOut> – returns the `data` object
 *           ({ answer, intents, generatedBy, careerRoadmaps?, suggestedRoles?, ... }).
 * Authentication is attached by the shared axios instance.
 */
export const askChatbot = async ({ message, fullAnalysis = false }, { signal } = {}) => {
  const translationSession = getTranslationSession();
  const response = await API.post(
    "/api/chatbot/ask",
    {
      message: String(message || "").slice(0, CHATBOT_MESSAGE_MAX_LENGTH),
      fullAnalysis: Boolean(fullAnalysis),
    },
    {
      requiresAuth: true,
      timeout: CHATBOT_TIMEOUT_MS,
      signal,
    }
  );

  const body = response.data;

  if (body?.success === false || !body?.data || typeof body.data.answer !== "string") {
    const error = new Error(body?.message || "The assistant could not answer right now.");
    error.isEmptyResponse = true;
    throw error;
  }

  // Cancelled while the reply was arriving: nobody will show it.
  if (signal?.aborted) {
    throw Object.assign(new Error("canceled"), { name: "CanceledError", code: "ERR_CANCELED" });
  }

  await translateReply(body.data, translationSession);

  return body.data;
};

/**
 * Prepares the reply's user-facing text in the selected language before it is
 * shown (the reply itself is returned unchanged; the UI renders it with tx()).
 * A translation failure keeps the original text and never fails the answer.
 * Skipped when the session ended while the request ran (the reply belongs to
 * the previous student and must not enter the translation cache).
 */
async function translateReply(data, translationSession) {
  if (getTranslationSession() !== translationSession) return;
  await translateDisplayTexts(chatbotDisplayTexts(data));
}

// Length limits of POST /api/chatbot/career-path (FieldCareerRequest.message).
export const CAREER_PATH_MIN_LENGTH = 2;
export const CAREER_PATH_MAX_LENGTH = 200;

/**
 * Career paths for any profession or field the student types.
 * Request:  FieldCareerRequest { message: string (2–200 chars) }
 * Response: ApiResponse<ChatbotOut> – returns the `data` object (same shape as
 *           askChatbot: { answer, intents, generatedBy, careerRoadmaps?, ... }).
 * Authentication is attached by the shared axios instance.
 */
export const getCareerPath = async (career, { signal } = {}) => {
  const translationSession = getTranslationSession();
  const response = await API.post(
    "/api/chatbot/career-path",
    { message: String(career || "").trim().slice(0, CAREER_PATH_MAX_LENGTH) },
    {
      requiresAuth: true,
      timeout: CHATBOT_TIMEOUT_MS,
      signal,
    }
  );

  const body = response.data;

  if (body?.success === false || !body?.data || typeof body.data.answer !== "string") {
    const error = new Error(body?.message || "Career information could not be loaded right now.");
    error.isEmptyResponse = true;
    throw error;
  }

  await translateReply(body.data, translationSession);

  return body.data;
};
