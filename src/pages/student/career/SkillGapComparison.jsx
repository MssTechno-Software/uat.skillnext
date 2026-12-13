// Skill Gap & Salary Comparison — /student/career/skill-gap.
// Data: the shared full career analysis, POST /api/chatbot/ask with
// { message: "", fullAnalysis: true } (careerInsightsStore, requested once).
// Career roles come from ChatbotOut.careerRoadmaps, or from suggestedRoles
// only when the reply has no roadmaps (careerRoleList). Pay is each role's
// Canadian wage bands (SalaryBandOut, CAD, shown per year; see
// canadaMarket.canadianBand); a role without bands is still shown. Progress, steps and
// statuses are shown exactly as returned; nothing is estimated.

import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { AlertCircle, ArrowUpRight, BadgeDollarSign, BookOpenCheck, BriefcaseBusiness, Compass, Gauge, RefreshCw, Target, TrendingUp } from "lucide-react";

import StudentPageHeader from "../../../components/student/StudentPageHeader";
import { Btn, Card, cx, LinkButton, PageShell } from "../../../components/student/ui";
import { cadAmount, formatCadRange, periodLabel } from "./canadaMarket";
import { loadCareerAnalysis, useCareerInsights, watchCareerAnalysis } from "./assistant/careerInsightsStore";
import { bandScale, careerRoleList, exploreRoleList, hasCareerData, pct, scalePosition } from "./assistant/insightFormat";
import { STEP_LABEL } from "./assistant/answerFormat";
import { openCareerAssistant } from "./assistant/assistantPanelStore";
import { setAssistantDraft } from "./assistant/careerAssistantStore";
import { Pill } from "./assistant/Pill";
import { useChatbotDisplay } from "./assistant/useChatbotDisplay";
import { isStartingStudent } from "./startingJourneyPlan";
import { DOCK_GUTTER } from "../../../components/student/floatingDock";

const ROLE_STATUS_LABEL = { ready: "Ready", in_progress: "In progress", not_started: "Not started" };
const ROLE_STATUS_TONE = { ready: "success", in_progress: "gold", not_started: "neutral" };
const STEP_TONE = { completed: "success", in_progress: "gold", next: "teal", upcoming: "neutral" };
const STEP_DOT = {
  completed: "bg-[#06424B] text-white",
  in_progress: "bg-[#FFAB0B] text-[#06424B]",
  next: "border-2 border-[#06424B] bg-white text-[#06424B]",
  upcoming: "border border-[#D5E0E2] bg-[#F4F7F7] text-[#5A6B6E]",
};

const validBand = (band) => band && typeof band.minCad === "number" && typeof band.maxCad === "number";
// Bands with cents show every amount of the band with cents ("$50.00").
const bandCents = (band) => [band?.minCad, band?.maxCad, band?.medianCad].some((value) => typeof value === "number" && !Number.isInteger(value));

function SectionTitle({ id, children, right }) {
  return (
    <div className="mb-4 flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
      <h2 id={id} className="flex items-center gap-2.5 text-[16px] font-bold text-[#06424B]">
        <span className="h-5 w-1 rounded-full bg-[#FFAB0B]" aria-hidden="true" />
        {children}
      </h2>
      {right}
    </div>
  );
}

function ProgressBar({ value, label }) {
  const width = Math.max(0, Math.min(100, Number(value) || 0));
  return (
    <div className="h-1.5 overflow-hidden rounded-full bg-[#E5ECEE]" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(width)} aria-label={label}>
      <div className="h-full rounded-full bg-[#06424B]" style={{ width: `${width}%` }} />
    </div>
  );
}

