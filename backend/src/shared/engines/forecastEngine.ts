export interface ForecastInput {
  historicalDemand: number[];
  alpha?: number; // Smoothing factor (default: 0.25)
  promoUpliftPercent?: number; // e.g. 15% promotional lift
}

export interface ForecastOutput {
  baselineForecast: number;
  promoUpliftUnits: number;
  finalForecast: number;
  mapeAccuracy: number | null;
}

export interface IsoWeekInfo {
  year: number;
  week: number;
  key: string; // e.g. "2027-W02"
}

export interface WeeklyDemandSeries {
  weeks: string[];
  values: number[];
  recordedWeeksCount?: number;
  lastWindowRecordedCount?: number;
}

export interface ForecastPoint {
  period: string;
  baselineForecast: number;
  promoUpliftUnits: number;
  finalForecast: number;
}

export type CanonicalForecastMethod =
  | "MOVING_AVERAGE"
  | "EXPONENTIAL_SMOOTHING"
  | "HOLT_WINTERS";

export interface StatisticalForecastParams {
  skuLabel: string;
  method?: string;
  historicalSeries: WeeklyDemandSeries;
  horizonWeeks?: number;
  window?: number;
  seasonLength?: number;
  alpha?: number;
  beta?: number;
  gamma?: number;
  promoUpliftPercent?: number;
  fromDate?: Date;
  timeZone?: string;
}

export interface StatisticalForecastResult {
  canonicalMethod: CanonicalForecastMethod;
  methodLabel: string;
  historicalWeeks: string[];
  historicalDemand: number[];
  horizonWeeks: number;
  forecasts: ForecastPoint[];
  baselineForecast: number;
  promoUpliftUnits: number;
  finalForecast: number;
  mapeAccuracy: number | null;
  backtestHoldoutWeeks: number;
}

export class InsufficientDemandHistoryError extends Error {
  public readonly statusCode = 400;
  public readonly requiredWeeks: number;
  public readonly foundWeeks: number;

  constructor(skuLabel: string, requiredWeeks: number, foundWeeks: number) {
    super(`Insufficient history: need ${requiredWeeks} weeks, found ${foundWeeks} (${skuLabel}).`);
    this.name = "InsufficientDemandHistoryError";
    this.requiredWeeks = requiredWeeks;
    this.foundWeeks = foundWeeks;
  }
}

/**
 * Legacy helper kept for backwards compatibility.
 * Removes hardcoded 10000 / 94.6 fallbacks.
 */
export function calculateExponentialSmoothingForecast(input: ForecastInput): ForecastOutput {
  const { historicalDemand, alpha = 0.25, promoUpliftPercent = 0 } = input;

  if (!historicalDemand || historicalDemand.length === 0) {
    return {
      baselineForecast: 0,
      promoUpliftUnits: 0,
      finalForecast: 0,
      mapeAccuracy: null,
    };
  }

  let smoothed = historicalDemand[0];
  for (let i = 1; i < historicalDemand.length; i++) {
    smoothed = alpha * historicalDemand[i] + (1 - alpha) * smoothed;
  }

  const baseline = Math.max(0, Math.round(smoothed));
  const uplift = Math.round(baseline * (promoUpliftPercent / 100));
  const finalVal = baseline + uplift;
  const mape = computeBacktestMape(historicalDemand, (train) => {
    let s = train[0];
    for (let i = 1; i < train.length; i++) {
      s = alpha * train[i] + (1 - alpha) * s;
    }
    return Math.max(0, s);
  }, 1);

  return {
    baselineForecast: baseline,
    promoUpliftUnits: uplift,
    finalForecast: finalVal,
    mapeAccuracy: mape,
  };
}

/**
 * Extract local calendar date parts (year, month 1..12, day 1..31) in an IANA timezone.
 */
function getDatePartsInTimeZone(date: Date, timeZone: string = "UTC"): { year: number; month: number; day: number } {
  let tz = timeZone || "UTC";
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
  } catch {
    tz = "UTC";
  }
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const year = Number(parts.find((p) => p.type === "year")?.value);
  const month = Number(parts.find((p) => p.type === "month")?.value);
  const day = Number(parts.find((p) => p.type === "day")?.value);
  return { year, month, day };
}

/**
 * Compute ISO-8601 week (year, week 1..53, key "YYYY-Www") for a Date in the given plant timezone.
 */
export function getIsoWeekInfo(date: Date, timeZone: string = "UTC"): IsoWeekInfo {
  const { year, month, day } = getDatePartsInTimeZone(date, timeZone);
  return getIsoWeekFromCalendarDate(year, month, day);
}

/**
 * Compute ISO-8601 week from a plain calendar date (year, month 1..12, day 1..31).
 */
