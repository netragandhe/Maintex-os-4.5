import React, { useState, useMemo } from "react";
import { Play, TrendingUp, Cpu, Settings, CheckCircle2, AlertCircle, RefreshCw, BarChart2, Layers, Check, Database } from "lucide-react";
import { Card } from "../../../components/common/Card";
import { Badge } from "../../../components/common/Badge";
import { Button } from "../../../components/common/Button";
import { StatCard } from "../../../components/common/StatCard";
import { usePlanning } from "../../../context/PlanningContext";
import { useMasterData } from "../../../context/MasterDataContext";
import { useApp } from "../../../context/AppContext";
import planningService from "../../../services/planningService";
import { getSkuCategoryCode } from "../../../utils/skuCategory";

export function ForecastRun() {
  const { forecasts = [], addForecast, demandOrders = [] } = usePlanning();
  const { skus = [] } = useMasterData();
  const { addToast } = useApp();

  const [isRunning, setIsRunning] = useState(false);
  const [horizon, setHorizon] = useState("4");
  const [modelType, setModelType] = useState("Seasonal & Trend Forecast");
  const [alpha, setAlpha] = useState(0.25);
  const [includePromotions, setIncludePromotions] = useState(false);
  const [promoUpliftPercent, setPromoUpliftPercent] = useState(0);
  const [selectedSkuId, setSelectedSkuId] = useState("");
  const [perSkuResults, setPerSkuResults] = useState([]);
  const [insufficientHistoryInfo, setInsufficientHistoryInfo] = useState(null);
  const [lastRunStats, setLastRunStats] = useState(null);
  const [isCommitted, setIsCommitted] = useState(false);

  const availableSkus = useMemo(() => {
    if (!Array.isArray(skus)) return [];
    return skus.filter((s) => {
      const active = s.isActive !== false && s.is_active !== false;
      const code = getSkuCategoryCode(s);
      return active && (code === "FINISHED_GOODS" || code === "SEMI_FINISHED");
    });
  }, [skus]);

  // Group real demand orders by SKU to compute actual base volumes from Database
  const skuDemandMap = useMemo(() => {
    const map = {};
    demandOrders.forEach((o) => {
      const codeKey = o.productCode || o.skuId;
      if (!map[codeKey]) {
        map[codeKey] = {
          totalQuantity: 0,
          ordersCount: 0,
        };
      }
      map[codeKey].totalQuantity += Number(o.quantity) || 0;
      map[codeKey].ordersCount += 1;
    });
    return map;
  }, [demandOrders]);

  // Sort SKUs so that SKUs with real active demand orders in DB appear first
  const sortedSkus = useMemo(() => {
    const uniqueMap = new Map();
    availableSkus.forEach((s) => {
      const key = s.skuCode || s.skuId || s.id;
      if (!uniqueMap.has(key)) {
        uniqueMap.set(key, s);
      }
    });
    return Array.from(uniqueMap.values()).sort((a, b) => {
      const volA = (skuDemandMap[a.skuCode]?.totalQuantity || 0) + (skuDemandMap[a.skuId]?.totalQuantity || 0);
      const volB = (skuDemandMap[b.skuCode]?.totalQuantity || 0) + (skuDemandMap[b.skuId]?.totalQuantity || 0);
      return volB - volA;
    });
  }, [availableSkus, skuDemandMap]);

  const handleExecuteForecastEngine = async () => {
    setIsRunning(true);
    setIsCommitted(false);
    setInsufficientHistoryInfo(null);
    setPerSkuResults([]);

    try {
      const targetList = selectedSkuId
        ? sortedSkus.filter((s) => (s.id || s.skuId || s.skuCode) === selectedSkuId)
        : sortedSkus;
      if (targetList.length === 0) {
        addToast("No active finished products found in Product Master. Please add a finished product first.", "warning");
        return;
      }
      let totalCalculatedBase = 0;
      let totalCalculatedUplift = 0;
      let totalCalculatedFinal = 0;
      let firstPeriod = null;
      let lastPeriod = null;
      const mapeValues = [];
      let totalRowsSaved = 0;
      const resultsList = [];
      let firstInsufficient = null;

      for (let idx = 0; idx < targetList.length; idx++) {
        const sku = targetList[idx];
        const skuLabel = sku.skuCode ? `${sku.skuCode} — ${sku.name}` : (sku.name || sku.id);
        try {
          const apiRes = await planningService.runForecast({
            skuId: sku.id || sku.skuId || sku.skuCode,
            method: modelType,
            alpha: Number(alpha) || 0.25,
            horizonWeeks: Number(horizon) || 4,
            window: 4,
            promoUpliftPercent: includePromotions ? Math.max(0, Number(promoUpliftPercent) || 0) : 0,
          });
          const resObj = typeof apiRes === "object" && apiRes ? (apiRes.data || apiRes) : {};
          const createdRows = Array.isArray(resObj.forecasts) && resObj.forecasts.length > 0 ? resObj.forecasts : [resObj];
          const skippedCount = Array.isArray(resObj.skippedPeriods) ? resObj.skippedPeriods.length : 0;
          totalRowsSaved += createdRows.length - skippedCount;

          for (const row of createdRows) {
            totalCalculatedBase += Number(row.baselineDemand ?? row.baselineForecast ?? 0);
            totalCalculatedUplift += Number(row.promoUplift ?? row.promoUpliftUnits ?? 0);
            totalCalculatedFinal += Number(row.finalForecast ?? 0);
            if (!firstPeriod && row.period) firstPeriod = row.period;
            if (row.period) lastPeriod = row.period;
            if (addForecast && row && !row.skipped) {
              addForecast(row);
            }
          }

          const rawMape = resObj.mapeAccuracy ?? resObj.calculationDetails?.mapeAccuracy;
          if (rawMape !== null && rawMape !== undefined && Number.isFinite(Number(rawMape))) {
            mapeValues.push(Number(rawMape));
          }
          resultsList.push({
            skuId: sku.id || sku.skuId || sku.skuCode,
            skuLabel,
            status: skippedCount > 0 ? "partial" : "saved",
            message: skippedCount > 0
              ? `Saved ${createdRows.length - skippedCount} week(s); left ${skippedCount} approved/overridden week(s) unchanged.`
              : `Saved ${createdRows.length} week(s) of forecast.`,
          });
        } catch (skuErr) {
          const msg = skuErr?.response?.data?.message || skuErr?.message || "Forecast failed";
          const isInsufficient = /insufficient history/i.test(msg);
          if (isInsufficient && !firstInsufficient) {
            firstInsufficient = msg;
          }
          resultsList.push({
            skuId: sku.id || sku.skuId || sku.skuCode,
            skuLabel,
            status: isInsufficient ? "insufficient" : "error",
            message: msg,
          });
        }
      }

      setPerSkuResults(resultsList);
      const savedSkusCount = resultsList.filter((r) => r.status === "saved" || r.status === "partial").length;

      if (savedSkusCount === 0 && firstInsufficient) {
        setInsufficientHistoryInfo(firstInsufficient);
        setLastRunStats(null);
        return;
      }

      const avgMape =
        mapeValues.length > 0
          ? Number((mapeValues.reduce((a, b) => a + b, 0) / mapeValues.length).toFixed(2))
          : null;

      setLastRunStats({
        engine: modelType,
        period: firstPeriod && lastPeriod && firstPeriod !== lastPeriod ? `${firstPeriod} – ${lastPeriod}` : firstPeriod || null,
        firstPeriod: firstPeriod || null,
        skusProcessed: savedSkusCount,
        rowsSaved: totalRowsSaved,
        horizonWeeks: Number(horizon) || 4,
        baselineUnits: Math.round(totalCalculatedBase),
        promoUpliftUnits: Math.round(totalCalculatedUplift),
        finalForecastUnits: Math.round(totalCalculatedFinal),
        mapeAccuracy: avgMape,
      });

      if (savedSkusCount > 0) {
        addToast(`Statistical forecast completed for ${savedSkusCount} of ${targetList.length} finished product(s).`, "success");
      } else {
        addToast(resultsList[0]?.message || "No forecasts were generated.", "warning");
      }
    } finally {
      setIsRunning(false);
    }
  };

  const handleCommitToMPS = async () => {
    try {
      if (!lastRunStats) {
        addToast("Run the forecasting engine first before committing to MPS.", "warning");
        return;
      }
      addToast("Committing statistical forecast to Master Production Schedule (MPS)...", "info");
      const firstSku = sortedSkus[0];
      if (!firstSku) {
        addToast("No Product SKU found in Item Master.", "warning");
        return;
      }
      await planningService.createForecast({
        skuId: firstSku.id || firstSku.skuId || firstSku.skuCode,
        period: lastRunStats.firstPeriod || undefined,
        modelType: modelType,
        baselineDemand: lastRunStats.baselineUnits ?? 0,
        overrideQuantity: 0,
        finalForecast: lastRunStats.finalForecastUnits ?? 0,
        mapeAccuracy: lastRunStats.mapeAccuracy ?? undefined,
        uom: firstSku.uom || "Units",
        status: "Submitted",
        reason: `Auto-generated by ${modelType}`
      });
      setIsCommitted(true);
      addToast("Forecast committed to database & available under Demand Overrides!", "success");
    } catch (err) {
      console.error("Commit error:", err);
      addToast(err?.response?.data?.message || err?.message || "Failed to commit forecast to database.", "error");
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px", width: "100%", maxWidth: "1600px", margin: "0 auto", minWidth: 0, paddingBottom: "40px" }}>
      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px", width: "100%" }}>
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
            <h1 style={{ fontSize: "clamp(18px, 4vw, 24px)", fontWeight: 800, color: "var(--text-primary)", letterSpacing: "-0.3px", lineHeight: 1.2, margin: 0 }}>
              Demand Forecasting
            </h1>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
          <button
            onClick={handleExecuteForecastEngine}
            disabled={isRunning}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "8px",
              padding: "9px 20px",
              borderRadius: "8px",
              border: "none",
              background: "linear-gradient(135deg, #E2B670 0%, #C89547 50%, #B27E33 100%)",
              color: "#261603",
              fontSize: "13px",
              fontWeight: 700,
              cursor: isRunning ? "not-allowed" : "pointer",
              boxShadow: "0 2px 6px rgba(200, 149, 71, 0.3)"
            }}
          >
            <Play size={16} fill="#261603" />
            {isRunning ? "Calculating Time-Series..." : "Execute Forecast Run"}
          </button>
        </div>
      </div>

      {/* KPI Tickers */}
      <div
        className="kpi-grid-responsive grid-4"
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 200px), 1fr))",
          gap: "12px",
          width: "100%",
          minWidth: 0
        }}
      >
        <StatCard
          title="FORECAST METHOD"
          value={
            modelType === "Seasonal & Trend Forecast"
              ? "Seasonal & Trend"
              : modelType === "4-Week Recent Average"
              ? "4-Week Average"
              : "Growth Trend"
          }
          unit="Active Method"
          icon={Cpu}
          colorVariant="cyan"
        />
        <StatCard
          title="FORECAST PERIOD"
          value={`${horizon} Weeks`}
          unit="Planning Window"
          icon={TrendingUp}
          colorVariant="amber"
        />
        <StatCard
          title="FORECAST ACCURACY (MAPE)"
          value={lastRunStats?.mapeAccuracy !== null && lastRunStats?.mapeAccuracy !== undefined ? `${lastRunStats.mapeAccuracy}%` : "—"}
          unit="Backtest MAPE"
          icon={CheckCircle2}
          colorVariant="amber"
        />
      </div>

      {/* Engine Configuration & Status Grid */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 340px), 1fr))", gap: "20px" }}>
        {/* Parameters Card */}
        <Card style={{ padding: "22px", background: "white", border: "1px solid #E8DDCF", borderRadius: "16px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "18px", borderBottom: "1px solid #F0EAE1", paddingBottom: "12px" }}>
            <Settings size={18} color="#8B6914" />
            <h2 style={{ fontSize: "15px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>Engine Parameters</h2>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
            <div>
              <label className="form-label" style={{ fontSize: "12px", fontWeight: 700, display: "block", marginBottom: "6px" }}>Finished Product</label>
              <select
                value={selectedSkuId}
                onChange={(e) => setSelectedSkuId(e.target.value)}
                className="form-input"
                style={{ width: "100%", height: "38px", fontSize: "13px", backgroundColor: "#FAF8F5", border: "1px solid #D1C7BA", borderRadius: "8px", outline: "none" }}
              >
                <option value="">All Active Finished Products ({sortedSkus.length})</option>
                {sortedSkus.map((s) => {
                  const idVal = s.id || s.skuId || s.skuCode;
                  return (
                    <option key={idVal} value={idVal}>
                      {s.skuCode ? `${s.skuCode} — ${s.name}` : s.name}
                    </option>
                  );
                })}
              </select>
            </div>

            <div>
              <label className="form-label" style={{ fontSize: "12px", fontWeight: 700, display: "block", marginBottom: "6px" }}>Algorithm Model</label>
              <select
                value={modelType}
                onChange={(e) => setModelType(e.target.value)}
                className="form-input"
                style={{ width: "100%", height: "38px", fontSize: "13px", backgroundColor: "#FAF8F5", border: "1px solid #D1C7BA", borderRadius: "8px", outline: "none" }}
              >
                <option value="Seasonal & Trend Forecast">Seasonal & Trend Forecast</option>
                <option value="4-Week Recent Average">4-Week Recent Average</option>
                <option value="Growth Trend & Seasonality">Growth Trend & Seasonality</option>
              </select>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
              <div>
                <label className="form-label" style={{ fontSize: "12px", fontWeight: 700, display: "block", marginBottom: "6px" }}>Projection Horizon</label>
                <select
                  value={horizon}
                  onChange={(e) => setHorizon(e.target.value)}
                  className="form-input"
                  style={{ width: "100%", height: "38px", fontSize: "13px", backgroundColor: "#FAF8F5", border: "1px solid #D1C7BA", borderRadius: "8px", outline: "none" }}
                >
                  <option value="2">2 Weeks (Short-Term)</option>
                  <option value="4">4 Weeks (Monthly MPS)</option>
                  <option value="8">8 Weeks (Bi-Monthly)</option>
                  <option value="12">12 Weeks (Quarterly)</option>
                </select>
              </div>

              <div>
                <label className="form-label" style={{ fontSize: "12px", fontWeight: 700, display: "block", marginBottom: "6px" }}>Smoothing Factor (Alpha): {alpha}</label>
                <input
                  type="range"
                  min="0.05"
                  max="0.95"
                  step="0.05"
                  value={alpha}
                  onChange={(e) => setAlpha(parseFloat(e.target.value))}
                  style={{ width: "100%", marginTop: "8px", accentColor: "#C89547" }}
                />
              </div>
            </div>

            <div style={{ padding: "14px", backgroundColor: "#FAF8F5", borderRadius: "10px", border: "1px solid #E8DDCF" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                <input
                  type="checkbox"
                  id="promoCheckbox"
                  checked={includePromotions}
                  onChange={(e) => setIncludePromotions(e.target.checked)}
                  style={{ cursor: "pointer", width: "16px", height: "16px", accentColor: "#C89547" }}
                />
                <label htmlFor="promoCheckbox" style={{ fontSize: "13px", fontWeight: 700, color: "var(--text-primary)", cursor: "pointer" }}>
                  Incorporate Commercial Uplift Events & Promotions
                </label>
              </div>

              {includePromotions && (
                <div style={{ marginTop: "12px", display: "flex", alignItems: "center", gap: "10px" }}>
                  <span style={{ fontSize: "12px", color: "var(--text-secondary)" }}>Uplift Factor:</span>
                  <input
                    type="number"
                    min="0"
                    max="50"
                    value={promoUpliftPercent}
                    onChange={(e) => setPromoUpliftPercent(e.target.value)}
                    className="form-input"
                    style={{ width: "70px", height: "30px", fontSize: "12px", padding: "4px 8px", backgroundColor: "white", border: "1px solid #D1C7BA", borderRadius: "6px" }}
                  />
                  <span style={{ fontSize: "12px", fontWeight: 700, color: "#8B6914" }}>% Incremental Vol</span>
                </div>
              )}
            </div>

            {/* Live Database Active Orders Preview */}
            <div style={{ marginTop: "6px" }}>
              <div style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-secondary)", marginBottom: "8px", display: "flex", alignItems: "center", gap: "6px" }}>
                <Database size={13} color="#8B6914" />
                <span>Live DB Orders SKU Base</span>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                {sortedSkus.slice(0, 3).map((sku) => {
                  const d = skuDemandMap[sku.skuCode] || skuDemandMap[sku.skuId] || skuDemandMap[sku.id];
                  const actualDemand = d ? d.totalQuantity : 0;
                  return (
                    <div key={sku.skuCode || sku.skuId} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: "11px", padding: "6px 8px", backgroundColor: "#FAF8F5", borderRadius: "6px" , flexWrap: "wrap", gap: "10px" }}>
                      <span style={{ fontWeight: 600, color: "var(--text-primary)" }}>{sku.name}</span>
                      <span style={{ fontFamily: "var(--font-mono)", color: actualDemand > 0 ? "#059669" : "var(--text-muted)", fontWeight: 700 }}>
                        {actualDemand > 0 ? `${actualDemand.toLocaleString()} ${sku.uom || "Units"}` : "No Orders"}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </Card>

        {/* Output Results Card */}
        <Card style={{ padding: "22px", background: "white", border: "1px solid #E8DDCF", borderRadius: "16px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "18px", borderBottom: "1px solid #F0EAE1", paddingBottom: "12px" }}>
            <Cpu size={18} color="#8B6914" />
            <h2 style={{ fontSize: "15px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>Engine Execution Output</h2>
          </div>

          {insufficientHistoryInfo && (
            <div style={{ padding: "14px", borderRadius: "10px", backgroundColor: "rgba(217, 119, 6, 0.12)", border: "1px solid rgba(217, 119, 6, 0.35)", marginBottom: "14px", display: "flex", alignItems: "flex-start", gap: "10px" }}>
              <AlertCircle size={18} color="#B45309" style={{ flexShrink: 0, marginTop: "2px" }} />
              <div>
                <div style={{ fontSize: "13px", fontWeight: 800, color: "#92400E" }}>Insufficient Historical Demand</div>
                <div style={{ fontSize: "12px", color: "#78350F", marginTop: "2px" }}>{insufficientHistoryInfo}</div>
              </div>
            </div>
          )}

          {perSkuResults.length > 0 && (
            <div style={{ display: "flex", flexDirection: "column", gap: "6px", marginBottom: "14px" }}>
              {perSkuResults.map((r) => (
                <div key={r.skuId} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "10px", padding: "8px 10px", borderRadius: "8px", backgroundColor: "#FAF8F5", border: "1px solid #E8DDCF", fontSize: "12px" }}>
                  <span style={{ fontWeight: 700, color: "var(--text-primary)" }}>{r.skuLabel}</span>
                  <span style={{ color: r.status === "saved" || r.status === "partial" ? "#059669" : "#B45309", fontWeight: 600 }}>{r.message}</span>
                </div>
              ))}
            </div>
          )}

          {lastRunStats ? (
            <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
              <div style={{ padding: "16px", borderRadius: "10px", backgroundColor: "rgba(200, 149, 71, 0.12)", border: "1px solid rgba(200, 149, 71, 0.35)" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                  <CheckCircle2 size={16} color="#8B6914" />
                  <span style={{ fontSize: "13px", fontWeight: 800, color: "#2B1D11" }}>
                    Last Time-Series Run Completed Successfully
                  </span>
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "10px", marginTop: "12px", fontSize: "12px" }}>
                  <div>
                    <span style={{ color: "var(--text-muted)" }}>Target Horizon:</span>
                    <div style={{ fontWeight: 700, color: "var(--text-primary)" }}>{lastRunStats.horizonWeeks || horizon} Weeks{lastRunStats.period ? ` (${lastRunStats.period})` : ""}</div>
                  </div>
                  <div>
                    <span style={{ color: "var(--text-muted)" }}>Forecast Accuracy (MAPE):</span>
                    <div style={{ fontWeight: 800, color: "#8B6914" }}>{lastRunStats.mapeAccuracy !== null && lastRunStats.mapeAccuracy !== undefined ? `${lastRunStats.mapeAccuracy}%` : "—"}</div>
                  </div>
                  <div>
                    <span style={{ color: "var(--text-muted)" }}>Baseline Demand:</span>
                    <div style={{ fontWeight: 700, color: "var(--text-primary)", fontFamily: "var(--font-mono)" }}>
                      {lastRunStats.baselineUnits !== undefined && lastRunStats.baselineUnits !== null ? `${lastRunStats.baselineUnits.toLocaleString()} Units` : "—"}
                    </div>
                  </div>
                  <div>
                    <span style={{ color: "var(--text-muted)" }}>Promotion Uplift:</span>
                    <div style={{ fontWeight: 700, color: "#059669", fontFamily: "var(--font-mono)" }}>
                      {lastRunStats.promoUpliftUnits !== undefined && lastRunStats.promoUpliftUnits !== null ? `+${lastRunStats.promoUpliftUnits.toLocaleString()} Units` : "0 Units"}
                    </div>
                  </div>
                  <div>
                    <span style={{ color: "var(--text-muted)" }}>Projected Total:</span>
                    <div style={{ fontWeight: 800, color: "#8B6914", fontFamily: "var(--font-mono)" }}>
                      {lastRunStats.finalForecastUnits !== undefined && lastRunStats.finalForecastUnits !== null ? `${lastRunStats.finalForecastUnits.toLocaleString()} Units` : "—"}
                    </div>
                  </div>
                </div>
              </div>

              <p style={{ fontSize: "12px", color: "var(--text-secondary)", lineHeight: 1.5, margin: 0 }}>
                Generated forecast records are verified against historical database demand. Click below to commit these values into the live production schedule.
              </p>

              <div style={{ display: "flex", gap: "10px", marginTop: "4px" }}>
                <button
                  onClick={handleCommitToMPS}
                  disabled={isCommitted}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "6px",
                    padding: "8px 16px",
                    borderRadius: "8px",
                    border: "none",
                    background: isCommitted ? "#FAF8F5" : "linear-gradient(135deg, #E2B670 0%, #C89547 50%, #B27E33 100%)",
                    color: isCommitted ? "var(--text-muted)" : "#261603",
                    fontSize: "12px",
                    fontWeight: 700,
                    cursor: isCommitted ? "default" : "pointer",
                    border: isCommitted ? "1px solid #D1C7BA" : "none"
                  }}
                >
                  {isCommitted ? (
                    <>
                      <Check size={14} />
                      Committed to MPS
                    </>
                  ) : (
                    <>
                      <Layers size={14} />
                      Commit Forecast to MPS
                    </>
                  )}
                </button>
              </div>
            </div>
          ) : (
            <div style={{ padding: "36px 20px", textAlign: "center", color: "var(--text-muted)", fontSize: "13px", backgroundColor: "#FAF8F5", borderRadius: "10px", border: "1px dashed #D1C7BA" }}>
              <BarChart2 size={32} color="var(--text-muted)" style={{ margin: "0 auto 10px auto", opacity: 0.6 }} />
              <div>Click <strong>"Execute Forecast Run"</strong> to generate statistical time-series projections from database demand orders.</div>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}

export default ForecastRun;
