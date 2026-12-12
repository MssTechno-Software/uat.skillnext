// Job listing UI for GET /api/jobs/canada (ApiResponse<CanadaJobsOut>.data).
// Every posting the API returns is shown, whatever its location, with the
// location as published. Pay is shown as CAD only when it is confirmed as CAD
// (see ../canadaMarket.js). Nothing is filled in or estimated.

import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useApiText } from "../../../../i18n/useApiText";
import {
  BriefcaseBusiness,
  Check,
  ExternalLink,
  MapPin,
  RotateCcw,
  SearchX,
  Sparkles,
  Target,
  TriangleAlert,
  X,
} from "lucide-react";

import { Btn, cx } from "../../../../components/student/ui";
import { formatDate } from "../careerFormat";
import { isInternship, isJustPosted } from "./jobFilters";
import { hasUnverifiedSalary, jobSalaryCad } from "../canadaMarket";

const MAX_SKILLS = 4;

const safeUrl = (value) => (/^https?:\/\//i.test(String(value || "")) ? String(value) : null);

const plainText = (value) =>
  String(value || "")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, " ")
    .trim();

const textList = (value) => (Array.isArray(value) ? value.filter((item) => typeof item === "string" && item.trim()) : []);

// workMode is a documented enum (onsite | hybrid | remote).
const WORK_MODES = { onsite: "On-site", hybrid: "Hybrid", remote: "Remote" };

const humanize = (value) => {
  const text = String(value || "").replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : "";
};

function Badge({ tone = "neutral", icon: Icon, children }) {
  const tones = {
    gold: "bg-[#FFAB0B] text-[#06424B]",
    teal: "bg-[#06424B] text-white",
    soft: "bg-[#FFF4DC] text-[#7A5200]",
    neutral: "bg-[#EEF3F4] text-[#435C64]",
  };
  return (
    <span className={cx("inline-flex h-6 items-center gap-1 rounded-full px-2.5 text-[11px] font-bold", tones[tone])}>
      {Icon && <Icon size={12} aria-hidden="true" />}
      {children}
    </span>
  );
}

