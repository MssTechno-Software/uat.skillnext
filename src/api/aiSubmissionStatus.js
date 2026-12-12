// Shared handling for AI-evaluated answer submissions (Self Introduction and
// AI Theory). The submit-answer endpoints run the AI evaluation inside the
// request, so they get a longer timeout than the app-wide 30 s default.
//
// When such a request times out, the backend may still have saved the answer
// and counted it against the daily limit. There is no backend endpoint to look
// up one submission, so the only existing signal is the student's daily-limit
// endpoint: if `submitted_today` grew past the count taken before the request,
// the answer was saved. Submissions are never retried automatically.

// Per-request timeout for the AI submit-answer calls only.
export const AI_EVALUATION_TIMEOUT_MS = 120000;

// After an unconfirmed timeout, another submission is refused for this long
// unless the daily-limit check confirms the earlier answer was saved.
export const SUBMISSION_VERIFY_WINDOW_MS = 60000;

export const SUBMISSION_MESSAGES = Object.freeze({
  unconfirmed:
    "We couldn't confirm whether your answer was saved because the evaluation took too long. Please don't submit again yet. We will check its status before another submission is allowed.",
  processing:
    "Your previous answer may still be processing. Please wait a moment, then try again.",
  savedWithoutEvaluation:
    "Your answer was saved, but its evaluation could not be loaded in time.",
});

// A timeout (or a gateway timeout) leaves the backend outcome unknown.
// Any other error is a definite failure and is handled as before.
export function isSubmissionOutcomeUnknown(error) {
  if (!error) return false;
  if (error.code === "ECONNABORTED" || error.code === "ETIMEDOUT") return true;
  return error.response?.status === 504;
}

// Record of a submission whose outcome is unknown.
export function createPendingSubmission(questionId, baselineCount) {
  const count = Number(baselineCount);
  return {
    questionId: String(questionId),
    baselineCount: baselineCount === null || baselineCount === undefined || !Number.isFinite(count)
      ? null
      : count,
    at: Date.now(),
  };
}

/**
 * Checks an unknown submission through the existing daily-limit endpoint.
 * `fetchLatest` returns `{ count, value }`: today's submission count and the
 * page's own daily-limit object.
 *
 * Returns { status, value }:
 *   "saved"      – the count grew: the answer was saved; do not resubmit.
 *   "processing" – not confirmed yet and still inside the wait window.
 *   "not-saved"  – not confirmed after the wait window; a new submission is allowed.
 */
export async function checkPendingSubmission(pending, fetchLatest) {
  // A failed check never confirms anything.
  const latest = await Promise.resolve()
    .then(fetchLatest)
    .catch(() => null);

  const count = Number(latest?.count);
  if (
    pending.baselineCount !== null
    && latest?.count !== null
    && latest?.count !== undefined
    && Number.isFinite(count)
    && count > pending.baselineCount
  ) {
    return { status: "saved", value: latest.value ?? null };
  }

  if (Date.now() - pending.at < SUBMISSION_VERIFY_WINDOW_MS) {
    return { status: "processing", value: latest?.value ?? null };
  }

  return { status: "not-saved", value: latest?.value ?? null };
}
