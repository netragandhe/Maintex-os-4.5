import { db, pool } from "../../../config/database.js";
import { machineTelemetry, iotGateways, notifications, assets } from "../../../db/schema/index.js";
import { eq, desc, or, and } from "drizzle-orm";
import { ConflictError, ForbiddenError } from "../../../shared/errors/AppError.js";
import { TelemetryNormalizer, NormalizedMachineEvent } from "../normalizers/telemetryNormalizer.js";
import { OpcUaAdapter } from "../adapters/opcua.adapter.js";
import { MqttAdapter } from "../adapters/mqtt.adapter.js";
import { ModbusAdapter } from "../adapters/modbus.adapter.js";
import { SimulatorAdapter } from "../adapters/simulator.adapter.js";
import { FastifyReply } from "fastify";

export class MachineDataService {
  private opcuaAdapter: OpcUaAdapter;
  private mqttAdapter: MqttAdapter;
  private modbusAdapter: ModbusAdapter;
  private simulatorAdapter: SimulatorAdapter;

  private latestTelemetryByAsset: Map<string, NormalizedMachineEvent> = new Map();
  private sseSubscribers: Set<{ reply: FastifyReply; tenantId: string; plantId: string | null }> = new Set();
  private isSimulatorRunning = false;
  private dbIngestPaused = false;
  private lastDiskWarnTime = 0;
  private lastAlarmNotifByAsset: Map<string, number> = new Map();

  constructor() {
    this.opcuaAdapter = new OpcUaAdapter();
    this.mqttAdapter = new MqttAdapter();
    this.modbusAdapter = new ModbusAdapter();
    this.simulatorAdapter = new SimulatorAdapter(Number(process.env.IOT_SIMULATOR_INTERVAL_MS) || 3000);

    // Register adapter callbacks to normalization pipeline
    this.opcuaAdapter.onData((payload) => this.ingest(payload));
    this.mqttAdapter.onData((payload) => this.ingest(payload));
    this.modbusAdapter.onData((payload) => this.ingest(payload));
    this.simulatorAdapter.onData((payload) => this.ingest(payload));

    // Auto-start simulator and seed baseline cache only if explicitly enabled
    if (process.env.IOT_SIMULATOR_ENABLED !== "false") {
      this.seedInitialCache();
      this.startSimulator().catch((e) => console.warn("Failed to auto-start simulator:", e.message));
    }
  }

  private seedInitialCache() {
    const defaultFM001: NormalizedMachineEvent = {
      assetId: "FM-001",
      assetCode: "FM-001",
      plantId: "PLT-01",
      timestamp: new Date().toISOString(),
      status: "RUNNING",
      productionCount: 32450,
      speed: 250,
      cycleTime: 0.24,
      downtime: 0,
      vibration: 2.1,
      temperature: 62.4,
      pressure: 6.2,
      rpm: 1200,
      powerKw: 45.2,
      flowRate: 9400,
      source: "SIMULATOR",
    };
    this.latestTelemetryByAsset.set("FM-001", defaultFM001);
  }

