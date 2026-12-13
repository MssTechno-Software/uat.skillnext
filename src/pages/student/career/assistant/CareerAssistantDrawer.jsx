// AI Career Assistant — right-side chat drawer (POST /api/chatbot/ask).
// Opened from the sidebar entry or the dashboard card (assistantPanelStore).
// Mounted once in the student layout and rendered in a portal on
// document.body, so no page container can clip it.
//
// Drawer mode: a non-modal panel on the right; the page stays usable.
// Maximized: the same panel fills the viewport (modal: page scroll is locked,
// Tab stays inside, Escape restores). Messages and the unsent draft live in
// careerAssistantStore and voice state in this component, so switching modes
// never resets the conversation.

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import {
  Bot,
  Loader2,
  Maximize2,
  Mic,
  Minimize2,
  RotateCcw,
  Send,
  Square,
  RotateCw,
  TriangleAlert,
  X,
} from "lucide-react";

import { cx } from "../../../../components/student/ui";
import { CHATBOT_MESSAGE_MAX_LENGTH } from "../../../../api/chatbot.api";
import AssistantAnswer from "./AssistantAnswer";
import {
  appendAssistantDraft,
  clearConversation,
  retryCareerQuestion,
  sendCareerQuestion,
  setAssistantDraft,
  useCareerAssistant,
} from "./careerAssistantStore";
import { closeCareerAssistant } from "./assistantPanelStore";
import CareerInsightPanel, { InsightTabBar } from "./CareerInsights";
import { loadCareerAnalysis, useCareerInsights } from "./careerInsightsStore";
import { useCareerPath } from "./careerPathStore";
import { speechLanguageFor, useSpeechRecognition } from "./useSpeechRecognition";
import { stopSpeaking } from "./readAloud";
import SpeakButton from "./SpeakButton";
import { studentText } from "./answerFormat";
import { useApiText } from "../../../../i18n/useApiText";

// Frontend conversation starters for each tab; each is sent through the same
// chatbot API. The selected tab is not sent to the backend (the documented
// request has only message and fullAnalysis).
const PROMPTS = {
  performance: ["Explain my course performance.", "Which skills should I improve?"],
  roles: ["Compare my career options.", "Which skills should I improve?"],
  roadmaps: ["Help me understand my roadmap.", "What other career paths can I explore?"],
};

// Questions about the career explored on the Career Roadmap Visualizer
// (careerPathStore), offered first while that career is shown.
const CAREER_PROMPTS = [
  "What skills should I learn for a career as {{role}}?",
  "What is the yearly salary for {{role}} in Canada?",
];

const WIDE_QUERY = "(min-width: 1024px)";

