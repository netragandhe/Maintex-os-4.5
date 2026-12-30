import apiClient from "./apiClient";

export const documentsService = {
  async getDocuments() {
    return apiClient.get("/documents");
  },

  async getDocumentHistory(docCode) {
    return apiClient.get(`/documents/${encodeURIComponent(docCode)}/history`);
  },

  async createDocument(payload) {
    return apiClient.post("/documents", payload);
  },

  async submitForReview(id) {
    return apiClient.post(`/documents/${encodeURIComponent(id)}/submit-review`, {});
  },

  async publishDocument(id) {
    return apiClient.post(`/documents/${encodeURIComponent(id)}/publish`, {});
  },

  async reviseDocument(id, payload = {}) {
    return apiClient.post(`/documents/${encodeURIComponent(id)}/revise`, payload);
  },

  async updateDocument(id, payload) {
    return apiClient.patch(`/documents/${id}`, payload);
  },

  async deleteDocument(id) {
    return apiClient.delete(`/documents/${id}`);
  },
};

export default documentsService;
