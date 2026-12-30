import React, { createContext, useContext, useState, useEffect } from "react";
import authService from "../services/authService";
import apiClient from "../services/apiClient";
import { CLIENT_BRANDING } from "../config/branding";
import { normalizeRoleDisplayName } from "../utils/roleNormalizer";
import {
  TAB_GROUPS,
  CARD_ONLY_PATHS,
  DETAIL_PATTERNS,
  NAVIGATION_CONFIG,
  isPathAllowedForRole,
} from "./navAccess";

export { TAB_GROUPS, CARD_ONLY_PATHS, DETAIL_PATTERNS, NAVIGATION_CONFIG };

export const ROLES = [
  {
    id: "master_admin",
    label: "Master Admin",
    icon: "Globe",
    defaultRoute: "/master/dashboard",
    step: "0. Platform",
    module: "admin",
    user: {}
  },
  {
    id: "admin",
    label: "Company Admin",
    icon: "ShieldAlert",
    defaultRoute: "/admin/console",
    step: "1. Setup",
    module: "admin",
    user: {}
  },
  {
    id: "planner",
    label: "Planner",
    icon: "CalendarRange",
    defaultRoute: "/planner/dashboard",
    step: "2. Plan",
    module: "plan",
    user: {}
  },
  {
    id: "warehouse",
    label: "Warehouse",
    icon: "Package",
    defaultRoute: "/warehouse/dashboard",
    step: "3. Materials",
    module: "move",
    user: {}
  },
  {
    id: "maintenance",
    label: "Maintenance",
    icon: "Wrench",
    defaultRoute: "/maintenance",
    step: "4. Machines",
    module: "maintain",
    user: {}
  },
  {
    id: "supervisor",
    label: "Supervisor",
    icon: "Users",
    defaultRoute: "/supervisor/dashboard",
    step: "5. Shift",
    module: "produce",
    user: {}
  },
  {
    id: "line_lead",
    label: "Line Lead",
    icon: "Briefcase",
    defaultRoute: "/linelead/dashboard",
    step: "6. Line",
    module: "produce",
    user: {}
  },
  {
    id: "operator",
    label: "Operator",
    icon: "Activity",
    defaultRoute: "/operator/dashboard",
    step: "7. Production",
    module: "produce",
    user: {}
  },
  {
    id: "quality",
    label: "Quality",
    icon: "ShieldCheck",
    defaultRoute: "/quality/dashboard",
    step: "8. Quality",
    module: "verify",
    user: {}
  },
  {
    id: "ci_engineer",
    label: "CI Engineer",
    icon: "Settings",
    defaultRoute: "/ci/dashboard",
    step: "9. Kaizen",
    module: "improve",
    user: {}
  },
  {
    id: "plant_manager",
    label: "Plant Manager",
    icon: "Building2",
    defaultRoute: "/command-center",
    step: "10. Plant",
    module: "intelligence",
    user: {}
  },
  {
    id: "executive",
    label: "Executive",
    icon: "Briefcase",
    defaultRoute: "/executive/dashboard",
    step: "11. Enterprise",
    module: "intelligence",
    user: {}
  }
];

export const NAVIGATION_SECTIONS = [
  "Dashboard",
  "Planning",
  "Production",
  "Warehouse",
  "Quality",
  "Maintenance",
  "CI & Improvement",
  "Reports & Administration"
];

export function getNavigationSection(item) {
  if (!item) return "Reports & Administration";
  const target = `${item.group || ""} ${item.label || ""} ${item.path || ""}`.toLowerCase();

  if (target.includes("dashboard") || target.includes("command-center") || target.includes("/dashboard")) return "Dashboard";
  if (target.includes("planner") || target.includes("demand") || target.includes("forecast") || target.includes("mrp") || target.includes("aps") || target.includes("schedule") || target.includes("reservation")) return "Planning";
  if (target.includes("production") || target.includes("operator") || target.includes("linelead") || target.includes("shift") || target.includes("recovery") || target.includes("my-jobs") || target.includes("work-instructions") || target.includes("downtime") || target.includes("line output") || target.includes("hourly output") || target.includes("setup") || target.includes("operators") || target.includes("alerts & help")) return "Production";
  if (target.includes("warehouse") || target.includes("inventory") || target.includes("receiving") || target.includes("picking") || target.includes("shipping") || target.includes("supplier") || target.includes("purchas") || target.includes("stock") || target.includes("traceability")) return "Warehouse";
  if (target.includes("quality") || target.includes("sanitation") || target.includes("pre-op") || target.includes("ccp") || target.includes("qa") || target.includes("hold") || target.includes("disposition") || target.includes("allergen")) return "Quality";
  if (target.includes("maintain") || target.includes("cmms") || target.includes("work order") || target.includes("breakdown") || target.includes("asset") || target.includes("calibration") || target.includes("troubleshoot")) return "Maintenance";
  if (target.includes("ci") || target.includes("improve") || target.includes("kaizen") || target.includes("rca") || target.includes("capa") || target.includes("loss") || target.includes("reliability")) return "CI & Improvement";
  return "Reports & Administration";
}

