import React from "react";
import { BrowserRouter, Routes, Route, Navigate, Outlet, useLocation } from "react-router-dom";
import { AppProvider } from "./context/AppContext";
import { RoleProvider, useRole } from "./context/RoleContext";
import { CMMSProvider } from "./context/CMMSContext";
import { ProductionProvider } from "./context/ProductionContext";
import { QualityProvider } from "./context/QualityContext";
import { InventoryProvider } from "./context/InventoryContext";
import { ExceptionProvider } from "./context/ExceptionContext";
import { AdminProvider } from "./context/AdminContext";
import { MasterDataProvider } from "./context/MasterDataContext";
import { PlanningProvider } from "./context/PlanningContext";
import { CIProvider } from "./context/CIContext";
import { MasterAdminProvider } from "./context/MasterAdminContext";

import { AppLayout } from "./components/layout/AppLayout";
import { Login } from "./pages/auth/Login";
import { LandingPage } from "./pages/landing/LandingPage";
import { PlaceholderPage } from "./pages/PlaceholderPage";
import { AdminSupportPage } from "./pages/admin/support/AdminSupportPage";
import { AlertOctagon } from "lucide-react";

// ==========================================
// SYSTEM ADMINISTRATOR PAGES (12 MENUS)
// ==========================================
// 1. Dashboard
import { AdminDashboard } from "./pages/admin/AdminDashboard";

// ==========================================
// MASTER ADMIN PORTAL PAGES
// ==========================================
import { MasterDashboard } from "./pages/admin/MasterDashboard";
import { CompaniesList } from "./pages/admin/companies/CompaniesList";
import { CompanyDetails } from "./pages/admin/companies/CompanyDetails";
import { MasterUsers } from "./pages/admin/users/MasterUsers";
import { CompanyAdmins } from "./pages/admin/users/CompanyAdmins";
import { ManageSubscriptions } from "./pages/admin/subscriptions/ManageSubscriptions";

import { MasterActivity } from "./pages/admin/activity/MasterActivity";
import { MasterAuditLogs } from "./pages/admin/audit/MasterAuditLogs";
import { PlatformSettings } from "./pages/admin/settings/PlatformSettings";
import { PlansPricing } from "./pages/admin/subscriptions/PlansPricing";
import { PaymentsPage } from "./pages/admin/subscriptions/PaymentsPage";
import { PlatformAnalytics } from "./pages/admin/analytics/PlatformAnalytics";
import { SupportTickets } from "./pages/admin/support/SupportTickets";

// 2. User Management
import { UsersPage } from "./pages/admin/users/UsersPage";
import { UserInvitationsPage } from "./pages/admin/users/UserInvitationsPage";
import { UserStatusPage } from "./pages/admin/users/UserStatusPage";
import { UserActivityPage } from "./pages/admin/users/UserActivityPage";

// 3. Roles & Permissions
import { RolesPage } from "./pages/admin/roles/RolesPage";
import { PermissionsMatrixPage } from "./pages/admin/roles/PermissionsMatrixPage";
import { RoleMappingPage } from "./pages/admin/roles/RoleMappingPage";
import { ApprovalPermissionsPage } from "./pages/admin/roles/ApprovalPermissionsPage";

// 4. Organization
import { CompaniesPage } from "./pages/admin/organization/CompaniesPage";
import { PlantsPage } from "./pages/admin/organization/PlantsPage";
import { DepartmentsPage } from "./pages/admin/organization/DepartmentsPage";
import { LinesPage } from "./pages/admin/organization/LinesPage";
import { OrgWorkCentersPage } from "./pages/admin/organization/OrgWorkCentersPage";
import { ShiftsPage } from "./pages/admin/organization/ShiftsPage";

// 5. Master Data
import { ItemMasterPage } from "./pages/admin/masterdata/ItemMasterPage";
import { ProductFamiliesPage } from "./pages/admin/masterdata/ProductFamiliesPage";
import { UOMPage } from "./pages/admin/masterdata/UOMPage";
import { PackagingMasterPage } from "./pages/admin/masterdata/PackagingMasterPage";
import { BOMRecipesPage } from "./pages/admin/masterdata/BOMRecipesPage";
import { RoutingsPage } from "./pages/admin/masterdata/RoutingsPage";
import { OperationsPage } from "./pages/admin/masterdata/OperationsPage";
import { WorkCentersMasterPage } from "./pages/admin/masterdata/WorkCentersMasterPage";
import { LineTargetsPage } from "./pages/admin/masterdata/LineTargetsPage";
import { ChangeoverMatrixPage } from "./pages/admin/masterdata/ChangeoverMatrixPage";
import { SanitationAllergensPage } from "./pages/admin/masterdata/SanitationAllergensPage";
import { LabourStandardsPage } from "./pages/admin/masterdata/LabourStandardsPage";
import { SkillsMasterPage } from "./pages/admin/masterdata/SkillsMasterPage";
import { QualitySpecsPage } from "./pages/admin/masterdata/QualitySpecsPage";
import { CCPLimitsPage } from "./pages/admin/masterdata/CCPLimitsPage";
import { MachineCapabilityPage } from "./pages/admin/masterdata/MachineCapabilityPage";
import { StorageResourcesPage } from "./pages/admin/masterdata/StorageResourcesPage";
import { StorageTypesPage } from "./pages/admin/masterdata/StorageTypesPage";

// 6. Integrations
import { ERPIntegrationPage } from "./pages/admin/integrations/ERPIntegrationPage";
import { IoTIntegrationPage } from "./pages/admin/integrations/IoTIntegrationPage";
import { BarcodeIntegrationPage } from "./pages/admin/integrations/BarcodeIntegrationPage";
import { APIsIntegrationPage } from "./pages/admin/integrations/APIsIntegrationPage";

// 7. Data Health
import { MissingDataPage } from "./pages/admin/datahealth/MissingDataPage";
import { DuplicatesPage } from "./pages/admin/datahealth/DuplicatesPage";
import { InvalidReferencesPage } from "./pages/admin/datahealth/InvalidReferencesPage";
import { BrokenRelationshipsPage } from "./pages/admin/datahealth/BrokenRelationshipsPage";
import { StaleRecordsPage } from "./pages/admin/datahealth/StaleRecordsPage";
import { DataRemediationPage } from "./pages/admin/datahealth/DataRemediationPage";

// 8. Security
import { SecurityPage } from "./pages/admin/security/SecurityPage";

// 9. Configuration
import { ConfigurationPage } from "./pages/admin/config/ConfigurationPage";

// 10. Audit Logs
import { AuditLogsPage } from "./pages/admin/audit/AuditLogsPage";

// 11. Migration

// 12. System Reports
import { SystemReportsPage } from "./pages/admin/reports/SystemReportsPage";

// ==========================================
// OPERATOR PAGES
// ==========================================
import { OperatorDashboard } from "./pages/operator/OperatorDashboard";
import { MyJobs } from "./pages/operator/MyJobs";
import { WorkInstructions } from "./pages/operator/WorkInstructions";
import { ProductionEntry } from "./pages/operator/ProductionEntry";
import { DowntimeLoss } from "./pages/operator/DowntimeLoss";
import { QualityChecks } from "./pages/operator/QualityChecks";
import { MaterialRequest } from "./pages/operator/MaterialRequest";
import { BarcodeScan } from "./pages/operator/BarcodeScan";
import { ReportIssue } from "./pages/operator/ReportIssue";
import { ShiftHandoff } from "./pages/operator/ShiftHandoff";
import { Notifications as OperatorNotifications } from "./pages/operator/Notifications";
import { Profile as OperatorProfile } from "./pages/operator/Profile";

// ==========================================
// LINE LEAD PAGES
// ==========================================
import { LineLeadDashboard } from "./pages/linelead/LineLeadDashboard";
import { HBManagement as LineLeadHBManagement } from "./pages/linelead/HBManagement";
import { ProductionOrders as LineLeadProductionOrders } from "./pages/linelead/ProductionOrders";
import { LineSchedule as LineLeadLineSchedule } from "./pages/linelead/LineSchedule";
import { DowntimeLoss as LineLeadDowntimeLoss } from "./pages/linelead/DowntimeLoss";
import { Changeover as LineLeadChangeover } from "./pages/linelead/Changeover";
import { Staffing as LineLeadStaffing } from "./pages/linelead/Staffing";
import { ProductionPerformance as LineLeadProductionPerformance } from "./pages/linelead/ProductionPerformance";
import { RecoveryManagement as LineLeadRecoveryManagement } from "./pages/linelead/RecoveryManagement";
import { Escalations as LineLeadEscalations } from "./pages/linelead/Escalations";
import { ShiftHandoff as LineLeadShiftHandoff } from "./pages/linelead/ShiftHandoff";
import { Notifications as LineLeadNotifications } from "./pages/linelead/Notifications";
import { Profile as LineLeadProfile } from "./pages/linelead/Profile";

// ==========================================
// SUPERVISOR PAGES
// ==========================================
import { SupervisorDashboard } from "./pages/supervisor/SupervisorDashboard";
import { DeptSchedule as SupervisorDeptSchedule } from "./pages/supervisor/DeptSchedule";
import { HBManagement as SupervisorHBManagement } from "./pages/supervisor/HBManagement";
import { ProductionPerformance as SupervisorProductionPerformance } from "./pages/supervisor/ProductionPerformance";
import { Workforce as SupervisorWorkforce } from "./pages/supervisor/Workforce";
import { Staffing as SupervisorStaffing } from "./pages/supervisor/Staffing";
import { LabourTime as SupervisorLabourTime } from "./pages/supervisor/LabourTime";
import { SkillsTraining as SupervisorSkillsTraining } from "./pages/supervisor/SkillsTraining";
import { Training as SupervisorTraining } from "./pages/supervisor/Training";
import { Holds as SupervisorHolds } from "./pages/supervisor/Holds";
import { QualityEvents as SupervisorQualityEvents } from "./pages/supervisor/QualityEvents";
import { Recovery as SupervisorRecovery } from "./pages/supervisor/Recovery";
import { ShiftHandoff as SupervisorShiftHandoff } from "./pages/supervisor/ShiftHandoff";
import { Approvals as SupervisorApprovals } from "./pages/supervisor/Approvals";
import { Exceptions as SupervisorExceptions } from "./pages/supervisor/Exceptions";
import { Notifications as SupervisorNotifications } from "./pages/supervisor/Notifications";
import { Profile as SupervisorProfile } from "./pages/supervisor/Profile";

