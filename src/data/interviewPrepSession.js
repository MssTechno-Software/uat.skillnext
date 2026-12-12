// Centralised browser session storage for the course-specific interview flow.
// API integration can replace these local persistence helpers without changing page components.
//
// Data is stored per authenticated student: every key ends with the student ID,
// and each record also carries the ID it belongs to. Without a valid signed-in
// student nothing is read or written. Logout removes these entries
// (clearAuthSession → removeInterviewStorage in interviewStorageKeys.js).

import { getUserId } from "../services/authSession";
import {
  INTERVIEW_FEEDBACK_KEY,
  INTERVIEW_SESSION_KEY,
} from "./interviewStorageKeys";

// Same rule the interview APIs use for student IDs.
function currentStudentId() {
  const id = String(getUserId() ?? "").trim();
  return /^\d+$/.test(id) ? id : null;
}

function getStorage() {
  if (typeof window === "undefined") return null;
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

// Data written before per-student storage existed has no owner: remove it.
function removeLegacyEntry(storage, baseKey) {
  try {
    storage.removeItem(baseKey);
  } catch {
    // Ignore storage errors.
  }
}

function readJson(baseKey) {
  const storage = getStorage();
  const studentId = currentStudentId();
  if (!storage || !studentId) return null;

  removeLegacyEntry(storage, baseKey);

  try {
    const value = storage.getItem(`${baseKey}:${studentId}`);
    const parsed = value ? JSON.parse(value) : null;
    if (!parsed || typeof parsed !== "object") return null;
    // Never return a record that belongs to another student.
    return String(parsed.studentId) === studentId ? parsed : null;
  } catch {
    return null;
  }
}

function writeJson(baseKey, value) {
  const storage = getStorage();
  const studentId = currentStudentId();
  if (!storage || !studentId) return;

  removeLegacyEntry(storage, baseKey);

  try {
    const key = `${baseKey}:${studentId}`;
    if (value == null) {
      storage.removeItem(key);
      return;
    }
    storage.setItem(key, JSON.stringify({ ...value, studentId }));
  } catch {
    // The active React route state remains usable if browser storage is unavailable.
  }
}

export function readInterviewSession() {
  return readJson(INTERVIEW_SESSION_KEY);
}

export function saveInterviewSession(session) {
  writeJson(INTERVIEW_SESSION_KEY, session);
}

export function clearInterviewSession() {
  writeJson(INTERVIEW_SESSION_KEY, null);
  writeJson(INTERVIEW_FEEDBACK_KEY, null);
}

export function readInterviewFeedback() {
  return readJson(INTERVIEW_FEEDBACK_KEY);
}

export function saveInterviewFeedback(feedback) {
  writeJson(INTERVIEW_FEEDBACK_KEY, feedback);
}

// Router state stored in browser history outlives logout. Interview pages only
// trust state stamped with the signed-in student's ID.
export function isOwnInterviewState(state) {
  const studentId = currentStudentId();
  return Boolean(
    studentId
    && state
    && typeof state === "object"
    && String(state.studentId) === studentId
  );
}
