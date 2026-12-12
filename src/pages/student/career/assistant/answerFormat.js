// Display helpers shared by the Career Assistant answers and the roadmap page.
// Values are the enums documented for RoadmapStepOut.status in the backend schema.

export const STEP_TONE = { completed: "success", in_progress: "gold", next: "teal", upcoming: "neutral" };
export const STEP_LABEL = { completed: "Completed", in_progress: "In progress", next: "Next", upcoming: "Upcoming" };

// Backend diagnostics ("Sources: paths: ok · salaries: ok", "Salaries: ok") are
// not for students. A line (or a trailing "Sources: …" part of a line) made
// only of "name: status" pairs is removed; all other text is kept as written.
const STATUS = "(?:ok|okay|success|succeeded|error|failed|failure|fallback|unavailable|skipped|timeout|cached|missing)";
const PAIR = `[a-z_][\\w ]{0,30}?\\s*[:=]\\s*${STATUS}`;
const META_LINE = new RegExp(`^(?:[-*•]\\s*)?(?:(?:data\\s+)?sources?\\s*:\\s*)?${PAIR}(?:\\s*[·,;|]\\s*${PAIR})*\\s*[.·,;|]?$`, "i");
const META_TAIL = new RegExp(`\\s*[(\\[]?(?:data\\s+)?sources?\\s*:\\s*${PAIR}(?:\\s*[·,;|]\\s*${PAIR})*\\s*[)\\]]?\\s*[.·,;|]?$`, "i");

/** Student-facing text without backend status / diagnostic lines; "" when nothing else is left. */
export function studentText(text) {
  return String(text || "")
    .split(/\r?\n/)
    .filter((line) => !META_LINE.test(line.trim()))
    .map((line) => line.replace(META_TAIL, ""))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Plain text of an answer, for the browser's read-aloud voice. */
export function answerToSpeech(text) {
  return String(text || "")
    .replace(/<[^>]*>/g, " ")
    .replace(/[#*_`>]/g, "")
    .replace(/^\s*[-•]\s+/gm, "")
    .replace(/\s+/g, " ")
    .trim();
}
