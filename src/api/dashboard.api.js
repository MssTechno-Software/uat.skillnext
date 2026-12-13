import API from "./axiosInstance";
import { onStudentSessionEnd } from "../services/studentSessionCache";

// Share simultaneous dashboard requests.
let dashboardRequest = null;

// A request still running for the previous account is never shared with the next one.
onStudentSessionEnd(() => {
  dashboardRequest = null;
});

// Get student dashboard data.
export const getStudentDashboard = () => {
  if (dashboardRequest) {
    return dashboardRequest;
  }

  const request = API.get("/api/dashboard/me", {
    requiresAuth: true,
  })
    .then((response) => response.data)
    .finally(() => {
      if (dashboardRequest === request) dashboardRequest = null;
    });

  dashboardRequest = request;
  return request;
};