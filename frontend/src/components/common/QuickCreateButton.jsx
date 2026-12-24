import React from "react";
import { Plus } from "lucide-react";

/**
 * Compact permission-gated contextual button rendered next to form dropdown labels.
 */
export function QuickCreateButton({ label, onClick, allowed = true, title }) {
  if (!allowed) return null;

  return (
    <button
      type="button"
      onClick={onClick}
      title={title || label}
      aria-label={label}
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: "4px",
        padding: "3px 8px",
        fontSize: "11px",
        fontWeight: 700,
        borderRadius: "6px",
        border: "1px solid #C89547",
        backgroundColor: "#FFF8EB",
        color: "#8C5B23",
        cursor: "pointer",
        lineHeight: 1.3,
        whiteSpace: "nowrap",
        flexShrink: 0,
      }}
    >
      <Plus size={11} strokeWidth={2.5} />
      <span>{label.replace(/^\+\s*/, "")}</span>
    </button>
  );
}
