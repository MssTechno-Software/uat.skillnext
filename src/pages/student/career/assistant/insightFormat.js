// Derived values used by the assistant tabs and the career pages.
// Everything is computed from documented ChatbotOut fields only.

/** Sorted steps plus the current skill, the next skill and how many milestones remain. */
export function roadmapStages(roadmap) {
  const steps = [...(roadmap?.steps || [])].sort((a, b) => a.order - b.order);
  const inProgress = steps.find((step) => step.status === "in_progress");
  const lastCompleted = [...steps].reverse().find((step) => step.status === "completed");
  const current = inProgress || lastCompleted || null;
  const currentIndex = current ? steps.indexOf(current) : -1;
  const next =
    steps.find((step) => step.status === "next") ||
    steps.find((step, index) => index > currentIndex && step.status !== "completed" && step !== current) ||
    null;
  const remaining = steps.filter((step) => step.status !== "completed").length;
  return { steps, current, next, remaining, completed: steps.length - remaining };
}

/** The per-course list of a chatbot reply (performance.enrolledCourses is only a count; ChatbotOut.enrolledCourses), or [] when the reply has none. */
export const courseArray = (data) =>
  Array.isArray(data?.enrolledCourses)
    ? data.enrolledCourses.filter((course) => course && course.courseId != null && course.courseName)
    : [];

/** The follow-up question that asks the same chatbot for the per-course list. */
export const COURSE_LIST_QUESTION = "List my enrolled courses with their completion progress.";

/** Attempted, not yet passed, and with attempts left (PerformanceOut.needsAttention). */
export function retakesDue(performance) {
  return (performance?.needsAttention || []).filter(
    (item) => item.passed !== true && item.maxAttempts > 0 && item.attemptsUsed > 0 && item.attemptsUsed < item.maxAttempts
  ).length;
}

export const sameRole = (a, b) => String(a || "").trim().toLowerCase() === String(b || "").trim().toLowerCase();

/** Lowest minCad and highest maxCad across wage bands (for drawing ranges on one scale). */
export function bandScale(bands) {
  const valid = bands.filter((band) => typeof band?.minCad === "number" && typeof band?.maxCad === "number");
  if (!valid.length) return null;
  const low = Math.min(...valid.map((band) => band.minCad));
  const high = Math.max(...valid.map((band) => band.maxCad));
  return high > low ? { low, high } : { low: low - 1, high: high + 1 };
}

export const scalePosition = (value, scale) => Math.max(0, Math.min(100, ((value - scale.low) / (scale.high - scale.low)) * 100));

/** "70.9%" (one decimal at most), or "—" when the API gave no number. */
export const pct = (value) => (typeof value === "number" && Number.isFinite(value) ? `${Math.round(value * 10) / 10}%` : "—");

const sameText = (a, b) => {
  const x = String(a || "").trim().toLowerCase();
  const y = String(b || "").trim().toLowerCase();
  return Boolean(x && y) && (x.includes(y) || y.includes(x));
};

/** True when an improvement (ChatbotOut.improvements) is about the same course and assessment. */
export const sameAssessment = (improvement, item) => improvement.courseId === item.courseId && sameText(improvement.area, item.assessment);

/** The improvement action for the same course and assessment, if the API returned one. */
export const actionFor = (item, improvements = []) => improvements.find((entry) => sameAssessment(entry, item))?.action || "";

// ---------------------------------------------------------------------------
// Career roles (Roles & Pay tab, Skill Gap & Salary Comparison page)
// ---------------------------------------------------------------------------

const list = (value) => (Array.isArray(value) ? value : []);

/**
 * The career roles of a chatbot reply, in one shape. ChatbotOut.careerRoadmaps
 * is the primary source; ChatbotOut.suggestedRoles is used only when the reply
 * has no roadmaps. An empty salaries array never removes a role.
 * skillsLeft: a roadmap's steps that are not "completed" (API statuses), or a
 * suggested role's skillsLeft; null when the reply says nothing about it.
 */
export function careerRoleList(data) {
  const roadmaps = list(data?.careerRoadmaps).filter((item) => item && item.role);
  if (roadmaps.length) {
    return roadmaps.map((item) => {
      const steps = [...list(item.steps)].filter(Boolean).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
      return {
        source: "roadmap",
        role: item.role,
        summary: item.summary || "",
        reason: item.matchReason || "",
        basedOnCourses: list(item.basedOnCourses).filter(Boolean),
        path: item.path || "",
        progressPercentage: typeof item.progressPercentage === "number" ? item.progressPercentage : null,
        steps,
        salaries: list(item.salaries),
        salaryNote: item.salaryNote || "",
        skillsLeft: steps.length ? steps.filter((step) => step.status !== "completed").map((step) => step.skill).filter(Boolean) : null,
        fit: null,
        status: null,
      };
    });
  }
  return list(data?.suggestedRoles)
    .filter((item) => item && item.role)
    .map((item) => ({
      source: "suggested",
      role: item.role,
      summary: "",
      reason: item.reason || "",
      basedOnCourses: list(item.basedOnCourses).filter(Boolean),
      path: "",
      progressPercentage: null,
      steps: [],
      salaries: list(item.salaries),
      salaryNote: "",
      skillsLeft: Array.isArray(item.skillsLeft) ? item.skillsLeft.filter(Boolean) : null,
      fit: item.fit || null,
      status: item.status || null,
    }));
}

/** Roles to explore (ChatbotOut.exploreRoles), without the ones already listed as career roles. */
export function exploreRoleList(data, roles = []) {
  return [...new Set(list(data?.exploreRoles).filter((role) => typeof role === "string" && role.trim()))].filter(
    (role) => !roles.some((item) => sameRole(item.role, role))
  );
}

/** True when any career section of the reply has something to show. */
export const hasCareerData = (data) =>
  careerRoleList(data).length > 0 ||
  list(data?.exploreRoles).length > 0 ||
  list(data?.skillSuggestions).length > 0 ||
  list(data?.recommendedCourses).length > 0;