export function getIsoWeekFromCalendarDate(year: number, month: number, day: number): IsoWeekInfo {
  const d = new Date(Date.UTC(year, month - 1, day));
  const dayNum = d.getUTCDay() || 7; // Mon=1..Sun=7
  d.setUTCDate(d.getUTCDate() + 4 - dayNum); // Nearest Thursday determines ISO year
  const isoYear = d.getUTCFullYear();
  const yearStart = new Date(Date.UTC(isoYear, 0, 1));
  const week = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return {
    year: isoYear,
    week,
    key: `${isoYear}-W${String(week).padStart(2, "0")}`,
  };
}

/**
 * Return UTC Monday Date representing the start of an ISO week.
 */
export function isoWeekStartDate(year: number, week: number): Date {
  const jan4 = new Date(Date.UTC(year, 0, 4));
  const jan4Day = jan4.getUTCDay() || 7;
  const mondayWeek1 = new Date(jan4.getTime());
  mondayWeek1.setUTCDate(jan4.getUTCDate() - jan4Day + 1);
  const target = new Date(mondayWeek1.getTime());
  target.setUTCDate(mondayWeek1.getUTCDate() + (week - 1) * 7);
  return target;
}

/**
 * Advance an ISO week by delta weeks.
 */
export function addIsoWeeks(iso: IsoWeekInfo, delta: number): IsoWeekInfo {
  const monday = isoWeekStartDate(iso.year, iso.week);
  monday.setUTCDate(monday.getUTCDate() + delta * 7);
  return getIsoWeekFromCalendarDate(
    monday.getUTCFullYear(),
    monday.getUTCMonth() + 1,
    monday.getUTCDate()
  );
}

/**
 * Parse a period string ("2027-W02", "2027-01-08", "2026-08", or ISO timestamp) into an ISO week.
 */
export function parsePeriodToIsoWeek(raw: string | Date | null | undefined, timeZone: string = "UTC"): IsoWeekInfo | null {
  if (!raw) return null;
  if (raw instanceof Date) {
    return Number.isNaN(raw.getTime()) ? null : getIsoWeekInfo(raw, timeZone);
  }
  const s = String(raw).trim();
  if (!s) return null;

  // Match "2027-W02" or "2027-W2" (with optional trailing label)
  const isoWeekMatch = s.match(/^(\d{4})-W(\d{1,2})\b/i);
  if (isoWeekMatch) {
    const year = Number(isoWeekMatch[1]);
    const week = Number(isoWeekMatch[2]);
    if (week >= 1 && week <= 53) {
      return { year, week, key: `${year}-W${String(week).padStart(2, "0")}` };
    }
    return null;
  }

  // Match plain date "YYYY-MM-DD"
  const dateOnlyMatch = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (dateOnlyMatch) {
    return getIsoWeekFromCalendarDate(Number(dateOnlyMatch[1]), Number(dateOnlyMatch[2]), Number(dateOnlyMatch[3]));
  }

  // Match month "YYYY-MM" (optional trailing text like " (August 2026)")
  const monthMatch = s.match(/^(\d{4})-(\d{2})\b/);
  if (monthMatch) {
    return getIsoWeekFromCalendarDate(Number(monthMatch[1]), Number(monthMatch[2]), 1);
  }

  // Fallback: parse as JS Date in timezone
  const parsed = new Date(s);
  if (Number.isNaN(parsed.getTime())) return null;
  return getIsoWeekInfo(parsed, timeZone);
}

/**
 * Generate `horizonWeeks` consecutive future ISO week keys starting after `fromDate`.
 */
export function buildFutureIsoWeeks(horizonWeeks: number, fromDate: Date = new Date(), timeZone: string = "UTC"): string[] {
  const count = Math.max(1, Math.min(52, Math.floor(horizonWeeks || 1)));
  const currentIso = getIsoWeekInfo(fromDate, timeZone);
  const out: string[] = [];
  for (let i = 1; i <= count; i++) {
    out.push(addIsoWeeks(currentIso, i).key);
  }
  return out;
}

/**
 * Bucket demand entries into ISO weeks in the given timezone, filling zero-value
 * gap weeks between the earliest and latest observed week.
 */
