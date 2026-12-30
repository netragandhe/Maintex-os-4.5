import apiClient from "./apiClient";

export const workforceService = {
  // R08: Qualifications & Reminders
  async getQualifications(params = {}) {
    return apiClient.get("/workforce/qualifications", { params });
  },
  async createQualification(payload) {
    return apiClient.post("/workforce/qualifications", payload);
  },
  async getQualificationReminders() {
    return apiClient.get("/workforce/qualifications/reminders");
  },

  // R18: Shift Assignments
  async getAssignments(params = {}) {
    return apiClient.get("/workforce/assignments", { params });
  },
  async assignWorkerToShift(payload) {
    return apiClient.post("/workforce/assignments", payload);
  },

  // R38: Attendance & Batch Labour KPI
  async getAttendance(params = {}) {
    return apiClient.get("/workforce/attendance", { params });
  },
  async recordAttendance(payload) {
    return apiClient.post("/workforce/attendance", payload);
  },
  async getLabourKpi(params = {}) {
    return apiClient.get("/workforce/labour-kpi", { params });
  },

  // R39: Staffing Forecast
  async getStaffingForecast(plantId) {
    return apiClient.get("/workforce/staffing-forecast", {
      params: plantId ? { plantId } : {},
    });
  },
};

export default workforceService;
