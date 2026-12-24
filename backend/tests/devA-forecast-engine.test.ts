import { describe, it, expect } from "vitest";
import {
  getIsoWeekInfo,
  buildFutureIsoWeeks,
  bucketWeeklyDemand,
  runStatisticalForecastEngine,
  InsufficientDemandHistoryError,
} from "../src/shared/engines/forecastEngine.js";

describe("Forecast Engine (devA)", () => {
  it("computes ISO week correctly in plant timezone", () => {
    // 2027-01-08 is a Friday in ISO week 2027-W01
    expect(getIsoWeekInfo(new Date("2027-01-08T12:00:00Z"), "America/Chicago").key).toBe("2027-W01");
    // Midnight boundary UTC vs America/Chicago (-6h in Jan):
    // 2027-01-04T02:00:00Z is Mon 2027-W01 in UTC, but Sun 2027-01-03 20:00 in America/Chicago (still 2026-W53)
    expect(getIsoWeekInfo(new Date("2027-01-04T02:00:00Z"), "UTC").key).toBe("2027-W01");
    expect(getIsoWeekInfo(new Date("2027-01-04T02:00:00Z"), "America/Chicago").key).toBe("2026-W53");
  });

  it("builds consecutive future ISO weeks across year rollover", () => {
    const weeks = buildFutureIsoWeeks(4, new Date("2026-12-24T12:00:00Z"), "America/Chicago");
    expect(weeks).toEqual(["2026-W53", "2027-W01", "2027-W02", "2027-W03"]);
  });

  it("buckets weekly demand and zero-fills gap weeks between first and last", () => {
    const series = bucketWeeklyDemand(
      [
        { dateOrPeriod: "2026-W40", quantity: 100 },
        { dateOrPeriod: "2026-W40", quantity: 50 },
        // W41 missing -> should be 0
        { dateOrPeriod: "2026-W42", quantity: 200 },
        // W43 missing -> should be 0
        { dateOrPeriod: "2026-W44", quantity: 120 },
      ],
      "UTC"
    );
    expect(series.weeks).toEqual(["2026-W40", "2026-W41", "2026-W42", "2026-W43", "2026-W44"]);
    expect(series.values).toEqual([150, 0, 200, 0, 120]);
  });

  it("computes 4-Week Recent Average using the last N weeks and returns one row per horizon week", () => {
    const historicalSeries = {
      weeks: ["2026-W45", "2026-W46", "2026-W47", "2026-W48", "2026-W49", "2026-W50"],
      values: [10, 20, 100, 200, 300, 400], // last 4 mean = 250
    };
    const res = runStatisticalForecastEngine({
      skuLabel: "DM-FG-STRIP-01",
      method: "4-Week Recent Average",
      historicalSeries,
      horizonWeeks: 3,
      window: 4,
      promoUpliftPercent: 10,
      fromDate: new Date("2026-12-24T12:00:00Z"),
      timeZone: "America/Chicago",
    });

    expect(res.canonicalMethod).toBe("MOVING_AVERAGE");
    expect(res.forecasts).toHaveLength(3);
    expect(res.forecasts.map((f) => f.period)).toEqual(["2026-W53", "2027-W01", "2027-W02"]);
    expect(res.baselineForecast).toBe(250);
    expect(res.promoUpliftUnits).toBe(25);
    expect(res.finalForecast).toBe(275);
    expect(res.mapeAccuracy).not.toBeNull();
    expect(res.mapeAccuracy!).toBeGreaterThanOrEqual(0);
  });

  it("computes Exponential Smoothing (Seasonal & Trend Forecast) with backtest MAPE", () => {
    const historicalSeries = {
      weeks: ["2026-W45", "2026-W46", "2026-W47", "2026-W48", "2026-W49", "2026-W50"],
      values: [100, 110, 105, 115, 120, 125],
    };
    const res = runStatisticalForecastEngine({
      skuLabel: "DM-FG-STRIP-01",
      method: "Seasonal & Trend Forecast",
      historicalSeries,
      horizonWeeks: 2,
      alpha: 0.5,
      fromDate: new Date("2026-12-24T12:00:00Z"),
      timeZone: "UTC",
    });

    expect(res.canonicalMethod).toBe("EXPONENTIAL_SMOOTHING");
    expect(res.forecasts).toHaveLength(2);
    expect(res.baselineForecast).toBeGreaterThan(100);
    expect(res.mapeAccuracy).not.toBeNull();
  });

  it("computes Holt-Winters (Growth Trend & Seasonality) with >= 2 seasons and rejects < 2 seasons", () => {
    // 7 weeks < 2 * 4 = 8 weeks -> must throw
    expect(() =>
      runStatisticalForecastEngine({
        skuLabel: "DM-FG-STRIP-01",
        method: "Growth Trend & Seasonality",
        historicalSeries: {
          weeks: ["W1", "W2", "W3", "W4", "W5", "W6", "W7"],
          values: [100, 120, 140, 160, 110, 130, 150],
        },
        horizonWeeks: 4,
        seasonLength: 4,
      })
    ).toThrow("Need at least 8 weeks of demand history for DM-FG-STRIP-01; found 7.");

    // 10 weeks >= 8 -> succeeds
    const res = runStatisticalForecastEngine({
      skuLabel: "DM-FG-STRIP-01",
      method: "Growth Trend & Seasonality",
      historicalSeries: {
        weeks: ["W1", "W2", "W3", "W4", "W5", "W6", "W7", "W8", "W9", "W10"],
        values: [100, 120, 140, 160, 110, 130, 150, 170, 120, 140],
      },
      horizonWeeks: 4,
      seasonLength: 4,
      fromDate: new Date("2026-12-24T12:00:00Z"),
      timeZone: "UTC",
    });

    expect(res.canonicalMethod).toBe("HOLT_WINTERS");
    expect(res.forecasts).toHaveLength(4);
    expect(res.mapeAccuracy).not.toBeNull();
  });

  it("throws InsufficientDemandHistoryError with exact message when history is too short for 4-Week Average", () => {
    let caught: unknown;
    try {
      runStatisticalForecastEngine({
        skuLabel: "DM-FG-STRIP-01",
        method: "4-Week Recent Average",
        historicalSeries: {
          weeks: ["2026-W50", "2026-W51"],
          values: [100, 120],
        },
        window: 4,
      });
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(InsufficientDemandHistoryError);
    expect((caught as Error).message).toBe(
      "Need at least 4 weeks of demand history for DM-FG-STRIP-01; found 2."
    );
  });
});
