// Renders a ChatbotOut response (POST /api/chatbot/ask) in a readable form.
// Only the sections the backend returns are shown; nothing is invented.

import { useTranslation } from "react-i18next";
import { BookOpenCheck, BriefcaseBusiness, Gauge, Info, Lightbulb, Route, TrendingUp } from "lucide-react";

import { cx } from "../../../../components/student/ui";
import { Pill } from "./Pill";
import { STEP_LABEL, STEP_TONE, studentText } from "./answerFormat";
import { AssessmentRow, CourseDetailsMissing, CourseProgressRows, Heading, PerformanceSummary, StrongAreas } from "./PerformanceReport";
import { COURSE_LIST_QUESTION, actionFor, courseArray } from "./insightFormat";
import { sendCareerQuestion } from "./careerAssistantStore";
import { useChatbotDisplay } from "./useChatbotDisplay";
import { cadAmount, formatCadRange, mentionsForeignPay } from "../canadaMarket";

// ---------------------------------------------------------------------------
// Answer text: paragraphs, headings, bullet / numbered lists, **bold** and
// links ([label](https://…) or bare https:// addresses).
// React escapes all text, so no HTML from the response is ever injected, and
// only http(s) links are made clickable.
// ---------------------------------------------------------------------------

const INLINE_PATTERN = /(\*\*[^*]+\*\*|\[[^\]\n]+\]\(https?:\/\/[^\s)]+\)|https?:\/\/[^\s<>()]+[^\s<>().,;:!?'"])/g;

function AnswerLink({ href, children }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="break-words font-semibold !text-[#06424B] underline decoration-[#06424B]/30 underline-offset-2 hover:decoration-[#06424B]"
    >
      {children}
    </a>
  );
}

function Inline({ text }) {
  return String(text)
    .split(INLINE_PATTERN)
    .filter((part) => part !== "")
    .map((part, index) => {
      if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
        return <strong key={index} className="font-semibold text-[#1F2933]">{part.slice(2, -2)}</strong>;
      }
      const markdownLink = part.match(/^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/);
      if (markdownLink) return <AnswerLink key={index} href={markdownLink[2]}>{markdownLink[1]}</AnswerLink>;
      if (/^https?:\/\//.test(part)) return <AnswerLink key={index} href={part}>{part}</AnswerLink>;
      return <span key={index}>{part}</span>;
    });
}

/**
 * Canada-only notice: shown when the AI reply quotes pay or markets outside
 * Canada, or when wage figures not in CAD were removed from the response.
 */
export function CanadaPayNotice({ text, removed = 0 }) {
  const { t } = useTranslation("ui");
  const foreign = mentionsForeignPay(text);
  if (!foreign && !(removed > 0)) return null;
  return (
    <p data-canada-notice className="flex items-start gap-2 rounded-xl border border-[#F3D9A4] bg-[#FFF8E8] px-3 py-2 text-xs leading-5 text-[#6B4E12]">
      <Info size={14} className="mt-0.5 shrink-0 text-[#B27B20]" aria-hidden="true" />
      <span>
        {foreign
          ? t("This reply mentions pay or job markets outside Canada. Skill Next shows Canadian (CAD) salary data only; use the Canadian figures shown here.")
          : t("Salary figures that were not in Canadian dollars were removed. Only Canadian (CAD) data is shown.")}
      </span>
    </p>
  );
}

