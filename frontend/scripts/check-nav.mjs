import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  NAVIGATION_CONFIG,
  TAB_GROUPS,
  CARD_ONLY_PATHS,
  DETAIL_PATTERNS,
  isPathAllowedForRole,
  matchDetailPattern,
} from "../src/context/navAccess.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendDir = path.resolve(__dirname, "..");
const srcDir = path.join(frontendDir, "src");
const appJsxPath = path.join(srcDir, "App.jsx");

// 1. Load all <Route path="..."> from App.jsx
const appContent = fs.readFileSync(appJsxPath, "utf8");
const routePaths = new Set();
const routeRegex = /<Route\s+[^>]*path="([^"]+)"/g;
let m;
while ((m = routeRegex.exec(appContent)) !== null) {
  routePaths.add(m[1]);
}

function hasRoute(targetPath) {
  const clean = targetPath.split("?")[0].split("#")[0];
  if (routePaths.has(clean)) return true;
  for (const r of routePaths) {
    if (r.includes(":") && matchDetailPattern(r, clean)) return true;
  }
  return false;
}

// 2. Collect all files under src/pages and src/components
function walkFiles(dir) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkFiles(full));
    else if (/\.(js|jsx)$/.test(entry.name)) out.push(full);
  }
  return out;
}

const uiFiles = [
  ...walkFiles(path.join(srcDir, "pages")),
  ...walkFiles(path.join(srcDir, "components")),
];
const uiContents = uiFiles.map((f) => ({ file: f, text: fs.readFileSync(f, "utf8") }));

