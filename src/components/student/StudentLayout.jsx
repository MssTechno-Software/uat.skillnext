import { lazy, Suspense } from "react";
import { Outlet, useLocation } from "react-router-dom";
import Sidebar from "../Sidebar";
import QuickActions from "./QuickActions";
import LanguageSwitcher from "../common/LanguageSwitcher";
import { useCareerAssistantOpen } from "../../pages/student/career/assistant/assistantPanelStore";
import CareerAssistantBall from "../../pages/student/career/assistant/CareerAssistantBall";

// AI Career Assistant drawer: loaded only the first time it is opened.
const CareerAssistantDrawer = lazy(() => import("../../pages/student/career/assistant/CareerAssistantDrawer"));

function StudentLayout() {
  const { pathname } = useLocation();
  const assistantOpen = useCareerAssistantOpen();

  // Final assessment should open without the student layout.
  const isFinalAssessmentPage = pathname.startsWith(
    "/student/final-assessment"
  );

  // Standalone exam page: no sidebar and no quick actions.
  if (isFinalAssessmentPage) {
    return (
      <main className="min-h-screen w-full">
        <div className="fixed right-4 top-4 z-[10000] sm:right-6 sm:top-6">
          <LanguageSwitcher variant="floating" />
        </div>
        <Outlet />
      </main>
    );
  }

  // Normal student pages retain the existing layout.
  return (
    <Sidebar>
      <Outlet />
      <QuickActions />
      {/* AI Career Assistant ball above Quick actions; hidden while the drawer is open. */}
      {!assistantOpen && <CareerAssistantBall />}
      {assistantOpen && (
        <Suspense fallback={null}>
          <CareerAssistantDrawer />
        </Suspense>
      )}
    </Sidebar>
  );
}

export default StudentLayout;