/** True on wide screens, where the maximized assistant shows insights and chat side by side. */
function useWideScreen() {
  const [wide, setWide] = useState(() => typeof window !== "undefined" && Boolean(window.matchMedia?.(WIDE_QUERY).matches));
  useEffect(() => {
    const query = window.matchMedia?.(WIDE_QUERY);
    if (!query) return undefined;
    const onChange = () => setWide(query.matches);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);
  return wide;
}

// Distance from the bottom (px) within which the conversation keeps following new messages.
const STICK_THRESHOLD = 96;
const DRAWER_WIDTH = "min(100vw, 560px)";


const headerButton =
  "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-white/80 transition-colors hover:bg-white/10 hover:text-white disabled:opacity-40 disabled:hover:bg-transparent focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FFAB0B]";

function BotAvatar() {
  return (
    <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#06424B] text-[#FFAB0B]" aria-hidden="true">
      <Bot size={14} />
    </span>
  );
}

/** One assistant turn: small avatar + content directly on the conversation background. */
function AssistantTurn({ children, ...rest }) {
  return (
    <div className="flex gap-3" {...rest}>
      <BotAvatar />
      <div className="min-w-0 flex-1 pt-0.5">{children}</div>
    </div>
  );
}

function CareerAssistantDrawer() {
  const { t, i18n } = useTranslation("ui");
  const { pending, draft, messages } = useCareerAssistant();
  const { tx } = useApiText();

  const { tab } = useCareerInsights();
  const explored = useCareerPath();
  const exploredCareer = explored.status === "ready" ? explored.career : "";
  const prompts = [
    ...(exploredCareer ? CAREER_PROMPTS.map((prompt) => t(prompt, { role: exploredCareer })) : []),
    ...PROMPTS[tab].map((prompt) => t(prompt)),
  ];
  const wide = useWideScreen();
  const helpId = useId();
  const titleId = useId();
  const insightId = useId();
  const [validation, setValidation] = useState("");
  const [maximized, setMaximized] = useState(false);
  const [entered, setEntered] = useState(false);
  const listRef = useRef(null);
  const inputRef = useRef(null);
  const panelRef = useRef(null);
  const maximizeRef = useRef(null);
  const stickToBottomRef = useRef(true);
  const modeChangedRef = useRef(false);

  const speechLang = speechLanguageFor(i18n.resolvedLanguage || i18n.language);
  const maxQuestionLength = CHATBOT_MESSAGE_MAX_LENGTH;

  // Recognised speech is added to the question box (after any text already
  // there); it is never sent automatically.
  const onFinal = (text) => {
    appendAssistantDraft(text, maxQuestionLength);
    setValidation("");
  };
  const voice = useSpeechRecognition({ lang: speechLang, onFinal });
  const recording = voice.listening || voice.stopping;
  // Maximized on a wide screen: insights on the left, conversation on the right.
  const split = maximized && wide;

  // Slide in; focus the question box on desktop (not on touch screens, to avoid the keyboard popping up).
  useEffect(() => {
    const frame = requestAnimationFrame(() => setEntered(true));
    if (window.matchMedia?.("(pointer: fine)").matches) inputRef.current?.focus({ preventScroll: true });
    else panelRef.current?.focus({ preventScroll: true });
    return () => {
      cancelAnimationFrame(frame);
      // Drawer closed: stop any answer being read aloud.
      stopSpeaking();
    };
  }, []);

  // Follow new messages only while the student is at (or near) the bottom, or
  // right after they send something. A long answer is scrolled to its start.
  useEffect(() => {
    const list = listRef.current;
    if (!list || (!messages.length && !pending)) return;
    const last = messages[messages.length - 1];
    if (!stickToBottomRef.current && last?.role !== "user") return;

    const lastNode = [...list.querySelectorAll("[data-turn]")].pop();
    if (last?.role === "assistant" && lastNode && lastNode.offsetHeight > list.clientHeight - 48) {
      const top = lastNode.getBoundingClientRect().top - list.getBoundingClientRect().top + list.scrollTop;
      list.scrollTo({ top: top - 16, behavior: "smooth" });
    } else {
      list.scrollTo({ top: list.scrollHeight, behavior: "smooth" });
    }
    stickToBottomRef.current = true;
  }, [messages, pending]);

  // Single column: a new tab shows its information at the top of the scroll area.
  const shownTabRef = useRef(tab);
  useEffect(() => {
    if (shownTabRef.current === tab) return;
    shownTabRef.current = tab;
    if (!split) listRef.current?.scrollTo({ top: 0, behavior: "smooth" });
  }, [tab, split]);

  const onScroll = () => {
    const list = listRef.current;
    if (list) stickToBottomRef.current = list.scrollHeight - list.scrollTop - list.clientHeight < STICK_THRESHOLD;
  };

  // Escape: restores a maximized chat, otherwise closes the drawer.
  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      if (maximized) {
        modeChangedRef.current = true;
        setMaximized(false);
      } else {
        closeCareerAssistant();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [maximized]);

  // Maximized: lock page scrolling. Previous overflow values are put back on exit.
  useEffect(() => {
    if (!maximized) return undefined;
    const html = document.documentElement;
    const body = document.body;
    const previous = [html.style.overflow, body.style.overflow];
    html.style.overflow = "hidden";
    body.style.overflow = "hidden";
    return () => {
      html.style.overflow = previous[0];
      body.style.overflow = previous[1];
    };
  }, [maximized]);

  // After switching modes: keep focus on the toggle.
  useEffect(() => {
    if (!modeChangedRef.current) return;
    maximizeRef.current?.focus({ preventScroll: true });
  }, [maximized]);

  const toggleMaximized = () => {
    modeChangedRef.current = true;
    setMaximized((value) => !value);
  };

  // While maximized, Tab stays inside the chat (it covers the whole page).
  const trapFocus = (event) => {
    if (!maximized || event.key !== "Tab") return;
    const focusable = [...panelRef.current.querySelectorAll("button:not([disabled]), textarea, a[href], summary, [tabindex]:not([tabindex=\"-1\"])")]
      .filter((element) => element.getClientRects().length);
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && (document.activeElement === first || document.activeElement === panelRef.current)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  const send = (question) => {
    const message = sendCareerQuestion(question);
    setValidation(message ? t(message) : "");
    if (!message) {
      // Sending ends recording, so unfinished speech does not land in the next question.
      if (recording) voice.cancel();
      else voice.reset();
    }
    inputRef.current?.focus({ preventScroll: true });
  };

  const submit = (event) => {
    event?.preventDefault();
    send(draft);
  };

  const newConversation = () => {
    stopSpeaking();
    setValidation("");
    clearConversation();
    // The chat starts over; the shared career analysis is reused while it is
    // current and requested only when missing or out of date.
    loadCareerAnalysis();
    inputRef.current?.focus({ preventScroll: true });
  };

  const toggleVoice = () => {
    setValidation("");
    if (voice.listening) voice.stop();
    else if (!voice.stopping) voice.start();
  };

  // The line under the composer: errors, the words being recognised while
  // recording, the "voice text added" hint, otherwise the character count.
  // The recording state itself is shown only inside the composer.
  let status = { text: `${draft.length}/${maxQuestionLength}`, tone: "muted" };
  if (validation) status = { text: validation, tone: "error", alert: true };
  else if (voice.error) status = { text: t(voice.error), tone: "error", alert: true };
  else if (recording) status = { text: voice.interim, tone: "transcript" };
  else if (voice.status === "done") status = { text: t("Voice text added. Review or edit it, then press Send."), tone: "success" };

  const placeholder = voice.stopping
    ? t("Stopping…")
    : voice.status === "starting"
      ? t("Starting the microphone…")
      : voice.listening
        ? t("Listening…")
        : t("Ask about your performance, career roles or roadmap…");

  const column = maximized ? "mx-auto w-full max-w-3xl" : "w-full";
  const insights = <CareerInsightPanel id={insightId} />;

  const panel = (
    <section
      ref={panelRef}
      tabIndex={-1}
      data-chat
      data-maximized={maximized || undefined}
      role="dialog"
      aria-modal={maximized || undefined}
      aria-labelledby={titleId}
      onKeyDown={trapFocus}
      // 100vh (h-screen) is the fallback; 100dvh follows mobile browser toolbars.
      style={{ width: maximized ? "100vw" : DRAWER_WIDTH, height: "100dvh" }}
      className={cx(
        "fixed right-0 top-0 z-[9000] flex h-screen flex-col overflow-hidden bg-[#F7FAFA] outline-none",
        "transition-[width,transform,box-shadow] duration-300 ease-out motion-reduce:transition-none",
        entered ? "translate-x-0" : "translate-x-full",
        maximized ? "shadow-none" : "border-l border-[#D9E4E6] shadow-[-16px_0_40px_rgba(6,66,75,0.16)]"
      )}
    >
      {/* HEADER */}
      <header className="flex shrink-0 items-center gap-3 bg-[#06424B] px-4 py-3 text-white sm:px-5">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/10 text-[#FFAB0B]">
          <Bot size={18} aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 id={titleId} className="break-words text-[15px] font-bold leading-5 text-white">{t("AI Career & Study Coach")}</h2>
          <p className="break-words text-xs text-white/65">{t("Performance, roles & roadmaps")}</p>
        </div>
        <button
          type="button"
          onClick={newConversation}
          disabled={pending}
          aria-label={t("Refresh conversation")}
          title={t("Refresh conversation")}
          data-refresh
          className={headerButton}
        >
          <RotateCw size={16} aria-hidden="true" />
        </button>
        <button
          ref={maximizeRef}
          type="button"
          onClick={toggleMaximized}
          aria-pressed={maximized}
          aria-label={maximized ? t("Restore chat") : t("Maximize chat")}
          title={maximized ? t("Restore chat (Esc)") : t("Maximize chat")}
          data-maximize
          className={headerButton}
        >
          {maximized ? <Minimize2 size={16} aria-hidden="true" /> : <Maximize2 size={16} aria-hidden="true" />}
        </button>
        <button
          type="button"
          onClick={closeCareerAssistant}
          aria-label={t("Close AI Career & Study Coach")}
          title={t("Close")}
          data-close
          className={headerButton}
        >
          <X size={18} aria-hidden="true" />
        </button>
      </header>

      {/* TABS (single column: fixed under the header) */}
      {!split && (
        <div className="shrink-0 border-b border-[#E3ECED] bg-white px-4 py-2.5 sm:px-5">
          <div className={column}><InsightTabBar panelId={insightId} /></div>
        </div>
      )}

      <div className={cx("flex min-h-0 flex-1", split ? "flex-row" : "flex-col")}>
        {/* INSIGHTS (maximized, wide screens) */}
        {split && (
          <aside className="flex w-[min(44%,480px)] shrink-0 flex-col border-r border-[#E3ECED] bg-[#F7FAFA]" aria-label={t("Career insights")}>
            <div className="shrink-0 px-5 pb-3 pt-4"><InsightTabBar panelId={insightId} /></div>
            <div className="flex-1 overflow-y-auto overscroll-contain px-5 pb-5">
              <div className="rounded-2xl border border-[#E3ECED] bg-white p-4">{insights}</div>
            </div>
          </aside>
        )}

        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      {/* CONVERSATION */}
      <div
        ref={listRef}
        onScroll={onScroll}
        className="flex-1 overflow-y-auto overscroll-contain bg-white px-4 py-5 sm:px-5"
      >
        {!split && (
          <div className={cx("mb-6", column)}>
            <AssistantTurn>
              <div className="rounded-2xl border border-[#E3ECED] bg-white p-3.5 shadow-[0_2px_10px_rgba(6,66,75,0.05)]">{insights}</div>
            </AssistantTurn>
          </div>
        )}
        <div
          role="log"
          aria-live="polite"
          aria-busy={pending}
          aria-label={t("Conversation")}
          className={cx("flex flex-col gap-6", column)}
        >
          {split && !messages.length && !pending && (
            <AssistantTurn>
              <p className="text-[14px] font-semibold leading-6 text-[#06424B]">{t("Hi! I'm your AI Career Assistant.")}</p>
              <p className="mt-0.5 text-[14px] leading-6 text-[#3D4F55]">{t("Ask about your performance, career roles or roadmap. You can type or use the microphone.")}</p>
            </AssistantTurn>
          )}

          {messages.map((message) => {
            if (message.role === "user") {
              return (
                <div key={message.id} data-turn className="flex justify-end">
                  <p className="max-w-[85%] whitespace-pre-wrap break-words rounded-2xl rounded-br-md bg-[#06424B] px-4 py-2.5 text-[14px] leading-6 text-white">
                    {message.text}
                  </p>
                </div>
              );
            }

            if (message.role === "error") {
              return (
                <AssistantTurn key={message.id} data-turn>
                  <div role="alert">
                    <p className="flex items-start gap-2 text-[14px] leading-6 text-[#A12C2C]">
                      <TriangleAlert size={16} className="mt-1 shrink-0" aria-hidden="true" />
                      {t(message.text)}
                    </p>
                    {message.status !== 401 && (
                      <button
                        type="button"
                        onClick={() => retryCareerQuestion(message.id)}
                        disabled={pending}
                        className="mt-1.5 inline-flex h-8 items-center gap-1.5 rounded-lg px-2 !text-xs !font-bold text-[#A12C2C] hover:bg-[#FDF3F3] disabled:opacity-50 focus:outline-none focus-visible:ring-4 focus-visible:ring-[#FFAB0B]/35"
                      >
                        <RotateCcw size={13} aria-hidden="true" />
                        {t("Try again")}
                      </button>
                    )}
                  </div>
                </AssistantTurn>
              );
            }

            return (
              <AssistantTurn key={message.id} data-turn>
                {/* Speaker beside the answer; it reads only data.answer. */}
                <div className="flex items-start gap-2">
                  <div className="min-w-0 flex-1"><AssistantAnswer data={message.data} /></div>
                  <SpeakButton id={message.id} text={studentText(tx(message.data.answer))} className="-mr-1 mt-0.5" />
                </div>
              </AssistantTurn>
            );
          })}

          {pending && (
            <AssistantTurn>
              <p className="flex items-center gap-2 text-[14px] leading-7 text-[#5A6B6E]">
                <span className="flex items-center gap-1" aria-hidden="true">
                  <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#06424B] [animation-delay:-0.3s] motion-reduce:animate-none" />
                  <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#06424B] [animation-delay:-0.15s] motion-reduce:animate-none" />
                  <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#06424B] motion-reduce:animate-none" />
                </span>
                {t("Preparing your answer…")}
              </p>
            </AssistantTurn>
          )}
        </div>
      </div>

      {/* COMPOSER */}
      <form
        onSubmit={submit}
        className="shrink-0 border-t border-[#E3ECED] bg-white px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2.5 sm:px-5"
      >
        <div role="group" aria-label={t("Suggested prompts")} className={cx("mb-2 flex flex-wrap gap-1.5 pb-0.5", column)}>
          {prompts.map((prompt) => (
            <button
              key={prompt}
              type="button"
              data-suggestion
              disabled={pending}
              onClick={() => send(prompt)}
              className="max-w-full rounded-full border border-[#D5E0E2] bg-white px-3 py-1 text-left !text-[11px] !font-bold text-[#06424B] transition-colors hover:border-[#06424B] hover:bg-[#F4F7F7] disabled:opacity-50 focus:outline-none focus-visible:ring-4 focus-visible:ring-[#FFAB0B]/35"
            >
              {prompt}
            </button>
          ))}
        </div>
        <div
          data-composer
          className={cx(
            "flex items-end gap-1.5 rounded-2xl border bg-white p-1.5 transition-[border-color,box-shadow] duration-150",
            column,
            validation
              ? "border-[#E3A3A3]"
              : recording
                ? "border-[#E8B4B4] shadow-[0_0_0_3px_rgba(217,63,63,0.08)]"
                : "border-[#D5E0E2] focus-within:border-[#06424B] focus-within:shadow-[0_0_0_1px_#06424B]"
          )}
        >
          {recording && (
            <span data-recording className="ml-2 flex h-10 shrink-0 items-center" aria-hidden="true">
              <span className="relative flex h-2.5 w-2.5">
                {voice.listening && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#D93F3F]/45 motion-reduce:hidden" />}
                <span className={cx("relative inline-flex h-2.5 w-2.5 rounded-full", voice.listening ? "bg-[#D93F3F]" : "bg-[#C9B9B9]")} />
              </span>
            </span>
          )}

          <label htmlFor="career-assistant-input" className="sr-only">{t("Your question")}</label>
          <textarea
            id="career-assistant-input"
            ref={inputRef}
            rows={1}
            value={draft}
            maxLength={maxQuestionLength}
            onChange={(event) => {
              setAssistantDraft(event.target.value);
              if (validation) setValidation("");
              if (voice.error) voice.reset();
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) submit(event);
            }}
            aria-invalid={Boolean(validation) || undefined}
            aria-describedby={helpId}
            placeholder={placeholder}
            className={cx(
              "block max-h-[140px] min-h-[40px] min-w-0 flex-1 resize-none bg-transparent placeholder:truncate px-2.5 py-2 !text-sm !leading-6 text-[#1F2933] outline-none focus-visible:!shadow-none focus-visible:!outline-none [field-sizing:content]",
              recording ? "placeholder:text-[#A34040]" : "placeholder:text-[#8FA0A3]"
            )}
          />

          {recording ? (
            <button
              type="button"
              onClick={voice.stop}
              disabled={voice.stopping}
              aria-label={t("Stop voice input")}
              className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-[#FDECEC] px-3 !text-xs !font-bold text-[#A12C2C] transition-colors hover:bg-[#F9DADA] disabled:opacity-60 focus:outline-none focus-visible:ring-4 focus-visible:ring-[#FFAB0B]/35"
            >
              {voice.stopping ? <Loader2 size={13} className="animate-spin" aria-hidden="true" /> : <Square size={11} fill="currentColor" aria-hidden="true" />}
              <span aria-hidden="true">{t("Stop")}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={toggleVoice}
              aria-label={t("Start voice input")}
              title={voice.supported ? t("Start voice input") : t("Voice input is not supported in this browser. You can still type your question.")}
              className={cx(
                "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-colors focus:outline-none focus-visible:ring-4 focus-visible:ring-[#FFAB0B]/35",
                voice.supported ? "text-[#06424B] hover:bg-[#EEF3F4]" : "text-[#9AAAAD] hover:bg-[#F4F7F7]"
              )}
            >
              <Mic size={18} aria-hidden="true" />
            </button>
          )}

          <button
            type="submit"
            disabled={pending || !draft.trim()}
            aria-label={t("Send")}
            title={t("Send")}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FFAB0B] text-[#06424B] transition-colors hover:bg-[#F29F00] disabled:cursor-not-allowed disabled:bg-[#E3EAEB] disabled:text-[#9AAAAD] focus:outline-none focus-visible:ring-4 focus-visible:ring-[#06424B]/25"
          >
            {pending ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <Send size={16} aria-hidden="true" />}
          </button>
        </div>

        <p
          id={helpId}
          role={status.alert ? "alert" : undefined}
          aria-live={status.tone === "transcript" ? "off" : undefined}
          className={cx(
            "mt-1.5 min-h-4 break-words px-1 text-[11px] leading-4",
            column,
            status.tone === "error" && "font-semibold text-[#A12C2C]",
            status.tone === "transcript" && "italic text-[#5A6B6E]",
            status.tone === "success" && "text-[#2F7A4F]",
            status.tone === "muted" && "text-[#8A9B9E]"
          )}
        >
          {status.text}
        </p>
      </form>
        </div>
      </div>
    </section>
  );

  return createPortal(panel, document.body);
}

export default CareerAssistantDrawer;
