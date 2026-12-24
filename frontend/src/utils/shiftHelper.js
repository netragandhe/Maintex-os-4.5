/**
 * Shared helpers for tenant-scoped shifts loaded from public.shifts via /api/v1/master-data/shifts.
 * No hardcoded shift times — the DB table is the single source of truth.
 */

export function normalizeShiftsResponse(res) {
  const arr = Array.isArray(res) ? res : (Array.isArray(res?.data) ? res.data : []);
  return arr
    .filter((s) => s && s.isActive !== false && s.is_active !== false)
    .map((s) => {
      const startTime = s.startTime || s.start_time || "";
      const endTime = s.endTime || s.end_time || "";
      const name = String(s.name || s.code || "").trim();
      const label = startTime && endTime ? `${name} (${startTime} - ${endTime})` : name;
      return {
        ...s,
        id: String(s.id || ""),
        code: s.code || "",
        name,
        startTime,
        endTime,
        label,
      };
    })
    .sort((a, b) => String(a.startTime).localeCompare(String(b.startTime)));
}

/**
 * Extract a valid IANA timezone identifier (handles strings like "America/Chicago (IST)")
 * and return the current shift in that timezone (supporting overnight shifts like 22:00-06:00).
 */
export function extractTimeZone(rawTimeZone) {
  const candidate = String(rawTimeZone || "").trim().split(/[\s(]/)[0];
  if (!candidate) return undefined;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: candidate });
    return candidate;
  } catch {
    return undefined;
  }
}

function parseTimeToMinutes(hhmm) {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(hhmm || "").trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (!Number.isFinite(h) || !Number.isFinite(min) || h < 0 || h > 23 || min < 0 || min > 59) return null;
  return h * 60 + min;
}

export function getCurrentShift(shifts, rawTimeZone, now = new Date()) {
  if (!Array.isArray(shifts) || shifts.length === 0) return null;
  const timeZone = extractTimeZone(rawTimeZone);
  let nowMinutes = now.getHours() * 60 + now.getMinutes();
  if (timeZone) {
    try {
      const parts = new Intl.DateTimeFormat("en-GB", {
        timeZone,
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      }).formatToParts(now);
      const rawHour = Number(parts.find((p) => p.type === "hour")?.value);
      const rawMinute = Number(parts.find((p) => p.type === "minute")?.value);
      if (Number.isFinite(rawHour) && Number.isFinite(rawMinute)) {
        const hour = rawHour === 24 ? 0 : rawHour;
        nowMinutes = hour * 60 + rawMinute;
      }
    } catch {
      // Fallback to local clock if timezone formatting fails
    }
  }

  const matched = shifts.find((s) => {
    const start = parseTimeToMinutes(s.startTime);
    const end = parseTimeToMinutes(s.endTime);
    if (start === null || end === null || start === end) return false;
    if (start < end) {
      return nowMinutes >= start && nowMinutes < end;
    }
    // Overnight wrap (e.g., Shift C 22:00 - 06:00)
    return nowMinutes >= start || nowMinutes < end;
  });

  return matched || shifts[0];
}

/**
 * Given ordered shifts and the selected current shift value (matching name or id or label),
 * returns the next shift in rotation, wrapping last shift (e.g. C) -> first shift (e.g. A, nextDay: true).
 */
export function getNextShiftInfo(shifts, currentValue) {
  if (!Array.isArray(shifts) || shifts.length === 0) {
    return { shift: null, nextDay: false };
  }
  const idx = shifts.findIndex(
    (s) =>
      s.name === currentValue ||
      s.label === currentValue ||
      s.id === currentValue ||
      s.code === currentValue
  );
  if (idx === -1) {
    return { shift: shifts[1] || shifts[0], nextDay: shifts.length === 1 };
  }
  const nextIdx = (idx + 1) % shifts.length;
  return {
    shift: shifts[nextIdx],
    nextDay: nextIdx === 0,
  };
}
