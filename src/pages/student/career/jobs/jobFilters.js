// Job helpers that read only fields returned by GET /api/jobs/{region}.

const DAY_MS = 24 * 60 * 60 * 1000;
export const JUST_POSTED_DAYS = 3;
const INTERNSHIP_PATTERN = /\b(intern|interns|internship|internships|co-?op|stage|stagiaire|apprentice\w*|apprenti\w*)\b/i;

/** Internship, co-op or apprenticeship, judged only from the posting's own title and job type. */
export const isInternship = (job) => INTERNSHIP_PATTERN.test(`${job?.title || ""} ${job?.employmentType || ""}`);

/** Posted within the last JUST_POSTED_DAYS days (from postedAt; false when the date is missing or invalid). */
export const isJustPosted = (job) => {
  const time = Date.parse(job?.postedAt || "");
  if (!Number.isFinite(time)) return false;
  const age = Date.now() - time;
  return age >= -DAY_MS && age <= JUST_POSTED_DAYS * DAY_MS;
};
