export const TAB_GROUPS = {
  operator: [
    {
      label: "My Jobs",
      tabs: [
        { label: "My Jobs", path: "/operator/my-jobs" },
        { label: "Work Instructions", path: "/operator/work-instructions" },
      ],
    },
    {
      label: "Material Request",
      tabs: [
        { label: "Request", path: "/operator/material-request" },
        { label: "Barcode / QR Scan", path: "/operator/barcode-scan" },
      ],
    },
  ],
  supervisor: [
    {
      label: "Shift & Labour",
      tabs: [
        { label: "Staffing", path: "/supervisor/labour/staffing" },
        { label: "Workforce", path: "/supervisor/labour/workforce" },
        { label: "Skills", path: "/supervisor/labour/skills" },
        { label: "Training", path: "/supervisor/labour/training" },
        { label: "Attendance & Hours", path: "/labour/hours" },
        { label: "Staffing Forecast", path: "/labour/staffing" },
      ],
    },
    {
      label: "Production Monitoring",
      tabs: [
        { label: "Production Monitoring", path: "/supervisor/production/performance" },
        { label: "Dept Schedule", path: "/supervisor/dept-schedule" },
        { label: "H/B Management", path: "/supervisor/hb-management" },
      ],
    },
    {
      label: "Quality Holds",
      tabs: [
        { label: "Quality Holds", path: "/supervisor/quality/holds" },
        { label: "Quality Events", path: "/supervisor/quality/events" },
      ],
    },
    {
      label: "Exceptions",
      tabs: [
        { label: "Exceptions", path: "/supervisor/exceptions" },
        { label: "Recovery", path: "/supervisor/recovery" },
      ],
    },
  ],
  planner: [
    {
      label: "Customer Orders",
      tabs: [
        { label: "Customer Orders", path: "/planner/demand/customer-orders" },
        { label: "Order Status", path: "/planner/demand/order-status" },
        { label: "Shipments", path: "/planner/demand/shipments" },
      ],
    },
    {
      label: "Forecast",
      tabs: [
        { label: "Run Forecast", path: "/planner/forecast/run" },
        { label: "History", path: "/planner/forecast/history" },
        { label: "Overrides", path: "/planner/forecast/overrides" },
        { label: "Promotions", path: "/planner/forecast/promotions" },
        { label: "AI Assistant", path: "/planner/ai-assistant" },
      ],
    },
    {
      label: "Material Planning (MRP)",
      tabs: [
        { label: "Net Requirements", path: "/planner/mrp/net-requirements" },
        { label: "Shortages", path: "/planner/mrp/shortages" },
        { label: "Safety Stock", path: "/planner/mrp/safety-stock" },
        { label: "Supply vs Demand", path: "/planner/mrp/supply-demand" },
        { label: "Service Risk", path: "/planner/mrp/service-risk" },
      ],
    },
    {
      label: "Production Schedule",
      tabs: [
        { label: "Scheduler", path: "/planner/aps/scheduler" },
        { label: "Capacity", path: "/planner/aps/capacity" },
        { label: "Work Centers", path: "/planner/aps/work-centers" },
        { label: "Changeovers", path: "/planner/aps/changeovers" },
        { label: "Check Schedule", path: "/planner/aps/validation" },
        { label: "Versions", path: "/planner/aps/versions" },
        { label: "Publish", path: "/planner/aps/publish" },
      ],
    },
  ],
  warehouse: [
    {
      label: "Receiving",
      tabs: [
        { label: "Receive Material", path: "/warehouse/receiving/receive" },
        { label: "Barcode / QR Scan", path: "/warehouse/receiving/scan" },
        { label: "Incoming Deliveries", path: "/warehouse/receiving/incoming" },
        { label: "Suppliers", path: "/warehouse/suppliers" },
      ],
    },
    {
      label: "Inventory",
      tabs: [
        { label: "Raw Materials", path: "/warehouse/inventory/raw" },
        { label: "Finished Goods", path: "/warehouse/inventory/finished-goods" },
        { label: "Lots", path: "/warehouse/inventory/lots" },
        { label: "Packaging", path: "/warehouse/inventory/packaging" },
        { label: "Stock Status", path: "/warehouse/inventory/status" },
        { label: "Inventory Overview", path: "/warehouse/inventory" },
      ],
    },
    {
      label: "Storage",
      tabs: [
        { label: "Bins & Racks", path: "/warehouse/locations/bins" },
        { label: "Staging", path: "/warehouse/locations/staging" },
        { label: "Transfers", path: "/warehouse/ops/transfers" },
        { label: "Movements", path: "/warehouse/ops/movements" },
        { label: "Cycle Counts", path: "/warehouse/ops/cycle-counts" },
        { label: "Adjustments", path: "/warehouse/ops/adjustments" },
        { label: "Pallets", path: "/warehouse/pallets-containers" },
        { label: "WMS Operations", path: "/warehouse/wms" },
        { label: "Warehouses", path: "/warehouse/locations" },
        { label: "Warehouse List", path: "/warehouse/locations/list" },
      ],
    },
    {
      label: "Picking",
      tabs: [
        { label: "Pick Lists", path: "/warehouse/picking/lists" },
        { label: "Pick Execution", path: "/warehouse/picking/execution" },
      ],
    },
    {
      label: "Shipping",
      tabs: [
        { label: "Shipment Orders", path: "/warehouse/shipping/orders" },
        { label: "Dispatch", path: "/warehouse/shipping/dispatch" },
      ],
    },
  ],
  quality: [
    {
      label: "Pre-Op & Sanitation",
      tabs: [
        { label: "Pre-Op Checklist", path: "/quality/sanitation/preop" },
        { label: "Allergen Checks", path: "/quality/sanitation/allergen" },
        { label: "Sanitation Checklist", path: "/quality/sanitation/checklist" },
        { label: "Line Readiness", path: "/quality/sanitation/readiness" },
        { label: "Verification", path: "/quality/sanitation/verification" },
      ],
    },
    {
      label: "Quality Checks",
      tabs: [
        { label: "CCP Checks", path: "/quality/checks/ccp" },
        { label: "Product Checks", path: "/quality/checks/product" },
        { label: "Process Checks", path: "/quality/checks/process" },
        { label: "Specifications", path: "/quality/checks/specs" },
        { label: "Quality Status", path: "/quality/status" },
        { label: "Quality Trends", path: "/quality/trends" },
      ],
    },
    {
      label: "Deviations & Holds",
      tabs: [
        { label: "Deviations", path: "/quality/events/deviations" },
        { label: "Holds", path: "/quality/events/holds" },
        { label: "Investigations", path: "/quality/events/investigations" },
        { label: "Non-Conformance", path: "/quality/events/nonconformance" },
      ],
    },
    {
      label: "QA Release",
      tabs: [
        { label: "Release Queue", path: "/quality/release/queue" },
        { label: "Approved", path: "/quality/release/approved" },
        { label: "Blocked / Hold", path: "/quality/release/blocked" },
      ],
    },
    {
      label: "Batch History",
      tabs: [
        { label: "Batch History", path: "/quality/batch/history" },
        { label: "Quality Records", path: "/quality/batch/records" },
        { label: "Quality Reports", path: "/quality/reports" },
      ],
    },
  ],
  maintenance: [
    {
      label: "Assets",
      tabs: [
        { label: "Asset List", path: "/maintenance/assets" },
        { label: "Asset 360°", path: "/maintenance/asset-360" },
      ],
    },
    {
      label: "Work Orders",
      tabs: [
        { label: "Work Orders", path: "/maintenance/work-orders" },
        { label: "Work Orders Overview", path: "/maintenance/work-orders-overview" },
      ],
    },
    {
      label: "Breakdowns",
      tabs: [
        { label: "Breakdowns", path: "/maintenance/breakdowns" },
        { label: "Breakdowns Overview", path: "/maintenance/breakdowns-overview" },
      ],
    },
    {
      label: "Preventive Maintenance",
      tabs: [
        { label: "PM Plans", path: "/maintenance/pm" },
        { label: "Calendar", path: "/maintenance/calendar" },
        { label: "PM Schedules", path: "/maintenance/pm-schedules" },
        { label: "PM Checklists", path: "/maintenance/pm-checklists" },
      ],
    },
    {
      label: "History & Reliability",
      tabs: [
        { label: "History", path: "/maintenance/history" },
        { label: "Reliability", path: "/maintenance/reliability" },
        { label: "Repeat Failures", path: "/maintenance/repeat-failures" },
      ],
    },
    {
      label: "Troubleshooting",
      tabs: [
        { label: "Troubleshooting", path: "/maintenance/troubleshooting" },
        { label: "Verified Solutions", path: "/maintenance/verified-solutions" },
      ],
    },
  ],
  ci_engineer: [
    {
      label: "Losses",
      tabs: [
        { label: "Downtime", path: "/ci/loss/downtime" },
        { label: "Yield", path: "/ci/loss/yield" },
        { label: "Scrap & Rework", path: "/ci/loss/scrap" },
        { label: "Quality Loss", path: "/ci/loss/quality" },
        { label: "Production Loss", path: "/ci/loss/production" },
      ],
    },
    {
      label: "Root Cause (RCA)",
      tabs: [
        { label: "Investigations", path: "/ci/rca/investigations" },
        { label: "Evidence", path: "/ci/rca/evidence" },
        { label: "Hypothesis", path: "/ci/rca/hypothesis" },
        { label: "Occurrence Cause", path: "/ci/rca/occurrence" },
        { label: "Escape Cause", path: "/ci/rca/escape" },
      ],
    },
    {
      label: "Fix & Prevent",
      tabs: [
        { label: "Corrective", path: "/ci/capa/corrective" },
        { label: "Preventive", path: "/ci/capa/preventive" },
        { label: "Verification", path: "/ci/capa/verification" },
        { label: "Owners & Due Dates", path: "/ci/capa/owners" },
      ],
    },
    {
      label: "Projects & Savings",
      tabs: [
        { label: "All Projects", path: "/ci/projects/list" },
        { label: "Savings", path: "/ci/projects/savings" },
        { label: "Benefits", path: "/ci/projects/benefits" },
      ],
    },
    {
      label: "SOPs & Solutions",
      tabs: [
        { label: "SOPs & Standards", path: "/ci/standards" },
        { label: "SOP Library", path: "/documents/sop-library" },
        { label: "Verified Solutions", path: "/ci/verified-solutions" },
      ],
    },
  ],
  executive: [
    {
      label: "Cost & Savings",
      tabs: [
        { label: "Production Cost", path: "/executive/finance/manufacturing" },
        { label: "Material", path: "/executive/finance/material" },
        { label: "Machine", path: "/executive/finance/machine" },
        { label: "Labour", path: "/executive/finance/labour" },
        { label: "Scrap & Rework", path: "/executive/finance/scrap" },
        { label: "Cost Variance", path: "/executive/finance/variance" },
        { label: "CI Savings", path: "/executive/finance/ci-savings" },
        { label: "Business Trends", path: "/executive/business/trends" },
      ],
    },
  ],
  plant_manager: [
    {
      label: "Shift & Labour",
      tabs: [
        { label: "Staffing Forecast", path: "/labour/staffing" },
        { label: "Attendance & Hours", path: "/labour/hours" },
      ],
    },
  ],
  admin: [
    {
      label: "Shift & Labour",
      tabs: [
        { label: "Staffing Forecast", path: "/labour/staffing" },
        { label: "Attendance & Hours", path: "/labour/hours" },
      ],
    },
    {
      label: "Users & Roles",
      tabs: [
        { label: "Users", path: "/users" },
        { label: "Roles & Permissions", path: "/roles" },
      ],
    },
    {
      label: "Organization",
      tabs: [
        { label: "Plants", path: "/organization/plants" },
        { label: "Production Lines", path: "/organization/lines" },
      ],
    },
    {
      label: "Master Data",
      tabs: [
        { label: "Products & Materials", path: "/master-data/items" },
        { label: "Product Groups", path: "/master-data/product-families" },
        { label: "BOMs / Recipes", path: "/master-data/bom" },
        { label: "Assets / Machines", path: "/master-data/machine-capability" },
      ],
    },
  ],
  master_admin: [
    {
      label: "Billing",
      tabs: [
        { label: "Plans & Pricing", path: "/master/plans-pricing" },
        { label: "Subscriptions", path: "/master/subscriptions" },
        { label: "Payments", path: "/master/payments" },
      ],
    },
  ],
};