// ==========================================
// PLANNER PAGES
// ==========================================
import { PlannerDashboard } from "./pages/planner/PlannerDashboard";
import { CustomerOrders as PlannerCustomerOrders } from "./pages/planner/demand/CustomerOrders";
import { OrderStatus as PlannerOrderStatus } from "./pages/planner/demand/OrderStatus";
import { ShipmentsDemand as PlannerShipmentsDemand } from "./pages/planner/demand/ShipmentsDemand";
import { DemandHistory as PlannerDemandHistory } from "./pages/planner/forecast/DemandHistory";
import { ForecastRun as PlannerForecastRun } from "./pages/planner/forecast/ForecastRun";
import { ForecastOverrides as PlannerForecastOverrides } from "./pages/planner/forecast/ForecastOverrides";
import { PromotionsUplift as PlannerPromotionsUplift } from "./pages/planner/forecast/PromotionsUplift";
import { NetRequirements as PlannerNetRequirements } from "./pages/planner/mrp/NetRequirements";
import { MaterialShortages as PlannerMaterialShortages } from "./pages/planner/mrp/MaterialShortages";
import { SafetyStock as PlannerSafetyStock } from "./pages/planner/mrp/SafetyStock";
import { SupplyDemand as PlannerSupplyDemand } from "./pages/planner/mrp/SupplyDemand";
import { ServiceRisk as PlannerServiceRisk } from "./pages/planner/mrp/ServiceRisk";
import { CapacityPlanning as PlannerCapacityPlanning } from "./pages/planner/aps/CapacityPlanning";
import { APSScheduler as PlannerAPSScheduler } from "./pages/planner/aps/APSScheduler";
import { WorkCenterCapacity as PlannerWorkCenterCapacity } from "./pages/planner/aps/WorkCenterCapacity";
import { Changeovers as PlannerChangeovers } from "./pages/planner/aps/Changeovers";
import { ScheduleVersions as PlannerScheduleVersions } from "./pages/planner/aps/ScheduleVersions";
import { ScheduleValidation as PlannerScheduleValidation } from "./pages/planner/aps/ScheduleValidation";
import { PublishSchedule as PlannerPublishSchedule } from "./pages/planner/aps/PublishSchedule";
import { ProductionOrders as PlannerProductionOrders } from "./pages/planner/ProductionOrders";
import { MaterialReservation as PlannerMaterialReservation } from "./pages/planner/MaterialReservation";
import { PlanningReports as PlannerPlanningReports } from "./pages/planner/PlanningReports";
import { AIPlanningAssistant as PlannerAIPlanningAssistant } from "./pages/planner/AIPlanningAssistant";
import { Notifications as PlannerNotifications } from "./pages/planner/Notifications";
import { Profile as PlannerProfile } from "./pages/planner/Profile";

// ==========================================
// WAREHOUSE PAGES
// ==========================================
import { WarehouseDashboard } from "./pages/warehouse/WarehouseDashboard";
import { PurchasingSupplierHub } from "./pages/purchasing/PurchasingSupplierHub";
import { WMSOperationsPage } from "./pages/warehouse/WMSOperationsPage";
import { IncomingDeliveries as WarehouseIncomingDeliveries } from "./pages/warehouse/receiving/IncomingDeliveries";
import { ReceiveMaterial as WarehouseReceiveMaterial } from "./pages/warehouse/receiving/ReceiveMaterial";
import { BarcodeScan as WarehouseBarcodeScan } from "./pages/warehouse/receiving/BarcodeScan";
import { RawMaterials as WarehouseRawMaterials } from "./pages/warehouse/inventory/RawMaterials";
import { PackagingMaterials as WarehousePackagingMaterials } from "./pages/warehouse/inventory/PackagingMaterials";
import { FinishedGoods as WarehouseFinishedGoods } from "./pages/warehouse/inventory/FinishedGoods";
import { Lots as WarehouseLots } from "./pages/warehouse/inventory/Lots";
import { InventoryStatus as WarehouseInventoryStatus } from "./pages/warehouse/inventory/InventoryStatus";
import { WarehousesList as WarehouseList } from "./pages/warehouse/locations/WarehousesList";
import { BinsRacks as WarehouseBinsRacks } from "./pages/warehouse/locations/BinsRacks";
import { Staging as WarehouseStaging } from "./pages/warehouse/locations/Staging";
import { MaterialMovements as WarehouseMaterialMovements } from "./pages/warehouse/ops/MaterialMovements";
import { Transfers as WarehouseTransfers } from "./pages/warehouse/ops/Transfers";
import { CycleCounts as WarehouseCycleCounts } from "./pages/warehouse/ops/CycleCounts";
import { Adjustments as WarehouseAdjustments } from "./pages/warehouse/ops/Adjustments";
import { PickLists as WarehousePickLists } from "./pages/warehouse/picking/PickLists";
import { PickingExecution as WarehousePickingExecution } from "./pages/warehouse/picking/PickingExecution";
import { PalletsContainers as WarehousePalletsContainers } from "./pages/warehouse/PalletsContainers";
import { ShipmentOrders as WarehouseShipmentOrders } from "./pages/warehouse/shipping/ShipmentOrders";
import { Dispatch as WarehouseDispatch } from "./pages/warehouse/shipping/Dispatch";
import { Traceability as WarehouseTraceability } from "./pages/warehouse/Traceability";
import { Notifications as WarehouseNotifications } from "./pages/warehouse/Notifications";
import { Profile as WarehouseProfile } from "./pages/warehouse/Profile";

// ==========================================
// QUALITY PAGES
// ==========================================
import { QualityDashboard } from "./pages/quality/QualityDashboard";
import { PreOpChecklist as QualityPreOpChecklist } from "./pages/quality/sanitation/PreOpChecklist";
import { SanitationChecklist as QualitySanitationChecklist } from "./pages/quality/sanitation/SanitationChecklist";
import { AllergenChecks as QualityAllergenChecks } from "./pages/quality/sanitation/AllergenChecks";
import { LineReadiness as QualityLineReadiness } from "./pages/quality/sanitation/LineReadiness";
import { CleaningVerification as QualityCleaningVerification } from "./pages/quality/sanitation/CleaningVerification";
import { CCPChecks as QualityCCPChecks } from "./pages/quality/checks/CCPChecks";
import { ProcessChecks as QualityProcessChecks } from "./pages/quality/checks/ProcessChecks";
import { ProductChecks as QualityProductChecks } from "./pages/quality/checks/ProductChecks";
import { QualitySpecifications as QualitySpecifications } from "./pages/quality/checks/QualitySpecifications";
import { Deviations as QualityDeviations } from "./pages/quality/events/Deviations";
import { NonConformance as QualityNonConformance } from "./pages/quality/events/NonConformance";
import { QualityHolds as QualityHolds } from "./pages/quality/events/QualityHolds";
import { Investigations as QualityInvestigations } from "./pages/quality/events/Investigations";
import { BatchReview as QualityBatchReview } from "./pages/quality/batch/BatchReview";
import { BatchHistory as QualityBatchHistory } from "./pages/quality/batch/BatchHistory";
import { QualityRecords as QualityQualityRecords } from "./pages/quality/batch/QualityRecords";
import { ReleaseQueue as QualityReleaseQueue } from "./pages/quality/release/ReleaseQueue";
import { ReleaseReview as QualityReleaseReview } from "./pages/quality/release/ReleaseReview";
import { ApprovedReleases as QualityApprovedReleases } from "./pages/quality/release/ApprovedReleases";
import { BlockedBatches as QualityBlockedBatches } from "./pages/quality/release/BlockedBatches";
import { DispositionRelease as QualityDispositionRelease } from "./pages/quality/disposition/DispositionRelease";
import { Rework as QualityRework } from "./pages/quality/disposition/Rework";
import { Reject as QualityReject } from "./pages/quality/disposition/Reject";
import { Downgrade as QualityDowngrade } from "./pages/quality/disposition/Downgrade";
import { RCACAPA as QualityRCACAPAPage } from "./pages/quality/RCACAPA";
import { AuditTrail as QualityAuditTrail } from "./pages/quality/AuditTrail";
import { Reports as QualityReports } from "./pages/quality/Reports";
import { Notifications as QualityNotifications } from "./pages/quality/Notifications";
import { Profile as QualityProfile } from "./pages/quality/Profile";

