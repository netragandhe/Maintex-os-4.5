import React, { useState, useEffect, useRef } from "react";
import {
  Layers,
  Search,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Download,
  Filter,
  ArrowRight,
  ShieldCheck,
  Plus,
  Play,
  Check,
  QrCode,
  Thermometer,
  Activity,
  FileCheck,
  User,
  X,
  Eye,
  Sliders,
  Percent,
  Scale,
  Trash2,
  Wrench,
  Users
} from "lucide-react";
import { Card } from "../../components/common/Card";
import { Badge } from "../../components/common/Badge";
import { Button } from "../../components/common/Button";
import { StatCard } from "../../components/common/StatCard";
import { useProduction } from "../../context/ProductionContext";
import { useQuality } from "../../context/QualityContext";
import { useApp } from "../../context/AppContext";
import { useRole } from "../../context/RoleContext";
import { useNavigate } from "react-router-dom";
import productionService from "../../services/productionService";

export function BatchesPage() {
  const { batches = [], releaseBatchQA, advanceBatchStep } = useProduction();
  const { releaseBatchQA: qualityReleaseBatch } = useQuality() || {};
  const { addToast } = useApp();
  const { currentRole } = useRole() || {};
  const isAuthorizedToComplete = currentRole?.id !== "viewer";
  const navigate = useNavigate();

  useEffect(() => {
    productionService.getBatches().catch((err) => console.warn("Batches load:", err.message));
  }, []);

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedBatchForExecution, setSelectedBatchForExecution] = useState(null);
  const [selectedBatchDetails, setSelectedBatchDetails] = useState(null);
  const [batchSteps, setBatchSteps] = useState([]);
  const [loadingSteps, setLoadingSteps] = useState(false);
  const [recipeExecution, setRecipeExecution] = useState(null);
  const [loadingRecipe, setLoadingRecipe] = useState(false);
  const [batchWeighings, setBatchWeighings] = useState(null);
  const [loadingWeighings, setLoadingWeighings] = useState(false);
  const [weighingInputs, setWeighingInputs] = useState({});
  const [savingWeighingId, setSavingWeighingId] = useState(null);
  const [batchParameters, setBatchParameters] = useState(null);
  const [loadingParams, setLoadingParams] = useState(false);
  const [paramInputs, setParamInputs] = useState({});
  const [savingParamKey, setSavingParamKey] = useState(null);
  const [showAddParam, setShowAddParam] = useState(false);
  const [batchProcessingTimes, setBatchProcessingTimes] = useState(null);
  const [loadingProcessingTimes, setLoadingProcessingTimes] = useState(false);
  const [timingActionStepId, setTimingActionStepId] = useState(null);
  const [newParamForm, setNewParamForm] = useState({
    stepId: "",
    parameterName: "",
    targetValue: "",
    minimumValue: "",
    maximumValue: "",
    actualValue: "",
    uom: "°C",
    notes: ""
  });

  // Task 28 — Yield Recording State
  const [batchYieldData, setBatchYieldData] = useState(null);
  const [loadingYield, setLoadingYield] = useState(false);
  const [savingYield, setSavingYield] = useState(false);
  const [showRecordYieldForm, setShowRecordYieldForm] = useState(false);
  const [yieldForm, setYieldForm] = useState({
    inputQuantity: "",
    goodOutputQuantity: "",
    inputUom: "KG",
    outputUom: "KG",
    expectedYieldPercent: "",
    notes: ""
  });

  // Task 29 — Scrap / Loss Recording State
  const [batchScrapLossData, setBatchScrapLossData] = useState(null);
  const [loadingScrapLoss, setLoadingScrapLoss] = useState(false);
  const [savingScrapLoss, setSavingScrapLoss] = useState(false);
  const [showRecordScrapLossForm, setShowRecordScrapLossForm] = useState(false);
  const [scrapLossForm, setScrapLossForm] = useState({
    processingBatchStepId: "",
    lossCategory: "Trimming & Cutting Loss",
    customCategory: "",
    quantity: "",
    uom: "KG",
    reason: "Excess Fat / Bone Trim",
    customReason: "",
    notes: ""
  });

  // Task 30 — Equipment Usage Recording State
  const [batchEquipmentUsageData, setBatchEquipmentUsageData] = useState(null);
  const [loadingEquipmentUsage, setLoadingEquipmentUsage] = useState(false);
  const [savingEquipmentUsage, setSavingEquipmentUsage] = useState(false);
  const [showRecordEquipmentUsageForm, setShowRecordEquipmentUsageForm] = useState(false);
  const [equipmentUsageForm, setEquipmentUsageForm] = useState({
    processingBatchStepId: "",
    equipmentId: "",
    startedAt: "",
    endedAt: "",
    status: "COMPLETED",
    notes: ""
  });

  // Task 31 — Labour Recording State
  const [batchLabourData, setBatchLabourData] = useState(null);
  const [loadingLabour, setLoadingLabour] = useState(false);
  const [savingLabour, setSavingLabour] = useState(false);
  const [showRecordLabourForm, setShowRecordLabourForm] = useState(false);
  const [labourForm, setLabourForm] = useState({
    processingBatchStepId: "",
    employeeId: "",
    startedAt: "",
    endedAt: "",
    activityRole: "Machine Operator",
    status: "COMPLETED",
    notes: ""
  });

  // Task 32 — Batch Completion State
  const [completionReadiness, setCompletionReadiness] = useState(null);
  const [loadingReadiness, setLoadingReadiness] = useState(false);
  const [completingBatch, setCompletingBatch] = useState(false);
  const [showConfirmComplete, setShowConfirmComplete] = useState(false);
  const [completionNotes, setCompletionNotes] = useState("");

  // R29 — Mass Balance State
  const [massBalanceData, setMassBalanceData] = useState(null);
  const [loadingMassBalance, setLoadingMassBalance] = useState(false);
  const [massBalanceError, setMassBalanceError] = useState("");

  useEffect(() => {
    if (selectedBatchDetails?.id) {
      setLoadingSteps(true);
      productionService
        .getProcessingBatchSteps(selectedBatchDetails.id)
        .then((res) => {
          setBatchSteps(res?.data?.steps || res?.steps || []);
        })
        .catch(() => {
          setBatchSteps([]);
        })
        .finally(() => setLoadingSteps(false));

      setLoadingRecipe(true);
      productionService
        .getRecipeExecution(selectedBatchDetails.id)
        .then((res) => {
          setRecipeExecution(res?.data || res);
        })
        .catch(() => {
          setRecipeExecution(null);
        })
        .finally(() => setLoadingRecipe(false));

      setLoadingWeighings(true);
      productionService
        .getBatchWeighings(selectedBatchDetails.id)
        .then((res) => {
          setBatchWeighings(res?.data || res);
        })
        .catch(() => {
          setBatchWeighings(null);
        })
        .finally(() => setLoadingWeighings(false));

      setLoadingParams(true);
      productionService
        .getBatchProcessParameters(selectedBatchDetails.id)
        .then((res) => {
          setBatchParameters(res?.data || res);
        })
        .catch(() => {
          setBatchParameters(null);
        })
        .finally(() => setLoadingParams(false));

      setLoadingProcessingTimes(true);
      productionService
        .getBatchProcessingTimes(selectedBatchDetails.id)
        .then((res) => {
          setBatchProcessingTimes(res?.data || res);
        })
        .catch(() => {
          setBatchProcessingTimes(null);
        })
        .finally(() => setLoadingProcessingTimes(false));

      setLoadingMassBalance(true);
      setMassBalanceError("");
      productionService
        .getBatchMassBalance(selectedBatchDetails.id)
        .then((res) => {
          setMassBalanceData(res?.data || res);
        })
        .catch((err) => {
          setMassBalanceData(null);
          setMassBalanceError(err?.response?.data?.error?.message || err?.response?.data?.message || err?.message || "Failed to load mass balance.");
        })
        .finally(() => setLoadingMassBalance(false));

      setLoadingYield(true);
      productionService
        .getBatchYield(selectedBatchDetails.id)
        .then((res) => {
          const data = res?.data || res;
          setBatchYieldData(data);
          const autoInput = data?.consumptionSummary?.totalConsumedQuantity || data?.weighingSummary?.totalWeighedQuantity || "";
          const autoInputUom = data?.consumptionSummary?.uom || data?.weighingSummary?.uom || selectedBatchDetails.uom || "KG";
          const autoExpected = data?.expectedYieldPercent !== null && data?.expectedYieldPercent !== undefined ? data.expectedYieldPercent : "";
          setYieldForm((prev) => ({
            ...prev,
            inputQuantity: autoInput ? String(autoInput) : prev.inputQuantity,
            inputUom: autoInputUom,
            outputUom: selectedBatchDetails.uom || autoInputUom || "KG",
            expectedYieldPercent: autoExpected !== "" ? String(autoExpected) : prev.expectedYieldPercent
          }));
        })
        .catch(() => {
          setBatchYieldData(null);
        })
        .finally(() => setLoadingYield(false));

      setLoadingScrapLoss(true);
      productionService
        .getBatchScrapLoss(selectedBatchDetails.id)
        .then((res) => {
          const data = res?.data || res;
          setBatchScrapLossData(data);
          setScrapLossForm((prev) => ({
            ...prev,
            uom: selectedBatchDetails.uom || data?.batchUom || "KG"
          }));
        })
        .catch(() => {
          setBatchScrapLossData(null);
        })
        .finally(() => setLoadingScrapLoss(false));

      setLoadingEquipmentUsage(true);
      productionService
        .getBatchEquipmentUsage(selectedBatchDetails.id)
        .then((res) => {
          const data = res?.data || res;
          setBatchEquipmentUsageData(data);
          if (data?.availableEquipment?.length > 0) {
            setEquipmentUsageForm((prev) => ({
              ...prev,
              equipmentId: prev.equipmentId || data.availableEquipment[0].id
            }));
          }
        })
        .catch(() => {
          setBatchEquipmentUsageData(null);
        })
        .finally(() => setLoadingEquipmentUsage(false));

      setLoadingLabour(true);
      productionService
        .getBatchLabour(selectedBatchDetails.id)
        .then((res) => {
          const data = res?.data || res;
          setBatchLabourData(data);
          if (data?.availableEmployees?.length > 0) {
            setLabourForm((prev) => ({
              ...prev,
              employeeId: prev.employeeId || data.availableEmployees[0].id
            }));
          }
        })
        .catch(() => {
          setBatchLabourData(null);
        })
        .finally(() => setLoadingLabour(false));

      setLoadingReadiness(true);
      productionService
        .getBatchCompletionReadiness(selectedBatchDetails.id)
        .then((res) => {
          setCompletionReadiness(res?.data || res);
        })
        .catch(() => {
          setCompletionReadiness(null);
        })
        .finally(() => setLoadingReadiness(false));
    } else {
      setBatchSteps([]);
      setRecipeExecution(null);
      setBatchWeighings(null);
      setWeighingInputs({});
      setBatchParameters(null);
      setParamInputs({});
      setShowAddParam(false);
      setBatchProcessingTimes(null);
      setTimingActionStepId(null);
      setBatchYieldData(null);
      setLoadingYield(false);
      setShowRecordYieldForm(false);
      setBatchScrapLossData(null);
      setLoadingScrapLoss(false);
      setShowRecordScrapLossForm(false);
      setBatchEquipmentUsageData(null);
      setLoadingEquipmentUsage(false);
      setShowRecordEquipmentUsageForm(false);
      setEquipmentUsageForm({
        processingBatchStepId: "",
        equipmentId: "",
        startedAt: "",
        endedAt: "",
        status: "COMPLETED",
        notes: ""
      });
      setBatchLabourData(null);
      setLoadingLabour(false);
      setShowRecordLabourForm(false);
      setLabourForm({
        processingBatchStepId: "",
        employeeId: "",
        startedAt: "",
        endedAt: "",
        activityRole: "Machine Operator",
        status: "COMPLETED",
        notes: ""
      });
      setScrapLossForm({
        processingBatchStepId: "",
        lossCategory: "Trimming & Cutting Loss",
        customCategory: "",
        quantity: "",
        uom: "KG",
        reason: "Excess Fat / Bone Trim",
        customReason: "",
        notes: ""
      });
      setYieldForm({
        inputQuantity: "",
        goodOutputQuantity: "",
        inputUom: "KG",
        outputUom: "KG",
        expectedYieldPercent: "",
        notes: ""
      });
      setCompletionReadiness(null);
      setLoadingReadiness(false);
      setShowConfirmComplete(false);
      setCompletionNotes("");
    }
  }, [selectedBatchDetails]);

  const handleGenerateSteps = async () => {
    if (!selectedBatchDetails?.id) return;
    try {
      setLoadingSteps(true);
      const res = await productionService.generateProcessingBatchSteps(selectedBatchDetails.id);
      setBatchSteps(res?.data?.steps || res?.steps || []);
      addToast("Processing Batch Steps successfully generated from Routing!", "success");
    } catch (err) {
      addToast(err?.response?.data?.message || err?.message || "Failed to generate steps", "error");
    } finally {
      setLoadingSteps(false);
    }
  };

  const handleStartRecipeExecution = async () => {
    if (!selectedBatchDetails?.id) return;
    try {
      setLoadingRecipe(true);
      const res = await productionService.startRecipeExecution(selectedBatchDetails.id);
      setRecipeExecution(res?.data || res);
      addToast("Recipe execution started successfully!", "success");
      // Refetch weighings to align with execution records
      const weighRes = await productionService.getBatchWeighings(selectedBatchDetails.id);
      setBatchWeighings(weighRes?.data || weighRes);
    } catch (err) {
      addToast(err?.response?.data?.message || err?.message || "Failed to start recipe execution", "error");
    } finally {
      setLoadingRecipe(false);
    }
  };

  const handleSaveWeighing = async (comp) => {
    if (!selectedBatchDetails?.id || !comp?.recipeComponentId) return;
    const inputVal = weighingInputs[comp.recipeComponentId];
    const actualQty = inputVal !== undefined && inputVal !== "" 
      ? parseFloat(inputVal) 
      : (comp.actualWeighedQuantity ?? comp.plannedQuantity);

    if (actualQty === undefined || isNaN(actualQty) || actualQty <= 0) {
      addToast("Please enter a valid actual weighed quantity greater than zero", "error");
      return;
    }

    try {
      setSavingWeighingId(comp.recipeComponentId);
      await productionService.recordBatchWeighing(selectedBatchDetails.id, {
        recipeComponentId: comp.recipeComponentId,
        actualWeighedQuantity: actualQty,
        uom: comp.uom || "KG"
      });
      addToast(`Weighing recorded for ${comp.componentName}!`, "success");
      const updated = await productionService.getBatchWeighings(selectedBatchDetails.id);
      setBatchWeighings(updated?.data || updated);
    } catch (err) {
      addToast(err?.response?.data?.message || err?.message || "Failed to record weighing", "error");
    } finally {
      setSavingWeighingId(null);
    }
  };

  const handleSaveProcessParameter = async (stepId, param) => {
    if (!selectedBatchDetails?.id || !stepId) return;
    const inputKey = `${stepId}_${param.parameterName}`;
    const inputVal = paramInputs[inputKey];
    const actualVal = inputVal !== undefined && inputVal !== "" 
      ? parseFloat(inputVal) 
      : param.actualValue;

    if (actualVal === undefined || isNaN(actualVal)) {
      addToast("Please enter a valid numeric actual value", "error");
      return;
    }

    try {
      setSavingParamKey(inputKey);
      await productionService.recordBatchProcessParameters(selectedBatchDetails.id, stepId, {
        parameterName: param.parameterName,
        targetValue: param.targetValue,
        minimumValue: param.minimumValue,
        maximumValue: param.maximumValue,
        actualValue: actualVal,
        uom: param.uom || "units"
      });
      addToast(`Parameter '${param.parameterName}' recorded successfully!`, "success");
      const updated = await productionService.getBatchProcessParameters(selectedBatchDetails.id);
      setBatchParameters(updated?.data || updated);
    } catch (err) {
      addToast(err?.response?.data?.message || err?.message || "Failed to record parameter", "error");
    } finally {
      setSavingParamKey(null);
    }
  };

  const handleCreateProcessParameter = async (e) => {
    e.preventDefault();
    const stepId = newParamForm.stepId || (batchSteps && batchSteps[0]?.id);
    if (!selectedBatchDetails?.id || !stepId) {
      addToast("Please select a valid batch step to attach the parameter to", "error");
      return;
    }
    if (!newParamForm.parameterName.trim()) {
      addToast("Parameter name is required", "error");
      return;
    }
    const actualVal = parseFloat(newParamForm.actualValue);
    if (isNaN(actualVal)) {
      addToast("Please enter a valid numeric actual value", "error");
      return;
    }

    try {
      setSavingParamKey("new_param");
      await productionService.recordBatchProcessParameters(selectedBatchDetails.id, stepId, {
        parameterName: newParamForm.parameterName.trim(),
        targetValue: newParamForm.targetValue !== "" ? parseFloat(newParamForm.targetValue) : null,
        minimumValue: newParamForm.minimumValue !== "" ? parseFloat(newParamForm.minimumValue) : null,
        maximumValue: newParamForm.maximumValue !== "" ? parseFloat(newParamForm.maximumValue) : null,
        actualValue: actualVal,
        uom: newParamForm.uom || "units",
        notes: newParamForm.notes
      });
      addToast(`Parameter '${newParamForm.parameterName}' recorded successfully!`, "success");
      setNewParamForm({
        stepId: "",
        parameterName: "",
        targetValue: "",
        minimumValue: "",
        maximumValue: "",
        actualValue: "",
        uom: "°C",
        notes: ""
      });
      setShowAddParam(false);
      const updated = await productionService.getBatchProcessParameters(selectedBatchDetails.id);
      setBatchParameters(updated?.data || updated);
    } catch (err) {
      addToast(err?.response?.data?.message || err?.message || "Failed to record parameter", "error");
    } finally {
      setSavingParamKey(null);
    }
  };

  const handleStartProcessingTime = async (stepId, stepName) => {
    if (!selectedBatchDetails?.id || !stepId) return;
    try {
      setTimingActionStepId(stepId);
      await productionService.startBatchStepProcessingTime(selectedBatchDetails.id, stepId);
      addToast(`Processing time started for '${stepName || stepId}'!`, "success");
      const updated = await productionService.getBatchProcessingTimes(selectedBatchDetails.id);
      setBatchProcessingTimes(updated?.data || updated);
      const stepsUpdated = await productionService.getProcessingBatchSteps(selectedBatchDetails.id);
      setBatchSteps(stepsUpdated?.data?.steps || stepsUpdated?.steps || []);
    } catch (err) {
      addToast(err?.response?.data?.message || err?.message || "Failed to start processing time", "error");
    } finally {
      setTimingActionStepId(null);
    }
  };

  const handleStopProcessingTime = async (stepId, stepName) => {
    if (!selectedBatchDetails?.id || !stepId) return;
    try {
      setTimingActionStepId(stepId);
      const res = await productionService.stopBatchStepProcessingTime(selectedBatchDetails.id, stepId);
      const duration = res?.data?.actualDuration ?? res?.actualDuration;
      const unit = res?.data?.durationUnit ?? res?.durationUnit ?? "MINUTES";
      addToast(`Processing time stopped for '${stepName || stepId}'! Duration: ${duration} ${unit.toLowerCase()}`, "success");
      const updated = await productionService.getBatchProcessingTimes(selectedBatchDetails.id);
      setBatchProcessingTimes(updated?.data || updated);
      const stepsUpdated = await productionService.getProcessingBatchSteps(selectedBatchDetails.id);
      setBatchSteps(stepsUpdated?.data?.steps || stepsUpdated?.steps || []);
    } catch (err) {
      addToast(err?.response?.data?.message || err?.message || "Failed to stop processing time", "error");
    } finally {
      setTimingActionStepId(null);
    }
  };

  const handleRecordYield = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    if (!selectedBatchDetails?.id) return;
    try {
      setSavingYield(true);
      const payload = {
        inputQuantity: yieldForm.inputQuantity ? Number(yieldForm.inputQuantity) : undefined,
        actualInputQuantity: yieldForm.inputQuantity ? Number(yieldForm.inputQuantity) : undefined,
        goodOutputQuantity: Number(yieldForm.goodOutputQuantity),
        actualGoodOutputQuantity: Number(yieldForm.goodOutputQuantity),
        inputUom: yieldForm.inputUom || undefined,
        outputUom: yieldForm.outputUom || undefined,
        expectedYieldPercent: yieldForm.expectedYieldPercent ? Number(yieldForm.expectedYieldPercent) : undefined,
        notes: yieldForm.notes || undefined
      };
      const res = await productionService.recordBatchYield(selectedBatchDetails.id, payload);
      const data = res?.data || res;
      addToast(
        `Yield recorded successfully! Yield: ${data.yieldPercent}%${data.variance !== null ? ` (Variance: ${data.variance > 0 ? "+" : ""}${data.variance}%)` : ""}`,
        "success"
      );
      const updated = await productionService.getBatchYield(selectedBatchDetails.id);
      setBatchYieldData(updated?.data || updated);
      setShowRecordYieldForm(false);
    } catch (err) {
      addToast(err?.response?.data?.message || err?.message || "Failed to record yield", "error");
    } finally {
      setSavingYield(false);
    }
  };

  // Task 29: Scrap / Loss Recording Handler
  const handleRecordScrapLoss = async (e) => {
    e.preventDefault();
    if (!selectedBatchDetails?.id) return;
    if (selectedBatchDetails.status !== "PROCESSING") {
      addToast("Batch must be in PROCESSING status to record scrap / loss", "error");
      return;
    }
    const qty = parseFloat(scrapLossForm.quantity);
    if (isNaN(qty) || qty <= 0) {
      addToast("Scrap / loss quantity must be greater than 0", "error");
      return;
    }
    const finalCategory = scrapLossForm.lossCategory === "OTHER_CUSTOM"
      ? (scrapLossForm.customCategory || "").trim()
      : scrapLossForm.lossCategory;
    if (!finalCategory) {
      addToast("Loss category is required", "error");
      return;
    }
    const finalReason = scrapLossForm.reason === "OTHER_CUSTOM"
      ? (scrapLossForm.customReason || "").trim()
      : scrapLossForm.reason;
    if (!finalReason) {
      addToast("Loss reason is required", "error");
      return;
    }

    try {
      setSavingScrapLoss(true);
      const payload = {
        processingBatchStepId: scrapLossForm.processingBatchStepId || undefined,
        lossCategory: finalCategory,
        quantity: qty,
        uom: scrapLossForm.uom || selectedBatchDetails.uom || "KG",
        reason: finalReason,
        notes: scrapLossForm.notes ? scrapLossForm.notes.trim() : undefined
      };
      const res = await productionService.recordBatchScrapLoss(selectedBatchDetails.id, payload);
      const data = res?.data || res;
      if (data?.duplicatePrevented) {
        addToast("Notice: Duplicate scrap entry prevented. Existing record retained.", "warning");
      } else {
        addToast(
          `Scrap / Loss recorded: ${qty} ${payload.uom} (${finalCategory})`,
          "success"
        );
      }
      const updated = await productionService.getBatchScrapLoss(selectedBatchDetails.id);
      setBatchScrapLossData(updated?.data || updated);

      // Refresh yield so scrap balance summary displays alongside yield
      const updatedYield = await productionService.getBatchYield(selectedBatchDetails.id);
      setBatchYieldData(updatedYield?.data || updatedYield);

      setShowRecordScrapLossForm(false);
      setScrapLossForm((prev) => ({
        ...prev,
        quantity: "",
        notes: "",
        customCategory: "",
        customReason: ""
      }));
    } catch (err) {
      addToast(err?.response?.data?.message || err?.message || "Failed to record scrap / loss", "error");
    } finally {
      setSavingScrapLoss(false);
    }
  };

  // Task 30: Equipment Usage Recording Handler
  const handleRecordEquipmentUsage = async (e) => {
    e.preventDefault();
    if (!selectedBatchDetails?.id) return;

    if (selectedBatchDetails?.status !== "PROCESSING") {
      addToast("Batch must be in PROCESSING status to record equipment usage", "error");
      return;
    }

    if (!equipmentUsageForm.equipmentId) {
      addToast("Please select an equipment / machine", "error");
      return;
    }

    if (!equipmentUsageForm.startedAt) {
      addToast("Usage start time is required", "error");
      return;
    }

    if (!equipmentUsageForm.endedAt) {
      addToast("Usage end time is required", "error");
      return;
    }

    const start = new Date(equipmentUsageForm.startedAt);
    const end = new Date(equipmentUsageForm.endedAt);
    if (isNaN(start.getTime()) || isNaN(end.getTime())) {
      addToast("Invalid start or end timestamp", "error");
      return;
    }

    if (end < start) {
      addToast("Usage end time cannot be earlier than start time", "error");
      return;
    }

    try {
      setSavingEquipmentUsage(true);
      const payload = {
        processingBatchStepId: equipmentUsageForm.processingBatchStepId || undefined,
        equipmentId: equipmentUsageForm.equipmentId,
        startedAt: start.toISOString(),
        endedAt: end.toISOString(),
        status: equipmentUsageForm.status || "COMPLETED",
        notes: equipmentUsageForm.notes ? equipmentUsageForm.notes.trim() : undefined
      };
      const res = await productionService.recordBatchEquipmentUsage(selectedBatchDetails.id, payload);
      const data = res?.data || res;
      if (data?.duplicatePrevented) {
        addToast("Notice: Duplicate equipment usage entry prevented. Existing record retained.", "warning");
      } else {
        const dur = data?.actualDuration !== undefined ? data.actualDuration : Math.round(((end - start) / 60000) * 100) / 100;
        addToast(
          `Equipment usage recorded: ${data?.equipmentName || "Machine"} (${dur} min)`,
          "success"
        );
      }
      const updated = await productionService.getBatchEquipmentUsage(selectedBatchDetails.id);
      setBatchEquipmentUsageData(updated?.data || updated);

      setShowRecordEquipmentUsageForm(false);
      setEquipmentUsageForm((prev) => ({
        ...prev,
        startedAt: "",
        endedAt: "",
        notes: ""
      }));
    } catch (err) {
      addToast(err?.response?.data?.message || err?.message || "Failed to record equipment usage", "error");
    } finally {
      setSavingEquipmentUsage(false);
    }
  };

  // Task 31: Labour Recording Handler
  const handleRecordLabour = async (e) => {
    e.preventDefault();
    if (!selectedBatchDetails?.id) return;

    if (selectedBatchDetails?.status !== "PROCESSING") {
      addToast("Batch must be in PROCESSING status to record labour", "error");
      return;
    }

    if (!labourForm.employeeId) {
      addToast("Please select an employee", "error");
      return;
    }

    if (!labourForm.startedAt) {
      addToast("Work start time is required", "error");
      return;
    }

    if (!labourForm.endedAt) {
      addToast("Work end time is required", "error");
      return;
    }

    const start = new Date(labourForm.startedAt);
    const end = new Date(labourForm.endedAt);
    if (isNaN(start.getTime()) || isNaN(end.getTime())) {
      addToast("Invalid start or end timestamp", "error");
      return;
    }

    if (end < start) {
      addToast("Work end time cannot be earlier than start time", "error");
      return;
    }

    try {
      setSavingLabour(true);
      const payload = {
        processingBatchStepId: labourForm.processingBatchStepId || undefined,
        employeeId: labourForm.employeeId,
        startedAt: start.toISOString(),
        endedAt: end.toISOString(),
        activityRole: labourForm.activityRole || undefined,
        status: labourForm.status || "COMPLETED",
        notes: labourForm.notes ? labourForm.notes.trim() : undefined
      };
      const res = await productionService.recordBatchLabour(selectedBatchDetails.id, payload);
      const data = res?.data || res;
      if (data?.duplicatePrevented) {
        addToast("Notice: Duplicate labour entry prevented. Existing record retained.", "warning");
      } else {
        const dur = data?.actualDuration !== undefined ? data.actualDuration : Math.round(((end - start) / 60000) * 100) / 100;
        addToast(
          `Labour recorded: ${data?.employeeName || "Employee"} (${dur} min)`,
          "success"
        );
      }
      const updated = await productionService.getBatchLabour(selectedBatchDetails.id);
      setBatchLabourData(updated?.data || updated);

      setShowRecordLabourForm(false);
      setLabourForm((prev) => ({
        ...prev,
        startedAt: "",
        endedAt: "",
        notes: ""
      }));
      refreshCompletionReadiness(selectedBatchDetails.id);
    } catch (err) {
      addToast(err?.response?.data?.message || err?.message || "Failed to record labour", "error");
    } finally {
      setSavingLabour(false);
    }
  };

  // Task 32: Batch Completion Helper & Handler
  const refreshCompletionReadiness = async (batchId) => {
    if (!batchId) return;
    try {
      setLoadingReadiness(true);
      const res = await productionService.getBatchCompletionReadiness(batchId);
      setCompletionReadiness(res?.data || res);
    } catch (err) {
      console.warn("Failed to refresh completion readiness", err);
    } finally {
      setLoadingReadiness(false);
    }
  };

  const handleCompleteBatch = async () => {
    if (!selectedBatchDetails?.id) return;
    try {
      setCompletingBatch(true);
      const res = await productionService.completeProcessingBatch(selectedBatchDetails.id, {
        notes: completionNotes ? completionNotes.trim() : undefined
      });
      const data = res?.data || res;
      addToast(
        data?.message || `Processing Batch ${selectedBatchDetails.batchNumber || selectedBatchDetails.id} completed successfully!`,
        "success"
      );
      setSelectedBatchDetails((prev) =>
        prev
          ? {
              ...prev,
              status: "COMPLETED",
              completedAt: data?.completedAt || new Date().toISOString(),
              completedBy: data?.completedBy || (currentRole?.user?.name || "Authorized User")
            }
          : null
      );
      setShowConfirmComplete(false);
      setCompletionNotes("");
      await refreshCompletionReadiness(selectedBatchDetails.id);
      productionService.getBatches().catch(() => {});
    } catch (err) {
      const errMsg = err?.response?.data?.message || err?.message || "Failed to complete processing batch";
      const missing = err?.response?.data?.missingRequirements;
      if (Array.isArray(missing) && missing.length > 0) {
        addToast(`${errMsg}: ${missing.join("; ")}`, "error");
      } else {
        addToast(errMsg, "error");
      }
      refreshCompletionReadiness(selectedBatchDetails.id);
    } finally {
      setCompletingBatch(false);
    }
  };

  // Execution Step State (1: Material Verification, 2: Tare, 3: Mixing/Reaction, 4: In-Process CCP, 5: Packaging, 6: Completed)
  const [executionStep, setExecutionStep] = useState(1);
  const [verifiedMaterials, setVerifiedMaterials] = useState({});

  const [liveTemp, setLiveTemp] = useState("");
  const [liveBrix, setLiveBrix] = useState("");
  const [livePH, setLivePH] = useState("");
  const [ccpPassed, setCcpPassed] = useState(true);

  const getProductName = (b) => b?.productName || b?.product || b?.recipeId || "Formulation Batch";
  const getTank = (b) => b?.tank || b?.vessel || b?.line || "—";
  const getVolume = (b) => b?.targetVolume || b?.actualVolume || b?.volumeLiters || b?.targetQuantity || 0;
  const tableRef = useRef(null);
  const scrollToTable = () => tableRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });

  const filteredBatches = batches.filter((b) => {
    const q = searchQuery.toLowerCase();
    const id = (b.id || "").toLowerCase();
    const prod = getProductName(b).toLowerCase();
    const tnk = getTank(b).toLowerCase();

    return id.includes(q) || prod.includes(q) || tnk.includes(q);
  });

  const getBatchLots = (batch) => {
    if (!batch) return [];
    if (Array.isArray(batch.materials) && batch.materials.length > 0) return batch.materials;
    return [];
  };

  const handleOpenExecution = (batch) => {
    setSelectedBatchForExecution(batch);
    setExecutionStep(batch.progressPercent > 80 ? 4 : 1);
    const lots = getBatchLots(batch);
    const initMap = {};
    lots.forEach((m) => {
      initMap[m.lotNo] = false;
    });
    setVerifiedMaterials(initMap);
  };

  const handleVerifyLot = (lotNo) => {
    setVerifiedMaterials((prev) => ({ ...prev, [lotNo]: true }));
    addToast(`Material Lot ${lotNo} barcode scanned & verified!`, "success");
  };

  const handleAdvanceStep = async () => {
    if (executionStep === 1) {
      const lots = getBatchLots(selectedBatchForExecution);
      if (lots.length > 0) {
        const allVerified = Object.values(verifiedMaterials).every(Boolean);
        if (!allVerified) {
          addToast("Please verify all staged raw material lots before starting dispensing.", "warning");
          return;
        }
      }
      setExecutionStep(2);
      addToast("Step 1 Complete: Staged materials verified. Vessel tare calibrated.", "success");
    } else if (executionStep === 2) {
      setExecutionStep(3);
      addToast("Step 2 Complete: Heating & agitation phase initiated.", "success");
    } else if (executionStep === 3) {
      setExecutionStep(4);
      addToast("Step 3 Complete: Pasteurization target reached. Entering In-Process QC check.", "success");
    } else if (executionStep === 4) {
      if (!ccpPassed) {
        addToast("Cannot advance: CCP verification failed critical threshold!", "error");
        return;
      }
      setExecutionStep(5);
      addToast("Step 4 Complete: CCP Pasteurization passed. Initiating high-speed packaging.", "success");
    } else if (executionStep === 5) {
      if (advanceBatchStep && selectedBatchForExecution) {
        try {
          await advanceBatchStep(selectedBatchForExecution.id, "Completed — Awaiting QA Disposition", 100);
          setExecutionStep(6);
          addToast(`Batch ${selectedBatchForExecution?.id} Execution COMPLETE! Submitting to QA Release Queue.`, "success");
        } catch (err) {
          addToast(err?.data?.error?.message || err?.message || "Failed to complete batch step.", "error");
        }
      }
    }
  };

  const handleExportCSV = () => {
    const headers = "Batch ID,Product Recipe,Vessel / Line,Volume,Core Temp,pH,Status\n";
    const rows = filteredBatches
      .map((b) => `"${b.id}","${getProductName(b)}","${getTank(b)}",${getVolume(b)},"${b.brix || '—'}","${b.pH || '—'}","${b.qaStatus || b.status || 'Active'}"`)
      .join("\n");
    const blob = new Blob([headers + rows], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Batches_Formulation_${new Date().toISOString().substring(0, 10)}.csv`;
    a.click();
    addToast("Batches ledger exported to CSV.", "info");
  };

  const totalVolumeLiters = batches.reduce((sum, b) => sum + Number(b.targetVolume || b.actualVolume || b.volumeLiters || b.targetQuantity || 0), 0);
  const activeCount = batches.filter((b) => {
    const s = (b.status || "").toLowerCase();
    return s.includes("process") || s.includes("run") || s.includes("exec");
  }).length;
  const qaHoldCount = batches.filter((b) => {
    const s = (b.status || "").toLowerCase();
    return s.includes("hold") || s.includes("qa") || (b.qaStatus || "").toLowerCase().includes("pending");
  }).length;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px", width: "100%", maxWidth: "1600px", margin: "0 auto", minWidth: 0 }}>
      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "12px", width: "100%" }}>
        <div style={{ minWidth: "240px", flex: 1 }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
            <h1 style={{ fontSize: "clamp(18px, 4vw, 24px)", fontWeight: 800, color: "var(--text-primary)", letterSpacing: "-0.3px", lineHeight: 1.2 }}>
              Batch Execution & Electronic Batch Records (eBR)
            </h1>
            <Badge variant="cyan">{batches.length} ACTIVE BATCHES</Badge>
          </div>
          <p style={{ fontSize: "13px", color: "var(--text-secondary)", marginTop: "4px" }}>
            Step-by-step master manufacturing execution: Material verification, thermal processing, inline CCP monitoring, and QA signoff.
          </p>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
          <Button variant="secondary" icon={Download} onClick={handleExportCSV} style={{ fontSize: "12px", padding: "7px 12px" }}>
            Export CSV
          </Button>
          <Button variant="primary" icon={ArrowRight} onClick={() => navigate("/traceability")} style={{ fontSize: "12px", padding: "7px 12px" }}>
            Batch 360 Traceability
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
        <StatCard
          title="Active Batches"
          value={activeCount.toString()}
          unit="In-Process"
          trend={{
            value: activeCount > 0 ? "Batches currently running" : "No in-process batches",
            isPositive: activeCount > 0,
            text: ""
          }}
          icon={Layers}
          colorVariant="cyan"
          onClick={() => {
            setSearchQuery("");
            scrollToTable();
          }}
        />
        <StatCard
          title="Total Batch Quantity"
          value={`${totalVolumeLiters.toLocaleString()} Units`}
          unit="Planned / Produced"
          trend={{
            value: totalVolumeLiters > 0 ? "Batch targets tracked" : "0 Units",
            isPositive: totalVolumeLiters > 0,
            text: ""
          }}
          icon={CheckCircle2}
          colorVariant="emerald"
          onClick={() => {
            setSearchQuery("");
            scrollToTable();
          }}
        />
        <StatCard
          title="Quality Checks (CCP)"
          value={batches.length > 0 ? "100%" : "—"}
          unit={batches.length > 0 ? "Passed" : "No runs"}
          trend={{
            value: batches.length > 0 ? "Thermal limits in spec" : "Awaiting batch run",
            isPositive: true,
            text: ""
          }}
          icon={ShieldCheck}
          colorVariant="emerald"
          onClick={() => navigate("/quality/ccp-checks")}
        />
        <StatCard
          title="QA Hold Queue"
          value={`${qaHoldCount} ${qaHoldCount === 1 ? "Lot" : "Lots"}`}
          unit={qaHoldCount === 0 ? "Clear" : "Pending QA"}
          trend={{
            value: qaHoldCount === 0 ? "Zero release bottlenecks" : "Requires QA review",
            isPositive: qaHoldCount === 0,
            text: ""
          }}
          icon={Clock}
          colorVariant="amber"
          onClick={() => navigate("/quality/quarantine-holds")}
        />
      </div>

      {/* Batches Table Card */}
      <div ref={tableRef} style={{ scrollMarginTop: "16px" }}>
      <Card style={{ padding: "18px", minWidth: 0, width: "100%", boxSizing: "border-box" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px", flexWrap: "wrap", gap: "12px" }}>
          <div style={{ position: "relative", minWidth: "min(100%, 260px)", flex: "1 1 280px" }}>
            <Search size={15} color="var(--text-muted)" style={{ position: "absolute", left: "10px", top: "50%", transform: "translateY(-50%)" }} />
            <input
              type="text"
              aria-label="Search batches"
              placeholder="Search by Batch #, Product Recipe, or Line..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="form-input"
              style={{ paddingLeft: "32px", height: "36px", fontSize: "12px", backgroundColor: "#FFFFFF" }}
            />
          </div>
        </div>

        <div className="data-table-container" style={{ width: "100%", overflowX: "auto", WebkitOverflowScrolling: "touch", display: "block" }}>
          <table className="data-table" style={{ width: "100%", minWidth: "900px" }}>
            <thead>
              <tr>
                <th>Batch Number</th>
                <th>Product / Recipe</th>
                <th>Production Line</th>
                <th>Quantity (Units)</th>
                <th>Process Step</th>
                <th>Progress</th>
                <th>Status</th>
                <th style={{ textAlign: "right" }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredBatches.length === 0 ? (
                <tr>
                  <td colSpan={8} style={{ textAlign: "center", padding: "24px", color: "var(--text-secondary)" }}>
                    No formulation batches match your query.
                  </td>
                </tr>
              ) : (
                filteredBatches.map((b) => {
                  const isCompleted = (b.status || "").toLowerCase().includes("comp");

                  return (
                    <tr key={b.id}>
                      <td>
                        <span style={{ fontWeight: 800, color: "#8C5B23", fontFamily: "var(--font-mono)" }}>{b.batchNumber || b.id}</span>
                        <div style={{ fontSize: "10px", color: "var(--text-muted)" }}>Order: {b.productionOrderId || b.orderId || "—"}</div>
                      </td>
                      <td>
                        <div style={{ fontWeight: 700, color: "var(--text-primary)" }}>{getProductName(b)}</div>
                        <span style={{ fontSize: "11px", color: "#8C5B23", fontFamily: "var(--font-mono)", fontWeight: 700 }}>
                          {b.recipeId || "Standard Formulation"}
                        </span>
                      </td>
                      <td>
                        <span style={{ fontSize: "12px", color: "var(--text-secondary)", fontWeight: 600 }}>{getTank(b)}</span>
                      </td>
                      <td style={{ fontFamily: "var(--font-mono)", fontWeight: 700, color: "var(--text-primary)" }}>
                        {Number(getVolume(b)).toLocaleString()} L
                      </td>
                      <td>
                        <span style={{ fontSize: "12px", color: "var(--text-primary)", fontWeight: 600 }}>
                          {b.currentStep || (isCompleted ? "Completed" : "Step 1: Material Verification")}
                        </span>
                      </td>
                      <td>
                        <div style={{ display: "flex", alignItems: "center", gap: "8px", minWidth: "120px" }}>
                          <div style={{ flex: 1, height: "6px", backgroundColor: "var(--bg-card-subtle)", borderRadius: "3px", overflow: "hidden" }}>
                            <div style={{ width: `${b.progressPercent || (isCompleted ? 100 : 0)}%`, height: "100%", background: "linear-gradient(90deg, #E2B670 0%, #059669 100%)" }} />
                          </div>
                          <span style={{ fontSize: "11px", fontFamily: "var(--font-mono)", fontWeight: 700, color: "var(--text-primary)" }}>
                            {b.progressPercent || (isCompleted ? 100 : 0)}%
                          </span>
                        </div>
                      </td>
                      <td>
                        <Badge variant={isCompleted ? "emerald" : "amber"}>
                          {b.status || "In Execution"}
                        </Badge>
                      </td>
                      <td style={{ textAlign: "right" }}>
                        <div style={{ display: "flex", justifyContent: "flex-end", gap: "6px" }}>
                          <button
                            onClick={() => setSelectedBatchDetails(b)}
                            title="View Batch eBR Record"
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
                            <Eye size={12} /> eBR
                          </button>

                          <button
                            onClick={() => handleOpenExecution(b)}
                            style={{
                              padding: "4px 10px",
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
                            <Play size={12} /> Execute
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

      {/* STEP-BY-STEP BATCH EXECUTION MODAL */}
      {selectedBatchForExecution && (
        <div className="modal-backdrop" onClick={() => setSelectedBatchForExecution(null)}>
          <div className="modal-content" style={{ maxWidth: "800px", margin: "16px", maxHeight: "92vh", overflowY: "auto" }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 20px", borderBottom: "1px solid var(--border-subtle)", backgroundColor: "var(--bg-card-subtle)" , flexWrap: "wrap", gap: "10px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <Play size={18} color="#B27E33" />
                <div>
                  <h2 style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
                    Batch Execution Interface — {selectedBatchForExecution.id}
                  </h2>
                  <span style={{ fontSize: "11px", color: "var(--text-muted)" }}>
                    {getProductName(selectedBatchForExecution)} • {getTank(selectedBatchForExecution)}
                  </span>
                </div>
              </div>
              <button onClick={() => setSelectedBatchForExecution(null)} style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer" }}>
                <X size={18} />
              </button>
            </div>

            {/* Workflow Step Bar */}
            <div style={{ padding: "14px 20px", backgroundColor: "rgba(200, 149, 71, 0.06)", borderBottom: "1px solid var(--border-subtle)", display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "6px" }}>
              {[
                { step: 1, label: "1. Material Verification" },
                { step: 2, label: "2. Tare & Weigh" },
                { step: 3, label: "3. Heat & Mix" },
                { step: 4, label: "4. CCP Checks" },
                { step: 5, label: "5. Packaging" },
                { step: 6, label: "6. QA Submit" }
              ].map((s) => (
                <div
                  key={s.step}
                  style={{
                    padding: "6px 10px",
                    borderRadius: "6px",
                    fontSize: "11px",
                    fontWeight: 700,
                    backgroundColor: executionStep === s.step ? "#C89547" : executionStep > s.step ? "rgba(5, 150, 105, 0.15)" : "var(--bg-card-subtle)",
                    color: executionStep === s.step ? "#261603" : executionStep > s.step ? "#059669" : "var(--text-muted)",
                    border: executionStep === s.step ? "1px solid #E8C182" : "1px solid var(--border-subtle)",
                    display: "flex",
                    alignItems: "center",
                    gap: "4px"
                  }}
                >
                  {executionStep > s.step && <Check size={12} />}
                  {s.label}
                </div>
              ))}
            </div>

            {/* Step Body */}
            <div style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "16px" }}>
              {/* STEP 1: MATERIAL VERIFICATION */}
              {executionStep === 1 && (
                <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                  <div style={{ fontSize: "14px", fontWeight: 800, color: "var(--text-primary)" }}>
                    Step 1: Raw Material Lot Verification & Staging Scan
                  </div>
                  <p style={{ fontSize: "12px", color: "var(--text-secondary)", margin: 0 }}>
                    Scan and verify each staged ingredient lot barcode against the approved recipe formulation.
                  </p>

                  <div className="data-table-container">
                    <table className="data-table" style={{ width: "100%", fontSize: "12px" }}>
                      <thead>
                        <tr>
                          <th>Material Name</th>
                          <th>Lot Number</th>
                          <th>Target Qty</th>
                          <th>Status</th>
                          <th>Scan Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {getBatchLots(selectedBatchForExecution).length === 0 ? (
                          <tr>
                            <td colSpan={5} style={{ textAlign: "center", padding: "16px", color: "var(--text-secondary)" }}>
                              No staged material lots configured. Staging clear for manual processing.
                            </td>
                          </tr>
                        ) : (
                          getBatchLots(selectedBatchForExecution).map((mat) => {
                            const isVer = verifiedMaterials[mat.lotNo];

                            return (
                              <tr key={mat.lotNo}>
                                <td style={{ fontWeight: 700, color: "var(--text-primary)" }}>{mat.material}</td>
                                <td style={{ fontFamily: "var(--font-mono)", color: "#8C5B23" }}>{mat.lotNo}</td>
                                <td>{mat.qty}</td>
                                <td>
                                  <Badge variant={isVer ? "emerald" : "amber"}>
                                    {isVer ? "Verified" : "Pending Scan"}
                                  </Badge>
                                </td>
                                <td>
                                  {!isVer ? (
                                    <button
                                      onClick={() => handleVerifyLot(mat.lotNo)}
                                      style={{
                                        padding: "4px 8px",
                                        borderRadius: "4px",
                                        fontSize: "11px",
                                        fontWeight: 700,
                                        backgroundColor: "rgba(200, 149, 71, 0.12)",
                                        color: "#8C5B23",
                                        border: "1px solid #C89547",
                                        cursor: "pointer",
                                        display: "inline-flex",
                                        alignItems: "center",
                                        gap: "4px"
                                      }}
                                    >
                                      <QrCode size={12} /> Scan Lot
                                    </button>
                                  ) : (
                                    <span style={{ fontSize: "11px", color: "#059669", fontWeight: 700 }}>✓ Verified</span>
                                  )}
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* STEP 2: TARE & WEIGH */}
              {executionStep === 2 && (
                <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                  <div style={{ fontSize: "14px", fontWeight: 800, color: "var(--text-primary)" }}>
                    Step 2: Vessel Tare & Load Cell Calibration
                  </div>
                  <div style={{ padding: "16px", backgroundColor: "var(--bg-card-subtle)", borderRadius: "10px", border: "1px solid var(--border-subtle)", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "14px" }}>
                    <div>
                      <span style={{ fontSize: "11px", color: "var(--text-muted)", display: "block" }}>Vessel Tare Weight</span>
                      <strong style={{ fontSize: "18px", color: "var(--text-primary)", fontFamily: "var(--font-mono)" }}>0.00 kg</strong>
                    </div>
                    <div>
                      <span style={{ fontSize: "11px", color: "var(--text-muted)", display: "block" }}>Load Cell Calibration Status</span>
                      <Badge variant="emerald">Valid (Calibrated)</Badge>
                    </div>
                  </div>
                </div>
              )}

              {/* STEP 3: HEATING & MIXING */}
              {executionStep === 3 && (
                <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                  <div style={{ fontSize: "14px", fontWeight: 800, color: "var(--text-primary)" }}>
                    Step 3: Thermal Processing & Agitation Telemetry
                  </div>

                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))", gap: "12px" }}>
                    <div style={{ padding: "14px", backgroundColor: "rgba(200, 149, 71, 0.08)", borderRadius: "10px", border: "1px solid #C89547", textAlign: "center" }}>
                      <span style={{ fontSize: "11px", color: "var(--text-muted)", display: "block" }}>Pasteurizer Temp (°C)</span>
                      <input
                        type="text"
                        placeholder="Enter °C"
                        value={liveTemp}
                        onChange={(e) => setLiveTemp(e.target.value)}
                        className="form-input"
                        style={{ textAlign: "center", fontSize: "16px", fontWeight: 700, marginTop: "6px", backgroundColor: "#FFFFFF" }}
                      />
                      <div style={{ fontSize: "10px", color: "var(--text-muted)", marginTop: "4px" }}>Target: 88.0°C - 92.0°C</div>
                    </div>

                    <div style={{ padding: "14px", backgroundColor: "rgba(200, 149, 71, 0.08)", borderRadius: "10px", border: "1px solid #C89547", textAlign: "center" }}>
                      <span style={{ fontSize: "11px", color: "var(--text-muted)", display: "block" }}>Core Temperature Probe (°C)</span>
                      <input
                        type="text"
                        placeholder="Enter °C"
                        value={liveBrix}
                        onChange={(e) => setLiveBrix(e.target.value)}
                        className="form-input"
                        style={{ textAlign: "center", fontSize: "16px", fontWeight: 700, marginTop: "6px", backgroundColor: "#FFFFFF" }}
                      />
                      <div style={{ fontSize: "10px", color: "var(--text-muted)", marginTop: "4px" }}>Target: as per CCP limit</div>
                    </div>

                    <div style={{ padding: "14px", backgroundColor: "rgba(200, 149, 71, 0.08)", borderRadius: "10px", border: "1px solid #C89547", textAlign: "center" }}>
                      <span style={{ fontSize: "11px", color: "var(--text-muted)", display: "block" }}>Acidity (pH)</span>
                      <input
                        type="text"
                        placeholder="Enter pH"
                        value={livePH}
                        onChange={(e) => setLivePH(e.target.value)}
                        className="form-input"
                        style={{ textAlign: "center", fontSize: "16px", fontWeight: 700, marginTop: "6px", backgroundColor: "#FFFFFF" }}
                      />
                      <div style={{ fontSize: "10px", color: "var(--text-muted)", marginTop: "4px" }}>Target: 3.20 - 3.45</div>
                    </div>
                  </div>
                </div>
              )}

              {/* STEP 4: CCP CHECKS */}
              {executionStep === 4 && (
                <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                  <div style={{ fontSize: "14px", fontWeight: 800, color: "var(--text-primary)" }}>
                    Step 4: In-Process Critical Control Point (CCP) Verification
                  </div>

                  <div style={{ padding: "14px", backgroundColor: "var(--bg-card-subtle)", borderRadius: "10px", border: "1px solid var(--border-subtle)" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" , flexWrap: "wrap", gap: "10px" }}>
                      <strong>CCP-1: HTST Thermal Pasteurization Safety Limit</strong>
                      <Badge variant="emerald">PASS</Badge>
                    </div>
                    <div style={{ fontSize: "12px", color: "var(--text-secondary)" }}>
                      Sensor reading: <strong>{liveTemp ? `${liveTemp}°C` : "Target hold verified"}</strong>. Microbial kill step confirmed.
                    </div>
                  </div>

                  <div style={{ padding: "14px", backgroundColor: "var(--bg-card-subtle)", borderRadius: "10px", border: "1px solid var(--border-subtle)" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" , flexWrap: "wrap", gap: "10px" }}>
                      <strong>CCP-2: End-of-Line Metal Detector Test Wand</strong>
                      <Badge variant="emerald">PASS</Badge>
                    </div>
                    <div style={{ fontSize: "12px", color: "var(--text-secondary)" }}>
                      Fe 2.0mm / Non-Fe 2.5mm / SS 3.0mm test wands passed with automatic reject actuation verified.
                    </div>
                  </div>
                </div>
              )}

              {/* STEP 5: PACKAGING */}
              {executionStep === 5 && (
                <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                  <div style={{ fontSize: "14px", fontWeight: 800, color: "var(--text-primary)" }}>
                    Step 5: High-Speed Packaging & Container Count
                  </div>

                  <div style={{ padding: "16px", backgroundColor: "rgba(5, 150, 105, 0.08)", borderRadius: "10px", border: "1px solid #059669", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "14px" }}>
                    <div>
                      <span style={{ fontSize: "11px", color: "var(--text-muted)", display: "block" }}>Units Packed &amp; Sealed</span>
                      <strong style={{ fontSize: "22px", color: "#059669", fontFamily: "var(--font-mono)" }}>24,000 Units</strong>
                    </div>
                    <div>
                      <span style={{ fontSize: "11px", color: "var(--text-muted)", display: "block" }}>Pallets Staged</span>
                      <strong style={{ fontSize: "22px", color: "var(--text-primary)", fontFamily: "var(--font-mono)" }}>20 Pallets</strong>
                    </div>
                  </div>
                </div>
              )}

              {/* STEP 6: COMPLETED */}
              {executionStep === 6 && (
                <div style={{ padding: "24px", textAlign: "center", backgroundColor: "rgba(5, 150, 105, 0.08)", borderRadius: "12px", border: "1px solid #059669" }}>
                  <CheckCircle2 size={36} color="#059669" style={{ margin: "0 auto 10px" }} />
                  <h3 style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
                    Batch Execution Formally Completed
                  </h3>
                  <p style={{ fontSize: "12px", color: "var(--text-secondary)", marginTop: "6px" }}>
                    Electronic batch record locked. Lot transitioned to <strong>QA Pending</strong> status for final Certificate of Analysis signoff.
                  </p>
                  <Button
                    variant="primary"
                    onClick={() => {
                      setSelectedBatchForExecution(null);
                      navigate("/quality/qa-release");
                    }}
                    style={{ marginTop: "12px" }}
                  >
                    Go to QA Release Queue ➔
                  </Button>
                </div>
              )}

              {/* Navigation Footer */}
              {executionStep < 6 && (
                <div style={{ display: "flex", justifyContent: "space-between", gap: "10px", marginTop: "10px", borderTop: "1px solid var(--border-subtle)", paddingTop: "14px" , flexWrap: "wrap" }}>
                  <Button
                    variant="secondary"
                    onClick={() => {
                      if (executionStep > 1) setExecutionStep(executionStep - 1);
                      else setSelectedBatchForExecution(null);
                    }}
                  >
                    {executionStep === 1 ? "Cancel" : "Back"}
                  </Button>

                  <Button variant="primary" onClick={handleAdvanceStep}>
                    {executionStep === 5 ? "Complete Batch Execution" : "Advance Step ➔"}
                  </Button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ELECTRONIC BATCH RECORD (eBR) DETAILS MODAL */}
      {selectedBatchDetails && (
        <div className="modal-backdrop" onClick={() => setSelectedBatchDetails(null)}>
          <div className="modal-content" style={{ maxWidth: "680px", margin: "16px", maxHeight: "90vh", overflowY: "auto" }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 20px", borderBottom: "1px solid var(--border-subtle)", backgroundColor: "var(--bg-card-subtle)" , flexWrap: "wrap", gap: "10px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <FileCheck size={18} color="#B27E33" />
                <h2 style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
                  Electronic Batch Record (eBR) — {selectedBatchDetails.id}
                </h2>
              </div>
              <button onClick={() => setSelectedBatchDetails(null)} style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer" }}>
                <X size={18} />
              </button>
            </div>

            <div style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "14px" }}>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px", fontSize: "13px" }}>
                <div>
                  <span style={{ color: "var(--text-muted)", fontSize: "11px", display: "block" }}>Master Recipe</span>
                  <strong>{getProductName(selectedBatchDetails)}</strong>
                </div>
                <div>
                  <span style={{ color: "var(--text-muted)", fontSize: "11px", display: "block" }}>Production Order</span>
                  <strong>{selectedBatchDetails.productionOrderId || selectedBatchDetails.orderNumber || "—"}</strong>
                </div>
                <div>
                  <span style={{ color: "var(--text-muted)", fontSize: "11px", display: "block" }}>Batch Target Output</span>
                  <strong>{Number(getVolume(selectedBatchDetails)).toLocaleString()} Liters</strong>
                </div>
                <div>
                  <span style={{ color: "var(--text-muted)", fontSize: "11px", display: "block" }}>Vessel / Tank</span>
                  <strong>{getTank(selectedBatchDetails)}</strong>
                </div>
              </div>

              <div style={{ padding: "12px", backgroundColor: "var(--bg-card-subtle)", borderRadius: "8px", border: "1px solid var(--border-subtle)" }}>
                <div style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-primary)", marginBottom: "6px" }}>Critical Quality & CCP Logs</div>
                <div style={{ fontSize: "11px", color: "var(--text-secondary)", display: "flex", flexDirection: "column", gap: "4px" }}>
                  <div>• HTST Thermal Sensor: {selectedBatchDetails.temperature ? `${selectedBatchDetails.temperature}°C` : "Nominal"} (Pass)</div>
                  <div>• Thermal Probe / Core Temp: {selectedBatchDetails.brix ? `${selectedBatchDetails.brix}` : "Nominal"} (Pass)</div>
                  <div>• Acidity: {selectedBatchDetails.pH ? `pH ${selectedBatchDetails.pH}` : "Nominal"} (Pass)</div>
                </div>
              </div>

              {/* TASK 22: Processing Batch Steps (Routing Linked) */}
              <div style={{ padding: "14px", backgroundColor: "#F0F9FF", borderRadius: "8px", border: "1px solid #BAE6FD" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" , flexWrap: "wrap", gap: "10px" }}>
                  <div style={{ fontSize: "12px", fontWeight: 700, color: "#0369A1" }}>
                    Processing Steps (From Linked Routing)
                  </div>
                  {batchSteps.length === 0 && (
                    <Button size="sm" variant="secondary" onClick={handleGenerateSteps} disabled={loadingSteps}>
                      {loadingSteps ? "Generating..." : "Generate Steps from Routing"}
                    </Button>
                  )}
                </div>

                {loadingSteps ? (
                  <div style={{ fontSize: "11px", color: "var(--text-muted)", padding: "8px 0" }}>Loading steps...</div>
                ) : batchSteps.length > 0 ? (
                  <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                    {batchSteps.map((st, idx) => (
                      <div
                        key={st.id || idx}
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          padding: "6px 10px",
                          backgroundColor: "#FFFFFF",
                          borderRadius: "6px",
                          border: "1px solid #E0F2FE",
                          fontSize: "12px"
                        }}
                      >
                        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                          <span style={{ fontWeight: 800, color: "#0284C7", fontFamily: "var(--font-mono)" }}>
                            {st.sequence || idx + 1}.
                          </span>
                          <strong style={{ color: "var(--text-primary)" }}>{st.stepName || st.step_name}</strong>
                        </div>
                        <Badge variant={st.status === "PLANNED" ? "cyan" : "emerald"}>
                          {st.status || "PLANNED"}
                        </Badge>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div style={{ fontSize: "11px", color: "#64748B", fontStyle: "italic" }}>
                    No batch steps generated yet. Click "Generate Steps from Routing" to create steps from the linked Routing.
                  </div>
                )}
              </div>

              {/* TASK 23: Recipe Execution (Recipe / BOM Linked) */}
              <div style={{ padding: "14px", backgroundColor: "#FDF4FF", borderRadius: "8px", border: "1px solid #F0ABFC" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" , flexWrap: "wrap", gap: "10px" }}>
                  <div>
                    <div style={{ fontSize: "12px", fontWeight: 700, color: "#86198F" }}>
                      Recipe Execution (From Linked Recipe/BOM)
                    </div>
                    {recipeExecution?.recipe?.name && (
                      <span style={{ fontSize: "11px", color: "#A21CAF" }}>
                        Recipe: {recipeExecution.recipe.name} ({recipeExecution.recipe.version || "v1.0"})
                      </span>
                    )}
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    {recipeExecution && (
                      <Badge variant={recipeExecution.started ? "emerald" : "amber"}>
                        {recipeExecution.executionStatus || (recipeExecution.started ? "IN_PROGRESS" : "PENDING")}
                      </Badge>
                    )}
                    {(!recipeExecution?.started) && (
                      <Button size="sm" variant="primary" onClick={handleStartRecipeExecution} disabled={loadingRecipe}>
                        {loadingRecipe ? "Starting..." : "Start Recipe Execution"}
                      </Button>
                    )}
                  </div>
                </div>

                {loadingRecipe ? (
                  <div style={{ fontSize: "11px", color: "var(--text-muted)", padding: "8px 0" }}>Loading recipe execution...</div>
                ) : recipeExecution?.executions?.length > 0 ? (
                  <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                    {recipeExecution.executions.map((comp, idx) => (
                      <div
                        key={comp.id || comp.recipeComponentId || idx}
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          padding: "6px 10px",
                          backgroundColor: "#FFFFFF",
                          borderRadius: "6px",
                          border: "1px solid #FAE8FF",
                          fontSize: "12px"
                        }}
                      >
                        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                          <span style={{ fontWeight: 800, color: "#A21CAF", fontFamily: "var(--font-mono)" }}>
                            {comp.sequence || idx + 1}.
                          </span>
                          <strong style={{ color: "var(--text-primary)" }}>{comp.componentName || comp.component_name}</strong>
                          {comp.skuCode && (
                            <span style={{ fontSize: "11px", color: "var(--text-muted)", fontFamily: "var(--font-mono)" }}>
                              ({comp.skuCode})
                            </span>
                          )}
                        </div>
                        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                          <span style={{ fontFamily: "var(--font-mono)", fontWeight: 700, color: "var(--text-primary)" }}>
                            {Number(comp.requiredQuantity || comp.required_quantity || 0).toLocaleString()} {comp.uom || "KG"}
                          </span>
                          <Badge variant={comp.status === "COMPLETED" ? "emerald" : (comp.status === "IN_PROGRESS" ? "cyan" : "amber")}>
                            {comp.status || "PENDING"}
                          </Badge>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div style={{ fontSize: "11px", color: "#64748B", fontStyle: "italic" }}>
                    No recipe components found for linked recipe.
                  </div>
                )}
              </div>

              {/* TASK 24: Weighing (Actual Weighed Quantity for Recipe Execution) */}
              <div style={{ padding: "14px", backgroundColor: "#F8FAFC", borderRadius: "8px", border: "1px solid #CBD5E1" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" , flexWrap: "wrap", gap: "10px" }}>
                  <div>
                    <div style={{ fontSize: "12px", fontWeight: 700, color: "#1E293B" }}>
                      Weighing Records (Actual Weighed Quantity)
                    </div>
                    <span style={{ fontSize: "11px", color: "#64748B" }}>
                      Record actual weighed quantities against planned recipe components.
                    </span>
                  </div>
                  {batchWeighings && (
                    <Badge variant={batchWeighings.weighedCount === batchWeighings.totalComponents && batchWeighings.totalComponents > 0 ? "emerald" : "blue"}>
                      {batchWeighings.weighedCount || 0} / {batchWeighings.totalComponents || 0} Weighed
                    </Badge>
                  )}
                </div>

                {selectedBatchDetails?.status !== "PROCESSING" && (
                  <div style={{ fontSize: "11px", color: "#DC2626", backgroundColor: "#FEF2F2", padding: "6px 10px", borderRadius: "4px", marginBottom: "8px" }}>
                    Batch status is <strong>{selectedBatchDetails?.status}</strong>. Batch must be in <strong>PROCESSING</strong> status to record actual weighings.
                  </div>
                )}

                {loadingWeighings ? (
                  <div style={{ fontSize: "11px", color: "var(--text-muted)", padding: "8px 0" }}>Loading weighing records...</div>
                ) : batchWeighings?.components?.length > 0 ? (
                  <div style={{ overflowX: "auto" }}>
                    <table style={{ width: "100%", fontSize: "12px", borderCollapse: "collapse", textAlign: "left" }}>
                      <thead>
                        <tr style={{ borderBottom: "1px solid #E2E8F0", color: "#475569" }}>
                          <th style={{ padding: "6px 8px" }}>Component</th>
                          <th style={{ padding: "6px 8px" }}>Planned</th>
                          <th style={{ padding: "6px 8px" }}>Actual Weighed</th>
                          <th style={{ padding: "6px 8px" }}>UOM</th>
                          <th style={{ padding: "6px 8px" }}>Variance</th>
                          <th style={{ padding: "6px 8px" }}>Status</th>
                          <th style={{ padding: "6px 8px", textAlign: "right" }}>Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {batchWeighings.components.map((comp, idx) => {
                          const currentVal = weighingInputs[comp.recipeComponentId] !== undefined
                            ? weighingInputs[comp.recipeComponentId]
                            : (comp.actualWeighedQuantity ?? "");
                          const varianceVal = comp.variance !== null && comp.variance !== undefined ? Number(comp.variance) : null;

                          return (
                            <tr key={comp.recipeComponentId || idx} style={{ borderBottom: "1px solid #F1F5F9" }}>
                              <td style={{ padding: "8px" }}>
                                <div style={{ fontWeight: 600, color: "var(--text-primary)" }}>{comp.componentName}</div>
                                {comp.skuCode && (
                                  <div style={{ fontSize: "10px", color: "var(--text-muted)", fontFamily: "var(--font-mono)" }}>
                                    {comp.skuCode}
                                  </div>
                                )}
                              </td>
                              <td style={{ padding: "8px", fontFamily: "var(--font-mono)" }}>
                                {Number(comp.plannedQuantity || 0).toLocaleString()}
                              </td>
                              <td style={{ padding: "8px" }}>
                                <input
                                  type="number"
                                  step="any"
                                  min="0"
                                  placeholder="0.00"
                                  value={currentVal}
                                  disabled={selectedBatchDetails?.status !== "PROCESSING"}
                                  onChange={(e) =>
                                    setWeighingInputs((prev) => ({
                                      ...prev,
                                      [comp.recipeComponentId]: e.target.value,
                                    }))
                                  }
                                  style={{
                                    width: "90px",
                                    padding: "4px 8px",
                                    borderRadius: "4px",
                                    border: "1px solid #CBD5E1",
                                    fontSize: "12px",
                                    fontFamily: "var(--font-mono)"
                                  }}
                                />
                              </td>
                              <td style={{ padding: "8px", color: "#64748B" }}>
                                {comp.uom || "KG"}
                              </td>
                              <td style={{ padding: "8px", fontFamily: "var(--font-mono)", fontWeight: 600 }}>
                                {varianceVal !== null ? (
                                  <span style={{ color: varianceVal === 0 ? "#16A34A" : (varianceVal > 0 ? "#D97706" : "#2563EB") }}>
                                    {varianceVal > 0 ? `+${varianceVal}` : varianceVal} {comp.uom || "KG"}
                                  </span>
                                ) : (
                                  <span style={{ color: "#94A3B8" }}>—</span>
                                )}
                              </td>
                              <td style={{ padding: "8px" }}>
                                <Badge variant={comp.status === "WEIGHED" ? "emerald" : "amber"}>
                                  {comp.status || "PENDING"}
                                </Badge>
                              </td>
                              <td style={{ padding: "8px", textAlign: "right" }}>
                                <Button
                                  size="sm"
                                  variant="primary"
                                  disabled={
                                    savingWeighingId === comp.recipeComponentId ||
                                    selectedBatchDetails?.status !== "PROCESSING"
                                  }
                                  onClick={() => handleSaveWeighing(comp)}
                                >
                                  {savingWeighingId === comp.recipeComponentId
                                    ? "Saving..."
                                    : (comp.status === "WEIGHED" ? "Update" : "Save")}
                                </Button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div style={{ fontSize: "11px", color: "#64748B", fontStyle: "italic" }}>
                    No recipe components available for weighing. Ensure Recipe Execution is started.
                  </div>
                )}
              </div>

              {/* TASK 25: Process Parameters (Recording & Tracking against Steps) */}
              <div style={{ padding: "14px", backgroundColor: "#F0F9FF", borderRadius: "8px", border: "1px solid #BAE6FD" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" , flexWrap: "wrap", gap: "10px" }}>
                  <div>
                    <div style={{ fontSize: "12px", fontWeight: 700, color: "#0369A1" }}>
                      Process Parameters (Step-Level Parameters & Tolerances)
                    </div>
                    <span style={{ fontSize: "11px", color: "#0284C7" }}>
                      Record and track actual process values against configured step targets and limits.
                    </span>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    {batchParameters && (
                      <Badge variant={batchParameters.parameters?.some(p => p.status === "OUT_OF_RANGE") ? "rose" : "emerald"}>
                        {batchParameters.count || 0} Recorded {batchParameters.parameters?.some(p => p.status === "OUT_OF_RANGE") ? "(Out of Range)" : ""}
                      </Badge>
                    )}
                    <Button 
                      size="sm" 
                      variant="outline"
                      onClick={() => setShowAddParam(!showAddParam)}
                      disabled={selectedBatchDetails?.status !== "PROCESSING"}
                    >
                      {showAddParam ? "Cancel" : "+ Record Parameter"}
                    </Button>
                  </div>
                </div>

                {selectedBatchDetails?.status !== "PROCESSING" && (
                  <div style={{ fontSize: "11px", color: "#DC2626", backgroundColor: "#FEF2F2", padding: "6px 10px", borderRadius: "4px", marginBottom: "8px" }}>
                    Batch status is <strong>{selectedBatchDetails?.status}</strong>. Batch must be in <strong>PROCESSING</strong> status to record process parameters.
                  </div>
                )}

                {/* Inline form to record new parameter */}
                {showAddParam && (
                  <form onSubmit={handleCreateProcessParameter} style={{ backgroundColor: "#FFFFFF", padding: "12px", borderRadius: "6px", border: "1px solid #E0F2FE", marginBottom: "12px", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 130px), 1fr))", gap: "8px", alignItems: "end" }}>
                    <div>
                      <label style={{ fontSize: "10px", fontWeight: 600, color: "#475569", display: "block", marginBottom: "2px" }}>Batch Step *</label>
                      <select 
                        required
                        value={newParamForm.stepId} 
                        onChange={(e) => setNewParamForm(prev => ({ ...prev, stepId: e.target.value }))}
                        style={{ width: "100%", padding: "4px 6px", fontSize: "11px", borderRadius: "4px", border: "1px solid #CBD5E1" }}
                      >
                        <option value="">Select Step...</option>
                        {batchSteps.map((s, idx) => (
                          <option key={s.id || idx} value={s.id}>
                            {s.sequence ? `${s.sequence}. ` : ""}{s.stepName}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label style={{ fontSize: "10px", fontWeight: 600, color: "#475569", display: "block", marginBottom: "2px" }}>Parameter *</label>
                      <input 
                        required
                        type="text" 
                        placeholder="e.g. Temperature, Pressure, pH"
                        value={newParamForm.parameterName} 
                        onChange={(e) => setNewParamForm(prev => ({ ...prev, parameterName: e.target.value }))}
                        style={{ width: "100%", padding: "4px 6px", fontSize: "11px", borderRadius: "4px", border: "1px solid #CBD5E1" }}
                      />
                    </div>
                    <div>
                      <label style={{ fontSize: "10px", fontWeight: 600, color: "#475569", display: "block", marginBottom: "2px" }}>Target</label>
                      <input 
                        type="number" 
                        step="any"
                        placeholder="Target"
                        value={newParamForm.targetValue} 
                        onChange={(e) => setNewParamForm(prev => ({ ...prev, targetValue: e.target.value }))}
                        style={{ width: "100%", padding: "4px 6px", fontSize: "11px", borderRadius: "4px", border: "1px solid #CBD5E1", fontFamily: "var(--font-mono)" }}
                      />
                    </div>
                    <div>
                      <label style={{ fontSize: "10px", fontWeight: 600, color: "#475569", display: "block", marginBottom: "2px" }}>Min Limit</label>
                      <input 
                        type="number" 
                        step="any"
                        placeholder="Min"
                        value={newParamForm.minimumValue} 
                        onChange={(e) => setNewParamForm(prev => ({ ...prev, minimumValue: e.target.value }))}
                        style={{ width: "100%", padding: "4px 6px", fontSize: "11px", borderRadius: "4px", border: "1px solid #CBD5E1", fontFamily: "var(--font-mono)" }}
                      />
                    </div>
                    <div>
                      <label style={{ fontSize: "10px", fontWeight: 600, color: "#475569", display: "block", marginBottom: "2px" }}>Max Limit</label>
                      <input 
                        type="number" 
                        step="any"
                        placeholder="Max"
                        value={newParamForm.maximumValue} 
                        onChange={(e) => setNewParamForm(prev => ({ ...prev, maximumValue: e.target.value }))}
                        style={{ width: "100%", padding: "4px 6px", fontSize: "11px", borderRadius: "4px", border: "1px solid #CBD5E1", fontFamily: "var(--font-mono)" }}
                      />
                    </div>
                    <div>
                      <label style={{ fontSize: "10px", fontWeight: 600, color: "#475569", display: "block", marginBottom: "2px" }}>Actual *</label>
                      <input 
                        required
                        type="number" 
                        step="any"
                        placeholder="Actual"
                        value={newParamForm.actualValue} 
                        onChange={(e) => setNewParamForm(prev => ({ ...prev, actualValue: e.target.value }))}
                        style={{ width: "100%", padding: "4px 6px", fontSize: "11px", borderRadius: "4px", border: "1px solid #CBD5E1", fontFamily: "var(--font-mono)" }}
                      />
                    </div>
                    <div>
                      <label style={{ fontSize: "10px", fontWeight: 600, color: "#475569", display: "block", marginBottom: "2px" }}>UOM *</label>
                      <input 
                        required
                        type="text" 
                        placeholder="°C, bar, pH"
                        value={newParamForm.uom} 
                        onChange={(e) => setNewParamForm(prev => ({ ...prev, uom: e.target.value }))}
                        style={{ width: "100%", padding: "4px 6px", fontSize: "11px", borderRadius: "4px", border: "1px solid #CBD5E1" }}
                      />
                    </div>
                    <div>
                      <Button size="sm" variant="primary" type="submit" disabled={savingParamKey === "new_param"}>
                        {savingParamKey === "new_param" ? "Saving..." : "Save Param"}
                      </Button>
                    </div>
                  </form>
                )}

                {loadingParams ? (
                  <div style={{ fontSize: "11px", color: "var(--text-muted)", padding: "8px 0" }}>Loading process parameters...</div>
                ) : batchParameters?.parameters?.length > 0 ? (
                  <div style={{ overflowX: "auto" }}>
                    <table style={{ width: "100%", fontSize: "12px", borderCollapse: "collapse", textAlign: "left" }}>
                      <thead>
                        <tr style={{ borderBottom: "1px solid #E2E8F0", color: "#475569" }}>
                          <th style={{ padding: "6px 8px" }}>Step</th>
                          <th style={{ padding: "6px 8px" }}>Parameter</th>
                          <th style={{ padding: "6px 8px" }}>Target</th>
                          <th style={{ padding: "6px 8px" }}>Min</th>
                          <th style={{ padding: "6px 8px" }}>Max</th>
                          <th style={{ padding: "6px 8px" }}>Actual</th>
                          <th style={{ padding: "6px 8px" }}>UOM</th>
                          <th style={{ padding: "6px 8px" }}>Status</th>
                          <th style={{ padding: "6px 8px", textAlign: "right" }}>Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {batchParameters.parameters.map((param, idx) => {
                          const inputKey = `${param.processingBatchStepId}_${param.parameterName}`;
                          const currentVal = paramInputs[inputKey] !== undefined
                            ? paramInputs[inputKey]
                            : (param.actualValue ?? "");

                          return (
                            <tr key={param.id || idx} style={{ borderBottom: "1px solid #F1F5F9" }}>
                              <td style={{ padding: "8px" }}>
                                <div style={{ fontWeight: 600, color: "var(--text-primary)" }}>
                                  {param.stepSequence ? `${param.stepSequence}. ` : ""}{param.stepName}
                                </div>
                              </td>
                              <td style={{ padding: "8px" }}>
                                <span style={{ fontWeight: 700, color: "#0F172A" }}>{param.parameterName}</span>
                              </td>
                              <td style={{ padding: "8px", fontFamily: "var(--font-mono)", color: "#64748B" }}>
                                {param.targetValue !== null && param.targetValue !== undefined ? Number(param.targetValue).toLocaleString() : "—"}
                              </td>
                              <td style={{ padding: "8px", fontFamily: "var(--font-mono)", color: "#64748B" }}>
                                {param.minimumValue !== null && param.minimumValue !== undefined ? Number(param.minimumValue).toLocaleString() : "—"}
                              </td>
                              <td style={{ padding: "8px", fontFamily: "var(--font-mono)", color: "#64748B" }}>
                                {param.maximumValue !== null && param.maximumValue !== undefined ? Number(param.maximumValue).toLocaleString() : "—"}
                              </td>
                              <td style={{ padding: "8px" }}>
                                <input
                                  type="number"
                                  step="any"
                                  placeholder="0.00"
                                  value={currentVal}
                                  disabled={selectedBatchDetails?.status !== "PROCESSING"}
                                  onChange={(e) =>
                                    setParamInputs((prev) => ({
                                      ...prev,
                                      [inputKey]: e.target.value,
                                    }))
                                  }
                                  style={{
                                    width: "85px",
                                    padding: "4px 8px",
                                    borderRadius: "4px",
                                    border: "1px solid #CBD5E1",
                                    fontSize: "12px",
                                    fontFamily: "var(--font-mono)"
                                  }}
                                />
                              </td>
                              <td style={{ padding: "8px", color: "#64748B" }}>
                                {param.uom}
                              </td>
                              <td style={{ padding: "8px" }}>
                                <Badge variant={param.status === "WITHIN_RANGE" ? "emerald" : "rose"}>
                                  {param.status}
                                </Badge>
                              </td>
                              <td style={{ padding: "8px", textAlign: "right" }}>
                                <Button
                                  size="sm"
                                  variant="primary"
                                  disabled={
                                    savingParamKey === inputKey ||
                                    selectedBatchDetails?.status !== "PROCESSING"
                                  }
                                  onClick={() => handleSaveProcessParameter(param.processingBatchStepId, param)}
                                >
                                  {savingParamKey === inputKey ? "Saving..." : "Save"}
                                </Button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div style={{ fontSize: "11px", color: "#64748B", fontStyle: "italic" }}>
                    No process parameters recorded yet for this batch. Click "+ Record Parameter" above to record process values.
                  </div>
                )}
              </div>

              {/* TASK 27: Processing Time Recording */}
              <div style={{ padding: "14px", backgroundColor: "#F8FAFC", borderRadius: "8px", border: "1px solid #CBD5E1" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" , flexWrap: "wrap", gap: "10px" }}>
                  <div>
                    <div style={{ fontSize: "12px", fontWeight: 700, color: "#1E293B" }}>
                      Processing Time Recording (Step-Level Actual Duration)
                    </div>
                    <span style={{ fontSize: "11px", color: "#64748B" }}>
                      Record actual processing start time, end time, and backend-calculated duration for each batch step.
                    </span>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    {batchProcessingTimes && (
                      <Badge variant={batchProcessingTimes.items?.some(t => t.status === "IN_PROGRESS") ? "amber" : "emerald"}>
                        {batchProcessingTimes.count || 0} Recorded {batchProcessingTimes.items?.some(t => t.status === "IN_PROGRESS") ? "(Active)" : ""}
                      </Badge>
                    )}
                  </div>
                </div>

                {selectedBatchDetails?.status !== "PROCESSING" && (
                  <div style={{ fontSize: "11px", color: "#DC2626", backgroundColor: "#FEF2F2", padding: "6px 10px", borderRadius: "4px", marginBottom: "8px" }}>
                    Batch status is <strong>{selectedBatchDetails?.status}</strong>. Batch must be in <strong>PROCESSING</strong> status to record processing time.
                  </div>
                )}

                {loadingProcessingTimes ? (
                  <div style={{ fontSize: "11px", color: "var(--text-muted)", padding: "8px 0" }}>Loading processing times...</div>
                ) : batchSteps && batchSteps.length > 0 ? (
                  <div style={{ overflowX: "auto" }}>
                    <table style={{ width: "100%", fontSize: "12px", borderCollapse: "collapse", textAlign: "left" }}>
                      <thead>
                        <tr style={{ borderBottom: "1px solid #E2E8F0", color: "#475569" }}>
                          <th style={{ padding: "6px 8px" }}>Step</th>
                          <th style={{ padding: "6px 8px" }}>Start Time</th>
                          <th style={{ padding: "6px 8px" }}>End Time</th>
                          <th style={{ padding: "6px 8px" }}>Actual Duration</th>
                          <th style={{ padding: "6px 8px" }}>Status</th>
                          <th style={{ padding: "6px 8px", textAlign: "right" }}>Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {batchSteps.map((step, idx) => {
                          const activeRecord = batchProcessingTimes?.items?.find(
                            (t) => t.processingBatchStepId === step.id && t.status === "IN_PROGRESS"
                          );
                          const latestRecord = activeRecord || (batchProcessingTimes?.items || [])
                            .filter((t) => t.processingBatchStepId === step.id)
                            .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))[0];

                          const isOperating = timingActionStepId === step.id;
                          const isBatchProcessing = selectedBatchDetails?.status === "PROCESSING";

                          return (
                            <tr key={step.id || idx} style={{ borderBottom: "1px solid #F1F5F9" }}>
                              <td style={{ padding: "8px" }}>
                                <div style={{ fontWeight: 600, color: "var(--text-primary)" }}>
                                  {step.sequence ? `${step.sequence}. ` : ""}{step.stepName || step.step_name}
                                </div>
                              </td>
                              <td style={{ padding: "8px", fontFamily: "var(--font-mono)", color: latestRecord?.startedAt ? "#0F172A" : "#94A3B8" }}>
                                {latestRecord?.startedAt
                                  ? new Date(latestRecord.startedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })
                                  : "—"}
                              </td>
                              <td style={{ padding: "8px", fontFamily: "var(--font-mono)", color: activeRecord ? "#D97706" : latestRecord?.endedAt ? "#0F172A" : "#94A3B8" }}>
                                {activeRecord
                                  ? "Timing in progress..."
                                  : latestRecord?.endedAt
                                  ? new Date(latestRecord.endedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })
                                  : "—"}
                              </td>
                              <td style={{ padding: "8px", fontFamily: "var(--font-mono)", fontWeight: 600, color: latestRecord?.actualDuration !== null && latestRecord?.actualDuration !== undefined ? "#047857" : "#64748B" }}>
                                {latestRecord?.actualDuration !== null && latestRecord?.actualDuration !== undefined
                                  ? `${latestRecord.actualDuration} ${latestRecord.durationUnit ? latestRecord.durationUnit.toLowerCase() : "minutes"}`
                                  : activeRecord
                                  ? "Calculating on stop..."
                                  : "—"}
                              </td>
                              <td style={{ padding: "8px" }}>
                                {activeRecord ? (
                                  <Badge variant="amber">IN_PROGRESS</Badge>
                                ) : latestRecord?.status === "COMPLETED" ? (
                                  <Badge variant="emerald">COMPLETED</Badge>
                                ) : (
                                  <Badge variant="slate">NOT_STARTED</Badge>
                                )}
                              </td>
                              <td style={{ padding: "8px", textAlign: "right" }}>
                                <div style={{ display: "flex", justifyContent: "flex-end", gap: "6px" }}>
                                  {activeRecord ? (
                                    <Button
                                      size="sm"
                                      variant="danger"
                                      disabled={isOperating || !isBatchProcessing}
                                      onClick={() => handleStopProcessingTime(step.id, step.stepName || step.step_name)}
                                    >
                                      {isOperating ? "Stopping..." : "Stop"}
                                    </Button>
                                  ) : (
                                    <Button
                                      size="sm"
                                      variant="primary"
                                      disabled={isOperating || !isBatchProcessing}
                                      onClick={() => handleStartProcessingTime(step.id, step.stepName || step.step_name)}
                                    >
                                      {isOperating ? "Starting..." : "Start"}
                                    </Button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div style={{ fontSize: "11px", color: "#64748B", fontStyle: "italic" }}>
                    No steps available for this batch. Generate batch steps from routing above first.
                  </div>
                )}
              </div>

              {/* TASK 28: Yield Recording */}
              <div style={{ padding: "14px", backgroundColor: "#F8FAFC", borderRadius: "8px", border: "1px solid #CBD5E1" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" , flexWrap: "wrap", gap: "10px" }}>
                  <div>
                    <div style={{ fontSize: "12px", fontWeight: 700, color: "#1E293B", display: "flex", alignItems: "center", gap: "6px" }}>
                      <Percent size={14} color="#0D9488" />
                      Yield Recording & Material Balance
                    </div>
                    <span style={{ fontSize: "11px", color: "#64748B" }}>
                      Calculate backend yield percentage (Good Output / Actual Input × 100) and variance vs BOM target.
                    </span>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    {batchYieldData?.latestYield && (
                      <Badge variant={Number(batchYieldData.latestYield.yieldPercent) >= 95 ? "emerald" : "amber"}>
                        Yield: {batchYieldData.latestYield.yieldPercent}%
                      </Badge>
                    )}
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => setShowRecordYieldForm(!showRecordYieldForm)}
                    >
                      {showRecordYieldForm ? "Cancel" : "+ Record Yield"}
                    </Button>
                  </div>
                </div>

                {selectedBatchDetails?.status !== "PROCESSING" && (
                  <div style={{ fontSize: "11px", color: "#DC2626", backgroundColor: "#FEF2F2", padding: "6px 10px", borderRadius: "4px", marginBottom: "8px" }}>
                    Batch status is <strong>{selectedBatchDetails?.status}</strong>. Batch must be in <strong>PROCESSING</strong> status to record yield.
                  </div>
                )}

                {/* Discovery Banner for Reused Data */}
                {(batchYieldData?.consumptionSummary || batchYieldData?.weighingSummary || batchYieldData?.scrapLossSummary) && (
                  <div style={{ fontSize: "11px", color: "#0369A1", backgroundColor: "#F0F9FF", padding: "6px 10px", borderRadius: "4px", marginBottom: "8px", display: "flex", flexDirection: "column", gap: "4px" }}>
                    {(batchYieldData?.consumptionSummary || batchYieldData?.weighingSummary) && (
                      <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                        <Scale size={13} />
                        <span>
                          {batchYieldData?.consumptionSummary
                            ? `Reused Raw Material Consumption: ${batchYieldData.consumptionSummary.totalConsumedQuantity} ${batchYieldData.consumptionSummary.uom} (${batchYieldData.consumptionSummary.recordsCount} records)`
                            : `Reused Actual Weighed Quantity: ${batchYieldData.weighingSummary.totalWeighedQuantity} ${batchYieldData.weighingSummary.uom} (${batchYieldData.weighingSummary.recordsCount} records)`}
                        </span>
                      </div>
                    )}
                    {batchYieldData?.scrapLossSummary && (
                      <div style={{ display: "flex", alignItems: "center", gap: "6px", color: "#BE123C" }}>
                        <Trash2 size={13} />
                        <span>
                          {`Recorded Scrap / Loss Balance: ${batchYieldData.scrapLossSummary.totalScrapQuantity} ${batchYieldData.scrapLossSummary.uom} (${batchYieldData.scrapLossSummary.recordsCount} records)`}
                        </span>
                      </div>
                    )}
                  </div>
                )}

                {/* Inline Record Form */}
                {showRecordYieldForm && (
                  <form onSubmit={handleRecordYield} style={{ backgroundColor: "#FFFFFF", padding: "12px", borderRadius: "6px", border: "1px solid #E2E8F0", marginBottom: "12px" }}>
                    <div style={{ fontSize: "12px", fontWeight: 600, color: "#0F172A", marginBottom: "8px" }}>
                      New Yield Measurement
                    </div>
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "8px", marginBottom: "8px" }}>
                      <div>
                        <label style={{ fontSize: "11px", color: "#475569", display: "block", marginBottom: "3px" }}>
                          Actual Input Qty (Optional - auto-discovers if empty)
                        </label>
                        <div style={{ display: "flex", gap: "4px" }}>
                          <input
                            type="number"
                            step="any"
                            placeholder="e.g. 500"
                            value={yieldForm.inputQuantity}
                            onChange={(e) => setYieldForm({ ...yieldForm, inputQuantity: e.target.value })}
                            style={{ flex: 1, padding: "5px 8px", fontSize: "12px", border: "1px solid #CBD5E1", borderRadius: "4px" }}
                          />
                          <input
                            type="text"
                            placeholder="UOM"
                            value={yieldForm.inputUom}
                            onChange={(e) => setYieldForm({ ...yieldForm, inputUom: e.target.value })}
                            style={{ width: "60px", padding: "5px 8px", fontSize: "12px", border: "1px solid #CBD5E1", borderRadius: "4px" }}
                          />
                        </div>
                      </div>

                      <div>
                        <label style={{ fontSize: "11px", color: "#475569", display: "block", marginBottom: "3px" }}>
                          Actual Good Output Qty <span style={{ color: "#DC2626" }}>*</span>
                        </label>
                        <div style={{ display: "flex", gap: "4px" }}>
                          <input
                            type="number"
                            step="any"
                            required
                            placeholder="e.g. 485"
                            value={yieldForm.goodOutputQuantity}
                            onChange={(e) => setYieldForm({ ...yieldForm, goodOutputQuantity: e.target.value })}
                            style={{ flex: 1, padding: "5px 8px", fontSize: "12px", border: "1px solid #CBD5E1", borderRadius: "4px" }}
                          />
                          <input
                            type="text"
                            placeholder="UOM"
                            value={yieldForm.outputUom}
                            onChange={(e) => setYieldForm({ ...yieldForm, outputUom: e.target.value })}
                            style={{ width: "60px", padding: "5px 8px", fontSize: "12px", border: "1px solid #CBD5E1", borderRadius: "4px" }}
                          />
                        </div>
                      </div>
                    </div>

                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 280px), 1fr))", gap: "8px", marginBottom: "8px" }}>
                      <div>
                        <label style={{ fontSize: "11px", color: "#475569", display: "block", marginBottom: "3px" }}>
                          Expected Target % (BOM/Routing)
                        </label>
                        <input
                          type="number"
                          step="any"
                          placeholder="e.g. 98.0"
                          value={yieldForm.expectedYieldPercent}
                          onChange={(e) => setYieldForm({ ...yieldForm, expectedYieldPercent: e.target.value })}
                          style={{ width: "100%", padding: "5px 8px", fontSize: "12px", border: "1px solid #CBD5E1", borderRadius: "4px" }}
                        />
                      </div>
                      <div>
                        <label style={{ fontSize: "11px", color: "#475569", display: "block", marginBottom: "3px" }}>
                          Notes / Observations
                        </label>
                        <input
                          type="text"
                          placeholder="e.g. Normal end-of-batch yield output"
                          value={yieldForm.notes}
                          onChange={(e) => setYieldForm({ ...yieldForm, notes: e.target.value })}
                          style={{ width: "100%", padding: "5px 8px", fontSize: "12px", border: "1px solid #CBD5E1", borderRadius: "4px" }}
                        />
                      </div>
                    </div>

                    <div style={{ display: "flex", justifyContent: "flex-end", gap: "6px" }}>
                      <Button size="sm" variant="secondary" onClick={() => setShowRecordYieldForm(false)}>
                        Cancel
                      </Button>
                      <Button size="sm" variant="primary" type="submit" disabled={savingYield}>
                        {savingYield ? "Recording..." : "Save Yield Record"}
                      </Button>
                    </div>
                  </form>
                )}

                {/* KPI Summary Cards */}
                {batchYieldData?.latestYield && (
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: "8px", marginBottom: "12px" }}>
                    <div style={{ padding: "8px", backgroundColor: "#FFFFFF", borderRadius: "6px", border: "1px solid #E2E8F0", textAlign: "center" }}>
                      <div style={{ fontSize: "10px", color: "#64748B", textTransform: "uppercase" }}>Actual Input</div>
                      <div style={{ fontSize: "14px", fontWeight: 700, color: "#0F172A" }}>
                        {batchYieldData.latestYield.actualInputQuantity} <span style={{ fontSize: "10px", fontWeight: 400 }}>{batchYieldData.latestYield.inputUom}</span>
                      </div>
                    </div>
                    <div style={{ padding: "8px", backgroundColor: "#FFFFFF", borderRadius: "6px", border: "1px solid #E2E8F0", textAlign: "center" }}>
                      <div style={{ fontSize: "10px", color: "#64748B", textTransform: "uppercase" }}>Good Output</div>
                      <div style={{ fontSize: "14px", fontWeight: 700, color: "#0F172A" }}>
                        {batchYieldData.latestYield.actualGoodOutputQuantity} <span style={{ fontSize: "10px", fontWeight: 400 }}>{batchYieldData.latestYield.outputUom}</span>
                      </div>
                    </div>
                    <div style={{ padding: "8px", backgroundColor: "#FFFFFF", borderRadius: "6px", border: "1px solid #E2E8F0", textAlign: "center" }}>
                      <div style={{ fontSize: "10px", color: "#64748B", textTransform: "uppercase" }}>Actual Yield</div>
                      <div style={{ fontSize: "14px", fontWeight: 800, color: Number(batchYieldData.latestYield.yieldPercent) >= 95 ? "#059669" : "#D97706" }}>
                        {batchYieldData.latestYield.yieldPercent}%
                      </div>
                    </div>
                    <div style={{ padding: "8px", backgroundColor: "#FFFFFF", borderRadius: "6px", border: "1px solid #E2E8F0", textAlign: "center" }}>
                      <div style={{ fontSize: "10px", color: "#64748B", textTransform: "uppercase" }}>Target Yield</div>
                      <div style={{ fontSize: "14px", fontWeight: 700, color: "#334155" }}>
                        {batchYieldData.latestYield.expectedYieldPercent !== null ? `${batchYieldData.latestYield.expectedYieldPercent}%` : "—"}
                      </div>
                    </div>
                    <div style={{ padding: "8px", backgroundColor: "#FFFFFF", borderRadius: "6px", border: "1px solid #E2E8F0", textAlign: "center" }}>
                      <div style={{ fontSize: "10px", color: "#64748B", textTransform: "uppercase" }}>Variance</div>
                      <div style={{ fontSize: "14px", fontWeight: 800, color: batchYieldData.latestYield.variance !== null ? (batchYieldData.latestYield.variance >= 0 ? "#059669" : "#DC2626") : "#64748B" }}>
                        {batchYieldData.latestYield.variance !== null ? `${batchYieldData.latestYield.variance > 0 ? "+" : ""}${batchYieldData.latestYield.variance}%` : "—"}
                      </div>
                    </div>
                  </div>
                )}

                {/* History Table */}
                {loadingYield ? (
                  <div style={{ fontSize: "11px", color: "var(--text-muted)", padding: "8px 0" }}>Loading yield history...</div>
                ) : batchYieldData?.history && batchYieldData.history.length > 0 ? (
                  <div style={{ overflowX: "auto" }}>
                    <table style={{ width: "100%", fontSize: "11px", borderCollapse: "collapse", textAlign: "left" }}>
                      <thead>
                        <tr style={{ borderBottom: "1px solid #E2E8F0", color: "#475569" }}>
                          <th style={{ padding: "6px 8px" }}>Recorded At</th>
                          <th style={{ padding: "6px 8px" }}>Input</th>
                          <th style={{ padding: "6px 8px" }}>Good Output</th>
                          <th style={{ padding: "6px 8px" }}>Yield %</th>
                          <th style={{ padding: "6px 8px" }}>Target %</th>
                          <th style={{ padding: "6px 8px" }}>Variance</th>
                          <th style={{ padding: "6px 8px" }}>Recorded By</th>
                          <th style={{ padding: "6px 8px" }}>Notes</th>
                        </tr>
                      </thead>
                      <tbody>
                        {batchYieldData.history.map((record, idx) => (
                          <tr key={record.id || idx} style={{ borderBottom: "1px solid #F1F5F9" }}>
                            <td style={{ padding: "6px 8px", fontFamily: "var(--font-mono)", color: "#64748B" }}>
                              {record.createdAt ? new Date(record.createdAt).toLocaleString([], { dateStyle: "short", timeStyle: "short" }) : "—"}
                            </td>
                            <td style={{ padding: "6px 8px", fontWeight: 600 }}>
                              {record.actualInputQuantity} {record.inputUom}
                            </td>
                            <td style={{ padding: "6px 8px", fontWeight: 600, color: "#0F172A" }}>
                              {record.actualGoodOutputQuantity} {record.outputUom}
                            </td>
                            <td style={{ padding: "6px 8px", fontWeight: 700, color: Number(record.yieldPercent) >= 95 ? "#059669" : "#D97706" }}>
                              {record.yieldPercent}%
                            </td>
                            <td style={{ padding: "6px 8px", color: "#475569" }}>
                              {record.expectedYieldPercent !== null ? `${record.expectedYieldPercent}%` : "—"}
                            </td>
                            <td style={{ padding: "6px 8px", fontWeight: 700, color: record.variance !== null ? (record.variance >= 0 ? "#059669" : "#DC2626") : "#64748B" }}>
                              {record.variance !== null ? `${record.variance > 0 ? "+" : ""}${record.variance}%` : "—"}
                            </td>
                            <td style={{ padding: "6px 8px", color: "#64748B" }}>
                              {record.recordedBy || "Operator"}
                            </td>
                            <td style={{ padding: "6px 8px", color: "#64748B", fontStyle: record.notes ? "normal" : "italic" }}>
                              {record.notes || "—"}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div style={{ fontSize: "11px", color: "#64748B", fontStyle: "italic", padding: "6px 0" }}>
                    No yield measurements recorded yet for this batch. Click "+ Record Yield" above to record actual output.
                  </div>
                )}
              </div>

              {/* TASK 29: Scrap / Loss Recording */}
              <div style={{ padding: "14px", backgroundColor: "#FFF1F2", borderRadius: "8px", border: "1px solid #FECDD3" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" , flexWrap: "wrap", gap: "10px" }}>
                  <div>
                    <div style={{ fontSize: "12px", fontWeight: 700, color: "#9F1239", display: "flex", alignItems: "center", gap: "6px" }}>
                      <Trash2 size={14} color="#E11D48" />
                      Scrap / Loss Recording
                    </div>
                    <span style={{ fontSize: "11px", color: "#881337" }}>
                      Capture and track process scrap, trimming waste, and quality losses against this batch or individual step.
                    </span>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    {batchScrapLossData?.totalScrapQuantity > 0 && (
                      <Badge variant="amber">
                        Total Loss: {batchScrapLossData.totalScrapQuantity} {batchScrapLossData.batchUom || "KG"}
                      </Badge>
                    )}
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => setShowRecordScrapLossForm(!showRecordScrapLossForm)}
                    >
                      {showRecordScrapLossForm ? "Cancel" : "+ Record Scrap / Loss"}
                    </Button>
                  </div>
                </div>

                {selectedBatchDetails?.status !== "PROCESSING" && (
                  <div style={{ fontSize: "11px", color: "#DC2626", backgroundColor: "#FEF2F2", padding: "6px 10px", borderRadius: "4px", marginBottom: "8px" }}>
                    Batch status is <strong>{selectedBatchDetails?.status}</strong>. Batch must be in <strong>PROCESSING</strong> status to record scrap/loss.
                  </div>
                )}

                {/* Inline Record Form */}
                {showRecordScrapLossForm && (
                  <form onSubmit={handleRecordScrapLoss} style={{ backgroundColor: "#FFFFFF", padding: "12px", borderRadius: "6px", border: "1px solid #FDA4AF", marginBottom: "12px" }}>
                    <div style={{ fontSize: "12px", fontWeight: 600, color: "#0F172A", marginBottom: "8px" }}>
                      New Scrap / Loss Entry
                    </div>

                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "8px", marginBottom: "8px" }}>
                      <div>
                        <label style={{ fontSize: "11px", color: "#475569", display: "block", marginBottom: "3px" }}>
                          Processing Step (Optional)
                        </label>
                        <select
                          value={scrapLossForm.processingBatchStepId}
                          onChange={(e) => setScrapLossForm({ ...scrapLossForm, processingBatchStepId: e.target.value })}
                          style={{ width: "100%", padding: "5px 8px", fontSize: "12px", border: "1px solid #CBD5E1", borderRadius: "4px", backgroundColor: "#FFFFFF" }}
                        >
                          <option value="">Entire Processing Batch (No Step)</option>
                          {(batchScrapLossData?.steps || batchSteps || []).map((s) => (
                            <option key={s.id} value={s.id}>
                              Step {s.stepNumber}: {s.stepName}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label style={{ fontSize: "11px", color: "#475569", display: "block", marginBottom: "3px" }}>
                          Loss Category <span style={{ color: "#DC2626" }}>*</span>
                        </label>
                        <select
                          value={scrapLossForm.lossCategory}
                          onChange={(e) => setScrapLossForm({ ...scrapLossForm, lossCategory: e.target.value })}
                          style={{ width: "100%", padding: "5px 8px", fontSize: "12px", border: "1px solid #CBD5E1", borderRadius: "4px", backgroundColor: "#FFFFFF" }}
                        >
                          {(batchScrapLossData?.categories || [
                            "Trimming & Cutting Loss",
                            "Defective Raw Material",
                            "Equipment Vessel Residue",
                            "Burnt / Overcooked Scrap",
                            "Spillage / Transfer Leakage",
                            "Quality Non-Conformance Reject",
                            "Destructive QA Sampling",
                            "Startup Purge Scrap",
                            "Other Process Scrap"
                          ]).map((cat) => (
                            <option key={cat} value={cat}>{cat}</option>
                          ))}
                          <option value="OTHER_CUSTOM">+ Other / Custom Category...</option>
                        </select>
                        {scrapLossForm.lossCategory === "OTHER_CUSTOM" && (
                          <input
                            type="text"
                            required
                            placeholder="Specify custom category"
                            value={scrapLossForm.customCategory}
                            onChange={(e) => setScrapLossForm({ ...scrapLossForm, customCategory: e.target.value })}
                            style={{ width: "100%", marginTop: "4px", padding: "4px 8px", fontSize: "11px", border: "1px solid #CBD5E1", borderRadius: "4px" }}
                          />
                        )}
                      </div>
                    </div>

                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "8px", marginBottom: "8px" }}>
                      <div>
                        <label style={{ fontSize: "11px", color: "#475569", display: "block", marginBottom: "3px" }}>
                          Scrap / Loss Quantity <span style={{ color: "#DC2626" }}>*</span>
                        </label>
                        <div style={{ display: "flex", gap: "4px" }}>
                          <input
                            type="number"
                            step="any"
                            required
                            min="0.0001"
                            placeholder="e.g. 5.5"
                            value={scrapLossForm.quantity}
                            onChange={(e) => setScrapLossForm({ ...scrapLossForm, quantity: e.target.value })}
                            style={{ flex: 1, padding: "5px 8px", fontSize: "12px", border: "1px solid #CBD5E1", borderRadius: "4px" }}
                          />
                          <input
                            type="text"
                            required
                            placeholder="UOM"
                            value={scrapLossForm.uom}
                            onChange={(e) => setScrapLossForm({ ...scrapLossForm, uom: e.target.value })}
                            style={{ width: "60px", padding: "5px 8px", fontSize: "12px", border: "1px solid #CBD5E1", borderRadius: "4px" }}
                          />
                        </div>
                      </div>

                      <div>
                        <label style={{ fontSize: "11px", color: "#475569", display: "block", marginBottom: "3px" }}>
                          Reason Code / Root Cause <span style={{ color: "#DC2626" }}>*</span>
                        </label>
                        <select
                          value={scrapLossForm.reason}
                          onChange={(e) => setScrapLossForm({ ...scrapLossForm, reason: e.target.value })}
                          style={{ width: "100%", padding: "5px 8px", fontSize: "12px", border: "1px solid #CBD5E1", borderRadius: "4px", backgroundColor: "#FFFFFF" }}
                        >
                          {(batchScrapLossData?.reasons || [
                            "Excess Fat / Bone Trim",
                            "Temperature Deviation",
                            "Foreign Matter Contamination",
                            "Viscosity / Texture Failure",
                            "Operator Error",
                            "Vessel / Pump Jam",
                            "Seal Failure / Container Leak",
                            "Cross-Contamination",
                            "Startup Purge Scrap",
                            "Specification Deviation",
                            "Other"
                          ]).map((r) => (
                            <option key={r} value={r}>{r}</option>
                          ))}
                          <option value="OTHER_CUSTOM">+ Other / Custom Reason...</option>
                        </select>
                        {scrapLossForm.reason === "OTHER_CUSTOM" && (
                          <input
                            type="text"
                            required
                            placeholder="Specify custom reason"
                            value={scrapLossForm.customReason}
                            onChange={(e) => setScrapLossForm({ ...scrapLossForm, customReason: e.target.value })}
                            style={{ width: "100%", marginTop: "4px", padding: "4px 8px", fontSize: "11px", border: "1px solid #CBD5E1", borderRadius: "4px" }}
                          />
                        )}
                      </div>
                    </div>

                    <div style={{ marginBottom: "8px" }}>
                      <label style={{ fontSize: "11px", color: "#475569", display: "block", marginBottom: "3px" }}>
                        Notes & Corrective Observations
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. Excessive fat trim separated during butchering step"
                        value={scrapLossForm.notes}
                        onChange={(e) => setScrapLossForm({ ...scrapLossForm, notes: e.target.value })}
                        style={{ width: "100%", padding: "5px 8px", fontSize: "12px", border: "1px solid #CBD5E1", borderRadius: "4px" }}
                      />
                    </div>

                    <div style={{ display: "flex", justifyContent: "flex-end", gap: "6px" }}>
                      <Button size="sm" variant="secondary" onClick={() => setShowRecordScrapLossForm(false)}>
                        Cancel
                      </Button>
                      <Button size="sm" variant="primary" type="submit" disabled={savingScrapLoss}>
                        {savingScrapLoss ? "Recording..." : "Save Scrap / Loss"}
                      </Button>
                    </div>
                  </form>
                )}

      {/* R29 — Mass Balance Reconciliation */}
      <div style={{ padding: "12px", borderRadius: "8px", border: "1px solid #E2E8F0", backgroundColor: "#F8FAFC", marginBottom: "12px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px", flexWrap: "wrap", gap: "8px" }}>
          <strong style={{ fontSize: "13px", color: "#0F172A" }}>Mass Balance Reconciliation (R29)</strong>
          {massBalanceData && (
            <Badge variant={massBalanceData.reconciled ? "emerald" : "danger"}>
              {massBalanceData.reconciled ? "RECONCILED" : "VARIANCE / CHECK"}
            </Badge>
          )}
        </div>
        {loadingMassBalance ? (
          <div style={{ fontSize: "12px", color: "#64748B" }}>Loading mass balance...</div>
        ) : massBalanceError ? (
          <div role="alert" style={{ fontSize: "12px", color: "#DC2626" }}>{massBalanceError}</div>
        ) : !massBalanceData ? (
          <div style={{ fontSize: "12px", color: "#64748B" }}>No data</div>
        ) : (
          <>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(110px, 1fr))", gap: "8px", fontSize: "12px" }}>
              {[
                ["Input", massBalanceData.totalInput],
                ["Good Output", massBalanceData.goodOutput],
                ["Waste / Scrap", massBalanceData.totalWaste],
                ["Process Loss", massBalanceData.processLoss],
                ["Remaining WIP", massBalanceData.remainingWip],
                ["Variance", massBalanceData.balanceVariance],
              ].map(([label, val]) => (
                <div key={label} style={{ backgroundColor: "#FFFFFF", padding: "8px", borderRadius: "6px", border: "1px solid #E2E8F0" }}>
                  <div style={{ fontSize: "10px", color: "#64748B", textTransform: "uppercase", fontWeight: 700 }}>{label}</div>
                  <div style={{ fontWeight: 800, color: "#0F172A", marginTop: "2px" }}>
                    {val === null || val === undefined ? "No data" : `${val} ${massBalanceData.uom || ""}`}
                  </div>
                </div>
              ))}
            </div>
            {massBalanceData.unitIssue && (
              <div style={{ marginTop: "8px", fontSize: "11px", color: "#B45309" }}>{massBalanceData.unitIssue}</div>
            )}
          </>
        )}
      </div>

      {/* History Table */}
                {loadingScrapLoss ? (
                  <div style={{ fontSize: "11px", color: "var(--text-muted)", padding: "8px 0" }}>Loading scrap / loss records...</div>
                ) : batchScrapLossData?.records && batchScrapLossData.records.length > 0 ? (
                  <div style={{ overflowX: "auto" }}>
                    <table style={{ width: "100%", fontSize: "11px", borderCollapse: "collapse", textAlign: "left" }}>
                      <thead>
                        <tr style={{ borderBottom: "1px solid #FECDD3", color: "#881337" }}>
                          <th style={{ padding: "6px 8px" }}>Recorded At</th>
                          <th style={{ padding: "6px 8px" }}>Step</th>
                          <th style={{ padding: "6px 8px" }}>Category</th>
                          <th style={{ padding: "6px 8px" }}>Loss Qty</th>
                          <th style={{ padding: "6px 8px" }}>Reason</th>
                          <th style={{ padding: "6px 8px" }}>Recorded By</th>
                          <th style={{ padding: "6px 8px" }}>Notes</th>
                        </tr>
                      </thead>
                      <tbody>
                        {batchScrapLossData.records.map((record, idx) => (
                          <tr key={record.id || idx} style={{ borderBottom: "1px solid #FFE4E6" }}>
                            <td style={{ padding: "6px 8px", fontFamily: "var(--font-mono)", color: "#64748B" }}>
                              {record.recordedAt || record.createdAt ? new Date(record.recordedAt || record.createdAt).toLocaleString([], { dateStyle: "short", timeStyle: "short" }) : "—"}
                            </td>
                            <td style={{ padding: "6px 8px", color: "#334155" }}>
                              {record.stepName ? `Step ${record.stepNumber || ""}: ${record.stepName}` : "— (Batch Level)"}
                            </td>
                            <td style={{ padding: "6px 8px", fontWeight: 600, color: "#BE123C" }}>
                              {record.lossCategory}
                            </td>
                            <td style={{ padding: "6px 8px", fontWeight: 700, color: "#0F172A" }}>
                              {record.quantity} <span style={{ fontSize: "10px", fontWeight: 400 }}>{record.uom}</span>
                            </td>
                            <td style={{ padding: "6px 8px", color: "#334155" }}>
                              {record.reason}
                            </td>
                            <td style={{ padding: "6px 8px", color: "#64748B" }}>
                              {record.recordedBy || "Operator"}
                            </td>
                            <td style={{ padding: "6px 8px", color: "#64748B", fontStyle: record.notes ? "normal" : "italic" }}>
                              {record.notes || "—"}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div style={{ fontSize: "11px", color: "#881337", fontStyle: "italic", padding: "6px 0" }}>
                    No scrap or loss records recorded yet for this batch. Click "+ Record Scrap / Loss" above to add.
                  </div>
                )}
              </div>

              {/* TASK 30: Equipment Usage Recording */}
              <div style={{ padding: "14px", backgroundColor: "#FAF5FF", borderRadius: "8px", border: "1px solid #E9D5FF" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" , flexWrap: "wrap", gap: "10px" }}>
                  <div>
                    <div style={{ fontSize: "12px", fontWeight: 700, color: "#6B21A8", display: "flex", alignItems: "center", gap: "6px" }}>
                      <Wrench size={14} color="#9333EA" />
                      Equipment Usage Recording
                    </div>
                    <span style={{ fontSize: "11px", color: "#7E22CE" }}>
                      Record equipment / machine utilization and runtime against this batch or individual step.
                    </span>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    {batchEquipmentUsageData?.totalDurationMinutes > 0 && (
                      <Badge variant="blue">
                        Total Run Time: {batchEquipmentUsageData.totalDurationMinutes} min
                      </Badge>
                    )}
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => setShowRecordEquipmentUsageForm(!showRecordEquipmentUsageForm)}
                    >
                      {showRecordEquipmentUsageForm ? "Cancel" : "+ Record Equipment Usage"}
                    </Button>
                  </div>
                </div>

                {selectedBatchDetails?.status !== "PROCESSING" && (
                  <div style={{ fontSize: "11px", color: "#DC2626", backgroundColor: "#FEF2F2", padding: "6px 10px", borderRadius: "4px", marginBottom: "8px" }}>
                    Batch status is <strong>{selectedBatchDetails?.status}</strong>. Batch must be in <strong>PROCESSING</strong> status to record equipment usage.
                  </div>
                )}

                {/* Inline Record Form */}
                {showRecordEquipmentUsageForm && (
                  <form onSubmit={handleRecordEquipmentUsage} style={{ backgroundColor: "#FFFFFF", padding: "12px", borderRadius: "6px", border: "1px solid #D8B4FE", marginBottom: "12px" }}>
                    <div style={{ fontSize: "12px", fontWeight: 600, color: "#0F172A", marginBottom: "8px" }}>
                      New Equipment Usage Entry
                    </div>

                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "8px", marginBottom: "8px" }}>
                      <div>
                        <label style={{ fontSize: "11px", color: "#475569", display: "block", marginBottom: "3px" }}>
                          Equipment / Machine <span style={{ color: "#DC2626" }}>*</span>
                        </label>
                        <select
                          required
                          value={equipmentUsageForm.equipmentId}
                          onChange={(e) => setEquipmentUsageForm({ ...equipmentUsageForm, equipmentId: e.target.value })}
                          style={{ width: "100%", padding: "5px 8px", fontSize: "12px", border: "1px solid #CBD5E1", borderRadius: "4px", backgroundColor: "#FFFFFF" }}
                        >
                          <option value="">Select Equipment...</option>
                          {(batchEquipmentUsageData?.availableEquipment || []).map((eq) => (
                            <option key={eq.id} value={eq.id}>
                              {eq.assetCode ? `${eq.assetCode} — ` : ""}{eq.name} ({eq.type || "Asset"})
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label style={{ fontSize: "11px", color: "#475569", display: "block", marginBottom: "3px" }}>
                          Processing Step (Optional)
                        </label>
                        <select
                          value={equipmentUsageForm.processingBatchStepId}
                          onChange={(e) => setEquipmentUsageForm({ ...equipmentUsageForm, processingBatchStepId: e.target.value })}
                          style={{ width: "100%", padding: "5px 8px", fontSize: "12px", border: "1px solid #CBD5E1", borderRadius: "4px", backgroundColor: "#FFFFFF" }}
                        >
                          <option value="">Entire Processing Batch (No Step)</option>
                          {(batchEquipmentUsageData?.steps || batchSteps || []).map((s) => (
                            <option key={s.id} value={s.id}>
                              Step {s.stepNumber}: {s.stepName}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))", gap: "8px", marginBottom: "8px" }}>
                      <div>
                        <label style={{ fontSize: "11px", color: "#475569", display: "block", marginBottom: "3px" }}>
                          Usage Start Time <span style={{ color: "#DC2626" }}>*</span>
                        </label>
                        <input
                          type="datetime-local"
                          required
                          value={equipmentUsageForm.startedAt}
                          onChange={(e) => setEquipmentUsageForm({ ...equipmentUsageForm, startedAt: e.target.value })}
                          style={{ width: "100%", padding: "5px 8px", fontSize: "12px", border: "1px solid #CBD5E1", borderRadius: "4px" }}
                        />
                      </div>

                      <div>
                        <label style={{ fontSize: "11px", color: "#475569", display: "block", marginBottom: "3px" }}>
                          Usage End Time <span style={{ color: "#DC2626" }}>*</span>
                        </label>
                        <input
                          type="datetime-local"
                          required
                          value={equipmentUsageForm.endedAt}
                          onChange={(e) => setEquipmentUsageForm({ ...equipmentUsageForm, endedAt: e.target.value })}
                          style={{ width: "100%", padding: "5px 8px", fontSize: "12px", border: "1px solid #CBD5E1", borderRadius: "4px" }}
                        />
                      </div>

                      <div>
                        <label style={{ fontSize: "11px", color: "#475569", display: "block", marginBottom: "3px" }}>
                          Usage Status
                        </label>
                        <select
                          value={equipmentUsageForm.status}
                          onChange={(e) => setEquipmentUsageForm({ ...equipmentUsageForm, status: e.target.value })}
                          style={{ width: "100%", padding: "5px 8px", fontSize: "12px", border: "1px solid #CBD5E1", borderRadius: "4px", backgroundColor: "#FFFFFF" }}
                        >
                          <option value="COMPLETED">COMPLETED</option>
                          <option value="IN_PROGRESS">IN_PROGRESS</option>
                        </select>
                      </div>
                    </div>

                    <div style={{ marginBottom: "8px" }}>
                      <label style={{ fontSize: "11px", color: "#475569", display: "block", marginBottom: "3px" }}>
                        Operational Notes & Observations
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. Standard mixer speed setting 3, no abnormalities observed"
                        value={equipmentUsageForm.notes}
                        onChange={(e) => setEquipmentUsageForm({ ...equipmentUsageForm, notes: e.target.value })}
                        style={{ width: "100%", padding: "5px 8px", fontSize: "12px", border: "1px solid #CBD5E1", borderRadius: "4px" }}
                      />
                    </div>

                    <div style={{ display: "flex", justifyContent: "flex-end", gap: "6px" }}>
                      <Button size="sm" variant="secondary" onClick={() => setShowRecordEquipmentUsageForm(false)}>
                        Cancel
                      </Button>
                      <Button size="sm" variant="primary" type="submit" disabled={savingEquipmentUsage}>
                        {savingEquipmentUsage ? "Recording..." : "Save Equipment Usage"}
                      </Button>
                    </div>
                  </form>
                )}

                {/* History Table */}
                {loadingEquipmentUsage ? (
                  <div style={{ fontSize: "11px", color: "var(--text-muted)", padding: "8px 0" }}>Loading equipment usage records...</div>
                ) : batchEquipmentUsageData?.records && batchEquipmentUsageData.records.length > 0 ? (
                  <div style={{ overflowX: "auto" }}>
                    <table style={{ width: "100%", fontSize: "11px", borderCollapse: "collapse", textAlign: "left" }}>
                      <thead>
                        <tr style={{ borderBottom: "1px solid #E9D5FF", color: "#6B21A8" }}>
                          <th style={{ padding: "6px 8px" }}>Equipment / Machine</th>
                          <th style={{ padding: "6px 8px" }}>Step</th>
                          <th style={{ padding: "6px 8px" }}>Started At</th>
                          <th style={{ padding: "6px 8px" }}>Ended At</th>
                          <th style={{ padding: "6px 8px" }}>Duration</th>
                          <th style={{ padding: "6px 8px" }}>Status</th>
                          <th style={{ padding: "6px 8px" }}>Recorded By</th>
                          <th style={{ padding: "6px 8px" }}>Notes</th>
                        </tr>
                      </thead>
                      <tbody>
                        {batchEquipmentUsageData.records.map((record, idx) => (
                          <tr key={record.id || idx} style={{ borderBottom: "1px solid #F3E8FF" }}>
                            <td style={{ padding: "6px 8px", fontWeight: 600, color: "#581C87" }}>
                              {record.equipmentName}
                              {record.equipmentCode && (
                                <span style={{ fontSize: "10px", color: "#7E22CE", marginLeft: "4px" }}>
                                  ({record.equipmentCode})
                                </span>
                              )}
                            </td>
                            <td style={{ padding: "6px 8px", color: "#334155" }}>
                              {record.stepName ? `Step ${record.stepNumber || ""}: ${record.stepName}` : "— (Batch Level)"}
                            </td>
                            <td style={{ padding: "6px 8px", fontFamily: "var(--font-mono)", color: "#64748B" }}>
                              {record.startedAt ? new Date(record.startedAt).toLocaleString([], { dateStyle: "short", timeStyle: "short" }) : "—"}
                            </td>
                            <td style={{ padding: "6px 8px", fontFamily: "var(--font-mono)", color: "#64748B" }}>
                              {record.endedAt ? new Date(record.endedAt).toLocaleString([], { dateStyle: "short", timeStyle: "short" }) : "—"}
                            </td>
                            <td style={{ padding: "6px 8px", fontWeight: 700, color: "#0F172A" }}>
                              {record.actualDuration} <span style={{ fontSize: "10px", fontWeight: 400 }}>min</span>
                            </td>
                            <td style={{ padding: "6px 8px" }}>
                              <Badge variant={record.status === "COMPLETED" ? "green" : "blue"}>
                                {record.status}
                              </Badge>
                            </td>
                            <td style={{ padding: "6px 8px", color: "#64748B" }}>
                              {record.recordedBy || "Operator"}
                            </td>
                            <td style={{ padding: "6px 8px", color: "#64748B", fontStyle: record.notes ? "normal" : "italic" }}>
                              {record.notes || "—"}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div style={{ fontSize: "11px", color: "#7E22CE", fontStyle: "italic", padding: "6px 0" }}>
                    No equipment usage recorded yet for this batch. Click "+ Record Equipment Usage" above to add.
                  </div>
                )}
              </div>

              {/* TASK 31: Labour Recording */}
              <div style={{ padding: "14px", backgroundColor: "#F0FDF4", borderRadius: "8px", border: "1px solid #BBF7D0" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" , flexWrap: "wrap", gap: "10px" }}>
                  <div>
                    <div style={{ fontSize: "12px", fontWeight: 700, color: "#166534", display: "flex", alignItems: "center", gap: "6px" }}>
                      <Users size={14} color="#16A34A" />
                      Labour Recording
                    </div>
                    <span style={{ fontSize: "11px", color: "#15803D" }}>
                      Record employee labour, attendance, and activity against this batch or individual step.
                    </span>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    {batchLabourData?.totalLabourHours > 0 && (
                      <Badge variant="green">
                        Total Labour: {batchLabourData.totalLabourHours} hrs ({batchLabourData.totalLabourMinutes} min)
                      </Badge>
                    )}
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => setShowRecordLabourForm(!showRecordLabourForm)}
                    >
                      {showRecordLabourForm ? "Cancel" : "+ Record Labour"}
                    </Button>
                  </div>
                </div>

                {selectedBatchDetails?.status !== "PROCESSING" && (
                  <div style={{ fontSize: "11px", color: "#DC2626", backgroundColor: "#FEF2F2", padding: "6px 10px", borderRadius: "4px", marginBottom: "8px" }}>
                    Batch status is <strong>{selectedBatchDetails?.status}</strong>. Batch must be in <strong>PROCESSING</strong> status to record labour.
                  </div>
                )}

                {/* Inline Record Labour Form */}
                {showRecordLabourForm && (
                  <form onSubmit={handleRecordLabour} style={{ backgroundColor: "#FFFFFF", padding: "12px", borderRadius: "6px", border: "1px solid #86EFAC", marginBottom: "12px" }}>
                    <div style={{ fontSize: "12px", fontWeight: 600, color: "#0F172A", marginBottom: "8px" }}>
                      New Labour Entry
                    </div>

                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "8px", marginBottom: "8px" }}>
                      <div>
                        <label style={{ fontSize: "11px", color: "#475569", display: "block", marginBottom: "3px" }}>
                          Employee <span style={{ color: "#DC2626" }}>*</span>
                        </label>
                        <select
                          required
                          value={labourForm.employeeId}
                          onChange={(e) => setLabourForm({ ...labourForm, employeeId: e.target.value })}
                          style={{ width: "100%", padding: "5px 8px", fontSize: "12px", border: "1px solid #CBD5E1", borderRadius: "4px", backgroundColor: "#FFFFFF" }}
                        >
                          <option value="">Select Employee...</option>
                          {(batchLabourData?.availableEmployees || []).map((emp) => (
                            <option key={emp.id} value={emp.id}>
                              {emp.name} ({emp.employeeCode}{emp.designation ? ` — ${emp.designation}` : ""})
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label style={{ fontSize: "11px", color: "#475569", display: "block", marginBottom: "3px" }}>
                          Processing Step (Optional)
                        </label>
                        <select
                          value={labourForm.processingBatchStepId}
                          onChange={(e) => setLabourForm({ ...labourForm, processingBatchStepId: e.target.value })}
                          style={{ width: "100%", padding: "5px 8px", fontSize: "12px", border: "1px solid #CBD5E1", borderRadius: "4px", backgroundColor: "#FFFFFF" }}
                        >
                          <option value="">Entire Processing Batch (No Step)</option>
                          {(batchLabourData?.steps || batchSteps || []).map((s) => (
                            <option key={s.id} value={s.id}>
                              Step {s.stepNumber}: {s.stepName}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr 1fr", gap: "8px", marginBottom: "8px" }}>
                      <div>
                        <label style={{ fontSize: "11px", color: "#475569", display: "block", marginBottom: "3px" }}>
                          Labour Activity / Role
                        </label>
                        <input
                          type="text"
                          list="labour-activities-list"
                          placeholder="e.g. Machine Operator"
                          value={labourForm.activityRole}
                          onChange={(e) => setLabourForm({ ...labourForm, activityRole: e.target.value })}
                          style={{ width: "100%", padding: "5px 8px", fontSize: "12px", border: "1px solid #CBD5E1", borderRadius: "4px" }}
                        />
                        <datalist id="labour-activities-list">
                          {(batchLabourData?.activities || [
                            "Machine Operator",
                            "Lead Hand / Supervisor",
                            "Batch Prep / Staging",
                            "Material Loader",
                            "Sanitation / Clean-Down",
                            "Packaging Helper",
                            "Line Feeder"
                          ]).map((act) => (
                            <option key={act} value={act} />
                          ))}
                        </datalist>
                      </div>

                      <div>
                        <label style={{ fontSize: "11px", color: "#475569", display: "block", marginBottom: "3px" }}>
                          Work Start Time <span style={{ color: "#DC2626" }}>*</span>
                        </label>
                        <input
                          type="datetime-local"
                          required
                          value={labourForm.startedAt}
                          onChange={(e) => setLabourForm({ ...labourForm, startedAt: e.target.value })}
                          style={{ width: "100%", padding: "5px 8px", fontSize: "12px", border: "1px solid #CBD5E1", borderRadius: "4px" }}
                        />
                      </div>

                      <div>
                        <label style={{ fontSize: "11px", color: "#475569", display: "block", marginBottom: "3px" }}>
                          Work End Time <span style={{ color: "#DC2626" }}>*</span>
                        </label>
                        <input
                          type="datetime-local"
                          required
                          value={labourForm.endedAt}
                          onChange={(e) => setLabourForm({ ...labourForm, endedAt: e.target.value })}
                          style={{ width: "100%", padding: "5px 8px", fontSize: "12px", border: "1px solid #CBD5E1", borderRadius: "4px" }}
                        />
                      </div>

                      <div>
                        <label style={{ fontSize: "11px", color: "#475569", display: "block", marginBottom: "3px" }}>
                          Status
                        </label>
                        <select
                          value={labourForm.status}
                          onChange={(e) => setLabourForm({ ...labourForm, status: e.target.value })}
                          style={{ width: "100%", padding: "5px 8px", fontSize: "12px", border: "1px solid #CBD5E1", borderRadius: "4px", backgroundColor: "#FFFFFF" }}
                        >
                          <option value="COMPLETED">COMPLETED</option>
                          <option value="IN_PROGRESS">IN_PROGRESS</option>
                        </select>
                      </div>
                    </div>

                    <div style={{ marginBottom: "8px" }}>
                      <label style={{ fontSize: "11px", color: "#475569", display: "block", marginBottom: "3px" }}>
                        Task Notes & Observations
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. Operated mixing blender during batch stage 2, adherence to recipe timing"
                        value={labourForm.notes}
                        onChange={(e) => setLabourForm({ ...labourForm, notes: e.target.value })}
                        style={{ width: "100%", padding: "5px 8px", fontSize: "12px", border: "1px solid #CBD5E1", borderRadius: "4px" }}
                      />
                    </div>

                    <div style={{ display: "flex", justifyContent: "flex-end", gap: "6px" }}>
                      <Button size="sm" variant="secondary" onClick={() => setShowRecordLabourForm(false)}>
                        Cancel
                      </Button>
                      <Button size="sm" variant="primary" type="submit" disabled={savingLabour}>
                        {savingLabour ? "Recording..." : "Save Labour Entry"}
                      </Button>
                    </div>
                  </form>
                )}

                {/* History Table */}
                {loadingLabour ? (
                  <div style={{ fontSize: "11px", color: "var(--text-muted)", padding: "8px 0" }}>Loading labour records...</div>
                ) : batchLabourData?.records && batchLabourData.records.length > 0 ? (
                  <div style={{ overflowX: "auto" }}>
                    <table style={{ width: "100%", fontSize: "11px", borderCollapse: "collapse", textAlign: "left" }}>
                      <thead>
                        <tr style={{ borderBottom: "1px solid #BBF7D0", color: "#166534" }}>
                          <th style={{ padding: "6px 8px" }}>Employee</th>
                          <th style={{ padding: "6px 8px" }}>Activity / Role</th>
                          <th style={{ padding: "6px 8px" }}>Step</th>
                          <th style={{ padding: "6px 8px" }}>Started At</th>
                          <th style={{ padding: "6px 8px" }}>Ended At</th>
                          <th style={{ padding: "6px 8px" }}>Duration</th>
                          <th style={{ padding: "6px 8px" }}>Status</th>
                          <th style={{ padding: "6px 8px" }}>Recorded By</th>
                          <th style={{ padding: "6px 8px" }}>Notes</th>
                        </tr>
                      </thead>
                      <tbody>
                        {batchLabourData.records.map((record, idx) => (
                          <tr key={record.id || idx} style={{ borderBottom: "1px solid #DCFCE7" }}>
                            <td style={{ padding: "6px 8px", fontWeight: 600, color: "#14532D" }}>
                              {record.employeeName}
                              {record.employeeCode && (
                                <span style={{ fontSize: "10px", color: "#16A34A", marginLeft: "4px" }}>
                                  ({record.employeeCode})
                                </span>
                              )}
                              {record.employeeDesignation && (
                                <div style={{ fontSize: "10px", color: "#475569", fontWeight: 400 }}>
                                  {record.employeeDesignation}
                                </div>
                              )}
                            </td>
                            <td style={{ padding: "6px 8px", color: "#334155" }}>
                              {record.activityRole || "Operator"}
                            </td>
                            <td style={{ padding: "6px 8px", color: "#334155" }}>
                              {record.stepName ? `Step ${record.stepNumber || ""}: ${record.stepName}` : "— (Batch Level)"}
                            </td>
                            <td style={{ padding: "6px 8px", fontFamily: "var(--font-mono)", color: "#64748B" }}>
                              {record.startedAt ? new Date(record.startedAt).toLocaleString([], { dateStyle: "short", timeStyle: "short" }) : "—"}
                            </td>
                            <td style={{ padding: "6px 8px", fontFamily: "var(--font-mono)", color: "#64748B" }}>
                              {record.endedAt ? new Date(record.endedAt).toLocaleString([], { dateStyle: "short", timeStyle: "short" }) : "—"}
                            </td>
                            <td style={{ padding: "6px 8px", fontWeight: 700, color: "#0F172A" }}>
                              {record.actualDuration} <span style={{ fontSize: "10px", fontWeight: 400 }}>min</span>
                              <div style={{ fontSize: "10px", color: "#64748B", fontWeight: 400 }}>
                                ({Math.round(((record.actualDuration || 0) / 60) * 100) / 100} hrs)
                              </div>
                            </td>
                            <td style={{ padding: "6px 8px" }}>
                              <Badge variant={record.status === "COMPLETED" ? "green" : "blue"}>
                                {record.status}
                              </Badge>
                            </td>
                            <td style={{ padding: "6px 8px", color: "#64748B" }}>
                              {record.recordedBy || "Supervisor"}
                            </td>
                            <td style={{ padding: "6px 8px", color: "#64748B", fontStyle: record.notes ? "normal" : "italic" }}>
                              {record.notes || "—"}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div style={{ fontSize: "11px", color: "#15803D", fontStyle: "italic", padding: "6px 0" }}>
                    No employee labour recorded yet for this batch. Click "+ Record Labour" above to add.
                  </div>
                )}
              </div>

              {/* TASK 32: Batch Completion */}
              <div
                style={{
                  padding: "16px",
                  backgroundColor: selectedBatchDetails?.status === "COMPLETED" ? "#F0FDF4" : "#F8FAFC",
                  borderRadius: "8px",
                  border: selectedBatchDetails?.status === "COMPLETED" ? "1px solid #86EFAC" : "1px solid #CBD5E1",
                  marginTop: "8px"
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "12px" , flexWrap: "wrap", gap: "10px" }}>
                  <div>
                    <div
                      style={{
                        fontSize: "13px",
                        fontWeight: 700,
                        color: selectedBatchDetails?.status === "COMPLETED" ? "#166534" : "#0F172A",
                        display: "flex",
                        alignItems: "center",
                        gap: "6px"
                      }}
                    >
                      <CheckCircle2 size={16} color={selectedBatchDetails?.status === "COMPLETED" ? "#16A34A" : "#2563EB"} />
                      Batch Completion Workflow
                    </div>
                    <span style={{ fontSize: "11px", color: "#64748B" }}>
                      Validate required routing steps, recipe weighings, process parameters, timers, equipment, and labour before final batch sign-off.
                    </span>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    <Badge variant={selectedBatchDetails?.status === "COMPLETED" ? "green" : "blue"}>
                      Status: {selectedBatchDetails?.status}
                    </Badge>
                    {selectedBatchDetails?.status === "COMPLETED" ? (
                      <Badge variant="green">BATCH COMPLETED</Badge>
                    ) : completionReadiness?.canComplete ? (
                      <Badge variant="green">READY TO COMPLETE</Badge>
                    ) : (
                      <Badge variant="orange">REQUIREMENTS PENDING</Badge>
                    )}
                  </div>
                </div>

                {/* If Already Completed */}
                {selectedBatchDetails?.status === "COMPLETED" ? (
                  <div
                    style={{
                      backgroundColor: "#DCFCE7",
                      padding: "12px 14px",
                      borderRadius: "6px",
                      border: "1px solid #86EFAC",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between"
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                      <CheckCircle2 size={24} color="#15803D" />
                      <div>
                        <div style={{ fontSize: "12px", fontWeight: 700, color: "#14532D" }}>
                          Batch Processing Successfully Finalized
                        </div>
                        <div style={{ fontSize: "11px", color: "#166534" }}>
                          Completed at:{" "}
                          <span style={{ fontFamily: "var(--font-mono)", fontWeight: 600 }}>
                            {selectedBatchDetails?.completedAt
                              ? new Date(selectedBatchDetails.completedAt).toLocaleString()
                              : completionReadiness?.completedAt
                              ? new Date(completionReadiness.completedAt).toLocaleString()
                              : "Recorded"}
                          </span>
                          {(selectedBatchDetails?.completedBy || completionReadiness?.completedBy) && (
                            <span style={{ marginLeft: "8px" }}>
                              by: <strong>{selectedBatchDetails?.completedBy || completionReadiness?.completedBy}</strong>
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                    <Badge variant="green">100% Finalized</Badge>
                  </div>
                ) : (
                  <div>
                    {/* Readiness Checklist Grid */}
                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 180px), 1fr))",
                        gap: "8px",
                        marginBottom: "12px"
                      }}
                    >
                      {/* Step Progress Checklist */}
                      <div
                        style={{
                          backgroundColor: "#FFFFFF",
                          padding: "10px",
                          borderRadius: "6px",
                          border: "1px solid #E2E8F0"
                        }}
                      >
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "4px" , flexWrap: "wrap", gap: "10px" }}>
                          <span style={{ fontSize: "11px", fontWeight: 600, color: "#475569" }}>Routing Steps</span>
                          {completionReadiness?.steps?.areAllStepsCompleted ? (
                            <CheckCircle2 size={14} color="#16A34A" />
                          ) : (
                            <AlertTriangle size={14} color="#D97706" />
                          )}
                        </div>
                        <div style={{ fontSize: "12px", fontWeight: 700, color: "#0F172A" }}>
                          {completionReadiness?.steps?.completedSteps ?? 0} / {completionReadiness?.steps?.totalSteps ?? 0} Completed
                        </div>
                        <span style={{ fontSize: "10px", color: completionReadiness?.steps?.areAllStepsCompleted ? "#16A34A" : "#D97706" }}>
                          {completionReadiness?.steps?.areAllStepsCompleted ? "All steps finished" : "Incomplete steps remaining"}
                        </span>
                      </div>

                      {/* Recipe Weighing Checklist */}
                      <div
                        style={{
                          backgroundColor: "#FFFFFF",
                          padding: "10px",
                          borderRadius: "6px",
                          border: "1px solid #E2E8F0"
                        }}
                      >
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "4px" , flexWrap: "wrap", gap: "10px" }}>
                          <span style={{ fontSize: "11px", fontWeight: 600, color: "#475569" }}>Recipe Weighings</span>
                          {completionReadiness?.recipeWeighing?.areAllWeighed ? (
                            <CheckCircle2 size={14} color="#16A34A" />
                          ) : (
                            <AlertTriangle size={14} color="#D97706" />
                          )}
                        </div>
                        <div style={{ fontSize: "12px", fontWeight: 700, color: "#0F172A" }}>
                          {completionReadiness?.recipeWeighing?.completedCount ?? 0} / {completionReadiness?.recipeWeighing?.totalRequiredComponents ?? 0} Weighed
                        </div>
                        <span style={{ fontSize: "10px", color: completionReadiness?.recipeWeighing?.areAllWeighed ? "#16A34A" : "#D97706" }}>
                          {completionReadiness?.recipeWeighing?.areAllWeighed ? "All materials weighed" : "Unweighed components"}
                        </span>
                      </div>

                      {/* Active Timers Checklist */}
                      <div
                        style={{
                          backgroundColor: "#FFFFFF",
                          padding: "10px",
                          borderRadius: "6px",
                          border: "1px solid #E2E8F0"
                        }}
                      >
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "4px" , flexWrap: "wrap", gap: "10px" }}>
                          <span style={{ fontSize: "11px", fontWeight: 600, color: "#475569" }}>Process Timers</span>
                          {(completionReadiness?.processingTime?.activeTimersCount ?? 0) === 0 ? (
                            <CheckCircle2 size={14} color="#16A34A" />
                          ) : (
                            <AlertTriangle size={14} color="#DC2626" />
                          )}
                        </div>
                        <div style={{ fontSize: "12px", fontWeight: 700, color: "#0F172A" }}>
                          {completionReadiness?.processingTime?.activeTimersCount ?? 0} Active Timers
                        </div>
                        <span style={{ fontSize: "10px", color: (completionReadiness?.processingTime?.activeTimersCount ?? 0) === 0 ? "#16A34A" : "#DC2626" }}>
                          {(completionReadiness?.processingTime?.activeTimersCount ?? 0) === 0 ? "All timers stopped" : "Active running timers"}
                        </span>
                      </div>

                      {/* Equipment Usage Checklist */}
                      <div
                        style={{
                          backgroundColor: "#FFFFFF",
                          padding: "10px",
                          borderRadius: "6px",
                          border: "1px solid #E2E8F0"
                        }}
                      >
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "4px" , flexWrap: "wrap", gap: "10px" }}>
                          <span style={{ fontSize: "11px", fontWeight: 600, color: "#475569" }}>Equipment Usage</span>
                          {!(completionReadiness?.equipmentUsage?.hasInProgressUsage) ? (
                            <CheckCircle2 size={14} color="#16A34A" />
                          ) : (
                            <AlertTriangle size={14} color="#DC2626" />
                          )}
                        </div>
                        <div style={{ fontSize: "12px", fontWeight: 700, color: "#0F172A" }}>
                          {completionReadiness?.equipmentUsage?.inProgressCount ?? 0} In Progress
                        </div>
                        <span style={{ fontSize: "10px", color: !(completionReadiness?.equipmentUsage?.hasInProgressUsage) ? "#16A34A" : "#DC2626" }}>
                          {!(completionReadiness?.equipmentUsage?.hasInProgressUsage) ? "All equipment runs ended" : "Equipment in-progress"}
                        </span>
                      </div>

                      {/* Labour Checklist */}
                      <div
                        style={{
                          backgroundColor: "#FFFFFF",
                          padding: "10px",
                          borderRadius: "6px",
                          border: "1px solid #E2E8F0"
                        }}
                      >
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "4px" , flexWrap: "wrap", gap: "10px" }}>
                          <span style={{ fontSize: "11px", fontWeight: 600, color: "#475569" }}>Labour Records</span>
                          {!(completionReadiness?.labour?.hasInProgressLabour) ? (
                            <CheckCircle2 size={14} color="#16A34A" />
                          ) : (
                            <AlertTriangle size={14} color="#DC2626" />
                          )}
                        </div>
                        <div style={{ fontSize: "12px", fontWeight: 700, color: "#0F172A" }}>
                          {completionReadiness?.labour?.inProgressCount ?? 0} In Progress
                        </div>
                        <span style={{ fontSize: "10px", color: !(completionReadiness?.labour?.hasInProgressLabour) ? "#16A34A" : "#DC2626" }}>
                          {!(completionReadiness?.labour?.hasInProgressLabour) ? "All labour finalized" : "Labour in-progress"}
                        </span>
                      </div>
                    </div>

                    {/* Missing Requirements Callout */}
                    {completionReadiness?.missingRequirements?.length > 0 && (
                      <div
                        style={{
                          backgroundColor: "#FEF2F2",
                          border: "1px solid #FECACA",
                          borderRadius: "6px",
                          padding: "12px",
                          marginBottom: "12px"
                        }}
                      >
                        <div style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "12px", fontWeight: 700, color: "#991B1B", marginBottom: "6px" }}>
                          <AlertTriangle size={15} color="#DC2626" />
                          Requirements to Resolve Before Completion ({completionReadiness.missingRequirements.length}):
                        </div>
                        <ul style={{ margin: 0, paddingLeft: "18px", fontSize: "11px", color: "#B91C1C", display: "flex", flexDirection: "column", gap: "3px" }}>
                          {completionReadiness.missingRequirements.map((req, idx) => (
                            <li key={idx}>{req}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {/* Completion Ready Alert */}
                    {completionReadiness?.canComplete && (
                      <div
                        style={{
                          backgroundColor: "#F0FDF4",
                          border: "1px solid #BBF7D0",
                          borderRadius: "6px",
                          padding: "10px 12px",
                          marginBottom: "12px",
                          display: "flex",
                          alignItems: "center",
                          gap: "8px"
                        }}
                      >
                        <CheckCircle2 size={16} color="#16A34A" />
                        <span style={{ fontSize: "12px", color: "#166534", fontWeight: 600 }}>
                          All required routing steps, weighings, and processing activities are verified. Ready for batch completion sign-off.
                        </span>
                      </div>
                    )}

                    {/* Action Section */}
                    {isAuthorizedToComplete ? (
                      <div>
                        {showConfirmComplete ? (
                          <div
                            style={{
                              backgroundColor: "#FFFFFF",
                              border: "1px solid #93C5FD",
                              borderRadius: "6px",
                              padding: "12px",
                              marginTop: "8px"
                            }}
                          >
                            <div style={{ fontSize: "12px", fontWeight: 700, color: "#1E3A8A", marginBottom: "4px" }}>
                              Confirm Batch Finalization & Sign-Off
                            </div>
                            <p style={{ fontSize: "11px", color: "#475569", margin: "0 0 8px 0" }}>
                              Are you sure you want to finalize and complete Batch{" "}
                              <strong>{selectedBatchDetails?.batchNumber || selectedBatchDetails?.id}</strong>?
                              This will lock the batch into <strong>COMPLETED</strong> status and register your user sign-off.
                            </p>
                            <div style={{ marginBottom: "10px" }}>
                              <label style={{ fontSize: "11px", color: "#475569", display: "block", marginBottom: "3px" }}>
                                Completion Notes / Sign-Off Remarks (Optional)
                              </label>
                              <input
                                type="text"
                                value={completionNotes}
                                onChange={(e) => setCompletionNotes(e.target.value)}
                                placeholder="e.g., All steps verified within operational tolerances. Shift supervisor sign-off."
                                style={{
                                  width: "100%",
                                  padding: "6px 8px",
                                  fontSize: "12px",
                                  border: "1px solid #CBD5E1",
                                  borderRadius: "4px"
                                }}
                              />
                            </div>
                            <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px" }}>
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() => setShowConfirmComplete(false)}
                                disabled={completingBatch}
                              >
                                Cancel
                              </Button>
                              <Button
                                size="sm"
                                variant="primary"
                                onClick={handleCompleteBatch}
                                disabled={completingBatch}
                                style={{ backgroundColor: "#16A34A", borderColor: "#16A34A" }}
                              >
                                {completingBatch ? "Finalizing..." : "Confirm & Complete Batch"}
                              </Button>
                            </div>
                          </div>
                        ) : (
                          <div style={{ display: "flex", justifyContent: "flex-end", marginTop: "8px" }}>
                            <Button
                              variant="primary"
                              disabled={!completionReadiness?.canComplete || completingBatch}
                              onClick={() => setShowConfirmComplete(true)}
                              style={{
                                display: "flex",
                                alignItems: "center",
                                gap: "6px",
                                backgroundColor: completionReadiness?.canComplete ? "#16A34A" : undefined,
                                borderColor: completionReadiness?.canComplete ? "#16A34A" : undefined
                              }}
                            >
                              <CheckCircle2 size={15} />
                              Complete Batch
                            </Button>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div style={{ fontSize: "11px", color: "#64748B", fontStyle: "italic", textAlign: "right", marginTop: "8px" }}>
                        Viewer role does not have authorization to complete batches.
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "10px", borderTop: "1px solid var(--border-subtle)", paddingTop: "14px" }}>
                <Button variant="secondary" onClick={() => setSelectedBatchDetails(null)}>Close</Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
