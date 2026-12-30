import { apiClient } from "./apiClient";

export class AdminService {
  async getDashboard() {
    try {
      return await apiClient.get("/admin/dashboard");
    } catch (err) {
      console.warn("Backend getDashboard failed:", err.message);
      throw err;
    }
  }

  async runHealthAudit() {
    try {
      return await apiClient.post("/admin/health-audit", {});
    } catch (err) {
      console.warn("Backend runHealthAudit failed:", err.message);
      throw err;
    }
  }

  async getUsers() {
    try {
      return await apiClient.get("/admin/users");
    } catch (err) {
      console.warn("Backend getUsers fallback:", err.message);
      return [];
    }
  }

  async provisionUser(userData) {
    // No fallback — must go to real backend. Errors surface to the UI.
    return await apiClient.post("/admin/users/provision", userData);
  }

  async editUser(userId, userData) {
    return await apiClient.put(`/admin/users/${userId}`, userData);
  }

  async deleteUser(userId) {
    return await apiClient.delete(`/admin/users/${userId}`);
  }

  async updateUserStatus(userId, status) {
    try {
      return await apiClient.put(`/admin/users/${userId}/status`, { status });
    } catch (err) {
      console.warn("Backend updateUserStatus failed:", err.message);
      throw err;
    }
  }

  async bulkUpdateUserStatus(action) {
    try {
      return await apiClient.post("/admin/users/bulk-status", { action });
    } catch (err) {
      console.warn("Backend bulkUpdateUserStatus failed:", err.message);
      throw err;
    }
  }

  async getInvitations() {
    try {
      return await apiClient.get("/admin/invitations");
    } catch (err) {
      console.warn("Backend getInvitations fallback:", err.message);
      return [];
    }
  }

  async createInvitation(inviteData) {
    return await apiClient.post("/admin/invitations", inviteData);
  }

  async resendInvitation(invitationId) {
    return await apiClient.post(`/admin/invitations/${encodeURIComponent(invitationId)}/resend`, {});
  }

  async updateInvitation(invitationId, updateData) {
    return await apiClient.put(`/admin/invitations/${encodeURIComponent(invitationId)}`, updateData);
  }

  async deleteInvitation(invitationId) {
    return await apiClient.delete(`/admin/invitations/${encodeURIComponent(invitationId)}`);
  }

  async getActivityLogs(query) {
    try {
      const url = query ? `/admin/activity?query=${encodeURIComponent(query)}` : "/admin/activity";
      return await apiClient.get(url);
    } catch (err) {
      console.warn("Backend getActivityLogs fallback:", err.message);
      return [];
    }
  }

  async createActivityLog(data) {
    return await apiClient.post("/admin/activity", data);
  }

  async updateActivityLog(id, data) {
    return await apiClient.put(`/admin/activity/${encodeURIComponent(id)}`, data);
  }

  async deleteActivityLog(id) {
    return await apiClient.delete(`/admin/activity/${encodeURIComponent(id)}`);
  }

  async clearAllActivityLogs() {
    try {
      return await apiClient.delete("/admin/activity");
    } catch (err) {
      console.warn("Backend clearAllActivityLogs failed:", err.message);
      throw err;
    }
  }

  // Roles & Permissions
  async getRoles() {
    try {
      return await apiClient.get("/admin/roles");
    } catch (err) {
      console.warn("Backend getRoles fallback:", err.message);
      return [];
    }
  }

  async createRole(roleData) {
    try {
      return await apiClient.post("/admin/roles", roleData);
    } catch (err) {
      console.warn("Backend createRole error:", err.message);
      throw err;
    }
  }

  async updateRole(id, roleData) {
    try {
      return await apiClient.put(`/admin/roles/${id}`, roleData);
    } catch (err) {
      console.warn("Backend updateRole fallback:", err.message);
      throw err;
    }
  }

