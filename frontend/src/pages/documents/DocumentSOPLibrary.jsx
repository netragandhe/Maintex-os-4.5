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
import { INITIAL_DOCUMENTS } from "../../data/mockDocuments";
import { useApp } from "../../context/AppContext";
import { Modal } from "../../components/common/Modal";
import documentsService from "../../services/documentsService";

export function DocumentSOPLibrary() {
  const { addToast } = useApp();
  const [documents, setDocuments] = useState(INITIAL_DOCUMENTS);
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [newDoc, setNewDoc] = useState({ docCode: "", title: "", category: "SOP", version: "v1.0", fileUrl: "" });

  const loadDocuments = () => {
    documentsService
      .getDocuments()
      .then((res) => {
        const list = Array.isArray(res) ? res : (Array.isArray(res?.data) ? res.data : []);
        if (list.length > 0) {
          setDocuments(
            list.map((d) => ({
              id: d.docCode || d.id,
              title: d.title,
              version: d.version || "v1.0",
              category: d.category || "SOP",
              linkedAssets: d.linkedAssets || ["Plant-Wide"],
              fileType: d.fileUrl ? "LINK" : "PDF",
              size: d.size || "DB Record",
              effectiveDate: d.effectiveDate ? String(d.effectiveDate).slice(0, 10) : new Date().toISOString().slice(0, 10),
              status: d.status || "APPROVED",
              fileUrl: d.fileUrl || "",
            }))
          );
        }
      })
      .catch(() => {});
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
    try {
      await documentsService.createDocument(newDoc);
      addToast("Document saved to PostgreSQL repository.", "success");
      setIsUploadOpen(false);
      setNewDoc({ docCode: "", title: "", category: "SOP", version: "v1.0", fileUrl: "" });
      loadDocuments();
    } catch (err) {
      addToast(err?.message || "Failed to save document.", "error");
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
      render: (val) => <Badge variant="emerald">{val}</Badge>
    },
    {
      header: "Action",
      accessor: "actions",
      sortable: false,
      render: (_, row) => (
        <Button
          variant="secondary"
          size="sm"
          icon={Download}
          onClick={(e) => {
            e.stopPropagation();
            if (row.fileUrl) {
              window.open(row.fileUrl, "_blank", "noopener,noreferrer");
            }
            addToast(`Opening ${row.title} (${row.fileType})...`);
          }}
        >
          Download
        </Button>
      )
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
          <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", marginTop: "8px" }}>
            <Button type="button" variant="secondary" onClick={() => setIsUploadOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary">Save Document</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
