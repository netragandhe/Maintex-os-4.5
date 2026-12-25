import apiClient from "./apiClient";

// const LIVE_API_URL = "https://mainten-x-os-production-de779057.up.railway.app/api/v1";
const API_BASE_URL = import.meta.env.VITE_API_URL || "https://mainten-x-os-production-de779057.up.railway.app/api/v1";

export const iotService = {
  async getLatestTelemetry(assetCode) {
    const endpoint = assetCode ? `/iot/telemetry/latest?assetCode=${assetCode}` : "/iot/telemetry/latest";
    return apiClient.get(endpoint);
  },

  async getHistory(assetCode, limit = 50) {
    return apiClient.get(`/iot/telemetry/history/${assetCode}?limit=${limit}`);
  },

  async ingestTelemetry(payload) {
    return apiClient.post("/iot/telemetry/ingest", payload);
  },

  async getGateways() {
    return apiClient.get("/iot/gateways");
  },

  async startSimulator() {
    return apiClient.post("/iot/simulator/start");
  },

  async stopSimulator() {
    return apiClient.post("/iot/simulator/stop");
  },

  connectLiveStream(onMessage, onError) {
    let eventSource;
    let cancelled = false;

    (async () => {
      if (!apiClient.getToken()) return;

      try {
        const res = await apiClient.get("/iot/telemetry/stream-token");
        const streamToken = res?.data?.token || res?.token;
        if (cancelled || !streamToken) return;

        const streamUrl = `${apiClient.baseUrl}/iot/telemetry/stream?token=${encodeURIComponent(streamToken)}`;
        eventSource = new EventSource(streamUrl);

        eventSource.onmessage = (event) => {
          try {
            const parsed = JSON.parse(event.data);
            if (onMessage) onMessage(parsed);
          } catch (e) {
            console.warn("Failed to parse SSE telemetry packet:", e);
          }
        };

        eventSource.onerror = (err) => {
          // Close on error to prevent Chromium from spamming expired 60s stream-token reconnects
          if (eventSource) {
            eventSource.close();
            eventSource = null;
          }
          if (onError) onError(err);
        };
      } catch (e) {
        console.warn("EventSource creation error:", e.message);
        if (onError) onError(e);
      }
    })();

    // Return cleanup unsubscribe function
    return () => {
      cancelled = true;
      if (eventSource) {
        eventSource.close();
      }
    };
  },
};

export default iotService;
