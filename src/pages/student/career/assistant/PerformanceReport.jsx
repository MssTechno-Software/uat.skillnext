// Performance building blocks shared by the Performance tab and chat answers.
// Everything rendered here comes from POST /api/chatbot/ask (ChatbotOut):
//   - data.performance (PerformanceOut): counts, averagePercentage, level,
//     needsAttention[] and strongAreas[] (AssessmentPerformanceOut).
//     performance.enrolledCourses is a NUMBER (how many courses), never a list.
//   - data.enrolledCourses (CourseProgressOut[]): the per-course list, present
//     only when the backend includes it in that reply.
// Missing or null fields show "—"; nothing is estimated or filled in.

import { useTranslation } from "react-i18next";
import { Info, ListChecks, Loader2 } from "lucide-react";

import { cx } from "../../../../components/student/ui";
import { Pill } from "./Pill";
import { pct } from "./insightFormat";

const isNumber = (value) => typeof value === "number" && Number.isFinite(value);

const clamp = (value) => Math.max(0, Math.min(100, Number(value) || 0));
const count = (value) => (isNumber(value) ? value : "—");

export function Bar({ value, tone = "teal", label }) {
  return (
    <div
      className="h-1.5 overflow-hidden rounded-full bg-[#E5ECEE]"
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(clamp(value))}
      aria-label={label}
    >
      <div className={cx("h-full rounded-full", tone === "gold" ? "bg-[#FFAB0B]" : "bg-[#06424B]")} style={{ width: `${clamp(value)}%` }} />
    </div>
  );
}

