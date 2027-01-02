import React, { useState, useEffect } from "react";
import {
  Cpu,
  Radio,
  Activity,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  Zap,
  Plus,
  Search,
  X,
  Edit2,
  Eye,
  Wifi,
  ShieldCheck,
  Server,
  Trash2
} from "lucide-react";
import { Card } from "../../../components/common/Card";
import { Badge } from "../../../components/common/Badge";
import { Button } from "../../../components/common/Button";
import { StatCard } from "../../../components/common/StatCard";
import { useApp } from "../../../context/AppContext";
import adminService from "../../../services/adminService";

export function IoTIntegrationPage() {
  const { addToast } = useApp();

  const [brokers, setBrokers] = useState([]);

  const loadBrokers = () => {
    adminService.getIoTGateways()
      .then((data) => {
        if (Array.isArray(data)) {
          setBrokers(data);
        }
      })
      .catch((err) => console.warn("IoT gateways load error:", err.message));
  };

  useEffect(() => {
    loadBrokers();
  }, []);

  const [searchQuery, setSearchQuery] = useState("");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingBroker, setEditingBroker] = useState(null);
  const [viewingBroker, setViewingBroker] = useState(null);
  const [newBroker, setNewBroker] = useState({
    name: "",
    protocol: "OPC-UA (TCP:4840)",
    connectedNodes: 50,
    telemetryRate: "50 Hz"
  });

  const totalNodes = brokers.reduce((sum, b) => sum + (b.connectedNodes || 0), 0);

  const filteredBrokers = brokers.filter((b) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      b.name.toLowerCase().includes(q) ||
      b.id.toLowerCase().includes(q) ||
      b.protocol.toLowerCase().includes(q)
    );
  });

  const handleAddSubmit = async (e) => {
    e.preventDefault();
    if (!newBroker.name.trim()) {
      addToast("Please provide gateway server description.", "warning");
      return;
    }

    try {
      const created = await adminService.createIoTGateway({
        name: newBroker.name,
        protocol: newBroker.protocol,
        connectedNodes: Number(newBroker.connectedNodes) || 30,
        telemetryRate: newBroker.telemetryRate || "10 Hz",
        status: "Connected"
      });

      setBrokers((prev) => {
        const exists = prev.some((b) => b.id === created.id);
        return exists ? prev.map((b) => (b.id === created.id ? created : b)) : [...prev, created];
      });
      addToast(`IoT Gateway "${created.id}" connected!`, "success");
      setIsModalOpen(false);
      setNewBroker({ name: "", protocol: "OPC-UA (TCP:4840)", connectedNodes: 50, telemetryRate: "50 Hz" });
    } catch (err) {
      addToast("Failed to connect IoT gateway: " + err.message, "danger");
    }
  };

  const handleEditSubmit = async (e) => {
    e.preventDefault();
    if (!editingBroker.name.trim()) {
      addToast("Please provide gateway server description.", "warning");
      return;
    }

    try {
      const updated = await adminService.updateIoTGateway(editingBroker.id, {
        ...editingBroker,
        connectedNodes: Number(editingBroker.connectedNodes) || 10
      });
      setBrokers((prev) => prev.map((b) => (b.id === editingBroker.id ? (updated || editingBroker) : b)));
      addToast(`IoT Gateway ${editingBroker.id} updated successfully!`, "success");
      setEditingBroker(null);
    } catch (err) {
      addToast("Failed to update gateway: " + err.message, "danger");
    }
  };

  const handlePing = async () => {
    try {
      const res = await adminService.pingIoTGateways();
      addToast(res.message || "Polled all industrial edge brokers: 0 packet loss (Latency 1.2ms).", "info");
    } catch (err) {
      addToast("Ping failed: " + err.message, "warning");
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px", width: "100%", maxWidth: "1200px", margin: "0 auto", minWidth: 0 }}>
      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "12px", width: "100%" }}>
        <div style={{ minWidth: "240px", flex: 1 }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
            <h1 style={{ fontSize: "clamp(18px, 4vw, 24px)", fontWeight: 800, color: "var(--text-primary)", letterSpacing: "-0.3px", lineHeight: 1.2 }}>
              Industrial IoT & Telemetry Gateways
            </h1>
            <Badge variant="emerald" dot>{totalNodes} SENSORS STREAMING</Badge>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
          <Button
            variant="secondary"
            icon={RotateCcw}
            onClick={handlePing}
            style={{ fontSize: "12px", padding: "7px 12px" }}
          >
            Ping Gateways
          </Button>
          <Button
            variant="primary"
            icon={Plus}
            onClick={() => setIsModalOpen(true)}
            style={{ fontSize: "12px", padding: "7px 12px" }}
          >
            + Add IoT Gateway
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
          title="Edge Gateways"
          value={brokers.length.toString()}
          unit="Active Brokers"
          trend={{ value: "OPC-UA, MQTT, Modbus", isPositive: true, text: "" }}
          icon={Radio}
          colorVariant="emerald"
        />
        <StatCard
          title="Streaming Sensors"
          value={totalNodes.toString()}
          unit="PLC Tags"
          trend={{ value: "High-frequency edge feeds", isPositive: true, text: "" }}
          icon={Activity}
          colorVariant="cyan"
        />
        <StatCard
          title="Peak Sampling Pitch"
          value={
            brokers.length > 0
              ? `${Math.max(
                  ...brokers.map((b) => {
                    const num = parseInt(String(b.telemetryRate || b.samplingRate || b.samplingPitch || "0").replace(/[^0-9]/g, ""), 10);
                    return Number.isNaN(num) ? 0 : num;
                  })
                )} Hz`
              : "0 Hz"
          }
          unit="OPC-UA"
          trend={{ value: "Line 1 Processing telemetry", isPositive: true, text: "" }}
          icon={Zap}
          colorVariant="amber"
        />
        <StatCard
          title="Packet Loss Rate"
          value={
            brokers.length > 0
              ? `${(
                  (brokers.filter((b) => (b.status || "Connected").toLowerCase() !== "connected").length /
                    brokers.length) *
                  100
                ).toFixed(2)}%`
              : "0.00%"
          }
          unit="Reliable"
          trend={{ value: "Industrial TLS & token auth", isPositive: true, text: "" }}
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
              placeholder="Search gateway, protocol, nodes..."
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
                <th>Gateway Ref</th>
                <th>Industrial Server Description</th>
                <th>Protocol & Port</th>
                <th>Active Nodes</th>
                <th>Sampling Pitch</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {filteredBrokers.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ textAlign: "center", padding: "36px 16px", color: "var(--text-secondary)", fontSize: "13px" }}>
                    No industrial IoT gateways configured in database. Click "+ Add IoT Gateway" to register one.
                  </td>
                </tr>
              ) : (
                filteredBrokers.map((b) => (
                  <tr key={b.id}>
                    <td>
                      <span style={{ fontWeight: 800, color: "#8C5B23", fontFamily: "var(--font-mono)" }}>{b.id}</span>
                    </td>
                    <td>
                      <strong style={{ color: "var(--text-primary)" }}>{b.name}</strong>
                    </td>
                    <td>
                      <Badge variant="cyan">{b.protocol}</Badge>
                    </td>
                    <td style={{ fontFamily: "var(--font-mono)", fontWeight: 700, color: "var(--text-primary)" }}>
                      {b.connectedNodes} PLC Tags
                    </td>
                    <td style={{ fontFamily: "var(--font-mono)", color: "#059669", fontWeight: 700 }}>{b.telemetryRate}</td>
                    <td>
                      <Badge variant="emerald" dot>
                        {b.status}
                      </Badge>
                    </td>
                    <td>
                      <div style={{ display: "flex", gap: "6px" }}>
                        <button
                          onClick={() => setViewingBroker(b)}
                          title="View Gateway Details"
                          style={{ width: "30px", height: "30px", borderRadius: "6px", backgroundColor: "var(--bg-card-subtle)", color: "#0284C7", border: "1px solid var(--border-subtle)", cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center" }}
                        >
                          <Eye size={13} />
                        </button>
                        <button
                          onClick={() => setEditingBroker({ ...b })}
                          title="Edit Gateway"
                          style={{
                            width: "30px",
                            height: "30px",
                            borderRadius: "6px",
                            backgroundColor: "var(--bg-card-subtle)",
                            color: "var(--text-primary)",
                            border: "1px solid var(--border-subtle)",
                            cursor: "pointer",
                            display: "inline-flex",
                            alignItems: "center",
                            justifyContent: "center"
                          }}
                        >
                          <Edit2 size={13} />
                        </button>
                        <button
                          onClick={async () => {
                            if (window.confirm(`Are you sure you want to disconnect & delete gateway "${b.id}"?`)) {
                              try {
                                await adminService.deleteIoTGateway(b.id);
                                setBrokers((prev) => prev.filter((item) => item.id !== b.id));
                                addToast(`IoT Gateway "${b.id}" deleted from database.`, "info");
                                loadBrokers();
                              } catch (err) {
                                addToast("Failed to delete gateway: " + err.message, "danger");
                              }
                            }
                          }}
                          title="Delete Gateway"
                          style={{
                            width: "30px",
                            height: "30px",
                            borderRadius: "6px",
                            backgroundColor: "var(--bg-card-subtle)",
                            color: "#EF4444",
                            border: "1px solid var(--border-subtle)",
                            cursor: "pointer",
                            display: "inline-flex",
                            alignItems: "center",
                            justifyContent: "center"
                          }}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* ADD GATEWAY MODAL */}
      {isModalOpen && (
        <div className="modal-backdrop" onClick={() => setIsModalOpen(false)}>
          <div className="modal-content" style={{ maxWidth: "480px", margin: "16px" }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 20px", borderBottom: "1px solid var(--border-subtle)", backgroundColor: "var(--bg-card-subtle)" , flexWrap: "wrap", gap: "10px" }}>
              <h2 style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)" }}>
                Add Industrial IoT Gateway
              </h2>
              <button onClick={() => setIsModalOpen(false)} style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer" }}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleAddSubmit} style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "14px" }}>
              <div>
                <label className="form-label">Server Description *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Line 3 Seamer PLC OPC-UA Ingest"
                  value={newBroker.name}
                  onChange={(e) => setNewBroker({ ...newBroker, name: e.target.value })}
                  className="form-input"
                  style={{ backgroundColor: "#FFFFFF" }}
                />
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 180px), 1fr))", gap: "12px" }}>
                <div>
                  <label className="form-label">Protocol & Port</label>
                  <select
                    className="form-select"
                    value={newBroker.protocol}
                    onChange={(e) => setNewBroker({ ...newBroker, protocol: e.target.value })}
                    style={{ backgroundColor: "#FFFFFF" }}
                  >
                    <option value="OPC-UA (TCP:4840)">OPC-UA (TCP:4840)</option>
                    <option value="MQTT (TLS:8883)">MQTT (TLS:8883)</option>
                    <option value="Modbus TCP (Port 502)">Modbus TCP (Port 502)</option>
                    <option value="EtherNet/IP (TCP:44818)">EtherNet/IP (TCP:44818)</option>
                  </select>
                </div>

                <div>
                  <label className="form-label">Active Nodes / PLC Tags</label>
                  <input
                    type="number"
                    min="1"
                    value={newBroker.connectedNodes}
                    onChange={(e) => setNewBroker({ ...newBroker, connectedNodes: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>
              </div>

              <div>
                <label className="form-label">Sampling Pitch Frequency</label>
                <input
                  type="text"
                  placeholder="e.g. 50 Hz"
                  value={newBroker.telemetryRate}
                  onChange={(e) => setNewBroker({ ...newBroker, telemetryRate: e.target.value })}
                  className="form-input"
                  style={{ backgroundColor: "#FFFFFF" }}
                />
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "10px", borderTop: "1px solid var(--border-subtle)", paddingTop: "14px" }}>
                <Button variant="secondary" onClick={() => setIsModalOpen(false)}>
                  Cancel
                </Button>
                <Button variant="primary" type="submit">
                  Connect Gateway
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT GATEWAY MODAL */}
      {editingBroker && (
        <div className="modal-backdrop" onClick={() => setEditingBroker(null)}>
          <div className="modal-content" style={{ maxWidth: "480px", margin: "16px" }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 20px", borderBottom: "1px solid var(--border-subtle)", backgroundColor: "var(--bg-card-subtle)" , flexWrap: "wrap", gap: "10px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <Edit2 size={16} color="#B27E33" />
                <h2 style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
                  Edit IoT Gateway — {editingBroker.id}
                </h2>
              </div>
              <button onClick={() => setEditingBroker(null)} style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer" }}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleEditSubmit} style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "14px" }}>
              <div>
                <label className="form-label">Server Description *</label>
                <input
                  type="text"
                  required
                  value={editingBroker.name}
                  onChange={(e) => setEditingBroker({ ...editingBroker, name: e.target.value })}
                  className="form-input"
                  style={{ backgroundColor: "#FFFFFF" }}
                />
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 180px), 1fr))", gap: "12px" }}>
                <div>
                  <label className="form-label">Protocol & Port</label>
                  <select
                    className="form-select"
                    value={editingBroker.protocol}
                    onChange={(e) => setEditingBroker({ ...editingBroker, protocol: e.target.value })}
                    style={{ backgroundColor: "#FFFFFF" }}
                  >
                    <option value="OPC-UA (TCP:4840)">OPC-UA (TCP:4840)</option>
                    <option value="MQTT (TLS:8883)">MQTT (TLS:8883)</option>
                    <option value="Modbus TCP (Port 502)">Modbus TCP (Port 502)</option>
                    <option value="EtherNet/IP (TCP:44818)">EtherNet/IP (TCP:44818)</option>
                  </select>
                </div>

                <div>
                  <label className="form-label">Active Nodes / PLC Tags</label>
                  <input
                    type="number"
                    min="1"
                    value={editingBroker.connectedNodes}
                    onChange={(e) => setEditingBroker({ ...editingBroker, connectedNodes: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>
              </div>

              <div>
                <label className="form-label">Sampling Pitch Frequency</label>
                <input
                  type="text"
                  value={editingBroker.telemetryRate}
                  onChange={(e) => setEditingBroker({ ...editingBroker, telemetryRate: e.target.value })}
                  className="form-input"
                  style={{ backgroundColor: "#FFFFFF" }}
                />
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "10px", borderTop: "1px solid var(--border-subtle)", paddingTop: "14px" }}>
                <Button variant="secondary" type="button" onClick={() => setEditingBroker(null)}>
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
      {/* VIEW GATEWAY MODAL */}
      {viewingBroker && (
        <div className="modal-backdrop" onClick={() => setViewingBroker(null)}>
          <div className="modal-content" style={{ maxWidth: "520px", margin: "16px" }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 20px", borderBottom: "1px solid var(--border-subtle)", backgroundColor: "var(--bg-card-subtle)" , flexWrap: "wrap", gap: "10px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <Cpu size={18} color="#0284C7" />
                <h2 style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>IoT Gateway Details</h2>
              </div>
              <button onClick={() => setViewingBroker(null)} style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer" }}>
                <X size={18} />
              </button>
            </div>
            <div style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "16px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "12px 16px", backgroundColor: "var(--bg-card-subtle)", borderRadius: "8px" , flexWrap: "wrap", gap: "10px" }}>
                <div>
                  <div style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Gateway ID</div>
                  <div style={{ fontSize: "18px", fontWeight: 900, color: "#8C5B23", fontFamily: "var(--font-mono)" }}>{viewingBroker.id}</div>
                </div>
                <Badge variant="emerald" dot>{viewingBroker.status}</Badge>
              </div>
              <div>
                <div style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Gateway Description</div>
                <div style={{ fontSize: "13px", fontWeight: 700, color: "var(--text-primary)", marginTop: "4px" }}>{viewingBroker.name}</div>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "14px" }}>
                <div>
                  <div style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Protocol & Port</div>
                  <div style={{ marginTop: "6px" }}><Badge variant="cyan">{viewingBroker.protocol}</Badge></div>
                </div>
                <div>
                  <div style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Telemetry Rate</div>
                  <div style={{ fontSize: "16px", fontWeight: 800, color: "#059669", fontFamily: "var(--font-mono)", marginTop: "4px" }}>{viewingBroker.telemetryRate}</div>
                </div>
              </div>
              <div>
                <div style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Active PLC Nodes</div>
                <div style={{ fontSize: "20px", fontWeight: 900, color: "#0284C7", fontFamily: "var(--font-mono)", marginTop: "4px" }}>{viewingBroker.connectedNodes}</div>
              </div>
              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "12px", borderTop: "1px solid var(--border-subtle)", paddingTop: "14px" }}>
                <Button variant="secondary" onClick={() => setViewingBroker(null)}>Close</Button>
                <Button variant="primary" onClick={() => { const e = { ...viewingBroker }; setViewingBroker(null); setEditingBroker(e); }}>Edit Gateway</Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
