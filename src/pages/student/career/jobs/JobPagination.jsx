// Numbered pagination for the Job Openings list. Pages come from the API
// response (page, perPage, total); one page is requested at a time.

import { useTranslation } from "react-i18next";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { cx } from "../../../../components/student/ui";

/**
 * Page numbers to show: first, last, and the pages around the current one;
 * null marks a gap. compact (phones): first, current and last only.
 */
function pageList(current, last, compact = false) {
  const pages = new Set(compact ? [1, last, current] : [1, last, current - 1, current, current + 1]);
  if (!compact && current <= 3) [2, 3, 4].forEach((page) => pages.add(page));
  if (!compact && current >= last - 2) [last - 3, last - 2, last - 1].forEach((page) => pages.add(page));
  const sorted = [...pages].filter((page) => page >= 1 && page <= last).sort((a, b) => a - b);
  const items = [];
  sorted.forEach((page, index) => {
    if (index > 0 && page - sorted[index - 1] > 1) items.push(null);
    items.push(page);
  });
  return items;
}

const stepClass =
  "inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#D5E0E2] bg-white px-3 !text-[13px] !font-semibold text-[#06424B] transition-colors hover:border-[#06424B] hover:bg-[#F4F7F7] focus:outline-none focus-visible:ring-4 focus-visible:ring-[#FFAB0B]/35 disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:border-[#D5E0E2] disabled:hover:bg-white";

/**
 * current / last: page numbers (last is null when the API gives no total).
 * total / perPage: for the "Showing 11–20 of 51 jobs" line. count: jobs on this page.
 */
export default function JobPagination({ current, last, total, perPage, count, hasNext, disabled, onChange }) {
  const { t } = useTranslation("ui");
  const from = count > 0 ? (current - 1) * perPage + 1 : 0;
  const to = count > 0 ? from + count - 1 : 0;

  return (
    <nav
      aria-label={t("Job pages")}
      data-job-pagination
      className="mb-24 mt-6 flex flex-col items-center gap-3 rounded-2xl border border-[#E0E8E9] bg-white px-4 py-4 shadow-[0_3px_14px_rgba(6,66,75,0.045)] sm:flex-row sm:justify-between sm:px-5"
    >
      <p className="text-center text-[13px] text-[#5A6B6E] sm:text-left">
        {total != null
          ? t("Showing {{from}}–{{to}} of {{total}} jobs", { from, to, total })
          : t("Page {{page}}", { page: current })}
      </p>

      <div className="flex items-center justify-center gap-1 sm:gap-1.5">
        <button type="button" className={stepClass} disabled={disabled || current <= 1} onClick={() => onChange(current - 1)} aria-label={t("Previous page")}>
          <ChevronLeft size={15} aria-hidden="true" />
          <span className="hidden sm:inline">{t("Previous")}</span>
        </button>

        {last != null &&
          [true, false].map((compact) => (
            <div key={compact ? "phone" : "wide"} className={cx("items-center gap-1 sm:gap-1.5", compact ? "flex sm:hidden" : "hidden sm:flex")}>
          {pageList(current, last, compact).map((page, index) =>
            page == null ? (
              <span key={`gap-${index}`} className="inline-flex h-9 w-7 items-end justify-center pb-2 text-[13px] font-bold text-[#8A9B9E]" aria-hidden="true">
                …
              </span>
            ) : (
              <button
                key={page}
                type="button"
                disabled={disabled}
                onClick={() => page !== current && onChange(page)}
                aria-current={page === current ? "page" : undefined}
                aria-label={t("Page {{page}}", { page })}
                className={cx(
                  "inline-flex h-9 min-w-9 items-center justify-center rounded-xl px-2.5 !text-[13px] !font-bold transition-colors focus:outline-none focus-visible:ring-4 focus-visible:ring-[#FFAB0B]/35 disabled:cursor-wait",
                  page === current
                    ? "bg-[#06424B] text-white shadow-[0_4px_12px_rgba(6,66,75,0.22)]"
                    : "text-[#435C64] hover:bg-[#EEF3F4] hover:text-[#06424B]"
                )}
              >
                {page}
              </button>
            )
          )}
            </div>
          ))}

        <button type="button" className={stepClass} disabled={disabled || !hasNext} onClick={() => onChange(current + 1)} aria-label={t("Next page")}>
          <span className="hidden sm:inline">{t("Next")}</span>
          <ChevronRight size={15} aria-hidden="true" />
        </button>
      </div>
    </nav>
  );
}
