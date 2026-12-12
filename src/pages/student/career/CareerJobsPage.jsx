// Job Openings — live postings from GET /api/jobs/canada (Canada is the
// default market). Every posting the API returns is shown, whatever its
// location; pay is shown as CAD only when confirmed as CAD (../canadaMarket.js).
// Search, filters and page are kept in the URL so links and back work.
//
// Server-side filters are only the documented query parameters: q, location,
// maxDaysOld, fullTime, workMode, category and salaryMin. The API has no
// experience parameter, so there is no experience filter.

import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { BriefcaseBusiness, ExternalLink, Loader2, MapPin, RotateCcw, Search, Sparkles } from "lucide-react";

import StudentPageHeader from "../../../components/student/StudentPageHeader";
import { Card, cx, PageShell } from "../../../components/student/ui";
import { JobResults } from "./jobs/JobResults";
import { useJobs } from "./jobs/useJobs";
import SelectMenu from "./jobs/SelectMenu";
import JobPagination from "./jobs/JobPagination";

const PER_PAGE = 10;
const MAX_PAGE = 50;
const RESULTS_ID = "career-job-results";
// Canadian job sites only. LinkedIn is listed only when its link is scoped to Canada.
const SEARCH_LINKS = [["indeedCanada", "Indeed Canada"], ["jobBank", "Job Bank"], ["linkedin", "LinkedIn"]];
const safeUrl = (value) => (/^https?:\/\//i.test(String(value || "")) ? String(value) : null);
const canadianLink = (key, value) => {
  const url = safeUrl(value);
  if (!url) return null;
  return key === "linkedin" && !/canada|\.ca(\/|$)/i.test(url) ? null : url;
};

const DATE_OPTIONS = [
  ["", "Any time"],
  ["1", "Past 24 hours"],
  ["3", "Past 3 days"],
  ["7", "Past week"],
  ["14", "Past 2 weeks"],
  ["30", "Past month"],
];
const WORK_MODE_OPTIONS = [
  ["", "Any work mode"],
  ["onsite", "On-site"],
  ["hybrid", "Hybrid"],
  ["remote", "Remote"],
];
const EMPLOYMENT_OPTIONS = [
  ["", "Any type"],
  ["1", "Full-time only"],
];
const FORM_FIELDS = ["q", "location", "days", "fulltime", "mode", "category", "salary"];
const EMPTY_FORM = Object.fromEntries(FORM_FIELDS.map((key) => [key, ""]));

const fieldClass =
  "h-10 w-full rounded-lg border border-[#D5E0E2] bg-white px-3 !text-[13px] text-[#1F2933] outline-none transition-[border-color,box-shadow] placeholder:text-[#8FA0A3] hover:border-[#B9C9CC] focus:border-[#06424B] focus:ring-4 focus:ring-[#FFAB0B]/20";
const labelClass = "mb-1 block text-[11px] font-bold uppercase tracking-[0.06em] text-[#5A6B6E]";

/** Reads the filters from the URL, accepting only documented values. */
function readFilters(params) {
  const days = DATE_OPTIONS.some(([value]) => value && value === params.get("days")) ? params.get("days") : "";
  const mode = WORK_MODE_OPTIONS.some(([value]) => value && value === params.get("mode")) ? params.get("mode") : "";
  const salary = /^\d{1,9}$/.test(params.get("salary") || "") && Number(params.get("salary")) > 0 ? params.get("salary") : "";
  return {
    q: (params.get("q") || "").slice(0, 100),
    location: (params.get("location") || "").slice(0, 100),
    days,
    fulltime: params.get("fulltime") === "1" ? "1" : "",
    mode,
    category: (params.get("category") || "").slice(0, 50),
    salary,
  };
}

function Field({ id, label, children }) {
  return (
    <div className="min-w-0">
      <label id={`${id}-label`} htmlFor={id} className={labelClass}>{label}</label>
      {children}
    </div>
  );
}

function CareerJobsPage() {
  const { t } = useTranslation("ui");
  const [params, setParams] = useSearchParams();

  const filters = readFilters(params);
  const page = Math.min(MAX_PAGE, Math.max(1, Number.parseInt(params.get("page") || "1", 10) || 1));
  const { q, location } = filters;

  // The form follows the URL (back/forward, links) until the student edits it.
  const urlKey = FORM_FIELDS.map((key) => filters[key]).join("|");
  const [draft, setDraft] = useState({ ...filters, source: urlKey });
  if (draft.source !== urlKey) setDraft({ ...filters, source: urlKey });
  const setField = (key) => (event) => setDraft((current) => ({ ...current, [key]: event.target.value }));
  const setChoice = (key) => (value) => setDraft((current) => ({ ...current, [key]: value }));
  const menuOptions = (list) => list.map(([value, label]) => ({ value, label: t(label) }));

  const jobs = useJobs("canada", {
    q,
    location,
    page,
    perPage: PER_PAGE,
    // Relevance ranking (the API's own default is newest first).
    sort: "relevance",
    fullTime: filters.fulltime === "1",
    maxDaysOld: filters.days ? Number(filters.days) : null,
    workMode: filters.mode,
    category: filters.category,
    salaryMin: filters.salary ? Number(filters.salary) : null,
  });
  const { data, loading } = jobs;

  const update = (next) => {
    const merged = { ...filters, page, ...next };
    const clean = {};
    for (const key of FORM_FIELDS) if (merged[key]) clean[key] = String(merged[key]);
    if (merged.page > 1) clean.page = String(merged.page);
    setParams(clean);
  };

  const submit = (event) => {
    event.preventDefault();
    const salary = String(draft.salary || "").replace(/\D/g, "").slice(0, 9);
    update({
      q: draft.q.trim().slice(0, 100),
      location: draft.location.trim().slice(0, 100),
      days: draft.days,
      fulltime: draft.fulltime,
      mode: draft.mode,
      category: draft.category.trim().slice(0, 50),
      salary: Number(salary) > 0 ? String(Number(salary)) : "",
      page: 1,
    });
  };

  const reset = () => {
    setDraft({ ...EMPTY_FORM, source: urlKey });
    update({ ...EMPTY_FORM, page: 1 });
  };
  // One page at a time; the list scrolls back to its top.
  const goToPage = (next) => {
    update({ page: next });
    document.getElementById(RESULTS_ID)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const clearSearch = () => update({ q: "", location: "", page: 1 });

  const serverFilters = Boolean(filters.days || filters.fulltime || filters.mode || filters.category || filters.salary);
  const formDirty = FORM_FIELDS.some((key) => draft[key]) || serverFilters;

  // Pagination follows the response (page, perPage, total); the requested
  // values are used only when the API leaves one out.
  const total = typeof data?.total === "number" ? data.total : null;
  const perPage = Number.isInteger(data?.perPage) && data.perPage > 0 ? data.perPage : PER_PAGE;
  const currentPage = Number.isInteger(data?.page) && data.page > 0 ? data.page : page;
  const lastPage = total != null ? Math.min(MAX_PAGE, Math.max(1, Math.ceil(total / perPage))) : null;
  const hasNext = Boolean(data) && currentPage < MAX_PAGE && (lastPage != null ? currentPage < lastPage : data.jobs.length >= perPage);
  const basedOn = Array.isArray(data?.basedOnCourses) ? data.basedOnCourses.filter((item) => typeof item === "string" && item) : [];
  const recommended = typeof data?.recommendedTotal === "number" ? data.recommendedTotal : 0;
  const searching = Boolean(q || location);
  const pageJobs = data ? data.jobs : [];

  let summary = null;
  if (data) {
    summary = total != null
      ? t("{{count}} jobs found", { count: total })
      : t("{{count}} jobs on this page", { count: pageJobs.length });
  }

  return (
    <PageShell max="max-w-[1100px]">
      <StudentPageHeader
        title={t("Job Openings")}
        subtitle={t("Browse available job opportunities matching your skills and career interests.")}
      />

      {/* SEARCH & FILTERS */}
      <Card className="mb-5 p-4 sm:p-5">
        <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p data-market className="inline-flex items-center gap-2 text-[13px] font-semibold text-[#06424B]">
            <span className="inline-flex h-7 items-center gap-1.5 rounded-full bg-[#06424B] px-3 text-[12px] font-bold text-white">
              <MapPin size={13} aria-hidden="true" />
              {t("Market: Canada")}
            </span>
          </p>
        </div>

        <form onSubmit={submit} role="search" aria-label={t("Search jobs")} data-jobs-filters>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Field id="jobs-keyword" label={t("Job title or keyword")}>
              <input id="jobs-keyword" type="search" enterKeyHint="search" value={draft.q} maxLength={100} onChange={setField("q")} placeholder={t("e.g. Python developer")} className={fieldClass} />
            </Field>
            <Field id="jobs-location" label={t("Location")}>
              <input id="jobs-location" type="text" enterKeyHint="search" autoComplete="address-level2" value={draft.location} maxLength={100} onChange={setField("location")} placeholder={t("City, province or country")} className={fieldClass} />
            </Field>
            <Field id="jobs-days" label={t("Date posted")}>
              <SelectMenu id="jobs-days" value={draft.days} options={menuOptions(DATE_OPTIONS)} onChange={setChoice("days")} />
            </Field>
            <Field id="jobs-fulltime" label={t("Employment type")}>
              <SelectMenu id="jobs-fulltime" value={draft.fulltime} options={menuOptions(EMPLOYMENT_OPTIONS)} onChange={setChoice("fulltime")} />
            </Field>
            <Field id="jobs-mode" label={t("Work mode")}>
              <SelectMenu id="jobs-mode" value={draft.mode} options={menuOptions(WORK_MODE_OPTIONS)} onChange={setChoice("mode")} />
            </Field>
            <Field id="jobs-category" label={t("Category")}>
              <input id="jobs-category" type="text" autoComplete="off" value={draft.category} maxLength={50} onChange={setField("category")} placeholder={t("Any category")} className={fieldClass} />
            </Field>
            <Field id="jobs-salary" label={t("Minimum salary (CAD)")}>
              <input id="jobs-salary" type="number" inputMode="numeric" autoComplete="off" min={0} step={1000} value={draft.salary} onChange={setField("salary")} placeholder={t("Any salary")} className={fieldClass} />
            </Field>
            <div className="flex flex-wrap items-end gap-2">
              <button
                type="button"
                onClick={reset}
                disabled={!formDirty || loading}
                className="inline-flex min-h-10 max-w-full flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#D5E0E2] bg-white px-4 !text-[13px] !font-semibold text-[#435C64] transition-colors hover:border-[#06424B] hover:text-[#06424B] disabled:cursor-not-allowed disabled:opacity-50 focus:outline-none focus-visible:ring-4 focus-visible:ring-[#FFAB0B]/35 lg:flex-none"
              >
                <RotateCcw size={14} aria-hidden="true" />
                {t("Reset")}
              </button>
              <button
                type="submit"
                disabled={loading}
                className="inline-flex min-h-10 max-w-full flex-1 items-center justify-center gap-2 rounded-lg bg-[#06424B] px-5 !text-[13px] !font-semibold text-white shadow-[0_2px_8px_rgba(6,66,75,0.2)] transition-colors hover:bg-[#0A5963] disabled:cursor-wait disabled:opacity-70 focus:outline-none focus-visible:ring-4 focus-visible:ring-[#FFAB0B]/35 lg:flex-none"
              >
                {loading ? <Loader2 size={15} className="animate-spin" aria-hidden="true" /> : <Search size={15} aria-hidden="true" />}
                {t("Search jobs")}
              </button>
            </div>
          </div>
        </form>
      </Card>

      {/* RESULTS BANNER (only after the API has returned results) */}
      {!loading && data && (
        <section data-jobs-banner className="relative mb-5 overflow-hidden rounded-[20px] bg-[#06424B] px-5 py-4 text-white shadow-[0_10px_26px_rgba(6,66,75,0.14)] sm:px-6" aria-label={t("Results summary")}>
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1 bg-[#FFAB0B]" />
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <span className="h-8 w-1.5 rounded-full bg-[#FFAB0B]" aria-hidden="true" />
              <div>
                <p className="text-lg font-extrabold leading-6 tracking-tight">{summary}</p>
                <p className="text-xs text-white/70">
                  {lastPage != null
                    ? t("Page {{page}} of {{total}} ({{count}} per page)", { page: currentPage, total: lastPage, count: perPage })
                    : t("Page {{page}}", { page: currentPage })}
                  {" · "}{t("Canada")}
                </p>
              </div>
            </div>
            {data.searchLinks && SEARCH_LINKS.some(([key]) => canadianLink(key, data.searchLinks[key])) && (
              <div className="flex flex-wrap gap-1.5">
                {SEARCH_LINKS.filter(([key]) => canadianLink(key, data.searchLinks[key])).map(([key, label], index) => (
                  <a
                    key={key}
                    href={canadianLink(key, data.searchLinks[key])}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={cx(
                      "inline-flex h-7 items-center gap-1 rounded-md px-2.5 !text-[11px] !font-bold !no-underline transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FFAB0B]",
                      index === 0 ? "bg-[#FFAB0B] !text-[#06424B] hover:bg-[#FFC13D]" : "border border-white/20 bg-white/10 !text-white hover:bg-white/20"
                    )}
                  >
                    {label}
                    <ExternalLink size={10} aria-hidden="true" />
                    <span className="sr-only">{t("(opens in a new tab)")}</span>
                  </a>
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      {/* ALL JOBS TAB + SUMMARY */}
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        {/* Selected when no search or filter is on; clicking it clears them and shows all jobs. */}
        <div role="group" aria-label={t("Filter openings")} className="flex flex-wrap gap-2">
          <button
            type="button"
            data-all-jobs
            aria-pressed={!searching && !serverFilters}
            onClick={() => (searching || serverFilters) && reset()}
            className={cx(
              "inline-flex min-h-8 items-center gap-1.5 rounded-full border px-3.5 py-1 !text-xs !font-bold transition-colors focus:outline-none focus-visible:ring-4 focus-visible:ring-[#FFAB0B]/35",
              !searching && !serverFilters
                ? "border-[#06424B] bg-[#06424B] text-white"
                : "border-[#D5E0E2] bg-white text-[#435C64] hover:border-[#06424B] hover:text-[#06424B]"
            )}
          >
            <BriefcaseBusiness size={13} aria-hidden="true" />
            {t("All jobs")}
          </button>
        </div>

        <p className="text-[13px] text-[#5A6B6E]" aria-live="polite">
          {loading ? (
            <span className="inline-flex items-center gap-2 font-semibold text-[#435C64]">
              <Loader2 size={14} className="animate-spin" aria-hidden="true" />
              {searching ? t("Searching jobs…") : t("Loading job openings")}
            </span>
          ) : summary ? (
            <>
              <span className="font-bold text-[#0F2E33]">{summary}</span>
              {searching && (
                <span className="text-[#718589]">
                  {" · "}{q && location ? t("“{{q}}” in {{location}}", { q, location }) : q ? `“${q}”` : location}
                </span>
              )}
            </>
          ) : null}
        </p>
      </div>

      {!loading && data && !q && (basedOn.length > 0 || recommended > 0) && (
        <p className="mb-4 flex min-w-0 items-start gap-1.5 text-xs text-[#6B4E12]">
          <Sparkles size={13} className="mt-0.5 shrink-0 text-[#D18F00]" aria-hidden="true" />
          <span>
            {recommended > 0 && t("{{count}} match your courses", { count: recommended })}
            {recommended > 0 && basedOn.length > 0 && " · "}
            {basedOn.length > 0 && `${t("Based on your courses")}: ${basedOn.join(", ")}`}
          </span>
        </p>
      )}

      {/* RESULTS */}
      <div id={RESULTS_ID}>
        <JobResults
          {...jobs}
          filterActive={serverFilters}
          onClearFilter={reset}
          query={q || location}
          onClearSearch={clearSearch}
        />
      </div>

      {data && (currentPage > 1 || hasNext) && (
        <JobPagination
          current={currentPage}
          last={lastPage}
          total={total}
          perPage={perPage}
          count={pageJobs.length}
          hasNext={hasNext}
          disabled={loading}
          onChange={goToPage}
        />
      )}
    </PageShell>
  );
}

export default CareerJobsPage;
