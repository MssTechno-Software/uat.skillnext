// AI Career Assistant tabs: Performance, Roles & Pay, Roadmaps.
// Data: the one shared full-analysis reply in careerInsightsStore
// (POST /api/chatbot/ask with { message: "", fullAnalysis: true }). Each tab
// shows its own sections of that reply; switching tabs never sends a request.
// Every number comes from the reply; nothing is estimated, and missing sections
// show an empty state.

import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import {
  AlertCircle,
  ArrowRight,
  BookOpenCheck,
  BriefcaseBusiness,
  ChevronRight,
  Gauge,
  Info,
  Lightbulb,
  RefreshCw,
  RotateCcw,
  Route,
  Scale,
  Sparkles,
  TrendingUp,
} from "lucide-react";

import { cx } from "../../../../components/student/ui";
import { AnswerText, SalaryList } from "./AssistantAnswer";
import { STEP_LABEL, studentText } from "./answerFormat";
import { formatCadRange } from "../canadaMarket";
import {
  AssessmentRow,
  Bar,
  CourseAttentionRow,
  CourseDetailsMissing,
  CourseProgressRows,
  Heading,
  PerformanceSummary,
  StrongAreas,
} from "./PerformanceReport";
import {
  INSIGHT_TABS,
  loadCareerAnalysis,
  setInsightCourse,
  setInsightTab,
  useCareerInsights,
  watchCareerAnalysis,
} from "./careerInsightsStore";
import { closeCareerAssistant } from "./assistantPanelStore";
import { actionFor, careerRoleList, courseArray, hasCareerData, pct, retakesDue, sameAssessment, roadmapStages, sameRole } from "./insightFormat";
import { Pill } from "./Pill";
import SpeakButton from "./SpeakButton";
import { useChatbotDisplay } from "./useChatbotDisplay";

const TAB_ICONS = { performance: Gauge, roles: BriefcaseBusiness, roadmaps: Route };
const ROLE_STATUS_LABEL = { ready: "Ready", in_progress: "In progress", not_started: "Not started" };
const PRIORITY_LABEL = { high: "High priority", medium: "Medium priority", low: "Low priority" };
const PRIORITY_TONE = { high: "danger", medium: "gold", low: "neutral" };
const STEP_CHIP = {
  completed: "bg-[#06424B] text-white",
  in_progress: "bg-[#FFAB0B] text-[#06424B]",
  next: "border border-[#06424B] bg-white text-[#06424B]",
  upcoming: "border border-[#E0E8E9] bg-[#F4F7F7] text-[#5A6B6E]",
};


// ---------------------------------------------------------------------------
// Tab bar (WAI-ARIA tabs, arrow keys)
// ---------------------------------------------------------------------------

