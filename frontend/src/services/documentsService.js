import apiClient from "./apiClient";

export const documentsService = {
  async getDocuments() {
    return apiClient.get("/documents");
  },

  async createDocument(payload) {
    return apiClient.post("/documents", payload);
  },

  async updateDocument(id, payload) {
    return apiClient.patch(`/documents/${id}`, payload);
  },

  async deleteDocument(id) {
    return apiClient.delete(`/documents/${id}`);
  },
};

export default documentsService;
