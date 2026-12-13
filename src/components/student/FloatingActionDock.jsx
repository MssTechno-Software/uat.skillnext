// One floating action dock for every student page (bottom-right).
//
// - AI Career Assistant: primary action (larger, on top).
// - Quick actions: secondary action below it; its label sits under the ball
//   and its shortcut panel still opens to the left.
// Both controls share one centred column, so they always line up. The dock
// keeps a safe distance from the screen edges (including the iOS home
// indicator) at every breakpoint. While the assistant drawer is open its ball
// is hidden; Quick actions stays where it is (the column is anchored at the
// bottom).
//
// Each slot has the control's exact size; the control's own anchor sits at the
// slot's centre (see QuickActions / CareerAssistantBall).

import QuickActions from "./QuickActions";
import CareerAssistantBall from "../../pages/student/career/assistant/CareerAssistantBall";
// Pages keep their content clear of the dock with DOCK_GUTTER (floatingDock.js).
import { DOCK_SLOT } from "./floatingDock";

function FloatingActionDock({ assistantOpen }) {
  return (
    <div
      data-floating-dock
      className="pointer-events-none fixed bottom-[calc(1rem+env(safe-area-inset-bottom))] right-4 z-50 flex flex-col items-center gap-3 pb-7 sm:bottom-6 sm:right-6 lg:right-8"
    >
      {!assistantOpen && (
        <div className={`pointer-events-auto relative ${DOCK_SLOT.primary}`}>
          <CareerAssistantBall />
        </div>
      )}
      <div className={`pointer-events-auto relative ${DOCK_SLOT.secondary}`}>
        <QuickActions />
      </div>
    </div>
  );
}

export default FloatingActionDock;
