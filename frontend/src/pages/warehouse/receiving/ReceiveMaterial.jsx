import React, { useState, useEffect, useMemo } from "react";
import { Save, PackageCheck } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useApp } from "../../../context/AppContext";
import { Card } from "../../../components/common/Card";
import { Button } from "../../../components/common/Button";
import { Badge } from "../../../components/common/Badge";
import warehouseService from "../../../services/warehouseService";

export function ReceiveMaterial() {
  const { addToast } = useApp();
  const navigate = useNavigate();

  const [purchaseOrders, setPurchaseOrders] = useState([]);
  const [loadingPos, setLoadingPos] = useState(true);
  const [selectedPoNumber, setSelectedPoNumber] = useState("");
  const [selectedLineIndex, setSelectedLineIndex] = useState(0);

  const [receivingQuantity, setReceivingQuantity] = useState("");
  const [allowOverReceive, setAllowOverReceive] = useState(false);
  const [dockBay, setDockBay] = useState("Dock Bay 01");
  const [lotNumber, setLotNumber] = useState(() => `LOT-RCV-${Date.now().toString().slice(-6)}`);
  const [carrier, setCarrier] = useState("");
  const [truckNumber, setTruckNumber] = useState("");
  const [bolNumber, setBolNumber] = useState("");
  const [temperature, setTemperature] = useState("");
  const [qaStatus, setQaStatus] = useState("Pending Inspection");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const fetchOpenPos = async () => {
    try {
      setLoadingPos(true);
      const res = await warehouseService.getPurchaseOrders();
      const data = res?.data || res;
      const allPos = Array.isArray(data?.purchaseOrders) ? data.purchaseOrders : (Array.isArray(data) ? data : []);
      const openPos = allPos.filter((po) => !["Received", "Cancelled", "Completed"].includes(po.status));
      setPurchaseOrders(openPos);
      if (openPos.length > 0 && !selectedPoNumber) {
        setSelectedPoNumber(openPos[0].poNumber);
        setSelectedLineIndex(0);
      }
    } catch (err) {
      addToast("Failed to load Purchase Orders.", "error");
    } finally {
      setLoadingPos(false);
    }
  };

  useEffect(() => {
    fetchOpenPos();
  }, []);

  const selectedPo = useMemo(
    () => purchaseOrders.find((po) => po.poNumber === selectedPoNumber) || null,
    [purchaseOrders, selectedPoNumber]
  );

  const poLines = useMemo(() => (selectedPo && Array.isArray(selectedPo.lines) ? selectedPo.lines : []), [selectedPo]);
  const selectedLine = poLines[selectedLineIndex] || poLines[0] || null;

  useEffect(() => {
    if (selectedLine && selectedLine.outstandingQty > 0) {
      setReceivingQuantity(String(selectedLine.outstandingQty));
    } else {
      setReceivingQuantity("");
    }
  }, [selectedPoNumber, selectedLineIndex, selectedLine?.outstandingQty]);

  const handleReceive = async (e) => {
    e.preventDefault();
    if (!selectedPo || !selectedLine) {
      addToast("Please select a valid Purchase Order and Item.", "warning");
      return;
    }

    const qtyNum = Number(receivingQuantity);
    if (!Number.isFinite(qtyNum) || qtyNum <= 0) {
      addToast("Receiving Quantity must be greater than zero.", "warning");
      return;
    }
    if (qtyNum > Number(selectedLine.outstandingQty) && !allowOverReceive) {
      addToast(
        `Receiving Quantity (${qtyNum}) exceeds Outstanding Quantity (${selectedLine.outstandingQty}). Authorize Over-Receive to proceed.`,
        "warning"
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await warehouseService.receiveMaterial({
        poNumber: selectedPo.poNumber,
        lineIndex: selectedLine.lineIndex ?? selectedLineIndex,
        skuId: selectedLine.skuId,
        skuCode: selectedLine.skuCode,
        itemName: selectedLine.itemName,
        receivingQuantity: qtyNum,
        allowOverReceive,
        dockBay,
        lotNumber,
        carrier,
        truckNumber,
        bolNumber,
        temperature,
        qaStatus,
      });
      const msg = res?.data?.message || res?.message || `Lot ${lotNumber} received against ${selectedPo.poNumber}.`;
      addToast(msg, "success");
      setLotNumber(`LOT-RCV-${Date.now().toString().slice(-6)}`);
      await fetchOpenPos();
      setTimeout(() => navigate("/warehouse/locations/staging"), 600);
    } catch (err) {
      addToast(err?.response?.data?.message || err.message || "Failed to record inbound receipt.", "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px", maxWidth: "100%" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px" }}>
        <div>
          <h1 style={{ fontSize: "24px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
            Inbound Receiving
          </h1>
          <p style={{ fontSize: "13px", color: "var(--text-muted)", margin: "4px 0 0 0" }}>
            Receive materials against approved Purchase Orders with partial delivery &amp; QA quarantine controls
          </p>
        </div>
        {selectedPo && (
          <Badge variant={selectedPo.status === "Partially Received" ? "amber" : "cyan"}>
            PO Status: {selectedPo.status}
          </Badge>
        )}
      </div>

      {loadingPos ? (
        <Card style={{ padding: "32px", textAlign: "center", color: "var(--text-muted)" }}>
          Loading open Purchase Orders...
        </Card>
      ) : purchaseOrders.length === 0 ? (
        <Card style={{ padding: "32px", textAlign: "center", display: "flex", flexDirection: "column", alignItems: "center", gap: "12px" }}>
          <PackageCheck size={32} color="#8B6914" />
          <div style={{ fontSize: "15px", fontWeight: 700 }}>No Open Purchase Orders Available for Receiving</div>
          <div style={{ fontSize: "13px", color: "var(--text-muted)" }}>
            Create a Purchase Order in Purchasing &amp; Suppliers before recording an inbound receipt.
          </div>
          <Button variant="primary" onClick={() => navigate("/warehouse/purchasing")}>
            Go to Purchase Orders
          </Button>
        </Card>
      ) : (
        <form onSubmit={handleReceive}>
          <Card style={{ padding: "28px", display: "flex", flexDirection: "column", gap: "20px" }}>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))", gap: "16px" }}>
              <div>
                <label htmlFor="rcv-po-number" className="form-label">PO Number *</label>
                <select
                  id="rcv-po-number"
                  aria-required="true"
                  value={selectedPoNumber}
                  onChange={(e) => {
                    setSelectedPoNumber(e.target.value);
                    setSelectedLineIndex(0);
                  }}
                  className="form-input"
                  required
                >
                  {purchaseOrders.map((po) => (
                    <option key={po.id} value={po.poNumber}>
                      {po.poNumber} — {po.supplierName} ({po.status})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="rcv-supplier" className="form-label">Supplier (Auto)</label>
                <input
                  id="rcv-supplier"
                  type="text"
                  value={selectedPo?.supplierName || ""}
                  readOnly
                  className="form-input"
                  style={{ background: "#FAF8F5" }}
                />
              </div>

              <div>
                <label htmlFor="rcv-item" className="form-label">Item (From PO) *</label>
                <select
                  id="rcv-item"
                  aria-required="true"
                  value={selectedLineIndex}
                  onChange={(e) => setSelectedLineIndex(Number(e.target.value))}
                  className="form-input"
                  required
                >
                  {poLines.map((line, idx) => (
                    <option key={idx} value={idx}>
                      {line.skuCode ? `${line.skuCode} — ` : ""}{line.itemName} (Outstanding: {line.outstandingQty} {line.unit})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Auto Quantity Summary */}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 160px), 1fr))", gap: "12px", padding: "14px", background: "#FAF8F5", borderRadius: "10px", border: "1px solid #E8DDCF" }}>
              <div>
                <div style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Ordered Quantity</div>
                <div style={{ fontSize: "16px", fontWeight: 800 }}>{selectedLine ? `${selectedLine.orderedQty} ${selectedLine.unit}` : "-"}</div>
              </div>
              <div>
                <div style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Previously Received</div>
                <div style={{ fontSize: "16px", fontWeight: 800 }}>{selectedLine ? `${selectedLine.receivedQty} ${selectedLine.unit}` : "-"}</div>
              </div>
              <div>
                <div style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Outstanding Quantity</div>
                <div style={{ fontSize: "16px", fontWeight: 800, color: "#0284C7" }}>{selectedLine ? `${selectedLine.outstandingQty} ${selectedLine.unit}` : "-"}</div>
              </div>
              <div>
                <div style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Unit (Auto)</div>
                <div style={{ fontSize: "16px", fontWeight: 800 }}>{selectedLine?.unit || "-"}</div>
              </div>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 200px), 1fr))", gap: "16px" }}>
              <div>
                <label htmlFor="rcv-qty" className="form-label">Receiving Quantity *</label>
                <input
                  id="rcv-qty"
                  aria-required="true"
                  type="number"
                  min="0.0001"
                  step="any"
                  value={receivingQuantity}
                  onChange={(e) => setReceivingQuantity(e.target.value)}
                  className="form-input"
                  required
                />
              </div>

              <div>
                <label htmlFor="rcv-lot" className="form-label">Lot Number *</label>
                <input
                  id="rcv-lot"
                  aria-required="true"
                  type="text"
                  value={lotNumber}
                  onChange={(e) => setLotNumber(e.target.value)}
                  className="form-input"
                  required
                />
              </div>

              <div>
                <label htmlFor="rcv-dock" className="form-label">Dock Bay</label>
                <select id="rcv-dock" value={dockBay} onChange={(e) => setDockBay(e.target.value)} className="form-input">
                  <option value="Dock Bay 01">Dock Bay 01</option>
                  <option value="Dock Bay 02">Dock Bay 02</option>
                  <option value="Dock Bay 03 (Cold Chain)">Dock Bay 03 (Cold Chain)</option>
                  <option value="Dock Bay 04">Dock Bay 04</option>
                </select>
              </div>

              <div>
                <label htmlFor="rcv-qa-status" className="form-label">QA Status *</label>
                <select id="rcv-qa-status" aria-required="true" value={qaStatus} onChange={(e) => setQaStatus(e.target.value)} className="form-input">
                  <option value="Pending Inspection">Pending Inspection (Quarantined)</option>
                  <option value="Quarantined">Quarantined</option>
                  <option value="Released">Released</option>
                </select>
              </div>

              <div>
                <label htmlFor="rcv-carrier" className="form-label">Carrier</label>
                <input id="rcv-carrier" type="text" placeholder="e.g. Schneider Freight" value={carrier} onChange={(e) => setCarrier(e.target.value)} className="form-input" />
              </div>

              <div>
                <label htmlFor="rcv-truck" className="form-label">Truck Number</label>
                <input id="rcv-truck" type="text" placeholder="e.g. TRK-4092" value={truckNumber} onChange={(e) => setTruckNumber(e.target.value)} className="form-input" />
              </div>

              <div>
                <label htmlFor="rcv-bol" className="form-label">BOL Number</label>
                <input id="rcv-bol" type="text" placeholder="e.g. BOL-88321" value={bolNumber} onChange={(e) => setBolNumber(e.target.value)} className="form-input" />
              </div>

              <div>
                <label htmlFor="rcv-temp" className="form-label">Temperature (if applicable)</label>
                <input id="rcv-temp" type="text" placeholder="e.g. 3.5°C" value={temperature} onChange={(e) => setTemperature(e.target.value)} className="form-input" />
              </div>
            </div>

            <label style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "13px", cursor: "pointer" }}>
              <input
                type="checkbox"
                checked={allowOverReceive}
                onChange={(e) => setAllowOverReceive(e.target.checked)}
              />
              Authorize Over-Receiving (if quantity exceeds PO outstanding balance)
            </label>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: "12px" }}>
              <Button type="button" variant="outline" onClick={() => navigate("/warehouse/purchasing")}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" icon={Save} loading={isSubmitting}>
                Confirm Inbound Receipt
              </Button>
            </div>
          </Card>
        </form>
      )}
    </div>
  );
}

export default ReceiveMaterial;