/** Decorative education illustration: an open book, a graduation cap and a rising chart. */
function InsightsIllustration() {
  return (
    <svg viewBox="0 0 220 160" className="h-auto w-full max-w-[220px]" aria-hidden="true" focusable="false">
      <circle cx="110" cy="84" r="68" fill="#EEF3F4" />
      <circle cx="176" cy="34" r="6" fill="#FFAB0B" opacity="0.5" />
      <circle cx="40" cy="44" r="4" fill="#06424B" opacity="0.18" />
      {/* rising bars */}
      <rect x="146" y="78" width="12" height="30" rx="3" fill="#06424B" opacity="0.25" />
      <rect x="162" y="64" width="12" height="44" rx="3" fill="#06424B" opacity="0.45" />
      <rect x="178" y="48" width="12" height="60" rx="3" fill="#FFAB0B" />
      {/* open book */}
      <path d="M42 112c20-8 42-8 64 2v-48c-22-10-44-10-64-2z" fill="#FFFFFF" stroke="#06424B" strokeWidth="3" strokeLinejoin="round" />
      <path d="M170 112c-20-8-42-8-64 2v-48c22-10 44-10 64-2z" fill="#FFFFFF" stroke="#06424B" strokeWidth="3" strokeLinejoin="round" />
      <path d="M54 80c12-4 26-4 40 1M54 92c12-4 26-4 40 1" stroke="#9FB4B7" strokeWidth="2.5" strokeLinecap="round" />
      <path d="M118 81c10-4 22-5 34-2M118 93c10-4 22-5 34-2" stroke="#9FB4B7" strokeWidth="2.5" strokeLinecap="round" />
      {/* graduation cap */}
      <path d="M106 22l38 15-38 15-38-15z" fill="#06424B" />
      <path d="M86 44v12c12 8 28 8 40 0V44l-20 8z" fill="#0B5965" />
      <path d="M144 37v18" stroke="#FFAB0B" strokeWidth="3" strokeLinecap="round" />
      <circle cx="144" cy="57" r="3.5" fill="#FFAB0B" />
    </svg>
  );
}

const UNLOCKS = [
  { icon: Target, title: "Skill gap analysis", text: "See which skills you still need for each target role." },
  { icon: Gauge, title: "Career readiness", text: "Track how ready you are for each role as you learn." },
  { icon: BadgeDollarSign, title: "Salary comparisons", text: "Compare official Canadian pay ranges across roles." },
];

/** Shown instead of the comparison to a student with no enrolled courses. */
function InsightsWelcome() {
  const { t } = useTranslation("ui");
  return (
    <Card className="overflow-hidden" data-insights-welcome>
      <div className="h-1 bg-[#FFAB0B]" aria-hidden="true" />
      <div className="flex flex-col items-center px-6 py-10 text-center sm:px-10 sm:py-12">
        <InsightsIllustration />
        <h2 className="mt-6 text-xl font-extrabold tracking-tight text-[#06424B] sm:text-[24px]">{t("Your Career Insights Start Here!")}</h2>
        <p className="mt-2 max-w-xl text-[14px] leading-6 text-[#5A6B6E]">
          {t("Enroll in your first course to unlock personalized skill gap analysis, career readiness insights and salary comparisons.")}
        </p>

        <div className="mt-8 w-full max-w-3xl">
          <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#718589]">{t("Available after you enroll")}</p>
          <ul className="mt-3 grid gap-3 text-left sm:grid-cols-3">
            {UNLOCKS.map(({ icon: Icon, title, text }) => (
              <li key={title} className="rounded-xl border border-[#E3ECED] bg-[#F9FBFB] p-4">
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#06424B] text-white">
                  <Icon size={17} aria-hidden="true" />
                </span>
                <p className="mt-3 text-[14px] font-bold text-[#1F2933]">{t(title)}</p>
                <p className="mt-1 text-xs leading-5 text-[#5A6B6E]">{t(text)}</p>
              </li>
            ))}
          </ul>
        </div>

        <LinkButton to="/student/topics" variant="gold" icon={BookOpenCheck} className="mt-8 !text-[14px] !font-bold">
          {t("Browse Courses")}
        </LinkButton>
      </div>
    </Card>
  );
}

/** "Next" roadmap steps as skill cards (or the API's skillSuggestions when it returns them). */
function nextSkillCards(data, roles) {
  const suggestions = Array.isArray(data.skillSuggestions) ? data.skillSuggestions.filter((item) => item?.skill) : [];
  if (suggestions.length) {
    return suggestions.map((item) => ({
      skill: item.skill,
      roles: item.targetRole ? [item.targetRole] : [],
      description: item.reason || "",
      course: item.matchingCourseName || "",
      order: null,
    }));
  }
  const cards = new Map();
  roles.forEach((role) =>
    role.steps
      .filter((step) => step.status === "next" && step.skill)
      .forEach((step) => {
        const key = step.skill.trim().toLowerCase();
        const card = cards.get(key) || { skill: step.skill, roles: [], description: step.description || "", course: step.catalogCourseName || step.enrolledCourseName || "", order: step.order ?? null };
        if (!card.roles.includes(role.role)) card.roles.push(role.role);
        cards.set(key, card);
      })
  );
  return [...cards.values()];
}

