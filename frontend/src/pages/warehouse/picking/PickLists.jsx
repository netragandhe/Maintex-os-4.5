import React, { useState, useEffect } from "react";
import { FileText, ArrowRight, RefreshCw, Sparkles, AlertTriangle, CheckCircle2, Calendar, MapPin, Box, Layers, BookmarkCheck, ShieldCheck } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Card } from "../../../components/common/Card";
import { Badge } from "../../../components/common/Badge";
import { useApp } from "../../../context/AppContext";
import warehouseService from "../../../services/warehouseService";

export function PickLists() {
  const { addToast } = useApp();
  const navigate = useNavigate();

  const [pickLists, setPickLists] = useState([]);
  const [activeAllocations, setActiveAllocations] = useState([]);
  const [loading, setLoading] = useState(false);

  // FEFO Picking & Lot Allocation State
  const [fefoSku, setFefoSku] = useState("SKU-BEEF-RIBEYE-001");
  const [fefoQty, setFefoQty] = useState(100);
  const [outboundRef, setOutboundRef] = useState(`SO-${Date.now().toString().slice(-4)}`);
  const [outboundType, setOutboundType] = useState("SHIPMENT_ORDER");
  const [fefoResult, setFefoResult] = useState(null);
  const [fefoLoading, setFefoLoading] = useState(false);
  const [allocating, setAllocating] = useState(false);

  // Available finished goods list for quick selection
  const [availableSkus, setAvailableSkus] = useState([]);

  const fetchPickLists = async () => {
    try {
      setLoading(true);
      const res = await warehouseService.getPickingLists();
      const data = res.data?.data || res.data;
      if (data?.pickLists && Array.isArray(data.pickLists)) {
        setPickLists(data.pickLists);
      } else if (Array.isArray(data)) {
        setPickLists(data);
      }
    } catch (err) {
      console.warn("Could not load picking lists from API:", err.message);
    } finally {
      setLoading(false);
    }
  };

  const fetchActiveAllocations = async () => {
    try {
      const res = await warehouseService.getActiveAllocations();
      const payload = res.data?.data || res.data || [];
      const list = Array.isArray(payload) ? payload : (Array.isArray(payload?.allocations) ? payload.allocations : []);
      setActiveAllocations(list);
    } catch (err) {
      console.warn("Could not load active allocations:", err.message);
    }
  };

  const loadSkus = async () => {
    try {
      const res = await warehouseService.getFinishedGoods();
      const raw = res.data?.data || res.data || {};
      const data = Array.isArray(raw) ? raw : (Array.isArray(raw?.finishedGoods) ? raw.finishedGoods : []);
      if (data.length > 0) {
        const uniqueSkus = Array.from(new Set(data.map(d => d.sku || d.skuCode).filter(Boolean)));
        setAvailableSkus(uniqueSkus);
        if (uniqueSkus.length > 0 && !uniqueSkus.includes(fefoSku)) {
          setFefoSku(uniqueSkus[0]);
        }
      }
    } catch (err) {
      console.warn("Could not load FG SKUs for picker:", err.message);
    }
  };

  useEffect(() => {
    fetchPickLists();
    fetchActiveAllocations();
    loadSkus();
  }, []);

  const handleCalculateFefo = async (e) => {
    if (e) e.preventDefault();
    if (!fefoQty || Number(fefoQty) <= 0) {
      addToast("Please enter a valid requested quantity greater than 0", "warning");
      return;
    }

    try {
      setFefoLoading(true);
      const res = await warehouseService.calculateFefoPicking({
        skuCode: fefoSku,
        requestedQuantity: Number(fefoQty)
      });
      const data = res.data?.data || res.data;
      setFefoResult(data);
      if (data?.isFullyAllocated) {
        addToast(`FEFO Plan generated: ${data.allocatedQuantity} units fully allocated across ${data.allocationsCount} lots.`, "success");
      } else {
        addToast(`Shortage Alert: Only ${data.allocatedQuantity} of ${data.requestedQuantity} units available.`, "warning");
      }
    } catch (err) {
      console.error("FEFO Calculation error:", err);
      addToast(err.response?.data?.message || err.message || "Could not calculate FEFO picking", "error");
    } finally {
      setFefoLoading(false);
    }
  };

  const handleCommitAllocation = async () => {
    if (!fefoQty || Number(fefoQty) <= 0) {
      addToast("Please enter a valid requested quantity greater than 0", "warning");
      return;
    }
    if (!outboundRef.trim()) {
      addToast("Please enter an outbound order / shipment reference number", "warning");
      return;
    }

    try {
      setAllocating(true);
      const res = await warehouseService.allocateLots({
        skuCode: fefoSku,
        requestedQuantity: Number(fefoQty),
        outboundReference: outboundRef.trim(),
        outboundType: outboundType
      });
      const data = res.data?.data || res.data;
      addToast(`Allocation Committed: Reserved ${data.allocatedQuantity} units across ${data.allocationsCount} lots for ${outboundRef}.`, "success");
      setFefoResult(data);
      // Refresh data
      fetchActiveAllocations();
      fetchPickLists();
      // Generate new reference for next allocation
      setOutboundRef(`SO-${Date.now().toString().slice(-4)}`);
    } catch (err) {
      console.error("Commit allocation error:", err);
      addToast(err.response?.data?.message || err.message || "Could not commit lot allocation", "error");
    } finally {
      setAllocating(false);
    }
  };

  const handleStartPicking = async (id, currentStatus) => {
    try {
      await warehouseService.startPickingList(id);
      addToast(`Pick list ${id} started.`, "success");
      setPickLists(prev =>
        prev.map(item => item.id === id ? { ...item, status: "IN_PROGRESS" } : item)
      );
      navigate("/warehouse/picking/execution");
    } catch (err) {
      console.warn("startPickingList error:", err);
      addToast(err?.response?.data?.message || err?.message || `Failed to start pick list ${id}.`, "error");
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "24px", maxWidth: "100%", fontFamily: "system-ui, -apple-system, sans-serif" }}>
      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px" }}>
        <div>
          <h1 style={{ fontSize: "24px", fontWeight: 800, color: "var(--text-primary, #1e293b)", letterSpacing: "-0.01em", margin: 0 }}>
            WMS FEFO Picking & Lot Allocation
          </h1>
        </div>
        <button
          onClick={() => { fetchPickLists(); fetchActiveAllocations(); loadSkus(); }}
          style={{
            display: "flex",
            alignItems: "center",
            gap: "6px",
            padding: "8px 14px",
            backgroundColor: "var(--bg-secondary, #f8fafc)",
            border: "1px solid var(--border-color, #e2e8f0)",
            borderRadius: "8px",
            fontSize: "13px",
            fontWeight: 600,
            color: "var(--text-secondary, #475569)",
            cursor: "pointer"
          }}
        >
          <RefreshCw size={14} className={loading ? "animate-spin" : ""} /> Refresh
        </button>
      </div>

      {/* FEFO Interactive Calculation & Lot Allocation Card */}
      <Card style={{ padding: "24px", backgroundColor: "#ffffff", border: "1px solid #e2e8f0", borderRadius: "12px", boxShadow: "0 1px 3px rgba(0,0,0,0.05)" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "16px" }}>
          <div style={{ padding: "8px", backgroundColor: "rgba(168, 85, 247, 0.1)", borderRadius: "8px" }}>
            <Sparkles size={20} color="#9333ea" />
          </div>
          <div>
            <h2 style={{ fontSize: "16px", fontWeight: 700, margin: 0, color: "#0f172a" }}>
              FEFO Lot Picking Engine & Outbound Lot Reservation
            </h2>
            <span style={{ fontSize: "12px", color: "#64748b" }}>
              Evaluates released Finished Goods lots ordered by earliest expiry date and commits atomic reservations
            </span>
          </div>
        </div>

        <form onSubmit={handleCalculateFefo} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 200px), 1fr))", gap: "16px", alignItems: "flex-end" }}>
          <div>
            <label style={{ display: "block", fontSize: "12px", fontWeight: 600, color: "#475569", marginBottom: "6px" }}>
              Finished Good SKU
            </label>
            {availableSkus.length > 0 ? (
              <select
                value={fefoSku}
                onChange={(e) => setFefoSku(e.target.value)}
                style={{
                  width: "100%",
                  padding: "9px 12px",
                  borderRadius: "8px",
                  border: "1px solid #cbd5e1",
                  fontSize: "13px",
                  color: "#0f172a",
                  backgroundColor: "#ffffff"
                }}
              >
                {availableSkus.map(s => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            ) : (
              <input
                type="text"
                value={fefoSku}
                onChange={(e) => setFefoSku(e.target.value)}
                placeholder="e.g. SKU-BEEF-RIBEYE-001"
                style={{
                  width: "100%",
                  padding: "9px 12px",
                  borderRadius: "8px",
                  border: "1px solid #cbd5e1",
                  fontSize: "13px",
                  color: "#0f172a"
                }}
              />
            )}
          </div>

          <div>
            <label style={{ display: "block", fontSize: "12px", fontWeight: 600, color: "#475569", marginBottom: "6px" }}>
              Required Quantity
            </label>
            <input
              type="number"
              min="1"
              value={fefoQty}
              onChange={(e) => setFefoQty(e.target.value)}
              style={{
                width: "100%",
                padding: "9px 12px",
                borderRadius: "8px",
                border: "1px solid #cbd5e1",
                fontSize: "13px",
                color: "#0f172a"
              }}
            />
          </div>

          <div>
            <label style={{ display: "block", fontSize: "12px", fontWeight: 600, color: "#475569", marginBottom: "6px" }}>
              Outbound Reference (SO / Order #)
            </label>
            <input
              type="text"
              value={outboundRef}
              onChange={(e) => setOutboundRef(e.target.value)}
              placeholder="e.g. SO-2026-8801"
              style={{
                width: "100%",
                padding: "9px 12px",
                borderRadius: "8px",
                border: "1px solid #cbd5e1",
                fontSize: "13px",
                color: "#0f172a"
              }}
            />
          </div>

          <div style={{ display: "flex", gap: "8px" }}>
            <button
              type="submit"
              disabled={fefoLoading}
              style={{
                flex: 1,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: "6px",
                padding: "10px 14px",
                backgroundColor: "#7c3aed",
                color: "#ffffff",
                border: "none",
                borderRadius: "8px",
                fontSize: "13px",
                fontWeight: 700,
                cursor: fefoLoading ? "not-allowed" : "pointer"
              }}
            >
              <Sparkles size={15} />
              {fefoLoading ? "Calculating..." : "Preview FEFO"}
            </button>

            <button
              type="button"
              onClick={handleCommitAllocation}
              disabled={allocating}
              style={{
                flex: 1,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: "6px",
                padding: "10px 14px",
                backgroundColor: "#059669",
                color: "#ffffff",
                border: "none",
                borderRadius: "8px",
                fontSize: "13px",
                fontWeight: 700,
                cursor: allocating ? "not-allowed" : "pointer"
              }}
            >
              <BookmarkCheck size={15} />
              {allocating ? "Allocating..." : "Allocate Lots"}
            </button>
          </div>
        </form>

        {/* FEFO Pick Plan Recommendation Result */}
        {fefoResult && (
          <div style={{ marginTop: "24px", paddingTop: "20px", borderTop: "1px solid #f1f5f9" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px", marginBottom: "16px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                {fefoResult.isFullyAllocated ? (
                  <Badge variant="emerald" style={{ display: "flex", alignItems: "center", gap: "4px" }}>
                    <CheckCircle2 size={13} /> {fefoResult.allocationId ? "ALLOCATION COMMITTED & RESERVED" : "FULLY ALLOCATED (FEFO OPTIMAL)"}
                  </Badge>
                ) : (
                  <Badge variant="amber" style={{ display: "flex", alignItems: "center", gap: "4px" }}>
                    <AlertTriangle size={13} /> INSUFFICIENT INVENTORY (SHORTAGE: {fefoResult.shortageQuantity})
                  </Badge>
                )}
                <span style={{ fontSize: "13px", color: "#64748b" }}>
                  SKU: <strong style={{ color: "#0f172a" }}>{fefoResult.skuCode}</strong> ({fefoResult.skuName})
                </span>
              </div>
              <div style={{ display: "flex", gap: "16px", fontSize: "13px" }}>
                <span>Requested: <strong>{fefoResult.requestedQuantity}</strong></span>
                <span>Allocated: <strong style={{ color: "#16a34a" }}>{fefoResult.allocatedQuantity}</strong></span>
                <span>Shortfall: <strong style={{ color: fefoResult.shortageQuantity > 0 ? "#dc2626" : "#64748b" }}>{fefoResult.shortageQuantity}</strong></span>
              </div>
            </div>

            {fefoResult.allocations && fefoResult.allocations.length > 0 ? (
              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "13px", textAlign: "left" }}>
                  <thead>
                    <tr style={{ backgroundColor: "#f8fafc", color: "#475569", borderBottom: "2px solid #e2e8f0" }}>
                      <th style={{ padding: "10px 14px", fontWeight: 700 }}>Priority / Seq</th>
                      <th style={{ padding: "10px 14px", fontWeight: 700 }}>FG Lot Number</th>
                      <th style={{ padding: "10px 14px", fontWeight: 700 }}>Expiry Date (FEFO)</th>
                      <th style={{ padding: "10px 14px", fontWeight: 700 }}>Mfg Date</th>
                      <th style={{ padding: "10px 14px", fontWeight: 700 }}>Location (Bin)</th>
                      <th style={{ padding: "10px 14px", fontWeight: 700 }}>Available Stock</th>
                      <th style={{ padding: "10px 14px", fontWeight: 700 }}>Allocated / Reserved</th>
                      <th style={{ padding: "10px 14px", fontWeight: 700 }}>Lot Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {fefoResult.allocations.map((alloc, idx) => (
                      <tr key={alloc.lotId || idx} style={{ borderBottom: "1px solid #f1f5f9", backgroundColor: idx % 2 === 0 ? "#ffffff" : "#fafafa" }}>
                        <td style={{ padding: "10px 14px", fontWeight: 700, color: "#7c3aed" }}>
                          #{idx + 1} Earliest
                        </td>
                        <td style={{ padding: "10px 14px", fontWeight: 600, color: "#0f172a" }}>
                          {alloc.lotNumber}
                        </td>
                        <td style={{ padding: "10px 14px", color: "#b91c1c", fontWeight: 600 }}>
                          <span style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
                            <Calendar size={13} />
                            {alloc.expiryDate || "N/A"}
                          </span>
                        </td>
                        <td style={{ padding: "10px 14px", color: "#64748b" }}>
                          {alloc.mfgDate || "N/A"}
                        </td>
                        <td style={{ padding: "10px 14px", color: "#0284c7", fontWeight: 500 }}>
                          <span style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
                            <MapPin size={13} />
                            {alloc.warehouseCode || "WH-MAIN"} • {alloc.binCode || "A-01-01"}
                          </span>
                        </td>
                        <td style={{ padding: "10px 14px", color: "#475569" }}>
                          {alloc.availableQuantity} {alloc.uom}
                        </td>
                        <td style={{ padding: "10px 14px", fontWeight: 700, color: "#16a34a", backgroundColor: "rgba(22, 163, 74, 0.05)" }}>
                          {alloc.allocatedQuantity} {alloc.uom}
                        </td>
                        <td style={{ padding: "10px 14px" }}>
                          <Badge variant="emerald">{alloc.status}</Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div style={{ padding: "20px", textAlign: "center", backgroundColor: "#fffbeb", borderRadius: "8px", border: "1px solid #fef3c7" }}>
                <p style={{ margin: 0, color: "#b45309", fontSize: "14px", fontWeight: 600 }}>
                  No eligible released Finished Goods lots found for SKU {fefoResult.skuCode}.
                </p>
                <p style={{ margin: "4px 0 0 0", color: "#92400e", fontSize: "12px" }}>
                  Eligible inventory must have status = RELEASED, lot_type = FINISHED_GOOD, and available quantity &gt; 0.
                </p>
              </div>
            )}
          </div>
        )}
      </Card>

      {/* Active Lot Allocations Ledger */}
      <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
        {activeAllocations.length === 0 ? (
          <Card style={{ padding: "24px", textAlign: "center", color: "#64748b" }}>
            No active lot allocations recorded yet. Allocate Finished Goods lots above to generate reservations.
          </Card>
        ) : (
          <Card style={{ padding: "0px", overflow: "hidden", border: "1px solid #e2e8f0", borderRadius: "12px" }}>
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "13px", textAlign: "left" }}>
                <thead>
                  <tr style={{ backgroundColor: "#f8fafc", color: "#475569", borderBottom: "2px solid #e2e8f0" }}>
                    <th style={{ padding: "12px 16px", fontWeight: 700 }}>Outbound Ref</th>
                    <th style={{ padding: "12px 16px", fontWeight: 700 }}>Lot Number</th>
                    <th style={{ padding: "12px 16px", fontWeight: 700 }}>SKU</th>
                    <th style={{ padding: "12px 16px", fontWeight: 700 }}>Reserved Qty</th>
                    <th style={{ padding: "12px 16px", fontWeight: 700 }}>Location</th>
                    <th style={{ padding: "12px 16px", fontWeight: 700 }}>Expiry Date</th>
                    <th style={{ padding: "12px 16px", fontWeight: 700 }}>Reserved At</th>
                    <th style={{ padding: "12px 16px", fontWeight: 700 }}>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {activeAllocations.map((item, idx) => (
                    <tr key={item.id || idx} style={{ borderBottom: "1px solid #f1f5f9", backgroundColor: idx % 2 === 0 ? "#ffffff" : "#fafafa" }}>
                      <td style={{ padding: "12px 16px", fontWeight: 700, color: "#0284c7" }}>
                        {item.outboundReference || item.outboundRef || "N/A"}
                      </td>
                      <td style={{ padding: "12px 16px", fontWeight: 600, color: "#0f172a" }}>
                        {item.lotNumber}
                      </td>
                      <td style={{ padding: "12px 16px", color: "#475569" }}>
                        {item.skuCode}
                      </td>
                      <td style={{ padding: "12px 16px", fontWeight: 700, color: "#16a34a" }}>
                        {item.allocatedQuantity ?? item.quantity ?? 0} {item.uom}
                      </td>
                      <td style={{ padding: "12px 16px", color: "#64748b" }}>
                        {item.binCode || "Staging / Unbinned"}
                      </td>
                      <td style={{ padding: "12px 16px", color: "#b91c1c", fontWeight: 600 }}>
                        {item.expiryDate || "N/A"}
                      </td>
                      <td style={{ padding: "12px 16px", color: "#64748b", fontSize: "12px" }}>
                        {(item.createdAt || item.allocatedAt) ? new Date(item.createdAt || item.allocatedAt).toLocaleString() : "N/A"}
                      </td>
                      <td style={{ padding: "12px 16px" }}>
                        <Badge variant="emerald">RESERVED</Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )}
      </div>

      {/* Active Warehouse Pick Lists Table */}
      <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
        <h2 style={{ fontSize: "18px", fontWeight: 700, color: "var(--text-primary, #1e293b)", margin: 0 }}>
          Active Orders & Demand Pick Lists ({pickLists.length})
        </h2>

        {pickLists.length === 0 && !loading && (
          <Card style={{ padding: "32px", textAlign: "center", color: "#64748b" }}>
            No active pick lists currently pending in warehouse.
          </Card>
        )}

        {pickLists.map((l) => {
          const isPending = l.status === "PENDING";
          const isInProgress = l.status === "IN_PROGRESS";
          return (
            <Card 
              key={l.id} 
              style={{ 
                display: "flex", 
                justifyContent: "space-between", 
                alignItems: "center",
                flexWrap: "wrap",
                gap: "16px",
                padding: "20px"
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "16px", flex: 1, minWidth: "250px" }}>
                <div style={{ padding: "10px", backgroundColor: "rgba(200, 149, 71, 0.1)", borderRadius: "10px", flexShrink: 0, height: "fit-content" }}>
                  <FileText size={24} color="#C89547" />
                </div>
                <span style={{ fontSize: "16px", color: "var(--text-primary)", fontWeight: 500, lineHeight: 1.5 }}>
                  Pick List: <strong>{l.id}</strong> <span style={{ margin: "0 4px" }}>•</span> Order: {l.order} {l.customer ? `(${l.customer})` : ""} <br/>
                  <span style={{ fontSize: "13px", color: "var(--text-secondary)" }}>
                    Allocated FEFO Lot: <strong style={{ color: "#7c3aed" }}>{l.lot || "N/A"}</strong> <span style={{ margin: "0 4px" }}>•</span> Expiry: <strong style={{ color: "#b91c1c" }}>{l.expiryDate || "N/A"}</strong> <span style={{ margin: "0 4px" }}>•</span> Location: <strong>{l.bin || "A-01-01"}</strong> <span style={{ margin: "0 4px" }}>•</span> Qty: {l.quantity}
                  </span>
                </span>
              </div>
              
              <div style={{ display: "flex", gap: "12px", alignItems: "center" }}>
                <Badge variant={isPending ? "slate" : isInProgress ? "cyan" : "emerald"}>
                  {l.status.toUpperCase()}
                </Badge>
                
                {(isPending || isInProgress) && (
                  <button 
                    onClick={() => handleStartPicking(l.id, l.status)}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "6px",
                      padding: "8px 16px",
                      backgroundColor: "#C89547",
                      color: "#1A0F02",
                      border: "none",
                      borderRadius: "8px",
                      fontSize: "14px",
                      fontWeight: 700,
                      cursor: "pointer"
                    }}
                  >
                    {isPending ? "Start Picking" : "Continue"} <ArrowRight size={16} />
                  </button>
                )}
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}


