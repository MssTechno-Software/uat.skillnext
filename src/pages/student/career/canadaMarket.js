// Canada-only rules for the whole career module.
//
// The backend has no country parameter. Canadian data is taken only from:
//   - SalaryBandOut: minCad / maxCad / medianCad (always CAD; the documented
//     defaults are currency "CAD", period "per year"; shown per year). minUsd / maxUsd / averageUsd / medianUsd
//     fields are always dropped and never shown or converted.
//   - GET /api/jobs/canada, keeping only postings whose location names a
//     Canadian place; a posting's pay is hidden only when salaryCurrency names
//     a currency other than CAD.

export const MARKET_LABEL = "Canada";

const isCad = (currency) => String(currency ?? "").trim().toUpperCase() === "CAD";

// ---------------------------------------------------------------------------
// Wage bands (ChatbotOut.suggestedRoles[].salaries, careerRoadmaps[].salaries)
// ---------------------------------------------------------------------------

// SalaryBandOut defaults (backend schema): currency "CAD", period "per year".
// The live API may leave these fields out, so the documented defaults apply.
const BAND_PERIOD_DEFAULT = "per year";

// Salaries are shown per year. A figure the API explicitly labels with another
// period is converted with standard full-time assumptions (40 h/week, 52
// weeks/year, 5 days/week); figures already per year are left unchanged.
const YEARLY_FACTOR = { year: 1, month: 12, week: 52, day: 260, hour: 2080 };
const YEARLY_PERIOD = "per year";

/** The period unit ("hour", "year"…) named by an API period string, or null. */
const periodUnit = (period) => PERIODS.find(([pattern]) => pattern.test(String(period || "")))?.[1] || null;

/** The amount per year (whole dollars) for an amount given per `unit`. */
const toYearly = (value, unit) => (typeof value === "number" && Number.isFinite(value) ? Math.round(value * YEARLY_FACTOR[unit]) : value);

/** The band in CAD per year (minCad / maxCad / medianCad) without its USD fields, or null without CAD figures. */
export function canadianBand(band) {
  if (!band || typeof band.minCad !== "number" || typeof band.maxCad !== "number") return null;
  // eslint-disable-next-line no-unused-vars
  const { minUsd, maxUsd, averageUsd, medianUsd, ...rest } = band;
  const period = band.period || BAND_PERIOD_DEFAULT;
  const unit = periodUnit(period);
  if (!unit) return { ...rest, currency: "CAD", period };
  return {
    ...rest,
    minCad: toYearly(band.minCad, unit),
    maxCad: toYearly(band.maxCad, unit),
    medianCad: toYearly(band.medianCad, unit),
    currency: "CAD",
    period: YEARLY_PERIOD,
  };
}

const canadianBands = (list) => (Array.isArray(list) ? list.map(canadianBand).filter(Boolean) : []);

/**
 * ChatbotOut with only Canadian wage bands. `nonCanadianSalariesRemoved`
 * counts the bands that were dropped, so the UI can say so.
 */
export function canadaOnlyAnswer(data) {
  if (!data || typeof data !== "object") return data;
  let removed = 0;
  const clean = (item) => {
    if (!item || !Array.isArray(item.salaries)) return item;
    const salaries = canadianBands(item.salaries);
    removed += item.salaries.length - salaries.length;
    return { ...item, salaries };
  };
  return {
    ...data,
    suggestedRoles: Array.isArray(data.suggestedRoles) ? data.suggestedRoles.map(clean) : data.suggestedRoles,
    careerRoadmaps: Array.isArray(data.careerRoadmaps) ? data.careerRoadmaps.map(clean) : data.careerRoadmaps,
    nonCanadianSalariesRemoved: removed,
  };
}

const FOREIGN_PAY = /\bUSD\b|\bUS (?:market|salar|pay|wage|dollar|job)|\bUS\s?\$|\bU\.S\.(?:A\.)?|\bUnited States\b|\bUSA\b|\bAmerican (?:salar|pay|wage|market)/i;

/** True when an AI reply quotes pay or markets outside Canada. */
export const mentionsForeignPay = (text) => FOREIGN_PAY.test(String(text || ""));

// ---------------------------------------------------------------------------
// Formatting: "CAD $58,240 – $114,400 / year"
// ---------------------------------------------------------------------------

const PERIODS = [
  [/hour/i, "hour"],
  [/year|annual/i, "year"],
  [/month/i, "month"],
  [/week/i, "week"],
  [/day|daily/i, "day"],
];
const PERIOD_LABEL = { hour: "/ hour", year: "/ year", month: "/ month", week: "/ week", day: "/ day" };

/** "/ hour", "/ year"… (translated), or "" when the API gave no recognisable period. */
export function periodLabel(period, t) {
  const unit = PERIODS.find(([pattern]) => pattern.test(String(period || "")))?.[1];
  return unit ? t(PERIOD_LABEL[unit]) : "";
}

