export interface OEEInput {
  plannedProductionMinutes: number;
  downtimeMinutes: number;
  idealCycleTimeSeconds: number; // e.g. 0.24 sec/unit = 250 BPM
  totalUnitsProduced: number;
  goodUnitsProduced: number;
}

export interface OEEOutput {
  availabilityPercent: number;
  performancePercent: number;
  qualityPercent: number;
  overallOEEPercent: number;
}

export interface SafeOEEOutput {
  availabilityPercent: number | null;
  performancePercent: number | null;
  qualityPercent: number | null;
  overallOEEPercent: number | null;
  hasSufficientData: boolean;
  /** Set when performance is above 100% (output faster than the ideal rate): OEE is then null. */
  dataIssue: string | null;
}

export function calculateOEE(input: OEEInput): OEEOutput {
  const { plannedProductionMinutes, downtimeMinutes, idealCycleTimeSeconds, totalUnitsProduced, goodUnitsProduced } = input;

  const operatingMinutes = Math.max(0, plannedProductionMinutes - downtimeMinutes);
  const availability = plannedProductionMinutes > 0 ? (operatingMinutes / plannedProductionMinutes) : 0;

  const operatingSeconds = operatingMinutes * 60;
  const idealOperatingSeconds = totalUnitsProduced * idealCycleTimeSeconds;
  const performance = operatingSeconds > 0 ? Math.min(1.0, idealOperatingSeconds / operatingSeconds) : 0;

  const quality = totalUnitsProduced > 0 ? (goodUnitsProduced / totalUnitsProduced) : 0;

  const overallOEE = availability * performance * quality;

  return {
    availabilityPercent: Number((availability * 100).toFixed(1)),
    performancePercent: Number((performance * 100).toFixed(1)),
    qualityPercent: Number((quality * 100).toFixed(1)),
    overallOEEPercent: Number((overallOEE * 100).toFixed(1)),
  };
}

/**
 * R41: Safe OEE calculation distinguishing missing inputs (null) from measured 0%.
 */
export function calculateSafeOEE(input: Partial<OEEInput>): SafeOEEOutput {
  const planned = Number(input.plannedProductionMinutes ?? 0);
  const down = Math.max(0, Number(input.downtimeMinutes ?? 0));
  const idealSec = Number(input.idealCycleTimeSeconds ?? 0);
  const total = Number(input.totalUnitsProduced ?? 0);
  const good = Math.max(0, Number(input.goodUnitsProduced ?? 0));

  const availability = planned > 0 ? Math.max(0, Math.min(1, (planned - Math.min(down, planned)) / planned)) : null;
  const operatingSeconds = Math.max(0, planned - down) * 60;
  const performance =
    availability !== null && operatingSeconds > 0 && idealSec > 0 && total >= 0
      ? (total * idealSec) / operatingSeconds
      : null;
  // R41: never cap performance; output above the ideal rate is flagged for validation instead.
  const overSpeed = performance !== null && Number((performance * 100).toFixed(1)) > 100;
  const quality = total > 0 ? Math.min(1, good / total) : null;

  const overall =
    !overSpeed && availability !== null && performance !== null && quality !== null
      ? availability * performance * quality
      : null;

  return {
    availabilityPercent: availability === null ? null : Number((availability * 100).toFixed(1)),
    performancePercent: performance === null ? null : Number((performance * 100).toFixed(1)),
    qualityPercent: quality === null ? null : Number((quality * 100).toFixed(1)),
    overallOEEPercent: overall === null ? null : Number((overall * 100).toFixed(1)),
    hasSufficientData: overall !== null,
    dataIssue: overSpeed ? "Output is above the ideal production rate. Check the ideal cycle time, output and run time." : null,
  };
}
