// User-facing text of a chatbot reply (ChatbotOut, POST /api/chatbot/ask).
//
// One field list drives both steps of the translation flow:
//   chatbotDisplayTexts(data)      → the strings to prepare for the active language
//   mapChatbotText(data, tx)       → a display copy with those strings passed through tx
// IDs, numbers, statuses, priorities, intents, salary amounts, currency and pay
// period (used for formatting) are never included, and the source object is
// never modified.

const isText = (value) => typeof value === "string" && value.trim() !== "";
const list = (value) => (Array.isArray(value) ? value : null);

// Field names per object type. Arrays of strings are listed under `lists`.
const ASSESSMENT = { text: ["courseName", "assessment"] };
const COURSE = { text: ["courseName", "category"] };
const IMPROVEMENT = { text: ["courseName", "area", "issue", "action"] };
const RECOMMENDED_COURSE = { text: ["courseName", "category", "reason"], lists: ["unlocksRoles"] };
const SALARY = { text: ["jobTitle", "experience", "occupationTitle", "source"] };
const STEP = { text: ["skill", "description", "enrolledCourseName", "catalogCourseName"] };
const SKILL = { text: ["skill", "targetRole", "reason", "matchingCourseName"] };
const ROLE = {
  text: ["role", "fit", "reason"],
  lists: ["basedOnCourses", "skillsLeft"],
  objects: { salaries: SALARY },
};
const ROADMAP = {
  text: ["role", "summary", "matchReason", "path", "salaryNote"],
  lists: ["basedOnCourses"],
  objects: { steps: STEP, salaries: SALARY },
};
const PERFORMANCE = { text: ["level"], objects: { needsAttention: ASSESSMENT, strongAreas: ASSESSMENT } };

const REPLY = {
  text: ["answer", "recommendationsNote"],
  lists: ["exploreRoles"],
  objects: {
    enrolledCourses: COURSE,
    improvements: IMPROVEMENT,
    recommendedCourses: RECOMMENDED_COURSE,
    suggestedRoles: ROLE,
    skillSuggestions: SKILL,
    careerRoadmaps: ROADMAP,
  },
  single: { performance: PERFORMANCE },
};

function mapObject(source, spec, fn) {
  if (!source || typeof source !== "object") return source;
  const copy = { ...source };
  (spec.text || []).forEach((key) => {
    if (isText(source[key])) copy[key] = fn(source[key]);
  });
  (spec.lists || []).forEach((key) => {
    const items = list(source[key]);
    if (items) copy[key] = items.map((item) => (isText(item) ? fn(item) : item));
  });
  Object.entries(spec.objects || {}).forEach(([key, itemSpec]) => {
    const items = list(source[key]);
    if (items) copy[key] = items.map((item) => mapObject(item, itemSpec, fn));
  });
  Object.entries(spec.single || {}).forEach(([key, itemSpec]) => {
    if (source[key] && typeof source[key] === "object") copy[key] = mapObject(source[key], itemSpec, fn);
  });
  return copy;
}

/** A display copy of a chatbot reply with every user-facing string passed through fn. */
export const mapChatbotText = (data, fn) => mapObject(data, REPLY, fn);

/** Every user-facing string of a chatbot reply (for translation). */
export function chatbotDisplayTexts(data) {
  const texts = [];
  mapObject(data, REPLY, (text) => {
    texts.push(text);
    return text;
  });
  return texts;
}

// Job postings (GET /api/jobs/canada): only the title and description are
// prose; company, location, URLs and the provider name stay as published.
// (The response's coverageNote is not shown, so it is not translated.)
export function jobDisplayTexts(data) {
  const texts = [];
  (list(data?.jobs) || []).forEach((job) => {
    if (isText(job?.title)) texts.push(job.title);
    if (isText(job?.description)) texts.push(job.description);
  });
  return texts;
}
