// Former career page URLs (/student/career, /student/career/assistant,
// /student/career/profile, …). The AI Career Assistant is a drawer
// (assistant/CareerAssistantDrawer), so these routes open it over the
// dashboard instead of rendering a separate page.

import { useEffect } from "react";
import { Navigate } from "react-router-dom";

import { openCareerAssistant } from "./assistant/assistantPanelStore";

function CareerAssistant() {
  useEffect(() => {
    openCareerAssistant();
  }, []);

  return <Navigate to="/student/dashboard" replace />;
}

export default CareerAssistant;
