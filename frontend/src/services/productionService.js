import apiClient from "./apiClient";

export const productionService = {
  async getOrders(plantId) {
    return apiClient.get(`/production/orders${plantId ? `?plantId=${plantId}` : ""}`);
  },

  async getOrderById(orderId) {
    return apiClient.get(`/production/orders/${orderId}`);
  },

  async createOrder(orderData) {
    return apiClient.post("/production/orders", orderData);
  },

  async createProcessingOrder(orderData) {
    return apiClient.post("/production/orders/processing", orderData);
  },

  async updateOrder(orderId, orderData) {
    return apiClient.put(`/production/orders/${orderId}`, orderData);
  },

  async updateOrderStatus(orderId, status) {
    return apiClient.patch(`/production/orders/${orderId}/status`, { status });
  },

  async generateOrderFromSchedule(data) {
    return apiClient.post("/production/orders/from-schedule", data);
  },

  async recordOrderOutput(orderId, data) {
    return apiClient.post(`/production/orders/${orderId}/output`, data);
  },

  async deleteOrder(orderId) {
    return apiClient.delete(`/production/orders/${orderId}`);
  },

  async getOrderWorkflow(orderId) {
    return apiClient.get(`/production/orders/${orderId}/workflow`);
  },

  async getChildOrders(orderId) {
    return apiClient.get(`/production/orders/${orderId}/children`);
  },

  async executeProcessingWorkflow(orderId) {
    return apiClient.post(`/production/orders/${orderId}/execute-processing`);
  },

  async executePackagingWorkflow(orderId) {
    return apiClient.post(`/production/orders/${orderId}/execute-packaging`);
  },

  async getBatches() {
    return apiClient.get("/production/batches");
  },

  async generateProcessingBatchSteps(batchId) {
    return apiClient.post(`/production/processing-batches/${batchId}/steps/generate`);
  },

  async getProcessingBatchSteps(batchId) {
    return apiClient.get(`/production/processing-batches/${batchId}/steps`);
  },

  async startRecipeExecution(batchId, options = {}) {
    return apiClient.post(`/production/processing-batches/${batchId}/recipe-execution/start`, options);
  },

  async getRecipeExecution(batchId) {
    return apiClient.get(`/production/processing-batches/${batchId}/recipe-execution`);
  },

  async recordBatchWeighing(batchId, weighingData) {
    return apiClient.post(`/production/processing-batches/${batchId}/weighing`, weighingData);
  },

  async getBatchWeighings(batchId) {
    return apiClient.get(`/production/processing-batches/${batchId}/weighing`);
  },

  async getBatchProcessParameters(batchId, stepId = null) {
    const url = stepId
      ? `/production/processing-batches/${batchId}/steps/${stepId}/process-parameters`
      : `/production/processing-batches/${batchId}/process-parameters`;
    return apiClient.get(url);
  },

  async recordBatchProcessParameters(batchId, stepId, parameterData) {
    return apiClient.post(`/production/processing-batches/${batchId}/steps/${stepId}/process-parameters`, parameterData);
  },

  async startBatchStepProcessingTime(batchId, stepId, payload = {}) {
    return apiClient.post(`/production/processing-batches/${batchId}/steps/${stepId}/time/start`, payload);
  },

  async stopBatchStepProcessingTime(batchId, stepId, payload = {}) {
    return apiClient.post(`/production/processing-batches/${batchId}/steps/${stepId}/time/stop`, payload);
  },

  async getBatchProcessingTimes(batchId, stepId = null) {
    const url = stepId
      ? `/production/processing-batches/${batchId}/steps/${stepId}/processing-time`
      : `/production/processing-batches/${batchId}/processing-time`;
    return apiClient.get(url);
  },

  // Task 28 — Yield Recording
  async recordBatchYield(batchId, yieldData) {
    return apiClient.post(`/production/processing-batches/${batchId}/yield`, yieldData);
  },

  async getBatchYield(batchId) {
    return apiClient.get(`/production/processing-batches/${batchId}/yield`);
  },

  // Task 29 — Scrap / Loss Recording
  async recordBatchScrapLoss(batchId, scrapLossData) {
    return apiClient.post(`/production/processing-batches/${batchId}/scrap-loss`, scrapLossData);
  },

  async getBatchScrapLoss(batchId) {
    return apiClient.get(`/production/processing-batches/${batchId}/scrap-loss`);
  },

  // Task 30 — Equipment Usage Recording
  async recordBatchEquipmentUsage(batchId, usageData) {
    return apiClient.post(`/production/processing-batches/${batchId}/equipment-usage`, usageData);
  },

  async getBatchEquipmentUsage(batchId) {
    return apiClient.get(`/production/processing-batches/${batchId}/equipment-usage`);
  },

  // Task 31 — Labour Recording
  async recordBatchLabour(batchId, labourData) {
    return apiClient.post(`/production/processing-batches/${batchId}/labour`, labourData);
  },

  async getBatchLabour(batchId) {
    return apiClient.get(`/production/processing-batches/${batchId}/labour`);
  },

  // Task 32 — Batch Completion
  async getBatchCompletionReadiness(batchId) {
    return apiClient.get(`/production/processing-batches/${batchId}/completion-readiness`);
  },

  async completeProcessingBatch(batchId, completionData = {}) {
    return apiClient.post(`/production/processing-batches/${batchId}/complete`, completionData);
  },

  async completeBatch(batchId, completionData = {}) {
    return apiClient.post(`/production/processing-batches/${batchId}/complete`, completionData);
  },

  async advanceBatchStep(batchId, stepData) {
    return apiClient.post(`/production/batches/${batchId}/steps`, stepData);
  },

  async verifyLot(batchId, lotNo) {
    return apiClient.post(`/production/batches/${batchId}/verify-lot`, { lotNo });
  },

  // Task 34 — CCP Pass / Fail Workflow
  async getBatchCcpChecks(batchId) {
    return apiClient.get(`/production/processing-batches/${batchId}/ccp-checks`);
  },

  async evaluateCcpCheck(batchId, checkId, evaluationData) {
    return apiClient.post(`/production/processing-batches/${batchId}/ccp-checks/${checkId}/evaluate`, evaluationData);
  },

  async correctCcpCheck(batchId, checkId, correctionData) {
    return apiClient.post(`/production/processing-batches/${batchId}/ccp-checks/${checkId}/correct`, correctionData);
  },

  async recordBatchCcpCheck(batchId, checkData) {
    return apiClient.post(`/production/processing-batches/${batchId}/ccp-checks`, checkData);
  },

  async qaRelease(batchId) {
    return apiClient.post(`/production/batches/${batchId}/qa-release`);
  },

  async recordOperatorEntry(entryData) {
    return apiClient.post("/production/hmi/entry", entryData);
  },

  async getDowntime(plantId) {
    return apiClient.get(`/production/downtime${plantId ? `?plantId=${plantId}` : ""}`);
  },

  async logDowntime(downtimeData) {
    return apiClient.post("/production/downtime", downtimeData);
  },

  // --- Plant Manager H/B, OEE, Machines & Shift Handover ---
  async getHbLogs(plantId) {
    return apiClient.get(`/production/hb-logs${plantId ? `?plantId=${plantId}` : ""}`);
  },

  async createHbLog(logData) {
    return apiClient.post("/production/hb-logs", logData);
  },

  async getOEE(plantId, period = "daily") {
    return apiClient.get(`/production/oee?plantId=${plantId || "PLT-01"}&period=${period}`);
  },

  async getPerformance(plantId) {
    return apiClient.get(`/production/performance${plantId ? `?plantId=${plantId}` : ""}`);
  },

  async getMachines(plantId) {
    return apiClient.get(`/production/machines${plantId ? `?plantId=${plantId}` : ""}`);
  },

  async updateMachineStatus(id, status) {
    return apiClient.patch(`/production/machines/${id}/status`, { status });
  },

  async getShiftHandoffs(plantId) {
    return apiClient.get(`/production/shift-handoffs${plantId ? `?plantId=${plantId}` : ""}`);
  },

  async createShiftHandoff(handoffData) {
    return apiClient.post("/production/shift-handoffs", handoffData);
  },

  async getShiftPerformance(plantId) {
    return apiClient.get(`/production/shift-performance${plantId ? `?plantId=${plantId}` : ""}`);
  },

  // MP-2 WP-D: Packaging Setup & Execution (R27) & Batch Mass Balance (R29)
  async verifyPackagingSetup(data) {
    return apiClient.post("/production/packaging/verify-setup", data);
  },

  async executePackagingRun(data) {
    return apiClient.post("/production/packaging/execute", data);
  },

  async listPackagingRuns(productionOrderId) {
    const query = productionOrderId ? `?productionOrderId=${encodeURIComponent(productionOrderId)}` : "";
    return apiClient.get(`/production/packaging/runs${query}`);
  },

  async getBatchMassBalance(batchId) {
    return apiClient.get(`/production/batches/${encodeURIComponent(batchId)}/mass-balance`);
  },
};

export default productionService;
