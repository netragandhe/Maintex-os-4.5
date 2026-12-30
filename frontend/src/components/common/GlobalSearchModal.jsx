import React, { useState, useEffect } from "react";
import apiClient from "../../services/apiClient";
import { Modal } from "./Modal";
import { Search, Wrench, Activity, ArrowRight, Layers, Package, Boxes } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useApp } from "../../context/AppContext";

function resolveResultIcon(type = "") {
  const lower = String(type).toLowerCase();
  if (lower.includes("lot") || lower.includes("traceability")) return Boxes;
  if (lower.includes("batch")) return Layers;
  if (lower.includes("order")) return Package;
  if (lower.includes("asset") || lower.includes("machine")) return Wrench;
  if (lower.includes("work")) return Activity;
  return Search;
}

export function GlobalSearchModal() {
  const { isSearchOpen, setIsSearchOpen } = useApp();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [isSearching, setIsSearching] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    const q = query.trim();
    if (!isSearchOpen || !q) {
      setResults([]);
      setIsSearching(false);
      return;
    }
    let cancelled = false;
    setIsSearching(true);
    const timer = setTimeout(() => {
      apiClient
        .get("/search", { params: { q } })
        .then((res) => {
          if (cancelled) return;
          const list = Array.isArray(res) ? res : (Array.isArray(res?.data) ? res.data : []);
          setResults(
            list.map((item) => ({
              type: item.type || "Search Match",
              icon: resolveResultIcon(item.type),
              title: item.title || item.code,
              subtitle: item.subtitle || "",
              route: item.route || "/command-center",
            }))
          );
        })
        .catch(() => {
          if (!cancelled) setResults([]);
        })
        .finally(() => {
          if (!cancelled) setIsSearching(false);
        });
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, isSearchOpen]);

  const handleSelect = (route) => {
    setIsSearchOpen(false);
    setQuery("");
    navigate(route);
  };

  return (
    <Modal
      isOpen={isSearchOpen}
      onClose={() => {
        setIsSearchOpen(false);
        setQuery("");
      }}
      title="Global Manufacturing Search"
      subtitle="Search across Lots, Batches, Production Orders, SKUs, Assets, and Work Orders"
      maxWidth="640px"
    >
      <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
        <div style={{ position: "relative" }}>
          <Search
            size={18}
            style={{
              position: "absolute",
              left: "14px",
              top: "50%",
              transform: "translateY(-50%)",
              color: "var(--text-muted)"
            }}
          />
          <input
            type="text"
            className="form-input"
            aria-label="Global search"
            style={{ paddingLeft: "42px", fontSize: "15px", height: "46px" }}
            placeholder="Search lot, batch, production order, SKU, asset, or work order..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            autoFocus
          />
        </div>

        {results.length > 0 ? (
          <div style={{ display: "flex", flexDirection: "column", gap: "8px", maxHeight: "360px", overflowY: "auto" }}>
            <span style={{ fontSize: "11px", fontWeight: 600, color: "var(--text-muted)", textTransform: "uppercase" }}>
              Search Results ({results.length})
            </span>
            {results.map((res, i) => {
              const Icon = res.icon;
              return (
                <button
                  key={i}
                  type="button"
                  onClick={() => handleSelect(res.route)}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    padding: "12px 14px",
                    borderRadius: "8px",
                    backgroundColor: "var(--bg-card-subtle)",
                    border: "1px solid var(--border-subtle)",
                    cursor: "pointer",
                    transition: "all 0.15s ease",
                    width: "100%",
                    textAlign: "left",
                    fontFamily: "inherit"
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.borderColor = "var(--primary-color, #E07A5F)";
                    e.currentTarget.style.backgroundColor = "rgba(224, 122, 95, 0.05)";
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.borderColor = "var(--border-subtle)";
                    e.currentTarget.style.backgroundColor = "var(--bg-card-subtle)";
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                    <div
                      style={{
                        padding: "8px",
                        borderRadius: "6px",
                        backgroundColor: "rgba(224, 122, 95, 0.12)",
                        color: "var(--primary-color, #E07A5F)"
                      }}
                    >
                      <Icon size={16} />
                    </div>
                    <div>
                      <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                        <span style={{ fontSize: "13px", fontWeight: 600, color: "var(--text-primary)" }}>
                          {res.title}
                        </span>
                        <span style={{ fontSize: "10px", padding: "1px 6px", borderRadius: "4px", backgroundColor: "#1E293B", color: "#94A3B8" }}>
                          {res.type}
                        </span>
                      </div>
                      <p style={{ fontSize: "12px", color: "var(--text-secondary)", marginTop: "2px" }}>
                        {res.subtitle}
                      </p>
                    </div>
                  </div>
                  <ArrowRight size={16} color="var(--text-muted)" aria-hidden="true" />
                </button>
              );
            })}
          </div>
        ) : query.trim() ? (
          <div style={{ textAlign: "center", padding: "24px 0", color: "var(--text-muted)", fontSize: "13px" }}>
            {isSearching ? "Searching..." : "No records found"}
          </div>
        ) : (
          <div style={{ textAlign: "center", padding: "16px 0", color: "var(--text-muted)", fontSize: "12px" }}>
            Type to search lots, batches, production orders, SKUs, assets, or work orders.
          </div>
        )}
      </div>
    </Modal>
  );
}
