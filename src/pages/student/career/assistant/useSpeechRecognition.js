// Voice input for the Career Assistant using the browser Web Speech API
// (SpeechRecognition / webkitSpeechRecognition). No third-party library and no
// audio is sent to Skill Next: the browser turns speech into text, and only the
// text is placed in the question box for the student to review and send.
//
// Continuous listening: recording is controlled by the student. Recognition runs
// with continuous = true, but browsers still end a session after silence or a
// time limit. While the student has not pressed Stop, a session that ends is
// started again (with a short delay and a guard against rapid restart loops).
// It is never restarted after Stop, on unmount, after a permission or other
// fatal error, or when the browser has no speech recognition.

import { useEffect, useState } from "react";

const getRecognition = () =>
  typeof window === "undefined" ? null : window.SpeechRecognition || window.webkitSpeechRecognition || null;

const isSupported = () =>
  Boolean(getRecognition()) && typeof window !== "undefined" && window.isSecureContext !== false;

// Application language -> speech recognition language (BCP 47).
const SPEECH_LANGUAGES = { en: "en-CA", fr: "fr-CA" };

export function speechLanguageFor(language) {
  const base = String(language || "en").toLowerCase().split("-")[0];
  return SPEECH_LANGUAGES[base] || "en-CA";
}

// Browser error codes -> one message per state the student needs to act on.
const ERROR_MESSAGES = {
  "not-allowed": "Microphone permission was denied. Allow microphone access in your browser to use voice input.",
  "service-not-allowed": "Microphone permission was denied. Allow microphone access in your browser to use voice input.",
  "audio-capture": "No microphone was found. Check that a microphone is connected.",
  network: "Voice recognition is unavailable right now. Please type your question.",
  "language-not-supported": "Voice input is not available for this language in your browser. Please type your question.",
  unsupported: "Voice input is not supported in this browser. You can still type your question.",
  failed: "Voice input stopped unexpectedly. Please try again.",
};

// These only end the current session; recording continues if the student has not stopped.
const RECOVERABLE_ERRORS = new Set(["no-speech", "aborted"]);

const RESTART_DELAY_MS = 250;
// A session that ends this fast without hearing anything counts as a failed start.
const QUICK_END_MS = 1500;
const MAX_QUICK_ENDS = 4;
// If the browser never reports the end of a session after Stop, finish anyway.
const STOP_TIMEOUT_MS = 2500;

/**
 * One controller per component instance. It owns the recognition object and
 * the "student wants to record" flag outside React state, so browser events
 * never read stale values; React only receives status / error / interim text.
 */
