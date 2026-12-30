import React, { useState, useEffect } from "react";
import {
  FileText,
  Plus,
  Search,
  Download,
  Filter,
  CheckCircle2,
  ExternalLink,
  BookOpen,
  FileCode,
  Layers
} from "lucide-react";
import { Card } from "../../components/common/Card";
import { StatCard } from "../../components/common/StatCard";
import { Badge } from "../../components/common/Badge";
import { Button } from "../../components/common/Button";
import { DataTable } from "../../components/tables/DataTable";
import { useApp } from "../../context/AppContext";
import { Modal } from "../../components/common/Modal";
import documentsService from "../../services/documentsService";

export function DocumentSOPLibrary() {
  const { addToast } = useApp();
  const [documents, setDocuments] = useState([]);
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [savingDoc, setSavingDoc] = useState(false);
  const [docError, setDocError] = useState("");
  const [historyRows, setHistoryRows] = useState([]);
  const [historyDocCode, setHistoryDocCode] = useState("");
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [reviseTarget, setReviseTarget] = useState(null);
  const [reviseReason, setReviseReason] = useState("");
  const [newDoc, setNewDoc] = useState({ docCode: "", title: "", category: "SOP", version: "v1.0", fileUrl: "" });

  const loadDocuments = () => {
    documentsService
      .getDocuments()
      .then((res) => {
        const list = Array.isArray(res) ? res : (Array.isArray(res?.data) ? res.data : (Array.isArray(res?.data?.data) ? res.data.data : []));
        setDocuments(
          list.map((d) => ({
            dbId: d.id,
            id: d.docCode || d.id,
            docCode: d.docCode || d.id,
            title: d.title,
            version: d.version || "v1.0",
            revisionNumber: d.revisionNumber || 1,
            category: d.category || "SOP",
            linkedAssets: d.linkedAssets || ["Plant-Wide"],
            fileType: d.fileUrl ? "LINK" : "PDF",
            size: d.size || "DB Record",
            effectiveDate: d.effectiveDate ? String(d.effectiveDate).slice(0, 10) : "—",
            status: d.status || "DRAFT",
            fileUrl: d.fileUrl || "",
          }))
        );
      })
      .catch((err) => {
        addToast(err?.response?.data?.message || err?.message || "Failed to load documents.", "error");
      });
  };

  useEffect(() => {
    loadDocuments();
  }, []);

  const handleCreateDocument = async (e) => {
    e.preventDefault();
    if (!newDoc.title.trim()) {
      addToast("Please enter a document title.", "warning");
      return;
    }
    setSavingDoc(true);
    setDocError("");
    try {
      await documentsService.createDocument(newDoc);
      addToast("Document draft saved to PostgreSQL repository.", "success");
      setIsUploadOpen(false);
      setNewDoc({ docCode: "", title: "", category: "SOP", version: "v1.0", fileUrl: "" });
      loadDocuments();
    } catch (err) {
      const msg = err?.response?.data?.message || err?.message || "Failed to save document.";
      setDocError(msg);
      addToast(msg, "error");
    } finally {
      setSavingDoc(false);
    }
  };

  const handleSubmitReview = async (row) => {
    try {
      await documentsService.submitForReview(row.dbId);
      addToast(`${row.docCode} (${row.version}) submitted for review.`, "success");
      loadDocuments();
    } catch (err) {
      addToast(err?.response?.data?.message || err?.message || "Failed to submit for review.", "error");
    }
  };

  const handlePublish = async (row) => {
    try {
      await documentsService.publishDocument(row.dbId);
      addToast(`${row.docCode} (${row.version}) published.`, "success");
      loadDocuments();
    } catch (err) {
      addToast(err?.response?.data?.message || err?.message || "Failed to publish document.", "error");
    }
  };

  const handleOpenHistory = async (row) => {
    try {
      const res = await documentsService.getDocumentHistory(row.docCode);
      const rows = Array.isArray(res) ? res : (Array.isArray(res?.data) ? res.data : []);
      setHistoryRows(rows);
      setHistoryDocCode(row.docCode);
      setIsHistoryOpen(true);
    } catch (err) {
      addToast(err?.response?.data?.message || err?.message || "Failed to load revision history.", "error");
    }
  };

  const handleReviseSubmit = async (e) => {
    e.preventDefault();
    if (!reviseTarget) return;
    setSavingDoc(true);
    try {
      await documentsService.reviseDocument(reviseTarget.dbId, { changeReason: reviseReason || "Revision created" });
      addToast(`New draft revision created for ${reviseTarget.docCode}.`, "success");
      setReviseTarget(null);
      setReviseReason("");
      loadDocuments();
    } catch (err) {
      addToast(err?.response?.data?.message || err?.message || "Failed to create revision.", "error");
    } finally {
      setSavingDoc(false);
    }
  };

  const columns = [
    {
      header: "Document Title & ID",
      accessor: "title",
      render: (val, row) => (
        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          <div style={{ padding: "8px", borderRadius: "8px", backgroundColor: "rgba(56, 189, 248, 0.15)", color: "#38BDF8" }}>
            <FileText size={16} />
          </div>
          <div>
            <div style={{ fontWeight: 700, color: "#FFFFFF" }}>{val}</div>
            <div style={{ fontSize: "11px", color: "var(--text-muted)" }}>{row.id} • {row.version}</div>
          </div>
        </div>
      )
    },
    {
      header: "Category",
      accessor: "category",
      render: (val) => <Badge variant="cyan">{val}</Badge>
    },
    {
      header: "Linked Assets",
      accessor: "linkedAssets",
      render: (val) => (
        <div style={{ display: "flex", gap: "4px" }}>
          {val.map((a, i) => (
            <Badge key={i} variant="slate">{a}</Badge>
          ))}
        </div>
      )
    },
    {
      header: "File Type & Size",
      accessor: "fileType",
      render: (val, row) => (
        <span style={{ fontSize: "11px", fontFamily: "var(--font-mono)", color: "var(--text-secondary)" }}>
          {val} • {row.size}
        </span>
      )
    },
    {
      header: "Effective Date",
      accessor: "effectiveDate",
      render: (val) => <span style={{ fontSize: "11px", fontFamily: "var(--font-mono)" }}>{val}</span>
    },
    {
      header: "Status",
      accessor: "status",
      render: (val) => {
        const st = String(val || "DRAFT").toUpperCase();
        const variant = st === "PUBLISHED" ? "emerald" : st === "REVIEW" ? "cyan" : st === "SUPERSEDED" ? "slate" : "amber";
        return <Badge variant={variant}>{st}</Badge>;
      }
    },
    {
      header: "Action",
      accessor: "actions",
      sortable: false,
      render: (_, row) => {
        const st = String(row.status || "DRAFT").toUpperCase();
        return (
          <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }} onClick={(e) => e.stopPropagation()}>
            {st === "DRAFT" && (
              <Button variant="secondary" size="sm" onClick={() => handleSubmitReview(row)}>
                Submit Review
              </Button>
            )}
            {(st === "DRAFT" || st === "REVIEW") && (
              <Button variant="primary" size="sm" onClick={() => handlePublish(row)}>
                Publish
              </Button>
            )}
            {st === "PUBLISHED" && (
              <Button variant="secondary" size="sm" onClick={() => { setReviseTarget(row); setReviseReason(""); }}>
                Revise
              </Button>
            )}
            <Button variant="secondary" size="sm" onClick={() => handleOpenHistory(row)}>
              History
            </Button>
            {row.fileUrl && (
              <Button
                variant="secondary"
                size="sm"
                icon={Download}
                onClick={() => window.open(row.fileUrl, "_blank", "noopener,noreferrer")}
              >
                Open
              </Button>
            )}
          </div>
        );
      }
    }
  ];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "16px" }}>
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <h1 style={{ fontSize: "24px", fontWeight: 800, color: "var(--text-primary)" }}>
              Digital SOPs, Manuals & Engineering Schematics
            </h1>
            <Badge variant="cyan">ISO Document Master</Badge>
          </div>
          <p style={{ fontSize: "13px", color: "var(--text-secondary)", marginTop: "4px" }}>
            Version-controlled standard operating procedures, OEM machine wiring manuals, and P&ID technical blueprints.
          </p>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          <Button variant="primary" icon={Plus} onClick={() => setIsUploadOpen(true)}>
            + Upload Document
          </Button>
        </div>
      </div>

      {/* KPI Tickers */}
      <div className="grid-4">
        <StatCard
          title="Active SOPs & Manuals"
          value={documents.length.toString()}
          unit="files"
          trend={{ value: "Version Controlled", isPositive: true, text: "master repository" }}
          icon={BookOpen}
          colorVariant="blue"
        />
        <StatCard
          title="Asset Linked Drawings"
          value="100%"
          unit="covered"
          trend={{ value: "All Machinery", isPositive: true, text: "schematics online" }}
          icon={FileCode}
          colorVariant="cyan"
        />
        <StatCard
          title="Recent Revisions"
          value="4"
          unit="this quarter"
          trend={{ value: "Audited", isPositive: true, text: "safety review" }}
          icon={CheckCircle2}
          colorVariant="emerald"
        />
        <StatCard
          title="SOP Compliance Rate"
          value="100%"
          unit=""
          trend={{ value: "Operator Trained", isPositive: true, text: "sign-offs current" }}
          icon={CheckCircle2}
          colorVariant="emerald"
        />
      </div>

      {/* Documents Table */}
      <Card>
        <DataTable
          title="Master Engineering & Operations Document Library"
          columns={columns}
          data={documents}
          searchPlaceholder="Search document title, SOP code, asset, or category..."
          exportFilename="flowstate_documents_library.csv"
        />
      </Card>

      <Modal
        isOpen={isUploadOpen}
        onClose={() => setIsUploadOpen(false)}
        title="Register SOP / Engineering Document"
        subtitle="Persist document metadata into PostgreSQL"
        maxWidth="520px"
      >
        <form onSubmit={handleCreateDocument} style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
          <input
            type="text"
            className="form-input"
            placeholder="Document Code (e.g. SOP-BOT-009)"
            value={newDoc.docCode}
            onChange={(e) => setNewDoc((p) => ({ ...p, docCode: e.target.value }))}
          />
          <input
            type="text"
            className="form-input"
            placeholder="Document Title *"
            value={newDoc.title}
            onChange={(e) => setNewDoc((p) => ({ ...p, title: e.target.value }))}
            required
          />
          <div style={{ display: "flex", gap: "10px" }}>
            <input
              type="text"
              className="form-input"
              placeholder="Category (SOP, Manual, P&ID)"
              value={newDoc.category}
              onChange={(e) => setNewDoc((p) => ({ ...p, category: e.target.value }))}
            />
            <input
              type="text"
              className="form-input"
              placeholder="Version (e.g. v1.0)"
              value={newDoc.version}
              onChange={(e) => setNewDoc((p) => ({ ...p, version: e.target.value }))}
            />
          </div>
          <input
            type="url"
            className="form-input"
            placeholder="File URL (optional)"
            value={newDoc.fileUrl}
            onChange={(e) => setNewDoc((p) => ({ ...p, fileUrl: e.target.value }))}
          />
          {docError && (
            <div style={{ padding: "8px 10px", borderRadius: "6px", backgroundColor: "#FEF2F2", color: "#991B1B", fontSize: "12px", fontWeight: 700 }}>
              {docError}
            </div>
          )}
          <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", marginTop: "8px" }}>
            <Button type="button" variant="secondary" onClick={() => setIsUploadOpen(false)} disabled={savingDoc}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={savingDoc}>{savingDoc ? "Saving..." : "Save Document"}</Button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={Boolean(reviseTarget)}
        onClose={() => setReviseTarget(null)}
        title={`Create New Revision — ${reviseTarget?.docCode || ""}`}
        subtitle="Published revisions are immutable; revising creates a new DRAFT revision."
        maxWidth="480px"
      >
        <form onSubmit={handleReviseSubmit} style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
          <div>
            <label htmlFor="revise-reason" style={{ display: "block", fontSize: "12px", fontWeight: 700, marginBottom: "4px" }}>Change Reason *</label>
            <input id="revise-reason" type="text" required className="form-input" value={reviseReason} onChange={(e) => setReviseReason(e.target.value)} placeholder="e.g. Updated CCP temperature limit" />
          </div>
          <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px" }}>
            <Button type="button" variant="secondary" onClick={() => setReviseTarget(null)} disabled={savingDoc}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={savingDoc}>{savingDoc ? "Creating..." : "Create Draft Revision"}</Button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={isHistoryOpen}
        onClose={() => setIsHistoryOpen(false)}
        title={`Revision History — ${historyDocCode}`}
        maxWidth="680px"
      >
        {historyRows.length === 0 ? (
          <div style={{ fontSize: "13px", color: "var(--text-muted)" }}>No revision history found.</div>
        ) : (
          <div className="data-table-container" style={{ overflowX: "auto" }}>
            <table className="data-table" style={{ width: "100%", fontSize: "12.5px" }}>
              <thead>
                <tr>
                  <th>Revision</th>
                  <th>Version</th>
                  <th>Status</th>
                  <th>Change Reason</th>
                  <th>Effective Date</th>
                </tr>
              </thead>
              <tbody>
                {historyRows.map((h) => (
                  <tr key={h.id}>
                    <td>#{h.revisionNumber || 1}</td>
                    <td style={{ fontWeight: 700 }}>{h.version}</td>
                    <td><Badge variant={String(h.status).toUpperCase() === "PUBLISHED" ? "emerald" : "slate"}>{h.status}</Badge></td>
                    <td>{h.changeReason || "—"}</td>
                    <td>{h.effectiveDate ? String(h.effectiveDate).slice(0, 10) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Modal>
    </div>
  );
}