// Helper to extract literal internal links from a file
function extractLiteralLinks(text) {
  const links = new Set();
  const patterns = [
    /navigate\(\s*["'](\/[^"'?#\s]+)["']/g,
    /navigate\(\s*`(\/[^`$?#\s]+)\$\{/g,
    /\bto=["'](\/[^"'?#\s]+)["']/g,
    /\bpath:\s*["'](\/[^"'?#\s]+)["']/g,
    /\bhref=["'](\/[^"'?#\s]+)["']/g,
  ];
  for (const re of patterns) {
    let match;
    while ((match = re.exec(text)) !== null) {
      let p = match[1];
      // Trim trailing slash if template prefix ended with / before ${
      if (p.length > 1 && p.endsWith("/")) p = p.slice(0, -1);
      links.add(p);
    }
  }
  return Array.from(links);
}

const ROLE_DASHBOARDS = {
  operator: "pages/operator/OperatorDashboard.jsx",
  line_lead: "pages/linelead/LineLeadDashboard.jsx",
  supervisor: "pages/supervisor/SupervisorDashboard.jsx",
  planner: "pages/planner/PlannerDashboard.jsx",
  warehouse: "pages/warehouse/WarehouseDashboard.jsx",
  quality: "pages/quality/QualityDashboard.jsx",
  maintenance: "pages/dashboards/MaintenanceDashboard.jsx",
  ci_engineer: "pages/ci/CIDashboard.jsx",
  plant_manager: "pages/dashboards/CommandCenter.jsx",
  executive: "pages/executive/ExecutiveDashboard.jsx",
};

const DEFAULT_ROUTES = {
  operator: "/operator/dashboard",
  line_lead: "/linelead/dashboard",
  supervisor: "/supervisor/dashboard",
  planner: "/planner/dashboard",
  warehouse: "/warehouse/dashboard",
  quality: "/quality/dashboard",
  maintenance: "/maintenance",
  ci_engineer: "/ci/dashboard",
  plant_manager: "/command-center",
  executive: "/executive/dashboard",
  admin: "/admin/console",
  master_admin: "/master/dashboard",
};

const problems = [];
const tableRows = [];

// 3. Validate each role
for (const [roleId, items] of Object.entries(NAVIGATION_CONFIG)) {
  const workMenus = items.filter(
    (item) =>
      !["Dashboard", "Notifications", "Profile"].includes(item.label)
  );
  if (workMenus.length > 8) {
    problems.push(`[CAP] Role "${roleId}" has ${workMenus.length} work menus (max 8)`);
  }

  // Check sidebar paths have a Route
  const sidebarPaths = [];
  for (const item of items) {
    if (item.group && Array.isArray(item.items)) {
      item.items.forEach((s) => s.path && sidebarPaths.push(s.path));
    } else if (item.path) {
      sidebarPaths.push(item.path);
    }
  }
  const tabPaths = (TAB_GROUPS[roleId] || []).flatMap((g) =>
    (g.tabs || []).map((t) => t.path)
  );
  const cardOnlyPaths = CARD_ONLY_PATHS[roleId] || [];

  let missingRoutes = 0;
  for (const p of [...sidebarPaths, ...tabPaths, ...cardOnlyPaths]) {
    if (!hasRoute(p)) {
      missingRoutes++;
      problems.push(`[ROUTE_MISSING] Role "${roleId}" path "${p}" has no <Route> in App.jsx`);
    }
  }

  // Check CARD_ONLY paths have at least one incoming link in src/pages or src/components
  let orphanCards = 0;
  for (const cp of cardOnlyPaths) {
    const found = uiContents.some(
      ({ text }) =>
        text.includes(`"${cp}"`) ||
        text.includes(`'${cp}'`) ||
        text.includes(`\`${cp}`)
    );
    if (!found) {
      orphanCards++;
      problems.push(`[CARD_ORPHAN] Role "${roleId}" CARD_ONLY path "${cp}" has no incoming link in src/pages or src/components`);
    }
  }

  // Check role dashboard links
  let badDashLinks = 0;
  const dashRel = ROLE_DASHBOARDS[roleId];
  if (dashRel) {
    const dashFile = path.join(srcDir, dashRel);
    if (!fs.existsSync(dashFile)) {
      problems.push(`[DASH_MISSING] Dashboard file missing for "${roleId}": ${dashRel}`);
    } else {
      const links = extractLiteralLinks(fs.readFileSync(dashFile, "utf8"));
      for (const link of links) {
        if (!hasRoute(link)) {
          badDashLinks++;
          problems.push(`[DEAD_LINK] ${dashRel} links to "${link}" which has no <Route> in App.jsx`);
        } else if (!isPathAllowedForRole(roleId, link, DEFAULT_ROUTES[roleId])) {
          badDashLinks++;
          problems.push(`[FORBIDDEN_LINK] ${dashRel} links to "${link}" which is NOT allowed for role "${roleId}"`);
        }
      }
    }
  }

  tableRows.push({
    role: roleId,
    workMenus: workMenus.length,
    tabs: tabPaths.length,
    cardOnly: cardOnlyPaths.length,
    detailPatterns: (DETAIL_PATTERNS[roleId] || []).length,
    issues: missingRoutes + orphanCards + badDashLinks + (workMenus.length > 8 ? 1 : 0),
  });
}

// 4. Scan QuickActionDrawer.jsx and Header.jsx for dead links
for (const sharedRel of [
  "components/common/QuickActionDrawer.jsx",
  "components/layout/Header.jsx",
]) {
  const full = path.join(srcDir, sharedRel);
  if (fs.existsSync(full)) {
    const links = extractLiteralLinks(fs.readFileSync(full, "utf8"));
    for (const link of links) {
      if (!hasRoute(link)) {
        problems.push(`[DEAD_LINK] ${sharedRel} links to "${link}" which has no <Route> in App.jsx`);
      }
    }
  }
}

console.table(tableRows);

if (problems.length > 0) {
  console.error(`\nFound ${problems.length} navigation issue(s):`);
  for (const p of problems) {
    console.error(" -", p);
  }
  process.exit(1);
} else {
  console.log("\nAll navigation checks passed (0 issues).");
  process.exit(0);
}
