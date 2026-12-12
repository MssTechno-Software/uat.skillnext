// Speaker icon beside an AI answer: reads only that answer's text aloud
// (never buttons or other UI text). Shows Stop while it is speaking.

import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { Square, Volume2 } from "lucide-react";

import { cx } from "../../../../components/student/ui";
import { canSpeak, speechChunks, stopSpeakingIf, toggleSpeaking, useSpeakingId } from "./readAloud";
import { speechLanguageFor } from "./useSpeechRecognition";

function SpeakButton({ id, text, className }) {
  const { t, i18n } = useTranslation("ui");
  const speakingId = useSpeakingId();
  const speaking = speakingId === id;
  const supported = canSpeak();

  // The answer leaves the screen (drawer closed, tab changed, data reloaded): stop reading it.
  useEffect(() => () => stopSpeakingIf(id), [id]);

  if (!speechChunks(text).length) return null;

  const label = !supported
    ? t("Read aloud is not supported in this browser.")
    : speaking
      ? t("Stop reading")
      : t("Read this answer aloud");

  return (
    <button
      type="button"
      data-speak={id}
      data-speaking={speaking || undefined}
      // aria-disabled (not disabled) keeps the explanation reachable by hover and keyboard.
      aria-disabled={!supported || undefined}
      aria-pressed={supported ? speaking : undefined}
      aria-label={label}
      title={label}
      onClick={() => supported && toggleSpeaking(id, text, speechLanguageFor(i18n.resolvedLanguage || i18n.language))}
      className={cx(
        "flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-colors focus:outline-none focus-visible:ring-4 focus-visible:ring-[#FFAB0B]/35",
        !supported
          ? "cursor-not-allowed text-[#B4C1C3]"
          : speaking
            ? "bg-[#06424B] text-[#FFAB0B] hover:bg-[#0A5560]"
            : "text-[#718589] hover:bg-[#EEF3F4] hover:text-[#06424B]",
        className
      )}
    >
      {speaking ? <Square size={12} fill="currentColor" aria-hidden="true" /> : <Volume2 size={15} aria-hidden="true" />}
    </button>
  );
}

export default SpeakButton;
