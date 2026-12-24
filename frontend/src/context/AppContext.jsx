import React, { createContext, useContext, useState, useEffect } from "react";

export const PLANTS = [
  { id: "plant-1", name: "Plant 1 - North Facility (Processing & Packaging)" },
  { id: "plant-2", name: "Plant 2 - South Facility (Canning & Logistics)" },
  { id: "all-plants", name: "All Global Facilities (Enterprise View)" }
];

export const DEPARTMENTS = [
  { id: "all-dept", name: "All Departments" },
  { id: "packaging", name: "Processing & Packaging" },
  { id: "processing", name: "Processing & Formulation" },
  { id: "warehouse", name: "Warehouse & Logistics" },
  { id: "facilities", name: "Facilities & Utilities" },
  { id: "quality", name: "Quality Assurance (QA/QC)" }
];

export const SHIFTS = [];

const AppContext = createContext();

export function AppProvider({ children }) {
  const [selectedPlant, setSelectedPlant] = useState(PLANTS[0]);
  const [selectedDepartment, setSelectedDepartment] = useState(DEPARTMENTS[0]);
  const [selectedShift, setSelectedShift] = useState(SHIFTS[0]);
  const [selectedDate, setSelectedDate] = useState("2026-08-31");
  
  // UI state overlays
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isQuickActionOpen, setIsQuickActionOpen] = useState(false);
  const [quickActionForm, setQuickActionForm] = useState(null);
  const [quickActionMeta, setQuickActionMeta] = useState(null);
  const [qrModalData, setQrModalData] = useState(null); // { title: "Asset QR", code: "FM-001", type: "asset" }
  const [toasts, setToasts] = useState([]);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const openQuickAction = React.useCallback((form = null, meta = null) => {
    setQuickActionForm(form);
    setQuickActionMeta(meta);
    setIsQuickActionOpen(true);
  }, []);

  // Keyboard shortcut for Global Search (Cmd+K / Ctrl+K)
  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        setIsSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const removeToast = React.useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const addToast = React.useCallback((message, type = "success", duration = 4000) => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, duration);
  }, []);

  const openQrModal = React.useCallback((title, code, meta = {}) => {
    setQrModalData({ title, code, meta });
  }, []);

  const closeQrModal = React.useCallback(() => {
    setQrModalData(null);
  }, []);

  const contextValue = React.useMemo(() => ({
    selectedPlant,
    setSelectedPlant,
    PLANTS,
    selectedDepartment,
    setSelectedDepartment,
    DEPARTMENTS,
    selectedShift,
    setSelectedShift,
    SHIFTS,
    selectedDate,
    setSelectedDate,
    isSearchOpen,
    setIsSearchOpen,
    isQuickActionOpen,
    setIsQuickActionOpen,
    quickActionForm,
    setQuickActionForm,
    quickActionMeta,
    setQuickActionMeta,
    openQuickAction,
    qrModalData,
    openQrModal,
    closeQrModal,
    toasts,
    addToast,
    removeToast,
    sidebarCollapsed,
    setSidebarCollapsed,
    mobileMenuOpen,
    setMobileMenuOpen
  }), [
    selectedPlant,
    selectedDepartment,
    selectedShift,
    selectedDate,
    isSearchOpen,
    isQuickActionOpen,
    quickActionForm,
    qrModalData,
    toasts,
    sidebarCollapsed,
    mobileMenuOpen,
    openQuickAction,
    openQrModal,
    closeQrModal,
    addToast,
    removeToast
  ]);

  return (
    <AppContext.Provider value={contextValue}>
      {children}
    </AppContext.Provider>
  );
}

export const useApp = () => useContext(AppContext);
