import { lazy, Suspense } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import SearchResults from "../pages/student/SearchResults";
import Loader from "../components/Loader";

// Common layout for all student pages
import StudentLayout from "../components/student/StudentLayout";

// Dashboard and learning pages
import StudentDashboard from "../pages/student/StudentDashboard";
import MyLearning from "../pages/student/MyLearning";
import FinalAssessmentPage from "../pages/student/FinalAssessmentPage";

// Explore Topics and lesson pages
import ExploreTopics from "../pages/student/ExploreTopics";
import TopicDetails from "../pages/student/TopicDetails";
import LessonContent from "../pages/student/LessonContent";

// API-based module assessment pages
import QuizPage from "../pages/student/QuizPage";
import AssessmentResultPage from "../pages/student/AssessmentResultPage";

// Study Resources
import StudyResources from "../pages/student/StudyResources";

// Interview Preparation pages
import AIPractice from "../pages/student/AIPractice";
import SelfIntroductionPractice from "../pages/student/SelfIntroductionPractice";
import InterviewPrepCourses from "../pages/student/InterviewPrepCourses";
import InterviewPrepDifficulty from "../pages/student/InterviewPrepDifficulty";
import TopicTheoryPractice from "../pages/student/TopicTheoryPractice";
import AIFeedback from "../pages/student/AIFeedback";
import TopicTheoryFeedback from "../pages/student/TopicTheoryFeedback";

// Analytics
import MyAnalytics from "../pages/student/MyAnalytics";

// Other student pages
import Certificates from "../pages/student/Certificates";
import Calendar from "../pages/student/Calendar";
import StudentSettings from "../pages/student/StudentSettings";
import HelpSupport from "../pages/student/HelpSupport";

// AI Career Assistant (a drawer, see StudentLayout) and Job Openings.
// Lazy loaded so the existing pages do not load their code.
const CareerAssistantRedirect = lazy(() => import("../pages/student/career/CareerAssistant"));
const CareerJobsPage = lazy(() => import("../pages/student/career/CareerJobsPage"));
const CareerRoadmapVisualizer = lazy(() => import("../pages/student/career/CareerRoadmapVisualizer"));
const SkillGapComparison = lazy(() => import("../pages/student/career/SkillGapComparison"));

function CareerPage({ children }) {
  return (
    <Suspense fallback={<Loader open blur={false} />}>
      {children}
    </Suspense>
  );
}

function StudentRoutes() {
  return (
    <Routes>
      {/* All student routes share the same layout */}
      <Route element={<StudentLayout />}>
        {/* Global Search Results */}
        <Route path="search" element={<SearchResults />} />

        {/* Redirect the default student route to Dashboard */}
        <Route index element={<Navigate to="dashboard" replace />} />

        {/* Student Dashboard */}
        <Route path="dashboard" element={<StudentDashboard />} />

        {/* My Learning - API enrolled courses and course modules */}
        <Route path="my-learning" element={<MyLearning />} />

        {/* Explore Topics */}
        <Route path="topics" element={<ExploreTopics />} />

        {/* Technology Details */}
        <Route path="topics/:technologySlug" element={<TopicDetails />} />

        {/* Individual Module Lesson */}
        <Route
          path="topics/:technologySlug/topic/:topicId"
          element={<LessonContent />}
        />

        {/* API-based Module Assessment */}
        <Route
          path="assessments/:assignmentId"
          element={<QuizPage />}
        />

        {/* API-based Assessment Result */}
        <Route
          path="assessment-result"
          element={<AssessmentResultPage />}
        />

        <Route
          path="final-assessment"
          element={<FinalAssessmentPage />}
        />

        {/* Study Resources */}
        <Route path="resources" element={<StudyResources />} />

        {/* Interview Preparation */}
        <Route path="ai-practice" element={<AIPractice />} />

        {/* Self Introduction Practice */}
        <Route
          path="ai-practice/self-introduction"
          element={<SelfIntroductionPractice />}
        />

        {/* Interview Preparation Course Selection */}
        <Route
          path="ai-practice/topic-theory"
          element={<InterviewPrepCourses />}
        />

        {/* Interview Difficulty Selection - Direct Course Flow */}
        <Route
          path="ai-practice/topic-theory/:courseId/difficulty"
          element={<InterviewPrepDifficulty />}
        />

        {/* Topic Theory Interview */}
        <Route
          path="ai-practice/topic-theory/interview"
          element={<TopicTheoryPractice />}
        />

        {/* Topic Theory API Feedback - Separate page */}
        <Route
          path="ai-practice/topic-theory/feedback"
          element={<TopicTheoryFeedback />}
        />

        {/* Self Introduction AI Feedback - Existing page unchanged */}
        <Route
          path="ai-practice/feedback"
          element={<AIFeedback />}
        />

        {/* My Analytics */}
        <Route path="my-analytics" element={<MyAnalytics />} />

        {/* Certificates */}
        <Route path="certificates" element={<Certificates />} />

        {/* Calendar */}
        <Route path="calendar" element={<Calendar />} />

        {/* Student Settings */}
        <Route path="settings" element={<StudentSettings />} />

        {/* Help and Support */}
        <Route path="support" element={<HelpSupport />} />

        {/* Job Openings */}
        <Route path="career/jobs" element={<CareerPage><CareerJobsPage /></CareerPage>} />

        {/* Career Roadmap Visualizer (sidebar) and Skill Gap & Salary
            Comparison (opened from the assistant's Roles & Pay tab) */}
        <Route path="career/roadmap" element={<CareerPage><CareerRoadmapVisualizer /></CareerPage>} />
        <Route path="career/skill-gap" element={<CareerPage><SkillGapComparison /></CareerPage>} />

        {/* Former career pages (overview, profile, explore, skills, assistant): their content now lives in the AI Career Assistant
            drawer, so old links open it. */}
        <Route path="career" element={<CareerPage><CareerAssistantRedirect /></CareerPage>} />
        <Route path="career/*" element={<CareerPage><CareerAssistantRedirect /></CareerPage>} />
      </Route>

      {/* Redirect invalid student routes to Dashboard */}
      <Route path="*" element={<Navigate to="dashboard" replace />} />
    </Routes>
  );
}

export default StudentRoutes;
