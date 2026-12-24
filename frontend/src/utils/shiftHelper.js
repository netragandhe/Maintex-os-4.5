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