function createVoiceController(ui, initialLang) {
  let recognition = null;
  let wanted = false;
  let active = true;
  let restartTimer = null;
  let stopTimer = null;
  let quickEnds = 0;
  let heard = false;
  let lang = initialLang;
  let onFinal = null;

  const clearTimers = () => {
    clearTimeout(restartTimer);
    clearTimeout(stopTimer);
    restartTimer = null;
    stopTimer = null;
  };

  const finish = (status, message = "") => {
    wanted = false;
    clearTimers();
    ui.setInterim("");
    ui.setError(message);
    ui.setStatus(status);
  };

  const scheduleRestart = (delay = RESTART_DELAY_MS) => {
    clearTimeout(restartTimer);
    restartTimer = setTimeout(spawn, delay);
  };

  function spawn() {
    restartTimer = null;
    // Never two recognition instances at once.
    if (!wanted || !active || recognition) return;

    const Recognition = getRecognition();
    if (!Recognition) {
      finish("error", ERROR_MESSAGES.unsupported);
      return;
    }

    const rec = new Recognition();
    rec.lang = lang;
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 1;

    const startedAt = Date.now();
    let gotResult = false;
    let fatal = "";

    rec.onstart = () => {
      if (recognition === rec && wanted) ui.setStatus("listening");
    };

    rec.onresult = (event) => {
      if (recognition !== rec) return;
      gotResult = true;
      quickEnds = 0;
      let partial = "";
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const result = event.results[i];
        const text = result[0]?.transcript || "";
        if (result.isFinal) {
          const finalText = text.trim();
          if (finalText) {
            heard = true;
            onFinal?.(finalText);
          }
        } else {
          partial += text;
        }
      }
      ui.setInterim(partial.trim());
    };

    rec.onerror = (event) => {
      if (recognition !== rec || RECOVERABLE_ERRORS.has(event.error)) return;
      fatal = event.error || "failed";
    };

    rec.onend = () => {
      if (recognition !== rec) return;
      recognition = null;
      ui.setInterim("");
      if (!active) return;

      if (fatal) {
        finish("error", ERROR_MESSAGES[fatal] || ERROR_MESSAGES.failed);
        return;
      }

      if (wanted) {
        // The browser ended the session (silence or time limit): keep recording.
        quickEnds = !gotResult && Date.now() - startedAt < QUICK_END_MS ? quickEnds + 1 : 0;
        if (quickEnds >= MAX_QUICK_ENDS) finish("error", ERROR_MESSAGES.failed);
        else scheduleRestart();
        return;
      }

      clearTimers();
      ui.setStatus(heard ? "done" : "idle");
    };

    recognition = rec;
    try {
      rec.start();
    } catch {
      // start() can throw if the browser is still closing the previous session.
      recognition = null;
      quickEnds += 1;
      if (quickEnds >= MAX_QUICK_ENDS) finish("error", ERROR_MESSAGES.failed);
      else scheduleRestart(RESTART_DELAY_MS * 2);
    }
  }

  return {
    attach() {
      active = true;
    },

    /** Unmount: stop everything and never restart. */
    dispose() {
      active = false;
      wanted = false;
      clearTimers();
      const rec = recognition;
      recognition = null;
      rec?.abort();
    },

    setOnFinal(callback) {
      onFinal = callback;
    },

    /** A new language applies to the next session; an open session is restarted with it. */
    setLang(next) {
      if (next === lang) return;
      lang = next;
      if (wanted && recognition) recognition.abort();
    },

    start() {
      if (!isSupported()) {
        ui.setStatus("error");
        ui.setError(ERROR_MESSAGES.unsupported);
        return;
      }
      if (wanted) return;
      wanted = true;
      heard = false;
      quickEnds = 0;
      clearTimers();
      ui.setError("");
      ui.setInterim("");
      ui.setStatus("starting");
      spawn();
    },

    /** Stop pressed: recognition finishes the last phrase, and all recognised text is kept. */
    stop() {
      if (!wanted) return;
      wanted = false;
      clearTimeout(restartTimer);
      restartTimer = null;

      const rec = recognition;
      if (!rec) {
        ui.setInterim("");
        ui.setStatus(heard ? "done" : "idle");
        return;
      }

      ui.setStatus("stopping");
      rec.stop();
      stopTimer = setTimeout(() => {
        if (recognition !== rec) return;
        recognition = null;
        rec.abort();
        ui.setInterim("");
        ui.setStatus(heard ? "done" : "idle");
      }, STOP_TIMEOUT_MS);
    },

    /** Sending while recording: end now without adding unfinished speech to the next draft. */
    cancel() {
      wanted = false;
      clearTimers();
      const rec = recognition;
      recognition = null;
      rec?.abort();
      ui.setInterim("");
      ui.setStatus("idle");
    },

    /** Clears a finished/error message once the student edits the text. */
    reset() {
      ui.setError("");
      ui.setStatus((current) => (current === "error" || current === "done" ? "idle" : current));
    },
  };
}

/**
 * status: "idle" | "starting" | "listening" | "stopping" | "done" | "error"
 * onFinal(text) receives each final transcript; partial speech is never sent.
 */
export function useSpeechRecognition({ lang, onFinal }) {
  const [status, setStatus] = useState("idle");
  const [error, setError] = useState("");
  const [interim, setInterim] = useState("");
  const [controller] = useState(() => createVoiceController({ setStatus, setError, setInterim }, lang));

  useEffect(() => {
    controller.setOnFinal(onFinal);
  }, [controller, onFinal]);

  useEffect(() => {
    controller.setLang(lang);
  }, [controller, lang]);

  useEffect(() => {
    controller.attach();
    return () => controller.dispose();
  }, [controller]);

  return {
    supported: isSupported(),
    status,
    // True from the click on the microphone until the student stops (pauses included).
    listening: status === "starting" || status === "listening",
    stopping: status === "stopping",
    error,
    interim,
    start: controller.start,
    stop: controller.stop,
    cancel: controller.cancel,
    reset: controller.reset,
  };
}