// Two-letter initials from a real name (or email); empty when unknown so the UI falls back to the role letter.
function initialsOf(nameOrEmail) {
  const text = String(nameOrEmail || "").split("@")[0].trim();
  if (!text) return "";
  const parts = text.split(/[\s._-]+/).filter(Boolean);
  return parts.slice(0, 2).map((p) => p.charAt(0)).join("").toUpperCase();
}

const RoleContext = createContext();

export function RoleProvider({ children }) {
  const [currentRole, setCurrentRole] = useState(() => {
    const saved = localStorage.getItem("flowstate_current_role");
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (parsed && parsed.id) {
          const base = ROLES.find((r) => r.id === parsed.id) || ROLES[1];
          return {
            ...base,
            ...parsed,
            label: normalizeRoleDisplayName(parsed.id, base.label),
            user: parsed.user
              ? {
                  ...parsed.user,
                  role: normalizeRoleDisplayName(parsed.id, parsed.user.role || base.label),
                }
              : base.user,
          };
        }
      } catch (err) {
        console.warn("Could not parse saved role:", err);
      }
    }
    return ROLES.find((r) => r.id === "admin") || ROLES[1]; // Default: admin
  });

  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [authenticatedRoleId, setAuthenticatedRoleId] = useState(null);

  useEffect(() => {
    if (currentRole) {
      localStorage.setItem("flowstate_current_role", JSON.stringify(currentRole));
      if (currentRole.user) {
        localStorage.setItem("flowstate_user_profile", JSON.stringify(currentRole.user));
      }
    }
  }, [currentRole]);

  // Treat persisted UI flags as hints only. A protected route is available only
  // after the server confirms the bearer token and returns its current identity.
  useEffect(() => {
    let isMounted = true;
    const syncSession = async () => {
      const token = apiClient.getToken();
      if (!token) {
        sessionStorage.removeItem("flowstate_auth");
        localStorage.removeItem("flowstate_auth");
        if (isMounted) {
          setIsAuthenticated(false);
          setAuthenticatedRoleId(null);
          setAuthReady(true);
        }
        return;
      }
      try {
        const res = await apiClient.get("/auth/me");
        const data = res?.data || res;
        if (!data?.user?.id || !data?.user?.role) throw new Error("The server returned no authenticated identity");
        if (isMounted) {
          const t = data.tenant;
          const roleCode = String(data.user.role).toLowerCase();
          const roleId = roleCode === "master_admin" ? "master_admin" :
            ["admin", "company_admin", "system_admin", "super_admin"].includes(roleCode) ? "admin" : roleCode;
          const baseRole = ROLES.find((r) => r.id === roleId);
          const mappedRoleLabel = normalizeRoleDisplayName(roleCode, data.user.roleName);
          const role = baseRole
            ? { ...baseRole, label: mappedRoleLabel }
            : {
                id: roleId,
                label: mappedRoleLabel,
                defaultRoute: "/dashboard",
                module: "",
                user: {},
              };
          setCurrentRole({
            ...role,
            user: {
              ...role.user,
              id: data.user.id,
              email: data.user.email,
              plantId: data.user.plantId || null,
              name: data.user.name || `${data.user.firstName || ""} ${data.user.lastName || ""}`.trim(),
              avatar: initialsOf(data.user.name || `${data.user.firstName || ""} ${data.user.lastName || ""}`),
              role: mappedRoleLabel,
              roleCode,
              tenant: t || null,
              company: t?.name || "",
              companyName: t?.name || "",
            },
          });
          setAuthenticatedRoleId(roleId);
          setIsAuthenticated(true);
          sessionStorage.setItem("flowstate_auth", "true");
          localStorage.setItem("flowstate_auth", "true");
          if (t) {
            if (t.name) localStorage.setItem("maintenx_tenant_name", t.name);
            if (t.id) localStorage.setItem("maintenx_tenant_id", t.id);
            if (t.createdAt) localStorage.setItem("maintenx_tenant_created", t.createdAt);
            if (t.plan) localStorage.setItem("maintenx_tenant_plan", t.plan);
            if (t.modules) localStorage.setItem("maintenx_tenant_modules", JSON.stringify(t.modules));
            if (t.subscriptionExpiryDate) localStorage.setItem("maintenx_trial_end", t.subscriptionExpiryDate);
            if (t.subscriptionStatus) localStorage.setItem("maintenx_subscription_status", t.subscriptionStatus);

          }
        }
      } catch {
        apiClient.setToken(null);
        sessionStorage.removeItem("flowstate_auth");
        localStorage.removeItem("flowstate_auth");
        localStorage.removeItem("flowstate_current_role");
        localStorage.removeItem("flowstate_user_profile");
        if (isMounted) setIsAuthenticated(false);
        if (isMounted) setAuthenticatedRoleId(null);
      } finally {
        if (isMounted) setAuthReady(true);
      }
    };
    syncSession();
    return () => { isMounted = false; };
  }, []);

  const setRoleById = (roleId) => {
    const found = ROLES.find((r) => r.id === roleId);
    if (found) {
      const tenantObj = currentRole?.user?.tenant || (localStorage.getItem("maintenx_tenant_name") ? {
        id: localStorage.getItem("maintenx_tenant_id"),
        name: localStorage.getItem("maintenx_tenant_name"),
        plan: localStorage.getItem("maintenx_tenant_plan"),
        createdAt: localStorage.getItem("maintenx_tenant_created"),
        hasSubscription: localStorage.getItem("maintenx_subscription_status") === "ACTIVE",
        subscriptionStatus: localStorage.getItem("maintenx_subscription_status"),
        modules: (() => {
          try { return JSON.parse(localStorage.getItem("maintenx_tenant_modules") || "null"); } catch { return null; }
        })()
      } : null);

      const mergedRole = {
        ...found,
        user: {
          // Keep the signed-in person's identity; only the role view changes.
          ...currentRole?.user,
          tenant: tenantObj,
          company: tenantObj?.name || currentRole?.user?.company || found.user?.company,
          companyName: tenantObj?.name || currentRole?.user?.companyName || found.user?.company,
          createdAt: currentRole?.user?.createdAt || tenantObj?.createdAt || found.user?.createdAt,
        }
      };
      setCurrentRole(mergedRole);
      localStorage.setItem("flowstate_current_role", JSON.stringify(mergedRole));
      if (mergedRole.user) {
        localStorage.setItem("flowstate_user_profile", JSON.stringify(mergedRole.user));
      }
    }
  };

  const login = (roleId) => {
    const found = ROLES.find((r) => r.id === roleId) || ROLES.find((r) => r.id === "admin") || ROLES[1];
    setCurrentRole(found);
    return found;
  };

  const loginWithCredentials = async (email, password, _requestedRoleId) => {
    try {
      const response = await authService.login(email, password);

      const authData = (response?.data && response?.data?.user) ? response.data : response;
      const userObj = authData?.user;
      const tenantObj = authData?.tenant;
      const tokenVal = authData?.token || response?.token;

      if (!tokenVal || !userObj?.id || !userObj?.role) throw new Error("Login did not return a valid authenticated session");
      apiClient.setToken(tokenVal);

      // Wipe stale demo/tenant cache keys from localStorage
      const staleKeys = [
        "admin_users",
        "mx_admin_users",
        "mx_master_companies",
        "mx_master_plants",
        "mx_master_departments",
        "mx_master_workcenters",
        "mx_master_lines",
        "mx_master_skus",
        "mx_master_boms",
        "mx_master_assets",
        "mx_master_audit_logs",
        "mx_master_families",
        "mx_master_uoms",
        "mx_master_pack_configs",
        "mx_master_shelflife",
        "mx_master_csm",
        "mx_master_operations",
        "mx_master_routings",
        "mx_master_line_targets",
        "mx_master_changeovers",
        "mx_master_sanitation",
        "mx_master_allergens",
        "mx_master_labour_standards",
        "mx_master_employees",
        "mx_master_training",
        "mx_master_quality_specs",
        "mx_master_storage",
        "mx_master_permissions"
      ];
      staleKeys.forEach(k => localStorage.removeItem(k));

      if (tenantObj?.name) {
        localStorage.setItem("maintenx_tenant_name", tenantObj.name);
        if (tenantObj.id) localStorage.setItem("maintenx_tenant_id", tenantObj.id);
        localStorage.setItem("mx_current_company_name", tenantObj.name);
        if (tenantObj.createdAt) localStorage.setItem("maintenx_tenant_created", tenantObj.createdAt);
        if (tenantObj.plan) localStorage.setItem("maintenx_tenant_plan", tenantObj.plan);
        if (tenantObj.subscription?.currentPeriodEnd || tenantObj.subscriptionExpiryDate) {
          localStorage.setItem("maintenx_trial_end", tenantObj.subscription?.currentPeriodEnd || tenantObj.subscriptionExpiryDate);
        }
        if (tenantObj.subscriptionStatus) {
          localStorage.setItem("maintenx_subscription_status", tenantObj.subscriptionStatus);
        }
        if (tenantObj.modules) {
          localStorage.setItem("maintenx_tenant_modules", JSON.stringify(tenantObj.modules));
        }
      } else {
        localStorage.removeItem("maintenx_tenant_name");
        localStorage.removeItem("maintenx_tenant_id");
        localStorage.removeItem("mx_current_company_name");
        localStorage.removeItem("maintenx_tenant_created");
        localStorage.removeItem("maintenx_trial_end");
        localStorage.removeItem("maintenx_subscription_status");
        localStorage.removeItem("maintenx_tenant_plan");
        localStorage.removeItem("maintenx_tenant_modules");
      }

      window.dispatchEvent(new CustomEvent("maintenx:tenant_changed", { detail: tenantObj }));

      // Prioritize the role assigned in PostgreSQL
      const backendRoleCode = String(userObj.role).toLowerCase();
      const targetRoleId = backendRoleCode === "master_admin" ? "master_admin" :
        ["admin", "company_admin", "system_admin", "super_admin"].includes(backendRoleCode) ? "admin" : backendRoleCode;
      const mappedRoleLabel = normalizeRoleDisplayName(backendRoleCode, userObj.roleName);
      const foundBase = ROLES.find((r) => r.id === targetRoleId);
      const found = foundBase
        ? { ...foundBase, label: mappedRoleLabel }
        : {
            id: targetRoleId,
            label: mappedRoleLabel,
            defaultRoute: "/dashboard",
            module: "",
            user: {},
          };

      const tenantName = tenantObj?.name || localStorage.getItem("maintenx_tenant_name") || found.user?.company || "";

      const mergedRole = {
        ...found,
        user: userObj ? {
          id: userObj.id,
          name: `${userObj.firstName || ""} ${userObj.lastName || ""}`.trim() || userObj.name || "",
          email: userObj.email || "",
          plantId: userObj.plantId || null,
          role: mappedRoleLabel,
          roleCode: backendRoleCode,
          avatar: initialsOf(`${userObj.firstName || ""} ${userObj.lastName || ""}`.trim() || userObj.name || userObj.email),
          plant: tenantName || "",
          company: tenantName || found.user?.company || CLIENT_BRANDING.companyName,
          companyName: tenantName || found.user?.company || CLIENT_BRANDING.companyName,
          tenant: tenantObj,
          createdAt: userObj.createdAt || tenantObj?.createdAt || new Date().toISOString(),
        } : found.user
      };

      setCurrentRole(mergedRole);
      setIsAuthenticated(true);
      setAuthReady(true);
      setAuthenticatedRoleId(targetRoleId);
      sessionStorage.setItem("flowstate_auth", "true");
      localStorage.setItem("flowstate_auth", "true");
      localStorage.setItem("flowstate_current_role", JSON.stringify(mergedRole));
      if (mergedRole.user) {
        localStorage.setItem("flowstate_user_profile", JSON.stringify(mergedRole.user));
      }
      return { success: true, user: mergedRole.user, role: mergedRole };
    } catch (err) {
      apiClient.setToken(null);
      setIsAuthenticated(false);
      setAuthReady(true);
      setAuthenticatedRoleId(null);
      sessionStorage.removeItem("flowstate_auth");
      localStorage.removeItem("flowstate_auth");
      console.warn("Backend authentication failed:", err.message);
      // Re-throw with preserved code and data so Login page can catch and show explicit error without granting dashboard access
      const customErr = new Error(err?.data?.error?.message || err?.message || "Invalid email or password");
      customErr.code = err?.code || err?.data?.error?.code;
      customErr.data = err?.data;
      throw customErr;
    }
  };

  const digitalSignOff = async (pin, meaning, comments = "") => {
    return await authService.digitalSignOff(pin, meaning, comments);
  };

  const logout = async () => {
    try {
      await authService.logout();
    } catch {
      // ignore
    } finally {
      setIsAuthenticated(false);
      setAuthenticatedRoleId(null);
      setAuthReady(true);
      sessionStorage.removeItem("flowstate_auth");
      localStorage.removeItem("flowstate_auth");
      localStorage.removeItem("flowstate_current_role");
      localStorage.removeItem("flowstate_user_profile");
      localStorage.removeItem("maintenx_auth_token");
      localStorage.removeItem("flowstate_token");
      setCurrentRole(ROLES.find((r) => r.id === "admin") || ROLES[1]);
      const staleKeys = [
        "admin_users",
        "mx_admin_users",
        "maintenx_tenant_name",
        "maintenx_tenant_id",
        "maintenx_tenant_plan",
        "maintenx_tenant_created",
        "maintenx_subscription_status",
        "maintenx_trial_end",
        "maintenx_tenant_modules",
        "mx_current_company_name",
        "mx_master_companies",
        "mx_master_plants",
        "mx_master_departments",
        "mx_master_workcenters",
        "mx_master_lines",
        "mx_master_skus",
        "mx_master_boms",
        "mx_master_assets",
        "mx_master_audit_logs",
        "mx_master_families",
        "mx_master_uoms",
        "mx_master_pack_configs",
        "mx_master_shelflife",
        "mx_master_csm",
        "mx_master_operations",
        "mx_master_routings",
        "mx_master_line_targets",
        "mx_master_changeovers",
        "mx_master_sanitation",
        "mx_master_allergens",
        "mx_master_labour_standards",
        "mx_master_employees",
        "mx_master_training",
        "mx_master_quality_specs",
        "mx_master_storage",
        "mx_master_permissions",
        "flowstate_assets",
        "flowstate_asset_hierarchy",
        "flowstate_work_orders",
        "flowstate_pm_plans",
        "flowstate_pm_schedules",
        "flowstate_checklists",
        "flowstate_checklists_v2",
        "flowstate_checklist_history",
        "flowstate_breakdowns",
        "flowstate_solutions",
        "flowstate_spare_parts",
        "flowstate_parts_requests",
        "flowstate_calibrations",
        "flowstate_calibration_history",
        "flowstate_failure_codes",
        "flowstate_employees",
        "flowstate_notifications",
        "flowstate_inventory_lots",
        "flowstate_planning_versions",
        "flowstate_planning_schedules",
        "flowstate_planning_reservations",
        "flowstate_quality_checks",
        "flowstate_deviations",
        "flowstate_exceptions"
      ];
      staleKeys.forEach(k => localStorage.removeItem(k));
      window.dispatchEvent(new CustomEvent("maintenx:tenant_changed", { detail: null }));
    }
  };

  useEffect(() => {
    if (!isAuthenticated) return;
    if (currentRole?.id === "master_admin") return;
    let cancelled = false;
    apiClient
      .get("/me/entitlements")
      .then((res) => {
        if (cancelled) return;
        const data = res?.data || res;
        if (!data || !data.modules) return;
        try {
          localStorage.setItem("maintenx_tenant_modules", JSON.stringify(data.modules));
          const resolvedPlan = data.plan || data.planName;
          if (resolvedPlan) localStorage.setItem("maintenx_tenant_plan", resolvedPlan);
          if (data.subscriptionStatus) localStorage.setItem("maintenx_subscription_status", data.subscriptionStatus);
        } catch (e) {}
        setCurrentRole((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            user: {
              ...prev.user,
              tenant: {
                ...prev.user?.tenant,
                plan: data.plan || data.planName || prev.user?.tenant?.plan,
                modules: data.modules,
                subscriptionStatus: data.subscriptionStatus || prev.user?.tenant?.subscriptionStatus,
                isSubscriptionBlocked: Boolean(data.isExpired ?? data.isSubscriptionBlocked),
              },
            },
          };
        });
      })
      .catch(() => {
        // Keep cached/login entitlements if /me/entitlements is unavailable
      });
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, currentRole?.user?.id]);

  const isModuleEnabled = (moduleKey) => {
    if (!moduleKey || moduleKey === "admin") return true;
    if (currentRole?.id === "master_admin" || currentRole?.id === "admin") return true;
    if (currentRole?.user?.tenant?.isSubscriptionBlocked) return false;

    // 1. Direct tenant modules on current role user if explicitly configured
    let tenantModules = currentRole?.user?.tenant?.modules || currentRole?.user?.modules;
    if (!tenantModules) {
      try {
        const saved = localStorage.getItem("maintenx_tenant_modules");
        if (saved) tenantModules = JSON.parse(saved);
      } catch (e) { }
    }

    if (tenantModules && typeof tenantModules === "object" && Object.keys(tenantModules).length > 0) {
      if (tenantModules[moduleKey] !== undefined) {
        return Boolean(tenantModules[moduleKey]);
      }
    }

    // 2. Canonical Plan Fallback
    const plan = (currentRole?.user?.tenant?.plan || currentRole?.user?.plan || localStorage.getItem("maintenx_tenant_plan") || "Plant Pilot").toLowerCase().trim();
    const ALL_TRIAL_MODULES = ["plan", "produce", "verify", "maintain", "move", "people", "improve", "intelligence"];
    const CANONICAL_PLAN_MODULES = {
      "plant pilot": ALL_TRIAL_MODULES,
      "pilot": ALL_TRIAL_MODULES,
      "trial": ALL_TRIAL_MODULES,
      "starter": ["produce", "verify"],
      "individual modules": ["produce", "verify"],
      "bundles": ["plan", "produce", "verify", "maintain", "move"],
      "standard": ["plan", "produce", "verify", "maintain", "move"],
      "advanced": ["plan", "produce", "verify", "maintain", "move"],
      "enterprise": ALL_TRIAL_MODULES,
      "maintenx os complete": ALL_TRIAL_MODULES,
    };

    const allowed = CANONICAL_PLAN_MODULES[plan] || (
      plan.includes("complete") || plan.includes("enterprise") || plan.includes("pilot") || plan.includes("trial")
        ? ALL_TRIAL_MODULES
        : plan.includes("bundle")
          ? ["plan", "produce", "verify", "maintain", "move"]
          : plan.includes("individual") || plan.includes("starter")
            ? ["produce", "verify"]
            : ALL_TRIAL_MODULES
    );

    return allowed.includes(moduleKey);
  };

  const upgradePlan = async (planId) => {
    const res = await apiClient.post("/billing/upgrade", { planId });
    const orderData = res?.data || res;

    if (orderData?.isFree) {
      return orderData;
    }

    if (!orderData?.orderId) {
      throw new Error("Could not create payment order.");
    }

    if (typeof window === "undefined" || typeof window.Razorpay !== "function") {
      throw new Error("Razorpay Checkout is not loaded in this browser. Complete payment via billing checkout.");
    }

    return new Promise((resolve, reject) => {
      const rzp = new window.Razorpay({
        key: orderData.keyId,
        amount: Math.round(Number(orderData.amount || 0) * 100),
        currency: orderData.currency || "INR",
        name: CLIENT_BRANDING.companyName,
        description: orderData.planName || "Plan Upgrade",
        order_id: orderData.orderId,
        handler: async (rzpRes) => {
          try {
            const verifyRes = await apiClient.post("/billing/verify", {
              orderId: rzpRes.razorpay_order_id || orderData.orderId,
              paymentId: rzpRes.razorpay_payment_id,
              signature: rzpRes.razorpay_signature,
            });
            const verified = verifyRes?.data || verifyRes;
            localStorage.setItem("maintenx_tenant_plan", orderData.planName || planId);
            if (verified?.modules) localStorage.setItem("maintenx_tenant_modules", JSON.stringify(verified.modules));
            if (verified?.currentPeriodEnd) localStorage.setItem("maintenx_trial_end", verified.currentPeriodEnd);
            localStorage.setItem("maintenx_subscription_status", "ACTIVE");
            setCurrentRole((prev) => {
              if (!prev) return prev;
              return {
                ...prev,
                user: {
                  ...prev.user,
                  tenant: {
                    ...prev.user?.tenant,
                    plan: orderData.planName || planId,
                    modules: verified?.modules || prev.user?.tenant?.modules,
                    subscriptionStatus: "ACTIVE",
                    hasSubscription: true,
                  },
                },
              };
            });
            window.dispatchEvent(new CustomEvent("maintenx:plan_upgraded", { detail: verified }));
            resolve(verified);
          } catch (err) {
            reject(err);
          }
        },
        modal: {
          ondismiss: () => reject(new Error("Payment cancelled before completion.")),
        },
      });
      rzp.open();
    });
  };

  const getPathModule = (path) => {
    if (!path) return null;
    const p = path.toLowerCase();
    if (p.startsWith("/planner") || p.startsWith("/planning")) return "plan";
    if (p.startsWith("/quality")) return "verify";
    if (
      p.startsWith("/maintenance") ||
      p.startsWith("/work-orders") ||
      p.startsWith("/breakdowns") ||
      p.startsWith("/pm") ||
      p.startsWith("/spare-parts") ||
      p.startsWith("/calibration") ||
      p.startsWith("/troubleshooting") ||
      p.startsWith("/cmms")
    )
      return "maintain";
    if (p.startsWith("/warehouse") || p.startsWith("/inventory")) return "move";
    if (p.startsWith("/labour") || p.startsWith("/staffing") || p.startsWith("/people")) return "people";
    if (p.startsWith("/ci") || p.startsWith("/rca") || p.startsWith("/capa") || p.startsWith("/rca-capa")) return "improve";
    if (
      p.startsWith("/executive") ||
      p.startsWith("/command-center") ||
      p.startsWith("/oee-performance") ||
      p.startsWith("/ai-analytics")
    )
      return "intelligence";
    if (
      p.startsWith("/production") ||
      p.startsWith("/operator") ||
      p.startsWith("/linelead") ||
      p.startsWith("/supervisor")
    )
      return "produce";
    return null;
  };

  const canAccessPath = (path) => {
    if (!currentRole) return true;
    if (currentRole.id === "admin" || currentRole.id === "master_admin") return true;

    // Enforce subscription plan module entitlement only if explicitly disabled
    const requiredModule = getPathModule(path);
    if (requiredModule && typeof isModuleEnabled === "function" && isModuleEnabled(requiredModule) === false) {
      return false;
    }

    const config = NAVIGATION_CONFIG[currentRole.id];
    if (!config) return false;

    return isPathAllowedForRole(currentRole.id, path, currentRole.defaultRoute);
  };

  const updateCurrentUserProfile = (updates) => {
    setCurrentRole((prev) => {
      if (!prev) return prev;
      const updatedUser = {
        ...prev.user,
        ...updates
      };
      const updated = {
        ...prev,
        user: updatedUser
      };
      try {
        localStorage.setItem("flowstate_current_role", JSON.stringify(updated));
        localStorage.setItem("flowstate_user_profile", JSON.stringify(updatedUser));
      } catch (e) {
        // ignore
      }
      return updated;
    });
  };

  return (
    <RoleContext.Provider
      value={{
        currentRole,
        setCurrentRole,
        setRoleById,
        updateCurrentUserProfile,
        ROLES,
        canAccessPath,
        isModuleEnabled,
        isAuthenticated,
        authReady,
        authenticatedRoleId,
        login,
        loginWithCredentials,
        digitalSignOff,
        logout,
        upgradePlan,
        NAVIGATION_CONFIG,
        TAB_GROUPS,
        CARD_ONLY_PATHS
      }}
    >
      {children}
    </RoleContext.Provider>
  );
}

export const useRole = () => useContext(RoleContext);
