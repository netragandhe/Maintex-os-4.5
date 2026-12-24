// Reliability Metrics & MTBF / MTTR (Clean initial state, loaded dynamically from PostgreSQL database)
export const RELIABILITY_METRICS = {
  plantOverall: {
    mtbfHours: 0,
    mtbfTargetHours: null,
    mttrHours: 0,
    mttrTargetHours: null,
    overallAvailability: null,
    availabilityTarget: null,
    pmComplianceRate: null,
    unplannedDowntimeHoursMonth: 0,
    repeatFailureRate: 0,
    totalMaintenanceCostMonth: 0,
    budgetCostMonth: null
  },
  assetRanking: [],
  failurePareto: [],
  failureCategories: [],
  repeatFailures: [],
  monthlyTrend: []
};

export const REPEAT_FAILURES = [];

