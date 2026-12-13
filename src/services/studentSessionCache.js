// ============================================================================
// STUDENT-SCOPED BROWSER CACHE
//
// Small helper for data that belongs to one signed-in student (career
// analysis, selected career role…).
//
// - Stored in sessionStorage: the same lifetime as the access token
//   (services/authSession.js). Closing the tab ends both, so personal data is
//   never left behind in long-lived storage on a shared computer.
// - Every key includes the student id, and every entry repeats it and is
//   checked on read: one student's entry is never returned for another.
// - Entries carry { version, studentId, savedAt, data }. A different version
//   or a malformed entry is treated as missing and removed.
// - No token or credential is ever written here.
// - endStudentSession() (called by clearAuthSession on logout, session expiry
//   and before every new login) removes every entry and tells in-memory
//   stores to reset, so the next student never sees the previous one's data.
//
// This module deliberately does not import authSession (no import cycle):
// callers pass the student id.
// ============================================================================

const PREFIX = "skillnext.cache.";

const endListeners = new Set();
const invalidateListeners = new Set();

const storage = () => {
  try {
    return typeof window === "undefined" ? null : window.sessionStorage;
  } catch {
    return null;
  }
};

const normalizeId = (studentId) => String(studentId ?? "").trim();

const keyFor = (name, studentId) => `${PREFIX}${name}.${normalizeId(studentId)}`;

/** The stored entry for this student, or null when missing, invalid, another student's or another version. */
export function readStudentCache(name, studentId, version) {
  const id = normalizeId(studentId);
  const store = storage();
  if (!id || !store) return null;

  const key = keyFor(name, id);
  try {
    const raw = store.getItem(key);
    if (!raw) return null;
    const entry = JSON.parse(raw);
    const valid = entry
      && typeof entry === "object"
      && entry.version === version
      && String(entry.studentId) === id
      && Number.isFinite(entry.savedAt)
      && "data" in entry;
    if (!valid) {
      store.removeItem(key);
      return null;
    }
    return entry;
  } catch {
    try {
      store.removeItem(key);
    } catch {
      // Storage unavailable.
    }
    return null;
  }
}

/** Saves data for this student. Storage errors (quota, private mode) only skip caching. */
export function writeStudentCache(name, studentId, version, data, savedAt = Date.now()) {
  const id = normalizeId(studentId);
  const store = storage();
  if (!id || !store) return;

  try {
    store.setItem(keyFor(name, id), JSON.stringify({ version, studentId: id, savedAt, data }));
  } catch {
    // Caching is an optimisation only.
  }
}

export function removeStudentCache(name, studentId) {
  const id = normalizeId(studentId);
  const store = storage();
  if (!id || !store) return;
  try {
    store.removeItem(keyFor(name, id));
  } catch {
    // Storage unavailable.
  }
}

/** Runs `listener` when the student session ends (logout, expiry, new login). Returns an unsubscribe function. */
export function onStudentSessionEnd(listener) {
  endListeners.add(listener);
  return () => endListeners.delete(listener);
}

/**
 * Ends the student's cached data: removes every student cache entry from
 * storage and resets the in-memory stores that registered a listener.
 */
export function endStudentSession() {
  const store = storage();
  if (store) {
    try {
      const keys = [];
      for (let index = 0; index < store.length; index += 1) {
        const key = store.key(index);
        if (key && key.startsWith(PREFIX)) keys.push(key);
      }
      keys.forEach((key) => store.removeItem(key));
    } catch {
      // Storage unavailable.
    }
  }

  endListeners.forEach((listener) => {
    try {
      listener();
    } catch {
      // One store failing to reset must not stop the others.
    }
  });
}

/** Runs `listener` when cached student data may be out of date (see invalidateStudentData). */
export function onStudentDataInvalidated(listener) {
  invalidateListeners.add(listener);
  return () => invalidateListeners.delete(listener);
}

/**
 * Stores wait this long after an invalidation before requesting again, so
 * several changes made close together lead to one request (each new change
 * restarts the wait).
 */
export const INVALIDATION_SETTLE_MS = 400;

function runInvalidateListeners() {
  invalidateListeners.forEach((listener) => {
    try {
      listener();
    } catch {
      // Ignore a failing listener.
    }
  });
}

// Other open tabs of this site are told that student data changed, so they
// drop their own copies and request them again with their own session. The
// message is only this signal: no student id, token or data is sent.
const CHANNEL_NAME = "skillnext.student-data";
const INVALIDATED_MESSAGE = "invalidated";
let channel = null;
try {
  if (typeof window !== "undefined" && typeof BroadcastChannel === "function") {
    channel = new BroadcastChannel(CHANNEL_NAME);
    channel.onmessage = (event) => {
      if (event?.data?.type === INVALIDATED_MESSAGE) runInvalidateListeners();
    };
    channel.unref?.(); // Node test runs only: never keeps the process alive.
  }
} catch {
  channel = null; // Not supported: only this tab is updated.
}

/**
 * Something that changes the student's progress or enrolments happened
 * (module completed / restarted, course joined / left). Stores mark their
 * copies out of date and refresh them (see INVALIDATION_SETTLE_MS); other
 * open tabs are told as well.
 */
export function invalidateStudentData() {
  runInvalidateListeners();
  try {
    channel?.postMessage({ type: INVALIDATED_MESSAGE });
  } catch {
    // The other tabs refresh on their own schedule.
  }
}