export const CARD_ONLY_PATHS = {
  line_lead: [
    "/linelead/staffing",
    "/linelead/production-performance",
  ],
  warehouse: [
    "/warehouse/purchasing",
  ],
  quality: [
    "/quality/release/review",
    "/quality/disposition/release",
    "/quality/disposition/rework",
    "/quality/disposition/reject",
    "/quality/disposition/downgrade",
    "/quality/batch/review",
    "/quality/qa-release",
  ],
  maintenance: [
    "/maintenance/work-orders/create",
    "/maintenance/pm-checklists/execute",
    "/maintenance/calibration",
    "/maintenance/asset-health",
    "/machine-iot",
    "/exceptions",
    "/exception-control-tower",
  ],
  executive: [
    "/production",
    "/quality",
    "/quality/events/holds",
    "/ci/reliability",
    "/ci/reports",
  ],
  plant_manager: [
    "/production/orders",
    "/production/batches",
    "/supervisor/hb-management",
    "/inventory",
    "/maintenance/asset-health",
    "/ci/loss/production",
    "/exception-control-tower",
    "/quality",
  ],
};

export const DETAIL_PATTERNS = {
  maintenance: [
    "/maintenance/asset-detail/:id",
    "/maintenance/asset-360/:id",
    "/maintenance/assets/:id",
    "/maintenance/pm-checklists/execute/:id",
    "/maintenance/pm-execute",
    "/maintenance/pm/execute",
    "/maintenance/pm-execute/:id",
    "/maintenance/pm/execute/:id",
    "/maintenance/work-orders/:id",
    "/maintenance/breakdowns/:id",
  ],
  plant_manager: [
    "/maintenance/breakdowns/:id",
    "/maintenance/asset-detail/:id",
  ],
  quality: [
    "/maintenance/breakdowns/:id",
  ],
};