  async ingest(rawPayload: any, tenantId?: string, plantId?: string | null): Promise<NormalizedMachineEvent> {
    const event = TelemetryNormalizer.normalize(rawPayload);
    if (plantId && !rawPayload?.plantId) {
      event.plantId = String(plantId);
    }

    if (tenantId) {
      const [matchedAsset] = await db
        .select({ tenantId: assets.tenantId })
        .from(assets)
        .where(or(eq(assets.assetCode, event.assetCode), eq(assets.assetId, event.assetCode)))
        .limit(1);
      if (matchedAsset?.tenantId && matchedAsset.tenantId !== tenantId) {
        throw new ForbiddenError("Gateway key is not authorized to ingest telemetry for another organization's asset.");
      }
      (event as any).tenantId = tenantId;
    }

    // 1. Threshold checks & automatic anomaly flagging
    if (event.vibration > 3.0) {
      event.alarm = `HIGH VIBRATION ALERT: ${event.vibration} mm/s exceeds 3.0 mm/s limit on ${event.assetCode}`;
    }
    if (event.temperature > 75.0) {
      event.alarm = `HIGH TEMPERATURE ALERT: ${event.temperature}°C exceeds 75°C limit on ${event.assetCode}`;
    }

    // 1b. Persist IoT threshold alarms into notifications (throttled per asset every 5 mins)
    if (event.alarm && !this.dbIngestPaused) {
      const now = Date.now();
      const lastNotif = this.lastAlarmNotifByAsset.get(event.assetCode) || 0;
      if (now - lastNotif > 5 * 60 * 1000) {
        this.lastAlarmNotifByAsset.set(event.assetCode, now);
        db.select({ tenantId: assets.tenantId, plantId: assets.plantId, name: assets.name })
          .from(assets)
          .where(or(eq(assets.assetCode, event.assetCode), eq(assets.assetId, event.assetCode)))
          .limit(1)
          .then(([matchedAsset]) => {
            if (!matchedAsset?.tenantId) return;
            return db.insert(notifications).values({
              tenantId: matchedAsset.tenantId,
              plantId: matchedAsset.plantId || undefined,
              title: `IoT Telemetry Alert: ${matchedAsset.name || event.assetCode}`,
              message: event.alarm!,
              category: "IoT Telemetry",
              severity: "WARNING",
              targetRole: "MAINTENANCE",
              isRead: false,
              linkUrl: "/machine-iot",
            });
          })
          .catch(() => {});
      }
    }

    // 2. Cache latest event in-memory for zero-latency retrieval
    const cacheKey = tenantId ? `${tenantId}:${event.assetCode}` : event.assetCode;
    this.latestTelemetryByAsset.set(cacheKey, event);

    // 3. Persist into PostgreSQL machine_telemetry table (R49/R50: await + event_id duplicate rejection)
    const shouldPersist = process.env.IOT_DB_INGEST_ENABLED !== "false" && !this.dbIngestPaused;
    if (shouldPersist) {
      if (tenantId && event.eventId) {
        const dupRes = await pool.query(
          `SELECT 1 FROM public.machine_telemetry WHERE tenant_id = $1::uuid AND event_id = $2 LIMIT 1`,
          [tenantId, event.eventId]
        );
        if (dupRes.rows.length > 0) {
          throw new ConflictError(`Duplicate telemetry event_id '${event.eventId}' rejected (R49/R50).`);
        }
      }

      const insertPromise = pool.query(
        `INSERT INTO public.machine_telemetry (
           tenant_id, asset_id, asset_code, plant_id, timestamp, status,
           production_count, speed, cycle_time, downtime, vibration, temperature, pressure,
           rpm, power_kw, flow_rate, fault_code, alarm, source, raw_payload,
           event_id, sequence_number, unit
         ) VALUES (
           $1::uuid, $2, $3, $4, $5, $6,
           $7, $8, $9, $10, $11, $12, $13,
           $14, $15, $16, $17, $18, $19, $20::jsonb,
           $21, $22, $23
         )`,
        [
          tenantId || null,
          event.assetId,
          event.assetCode,
          event.plantId || "",
          new Date(event.timestamp),
          event.status,
          event.productionCount,
          String(event.speed),
          String(event.cycleTime),
          event.downtime,
          String(event.vibration),
          String(event.temperature),
          String(event.pressure),
          event.rpm || 0,
          event.powerKw ? String(event.powerKw) : "0.00",
          event.flowRate ? String(event.flowRate) : "0.00",
          event.faultCode || null,
          event.alarm || null,
          event.source,
          JSON.stringify(event.rawPayload || {}),
          event.eventId || null,
          event.sequenceNumber ?? null,
          event.unit || null,
        ]
      );

      if (tenantId) {
        try {
          await insertPromise;
        } catch (err: any) {
          if (err?.code === "23505" && String(err?.constraint || "").includes("event_id")) {
            throw new ConflictError(`Duplicate telemetry event_id '${event.eventId}' rejected (R49/R50).`);
          }
          const isDiskFull = err.message?.includes("No space left on device") || err.code === "53100";
          if (isDiskFull) {
            this.dbIngestPaused = true;
            setTimeout(() => { this.dbIngestPaused = false; }, 30000);
          } else {
            console.warn("[MachineDataService DB Ingest Warning]:", err.message);
          }
        }
      } else {
        insertPromise.catch((err: any) => {
          const isDiskFull = err.message?.includes("No space left on device") || err.code === "53100";
          if (isDiskFull) {
            this.dbIngestPaused = true;
            const now = Date.now();
            if (now - this.lastDiskWarnTime > 60000) {
              this.lastDiskWarnTime = now;
              console.warn("[MachineDataService]: Disk full. Paused DB writes.");
            }
            setTimeout(() => { this.dbIngestPaused = false; }, 30000);
          } else {
            console.warn("[MachineDataService DB Ingest Warning]:", err.message);
          }
        });
      }
    }

    // 4. Broadcast to active SSE real-time subscribers
    this.broadcastEvent(event);

    return event;
  }