export function Heading({ children, right }) {
  return (
    <div className="mb-2 mt-5 flex items-center justify-between gap-2 first:mt-0">
      <h4 className="text-[11px] font-bold uppercase tracking-wide text-[#5A6B6E]">{children}</h4>
      {right}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Summary (PerformanceOut counts)
// ---------------------------------------------------------------------------

function Stat({ label, value, capitalize = false }) {
  return (
    <div data-performance-stat className="min-w-0 rounded-xl border border-[#E3ECED] bg-[#F9FBFB] px-3 py-2.5">
      <p className="text-[11px] font-semibold leading-4 text-[#5A6B6E]">{label}</p>
      <p className={cx("mt-1 break-words text-[18px] font-extrabold leading-6 tracking-tight text-[#06424B]", capitalize && "capitalize")}>{value}</p>
    </div>
  );
}

/** Six compact cards: enrolled, completed, attempted, passed, average, level. */
export function PerformanceSummary({ performance }) {
  const { t } = useTranslation("ui");
  if (!performance) return null;
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3" data-performance-summary>
      <Stat label={t("Enrolled courses")} value={count(performance.enrolledCourses)} />
      <Stat label={t("Completed courses")} value={count(performance.completedCourses)} />
      <Stat label={t("Average score")} value={pct(performance.averagePercentage)} />
      <Stat label={t("Assessments attempted")} value={count(performance.assessmentsAttempted)} />
      <Stat label={t("Assessments passed")} value={count(performance.assessmentsPassed)} />
      <Stat label={t("Performance level")} value={performance.level || "—"} capitalize />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Course rows (ChatbotOut.enrolledCourses)
// ---------------------------------------------------------------------------

export function CourseProgressRows({ courses }) {
  const { t } = useTranslation("ui");
  return (
    <ul className="space-y-2">
      {courses.map((item) => (
        <li key={item.courseId} data-course-row className="rounded-xl border border-[#E3ECED] bg-[#F9FBFB] px-3.5 py-3">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="break-words text-[14px] font-bold leading-5 text-[#1F2933]">{item.courseName}</p>
              {item.category && <p className="break-words text-[11px] text-[#718589]">{item.category}</p>}
            </div>
            <p className="shrink-0 text-[12px] font-bold text-[#1F2933]">
              {isNumber(item.totalModules) && `${item.modulesCompleted ?? 0}/${item.totalModules} • `}
              {pct(item.completionPercentage)}
            </p>
          </div>
          <div className="mt-2.5">
            <Bar value={item.completionPercentage} tone={item.isCompleted || item.completionPercentage >= 75 ? "teal" : "gold"} label={item.courseName} />
          </div>
          {item.isCompleted && <p className="mt-1.5 text-[11px] font-semibold text-[#1D6B45]">{t("Completed")}</p>}
        </li>
      ))}
    </ul>
  );
}

/**
 * Shown when a reply has performance counts but no per-course list. It never
 * invents courses; the student can ask the same chatbot for the list.
 */
export function CourseDetailsMissing({ total, status, onRequest }) {
  const { t } = useTranslation("ui");
  const loading = status === "loading";
  const unavailable = status === "ready" || status === "error";
  return (
    <div data-course-details-missing className="rounded-xl border border-dashed border-[#D5E0E2] bg-white px-3.5 py-3">
      <p className="flex items-start gap-2 text-[12px] leading-5 text-[#5A6B6E]">
        <Info size={14} className="mt-0.5 shrink-0 text-[#607A7E]" aria-hidden="true" />
        <span>
          {unavailable
            ? t("Course-by-course progress is not available from the assistant right now.")
            : isNumber(total)
              ? t("This answer gives your course count ({{count}}) but not course-by-course progress.", { count: total })
              : t("This answer does not include course-by-course progress.")}
        </span>
      </p>
      {onRequest && status !== "ready" && (
        <button
          type="button"
          data-request-courses
          onClick={onRequest}
          disabled={loading}
          className="mt-2.5 inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#06424B] bg-white px-3 !text-[12px] !font-bold text-[#06424B] transition-colors hover:bg-[#EEF3F4] focus:outline-none focus-visible:ring-4 focus-visible:ring-[#FFAB0B]/35 disabled:cursor-wait disabled:opacity-70"
        >
          {loading ? <Loader2 size={13} className="animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <ListChecks size={13} aria-hidden="true" />}
          {loading ? t("Asking the assistant…") : status === "error" ? t("Try again") : t("Show my course progress")}
        </button>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Assessment rows (PerformanceOut.needsAttention / strongAreas)
// ---------------------------------------------------------------------------

const oneDecimal = (value) => Math.round(value * 10) / 10;

/** "92.5% / 65% pass": the best score, then the pass mark (as returned, one decimal at most). */
function scorePill(item, t) {
  const best = isNumber(item.bestPercentage) ? pct(item.bestPercentage) : t("Not attempted");
  if (!isNumber(item.passPercentage)) return best;
  return t("{{best}} / {{pass}}% pass", { best, pass: oneDecimal(item.passPercentage) });
}

function attemptsText(item, t) {
  if (!isNumber(item.attemptsUsed)) return "";
  if (isNumber(item.maxAttempts) && item.maxAttempts > 0) {
    return t("{{used}} of {{max}} attempts used", { used: item.attemptsUsed, max: item.maxAttempts });
  }
  return item.attemptsUsed === 1 ? t("1 attempt used") : t("{{count}} attempts used", { count: item.attemptsUsed });
}

function attemptsLeftText(left, t) {
  if (left <= 0) return t("No attempts left");
  return left === 1 ? t("1 attempt left") : t("{{count}} attempts left", { count: left });
}

/**
 * One assessment: name, course, best / pass mark, passed or not, attempts.
 * variant "attention" (needsAttention) or "strong" (strongAreas).
 */
export function AssessmentRow({ item, variant = "attention", action = "" }) {
  const { t } = useTranslation("ui");
  const strong = variant === "strong";
  const left =
    !strong && isNumber(item.maxAttempts) && item.maxAttempts > 0 && isNumber(item.attemptsUsed)
      ? Math.max(0, item.maxAttempts - item.attemptsUsed)
      : null;
  const status = item.passed === true ? t("Passed") : item.passed === false ? t("Not passed") : t("Not attempted");
  const attempts = attemptsText(item, t);
  return (
    <li data-assessment-row={variant} className="rounded-xl border border-[#E3ECED] bg-[#F9FBFB] px-3.5 py-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="min-w-0 break-words text-[14px] font-bold leading-5 text-[#1F2933]">{item.assessment || "—"}</p>
          {item.courseName && <p className="mt-0.5 break-words text-[11px] text-[#718589]">{item.courseName}</p>}
        </div>
        <Pill tone={strong ? "success" : "danger"} className="shrink-0">{scorePill(item, t)}</Pill>
      </div>
      <div className="mt-2 flex items-center justify-between gap-3">
        <p className="min-w-0 text-[12px] leading-5 text-[#5A6B6E]">
          <span className={cx("font-semibold", item.passed === true ? "text-[#1D6B45]" : item.passed === false ? "text-[#A12C2C]" : "text-[#5A6B6E]")}>{status}</span>
          {attempts && <span> · {attempts}</span>}
        </p>
        {left != null && <Pill tone="neutral" className="shrink-0">{attemptsLeftText(left, t)}</Pill>}
      </div>
      {action && <p className="mt-1.5 text-[12px] font-semibold leading-5 text-[#06424B]">{action}</p>}
    </li>
  );
}

/**
 * An enrolled course that is not completed and has no failed assessment
 * listed. Values come from ChatbotOut.enrolledCourses only.
 */
export function CourseAttentionRow({ course }) {
  const { t } = useTranslation("ui");
  const total = isNumber(course.totalModules) ? course.totalModules : null;
  const done = isNumber(course.modulesCompleted) ? course.modulesCompleted : 0;
  const left = total != null ? Math.max(0, total - done) : null;
  const notStarted = done === 0 && !(course.completionPercentage > 0);
  return (
    <li data-attention-course className="rounded-xl border border-[#E3ECED] bg-[#F9FBFB] px-3.5 py-3">
      <div className="flex items-center justify-between gap-3">
        <p className="min-w-0 break-words text-[14px] font-bold leading-5 text-[#1F2933]">{course.courseName}</p>
        <Pill tone="gold" className="shrink-0">{notStarted ? t("Not started") : t("{{value}} complete", { value: pct(course.completionPercentage) })}</Pill>
      </div>
      {total != null && (
        <div className="mt-2 flex items-center justify-between gap-3">
          <p className="min-w-0 text-[12px] leading-5 text-[#5A6B6E]">{t("{{done}} of {{total}} modules completed", { done, total })}</p>
          {left > 0 && <Pill tone="neutral" className="shrink-0">{left === 1 ? t("1 module left") : t("{{count}} modules left", { count: left })}</Pill>}
        </div>
      )}
    </li>
  );
}

/** Strong areas section (PerformanceOut.strongAreas). */
export function StrongAreas({ items }) {
  const { t } = useTranslation("ui");
  if (!items?.length) return null;
  return (
    <>
      <Heading>{t("Strong areas")}</Heading>
      <ul className="space-y-2">
        {items.map((item, index) => (
          <AssessmentRow key={`s-${item.courseId}-${item.assessment}-${index}`} item={item} variant="strong" />
        ))}
      </ul>
    </>
  );
}