export const NAVIGATION_CONFIG = {
  operator: [
    { label: "Dashboard", path: "/operator/dashboard", icon: "LayoutDashboard" },
    { label: "My Jobs", path: "/operator/my-jobs", icon: "Briefcase" },
    { label: "Production Entry", path: "/operator/production-entry", icon: "Factory" },
    { label: "Downtime & Loss", path: "/operator/downtime-loss", icon: "AlertTriangle" },
    { label: "Quality Checks", path: "/operator/quality-checks", icon: "ShieldCheck" },
    { label: "Material Request", path: "/operator/material-request", icon: "Package" },
    { label: "Report Issue", path: "/operator/report-issue", icon: "ShieldAlert" },
    { label: "Shift Handoff", path: "/operator/shift-handoff", icon: "Users" },
    { label: "Notifications", path: "/operator/notifications", icon: "Bell" },
    { label: "Profile", path: "/operator/profile", icon: "User" },
  ],
  line_lead: [
    { label: "Dashboard", path: "/linelead/dashboard", icon: "LayoutDashboard" },
    { label: "Production Orders", path: "/linelead/production-orders", icon: "Factory" },
    { label: "Hourly Output", path: "/linelead/hb-management", icon: "Clock" },
    { label: "Downtime & Stops", path: "/linelead/downtime-loss", icon: "AlertTriangle" },
    { label: "Issue Recovery", path: "/linelead/recovery-management", icon: "Zap" },
    { label: "Alerts & Help", path: "/linelead/escalations", icon: "AlertOctagon" },
    { label: "Changeover", path: "/linelead/changeover", icon: "Shuffle" },
    { label: "Shift Handoff", path: "/linelead/shift-handoff", icon: "Users" },
    { label: "Notifications", path: "/linelead/notifications", icon: "Bell" },
    { label: "Profile", path: "/linelead/profile", icon: "User" },
  ],
  supervisor: [
    { label: "Dashboard", path: "/supervisor/dashboard", icon: "LayoutDashboard" },
    { label: "Shift & Labour", path: "/supervisor/labour/staffing", icon: "CalendarRange" },
    { label: "Production Monitoring", path: "/supervisor/production/performance", icon: "LineChart" },
    { label: "Approvals & Sign-off", path: "/supervisor/approvals", icon: "FileCheck" },
    { label: "Quality Holds", path: "/supervisor/quality/holds", icon: "AlertOctagon" },
    { label: "Exceptions", path: "/supervisor/exceptions", icon: "AlertTriangle" },
    { label: "Shift Handoff", path: "/supervisor/shift-handoff", icon: "Users" },
    { label: "Notifications", path: "/supervisor/notifications", icon: "Bell" },
    { label: "Profile", path: "/supervisor/profile", icon: "User" },
  ],
  planner: [
    { label: "Dashboard", path: "/planner/dashboard", icon: "LayoutDashboard" },
    { label: "Customer Orders", path: "/planner/demand/customer-orders", icon: "ShoppingBag" },
    { label: "Forecast", path: "/planner/forecast/run", icon: "TrendingUp" },
    { label: "Material Planning (MRP)", path: "/planner/mrp/net-requirements", icon: "Layers" },
    { label: "Production Schedule", path: "/planner/aps/scheduler", icon: "CalendarRange" },
    { label: "Production Orders", path: "/planner/production-orders", icon: "Factory" },
    { label: "Material Reservation", path: "/planner/material-reservation", icon: "Package" },
    { label: "Planning Reports", path: "/planner/planning-reports", icon: "FileSpreadsheet" },
    { label: "Notifications", path: "/planner/notifications", icon: "Bell" },
    { label: "Profile", path: "/planner/profile", icon: "User" },
  ],
  warehouse: [
    { label: "Dashboard", path: "/warehouse/dashboard", icon: "LayoutDashboard" },
    { label: "Receiving", path: "/warehouse/receiving/receive", icon: "FileText" },
    { label: "Inventory", path: "/warehouse/inventory/raw", icon: "Package" },
    { label: "Storage", path: "/warehouse/locations/bins", icon: "Boxes" },
    { label: "Picking", path: "/warehouse/picking/lists", icon: "CheckSquare" },
    { label: "Shipping", path: "/warehouse/shipping/orders", icon: "Truck" },
    { label: "Traceability", path: "/warehouse/traceability", icon: "SearchCode" },
    { label: "Notifications", path: "/warehouse/notifications", icon: "Bell" },
    { label: "Profile", path: "/warehouse/profile", icon: "User" },
  ],
  quality: [
    { label: "Dashboard", path: "/quality/dashboard", icon: "LayoutDashboard" },
    { label: "Pre-Op & Sanitation", path: "/quality/sanitation/preop", icon: "CheckSquare" },
    { label: "Quality Checks", path: "/quality/checks/ccp", icon: "ShieldCheck" },
    { label: "Deviations & Holds", path: "/quality/events/deviations", icon: "AlertTriangle" },
    { label: "QA Release", path: "/quality/release/queue", icon: "FileCheck", activePrefixes: ["/quality/release/review", "/quality/disposition", "/quality/batch/review", "/quality/qa-release"] },
    { label: "Batch History", path: "/quality/batch/history", icon: "Clock" },
    { label: "RCA / CAPA", path: "/quality/rca-capa", icon: "SearchCode" },
    { label: "Audit Trail", path: "/quality/audit-trail", icon: "FileText" },
    { label: "SOP Library", path: "/documents/sop-library", icon: "FileText" },
    { label: "Notifications", path: "/quality/notifications", icon: "Bell" },
    { label: "Profile", path: "/quality/profile", icon: "User" },
  ],
  maintenance: [
    { label: "Dashboard", path: "/maintenance", icon: "LayoutDashboard" },
    { label: "Assets", path: "/maintenance/assets", icon: "Layers", activePrefixes: ["/maintenance/asset-detail"] },
    { label: "Work Orders", path: "/maintenance/work-orders", icon: "FileText", activePrefixes: ["/maintenance/work-orders"] },
    { label: "Breakdowns", path: "/maintenance/breakdowns", icon: "AlertOctagon", activePrefixes: ["/maintenance/breakdowns"] },
    { label: "Preventive Maintenance", path: "/maintenance/pm", icon: "CheckSquare", activePrefixes: ["/maintenance/pm-checklists/execute", "/maintenance/pm-execute", "/maintenance/pm/execute"] },
    { label: "Spare Parts", path: "/maintenance/spare-parts", icon: "Package" },
    { label: "History & Reliability", path: "/maintenance/history", icon: "Clock" },
    { label: "Troubleshooting", path: "/maintenance/troubleshooting", icon: "SearchCode" },
    { label: "Notifications", path: "/maintenance/notifications", icon: "Bell" },
    { label: "Profile", path: "/maintenance/profile", icon: "User" },
  ],
  ci_engineer: [
    { label: "Dashboard", path: "/ci/dashboard", icon: "LayoutDashboard" },
    { label: "Losses", path: "/ci/loss/downtime", icon: "Clock" },
    { label: "Machine Reliability", path: "/ci/reliability", icon: "Activity" },
    { label: "Root Cause (RCA)", path: "/ci/rca/investigations", icon: "SearchCode" },
    { label: "Fix & Prevent", path: "/ci/capa/corrective", icon: "CheckCircle" },
    { label: "Projects & Savings", path: "/ci/projects/list", icon: "Briefcase" },
    { label: "SOPs & Solutions", path: "/ci/standards", icon: "FileText" },
    { label: "Reports", path: "/ci/reports", icon: "FileSpreadsheet" },
    { label: "Notifications", path: "/ci/notifications", icon: "Bell" },
    { label: "Profile", path: "/ci/profile", icon: "User" },
  ],
  plant_manager: [
    { label: "Dashboard", path: "/command-center", icon: "LayoutDashboard" },
    { label: "Production Overview", path: "/production", icon: "Factory" },
    { label: "OEE", path: "/performance/oee", icon: "Gauge" },
    { label: "Quality & Holds", path: "/quality/events/holds", icon: "AlertOctagon" },
    { label: "Maintenance & Downtime", path: "/maintenance/breakdowns", icon: "Wrench" },
    { label: "Shift & Labour", path: "/labour/staffing", icon: "CalendarRange" },
    { label: "SOP Library", path: "/documents/sop-library", icon: "FileText" },
    { label: "Shift Handoffs", path: "/supervisor/shift-handoff", icon: "Users" },
    { label: "Notifications", path: "/notifications", icon: "Bell" },
    { label: "Profile", path: "/profile", icon: "User" },
  ],
  executive: [
    { label: "Dashboard", path: "/executive/dashboard", icon: "LayoutDashboard" },
    { label: "All Plants Summary", path: "/executive/enterprise/kpis", icon: "Gauge" },
    { label: "Cost & Savings", path: "/executive/finance/manufacturing", icon: "DollarSign" },
    { label: "Notifications", path: "/executive/notifications", icon: "Bell" },
    { label: "Profile", path: "/executive/profile", icon: "User" },
  ],
  master_admin: [
    { label: "Dashboard", path: "/master/dashboard", icon: "LayoutDashboard" },
    { label: "Companies", path: "/master/companies", icon: "Building2" },
    { label: "Company Administrators", path: "/master/company-admins", icon: "UserCog" },
    { label: "Billing", path: "/master/plans-pricing", icon: "CreditCard" },
    { label: "Platform Users", path: "/master/platform-users", icon: "Users" },
    { label: "Analytics", path: "/master/analytics", icon: "LineChart" },
    { label: "Activity & Audit Logs", path: "/master/audit-logs", icon: "FileText" },
    { label: "Support Tickets", path: "/master/support-tickets", icon: "Headset" },
    { label: "Platform Settings", path: "/master/settings", icon: "Settings" },
  ],
  admin: [
    { label: "Dashboard", path: "/dashboard", icon: "LayoutDashboard" },
    { label: "Users & Roles", path: "/users", icon: "Users" },
    { label: "Configuration", path: "/configuration", icon: "Sliders" },
    { label: "Audit Logs", path: "/audit-logs", icon: "FileText" },
    { label: "Organization", path: "/organization/plants", icon: "Factory" },
    { label: "Master Data", path: "/master-data/items", icon: "Package" },
    { label: "Shift & Labour", path: "/labour/staffing", icon: "CalendarRange" },
    { label: "SOP Library", path: "/documents/sop-library", icon: "FileText" },
  ],
};