  private decorateStaleness(event: NormalizedMachineEvent, staleThresholdSeconds = 60) {
    const ts = new Date(event.timestamp).getTime();
    const ageSeconds = Number.isFinite(ts) ? Math.max(0, Math.round((Date.now() - ts) / 1000)) : 0;
    return {
      ...event,
      staleAgeSeconds: ageSeconds,
      isStale: ageSeconds > staleThresholdSeconds,
    };
  }

  getLatestTelemetry(assetCode?: string, tenantId?: string) {
    if (assetCode) {
      const key = tenantId ? `${tenantId}:${assetCode}` : assetCode;
      if (this.latestTelemetryByAsset.has(key)) {
        return this.decorateStaleness(this.latestTelemetryByAsset.get(key)!);
      }
      if (!tenantId && this.latestTelemetryByAsset.has(assetCode)) {
        return this.decorateStaleness(this.latestTelemetryByAsset.get(assetCode)!);
      }
      return null;
    }
    const all = Array.from(this.latestTelemetryByAsset.values());
    const filtered = tenantId ? all.filter((e: any) => e.tenantId === tenantId) : all;
    return filtered.map((e) => this.decorateStaleness(e));
  }

  async getCatchupEvents(tenantId: string, afterSequence: number, assetCode?: string, limit = 100) {
    const params: any[] = [tenantId, afterSequence, limit];
    let sqlStr = `SELECT * FROM public.machine_telemetry WHERE tenant_id = $1::uuid AND sequence_number > $2`;
    if (assetCode) {
      sqlStr += ` AND asset_code = $4`;
      params.push(assetCode);
    }
    sqlStr += ` ORDER BY sequence_number ASC, timestamp ASC LIMIT $3`;
    const { rows } = await pool.query(sqlStr, params);
    return rows;
  }

  async getHistory(assetCode: string, limit = 50, tenantId?: string) {
    try {
      const whereClause = tenantId
        ? and(eq(machineTelemetry.assetCode, assetCode), eq(machineTelemetry.tenantId, tenantId))
        : eq(machineTelemetry.assetCode, assetCode);
      const records = await db
        .select()
        .from(machineTelemetry)
        .where(whereClause)
        .orderBy(desc(machineTelemetry.timestamp))
        .limit(limit);

      return records;
    } catch (err: any) {
      console.warn("Failed to read telemetry history:", err.message);
      // Fallback from tenant-scoped cache only
      const key = tenantId ? `${tenantId}:${assetCode}` : "";
      const latest = key ? this.latestTelemetryByAsset.get(key) : undefined;
      return latest ? [latest] : [];
    }
  }