export function AnswerText({ text, removed = 0 }) {
  const blocks = [];
  let list = null;

  // Backend status / diagnostic lines are never shown (studentText).
  studentText(text)
    .split(/\r?\n/)
    .forEach((rawLine) => {
      const line = rawLine.trim();
      const bullet = line.match(/^(?:[-*•])\s+(.*)$/);
      const numbered = line.match(/^(\d+)[.)]\s+(.*)$/);

      if (bullet || numbered) {
        const type = numbered ? "ol" : "ul";
        if (!list || list.type !== type) {
          list = { type, items: [], start: numbered ? Number(numbered[1]) : 1 };
          blocks.push(list);
        }
        list.items.push(numbered ? numbered[2] : bullet[1]);
        return;
      }

      list = null;
      if (!line) return;

      const heading = line.match(/^#{1,6}\s+(.*)$/) || line.match(/^\*\*([^*]+)\*\*:?$/);
      blocks.push(heading ? { type: "h", text: heading[1] } : { type: "p", text: line });
    });

  return (
    <div className="space-y-3 text-[14px] leading-7 text-[#26363C]">
      {blocks.map((block, index) => {
        if (block.type === "h") {
          return <h3 key={index} className="pt-1 text-[15px] font-bold leading-6 text-[#06424B]"><Inline text={block.text} /></h3>;
        }
        if (block.type === "p") return <p key={index}><Inline text={block.text} /></p>;
        const List = block.type === "ol" ? "ol" : "ul";
        return (
          <List
            key={index}
            start={block.type === "ol" && block.start !== 1 ? block.start : undefined}
            className={cx("space-y-1.5 pl-5 marker:text-[#7C8F92]", block.type === "ol" ? "list-decimal marker:font-semibold" : "list-disc")}
          >
            {block.items.map((item, itemIndex) => <li key={itemIndex} className="pl-1"><Inline text={item} /></li>)}
          </List>
        );
      })}
      <CanadaPayNotice text={text} removed={removed} />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Structured sections (only when the backend returns structured data).
// Shown as light, collapsible sections separated by a rule – not as cards.
// ---------------------------------------------------------------------------

function Section({ icon: Icon, title, children, defaultOpen = false }) {
  return (
    <details open={defaultOpen} className="group border-t border-[#E8EEEF] pt-1">
      <summary className="-mx-1.5 flex cursor-pointer list-none items-center gap-2 rounded-lg px-1.5 py-2 text-[14px] font-bold text-[#06424B] hover:bg-[#F4F7F7] focus:outline-none focus-visible:ring-4 focus-visible:ring-[#FFAB0B]/35">
        <Icon size={15} className="text-[#4F6F74]" aria-hidden="true" />
        <span className="flex-1">{title}</span>
        <span className="text-[#8A9B9E] transition-transform group-open:rotate-90" aria-hidden="true">›</span>
      </summary>
      <div className="pb-2 pl-6 pt-1">{children}</div>
    </details>
  );
}

const ROLE_STATUS_LABEL = { ready: "Ready", in_progress: "In progress", not_started: "Not started" };
const PRIORITY_TONE = { high: "danger", medium: "gold", low: "neutral" };

export function SalaryList({ salaries, note }) {
  const { t } = useTranslation("ui");
  if (!salaries?.length) return null;

  return (
    <div className="mt-3">
      <p className="text-[11px] font-bold uppercase tracking-wide text-[#718589]">{t("Canadian wage data (CAD)")}</p>
      <ul className="mt-1.5 space-y-1.5">
        {salaries.map((band, index) => (
          <li key={`${band.jobTitle}-${index}`} className="border-l-2 border-[#E0E8E9] pl-2.5 text-xs leading-5 text-[#2F3E46]">
            <span className="font-semibold">{band.jobTitle}</span>
            {band.experience ? <span className="text-[#5A6B6E]"> · {band.experience}</span> : null}
            <span className="block font-bold text-[#06424B]">
              {formatCadRange(band.minCad, band.maxCad, band.period, t)}
              {typeof band.medianCad === "number" ? ` · ${t("median")} CAD ${cadAmount(band.medianCad)}` : ""}
            </span>
            {(band.source || band.dataYear) && (
              <span className="block text-[11px] text-[#718589]">{[band.source, band.dataYear].filter(Boolean).join(" · ")}</span>
            )}
          </li>
        ))}
      </ul>
      {studentText(note) && <p className="mt-1.5 text-[11px] leading-5 text-[#718589]">{studentText(note)}</p>}
    </div>
  );
}

function AssistantAnswer({ data: reply }) {
  const { t } = useTranslation("ui");
  // The reply in the selected language (the stored reply stays as received).
  const data = useChatbotDisplay(reply);
  const roadmaps = data.careerRoadmaps || [];
  const roles = data.suggestedRoles || [];
  const skills = data.skillSuggestions || [];
  const courses = data.recommendedCourses || [];
  const improvements = data.improvements || [];
  // ChatbotOut.enrolledCourses (list); performance.enrolledCourses is a count.
  const enrolled = courseArray(data);
  const performance = data.performance;
  // ChatbotOut.dataSources is backend status metadata and is not shown to students.
  const note = studentText(data.recommendationsNote);

  return (
    <div className="space-y-4">
      <AnswerText text={data.answer} removed={data.nonCanadianSalariesRemoved} />

      {performance && (
        <Section icon={Gauge} title={t("Your learning performance")} defaultOpen>
          <PerformanceSummary performance={performance} />
          <Heading>{t("Enrolled courses")}</Heading>
          {enrolled.length > 0 ? (
            <CourseProgressRows courses={enrolled} />
          ) : (
            // performance.enrolledCourses is only a count: offer the same chatbot's course list.
            <CourseDetailsMissing total={performance.enrolledCourses} status="idle" onRequest={() => sendCareerQuestion(COURSE_LIST_QUESTION)} />
          )}
          {performance.needsAttention?.length > 0 && (
            <>
              <Heading>{t("Needs attention")}</Heading>
              <ul className="space-y-2">
                {performance.needsAttention.map((item, index) => (
                  <AssessmentRow key={`a-${item.courseId}-${item.assessment}-${index}`} item={item} action={actionFor(item, improvements)} />
                ))}
              </ul>
            </>
          )}
          <StrongAreas items={performance.strongAreas} />
        </Section>
      )}

      {roadmaps.map((roadmap, index) => (
        <Section key={`${roadmap.role}-${index}`} icon={Route} title={t("Career roadmap: {{role}}", { role: roadmap.role })} defaultOpen={index === 0}>
          {roadmap.summary && <p className="text-xs leading-5 text-[#2F3E46]">{roadmap.summary}</p>}
          {roadmap.matchReason && <p className="mt-1 text-xs leading-5 text-[#5A6B6E]">{roadmap.matchReason}</p>}
          {typeof roadmap.progressPercentage === "number" && (
            <div className="mt-2">
              <div className="flex justify-between text-[11px] font-semibold text-[#5A6B6E]">
                <span>{roadmap.path || t("Progress")}</span>
                <span className="text-[#06424B]">{Math.round(roadmap.progressPercentage)}%</span>
              </div>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-[#E5ECEE]" aria-hidden="true">
                <div className="h-full rounded-full bg-[#06424B]" style={{ width: `${Math.max(0, Math.min(100, roadmap.progressPercentage))}%` }} />
              </div>
            </div>
          )}
          {roadmap.steps?.length > 0 && (
            <ol className="mt-3 space-y-2">
              {[...roadmap.steps].sort((a, b) => a.order - b.order).map((step) => (
                <li key={`${step.order}-${step.skill}`} className="flex gap-2.5">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#E8F0F1] text-[10px] font-bold text-[#06424B]">{step.order}</span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[13px] font-semibold text-[#1F2933]">{step.skill}</span>
                      <Pill tone={STEP_TONE[step.status] || "neutral"}>{t(STEP_LABEL[step.status] || step.status)}</Pill>
                    </div>
                    {step.description && <p className="text-xs leading-5 text-[#5A6B6E]">{step.description}</p>}
                    {(step.enrolledCourseName || step.catalogCourseName) && (
                      <p className="text-[11px] text-[#718589]">{t("Course")}: {step.enrolledCourseName || step.catalogCourseName}</p>
                    )}
                  </div>
                </li>
              ))}
            </ol>
          )}
          <SalaryList salaries={roadmap.salaries} note={roadmap.salaryNote} />
        </Section>
      ))}

      {roles.length > 0 && (
        <Section icon={BriefcaseBusiness} title={t("Suggested roles")} defaultOpen={!roadmaps.length}>
          <ul className="space-y-2.5">
            {roles.map((role, index) => (
              <li key={`${role.role}-${index}`} className="text-xs">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[13px] font-semibold text-[#1F2933]">{role.role}</span>
                  {role.fit && <Pill tone="teal">{role.fit}</Pill>}
                  {role.status && <Pill tone="neutral">{t(ROLE_STATUS_LABEL[role.status] || role.status)}</Pill>}
                </div>
                {role.reason && <p className="mt-0.5 leading-5 text-[#5A6B6E]">{role.reason}</p>}
                {role.skillsLeft?.length > 0 && (
                  <p className="mt-0.5 text-[#5A6B6E]"><strong>{t("Skills left")}:</strong> {role.skillsLeft.join(", ")}</p>
                )}
                <SalaryList salaries={role.salaries} />
              </li>
            ))}
          </ul>
        </Section>
      )}

      {skills.length > 0 && (
        <Section icon={TrendingUp} title={t("Skill suggestions")}>
          <ul className="space-y-2">
            {skills.map((item, index) => (
              <li key={`${item.skill}-${index}`} className="text-xs leading-5">
                <span className="text-[13px] font-semibold text-[#1F2933]">{item.skill}</span>
                {item.targetRole ? <span className="text-[#718589]"> · {item.targetRole}</span> : null}
                <p className="text-[#5A6B6E]">{item.reason}</p>
                {item.matchingCourseName && <p className="text-[11px] text-[#718589]">{t("Course")}: {item.matchingCourseName}</p>}
              </li>
            ))}
          </ul>
        </Section>
      )}

      {courses.length > 0 && (
        <Section icon={BookOpenCheck} title={t("Recommended courses")}>
          <ul className="space-y-2">
            {courses.map((course, index) => (
              <li key={`${course.courseName}-${index}`} className="text-xs leading-5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[13px] font-semibold text-[#1F2933]">{course.courseName}</span>
                  {course.availableOnPlatform ? <Pill tone="success">{t("On Skill Next")}</Pill> : <Pill tone="neutral">{t("External")}</Pill>}
                </div>
                {course.category && <p className="text-[11px] text-[#718589]">{course.category}</p>}
                {course.reason && <p className="text-[#5A6B6E]">{course.reason}</p>}
              </li>
            ))}
          </ul>
        </Section>
      )}

      {improvements.length > 0 && (
        <Section icon={Lightbulb} title={t("Improvements")}>
          <ul className="space-y-2">
            {improvements.map((item, index) => (
              <li key={`${item.courseId}-${item.area}-${index}`} className="text-xs leading-5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Pill tone={PRIORITY_TONE[item.priority] || "neutral"}>{t(item.priority === "high" ? "High priority" : item.priority === "medium" ? "Medium priority" : "Low priority")}</Pill>
                  <span className="font-semibold text-[#1F2933]">{item.courseName} · {item.area}</span>
                </div>
                <p className="text-[#5A6B6E]">{item.issue}</p>
                <p className="text-[#06424B]">{item.action}</p>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {enrolled.length > 0 && !performance && (
        <Section icon={BookOpenCheck} title={t("Your enrolled courses")} defaultOpen>
          <CourseProgressRows courses={enrolled} />
        </Section>
      )}

      {data.exploreRoles?.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {data.exploreRoles.map((role) => <Pill key={role} tone="neutral">{role}</Pill>)}
        </div>
      )}

      {(note || data.generatedBy === "fallback") && (
        <div className="space-y-1 text-[11px] leading-5 text-[#718589]">
          {note && <p>{note}</p>}
          {data.generatedBy === "fallback" && <p>{t("This answer was generated from Skill Next rules because the AI service was unavailable.")}</p>}
        </div>
      )}
    </div>
  );
}

export default AssistantAnswer;
