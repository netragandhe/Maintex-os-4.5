import apiClient from "./apiClient";

export const traceabilityService = {
  async getGenealogy(lotNumber) {
    return apiClient.get(`/traceability/genealogy/${encodeURIComponent(lotNumber)}`);
  },

  async simulateRecall(lotNumber, reason = "Digital 360 Recall Simulation") {
    return apiClient.post("/traceability/recall/simulate", { lotNumber, reason });
  },
};

export default traceabilityService;