/** Card used by the Job & Internship Openings grid. Every value comes from the API response. */
function JobCard({ job }) {
  const { t } = useTranslation("ui");
  // Title and description in the selected language; company and location as published.
  const { tx } = useApiText();
  const [expanded, setExpanded] = useState(false);

  const applyUrl = safeUrl(job.applyUrl);
  const salary = jobSalaryCad(job, t);
  const description = plainText(tx(job.description));
  const longDescription = description.length > 160;
  const posted = job.postedAt ? formatDate(job.postedAt) : "";
  const location = typeof job.location === "string" ? job.location.trim() : "";
  const matchedSkills = textList(job.matchedSkills);
  const matchedCourses = textList(job.matchedCourses);
  const workMode = job.workMode ? (WORK_MODES[String(job.workMode).toLowerCase()] ? t(WORK_MODES[String(job.workMode).toLowerCase()]) : humanize(job.workMode)) : job.remote === true ? t("Remote") : "";
  const fresh = isJustPosted(job);
  const internship = isInternship(job);
  const type = job.employmentType ? humanize(job.employmentType) : internship ? t("Internship") : "";
  // CanadaJobOut.matchScore (integer, 0 when the posting does not match the student's courses).
  const matchScore = typeof job.matchScore === "number" && job.matchScore > 0 ? job.matchScore : null;
  const highlighted = fresh || job.isRecommended;

  return (
    <li
      data-job
      className={cx(
        "flex min-w-0 flex-col rounded-2xl border bg-white p-5 shadow-[0_3px_14px_rgba(6,66,75,0.045)] transition-[border-color,box-shadow] duration-200 hover:shadow-[0_8px_24px_rgba(6,66,75,0.09)]",
        highlighted ? "border-[#F2CD7A]" : "border-[#E0E8E9] hover:border-[#C8D8DA]"
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-wrap gap-1.5">
          {fresh && <Badge tone="gold">{t("Just posted")}</Badge>}
          {type && <Badge tone="teal">{internship && job.employmentType ? `${t("Internship")} · ${type}` : type}</Badge>}
          {workMode && <Badge>{workMode}</Badge>}
        </div>
        {job.company && (
          <p className="max-w-[45%] shrink-0 break-words pt-1 text-right text-xs font-semibold text-[#5A6B6E]">
            {job.company}
          </p>
        )}
      </div>

      <h3 className="mt-3 text-[15px] font-bold leading-6 text-[#0F2E33]">{tx(job.title)}</h3>

      <p data-job-location className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#5A6B6E]">
        <span className="inline-flex min-w-0 items-center gap-1">
          <MapPin size={12} className="shrink-0 text-[#8A9B9E]" aria-hidden="true" />
          <span className="min-w-0 break-words">{location || t("Location not specified")}</span>
        </span>
        {posted && <span aria-hidden="true" className="text-[#B5C2C4]">·</span>}
          {posted && (
            <span className="inline-flex items-center gap-1">
              <span>{t("Posted")}</span>
              <time dateTime={job.postedAt}>{posted}</time>
            </span>
          )}
      </p>

      {description && (
        <div className="mt-3">
          <p className={cx("text-[13px] leading-[22px] text-[#4F6266]", !expanded && "line-clamp-3")}>{description}</p>
          {longDescription && (
            <button
              type="button"
              onClick={() => setExpanded((value) => !value)}
              aria-expanded={expanded}
              className="mt-1 !text-xs !font-semibold text-[#06424B] underline-offset-2 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FFAB0B]/50"
            >
              {expanded ? t("Show less") : t("Show more")}
            </button>
          )}
        </div>
      )}

      {(job.isRecommended || matchScore != null || matchedSkills.length > 0) && (
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          {matchScore != null && (
            <span data-match-score className="inline-flex h-6 items-center gap-1 rounded-full bg-[#06424B] px-2.5 text-[11px] font-bold text-white">
              <Target size={12} className="text-[#FFAB0B]" aria-hidden="true" />
              {t("Match score: {{score}}", { score: matchScore })}
            </span>
          )}
          {job.isRecommended && <Badge tone="soft" icon={Sparkles}>{t("Matches your courses")}</Badge>}
          {matchedSkills.slice(0, MAX_SKILLS).map((skill) => (
            <span key={skill} className="inline-flex h-6 items-center gap-1 rounded-md border border-[#E0E8E9] bg-[#F7FAFA] px-2 text-[11px] font-semibold text-[#435C64]">
              <Check size={11} className="text-[#1D7A5C]" aria-hidden="true" />
              {skill}
            </span>
          ))}
          {matchedSkills.length > MAX_SKILLS && (
            <span className="text-[11px] text-[#8A9B9E]">{t("+{{count}} more", { count: matchedSkills.length - MAX_SKILLS })}</span>
          )}
        </div>
      )}

      {matchedCourses.length > 0 && (
        <p className="mt-2 text-xs text-[#5A6B6E]">
          <span className="font-semibold text-[#435C64]">{t("Related courses")}:</span> {matchedCourses.join(", ")}
        </p>
      )}

      <div className="mt-auto pt-4">
        <div className="flex flex-wrap items-end justify-between gap-3 border-t border-[#EEF3F4] pt-4">
          <div className="min-w-0">
            {salary ? (
              <p className="break-words text-[15px] font-extrabold leading-5 text-[#06424B]">{salary}</p>
            ) : (
              <p className="text-xs text-[#8A9B9E]">{hasUnverifiedSalary(job) ? t("Salary not confirmed in CAD") : t("Salary not listed")}</p>
            )}
            {job.source && <p className="mt-0.5 break-words text-[11px] text-[#8A9B9E]">{t("via {{source}}", { source: job.source })}</p>}
          </div>

          {applyUrl && (
            <a
              href={applyUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-[#06424B] px-4 !text-[13px] !font-semibold !text-white !no-underline shadow-[0_2px_6px_rgba(6,66,75,0.18)] transition-colors hover:bg-[#0A5963] focus:outline-none focus-visible:ring-4 focus-visible:ring-[#FFAB0B]/35"
            >
              {t("View job")}
              <ExternalLink size={13} aria-hidden="true" />
              <span className="sr-only">{t("(opens in a new tab)")}</span>
            </a>
          )}
        </div>
      </div>
    </li>
  );
}

function JobCardSkeleton({ count }) {
  const { t } = useTranslation("ui");
  return (
    <ul className="grid gap-4 lg:grid-cols-2" aria-busy="true" aria-label={t("Loading job openings")}>
      {Array.from({ length: count }, (_, index) => (
        <li key={index} className="rounded-2xl border border-[#E0E8E9] bg-white p-5">
          <div className="flex justify-between gap-3">
            <span className="h-6 w-28 animate-pulse rounded-full bg-[#EEF3F4]" />
            <span className="h-4 w-20 animate-pulse rounded bg-[#EEF3F4]" />
          </div>
          <span className="mt-4 block h-4 w-3/5 animate-pulse rounded bg-[#E6EDEE]" />
          <span className="mt-2 block h-3 w-2/5 animate-pulse rounded bg-[#EEF3F4]" />
          <span className="mt-4 block h-3 w-full animate-pulse rounded bg-[#F1F5F5]" />
          <span className="mt-2 block h-3 w-4/5 animate-pulse rounded bg-[#F1F5F5]" />
          <div className="mt-5 flex items-center justify-between border-t border-[#EEF3F4] pt-4">
            <span className="h-4 w-24 animate-pulse rounded bg-[#EEF3F4]" />
            <span className="h-9 w-28 animate-pulse rounded-lg bg-[#E6EDEE]" />
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Provider statuses are shown only when they are plain values (the schema leaves them untyped). */
function providerSummary(providers) {
  if (!providers || typeof providers !== "object") return [];
  return Object.entries(providers)
    .filter(([, value]) => ["string", "number", "boolean"].includes(typeof value))
    .map(([name, value]) => `${name}: ${String(value)}`);
}

/**
 * query / onClearSearch are optional: when a search is active the empty state
 * says so and offers to clear it.
 * filterActive: a filter (or the Internships search) is on; onClearFilter resets it.
 * Every job in the response is shown; nothing is filtered out here.
 */
export function JobResults({
  loading,
  data,
  error,
  status,
  retry,
  query = "",
  onClearSearch,
  filterActive = false,
  onClearFilter,
}) {
  const { t } = useTranslation("ui");
  const box = "rounded-2xl border border-[#E0E8E9] bg-white shadow-[0_3px_14px_rgba(6,66,75,0.045)]";

  if (loading) return <JobCardSkeleton count={4} />;

  if (error) {
    return (
      <div role="alert" className={cx("flex flex-col items-center px-4 py-10 text-center", box)}>
        <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#FDF0F0] text-[#B03A3A]">
          <TriangleAlert size={20} aria-hidden="true" />
        </span>
        <p className="mt-3 text-sm font-bold text-[#1F2933]">{status === 401 || status === 403 ? t("Please sign in again to see job openings") : t("We couldn't load job openings")}</p>
        <p className="mt-1 max-w-md text-[13px] leading-5 text-[#5A6B6E]">{t(error)}</p>
        {status !== 401 && (
          <Btn size="sm" variant="outline" icon={RotateCcw} onClick={retry} className="mt-4">{t("Try again")}</Btn>
        )}
      </div>
    );
  }

  if (!data) return null;

  const jobs = data.jobs;
  const providers = providerSummary(data.providers);

  return (
    <div>
      {jobs.length ? (
        <ul className="grid gap-4 lg:grid-cols-2">
          {jobs.map((job, index) => <JobCard key={job.id || index} job={job} />)}
        </ul>
      ) : (
        <div className={cx("flex flex-col items-center px-4 py-10 text-center", box)}>
          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#EEF3F4] text-[#607A7E]">
            {query || filterActive ? <SearchX size={20} aria-hidden="true" /> : <BriefcaseBusiness size={20} aria-hidden="true" />}
          </span>
          <p className="mt-3 text-sm font-bold text-[#1F2933]">
            {filterActive
                ? t("No openings match this filter")
                : query
                  ? t("No jobs match your search")
                  : t("No current openings were found.")}
          </p>
          <p className="mt-1 max-w-md text-[13px] leading-5 text-[#5A6B6E]">
            {query || filterActive
                ? t("Try a different keyword or location, or search on the job sites below.")
                : t("Try another keyword or location, or search on the job sites below.")}
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            {filterActive && onClearFilter && (
              <Btn size="sm" variant="outline" onClick={onClearFilter}>{t("Show all openings")}</Btn>
            )}
            {query && onClearSearch && (
              <Btn size="sm" variant="outline" icon={X} onClick={onClearSearch}>{t("Clear search")}</Btn>
            )}
          </div>
          {providers.length > 0 && <p className="mt-3 text-[11px] text-[#8A9B9E]">{t("Sources checked")}: {providers.join(" · ")}</p>}
        </div>
      )}

    </div>
  );
}