export function bucketWeeklyDemand(
  entries: Array<{ dateOrPeriod: Date | string | null | undefined; quantity: number }>,
  timeZone: string = "UTC"
): WeeklyDemandSeries {
  const totals = new Map<string, { iso: IsoWeekInfo; qty: number }>();

  for (const entry of entries) {
    const qty = Number(entry.quantity);
    if (!Number.isFinite(qty) || qty < 0) continue;
    const iso = parsePeriodToIsoWeek(entry.dateOrPeriod, timeZone);
    if (!iso) continue;
    const prev = totals.get(iso.key);
    if (prev) {
      prev.qty += qty;
    } else {
      totals.set(iso.key, { iso, qty });
    }
  }

  if (totals.size === 0) {
    return { weeks: [], values: [] };
  }

  const sorted = Array.from(totals.values()).sort(
    (a, b) => isoWeekStartDate(a.iso.year, a.iso.week).getTime() - isoWeekStartDate(b.iso.year, b.iso.week).getTime()
  );

  const first = sorted[0].iso;
  const last = sorted[sorted.length - 1].iso;
  const lastStartMs = isoWeekStartDate(last.year, last.week).getTime();

  const weeks: string[] = [];
  const values: number[] = [];
  let cursor = first;
  let guard = 0;
  while (isoWeekStartDate(cursor.year, cursor.week).getTime() <= lastStartMs && guard < 1040) {
    weeks.push(cursor.key);
    values.push(Number((totals.get(cursor.key)?.qty ?? 0).toFixed(4)));
    cursor = addIsoWeeks(cursor, 1);
    guard += 1;
  }

  return { weeks, values };
}

/**
 * Map UI method option labels and aliases to a canonical forecasting method.
 */
export function resolveForecastMethod(method?: string): { canonical: CanonicalForecastMethod; label: string } {
  const raw = String(method || "").trim();
  const low = raw.toLowerCase();

  if (
    low.includes("holt-winters") ||
    low.includes("holt winters") ||
    low === "growth trend & seasonality" ||
    low.includes("growth trend")
  ) {
    return {
      canonical: "HOLT_WINTERS",
      label: raw || "Growth Trend & Seasonality",
    };
  }

  if (
    low.includes("4-week") ||
    low.includes("recent average") ||
    low.includes("moving average")
  ) {
    return {
      canonical: "MOVING_AVERAGE",
      label: raw || "4-Week Recent Average",
    };
  }

  if (
    low.includes("seasonal & trend") ||
    low.includes("exponential smoothing") ||
    !raw
  ) {
    return {
      canonical: "EXPONENTIAL_SMOOTHING",
      label: raw || "Seasonal & Trend Forecast",
    };
  }

  return {
    canonical: "EXPONENTIAL_SMOOTHING",
    label: raw,
  };
}

function predictMovingAverage(history: number[], window: number, horizon: number): number[] {
  const slice = history.slice(-window);
  const mean = slice.reduce((a, b) => a + b, 0) / slice.length;
  const rounded = Math.max(0, Math.round(mean));
  return Array.from({ length: horizon }, () => rounded);
}

function predictExponentialSmoothing(history: number[], alpha: number, horizon: number): number[] {
  let smoothed = history[0];
  for (let i = 1; i < history.length; i++) {
    smoothed = alpha * history[i] + (1 - alpha) * smoothed;
  }
  const rounded = Math.max(0, Math.round(smoothed));
  return Array.from({ length: horizon }, () => rounded);
}

/**
 * Additive Holt-Winters triple exponential smoothing.
 * Requires at least 2 full seasons (history.length >= 2 * seasonLength).
 */
function predictHoltWintersAdditive(
  history: number[],
  seasonLength: number,
  horizon: number,
  alpha: number = 0.3,
  beta: number = 0.1,
  gamma: number = 0.1
): number[] {
  const m = seasonLength;
  const firstSeason = history.slice(0, m);
  const secondSeason = history.slice(m, 2 * m);

  const avg1 = firstSeason.reduce((a, b) => a + b, 0) / m;
  const avg2 = secondSeason.reduce((a, b) => a + b, 0) / m;

  let level = avg1;
  let trend = (avg2 - avg1) / m;
  const seasonal: number[] = firstSeason.map((v) => v - avg1);

  for (let i = 0; i < history.length; i++) {
    const sIdx = i % m;
    const prevLevel = level;
    const prevSeasonal = seasonal[sIdx];
    level = alpha * (history[i] - prevSeasonal) + (1 - alpha) * (prevLevel + trend);
    trend = beta * (level - prevLevel) + (1 - beta) * trend;
    seasonal[sIdx] = gamma * (history[i] - level) + (1 - gamma) * prevSeasonal;
  }

  const out: number[] = [];
  for (let h = 1; h <= horizon; h++) {
    const sIdx = (history.length + h - 1) % m;
    const forecast = level + h * trend + seasonal[sIdx];
    out.push(Math.max(0, Math.round(forecast)));
  }
  return out;
}

/**
 * Compute holdout MAPE (%) by holding out the last `holdoutWeeks` observations.
 * Returns null if there are no non-zero actual values or insufficient data to backtest.
 */
