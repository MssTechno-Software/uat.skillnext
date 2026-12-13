// Career Roadmap Visualizer – "starting your journey" view.
//
// Shown instead of the roadmap only to a student whose backend reply shows no
// enrolments and no roadmap progress (see startingJourneyPlan.js). Instead of role
// cards at 0 % it shows a welcome with the journey steps and the career paths
// the backend recommends (with the skills each needs and its pay in Canada).
// The page adds the career search and "More roles to explore" below it.
// After the student enrols, the cached analysis is invalidated (course.api.js)
// and the roadmap view replaces this one on the next visit.

import { useTranslation } from "react-i18next";
import {
  ArrowRight,
  BookOpenCheck,
  Bot,
  BriefcaseBusiness,
  Compass,
  GraduationCap,
  Route,
  Sparkles,
} from "lucide-react";

import { Btn, cx, LinkButton } from "../../../components/student/ui";
import { useProfile } from "../../../components/ProfileProvider";
import { Pill } from "./assistant/Pill";
import { openCareerAssistant } from "./assistant/assistantPanelStore";
import { formatCadRange } from "./canadaMarket";
import { startingPlan } from "./startingJourneyPlan";

const MAX_CAREERS = 6;
const MAX_CAREER_SKILLS = 5;

function SectionTitle({ icon: Icon, children, text }) {
  return (
    <div className="mb-3">
      <h2 className="flex items-center gap-2 text-[15px] font-bold text-[#06424B]">
        <span className="h-4 w-1 rounded-full bg-[#FFAB0B]" aria-hidden="true" />
        {Icon && <Icon size={16} className="text-[#06424B]" aria-hidden="true" />}
        {children}
      </h2>
      {text && <p className="mt-1 pl-3 text-xs leading-5 text-[#5A6B6E]">{text}</p>}
    </div>
  );
}

const JOURNEY_STEPS = [
  { label: "Explore career paths", icon: Compass },
  { label: "Enrol in a course", icon: GraduationCap },
  { label: "Track your roadmap", icon: Route },
];

function salaryText(salaries, t) {
  const band = salaries.find((item) => typeof item?.minCad === "number" && typeof item?.maxCad === "number");
  return band ? formatCadRange(band.minCad, band.maxCad, band.period, t) : "";
}