  async deleteRole(id) {
    try {
      return await apiClient.delete(`/admin/roles/${id}`);
    } catch (err) {
      console.warn("Backend deleteRole fallback:", err.message);
      throw err;
    }
  }

  async getPermissionMatrix() {
    try {
      return await apiClient.get("/admin/permissions/matrix");
    } catch (err) {
      console.warn("Backend getPermissionMatrix failed:", err.message);
      throw err;
    }
  }

  async updatePermissionMatrix(matrixData) {
    try {
      return await apiClient.post("/admin/permissions/matrix", matrixData);
    } catch (err) {
      console.warn("Backend updatePermissionMatrix failed:", err.message);
      throw err;
    }
  }

  async testPermissionAccess(testData) {
    try {
      return await apiClient.post("/admin/permissions/test", testData);
    } catch (err) {
      console.warn("Backend testPermissionAccess failed:", err.message);
      throw err;
    }
  }

  async updateUserRoleMapping(userId, role) {
    try {
      return await apiClient.put(`/admin/users/${userId}/role`, { role });
    } catch (err) {
      console.warn("Backend updateUserRoleMapping failed:", err.message);
      throw err;
    }
  }

  async getApprovalRules() {
    try {
      return await apiClient.get("/admin/approval-rules");
    } catch (err) {
      console.warn("Backend getApprovalRules fallback:", err.message);
      return [];
    }
  }

  async createApprovalRule(data) {
    try {
      return await apiClient.post("/admin/approval-rules", data);
    } catch (err) {
      console.warn("Backend createApprovalRule fallback:", err.message);
      throw err;
    }
  }

  async updateApprovalRule(id, data) {
    try {
      return await apiClient.put(`/admin/approval-rules/${id}`, data);
    } catch (err) {
      console.warn("Backend updateApprovalRule fallback:", err.message);
      throw err;
    }
  }

  async deleteApprovalRule(id) {
    try {
      return await apiClient.delete(`/admin/approval-rules/${id}`);
    } catch (err) {
      console.warn("Backend deleteApprovalRule fallback:", err.message);
      throw err;
    }
  }

  async getDataHealthScan() {
    return await apiClient.get("/admin/data-health/scan");
  }

  async createDataHealthRecord(category, data) {
    return await apiClient.post(`/admin/data-health/${encodeURIComponent(category)}`, data);
  }

  async updateDataHealthRecord(category, id, data) {
    return await apiClient.put(`/admin/data-health/${encodeURIComponent(category)}/${encodeURIComponent(id)}`, data);
  }

  async deleteDataHealthRecord(category, id) {
    return await apiClient.delete(`/admin/data-health/${encodeURIComponent(category)}/${encodeURIComponent(id)}`);
  }

  async remediateDataHealth(data) {
    return await apiClient.post("/admin/data-health/remediate", data);
  }

  async deleteDataHealth(data) {
    return await apiClient.post("/admin/data-health/delete", data);
  }

  // ── INTEGRATIONS: IOT GATEWAYS ─────────────────────────────────────
  async getIoTGateways() {
    try {
      return await apiClient.get("/admin/integrations/iot");
    } catch (err) {
      console.warn("Backend getIoTGateways failed:", err.message);
      throw err;
    }
  }

  async createIoTGateway(data) {
    try {
      return await apiClient.post("/admin/integrations/iot", data);
    } catch (err) {
      console.warn("Backend createIoTGateway failed:", err.message);
      throw err;
    }
  }

  async updateIoTGateway(id, data) {
    try {
      return await apiClient.put(`/admin/integrations/iot/${encodeURIComponent(id)}`, data);
    } catch (err) {
      console.warn("Backend updateIoTGateway failed:", err.message);
      throw err;
    }
  }

  async deleteIoTGateway(id) {
    try {
      return await apiClient.delete(`/admin/integrations/iot/${encodeURIComponent(id)}`);
    } catch (err) {
      console.warn("Backend deleteIoTGateway failed:", err.message);
      throw err;
    }
  }

