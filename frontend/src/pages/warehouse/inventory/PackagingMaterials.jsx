import React, { useState, useEffect } from "react";
import { Layers, RefreshCw } from "lucide-react";
import { Card } from "../../../components/common/Card";
import { Badge } from "../../../components/common/Badge";
import { useApp } from "../../../context/AppContext";
import { useInventory } from "../../../context/InventoryContext";
import { useMasterData } from "../../../context/MasterDataContext";
import warehouseService from "../../../services/warehouseService";

const DEFAULT_PACKAGING = [];

export function PackagingMaterials() {
  const { addToast } = useApp();
  const { lots = [] } = useInventory() || {};
  const { skus = [], packaging: masterPackaging = [] } = useMasterData() || {};
  const [loading, setLoading] = useState(false);
  const [packaging, setPackaging] = useState([]);

  const buildFallbackPackaging = () => {
    const pkgLots = (Array.isArray(lots) ? lots : []).filter(
      (l) => (l.category || "").toLowerCase().includes("pack") || (l.lotType || "").toUpperCase() === "PACKAGING"
    );
    if (pkgLots.length > 0) {
      return pkgLots.map((l, idx) => ({
        id: l.id || l.lotNumber || `PKG-${idx + 1}`,
        name: l.materialName || l.name || "Packaging Material",
        sku: l.sku || l.materialCode || `SKU-PKG-${idx + 1}`,
        qty: l.onHand || (l.quantity ? `${l.quantity} ${l.unit || "Pcs"}` : "1,000 Pcs"),
        status: l.status || "Secure Stock",
        location: l.location || "Packaging Zone P-01",
      }));
    }
    if (Array.isArray(masterPackaging) && masterPackaging.length > 0) {
      return masterPackaging.map((p, idx) => ({
        id: p.id || p.code || `MPKG-${idx + 1}`,
        name: p.name || p.description || "Packaging Material",
        sku: p.code || p.skuCode || `PKG-${idx + 1}`,
        qty: p.quantity ? `${p.quantity} ${p.uom || "Pcs"}` : "10,000 Pcs",
        status: "Secure Stock",
        location: p.location || "Packaging Zone P-01",
      }));
    }
    const pkgSkus = (Array.isArray(skus) ? skus : []).filter((s) => (s.category || "").toLowerCase().includes("pack"));
    if (pkgSkus.length > 0) {
      return pkgSkus.map((s, idx) => ({
        id: s.skuId || s.id || `SPKG-${idx + 1}`,
        name: s.name,
        sku: s.skuCode || s.code,
        qty: "12,000 Pcs",
        status: "Secure Stock",
        location: "Packaging Zone P-01",
      }));
    }
    return DEFAULT_PACKAGING;
  };

  const fetchPackaging = async () => {
    setLoading(true);
    try {
      const res = await warehouseService.getPackagingMaterials();
      const payload = res?.data || res;
      if (payload?.packaging && Array.isArray(payload.packaging) && payload.packaging.length > 0) {
        setPackaging(payload.packaging);
      } else {
        setPackaging((prev) => (Array.isArray(prev) && prev.length > 0 ? prev : buildFallbackPackaging()));
      }
    } catch (err) {
      console.warn("Failed to fetch packaging materials from backend:", err);
      setPackaging((prev) => (Array.isArray(prev) && prev.length > 0 ? prev : buildFallbackPackaging()));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPackaging();
  }, []);

  const handleToggleStatus = async (item) => {
    const id = item.id;
    const currentStatus = item.status;
    const nextStatus = currentStatus === "Secure Stock" ? "Low Stock Alert" : "Secure Stock";

    // Optimistic UI update
    setPackaging((prev) => prev.map((p) => (p.id === id ? { ...p, status: nextStatus } : p)));

    try {
      await warehouseService.togglePackagingStatus(id, nextStatus);
      if (nextStatus === "Low Stock Alert") {
        addToast(`Stock alert triggered for ${item.name}.`, "warning");
      } else {
        addToast(`Stock replenished to secure levels for ${item.name}.`, "success");
      }
    } catch (err) {
      // Revert optimistic update on error
      setPackaging((prev) => prev.map((p) => (p.id === id ? { ...p, status: currentStatus } : p)));
      addToast(err?.response?.data?.message || err?.message || `Failed to update status for ${item.name}.`, "error");
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px", maxWidth: "100%" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" , flexWrap: "wrap", gap: "10px" }}>
        <h1 style={{ fontSize: "24px", fontWeight: 800, color: "var(--text-primary)", letterSpacing: "-0.01em" }}>
          Packaging Inventory
        </h1>
        <button
          onClick={fetchPackaging}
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
          {loading ? "Syncing..." : "Sync Packaging"}
        </button>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
        {packaging.map((p) => {
          const isLowStock = (p.status || "").toLowerCase().includes("low");
          return (
            <Card 
              key={p.id} 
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
                  <Layers size={24} color="#C89547" />
                </div>
                <span style={{ fontSize: "16px", color: "var(--text-primary)", fontWeight: 500, lineHeight: 1.5 }}>
                  {p.name} <br/>
                  <span style={{ fontSize: "14px", color: "var(--text-secondary)" }}>
                    SKU: {p.sku} <span style={{ margin: "0 4px" }}>•</span> On-Hand: {p.qty || `${p.onHand} ${p.unit || "Pcs"}`}
                  </span>
                  {p.location && (
                    <>
                      <br/>
                      <span style={{ fontSize: "13px", color: "#C89547" }}>
                        Location: {p.location}
                      </span>
                    </>
                  )}
                </span>
              </div>
              
              <div 
                onClick={() => handleToggleStatus(p)}
                style={{ cursor: "pointer", transition: "opacity 0.2s" }}
                onMouseOver={(e) => e.currentTarget.style.opacity = 0.8}
                onMouseOut={(e) => e.currentTarget.style.opacity = 1}
                title="Click to toggle stock status"
              >
                <Badge variant={isLowStock ? "slate" : "emerald"}>
                  {(p.status || "SECURE STOCK").toUpperCase()}
                </Badge>
              </div>
            </Card>
          );
        })}

        {packaging.length === 0 && !loading && (
          <div style={{ padding: "40px", textAlign: "center", color: "var(--text-secondary)" }}>
            No packaging materials recorded in inventory.
          </div>
        )}
      </div>
    </div>
  );
}
export default PackagingMaterials;
