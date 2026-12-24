import React, { useState, useEffect } from "react";
import {
  ScanBarcode,
  CheckCircle2,
  Settings,
  Plus,
  Search,
  X,
  Edit2,
  Eye,
  QrCode,
  Layers,
  ShieldCheck,
  Zap,
  Trash2,
  AlertTriangle,
  Smartphone,
  Printer
} from "lucide-react";
import { Card } from "../../../components/common/Card";
import { Badge } from "../../../components/common/Badge";
import { Button } from "../../../components/common/Button";
import { StatCard } from "../../../components/common/StatCard";
import { useApp } from "../../../context/AppContext";
import adminService from "../../../services/adminService";

export function BarcodeIntegrationPage() {
  const { addToast } = useApp();

  const [formats, setFormats] = useState([
    { id: "BC-01", standard: "GS1-128 (UCC/EAN-128)", useCase: "Secondary Case & Pallet Logistics", aiAppPrefix: "(01) GTIN, (10) Batch Lot, (17) Expiry", status: "Active" },
    { id: "BC-02", standard: "2D DataMatrix (ISO/IEC 16022)", useCase: "Primary Direct Package Serialization", aiAppPrefix: "High-density micro barcode", status: "Active" },
    { id: "BC-03", standard: "QR Code (ISO/IEC 18004)", useCase: "Maintenance Asset Tagging & SOP Links", aiAppPrefix: "URL Deep Linking", status: "Active" }
  ]);

  const loadFormats = () => {
    adminService.getBarcodeFormats()
      .then((data) => {
        if (Array.isArray(data)) {
          setFormats(data);
        }
      })
      .catch((err) => console.warn("Barcode formats load error:", err.message));
  };

  useEffect(() => {
    loadFormats();
  }, []);

  const [searchQuery, setSearchQuery] = useState("");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingFormat, setEditingFormat] = useState(null);
  const [viewingFormat, setViewingFormat] = useState(null);
  const [deletingFormat, setDeletingFormat] = useState(null);
  const [newFormat, setNewFormat] = useState({
    standard: "",
    useCase: "",
    aiAppPrefix: "GS1 AI Format"
  });

  const filteredFormats = formats.filter((f) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      f.standard.toLowerCase().includes(q) ||
      f.id.toLowerCase().includes(q) ||
      f.useCase.toLowerCase().includes(q) ||
      f.aiAppPrefix.toLowerCase().includes(q)
    );
  });

  const handleAddSubmit = async (e) => {
    e.preventDefault();
    if (!newFormat.standard.trim() || !newFormat.useCase.trim()) {
      addToast("Please provide symbology standard and application use case.", "warning");
      return;
    }

    try {
      const created = await adminService.createBarcodeFormat({
        standard: newFormat.standard,
        useCase: newFormat.useCase,
        aiAppPrefix: newFormat.aiAppPrefix || "Custom String Payload",
        status: "Active"
      });

      setFormats((prev) => [...prev, created]);
      addToast(`Symbology "${created.id}" configured successfully!`, "success");
      setIsModalOpen(false);
      setNewFormat({ standard: "", useCase: "", aiAppPrefix: "GS1 AI Format" });
    } catch (err) {
      addToast("Failed to create barcode symbology: " + err.message, "danger");
    }
  };

  const handleEditSubmit = async (e) => {
    e.preventDefault();
    if (!editingFormat.standard.trim() || !editingFormat.useCase.trim()) {
      addToast("Please provide symbology standard and application use case.", "warning");
      return;
    }

    try {
      const updated = await adminService.updateBarcodeFormat(editingFormat.id, editingFormat);
      setFormats((prev) => prev.map((f) => (f.id === editingFormat.id ? (updated || editingFormat) : f)));
      addToast(`Symbology ${editingFormat.id} updated successfully!`, "success");
      setEditingFormat(null);
    } catch (err) {
      addToast("Failed to update symbology: " + err.message, "danger");
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px", width: "100%", maxWidth: "1200px", margin: "0 auto", minWidth: 0 }}>
      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "12px", width: "100%" }}>
        <div style={{ minWidth: "240px", flex: 1 }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
            <h1 style={{ fontSize: "clamp(18px, 4vw, 24px)", fontWeight: 800, color: "var(--text-primary)", letterSpacing: "-0.3px", lineHeight: 1.2 }}>
              Barcode, QR & GS1 Symbology Engine
            </h1>
            <Badge variant="cyan">{formats.length} SYMBOLOGY FORMATS</Badge>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
          <Button variant="primary" icon={Plus} onClick={() => setIsModalOpen(true)} style={{ fontSize: "12px", padding: "7px 12px" }}>
            + Add Symbology Format
          </Button>
        </div>
      </div>

      {/* KPI Tickers - 2x2 on mobile, 4 on desktop */}
      <div
        className="kpi-grid-responsive grid-4"
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 180px), 1fr))",
          gap: "12px",
          width: "100%",
          minWidth: 0
        }}
      >
        <StatCard
          title="Active Formats"
          value={formats.length.toString()}
          unit=""
          icon={ScanBarcode}
          colorVariant="emerald"
        />
        <StatCard
          title="Direct Serialization"
          value={
            formats.length > 0
              ? formats[0].standardFormat || formats[0].format || "Configured"
              : "None"
          }
          unit=""
          icon={QrCode}
          colorVariant="cyan"
        />
        <StatCard
          title="First-Pass Read Rate"
          value={
            formats.length > 0
              ? `${(
                  (formats.filter((f) => (f.status || "Active").toLowerCase() === "active").length /
                    formats.length) *
                  100
                ).toFixed(1)}%`
              : "0.0%"
          }
          unit=""
          icon={Zap}
          colorVariant="amber"
        />
        <StatCard
          title="GS1 Global Standard"
          value={
            formats.length > 0
              ? `${Math.round(
                  (formats.filter((f) => Boolean(f.format || f.standardFormat || f.encoding)).length /
                    formats.length) *
                    100
                )}%`
              : "0%"
          }
          unit="Certified"
          trend={{ value: "Full supply chain traceability", isPositive: true, text: "" }}
          icon={ShieldCheck}
          colorVariant="emerald"
        />
      </div>

      {/* Table */}
      <Card style={{ padding: "18px", minWidth: 0, width: "100%", boxSizing: "border-box" }}>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", alignItems: "center", marginBottom: "14px", justifyContent: "space-between" }}>
          <div style={{ position: "relative", minWidth: "220px", flex: 1 }}>
            <Search size={15} color="var(--text-muted)" style={{ position: "absolute", left: "10px", top: "50%", transform: "translateY(-50%)" }} />
            <input
              type="text"
              placeholder="Search format, use case, prefix..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="form-input"
              style={{ paddingLeft: "32px", height: "36px", fontSize: "12px", backgroundColor: "#FFFFFF" }}
            />
          </div>
        </div>

        <div className="data-table-container" style={{ width: "100%", overflowX: "auto", WebkitOverflowScrolling: "touch", display: "block" }}>
          <table className="data-table" style={{ width: "100%", minWidth: "680px" }}>
            <thead>
              <tr>
                <th>Symbology Code</th>
                <th>Standard Format</th>
                <th>Application Use Case</th>
                <th>Data Encoding Structure</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {filteredFormats.map((f) => (
                <tr key={f.id}>
                  <td>
                    <span style={{ fontWeight: 800, color: "#8C5B23", fontFamily: "var(--font-mono)" }}>{f.id}</span>
                  </td>
                  <td>
                    <strong style={{ color: "var(--text-primary)" }}>{f.standard}</strong>
                  </td>
                  <td>
                    <span style={{ fontSize: "12px", color: "var(--text-secondary)", fontWeight: 600 }}>{f.useCase}</span>
                  </td>
                  <td style={{ fontSize: "12px", color: "#D97706", fontWeight: 600 }}>{f.aiAppPrefix}</td>
                  <td>
                    <Badge variant="emerald">{f.status}</Badge>
                  </td>
                  <td>
                    <div style={{ display: "inline-flex", gap: "6px", alignItems: "center" }}>
                      <button
                        onClick={() => setViewingFormat(f)}
                        title="View Barcode Format Details"
                        style={{ width: "30px", height: "30px", borderRadius: "6px", backgroundColor: "var(--bg-card-subtle)", color: "#0284C7", border: "1px solid var(--border-subtle)", cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center" }}
                      >
                        <Eye size={13} />
                      </button>
                      <button
                        onClick={() => setEditingFormat({ ...f })}
                        title="Edit Symbology"
                        style={{ width: "30px", height: "30px", borderRadius: "6px", backgroundColor: "var(--bg-card-subtle)", color: "var(--text-primary)", border: "1px solid var(--border-subtle)", cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center" }}
                      >
                        <Edit2 size={13} />
                      </button>
                      <button
                        onClick={() => setDeletingFormat(f)}
                        title="Delete Format"
                        style={{ width: "30px", height: "30px", borderRadius: "6px", backgroundColor: "var(--bg-card-subtle)", color: "#EF4444", border: "1px solid var(--border-subtle)", cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center" }}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* ADD FORMAT MODAL */}
      {isModalOpen && (
        <div className="modal-backdrop" onClick={() => setIsModalOpen(false)}>
          <div className="modal-content" style={{ maxWidth: "480px", margin: "16px" }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 20px", borderBottom: "1px solid var(--border-subtle)", backgroundColor: "var(--bg-card-subtle)" , flexWrap: "wrap", gap: "10px" }}>
              <h2 style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)" }}>
                Add Symbology Encoding Rule
              </h2>
              <button onClick={() => setIsModalOpen(false)} style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer" }}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleAddSubmit} style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "14px" }}>
              <div>
                <label className="form-label">Standard Symbology Format *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Code 39 / Interleaved 2 of 5"
                  value={newFormat.standard}
                  onChange={(e) => setNewFormat({ ...newFormat, standard: e.target.value })}
                  className="form-input"
                  style={{ backgroundColor: "#FFFFFF" }}
                />
              </div>

              <div>
                <label className="form-label">Application Use Case *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Work-in-Progress (WIP) Tote Tracking"
                  value={newFormat.useCase}
                  onChange={(e) => setNewFormat({ ...newFormat, useCase: e.target.value })}
                  className="form-input"
                  style={{ backgroundColor: "#FFFFFF" }}
                />
              </div>

              <div>
                <label className="form-label">Data Encoding Structure / AI Prefix</label>
                <input
                  type="text"
                  placeholder="e.g. (90) Work Order ID + (21) Serial"
                  value={newFormat.aiAppPrefix}
                  onChange={(e) => setNewFormat({ ...newFormat, aiAppPrefix: e.target.value })}
                  className="form-input"
                  style={{ backgroundColor: "#FFFFFF" }}
                />
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "10px", borderTop: "1px solid var(--border-subtle)", paddingTop: "14px" }}>
                <Button variant="secondary" onClick={() => setIsModalOpen(false)}>
                  Cancel
                </Button>
                <Button variant="primary" type="submit">
                  Save Symbology
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT FORMAT MODAL */}
      {editingFormat && (
        <div className="modal-backdrop" onClick={() => setEditingFormat(null)}>
          <div className="modal-content" style={{ maxWidth: "480px", margin: "16px" }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 20px", borderBottom: "1px solid var(--border-subtle)", backgroundColor: "var(--bg-card-subtle)" , flexWrap: "wrap", gap: "10px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <Edit2 size={16} color="#B27E33" />
                <h2 style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
                  Edit Symbology Rule — {editingFormat.id}
                </h2>
              </div>
              <button onClick={() => setEditingFormat(null)} style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer" }}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleEditSubmit} style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "14px" }}>
              <div>
                <label className="form-label">Standard Symbology Format *</label>
                <input
                  type="text"
                  required
                  value={editingFormat.standard}
                  onChange={(e) => setEditingFormat({ ...editingFormat, standard: e.target.value })}
                  className="form-input"
                  style={{ backgroundColor: "#FFFFFF" }}
                />
              </div>

              <div>
                <label className="form-label">Application Use Case *</label>
                <input
                  type="text"
                  required
                  value={editingFormat.useCase}
                  onChange={(e) => setEditingFormat({ ...editingFormat, useCase: e.target.value })}
                  className="form-input"
                  style={{ backgroundColor: "#FFFFFF" }}
                />
              </div>

              <div>
                <label className="form-label">Data Encoding Structure / AI Prefix</label>
                <input
                  type="text"
                  value={editingFormat.aiAppPrefix}
                  onChange={(e) => setEditingFormat({ ...editingFormat, aiAppPrefix: e.target.value })}
                  className="form-input"
                  style={{ backgroundColor: "#FFFFFF" }}
                />
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "10px", borderTop: "1px solid var(--border-subtle)", paddingTop: "14px" }}>
                <Button variant="secondary" type="button" onClick={() => setEditingFormat(null)}>
                  Cancel
                </Button>
                <Button variant="primary" type="submit">
                  Save Changes
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* VIEW BARCODE FORMAT MODAL */}
      {viewingFormat && (
        <div className="modal-backdrop" onClick={() => setViewingFormat(null)}>
          <div className="modal-content" style={{ maxWidth: "480px", margin: "16px" }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 20px", borderBottom: "1px solid var(--border-subtle)", backgroundColor: "var(--bg-card-subtle)" , flexWrap: "wrap", gap: "10px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <QrCode size={18} color="#C89547" />
                <h2 style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>Barcode Format Details</h2>
              </div>
              <button onClick={() => setViewingFormat(null)} style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer" }}>
                <X size={18} />
              </button>
            </div>
            <div style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "14px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", padding: "12px 16px", backgroundColor: "var(--bg-card-subtle)", borderRadius: "8px" , flexWrap: "wrap", gap: "10px" }}>
                <div style={{ fontSize: "16px", fontWeight: 800, color: "#8C5B23", fontFamily: "var(--font-mono)" }}>{viewingFormat.id}</div>
                <Badge variant="emerald">{viewingFormat.status}</Badge>
              </div>
              <div>
                <div style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Symbology Standard</div>
                <div style={{ fontSize: "13px", fontWeight: 700, color: "var(--text-primary)", marginTop: "4px" }}>{viewingFormat.standard}</div>
              </div>
              <div>
                <div style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Application Use Case</div>
                <div style={{ fontSize: "13px", color: "var(--text-secondary)", marginTop: "4px" }}>{viewingFormat.useCase}</div>
              </div>
              <div>
                <div style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>AI App Identifier Prefix</div>
                <div style={{ fontSize: "12px", fontFamily: "var(--font-mono)", color: "#0284C7", marginTop: "4px" }}>{viewingFormat.aiAppPrefix}</div>
              </div>
              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "12px", borderTop: "1px solid var(--border-subtle)", paddingTop: "14px" }}>
                <Button variant="secondary" onClick={() => setViewingFormat(null)}>Close</Button>
                <Button variant="primary" onClick={() => { const e = { ...viewingFormat }; setViewingFormat(null); setEditingFormat(e); }}>Edit Format</Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* DELETE FORMAT CONFIRM MODAL */}
      {deletingFormat && (
        <div className="modal-backdrop" onClick={() => setDeletingFormat(null)}>
          <div className="modal-content" style={{ maxWidth: "450px", margin: "16px" }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 20px", borderBottom: "1px solid var(--border-subtle)", backgroundColor: "var(--bg-card-subtle)" , flexWrap: "wrap", gap: "10px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <AlertTriangle size={18} color="#DC2626" />
                <h2 style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>Delete Barcode Format</h2>
              </div>
              <button onClick={() => setDeletingFormat(null)} style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer" }}>
                <X size={18} />
              </button>
            </div>
            <div style={{ padding: "20px" }}>
              <p style={{ fontSize: "13px", color: "var(--text-secondary)", margin: 0 }}>Are you sure you want to delete barcode format <strong>{deletingFormat.standard}</strong>?</p>
            </div>
            <div style={{ padding: "14px 20px", borderTop: "1px solid var(--border-subtle)", display: "flex", justifyContent: "flex-end", gap: "10px", backgroundColor: "var(--bg-card-subtle)" }}>
              <Button variant="secondary" onClick={() => setDeletingFormat(null)}>Cancel</Button>
              <Button
                variant="primary"
                onClick={async () => {
                  try {
                    await adminService.deleteBarcodeFormat(deletingFormat.id);
                    setFormats((prev) => prev.filter((f) => f.id !== deletingFormat.id));
                    addToast(`Format "${deletingFormat.standard}" deleted from database.`, "info");
                  } catch (err) {
                    addToast("Failed to delete barcode format: " + err.message, "danger");
                  }
                  setDeletingFormat(null);
                }}
                style={{ backgroundColor: "#DC2626", borderColor: "#DC2626", color: "#FFFFFF" }}
              >
                Delete
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