// ==========================================
// CI / ENGINEERING PAGES
// ==========================================
import { CIDashboard } from "./pages/ci/CIDashboard";
import { Investigations as CIInvestigations } from "./pages/ci/rca/Investigations";
import { Evidence as CIEvidence } from "./pages/ci/rca/Evidence";
import { HypothesisTests as CIHypothesisTests } from "./pages/ci/rca/HypothesisTests";
import { OccurrenceCause as CIOccurrenceCause } from "./pages/ci/rca/OccurrenceCause";
import { EscapeCause as CIEscapeCause } from "./pages/ci/rca/EscapeCause";
import { CorrectiveActions as CICorrectiveActions } from "./pages/ci/capa/CorrectiveActions";
import { PreventiveActions as CIPreventiveActions } from "./pages/ci/capa/PreventiveActions";
import { OwnersDueDates as CIOwnersDueDates } from "./pages/ci/capa/OwnersDueDates";
import { EffectivenessVerification as CIEffectivenessVerification } from "./pages/ci/capa/EffectivenessVerification";
import { ProductionLoss as CIProductionLoss } from "./pages/ci/loss/ProductionLoss";
import { DowntimeLoss as CIDowntimeLoss } from "./pages/ci/loss/DowntimeLoss";
import { QualityLoss as CIQualityLoss } from "./pages/ci/loss/QualityLoss";
import { YieldLoss as CIYieldLoss } from "./pages/ci/loss/YieldLoss";
import { ScrapReworkLoss as CIScrapReworkLoss } from "./pages/ci/loss/ScrapReworkLoss";
import { CIProjects as CIProjectsList } from "./pages/ci/projects/CIProjects";
import { Savings as CISavings } from "./pages/ci/projects/Savings";
import { BenefitsVerification as CIBenefitsVerification } from "./pages/ci/projects/BenefitsVerification";
import { Standards as CIStandards } from "./pages/ci/Standards";
import { VerifiedSolutions as CIVerifiedSolutions } from "./pages/ci/VerifiedSolutions";
import { ReliabilityInsights as CIReliabilityInsights } from "./pages/ci/ReliabilityInsights";
import { Reports as CIReports } from "./pages/ci/Reports";
import { Notifications as CINotifications } from "./pages/ci/Notifications";
import { Profile as CIProfile } from "./pages/ci/Profile";

// ==========================================
// EXECUTIVE PAGES
// ==========================================
import { ExecutiveDashboard } from "./pages/executive/ExecutiveDashboard";
import { MultiPlantKPIs as ExecMultiPlantKPIs } from "./pages/executive/enterprise/MultiPlantKPIs";
import { ManufacturingCost as ExecManufacturingCost } from "./pages/executive/finance/ManufacturingCost";
import { CostVariance as ExecCostVariance } from "./pages/executive/finance/CostVariance";
import { MaterialCost as ExecMaterialCost } from "./pages/executive/finance/MaterialCost";
import { LabourCost as ExecLabourCost } from "./pages/executive/finance/LabourCost";
import { MachineCost as ExecMachineCost } from "./pages/executive/finance/MachineCost";
import { ScrapReworkCost as ExecScrapReworkCost } from "./pages/executive/finance/ScrapReworkCost";
import { CISavings as ExecCISavings } from "./pages/executive/finance/CISavings";
import { Trends as ExecTrends } from "./pages/executive/business/Trends";
import { Notifications as ExecNotifications } from "./pages/executive/Notifications";
import { Profile as ExecProfile } from "./pages/executive/Profile";

// ==========================================
// MAINTENANCE / CMMS PAGES
// ==========================================
import { MaintenanceDashboard } from "./pages/dashboards/MaintenanceDashboard";
import { AssetList } from "./pages/maintenance/AssetList";
import { AssetDetail } from "./pages/maintenance/AssetDetail";
import { Asset360 } from "./pages/maintenance/Asset360";
import { WorkOrderList } from "./pages/maintenance/WorkOrderList";
import { WorkOrderDetail } from "./pages/maintenance/WorkOrderDetail";
import { BreakdownList } from "./pages/maintenance/BreakdownList";
import { BreakdownDetail } from "./pages/maintenance/BreakdownDetail";
import { PMChecklistList } from "./pages/maintenance/PMChecklistList";
import { PMScheduleList } from "./pages/maintenance/PMScheduleList";
import { PMChecklistExecute } from "./pages/maintenance/PMChecklistExecute";
import { SparePartsInventory } from "./pages/maintenance/SparePartsInventory";
import { SparePartsBOMPage } from "./pages/spareparts/SparePartsBOMPage";
import { PartsRequestsPage } from "./pages/spareparts/PartsRequestsPage";
import { CalibrationCenter } from "./pages/maintenance/CalibrationCenter";
import { TroubleshootingWizard } from "./pages/maintenance/TroubleshootingWizard";
import { ReliabilityAnalytics } from "./pages/maintenance/ReliabilityAnalytics";
import { MachineIoTPage } from "./pages/iot/MachineIoTPage";
import { RepeatFailures } from "./pages/maintenance/RepeatFailures";
import { VerifiedSolutions as MaintenanceVerifiedSolutions } from "./pages/maintenance/VerifiedSolutions";
import { MaintenanceHistory } from "./pages/maintenance/MaintenanceHistory";
import { ReportsPage } from "./pages/reports/ReportsPage";
import { NotificationsPage } from "./pages/notifications/NotificationsPage";
import { ProfilePage } from "./pages/profile/ProfilePage";

// ==========================================
// PLANT MANAGER & COMMAND CENTER PAGES
// ==========================================
import { CommandCenter } from "./pages/dashboards/CommandCenter";
import { OEEPerformance } from "./pages/dashboards/OEEPerformance";
import { KPIAnalytics } from "./pages/dashboards/KPIAnalytics";
import { AIAnalytics } from "./pages/dashboards/AIAnalytics";
import { ExceptionControlTower } from "./pages/dashboards/ExceptionControlTower";

// Other Plant Manager sub-pages
import { HBManagementPage } from "./pages/performance/HBManagementPage";
import { KPIAnalyticsPage } from "./pages/performance/KPIAnalyticsPage";
import { OEEPage } from "./pages/performance/OEEPage";
import { ProductionPerformancePage } from "./pages/performance/ProductionPerformancePage";
// SchedulePage (sample data only) is no longer routed; the file is kept.
import { CapacityPage } from "./pages/planning/CapacityPage";
import { ConstraintsPage } from "./pages/planning/ConstraintsPage";
import { RecoveryPage } from "./pages/planning/RecoveryPage";
import { ProductionOrdersPage } from "./pages/production/ProductionOrdersPage";
import { ProductionDashboard } from "./pages/production/ProductionDashboard";
import { BatchesPage } from "./pages/production/BatchesPage";
import { DowntimeLossPage } from "./pages/production/DowntimeLossPage";
import { ShiftPerformancePage } from "./pages/production/ShiftPerformancePage";
import { QualityStatusPage } from "./pages/quality/QualityStatusPage";
import { HoldsPage } from "./pages/quality/HoldsPage";
import { QAReleasePage } from "./pages/quality/QAReleasePage";
import { QualityTrendsPage } from "./pages/quality/QualityTrendsPage";
import { AssetHealthPage } from "./pages/maintenance/AssetHealthPage";
import { WorkOrdersOverviewPage } from "./pages/maintenance/WorkOrdersOverviewPage";
import { CreateWorkOrder } from "./pages/maintenance/CreateWorkOrder";
import { BreakdownsOverviewPage } from "./pages/maintenance/BreakdownsOverviewPage";
import { StaffingPage } from "./pages/labour/StaffingPage";
import { LabourPerformancePage } from "./pages/labour/LabourPerformancePage";
import { LabourHoursPage } from "./pages/labour/LabourHoursPage";
import { WarehouseInventoryPage } from "./pages/warehouse/WarehouseInventoryPage";
import { FinishedGoodsPage } from "./pages/warehouse/FinishedGoodsPage";

function RoleProtectedRoute({ children }) {
  const { currentRole, canAccessPath } = useRole();
  const location = useLocation();

  if (!currentRole) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }
  if (currentRole.id === "admin" || currentRole.id === "master_admin") {
    return children;
  }

  if (typeof canAccessPath === "function" && !canAccessPath(location.pathname)) {
    const fallbackRoute = currentRole.id === "admin" ? "/dashboard" : (currentRole.defaultRoute || "/dashboard");
    if (location.pathname !== fallbackRoute) {
      return <Navigate to={fallbackRoute} replace />;
    }
    return (
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", minHeight: "60vh", padding: "40px", textAlign: "center", gap: "20px" }}>
        <div style={{ padding: "16px", borderRadius: "50%", backgroundColor: "rgba(239, 68, 68, 0.15)", color: "#EF4444" }}>
          <AlertOctagon size={48} />
        </div>
        <div>
          <h2 style={{ fontSize: "20px", fontWeight: 800, color: "var(--text-primary, #FFFFFF)" }}>Access Restricted</h2>
          <p style={{ fontSize: "14px", color: "var(--text-secondary)", marginTop: "8px", maxWidth: "480px", lineHeight: 1.5 }}>
            Your current role (<strong>{currentRole?.label || "Current Role"}</strong>) does not hold permission for this screen or module.
          </p>
        </div>
        <div style={{ padding: "14px 18px", borderRadius: "8px", backgroundColor: "var(--bg-card-subtle)", border: "1px solid var(--border-subtle)", fontSize: "12px", color: "var(--text-muted)", maxWidth: "440px" }}>
          To view this dashboard, please log out and sign in with an authorized account (e.g. <strong>Plant Manager</strong> or <strong>System Administrator</strong>).
        </div>
      </div>
    );
  }

  return children;
}

function AdminOnlyRoutes({ children }) {
  const { authReady, isAuthenticated, authenticatedRoleId } = useRole();
  if (!authReady) return <div role="status" aria-live="polite">Checking your session…</div>;
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  if (!["admin", "master_admin"].includes(authenticatedRoleId)) {
    return <div role="alert" aria-live="assertive">Access denied. An administrator role is required.</div>;
  }
  return children || <Outlet />;
}

function MasterAdminOnlyRoutes() {
  const { authReady, isAuthenticated, authenticatedRoleId } = useRole();
  if (!authReady) return <div role="status" aria-live="polite">Checking your session…</div>;
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  if (authenticatedRoleId !== "master_admin") {
    return <div role="alert" aria-live="assertive">Access denied. A Master Admin role is required.</div>;
  }
  return <Outlet />;
}

function SessionPending() {
  return <div role="status" aria-live="polite">Checking your session…</div>;
}

