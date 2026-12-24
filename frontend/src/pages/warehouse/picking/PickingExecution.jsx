import React, { useState, useEffect } from "react";
import { CheckSquare, ArrowRight, RefreshCw } from "lucide-react";
import { useApp } from "../../../context/AppContext";
import warehouseService from "../../../services/warehouseService";

export function PickingExecution() {
  const { addToast } = useApp();

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [barcodeInputs, setBarcodeInputs] = useState({});

  const fetchPickingExecution = async () => {
    try {
      setLoading(true);
      const res = await warehouseService.getPickingExecution();
      const data = res.data?.data || res.data;
      if (data?.items && Array.isArray(data.items)) {
        setItems(data.items);
      } else if (Array.isArray(data)) {
        setItems(data);
      } else {
        setItems([]);
      }
    } catch (err) {
      console.warn("Could not load picking execution queue from API:", err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPickingExecution();
  }, []);

  const handlePick = async (item) => {
    const id = item.id;
    const name = item.name;
    const bin = item.targetBin || item.bin;
    const qty = item.requiredQuantity || item.qty;
    const scannedBarcode = (barcodeInputs[id] || "").trim();
    try {
      const res = await warehouseService.confirmPickingExecution({
        id,
        orderRef: item.orderRef,
        lotNumber: item.lotNumber,
        scannedBarcode: scannedBarcode || undefined,
        item: name,
        binLocation: bin || "Staging Dock",
        quantity: qty,
        operator: "Warehouse Operator"
      });
      const payload = res.data?.data || res.data || res;
      const msg = payload?.message || `Material pick confirmed: ${name}.`;
      addToast(msg, "success");
      setItems(prev =>
        prev.map(p => p.id === id ? { ...p, status: "Picked", pickedQuantity: qty } : p)
      );
      await fetchPickingExecution();
    } catch (apiErr) {
      addToast(apiErr?.response?.data?.message || apiErr.message || `Failed to confirm pick for ${name}.`, "error");
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "24px", maxWidth: "100%", fontFamily: "system-ui, -apple-system, sans-serif" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px" }}>
        <h1 style={{ fontSize: "24px", fontWeight: 800, color: "#2d2825", margin: 0 }}>
          Picking Execution Console
        </h1>
        <button
          onClick={fetchPickingExecution}
          style={{
            display: "flex",
            alignItems: "center",
            gap: "6px",
            padding: "8px 14px",
            backgroundColor: "#f4f4f5",
            border: "1px solid #e4e4e7",
            borderRadius: "8px",
            fontSize: "13px",
            fontWeight: 600,
            color: "#52525b",
            cursor: "pointer"
          }}
        >
          <RefreshCw size={14} className={loading ? "animate-spin" : ""} /> Refresh
        </button>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
        {items.length === 0 && !loading && (
          <div style={{ padding: "32px", textAlign: "center", backgroundColor: "#ffffff", borderRadius: "16px", border: "1px solid #e8e6e1", color: "#71717a" }}>
            No pending picking execution tasks found. Allocate or schedule a shipment order first.
          </div>
        )}
        {items.map((item) => {
          const stLower = (item.status || "").toLowerCase();
          const isPending = stLower === "pending" || stLower === "in progress";
          return (
            <div 
              key={item.id} 
              style={{ 
                display: "flex", 
                justifyContent: "space-between", 
                alignItems: "center",
                backgroundColor: "#ffffff",
                padding: "24px",
                borderRadius: "16px",
                border: "1px solid #e8e6e1",
                borderLeft: isPending ? "4px solid #f59e0b" : "4px solid #10b981",
                boxShadow: "0 2px 8px rgba(0,0,0,0.02)"
              }}
            >
              <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "16px", flexWrap: "wrap" }}>
                  <CheckSquare size={24} color="#a855f7" strokeWidth={2} />
                  <span style={{ fontWeight: 700, fontSize: "15px", color: "#18181b" }}>
                    {item.name} {item.lotNumber ? `(${item.lotNumber})` : ""}
                  </span>
                  <span style={{ 
                    padding: "6px 12px", 
                    backgroundColor: isPending ? "#f4f4f5" : "#e8fbf0", 
                    color: isPending ? "#52525b" : "#10b981", 
                    border: `1px solid ${isPending ? "#e4e4e7" : "#a7e6c4"}`,
                    borderRadius: "6px",
                    fontSize: "13px",
                    fontWeight: 700,
                    letterSpacing: "0.5px",
                    textTransform: "uppercase"
                  }}>
                    {(item.status || "PENDING").toUpperCase()}
                  </span>
                </div>
                <div style={{ fontSize: "14px", color: "#71717a", marginTop: "4px" }}>
                  Location: <strong>{item.targetBin || item.bin || "Staging Dock"}</strong> <span style={{ margin: "0 4px" }}>•</span> Required: <strong>{item.requiredQuantity || item.qty || "1 Pallet"}</strong> <span style={{ margin: "0 4px" }}>•</span> Picked: <strong>{item.pickedQuantity || "0"}</strong>
                  {item.orderRef ? <> <span style={{ margin: "0 4px" }}>•</span> Order: <strong>{item.orderRef}</strong></> : null}
                </div>
                {isPending && (
                  <div style={{ marginTop: "8px", display: "flex", alignItems: "center", gap: "8px" }}>
                    <input
                      type="text"
                      value={barcodeInputs[item.id] || ""}
                      onChange={(e) => setBarcodeInputs(prev => ({ ...prev, [item.id]: e.target.value }))}
                      placeholder={`Scan / verify Lot (${item.lotNumber || "LOT"}) or Pallet`}
                      style={{
                        padding: "6px 10px",
                        borderRadius: "8px",
                        border: "1px solid #d4d4d8",
                        fontSize: "12px",
                        minWidth: "240px"
                      }}
                    />
                  </div>
                )}
              </div>

              <button 
                onClick={() => isPending && handlePick(item)}
                disabled={!isPending}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "6px",
                  padding: "8px 16px",
                  backgroundColor: isPending ? "#e8fbf0" : "#f1f5f9",
                  color: isPending ? "#10b981" : "#94a3b8",
                  border: isPending ? "1px solid #a7e6c4" : "1px solid #e2e8f0",
                  borderRadius: "16px",
                  fontSize: "14px",
                  fontWeight: 600,
                  cursor: isPending ? "pointer" : "default",
                  transition: "background-color 0.2s"
                }}
                onMouseOver={(e) => { if(isPending) e.currentTarget.style.backgroundColor = '#d1f4e0' }}
                onMouseOut={(e) => { if(isPending) e.currentTarget.style.backgroundColor = '#e8fbf0' }}
              >
                <ArrowRight size={16} strokeWidth={2} />
                {isPending ? "Confirm Pick" : "Picked"}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
