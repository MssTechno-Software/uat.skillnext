// Floating AI Career Assistant ball. Sits directly above the Quick actions ball
// (same size and ring) and opens the assistant drawer. Its name shows beside
// it on hover or keyboard focus.

import { useTranslation } from "react-i18next";
import { Bot } from "lucide-react";

import { openCareerAssistant } from "./assistantPanelStore";

function CareerAssistantBall() {
  const { t } = useTranslation("ui");

  return (
    // Same anchor column as QuickActions (right-10), one ball higher.
    <div data-assistant-ball className="fixed bottom-[120px] right-10 z-50 h-0 w-0">
      <div className="group absolute left-0 top-0 -translate-x-1/2 -translate-y-1/2">
        <button
          type="button"
          onClick={openCareerAssistant}
          aria-haspopup="dialog"
          aria-label={t("Open AI Career Assistant")}
          className="peer flex h-11 w-11 items-center justify-center rounded-full bg-[#06424B] text-[#FFAB0B] ring-2 ring-white shadow-[0_4px_12px_rgba(6,66,75,0.18)] transition-transform duration-300 hover:scale-105 focus-visible:outline-none focus-visible:ring-[#FFD36B]"
        >
          <Bot className="h-5 w-5" aria-hidden="true" />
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