function computeBacktestMape(
  series: number[],
  predictOneStep: (train: number[]) => number,
  minTrainSize: number,
  requestedHoldout?: number
): number | null {
  if (series.length <= minTrainSize) return null;
  const maxPossible = series.length - minTrainSize;
  const holdout = Math.max(1, Math.min(maxPossible, requestedHoldout ?? Math.min(4, Math.max(1, Math.floor(series.length / 4)))));

  const startIdx = series.length - holdout;
  let sumApe = 0;
  let count = 0;
  for (let i = startIdx; i < series.length; i++) {
    const actual = series[i];
    if (actual <= 0) continue;
    const train = series.slice(0, i);
    if (train.length < minTrainSize) continue;
    const predicted = predictOneStep(train);
    sumApe += Math.abs(actual - predicted) / actual;
    count += 1;
  }
  if (count === 0) return null;
  return Number(((sumApe / count) * 100).toFixed(2));
}

/**
 * Run a statistical forecast using real weekly demand history, selected method,
 * multi-week horizon, real future ISO weeks, and holdout MAPE backtesting.
 */
export function runStatisticalForecastEngine(params: StatisticalForecastParams): StatisticalForecastResult {
  const {
    skuLabel,
    method,
    historicalSeries,
    horizonWeeks = 4,
    window = 4,
    seasonLength = 4,
    alpha = 0.25,
    beta = 0.1,
    gamma = 0.1,
    promoUpliftPercent = 0,
    fromDate = new Date(),
    timeZone = "UTC",
  } = params;

  const values = historicalSeries.values || [];
  const weeks = historicalSeries.weeks || [];
  const { canonical, label } = resolveForecastMethod(method);
  const horizon = Math.max(1, Math.min(52, Math.floor(horizonWeeks || 4)));
  const cleanWindow = Math.max(1, Math.floor(window || 4));
  const cleanSeason = Math.max(2, Math.floor(seasonLength || 4));

  let minRequired = 2;
  let baselinePredictions: number[];
  let mapeAccuracy: number | null = null;

  if (canonical === "MOVING_AVERAGE") {
    minRequired = cleanWindow;
    const recordedInWindow = historicalSeries.lastWindowRecordedCount;
    if (recordedInWindow !== undefined && recordedInWindow < minRequired) {
      throw new InsufficientDemandHistoryError(skuLabel, minRequired, recordedInWindow);
    }
    if (values.length < minRequired) {
      throw new InsufficientDemandHistoryError(skuLabel, minRequired, values.length);
    }
    baselinePredictions = predictMovingAverage(values, cleanWindow, horizon);
    mapeAccuracy = computeBacktestMape(values, (train) => predictMovingAverage(train, cleanWindow, 1)[0], minRequired);
  } else if (canonical === "HOLT_WINTERS") {
    minRequired = 2 * cleanSeason;
    if (values.length < minRequired) {
      throw new InsufficientDemandHistoryError(skuLabel, minRequired, values.length);
    }
    baselinePredictions = predictHoltWintersAdditive(values, cleanSeason, horizon, alpha, beta, gamma);
    mapeAccuracy = computeBacktestMape(
      values,
      (train) => predictHoltWintersAdditive(train, cleanSeason, 1, alpha, beta, gamma)[0],
      minRequired
    );
  } else {
    minRequired = 2;
    if (values.length < minRequired) {
      throw new InsufficientDemandHistoryError(skuLabel, minRequired, values.length);
    }
    baselinePredictions = predictExponentialSmoothing(values, alpha, horizon);
    mapeAccuracy = computeBacktestMape(values, (train) => predictExponentialSmoothing(train, alpha, 1)[0], minRequired);
  }

  const futureWeeks = buildFutureIsoWeeks(horizon, fromDate, timeZone);
  const upliftPct = Math.max(0, Number(promoUpliftPercent) || 0);

  const forecasts: ForecastPoint[] = futureWeeks.map((period, idx) => {
    const baselineForecast = baselinePredictions[idx] ?? baselinePredictions[baselinePredictions.length - 1] ?? 0;
    const promoUpliftUnits = Math.round(baselineForecast * (upliftPct / 100));
    const finalForecast = baselineForecast + promoUpliftUnits;
    return { period, baselineForecast, promoUpliftUnits, finalForecast };
  });

  const backtestHoldoutWeeks =
    values.length > minRequired
      ? Math.max(1, Math.min(values.length - minRequired, Math.min(4, Math.max(1, Math.floor(values.length / 4)))))
      : 0;

  return {
    canonicalMethod: canonical,
    methodLabel: label,
    historicalWeeks: weeks,
    historicalDemand: values,
    horizonWeeks: horizon,
    forecasts,
    baselineForecast: forecasts[0]?.baselineForecast ?? 0,
    promoUpliftUnits: forecasts[0]?.promoUpliftUnits ?? 0,
    finalForecast: forecasts[0]?.finalForecast ?? 0,
    mapeAccuracy,
    backtestHoldoutWeeks,
  };
}