export function InsightTabBar({ panelId }) {
  const { t } = useTranslation("ui");
  const { tab } = useCareerInsights();
  const refs = useRef([]);

  const onKeyDown = (event, index) => {
    let next = null;
    if (event.key === "ArrowRight") next = (index + 1) % INSIGHT_TABS.length;
    if (event.key === "ArrowLeft") next = (index - 1 + INSIGHT_TABS.length) % INSIGHT_TABS.length;
    if (event.key === "Home") next = 0;
    if (event.key === "End") next = INSIGHT_TABS.length - 1;
    if (next == null) return;
    event.preventDefault();
    setInsightTab(INSIGHT_TABS[next].id);
    refs.current[next]?.focus();
  };

  return (
    <div role="tablist" aria-label={t("Career insights")} className="grid grid-cols-3 gap-1 rounded-xl border border-[#E0E8E9] bg-[#EEF3F4] p-1">
      {INSIGHT_TABS.map(({ id, label }, index) => {
        const Icon = TAB_ICONS[id];
        const selected = tab === id;
        return (
          <button
            key={id}
            ref={(node) => { refs.current[index] = node; }}
            type="button"
            role="tab"
            id={`career-insight-tab-${id}`}
            aria-selected={selected}
            aria-controls={panelId}
            tabIndex={selected ? 0 : -1}
            data-insight-tab={id}
            onClick={() => setInsightTab(id)}
            onKeyDown={(event) => onKeyDown(event, index)}
            className={cx(
              "flex min-h-9 min-w-0 items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 !text-[12px] !font-bold transition-[background-color,color,box-shadow] duration-200 focus:outline-none focus-visible:ring-4 focus-visible:ring-[#FFAB0B]/35",
              selected ? "bg-[#06424B] text-white shadow-[0_2px_6px_rgba(6,66,75,0.22)]" : "text-[#435C64] hover:bg-white/80 hover:text-[#06424B]"
            )}
          >
            <Icon size={14} className={cx("shrink-0 max-[420px]:hidden", selected && "text-[#FFAB0B]")} aria-hidden="true" />
            <span className="min-w-0 break-words text-center leading-tight">{t(label)}</span>
          </button>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Shared bits
// ---------------------------------------------------------------------------

function Tile({ label, value, sub }) {
  return (
    <div className="min-w-0 rounded-xl border border-[#E3ECED] bg-[#F9FBFB] px-3 py-2.5">
      <p className="break-words text-[11px] font-semibold leading-4 text-[#5A6B6E]">{label}</p>
      <p className="mt-1 text-[20px] font-extrabold leading-6 tracking-tight text-[#06424B]">{value}</p>
      {sub && <p className="mt-0.5 break-words text-[11px] leading-4 text-[#718589]">{sub}</p>}
    </div>
  );
}

function Empty({ icon: Icon = Info, title, text }) {
  return (
    <div className="flex flex-col items-center px-3 py-6 text-center">
      <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#EEF3F4] text-[#607A7E]">
        <Icon size={18} aria-hidden="true" />
      </span>
      <p className="mt-2.5 text-[13px] font-bold text-[#1F2933]">{title}</p>
      {text && <p className="mt-1 max-w-xs text-xs leading-5 text-[#5A6B6E]">{text}</p>}
    </div>
  );
}

function Notes({ data }) {
  const { t } = useTranslation("ui");
  if (!data) return null;
  // ChatbotOut.dataSources is backend status metadata and is not shown to students.
  const note = studentText(data.recommendationsNote);
  if (!note && data.generatedBy !== "fallback") return null;
  return (
    <div className="mt-4 space-y-1 border-t border-[#EEF3F4] pt-3 text-[11px] leading-5 text-[#718589]">
      {note && <p>{note}</p>}
      {data.generatedBy === "fallback" && <p>{t("This answer was generated from Skill Next rules because the AI service was unavailable.")}</p>}
    </div>
  );
}

/** Opens a career page; the drawer closes so the page is visible. */
function OpenPageButton({ to, icon: Icon, children }) {
  const navigate = useNavigate();
  return (
    <button
      type="button"
      data-open-page={to}
      onClick={() => {
        closeCareerAssistant();
        navigate(to);
      }}
      className="mt-4 flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-[#FFAB0B] px-3 !text-[13px] !font-bold text-[#06424B] shadow-[0_4px_12px_rgba(255,171,11,0.22)] transition-colors hover:bg-[#F29F00] focus:outline-none focus-visible:ring-4 focus-visible:ring-[#06424B]/25"
    >
      <Icon size={15} aria-hidden="true" />
      {children}
    </button>
  );
}

function salaryHeadline(band, t) {
  if (!band || typeof band.minCad !== "number" || typeof band.maxCad !== "number") return "";
  return formatCadRange(band.minCad, band.maxCad, band.period, t);
}

// ---------------------------------------------------------------------------
// Performance (POST /api/chatbot/ask only)
// ---------------------------------------------------------------------------

function PerformanceView({ data, course }) {
  const { t } = useTranslation("ui");
  const performance = data?.performance || null;
  // performance.enrolledCourses is a count; the course rows come only from the
  // analysis' ChatbotOut.enrolledCourses list (no other request is made).
  const courses = courseArray(data);

  const selected = course !== "all" ? courses.find((item) => item.courseId === course) || null : null;
  const inCourse = (item) => !selected || item.courseId === selected.courseId;
  const visibleCourses = courses.filter(inCourse);
  const attention = (performance?.needsAttention || []).filter(inCourse);
  const strong = (performance?.strongAreas || []).filter(inCourse);
  const improvements = (data?.improvements || []).filter(inCourse);
  // Improvements already shown inside a "Needs attention" row are not repeated below.
  const otherActions = improvements.filter((entry) => !attention.some((item) => sameAssessment(entry, item)));

  const retakes = retakesDue(performance);
  // Needs attention: every failed assessment (performance.needsAttention); and,
  // when the course list is known, each unfinished course without one.
  const attentionRows = [];
  for (const courseItem of visibleCourses) {
    const failed = attention.filter((item) => item.courseId === courseItem.courseId);
    if (failed.length) failed.forEach((item) => attentionRows.push({ type: "assessment", item }));
    else if (!courseItem.isCompleted) attentionRows.push({ type: "course", course: courseItem });
  }
  attention
    .filter((item) => !visibleCourses.some((courseItem) => courseItem.courseId === item.courseId))
    .forEach((item) => attentionRows.push({ type: "assessment", item }));

  if (!performance && !courses.length) {
    return (
      <>
        {data?.answer && <AnswerText text={data.answer} removed={data.nonCanadianSalariesRemoved} />}
        <Empty icon={Gauge} title={t("No performance data yet")} text={t("Your progress and assessment results will appear here after you start a course.")} />
        <Notes data={data} />
      </>
    );
  }

  return (
    <div>
      {(courses.length > 0 || retakes > 0) && (
        <div className="mb-2 flex items-center justify-between gap-2">
          <p className="flex items-center gap-1.5 text-[11px] font-bold text-[#435C64]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#FFAB0B]" aria-hidden="true" />
            {selected ? selected.courseName : courses.length > 0 ? t("All enrolled courses ({{count}})", { count: courses.length }) : t("Your assessments")}
          </p>
          {retakes > 0 && <Pill tone="accent">{t("Retakes due: {{count}}", { count: retakes })}</Pill>}
        </div>
      )}
      {courses.length > 1 && (
        <div className="mb-4 flex flex-wrap gap-1.5" role="group" aria-label={t("Filter by course")}>
          {[{ courseId: "all", courseName: t("All ({{count}})", { count: courses.length }) }, ...courses].map((item) => {
            const active = (course === "all" && item.courseId === "all") || (selected && selected.courseId === item.courseId);
            return (
              <button
                key={item.courseId}
                type="button"
                aria-pressed={Boolean(active)}
                onClick={() => setInsightCourse(item.courseId)}
                className={cx(
                  "max-w-full break-words rounded-full border px-3 py-1 text-left !text-[11px] !font-bold transition-colors focus:outline-none focus-visible:ring-4 focus-visible:ring-[#FFAB0B]/35",
                  active ? "border-[#06424B] bg-[#06424B] text-white" : "border-[#D5E0E2] bg-white text-[#435C64] hover:border-[#06424B] hover:text-[#06424B]"
                )}
                title={item.courseName}
              >
                {item.courseName}
              </button>
            );
          })}
        </div>
      )}

      {data?.answer && !selected && <div className="mb-4"><AnswerText text={data.answer} removed={data.nonCanadianSalariesRemoved} /></div>}

      {/* Summary: the selected course's own figures, or PerformanceOut. */}
      {selected ? (
        <div className="grid grid-cols-3 gap-2">
          <Tile label={t("Completion")} value={pct(selected.completionPercentage)} sub={selected.isCompleted ? t("Completed") : t("In progress")} />
          <Tile
            label={t("Modules")}
            value={typeof selected.totalModules === "number" ? `${selected.modulesCompleted ?? 0}/${selected.totalModules}` : "—"}
            sub={t("completed")}
          />
          <Tile
            label={t("Final assessment")}
            value={pct(selected.finalAssessmentPercentage)}
            sub={selected.finalAssessmentPassed == null ? t("Not taken yet") : selected.finalAssessmentPassed ? t("Passed") : t("Not passed yet")}
          />
        </div>
      ) : (
        <PerformanceSummary performance={performance} />
      )}

      <Heading>{t("Enrolled courses")}</Heading>
      {visibleCourses.length > 0 ? (
        <CourseProgressRows courses={visibleCourses} />
      ) : (
        <CourseDetailsMissing total={performance?.enrolledCourses} status="idle" />
      )}

      {attentionRows.length > 0 && (
        <>
          <Heading right={attention.length > 0 && <span className="text-[11px] font-bold text-[#A12C2C]">{t("High priority")}</span>}>{t("Needs attention")}</Heading>
          <ul className="space-y-2">
            {attentionRows.map((row, index) =>
              row.type === "assessment" ? (
                <AssessmentRow key={`a-${row.item.courseId}-${row.item.assessment}-${index}`} item={row.item} action={actionFor(row.item, improvements)} />
              ) : (
                <CourseAttentionRow key={`c-${row.course.courseId}`} course={row.course} />
              )
            )}
          </ul>
        </>
      )}

      <StrongAreas items={strong} />

      {otherActions.length > 0 && (
        <>
          <Heading>{t("Recommended next actions")}</Heading>
          <ul className="space-y-2">
            {otherActions.map((item, index) => (
              <li key={`${item.courseId}-${item.area}-${index}`} className="flex gap-2.5 text-xs leading-5">
                <Lightbulb size={14} className="mt-0.5 shrink-0 text-[#D18F00]" aria-hidden="true" />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-bold text-[#1F2933]">{item.courseName} · {item.area}</span>
                    <Pill tone={PRIORITY_TONE[item.priority] || "neutral"}>{t(PRIORITY_LABEL[item.priority] || item.priority)}</Pill>
                  </div>
                  {item.issue && <p className="text-[#5A6B6E]">{item.issue}</p>}
                  {item.action && <p className="font-semibold text-[#06424B]">{item.action}</p>}
                </div>
              </li>
            ))}
          </ul>
        </>
      )}

      <Notes data={data} />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Roles & Pay
// ---------------------------------------------------------------------------

function RolesView({ data: reply }) {
  const { t } = useTranslation("ui");
  const data = reply || {};
  const roadmaps = data.careerRoadmaps;
  // careerRoadmaps first; suggestedRoles only when the reply has no roadmaps.
  const roles = careerRoleList(data);
  const skills = data.skillSuggestions || [];
  const courses = data.recommendedCourses || [];

  if (!hasCareerData(data)) {
    return (
      <>
        <Empty icon={BriefcaseBusiness} title={t("No role suggestions yet")} text={t("Roles and pay appear once your enrolled courses point to a career path. You can still ask a question below.")} />
        <OpenPageButton to="/student/career/skill-gap" icon={Scale}>{t("Open Skill Gap & Salary Comparison")}</OpenPageButton>
      </>
    );
  }

  const bandSources = [...new Set(roles.flatMap((role) => (role.salaries || []).map((band) => [band.source, band.dataYear].filter(Boolean).join(" · "))).filter(Boolean))];

  return (
    <div>
      {roles.length > 0 && (
        <>
          <Heading>{t("Career roles")}</Heading>
          <ul className="space-y-2">
            {roles.map((role, index) => {
              const headline = salaryHeadline(role.salaries?.[0], t);
              // Readiness bar only when the roadmap for the same role reports progress.
              const progress = role.progressPercentage ?? (roadmaps || []).find((item) => sameRole(item.role, role.role))?.progressPercentage;
              const skillsLeft = Array.isArray(role.skillsLeft) ? role.skillsLeft.length : null;
              // Roadmap steps are the role's required skills; completed steps are the matched ones.
              const required = role.steps.map((step) => step.skill).filter(Boolean);
              const matched = role.steps.filter((step) => step.status === "completed").map((step) => step.skill).filter(Boolean);
              return (
                <li key={`${role.role}-${index}`} className="rounded-xl border border-[#E3ECED] px-3 py-2.5">
                  <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-0.5">
                    <p className="min-w-0 break-words text-[13px] font-bold leading-5 text-[#1F2933]">{role.role}</p>
                    {headline ? (
                      <p className="ml-auto text-right text-[12px] font-extrabold leading-5 text-[#06424B]">{headline}</p>
                    ) : (
                      <p className="ml-auto text-right text-[11px] leading-5 text-[#8A9B9E]">{t("Salary data currently unavailable")}</p>
                    )}
                  </div>

                  {typeof progress === "number" && (
                    <div className="mt-2 flex items-center gap-2">
                      <div className="flex-1"><Bar value={progress} label={t("{{role}} progress", { role: role.role })} /></div>
                      <span className="text-[11px] font-bold text-[#06424B]">{pct(progress)}</span>
                    </div>
                  )}
                  {required.length > 0 ? (
                    <p data-role-skills className="mt-1.5 text-[11px] font-semibold text-[#5A6B6E]">
                      {t("Required skills: {{count}}", { count: required.length })} · {t("Matched: {{count}}", { count: matched.length })} · {t("Skill gap: {{count}}", { count: skillsLeft ?? 0 })}
                    </p>
                  ) : skillsLeft != null && (
                    <p className="mt-1.5 text-[11px] font-semibold text-[#5A6B6E]">
                      {skillsLeft === 0 ? t("No skills left for this role") : t("Skills left: {{count}}", { count: skillsLeft })}
                    </p>
                  )}

                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    {role.fit && <Pill tone="teal">{role.fit}</Pill>}
                    {role.status && <Pill tone={role.status === "ready" ? "success" : role.status === "in_progress" ? "gold" : "neutral"}>{t(ROLE_STATUS_LABEL[role.status] || role.status)}</Pill>}
                    {(role.basedOnCourses || []).map((name) => <Pill key={`c-${name}`} tone="solid">{name}</Pill>)}
                    {matched.map((skill) => <Pill key={`m-${skill}`} tone="success"><span className="sr-only">{t("Matched")}: </span>✓ {skill}</Pill>)}
                    {(role.skillsLeft || []).map((skill) => <Pill key={`s-${skill}`} tone="neutral"><span className="sr-only">{t("Missing")}: </span>{skill}</Pill>)}
                  </div>

                  {role.summary && <p className="mt-2 text-xs leading-5 text-[#2F3E46]">{role.summary}</p>}
                  {role.reason && <p className="mt-2 text-xs leading-5 text-[#5A6B6E]">{role.reason}</p>}

                  {role.salaries?.length > 0 && (
                    <details className="group mt-1.5">
                      <summary className="inline-flex cursor-pointer list-none items-center gap-1 rounded text-[11px] font-bold text-[#06424B] hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FFAB0B]/50">
                        <ChevronRight size={12} className="transition-transform group-open:rotate-90" aria-hidden="true" />
                        {t("Wage details")}
                      </summary>
                      <SalaryList salaries={role.salaries} />
                    </details>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}

      {skills.length > 0 && (
        <>
          <Heading>{t("Skills to learn next")}</Heading>
          <ul className="space-y-2">
            {skills.map((item, index) => (
              <li key={`${item.skill}-${index}`} className="flex gap-2.5 text-xs leading-5">
                <TrendingUp size={14} className="mt-0.5 shrink-0 text-[#06424B]" aria-hidden="true" />
                <div className="min-w-0">
                  <p>
                    <span className="font-bold text-[#1F2933]">{item.skill}</span>
                    {item.targetRole ? <span className="text-[#718589]"> · {item.targetRole}</span> : null}
                  </p>
                  {item.reason && <p className="text-[#5A6B6E]">{item.reason}</p>}
                  {item.matchingCourseName && <p className="text-[11px] text-[#718589]">{t("Course")}: {item.matchingCourseName}</p>}
                </div>
              </li>
            ))}
          </ul>
        </>
      )}

      {courses.length > 0 && (
        <>
          <Heading>{t("Recommended courses")}</Heading>
          <ul className="space-y-2">
            {courses.map((item, index) => (
              <li key={`${item.courseName}-${index}`} className="flex gap-2.5 text-xs leading-5">
                <BookOpenCheck size={14} className="mt-0.5 shrink-0 text-[#06424B]" aria-hidden="true" />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-bold text-[#1F2933]">{item.courseName}</span>
                    {item.availableOnPlatform ? <Pill tone="success">{t("On Skill Next")}</Pill> : <Pill tone="neutral">{t("External")}</Pill>}
                  </div>
                  {item.reason && <p className="text-[#5A6B6E]">{item.reason}</p>}
                  {item.unlocksRoles?.length > 0 && <p className="text-[11px] text-[#718589]">{t("Unlocks")}: {item.unlocksRoles.join(", ")}</p>}
                </div>
              </li>
            ))}
          </ul>
        </>
      )}

      {bandSources.length > 0 && (
        <p className="mt-4 text-[11px] leading-5 text-[#718589]">
          {t("Pay shows official occupational wages, not job offers.")} {t("Source")}: {bandSources.join("; ")}
        </p>
      )}
      <OpenPageButton to="/student/career/skill-gap" icon={Scale}>{t("Open Skill Gap & Salary Comparison")}</OpenPageButton>
      <Notes data={data} />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Roadmaps
// ---------------------------------------------------------------------------

function RoadmapsView({ data: reply }) {
  const { t } = useTranslation("ui");
  const data = reply || {};
  const roadmaps = data.careerRoadmaps || [];

  if (!roadmaps.length) {
    return (
      <>
        <Empty icon={Route} title={t("No roadmaps yet")} text={t("Roadmaps appear once your enrolled courses point to a career path. You can still ask a question below.")} />
        <OpenPageButton to="/student/career/roadmap" icon={Route}>{t("Open Career Roadmap Visualizer")}</OpenPageButton>
      </>
    );
  }

  return (
    <div>
      <ul className="space-y-2.5">
        {roadmaps.map((roadmap, index) => {
          const { steps, current, next, remaining } = roadmapStages(roadmap);
          const progress = typeof roadmap.progressPercentage === "number" ? roadmap.progressPercentage : null;
          return (
            <li key={`${roadmap.role}-${index}`} className="rounded-xl border border-[#E3ECED] px-3 py-2.5">
              <div className="flex items-start justify-between gap-3">
                <p className="min-w-0 text-[13px] font-bold leading-5 text-[#1F2933]">{roadmap.role}</p>
                {progress != null && <Pill tone={progress > 0 ? "accent" : "neutral"} className="shrink-0">{pct(progress)}</Pill>}
              </div>
              {progress != null && (
                <div className="mt-2">
                  <Bar value={progress} tone="gold" label={t("{{role}} progress", { role: roadmap.role })} />
                </div>
              )}

              {steps.length > 0 && (
                <ol className="mt-2.5 flex flex-wrap items-center gap-1" aria-label={t("Learning sequence")}>
                  {steps.map((step, stepIndex) => (
                    <li key={`${step.order}-${step.skill}`} className="flex items-center gap-1">
                      <span
                        className={cx("inline-flex h-6 items-center rounded-full px-2.5 text-[11px] font-bold", STEP_CHIP[step.status] || STEP_CHIP.upcoming)}
                        title={t(STEP_LABEL[step.status] || step.status)}
                      >
                        {step.skill}
                        <span className="sr-only"> ({t(STEP_LABEL[step.status] || step.status)})</span>
                      </span>
                      {stepIndex < steps.length - 1 && <ChevronRight size={12} className="text-[#9AAAAD]" aria-hidden="true" />}
                    </li>
                  ))}
                </ol>
              )}

              {steps.length > 0 && (
                <dl className="mt-2 grid grid-cols-3 gap-2 text-[11px]">
                  <div className="min-w-0">
                    <dt className="text-[#718589]">{t("Current skill")}</dt>
                    <dd className="break-words font-bold text-[#1F2933]">{current?.skill || "—"}</dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="text-[#718589]">{t("Next skill")}</dt>
                    <dd className="break-words font-bold text-[#06424B]">{next?.skill || "—"}</dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="text-[#718589]">{t("Milestones left")}</dt>
                    <dd className="font-bold text-[#1F2933]">{remaining}</dd>
                  </div>
                </dl>
              )}

              {(roadmap.matchReason || roadmap.summary) && (
                <p className="mt-2 text-xs leading-5 text-[#5A6B6E]">{roadmap.matchReason || roadmap.summary}</p>
              )}

              {(steps.length > 0 || roadmap.salaries?.length > 0) && (
                <details className="group mt-1.5">
                  <summary className="inline-flex cursor-pointer list-none items-center gap-1 rounded text-[11px] font-bold text-[#06424B] hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FFAB0B]/50">
                    <ChevronRight size={12} className="transition-transform group-open:rotate-90" aria-hidden="true" />
                    {t("Roadmap details")}
                  </summary>
                  {roadmap.summary && roadmap.matchReason && <p className="mt-2 text-xs leading-5 text-[#2F3E46]">{roadmap.summary}</p>}
                  <ol className="mt-2 space-y-2">
                    {steps.map((step) => (
                      <li key={`${step.order}-${step.skill}`} className="flex gap-2.5">
                        <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#E8F0F1] text-[10px] font-bold text-[#06424B]">{step.order}</span>
                        <div className="min-w-0 text-xs leading-5">
                          <p>
                            <span className="font-bold text-[#1F2933]">{step.skill}</span>
                            <span className="text-[#718589]"> · {t(STEP_LABEL[step.status] || step.status)}</span>
                          </p>
                          {step.description && <p className="text-[#5A6B6E]">{step.description}</p>}
                          {(step.enrolledCourseName || step.catalogCourseName) && (
                            <p className="text-[11px] text-[#718589]">{t("Course")}: {step.enrolledCourseName || step.catalogCourseName}</p>
                          )}
                        </div>
                      </li>
                    ))}
                  </ol>
                  <SalaryList salaries={roadmap.salaries} note={roadmap.salaryNote} />
                </details>
              )}
            </li>
          );
        })}
      </ul>
      <OpenPageButton to="/student/career/roadmap" icon={ArrowRight}>{t("Open Career Roadmap Visualizer")}</OpenPageButton>
      <Notes data={data} />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Panel
// ---------------------------------------------------------------------------

export default function CareerInsightPanel({ id }) {
  const { t } = useTranslation("ui");
  const { tab, course, analysis: entry } = useCareerInsights();
  // The shared analysis stays as received; the views get it in the selected language.
  const data = useChatbotDisplay(entry.data);
  const refresh = () => loadCareerAnalysis({ force: true });

  // One request when the assistant opens; tab changes only switch the view.
  // Kept current while open (watchCareerAnalysis).
  useEffect(() => watchCareerAnalysis(), []);

  let body;
  if (entry.status === "error") {
    body = (
      <div role="alert" className="flex flex-col items-center px-3 py-6 text-center">
        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#FDF0F0] text-[#B03A3A]">
          <AlertCircle size={18} aria-hidden="true" />
        </span>
        <p className="mt-2.5 text-[13px] font-bold text-[#1F2933]">{t("This information could not be loaded")}</p>
        <p className="mt-1 max-w-xs text-xs leading-5 text-[#5A6B6E]">{t(entry.error)}</p>
        {entry.errorStatus !== 401 && (
          <button
            type="button"
            onClick={refresh}
            className="mt-3 inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#D5E0E2] bg-white px-3 !text-xs !font-bold text-[#06424B] hover:border-[#06424B] focus:outline-none focus-visible:ring-4 focus-visible:ring-[#FFAB0B]/35"
          >
            <RotateCcw size={13} aria-hidden="true" />
            {t("Try again")}
          </button>
        )}
      </div>
    );
  } else if (entry.status !== "ready") {
    body = (
      <div aria-busy="true" className="space-y-3">
        <p className="flex items-center gap-2 text-xs font-semibold text-[#5A6B6E]">
          <Sparkles size={13} className="animate-pulse text-[#D18F00] motion-reduce:animate-none" aria-hidden="true" />
          {t("Loading your career analysis…")}
        </p>
        <div className="grid grid-cols-3 gap-2">
          {[0, 1, 2].map((index) => <span key={index} className="h-[74px] animate-pulse rounded-xl bg-[#EEF3F4] motion-reduce:animate-none" />)}
        </div>
        {[0, 1, 2].map((index) => <span key={index} className="block h-12 animate-pulse rounded-xl bg-[#F1F5F5] motion-reduce:animate-none" />)}
      </div>
    );
  } else if (tab === "performance") {
    body = <PerformanceView data={data} course={course} />;
  } else if (tab === "roles") {
    body = <RolesView data={data} />;
  } else {
    body = <RoadmapsView data={data} />;
  }

  return (
    <section
      id={id}
      role="tabpanel"
      aria-labelledby={`career-insight-tab-${tab}`}
      aria-busy={entry.status === "loading"}
      data-insight-panel={tab}
      className="relative"
    >
      {entry.status === "ready" && (
        <div className="absolute -right-1 -top-1 z-10 flex flex-col items-center gap-1">
        <button
          type="button"
          onClick={refresh}
          aria-label={t("Refresh")}
          title={t("Refresh")}
          className="flex h-7 w-7 items-center justify-center rounded-lg text-[#718589] hover:bg-[#EEF3F4] hover:text-[#06424B] focus:outline-none focus-visible:ring-4 focus-visible:ring-[#FFAB0B]/35"
        >
          <RefreshCw size={13} aria-hidden="true" />
        </button>
        {/* Reads the analysis summary (data.answer, shown on Performance) aloud. */}
        {tab === "performance" && <SpeakButton id="insight-analysis" text={studentText(data?.answer)} />}
        </div>
      )}
      <div className={entry.status === "ready" ? "pr-6" : undefined}>{body}</div>
    </section>
  );
}
