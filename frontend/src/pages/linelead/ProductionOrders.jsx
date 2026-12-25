import React, { useState, useEffect } from "react";
import { useProduction } from "../../context/ProductionContext";
import { useApp } from "../../context/AppContext";
import { productionService } from "../../services/productionService";
import { Card } from "../../components/common/Card";
import { Button } from "../../components/common/Button";
import { Badge } from "../../components/common/Badge";
import { Play, Pause, CheckSquare, Factory, RefreshCw } from "lucide-react";

export function ProductionOrders() {
  const { productionOrders, setProductionOrders, isLoading, syncWithBackend } = useProduction();
  const { addToast } = useApp();
  const [updatingOrderId, setUpdatingOrderId] = useState(null);

  useEffect(() => {
    if (syncWithBackend) {
      syncWithBackend();
    }
  }, [syncWithBackend]);

  const ordersList = Array.isArray(productionOrders) ? productionOrders : [];

  const handleUpdateStatus = async (orderId, newStatus) => {
    setUpdatingOrderId(orderId);
    try {
      const res = await productionService.updateOrderStatus(orderId, newStatus);
      const updated = res?.data || res;
      const confirmedStatus = updated?.status || newStatus;
      setProductionOrders((prev) =>
        prev.map((o) =>
          o.id === orderId
            ? {
                ...o,
                ...(updated && typeof updated === "object" ? updated : {}),
                status: confirmedStatus,
              }
            : o
        )
      );
      addToast(`Order ${updated?.orderNumber || orderId} status updated to ${confirmedStatus}.`, "success");
    } catch (err) {
      addToast(
        err?.data?.error?.message || err?.response?.data?.message || err?.message || "Failed to update production order status.",
        "error"
      );
    } finally {
      setUpdatingOrderId(null);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px", width: "100%" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px" }}>
        <h1 style={{ fontSize: "20px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
          Production Orders Queue
        </h1>
        <Button
          variant="secondary"
          size="sm"
          icon={RefreshCw}
          disabled={isLoading}
          onClick={() => syncWithBackend && syncWithBackend()}
        >
          {isLoading ? "Loading..." : "Refresh"}
        </Button>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
        {isLoading && ordersList.length === 0 && (
          <Card style={{ padding: "32px", textAlign: "center", color: "var(--text-secondary)" }}>
            Loading production orders...
          </Card>
        )}
        {!isLoading && ordersList.length === 0 && (
          <Card style={{ padding: "36px", textAlign: "center", color: "var(--text-secondary)" }}>
            <Factory size={28} style={{ opacity: 0.45, marginBottom: "8px" }} />
            <div style={{ fontWeight: 700, color: "var(--text-primary)", marginBottom: "4px" }}>
              No production orders found
            </div>
            <div style={{ fontSize: "12px" }}>
              Create or release a production order in Planning → Production Orders to see it here.
            </div>
          </Card>
        )}
        {ordersList.map((order) => {
          const upperStatus = String(order.status || "").toUpperCase();
          const isPlanned = upperStatus === "PLANNED" || upperStatus === "SCHEDULED";
          const isRunning = upperStatus === "RUNNING" || upperStatus === "IN_PROGRESS";
          const isPaused = upperStatus.startsWith("PAUSE");
          const isCompleted =
            upperStatus === "COMPLETED" ||
            upperStatus === "CLOSED" ||
            upperStatus === "QA_PENDING" ||
            upperStatus === "RELEASED_TO_WAREHOUSE";
          const isBusy = updatingOrderId === order.id;

          const lineName = typeof order.line === "object" && order.line !== null
            ? (order.line.name || order.line.code || "—")
            : (order.line || "—");

          const prodQty = Number(order.producedQuantity) || 0;
          const targetQty = Number(order.targetQuantity) || 0;
          const prodUnit = typeof order.unit === "string" ? order.unit : (order.sku?.uom || "Units");

          return (
            <Card
              key={order.id}
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "14px",
                padding: "20px",
                backgroundColor: "#FFFFFF",
                border: "1px solid var(--border-subtle)",
                boxShadow: "0 2px 8px rgba(70, 45, 15, 0.04)",
                borderLeft: isRunning ? "4px solid #10B981" : isPaused ? "4px solid #F59E0B" : "4px solid var(--border-subtle)",
                overflow: "hidden"
              }}
            >
              {/* Order Header & Action Controls */}
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "12px" }}>
                <div style={{ display: "flex", flexDirection: "column", gap: "4px", minWidth: 0, flex: "1 1 200px" }}>
                  <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: "8px" }}>
                    <h3 style={{ fontSize: "15px", fontWeight: 800, color: "var(--text-primary)", margin: 0, wordBreak: "break-word" }}>
                      {order.orderNumber}
                    </h3>
                    <Badge variant={isRunning ? "emerald" : isCompleted ? "slate" : "amber"}>
                      {order.status}
                    </Badge>
                  </div>
                  <span style={{ fontSize: "12px", color: "var(--text-secondary)", wordBreak: "break-word" }}>
                    SKU Code: <strong style={{ color: "var(--text-primary)" }}>{order.productCode || order.sku?.skuCode}</strong> • {order.productName || order.sku?.name}
                  </span>
                </div>

                {/* Compact Action Buttons */}
                <div style={{ display: "flex", flexWrap: "wrap", gap: "6px", alignItems: "center" }}>
                  {isPlanned && (
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={isBusy}
                      onClick={() => handleUpdateStatus(order.id, "Released")}
                      style={{ padding: "5px 12px", fontSize: "11px", height: "30px", fontWeight: 700 }}
                    >
                      Release
                    </Button>
                  )}
                  {!isRunning && !isCompleted && (
                    <Button
                      variant="success"
                      size="sm"
                      icon={Play}
                      disabled={isBusy}
                      onClick={() => handleUpdateStatus(order.id, "Running")}
                      style={{ padding: "5px 12px", fontSize: "11px", height: "30px", fontWeight: 700 }}
                    >
                      {isPaused ? "Resume Run" : "Start Run"}
                    </Button>
                  )}
                  {isRunning && (
                    <Button
                      variant="secondary"
                      size="sm"
                      icon={Pause}
                      disabled={isBusy}
                      onClick={() => handleUpdateStatus(order.id, "Paused")}
                      style={{ padding: "5px 12px", fontSize: "11px", height: "30px", fontWeight: 700 }}
                    >
                      Pause Run
                    </Button>
                  )}
                  {!isCompleted && !isPlanned && (
                    <Button
                      variant="primary"
                      size="sm"
                      icon={CheckSquare}
                      disabled={isBusy}
                      onClick={() => handleUpdateStatus(order.id, "Completed")}
                      style={{ padding: "5px 12px", fontSize: "11px", height: "30px", fontWeight: 700 }}
                    >
                      Mark Completed
                    </Button>
                  )}
                </div>
              </div>

              {/* Station Parameters & Volume Grid */}
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 130px), 1fr))",
                  gap: "12px",
                  padding: "12px 14px",
                  borderRadius: "8px",
                  backgroundColor: "var(--bg-card-subtle)",
                  border: "1px solid var(--border-subtle)",
                  fontSize: "12px",
                  overflow: "hidden"
                }}
              >
                <div>
                  <span style={{ color: "var(--text-muted)", display: "block", fontSize: "11px" }}>Line / Station:</span>
                  <span style={{ fontWeight: 700, color: "var(--text-primary)", wordBreak: "break-word" }}>{lineName}</span>
                </div>
                <div>
                  <span style={{ color: "var(--text-muted)", display: "block", fontSize: "11px" }}>Produced Volume:</span>
                  <span style={{ fontWeight: 800, color: "var(--text-primary)", fontFamily: "var(--font-mono)", wordBreak: "break-word" }}>
                    {prodQty.toLocaleString()} / {targetQty.toLocaleString()} {prodUnit}
                  </span>
                </div>
                <div>
                  <span style={{ color: "var(--text-muted)", display: "block", fontSize: "11px" }}>Target Speed:</span>
                  <span style={{ fontWeight: 800, color: "#0284C7", fontFamily: "var(--font-mono)", wordBreak: "break-word" }}>{order.targetSpeedBPM ?? 0} BPM</span>
                </div>
                <div>
                  <span style={{ color: "var(--text-muted)", display: "block", fontSize: "11px" }}>Shift Lead:</span>
                  <span style={{ fontWeight: 700, color: "var(--text-primary)", wordBreak: "break-word" }}>{order.leadOperator || "—"}</span>
                </div>
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
