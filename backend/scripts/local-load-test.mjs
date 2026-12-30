#!/usr/bin/env node
/**
 * PlanForge — Local-Only Load Test Script (R53)
 * Usage: node scripts/local-load-test.mjs --url http://localhost:4000/health --users 5 --duration 5
 * Strictly refuses any non-localhost target.
 */

const args = process.argv.slice(2);
const getArg = (flag, fallback) => {
  const idx = args.indexOf(flag);
  return idx !== -1 && args[idx + 1] ? args[idx + 1] : fallback;
};

const targetUrl = getArg("--url", process.env.LOAD_TEST_URL || "http://localhost:4000/health");
const users = Math.max(1, Number(getArg("--users", process.env.LOAD_TEST_USERS || 5)));
const durationSec = Math.max(1, Number(getArg("--duration", process.env.LOAD_TEST_DURATION || 5)));

let parsed;
try {
  parsed = new URL(targetUrl);
} catch {
  console.error(`ERROR: Invalid URL '${targetUrl}'.`);
  process.exit(1);
}

const allowedHosts = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);
if (!allowedHosts.has(parsed.hostname.toLowerCase())) {
  console.error(`BLOCKED: Refusing non-localhost target '${parsed.hostname}'. This script is for LOCAL use only.`);
  process.exit(2);
}

const latencies = [];
let totalRequests = 0;
let errorCount = 0;
const endAt = Date.now() + durationSec * 1000;

async function worker() {
  while (Date.now() < endAt) {
    const t0 = performance.now();
    try {
      const res = await fetch(targetUrl);
      const dt = performance.now() - t0;
      latencies.push(dt);
      totalRequests += 1;
      if (!res.ok) errorCount += 1;
    } catch {
      const dt = performance.now() - t0;
      latencies.push(dt);
      totalRequests += 1;
      errorCount += 1;
    }
  }
}

await Promise.all(Array.from({ length: users }, () => worker()));

const sorted = [...latencies].sort((a, b) => a - b);
const p95Idx = sorted.length > 0 ? Math.min(sorted.length - 1, Math.max(0, Math.ceil(0.95 * sorted.length) - 1)) : 0;
const p95LatencyMs = sorted.length > 0 ? Number(sorted[p95Idx].toFixed(2)) : null;
const errorRatePercent = totalRequests > 0 ? Number(((errorCount / totalRequests) * 100).toFixed(2)) : 0;

console.log(
  JSON.stringify(
    {
      targetUrl,
      users,
      durationSeconds: durationSec,
      totalRequests,
      errorCount,
      errorRatePercent,
      p95LatencyMs,
    },
    null,
    2
  )
);