function normalizePath(rawPath) {
  const rawClean = String(rawPath || "").split("?")[0].split("#")[0];
  let cleanPath = rawClean;
  try {
    cleanPath = decodeURIComponent(rawClean);
  } catch {
    // keep rawClean
  }
  if (cleanPath.length > 1 && cleanPath.endsWith("/")) {
    cleanPath = cleanPath.slice(0, -1);
  }
  return cleanPath.toLowerCase();
}

export function matchDetailPattern(pattern, cleanPath) {
  const escaped = pattern
    .toLowerCase()
    .replace(/[.+?^${}()|[\]\\]/g, "\\$&")
    .replace(/:[a-z0-9_]+/gi, "[^/]+");
  const re = new RegExp(`^${escaped}$`, "i");
  return re.test(cleanPath);
}

export function getAllowedPathsForRole(roleId, defaultRoute) {
  const config = NAVIGATION_CONFIG[roleId];
  if (!config) return [];

  const allowed = new Set(["/dashboard", "/profile", "/notifications", "/app"]);
  if (defaultRoute) allowed.add(defaultRoute);

  config.forEach((item) => {
    if (item.group && Array.isArray(item.items)) {
      item.items.forEach((subItem) => {
        if (subItem.path) allowed.add(subItem.path);
      });
    } else if (item.path) {
      allowed.add(item.path);
    }
  });

  (TAB_GROUPS[roleId] || []).forEach((g) => {
    (g.tabs || []).forEach((t) => {
      if (t.path) allowed.add(t.path);
    });
  });

  (CARD_ONLY_PATHS[roleId] || []).forEach((p) => {
    if (p) allowed.add(p);
  });

  return Array.from(allowed);
}

export function isPathAllowedForRole(roleId, rawPath, defaultRoute) {
  if (!roleId) return true;
  if (roleId === "admin" || roleId === "master_admin") return true;

  const cleanPath = normalizePath(rawPath);
  if (cleanPath === "/") return true;

  const allowedPaths = getAllowedPathsForRole(roleId, defaultRoute);
  if (allowedPaths.some((p) => normalizePath(p) === cleanPath)) {
    return true;
  }

  const patterns = DETAIL_PATTERNS[roleId] || [];
  return patterns.some((pattern) => matchDetailPattern(pattern, cleanPath));
}
