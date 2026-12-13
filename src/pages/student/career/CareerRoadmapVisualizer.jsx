// Career Roadmap Visualizer — /student/career/roadmap
// Data: the same careerRoadmaps section the assistant's Roadmaps tab uses
// (POST /api/chatbot/ask through careerInsightsStore: cached per student for
// the session, shown at once and refreshed in the background when out of date).
// Wage bands are Canada Job Bank occupational wages as returned by the API;
// nothing is estimated. ?role= keeps the selected role in the URL.
//
// Explore careers: a student can also explore any career (also outside their
// enrolled courses). ?career= holds it in the URL; its information comes from
// POST /api/chatbot/career-path (careerPathStore) and is shown in the same
// roadmap, milestone and salary panels. Clearing it returns to the
// course-based roadmaps.

import { useEffect, useId, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { AlertCircle, ArrowLeft, ArrowRight, BookOpenCheck, CheckCircle2, Clock3, Compass, Loader2, MessageCircleQuestion, RefreshCw, Route, Search, TrendingUp, Zap } from "lucide-react";

import StudentPageHeader from "../../../components/student/StudentPageHeader";
import { Btn, Card, cx, PageShell } from "../../../components/student/ui";
import { CAREER_PATH_MAX_LENGTH } from "../../../api/chatbot.api";
import { STEP_LABEL, studentText } from "./assistant/answerFormat";
import { cadAmount, formatCadRange, periodLabel } from "./canadaMarket";
import { loadCareerAnalysis, useCareerInsights, watchCareerAnalysis } from "./assistant/careerInsightsStore";
import { getUserId } from "../../../services/authSession";
import { readStudentCache, writeStudentCache } from "../../../services/studentSessionCache";
import { careerValidation, clearExploredCareer, exploreCareer, normalizeCareer, useCareerPath } from "./assistant/careerPathStore";
import { setAssistantDraft } from "./assistant/careerAssistantStore";
import { openCareerAssistant } from "./assistant/assistantPanelStore";
import { AnswerText } from "./assistant/AssistantAnswer";
import { useChatbotDisplay } from "./assistant/useChatbotDisplay";
import { bandScale, careerRoleList, roadmapStages, sameRole, scalePosition } from "./assistant/insightFormat";
import { Pill } from "./assistant/Pill";
import StartingJourney from "./StartingJourney";
import { isStartingStudent } from "./startingJourneyPlan";
import { DOCK_GUTTER } from "../../../components/student/floatingDock";

const STEP_STYLE = {
  completed: { icon: CheckCircle2, circle: "bg-[#06424B] text-white", pill: "solid" },
  in_progress: { icon: Zap, circle: "bg-[#FFAB0B] text-[#06424B]", pill: "accent" },
  next: { icon: ArrowRight, circle: "border border-[#06424B] bg-white text-[#06424B]", pill: "teal" },
  upcoming: { icon: Clock3, circle: "bg-[#EEF3F4] text-[#607A7E]", pill: "neutral" },
};

const pct = (value) => `${Math.round(value * 10) / 10}%`;

// Room below the last card so the floating Quick actions / AI assistant buttons never cover it.
const floatClearance = <div className="h-24 sm:h-20" aria-hidden="true" />;

// Page frame for every state: tablet and desktop keep a right gutter so cards,
// milestones and salary bands never sit under the floating action dock.
function Shell({ children }) {
  return (
    <PageShell max="max-w-[1200px]">
      <div className={DOCK_GUTTER}>{children}</div>
    </PageShell>
  );
}

function PanelTitle({ children, right }) {
  return (
    <div className="mb-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
      <h2 className="flex items-center gap-2 text-[15px] font-bold text-[#06424B]">
        <span className="h-4 w-1 rounded-full bg-[#FFAB0B]" aria-hidden="true" />
        {children}
      </h2>
      {right}
    </div>
  );
}

function StateCard({ icon: Icon, title, text, action, alert }) {
  return (
    <Card className="flex flex-col items-center px-6 py-10 text-center" role={alert ? "alert" : undefined}>
      <span className={cx("flex h-12 w-12 items-center justify-center rounded-full", alert ? "bg-[#FDF0F0] text-[#B03A3A]" : "bg-[#EEF3F4] text-[#607A7E]")}>
        <Icon size={22} aria-hidden="true" />
      </span>
      <p className="mt-3 text-[15px] font-bold text-[#1F2933]">{title}</p>
      {text && <p className="mt-1 max-w-md text-[13px] leading-5 text-[#5A6B6E]">{text}</p>}
      {action}
    </Card>
  );
}

// ---- Loading skeleton -------------------------------------------------------
// Mirrors the loaded layout (overview section, role cards, milestone path and
// salary bands) with the same containers, so content replaces it without shifts.

const SKELETON_CSS = `
@keyframes crv-shimmer { from { background-position: 100% 0; } to { background-position: 0 0; } }
.crv-bone { background-size: 300% 100%; animation: crv-shimmer 1.8s ease-in-out infinite; }
.crv-bone-light { background-image: linear-gradient(90deg, #EEF3F4 0%, #EEF3F4 38%, #F8FAFA 50%, #EEF3F4 62%, #EEF3F4 100%); }
.crv-bone-dark { background-image: linear-gradient(90deg, rgba(255,255,255,.09) 0%, rgba(255,255,255,.09) 38%, rgba(255,255,255,.18) 50%, rgba(255,255,255,.09) 62%, rgba(255,255,255,.09) 100%); }
.crv-bone-gold { background-image: linear-gradient(90deg, rgba(255,171,11,.28) 0%, rgba(255,171,11,.28) 38%, rgba(255,171,11,.45) 50%, rgba(255,171,11,.28) 62%, rgba(255,171,11,.28) 100%); }
.crv-bone-teal { background-image: linear-gradient(90deg, rgba(6,66,75,.16) 0%, rgba(6,66,75,.16) 38%, rgba(6,66,75,.28) 50%, rgba(6,66,75,.16) 62%, rgba(6,66,75,.16) 100%); }
@media (prefers-reduced-motion: reduce) { .crv-bone { animation: none; background-position: 50% 0; } }
`;

function Bone({ tone = "light", className }) {
  return <span className={cx("crv-bone block", `crv-bone-${tone}`, className)} />;
}

const SKELETON_STEPS = [
  { title: "w-40", text: "w-11/12", pill: "w-16" },
  { title: "w-48", text: "w-4/5", pill: "w-20", next: true },
  { title: "w-36", text: "w-3/4", pill: "w-16" },
  { title: "w-44", text: "w-2/3", pill: "w-16" },
];

const SKELETON_BANDS = [
  { title: "w-36", left: "8%", width: "46%" },
  { title: "w-44", left: "22%", width: "52%" },
  { title: "w-32", left: "38%", width: "50%" },
];

function RoadmapOverviewSkeleton() {
  return (
    <section className="relative overflow-hidden rounded-[20px] bg-[#06424B] px-5 pb-6 pt-5 text-white shadow-[0_8px_22px_rgba(6,66,75,0.12)] sm:px-7 sm:pb-7 sm:pt-6" aria-hidden="true">
      <style>{SKELETON_CSS}</style>
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1 bg-[#FFAB0B]" />

      <div className="flex items-start justify-between gap-4">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <span className="h-6 w-1 shrink-0 rounded-full bg-[#FFAB0B]" />
          <Bone tone="dark" className="h-6 w-56 max-w-[70%] rounded-md" />
        </div>
        <Bone tone="gold" className="mt-0.5 h-6 w-28 shrink-0 rounded-full" />
      </div>

      <div className="pl-4">
        <div className="mt-3 max-w-3xl space-y-2">
          <Bone tone="dark" className="h-3 w-full rounded" />
          <Bone tone="dark" className="h-3 w-4/5 rounded" />
        </div>
        <div className="mt-4 flex max-w-3xl items-center gap-2">
          <Bone tone="gold" className="h-4 w-4 shrink-0 rounded" />
          <Bone tone="dark" className="h-3 w-64 max-w-full rounded" />
        </div>
      </div>

      <div className="mt-5 border-t border-white/10 pt-5">
        <div className="-mx-2 -my-1 flex gap-3 overflow-hidden px-2 py-1.5 md:mx-0 md:grid md:grid-cols-[repeat(auto-fill,minmax(190px,1fr))] md:px-0">
          {[0, 1, 2].map((index) => (
            <div
              key={index}
              className={cx(
                "flex min-h-[76px] w-[min(230px,72vw)] shrink-0 flex-col justify-between gap-2 rounded-xl border px-4 py-3 md:w-auto md:min-w-0",
                index === 0 ? "border-[#FFAB0B]/50 bg-white/[0.08]" : "border-white/10 bg-white/[0.05]"
              )}
            >
              <Bone tone="dark" className={cx("h-3.5 rounded", index === 1 ? "w-3/5" : "w-4/5")} />
              <Bone tone={index === 0 ? "gold" : "dark"} className="h-3 w-2/5 rounded" />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function RoadmapDetailsSkeleton() {
  const { t } = useTranslation("ui");
  return (
    <div className="mt-4 grid gap-4 lg:grid-cols-[1.35fr_1fr] lg:items-start" aria-hidden="true">
      {/* MILESTONES */}
      <Card className="p-4 sm:p-5">
        <PanelTitle right={<Bone className="h-3.5 w-28 rounded" />}>{t("Skill milestone path")}</PanelTitle>

        {/* Path visual: skill nodes joined by arrows, as in the loaded "A → B → C" line. */}
        <div className="mb-2.5 flex flex-wrap items-center gap-1.5">
          {["w-16", "w-20", "w-14", "w-24"].map((width, index) => (
            <span key={width} className="flex items-center gap-1.5">
              {index > 0 && <ArrowRight size={11} className="text-[#C9D6D8]" />}
              <Bone className={cx("h-3 rounded", width)} />
            </span>
          ))}
        </div>
        <div className="mb-3 h-1.5 overflow-hidden rounded-full bg-[#E5ECEE]">
          <Bone tone="gold" className="h-full w-1/3 rounded-full" />
        </div>

        <ol className="space-y-2">
          {SKELETON_STEPS.map((step, index) => (
            <li key={index} className={cx("flex items-start gap-2.5 rounded-lg border px-3 py-2.5", step.next ? "border-[#F2CD7A]/70 bg-[#FFFBF1]" : "border-[#E9EFF0] bg-white")}>
              <Bone tone={index === 0 ? "teal" : step.next ? "gold" : "light"} className="h-7 w-7 shrink-0 rounded-full" />
              <div className="min-w-0 flex-1">
                <div className="flex min-h-7 items-center justify-between gap-2">
                  <Bone className={cx("h-3.5 max-w-[65%] rounded", step.title)} />
                  <Bone tone={step.next ? "gold" : "light"} className={cx("h-5 shrink-0 rounded-full", step.pill)} />
                </div>
                <Bone className={cx("mt-1 h-3 rounded", step.text)} />
                <Bone className="mt-1.5 h-2.5 w-1/3 rounded" />
              </div>
            </li>
          ))}
        </ol>
      </Card>

      {/* PAY */}
      <Card className="p-4 sm:p-5">
        <PanelTitle right={<Bone className="h-5 w-28 rounded-full" />}>{t("Salary range breakdown")}</PanelTitle>
        <ul className="space-y-2">
          {SKELETON_BANDS.map((band, index) => (
            <li key={index} className="rounded-lg border border-[#E9EFF0] px-3 py-2.5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <Bone className={cx("h-3.5 max-w-full rounded", band.title)} />
                  <Bone className="mt-1.5 h-2.5 w-24 rounded" />
                </div>
                <Bone tone="gold" className="h-3.5 w-24 shrink-0 rounded" />
              </div>
              <div className="relative mt-2 h-1.5 rounded-full bg-[#E5ECEE]">
                <span className="crv-bone crv-bone-teal absolute inset-y-0 rounded-full" style={{ left: band.left, width: band.width }} />
              </div>
              <div className="mt-1.5 flex items-center justify-between gap-3">
                <Bone className="h-2.5 w-16 rounded" />
                <Bone className="h-2.5 w-16 rounded" />
              </div>
            </li>
          ))}
        </ul>
        <div className="mt-3 space-y-1.5 border-t border-[#EEF3F4] pt-2.5">
          <Bone className="h-2.5 w-4/5 rounded" />
          <Bone className="h-2.5 w-1/2 rounded" />
        </div>
      </Card>
    </div>
  );
}

function bandRange(band, t) {
  if (!band || typeof band.minCad !== "number" || typeof band.maxCad !== "number") return "";
  return formatCadRange(band.minCad, band.maxCad, band.period, t);
}

/**
 * Compact career search under the page heading (POST /api/chatbot/career-path).
 * Focusing it opens a dropdown: the typed career first, then career names the
 * backend already returned for this student (suggestions); any career can be typed.
 */
function CareerSearch({ career, loading, suggestions, onExplore, onBack, className }) {
  const { t } = useTranslation("ui");
  const inputId = useId();
  const listId = useId();
  const helpId = useId();
  const introId = useId();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [validation, setValidation] = useState("");

  const typed = normalizeCareer(query);
  const matches = suggestions
    .filter((name) => !typed || name.toLowerCase().includes(typed.toLowerCase()))
    .filter((name) => !career || !sameRole(name, career))
    .slice(0, 6);
  const options = [
    ...(typed.length >= 2 && !matches.some((name) => sameRole(name, typed)) ? [{ value: typed, typed: true }] : []),
    ...matches.map((name) => ({ value: name, typed: false })),
  ];
  const expanded = open && options.length > 0;

  const choose = (value) => {
    const message = careerValidation(value);
    setValidation(message ? t(message) : "");
    if (message) return;
    onExplore(normalizeCareer(value));
    setQuery("");
    setOpen(false);
    setActive(-1);
  };

  const submit = (event) => {
    event.preventDefault();
    choose(expanded && active >= 0 ? options[active].value : query);
  };

  const onKeyDown = (event) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!options.length) return;
      setOpen(true);
      const step = event.key === "ArrowDown" ? 1 : -1;
      setActive((index) => (index + step + options.length + (index < 0 && step < 0 ? 1 : 0)) % options.length);
    } else if (event.key === "Escape" && open) {
      event.preventDefault();
      setOpen(false);
      setActive(-1);
    }
  };

  return (
    <Card className={cx("relative z-30 flex scroll-mt-4 flex-col gap-3 p-4 sm:p-5", className)} data-career-search>
      <div>
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
          <h2 className="flex items-center gap-2 text-[15px] font-bold text-[#06424B]">
            <span className="h-4 w-1 rounded-full bg-[#FFAB0B]" aria-hidden="true" />
            {t("Explore Career Opportunities")}
          </h2>
          {career && (
            <span className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-[12px] leading-5">
              <span className="min-w-0 break-words font-semibold text-[#2F4A4E]">{t("Exploring: {{career}}", { career })}</span>
              <button type="button" onClick={onBack} className="inline-flex items-center gap-1 rounded !text-[12px] !font-bold text-[#06424B] hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FFAB0B]">
                <ArrowLeft size={13} aria-hidden="true" />
                {t("My course roadmaps")}
              </button>
            </span>
          )}
        </div>
        <p id={introId} className="mt-1 pl-3 text-[13px] leading-5 text-[#5A6B6E]">
          {t("Explore careers beyond your enrolled courses: roadmap, skills and yearly pay.")}
        </p>
      </div>

      <form onSubmit={submit} role="search" aria-label={t("Explore careers")} className="relative w-full">
        <label htmlFor={inputId} className="sr-only">{t("Explore careers")}</label>
        <div
          className={cx(
            "group flex h-12 items-center gap-1 rounded-xl border bg-white pl-4 pr-1.5 shadow-[0_1px_2px_rgba(6,66,75,0.05)] transition-[border-color,box-shadow] duration-200",
            validation
              ? "border-[#E3A3A3] focus-within:shadow-[0_0_0_4px_rgba(227,163,163,0.25)]"
              : "border-[#D5E4E2] hover:border-[#A4BABC] hover:shadow-[0_2px_8px_rgba(6,66,75,0.07)] focus-within:border-[#06424B] focus-within:shadow-[0_0_0_4px_rgba(255,171,11,0.22)]"
          )}
        >
          {loading ? (
            <Loader2 size={18} className="shrink-0 animate-spin text-[#06424B] motion-reduce:animate-none" aria-hidden="true" />
          ) : (
            <Search size={18} className="shrink-0 text-[#6C8589] transition-colors duration-200 group-focus-within:text-[#06424B]" aria-hidden="true" />
          )}
          <input
            id={inputId}
            type="text"
            role="combobox"
            value={query}
            maxLength={CAREER_PATH_MAX_LENGTH}
            autoComplete="off"
            aria-autocomplete="list"
            aria-expanded={expanded}
            aria-controls={listId}
            aria-activedescendant={expanded && active >= 0 ? `${listId}-${active}` : undefined}
            aria-invalid={Boolean(validation) || undefined}
            aria-describedby={validation ? `${introId} ${helpId}` : introId}
            onFocus={() => setOpen(true)}
            onBlur={() => {
              setOpen(false);
              setActive(-1);
            }}
            onChange={(event) => {
              setQuery(event.target.value);
              setOpen(true);
              setActive(-1);
              if (validation) setValidation("");
            }}
            onKeyDown={onKeyDown}
            placeholder={t("Search careers, e.g. AI Engineer")}
            className="h-full min-w-0 flex-1 bg-transparent px-2.5 !text-sm text-[#1F2933] outline-none placeholder:truncate placeholder:text-[#6F8689] focus-visible:!shadow-none focus-visible:!outline-none"
          />
          <button
            type="submit"
            disabled={loading}
            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-[#06424B] px-4 sm:px-5 !text-[13px] !font-bold text-white shadow-[0_1px_2px_rgba(6,66,75,0.2)] transition-[background-color,transform] duration-200 hover:bg-[#0A5560] active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-60 disabled:active:scale-100 focus:outline-none focus-visible:ring-4 focus-visible:ring-[#FFAB0B]/35 motion-reduce:transition-none"
          >
            {t("Explore")}
            <ArrowRight size={14} className="hidden shrink-0 sm:block" aria-hidden="true" />
          </button>
        </div>

        <ul
          id={listId}
          role="listbox"
          aria-label={t("Career suggestions")}
          hidden={!expanded}
          className="absolute inset-x-0 top-full mt-2 max-h-72 overflow-y-auto rounded-xl border border-[#E3ECED] bg-white p-1.5 shadow-[0_12px_32px_rgba(6,66,75,0.12)]"
        >
          {options.map((option, index) => (
            <li
              key={`${option.typed ? "typed" : "suggested"}-${option.value}`}
              id={`${listId}-${index}`}
              role="option"
              aria-selected={index === active}
              onMouseDown={(event) => event.preventDefault()}
              onMouseEnter={() => setActive(index)}
              onClick={() => choose(option.value)}
              className={cx(
                "flex cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2.5 text-[13px] leading-5 text-[#1F2933] transition-colors duration-150",
                index === active ? "bg-[#EEF3F4]" : "hover:bg-[#F4F7F7]"
              )}
            >
              {option.typed ? <Search size={14} className="shrink-0 text-[#718589]" aria-hidden="true" /> : <Compass size={14} className="shrink-0 text-[#B27B20]" aria-hidden="true" />}
              <span className="min-w-0 break-words">{option.typed ? t("Explore “{{career}}”", { career: option.value }) : option.value}</span>
              {!option.typed && index === options.findIndex((item) => !item.typed) && (
                <span className="ml-auto shrink-0 text-[10px] font-bold uppercase tracking-wide text-[#8A9B9E]">{t("Suggested")}</span>
              )}
            </li>
          ))}
        </ul>
      </form>

      {validation && (
        <p id={helpId} role="alert" className="-mt-1 px-1 text-[12px] font-semibold leading-5 text-[#A12C2C]">{validation}</p>
      )}
    </Card>
  );
}

/** Extra information about an explored career: the API's answer, skills to learn and related courses. */
function CareerDetails({ data, role }) {
  const { t } = useTranslation("ui");
  const skills = (Array.isArray(data?.skillSuggestions) ? data.skillSuggestions : []).filter(
    (item) => item?.skill && (!item.targetRole || !role || sameRole(item.targetRole, role.role))
  );
  const required = !skills.length && role?.skillsLeft?.length ? role.skillsLeft : [];
  const courses = (Array.isArray(data?.recommendedCourses) ? data.recommendedCourses : []).filter((item) => item?.courseName);
  const answer = studentText(data?.answer);

  const ask = () => {
    setAssistantDraft(t("What skills should I learn for a career as {{role}}?", { role: role?.role || "" }));
    openCareerAssistant();
  };

  if (!answer && !skills.length && !required.length && !courses.length && !role) return null;

  return (
    <Card className="mt-4 p-4 sm:p-5" data-career-details>
      <PanelTitle
        right={
          role && (
            <Btn size="sm" variant="outline" icon={MessageCircleQuestion} onClick={ask} className="!text-[12px] !font-bold">
              {t("Ask the AI Career Assistant")}
            </Btn>
          )
        }
      >
        {t("About this career")}
      </PanelTitle>

      {answer && <div className="text-[13px] leading-6 text-[#2F3E46]"><AnswerText text={answer} removed={data.nonCanadianSalariesRemoved} /></div>}

      {(skills.length > 0 || required.length > 0) && (
        <div className="mt-4">
          <p className="text-[11px] font-bold uppercase tracking-wide text-[#718589]">{t("Skills to learn")}</p>
          {skills.length > 0 ? (
            <ul className="mt-2 grid gap-2 sm:grid-cols-2">
              {skills.map((item, index) => (
                <li key={`${item.skill}-${index}`} className="rounded-xl border border-[#E3ECED] px-3.5 py-2.5">
                  <p className="text-[13px] font-bold text-[#1F2933]">{item.skill}</p>
                  {item.reason && <p className="mt-0.5 text-xs leading-5 text-[#5A6B6E]">{item.reason}</p>}
                  {item.matchingCourseName && <p className="mt-0.5 text-[11px] text-[#718589]">{t("Course")}: {item.matchingCourseName}</p>}
                </li>
              ))}
            </ul>
          ) : (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {required.map((skill) => <Pill key={skill} tone="neutral">{skill}</Pill>)}
            </div>
          )}
        </div>
      )}

      {courses.length > 0 && (
        <div className="mt-4">
          <p className="text-[11px] font-bold uppercase tracking-wide text-[#718589]">{t("Related courses")}</p>
          <ul className="mt-2 grid gap-3 md:grid-cols-2">
            {courses.map((item, index) => (
              <li key={`${item.courseName}-${index}`} className="flex gap-2.5 text-xs leading-5">
                <TrendingUp size={15} className="mt-0.5 shrink-0 text-[#06424B]" aria-hidden="true" />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[13px] font-bold text-[#1F2933]">{item.courseName}</span>
                    {item.availableOnPlatform ? <Pill tone="success" icon={BookOpenCheck}>{t("On Skill Next")}</Pill> : <Pill tone="neutral">{t("External")}</Pill>}
                  </div>
                  {item.reason && <p className="text-[#5A6B6E]">{item.reason}</p>}
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  );
}

// The course roadmap role the student last chose, kept per student for the
// session (services/studentSessionCache.js; removed on logout). The roadmap
// itself and its progress always come from the API: only the choice is kept.
const SELECTED_ROLE_CACHE = "careerSelectedRole";
const SELECTED_ROLE_VERSION = 1;

function readSelectedRole() {
  const entry = readStudentCache(SELECTED_ROLE_CACHE, getUserId(), SELECTED_ROLE_VERSION);
  return typeof entry?.data === "string" && entry.data ? entry.data : null;
}

function saveSelectedRole(role) {
  if (typeof role === "string" && role) writeStudentCache(SELECTED_ROLE_CACHE, getUserId(), SELECTED_ROLE_VERSION, role);
}

/** An explored career's roles in the roadmap shape the page uses (careerRoadmaps, or suggestedRoles without roadmaps). */
const exploredRoadmaps = (data) =>
  careerRoleList(data).map((item) => ({
    role: item.role,
    summary: item.summary,
    matchReason: item.reason,
    basedOnCourses: item.basedOnCourses,
    progressPercentage: item.progressPercentage,
    steps: item.steps,
    salaries: item.salaries,
    salaryNote: item.salaryNote,
    skillsLeft: item.skillsLeft,
  }));

function CareerRoadmapVisualizer() {
  const { t } = useTranslation("ui");
  // The shared full career analysis (one request, also used by the assistant tabs).
  const { analysis: entry } = useCareerInsights();
  // The reply in the selected language (the stored reply stays as received).
  const courseDisplay = useChatbotDisplay(entry.data);
  const [params, setParams] = useSearchParams();
  // Explored career (?career=), shown in place of the course-based roadmaps.
  const careerParam = normalizeCareer(params.get("career"));
  const exploring = Boolean(careerParam) && !careerValidation(careerParam);
  const path = useCareerPath();
  const pathDisplay = useChatbotDisplay(path.data);
  // The course roadmap role this student last chose (per-student session cache).
  const [savedRole, setSavedRole] = useState(() => readSelectedRole());

  // Loads the analysis and keeps it current while the page is open.
  useEffect(() => watchCareerAnalysis(), []);

  useEffect(() => {
    if (exploring) exploreCareer(careerParam);
    else clearExploredCareer();
  }, [exploring, careerParam]);

  // Leaving the page ends the exploration (cached replies are kept).
  useEffect(() => () => clearExploredCareer(), []);

  // The reply being shown: the explored career's, or the course-based analysis.
  const pathCurrent = exploring && path.career.toLowerCase() === careerParam.toLowerCase();
  const source = exploring
    ? {
        status: pathCurrent ? path.status : "loading",
        error: path.error,
        errorStatus: path.errorStatus,
        display: pathCurrent ? pathDisplay : null,
        refresh: () => exploreCareer(careerParam, { force: true }),
        refreshing: pathCurrent && path.refreshing,
        staleError: pathCurrent && path.status === "ready" ? path.error : "",
      }
    : {
        status: entry.status,
        error: entry.error,
        errorStatus: entry.errorStatus,
        display: courseDisplay,
        refresh: () => loadCareerAnalysis({ force: true }),
        // Background refresh with the saved roadmap still on screen.
        refreshing: entry.refreshing,
        // The last refresh failed; the saved roadmap stays visible.
        staleError: entry.status === "ready" ? entry.error : "",
      };
  const display = source.display;

  const roadmaps = exploring ? exploredRoadmaps(display) : display?.careerRoadmaps || [];
  // The role in the URL, otherwise the role this student last chose (course roadmaps only).
  const wantedRole = params.get("role") || (exploring ? null : savedRole);
  const found = roadmaps.findIndex((item) => item.role === wantedRole);
  const roadmap = roadmaps[found >= 0 ? found : 0];
  const exploreRoles = (display?.exploreRoles || []).filter((role) => typeof role === "string" && role);
  const refresh = source.refresh;

  // Choosing a career card scrolls (smoothly, once per click) to its updated
  // roadmap and salary details. Page loads and URL changes never scroll.
  const detailsRef = useRef(null);
  const scrollPending = useRef(false);
  const scrollToDetails = () => {
    const target = detailsRef.current;
    if (!target) return;
    const top = target.getBoundingClientRect().top;
    // Already near the top of the screen: no need to move.
    if (top >= 0 && top < window.innerHeight * 0.25) return;
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    target.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
  };
  const selectedRole = roadmap?.role;
  useEffect(() => {
    if (!scrollPending.current) return;
    scrollPending.current = false;
    // Effects run after the new role's details are in the DOM.
    scrollToDetails();
  }, [selectedRole]);
  const chooseCard = (role) => {
    if (role === selectedRole) {
      scrollToDetails();
      return;
    }
    scrollPending.current = true;
    selectRole(role);
  };

  const selectRole = (role) => {
    if (!exploring) {
      saveSelectedRole(role);
      setSavedRole(role);
    }
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        next.set("role", role);
        return next;
      },
      { replace: true }
    );
  };
  const explore = (career) => setParams({ career });
  const backToCourses = () => setParams({});

  // New student (no enrolments, no progress): the welcome view, without a Refresh button.
  const starting = !exploring && isStartingStudent(display);

  const header = (
    <>
      <StudentPageHeader
        title={t("Career Roadmap Visualizer")}
        subtitle={t("Explore role paths, next skills and pay ranges for the careers your courses lead to.")}
        actions={
          source.status === "ready" && !starting ? (
            <Btn
              size="sm"
              variant="outline"
              icon={RefreshCw}
              onClick={refresh}
              aria-busy={source.refreshing || undefined}
              className={cx("!text-[13px] !font-bold", source.refreshing && "[&>svg]:animate-spin motion-reduce:[&>svg]:animate-none")}
            >
              {t("Refresh")}
            </Btn>
          ) : null
        }
      />
      {/* Background refresh keeps the saved roadmap on screen; announced to screen readers only. */}
      {source.refreshing && <p className="sr-only" role="status">{t("Updating your roadmaps…")}</p>}
      {source.staleError && (
        <p className="mb-3 flex items-start gap-2 text-[13px] leading-5 text-[#5A6B6E]" role="status">
          <AlertCircle size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
          <span>{t("Showing your last saved roadmap.")} {t(source.staleError)}</span>
        </p>
      )}
    </>
  );

  // Search suggestions: only career names the backend returned for this student
  // (course roadmaps, suggested roles, roles to explore, and the explored career's).
  const suggestions = [courseDisplay, exploring ? pathDisplay : null].reduce((names, reply) => {
    if (!reply) return names;
    const roles = [...(reply.careerRoadmaps || []), ...(reply.suggestedRoles || [])].map((item) => item?.role);
    [...roles, ...(reply.exploreRoles || [])].forEach((name) => {
      if (typeof name === "string" && name.trim() && !names.some((known) => sameRole(known, name))) names.push(name.trim());
    });
    return names;
  }, []);

  const searchProps = {
    career: exploring ? careerParam : "",
    loading: exploring && source.status === "loading",
    suggestions,
    onExplore: explore,
    onBack: backToCourses,
  };
  // Above the content while there is no career overview (loading, error, no roadmap).
  const explorer = <CareerSearch {...searchProps} className="mb-4" />;

  if (source.status === "error") {
    return (
      <Shell>
        {header}
        {explorer}
        <StateCard
          alert
          icon={AlertCircle}
          title={exploring ? t("Career information for {{career}} could not be loaded", { career: careerParam }) : t("This information could not be loaded")}
          text={t(source.error)}
          action={source.errorStatus !== 401 && <Btn size="sm" variant="outline" icon={RefreshCw} onClick={refresh} className="mt-4 !text-[13px] !font-bold">{t("Try again")}</Btn>}
        />
      </Shell>
    );
  }

  if (source.status !== "ready") {
    return (
      <Shell>
        {header}
        {exploring && (
          <p className="mb-3 flex items-center gap-2 text-[13px] text-[#5A6B6E]" role="status">
            <Loader2 size={14} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />
            {t("Loading career information for {{career}}…", { career: careerParam })}
          </p>
        )}
        {!exploring && <p className="sr-only" role="status">{t("Loading your roadmaps…")}</p>}
        {/* Same order as the loaded page: overview, career search, milestones + salary. */}
        <RoadmapOverviewSkeleton />
        <CareerSearch {...searchProps} className="mt-4" />
        <RoadmapDetailsSkeleton />
        {floatClearance}
      </Shell>
    );
  }

  const moreRoles = exploreRoles.length > 0 && (
    <Card className="mt-4 p-4 sm:p-5">
      <PanelTitle>{t("More roles to explore")}</PanelTitle>
      <ul className="flex flex-wrap gap-2">
        {exploreRoles.map((role) => (
          <li key={role}>
            <button
              type="button"
              onClick={() => explore(role)}
              title={t("Explore {{career}}", { career: role })}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#D5E0E2] bg-[#F7FAFA] px-3 py-1.5 !text-xs !font-semibold text-[#435C64] transition-colors hover:border-[#06424B] hover:text-[#06424B] focus:outline-none focus-visible:ring-4 focus-visible:ring-[#FFAB0B]/35"
            >
              <Compass size={12} aria-hidden="true" />
              {role}
            </button>
          </li>
        ))}
      </ul>
    </Card>
  );

  // A student the backend reports with no enrolments and no roadmap progress
  // gets the starting-journey view instead of role cards at 0 %. Unknown or
  // failed data never lands here (see startingJourneyPlan.js), and explored
  // careers keep the normal roadmap view.
  if (starting) {
    return (
      <Shell>
        {header}
        <StartingJourney data={display} onExplore={explore} />
        <CareerSearch {...searchProps} className="mt-5" />
        {moreRoles}
        {floatClearance}
      </Shell>
    );
  }

  if (!roadmap) {
    return (
      <Shell>
        {header}
        {explorer}
        {exploring ? (
          <>
            <StateCard icon={Route} title={t("No roadmap was returned for {{career}}", { career: careerParam })} text={t("Try another career name, or ask the AI Career Assistant about it.")} />
            <CareerDetails data={display} role={null} />
          </>
        ) : (
          <StateCard icon={Route} title={t("No roadmaps yet")} text={t("Roadmaps appear once your enrolled courses point to a career path.")} />
        )}
        {moreRoles}
        {floatClearance}
      </Shell>
    );
  }

  const { steps, current, next, remaining } = roadmapStages(roadmap);
  const progress = typeof roadmap.progressPercentage === "number" ? roadmap.progressPercentage : null;
  const bands = (roadmap.salaries || []).filter((band) => typeof band.minCad === "number" && typeof band.maxCad === "number");
  const scale = bandScale(bands);
  const unit = bands[0] ? [t("Canada"), ["CAD", periodLabel(bands[0].period, t)].filter(Boolean).join(" ")].join(" · ") : "";
  const sources = [...new Set(bands.map((band) => [band.source, band.dataYear].filter(Boolean).join(" · ")).filter(Boolean))];

  return (
    <Shell>
      {header}

      {/* SELECTED ROLE */}
      <section className="relative overflow-hidden rounded-[20px] bg-[#06424B] px-5 pb-6 pt-5 text-white shadow-[0_8px_22px_rgba(6,66,75,0.12)] sm:px-7 sm:pb-7 sm:pt-6" aria-labelledby="roadmap-role">
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1 bg-[#FFAB0B]" />

        <div key={roadmap.role} className="motion-safe:animate-[moduleNoticeIn_0.35s_ease-out]">
          <div className="flex items-start justify-between gap-4">
            <div className="flex min-w-0 items-center gap-3">
              <span className="h-6 w-1 shrink-0 rounded-full bg-[#FFAB0B]" aria-hidden="true" />
              <h2 id="roadmap-role" className="break-words text-xl font-extrabold leading-7 tracking-tight sm:text-[22px]">{roadmap.role}</h2>
            </div>
            {progress != null && (
              <span className="mt-0.5 inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#FFAB0B] px-3 py-1 text-[12px] font-extrabold leading-4 tabular-nums text-[#06424B] shadow-[0_4px_12px_rgba(255,171,11,0.25)]">
                <CheckCircle2 size={13} strokeWidth={2.4} aria-hidden="true" />
                {t("{{value}} complete", { value: pct(progress) })}
              </span>
            )}
          </div>

          <div className="pl-4">
            {roadmap.summary && <p className="mt-2 max-w-3xl text-[13px] leading-6 text-white/75 sm:text-sm">{roadmap.summary}</p>}
            {roadmap.basedOnCourses?.length > 0 && (
              <p className="mt-3 flex max-w-3xl items-start gap-2 text-[12px] leading-5">
                <BookOpenCheck size={15} className="mt-0.5 shrink-0 text-[#FFAB0B]" aria-hidden="true" />
                <span className="min-w-0 break-words text-white/85">
                  <span className="font-bold text-white/60">{t("Based on")}:</span> <span className="font-semibold">{roadmap.basedOnCourses.join(", ")}</span>
                </span>
              </p>
            )}
          </div>
        </div>

        {roadmaps.length > 1 && (
          <div className="mt-5 border-t border-white/10 pt-5">
            <div
              className="-mx-2 -my-1 flex snap-x gap-3 overflow-x-auto px-2 py-1.5 md:mx-0 md:grid md:grid-cols-[repeat(auto-fill,minmax(190px,1fr))] md:overflow-visible md:px-0"
              role="group"
              aria-label={t("Career roles")}
            >
              {roadmaps.map((item) => {
                const selected = item === roadmap;
                const range = bandRange(item.salaries?.[0], t);
                return (
                  <button
                    key={item.role}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => chooseCard(item.role)}
                    className={cx(
                      "relative flex min-h-[76px] w-[min(230px,72vw)] shrink-0 snap-start flex-col justify-between gap-2 rounded-xl border px-4 py-3 text-left",
                      "transition-[transform,background-color,border-color,box-shadow] duration-300 ease-out active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100",
                      "focus:outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-[#FFAB0B]/60 md:w-auto md:min-w-0",
                      selected
                        ? "border-[#FFAB0B] bg-white/[0.12] shadow-[0_0_0_1px_#FFAB0B,0_10px_24px_rgba(0,0,0,0.22)]"
                        : "border-white/10 bg-white/[0.05] hover:-translate-y-1 hover:border-white/25 hover:bg-white/[0.09] hover:shadow-[0_10px_22px_rgba(0,0,0,0.2)] motion-reduce:hover:translate-y-0"
                    )}
                  >
                    <span className="flex items-start justify-between gap-2">
                      <span className="min-w-0 break-words !text-[13px] !font-bold leading-[18px] text-white">{item.role}</span>
                      <span
                        className={cx(
                          "mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full transition-[opacity,transform] duration-300 ease-out motion-reduce:transition-none",
                          selected ? "scale-100 bg-[#FFAB0B] text-[#06424B] opacity-100" : "scale-50 opacity-0"
                        )}
                        aria-hidden="true"
                      >
                        <CheckCircle2 size={12} strokeWidth={2.6} />
                      </span>
                    </span>
                    <span className={cx("block break-words !text-[11px] !font-semibold leading-4 tabular-nums transition-colors duration-300", selected ? "text-[#FFAB0B]" : "text-white/60")}>
                      {range || (typeof item.progressPercentage === "number" ? t("{{value}} complete", { value: pct(item.progressPercentage) }) : "")}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* CAREER SEARCH (below the career overview) */}
      <CareerSearch {...searchProps} className="mt-4" />

      <div ref={detailsRef} className="mt-4 grid scroll-mt-4 gap-4 lg:grid-cols-[1.35fr_1fr] lg:items-start" data-career-details-grid>
        {/* MILESTONES */}
        <Card className="p-4 sm:p-5">
          <PanelTitle right={<span className="text-xs font-semibold text-[#5A6B6E]">{t("Milestones left")}: <strong className="text-[#06424B]">{remaining}</strong></span>}>
            {t("Skill milestone path")}
          </PanelTitle>

          {steps.length > 0 ? (
            <>
              <p className="mb-2.5 break-words font-mono text-[11px] leading-4 text-[#718589]">
                {[...steps.map((step) => step.skill), roadmap.role].join(" → ")}
              </p>
              {progress != null && (
                <div className="mb-3">
                  <div className="h-1.5 overflow-hidden rounded-full bg-[#E5ECEE]" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress)} aria-label={t("{{role}} progress", { role: roadmap.role })}>
                    <div className="h-full rounded-full bg-[#FFAB0B]" style={{ width: `${Math.max(0, Math.min(100, progress))}%` }} />
                  </div>
                </div>
              )}
              <ol className="space-y-2">
                {steps.map((step) => {
                  const style = STEP_STYLE[step.status] || STEP_STYLE.upcoming;
                  const Icon = style.icon;
                  const course = step.enrolledCourseName || step.catalogCourseName;
                  return (
                    <li
                      key={`${step.order}-${step.skill}`}
                      data-step={step.status}
                      className={cx("flex items-start gap-2.5 rounded-lg border px-3 py-2.5", step === next ? "border-[#F2CD7A] bg-[#FFFBF1]" : "border-[#E9EFF0] bg-white")}
                    >
                      <span className={cx("flex h-7 w-7 shrink-0 items-center justify-center rounded-full", style.circle)}>
                        <Icon size={14} aria-hidden="true" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex min-h-7 flex-wrap items-center justify-between gap-x-2 gap-y-1">
                          <p className="min-w-0 break-words text-[13px] font-bold leading-5 text-[#1F2933]">{t("Step {{number}}: {{skill}}", { number: step.order, skill: step.skill })}</p>
                          <Pill tone={style.pill}>{step === next && step.status !== "completed" ? t("Next skill") : t(STEP_LABEL[step.status] || step.status)}</Pill>
                        </div>
                        {step.description && <p className="text-xs leading-[18px] text-[#5A6B6E]">{step.description}</p>}
                        {course && (
                          <p className="mt-0.5 text-[11px] leading-4 text-[#718589]">
                            {step.enrolledCourseName ? t("Your course") : t("Catalog course")}: {course}
                          </p>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ol>
              {(current || next) && (
                <p className="mt-3 text-xs text-[#5A6B6E]">
                  {current && <>{t("Current skill")}: <strong className="text-[#1F2933]">{current.skill}</strong></>}
                  {current && next && " · "}
                  {next && <>{t("Next skill")}: <strong className="text-[#06424B]">{next.skill}</strong></>}
                </p>
              )}
            </>
          ) : (
            <p className="text-sm text-[#5A6B6E]">{t("No milestones were returned for this role.")}</p>
          )}
          {roadmap.matchReason && <p className="mt-3 border-t border-[#EEF3F4] pt-3 text-xs leading-5 text-[#718589]">{roadmap.matchReason}</p>}
        </Card>

        {/* PAY */}
        <Card className="p-4 sm:p-5">
          <PanelTitle right={unit && <span className="rounded-full bg-[#F4F7F7] px-2 py-0.5 text-[11px] font-semibold text-[#435C64]">{unit}</span>}>{t("Salary range breakdown")}</PanelTitle>

          {bands.length > 0 && scale ? (
            <ul className="space-y-2">
              {bands.map((band, index) => {
                const left = scalePosition(band.minCad, scale);
                const width = Math.max(3, scalePosition(band.maxCad, scale) - left);
                return (
                  <li key={`${band.jobTitle}-${index}`} className="rounded-lg border border-[#E9EFF0] px-3 py-2.5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-[13px] font-bold leading-5 text-[#1F2933]">{band.jobTitle}</p>
                        <p className="text-[11px] leading-4 text-[#718589]">
                          {[band.experience, band.sampleSize != null ? t("{{count}} samples", { count: band.sampleSize }) : ""].filter(Boolean).join(" · ")}
                        </p>
                      </div>
                      {typeof band.medianCad === "number" && (
                        <p className="shrink-0 text-right text-[12px] font-extrabold leading-5 tabular-nums text-[#B27B20]">
                          {t("Median")} CAD {cadAmount(band.medianCad)}
                        </p>
                      )}
                    </div>
                    <div className="relative mt-2 h-1.5 rounded-full bg-[#E5ECEE]" aria-hidden="true">
                      <div className="absolute inset-y-0 rounded-full bg-[#06424B]" style={{ left: `${left}%`, width: `${width}%` }} />
                    </div>
                    <div className="mt-1.5 flex items-baseline justify-between gap-3 text-[11px] tabular-nums text-[#5A6B6E]">
                      <span><span className="text-[#8A9B9E]">{t("Min")}</span> <strong className="font-bold text-[#1F2933]">{cadAmount(band.minCad)}</strong></span>
                      <span className="text-right"><span className="text-[#8A9B9E]">{t("Max")}</span> <strong className="font-bold text-[#1F2933]">{cadAmount(band.maxCad)}</strong></span>
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="rounded-lg bg-[#F4F7F7] px-4 py-5 text-center text-[13px] text-[#5A6B6E]">{t("Canadian salary information is currently unavailable for this role.")}</p>
          )}

          {(studentText(roadmap.salaryNote) || sources.length > 0) && (
            <div className="mt-3 space-y-1 border-t border-[#EEF3F4] pt-2.5 text-[11px] leading-4 text-[#8A9B9E]">
              {studentText(roadmap.salaryNote) && <p>{studentText(roadmap.salaryNote)}</p>}
              {sources.length > 0 && <p>{t("Source")}: {sources.join("; ")}</p>}
            </div>
          )}
        </Card>
      </div>

      {exploring && <CareerDetails data={display} role={roadmap} />}

      {moreRoles}
      {floatClearance}
    </Shell>
  );
}

export default CareerRoadmapVisualizer;