function DashboardDispatcher() {
  const { currentRole } = useRole();
  if (currentRole?.id === "admin") return <AdminDashboard />;
  if (currentRole?.id === "master_admin") return <MasterDashboard />;
  if (currentRole?.id === "warehouse") return <Navigate to="/warehouse/dashboard" replace />;
  if (currentRole?.id === "maintenance") return <Navigate to="/maintenance" replace />;
  if (currentRole?.id === "planner") return <Navigate to="/planner/dashboard" replace />;
  if (currentRole?.id === "supervisor") return <Navigate to="/supervisor/dashboard" replace />;
  if (currentRole?.id === "line_lead") return <Navigate to="/linelead/dashboard" replace />;
  if (currentRole?.id === "operator") return <Navigate to="/operator/dashboard" replace />;
  if (currentRole?.id === "quality") return <Navigate to="/quality/dashboard" replace />;
  if (currentRole?.id === "ci_engineer") return <Navigate to="/ci/dashboard" replace />;
  if (currentRole?.id === "plant_manager") return <Navigate to="/command-center" replace />;
  if (currentRole?.id === "executive") return <Navigate to="/executive/dashboard" replace />;
  return <Navigate to={currentRole?.defaultRoute || "/admin/console"} replace />;
}

export function AppContent() {
  const { currentRole, isAuthenticated, authReady } = useRole();

  return (
    <BrowserRouter>
      <Routes>
        {/* Public Landing Page and Section Routes */}
        <Route path="/" element={<LandingPage />} />
        <Route path="/landing" element={<LandingPage />} />
        <Route path="/home" element={<LandingPage />} />
        <Route path="/features" element={<LandingPage />} />
        <Route path="/why-us" element={<LandingPage />} />
        <Route path="/pricing" element={<LandingPage />} />
        <Route path="/contact" element={<LandingPage />} />

        {/* Authentication Route */}
        <Route path="/login" element={<Login />} />

        <Route element={!authReady ? <SessionPending /> : isAuthenticated ? <AppLayout /> : <Navigate to="/login" replace />}>
          {/* Default Route alias redirects to current role default or /dashboard */}
          <Route path="/app" element={<Navigate to={currentRole?.defaultRoute || "/dashboard"} replace />} />

          {/* ========================================================= */}
          {/* MASTER ADMIN ROUTES                                       */}
          {/* ========================================================= */}
          <Route element={<MasterAdminOnlyRoutes />}>
          <Route path="/master/dashboard" element={<MasterDashboard />} />
          <Route path="/master/companies" element={<CompaniesList />} />
          <Route path="/master/companies/add" element={<Navigate to="/master/companies" replace />} />
          <Route path="/master/company-admins" element={<CompanyAdmins />} />
          <Route path="/master/plans-pricing" element={<PlansPricing />} />
          <Route path="/master/subscriptions" element={<ManageSubscriptions />} />
          <Route path="/master/payments" element={<PaymentsPage />} />

          <Route path="/master/platform-users" element={<MasterUsers />} />
          <Route path="/master/analytics" element={<PlatformAnalytics />} />
          <Route path="/master/audit-logs" element={<MasterAuditLogs />} />
          <Route path="/master/support-tickets" element={<SupportTickets />} />
          <Route path="/master/settings" element={<PlatformSettings />} />
          </Route>

          {/* ========================================================= */}
          {/* 1. SYSTEM ADMINISTRATOR ROUTES                            */}
          {/* ========================================================= */}
          <Route path="/dashboard" element={<DashboardDispatcher />} />
          <Route element={<AdminOnlyRoutes />}>
          <Route path="/admin" element={<AdminDashboard />} />
          <Route path="/admin/console" element={<AdminDashboard />} />
          <Route path="/admin/dashboard" element={<AdminDashboard />} />
          <Route path="/support" element={<AdminSupportPage />} />
          <Route path="/admin/support" element={<AdminSupportPage />} />

          {/* 2. User Management */}
          <Route path="/users" element={<UsersPage />} />
          <Route path="/admin/users" element={<UsersPage />} />
          <Route path="/users/invitations" element={<UserInvitationsPage />} />
          <Route path="/users/status" element={<UserStatusPage />} />
          <Route path="/users/activity" element={<UserActivityPage />} />

          {/* 3. Roles & Permissions */}
          <Route path="/roles" element={<RolesPage />} />
          <Route path="/admin/roles" element={<RolesPage />} />
          <Route path="/roles/permissions" element={<PermissionsMatrixPage />} />
          <Route path="/roles/mapping" element={<RoleMappingPage />} />
          <Route path="/roles/approval-permissions" element={<ApprovalPermissionsPage />} />
          <Route path="/admin/config" element={<ConfigurationPage />} />
          <Route path="/admin/devices" element={<IoTIntegrationPage />} />

          {/* Organization */}
          <Route path="/organization" element={<Navigate to="/organization/companies" replace />} />
          <Route path="/organization/companies" element={<CompaniesPage />} />
          <Route path="/organization/plants" element={<PlantsPage />} />
          <Route path="/organization/departments" element={<DepartmentsPage />} />
          <Route path="/organization/lines" element={<LinesPage />} />
          <Route path="/organization/work-centers" element={<OrgWorkCentersPage />} />
          <Route path="/organization/shifts" element={<ShiftsPage />} />
          <Route path="/master-data/shifts" element={<ShiftsPage />} />

          {/* Master Data Suite */}
          <Route path="/master-data" element={<Navigate to="/master-data/items" replace />} />
          <Route path="/master-data/items" element={<ItemMasterPage />} />
          <Route path="/master-data/product-families" element={<ProductFamiliesPage />} />
          <Route path="/master-data/uom" element={<UOMPage />} />
          <Route path="/master-data/packaging" element={<PackagingMasterPage />} />
          <Route path="/master-data/bom" element={<BOMRecipesPage />} />
          <Route path="/master-data/routings" element={<RoutingsPage />} />
          <Route path="/master-data/operations" element={<OperationsPage />} />
          <Route path="/master-data/work-centers" element={<WorkCentersMasterPage />} />
          <Route path="/master-data/line-targets" element={<LineTargetsPage />} />
          <Route path="/master-data/changeover-matrix" element={<ChangeoverMatrixPage />} />
          <Route path="/master-data/sanitation-allergens" element={<SanitationAllergensPage />} />
          <Route path="/master-data/labour-standards" element={<LabourStandardsPage />} />
          <Route path="/master-data/skills" element={<SkillsMasterPage />} />
          <Route path="/master-data/quality-specs" element={<QualitySpecsPage />} />
          <Route path="/master-data/ccp-limits" element={<CCPLimitsPage />} />
          <Route path="/master-data/machine-capability" element={<MachineCapabilityPage />} />
          <Route path="/master-data/storage-resources" element={<StorageResourcesPage />} />
          <Route path="/master-data/storage-types" element={<StorageTypesPage />} />

          {/* Integrations */}
          <Route path="/integrations" element={<Navigate to="/integrations/erp" replace />} />
          <Route path="/integrations/erp" element={<ERPIntegrationPage />} />
          <Route path="/integrations/iot" element={<IoTIntegrationPage />} />
          <Route path="/integrations/barcode" element={<BarcodeIntegrationPage />} />
          <Route path="/integrations/apis" element={<APIsIntegrationPage />} />

          {/* Data Health */}
          <Route path="/data-health" element={<Navigate to="/data-health/missing-data" replace />} />
          <Route path="/data-health/missing-data" element={<MissingDataPage />} />
          <Route path="/data-health/duplicates" element={<DuplicatesPage />} />
          <Route path="/data-health/invalid-references" element={<InvalidReferencesPage />} />
          <Route path="/data-health/broken-relationships" element={<BrokenRelationshipsPage />} />
          <Route path="/data-health/stale-records" element={<StaleRecordsPage />} />
          <Route path="/data-health/remediation" element={<DataRemediationPage />} />

          {/* Standalone Admin Modules */}
          <Route path="/security" element={<SecurityPage />} />
          <Route path="/configuration" element={<ConfigurationPage />} />
          <Route path="/audit-logs" element={<AuditLogsPage />} />
          {/* /migration removed: the page imported hard-coded sample records, not a real file. Page file kept. */}
          <Route path="/system-reports" element={<SystemReportsPage />} />
          </Route>



          {/* ========================================================= */}
          {/* 2. MAINTENANCE / CMMS ROUTES                              */}
          {/* ========================================================= */}
          {/* 1. CMMS Dashboard */}
          <Route path="/maintenance" element={<RoleProtectedRoute><MaintenanceDashboard /></RoleProtectedRoute>} />
          <Route path="/maintenance/dashboard" element={<RoleProtectedRoute><MaintenanceDashboard /></RoleProtectedRoute>} />

          {/* 2. Asset List */}
          <Route path="/maintenance/assets" element={<RoleProtectedRoute><AssetList /></RoleProtectedRoute>} />

          {/* 3. Asset Details */}
          <Route path="/maintenance/asset-detail" element={<RoleProtectedRoute><AssetDetail /></RoleProtectedRoute>} />
          <Route path="/maintenance/asset-detail/:id" element={<RoleProtectedRoute><AssetDetail /></RoleProtectedRoute>} />

          {/* 4. Asset 360° */}
          <Route path="/maintenance/asset-360" element={<RoleProtectedRoute><Asset360 /></RoleProtectedRoute>} />
          <Route path="/maintenance/asset-360/:id" element={<RoleProtectedRoute><Asset360 /></RoleProtectedRoute>} />
          <Route path="/maintenance/assets/:id" element={<RoleProtectedRoute><Asset360 /></RoleProtectedRoute>} />

          {/* 5. Preventive Maintenance */}
          <Route path="/maintenance/pm" element={<RoleProtectedRoute><PMScheduleList initialViewMode="list" /></RoleProtectedRoute>} />
          <Route path="/maintenance/pm-schedules" element={<RoleProtectedRoute><PMScheduleList initialViewMode="list" /></RoleProtectedRoute>} />
          <Route path="/maintenance/pm-checklists" element={<RoleProtectedRoute><PMChecklistList /></RoleProtectedRoute>} />
          <Route path="/maintenance/pm-checklists/execute/:id" element={<RoleProtectedRoute><PMChecklistExecute /></RoleProtectedRoute>} />
          <Route path="/maintenance/pm-checklists/execute" element={<RoleProtectedRoute><PMChecklistExecute /></RoleProtectedRoute>} />
          <Route path="/maintenance/pm-execute" element={<RoleProtectedRoute><PMChecklistExecute /></RoleProtectedRoute>} />
          <Route path="/maintenance/pm-execute/:id" element={<RoleProtectedRoute><PMChecklistExecute /></RoleProtectedRoute>} />
          <Route path="/maintenance/pm/execute/:id" element={<RoleProtectedRoute><PMChecklistExecute /></RoleProtectedRoute>} />
          <Route path="/maintenance/pm/execute" element={<RoleProtectedRoute><PMChecklistExecute /></RoleProtectedRoute>} />

          {/* 6. Work Orders */}
          <Route path="/maintenance/work-orders" element={<RoleProtectedRoute><WorkOrderList /></RoleProtectedRoute>} />
          <Route path="/maintenance/work-orders/create" element={<RoleProtectedRoute><CreateWorkOrder /></RoleProtectedRoute>} />
          <Route path="/maintenance/work-orders/:id" element={<RoleProtectedRoute><WorkOrderDetail /></RoleProtectedRoute>} />

          {/* 7. Maintenance Calendar */}
          <Route path="/maintenance/calendar" element={<RoleProtectedRoute><PMScheduleList initialViewMode="calendar" /></RoleProtectedRoute>} />

          {/* 8. Breakdown */}
          <Route path="/maintenance/breakdowns" element={<RoleProtectedRoute><BreakdownList /></RoleProtectedRoute>} />
          <Route path="/maintenance/breakdowns/:id" element={<RoleProtectedRoute><BreakdownDetail /></RoleProtectedRoute>} />

          {/* 9. Maintenance History */}
          <Route path="/maintenance/history" element={<RoleProtectedRoute><MaintenanceHistory /></RoleProtectedRoute>} />

          {/* 10. Reliability */}
          <Route path="/maintenance/reliability" element={<RoleProtectedRoute><ReliabilityAnalytics /></RoleProtectedRoute>} />
          <Route path="/maintenance/repeat-failures" element={<RoleProtectedRoute><RepeatFailures /></RoleProtectedRoute>} />

          {/* 11. Troubleshooting */}
          <Route path="/maintenance/troubleshooting" element={<RoleProtectedRoute><TroubleshootingWizard /></RoleProtectedRoute>} />
          <Route path="/maintenance/verified-solutions" element={<RoleProtectedRoute><MaintenanceVerifiedSolutions /></RoleProtectedRoute>} />

          {/* Auxiliary CMMS Utilities */}
          <Route path="/maintenance/spare-parts" element={<RoleProtectedRoute><SparePartsInventory /></RoleProtectedRoute>} />
          <Route path="/maintenance/calibration" element={<RoleProtectedRoute><CalibrationCenter /></RoleProtectedRoute>} />
          <Route path="/machine-iot" element={<RoleProtectedRoute><MachineIoTPage /></RoleProtectedRoute>} />
          <Route path="/repeat-failures" element={<RoleProtectedRoute><RepeatFailures /></RoleProtectedRoute>} />
          <Route path="/verified-solutions" element={<RoleProtectedRoute><MaintenanceVerifiedSolutions /></RoleProtectedRoute>} />
          <Route path="/troubleshooting" element={<Navigate to="/maintenance/troubleshooting" replace />} />
          <Route path="/work-orders/open" element={<Navigate to="/maintenance/work-orders" replace />} />
          <Route path="/assets/register" element={<Navigate to="/maintenance/assets" replace />} />
          <Route path="/assets/360" element={<Navigate to="/maintenance/asset-360" replace />} />
          <Route path="/breakdowns/analysis" element={<Navigate to="/maintenance/breakdowns" replace />} />
          <Route path="/breakdowns/log" element={<Navigate to="/maintenance/breakdowns" replace />} />
          <Route path="/preventive-maintenance/execution" element={<Navigate to="/maintenance/pm-execute" replace />} />
          <Route path="/calibration/schedule" element={<Navigate to="/maintenance/calendar" replace />} />
          <Route path="/spare-parts/inventory" element={<Navigate to="/maintenance/spare-parts" replace />} />

          {/* Maintenance Notifications & Technician Profile */}
          <Route path="/maintenance/notifications" element={<RoleProtectedRoute><NotificationsPage /></RoleProtectedRoute>} />
          <Route path="/maintenance/profile" element={<RoleProtectedRoute><ProfilePage /></RoleProtectedRoute>} />

          {/* ========================================================= */}
          {/* 3. PLANT MANAGER & COMMAND CENTER ROUTES                  */}
          {/* ========================================================= */}
          <Route path="/command-center" element={<RoleProtectedRoute><CommandCenter /></RoleProtectedRoute>} />
          <Route path="/oee-performance" element={<RoleProtectedRoute><OEEPerformance /></RoleProtectedRoute>} />
          <Route path="/kpi-analytics" element={<RoleProtectedRoute><KPIAnalytics /></RoleProtectedRoute>} />
          <Route path="/ai-analytics" element={<RoleProtectedRoute><AIAnalytics /></RoleProtectedRoute>} />
          <Route path="/exception-control-tower" element={<RoleProtectedRoute><ExceptionControlTower /></RoleProtectedRoute>} />
          <Route path="/exceptions" element={<RoleProtectedRoute><ExceptionControlTower /></RoleProtectedRoute>} />
          <Route path="/control-tower" element={<RoleProtectedRoute><ExceptionControlTower /></RoleProtectedRoute>} />

          <Route path="/performance/oee" element={<RoleProtectedRoute><OEEPage /></RoleProtectedRoute>} />
          <Route path="/performance/hb-management" element={<RoleProtectedRoute><HBManagementPage /></RoleProtectedRoute>} />
          <Route path="/performance/kpi-analytics" element={<RoleProtectedRoute><KPIAnalyticsPage /></RoleProtectedRoute>} />
          <Route path="/performance/production-performance" element={<RoleProtectedRoute><ProductionPerformancePage /></RoleProtectedRoute>} />

          {/* SchedulePage held only sample rows; the real scheduler is the APS page. */}
          <Route path="/planning/schedule" element={<Navigate to="/planner/aps/scheduler" replace />} />
          <Route path="/planning/capacity" element={<RoleProtectedRoute><CapacityPage /></RoleProtectedRoute>} />
          <Route path="/planning/constraints" element={<RoleProtectedRoute><ConstraintsPage /></RoleProtectedRoute>} />
          <Route path="/planning/recovery" element={<RoleProtectedRoute><RecoveryPage /></RoleProtectedRoute>} />

          <Route path="/production" element={<RoleProtectedRoute><ProductionDashboard /></RoleProtectedRoute>} />
          <Route path="/production/orders" element={<RoleProtectedRoute><ProductionOrdersPage /></RoleProtectedRoute>} />
          <Route path="/production/batches" element={<RoleProtectedRoute><BatchesPage /></RoleProtectedRoute>} />
          <Route path="/production/downtime-loss" element={<RoleProtectedRoute><DowntimeLossPage /></RoleProtectedRoute>} />
          <Route path="/production/shift-performance" element={<RoleProtectedRoute><ShiftPerformancePage /></RoleProtectedRoute>} />

          <Route path="/quality" element={<RoleProtectedRoute><QualityDashboard /></RoleProtectedRoute>} />
          <Route path="/quality/dashboard" element={<RoleProtectedRoute><QualityDashboard /></RoleProtectedRoute>} />
          <Route path="/quality/checks/product" element={<RoleProtectedRoute><QualityProductChecks /></RoleProtectedRoute>} />
          <Route path="/quality/checks/ccp" element={<RoleProtectedRoute><QualityCCPChecks /></RoleProtectedRoute>} />
          <Route path="/quality/sanitation/preop" element={<RoleProtectedRoute><QualityPreOpChecklist /></RoleProtectedRoute>} />
          <Route path="/quality/events/holds" element={<RoleProtectedRoute><QualityHolds /></RoleProtectedRoute>} />
          <Route path="/quality/events/deviations" element={<RoleProtectedRoute><QualityDeviations /></RoleProtectedRoute>} />
          <Route path="/quality/events/investigations" element={<RoleProtectedRoute><QualityInvestigations /></RoleProtectedRoute>} />
          <Route path="/quality/release/queue" element={<RoleProtectedRoute><QualityReleaseQueue /></RoleProtectedRoute>} />
          <Route path="/quality/release/review" element={<RoleProtectedRoute><QualityReleaseReview /></RoleProtectedRoute>} />
          <Route path="/quality/disposition/release" element={<RoleProtectedRoute><QualityDispositionRelease /></RoleProtectedRoute>} />
          <Route path="/quality/batch/records" element={<RoleProtectedRoute><QualityQualityRecords /></RoleProtectedRoute>} />
          <Route path="/quality/status" element={<RoleProtectedRoute><QualityStatusPage /></RoleProtectedRoute>} />
          <Route path="/quality/qa-release" element={<RoleProtectedRoute><QAReleasePage /></RoleProtectedRoute>} />
          <Route path="/quality/trends" element={<RoleProtectedRoute><QualityTrendsPage /></RoleProtectedRoute>} />

          <Route path="/maintenance/asset-health" element={<RoleProtectedRoute><AssetHealthPage /></RoleProtectedRoute>} />
          <Route path="/maintenance/work-orders-overview" element={<RoleProtectedRoute><WorkOrdersOverviewPage /></RoleProtectedRoute>} />
          <Route path="/maintenance/breakdowns-overview" element={<RoleProtectedRoute><BreakdownsOverviewPage /></RoleProtectedRoute>} />

          <Route path="/labour" element={<RoleProtectedRoute><StaffingPage /></RoleProtectedRoute>} />
          <Route path="/labour/staffing" element={<RoleProtectedRoute><StaffingPage /></RoleProtectedRoute>} />
          <Route path="/labour/performance" element={<RoleProtectedRoute><LabourPerformancePage /></RoleProtectedRoute>} />
          <Route path="/labour/hours" element={<RoleProtectedRoute><LabourHoursPage /></RoleProtectedRoute>} />

          <Route path="/inventory" element={<RoleProtectedRoute><WarehouseInventoryPage /></RoleProtectedRoute>} />

          <Route path="/reports" element={<RoleProtectedRoute><ReportsPage /></RoleProtectedRoute>} />

          {/* ========================================================= */}
          {/* 4. OPERATOR ROUTES                                        */}
          {/* ========================================================= */}
          <Route path="/operator/dashboard" element={<RoleProtectedRoute><OperatorDashboard /></RoleProtectedRoute>} />
          <Route path="/operator/my-jobs" element={<RoleProtectedRoute><MyJobs /></RoleProtectedRoute>} />
          <Route path="/operator/work-instructions" element={<RoleProtectedRoute><WorkInstructions /></RoleProtectedRoute>} />
          <Route path="/operator/production-entry" element={<RoleProtectedRoute><ProductionEntry /></RoleProtectedRoute>} />
          <Route path="/operator/downtime-loss" element={<RoleProtectedRoute><DowntimeLoss /></RoleProtectedRoute>} />
          <Route path="/operator/quality-checks" element={<RoleProtectedRoute><QualityChecks /></RoleProtectedRoute>} />
          <Route path="/operator/material-request" element={<RoleProtectedRoute><MaterialRequest /></RoleProtectedRoute>} />
          <Route path="/operator/barcode-scan" element={<RoleProtectedRoute><BarcodeScan /></RoleProtectedRoute>} />
          <Route path="/operator/report-issue" element={<RoleProtectedRoute><ReportIssue /></RoleProtectedRoute>} />
          <Route path="/operator/shift-handoff" element={<RoleProtectedRoute><ShiftHandoff /></RoleProtectedRoute>} />
          <Route path="/operator/notifications" element={<RoleProtectedRoute><OperatorNotifications /></RoleProtectedRoute>} />
          <Route path="/operator/profile" element={<RoleProtectedRoute><OperatorProfile /></RoleProtectedRoute>} />

          {/* ========================================================= */}
          {/* 5. LINE LEAD ROUTES                                       */}
          {/* ========================================================= */}
          <Route path="/linelead/dashboard" element={<RoleProtectedRoute><LineLeadDashboard /></RoleProtectedRoute>} />
          <Route path="/linelead/hb-management" element={<RoleProtectedRoute><LineLeadHBManagement /></RoleProtectedRoute>} />
          <Route path="/linelead/production-orders" element={<RoleProtectedRoute><LineLeadProductionOrders /></RoleProtectedRoute>} />
          <Route path="/linelead/line-schedule" element={<RoleProtectedRoute><LineLeadLineSchedule /></RoleProtectedRoute>} />
          <Route path="/linelead/downtime-loss" element={<RoleProtectedRoute><LineLeadDowntimeLoss /></RoleProtectedRoute>} />
          <Route path="/linelead/changeover" element={<RoleProtectedRoute><LineLeadChangeover /></RoleProtectedRoute>} />
          <Route path="/linelead/staffing" element={<RoleProtectedRoute><LineLeadStaffing /></RoleProtectedRoute>} />
          <Route path="/linelead/production-performance" element={<RoleProtectedRoute><LineLeadProductionPerformance /></RoleProtectedRoute>} />
          <Route path="/linelead/recovery-management" element={<RoleProtectedRoute><LineLeadRecoveryManagement /></RoleProtectedRoute>} />
          <Route path="/linelead/escalations" element={<RoleProtectedRoute><LineLeadEscalations /></RoleProtectedRoute>} />
          <Route path="/linelead/shift-handoff" element={<RoleProtectedRoute><LineLeadShiftHandoff /></RoleProtectedRoute>} />
          <Route path="/linelead/notifications" element={<RoleProtectedRoute><LineLeadNotifications /></RoleProtectedRoute>} />
          <Route path="/linelead/profile" element={<RoleProtectedRoute><LineLeadProfile /></RoleProtectedRoute>} />

          {/* ========================================================= */}
          {/* 6. SUPERVISOR ROUTES                                      */}
          {/* ========================================================= */}
          <Route path="/supervisor/dashboard" element={<RoleProtectedRoute><SupervisorDashboard /></RoleProtectedRoute>} />
          <Route path="/supervisor/dept-schedule" element={<RoleProtectedRoute><SupervisorDeptSchedule /></RoleProtectedRoute>} />
          <Route path="/supervisor/hb-management" element={<RoleProtectedRoute><SupervisorHBManagement /></RoleProtectedRoute>} />
          <Route path="/supervisor/production/performance" element={<RoleProtectedRoute><SupervisorProductionPerformance /></RoleProtectedRoute>} />
          <Route path="/supervisor/labour/workforce" element={<RoleProtectedRoute><SupervisorWorkforce /></RoleProtectedRoute>} />
          <Route path="/supervisor/labour/staffing" element={<RoleProtectedRoute><SupervisorStaffing /></RoleProtectedRoute>} />
          <Route path="/supervisor/labour/skills" element={<RoleProtectedRoute><SupervisorSkillsTraining /></RoleProtectedRoute>} />
          <Route path="/supervisor/labour/training" element={<RoleProtectedRoute><SupervisorTraining /></RoleProtectedRoute>} />
          
          {/* Manage People Direct Aliases */}
          <Route path="/people/employees" element={<RoleProtectedRoute><SupervisorWorkforce /></RoleProtectedRoute>} />
          <Route path="/people/labour" element={<RoleProtectedRoute><SupervisorLabourTime /></RoleProtectedRoute>} />
          <Route path="/people/live-hb" element={<RoleProtectedRoute><SupervisorHBManagement /></RoleProtectedRoute>} />
          <Route path="/people/skills" element={<RoleProtectedRoute><SupervisorSkillsTraining /></RoleProtectedRoute>} />
          <Route path="/people/training" element={<RoleProtectedRoute><SupervisorTraining /></RoleProtectedRoute>} />
          <Route path="/people/productivity" element={<RoleProtectedRoute><LabourPerformancePage /></RoleProtectedRoute>} />
          <Route path="/people/shifts" element={<RoleProtectedRoute><SupervisorStaffing /></RoleProtectedRoute>} />
          <Route path="/labour/training" element={<RoleProtectedRoute><SupervisorTraining /></RoleProtectedRoute>} />
          <Route path="/supervisor/quality/holds" element={<RoleProtectedRoute><SupervisorHolds /></RoleProtectedRoute>} />
          <Route path="/supervisor/quality/events" element={<RoleProtectedRoute><SupervisorQualityEvents /></RoleProtectedRoute>} />
          <Route path="/supervisor/recovery" element={<RoleProtectedRoute><SupervisorRecovery /></RoleProtectedRoute>} />
          <Route path="/supervisor/shift-handoff" element={<RoleProtectedRoute><SupervisorShiftHandoff /></RoleProtectedRoute>} />
          <Route path="/supervisor/approvals" element={<RoleProtectedRoute><SupervisorApprovals /></RoleProtectedRoute>} />
          <Route path="/supervisor/exceptions" element={<RoleProtectedRoute><SupervisorExceptions /></RoleProtectedRoute>} />
          <Route path="/supervisor/notifications" element={<RoleProtectedRoute><SupervisorNotifications /></RoleProtectedRoute>} />
          <Route path="/supervisor/profile" element={<RoleProtectedRoute><SupervisorProfile /></RoleProtectedRoute>} />

          {/* ========================================================= */}
          {/* 7. PLANNER ROUTES                                         */}
          {/* ========================================================= */}
          <Route path="/planner/dashboard" element={<RoleProtectedRoute><PlannerDashboard /></RoleProtectedRoute>} />
          <Route path="/planner/demand/customer-orders" element={<RoleProtectedRoute><PlannerCustomerOrders /></RoleProtectedRoute>} />
          <Route path="/planner/demand/order-status" element={<RoleProtectedRoute><PlannerOrderStatus /></RoleProtectedRoute>} />
          <Route path="/planner/demand/shipments" element={<RoleProtectedRoute><PlannerShipmentsDemand /></RoleProtectedRoute>} />
          <Route path="/planner/forecast/history" element={<RoleProtectedRoute><PlannerDemandHistory /></RoleProtectedRoute>} />
          <Route path="/planner/forecast/run" element={<RoleProtectedRoute><PlannerForecastRun /></RoleProtectedRoute>} />
          <Route path="/planner/forecast/overrides" element={<RoleProtectedRoute><PlannerForecastOverrides /></RoleProtectedRoute>} />
          <Route path="/planner/forecast/promotions" element={<RoleProtectedRoute><PlannerPromotionsUplift /></RoleProtectedRoute>} />
          <Route path="/planner/mrp/net-requirements" element={<RoleProtectedRoute><PlannerNetRequirements /></RoleProtectedRoute>} />
          <Route path="/planner/mrp/shortages" element={<RoleProtectedRoute><PlannerMaterialShortages /></RoleProtectedRoute>} />
          <Route path="/planner/mrp/safety-stock" element={<RoleProtectedRoute><PlannerSafetyStock /></RoleProtectedRoute>} />
          <Route path="/planner/mrp/supply-demand" element={<RoleProtectedRoute><PlannerSupplyDemand /></RoleProtectedRoute>} />
          <Route path="/planner/mrp/service-risk" element={<RoleProtectedRoute><PlannerServiceRisk /></RoleProtectedRoute>} />
          <Route path="/planner/aps/capacity" element={<RoleProtectedRoute><PlannerCapacityPlanning /></RoleProtectedRoute>} />
          <Route path="/planner/aps/scheduler" element={<RoleProtectedRoute><PlannerAPSScheduler /></RoleProtectedRoute>} />
          <Route path="/planner/aps/work-centers" element={<RoleProtectedRoute><PlannerWorkCenterCapacity /></RoleProtectedRoute>} />
          <Route path="/planner/aps/changeovers" element={<RoleProtectedRoute><PlannerChangeovers /></RoleProtectedRoute>} />
          <Route path="/planner/aps/versions" element={<RoleProtectedRoute><PlannerScheduleVersions /></RoleProtectedRoute>} />
          <Route path="/planner/aps/validation" element={<RoleProtectedRoute><PlannerScheduleValidation /></RoleProtectedRoute>} />
          <Route path="/planner/aps/publish" element={<RoleProtectedRoute><PlannerPublishSchedule /></RoleProtectedRoute>} />
          <Route path="/planner/production-orders" element={<RoleProtectedRoute><PlannerProductionOrders /></RoleProtectedRoute>} />
          <Route path="/planner/material-reservation" element={<RoleProtectedRoute><PlannerMaterialReservation /></RoleProtectedRoute>} />
          <Route path="/planner/planning-reports" element={<RoleProtectedRoute><PlannerPlanningReports /></RoleProtectedRoute>} />
          <Route path="/planner/ai-assistant" element={<RoleProtectedRoute><PlannerAIPlanningAssistant /></RoleProtectedRoute>} />
          <Route path="/planner/notifications" element={<RoleProtectedRoute><PlannerNotifications /></RoleProtectedRoute>} />
          <Route path="/planner/profile" element={<RoleProtectedRoute><PlannerProfile /></RoleProtectedRoute>} />

          {/* ========================================================= */}
          {/* 8. WAREHOUSE ROUTES                                       */}
          {/* ========================================================= */}
          <Route path="/warehouse/dashboard" element={<RoleProtectedRoute><WarehouseDashboard /></RoleProtectedRoute>} />
          <Route path="/warehouse/purchasing" element={<RoleProtectedRoute><PurchasingSupplierHub /></RoleProtectedRoute>} />
          <Route path="/warehouse/suppliers" element={<RoleProtectedRoute><PurchasingSupplierHub /></RoleProtectedRoute>} />
          <Route path="/purchasing" element={<RoleProtectedRoute><PurchasingSupplierHub /></RoleProtectedRoute>} />
          <Route path="/warehouse/inventory" element={<RoleProtectedRoute><WarehouseInventoryPage /></RoleProtectedRoute>} />
          <Route path="/warehouse/locations" element={<RoleProtectedRoute><WarehouseList /></RoleProtectedRoute>} />
          <Route path="/warehouse/locations/list" element={<RoleProtectedRoute><WarehouseList /></RoleProtectedRoute>} />
          <Route path="/warehouse/wms" element={<RoleProtectedRoute><WMSOperationsPage /></RoleProtectedRoute>} />
          <Route path="/warehouse/receiving/incoming" element={<RoleProtectedRoute><WarehouseIncomingDeliveries /></RoleProtectedRoute>} />
          <Route path="/warehouse/receiving/receive" element={<RoleProtectedRoute><WarehouseReceiveMaterial /></RoleProtectedRoute>} />
          <Route path="/warehouse/receiving/scan" element={<RoleProtectedRoute><WarehouseBarcodeScan /></RoleProtectedRoute>} />
          <Route path="/warehouse/inventory/raw" element={<RoleProtectedRoute><WarehouseRawMaterials /></RoleProtectedRoute>} />
          <Route path="/warehouse/inventory/packaging" element={<RoleProtectedRoute><WarehousePackagingMaterials /></RoleProtectedRoute>} />
          <Route path="/warehouse/inventory/finished-goods" element={<RoleProtectedRoute><WarehouseFinishedGoods /></RoleProtectedRoute>} />
          <Route path="/warehouse/inventory/lots" element={<RoleProtectedRoute><WarehouseLots /></RoleProtectedRoute>} />
          <Route path="/warehouse/inventory/status" element={<RoleProtectedRoute><WarehouseInventoryStatus /></RoleProtectedRoute>} />
          <Route path="/warehouse/locations/bins" element={<RoleProtectedRoute><WarehouseBinsRacks /></RoleProtectedRoute>} />
          <Route path="/warehouse/locations/staging" element={<RoleProtectedRoute><WarehouseStaging /></RoleProtectedRoute>} />
          <Route path="/warehouse/ops/movements" element={<RoleProtectedRoute><WarehouseMaterialMovements /></RoleProtectedRoute>} />
          <Route path="/warehouse/ops/transfers" element={<RoleProtectedRoute><WarehouseTransfers /></RoleProtectedRoute>} />
          <Route path="/warehouse/ops/cycle-counts" element={<RoleProtectedRoute><WarehouseCycleCounts /></RoleProtectedRoute>} />
          <Route path="/warehouse/ops/adjustments" element={<RoleProtectedRoute><WarehouseAdjustments /></RoleProtectedRoute>} />
          <Route path="/warehouse/picking/lists" element={<RoleProtectedRoute><WarehousePickLists /></RoleProtectedRoute>} />
          <Route path="/warehouse/picking/execution" element={<RoleProtectedRoute><WarehousePickingExecution /></RoleProtectedRoute>} />
          <Route path="/warehouse/pallets-containers" element={<RoleProtectedRoute><WarehousePalletsContainers /></RoleProtectedRoute>} />
          <Route path="/warehouse/shipping" element={<RoleProtectedRoute><WarehouseShipmentOrders /></RoleProtectedRoute>} />
          <Route path="/warehouse/shipping/orders" element={<RoleProtectedRoute><WarehouseShipmentOrders /></RoleProtectedRoute>} />
          <Route path="/warehouse/shipping/dispatch" element={<RoleProtectedRoute><WarehouseDispatch /></RoleProtectedRoute>} />
          <Route path="/warehouse/traceability" element={<RoleProtectedRoute><WarehouseTraceability /></RoleProtectedRoute>} />
          <Route path="/warehouse/notifications" element={<RoleProtectedRoute><WarehouseNotifications /></RoleProtectedRoute>} />
          <Route path="/warehouse/profile" element={<RoleProtectedRoute><WarehouseProfile /></RoleProtectedRoute>} />

          {/* ========================================================= */}
          {/* 9. QUALITY ROUTES                                         */}
          {/* ========================================================= */}
          <Route path="/quality/dashboard" element={<RoleProtectedRoute><QualityDashboard /></RoleProtectedRoute>} />
          <Route path="/quality/sanitation/preop" element={<RoleProtectedRoute><QualityPreOpChecklist /></RoleProtectedRoute>} />
          <Route path="/quality/sanitation/checklist" element={<RoleProtectedRoute><QualitySanitationChecklist /></RoleProtectedRoute>} />
          <Route path="/quality/sanitation/allergen" element={<RoleProtectedRoute><QualityAllergenChecks /></RoleProtectedRoute>} />
          <Route path="/quality/sanitation/readiness" element={<RoleProtectedRoute><QualityLineReadiness /></RoleProtectedRoute>} />
          <Route path="/quality/sanitation/verification" element={<RoleProtectedRoute><QualityCleaningVerification /></RoleProtectedRoute>} />
          <Route path="/quality/checks/ccp" element={<RoleProtectedRoute><QualityCCPChecks /></RoleProtectedRoute>} />
          <Route path="/quality/checks/process" element={<RoleProtectedRoute><QualityProcessChecks /></RoleProtectedRoute>} />
          <Route path="/quality/checks/product" element={<RoleProtectedRoute><QualityProductChecks /></RoleProtectedRoute>} />
          <Route path="/quality/checks/specs" element={<RoleProtectedRoute><QualitySpecifications /></RoleProtectedRoute>} />
          <Route path="/quality/events/deviations" element={<RoleProtectedRoute><QualityDeviations /></RoleProtectedRoute>} />
          <Route path="/quality/events/nonconformance" element={<RoleProtectedRoute><QualityNonConformance /></RoleProtectedRoute>} />
          <Route path="/quality/events/holds" element={<RoleProtectedRoute><QualityHolds /></RoleProtectedRoute>} />
          <Route path="/quality/events/investigations" element={<RoleProtectedRoute><QualityInvestigations /></RoleProtectedRoute>} />
          <Route path="/quality/batch/review" element={<RoleProtectedRoute><QualityBatchReview /></RoleProtectedRoute>} />
          <Route path="/quality/batch/history" element={<RoleProtectedRoute><QualityBatchHistory /></RoleProtectedRoute>} />
          <Route path="/quality/batch/records" element={<RoleProtectedRoute><QualityQualityRecords /></RoleProtectedRoute>} />
          <Route path="/quality/release/queue" element={<RoleProtectedRoute><QualityReleaseQueue /></RoleProtectedRoute>} />
          <Route path="/quality/release/review" element={<RoleProtectedRoute><QualityReleaseReview /></RoleProtectedRoute>} />
          <Route path="/quality/release/approved" element={<RoleProtectedRoute><QualityApprovedReleases /></RoleProtectedRoute>} />
          <Route path="/quality/release/blocked" element={<RoleProtectedRoute><QualityBlockedBatches /></RoleProtectedRoute>} />
          <Route path="/quality/disposition/release" element={<RoleProtectedRoute><QualityDispositionRelease /></RoleProtectedRoute>} />
          <Route path="/quality/disposition/rework" element={<RoleProtectedRoute><QualityRework /></RoleProtectedRoute>} />
          <Route path="/quality/disposition/reject" element={<RoleProtectedRoute><QualityReject /></RoleProtectedRoute>} />
          <Route path="/quality/disposition/downgrade" element={<RoleProtectedRoute><QualityDowngrade /></RoleProtectedRoute>} />
          <Route path="/quality/rca-capa" element={<RoleProtectedRoute><QualityRCACAPAPage /></RoleProtectedRoute>} />
          <Route path="/quality/audit-trail" element={<RoleProtectedRoute><QualityAuditTrail /></RoleProtectedRoute>} />
          <Route path="/quality/reports" element={<RoleProtectedRoute><QualityReports /></RoleProtectedRoute>} />
          <Route path="/quality/notifications" element={<RoleProtectedRoute><QualityNotifications /></RoleProtectedRoute>} />
          <Route path="/quality/profile" element={<RoleProtectedRoute><QualityProfile /></RoleProtectedRoute>} />

          {/* ========================================================= */}
          {/* 10. CI / ENGINEERING ROUTES                               */}
          {/* ========================================================= */}
          <Route path="/ci/dashboard" element={<RoleProtectedRoute><CIDashboard /></RoleProtectedRoute>} />
          <Route path="/ci/rca/investigations" element={<RoleProtectedRoute><CIInvestigations /></RoleProtectedRoute>} />
          <Route path="/ci/rca/evidence" element={<RoleProtectedRoute><CIEvidence /></RoleProtectedRoute>} />
          <Route path="/ci/rca/hypothesis" element={<RoleProtectedRoute><CIHypothesisTests /></RoleProtectedRoute>} />
          <Route path="/ci/rca/occurrence" element={<RoleProtectedRoute><CIOccurrenceCause /></RoleProtectedRoute>} />
          <Route path="/ci/rca/escape" element={<RoleProtectedRoute><CIEscapeCause /></RoleProtectedRoute>} />
          <Route path="/ci/capa/corrective" element={<RoleProtectedRoute><CICorrectiveActions /></RoleProtectedRoute>} />
          <Route path="/ci/capa/preventive" element={<RoleProtectedRoute><CIPreventiveActions /></RoleProtectedRoute>} />
          <Route path="/ci/capa/owners" element={<RoleProtectedRoute><CIOwnersDueDates /></RoleProtectedRoute>} />
          <Route path="/ci/capa/verification" element={<RoleProtectedRoute><CIEffectivenessVerification /></RoleProtectedRoute>} />
          <Route path="/ci/loss/production" element={<RoleProtectedRoute><CIProductionLoss /></RoleProtectedRoute>} />
          <Route path="/ci/loss/downtime" element={<RoleProtectedRoute><CIDowntimeLoss /></RoleProtectedRoute>} />
          <Route path="/ci/loss/quality" element={<RoleProtectedRoute><CIQualityLoss /></RoleProtectedRoute>} />
          <Route path="/ci/loss/yield" element={<RoleProtectedRoute><CIYieldLoss /></RoleProtectedRoute>} />
          <Route path="/ci/loss/scrap" element={<RoleProtectedRoute><CIScrapReworkLoss /></RoleProtectedRoute>} />
          <Route path="/ci/projects/list" element={<RoleProtectedRoute><CIProjectsList /></RoleProtectedRoute>} />
          <Route path="/ci/projects/savings" element={<RoleProtectedRoute><CISavings /></RoleProtectedRoute>} />
          <Route path="/ci/projects/benefits" element={<RoleProtectedRoute><CIBenefitsVerification /></RoleProtectedRoute>} />
          <Route path="/ci/standards" element={<RoleProtectedRoute><CIStandards /></RoleProtectedRoute>} />
          <Route path="/ci/verified-solutions" element={<RoleProtectedRoute><CIVerifiedSolutions /></RoleProtectedRoute>} />
          <Route path="/ci/reliability" element={<RoleProtectedRoute><CIReliabilityInsights /></RoleProtectedRoute>} />
          <Route path="/ci/reports" element={<RoleProtectedRoute><CIReports /></RoleProtectedRoute>} />
          <Route path="/ci/notifications" element={<RoleProtectedRoute><CINotifications /></RoleProtectedRoute>} />
          <Route path="/ci/profile" element={<RoleProtectedRoute><CIProfile /></RoleProtectedRoute>} />

          {/* ========================================================= */}
          {/* 11. EXECUTIVE ROUTES                                      */}
          {/* ========================================================= */}
          <Route path="/executive/dashboard" element={<RoleProtectedRoute><ExecutiveDashboard /></RoleProtectedRoute>} />
          <Route path="/executive/enterprise/kpis" element={<RoleProtectedRoute><ExecMultiPlantKPIs /></RoleProtectedRoute>} />
          <Route path="/executive/finance/manufacturing" element={<RoleProtectedRoute><ExecManufacturingCost /></RoleProtectedRoute>} />
          <Route path="/executive/finance/variance" element={<RoleProtectedRoute><ExecCostVariance /></RoleProtectedRoute>} />
          <Route path="/executive/finance/material" element={<RoleProtectedRoute><ExecMaterialCost /></RoleProtectedRoute>} />
          <Route path="/executive/finance/labour" element={<RoleProtectedRoute><ExecLabourCost /></RoleProtectedRoute>} />
          <Route path="/executive/finance/machine" element={<RoleProtectedRoute><ExecMachineCost /></RoleProtectedRoute>} />
          <Route path="/executive/finance/scrap" element={<RoleProtectedRoute><ExecScrapReworkCost /></RoleProtectedRoute>} />
          <Route path="/executive/finance/ci-savings" element={<RoleProtectedRoute><ExecCISavings /></RoleProtectedRoute>} />
          <Route path="/executive/business/trends" element={<RoleProtectedRoute><ExecTrends /></RoleProtectedRoute>} />
          <Route path="/executive/notifications" element={<RoleProtectedRoute><ExecNotifications /></RoleProtectedRoute>} />
          <Route path="/executive/profile" element={<RoleProtectedRoute><ExecProfile /></RoleProtectedRoute>} />

          {/* ========================================================= */}
          {/* COMMON SHARED ROOT ALIASES                                */}
          {/* ========================================================= */}
          <Route path="/production" element={<RoleProtectedRoute><ProductionOrdersPage /></RoleProtectedRoute>} />
          <Route path="/planning" element={<Navigate to="/planner/aps/scheduler" replace />} />
          <Route path="/quality" element={<RoleProtectedRoute><QualityStatusPage /></RoleProtectedRoute>} />
          <Route path="/inventory" element={<RoleProtectedRoute><WarehouseInventoryPage /></RoleProtectedRoute>} />
          <Route path="/traceability" element={<RoleProtectedRoute><WarehouseTraceability /></RoleProtectedRoute>} />
          <Route path="/costing" element={<RoleProtectedRoute><ExecManufacturingCost /></RoleProtectedRoute>} />
          <Route path="/rca-capa" element={<RoleProtectedRoute><QualityRCACAPAPage /></RoleProtectedRoute>} />
          <Route path="/labour" element={<RoleProtectedRoute><StaffingPage /></RoleProtectedRoute>} />
          <Route path="/documents" element={<RoleProtectedRoute><WorkInstructions /></RoleProtectedRoute>} />
          <Route path="/reports" element={<RoleProtectedRoute><ReportsPage /></RoleProtectedRoute>} />
          <Route path="/shopfloor" element={<RoleProtectedRoute><OperatorDashboard /></RoleProtectedRoute>} />

          {/* Notifications & Profile routes for all roles */}
          <Route path="/notifications" element={<RoleProtectedRoute><NotificationsPage /></RoleProtectedRoute>} />
          <Route path="/profile" element={<RoleProtectedRoute><ProfilePage /></RoleProtectedRoute>} />
          <Route path="/linelead/notifications" element={<RoleProtectedRoute><NotificationsPage /></RoleProtectedRoute>} />
          <Route path="/linelead/profile" element={<RoleProtectedRoute><ProfilePage /></RoleProtectedRoute>} />
          <Route path="/planner/notifications" element={<RoleProtectedRoute><NotificationsPage /></RoleProtectedRoute>} />
          <Route path="/planner/profile" element={<RoleProtectedRoute><ProfilePage /></RoleProtectedRoute>} />
          <Route path="/costing/notifications" element={<RoleProtectedRoute><NotificationsPage /></RoleProtectedRoute>} />
          <Route path="/costing/profile" element={<RoleProtectedRoute><ProfilePage /></RoleProtectedRoute>} />
          <Route path="/executive/notifications" element={<RoleProtectedRoute><NotificationsPage /></RoleProtectedRoute>} />
          <Route path="/executive/profile" element={<RoleProtectedRoute><ProfilePage /></RoleProtectedRoute>} />
          <Route path="/command/notifications" element={<RoleProtectedRoute><NotificationsPage /></RoleProtectedRoute>} />
          <Route path="/command/profile" element={<RoleProtectedRoute><ProfilePage /></RoleProtectedRoute>} />
          <Route path="/admin/notifications" element={<AdminOnlyRoutes><NotificationsPage /></AdminOnlyRoutes>} />
          <Route path="/admin/profile" element={<AdminOnlyRoutes><ProfilePage /></AdminOnlyRoutes>} />

          {/* ========================================================= */}
          {/* GOVERNANCE & MIGRATION DIRECT ROUTES                      */}
          {/* ========================================================= */}
          <Route path="/governance/permissions" element={<AdminOnlyRoutes><PermissionsMatrixPage /></AdminOnlyRoutes>} />
          <Route path="/governance/audit" element={<AdminOnlyRoutes><AuditLogsPage /></AdminOnlyRoutes>} />
          <Route path="/audit" element={<AdminOnlyRoutes><AuditLogsPage /></AdminOnlyRoutes>} />

          {/* Catch-all for authenticated users: stay inside active session */}
          <Route path="*" element={<Navigate to={currentRole?.defaultRoute || "/dashboard"} replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}

export default function App() {
  return (
    <AppProvider>
      <RoleProvider>
        <MasterDataProvider>
          <CMMSProvider>
            <ProductionProvider>
              <PlanningProvider>
                <QualityProvider>
                  <InventoryProvider>
                    <ExceptionProvider>
                      <AdminProvider>
                        <MasterAdminProvider>
                          <CIProvider>
                            <AppContent />
                          </CIProvider>
                        </MasterAdminProvider>
                      </AdminProvider>
                    </ExceptionProvider>
                  </InventoryProvider>
                </QualityProvider>
              </PlanningProvider>
            </ProductionProvider>
          </CMMSProvider>
        </MasterDataProvider>
      </RoleProvider>
    </AppProvider>
  );
}