  async pingIoTGateways() {
    try {
      return await apiClient.post("/admin/integrations/iot/ping", {});
    } catch (err) {
      console.warn("Backend pingIoTGateways failed:", err.message);
      throw err;
    }
  }

  // ── INTEGRATIONS: ERP CONNECTOR ───────────────────────────────────
  async getERPStatus() {
    try {
      return await apiClient.get("/admin/integrations/erp");
    } catch (err) {
      console.warn("Backend getERPStatus failed:", err.message);
      throw err;
    }
  }

  async syncERP() {
    try {
      return await apiClient.post("/admin/integrations/erp/sync", {});
    } catch (err) {
      console.warn("Backend syncERP failed:", err.message);
      throw err;
    }
  }

  async updateERPConfig(data) {
    try {
      return await apiClient.put("/admin/integrations/erp", data);
    } catch (err) {
      console.warn("Backend updateERPConfig failed:", err.message);
      throw err;
    }
  }

  async getERPEvents() {
    try {
      return await apiClient.get("/admin/integrations/erp/events");
    } catch (err) {
      console.warn("Backend getERPEvents fallback:", err.message);
      return [];
    }
  }

  async deleteERPEvent(id) {
    try {
      return await apiClient.delete(`/admin/integrations/erp/events/${encodeURIComponent(id)}`);
    } catch (err) {
      console.warn("Backend deleteERPEvent failed:", err.message);
      throw err;
    }
  }

  // ── INTEGRATIONS: BARCODE SYMBOLOGY ───────────────────────────────
  async getBarcodeFormats() {
    try {
      return await apiClient.get("/admin/integrations/barcode");
    } catch (err) {
      console.warn("Backend getBarcodeFormats failed:", err.message);
      throw err;
    }
  }

  async createBarcodeFormat(data) {
    try {
      return await apiClient.post("/admin/integrations/barcode", data);
    } catch (err) {
      console.warn("Backend createBarcodeFormat failed:", err.message);
      throw err;
    }
  }

  async updateBarcodeFormat(id, data) {
    try {
      return await apiClient.put(`/admin/integrations/barcode/${encodeURIComponent(id)}`, data);
    } catch (err) {
      console.warn("Backend updateBarcodeFormat failed:", err.message);
      throw err;
    }
  }

  async deleteBarcodeFormat(id) {
    try {
      return await apiClient.delete(`/admin/integrations/barcode/${encodeURIComponent(id)}`);
    } catch (err) {
      console.warn("Backend deleteBarcodeFormat failed:", err.message);
      throw err;
    }
  }

  // ── INTEGRATIONS: REST API KEYS ───────────────────────────────────
  async getApiKeys() {
    try {
      return await apiClient.get("/admin/integrations/apis");
    } catch (err) {
      console.warn("Backend getApiKeys failed:", err.message);
      throw err;
    }
  }

  async createApiKey(data) {
    try {
      return await apiClient.post("/admin/integrations/apis", data);
    } catch (err) {
      console.warn("Backend createApiKey failed:", err.message);
      throw err;
    }
  }

  async updateApiKey(id, data) {
    try {
      return await apiClient.put(`/admin/integrations/apis/${encodeURIComponent(id)}`, data);
    } catch (err) {
      console.warn("Backend updateApiKey failed:", err.message);
      throw err;
    }
  }

  async revokeApiKey(id) {
    try {
      return await apiClient.delete(`/admin/integrations/apis/${encodeURIComponent(id)}`);
    } catch (err) {
      console.warn("Backend revokeApiKey failed:", err.message);
      throw err;
    }
  }

  // ── 8. Security Policies ───────────────────────────────────────────
  async getSecurityPolicies() {
    try {
      return await apiClient.get("/admin/security/policies");
    } catch (err) {
      console.warn("Backend getSecurityPolicies failed:", err.message);
      throw err;
    }
  }

  async saveSecurityPolicies(policies) {
    return await apiClient.post("/admin/security/policies", policies);
  }

