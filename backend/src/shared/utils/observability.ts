const MAX_SAMPLES = 1000;

interface ObservabilityState {
  startedAt: number;
  totalRequests: number;
  serverErrorCount: number;
  clientErrorCount: number;
  latenciesMs: number[];
}

const state: ObservabilityState = {
  startedAt: Date.now(),
  totalRequests: 0,
  serverErrorCount: 0,
  clientErrorCount: 0,
  latenciesMs: [],
};

export function recordRequestMetric(durationMs: number, statusCode: number) {
  state.totalRequests += 1;
  if (statusCode >= 500) state.serverErrorCount += 1;
  else if (statusCode >= 400) state.clientErrorCount += 1;

  if (Number.isFinite(durationMs) && durationMs >= 0) {
    state.latenciesMs.push(Number(durationMs.toFixed(2)));
    if (state.latenciesMs.length > MAX_SAMPLES) {
      state.latenciesMs.shift();
    }
  }
}

function percentile(sorted: number[], p: number): number | null {
  if (sorted.length === 0) return null;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return Number(sorted[idx].toFixed(2));
}

export function getObservabilityMetrics() {
  const sorted = [...state.latenciesMs].sort((a, b) => a - b);
  const avgMs = sorted.length > 0
    ? Number((sorted.reduce((s, v) => s + v, 0) / sorted.length).toFixed(2))
    : null;
  return {
    uptimeSeconds: Math.round(process.uptime()),
    startedAt: new Date(state.startedAt).toISOString(),
    totalRequests: state.totalRequests,
    serverErrorCount: state.serverErrorCount,
    clientErrorCount: state.clientErrorCount,
    errorRatePercent: state.totalRequests > 0
      ? Number(((state.serverErrorCount / state.totalRequests) * 100).toFixed(2))
      : 0,
    sampleCount: sorted.length,
    latencyMs: {
      avg: avgMs,
      p50: percentile(sorted, 50),
      p95: percentile(sorted, 95),
      p99: percentile(sorted, 99),
    },
  };
}
