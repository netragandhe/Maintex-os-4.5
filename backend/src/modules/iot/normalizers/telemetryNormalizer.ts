import { ValidationError } from "../../../shared/errors/AppError.js";

export interface NormalizedMachineEvent {
  eventId?: string;
  sequenceNumber?: number;
  unit?: string;
  assetId: string;
  assetCode: string;
  plantId: string;
  timestamp: string; // ISO 8601
  status: "RUNNING" | "STOPPED" | "IDLE" | "MAINTENANCE";
  productionCount: number;
  speed: number;       // units/min or bpm
  cycleTime: number;   // seconds
  downtime: number;    // minutes
  vibration: number;   // mm/s RMS
  temperature: number; // °C
  pressure: number;    // Bar
  rpm?: number;
  powerKw?: number;
  flowRate?: number;
  faultCode?: string;
  alarm?: string;
  source: "OPC_UA" | "MQTT" | "MODBUS" | "SIMULATOR";
  rawPayload?: Record<string, any>;
}

export class TelemetryNormalizer {
  static normalize(raw: any): NormalizedMachineEvent {
    const eventId = raw?.eventId || raw?.event_id ? String(raw.eventId || raw.event_id).trim() : undefined;
    const seqRaw = raw?.sequenceNumber ?? raw?.sequence_number;
    const sequenceNumber = seqRaw !== undefined && seqRaw !== null && Number.isFinite(Number(seqRaw))
      ? Number(seqRaw)
      : undefined;
    const unit = raw?.unit ? String(raw.unit).trim() : undefined;

    // 1. Direct normalized event / simulator
    if (raw.assetCode && raw.vibration !== undefined && raw.source) {
      return {
        eventId,
        sequenceNumber,
        unit,
        assetId: String(raw.assetId || raw.assetCode),
        assetCode: String(raw.assetCode),
        plantId: String(raw.plantId || ""),
        timestamp: raw.timestamp ? new Date(raw.timestamp).toISOString() : new Date().toISOString(),
        status: (["RUNNING", "STOPPED", "IDLE", "MAINTENANCE"].includes(raw.status) ? raw.status : "RUNNING") as any,
        productionCount: Number(raw.productionCount || 0),
        speed: Number(raw.speed || 0),
        cycleTime: Number(raw.cycleTime || 0),
        downtime: Number(raw.downtime || 0),
        vibration: Number(raw.vibration || 0),
        temperature: Number(raw.temperature || 0),
        pressure: Number(raw.pressure || 0),
        rpm: raw.rpm !== undefined ? Number(raw.rpm) : undefined,
        powerKw: raw.powerKw !== undefined ? Number(raw.powerKw) : undefined,
        flowRate: raw.flowRate !== undefined ? Number(raw.flowRate) : undefined,
        faultCode: raw.faultCode ? String(raw.faultCode) : undefined,
        alarm: raw.alarm ? String(raw.alarm) : undefined,
        source: raw.source || "SIMULATOR",
        rawPayload: raw,
      };
    }

    // 2. OPC-UA Node Packet Normalization (R49/R50: no fabricated FM-001/250/62.4 defaults)
    if (raw.protocol === "OPC_UA") {
      const assetCode = String(raw.assetCode || "").trim();
      if (!assetCode) throw new ValidationError("assetCode is required for OPC-UA telemetry ingestion.");
      const val = typeof raw.value === "object" && raw.value !== null ? raw.value : { metric: raw.value };
      return {
        eventId,
        sequenceNumber,
        unit: unit || val.unit,
        assetId: String(raw.assetId || assetCode),
        assetCode,
        plantId: String(raw.plantId || ""),
        timestamp: raw.timestamp ? new Date(raw.timestamp).toISOString() : new Date().toISOString(),
        status: val.status || "RUNNING",
        productionCount: Number(val.productionCount || 0),
        speed: Number(val.speed ?? (raw.nodeId?.includes("Speed") ? raw.value : 0)),
        cycleTime: Number(val.cycleTime || 0),
        downtime: Number(val.downtime || 0),
        vibration: Number(val.vibration ?? (raw.nodeId?.includes("Vibration") ? raw.value : 0)),
        temperature: Number(val.temperature ?? (raw.nodeId?.includes("Temp") ? raw.value : 0)),
        pressure: Number(val.pressure ?? (raw.nodeId?.includes("Pressure") ? raw.value : 0)),
        source: "OPC_UA",
        rawPayload: raw,
      };
    }

    // 3. MQTT Sparkplug B / Topic Payload Normalization
    if (raw.protocol === "MQTT" || raw.topic) {
      const p = raw.payload || {};
      const assetCode = String(p.assetCode || p.device || raw.assetCode || "").trim();
      if (!assetCode) throw new ValidationError("assetCode is required for MQTT telemetry ingestion.");
      return {
        eventId: eventId || (p.eventId ? String(p.eventId) : undefined),
        sequenceNumber: sequenceNumber ?? (p.sequenceNumber !== undefined ? Number(p.sequenceNumber) : undefined),
        unit: unit || p.unit,
        assetId: String(p.assetId || assetCode),
        assetCode,
        plantId: String(p.plantId || raw.plantId || ""),
        timestamp: raw.timestamp ? new Date(raw.timestamp).toISOString() : new Date().toISOString(),
        status: p.status || "RUNNING",
        productionCount: Number(p.count || p.productionCount || 0),
        speed: Number(p.speed || p.bph || 0),
        cycleTime: Number(p.cycleTime || 0),
        downtime: Number(p.downtime || 0),
        vibration: Number(p.vibration || p.vib || 0),
        temperature: Number(p.temperature || p.temp || 0),
        pressure: Number(p.pressure || p.press || 0),
        faultCode: p.faultCode,
        alarm: p.alarm,
        source: "MQTT",
        rawPayload: raw,
      };
    }

    // 4. Modbus-TCP Register Normalization
    if (raw.protocol === "MODBUS" || raw.registers) {
      const regs = raw.registers || {};
      const assetCode = String(raw.assetCode || "").trim();
      if (!assetCode) throw new ValidationError("assetCode is required for Modbus telemetry ingestion.");
      const speed = Number(regs[40001] || 0);
      const temperature = regs[40002] !== undefined ? Number(regs[40002]) / 10 : 0;
      const pressure = regs[40003] !== undefined ? Number(regs[40003]) / 10 : 0;
      const vibration = regs[40004] !== undefined ? Number(regs[40004]) / 100 : 0;

      return {
        eventId,
        sequenceNumber,
        unit,
        assetId: String(raw.assetId || assetCode),
        assetCode,
        plantId: String(raw.plantId || ""),
        timestamp: raw.timestamp ? new Date(raw.timestamp).toISOString() : new Date().toISOString(),
        status: regs[40000] === 0 ? "STOPPED" : "RUNNING",
        productionCount: Number(regs[40005] || 0),
        speed,
        cycleTime: speed > 0 ? Math.round((60 / speed) * 100) / 100 : 0,
        downtime: 0,
        vibration,
        temperature,
        pressure,
        source: "MODBUS",
        rawPayload: raw,
      };
    }

    // 5. Generic Edge Gateway JSON Fallback (requires assetCode — no fake FM-001 fallback)
    const fallbackCode = String(raw.assetCode || raw.machineId || raw.machine || "").trim();
    if (!fallbackCode) {
      throw new ValidationError("Telemetry payload must include assetCode (or machineId).");
    }
    return {
      eventId,
      sequenceNumber,
      unit,
      assetId: String(raw.assetId || fallbackCode),
      assetCode: fallbackCode,
      plantId: String(raw.plantId || ""),
      timestamp: raw.timestamp ? new Date(raw.timestamp).toISOString() : new Date().toISOString(),
      status: raw.status || "RUNNING",
      productionCount: Number(raw.productionCount || raw.count || 0),
      speed: Number(raw.speed || 0),
      cycleTime: Number(raw.cycleTime || 0),
      downtime: Number(raw.downtime || 0),
      vibration: Number(raw.vibration || 0),
      temperature: Number(raw.temperature || 0),
      pressure: Number(raw.pressure || 0),
      source: raw.source || "SIMULATOR",
      rawPayload: raw,
    };
  }
}
