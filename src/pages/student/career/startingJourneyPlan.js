// Starting-journey view (Career Roadmap Visualizer) – data rules. The
// enrolment rule (isStartingStudent) is also used by Skill Gap & Salary Comparison.
//
// A student sees the "starting your journey" view instead of the roadmap only
// when the backend reply explicitly shows that they have no enrolments and no
// roadmap progress. Everything shown there comes from the same reply
// (POST /api/chatbot/ask, fullAnalysis); nothing is invented:
//   careers  → careerRoadmaps (or suggestedRoles), without progress / course links
//   courses  → recommendedCourses with availableOnPlatform === true only
//   skills   → skillSuggestions; a skill's course is shown only when that exact
//              course is also one of the platform courses above, otherwise the
//              skill is a learning recommendation without a course.

import { careerRoleList } from "./assistant/insightFormat";

const list = (value) => (Array.isArray(value) ? value : []);
const text = (value) => (typeof value === "string" ? value.trim() : "");
const key = (value) => text(value).toLowerCase().replace(/\s+/g, " ");

/**
 * "none" | "enrolled" | "unknown" from the reply's own fields:
 * performance.enrolledCourses (a count) and the enrolledCourses list.
 *   enrolled → either field shows at least one course
 *   none     → the fields that are present all show zero (count 0, empty list)
 *   unknown  → neither field is present, or there is no reply (never "none")
 * Used by both the Career Roadmap and the Skill Gap page.
 */
export function enrollmentStatus(data) {
  if (!data || typeof data !== "object") return "unknown";
  const raw = data.performance?.enrolledCourses;
  const count = typeof raw === "number" && Number.isFinite(raw) ? raw : null;
  const courses = Array.isArray(data.enrolledCourses) ? data.enrolledCourses : null;
  if ((count != null && count > 0) || (courses && courses.length > 0)) return "enrolled";
  if (count != null || courses) return "none";
  return "unknown";
}

/** True when any roadmap shows progress (a percentage above 0, or a completed / in-progress step). */
export function hasJourneyProgress(data) {
  return list(data?.careerRoadmaps).some((roadmap) =>
    (typeof roadmap?.progressPercentage === "number" && roadmap.progressPercentage > 0)
    || list(roadmap?.steps).some((step) => step?.status === "completed" || step?.status === "in_progress")
  );
}

/** Only an explicit "no enrolments" with no progress anywhere shows the starting view. */
export const isStartingStudent = (data) => enrollmentStatus(data) === "none" && !hasJourneyProgress(data);

/** The skills a career needs, in roadmap order (step skills, else the role's skillsLeft). */
function careerSkills(role) {
  const fromSteps = list(role.steps).map((step) => text(step?.skill)).filter(Boolean);
  const skills = fromSteps.length ? fromSteps : list(role.skillsLeft).map(text).filter(Boolean);
  return [...new Map(skills.map((skill) => [key(skill), skill])).values()];
}

/**
 * Everything the starting view shows, built only from the reply.
 * { careers, courses, skills, note, hasRecommendations }
 */
export function startingPlan(data) {
  const careers = careerRoleList(data).map((role) => ({
    role: role.role,
    summary: role.summary || role.reason || "",
    fit: role.fit || null,
    skills: careerSkills(role),
    salaries: list(role.salaries),
  }));

  const seen = new Set();
  const courses = list(data?.recommendedCourses)
    .filter((course) => course?.availableOnPlatform === true && text(course.courseName))
    .filter((course) => {
      const id = key(course.courseName);
      if (seen.has(id)) return false;
      seen.add(id);
      return true;
    })
    .map((course) => ({
      courseName: text(course.courseName),
      category: text(course.category),
      reason: text(course.reason),
      unlocksRoles: list(course.unlocksRoles).map(text).filter(Boolean),
    }));

  const platformCourse = new Map(courses.map((course) => [key(course.courseName), course.courseName]));
  const skills = list(data?.skillSuggestions)
    .filter((item) => text(item?.skill))
    .map((item) => ({
      skill: text(item.skill),
      targetRole: text(item.targetRole),
      reason: text(item.reason),
      // Only a course confirmed as a platform course by the same reply.
      courseName: platformCourse.get(key(item.matchingCourseName)) || null,
    }));

  return {
    careers,
    courses,
    skills,
    note: text(data?.recommendationsNote),
    hasRecommendations: careers.length > 0 || courses.length > 0 || skills.length > 0,
  };
}
