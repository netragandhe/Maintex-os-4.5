import { pool } from "../../db/index.js";
import { ValidationError } from "../errors/AppError.js";

export interface ConfiguredShiftRow {
  id: string;
  code: string | null;
  name: string | null;
  start_time: string | null;
  end_time: string | null;
}

const VALID_TRANSITIONS: Record<"A" | "B" | "C", "A" | "B" | "C"> = {
  A: "B",
  B: "C",
  C: "A",
};

export function normalizeShiftKey(raw: string): "A" | "B" | "C" | null {
  const s = String(raw || "").trim().toUpperCase();
  if (!s) return null;
  if (
    s === "A" ||
    s === "SHIFT A" ||
    s === "SHIFT_A" ||
    s === "SHIFT-A" ||
    s.includes("SHIFT A") ||
    s.includes("MORNING")
  ) {
    return "A";
  }
  if (
    s === "B" ||
    s === "SHIFT B" ||
    s === "SHIFT_B" ||
    s === "SHIFT-B" ||
    s.includes("SHIFT B") ||
    s.includes("EVENING") ||
    s.includes("AFTERNOON")
  ) {
    return "B";
  }
  if (
    s === "C" ||
    s === "SHIFT C" ||
    s === "SHIFT_C" ||
    s === "SHIFT-C" ||
    s.includes("SHIFT C") ||
    s.includes("NIGHT")
  ) {
    return "C";
  }
  return null;
}

function stripParens(raw: string): string {
  return String(raw || "").replace(/\([^)]*\)/g, "").trim().toLowerCase();
}

function normalizeCodeToken(raw: string): string {
  return String(raw || "").trim().toUpperCase().replace(/[\s-]+/g, "_");
}

function matchConfiguredShift(raw: string, shifts: ConfiguredShiftRow[]): ConfiguredShiftRow | null {
  const trimmed = String(raw || "").trim();
  if (!trimmed) return null;
  const lower = trimmed.toLowerCase();
  const token = normalizeCodeToken(trimmed);
  const stripped = stripParens(trimmed);

  // 1. Exact match on id, code, or name
  const exact = shifts.find(
    (s) =>
      String(s.id).toLowerCase() === lower ||
      String(s.code || "").trim().toLowerCase() === lower ||
      String(s.name || "").trim().toLowerCase() === lower
  );
  if (exact) return exact;

  // 2. Normalized code or stripped name match (e.g. "Shift A" matches "Shift A (Morning)" or "SHIFT-A")
  const normalized = shifts.find(
    (s) =>
      (s.code && normalizeCodeToken(s.code) === token) ||
      (s.name && stripped && stripParens(s.name) === stripped)
  );
  if (normalized) return normalized;

  // 3. Key match (A/B/C) against configured shifts
  const key = normalizeShiftKey(trimmed);
  if (key) {
    const byKey = shifts.find((s) => normalizeShiftKey(`${s.code || ""} ${s.name || ""}`) === key);
    if (byKey) return byKey;
  }

  return null;
}

export async function loadConfiguredPlantShifts(
  tenantId: string,
  plantId?: string | null
): Promise<ConfiguredShiftRow[]> {
  const params: any[] = [tenantId];
  let plantFilter = "";
  if (plantId && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(plantId)) {
    params.push(plantId);
    plantFilter = `AND (plant_id = $2::uuid OR plant_id IS NULL)`;
  }
  const res = await pool.query(
    `SELECT id, code, name, start_time, end_time
     FROM public.shifts
     WHERE tenant_id = $1::uuid
       AND COALESCE(is_active, true) = true
       ${plantFilter}
     ORDER BY start_time ASC NULLS LAST, code ASC NULLS LAST, name ASC NULLS LAST`,
    params
  );
  return res.rows;
}

export async function validateShiftHandoffTransition(
  tenantId: string,
  plantId: string | null | undefined,
  shiftFrom: string,
  shiftTo: string
): Promise<{ fromKey: "A" | "B" | "C" | null; toKey: "A" | "B" | "C" | null }> {
  const fromRaw = String(shiftFrom || "").trim();
  const toRaw = String(shiftTo || "").trim();
  if (!fromRaw || !toRaw) {
    throw new ValidationError("Outgoing and incoming shifts are required.");
  }
  if (fromRaw.toLowerCase() === toRaw.toLowerCase()) {
    throw new ValidationError("Incoming shift must be different from the outgoing shift.");
  }

  const configuredShifts = await loadConfiguredPlantShifts(tenantId, plantId);

  if (configuredShifts.length > 0) {
    const fromMatch = matchConfiguredShift(fromRaw, configuredShifts);
    if (!fromMatch) {
      throw new ValidationError(`Outgoing shift "${fromRaw}" is not a configured shift for this plant.`);
    }
    const toMatch = matchConfiguredShift(toRaw, configuredShifts);
    if (!toMatch) {
      throw new ValidationError(`Incoming shift "${toRaw}" is not a configured shift for this plant.`);
    }
    if (fromMatch.id === toMatch.id) {
      throw new ValidationError("Incoming shift must be different from the outgoing shift.");
    }

    const fromKey = normalizeShiftKey(`${fromMatch.code || ""} ${fromMatch.name || ""}`);
    const toKey = normalizeShiftKey(`${toMatch.code || ""} ${toMatch.name || ""}`);

    if (fromKey && toKey) {
      if (fromKey === toKey) {
        throw new ValidationError("Incoming shift must be different from the outgoing shift.");
      }
      if (VALID_TRANSITIONS[fromKey] !== toKey) {
        throw new ValidationError(
          `Invalid shift handoff transition from Shift ${fromKey} to Shift ${toKey}. Allowed transitions are A -> B, B -> C, and C -> A (next day).`
        );
      }
      return { fromKey, toKey };
    }

    // Fallback for custom-named configured shifts: enforce sequential order by start_time
    const fromIdx = configuredShifts.findIndex((s) => s.id === fromMatch.id);
    const toIdx = configuredShifts.findIndex((s) => s.id === toMatch.id);
    if (configuredShifts.length > 1 && toIdx !== (fromIdx + 1) % configuredShifts.length) {
      throw new ValidationError(
        `Invalid shift handoff transition from "${fromMatch.name || fromRaw}" to "${toMatch.name || toRaw}".`
      );
    }
    return { fromKey, toKey };
  }

  // No configured shifts in DB for this plant: still enforce A -> B -> C -> A and reject custom names
  const fromKey = normalizeShiftKey(fromRaw);
  const toKey = normalizeShiftKey(toRaw);
  if (!fromKey || !toKey) {
    throw new ValidationError("Unrecognized shift name. Configure plant shifts or use Shift A, Shift B, or Shift C.");
  }
  if (fromKey === toKey) {
    throw new ValidationError("Incoming shift must be different from the outgoing shift.");
  }
  if (VALID_TRANSITIONS[fromKey] !== toKey) {
    throw new ValidationError(
      `Invalid shift handoff transition from Shift ${fromKey} to Shift ${toKey}. Allowed transitions are A -> B, B -> C, and C -> A (next day).`
    );
  }
  return { fromKey, toKey };
}
