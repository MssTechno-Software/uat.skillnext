// Floating AI Career Assistant ball: the primary action of the floating dock
// (components/student/FloatingActionDock.jsx), directly above Quick actions.
// It opens the assistant drawer. Its name shows beside it on hover or
// keyboard focus.

import { useTranslation } from "react-i18next";
import { Bot } from "lucide-react";

import { openCareerAssistant } from "./assistantPanelStore";

function CareerAssistantBall() {
  const { t } = useTranslation("ui");

  return (
    // Anchor at the centre of its dock slot (same column as Quick actions).
    <div data-assistant-ball className="absolute left-1/2 top-1/2 z-50 h-0 w-0">
      <div className="group absolute left-0 top-0 -translate-x-1/2 -translate-y-1/2">
        <button
          type="button"
          onClick={openCareerAssistant}
          aria-haspopup="dialog"
          aria-label={t("Open AI Career Assistant")}
          className="peer flex h-[52px] w-[52px] items-center justify-center rounded-full bg-[#06424B] text-[#FFAB0B] ring-2 ring-white shadow-[0_6px_16px_rgba(6,66,75,0.24)] transition-transform duration-300 hover:scale-105 focus-visible:outline-none focus-visible:ring-[#FFD36B]"
        >
          <Bot className="h-6 w-6" aria-hidden="true" />
        </button>
        {/* Name appears beside the ball (left) only on hover or keyboard focus. */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute right-full top-1/2 mr-3 -translate-y-1/2 translate-x-2 whitespace-nowrap rounded-full bg-[#06424B] px-3 py-1.5 text-[12px] font-bold text-[#FFD36B] opacity-0 shadow-[0_6px_16px_rgba(6,66,75,0.22)] transition-all duration-200 group-hover:translate-x-0 group-hover:opacity-100 peer-focus-visible:translate-x-0 peer-focus-visible:opacity-100"
        >
          {t("AI Career Assistant")}
        </span>
      </div>
    </div>
  );
}

export default CareerAssistantBall;
