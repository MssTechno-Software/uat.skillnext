import API from "./axiosInstance";
import { translateDisplayTexts } from "../services/apiContentTranslation";
import { jobDisplayTexts } from "../services/chatbotDisplayText";
import { onStudentSessionEnd } from "../services/studentSessionCache";

// Live job listings: GET /api/jobs/canada (the endpoint the Job Openings page
// uses). The API also documents GET /api/jobs/international, with fewer filters
// (no workMode, category or salaryMin); it is not used here.
// Auth: HTTPBearer (the shared Axios client adds the student's token).
// Response: ApiResponse<JobsOut> → this returns the `data` object:
//   { page, perPage, total|null, jobs: JobOut[], searchLinks, providers,
//     providerLinks, coverageNote, recommendedTotal, basedOnCourses }
// By default only the pagination parameters are sent: page (1–50) and
// perPage (1–50). Every other documented parameter is sent only when the
// student sets it, and dropped again when it is cleared: q (≤100 chars),
// location (≤100 chars), sort ("date" | "relevance"), fullTime (true only),
// maxDaysOld (1–90) and, for /api/jobs/canada only, workMode ("onsite" |
// "hybrid" | "remote"), category (≤50 chars) and salaryMin (integer > 0).
// No hidden defaults are added.

const CACHE_TTL_MS = 5 * 60 * 1000;
// The backend gathers postings from several external providers, which can be
// slow (especially on a cold start), so allow longer than the default 30 s.
const JOBS_TIMEOUT_MS = 60000;
const cache = new Map();
// Results depend on the student's courses (basedOnCourses / recommendedTotal):
// never reuse them for the next account. Kept in memory only, so a full
// browser reload always requests the listings again (loading state meanwhile).
onStudentSessionEnd(() => cache.clear());
const WORK_MODES = ["onsite", "hybrid", "remote"];

const REGION_PATHS = {
  canada: "/api/jobs/canada",
};

const clampInt = (value, min, max, fallback) => {
  const number = Number.parseInt(value, 10);
  return Number.isFinite(number) ? Math.min(max, Math.max(min, number)) : fallback;
};

/**
 * Fetch job listings. Results are cached briefly and simultaneous identical
 * requests are shared, so revisiting a page does not call the backend again.
 */
export const getJobs = (region, { q = "", location = "", page = 1, perPage = 10, sort = "", fullTime = false, maxDaysOld = null, workMode = "", category = "", salaryMin = null } = {}) => {
  const path = REGION_PATHS[region];

  if (!path) {
    return Promise.reject(new Error(`Unknown job region: ${region}`));
  }

  const params = {
    page: clampInt(page, 1, 50, 1),
    perPage: clampInt(perPage, 1, 50, 10),
  };
  const keyword = String(q || "").trim().slice(0, 100);
  if (keyword) params.q = keyword;
  if (sort === "date" || sort === "relevance") params.sort = sort;
  const trimmedLocation = String(location || "").trim().slice(0, 100);
  if (trimmedLocation) params.location = trimmedLocation;
  if (fullTime === true) params.fullTime = true;
  if (maxDaysOld != null) params.maxDaysOld = clampInt(maxDaysOld, 1, 90, 3);
  if (region === "canada") {
    if (WORK_MODES.includes(workMode)) params.workMode = workMode;
    const trimmedCategory = String(category || "").trim().slice(0, 50);
    if (trimmedCategory) params.category = trimmedCategory;
    const minimum = Number.parseInt(salaryMin, 10);
    if (Number.isFinite(minimum) && minimum > 0) params.salaryMin = minimum;
  }

  const key = `${region}|${JSON.stringify(params)}`;
  const cached = cache.get(key);

  if (cached && Date.now() - cached.at < CACHE_TTL_MS) {
    return cached.promise;
  }

  const promise = API.get(path, {
    params,
    requiresAuth: true,
    timeout: JOBS_TIMEOUT_MS,
    // Job postings come from external providers: the generic response
    // translation is skipped (it would also translate company names and
    // locations); only the title and description are prepared
    // for display below, in either direction (Québec postings can be French).
    skipDynamicTranslation: true,
  }).then(async (response) => {
    const body = response.data;

    if (body?.success === false || !body?.data || !Array.isArray(body.data.jobs)) {
      throw new Error(body?.message || "Job listings are unavailable right now.");
    }

    await translateDisplayTexts(jobDisplayTexts(body.data));
    return body.data;
  });

  cache.set(key, { at: Date.now(), promise });

  // Failed requests must not stay cached.
  promise.catch(() => {
    if (cache.get(key)?.promise === promise) cache.delete(key);
  });

  return promise;
};