function StartingJourney({ data, onExplore }) {
  const { t } = useTranslation("ui");
  const { profile } = useProfile() || {};
  const plan = startingPlan(data);

  const firstName = String(profile?.firstName || "").trim();
  const careers = plan.careers.slice(0, MAX_CAREERS);

  return (
    <div data-starting-journey>
      {/* WELCOME */}
      <section
        className="relative overflow-hidden rounded-[20px] bg-[#06424B] px-5 pb-6 pt-5 text-white shadow-[0_8px_22px_rgba(6,66,75,0.12)] sm:px-7 sm:pb-7 sm:pt-6"
        aria-labelledby="starting-journey-title"
      >
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1 bg-[#FFAB0B]" />
        <div className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full border-[28px] border-white/[0.05]" aria-hidden="true" />

        <div className="relative grid gap-6 lg:grid-cols-[minmax(0,1fr)_280px] lg:items-center">
          <div className="min-w-0">
            <p className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.12em] text-[#FFD36B]">
              <Sparkles size={13} aria-hidden="true" />
              {t("Your career journey starts here")}
            </p>
            <h2 id="starting-journey-title" className="mt-3 text-xl font-extrabold leading-7 tracking-tight sm:text-[24px] sm:leading-8">
              {firstName ? t("Welcome, {{name}}!", { name: firstName }) : t("Welcome to Skill Next!")}
            </h2>
            <p className="mt-2 max-w-2xl text-[13px] leading-6 text-white/80 sm:text-sm">
              {plan.hasRecommendations
                ? t("You haven't started your learning journey yet. Based on your profile and interests, we've identified some career paths and learning opportunities to help you get started.")
                : t("You haven't started your learning journey yet. Browse the course catalogue to get started; career recommendations will appear here as soon as they are available.")}
            </p>

            <div className="mt-5 flex flex-wrap gap-2.5">
              <LinkButton to="/student/topics" variant="gold" size="sm" icon={BookOpenCheck} className="!text-[13px] !font-bold">
                {t("Browse courses")}
              </LinkButton>
              <Btn variant="light" size="sm" icon={Bot} onClick={openCareerAssistant} aria-haspopup="dialog" className="!text-[13px] !font-bold">
                {t("Ask the AI Career Assistant")}
              </Btn>
            </div>
          </div>

          {/* How the journey works: the student is on step 1. */}
          <ol className="grid gap-2" aria-label={t("Your next steps")}>
            {JOURNEY_STEPS.map(({ label, icon: Icon }, index) => (
              <li
                key={label}
                aria-current={index === 0 ? "step" : undefined}
                className={cx(
                  "flex items-center gap-3 rounded-xl border px-3.5 py-2.5",
                  index === 0 ? "border-[#FFAB0B] bg-white/[0.12]" : "border-white/10 bg-white/[0.04]"
                )}
              >
                <span className={cx("flex h-8 w-8 shrink-0 items-center justify-center rounded-full", index === 0 ? "bg-[#FFAB0B] text-[#06424B]" : "bg-white/10 text-white/70")}>
                  <Icon size={15} aria-hidden="true" />
                </span>
                <span className="min-w-0">
                  <span className={cx("block text-[10px] font-bold uppercase tracking-wide", index === 0 ? "text-[#FFD36B]" : "text-white/45")}>
                    {t("Step {{number}}", { number: index + 1 })}
                  </span>
                  <span className={cx("block text-[13px] font-bold leading-5", index === 0 ? "text-white" : "text-white/70")}>{t(label)}</span>
                </span>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* CAREERS */}
      {careers.length > 0 && (
        <section className="mt-6" aria-labelledby="starting-careers">
          <div id="starting-careers">
            <SectionTitle icon={Compass} text={t("Open a career to see its full path, the skills it needs and its pay in Canada.")}>
              {t("Career paths to explore")}
            </SectionTitle>
          </div>
          <ul className="grid gap-4 sm:gap-5 md:grid-cols-2 xl:grid-cols-3" data-career-cards>
            {careers.map((career) => {
              const salary = salaryText(career.salaries, t);
              const shown = career.skills.slice(0, MAX_CAREER_SKILLS);
              const more = career.skills.length - shown.length;
              return (
                <li key={career.role} className="flex">
                  <article
                    className="group flex w-full flex-col rounded-2xl border border-[#E0E8E9] bg-white p-5 shadow-[0_3px_14px_rgba(6,66,75,0.045)] transition-[border-color,box-shadow] duration-200 hover:border-[#C7D8DB] hover:shadow-[0_10px_26px_rgba(6,66,75,0.09)] motion-reduce:transition-none"
                    data-career-card
                  >
                    {/* Title row: icon container + career name (+ fit, as returned) */}
                    <div className="flex items-start gap-3">
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#EEF5F6] text-[#06424B] ring-1 ring-inset ring-[#D8E6E8]" aria-hidden="true">
                        <BriefcaseBusiness size={20} />
                      </span>
                      <div className="min-w-0 flex-1 pt-0.5">
                        <h3 className="break-words text-[15px] font-extrabold leading-5 text-[#06424B]">{career.role}</h3>
                        {career.fit && <Pill tone="teal" className="mt-1.5">{career.fit}</Pill>}
                      </div>
                    </div>

                    {career.summary && (
                      <p className="mt-3.5 line-clamp-3 text-[13px] leading-[1.6] text-[#4A5D61]">{career.summary}</p>
                    )}

                    {shown.length > 0 && (
                      <div className="mt-4">
                        <p className="text-[10.5px] font-bold uppercase tracking-[0.08em] text-[#718589]">{t("Skills you'll need")}</p>
                        <ul className="mt-2.5 flex flex-wrap gap-1.5" aria-label={t("Skills you'll need")}>
                          {shown.map((skill) => (
                            <li key={skill} className="rounded-full border border-[#DCE7E9] bg-[#F6F9F9] px-2.5 py-1 text-[11.5px] font-semibold leading-4 text-[#2F4A50]">
                              {skill}
                            </li>
                          ))}
                          {more > 0 && (
                            <li className="rounded-full border border-dashed border-[#C9D7DA] px-2.5 py-1 text-[11.5px] font-semibold leading-4 text-[#5A6B6E]">
                              {t("+{{count}} more", { count: more })}
                            </li>
                          )}
                        </ul>
                      </div>
                    )}

                    {/* Footer: pay (when returned) and the action, aligned at the bottom of every card */}
                    <div className="mt-auto pt-5">
                      <div className="flex flex-wrap items-end justify-between gap-3 border-t border-[#EEF3F4] pt-4">
                        {salary ? (
                          <p className="min-w-0 text-[11px] leading-4 text-[#5A6B6E]">
                            <span className="block font-bold uppercase tracking-[0.08em] text-[#718589]">{t("Pay in Canada")}</span>
                            <span className="mt-0.5 block text-[13px] font-bold tabular-nums text-[#1F2933]">{salary}</span>
                          </p>
                        ) : <span />}
                        <Btn size="sm" variant="outline" iconRight={ArrowRight} onClick={() => onExplore(career.role)} className="!text-[12px] !font-bold">
                          {t("View career path")}
                        </Btn>
                      </div>
                    </div>
                  </article>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}

export default StartingJourney;