  // ── 9. System Configuration ────────────────────────────────────────
  async getSystemConfig() {
    try {
      return await apiClient.get("/admin/config");
    } catch (err) {
      console.warn("Backend getSystemConfig failed:", err.message);
      throw err;
    }
  }

  async saveSystemConfig(config) {
    return await apiClient.post("/admin/config", config);
  }

  // ── 10. Audit Logs ─────────────────────────────────────────────────
  async getAuditLogs(query) {
    try {
      const url = query ? `/admin/audit-logs?query=${encodeURIComponent(query)}` : "/admin/audit-logs";
      return await apiClient.get(url);
    } catch (err) {
      console.warn("getAuditLogs fallback:", err.message);
      return [];
    }
  }

  async createAuditLog(data) {
    return await apiClient.post("/admin/audit-logs", data);
  }

  async updateAuditLog(id, data) {
    return await apiClient.patch(`/admin/audit-logs/${encodeURIComponent(id)}`, data);
  }

  async deleteAuditLog(id) {
    return await apiClient.delete(`/admin/audit-logs/${encodeURIComponent(id)}`);
  }

  // ── 7. Data Remediation ────────────────────────────────────────────
  async getRemediationLog() {
    try {
      return await apiClient.get("/admin/data-health/remediation-log");
    } catch (err) {
      console.warn("getRemediationLog fallback:", err.message);
      return [];
    }
  }

  async executeRemediationEngine() {
    return await apiClient.post("/admin/data-health/execute-remediation", {});
  }

  async deleteRemediationLog(id) {
    return await apiClient.delete(`/admin/data-health/remediation-log/${encodeURIComponent(id)}`);
  }

  async createRemediationLog(data) {
    return await apiClient.post("/admin/data-health/remediation-log", data);
  }

  async updateRemediationLog(id, data) {
    return await apiClient.put(`/admin/data-health/remediation-log/${encodeURIComponent(id)}`, data);
  }

  // ── 11. Data Migration ─────────────────────────────────────────────
  async getMigrationBatches() {
    try {
      return await apiClient.get("/admin/migration/batches");
    } catch (err) {
      console.warn("getMigrationBatches fallback:", err.message);
      return [];
    }
  }

  async createMigrationBatch(data) {
    return await apiClient.post("/admin/migration/batches", data);
  }

  async updateMigrationBatch(id, data) {
    return await apiClient.put(`/admin/migration/batches/${encodeURIComponent(id)}`, data);
  }

  async executeMigrationBatch(batchData) {
    return await apiClient.post("/admin/migration/execute", batchData);
  }

  async deleteMigrationBatch(id) {
    return await apiClient.delete(`/admin/migration/batches/${encodeURIComponent(id)}`);
  }

  // ── 12. System Reports ─────────────────────────────────────────────
  async getSystemReports() {
    try {
      return await apiClient.get("/admin/system-reports");
    } catch (err) {
      console.warn("Backend getSystemReports failed:", err.message);
      throw err;
    }
  }

  async getSystemGovernanceReports() {
    try {
      return await apiClient.get("/admin/system-reports/items");
    } catch (err) {
      console.warn("getSystemGovernanceReports fallback:", err.message);
      return [];
    }
  }

  async createSystemReport(data) {
    return await apiClient.post("/admin/system-reports/items", data);
  }

  async updateSystemReport(id, data) {
    return await apiClient.put(`/admin/system-reports/items/${encodeURIComponent(id)}`, data);
  }

  async deleteSystemReport(id) {
    return await apiClient.delete(`/admin/system-reports/items/${encodeURIComponent(id)}`);
  }

  async exportSystemReport() {
    return await apiClient.post("/admin/system-reports/export", {});
  }

  async getMasterDataAuditHistory(params = {}) {
    return await apiClient.get("/master-data/audit-history", { params });
  }

  async getObservabilityMetrics() {
    return await apiClient.get("/admin/observability/metrics");
  }
}



export const adminService = new AdminService();
export default adminService;



