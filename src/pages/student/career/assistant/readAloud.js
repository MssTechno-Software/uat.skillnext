// Read-aloud for AI Career Assistant answers (browser Web Speech API,
// window.speechSynthesis; no extra packages).
//
// One shared state for the whole assistant, so only one answer speaks at a
// time: starting another answer, or pressing Stop, cancels the current one.
// Long answers are spoken in short sentence groups, because some browsers
// (Chrome) stop a single long utterance after about 15 seconds.

import { useSyncExternalStore } from "react";
import { answerToSpeech } from "./answerFormat";

export const canSpeak = () =>
  typeof window !== "undefined" && "speechSynthesis" in window && "SpeechSynthesisUtterance" in window;

const MAX_CHUNK = 220;

let speakingId = null;
// Each start or stop opens a new session; events from an older session are ignored.
let session = 0;
const listeners = new Set();

function setSpeakingId(id) {
  if (speakingId === id) return;
  speakingId = id;
  listeners.forEach((listener) => listener());
}

const subscribe = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** The id of the answer being read aloud, or null. */
export const useSpeakingId = () => useSyncExternalStore(subscribe, () => speakingId, () => null);

/** Plain answer text split into short pieces at sentence (then comma / word) boundaries. */
export function speechChunks(text) {
  const plain = answerToSpeech(text);
  if (!plain) return [];
  // Only punctuation followed by a space ends a sentence, so "70.91" stays whole.
  const sentences = plain.split(/(?<=[.!?;:])\s+/);
  const chunks = [];
  let current = "";
  const push = (piece) => {
    const next = current ? `${current} ${piece}` : piece;
    if (next.length <= MAX_CHUNK) {
      current = next;
      return;
    }
    if (current) chunks.push(current);
    current = piece;
  };
  for (const raw of sentences) {
    const sentence = raw.trim();
    if (!sentence) continue;
    if (sentence.length <= MAX_CHUNK) {
      push(sentence);
      continue;
    }
    // A very long sentence: break at commas, then at word boundaries.
    for (const part of sentence.split(/(?<=,)\s+/)) {
      if (part.length <= MAX_CHUNK) push(part);
      else part.match(new RegExp(`.{1,${MAX_CHUNK}}(\\s|$)`, "g"))?.forEach((words) => words.trim() && push(words.trim()));
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

/** Stops any answer being read aloud. */
export function stopSpeaking() {
  session += 1;
  if (canSpeak()) window.speechSynthesis.cancel();
  setSpeakingId(null);
}

/** Stops only when the given answer is the one being read. */
export function stopSpeakingIf(id) {
  if (speakingId === id) stopSpeaking();
}

/**
 * Reads one answer aloud, stopping any other first. Returns false when the
 * browser has no speech synthesis or the text is empty.
 */
export function speakAnswer(id, text, lang) {
  if (!canSpeak()) return false;
  const chunks = speechChunks(text);
  if (!chunks.length) return false;

  stopSpeaking();
  const mine = session;
  const synth = window.speechSynthesis;
  const finish = () => {
    if (session !== mine) return;
    session += 1;
    setSpeakingId(null);
  };

  chunks.forEach((chunk, index) => {
    const utterance = new window.SpeechSynthesisUtterance(chunk);
    if (lang) utterance.lang = lang;
    if (index === chunks.length - 1) utterance.onend = finish;
    // "interrupted" / "canceled" come from our own stop and belong to an old session.
    utterance.onerror = () => {
      if (session !== mine) return;
      synth.cancel();
      finish();
    };
    synth.speak(utterance);
  });
  // Some browsers keep the queue paused after an earlier cancel.
  if (synth.paused) synth.resume();
  setSpeakingId(id);
  return true;
}

/** Play / stop for one answer. */
export function toggleSpeaking(id, text, lang) {
  if (speakingId === id) stopSpeaking();
  else speakAnswer(id, text, lang);
}