  // --- Real-time SSE Live Streaming (strictly tenant & plant scoped, supports Last-Event-ID catch-up) ---
  addSseSubscriber(reply: FastifyReply, tenantId: string, plantId: string | null = null, lastEventId?: string) {
    if (!tenantId) {
      throw new ForbiddenError("Organization context is required to subscribe to telemetry events.");
    }
    const sub = { reply, tenantId, plantId };
    this.sseSubscribers.add(sub);

    // Send immediate snapshot containing ONLY authorized tenant (and plant, if scoped) telemetry
    const snapshot = Array.from(this.latestTelemetryByAsset.values())
      .filter((e: any) => {
        if (e?.tenantId !== tenantId) return false;
        if (plantId && e?.plantId && /^[0-9a-f-]{36}$/i.test(plantId) && /^[0-9a-f-]{36}$/i.test(String(e.plantId))) {
          return String(e.plantId) === plantId;
        }
        return true;
      })
      .map((e) => this.decorateStaleness(e));
    reply.raw.write(`data: ${JSON.stringify({ type: "SNAPSHOT", data: snapshot })}\n\n`);

    // R49/R50: Replay missed sequenced events on reconnect via Last-Event-ID
    if (lastEventId && /^\d+$/.test(String(lastEventId).trim())) {
      const afterSeq = Number(lastEventId);
      this.getCatchupEvents(tenantId, afterSeq)
        .then((missed) => {
          for (const row of missed) {
            reply.raw.write(`id: ${row.sequence_number}\ndata: ${JSON.stringify({ type: "CATCHUP", data: row })}\n\n`);
          }
        })
        .catch(() => {});
    }

    reply.raw.on("close", () => {
      this.sseSubscribers.delete(sub);
    });
  }

  private broadcastEvent(event: NormalizedMachineEvent) {
    if (this.sseSubscribers.size === 0) return;
    const eventTenantId = (event as any)?.tenantId;
    if (!eventTenantId) return; // Never broadcast unscoped events across tenants

    const message = `data: ${JSON.stringify({ type: "TELEMETRY_UPDATE", data: event })}\n\n`;
    for (const sub of this.sseSubscribers) {
      if (sub.tenantId !== eventTenantId) continue;
      if (
        sub.plantId &&
        event.plantId &&
        /^[0-9a-f-]{36}$/i.test(sub.plantId) &&
        /^[0-9a-f-]{36}$/i.test(String(event.plantId)) &&
        String(event.plantId) !== sub.plantId
      ) {
        continue;
      }
      try {
        sub.reply.raw.write(message);
      } catch {
        this.sseSubscribers.delete(sub);
      }
    }
  }

  // --- Simulator Controls ---
  async startSimulator(): Promise<{ status: string; message: string }> {
    if (!this.isSimulatorRunning) {
      await this.simulatorAdapter.connect();
      this.isSimulatorRunning = true;
    }
    return { status: "RUNNING", message: "Synthetic telemetry simulator active." };
  }

  async stopSimulator(): Promise<{ status: string; message: string }> {
    if (this.isSimulatorRunning) {
      await this.simulatorAdapter.disconnect();
      this.isSimulatorRunning = false;
    }
    return { status: "STOPPED", message: "Synthetic telemetry simulator stopped." };
  }

  getSimulatorStatus() {
    return {
      running: this.isSimulatorRunning,
      adapterStatus: this.simulatorAdapter.getStatus(),
    };
  }

  // --- Industrial Gateways & Edge Nodes Management ---
  async listGateways(tenantId?: string) {
    if (!tenantId) return [];
    const records = await db.select().from(iotGateways).where(eq(iotGateways.tenantId, tenantId));
    return records;
  }

  // Expose underlying adapters for direct protocol triggers in tests
  getAdapters() {
    return {
      opcua: this.opcuaAdapter,
      mqtt: this.mqttAdapter,
      modbus: this.modbusAdapter,
      simulator: this.simulatorAdapter,
    };
  }
}

export const machineDataService = new MachineDataService();
