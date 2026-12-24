import React, { useState, useEffect } from "react";
import { usePlanning } from "../../../context/PlanningContext";
import { useMasterData } from "../../../context/MasterDataContext";
import { useApp } from "../../../context/AppContext";
import planningService from "../../../services/planningService";
import { Card } from "../../../components/common/Card";
import { Badge } from "../../../components/common/Badge";
import { Button } from "../../../components/common/Button";
import { StatCard } from "../../../components/common/StatCard";
import {
  Boxes,
  Search,
  TrendingUp,
  TrendingDown,
  CheckCircle2,
  AlertTriangle,
  Layers,
  ArrowRight,
  RefreshCw
} from "lucide-react";

export function SupplyDemand() {
  const { demandOrders = [], forecasts = [], mrpCalculations = [] } = usePlanning();
  const { skus = [] } = useMasterData();
  const { addToast } = useApp();
  const [searchQuery, setSearchQuery] = useState("");
  const [apiBalanceRecords, setApiBalanceRecords] = useState(null);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const fetchBalance = async () => {
    setIsRefreshing(true);
    try {
      const res = await planningService.getSupplyDemandBalance();
      const data = res?.data || res;
      if (data && data.items) {
        setApiBalanceRecords(data.items);
      }
    } catch (err) {
      console.warn("Supply demand balance API fallback:", err.message);
    } finally {
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    fetchBalance();
  }, []);

  const finishedSkus = skus.filter((s) => s.category === "Finished Goods").length > 0
    ? skus.filter((s) => s.category === "Finished Goods")
    : skus;

  const balanceRecords = apiBalanceRecords || finishedSkus.map((sku) => {
    const skuKey = sku.id || sku.skuId;
    const demandSum = demandOrders
      .filter((d) => (d.skuId === skuKey || d.productCode === sku.skuCode) && d.status !== "Cancelled")
      .reduce((sum, d) => sum + (Number(d.baseQuantity ?? d.quantity) || 0), 0);

    const forecastSum = forecasts
      .filter((f) => f.skuId === skuKey || f.productCode === sku.skuCode)
      .reduce((sum, f) => sum + (Number(f.baseQuantity ?? f.finalForecast) || 0), 0);

    const totalDemand = Math.max(demandSum, forecastSum);
    const availableSupply = 0;
    const netBalance = availableSupply - totalDemand;
    const isSurplus = netBalance >= 0;

    return {
      skuId: skuKey,
      skuCode: sku.skuCode,
      name: sku.name,
      uom: sku.uom || "Units",
      totalDemand,
      availableSupply,
      netBalance,
      isSurplus,
      status: isSurplus ? "Surplus Supply" : "Demand Deficit"
    };
  });


  const filtered = balanceRecords.filter(
    (b) =>
      b.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      b.skuCode.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px", width: "100%", maxWidth: "1600px", margin: "0 auto", minWidth: 0 }}>
      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "12px", width: "100%" }}>
        <div>
          <h1 style={{ fontSize: "clamp(18px, 4vw, 24px)", fontWeight: 800, color: "var(--text-primary)", letterSpacing: "-0.3px", lineHeight: 1.2 }}>
            Supply & Demand Balance Reconciliation Sheet
          </h1>
        </div>
      </div>

      {/* KPI Tickers */}
      <div
        className="kpi-grid-responsive"
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 200px), 1fr))",
          gap: "12px",
          width: "100%",
          minWidth: 0
        }}
      >
        <StatCard
          title="Total Demand"
          value={balanceRecords.reduce((sum, b) => sum + b.totalDemand, 0).toLocaleString()}
          unit="Units Needed"
          icon={Boxes}
          colorVariant="cyan"
        />
        <StatCard
          title="Available Supply"
          value={balanceRecords.reduce((sum, b) => sum + b.availableSupply, 0).toLocaleString()}
          unit="Units Available"
          icon={TrendingUp}
          colorVariant="emerald"
        />
        <StatCard
          title="Shortage Products"
          value={balanceRecords.filter((b) => !b.isSurplus).length.toString()}
          unit="Short on Supply"
          icon={AlertTriangle}
          colorVariant="rose"
        />
      </div>

      {/* Table Container */}
      <Card style={{ padding: "18px", minWidth: 0, width: "100%", boxSizing: "border-box" }}>
        <div style={{ position: "relative", marginBottom: "16px" }}>
          <Search size={15} color="var(--text-muted)" style={{ position: "absolute", left: "10px", top: "50%", transform: "translateY(-50%)" }} />
          <input
            type="text"
            placeholder="Search balance sheet by product name or SKU code..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="form-input"
            style={{ paddingLeft: "32px", height: "36px", fontSize: "12px" }}
          />
        </div>

        <div className="data-table-container" style={{ width: "100%", overflowX: "auto", WebkitOverflowScrolling: "touch", display: "block" }}>
          <table className="data-table" style={{ width: "100%", minWidth: "850px" }}>
            <thead>
              <tr>
                <th>Finished Product SKU</th>
                <th>Total Demand Volume</th>
                <th>Available Supply Capacity</th>
                <th>Net Balance Delta</th>
                <th>Supply Coverage</th>
                <th>Balance Status</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((b) => {
                const coverage = Math.round((b.availableSupply / (b.totalDemand || 1)) * 100);

                return (
                  <tr
                    key={b.skuId}
                    style={{
                      borderBottom: "1px solid var(--border-subtle)",
                      transition: "background-color 0.12s ease"
                    }}
                    onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = "rgba(200, 149, 71, 0.04)")}
                    onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = "transparent")}
                  >
                    <td style={{ padding: "12px 14px" }}>
                      <div style={{ fontSize: "13px", fontWeight: 700, color: "var(--text-primary)" }}>{b.name}</div>
                      <div style={{ fontSize: "11px", color: "#8C5B23", fontFamily: "var(--font-mono)", fontWeight: 700, marginTop: "2px" }}>
                        {b.skuCode}
                      </div>
                    </td>

                    <td style={{ padding: "12px 14px", whiteSpace: "nowrap" }}>
                      <span style={{ fontSize: "13px", fontWeight: 700, fontFamily: "var(--font-mono)", color: "var(--text-secondary)" }}>
                        {b.totalDemand.toLocaleString()} {b.uom}
                      </span>
                    </td>

                    <td style={{ padding: "12px 14px", whiteSpace: "nowrap" }}>
                      <span style={{ fontSize: "13px", fontWeight: 700, fontFamily: "var(--font-mono)", color: "var(--text-primary)" }}>
                        {b.availableSupply.toLocaleString()} {b.uom}
                      </span>
                    </td>

                    <td style={{ padding: "12px 14px", whiteSpace: "nowrap" }}>
                      <span style={{ fontSize: "13px", fontWeight: 900, fontFamily: "var(--font-mono)", color: b.isSurplus ? "#059669" : "#DC2626" }}>
                        {b.isSurplus ? `+${b.netBalance.toLocaleString()}` : b.netBalance.toLocaleString()} {b.uom}
                      </span>
                    </td>

                    <td style={{ padding: "12px 14px", whiteSpace: "nowrap" }}>
                      <span style={{ fontSize: "12px", fontWeight: 800, color: b.isSurplus ? "#059669" : "#DC2626" }}>
                        {coverage}%
                      </span>
                    </td>

                    <td style={{ padding: "12px 14px", whiteSpace: "nowrap" }}>
                      <Badge variant={b.isSurplus ? "emerald" : "rose"}>{b.status}</Badge>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