/** "$28", "$28.50", "$75,000" — always Canadian dollars. cents: always show 2 decimals ("$50.00"). */
export function cadAmount(value, cents = false) {
  if (typeof value !== "number" || !Number.isFinite(value)) return "";
  const digits = cents || !Number.isInteger(value) ? 2 : 0;
  return new Intl.NumberFormat("en-CA", {
    style: "currency",
    currency: "CAD",
    currencyDisplay: "narrowSymbol",
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value);
}

/** "CAD $75,000 / year" */
export function formatCad(value, period, t) {
  const amount = cadAmount(value);
  if (!amount) return "";
  return [`CAD ${amount}`, period ? periodLabel(period, t) : ""].filter(Boolean).join(" ");
}

/** "CAD $58,240 – $114,400 / year" (or one end when only one is given). */
export function formatCadRange(min, max, period, t) {
  // Both ends use cents when either has them ("$25.00 – $61.54").
  const cents = [min, max].some((value) => typeof value === "number" && !Number.isInteger(value));
  const range = [cadAmount(min, cents), cadAmount(max, cents)].filter(Boolean).join(" – ");
  if (!range) return "";
  return [`CAD ${range}`, period ? periodLabel(period, t) : ""].filter(Boolean).join(" ");
}

// ---------------------------------------------------------------------------
// Job postings (GET /api/jobs/canada)
// ---------------------------------------------------------------------------

const PROVINCE_NAMES =
  /\b(Canada|Alberta|British Columbia|Manitoba|New Brunswick|Newfoundland|Labrador|Nova Scotia|Northwest Territories|Nunavut|Ontario|Prince Edward Island|Qu[eé]bec|Saskatchewan|Yukon)\b/i;
const PROVINCE_CODES = /(^|[\s,(])(AB|BC|MB|NB|NL|NS|NT|NU|ON|PE|PEI|QC|SK|YT)(?=$|[\s,)])/;
const CITIES =
  /\b(Toronto|Vancouver|Montr[eé]al|Calgary|Ottawa|Edmonton|Winnipeg|Mississauga|Brampton|Hamilton|Surrey|Laval|Halifax|Saskatoon|Regina|Kitchener|Waterloo|Burnaby|Markham|Vaughan|Gatineau|Longueuil|Oakville|Kelowna|Fredericton|Moncton|Charlottetown|Whitehorse|Yellowknife|Iqaluit|Sherbrooke|Guelph|Barrie|Abbotsford|Coquitlam|Lethbridge|Sudbury|Thunder Bay|Kingston, ON|London, ON|Victoria, BC|Windsor, ON|Richmond, BC)\b/i;
const US_MARKERS = /\bUnited States\b|\bUSA\b|\bU\.S\.(?:A\.)?|(^|[\s,(-])US(?=$|[\s,)-])/;
const US_STATE_SUFFIX =
  /,\s*(AL|AK|AZ|AR|CA|CO|CT|DE|DC|FL|GA|HI|ID|IL|IN|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VT|VA|WA|WV|WI|WY)(\s+\d{5}(-\d{4})?)?\s*$/;

/**
 * "CA" when the location names a Canadian place, "US" when it names the US,
 * otherwise null. Used only to decide whether an unlabelled salary can be
 * shown as CAD; postings are never hidden because of their location.
 */
export function jobCountry(job) {
  const location = String(job?.location || "").trim();
  if (!location) return null;
  if (US_MARKERS.test(location)) return "US";
  // A province wins over a trailing ", CA" (country code) or a city shared with the US.
  if (PROVINCE_NAMES.test(location) || PROVINCE_CODES.test(location)) return "CA";
  if (US_STATE_SUFFIX.test(location)) return "US";
  if (CITIES.test(location)) return "CA";
  return null;
}

export const isCanadianJob = (job) => jobCountry(job) === "CA";

// Postings from every location are shown. Their pay is shown as CAD only when
// the posting says CAD, or gives no currency and its location is confirmed as
// Canadian; any other pay is not relabelled (it shows "not confirmed in CAD").
const isUnset = (currency) => currency == null || String(currency).trim() === "";
const salaryIsCad = (job) => isCad(job?.salaryCurrency) || (isUnset(job?.salaryCurrency) && isCanadianJob(job));

/** The posting's pay in CAD (per year when the posting names its period); "" when there is none or it is not confirmed as CAD. */
export function jobSalaryCad(job, t) {
  if (!salaryIsCad(job)) return "";
  const unit = periodUnit(job.salaryPeriod);
  if (!unit) return formatCadRange(job.salaryMin, job.salaryMax, job.salaryPeriod, t);
  return formatCadRange(toYearly(job.salaryMin, unit), toYearly(job.salaryMax, unit), YEARLY_PERIOD, t);
}

/** True when the posting lists pay that is not confirmed as CAD. */
export const hasUnverifiedSalary = (job) => (job?.salaryMin != null || job?.salaryMax != null) && !salaryIsCad(job);
