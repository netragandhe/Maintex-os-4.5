import React, { useState, useMemo } from "react";
import { Search, ChevronLeft, ChevronRight, ArrowUpDown, Download, Filter, X } from "lucide-react";
import { Button } from "../common/Button";
import { useApp } from "../../context/AppContext";

export function DataTable({
  columns = [],
  data = [],
  searchable = true,
  searchPlaceholder = "",
  filterKey = null,
  filterOptions = [],
  pageSize = 8,
  onRowClick = null,
  exportFilename = "flowstate_export.csv",
  title = "",
  actions = null
}) {
  const { addToast } = useApp();
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedFilter, setSelectedFilter] = useState("ALL");
  const [sortConfig, setSortConfig] = useState({ key: null, direction: "asc" });
  const [currentPage, setCurrentPage] = useState(1);

  // Filter & Search Logic
  const filteredData = useMemo(() => {
    return data.filter((item) => {
      // Filter key match
      if (filterKey && selectedFilter !== "ALL") {
        if (item[filterKey] !== selectedFilter) return false;
      }

      // Search match
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return columns.some((col) => {
          const val = item[col.accessor];
          if (val === null || val === undefined) return false;
          return String(val).toLowerCase().includes(q);
        });
      }

      return true;
    });
  }, [data, columns, searchQuery, filterKey, selectedFilter]);

  // Sort Logic
  const sortedData = useMemo(() => {
    if (!sortConfig.key) return filteredData;

    return [...filteredData].sort((a, b) => {
      const aVal = a[sortConfig.key];
      const bVal = b[sortConfig.key];

      if (aVal === null || aVal === undefined) return 1;
      if (bVal === null || bVal === undefined) return -1;

      if (typeof aVal === "number" && typeof bVal === "number") {
        return sortConfig.direction === "asc" ? aVal - bVal : bVal - aVal;
      }

      const strA = String(aVal).toLowerCase();
      const strB = String(bVal).toLowerCase();
      if (strA < strB) return sortConfig.direction === "asc" ? -1 : 1;
      if (strA > strB) return sortConfig.direction === "asc" ? 1 : -1;
      return 0;
    });
  }, [filteredData, sortConfig]);

  // Pagination Logic
  const totalPages = Math.ceil(sortedData.length / pageSize) || 1;
  const paginatedData = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return sortedData.slice(start, start + pageSize);
  }, [sortedData, currentPage, pageSize]);

  const handleSort = (accessor) => {
    setSortConfig((prev) => {
      if (prev.key === accessor) {
        return { key: accessor, direction: prev.direction === "asc" ? "desc" : "asc" };
      }
      return { key: accessor, direction: "asc" };
    });
  };

  const handleExportCSV = () => {
    if (!sortedData.length) {
      addToast("No data to export", "warning");
      return;
    }

    const headers = columns.map((c) => c.header).join(",");
    const rows = sortedData.map((item) =>
      columns
        .map((c) => {
          const val = item[c.accessor];
          if (val === null || val === undefined) return '""';
          return `"${String(val).replace(/"/g, '""')}"`;
        })
        .join(",")
    );

    const csvContent = [headers, ...rows].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", exportFilename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    addToast(`Exported ${sortedData.length} records to ${exportFilename}`);
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "14px", width: "100%" }}>
      {/* Table Header / Controls Bar */}
      <div className="data-table-toolbar">
        <div className="data-table-toolbar-left">
          {title && (
            <div className="data-table-title-group">
              <h3 className="data-table-title">{title}</h3>
              <span className="data-table-count-pill">{filteredData.length} records</span>
            </div>
          )}
          {searchable && (
            <div className="data-table-search-box">
              <Search size={15} className="data-table-search-icon" />
              <input
                type="text"
                className="data-table-search-input"
                aria-label={searchPlaceholder || (title ? `Search ${title}` : "Search table")}
                placeholder={searchPlaceholder !== undefined ? searchPlaceholder : ""}
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setCurrentPage(1);
                }}
              />
              {searchQuery && (
                <button
                  type="button"
                  className="data-table-search-clear"
                  aria-label="Clear search"
                  onClick={() => {
                    setSearchQuery("");
                    setCurrentPage(1);
                  }}
                  title="Clear search"
                >
                  <X size={13} aria-hidden="true" />
                </button>
              )}
            </div>
          )}
        </div>

        <div className="data-table-toolbar-right">
          {filterKey && filterOptions.length > 0 && (
            <div className="data-table-filter-group">
              <Filter size={14} color="var(--text-muted)" />
              <select
                className="data-table-filter-select"
                aria-label={`Filter by ${filterKey}`}
                value={selectedFilter}
                onChange={(e) => {
                  setSelectedFilter(e.target.value);
                  setCurrentPage(1);
                }}
              >
                <option value="ALL">All {filterKey}</option>
                {filterOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          <button
            type="button"
            className="data-table-export-btn"
            onClick={handleExportCSV}
            title="Download CSV report of current records"
          >
            <Download size={14} className="data-table-export-icon" />
            <span>Export CSV</span>
          </button>

          {actions}
        </div>
      </div>

      {/* Horizontally Scrollable Table Body */}
      <div className="data-table-container">
        <table className="data-table">
          <thead>
            <tr>
              {columns.map((col, idx) => (
                <th
                  key={col.accessor || idx}
                  aria-sort={
                    col.sortable === false
                      ? undefined
                      : sortConfig.key === col.accessor
                      ? sortConfig.direction === "asc"
                        ? "ascending"
                        : "descending"
                      : "none"
                  }
                  tabIndex={col.sortable !== false ? 0 : undefined}
                  onClick={() => col.sortable !== false && handleSort(col.accessor)}
                  onKeyDown={(e) => {
                    if (col.sortable !== false && (e.key === "Enter" || e.key === " ")) {
                      e.preventDefault();
                      handleSort(col.accessor);
                    }
                  }}
                  style={{
                    cursor: col.sortable !== false ? "pointer" : "default",
                    ...col.headerStyle,
                    ...(idx === 0 ? { paddingLeft: "20px" } : {}),
                    ...(idx === columns.length - 1 ? { paddingRight: "20px" } : {})
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "6px",
                      justifyContent: col.headerStyle?.textAlign === "right" ? "flex-end" : "flex-start"
                    }}
                  >
                    <span>{col.header}</span>
                    {col.sortable !== false && (
                      <ArrowUpDown
                        size={12}
                        color={sortConfig.key === col.accessor ? "var(--accent-amber, #C89547)" : "var(--text-muted)"}
                      />
                    )}
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {paginatedData.length > 0 ? (
              paginatedData.map((row, rowIdx) => (
                <tr
                  key={row.id || rowIdx}
                  tabIndex={onRowClick ? 0 : undefined}
                  role={onRowClick ? "button" : undefined}
                  onClick={() => onRowClick && onRowClick(row)}
                  onKeyDown={(e) => {
                    if (onRowClick && (e.key === "Enter" || e.key === " ")) {
                      e.preventDefault();
                      onRowClick(row);
                    }
                  }}
                  style={{ cursor: onRowClick ? "pointer" : "default" }}
                >
                  {columns.map((col, cIdx) => (
                    <td
                      key={col.accessor || cIdx}
                      style={{
                        ...col.cellStyle,
                        ...(cIdx === 0 ? { paddingLeft: "20px" } : {}),
                        ...(cIdx === columns.length - 1 ? { paddingRight: "20px" } : {})
                      }}
                    >
                      {col.render ? col.render(row[col.accessor], row) : row[col.accessor]}
                    </td>
                  ))}
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={columns.length} style={{ textAlign: "center", padding: "36px", color: "var(--text-muted)" }}>
                  No records matching your search or filters.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination Footer */}
      <div className="data-table-footer">
        <span>
          Showing {(currentPage - 1) * pageSize + (paginatedData.length ? 1 : 0)} - {Math.min(currentPage * pageSize, sortedData.length)} of {sortedData.length} entries
        </span>

        <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
          <Button
            variant="secondary"
            size="sm"
            aria-label="Previous page"
            disabled={currentPage === 1}
            onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
          >
            <ChevronLeft size={14} aria-hidden="true" />
          </Button>

          <span style={{ fontFamily: "var(--font-mono)", fontWeight: 600, padding: "0 6px" }}>
            {currentPage} / {totalPages}
          </span>

          <Button
            variant="secondary"
            size="sm"
            aria-label="Next page"
            disabled={currentPage === totalPages}
            onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
          >
            <ChevronRight size={14} aria-hidden="true" />
          </Button>
        </div>
      </div>
    </div>
  );
}
