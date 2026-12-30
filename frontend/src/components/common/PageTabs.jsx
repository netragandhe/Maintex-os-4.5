import React from "react";
import { NavLink, useLocation } from "react-router-dom";
import { TAB_GROUPS, useRole } from "../../context/RoleContext";

export function PageTabs() {
  const { currentRole } = useRole();
  const location = useLocation();

  const roleGroups = TAB_GROUPS[currentRole?.id] || [];
  const activeGroup = roleGroups.find((group) =>
    group.tabs.some(
      (tab) =>
        location.pathname === tab.path ||
        location.pathname.startsWith(tab.path + "/")
    )
  );

  if (!activeGroup || activeGroup.tabs.length <= 1) {
    return null;
  }

  return (
    <div
      role="tablist"
      aria-label={activeGroup.label}
      style={{
        display: "flex",
        alignItems: "center",
        gap: "4px",
        overflowX: "auto",
        borderBottom: "1px solid var(--border-subtle, #E8DDCF)",
        backgroundColor: "var(--bg-card, #FFFFFF)",
        padding: "0 20px",
        marginBottom: "16px",
        borderRadius: "10px 10px 0 0",
      }}
    >
      {activeGroup.tabs.map((tab) => {
        const isTabActive =
          location.pathname === tab.path || location.pathname.startsWith(tab.path + "/");
        return (
          <NavLink
            key={tab.path}
            to={tab.path}
            end
            role="tab"
            aria-selected={isTabActive}
            aria-current={isTabActive ? "page" : undefined}
            style={({ isActive }) => ({
              display: "inline-flex",
              alignItems: "center",
              padding: "12px 16px",
              fontSize: "13px",
              fontWeight: isActive ? 700 : 500,
              color: isActive ? "#B27E33" : "var(--text-secondary, #6B5B4E)",
              borderBottom: isActive ? "2px solid #B27E33" : "2px solid transparent",
              textDecoration: "none",
              whiteSpace: "nowrap",
              transition: "color 0.15s ease, border-color 0.15s ease",
            })}
          >
            {tab.label}
          </NavLink>
        );
      })}
    </div>
  );
}
