import React, { useState, useEffect } from "react";
import { Clock, RefreshCw, ArrowRightLeft, ArrowRight, ShieldCheck, AlertCircle, Plus, X } from "lucide-react";
import { Card } from "../../../components/common/Card";
import { Badge } from "../../../components/common/Badge";
import { Button } from "../../../components/common/Button";
import { useApp } from "../../../context/AppContext";
import warehouseService from "../../../services/warehouseService";

export function MaterialMovements() {
  const { addToast } = useApp();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [movements, setMovements] = useState([]);
  
  // Quick Transfer Modal States
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [transferring, setTransferring] = useState(false);
  const [locationsData, setLocationsData] = useState({ locations: [], warehouses: [] });
  const [transferForm, setTransferForm] = useState({
    lotNumber: "",
    sourceLocation: "",
    destinationBin: "",
    quantity: "",
    notes: ""
  });

  const fetchMovements = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await warehouseService.getOpsMovements();
      const data = res?.data || res;
      if (Array.isArray(data?.movements)) {
        setMovements(data.movements);
      } else if (Array.isArray(data)) {
        setMovements(data);
      } else {
        setMovements([]);
      }
    } catch (err) {
      console.error("Backend movements fetch error:", err);
      setError(err.response?.data?.message || err.message || "Failed to load material movements");
      setMovements([]);
    } finally {
      setLoading(false);
    }
  };

  const fetchLocations = async () => {
    try {
      const res = await warehouseService.getLocationsList();
      const data = res?.data || res;
      if (data && Array.isArray(data.locations)) {
        setLocationsData(data);
      }
    } catch (err) {
      console.warn("Could not load locations for transfer modal:", err);
    }
  };

  useEffect(() => {
    fetchMovements();
    fetchLocations();
  }, []);

  const handleExecuteTransfer = async (e) => {
    e.preventDefault();
    if (!transferForm.lotNumber || !transferForm.destinationBin) {
      addToast("Please select a lot and destination bin location.", "warning");
      return;
    }

    setTransferring(true);
    try {
      const res = await warehouseService.createLocationTransfer({
        lotNumber: transferForm.lotNumber,
        sourceLocation: transferForm.sourceLocation,
        targetLocation: transferForm.destinationBin,
        quantity: transferForm.quantity || undefined,
        notes: transferForm.notes || undefined,
        operator: "Warehouse Operator"
      });

      const data = res?.data || res;
      addToast(data?.message || `Lot ${transferForm.lotNumber} transferred successfully!`, "success");
      setIsModalOpen(false);
      setTransferForm({
        lotNumber: "",
        sourceLocation: "",
        destinationBin: "",
        quantity: "",
        notes: ""
      });
      fetchMovements();
      fetchLocations();
    } catch (err) {
      console.error("Transfer execution failed:", err);
      const msg = err.response?.data?.message || err.message || "Transfer failed. Please check inputs.";
      addToast(msg, "error");
    } finally {
      setTransferring(false);
    }
  };

  // Collect available lots from active locations
  const activeLots = React.useMemo(() => {
    const list = [];
    locationsData.locations.forEach((loc) => {
      if (Array.isArray(loc.lots)) {
        loc.lots.forEach((lot) => {
          list.push({
            lotNumber: lot.lotNumber,
            skuName: lot.skuName || lot.skuCode || "Product",
            currentQuantity: lot.currentQuantity,
            uom: lot.uom,
            currentBin: loc.binCode,
            zone: loc.zone,
            warehouse: loc.warehouse
          });
        });
      }
    });
    return list;
  }, [locationsData]);

  const getTypeBadge = (type) => {
    switch (type) {
      case "TRANSFER":
        return <Badge variant="blue">TRANSFER</Badge>;
      case "RECEIPT":
        return <Badge variant="emerald">RECEIPT</Badge>;
      case "SHIPMENT":
        return <Badge variant="amber">DISPATCH</Badge>;
      case "ADJUSTMENT":
        return <Badge variant="purple">ADJUSTMENT</Badge>;
      default:
        return <Badge variant="slate">{type || "MOVEMENT"}</Badge>;
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px", maxWidth: "1200px", margin: "0 auto", width: "100%" }}>
      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px" }}>
        <div>
          <h1 style={{ fontSize: "24px", fontWeight: 800, color: "var(--text-primary)", letterSpacing: "-0.01em", margin: 0 }}>
            Material Movements & Audit Ledger
          </h1>
        </div>

        <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
          <Button
            variant="primary"
            icon={Plus}
            onClick={() => {
              fetchLocations();
              setIsModalOpen(true);
            }}
            style={{ fontSize: "13px", padding: "8px 14px" }}
          >
            New Inventory Transfer
          </Button>

          <button
            onClick={fetchMovements}
            disabled={loading}
            style={{
              display: "flex",
              alignItems: "center",
              gap: "6px",
              padding: "8px 14px",
              background: "rgba(200, 149, 71, 0.12)",
              border: "1px solid rgba(200, 149, 71, 0.25)",
              borderRadius: "8px",
              color: "#C89547",
              fontWeight: 600,
              fontSize: "13px",
              cursor: "pointer"
            }}
          >
            <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
            {loading ? "Syncing..." : "Sync Movements"}
          </button>
        </div>
      </div>

      {/* Movements List */}
      <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
        {loading ? (
          <Card style={{ padding: "40px", textAlign: "center", color: "var(--text-secondary)" }}>
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "10px" }}>
              <div className="spinner" style={{ width: "26px", height: "26px", border: "2px solid #E8DDCF", borderTopColor: "#C89547", borderRadius: "50%", animation: "spin 0.8s linear infinite" }} />
              <div style={{ fontWeight: 600, color: "var(--text-primary)", fontSize: "14px" }}>
                Loading material movements ledger...
              </div>
            </div>
          </Card>
        ) : error ? (
          <Card style={{ padding: "30px", textAlign: "center" }}>
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "8px" }}>
              <AlertCircle size={32} color="#EF4444" />
              <div style={{ fontWeight: 700, color: "#EF4444", fontSize: "14px" }}>
                {error}
              </div>
              <Button variant="secondary" onClick={fetchMovements} style={{ marginTop: "6px", fontSize: "12px" }}>
                Retry Sync
              </Button>
            </div>
          </Card>
        ) : movements.length === 0 ? (
          <Card style={{ padding: "50px 20px", textAlign: "center", color: "var(--text-secondary)" }}>
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "8px" }}>
              <ArrowRightLeft size={36} color="var(--text-muted)" style={{ opacity: 0.5 }} />
              <div style={{ fontWeight: 700, color: "var(--text-primary)", fontSize: "15px" }}>
                No Material Movements Recorded
              </div>
              <div style={{ fontSize: "13px", color: "var(--text-muted)" }}>
                Execute a storage location transfer or inbound put-away to log movement transactions.
              </div>
            </div>
          </Card>
        ) : (
          movements.map((m, idx) => (
            <Card 
              key={m.id || idx} 
              style={{ 
                display: "flex", 
                justifyContent: "space-between", 
                alignItems: "center",
                flexWrap: "wrap",
                gap: "16px",
                padding: "18px 20px",
                borderRadius: "12px",
                borderLeft: m.type === "TRANSFER" ? "4px solid #0284C7" : m.type === "RECEIPT" ? "4px solid #10B981" : "4px solid #F59E0B"
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "16px", flex: "1 1 320px" }}>
                <div style={{ padding: "10px", backgroundColor: "rgba(200, 149, 71, 0.1)", borderRadius: "10px", flexShrink: 0, height: "fit-content" }}>
                  <Clock size={20} color="#C89547" />
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                    {getTypeBadge(m.type)}
                    <span style={{ fontSize: "13px", fontWeight: 750, color: "var(--text-primary)", fontFamily: "var(--font-mono)" }}>
                      {m.lot}
                    </span>
                    {m.sku && (
                      <span style={{ fontSize: "12px", color: "var(--text-secondary)", fontWeight: 500 }}>
                        • {m.sku}
                      </span>
                    )}
                  </div>
                  <div style={{ fontSize: "13.5px", color: "var(--text-secondary)", display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }}>
                    <span>Quantity: <strong style={{ color: "var(--text-primary)" }}>{m.qty}</strong></span>
                    <span>•</span>
                    <span>From: <strong style={{ color: "#8C5B23" }}>{m.from}</strong></span>
                    <ArrowRight size={13} color="var(--text-muted)" />
                    <span>To: <strong style={{ color: "#0284C7" }}>{m.to}</strong></span>
                  </div>
                </div>
              </div>
              <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: "2px" }}>
                <span style={{ fontSize: "12px", color: "var(--text-muted)", fontWeight: 600 }}>
                  {m.date}
                </span>
                {m.notes && (
                  <span style={{ fontSize: "11px", color: "var(--text-muted)", maxWidth: "240px", textOverflow: "ellipsis", overflow: "hidden", whiteSpace: "nowrap" }} title={m.notes}>
                    {m.notes}
                  </span>
                )}
              </div>
            </Card>
          ))
        )}
      </div>

      {/* NEW TRANSFER MODAL */}
      {isModalOpen && (
        <div className="modal-backdrop" onClick={() => setIsModalOpen(false)}>
          <div
            className="modal-content"
            style={{
              maxWidth: "500px",
              width: "100%",
              maxHeight: "90vh",
              display: "flex",
              flexDirection: "column",
              margin: "16px",
              borderRadius: "14px",
              overflow: "hidden"
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 20px", borderBottom: "1px solid var(--border-subtle)", backgroundColor: "var(--bg-card-subtle)" , flexWrap: "wrap", gap: "10px" }}>
              <div>
                <h2 style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
                  Execute Inventory Transfer
                </h2>
                <span style={{ fontSize: "11px", color: "var(--text-muted)" }}>
                  Relocate material lot to a destination storage bin in PostgreSQL
                </span>
              </div>
              <button onClick={() => setIsModalOpen(false)} style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer" }}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleExecuteTransfer} style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "14px", overflowY: "auto" }}>
              <div>
                <label className="form-label">Select Active Inventory Lot *</label>
                <select
                  className="form-select"
                  required
                  value={transferForm.lotNumber}
                  onChange={(e) => {
                    const selected = activeLots.find(l => l.lotNumber === e.target.value);
                    setTransferForm({
                      ...transferForm,
                      lotNumber: e.target.value,
                      sourceLocation: selected?.currentBin || "",
                      quantity: selected?.currentQuantity || ""
                    });
                  }}
                  style={{ backgroundColor: "#FFFFFF" }}
                >
                  <option value="">-- Choose Lot to Transfer --</option>
                  {activeLots.map((lot, idx) => (
                    <option key={idx} value={lot.lotNumber}>
                      {lot.lotNumber} ({lot.skuName} • {lot.currentQuantity} {lot.uom} in {lot.currentBin})
                    </option>
                  ))}
                </select>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
                <div>
                  <label className="form-label">Current Location (Source)</label>
                  <input
                    type="text"
                    readOnly
                    className="form-input"
                    value={transferForm.sourceLocation || "Auto-detected"}
                    style={{ backgroundColor: "#F3F4F6", color: "var(--text-muted)" }}
                  />
                </div>

                <div>
                  <label className="form-label">Destination Bin *</label>
                  <select
                    className="form-select"
                    required
                    value={transferForm.destinationBin}
                    onChange={(e) => setTransferForm({ ...transferForm, destinationBin: e.target.value })}
                    style={{ backgroundColor: "#FFFFFF" }}
                  >
                    <option value="">-- Choose Destination --</option>
                    {locationsData.locations
                      .filter(loc => loc.binCode !== transferForm.sourceLocation)
                      .map((loc) => (
                        <option key={loc.id} value={loc.binCode}>
                          {loc.binCode} ({loc.zone || "Storage"})
                        </option>
                      ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="form-label">Transfer Quantity (Defaults to Full Lot)</label>
                <input
                  type="number"
                  min="0.0001"
                  step="any"
                  className="form-input"
                  placeholder="Optional: Enter quantity"
                  value={transferForm.quantity}
                  onChange={(e) => setTransferForm({ ...transferForm, quantity: e.target.value })}
                  style={{ backgroundColor: "#FFFFFF" }}
                />
              </div>

              <div>
                <label className="form-label">Notes / Reason (Optional)</label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="e.g. Relocated for cold storage staging"
                  value={transferForm.notes}
                  onChange={(e) => setTransferForm({ ...transferForm, notes: e.target.value })}
                  style={{ backgroundColor: "#FFFFFF" }}
                />
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "8px" }}>
                <Button variant="secondary" type="button" onClick={() => setIsModalOpen(false)}>
                  Cancel
                </Button>
                <Button variant="primary" type="submit" icon={ArrowRightLeft} disabled={transferring}>
                  {transferring ? "Authorizing Transfer..." : "Confirm & Execute Transfer"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
export default MaterialMovements;