function SkillGapComparison() {
  const { t } = useTranslation("ui");
  // The shared full career analysis (one request, also used by the assistant tabs).
  const { analysis: entry } = useCareerInsights();
  const [tier, setTier] = useState(null);

  // Loads the analysis and keeps it current while the page is open.
  useEffect(() => watchCareerAnalysis(), []);

  // The reply in the selected language (the stored reply stays as received).
  const display = useChatbotDisplay(entry.data);
  const data = display || {};
  const roles = careerRoleList(data);
  const explore = exploreRoleList(data, roles);
  const courses = Array.isArray(data.recommendedCourses) ? data.recommendedCourses : [];
  const refresh = () => loadCareerAnalysis({ force: true });

  // Experience tiers as returned in the wage bands (in order of appearance).
  const tiers = [...new Set(roles.flatMap((role) => role.salaries.filter(validBand).map((band) => band.experience).filter(Boolean)))];
  const activeTier = tiers.includes(tier) ? tier : tiers[0] || null;
  const bandFor = (role) => {
    const bands = role.salaries.filter(validBand);
    return (activeTier && bands.find((band) => band.experience === activeTier)) || (tiers.length ? null : bands[0]) || null;
  };
  const rows = roles.map((role) => ({ role, band: bandFor(role), gap: role.skillsLeft }));
  const scale = bandScale(rows.map((row) => row.band).filter(Boolean));
  const unit = rows.find((row) => row.band)?.band;
  const unitText = ["CAD", unit ? periodLabel(unit.period, t) : ""].filter(Boolean).join(" ");

  const gaps = rows.filter((row) => row.gap);
  const shortest = gaps.length ? Math.min(...gaps.map((row) => row.gap.length)) : null;
  const shortestRoles = shortest != null ? gaps.filter((row) => row.gap.length === shortest).map((row) => row.role.role) : [];
  const banded = rows.filter((row) => row.band);
  const peak = banded.length ? banded.reduce((best, row) => (row.band.maxCad > best.band.maxCad ? row : best)) : null;
  const basedOn = [...new Set(roles.flatMap((role) => role.basedOnCourses))];
  const skillCards = nextSkillCards(data, roles);
  const leadRole = roles[0]?.role;

  const askAbout = (role) => {
    setAssistantDraft(t("Tell me about a career as a {{role}}.", { role }));
    openCareerAssistant();
  };

  const header = (
    <>
      <StudentPageHeader
        title={t("Skill Gap & Salary Comparison")}
        subtitle={t("Compare target roles side by side by skills left and official pay ranges.")}
        actions={entry.status === "ready" ? (
          <Btn
            size="sm"
            variant="outline"
            icon={RefreshCw}
            onClick={refresh}
            aria-busy={entry.refreshing || undefined}
            className={cx("!text-[13px] !font-bold", entry.refreshing && "[&>svg]:animate-spin motion-reduce:[&>svg]:animate-none")}
          >
            {t("Refresh")}
          </Btn>
        ) : null}
      />
      {/* Updated data is being fetched while the current comparison stays on screen. */}
      {entry.refreshing && <p className="sr-only" role="status">{t("Updating your career comparison…")}</p>}
    </>
  );

  let content;
  if (entry.status === "error") {
    content = (
      <Card className="flex flex-col items-center px-6 py-12 text-center" role="alert">
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#FDF0F0] text-[#B03A3A]"><AlertCircle size={22} aria-hidden="true" /></span>
        <p className="mt-3 text-[15px] font-bold text-[#1F2933]">{t("This information could not be loaded")}</p>
        <p className="mt-1 max-w-md text-[13px] leading-5 text-[#5A6B6E]">{t(entry.error)}</p>
        {entry.errorStatus !== 401 && <Btn size="sm" variant="outline" icon={RefreshCw} onClick={refresh} className="mt-4 !text-[13px] !font-bold">{t("Try again")}</Btn>}
      </Card>
    );
  } else if (entry.status !== "ready") {
    content = (
      <div aria-busy="true" aria-label={t("Loading roles and pay…")} className="space-y-5">
        <div className="h-28 animate-pulse rounded-[24px] bg-[#DCE7E8] motion-reduce:animate-none" />
        <div className="h-80 animate-pulse rounded-2xl bg-white motion-reduce:animate-none" />
      </div>
    );
  } else if (isStartingStudent(display)) {
    // The reply shows no enrolments (count 0 / empty list) and no progress:
    // a welcome instead of the comparison. Career discovery lives on the
    // Career Roadmap, so nothing of it is repeated here.
    content = <InsightsWelcome />;
  } else if (!hasCareerData(data)) {
    content = (
      <Card className="flex flex-col items-center px-6 py-12 text-center" data-empty-state>
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#EEF3F4] text-[#607A7E]"><BriefcaseBusiness size={22} aria-hidden="true" /></span>
        <p className="mt-3 text-[15px] font-bold text-[#1F2933]">{t("No role suggestions yet")}</p>
        <p className="mt-1 max-w-md text-[13px] leading-5 text-[#5A6B6E]">{t("Roles and pay appear once your enrolled courses point to a career path.")}</p>
      </Card>
    );
  } else {
    content = (
      <>
        {/* 1. Summary banner */}
        {roles.length > 0 && (
          <section className="relative overflow-hidden rounded-[24px] bg-[#06424B] px-6 py-5 text-white shadow-[0_12px_30px_rgba(6,66,75,0.14)] sm:px-7" aria-labelledby="skill-gap-summary" data-skill-gap-hero>
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1 bg-[#FFAB0B]" />
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="min-w-0">
                <div className="flex items-center gap-3">
                  <span className="h-6 w-1.5 shrink-0 rounded-full bg-[#FFAB0B]" aria-hidden="true" />
                  <h2 id="skill-gap-summary" className="text-lg font-extrabold tracking-tight sm:text-xl">
                    {basedOn.length > 0 && basedOn.length <= 2
                      ? t("{{count}} Target Roles from {{courses}}", { count: roles.length, courses: basedOn.join(" & ") })
                      : t("{{count}} Target Roles from your enrolled courses", { count: roles.length })}
                  </h2>
                </div>
                {(shortest != null || peak) && (
                  <p className="mt-1.5 pl-[18px] text-[13px] text-white/80">
                    {shortest != null && (
                      <>
                        {t("Shortest skill gap")}:{" "}
                        <strong className="text-white">{shortest === 1 ? t("1 skill") : t("{{count}} skills", { count: shortest })}</strong> ({shortestRoles.join(" & ")})
                      </>
                    )}
                    {shortest != null && peak && " · "}
                    {peak && (
                      <>
                        {t("Peak salary")}: <strong className="text-[#FFAB0B]">CAD {cadAmount(peak.band.maxCad)} {periodLabel(peak.band.period, t)}</strong>
                      </>
                    )}
                  </p>
                )}
              </div>
            </div>
          </section>
        )}

        {/* 2. Career role comparison + salary comparison */}
        {roles.length > 0 && (
          <Card className="mt-5 p-5 sm:p-6" aria-labelledby="role-matrix">
            <SectionTitle
              id="role-matrix"
              right={<span className="text-[11px] font-semibold text-[#718589]">{activeTier ? t("Showing {{tier}} salary ranges ({{unit}})", { tier: activeTier, unit: unitText }) : t("Canada · {{unit}}", { unit: unitText })}</span>}
            >
              {t("Role Compensation & Readiness Matrix")}
            </SectionTitle>
            <div className="-mx-5 overflow-x-auto px-5 sm:-mx-6 sm:px-6">
              <table className="w-full min-w-[780px] text-left">
                <caption className="sr-only">{t("Role Compensation & Readiness Matrix")}</caption>
                <thead>
                  <tr className="border-b border-[#E3ECED] text-[11px] font-bold uppercase tracking-wide text-[#5A6B6E]">
                    <th scope="col" className="py-2.5 pr-4">{t("Target role")}</th>
                    <th scope="col" className="py-2.5 pr-4">{t("Job title")}</th>
                    <th scope="col" className="py-2.5 pr-4">{t("Skills gap")}</th>
                    <th scope="col" className="py-2.5 pr-4">{t("Salary range ({{unit}})", { unit: unitText })}</th>
                    <th scope="col" className="py-2.5 text-right">{t("Median")}</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map(({ role, band, gap }, index) => (
                    <tr key={`${role.role}-${index}`} className="border-b border-[#EEF3F4] align-middle last:border-0" data-role-row>
                      <th scope="row" className="py-4 pr-4 font-normal">
                        <p className="text-[14px] font-bold text-[#1F2933]">{role.role}</p>
                        {role.progressPercentage != null && <p className="mt-0.5 text-[11px] text-[#718589]">{t("{{value}} roadmap progress", { value: pct(role.progressPercentage) })}</p>}
                        {band?.sampleSize != null && <p className="mt-0.5 text-[11px] text-[#718589]">{t("{{count}} samples", { count: band.sampleSize })}</p>}
                        {(role.fit || role.status) && (
                          <div className="mt-1 flex flex-wrap gap-1">
                            {role.fit && <Pill tone="teal">{role.fit}</Pill>}
                            {role.status && <Pill tone={ROLE_STATUS_TONE[role.status] || "neutral"}>{t(ROLE_STATUS_LABEL[role.status] || role.status)}</Pill>}
                          </div>
                        )}
                      </th>
                      <td className="py-4 pr-4">
                        {band?.jobTitle ? (
                          <>
                            <p className="text-[13px] font-semibold text-[#1F6F8B]">{band.jobTitle}</p>
                            {band.occupationTitle && <p className="mt-0.5 max-w-[200px] text-[11px] leading-4 text-[#718589]">{[band.occupationTitle, band.occupationCode && `NOC ${band.occupationCode}`].filter(Boolean).join(" · ")}</p>}
                          </>
                        ) : (
                          <span className="text-[13px] text-[#8A9B9E]">—</span>
                        )}
                      </td>
                      <td className="py-4 pr-4">
                        {gap ? (
                          <>
                            <p className="text-[13px] font-bold text-[#1F2933]">{gap.length === 0 ? t("No skills left for this role") : gap.length === 1 ? t("1 skill left") : t("{{count}} skills left", { count: gap.length })}</p>
                            {gap.length > 0 && <p className="mt-0.5 max-w-[220px] text-[11px] leading-4 text-[#5A6B6E]">{gap.join(", ")}</p>}
                          </>
                        ) : (
                          <span className="text-xs text-[#8A9B9E]">{t("Not available")}</span>
                        )}
                      </td>
                      <td className="w-[240px] py-4 pr-4" data-salary-cell>
                        {band && scale ? (
                          <>
                            <div className="relative h-2 rounded-full bg-[#E5ECEE]" aria-hidden="true">
                              <div
                                className="absolute inset-y-0 rounded-full bg-[#06424B]"
                                style={{ left: `${scalePosition(band.minCad, scale)}%`, width: `${Math.max(4, scalePosition(band.maxCad, scale) - scalePosition(band.minCad, scale))}%` }}
                              />
                              {typeof band.medianCad === "number" && (
                                <span className="absolute top-1/2 h-3.5 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#FFAB0B] ring-2 ring-white" style={{ left: `${scalePosition(band.medianCad, scale)}%` }} />
                              )}
                            </div>
                            <p className="mt-1.5 whitespace-nowrap text-[11px] font-semibold text-[#2F3E46]">{formatCadRange(band.minCad, band.maxCad, band.period, t)}</p>
                            {(band.experience || band.dataYear) && <p className="text-[10px] text-[#8A9B9E]">{[band.experience, band.dataYear].filter(Boolean).join(" · ")}</p>}
                          </>
                        ) : (
                          <span className="text-xs text-[#8A9B9E]">{activeTier && role.salaries.length ? t("No Canadian salary data for this level") : t("Salary data currently unavailable")}</span>
                        )}
                      </td>
                      <td className="py-4 text-right">
                        {typeof band?.medianCad === "number" ? (
                          <>
                            <p className="whitespace-nowrap text-[18px] font-extrabold leading-6 text-[#B27B20]"><span className="mr-1 text-[11px] font-bold">CAD</span>{cadAmount(band.medianCad, bandCents(band))}</p>
                            <p className="text-[10px] text-[#8A9B9E]">{periodLabel(band.period, t)}</p>
                          </>
                        ) : (
                          <span className="text-xs text-[#8A9B9E]">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-3 text-[11px] leading-5 text-[#718589]">
              {t("Pay shows official Canadian occupational wages in CAD, not job offers.")} {t("The gold mark is the median.")}
            </p>
          </Card>
        )}

        {/* 3. Recommended next skills */}
        {skillCards.length > 0 && (
          <section className="mt-7" aria-labelledby="next-skills">
            <SectionTitle id="next-skills">{t("Recommended Next Skills")}</SectionTitle>
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {skillCards.map((card, index) => (
                <li key={`${card.skill}-${index}`} data-skill-card className="rounded-2xl border border-[#E0E8E9] bg-white p-4 shadow-[0_3px_14px_rgba(6,66,75,0.045)]">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <p className="min-w-0 break-words text-[15px] font-bold leading-5 text-[#1F2933]">{card.skill}</p>
                    {card.roles[0] && <Pill tone={card.roles[0] === leadRole ? "accent" : "neutral"} className="max-w-full !leading-4">{card.roles[0]}</Pill>}
                  </div>
                  {card.description && <p className="mt-1.5 text-xs leading-5 text-[#5A6B6E]">{card.description}</p>}
                  {card.course && <p className="mt-1.5 text-[11px] text-[#5A6B6E]">{t("Course")}: {card.course}</p>}
                  <p className="mt-2 text-[11px] font-bold text-[#2F3E46]">
                    {card.roles.length > 1
                      ? `${t("Also unlocks")}: ${card.roles.slice(1).join(", ")}`
                      : card.order != null && card.roles[0]
                        ? t("Step {{order}} of the {{role}} roadmap", { order: card.order, role: card.roles[0] })
                        : null}
                  </p>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* 4. Skills gap & learning progress per role */}
        {roles.length > 0 && (
          <section className="mt-7" aria-labelledby="role-progress">
            <SectionTitle id="role-progress">{t("Skills Gap & Learning Progress")}</SectionTitle>
            <ul className="grid gap-4 lg:grid-cols-2">
              {rows.map(({ role, band }, index) => (
                <li key={`${role.role}-${index}`} data-role-card className="flex flex-col rounded-2xl border border-[#E0E8E9] bg-white p-5 shadow-[0_3px_14px_rgba(6,66,75,0.045)]">
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="min-w-0 text-[15px] font-bold leading-5 text-[#06424B]">{role.role}</h3>
                    {role.progressPercentage != null && <span className="shrink-0 text-[15px] font-extrabold text-[#06424B]">{pct(role.progressPercentage)}</span>}
                  </div>
                  {role.progressPercentage != null && <div className="mt-2"><ProgressBar value={role.progressPercentage} label={t("{{role}} progress", { role: role.role })} /></div>}
                  {role.summary && <p className="mt-3 text-[13px] leading-5 text-[#2F3E46]">{role.summary}</p>}
                  {role.reason && (
                    <p className="mt-2 text-xs leading-5 text-[#5A6B6E]">
                      <span className="font-bold text-[#2F3E46]">{t("Why it fits")}: </span>
                      {role.reason}
                    </p>
                  )}
                  {role.basedOnCourses.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {role.basedOnCourses.map((name) => <Pill key={name} tone="solid" icon={BookOpenCheck}>{name}</Pill>)}
                    </div>
                  )}
                  {role.path && <p className="mt-3 rounded-lg bg-[#F4F7F7] px-3 py-2 text-[11px] font-semibold leading-5 text-[#435C64]">{role.path.replace(/\s*->\s*/g, " → ")}</p>}

                  {role.steps.length > 0 ? (
                    <ol className="mt-3 space-y-2.5">
                      {role.steps.map((step, stepIndex) => (
                        <li key={`${step.order}-${step.skill}-${stepIndex}`} className="flex gap-2.5" data-step={step.status}>
                          <span className={cx("mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold", STEP_DOT[step.status] || STEP_DOT.upcoming)}>{step.order ?? stepIndex + 1}</span>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-[13px] font-semibold text-[#1F2933]">{step.skill}</span>
                              {step.status && <Pill tone={STEP_TONE[step.status] || "neutral"}>{t(STEP_LABEL[step.status] || step.status)}</Pill>}
                            </div>
                            {step.description && <p className="text-xs leading-5 text-[#5A6B6E]">{step.description}</p>}
                            {step.enrolledCourseName && <p className="text-[11px] text-[#5A6B6E]">{t("Enrolled course")}: {step.enrolledCourseName}</p>}
                            {step.catalogCourseName && <p className="text-[11px] text-[#5A6B6E]">{t("Catalog course")}: {step.catalogCourseName}</p>}
                          </div>
                        </li>
                      ))}
                    </ol>
                  ) : (
                    role.skillsLeft?.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {role.skillsLeft.map((skill) => <Pill key={skill} tone="neutral">{skill}</Pill>)}
                      </div>
                    )
                  )}

                  <div className="mt-auto pt-4">
                    <div className="flex flex-wrap items-baseline justify-between gap-2 border-t border-[#EEF3F4] pt-3">
                      <span className="text-[11px] font-bold uppercase tracking-wide text-[#5A6B6E]">{t("Salary")}</span>
                      {band ? (
                        <span className="text-[13px] font-extrabold text-[#06424B]" data-role-salary>
                          {formatCadRange(band.minCad, band.maxCad, band.period, t)}
                          {typeof band.medianCad === "number" && <span className="font-semibold text-[#B27B20]"> · {t("median")} CAD {cadAmount(band.medianCad, bandCents(band))}</span>}
                        </span>
                      ) : (
                        <span className="text-xs text-[#8A9B9E]" data-role-salary>{t("Salary data currently unavailable")}</span>
                      )}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* 5. Explore more careers (names only; the API gives no pay or roadmap for them) */}
        {explore.length > 0 && (
          <Card className="mt-7 p-5 sm:p-6" aria-labelledby="explore-roles" data-explore>
            <SectionTitle id="explore-roles">{t("Explore More Careers")}</SectionTitle>
            <p className="-mt-2 mb-3 text-xs text-[#5A6B6E]">{t("More roles related to your courses. Select one to ask the AI Career Assistant about it.")}</p>
            <ul className="flex flex-wrap gap-2">
              {explore.map((role) => (
                <li key={role}>
                  <button
                    type="button"
                    onClick={() => askAbout(role)}
                    className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[#D5E0E2] bg-white px-3.5 !text-[13px] !font-semibold text-[#06424B] transition-colors hover:border-[#06424B] hover:bg-[#EEF3F4] focus:outline-none focus-visible:ring-4 focus-visible:ring-[#FFAB0B]/35"
                  >
                    <Compass size={14} aria-hidden="true" />
                    {role}
                    <ArrowUpRight size={13} className="text-[#718589]" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          </Card>
        )}

        {courses.length > 0 && (
          <Card className="mt-5 p-5 sm:p-6">
            <SectionTitle>{t("Recommended courses")}</SectionTitle>
            <ul className="grid gap-3 md:grid-cols-2">
              {courses.map((item, index) => (
                <li key={`${item.courseName}-${index}`} className="flex gap-2.5 text-xs leading-5">
                  <TrendingUp size={15} className="mt-0.5 shrink-0 text-[#06424B]" aria-hidden="true" />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[13px] font-bold text-[#1F2933]">{item.courseName}</span>
                      {item.availableOnPlatform ? <Pill tone="success">{t("On Skill Next")}</Pill> : <Pill tone="neutral">{t("External")}</Pill>}
                    </div>
                    {item.reason && <p className="text-[#5A6B6E]">{item.reason}</p>}
                    {item.unlocksRoles?.length > 0 && <p className="text-[11px] text-[#718589]">{t("Unlocks")}: {item.unlocksRoles.join(", ")}</p>}
                  </div>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </>
    );
  }

  return (
    <PageShell max="max-w-[1200px]">
      {/* Room on the right for the floating assistant / Quick Actions dock (as on the Career Roadmap). */}
      <div className={DOCK_GUTTER}>
        {header}
        {content}
      </div>
    </PageShell>
  );
}

export default SkillGapComparison;
