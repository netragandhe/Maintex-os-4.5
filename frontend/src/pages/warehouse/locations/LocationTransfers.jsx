import React, { useState, useEffect } from "react";
import { Shuffle, RefreshCw, ArrowRightLeft, MapPin, CheckCircle2, Clock, AlertCircle } from "lucide-react";
import { Card } from "../../../components/common/Card";
import { Button } from "../../../components/common/Button";
import { Badge } from "../../../components/common/Badge";
import { useApp } from "../../../context/AppContext";
import { useInventory } from "../../../context/InventoryContext";
import warehouseService from "../../../services/warehouseService";

export function LocationTransfers() {
  const { addToast } = useApp();
  const { transferLotLocation } = useInventory();

  const [lot, setLot] = useState("");
  const [fromLoc, setFromLoc] = useState("");
  const [toLoc, setToLoc] = useState("");
  const [quantity, setQuantity] = useState("");
  const [notes, setNotes] = useState("");
  const [loading, setLoading] = useState(false);
  const [recentTransfers, setRecentTransfers] = useState([]);
  const [locationsData, setLocationsData] = useState({ locations: [], warehouses: [] });

  const fetchTransfers = async () => {
    try {
      const res = await warehouseService.getLocationTransfers();
      const data = res?.data || res;
      if (Array.isArray(data?.transfers)) {
        setRecentTransfers(data.transfers);
      } else if (Array.isArray(data?.recentTransfers)) {
        setRecentTransfers(data.recentTransfers);
      }
    } catch (err) {
      console.warn("Backend location transfers fetch fallback:", err.message);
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
      console.warn("Could not load locations for transfer form:", err);
    }
  };

  useEffect(() => {
    fetchTransfers();
    fetchLocations();
  }, []);

  // Collect available lots from active locations
  const activeLots = React.useMemo(() => {
    const list = [];
    locationsData.locations.forEach((loc) => {
      if (Array.isArray(loc.lots)) {
        loc.lots.forEach((lotItem) => {
          list.push({
            lotNumber: lotItem.lotNumber,
            skuName: lotItem.skuName || lotItem.skuCode || "Product",
            currentQuantity: lotItem.currentQuantity,
            uom: lotItem.uom,
            currentBin: loc.binCode,
            zone: loc.zone,
            warehouse: loc.warehouse
          });
        });
      }
    });
    return list;
  }, [locationsData]);

  const handleTransfer = async (e) => {
    e.preventDefault();
    if (!lot || !toLoc) {
      addToast("Please select a target lot and destination bin.", "warning");
      return;
    }

    setLoading(true);
    try {
      const res = await warehouseService.createLocationTransfer({
        lotNumber: lot,
        sourceLocation: fromLoc,
        targetLocation: toLoc,
        quantity: quantity || undefined,
        notes: notes || undefined,
        operator: "Warehouse Operator"
      });
      const data = res?.data || res;
      addToast(data?.message || `Material lot ${lot} successfully transferred to ${toLoc}.`, "success");
      transferLotLocation(lot, toLoc);
      setLot("");
      setFromLoc("");
      setToLoc("");
      setQuantity("");
      setNotes("");
      fetchTransfers();
      fetchLocations();
    } catch (apiErr) {
      console.error("Location transfer API error:", apiErr);
      const msg = apiErr.response?.data?.message || apiErr.message || "Failed to execute location transfer.";
      addToast(msg, "error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px", maxWidth: "1200px", margin: "0 auto", width: "100%" }}>
      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px" }}>
        <div>
          <h1 style={{ fontSize: "22px", fontWeight: 800, color: "var(--text-primary)", letterSpacing: "-0.01em", margin: 0 }}>
            Storage Location Transfers
          </h1>
        </div>

        <button
          onClick={() => {
            fetchTransfers();
            fetchLocations();
          }}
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
          <RefreshCw size={14} /> Refresh Logs
        </button>
      </div>

      {/* Transfer Form Card */}
      <form onSubmit={handleTransfer}>
        <Card style={{ display: "flex", flexDirection: "column", gap: "16px", padding: "20px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <ArrowRightLeft size={18} color="#C89547" />
            <h3 style={{ fontSize: "15px", fontWeight: 750, color: "var(--text-primary)", margin: 0 }}>
              Initiate Storage Location Transfer
            </h3>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "14px" }}>
            <div>
              <label className="form-label">Select Active Inventory Lot *</label>
              <select
                className="form-select"
                required
                value={lot}
                onChange={(e) => {
                  const selected = activeLots.find(l => l.lotNumber === e.target.value);
                  setLot(e.target.value);
                  setFromLoc(selected?.currentBin || "");
                  setQuantity(selected?.currentQuantity || "");
                }}
                style={{ backgroundColor: "#FFFFFF" }}
              >
                <option value="">-- Choose Lot to Move --</option>
                {activeLots.map((lotItem, idx) => (
                  <option key={idx} value={lotItem.lotNumber}>
                    {lotItem.lotNumber} ({lotItem.skuName} • {lotItem.currentQuantity} {lotItem.uom} in {lotItem.currentBin})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="form-label">Current Location (Source)</label>
              <input
                type="text"
                readOnly
                value={fromLoc || "Auto-detected from database"}
                className="form-input"
                style={{ backgroundColor: "#F3F4F6", color: "var(--text-muted)" }}
              />
            </div>

            <div>
              <label className="form-label">Destination Bin *</label>
              <select
                className="form-select"
                required
                value={toLoc}
                onChange={(e) => setToLoc(e.target.value)}
                style={{ backgroundColor: "#FFFFFF" }}
              >
                <option value="">-- Choose Destination Bin --</option>
                {locationsData.locations
                  .filter(locItem => locItem.binCode !== fromLoc)
                  .map((locItem) => (
                    <option key={locItem.id} value={locItem.binCode}>
                      {locItem.binCode} ({locItem.zone || "Storage"})
                    </option>
                  ))}
              </select>
            </div>

            <div>
              <label className="form-label">Quantity</label>
              <input
                type="number"
                min="0.0001"
                step="any"
                className="form-input"
                placeholder="Defaults to full lot quantity"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                style={{ backgroundColor: "#FFFFFF" }}
              />
            </div>
          </div>

          <div style={{ display: "flex", justifyContent: "flex-end" }}>
            <Button type="submit" variant="primary" icon={Shuffle} disabled={loading} style={{ padding: "8px 20px" }}>
              {loading ? "Authorizing Transfer..." : "Authorize & Execute Transfer"}
            </Button>
          </div>
        </Card>
      </form>

      {/* Transfer History Table */}
      <Card style={{ padding: "20px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "14px" , flexWrap: "wrap", gap: "10px" }}>
          <h3 style={{ fontSize: "15px", fontWeight: 750, color: "var(--text-primary)", margin: 0 }}>
            Recent Location Transfer Logs
          </h3>
          <span style={{ fontSize: "12px", color: "var(--text-muted)", fontWeight: 600 }}>
            {recentTransfers.length} Transfers Recorded
          </span>
        </div>

        {recentTransfers.length === 0 ? (
          <div style={{ padding: "30px", textAlign: "center", color: "var(--text-secondary)" }}>
            <Clock size={28} color="var(--text-muted)" style={{ opacity: 0.5, marginBottom: "6px" }} />
            <div style={{ fontSize: "13px", fontWeight: 600 }}>No transfers logged yet</div>
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
            {recentTransfers.map((t, idx) => (
              <div
                key={t.id || idx}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: "12px",
                  padding: "12px 16px",
                  backgroundColor: "var(--bg-card-subtle)",
                  borderRadius: "8px",
                  border: "1px solid var(--border-subtle)"
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                  <Badge variant="blue">TRANSFER</Badge>
                  <span style={{ fontSize: "13px", fontWeight: 700, fontFamily: "var(--font-mono)" }}>
                    {t.lot || t.lotCode}
                  </span>
                  <span style={{ fontSize: "12.5px", color: "var(--text-secondary)" }}>
                    From: <strong style={{ color: "#8C5B23" }}>{t.from}</strong> ➔ To: <strong style={{ color: "#0284C7" }}>{t.to}</strong>
                  </span>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                  <span style={{ fontSize: "12px", color: "var(--text-muted)" }}>
                    {t.date || (t.timestamp ? new Date(t.timestamp).toLocaleTimeString() : "Just now")}
                  </span>
                  <Badge variant="emerald">Completed</Badge>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
export default LocationTransfers;
