import React, { useState, useEffect } from "react";
import { usePlanning } from "../../../context/PlanningContext";
import { useApp } from "../../../context/AppContext";
import planningService from "../../../services/planningService";
import { Card } from "../../../components/common/Card";
import { Button } from "../../../components/common/Button";
import { Badge } from "../../../components/common/Badge";
import { StatCard } from "../../../components/common/StatCard";
import {
  AlertTriangle,
  Send,
  Plus,
  Truck,
  CheckCircle2,
  Calendar,
  Layers,
  ShoppingBag
} from "lucide-react";

export function MaterialShortages() {
  const { mrpCalculations = [] } = usePlanning();
  const { addToast } = useApp();

  const [requirements, setRequirements] = useState([]);
  const [loading, setLoading] = useState(false);
  const [expeditedItems, setExpeditedItems] = useState({});
  const [loadingExpedite, setLoadingExpedite] = useState({});
  const [expandedTraceId, setExpandedTraceId] = useState(null);

  useEffect(() => {
    async function loadData() {
      try {
        setLoading(true);
        const [reqData, resExpedited] = await Promise.allSettled([
          planningService.getMrpNetRequirements(),
          planningService.getExpeditedShortages()
        ]);

        if (reqData.status === "fulfilled" && Array.isArray(reqData.value)) {
          setRequirements(reqData.value);
        } else if (mrpCalculations.length > 0) {
          setRequirements(mrpCalculations);
        }

        if (resExpedited.status === "fulfilled") {
          const data = resExpedited.value?.data || resExpedited.value;
          if (data && typeof data === "object") {
            const map = {};
            Object.keys(data).forEach((k) => {
              map[k] = true;
            });
            setExpeditedItems(map);
          }
        }
      } catch (err) {
        console.warn("Could not fetch shortages from backend:", err.message);
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, []);

  const sourceData = requirements.length > 0 ? requirements : mrpCalculations;
  const shortages = sourceData.filter((m) => Number(m.shortage ?? m.netShortage ?? 0) > 0);

  const handleExpedite = async (skuId, name, skuCode) => {
    setLoadingExpedite((prev) => ({ ...prev, [skuId]: true }));
    try {
      const res = await planningService.expediteShortage({
        skuId,
        skuCode,
        name,
        expediteMode: "Air/Express Freight",
        leadTimeReductionHours: 48,
        vendorName: "Apex Packaging & Specialty Films Ltd"
      });
      const data = res?.data || res;
      setExpeditedItems((prev) => ({ ...prev, [skuId]: true, [skuCode]: true }));
      addToast(
        res?.message || `Expedited supplier shipping notice dispatched for ${name}. Expected arrival reduced by 48 hours!`,
        "success"
      );
    } catch (err) {
      console.warn("Expedite shortage backend error:", err.message);
      addToast(err?.response?.data?.message || err?.message || "Failed to dispatch expedited shipping notice.", "error");
    } finally {
      setLoadingExpedite((prev) => ({ ...prev, [skuId]: false }));
    }
  };


  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px", width: "100%", maxWidth: "1600px", margin: "0 auto", minWidth: 0 }}>
      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "12px", width: "100%" }}>
        <div>
          <h1 style={{ fontSize: "clamp(18px, 4vw, 24px)", fontWeight: 800, color: "var(--text-primary)", letterSpacing: "-0.3px", lineHeight: 1.2 }}>
            Material Shortages & Rush Orders
          </h1>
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
          title="Active Shortage Alerts"
          value={shortages.length.toString()}
          unit="SKU Deficits"
          icon={AlertTriangle}
          colorVariant="rose"
        />
        <StatCard
          title="Expedited Shipments"
          value={Object.keys(expeditedItems).length.toString()}
          unit="Inbound In-Transit"
          icon={Truck}
          colorVariant="cyan"
        />
        <StatCard
          title="Total Net Shortage Units"
          value={shortages.reduce((sum, s) => sum + s.shortage, 0).toLocaleString()}
          unit="Deficit Units"
          icon={Layers}
          colorVariant="amber"
        />
        <StatCard
          title="Vulnerable Lines"
          value={shortages.length > 0 ? `${shortages.length} Affected` : "None"}
          unit="Processing & Packaging"
          icon={Calendar}
          colorVariant="rose"
        />
      </div>

      {/* Shortages List */}
      <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
        {shortages.length > 0 ? (
          shortages.map((s) => {
            const isExpedited = expeditedItems[s.skuId];
            const trace = s.calculationTrace || {};
            const isTraceOpen = expandedTraceId === (s.id || s.skuId);

            return (
              <Card
                key={s.id || s.skuId}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: "12px",
                  borderLeft: "4px solid #DC2626",
                  padding: "20px"
                }}
              >
                <div style={{ display: "flex", flexWrap: "wrap", gap: "16px", justifyContent: "space-between", alignItems: "center" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "16px", flex: "1 1 320px" }}>
                    <div style={{ padding: "12px", backgroundColor: "rgba(220, 38, 38, 0.12)", borderRadius: "10px", flexShrink: 0 }}>
                      <AlertTriangle size={24} color="#DC2626" />
                    </div>
                    <div>
                      <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                        <span style={{ fontSize: "15px", fontWeight: 800, color: "var(--text-primary)" }}>{s.itemName || s.name}</span>
                        <span style={{ fontSize: "11px", fontFamily: "var(--font-mono)", color: "#8C5B23", fontWeight: 700 }}>{s.itemCode || s.skuCode}</span>
                        <Badge variant={s.riskLevel === "CRITICAL" ? "rose" : "amber"}>{s.riskLevel} RISK</Badge>
                        {isExpedited && <Badge variant="emerald">EXPEDITE CONFIRMED</Badge>}
                      </div>

                      <div style={{ fontSize: "13px", color: "var(--text-secondary)", marginTop: "4px" }}>
                        Projected Shortage: <strong style={{ color: "#DC2626" }}>−{Number(s.netShortage ?? s.shortage ?? 0).toLocaleString()} {s.unit || s.uom}</strong> • Gross Req: <strong>{Number(s.grossRequirement ?? 0).toLocaleString()} {s.unit || s.uom}</strong> • Safety: <strong>{Number(s.safetyStock ?? 0).toLocaleString()}</strong> • Available: <strong>{Number(s.availableStock ?? s.availableInventory ?? 0).toLocaleString()}</strong> • Incoming: <strong>{Number(s.incomingStock ?? s.scheduledReceipts ?? 0).toLocaleString()}</strong>
                      </div>

                      {trace.nettingFormula && (
                        <div style={{ fontSize: "11px", fontFamily: "var(--font-mono)", color: "var(--text-muted)", marginTop: "4px" }}>
                          Formula: {trace.nettingFormula}
                        </div>
                      )}

                      <div style={{ fontSize: "12px", color: "var(--text-muted)", marginTop: "4px", display: "flex", gap: "10px", flexWrap: "wrap", alignItems: "center" }}>
                        <span>
                          Supplier: <strong>{s.supplierName || "Unassigned Supplier"}</strong> • Lead Time:{" "}
                          <strong>{s.leadTimeDays != null ? `${s.leadTimeDays} Days` : "Not Configured"}</strong>
                        </span>
                        {s.suggestedOrderByDate && (
                          <span>• Order By: <strong>{s.suggestedOrderByDate}</strong></span>
                        )}
                        {(s.requiresPurchaseOrder || Number(s.netShortage ?? s.shortage ?? 0) > 0) && (
                          <Badge variant={s.expediteRequired ? "rose" : "amber"}>
                            {s.expediteRequired ? "PO REQUIRED (EXPEDITE)" : "PO REQUIRED"}
                          </Badge>
                        )}
                      </div>
                    </div>
                  </div>

                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => setExpandedTraceId(isTraceOpen ? null : (s.id || s.skuId))}
                      style={{ fontSize: "12px", padding: "6px 12px" }}
                    >
                      {isTraceOpen ? "Hide Trace" : "Calculation Trace"}
                    </Button>
                    <Button
                      variant={isExpedited ? "secondary" : "primary"}
                      size="sm"
                      icon={isExpedited ? CheckCircle2 : Send}
                      onClick={() => handleExpedite(s.skuId, s.itemName || s.name, s.itemCode || s.skuCode)}
                      disabled={isExpedited || loadingExpedite[s.skuId]}
                      style={{ fontSize: "12px", padding: "6px 12px" }}
                    >
                      {isExpedited ? "Inbound Expedited" : loadingExpedite[s.skuId] ? "Expediting..." : "Expedite Inbound Supply"}
                    </Button>
                  </div>
                </div>

                {isTraceOpen && (
                  <div style={{ padding: "12px", borderRadius: "8px", backgroundColor: "#FAF8F5", border: "1px solid #E8DDCF", fontSize: "12px", display: "grid", gap: "8px" }}>
                    <div>
                      <strong>Calculation Inputs ({s.itemCode || s.skuCode}):</strong>{" "}
                      On-Hand: {Number(trace.stockSummary?.onHandStock ?? s.onHandStock ?? 0).toLocaleString()} {s.unit || s.uom} |{" "}
                      Reserved: {Number(trace.stockSummary?.reservedStock ?? s.reservedStock ?? 0).toLocaleString()} |{" "}
                      Unreserved Available: {Number(trace.stockSummary?.unreservedAvailableStock ?? s.availableStock ?? 0).toLocaleString()} |{" "}
                      Incoming: {Number(trace.stockSummary?.incomingStock ?? s.incomingStock ?? 0).toLocaleString()} |{" "}
                      Safety Stock: {Number(trace.safetyStockSource?.value ?? s.safetyStock ?? 0).toLocaleString()}
                    </div>
                    {Array.isArray(trace.demandSources) && trace.demandSources.length > 0 && (
                      <div>
                        <strong>Demand Sources:</strong>{" "}
                        {trace.demandSources.map((d, idx) => `${d.type} ${d.reference}: ${d.convertedQuantity} ${d.targetUom}`).join(" | ")}
                      </div>
                    )}
                    {Array.isArray(trace.bomBreakdown) && trace.bomBreakdown.length > 0 && (
                      <div>
                        <strong>BOM Explosion Inputs:</strong>
                        <ul style={{ margin: "4px 0 0 18px", padding: 0 }}>
                          {trace.bomBreakdown.map((b, idx) => (
                            <li key={idx} style={{ fontFamily: "var(--font-mono)", fontSize: "11px" }}>
                              {b.parentSkuCode} ({b.bomNumber}): {b.formula}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )}
              </Card>
            );
          })
        ) : sourceData.length === 0 ? (
          <Card style={{ padding: "36px", textAlign: "center", color: "var(--text-muted)" }}>
            <AlertTriangle size={32} color="#D97706" style={{ margin: "0 auto 10px" }} />
            <div style={{ fontSize: "15px", fontWeight: 700, color: "var(--text-primary)" }}>Not evaluated</div>
            <p style={{ fontSize: "12px", marginTop: "4px" }}>No MRP requirements evaluated yet. Add demand and an approved recipe, then run MRP calculation.</p>
          </Card>
        ) : (
          <Card style={{ padding: "36px", textAlign: "center", color: "var(--text-muted)" }}>
            <CheckCircle2 size={32} color="#059669" style={{ margin: "0 auto 10px" }} />
            <div style={{ fontSize: "15px", fontWeight: 700, color: "var(--text-primary)" }}>No Material Shortages Detected</div>
            <p style={{ fontSize: "12px", marginTop: "4px" }}>All scheduled manufacturing runs are fully covered by warehouse stock and inbound supply.</p>
          </Card>
        )}
      </div>
    </div>
  );
}
