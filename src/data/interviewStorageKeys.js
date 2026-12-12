// Storage keys for AI Interview Prep data. Kept separate from
// interviewPrepSession.js so authSession.js can clean them up on logout
// without a circular import.

// Every AI Interview Prep sessionStorage key starts with this prefix
// (legacy unscoped keys included).
export const INTERVIEW_STORAGE_PREFIX = "skill-next-topic-interview-";

export const INTERVIEW_SESSION_KEY = `${INTERVIEW_STORAGE_PREFIX}session-v1`;
export const INTERVIEW_FEEDBACK_KEY = `${INTERVIEW_STORAGE_PREFIX}feedback-v1`;

// Removes only AI Interview Prep entries; all other storage is left untouched.
export function removeInterviewStorage(storage) {
  if (!storage) return;
  try {
    const keys = [];
    for (let index = 0; index < storage.length; index += 1) {
      const key = storage.key(index);
      if (key && key.startsWith(INTERVIEW_STORAGE_PREFIX)) keys.push(key);
    }
    keys.forEach((key) => storage.removeItem(key));
  } catch {
    // Storage unavailable: nothing to clear.
  }
}
