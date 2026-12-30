import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import {
  Layers,
  Search,
  Plus,
  Play,
  Pause,
  CheckCircle2,
  Clock,
  Download,
  Filter,
  X,
  Factory,
  ArrowRight,
  TrendingUp,
  AlertCircle,
  Eye,
  ShieldCheck,
  Trash2,
  Edit3,
  Building2,
  Calendar,
  Hash,
  User,
  RefreshCw,
  Boxes,
  Check
} from "lucide-react";
import { Card } from "../../components/common/Card";
import { Badge } from "../../components/common/Badge";
import { Button } from "../../components/common/Button";
import { StatCard } from "../../components/common/StatCard";
import { useProduction } from "../../context/ProductionContext";
import { useMasterData } from "../../context/MasterDataContext";
import { useApp } from "../../context/AppContext";
import { useRole } from "../../context/RoleContext";
import productionService from "../../services/productionService";
import masterDataService from "../../services/masterDataService";
import planningService from "../../services/planningService";
import api from "../../services/apiClient";
import { PackagingRunModal } from "./PackagingRunModal";

export function ProductionOrdersPage() {
  const {
    productionOrders = [],
    updateOrderStatus,
    deleteProductionOrder,
    updateOrderQuantity,
    setProductionOrders,
    createProductionOrder,
    updateProductionOrder
  } = useProduction();

  const { companies = [], companiesLoaded = false, plants = [], skus = [], lines = [], uoms = [], boms = [] } = useMasterData();
  const { currentRole } = useRole() || {};
  const [liveBoms, setLiveBoms] = useState([]);
  const [liveApsSchedules, setLiveApsSchedules] = useState([]);
  const { addToast } = useApp();

  useEffect(() => {
    masterDataService.getBoms().then((res) => {
      const data = res?.data || res;
      if (Array.isArray(data)) setLiveBoms(data);
    }).catch(() => {});

    planningService.getAPSSchedules().then((res) => {
      const data = res?.data || res;
      if (Array.isArray(data)) setLiveApsSchedules(data);
    }).catch(() => {});
  }, []);

  const availableBoms = useMemo(() => {
    return liveBoms.length > 0 ? liveBoms : boms;
  }, [liveBoms, boms]);

  const loadOrders = useCallback(async () => {
    try {
      const res = await productionService.getOrders();
      const data = Array.isArray(res) ? res : (Array.isArray(res?.data) ? res.data : (Array.isArray(res?.data?.data) ? res.data.data : []));
      if (Array.isArray(data) && typeof setProductionOrders === "function") {
        setProductionOrders(data);
      }
    } catch (err) {
      console.warn("Orders load:", err.message);
    }
  }, [setProductionOrders]);

  useEffect(() => {
    loadOrders();
    const interval = setInterval(loadOrders, 4000);
    const handleFocus = () => loadOrders();
    window.addEventListener("focus", handleFocus);
    return () => {
      clearInterval(interval);
      window.removeEventListener("focus", handleFocus);
    };
  }, [loadOrders]);

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [orderTypeFilter, setOrderTypeFilter] = useState("ALL"); // ALL | PROCESSING | PACKAGING
  const [selectedOrderDetails, setSelectedOrderDetails] = useState(null);
  const [availabilityDetails, setAvailabilityDetails] = useState(null);
  const [allocationDetails, setAllocationDetails] = useState(null);
  const [reservationDetails, setReservationDetails] = useState(null);
  const [ingredientsDetails, setIngredientsDetails] = useState(null);
  const [loadingAvailability, setLoadingAvailability] = useState(false);
  const [isAllocating, setIsAllocating] = useState(false);
  const [isReserving, setIsReserving] = useState(false);
  const [isSelectingIngredients, setIsSelectingIngredients] = useState(false);
  const [consumptionDetails, setConsumptionDetails] = useState(null);
  const [isLoadingConsumption, setIsLoadingConsumption] = useState(false);
  const [isRecordingConsumption, setIsRecordingConsumption] = useState(false);
  const [isConsumptionModalOpen, setIsConsumptionModalOpen] = useState(false);
  const [consumptionForm, setConsumptionForm] = useState({
    rawMaterialId: "",
    inventoryLotId: "",
    quantity: "",
    uom: "KG",
    notes: ""
  });
  const [availableLots, setAvailableLots] = useState([]);
  const [isLoadingLots, setIsLoadingLots] = useState(false);
  const [deductingConsumptionId, setDeductingConsumptionId] = useState(null);
  const [isDeductingAll, setIsDeductingAll] = useState(false);
  const [inventoryTransactions, setInventoryTransactions] = useState([]);
  const [isLoadingTransactions, setIsLoadingTransactions] = useState(false);
  const [lotSelectionPriority, setLotSelectionPriority] = useState(null);
  const [isLoadingPriority, setIsLoadingPriority] = useState(false);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isCreatingOrder, setIsCreatingOrder] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editingOrder, setEditingOrder] = useState(null);
  const [packagingOrderForRun, setPackagingOrderForRun] = useState(null);

  useEffect(() => {
    if (selectedOrderDetails && (selectedOrderDetails.orderType || "PROCESSING").toUpperCase() === "PROCESSING") {
      setLoadingAvailability(true);
      const tenantId = localStorage.getItem("maintenx_tenant_id");
      api.get(`/production/orders/${selectedOrderDetails.id}/raw-material-availability`, tenantId ? {
        headers: { "x-tenant-id": tenantId }
      } : undefined)
        .then((res) => {
          const body = res.data;
          setAvailabilityDetails(body.data || body);
        })
        .catch(() => {
          setAvailabilityDetails(null);
        })
        .finally(() => {
          setLoadingAvailability(false);
        });

      // Fetch existing allocations
      api.get(`/production/orders/${selectedOrderDetails.id}/raw-material-allocation`, {
        headers: { "x-tenant-id": tenantId }
      })
        .then((res) => {
          const body = res.data;
          if (body.data?.allocations?.length > 0) {
            setAllocationDetails({
              processingOrderId: selectedOrderDetails.id,
              overallAllocationStatus: body.data.allocations.every(a => a.status === "ALLOCATED") ? "ALLOCATED" : "PARTIALLY_ALLOCATED",
              materials: body.data.allocations
            });
          }
        })
        .catch(() => {
          setAllocationDetails(null);
        });

      // Fetch existing reservations
      api.get(`/production/orders/${selectedOrderDetails.id}/raw-material-reservation`, {
        headers: { "x-tenant-id": tenantId }
      })
        .then((res) => {
          const body = res.data;
          if (body.data?.reservations?.length > 0) {
            setReservationDetails({
              processingOrderId: selectedOrderDetails.id,
              overallReservationStatus: body.data.reservations.every(r => r.status === "RESERVED") ? "RESERVED" : "PARTIALLY_RESERVED",
              materials: body.data.reservations
            });
          }
        })
        .catch(() => {
          setReservationDetails(null);
        });

      // Fetch BOM ingredients
      // Fetch BOM ingredients
      api.get(`/production/orders/${selectedOrderDetails.id}/ingredients`, {
        headers: { "x-tenant-id": tenantId }
      })
        .then((res) => {
          const body = res.data;
          setIngredientsDetails(body.data || body);
        })
        .catch(() => {
          setIngredientsDetails(null);
        });

      // Fetch Actual Raw-Material Consumption (Task 15)
      setIsLoadingConsumption(true);
      api.get(`/production/orders/${selectedOrderDetails.id}/raw-material-consumption`, {
        headers: { "x-tenant-id": tenantId }
      })
        .then((res) => {
          const body = res.data;
          setConsumptionDetails(body.data || body);
        })
        .catch(() => {
          setConsumptionDetails(null);
        })
        .finally(() => {
          setIsLoadingConsumption(false);
        });

      // Fetch Inventory Transactions (Task 17)
      setIsLoadingTransactions(true);
      api.get(`/production/orders/${selectedOrderDetails.id}/inventory-transactions`, {
        headers: { "x-tenant-id": tenantId }
      })
        .then((res) => {
          const body = res.data;
          const txs = body.data?.transactions || body.transactions || (Array.isArray(body.data) ? body.data : []);
          setInventoryTransactions(txs);
        })
        .catch(() => {
          setInventoryTransactions([]);
        })
        .finally(() => {
          setIsLoadingTransactions(false);
        });

      // Fetch FIFO / FEFO Raw-Material Lot Priority (Task 18)
      setIsLoadingPriority(true);
      api.get(`/production/orders/${selectedOrderDetails.id}/raw-material-lots/selection-priority`, {
        headers: { "x-tenant-id": tenantId }
      })
        .then((res) => {
          const body = res.data;
          setLotSelectionPriority(body.data || body);
        })
        .catch(() => {
          setLotSelectionPriority(null);
        })
        .finally(() => {
          setIsLoadingPriority(false);
        });
    } else {
      setAvailabilityDetails(null);
      setAllocationDetails(null);
      setReservationDetails(null);
      setIngredientsDetails(null);
      setConsumptionDetails(null);
      setInventoryTransactions([]);
      setLotSelectionPriority(null);
    }
  }, [selectedOrderDetails?.id]);

  const handleAllocateMaterials = async () => {
    if (!selectedOrderDetails?.id) return;
    setIsAllocating(true);
    try {
      const res = await api.post(`/production/orders/${selectedOrderDetails.id}/raw-material-allocation`, {});
      const body = res.data;
      const data = body.data || body;
      setAllocationDetails(data);
      addToast(`Raw materials allocated successfully! Status: ${data.overallAllocationStatus}`, "success");
    } catch (err) {
      addToast(err.response?.data?.message || err.message || "Failed to allocate raw materials", "error");
    } finally {
      setIsAllocating(false);
    }
  };

  const handleReserveMaterials = async () => {
    if (!selectedOrderDetails?.id) return;
    setIsReserving(true);
    try {
      const res = await api.post(`/production/orders/${selectedOrderDetails.id}/raw-material-reservation`, {});
      const body = res.data;
      const data = body.data || body;
      setReservationDetails(data);
      addToast(`Raw materials reserved successfully! Status: ${data.overallReservationStatus}`, "success");
    } catch (err) {
      addToast(err.response?.data?.message || err.message || "Failed to reserve raw materials", "error");
    } finally {
      setIsReserving(false);
    }
  };

  const handleSelectIngredients = async () => {
    if (!selectedOrderDetails?.id) return;
    setIsSelectingIngredients(true);
    try {
      const res = await api.post(`/production/orders/${selectedOrderDetails.id}/ingredients/select`, {});
      const body = res.data;
      const data = body.data || body;
      setIngredientsDetails(data);
      addToast(`BOM/Recipe ingredients selected successfully for ${data.bomNumber || 'Recipe'}!`, "success");
    } catch (err) {
      addToast(err.response?.data?.message || err.message || "Failed to select ingredients", "error");
    } finally {
      setIsSelectingIngredients(false);
    }
  };

  const loadLotsForMaterial = async (matId) => {
    if (!selectedOrderDetails?.id || !matId) return;
    setIsLoadingLots(true);
    try {
      const res = await api.get(`/production/orders/${selectedOrderDetails.id}/raw-material-lots?rawMaterialId=${matId}`);
      const lots = res.data?.data || res.data || [];
      const lotList = Array.isArray(lots) ? lots : [];
      setAvailableLots(lotList);
      if (lotList.length > 0) {
        setConsumptionForm(prev => ({
          ...prev,
          inventoryLotId: prev.inventoryLotId && lotList.some(l => l.id === prev.inventoryLotId) ? prev.inventoryLotId : lotList[0].id
        }));
      } else {
        setConsumptionForm(prev => ({ ...prev, inventoryLotId: "" }));
      }
    } catch (err) {
      console.error("Failed to load lots:", err);
      setAvailableLots([]);
    } finally {
      setIsLoadingLots(false);
    }
  };

  const handleOpenConsumptionModal = (material = null) => {
    const ingList = consumptionDetails?.summary?.length > 0
      ? consumptionDetails.summary
      : ingredientsDetails?.ingredients || [];

    const defaultMat = material || ingList[0] || null;
    const defaultMatId = defaultMat?.rawMaterialId || defaultMat?.materialId || defaultMat?.skuId || "";
    const defaultUom = defaultMat?.uom || "KG";

    setConsumptionForm({
      rawMaterialId: defaultMatId,
      inventoryLotId: "",
      quantity: "",
      uom: defaultUom,
      notes: ""
    });
    setIsConsumptionModalOpen(true);
    if (defaultMatId) {
      loadLotsForMaterial(defaultMatId);
    }
  };

  const handleRecordConsumptionSubmit = async (e) => {
    e.preventDefault();
    if (!selectedOrderDetails?.id) return;
    if (!consumptionForm.rawMaterialId) {
      addToast("Please select a raw material", "warning");
      return;
    }
    if (!consumptionForm.inventoryLotId) {
      addToast("Please select an inventory lot/batch", "warning");
      return;
    }
    const qty = Number(consumptionForm.quantity);
    if (isNaN(qty) || qty <= 0) {
      addToast("Actual consumed quantity must be greater than 0", "warning");
      return;
    }

    setIsRecordingConsumption(true);
    try {
      const payload = {
        raw_material_id: consumptionForm.rawMaterialId,
        inventory_lot_id: consumptionForm.inventoryLotId,
        quantity: qty,
        uom: consumptionForm.uom || "KG",
        notes: consumptionForm.notes || undefined
      };

      const res = await api.post(`/production/orders/${selectedOrderDetails.id}/raw-material-consumption`, payload);

      // Refresh consumption details from DB
      const updatedRes = await api.get(`/production/orders/${selectedOrderDetails.id}/raw-material-consumption`);
      setConsumptionDetails(updatedRes.data?.data || updatedRes.data);

      addToast("Actual raw-material consumption recorded successfully in database!", "success");
      setIsConsumptionModalOpen(false);
      setConsumptionForm({
        rawMaterialId: "",
        inventoryLotId: "",
        quantity: "",
        uom: "KG",
        notes: ""
      });
    } catch (err) {
      console.error("Record consumption error:", err);
      addToast(err?.response?.data?.message || err.message || "Failed to record consumption", "error");
    } finally {
      setIsRecordingConsumption(false);
    }
  };

  const handleDeductInventory = async (consumptionId) => {
    if (!selectedOrderDetails?.id || !consumptionId) return;
    setDeductingConsumptionId(consumptionId);
    try {
      const res = await api.post(
        `/production/orders/${selectedOrderDetails.id}/raw-material-consumption/${consumptionId}/deduct-inventory`,
        {}
      );
      const resData = res.data?.data || res.data;
      addToast(
        resData.alreadyDeducted
          ? resData.message
          : `Inventory deducted! Consumed: ${resData.consumedQuantity} ${resData.uom}. Remaining stock in lot ${resData.lotNumber}: ${resData.remainingQuantity} ${resData.uom}`,
        "success"
      );
      // Refresh consumption details from DB
      const updatedRes = await api.get(`/production/orders/${selectedOrderDetails.id}/raw-material-consumption`);
      setConsumptionDetails(updatedRes.data?.data || updatedRes.data);

      // Refresh inventory transactions (Task 17)
      const txRes = await api.get(`/production/orders/${selectedOrderDetails.id}/inventory-transactions`);
      const txs = txRes.data?.data?.transactions || txRes.data?.transactions || (Array.isArray(txRes.data?.data) ? txRes.data.data : []);
      setInventoryTransactions(txs);

      // Live refresh of availability, priority lots, allocation and reservation cards
      api.get(`/production/orders/${selectedOrderDetails.id}/raw-material-availability`)
        .then(r => setAvailabilityDetails(r.data?.data || r.data)).catch(() => {});
      api.get(`/production/orders/${selectedOrderDetails.id}/raw-material-lots/selection-priority`)
        .then(r => setLotSelectionPriority(r.data?.data || r.data)).catch(() => {});
      api.get(`/production/orders/${selectedOrderDetails.id}/raw-material-allocation`)
        .then(r => {
          const body = r.data;
          if (body.data?.allocations?.length > 0) {
            setAllocationDetails({
              processingOrderId: selectedOrderDetails.id,
              overallAllocationStatus: body.data.allocations.every(a => a.status === "ALLOCATED") ? "ALLOCATED" : "PARTIALLY_ALLOCATED",
              materials: body.data.allocations
            });
          }
        }).catch(() => {});
      api.get(`/production/orders/${selectedOrderDetails.id}/raw-material-reservation`)
        .then(r => {
          const body = r.data;
          if (body.data?.reservations?.length > 0) {
            setReservationDetails({
              processingOrderId: selectedOrderDetails.id,
              overallReservationStatus: body.data.reservations.every(res => res.status === "RESERVED") ? "RESERVED" : "PARTIALLY_RESERVED",
              materials: body.data.reservations
            });
          }
        }).catch(() => {});
    } catch (err) {
      console.error("Deduct inventory error:", err);
      const errData = err?.response?.data;
      if (errData?.code === "INSUFFICIENT_INVENTORY" || errData?.error?.code === "INSUFFICIENT_INVENTORY") {
        const avail = errData.availableQuantity ?? errData.error?.availableQuantity ?? errData.error?.details?.availableQuantity;
        const req = errData.requestedQuantity ?? errData.error?.requestedQuantity ?? errData.error?.details?.requestedQuantity;
        const uom = errData.uom ?? errData.error?.uom ?? errData.error?.details?.uom ?? "";
        addToast(
          `Insufficient inventory. Available: ${avail != null ? Number(avail).toLocaleString() : "?"} ${uom}, Requested: ${req != null ? Number(req).toLocaleString() : "?"} ${uom}.`,
          "error"
        );
      } else {
        addToast(err?.response?.data?.message || err?.response?.data?.error?.message || err.message || "Failed to deduct inventory", "error");
      }
    } finally {
      setDeductingConsumptionId(null);
    }
  };

  const handleDeductAllInventory = async () => {
    if (!selectedOrderDetails?.id) return;
    setIsDeductingAll(true);
    try {
      await api.post(
        `/production/orders/${selectedOrderDetails.id}/deduct-inventory`,
        {}
      );
      addToast("All pending consumptions have been deducted from inventory lots!", "success");
      const updatedRes = await api.get(`/production/orders/${selectedOrderDetails.id}/raw-material-consumption`);
      setConsumptionDetails(updatedRes.data?.data || updatedRes.data);

      // Refresh inventory transactions (Task 17)
      const txRes = await api.get(`/production/orders/${selectedOrderDetails.id}/inventory-transactions`);
      const txs = txRes.data?.data?.transactions || txRes.data?.transactions || (Array.isArray(txRes.data?.data) ? txRes.data.data : []);
      setInventoryTransactions(txs);

      // Live refresh of availability, priority lots, allocation and reservation cards
      api.get(`/production/orders/${selectedOrderDetails.id}/raw-material-availability`)
        .then(r => setAvailabilityDetails(r.data?.data || r.data)).catch(() => {});
      api.get(`/production/orders/${selectedOrderDetails.id}/raw-material-lots/selection-priority`)
        .then(r => setLotSelectionPriority(r.data?.data || r.data)).catch(() => {});
      api.get(`/production/orders/${selectedOrderDetails.id}/raw-material-allocation`)
        .then(r => {
          const body = r.data;
          if (body.data?.allocations?.length > 0) {
            setAllocationDetails({
              processingOrderId: selectedOrderDetails.id,
              overallAllocationStatus: body.data.allocations.every(a => a.status === "ALLOCATED") ? "ALLOCATED" : "PARTIALLY_ALLOCATED",
              materials: body.data.allocations
            });
          }
        }).catch(() => {});
      api.get(`/production/orders/${selectedOrderDetails.id}/raw-material-reservation`)
        .then(r => {
          const body = r.data;
          if (body.data?.reservations?.length > 0) {
            setReservationDetails({
              processingOrderId: selectedOrderDetails.id,
              overallReservationStatus: body.data.reservations.every(res => res.status === "RESERVED") ? "RESERVED" : "PARTIALLY_RESERVED",
              materials: body.data.reservations
            });
          }
        }).catch(() => {});
    } catch (err) {
      console.error("Deduct all inventory error:", err);
      const errData = err?.response?.data;
      if (errData?.code === "INSUFFICIENT_INVENTORY" || errData?.error?.code === "INSUFFICIENT_INVENTORY") {
        const avail = errData.availableQuantity ?? errData.error?.availableQuantity ?? errData.error?.details?.availableQuantity;
        const req = errData.requestedQuantity ?? errData.error?.requestedQuantity ?? errData.error?.details?.requestedQuantity;
        const uom = errData.uom ?? errData.error?.uom ?? errData.error?.details?.uom ?? "";
        addToast(
          `Insufficient inventory. Available: ${avail != null ? Number(avail).toLocaleString() : "?"} ${uom}, Requested: ${req != null ? Number(req).toLocaleString() : "?"} ${uom}.`,
          "error"
        );
      } else {
        addToast(err?.response?.data?.message || err?.response?.data?.error?.message || err.message || "Failed to deduct all inventory", "error");
      }
    } finally {
      setIsDeductingAll(false);
    }
  };

  // Helper to format ISO to datetime-local string
  const formatDatetimeLocal = (d) => {
    const date = d ? new Date(d) : new Date();
    return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  };

  const authorizedCompanies = useMemo(() => {
    return (Array.isArray(companies) ? companies : []).filter((c) => c && c.id && c.id !== "CMP-01");
  }, [companies]);

  const getScopedCompanyStorageKey = useCallback(() => {
    if (typeof window === "undefined") return null;
    const tid = localStorage.getItem("maintenx_tenant_id");
    return tid ? `mx_po_selected_company_${tid}` : null;
  }, []);

  const persistSelectedCompanyId = useCallback((companyId) => {
    const key = getScopedCompanyStorageKey();
    if (!key) return;
    if (companyId) {
      sessionStorage.setItem(key, String(companyId));
    } else {
      sessionStorage.removeItem(key);
    }
  }, [getScopedCompanyStorageKey]);

  const resolveAuthorizedCompanyId = useCallback((list, currentId = "") => {
    if (!Array.isArray(list) || list.length === 0) return "";
    const validIds = new Set(list.map((c) => String(c.id)));
    if (currentId && validIds.has(String(currentId))) {
      return String(currentId);
    }
    const key = getScopedCompanyStorageKey();
    if (key) {
      const saved = sessionStorage.getItem(key);
      if (saved && validIds.has(String(saved))) {
        return String(saved);
      }
    }
    if (list.length === 1) {
      return String(list[0].id);
    }
    return "";
  }, [getScopedCompanyStorageKey]);

  const producibleSkus = useMemo(() => {
    if (!Array.isArray(skus)) return [];
    return skus.filter((s) => {
      const active = s.isActive !== false && s.is_active !== false;
      const cat = String(s.category || "").toUpperCase();
      return active && (cat === "FINISHED_GOODS" || cat === "SEMI_FINISHED" || cat === "FINISHED GOOD" || cat === "FINISHED GOODS");
    });
  }, [skus]);

  const resolveDefaultPlantId = useCallback(() => {
    const userPlantId = currentRole?.user?.plantId || currentRole?.user?.plant_id || "";
    if (userPlantId && plants.some((p) => String(p.id) === String(userPlantId) || String(p.plantId) === String(userPlantId))) {
      return String(userPlantId);
    }
    return plants.length === 1 ? String(plants[0].id) : "";
  }, [currentRole, plants]);

  const getInitialFormData = () => ({
    orderNumber: "",
    companyId: resolveAuthorizedCompanyId(authorizedCompanies),
    plantId: resolveDefaultPlantId(),
    parentProductionOrderId: "",
    apsScheduleId: "",
    skuId: producibleSkus[0]?.skuId || producibleSkus[0]?.id || "",
    bomId: "",
    recipeId: "",
    recipe: "",
    bom: "",
    lineId: "",
    orderType: "PROCESSING", // PROCESSING | PACKAGING
    targetQuantity: "",
    uom: producibleSkus[0]?.uom || "KG",
    priority: "NORMAL",
    status: "PLANNED",
    plannedStart: formatDatetimeLocal(new Date()),
    plannedEnd: formatDatetimeLocal(new Date(Date.now() + 8 * 3600000)),
    notes: ""
  });

  const [formData, setFormData] = useState(getInitialFormData());

  const [editFormData, setEditFormData] = useState({
    targetQuantity: 10000,
    uom: "Units",
    orderType: "PROCESSING",
    parentProductionOrderId: "",
    apsScheduleId: "",
    bomId: "",
    recipeId: "",
    recipe: "",
    bom: "",
    status: "PLANNED",
    priority: "NORMAL",
    plannedStart: "",
    plannedEnd: "",
    notes: ""
  });

  // Clear company, plant, SKU, and form state on user/tenant change
  const sessionKey = `${currentRole?.user?.id || ""}:${currentRole?.user?.tenantId || ""}`;
  useEffect(() => {
    setFormData(getInitialFormData());
  }, [sessionKey]);

  // Keep default companyId / plantId strictly aligned with authorized tenant master data (never override plantId from BOM/SKU)
  useEffect(() => {
    const nextCompanyId = resolveAuthorizedCompanyId(authorizedCompanies, formData.companyId);
    if (nextCompanyId !== formData.companyId) {
      setFormData((prev) => ({ ...prev, companyId: nextCompanyId }));
      persistSelectedCompanyId(nextCompanyId);
    }
    if (!formData.plantId) {
      const defPlant = resolveDefaultPlantId();
      if (defPlant) {
        setFormData((prev) => ({ ...prev, plantId: defPlant }));
      }
    }
    if (!formData.skuId && producibleSkus.length > 0) {
      setFormData((prev) => ({
        ...prev,
        skuId: producibleSkus[0].skuId || producibleSkus[0].id,
        uom: producibleSkus[0].uom || prev.uom
      }));
    }
    if (formData.orderType === "PROCESSING" && !formData.bomId && !formData.bom && !formData.recipe && availableBoms.length > 0) {
      const targetSkuId = formData.skuId || producibleSkus[0]?.skuId || producibleSkus[0]?.id;
      const defaultBom =
        availableBoms.find((b) => String(b.skuId || b.sku_id) === String(targetSkuId)) || availableBoms[0];
      if (defaultBom) {
        const bomSkuId = defaultBom.skuId || defaultBom.sku_id;
        setFormData((prev) => ({
          ...prev,
          bomId: defaultBom.id,
          bom: defaultBom.bomNumber || defaultBom.bom_number || defaultBom.name,
          recipeId: defaultBom.id,
          recipe: defaultBom.name || defaultBom.bomNumber,
          skuId: bomSkuId || prev.skuId,
          uom: defaultBom.batchUom || defaultBom.batch_uom || prev.uom,
        }));
      }
    }
  }, [authorizedCompanies, formData.companyId, resolveAuthorizedCompanyId, persistSelectedCompanyId, resolveDefaultPlantId, producibleSkus, availableBoms, formData.orderType, formData.bomId]);

  const getTarget = (o) => Number(o?.targetQuantity ?? o?.quantity ?? o?.targetQty ?? 1) || 1;

  const getProduced = (o) => {
    const explicit = Number(o?.producedQuantity ?? o?.producedQty ?? 0);
    if (explicit > 0) return explicit;

    if (o?.batches && o.batches.length > 0) {
      const batchVol = Number(o.batches[0].actualVolume || 0);
      if (batchVol > 0) return batchVol;
    }

    // Only recorded output counts — no estimated progress for running, completed or QA orders.
    return 0;
  };

  // Shown next to "Produced" and exported as the produced %: always the real produced / target ratio.
  const getProgress = (o) => {
    const prod = getProduced(o);
    const tgt = getTarget(o);
    return tgt > 0 ? Math.min(100, Math.round((prod / tgt) * 100)) : 0;
  };

  const getName = (o) => o?.productName || o?.sku?.name || o?.skuName || o?.orderNumber || "Production Order";
  const getCode = (o) => o?.productCode || o?.sku?.skuCode || o?.skuCode || o?.orderNumber || o?.id;
  const getLineName = (o) => {
    if (!o) return "";
    if (typeof o.line === "string") return o.line;
    if (o.line && typeof o.line === "object") return o.line.name || o.line.lineCode || o.line.code || o.line.id || "";
    if (typeof o.lineName === "string") return o.lineName;
    return String(o.line || "");
  };

  const filteredOrders = useMemo(() => {
    return productionOrders.filter((order) => {
      if (!order) return false;
      const name = String(getName(order) || "").toLowerCase();
      const id = String(order.id || "").toLowerCase();
      const orderNo = String(order.orderNumber || "").toLowerCase();
      const line = String(getLineName(order) || "").toLowerCase();
      const comp = String(order.companyName || "").toLowerCase();
      const plnt = String(order.plantName || "").toLowerCase();
      const q = (searchQuery || "").toLowerCase();

      const matchesSearch =
        id.includes(q) ||
        orderNo.includes(q) ||
        name.includes(q) ||
        line.includes(q) ||
        comp.includes(q) ||
        plnt.includes(q);

      const matchesStatus =
        statusFilter === "ALL" ||
        order.status === statusFilter ||
        (statusFilter === "Scheduled" && String(order.status || "").toLowerCase().includes("sched")) ||
        (statusFilter === "Running" && String(order.status || "").toLowerCase().includes("run")) ||
        (statusFilter === "Completed" && String(order.status || "").toLowerCase().includes("comp")) ||
        (statusFilter === "Paused" && String(order.status || "").toLowerCase().includes("pause"));

      const orderType = (order.orderType || "PROCESSING").toUpperCase();
      const matchesType =
        orderTypeFilter === "ALL" ||
        orderType === orderTypeFilter;

      return matchesSearch && matchesStatus && matchesType;
    });
  }, [productionOrders, searchQuery, statusFilter, orderTypeFilter]);

  const handleOpenAddModal = () => {
    const initial = getInitialFormData();
    if (initial.orderType === "PROCESSING" && !initial.bomId && availableBoms.length > 0) {
      const defaultBom =
        availableBoms.find((b) => String(b.skuId || b.sku_id) === String(initial.skuId)) || availableBoms[0];
      if (defaultBom) {
        const bomSkuId = defaultBom.skuId || defaultBom.sku_id;
        initial.bomId = defaultBom.id;
        initial.bom = defaultBom.bomNumber || defaultBom.bom_number || defaultBom.name;
        initial.recipeId = defaultBom.id;
        initial.recipe = defaultBom.name || defaultBom.bomNumber;
        initial.skuId = bomSkuId || initial.skuId;
        initial.uom = defaultBom.batchUom || defaultBom.batch_uom || initial.uom;
      }
    }
    setFormData(initial);
    setIsAddModalOpen(true);
  };

  const handleAddSubmit = async (e) => {
    e.preventDefault();

    // 1. SKU validation
    if (!formData.skuId) {
      addToast("Please select a Product SKU", "warning");
      return;
    }

    // 2. Quantity validation
    const qty = Number(formData.targetQuantity);
    if (isNaN(qty) || qty <= 0) {
      addToast("Target Quantity must be greater than 0", "warning");
      return;
    }

    // 3. Planned dates validation (planned_end > planned_start)
    const startMs = new Date(formData.plannedStart).getTime();
    const endMs = new Date(formData.plannedEnd).getTime();
    if (isNaN(startMs) || isNaN(endMs) || endMs <= startMs) {
      addToast("Planned End date/time must be greater than Planned Start", "warning");
      return;
    }

      const selectedBomForPlant = availableBoms.find((b) => String(b.id) === String(formData.bomId));
      const bomSkuId = selectedBomForPlant?.skuId || selectedBomForPlant?.sku_id || selectedBomForPlant?.finishedSkuId;
      const bomSku = selectedBomForPlant
        ? skus.find((s) => (s.skuId || s.id) === bomSkuId)
        : skus.find((s) => (s.skuId || s.id) === formData.skuId);
      const resolvedPlantId =
        selectedBomForPlant?.plantId ||
        selectedBomForPlant?.plant_id ||
        bomSku?.plantId ||
        bomSku?.plant_id ||
        formData.plantId ||
        undefined;

      const isProcessing = (formData.orderType || "PROCESSING").toUpperCase() === "PROCESSING";
      const hasRecipeOrBom = Boolean(
        formData.bomId || formData.recipeId || formData.bom?.trim() || formData.recipe?.trim()
      );

      const orderPayload = {
        orderNumber: formData.orderNumber?.trim() || undefined,
        companyId: formData.companyId || undefined,
        plantId: resolvedPlantId,
      parentProductionOrderId: formData.parentProductionOrderId?.trim() || undefined,
      apsScheduleId: isProcessing ? (formData.apsScheduleId?.trim() || undefined) : undefined,
      skuId: formData.skuId,
      bomId: isProcessing ? (formData.bomId || undefined) : undefined,
      recipeId: isProcessing ? (formData.recipeId || undefined) : undefined,
      recipe: isProcessing ? (formData.recipe?.trim() || undefined) : undefined,
      bom: isProcessing ? (formData.bom?.trim() || undefined) : undefined,
      lineId: formData.lineId || undefined,
      orderType: isProcessing ? "PROCESSING" : "PACKAGING",
      quantity: qty,
      targetQuantity: qty,
      uom: formData.uom?.trim() || "Units",
      priority: formData.priority || "NORMAL",
      status: formData.status || "PLANNED",
      plannedStart: new Date(formData.plannedStart).toISOString(),
      plannedEnd: new Date(formData.plannedEnd).toISOString(),
      notes: formData.notes?.trim() || undefined
    };

    setIsCreatingOrder(true);
    try {
      if (isProcessing && hasRecipeOrBom) {
        await productionService.createProcessingOrder(orderPayload);
      } else {
        await productionService.createOrder(orderPayload);
      }
      await loadOrders();

      addToast(`Production Order "${orderPayload.orderNumber}" (${orderPayload.orderType}) created successfully!`, "success");
      setIsAddModalOpen(false);
    } catch (err) {
      console.error("Create order failed:", err);
      addToast(
        err?.response?.data?.error?.message ||
          err?.response?.data?.message ||
          err?.data?.error?.message ||
          err?.data?.message ||
          err.message ||
          "Failed to create Production Order",
        "error"
      );
    } finally {
      setIsCreatingOrder(false);
    }
  };

  const handleOpenEditModal = (order) => {
    setEditingOrder(order);
    setEditFormData({
      targetQuantity: getTarget(order),
      uom: order.uom || order.unit || "Units",
      orderType: order.orderType || "PROCESSING",
      parentProductionOrderId: order.parentProductionOrderId || "",
      apsScheduleId: order.apsScheduleId || "",
      bomId: order.bomId || "",
      bom: order.bom || order.bomNumber || "",
      recipeId: order.recipeId || "",
      recipe: order.recipe || order.bomName || "",
      status: order.status || "PLANNED",
      priority: order.priority || "NORMAL",
      plannedStart: order.plannedStart ? formatDatetimeLocal(order.plannedStart) : formatDatetimeLocal(new Date()),
      plannedEnd: order.plannedEnd ? formatDatetimeLocal(order.plannedEnd) : formatDatetimeLocal(new Date(Date.now() + 8 * 3600000)),
      notes: order.notes || ""
    });
    setIsEditModalOpen(true);
  };

  const handleEditSubmit = async (e) => {
    e.preventDefault();
    if (!editingOrder) return;

    const qty = Number(editFormData.targetQuantity);
    if (isNaN(qty) || qty <= 0) {
      addToast("Quantity must be greater than 0", "warning");
      return;
    }

    if (editFormData.plannedStart && editFormData.plannedEnd) {
      const s = new Date(editFormData.plannedStart).getTime();
      const end = new Date(editFormData.plannedEnd).getTime();
      if (end <= s) {
        addToast("Planned End must be after Planned Start", "warning");
        return;
      }
    }

    try {
      const payload = {
        quantity: qty,
        targetQuantity: qty,
        uom: editFormData.uom?.trim() || "Units",
        orderType: editFormData.orderType,
        parentProductionOrderId: editFormData.parentProductionOrderId?.trim() || null,
        apsScheduleId: editFormData.apsScheduleId?.trim() || null,
        bomId: editFormData.bomId || undefined,
        bom: editFormData.bom?.trim() || undefined,
        recipeId: editFormData.recipeId || undefined,
        recipe: editFormData.recipe?.trim() || undefined,
        status: editFormData.status,
        priority: editFormData.priority,
        plannedStart: editFormData.plannedStart ? new Date(editFormData.plannedStart).toISOString() : undefined,
        plannedEnd: editFormData.plannedEnd ? new Date(editFormData.plannedEnd).toISOString() : undefined,
        notes: editFormData.notes?.trim() || ""
      };

      if (updateProductionOrder) {
        await updateProductionOrder(editingOrder.id, payload);
      } else {
        await productionService.updateOrder(editingOrder.id, payload);
      }

      await loadOrders();
      if (selectedOrderDetails && (selectedOrderDetails.id === editingOrder.id || selectedOrderDetails.orderNumber === editingOrder.orderNumber)) {
        setSelectedOrderDetails((prev) => ({ ...prev, ...payload }));
      }

      addToast(`Order "${editingOrder.orderNumber || editingOrder.id}" updated successfully!`, "success");
      setIsEditModalOpen(false);
      setEditingOrder(null);
    } catch (err) {
      console.error("Update order failed:", err);
      addToast(err?.response?.data?.message || err.message || "Failed to update Production Order", "error");
    }
  };

  const handleExportCSV = () => {
    const headers = "Order ID,Order Type,Company,Plant,Product SKU,Line,Target Qty,UOM,Produced Qty,Progress %,Planned Start,Planned End,Status\n";
    const rows = filteredOrders
      .map((o) => {
        const prod = getProduced(o);
        const tgt = getTarget(o);
        const pct = getProgress(o);
        return `"${o.orderNumber || o.id}","${o.orderType || 'PROCESSING'}","${o.companyName || ''}","${o.plantName || ''}","${getName(o)}","${getLineName(o)}",${tgt},"${o.uom || 'Units'}",${prod},${pct},"${o.plannedStart || ''}","${o.plannedEnd || ''}","${o.status || ''}"`;
      })
      .join("\n");
    const blob = new Blob([headers + rows], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Production_Orders_${new Date().toISOString().substring(0, 10)}.csv`;
    a.click();
    addToast("Production orders exported to CSV.", "info");
  };

  const handleDeleteOrder = async (order) => {
    const orderLabel = order.orderNumber || order.id;
    if (window.confirm(`Are you sure you want to delete Production Order "${orderLabel}"?`)) {
      try {
        if (deleteProductionOrder) {
          await deleteProductionOrder(order.id);
        } else {
          await productionService.deleteOrder(order.id);
        }
        await loadOrders();
        addToast(`Production Order "${orderLabel}" deleted successfully.`, "success");
      } catch (err) {
        addToast(`Failed to delete order: ${err.message}`, "error");
      }
    }
  };

  const processingCount = productionOrders.filter((o) => (o.orderType || "PROCESSING").toUpperCase() === "PROCESSING").length;
  const packagingCount = productionOrders.filter((o) => (o.orderType || "").toUpperCase() === "PACKAGING").length;
  const runningCount = productionOrders.filter((o) => (o.status || "").toLowerCase().includes("run")).length;
  const completedCount = productionOrders.filter((o) => (o.status || "").toLowerCase().includes("comp")).length;
  const inQueueCount = productionOrders.filter((o) => (o.status || "").toLowerCase().includes("qa") || (o.status || "").toLowerCase().includes("sched") || (o.status || "").toLowerCase().includes("plan")).length;
  const totalVolume = productionOrders.reduce((sum, o) => sum + getProduced(o), 0);
  const totalTargetVolume = productionOrders.reduce((sum, o) => sum + getTarget(o), 0);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px", width: "100%", maxWidth: "1280px", margin: "0 auto", minWidth: 0 }}>
      {/* Header */}
      <div ref={useRef(null)} style={{ display: "none" }} />
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "12px", width: "100%" }}>
        <div style={{ minWidth: "240px", flex: 1 }}>
          <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
            <h1 style={{ fontSize: "clamp(18px, 4vw, 24px)", fontWeight: 800, color: "var(--text-primary)", letterSpacing: "-0.3px", lineHeight: 1.2 }}>
              Production Orders
            </h1>
            <Badge variant="cyan">{productionOrders.length} Total Orders</Badge>
          </div>
          <p style={{ margin: "4px 0 0 0", fontSize: "12px", color: "var(--text-muted)" }}>
            Create and track Processing &amp; Packaging orders across your plant lines.
          </p>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
          <Button variant="secondary" icon={RefreshCw} onClick={loadOrders} style={{ fontSize: "12px", padding: "7px 12px" }}>
            Refresh
          </Button>
          <Button variant="secondary" icon={Download} onClick={handleExportCSV} style={{ fontSize: "12px", padding: "7px 12px" }}>
            Export CSV
          </Button>
          <Button variant="primary" icon={Plus} onClick={handleOpenAddModal} style={{ fontSize: "12px", padding: "7px 14px", fontWeight: 700 }}>
            + New Production Order
          </Button>
        </div>
      </div>

      {/* KPI Tickers */}
      <div
        className="kpi-grid-responsive grid-4"
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 200px), 1fr))",
          gap: "12px",
          width: "100%",
          minWidth: 0
        }}
      >
        <div
          style={{
            borderRadius: "10px",
            outline: orderTypeFilter === "PROCESSING" ? "2px solid #8B5CF6" : "2px solid transparent",
            outlineOffset: "2px",
            transition: "outline-color 0.15s ease"
          }}
        >
          <StatCard
            title="Processing Orders"
            value={processingCount.toString()}
            unit="Batch Prep"
            trend={{
              value: `${processingCount} processing orders`,
              isPositive: true,
              text: ""
            }}
            icon={Layers}
            colorVariant="purple"
            onClick={() => {
              setStatusFilter("ALL");
              setOrderTypeFilter((prev) => (prev === "PROCESSING" ? "ALL" : "PROCESSING"));
              document.getElementById("pm-orders-table")?.scrollIntoView({ behavior: "smooth", block: "start" });
            }}
          />
        </div>
        <div
          style={{
            borderRadius: "10px",
            outline: orderTypeFilter === "PACKAGING" ? "2px solid #D97706" : "2px solid transparent",
            outlineOffset: "2px",
            transition: "outline-color 0.15s ease"
          }}
        >
          <StatCard
            title="Packaging Orders"
            value={packagingCount.toString()}
            unit="Packing"
            trend={{
              value: `${packagingCount} packaging orders`,
              isPositive: true,
              text: ""
            }}
            icon={Boxes}
            colorVariant="amber"
            onClick={() => {
              setStatusFilter("ALL");
              setOrderTypeFilter((prev) => (prev === "PACKAGING" ? "ALL" : "PACKAGING"));
              document.getElementById("pm-orders-table")?.scrollIntoView({ behavior: "smooth", block: "start" });
            }}
          />
        </div>
        <div
          style={{
            borderRadius: "10px",
            outline: statusFilter === "RUNNING" ? "2px solid #059669" : "2px solid transparent",
            outlineOffset: "2px",
            transition: "outline-color 0.15s ease"
          }}
        >
          <StatCard
            title="Active Runs"
            value={runningCount.toString()}
            unit="Running Now"
            trend={{
              value: runningCount > 0 ? `${runningCount} orders in progress` : `${inQueueCount} queued/planned`,
              isPositive: runningCount > 0,
              text: ""
            }}
            icon={TrendingUp}
            colorVariant="emerald"
            onClick={() => {
              setOrderTypeFilter("ALL");
              setStatusFilter((prev) => (prev === "RUNNING" ? "ALL" : "RUNNING"));
              document.getElementById("pm-orders-table")?.scrollIntoView({ behavior: "smooth", block: "start" });
            }}
          />
        </div>
        <div style={{ borderRadius: "10px", outline: "2px solid transparent", outlineOffset: "2px" }}>
          <StatCard
            title="Total Output"
            value={totalVolume.toLocaleString()}
            unit="Units Produced"
            trend={{
              value: `Target: ${totalTargetVolume.toLocaleString()} units`,
              isPositive: totalVolume > 0,
              text: ""
            }}
            icon={CheckCircle2}
            colorVariant="cyan"
            onClick={() => {
              setOrderTypeFilter("ALL");
              setStatusFilter("ALL");
              document.getElementById("pm-orders-table")?.scrollIntoView({ behavior: "smooth", block: "start" });
            }}
          />
        </div>
      </div>

      {/* Main Table Card */}
      <div id="pm-orders-table" style={{ scrollMarginTop: "16px" }}>
      <Card style={{ padding: "18px", minWidth: 0, width: "100%", boxSizing: "border-box" }}>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", alignItems: "center", marginBottom: "16px", justifyContent: "space-between" }}>
          {/* Search */}
          <div style={{ position: "relative", minWidth: "240px", flex: 1 }}>
            <Search size={15} color="var(--text-muted)" style={{ position: "absolute", left: "10px", top: "50%", transform: "translateY(-50%)" }} />
            <input
              type="text"
              aria-label="Search production orders"
              placeholder="Search by order #, SKU, company, plant, line..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="form-input"
              style={{ paddingLeft: "32px", height: "36px", fontSize: "12px", backgroundColor: "#FFFFFF" }}
            />
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
            {/* Order Type Filter */}
            <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
              <label htmlFor="po-type-filter" style={{ fontSize: "12px", color: "var(--text-muted)", fontWeight: 700 }}>Type:</label>
              <select
                id="po-type-filter"
                className="form-select"
                style={{ height: "36px", minWidth: "130px", fontSize: "12px", backgroundColor: "#FFFFFF" }}
                value={orderTypeFilter}
                onChange={(e) => setOrderTypeFilter(e.target.value)}
              >
                <option value="ALL">All Types</option>
                <option value="PROCESSING">Processing</option>
                <option value="PACKAGING">Packaging</option>
              </select>
            </div>

            {/* Status Filter */}
            <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
              <label htmlFor="po-status-filter" style={{ fontSize: "12px", color: "var(--text-muted)", fontWeight: 700 }}>Status:</label>
              <select
                id="po-status-filter"
                className="form-select"
                style={{ height: "36px", minWidth: "130px", fontSize: "12px", backgroundColor: "#FFFFFF" }}
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <option value="ALL">All Statuses</option>
                <option value="PLANNED">Planned</option>
                <option value="SCHEDULED">Scheduled</option>
                <option value="RELEASED">Released</option>
                <option value="RUNNING">Running</option>
                <option value="PAUSED">Paused</option>
                <option value="QA_PENDING">QA Pending</option>
                <option value="COMPLETED">Completed</option>
              </select>
            </div>
          </div>
        </div>

        <div className="data-table-container" style={{ width: "100%", overflowX: "auto", WebkitOverflowScrolling: "touch", display: "block" }}>
          <table className="data-table" style={{ width: "100%", minWidth: "850px" }}>
            <thead>
              <tr>
                <th>Order Number</th>
                <th>Type</th>
                <th>Product SKU</th>
                <th>Company & Plant</th>
                <th>Line</th>
                <th>Quantity & UOM</th>
                <th>Planned Window</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredOrders.length === 0 ? (
                <tr>
                  <td colSpan={9} style={{ textAlign: "center", padding: "40px 16px", color: "var(--text-secondary)" }}>
                    <div style={{ fontWeight: 700, fontSize: "14px", color: "var(--text-primary)", marginBottom: "4px" }}>
                      No Production Orders Found
                    </div>
                    <div style={{ fontSize: "12px", color: "var(--text-muted)", marginBottom: "14px" }}>
                      {searchQuery || statusFilter !== "ALL" || orderTypeFilter !== "ALL"
                        ? "Try clearing your filters or search keywords."
                        : "Ready to create your first processing or packaging order."}
                    </div>
                    <button
                      type="button"
                      onClick={handleOpenAddModal}
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "6px",
                        padding: "7px 14px",
                        borderRadius: "6px",
                        fontSize: "12px",
                        fontWeight: 700,
                        backgroundColor: "#C89547",
                        color: "#261603",
                        border: "1px solid #E8C182",
                        cursor: "pointer"
                      }}
                    >
                      <Plus size={14} /> Create First Production Order
                    </button>
                  </td>
                </tr>
              ) : (
                filteredOrders.map((o) => {
                  const prod = getProduced(o);
                  const tgt = getTarget(o);
                  const pct = getProgress(o);
                  const isRunning = (o.status || "").toLowerCase().includes("run");
                  const isCompleted = (o.status || "").toLowerCase().includes("comp");
                  const orderType = (o.orderType || "PROCESSING").toUpperCase();

                  const startDate = o.plannedStart ? new Date(o.plannedStart).toLocaleDateString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }) : "—";
                  const endDate = o.plannedEnd ? new Date(o.plannedEnd).toLocaleDateString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }) : "—";

                  return (
                    <tr key={o.id || o.orderNumber}>
                      <td>
                        <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                          <span style={{ fontWeight: 800, color: "#8C5B23", fontFamily: "var(--font-mono)" }}>
                            {o.orderNumber || o.id}
                          </span>
                          {Number(o.childCount) > 0 && (
                            <span style={{ fontSize: "10px", fontWeight: 700, padding: "1px 6px", borderRadius: "4px", backgroundColor: "#EFF6FF", color: "#1D4ED8", border: "1px solid #BFDBFE" }} title={`Parent of ${o.childCount} child order(s)`}>
                              Parent ({o.childCount})
                            </span>
                          )}
                        </div>
                        {o.parentOrderNumber ? (
                          <div style={{ fontSize: "11px", color: "#6B7280", marginTop: "2px", display: "flex", alignItems: "center", gap: "3px" }}>
                            <span style={{ color: "#9CA3AF" }}>↳</span> Child of <strong style={{ color: "var(--text-primary)", fontFamily: "var(--font-mono)" }}>{o.parentOrderNumber}</strong>
                          </div>
                        ) : o.createdAt ? (
                          <span style={{ fontSize: "10px", color: "var(--text-muted)" }}>
                            {new Date(o.createdAt).toLocaleDateString([], { month: "short", day: "numeric" })}
                          </span>
                        ) : null}
                      </td>
                      <td>
                        <Badge variant={orderType === "PROCESSING" ? "purple" : "amber"}>
                          {orderType}
                        </Badge>
                        <div style={{ fontSize: "10px", color: "var(--text-muted)", marginTop: "4px", whiteSpace: "nowrap", fontFamily: "var(--font-mono)" }}>
                          {orderType === "PROCESSING" ? "RM → Proc → WIP" : "WIP → Pack → FG"}
                        </div>
                      </td>
                      <td>
                        <div style={{ fontWeight: 700, color: "var(--text-primary)" }}>{getName(o)}</div>
                        <span style={{ fontSize: "11px", color: "var(--text-muted)", fontFamily: "var(--font-mono)" }}>
                          {getCode(o)}
                        </span>
                        {(o.recipe || o.bom) && (
                          <div style={{ fontSize: "10px", color: "#8B6914", display: "flex", gap: "6px", marginTop: "2px", flexWrap: "wrap" }}>
                            {o.recipe && <span title="Recipe Formula">Formula: {o.recipe}</span>}
                            {o.bom && <span title="Master BOM">({o.bom})</span>}
                          </div>
                        )}
                      </td>
                      <td>
                        <div style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-primary)" }}>
                          {o.plantName || "Main Plant"}
                        </div>
                        <span style={{ fontSize: "11px", color: "var(--text-muted)" }}>
                          {o.companyName || "—"}
                        </span>
                      </td>
                      <td>
                        <span style={{ fontSize: "12px", color: "var(--text-secondary)", fontWeight: 600 }}>
                          {getLineName(o) || "—"}
                        </span>
                        {o.apsScheduleId && (
                          <div style={{ marginTop: "2px" }}>
                            <span style={{ fontSize: "10px", fontWeight: 700, padding: "1px 6px", borderRadius: "4px", backgroundColor: "#F5F3FF", color: "#6D28D9", border: "1px solid #DDD6FE" }} title={`Linked to APS Schedule (${o.apsSchedule?.lineName || 'Finite Schedule'})`}>
                              APS Scheduled
                            </span>
                          </div>
                        )}
                      </td>
                      <td>
                        <div style={{ fontFamily: "var(--font-mono)", fontWeight: 700, color: "var(--text-primary)" }}>
                          {tgt.toLocaleString()} <span style={{ fontSize: "11px", fontWeight: 500, color: "var(--text-muted)" }}>{o.uom || o.unit || "Units"}</span>
                        </div>
                        {prod > 0 && (
                          <div style={{ fontSize: "10px", color: "#059669", fontFamily: "var(--font-mono)" }}>
                            Produced: {prod.toLocaleString()} ({pct}%)
                          </div>
                        )}
                      </td>
                      <td>
                        <div style={{ fontSize: "11px", color: "var(--text-secondary)" }}>
                          <span>{startDate}</span>
                          <span style={{ color: "var(--text-muted)", margin: "0 4px" }}>➔</span>
                          <span>{endDate}</span>
                        </div>
                      </td>
                      <td>
                        <Badge
                          variant={
                            (o.status || "").toLowerCase().includes("run") || o.status === "In Progress"
                              ? "emerald"
                              : o.status === "Completed" || o.status === "Released"
                              ? "cyan"
                              : o.status === "QA Pending" || o.status === "QA_PENDING"
                              ? "purple"
                              : o.status === "Scheduled" || o.status === "SCHEDULED"
                              ? "blue"
                              : o.status === "Planned" || o.status === "PLANNED"
                              ? "slate"
                              : "amber"
                          }
                        >
                          {o.status || "PLANNED"}
                        </Badge>
                      </td>
                      <td>
                        <div style={{ display: "flex", gap: "6px", alignItems: "center" }}>
                          <button
                            onClick={() => setSelectedOrderDetails(o)}
                            title="View Full Production Order Details"
                            style={{
                              padding: "4px 8px",
                              borderRadius: "6px",
                              fontSize: "11px",
                              fontWeight: 700,
                              backgroundColor: "var(--bg-card-subtle)",
                              color: "var(--text-primary)",
                              border: "1px solid var(--border-subtle)",
                              cursor: "pointer",
                              display: "inline-flex",
                              alignItems: "center",
                              gap: "4px"
                            }}
                          >
                            <Eye size={12} /> View
                          </button>

                          <button
                            onClick={() => handleOpenEditModal(o)}
                            title="Edit Production Order"
                            style={{
                              padding: "4px 8px",
                              borderRadius: "6px",
                              fontSize: "11px",
                              fontWeight: 700,
                              backgroundColor: "rgba(200, 149, 71, 0.12)",
                              color: "#8C5B23",
                              border: "1px solid rgba(200, 149, 71, 0.3)",
                              cursor: "pointer",
                              display: "inline-flex",
                              alignItems: "center",
                              gap: "4px"
                            }}
                          >
                            <Edit3 size={12} /> Edit
                          </button>

                          {(o.status === "Planned" || o.status === "PLANNED") && (
                            <button
                              onClick={async () => {
                                await updateOrderStatus(o.id, "SCHEDULED");
                                await loadOrders();
                                addToast(`Order ${o.orderNumber || o.id} scheduled!`, "info");
                              }}
                              style={{
                                padding: "4px 8px",
                                borderRadius: "6px",
                                fontSize: "11px",
                                fontWeight: 700,
                                backgroundColor: "rgba(59, 130, 246, 0.1)",
                                color: "#2563EB",
                                border: "1px solid rgba(59, 130, 246, 0.3)",
                                cursor: "pointer"
                              }}
                            >
                              Schedule
                            </button>
                          )}

                          {(o.status === "Scheduled" || o.status === "SCHEDULED") && (
                            <button
                              onClick={async () => {
                                await updateOrderStatus(o.id, "RELEASED");
                                await loadOrders();
                                addToast(`Order ${o.orderNumber || o.id} released!`, "info");
                              }}
                              style={{
                                padding: "4px 8px",
                                borderRadius: "6px",
                                fontSize: "11px",
                                fontWeight: 700,
                                backgroundColor: "rgba(139, 92, 246, 0.1)",
                                color: "#7C3AED",
                                border: "1px solid rgba(139, 92, 246, 0.3)",
                                cursor: "pointer"
                              }}
                            >
                              Release
                            </button>
                          )}

                          {(o.status === "RELEASED" || o.status === "Released" || o.status === "PAUSED") && (
                            <button
                              onClick={async () => {
                                await updateOrderStatus(o.id, "RUNNING");
                                await loadOrders();
                                addToast(`Order ${o.orderNumber || o.id} is now Running!`, "success");
                              }}
                              style={{
                                padding: "4px 8px",
                                borderRadius: "6px",
                                fontSize: "11px",
                                fontWeight: 700,
                                background: "linear-gradient(180deg, #E2B670 0%, #C89547 100%)",
                                color: "#261603",
                                border: "1px solid #E8C182",
                                cursor: "pointer",
                                display: "inline-flex",
                                alignItems: "center",
                                gap: "4px"
                              }}
                            >
                              <Play size={12} /> Start
                            </button>
                          )}

                          <button
                            onClick={() => handleDeleteOrder(o)}
                            title="Delete Production Order"
                            style={{
                              padding: "4px 8px",
                              borderRadius: "6px",
                              fontSize: "11px",
                              fontWeight: 700,
                              backgroundColor: "rgba(239, 68, 68, 0.08)",
                              color: "#DC2626",
                              border: "1px solid rgba(239, 68, 68, 0.25)",
                              cursor: "pointer",
                              display: "inline-flex",
                              alignItems: "center"
                            }}
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </Card>
      </div>

      {/* CREATE PRODUCTION ORDER MODAL */}
      {isAddModalOpen && (
        <div className="modal-backdrop" onClick={() => setIsAddModalOpen(false)}>
          <div className="modal-content" style={{ maxWidth: "600px", margin: "16px" }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 20px", borderBottom: "1px solid var(--border-subtle)", backgroundColor: "var(--bg-card-subtle)" , flexWrap: "wrap", gap: "10px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <Layers size={18} color="#C89547" />
                <h2 style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
                  Create Production Order
                </h2>
              </div>
              <button onClick={() => setIsAddModalOpen(false)} style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer" }}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleAddSubmit} style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "14px", maxHeight: "82vh", overflowY: "auto" }}>
              {/* Order Number & Order Type */}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
                <div>
                  <label className="form-label">Order Number *</label>
                  <input
                    type="text"
                    required
                    value={formData.orderNumber}
                    onChange={(e) => setFormData({ ...formData, orderNumber: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF", fontFamily: "var(--font-mono)", fontWeight: 700 }}
                  />
                </div>

                <div>
                  <label className="form-label">Order Type *</label>
                  <div style={{ display: "flex", gap: "6px", height: "38px" }}>
                    <button
                      type="button"
                      onClick={() => setFormData({ ...formData, orderType: "PROCESSING" })}
                      style={{
                        flex: 1,
                        borderRadius: "6px",
                        fontSize: "12px",
                        fontWeight: 700,
                        backgroundColor: formData.orderType === "PROCESSING" ? "rgba(139, 92, 246, 0.15)" : "#F3F4F6",
                        color: formData.orderType === "PROCESSING" ? "#7C3AED" : "var(--text-muted)",
                        border: formData.orderType === "PROCESSING" ? "2px solid #8B5CF6" : "1px solid var(--border-subtle)",
                        cursor: "pointer",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        gap: "4px"
                      }}
                    >
                      <Layers size={14} /> Processing
                    </button>
                    <button
                      type="button"
                      onClick={() => setFormData({
                        ...formData,
                        orderType: "PACKAGING",
                        apsScheduleId: "",
                        bomId: "",
                        recipeId: "",
                        bom: "",
                        recipe: ""
                      })}
                      style={{
                        flex: 1,
                        borderRadius: "6px",
                        fontSize: "12px",
                        fontWeight: 700,
                        backgroundColor: formData.orderType === "PACKAGING" ? "rgba(200, 149, 71, 0.15)" : "#F3F4F6",
                        color: formData.orderType === "PACKAGING" ? "#8C5B23" : "var(--text-muted)",
                        border: formData.orderType === "PACKAGING" ? "2px solid #C89547" : "1px solid var(--border-subtle)",
                        cursor: "pointer",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        gap: "4px"
                      }}
                    >
                      <Boxes size={14} /> Packaging
                    </button>
                  </div>
                </div>
              </div>

              {/* Company & Plant */}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
                <div>
                  <label className="form-label">Company / Legal Entity</label>
                  <select
                    className="form-select"
                    value={formData.companyId}
                    onChange={(e) => {
                      const val = e.target.value;
                      setFormData({ ...formData, companyId: val });
                      persistSelectedCompanyId(val);
                    }}
                    disabled={companiesLoaded && authorizedCompanies.length === 0}
                    style={{ backgroundColor: "#FFFFFF" }}
                  >
                    {authorizedCompanies.length === 0 ? (
                      <option value="">
                        {companiesLoaded ? "-- No company assigned to your organization --" : "-- Loading authorized companies... --"}
                      </option>
                    ) : authorizedCompanies.length === 1 ? (
                      authorizedCompanies.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name || c.code}
                        </option>
                      ))
                    ) : (
                      <>
                        <option value="">-- Select Authorized Company --</option>
                        {authorizedCompanies.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name || c.code}
                          </option>
                        ))}
                      </>
                    )}
                  </select>
                  {companiesLoaded && authorizedCompanies.length === 0 && (
                    <p style={{ margin: "4px 0 0 0", fontSize: "11px", color: "#B45309" }}>
                      No company record is assigned to your organization yet. No unrelated company has been selected.
                    </p>
                  )}
                </div>

                <div>
                  <label className="form-label">Plant / Facility *</label>
                  <select
                    className="form-select"
                    value={formData.plantId}
                    onChange={(e) => setFormData({ ...formData, plantId: e.target.value })}
                    style={{ backgroundColor: "#FFFFFF" }}
                    required
                  >
                    <option value="">-- Select Plant --</option>
                    {plants.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name || p.code} ({p.city || p.code})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Master SKU */}
              <div>
                <label className="form-label">Product SKU (from Database) *</label>
                <select
                  className="form-select"
                  value={formData.skuId}
                  onChange={(e) => {
                    const val = e.target.value;
                    const picked = skus.find((s) => (s.skuId || s.id) === val);
                    const pickedPlantId = picked?.plantId || picked?.plant_id;
                    const matchedBom = availableBoms.find((b) => String(b.skuId || b.sku_id) === String(val));
                    setFormData((prev) => ({
                      ...prev,
                      skuId: val,
                      plantId:
                        matchedBom?.plantId ||
                        matchedBom?.plant_id ||
                        pickedPlantId ||
                        prev.plantId,
                      uom:
                        matchedBom?.batchUom ||
                        matchedBom?.batch_uom ||
                        picked?.uom ||
                        prev.uom ||
                        "Units",
                      ...(prev.orderType === "PROCESSING" && matchedBom
                        ? {
                            bomId: matchedBom.id,
                            bom: matchedBom.bomNumber || matchedBom.bom_number || matchedBom.name,
                            recipeId: matchedBom.id,
                            recipe: matchedBom.name || matchedBom.bomNumber,
                          }
                        : {}),
                    }));
                  }}
                  style={{ backgroundColor: "#FFFFFF" }}
                  required
                >
                  <option value="">-- Choose Product SKU from Database --</option>
                  {skus.map((s) => (
                    <option key={s.skuId || s.id} value={s.skuId || s.id}>
                      {s.skuCode || s.code} — {s.name} {s.uom ? `(${s.uom})` : ""}
                    </option>
                  ))}
                </select>
              </div>

              {/* Parent Production Order (Hierarchy) */}
              <div>
                <label className="form-label">Parent Production Order (Optional)</label>
                <select
                  className="form-select"
                  value={formData.parentProductionOrderId}
                  onChange={(e) => setFormData({ ...formData, parentProductionOrderId: e.target.value })}
                  style={{ backgroundColor: "#FFFFFF" }}
                >
                  <option value="">— Standalone Order (No Parent) —</option>
                  {productionOrders.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.orderNumber} ({p.orderType || 'PROCESSING'}) — {getName(p)} [{getTarget(p).toLocaleString()} {p.uom || 'Units'}]
                    </option>
                  ))}
                </select>
                <span style={{ fontSize: "11px", color: "var(--text-muted)" }}>
                  Link this order as a Child (e.g. Processing Child under master order)
                </span>
              </div>

              {/* APS Planning Schedule (Finite Schedule Linkage) */}
              {formData.orderType === "PROCESSING" && (
                <div>
                  <label className="form-label">APS Planning Schedule (Optional Link)</label>
                  <select
                    className="form-select"
                    value={formData.apsScheduleId}
                    onChange={(e) => {
                      const selectedId = e.target.value;
                      const selectedAps = liveApsSchedules.find(s => String(s.id) === String(selectedId) || String(s.scheduleId) === String(selectedId));
                      if (selectedAps) {
                        setFormData(prev => ({
                          ...prev,
                          apsScheduleId: selectedAps.id || selectedAps.scheduleId,
                          lineId: selectedAps.lineId || selectedAps.line_id || prev.lineId,
                          skuId: selectedAps.skuId || selectedAps.sku_id || prev.skuId,
                          targetQuantity: selectedAps.quantity || selectedAps.targetQuantity || prev.targetQuantity,
                          plannedStart: selectedAps.startTime ? formatDatetimeLocal(selectedAps.startTime) : prev.plannedStart,
                          plannedEnd: selectedAps.endTime ? formatDatetimeLocal(selectedAps.endTime) : prev.plannedEnd,
                        }));
                      } else {
                        setFormData(prev => ({ ...prev, apsScheduleId: "" }));
                      }
                    }}
                    style={{ backgroundColor: "#FFFFFF" }}
                  >
                    <option value="">— Direct Order (No APS Schedule Linked) —</option>
                    {liveApsSchedules.map((aps) => {
                      const lineName = lines.find(l => (l.lineId || l.id) === (aps.lineId || aps.line_id))?.name || aps.lineName || "Line";
                      const skuName = skus.find(s => (s.skuId || s.id) === (aps.skuId || aps.sku_id))?.name || aps.productName || "Product";
                      const qty = Number(aps.quantity || aps.targetQuantity || 0).toLocaleString();
                      return (
                        <option key={aps.id || aps.scheduleId} value={aps.id || aps.scheduleId}>
                          {aps.scheduleId || 'APS'} • {lineName} • {skuName} ({qty}) [{aps.status || 'PUBLISHED'}]
                        </option>
                      );
                    })}
                  </select>
                  <span style={{ fontSize: "11px", color: "var(--text-muted)" }}>
                    Link to an existing finite schedule to inherit Line, Quantity, and Start/End times
                  </span>
                </div>
              )}

              {/* Recipe & BOM selection for PROCESSING orders */}
              {formData.orderType === "PROCESSING" && (
                <div style={{ backgroundColor: "#FDF8F0", padding: "12px", borderRadius: "8px", border: "1px solid #F1DEC9" }}>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "8px" , flexWrap: "wrap", gap: "10px" }}>
                    <span style={{ fontSize: "12px", fontWeight: 800, color: "#8B6914", textTransform: "uppercase" }}>
                      Processing Recipe & Master BOM *
                    </span>
                    <span style={{ fontSize: "10px", color: "#6B5B4E", fontWeight: 600 }}>
                      Master Data Formulation
                    </span>
                  </div>

                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "10px", marginBottom: "8px" }}>
                    <div>
                      <label className="form-label" style={{ color: "#2B1D11" }}>Select Master Recipe / BOM</label>
                      <select
                        className="form-select"
                        value={formData.bomId}
                        onChange={(e) => {
                          const selectedId = e.target.value;
                          const selectedBom = availableBoms.find(b => String(b.id) === String(selectedId));
                          if (selectedBom) {
                            const bomSkuId = selectedBom.skuId || selectedBom.sku_id;
                            const matchedSku = skus.find((s) => (s.skuId || s.id) === bomSkuId);
                            const matchedPlantId =
                              selectedBom.plantId ||
                              selectedBom.plant_id ||
                              matchedSku?.plantId ||
                              matchedSku?.plant_id;
                            setFormData(prev => ({
                              ...prev,
                              bomId: selectedBom.id,
                              bom: selectedBom.bomNumber || selectedBom.bom_number || selectedBom.name,
                              recipeId: selectedBom.id,
                              recipe: selectedBom.name || selectedBom.bomNumber,
                              skuId: bomSkuId || prev.skuId,
                              plantId: matchedPlantId || prev.plantId,
                              uom: selectedBom.batchUom || selectedBom.batch_uom || prev.uom,
                            }));
                          } else {
                            setFormData(prev => ({ ...prev, bomId: "", bom: "", recipeId: "", recipe: "" }));
                          }
                        }}
                        style={{ backgroundColor: "#FFFFFF" }}
                      >
                        <option value="">-- Choose Recipe / BOM --</option>
                        {availableBoms.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.bomNumber || b.bom_number || "BOM"} — {b.name} ({b.version || "v1.0"})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="form-label" style={{ color: "#2B1D11" }}>BOM Code / Number *</label>
                      <input
                        type="text"
                        placeholder="e.g. BOM-01 or BOM-BAC-82B"
                        value={formData.bom}
                        onChange={(e) => setFormData(prev => ({ ...prev, bom: e.target.value }))}
                        className="form-input"
                        style={{ backgroundColor: "#FFFFFF" }}
                      />
                    </div>
                  </div>

                  <div>
                    <label className="form-label" style={{ color: "#2B1D11" }}>Recipe Formula Code / Name *</label>
                    <input
                      type="text"
                      placeholder="e.g. SAUSAGE-RECIPE-01 or Formula #82B"
                      value={formData.recipe}
                      onChange={(e) => setFormData(prev => ({ ...prev, recipe: e.target.value }))}
                      className="form-input"
                      style={{ backgroundColor: "#FFFFFF" }}
                    />
                  </div>
                </div>
              )}

              {/* Line & Priority */}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
                <div>
                  <label className="form-label">Assigned Production Line</label>
                  <select
                    className="form-select"
                    value={formData.lineId}
                    onChange={(e) => setFormData({ ...formData, lineId: e.target.value })}
                    style={{ backgroundColor: "#FFFFFF" }}
                  >
                    <option value="">-- Flexible / Unassigned Line --</option>
                    {lines.map((l) => (
                      <option key={l.lineId || l.id} value={l.lineId || l.id}>
                        {l.lineCode ? `${l.lineCode} — ` : ""}{l.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="form-label">Priority</label>
                  <select
                    className="form-select"
                    value={formData.priority}
                    onChange={(e) => setFormData({ ...formData, priority: e.target.value })}
                    style={{ backgroundColor: "#FFFFFF" }}
                  >
                    <option value="NORMAL">Normal Priority</option>
                    <option value="URGENT">Urgent / High Priority</option>
                    <option value="LOW">Low Priority</option>
                  </select>
                </div>
              </div>

              {/* Target Quantity & UOM */}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
                <div>
                  <label className="form-label">Target Quantity *</label>
                  <input
                    type="number"
                    required
                    min="1"
                    step="any"
                    placeholder="Enter order quantity"
                    value={formData.targetQuantity}
                    onChange={(e) => setFormData({ ...formData, targetQuantity: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>

                <div>
                  <label className="form-label">Unit of Measure (UOM) *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. lbs, kg, Units, Cases, Packs"
                    value={formData.uom}
                    onChange={(e) => setFormData({ ...formData, uom: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>
              </div>

              {/* Planned Start & Planned End */}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
                <div>
                  <label className="form-label">Planned Start *</label>
                  <input
                    type="datetime-local"
                    required
                    value={formData.plannedStart}
                    onChange={(e) => setFormData({ ...formData, plannedStart: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>
                <div>
                  <label className="form-label">Planned End *</label>
                  <input
                    type="datetime-local"
                    required
                    value={formData.plannedEnd}
                    onChange={(e) => setFormData({ ...formData, plannedEnd: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>
              </div>

              {/* Initial Status */}
              <div>
                <label className="form-label">Initial Status</label>
                <select
                  className="form-select"
                  value={formData.status}
                  onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                  style={{ backgroundColor: "#FFFFFF" }}
                >
                  <option value="PLANNED">PLANNED (Draft / Staging)</option>
                  <option value="SCHEDULED">SCHEDULED (Locked on calendar)</option>
                  <option value="RELEASED">RELEASED (Sent to shop floor)</option>
                </select>
              </div>

              {/* Notes */}
              <div>
                <label className="form-label">Production Instructions / Notes</label>
                <textarea
                  rows={2}
                  placeholder="Special blend instructions, quality hold flags, temperature specs..."
                  value={formData.notes}
                  onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                  className="form-input"
                  style={{ backgroundColor: "#FFFFFF", resize: "vertical" }}
                />
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "10px", borderTop: "1px solid var(--border-subtle)", paddingTop: "14px" }}>
                <Button variant="secondary" onClick={() => setIsAddModalOpen(false)}>
                  Cancel
                </Button>
                <Button variant="primary" type="submit" disabled={isCreatingOrder} style={{ fontWeight: 700 }}>
                  {isCreatingOrder ? "Creating..." : "Create Production Order"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT PRODUCTION ORDER MODAL */}
      {isEditModalOpen && editingOrder && (
        <div className="modal-backdrop" onClick={() => setIsEditModalOpen(false)}>
          <div className="modal-content" style={{ maxWidth: "540px", margin: "16px" }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 20px", borderBottom: "1px solid var(--border-subtle)", backgroundColor: "var(--bg-card-subtle)" , flexWrap: "wrap", gap: "10px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <Edit3 size={18} color="#C89547" />
                <h2 style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
                  Edit Order — {editingOrder.orderNumber || editingOrder.id}
                </h2>
              </div>
              <button onClick={() => setIsEditModalOpen(false)} style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer" }}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleEditSubmit} style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "14px", maxHeight: "82vh", overflowY: "auto" }}>
              {/* Product SKU Info Banner */}
              <div style={{ padding: "10px 14px", borderRadius: "8px", backgroundColor: "rgba(200, 149, 71, 0.08)", border: "1px solid #C89547" }}>
                <div style={{ fontSize: "11px", color: "var(--text-muted)", textTransform: "uppercase", fontWeight: 700 }}>Product SKU</div>
                <div style={{ fontSize: "14px", fontWeight: 800, color: "var(--text-primary)" }}>{getName(editingOrder)}</div>
                <div style={{ fontSize: "11px", color: "#8C5B23", fontFamily: "var(--font-mono)" }}>
                  {editingOrder.plantName ? `${editingOrder.plantName} • ` : ""}{getCode(editingOrder)}
                </div>
              </div>

              {/* Parent Production Order (Hierarchy) */}
              <div>
                <label className="form-label">Parent Production Order (Optional)</label>
                <select
                  className="form-select"
                  value={editFormData.parentProductionOrderId}
                  onChange={(e) => setEditFormData({ ...editFormData, parentProductionOrderId: e.target.value })}
                  style={{ backgroundColor: "#FFFFFF" }}
                >
                  <option value="">— Standalone Order (No Parent) —</option>
                  {productionOrders
                    .filter((p) => p.id !== editingOrder.id)
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.orderNumber} ({p.orderType || 'PROCESSING'}) — {getName(p)}
                      </option>
                    ))}
                </select>
                <span style={{ fontSize: "11px", color: "var(--text-muted)" }}>
                  Link or unlink parent order
                </span>
              </div>

              {/* APS Planning Schedule Linkage */}
              {editFormData.orderType === "PROCESSING" && (
                <div>
                  <label className="form-label">APS Planning Schedule (Linkage)</label>
                  <select
                    className="form-select"
                    value={editFormData.apsScheduleId}
                    onChange={(e) => setEditFormData({ ...editFormData, apsScheduleId: e.target.value })}
                    style={{ backgroundColor: "#FFFFFF" }}
                  >
                    <option value="">— Direct Order (No APS Schedule Linked) —</option>
                    {liveApsSchedules.map((aps) => {
                      const lineName = lines.find(l => (l.lineId || l.id) === (aps.lineId || aps.line_id))?.name || aps.lineName || "Line";
                      const skuName = skus.find(s => (s.skuId || s.id) === (aps.skuId || aps.sku_id))?.name || aps.productName || "Product";
                      const qty = Number(aps.quantity || aps.targetQuantity || 0).toLocaleString();
                      return (
                        <option key={aps.id || aps.scheduleId} value={aps.id || aps.scheduleId}>
                          {aps.scheduleId || 'APS'} • {lineName} • {skuName} ({qty}) [{aps.status || 'PUBLISHED'}]
                        </option>
                      );
                    })}
                  </select>
                  <span style={{ fontSize: "11px", color: "var(--text-muted)" }}>
                    Update or link finite schedule reference
                  </span>
                </div>
              )}

              {/* Order Type & Status */}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
                <div>
                  <label className="form-label">Order Type *</label>
                  <select
                    className="form-select"
                    value={editFormData.orderType}
                    onChange={(e) => setEditFormData({ ...editFormData, orderType: e.target.value })}
                    style={{ backgroundColor: "#FFFFFF" }}
                  >
                    <option value="PROCESSING">PROCESSING</option>
                    <option value="PACKAGING">PACKAGING</option>
                  </select>
                </div>

                <div>
                  <label className="form-label">Status *</label>
                  <select
                    className="form-select"
                    value={editFormData.status}
                    onChange={(e) => setEditFormData({ ...editFormData, status: e.target.value })}
                    style={{ backgroundColor: "#FFFFFF" }}
                  >
                    <option value="PLANNED">PLANNED</option>
                    <option value="SCHEDULED">SCHEDULED</option>
                    <option value="RELEASED">RELEASED</option>
                    <option value="RUNNING">RUNNING</option>
                    <option value="PAUSED">PAUSED</option>
                    <option value="QA_PENDING">QA_PENDING</option>
                    <option value="COMPLETED">COMPLETED</option>
                    <option value="CANCELLED">CANCELLED</option>
                  </select>
                </div>
              </div>

              {/* Target Quantity & UOM */}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
                <div>
                  <label className="form-label">Target Quantity *</label>
                  <input
                    type="number"
                    required
                    min="1"
                    step="any"
                    value={editFormData.targetQuantity}
                    onChange={(e) => setEditFormData({ ...editFormData, targetQuantity: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>

                <div>
                  <label className="form-label">Unit of Measure (UOM) *</label>
                  <input
                    type="text"
                    required
                    value={editFormData.uom}
                    onChange={(e) => setEditFormData({ ...editFormData, uom: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>
              </div>

              {/* Priority */}
              <div>
                <label className="form-label">Priority</label>
                <select
                  className="form-select"
                  value={editFormData.priority}
                  onChange={(e) => setEditFormData({ ...editFormData, priority: e.target.value })}
                  style={{ backgroundColor: "#FFFFFF" }}
                >
                  <option value="NORMAL">NORMAL</option>
                  <option value="URGENT">URGENT</option>
                  <option value="LOW">LOW</option>
                </select>
              </div>

              {/* Planned Start & Planned End */}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
                <div>
                  <label className="form-label">Planned Start *</label>
                  <input
                    type="datetime-local"
                    value={editFormData.plannedStart}
                    onChange={(e) => setEditFormData({ ...editFormData, plannedStart: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>
                <div>
                  <label className="form-label">Planned End *</label>
                  <input
                    type="datetime-local"
                    value={editFormData.plannedEnd}
                    onChange={(e) => setEditFormData({ ...editFormData, plannedEnd: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>
              </div>

              {/* Notes */}
              <div>
                <label className="form-label">Notes</label>
                <textarea
                  rows={2}
                  value={editFormData.notes}
                  onChange={(e) => setEditFormData({ ...editFormData, notes: e.target.value })}
                  className="form-input"
                  style={{ backgroundColor: "#FFFFFF", resize: "vertical" }}
                />
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "10px", borderTop: "1px solid var(--border-subtle)", paddingTop: "14px" }}>
                <Button variant="secondary" onClick={() => setIsEditModalOpen(false)}>
                  Cancel
                </Button>
                <Button variant="primary" type="submit" style={{ fontWeight: 700 }}>
                  Save Changes
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* PRODUCTION ORDER DETAILS MODAL */}
      {selectedOrderDetails && (
        <div className="modal-backdrop" onClick={() => setSelectedOrderDetails(null)}>
          <div className="modal-content" style={{ maxWidth: "640px", margin: "16px", maxHeight: "90vh", overflowY: "auto" }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 20px", borderBottom: "1px solid var(--border-subtle)", backgroundColor: "var(--bg-card-subtle)" , flexWrap: "wrap", gap: "10px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <Layers size={18} color="#B27E33" />
                <h2 style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
                  Order Details — {selectedOrderDetails.orderNumber || selectedOrderDetails.id}
                </h2>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                {String(selectedOrderDetails.orderType || "").toUpperCase() === "PACKAGING" && (
                  <button
                    type="button"
                    onClick={() => setPackagingOrderForRun(selectedOrderDetails)}
                    style={{
                      padding: "6px 10px",
                      borderRadius: "6px",
                      border: "1px solid #C89547",
                      backgroundColor: "#FDF8F0",
                      color: "#8B6914",
                      fontSize: "12px",
                      fontWeight: 700,
                      cursor: "pointer"
                    }}
                  >
                    Packaging Setup & Run (R27)
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    handleOpenEditModal(selectedOrderDetails);
                    setSelectedOrderDetails(null);
                  }}
                  style={{
                    padding: "4px 10px",
                    borderRadius: "6px",
                    fontSize: "12px",
                    fontWeight: 700,
                    backgroundColor: "rgba(200, 149, 71, 0.15)",
                    color: "#8C5B23",
                    border: "1px solid #C89547",
                    cursor: "pointer",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "4px"
                  }}
                >
                  <Edit3 size={13} /> Edit
                </button>
                <button onClick={() => setSelectedOrderDetails(null)} style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer" }}>
                  <X size={18} />
                </button>
              </div>
            </div>

            <div style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "16px" }}>
              {/* Order Status Ribbon */}
              <div style={{ padding: "12px 16px", borderRadius: "10px", backgroundColor: "rgba(200, 149, 71, 0.08)", border: "1px solid #C89547", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px" }}>
                <div>
                  <span style={{ fontSize: "11px", color: "var(--text-muted)", textTransform: "uppercase", fontWeight: 700 }}>Workflow Status</span>
                  <div style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)" }}>{selectedOrderDetails.status || "PLANNED"}</div>
                </div>
                <div style={{ display: "flex", gap: "8px" }}>
                  <Badge variant={(selectedOrderDetails.orderType || "PROCESSING").toUpperCase() === "PROCESSING" ? "purple" : "amber"}>
                    {(selectedOrderDetails.orderType || "PROCESSING").toUpperCase()}
                  </Badge>
                  <Badge variant="cyan">
                    Priority: {selectedOrderDetails.priority || "NORMAL"}
                  </Badge>
                </div>
              </div>

              {/* Material Flow & Workflow Separation Card */}
              {(() => {
                const isProc = (selectedOrderDetails.orderType || "PROCESSING").toUpperCase() === "PROCESSING";
                return (
                  <div
                    style={{
                      padding: "12px 16px",
                      borderRadius: "10px",
                      backgroundColor: isProc ? "rgba(147, 51, 234, 0.06)" : "rgba(245, 158, 11, 0.08)",
                      border: isProc ? "1px solid rgba(147, 51, 234, 0.25)" : "1px solid rgba(245, 158, 11, 0.3)",
                      display: "flex",
                      flexDirection: "column",
                      gap: "6px"
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" , flexWrap: "wrap", gap: "10px" }}>
                      <span style={{ fontSize: "11px", fontWeight: 800, textTransform: "uppercase", color: isProc ? "#7E22CE" : "#B45309", letterSpacing: "0.5px" }}>
                        {isProc ? "Processing Workflow (Developer 1 Scope)" : "Packaging Workflow (Developer 2 Scope)"}
                      </span>
                      <span style={{ fontSize: "10px", fontWeight: 700, padding: "2px 8px", borderRadius: "4px", backgroundColor: isProc ? "#F3E8FF" : "#FEF3C7", color: isProc ? "#6B21A8" : "#92400E" }}>
                        {isProc ? "Stage: Bulk Processing" : "Stage: Final Packaging"}
                      </span>
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "12px", fontWeight: 700, color: "var(--text-primary)" }}>
                      <span>Material Flow:</span>
                      <span style={{ fontFamily: "var(--font-mono)", color: isProc ? "#6B21A8" : "#B45309" }}>
                        {isProc ? "Raw Material ➔ Processing ➔ WIP" : "WIP ➔ Packaging ➔ Finished Goods"}
                      </span>
                    </div>
                    <div style={{ fontSize: "11px", color: "var(--text-muted)" }}>
                      {isProc
                        ? "Converts active raw materials into bulk formulation/WIP. Cross-boundary protection prevents packaging operations here."
                        : "Packaging order identified for final packaging into Finished Goods. Batch execution is reserved for Developer 2 scope."}
                    </div>
                  </div>
                );
              })()}

              {/* Recipe & BOM Formulation Card */}
              {(selectedOrderDetails.bom || selectedOrderDetails.recipe || selectedOrderDetails.orderType === "PROCESSING") && (
                <div style={{ backgroundColor: "#FDF8F0", padding: "12px 16px", borderRadius: "8px", border: "1px solid #F1DEC9" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px" , flexWrap: "wrap", gap: "10px" }}>
                    <span style={{ fontSize: "11px", fontWeight: 800, textTransform: "uppercase", color: "#8B6914", letterSpacing: "0.5px" }}>
                      Processing Recipe & Master Formulation
                    </span>
                    <span style={{ fontSize: "10px", fontWeight: 700, padding: "2px 8px", borderRadius: "4px", backgroundColor: "#FEF3C7", color: "#92400E" }}>
                      Status: {selectedOrderDetails.status || "PLANNED"}
                    </span>
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "10px", fontSize: "12px", marginBottom: selectedOrderDetails.recipeBomDetails?.items?.length ? "10px" : "0" }}>
                    <div>
                      <span style={{ color: "#8C5B23", fontSize: "11px", display: "block" }}>Recipe Formula:</span>
                      <strong style={{ color: "#2B1D11" }}>{selectedOrderDetails.recipe || selectedOrderDetails.bomName || "SAUSAGE-RECIPE-01"}</strong>
                    </div>
                    <div>
                      <span style={{ color: "#8C5B23", fontSize: "11px", display: "block" }}>Master BOM:</span>
                      <strong style={{ color: "#2B1D11" }}>{selectedOrderDetails.bom || selectedOrderDetails.bomNumber || "BOM-01"}</strong>
                    </div>
                  </div>

                  {selectedOrderDetails.recipeBomDetails?.items && selectedOrderDetails.recipeBomDetails.items.length > 0 && (
                    <div style={{ marginTop: "8px", paddingTop: "8px", borderTop: "1px dashed #F1DEC9" }}>
                      <div style={{ fontSize: "11px", fontWeight: 700, color: "#8B6914", marginBottom: "4px" }}>
                        Master Components Formulation (Expected Raw Materials):
                      </div>
                      <div style={{ overflowX: "auto" }}>
                        <table style={{ width: "100%", fontSize: "11px", borderCollapse: "collapse" }}>
                          <thead>
                            <tr style={{ textAlign: "left", color: "#6B5B4E", borderBottom: "1px solid #F1DEC9" }}>
                              <th style={{ padding: "4px" }}>Component</th>
                              <th style={{ padding: "4px" }}>SKU Code</th>
                              <th style={{ padding: "4px", textAlign: "right" }}>Quantity</th>
                              <th style={{ padding: "4px" }}>UOM</th>
                              <th style={{ padding: "4px", textAlign: "right" }}>Scrap %</th>
                            </tr>
                          </thead>
                          <tbody>
                            {selectedOrderDetails.recipeBomDetails.items.map((item, idx) => (
                              <tr key={item.id || idx} style={{ borderBottom: "1px solid rgba(241, 222, 201, 0.5)", color: "#2B1D11" }}>
                                <td style={{ padding: "4px", fontWeight: 600 }}>{item.componentName || "Component"}</td>
                                <td style={{ padding: "4px", fontFamily: "var(--font-mono)", fontSize: "10px" }}>{item.skuCode || "—"}</td>
                                <td style={{ padding: "4px", textAlign: "right", fontWeight: 700 }}>{Number(item.quantity).toLocaleString()}</td>
                                <td style={{ padding: "4px" }}>{item.uom}</td>
                                <td style={{ padding: "4px", textAlign: "right" }}>{item.scrapPercentage || "0"}%</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Raw Material Availability Check Section */}
              {(selectedOrderDetails.orderType || "PROCESSING").toUpperCase() === "PROCESSING" && (
                <div style={{ backgroundColor: "#F8FAFC", padding: "12px 16px", borderRadius: "8px", border: "1px solid #E2E8F0" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" , flexWrap: "wrap", gap: "10px" }}>
                    <span style={{ fontSize: "11px", fontWeight: 800, textTransform: "uppercase", color: "#334155", letterSpacing: "0.5px" }}>
                      Raw Material Availability Check
                    </span>
                    {availabilityDetails && (
                      <span
                        style={{
                          fontSize: "10px",
                          fontWeight: 800,
                          padding: "3px 8px",
                          borderRadius: "4px",
                          backgroundColor: availabilityDetails.overallStatus === "ALL_AVAILABLE" ? "#DCFCE7" : "#FEE2E2",
                          color: availabilityDetails.overallStatus === "ALL_AVAILABLE" ? "#166534" : "#991B1B",
                          border: availabilityDetails.overallStatus === "ALL_AVAILABLE" ? "1px solid #86EFAC" : "1px solid #FCA5A5"
                        }}
                      >
                        {availabilityDetails.overallStatus === "ALL_AVAILABLE" ? "ALL_AVAILABLE" : "INSUFFICIENT_MATERIALS"}
                      </span>
                    )}
                  </div>

                  {loadingAvailability ? (
                    <div style={{ fontSize: "12px", color: "var(--text-muted)", padding: "8px 0" }}>Checking raw material availability from inventory...</div>
                  ) : availabilityDetails && availabilityDetails.materials && availabilityDetails.materials.length > 0 ? (
                    <div style={{ overflowX: "auto" }}>
                      <table style={{ width: "100%", fontSize: "11px", borderCollapse: "collapse" }}>
                        <thead>
                          <tr style={{ textAlign: "left", color: "#475569", borderBottom: "1px solid #CBD5E1" }}>
                            <th style={{ padding: "6px 4px" }}>Material</th>
                            <th style={{ padding: "6px 4px", textAlign: "right" }}>Required</th>
                            <th style={{ padding: "6px 4px", textAlign: "right" }}>Available</th>
                            <th style={{ padding: "6px 4px", textAlign: "center" }}>Status</th>
                          </tr>
                        </thead>
                        <tbody>
                          {availabilityDetails.materials.map((mat, idx) => (
                            <tr key={mat.materialId || idx} style={{ borderBottom: "1px solid #E2E8F0" }}>
                              <td style={{ padding: "6px 4px", fontWeight: 600, color: "#1E293B" }}>
                                {mat.materialName}
                                {mat.skuCode && <span style={{ fontSize: "10px", color: "#64748B", marginLeft: "4px", fontFamily: "var(--font-mono)" }}>({mat.skuCode})</span>}
                              </td>
                              <td style={{ padding: "6px 4px", textAlign: "right", fontWeight: 700, color: "#334155" }}>
                                {Number(mat.requiredQuantity).toLocaleString()} {mat.uom}
                              </td>
                              <td style={{ padding: "6px 4px", textAlign: "right", fontWeight: 700, color: mat.status === "AVAILABLE" ? "#15803D" : "#B91C1C" }}>
                                {Number(mat.availableQuantity).toLocaleString()} {mat.uom}
                              </td>
                              <td style={{ padding: "6px 4px", textAlign: "center" }}>
                                <span
                                  style={{
                                    fontSize: "10px",
                                    fontWeight: 800,
                                    padding: "2px 6px",
                                    borderRadius: "4px",
                                    backgroundColor: mat.status === "AVAILABLE" ? "#DCFCE7" : "#FEE2E2",
                                    color: mat.status === "AVAILABLE" ? "#166534" : "#991B1B"
                                  }}
                                >
                                  {mat.status}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <div style={{ fontSize: "12px", color: "var(--text-muted)" }}>No raw material requirements found for this order.</div>
                  )}
                </div>
              )}

              {/* Raw Material Allocation Section */}
              {(selectedOrderDetails.orderType || "PROCESSING").toUpperCase() === "PROCESSING" && (
                <div style={{ backgroundColor: "#F0FDF4", padding: "12px 16px", borderRadius: "8px", border: "1px solid #BBF7D0" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" , flexWrap: "wrap", gap: "10px" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                      <span style={{ fontSize: "11px", fontWeight: 800, textTransform: "uppercase", color: "#166534", letterSpacing: "0.5px" }}>
                        Raw Material Allocation
                      </span>
                      {allocationDetails && (
                        <span
                          style={{
                            fontSize: "10px",
                            fontWeight: 800,
                            padding: "2px 8px",
                            borderRadius: "4px",
                            backgroundColor:
                              allocationDetails.overallAllocationStatus === "ALLOCATED"
                                ? "#DCFCE7"
                                : allocationDetails.overallAllocationStatus === "PARTIALLY_ALLOCATED"
                                ? "#FEF3C7"
                                : "#FEE2E2",
                            color:
                              allocationDetails.overallAllocationStatus === "ALLOCATED"
                                ? "#15803D"
                                : allocationDetails.overallAllocationStatus === "PARTIALLY_ALLOCATED"
                                ? "#B45309"
                                : "#991B1B",
                            border:
                              allocationDetails.overallAllocationStatus === "ALLOCATED"
                                ? "1px solid #86EFAC"
                                : allocationDetails.overallAllocationStatus === "PARTIALLY_ALLOCATED"
                                ? "1px solid #FDE68A"
                                : "1px solid #FCA5A5"
                          }}
                        >
                          {allocationDetails.overallAllocationStatus}
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={handleAllocateMaterials}
                      disabled={isAllocating}
                      style={{
                        padding: "4px 12px",
                        borderRadius: "6px",
                        fontSize: "11px",
                        fontWeight: 700,
                        backgroundColor: "#166534",
                        color: "#FFFFFF",
                        border: "none",
                        cursor: isAllocating ? "not-allowed" : "pointer",
                        opacity: isAllocating ? 0.7 : 1
                      }}
                    >
                      {isAllocating ? "Allocating..." : "Allocate Raw Materials"}
                    </button>
                  </div>

                  {allocationDetails && allocationDetails.materials && allocationDetails.materials.length > 0 ? (
                    <div style={{ overflowX: "auto" }}>
                      <table style={{ width: "100%", fontSize: "11px", borderCollapse: "collapse" }}>
                        <thead>
                          <tr style={{ textAlign: "left", color: "#14532D", borderBottom: "1px solid #86EFAC" }}>
                            <th style={{ padding: "6px 4px" }}>Material</th>
                            <th style={{ padding: "6px 4px", textAlign: "right" }}>Required</th>
                            <th style={{ padding: "6px 4px", textAlign: "right" }}>Available</th>
                            <th style={{ padding: "6px 4px", textAlign: "right" }}>Allocated</th>
                            <th style={{ padding: "6px 4px", textAlign: "right" }}>Remaining</th>
                            <th style={{ padding: "6px 4px", textAlign: "center" }}>Status</th>
                          </tr>
                        </thead>
                        <tbody>
                          {allocationDetails.materials.map((mat, idx) => (
                            <tr key={mat.materialId || idx} style={{ borderBottom: "1px solid #DCFCE7" }}>
                              <td style={{ padding: "6px 4px", fontWeight: 600, color: "#14532D" }}>
                                {mat.materialName}
                                {mat.skuCode && <span style={{ fontSize: "10px", color: "#166534", marginLeft: "4px", fontFamily: "var(--font-mono)" }}>({mat.skuCode})</span>}
                              </td>
                              <td style={{ padding: "6px 4px", textAlign: "right", fontWeight: 700, color: "#334155" }}>
                                {Number(mat.requiredQuantity).toLocaleString()} {mat.uom}
                              </td>
                              <td style={{ padding: "6px 4px", textAlign: "right", fontWeight: 700, color: "#475569" }}>
                                {Number(mat.availableQuantity).toLocaleString()} {mat.uom}
                              </td>
                              <td style={{ padding: "6px 4px", textAlign: "right", fontWeight: 800, color: "#15803D" }}>
                                {Number(mat.allocatedQuantity).toLocaleString()} {mat.uom}
                              </td>
                              <td style={{ padding: "6px 4px", textAlign: "right", fontWeight: 700, color: Number(mat.remainingRequirement) > 0 ? "#B91C1C" : "#15803D" }}>
                                {Number(mat.remainingRequirement).toLocaleString()} {mat.uom}
                              </td>
                              <td style={{ padding: "6px 4px", textAlign: "center" }}>
                                <span
                                  style={{
                                    fontSize: "10px",
                                    fontWeight: 800,
                                    padding: "2px 6px",
                                    borderRadius: "4px",
                                    backgroundColor:
                                      mat.status === "ALLOCATED"
                                        ? "#DCFCE7"
                                        : mat.status === "PARTIALLY_ALLOCATED"
                                        ? "#FEF3C7"
                                        : "#FEE2E2",
                                    color:
                                      mat.status === "ALLOCATED"
                                        ? "#15803D"
                                        : mat.status === "PARTIALLY_ALLOCATED"
                                        ? "#B45309"
                                        : "#991B1B"
                                  }}
                                >
                                  {mat.status}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <div style={{ fontSize: "12px", color: "#166534" }}>Click "Allocate Raw Materials" to perform stock allocation for this order.</div>
                  )}

                  {/* Task 12 Raw Material Reservation Section */}
                  <div style={{ marginTop: "12px", paddingTop: "12px", borderTop: "1px dashed #BBF7D0" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" , flexWrap: "wrap", gap: "10px" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                        <span style={{ fontSize: "11px", fontWeight: 800, textTransform: "uppercase", color: "#15803D", letterSpacing: "0.5px" }}>
                          Raw Material Reservation (Stock Lock)
                        </span>
                        {reservationDetails && (
                          <span
                            style={{
                              fontSize: "10px",
                              fontWeight: 800,
                              padding: "2px 8px",
                              borderRadius: "4px",
                              backgroundColor:
                                reservationDetails.overallReservationStatus === "RESERVED"
                                  ? "#DCFCE7"
                                  : reservationDetails.overallReservationStatus === "PARTIALLY_RESERVED"
                                  ? "#FEF3C7"
                                  : "#FEE2E2",
                              color:
                                reservationDetails.overallReservationStatus === "RESERVED"
                                  ? "#15803D"
                                  : reservationDetails.overallReservationStatus === "PARTIALLY_RESERVED"
                                  ? "#B45309"
                                  : "#991B1B",
                              border:
                                reservationDetails.overallReservationStatus === "RESERVED"
                                  ? "1px solid #86EFAC"
                                  : reservationDetails.overallReservationStatus === "PARTIALLY_RESERVED"
                                  ? "1px solid #FDE68A"
                                  : "1px solid #FCA5A5"
                            }}
                          >
                            {reservationDetails.overallReservationStatus}
                          </span>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={handleReserveMaterials}
                        disabled={isReserving}
                        style={{
                          padding: "4px 12px",
                          borderRadius: "6px",
                          fontSize: "11px",
                          fontWeight: 700,
                          backgroundColor: "#047857",
                          color: "#FFFFFF",
                          border: "none",
                          cursor: isReserving ? "not-allowed" : "pointer",
                          opacity: isReserving ? 0.7 : 1
                        }}
                      >
                        {isReserving ? "Reserving..." : "Reserve Raw Materials"}
                      </button>
                    </div>

                    {reservationDetails && reservationDetails.materials && reservationDetails.materials.length > 0 ? (
                      <div style={{ overflowX: "auto" }}>
                        <table style={{ width: "100%", fontSize: "11px", borderCollapse: "collapse" }}>
                          <thead>
                            <tr style={{ textAlign: "left", color: "#065F46", borderBottom: "1px solid #A7F3D0" }}>
                              <th style={{ padding: "6px 4px" }}>Material</th>
                              <th style={{ padding: "6px 4px", textAlign: "right" }}>Required</th>
                              <th style={{ padding: "6px 4px", textAlign: "right" }}>Allocated</th>
                              <th style={{ padding: "6px 4px", textAlign: "right" }}>Reserved</th>
                              <th style={{ padding: "6px 4px", textAlign: "right" }}>Remaining</th>
                              <th style={{ padding: "6px 4px", textAlign: "center" }}>Status</th>
                            </tr>
                          </thead>
                          <tbody>
                            {reservationDetails.materials.map((mat, idx) => (
                              <tr key={mat.materialId || idx} style={{ borderBottom: "1px solid #D1FAE5" }}>
                                <td style={{ padding: "6px 4px", fontWeight: 600, color: "#065F46" }}>
                                  {mat.materialName}
                                  {mat.skuCode && <span style={{ fontSize: "10px", color: "#047857", marginLeft: "4px", fontFamily: "var(--font-mono)" }}>({mat.skuCode})</span>}
                                </td>
                                <td style={{ padding: "6px 4px", textAlign: "right", fontWeight: 700, color: "#334155" }}>
                                  {Number(mat.requiredQuantity).toLocaleString()} {mat.uom}
                                </td>
                                <td style={{ padding: "6px 4px", textAlign: "right", fontWeight: 700, color: "#15803D" }}>
                                  {Number(mat.allocatedQuantity).toLocaleString()} {mat.uom}
                                </td>
                                <td style={{ padding: "6px 4px", textAlign: "right", fontWeight: 800, color: "#047857" }}>
                                  {Number(mat.reservedQuantity).toLocaleString()} {mat.uom}
                                </td>
                                <td style={{ padding: "6px 4px", textAlign: "right", fontWeight: 700, color: Number(mat.remainingReservationQuantity) > 0 ? "#B91C1C" : "#047857" }}>
                                  {Number(mat.remainingReservationQuantity).toLocaleString()} {mat.uom}
                                </td>
                                <td style={{ padding: "6px 4px", textAlign: "center" }}>
                                  <span
                                    style={{
                                      fontSize: "10px",
                                      fontWeight: 800,
                                      padding: "2px 6px",
                                      borderRadius: "4px",
                                      backgroundColor:
                                        mat.status === "RESERVED"
                                          ? "#DCFCE7"
                                          : mat.status === "PARTIALLY_RESERVED"
                                          ? "#FEF3C7"
                                          : "#FEE2E2",
                                      color:
                                        mat.status === "RESERVED"
                                          ? "#15803D"
                                          : mat.status === "PARTIALLY_RESERVED"
                                          ? "#B45309"
                                          : "#991B1B"
                                    }}
                                  >
                                    {mat.status}
                                  </span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <div style={{ fontSize: "12px", color: "#047857" }}>Click "Reserve Raw Materials" to lock allocated stock for this order.</div>
                    )}
                  </div>

                  {/* Task 13 BOM/Recipe Ingredient Selection Section */}
                  <div style={{ marginTop: "12px", paddingTop: "12px", borderTop: "1px dashed #BBF7D0" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" , flexWrap: "wrap", gap: "10px" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                        <span style={{ fontSize: "11px", fontWeight: 800, textTransform: "uppercase", color: "#15803D", letterSpacing: "0.5px" }}>
                          BOM / Recipe Ingredient Selection
                        </span>
                        {ingredientsDetails?.bomNumber && (
                          <span style={{ fontSize: "10px", fontWeight: 700, padding: "2px 8px", borderRadius: "4px", backgroundColor: "#DCFCE7", color: "#166534", border: "1px solid #86EFAC" }}>
                            Recipe: {ingredientsDetails.bomNumber} (v{ingredientsDetails.bomVersion || "1.0"})
                          </span>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={handleSelectIngredients}
                        disabled={isSelectingIngredients}
                        style={{
                          padding: "4px 12px",
                          borderRadius: "6px",
                          fontSize: "11px",
                          fontWeight: 700,
                          backgroundColor: "#059669",
                          color: "#FFFFFF",
                          border: "none",
                          cursor: isSelectingIngredients ? "not-allowed" : "pointer",
                          opacity: isSelectingIngredients ? 0.7 : 1
                        }}
                      >
                        {isSelectingIngredients ? "Selecting..." : "Select Recipe Ingredients"}
                      </button>
                    </div>

                    {ingredientsDetails && ingredientsDetails.ingredients && ingredientsDetails.ingredients.length > 0 ? (
                      <div style={{ overflowX: "auto" }}>
                        <table style={{ width: "100%", fontSize: "11px", borderCollapse: "collapse" }}>
                          <thead>
                            <tr style={{ textAlign: "left", color: "#065F46", borderBottom: "1px solid #A7F3D0" }}>
                              <th style={{ padding: "6px 4px" }}>Ingredient</th>
                              <th style={{ padding: "6px 4px", textAlign: "right" }}>Required Qty</th>
                              <th style={{ padding: "6px 4px", textAlign: "center" }}>UOM</th>
                              <th style={{ padding: "6px 4px", textAlign: "right" }}>Available</th>
                              <th style={{ padding: "6px 4px", textAlign: "right" }}>Allocated</th>
                              <th style={{ padding: "6px 4px", textAlign: "right" }}>Reserved</th>
                              <th style={{ padding: "6px 4px", textAlign: "center" }}>Status</th>
                            </tr>
                          </thead>
                          <tbody>
                            {ingredientsDetails.ingredients.map((ing, idx) => (
                              <tr key={ing.ingredientId || idx} style={{ borderBottom: "1px solid #D1FAE5" }}>
                                <td style={{ padding: "6px 4px", fontWeight: 600, color: "#065F46" }}>
                                  {ing.ingredientName}
                                  {ing.skuCode && <span style={{ fontSize: "10px", color: "#047857", marginLeft: "4px", fontFamily: "var(--font-mono)" }}>({ing.skuCode})</span>}
                                </td>
                                <td style={{ padding: "6px 4px", textAlign: "right", fontWeight: 700, color: "#334155" }}>
                                  {Number(ing.requiredQuantity).toLocaleString()}
                                </td>
                                <td style={{ padding: "6px 4px", textAlign: "center", fontWeight: 600, color: "#475569" }}>
                                  {ing.uom}
                                </td>
                                <td style={{ padding: "6px 4px", textAlign: "right", fontWeight: 700, color: "#15803D" }}>
                                  {Number(ing.availableQuantity).toLocaleString()} {ing.uom}
                                </td>
                                <td style={{ padding: "6px 4px", textAlign: "right", fontWeight: 700, color: "#047857" }}>
                                  {Number(ing.allocatedQuantity).toLocaleString()} {ing.uom}
                                </td>
                                <td style={{ padding: "6px 4px", textAlign: "right", fontWeight: 800, color: "#065F46" }}>
                                  {Number(ing.reservedQuantity).toLocaleString()} {ing.uom}
                                </td>
                                <td style={{ padding: "6px 4px", textAlign: "center" }}>
                                  <span
                                    style={{
                                      fontSize: "10px",
                                      fontWeight: 800,
                                      padding: "2px 6px",
                                      borderRadius: "4px",
                                      backgroundColor:
                                        ing.status === "READY" || ing.status === "AVAILABLE"
                                          ? "#DCFCE7"
                                          : ing.status === "PARTIALLY_AVAILABLE"
                                          ? "#FEF3C7"
                                          : "#FEE2E2",
                                      color:
                                        ing.status === "READY" || ing.status === "AVAILABLE"
                                          ? "#15803D"
                                          : ing.status === "PARTIALLY_AVAILABLE"
                                          ? "#B45309"
                                          : "#991B1B"
                                    }}
                                  >
                                    {ing.status || "READY"}
                                  </span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <div style={{ fontSize: "12px", color: "#047857" }}>Click "Select Recipe Ingredients" to pull required components from the BOM/Recipe.</div>
                    )}
                  </div>

                  {/* Task 18: FIFO / FEFO Raw-Material Lot Selection Priority */}
                  <div style={{ marginTop: "12px", paddingTop: "12px", borderTop: "1px dashed #BBF7D0" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px", flexWrap: "wrap", gap: "8px" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                        <span style={{ fontSize: "11px", fontWeight: 800, textTransform: "uppercase", color: "#065F46", letterSpacing: "0.5px" }}>
                          FIFO / FEFO Raw-Material Lot Selection Priority (Task 18)
                        </span>
                        {lotSelectionPriority?.selectionMethod && (
                          <span style={{
                            fontSize: "10px",
                            fontWeight: 800,
                            padding: "2px 8px",
                            borderRadius: "4px",
                            backgroundColor: lotSelectionPriority.selectionMethod === "FEFO" ? "#FEF3C7" : "#E0E7FF",
                            color: lotSelectionPriority.selectionMethod === "FEFO" ? "#92400E" : "#3730A3",
                            border: lotSelectionPriority.selectionMethod === "FEFO" ? "1px solid #FCD34D" : "1px solid #C7D2FE"
                          }}>
                            {lotSelectionPriority.selectionMethod} Priority
                          </span>
                        )}
                      </div>
                      <span style={{ fontSize: "10px", color: "#047857" }}>
                        Real database lots • Prioritized for optimal consumption
                      </span>
                    </div>

                    {isLoadingPriority ? (
                      <div style={{ fontSize: "11px", color: "#047857", fontStyle: "italic", padding: "8px 0" }}>
                        Calculating FIFO/FEFO lot priorities from database...
                      </div>
                    ) : !lotSelectionPriority || (lotSelectionPriority.materials?.length === 0 && lotSelectionPriority.lots?.length === 0) ? (
                      <div style={{ fontSize: "11px", color: "#6B7280", padding: "8px", backgroundColor: "#F9FAFB", borderRadius: "6px", border: "1px dashed #D1D5DB" }}>
                        No eligible active inventory lots found for the recipe raw materials.
                      </div>
                    ) : (
                      <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                        {(lotSelectionPriority.materials || [{
                          rawMaterialId: lotSelectionPriority.rawMaterialId,
                          materialName: lotSelectionPriority.materialName,
                          skuCode: lotSelectionPriority.skuCode,
                          selectionMethod: lotSelectionPriority.selectionMethod,
                          lots: lotSelectionPriority.lots
                        }]).map((mat) => (
                          <div key={mat.rawMaterialId || mat.skuCode} style={{ backgroundColor: "#FFFFFF", borderRadius: "6px", border: "1px solid #D1FAE5", padding: "8px" }}>
                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px" , flexWrap: "wrap", gap: "10px" }}>
                              <span style={{ fontSize: "11px", fontWeight: 700, color: "#065F46" }}>
                                Material: <strong>{mat.materialName}</strong> {mat.skuCode && <span style={{ fontFamily: "var(--font-mono)", color: "#047857" }}>({mat.skuCode})</span>}
                              </span>
                              <span style={{ fontSize: "10px", fontWeight: 700, padding: "1px 6px", borderRadius: "3px", backgroundColor: mat.selectionMethod === "FEFO" ? "#FEF3C7" : "#E0E7FF", color: mat.selectionMethod === "FEFO" ? "#B45309" : "#4338CA" }}>
                                Policy: {mat.selectionMethod}
                              </span>
                            </div>

                            {mat.lots && mat.lots.length > 0 ? (
                              <div style={{ overflowX: "auto" }}>
                                <table style={{ width: "100%", fontSize: "11px", borderCollapse: "collapse" }}>
                                  <thead>
                                    <tr style={{ textAlign: "left", backgroundColor: "#F9FAFB", borderBottom: "1px solid #E5E7EB", color: "#4B5563" }}>
                                      <th style={{ padding: "4px 8px", width: "60px", textAlign: "center" }}>Priority</th>
                                      <th style={{ padding: "4px 8px" }}>Lot / Batch</th>
                                      <th style={{ padding: "4px 8px", textAlign: "right" }}>Available Qty</th>
                                      <th style={{ padding: "4px 8px", textAlign: "center" }}>Received Date</th>
                                      <th style={{ padding: "4px 8px", textAlign: "center" }}>Expiry Date</th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {mat.lots.map((lot) => (
                                      <tr key={lot.lotId} style={{ borderBottom: "1px solid #F3F4F6" }}>
                                        <td style={{ padding: "4px 8px", textAlign: "center" }}>
                                          <span style={{
                                            display: "inline-block",
                                            width: "20px",
                                            height: "20px",
                                            lineHeight: "20px",
                                            borderRadius: "50%",
                                            textAlign: "center",
                                            fontSize: "10px",
                                            fontWeight: 800,
                                            backgroundColor: lot.priority === 1 ? "#059669" : "#E5E7EB",
                                            color: lot.priority === 1 ? "#FFFFFF" : "#374151"
                                          }}>
                                            {lot.priority}
                                          </span>
                                        </td>
                                        <td style={{ padding: "4px 8px", fontFamily: "var(--font-mono)", fontWeight: 700, color: "#1D4ED8" }}>
                                          {lot.lotNumber}
                                        </td>
                                        <td style={{ padding: "4px 8px", textAlign: "right", fontWeight: 700, color: "#059669" }}>
                                          {Number(lot.availableQuantity).toLocaleString()} {lot.uom}
                                        </td>
                                        <td style={{ padding: "4px 8px", textAlign: "center", color: "#4B5563", fontSize: "10px" }}>
                                          {lot.receivedDate ? new Date(lot.receivedDate).toLocaleDateString([], { day: '2-digit', month: 'short' }) : "—"}
                                        </td>
                                        <td style={{ padding: "4px 8px", textAlign: "center", fontSize: "10px" }}>
                                          {lot.expiryDate ? (
                                            <span style={{ fontWeight: 600, color: "#B45309" }}>
                                              {new Date(lot.expiryDate).toLocaleDateString([], { day: '2-digit', month: 'short' })}
                                            </span>
                                          ) : (
                                            <span style={{ color: "#9CA3AF", fontStyle: "italic" }}>No Expiry</span>
                                          )}
                                        </td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            ) : (
                              <div style={{ fontSize: "10px", color: "#9CA3AF", fontStyle: "italic" }}>
                                No available inventory lots currently in stock for this raw material.
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Task 15 Actual Raw-Material Consumption Section */}
                  <div style={{ marginTop: "12px", paddingTop: "12px", borderTop: "1px dashed #BBF7D0" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px", flexWrap: "wrap", gap: "8px" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                        <span style={{ fontSize: "11px", fontWeight: 800, textTransform: "uppercase", color: "#15803D", letterSpacing: "0.5px" }}>
                          Actual Raw-Material Consumption (Lot/Batch Tracking)
                        </span>
                        {consumptionDetails?.summary && (
                          <span style={{ fontSize: "10px", fontWeight: 700, padding: "2px 8px", borderRadius: "4px", backgroundColor: "#DCFCE7", color: "#166534", border: "1px solid #86EFAC" }}>
                            {consumptionDetails.consumptions?.length || 0} Lot Records Logged
                          </span>
                        )}
                      </div>

                      <div style={{ display: "flex", gap: "8px" }}>
                        {consumptionDetails?.consumptions?.some((c) => !c.inventoryDeducted) && (
                          <button
                            type="button"
                            onClick={handleDeductAllInventory}
                            disabled={isDeductingAll}
                            style={{
                              padding: "5px 12px",
                              borderRadius: "6px",
                              fontSize: "11px",
                              fontWeight: 700,
                              backgroundColor: "#2563EB",
                              color: "#FFFFFF",
                              border: "none",
                              cursor: isDeductingAll ? "not-allowed" : "pointer",
                              display: "inline-flex",
                              alignItems: "center",
                              gap: "5px",
                              boxShadow: "0 1px 2px rgba(0,0,0,0.05)"
                            }}
                          >
                            {isDeductingAll ? "Deducting..." : "⚡ Deduct All Pending"}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleOpenConsumptionModal()}
                          disabled={isLoadingConsumption}
                          style={{
                            padding: "5px 14px",
                            borderRadius: "6px",
                            fontSize: "11px",
                            fontWeight: 700,
                            backgroundColor: "#059669",
                            color: "#FFFFFF",
                            border: "none",
                            cursor: "pointer",
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "5px",
                            boxShadow: "0 1px 2px rgba(0,0,0,0.05)"
                          }}
                        >
                          + Record Consumption
                        </button>
                      </div>
                    </div>

                    {consumptionDetails && consumptionDetails.summary && consumptionDetails.summary.length > 0 ? (
                      <div style={{ overflowX: "auto" }}>
                        <table style={{ width: "100%", fontSize: "11px", borderCollapse: "collapse" }}>
                          <thead>
                            <tr style={{ textAlign: "left", color: "#065F46", borderBottom: "1px solid #A7F3D0" }}>
                              <th style={{ padding: "6px 4px" }}>Material</th>
                              <th style={{ padding: "6px 4px", textAlign: "right" }}>Required Qty</th>
                              <th style={{ padding: "6px 4px", textAlign: "right" }}>Allocated Qty</th>
                              <th style={{ padding: "6px 4px", textAlign: "right" }}>Reserved Qty</th>
                              <th style={{ padding: "6px 6px" }}>Lot / Batch</th>
                              <th style={{ padding: "6px 4px", textAlign: "right" }}>Actual Consumed Qty</th>
                              <th style={{ padding: "6px 4px", textAlign: "center" }}>UOM</th>
                              <th style={{ padding: "6px 4px", textAlign: "right" }}>Remaining Qty</th>
                              <th style={{ padding: "6px 4px", textAlign: "right" }}>Variance</th>
                              <th style={{ padding: "6px 4px", textAlign: "center" }}>Action</th>
                            </tr>
                          </thead>
                          <tbody>
                            {consumptionDetails.summary.map((mat, idx) => (
                              <tr key={mat.rawMaterialId || idx} style={{ borderBottom: "1px solid #D1FAE5" }}>
                                <td style={{ padding: "6px 4px", fontWeight: 600, color: "#065F46" }}>
                                  {mat.materialName}
                                  {mat.skuCode && <span style={{ fontSize: "10px", color: "#047857", marginLeft: "4px", fontFamily: "var(--font-mono)" }}>({mat.skuCode})</span>}
                                </td>
                                <td style={{ padding: "6px 4px", textAlign: "right", fontWeight: 700, color: "#334155" }}>
                                  {Number(mat.requiredQuantity).toLocaleString()}
                                </td>
                                <td style={{ padding: "6px 4px", textAlign: "right", fontWeight: 700, color: "#15803D" }}>
                                  {Number(mat.allocatedQuantity).toLocaleString()}
                                </td>
                                <td style={{ padding: "6px 4px", textAlign: "right", fontWeight: 700, color: "#047857" }}>
                                  {Number(mat.reservedQuantity).toLocaleString()}
                                </td>
                                <td style={{ padding: "6px 6px" }}>
                                  {mat.lots && mat.lots.length > 0 ? (
                                    <div style={{ display: "flex", flexWrap: "wrap", gap: "4px" }}>
                                      {mat.lots.map((l, lIdx) => (
                                        <span
                                          key={l.consumptionId || lIdx}
                                          style={{
                                            fontSize: "10px",
                                            fontWeight: 700,
                                            padding: "1px 6px",
                                            borderRadius: "3px",
                                            backgroundColor: l.inventoryDeducted ? "#DCFCE7" : "#E0F2FE",
                                            color: l.inventoryDeducted ? "#166534" : "#0369A1",
                                            border: l.inventoryDeducted ? "1px solid #BBF7D0" : "1px solid #BAE6FD",
                                            fontFamily: "var(--font-mono)"
                                          }}
                                          title={`Consumed ${l.quantity} ${l.uom}${l.inventoryDeducted ? ' (Deducted)' : ' (Pending Deduction)'}`}
                                        >
                                          {l.lotNumber}: {Number(l.quantity).toLocaleString()} {l.uom} {l.inventoryDeducted ? '✓' : ''}
                                        </span>
                                      ))}
                                    </div>
                                  ) : (
                                    <span style={{ fontSize: "10px", color: "#9CA3AF", fontStyle: "italic" }}>No lot recorded</span>
                                  )}
                                </td>
                                <td style={{ padding: "6px 4px", textAlign: "right", fontWeight: 800, color: mat.actualConsumedQuantity > 0 ? "#059669" : "#6B7280" }}>
                                  {Number(mat.actualConsumedQuantity).toLocaleString()}
                                </td>
                                <td style={{ padding: "6px 4px", textAlign: "center", fontWeight: 600, color: "#475569" }}>
                                  {mat.uom}
                                </td>
                                <td style={{ padding: "6px 4px", textAlign: "right", fontWeight: 700, color: Number(mat.remainingQuantity) > 0 ? "#B45309" : "#15803D" }}>
                                  {Number(mat.remainingQuantity).toLocaleString()}
                                </td>
                                <td style={{ padding: "6px 4px", textAlign: "right", fontWeight: 800 }}>
                                  <span
                                    style={{
                                      fontSize: "10px",
                                      padding: "1px 5px",
                                      borderRadius: "3px",
                                      backgroundColor:
                                        mat.varianceQuantity === 0
                                          ? "#F3F4F6"
                                          : mat.varianceQuantity < 0
                                          ? "#DCFCE7"
                                          : "#FEE2E2",
                                      color:
                                        mat.varianceQuantity === 0
                                          ? "#4B5563"
                                          : mat.varianceQuantity < 0
                                          ? "#15803D"
                                          : "#DC2626"
                                    }}
                                  >
                                    {mat.varianceQuantity > 0 ? `+${mat.varianceQuantity}` : mat.varianceQuantity} {mat.uom}
                                  </span>
                                </td>
                                <td style={{ padding: "6px 4px", textAlign: "center" }}>
                                  <button
                                    type="button"
                                    onClick={() => handleOpenConsumptionModal(mat)}
                                    style={{
                                      padding: "2px 8px",
                                      borderRadius: "4px",
                                      fontSize: "10px",
                                      fontWeight: 700,
                                      backgroundColor: "#FFFFFF",
                                      color: "#059669",
                                      border: "1px solid #A7F3D0",
                                      cursor: "pointer"
                                    }}
                                  >
                                    + Log Lot
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>

                        {/* Audit Trail List of Exact Lots Consumed and Inventory Deduction Status */}
                        {consumptionDetails.consumptions && consumptionDetails.consumptions.length > 0 && (
                          <div style={{ marginTop: "12px", paddingTop: "10px", borderTop: "1px solid #A7F3D0" }}>
                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px" , flexWrap: "wrap", gap: "10px" }}>
                              <span style={{ fontSize: "11px", fontWeight: 800, color: "#065F46", textTransform: "uppercase" }}>
                                Exact Lot Consumption & Inventory Deduction Status:
                              </span>
                              <span style={{ fontSize: "10px", color: "#047857" }}>
                                Real database values • Inventory transactions tracked
                              </span>
                            </div>
                            <div style={{ overflowX: "auto" }}>
                              <table style={{ width: "100%", fontSize: "11px", borderCollapse: "collapse", backgroundColor: "#FFFFFF", borderRadius: "6px", overflow: "hidden", border: "1px solid #E5E7EB" }}>
                                <thead>
                                  <tr style={{ textAlign: "left", backgroundColor: "#F9FAFB", borderBottom: "1px solid #E5E7EB", color: "#4B5563" }}>
                                    <th style={{ padding: "6px 8px" }}>Material</th>
                                    <th style={{ padding: "6px 8px" }}>Lot / Batch</th>
                                    <th style={{ padding: "6px 8px", textAlign: "right" }}>Actual Consumed</th>
                                    <th style={{ padding: "6px 8px", textAlign: "right" }}>Current Lot Stock</th>
                                    <th style={{ padding: "6px 8px", textAlign: "center" }}>Deduction Status</th>
                                    <th style={{ padding: "6px 8px", textAlign: "center" }}>Action</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {consumptionDetails.consumptions.map((c) => (
                                    <tr key={c.id} style={{ borderBottom: "1px solid #F3F4F6" }}>
                                      <td style={{ padding: "6px 8px", fontWeight: 600, color: "#111827" }}>
                                        {c.materialName || "Material"}
                                        {c.skuCode && <span style={{ fontSize: "10px", color: "#6B7280", marginLeft: "4px", fontFamily: "var(--font-mono)" }}>({c.skuCode})</span>}
                                      </td>
                                      <td style={{ padding: "6px 8px", fontFamily: "var(--font-mono)", fontWeight: 700, color: "#2563EB" }}>
                                        {c.lotNumber}
                                      </td>
                                      <td style={{ padding: "6px 8px", textAlign: "right", fontWeight: 800, color: "#059669" }}>
                                        {Number(c.quantity).toLocaleString()} {c.uom}
                                      </td>
                                      <td style={{ padding: "6px 8px", textAlign: "right", fontWeight: 700, color: "#374151" }}>
                                        <div>{Number(c.currentInventoryQuantity || 0).toLocaleString()} {c.uom}</div>
                                        {!c.inventoryDeducted && Number(c.quantity) > Number(c.currentInventoryQuantity || 0) && (
                                          <div style={{ fontSize: "9px", color: "#DC2626", fontWeight: 800 }}>
                                            ⚠ Insufficient Stock
                                          </div>
                                        )}
                                      </td>
                                      <td style={{ padding: "6px 8px", textAlign: "center" }}>
                                        {c.inventoryDeducted ? (
                                          <span style={{ fontSize: "10px", fontWeight: 700, padding: "2px 8px", borderRadius: "4px", backgroundColor: "#DCFCE7", color: "#15803D", border: "1px solid #BBF7D0", display: "inline-block" }}>
                                            ✓ Deducted
                                          </span>
                                        ) : (
                                          <span style={{ fontSize: "10px", fontWeight: 700, padding: "2px 8px", borderRadius: "4px", backgroundColor: "#FEF3C7", color: "#B45309", border: "1px solid #FDE68A", display: "inline-block" }}>
                                            Pending Deduction
                                          </span>
                                        )}
                                      </td>
                                      <td style={{ padding: "6px 8px", textAlign: "center" }}>
                                        {c.inventoryDeducted ? (
                                          <span style={{ fontSize: "10px", color: "#6B7280", fontStyle: "italic" }}>
                                            {c.inventoryDeductedAt ? new Date(c.inventoryDeductedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : "Processed"}
                                          </span>
                                        ) : (
                                          <button
                                            type="button"
                                            onClick={() => handleDeductInventory(c.id)}
                                            disabled={deductingConsumptionId === c.id}
                                            style={{
                                              padding: "3px 10px",
                                              borderRadius: "4px",
                                              fontSize: "10px",
                                              fontWeight: 700,
                                              backgroundColor: "#059669",
                                              color: "#FFFFFF",
                                              border: "none",
                                              cursor: deductingConsumptionId === c.id ? "not-allowed" : "pointer",
                                              opacity: deductingConsumptionId === c.id ? 0.7 : 1
                                            }}
                                          >
                                            {deductingConsumptionId === c.id ? "Deducting..." : "Deduct Inventory"}
                                          </button>
                                        )}
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          </div>
                        )}

                        {/* Task 17: Inventory Transactions Audit Trail */}
                        <div style={{ marginTop: "14px", paddingTop: "12px", borderTop: "2px dashed #6EE7B7" }}>
                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" , flexWrap: "wrap", gap: "10px" }}>
                            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                              <span style={{ fontSize: "11px", fontWeight: 800, color: "#065F46", textTransform: "uppercase", letterSpacing: "0.5px" }}>
                                Inventory Transactions (Task 17 Stock Movement Audit Trail)
                              </span>
                              <span style={{ fontSize: "10px", fontWeight: 700, padding: "2px 6px", borderRadius: "10px", backgroundColor: "#D1FAE5", color: "#065F46", border: "1px solid #A7F3D0" }}>
                                {inventoryTransactions.length} {inventoryTransactions.length === 1 ? "Record" : "Records"}
                              </span>
                            </div>
                            <span style={{ fontSize: "10px", color: "#047857" }}>
                              Real database movements • Atomically generated
                            </span>
                          </div>

                          {isLoadingTransactions ? (
                            <div style={{ fontSize: "11px", color: "#047857", fontStyle: "italic", padding: "8px 0" }}>
                              Loading inventory transactions from database...
                            </div>
                          ) : inventoryTransactions.length === 0 ? (
                            <div style={{ fontSize: "11px", color: "#6B7280", padding: "8px", backgroundColor: "#F9FAFB", borderRadius: "6px", border: "1px dashed #D1D5DB" }}>
                              No inventory movements recorded yet. Deduct raw-material inventory above to generate transaction records.
                            </div>
                          ) : (
                            <div style={{ overflowX: "auto" }}>
                              <table style={{ width: "100%", fontSize: "11px", borderCollapse: "collapse", backgroundColor: "#FFFFFF", borderRadius: "6px", overflow: "hidden", border: "1px solid #E5E7EB" }}>
                                <thead>
                                  <tr style={{ textAlign: "left", backgroundColor: "#F3F4F6", borderBottom: "1px solid #E5E7EB", color: "#374151" }}>
                                    <th style={{ padding: "6px 8px" }}>Transaction ID</th>
                                    <th style={{ padding: "6px 8px" }}>Date / Time</th>
                                    <th style={{ padding: "6px 8px" }}>Material</th>
                                    <th style={{ padding: "6px 8px" }}>Lot / Batch</th>
                                    <th style={{ padding: "6px 8px", textAlign: "center" }}>Type</th>
                                    <th style={{ padding: "6px 8px", textAlign: "right" }}>Quantity</th>
                                    <th style={{ padding: "6px 8px", textAlign: "right" }}>Stock Movement</th>
                                    <th style={{ padding: "6px 8px" }}>Order / Ref</th>
                                    <th style={{ padding: "6px 8px" }}>Created By</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {inventoryTransactions.map((tx) => (
                                    <tr key={tx.id} style={{ borderBottom: "1px solid #F3F4F6" }}>
                                      <td style={{ padding: "6px 8px", fontFamily: "var(--font-mono)", fontWeight: 700, color: "#1E40AF" }}>
                                        {tx.id.startsWith("TXN-") ? tx.id : `TXN-${tx.id.slice(0, 8)}`}
                                      </td>
                                      <td style={{ padding: "6px 8px", color: "#4B5563" }}>
                                        {tx.createdAt ? new Date(tx.createdAt).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' }) : "—"}
                                      </td>
                                      <td style={{ padding: "6px 8px", fontWeight: 600, color: "#111827" }}>
                                        {tx.materialName || tx.rawMaterialId || "Material"}
                                        {tx.skuCode && <span style={{ fontSize: "10px", color: "#6B7280", marginLeft: "4px", fontFamily: "var(--font-mono)" }}>({tx.skuCode})</span>}
                                      </td>
                                      <td style={{ padding: "6px 8px", fontFamily: "var(--font-mono)", fontWeight: 700, color: "#2563EB" }}>
                                        {tx.lotNumber || tx.inventoryLotId || "—"}
                                      </td>
                                      <td style={{ padding: "6px 8px", textAlign: "center" }}>
                                        <span style={{ fontSize: "10px", fontWeight: 700, padding: "2px 6px", borderRadius: "4px", backgroundColor: "#FEF2F2", color: "#DC2626", border: "1px solid #FECACA" }}>
                                          {tx.transactionType || tx.type || "CONSUMPTION"}
                                        </span>
                                      </td>
                                      <td style={{ padding: "6px 8px", textAlign: "right", fontWeight: 800, color: "#DC2626" }}>
                                        -{Number(tx.quantity).toLocaleString()} {tx.uom}
                                      </td>
                                      <td style={{ padding: "6px 8px", textAlign: "right", fontFamily: "var(--font-mono)", fontSize: "10px", color: "#4B5563" }}>
                                        {tx.previousQuantity != null && tx.remainingQuantity != null ? (
                                          <span>
                                            {Number(tx.previousQuantity).toLocaleString()} → <strong style={{ color: "#059669" }}>{Number(tx.remainingQuantity).toLocaleString()}</strong> {tx.uom}
                                          </span>
                                        ) : "—"}
                                      </td>
                                      <td style={{ padding: "6px 8px", fontSize: "10px", color: "#6B7280" }}>
                                        <div style={{ fontFamily: "var(--font-mono)", fontWeight: 600, color: "#374151" }}>{tx.orderNumber || selectedOrderDetails.orderNumber}</div>
                                        {tx.consumptionId && <div style={{ fontSize: "9px" }}>Ref: {tx.consumptionId.slice(0, 8)}</div>}
                                      </td>
                                      <td style={{ padding: "6px 8px", color: "#4B5563" }}>
                                        {tx.performedByName || tx.performedBy || "System"}
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          )}
                        </div>
                      </div>
                    ) : (
                      <div style={{ fontSize: "12px", color: "#047857" }}>
                        Click "Record Consumption" to log actual consumed raw materials against specific inventory lots.
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Linked Routing & Sequential Steps Card */}
              {(selectedOrderDetails.routing || selectedOrderDetails.routingDetails || selectedOrderDetails.orderType === "PROCESSING") && (
                <div style={{ backgroundColor: "#F0F9FF", padding: "12px 16px", borderRadius: "8px", border: "1px solid #BAE6FD" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px" , flexWrap: "wrap", gap: "10px" }}>
                    <span style={{ fontSize: "11px", fontWeight: 800, textTransform: "uppercase", color: "#0369A1", letterSpacing: "0.5px" }}>
                      Processing Routing & Sequential Steps
                    </span>
                    <span style={{ fontSize: "10px", fontWeight: 700, padding: "2px 8px", borderRadius: "4px", backgroundColor: "#E0F2FE", color: "#075985" }}>
                      Revision: {selectedOrderDetails.routingDetails?.revision || "R1"}
                    </span>
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "10px", fontSize: "12px", marginBottom: selectedOrderDetails.routingDetails?.steps?.length ? "10px" : "0" }}>
                    <div>
                      <span style={{ color: "#0284C7", fontSize: "11px", display: "block" }}>Routing Code:</span>
                      <strong style={{ color: "#0C4A6E" }}>{selectedOrderDetails.routingCode || selectedOrderDetails.routing || "SAUSAGE-ROUTING-01"}</strong>
                    </div>
                    <div>
                      <span style={{ color: "#0284C7", fontSize: "11px", display: "block" }}>Run Rate / Setup:</span>
                      <strong style={{ color: "#0C4A6E" }}>
                        {selectedOrderDetails.routingDetails?.stdRunRateBph ? `${selectedOrderDetails.routingDetails.stdRunRateBph} BPH` : "Standard Rate"} • {selectedOrderDetails.routingDetails?.setupDurationMin || 30} mins setup
                      </strong>
                    </div>
                  </div>

                  {selectedOrderDetails.routingDetails?.steps && selectedOrderDetails.routingDetails.steps.length > 0 && (
                    <div style={{ marginTop: "8px", paddingTop: "8px", borderTop: "1px dashed #BAE6FD" }}>
                      <div style={{ fontSize: "11px", fontWeight: 700, color: "#0369A1", marginBottom: "6px" }}>
                        Sequential Process Operations (Future Batch Execution Steps):
                      </div>
                      <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                        {selectedOrderDetails.routingDetails.steps.map((st, idx) => (
                          <div
                            key={st.id || idx}
                            style={{
                              padding: "6px 10px",
                              borderRadius: "6px",
                              backgroundColor: "#FFFFFF",
                              border: "1px solid #E0F2FE",
                              display: "flex",
                              justifyContent: "space-between",
                              alignItems: "center",
                              fontSize: "11px"
                            }}
                          >
                            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                              <span style={{ fontWeight: 800, padding: "2px 6px", borderRadius: "4px", backgroundColor: "#0284C7", color: "#FFFFFF", fontSize: "10px" }}>
                                Step {idx + 1}
                              </span>
                              <strong style={{ color: "#0C4A6E" }}>{st.operationName}</strong>
                              <span style={{ color: "var(--text-muted)", fontSize: "10px" }}>({st.operationCode})</span>
                            </div>
                            <div style={{ fontSize: "10px", color: "#0369A1", fontWeight: 600 }}>
                              {st.workCenterName ? `Work Center: ${st.workCenterName}` : st.instructions || "Standard Operation"}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* APS Finite Schedule Linkage Card */}
              {(selectedOrderDetails.apsScheduleId || selectedOrderDetails.apsSchedule) && (
                <div style={{ backgroundColor: "#F5F3FF", padding: "12px 16px", borderRadius: "8px", border: "1px solid #DDD6FE" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px" , flexWrap: "wrap", gap: "10px" }}>
                    <span style={{ fontSize: "11px", fontWeight: 800, textTransform: "uppercase", color: "#6D28D9", letterSpacing: "0.5px" }}>
                      APS Finite Schedule Linkage
                    </span>
                    <span style={{ fontSize: "10px", fontWeight: 700, padding: "2px 8px", borderRadius: "4px", backgroundColor: "#EDE9FE", color: "#5B21B6" }}>
                      Schedule Status: {selectedOrderDetails.apsSchedule?.status || "PUBLISHED"}
                    </span>
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "10px", fontSize: "12px" }}>
                    <div>
                      <span style={{ color: "#7C3AED", fontSize: "11px", display: "block" }}>Scheduled Line / Work Center:</span>
                      <strong style={{ color: "#2E1065" }}>{selectedOrderDetails.apsSchedule?.lineName || "Line 2"}</strong>
                    </div>
                    <div>
                      <span style={{ color: "#7C3AED", fontSize: "11px", display: "block" }}>Scheduled Planned Window:</span>
                      <strong style={{ color: "#2E1065", fontFamily: "var(--font-mono)" }}>
                        {selectedOrderDetails.apsSchedule?.plannedStart ? new Date(selectedOrderDetails.apsSchedule.plannedStart).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : "08:00"}
                        {" — "}
                        {selectedOrderDetails.apsSchedule?.plannedEnd ? new Date(selectedOrderDetails.apsSchedule.plannedEnd).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : "14:00"}
                      </strong>
                    </div>
                  </div>
                </div>
              )}

              {/* Attributes Grid */}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "14px", fontSize: "13px" }}>
                <div>
                  <span style={{ color: "var(--text-muted)", fontSize: "11px", display: "block" }}>Product SKU</span>
                  <strong style={{ color: "var(--text-primary)" }}>{getName(selectedOrderDetails)}</strong>
                  <div style={{ fontSize: "11px", color: "#8C5B23", fontFamily: "var(--font-mono)", fontWeight: 700 }}>{getCode(selectedOrderDetails)}</div>
                </div>
                <div>
                  <span style={{ color: "var(--text-muted)", fontSize: "11px", display: "block" }}>Company & Plant</span>
                  <strong style={{ color: "var(--text-primary)" }}>{selectedOrderDetails.plantName || "Main Plant"}</strong>
                  <div style={{ fontSize: "11px", color: "var(--text-muted)" }}>{selectedOrderDetails.companyName || "—"}</div>
                </div>
                <div>
                  <span style={{ color: "var(--text-muted)", fontSize: "11px", display: "block" }}>Production Line</span>
                  <strong style={{ color: "var(--text-primary)" }}>{getLineName(selectedOrderDetails) || "Flexible / Unassigned"}</strong>
                </div>
                <div>
                  <span style={{ color: "var(--text-muted)", fontSize: "11px", display: "block" }}>Target Quantity</span>
                  <strong style={{ color: "var(--text-primary)", fontFamily: "var(--font-mono)" }}>
                    {getTarget(selectedOrderDetails).toLocaleString()} {selectedOrderDetails.uom || selectedOrderDetails.unit || "Units"}
                  </strong>
                </div>
                <div>
                  <span style={{ color: "var(--text-muted)", fontSize: "11px", display: "block" }}>Actual Produced</span>
                  <strong style={{ color: "#059669", fontFamily: "var(--font-mono)" }}>
                    {getProduced(selectedOrderDetails).toLocaleString()} {selectedOrderDetails.uom || selectedOrderDetails.unit || "Units"}
                  </strong>
                </div>
                <div>
                  <span style={{ color: "var(--text-muted)", fontSize: "11px", display: "block" }}>Created By</span>
                  <strong style={{ color: "var(--text-primary)" }}>{selectedOrderDetails.createdByName || "System"}</strong>
                </div>
                <div>
                  <span style={{ color: "var(--text-muted)", fontSize: "11px", display: "block" }}>Planned Start</span>
                  <div style={{ fontSize: "12px", fontFamily: "var(--font-mono)" }}>
                    {selectedOrderDetails.plannedStart ? new Date(selectedOrderDetails.plannedStart).toLocaleString() : "—"}
                  </div>
                </div>
                <div>
                  <span style={{ color: "var(--text-muted)", fontSize: "11px", display: "block" }}>Planned End</span>
                  <div style={{ fontSize: "12px", fontFamily: "var(--font-mono)" }}>
                    {selectedOrderDetails.plannedEnd ? new Date(selectedOrderDetails.plannedEnd).toLocaleString() : "—"}
                  </div>
                </div>
                <div>
                  <span style={{ color: "var(--text-muted)", fontSize: "11px", display: "block" }}>Order Hierarchy</span>
                  {selectedOrderDetails.parentOrderNumber || selectedOrderDetails.parent?.orderNumber ? (
                    <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                      <span style={{ fontSize: "12px", color: "var(--text-primary)", fontWeight: 700 }}>
                        ↳ Child of <span style={{ fontFamily: "var(--font-mono)", color: "#8C5B23" }}>{selectedOrderDetails.parentOrderNumber || selectedOrderDetails.parent?.orderNumber}</span>
                      </span>
                    </div>
                  ) : (
                    <span style={{ fontSize: "12px", color: "var(--text-secondary)", fontWeight: 600 }}>
                      {Number(selectedOrderDetails.childCount) > 0 ? `Parent Order (${selectedOrderDetails.childCount} sub-orders)` : "Standalone Master Order"}
                    </span>
                  )}
                </div>
              </div>

              {/* Linked Child Orders (for Parent Order) */}
              {selectedOrderDetails.children && selectedOrderDetails.children.length > 0 && (
                <div style={{ border: "1px solid var(--border-subtle)", borderRadius: "8px", padding: "14px", backgroundColor: "var(--bg-card-subtle)" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "10px" , flexWrap: "wrap", gap: "10px" }}>
                    <span style={{ fontSize: "12px", fontWeight: 800, color: "var(--text-primary)", textTransform: "uppercase", letterSpacing: "0.5px" }}>
                      Linked Child Orders ({selectedOrderDetails.children.length})
                    </span>
                    <span style={{ fontSize: "11px", color: "var(--text-muted)" }}>
                      Sub-orders executing under {selectedOrderDetails.orderNumber}
                    </span>
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                    {selectedOrderDetails.children.map((child) => (
                      <div
                        key={child.id}
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          padding: "10px 12px",
                          borderRadius: "6px",
                          backgroundColor: "#FFFFFF",
                          border: "1px solid var(--border-subtle)",
                          fontSize: "12px"
                        }}
                      >
                        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                          <span style={{ fontFamily: "var(--font-mono)", fontWeight: 800, color: "#8C5B23" }}>
                            {child.orderNumber}
                          </span>
                          <Badge variant={child.orderType === "PROCESSING" ? "purple" : "amber"}>
                            {child.orderType}
                          </Badge>
                          <span style={{ color: "var(--text-muted)", fontSize: "11px" }}>
                            {child.materialFlow || (child.orderType === "PROCESSING" ? "Raw Material → Processing → WIP" : "WIP → Packaging → Finished Goods")}
                          </span>
                        </div>
                        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                          <span style={{ fontFamily: "var(--font-mono)", fontWeight: 700 }}>
                            {Number(child.targetQuantity).toLocaleString()} {child.uom}
                          </span>
                          <Badge variant={child.status === "RUNNING" ? "emerald" : (child.status === "COMPLETED" ? "cyan" : "slate")}>
                            {child.status}
                          </Badge>
                          <button
                            type="button"
                            onClick={() => setSelectedOrderDetails(child)}
                            title="View Child Order"
                            style={{
                              padding: "3px 8px",
                              borderRadius: "4px",
                              fontSize: "11px",
                              fontWeight: 700,
                              backgroundColor: "var(--bg-card-subtle)",
                              color: "var(--text-primary)",
                              border: "1px solid var(--border-subtle)",
                              cursor: "pointer"
                            }}
                          >
                            View
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Notes */}
              {selectedOrderDetails.notes && (
                <div style={{ padding: "10px 14px", backgroundColor: "var(--bg-card-subtle)", borderRadius: "8px", border: "1px solid var(--border-subtle)" }}>
                  <div style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", marginBottom: "4px" }}>Notes / Instructions:</div>
                  <div style={{ fontSize: "12px", color: "var(--text-primary)" }}>{selectedOrderDetails.notes}</div>
                </div>
              )}

              {/* Status Flow Buttons */}
              <div style={{ borderTop: "1px solid var(--border-subtle)", paddingTop: "14px" }}>
                <span style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", display: "block", marginBottom: "8px" }}>Workflow State Transitions:</span>
                <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                  {["PLANNED", "SCHEDULED", "RELEASED", "RUNNING", "QA_PENDING", "COMPLETED"].map((st) => (
                    <button
                      key={st}
                      onClick={async () => {
                        await updateOrderStatus(selectedOrderDetails.id, st);
                        await loadOrders();
                        setSelectedOrderDetails((prev) => ({ ...prev, status: st }));
                        addToast(`Order ${selectedOrderDetails.orderNumber || selectedOrderDetails.id} transitioned to ${st}!`, "success");
                      }}
                      style={{
                        padding: "6px 12px",
                        borderRadius: "6px",
                        fontSize: "11px",
                        fontWeight: 700,
                        backgroundColor: (selectedOrderDetails.status || "").toUpperCase() === st ? "#C89547" : "var(--bg-card-subtle)",
                        color: (selectedOrderDetails.status || "").toUpperCase() === st ? "#261603" : "var(--text-secondary)",
                        border: (selectedOrderDetails.status || "").toUpperCase() === st ? "1px solid #E8C182" : "1px solid var(--border-subtle)",
                        cursor: "pointer"
                      }}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>

              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "10px", marginTop: "10px", borderTop: "1px solid var(--border-subtle)", paddingTop: "14px" , flexWrap: "wrap" }}>
                <button
                  type="button"
                  onClick={() => {
                    handleDeleteOrder(selectedOrderDetails);
                    setSelectedOrderDetails(null);
                  }}
                  style={{
                    padding: "7px 12px",
                    borderRadius: "6px",
                    fontSize: "12px",
                    fontWeight: 700,
                    color: "#DC2626",
                    backgroundColor: "rgba(239, 68, 68, 0.08)",
                    border: "1px solid rgba(239, 68, 68, 0.3)",
                    cursor: "pointer",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "6px"
                  }}
                >
                  <Trash2 size={14} /> Delete Order
                </button>
                <div style={{ display: "flex", gap: "8px" }}>
                  <Button
                    variant="primary"
                    onClick={() => {
                      handleOpenEditModal(selectedOrderDetails);
                      setSelectedOrderDetails(null);
                    }}
                  >
                    Edit Order
                  </Button>
                  <Button variant="secondary" onClick={() => setSelectedOrderDetails(null)}>
                    Close
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Record Consumption Modal (Task 15) */}
      {isConsumptionModalOpen && (
        <div style={{ position: "fixed", inset: 0, backgroundColor: "rgba(0, 0, 0, 0.5)", zIndex: 9999, display: "flex", alignItems: "center", justifyContent: "center", padding: "16px" }}>
          <div style={{ backgroundColor: "#FFFFFF", borderRadius: "10px", width: "100%", maxWidth: "520px", boxShadow: "0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)", overflow: "hidden" }}>
            <div style={{ padding: "16px 20px", borderBottom: "1px solid var(--border-subtle)", display: "flex", justifyContent: "space-between", alignItems: "center", backgroundColor: "#F0FDF4" , flexWrap: "wrap", gap: "10px" }}>
              <div>
                <h3 style={{ margin: 0, fontSize: "16px", fontWeight: 800, color: "#166534" }}>Record Actual Raw-Material Consumption</h3>
                <div style={{ fontSize: "11px", color: "#15803D", marginTop: "2px" }}>
                  Processing Order: <strong>{selectedOrderDetails?.orderNumber}</strong>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsConsumptionModalOpen(false)}
                style={{ background: "none", border: "none", fontSize: "18px", color: "#475569", cursor: "pointer", padding: "4px" }}
              >
                &times;
              </button>
            </div>

            <form onSubmit={handleRecordConsumptionSubmit} style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "14px" }}>
              {/* Material Selection */}
              <div>
                <label style={{ display: "block", fontSize: "12px", fontWeight: 700, marginBottom: "6px", color: "var(--text-primary)" }}>
                  Raw Material (BOM/Recipe Ingredient) <span style={{ color: "#DC2626" }}>*</span>
                </label>
                <select
                  value={consumptionForm.rawMaterialId}
                  onChange={(e) => {
                    const matId = e.target.value;
                    const ingList = consumptionDetails?.summary?.length > 0 ? consumptionDetails.summary : ingredientsDetails?.ingredients || [];
                    const selectedMat = ingList.find(m => (m.rawMaterialId || m.materialId || m.skuId) === matId);
                    setConsumptionForm(prev => ({
                      ...prev,
                      rawMaterialId: matId,
                      uom: selectedMat?.uom || prev.uom,
                      inventoryLotId: ""
                    }));
                    loadLotsForMaterial(matId);
                  }}
                  required
                  style={{ width: "100%", padding: "8px 10px", borderRadius: "6px", border: "1px solid var(--border-subtle)", fontSize: "13px" }}
                >
                  <option value="">-- Select Raw Material --</option>
                  {(consumptionDetails?.summary?.length > 0 ? consumptionDetails.summary : ingredientsDetails?.ingredients || []).map((m) => {
                    const mId = m.rawMaterialId || m.materialId || m.skuId;
                    return (
                      <option key={mId} value={mId}>
                        {m.materialName} {m.skuCode ? `(${m.skuCode})` : ""} — Req: {m.requiredQuantity} {m.uom}
                      </option>
                    );
                  })}
                </select>
              </div>

              {/* Lot / Batch Selection */}
              <div>
                <label style={{ display: "block", fontSize: "12px", fontWeight: 700, marginBottom: "6px", color: "var(--text-primary)" }}>
                  Inventory Lot / Batch <span style={{ color: "#DC2626" }}>*</span>
                  {isLoadingLots && <span style={{ fontSize: "11px", color: "#059669", marginLeft: "8px" }}>(Loading lots...)</span>}
                </label>
                <select
                  value={consumptionForm.inventoryLotId}
                  onChange={(e) => setConsumptionForm(prev => ({ ...prev, inventoryLotId: e.target.value }))}
                  required
                  disabled={isLoadingLots || availableLots.length === 0}
                  style={{ width: "100%", padding: "8px 10px", borderRadius: "6px", border: "1px solid var(--border-subtle)", fontSize: "13px" }}
                >
                  {availableLots.length === 0 ? (
                    <option value="">{isLoadingLots ? "Loading available lots..." : "No available lots found for this material"}</option>
                  ) : (
                    <>
                      <option value="">-- Select Inventory Lot --</option>
                      {availableLots.map((l) => (
                        <option key={l.id} value={l.id}>
                          {l.lotNumber} — Available: {Number(l.availableQuantity || l.currentQuantity).toLocaleString()} {l.uom} (Total: {l.currentQuantity})
                        </option>
                      ))}
                    </>
                  )}
                </select>
              </div>

              {/* Quantity & UOM */}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 280px), 1fr))", gap: "10px" }}>
                <div>
                  <label style={{ display: "block", fontSize: "12px", fontWeight: 700, marginBottom: "6px", color: "var(--text-primary)" }}>
                    Actual Consumed Quantity <span style={{ color: "#DC2626" }}>*</span>
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0.0001"
                    placeholder="e.g. 6950"
                    value={consumptionForm.quantity}
                    onChange={(e) => setConsumptionForm(prev => ({ ...prev, quantity: e.target.value }))}
                    required
                    style={{ width: "100%", padding: "8px 10px", borderRadius: "6px", border: "1px solid var(--border-subtle)", fontSize: "13px" }}
                  />
                </div>
                <div>
                  <label style={{ display: "block", fontSize: "12px", fontWeight: 700, marginBottom: "6px", color: "var(--text-primary)" }}>
                    UOM
                  </label>
                  <input
                    type="text"
                    value={consumptionForm.uom}
                    readOnly
                    style={{ width: "100%", padding: "8px 10px", borderRadius: "6px", border: "1px solid var(--border-subtle)", fontSize: "13px", backgroundColor: "#F3F4F6", color: "#374151" }}
                  />
                </div>
              </div>

              {/* Scope Notice */}
              <div style={{ padding: "8px 12px", backgroundColor: "#EFF6FF", borderRadius: "6px", border: "1px solid #BFDBFE", fontSize: "11px", color: "#1E40AF" }}>
                ℹ️ <strong>Scope Note:</strong> This records actual consumption against the exact lot/batch for traceability. Physical stock deduction is handled in Task 16.
              </div>

              {/* Buttons */}
              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "10px", borderTop: "1px solid var(--border-subtle)", paddingTop: "14px" }}>
                <button
                  type="button"
                  onClick={() => setIsConsumptionModalOpen(false)}
                  disabled={isRecordingConsumption}
                  style={{ padding: "8px 16px", borderRadius: "6px", border: "1px solid var(--border-subtle)", backgroundColor: "#FFFFFF", cursor: "pointer", fontSize: "12px", fontWeight: 600 }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isRecordingConsumption}
                  style={{
                    padding: "8px 18px",
                    borderRadius: "6px",
                    border: "none",
                    backgroundColor: "#059669",
                    color: "#FFFFFF",
                    fontSize: "12px",
                    fontWeight: 700,
                    cursor: isRecordingConsumption ? "not-allowed" : "pointer",
                    opacity: isRecordingConsumption ? 0.7 : 1
                  }}
                >
                  {isRecordingConsumption ? "Recording..." : "Save Consumption Record"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <PackagingRunModal
        isOpen={Boolean(packagingOrderForRun)}
        onClose={() => setPackagingOrderForRun(null)}
        order={packagingOrderForRun}
        onCompleted={() => loadOrders()}
      />
    </div>
  );
}

export default ProductionOrdersPage;
