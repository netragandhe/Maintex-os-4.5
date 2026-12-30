import React from "react";

export function Card({ children, className = "", interactive = false, onClick, style = {}, onKeyDown, role, tabIndex, ...rest }) {
  const isClickable = Boolean(onClick);
  const handleKeyDown = isClickable
    ? (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onClick(e);
        }
        if (onKeyDown) onKeyDown(e);
      }
    : onKeyDown;

  return (
    <div
      className={`flow-card ${interactive ? "flow-card-interactive" : ""} ${className}`}
      onClick={onClick}
      role={isClickable ? (role || "button") : role}
      tabIndex={isClickable ? (tabIndex ?? 0) : tabIndex}
      onKeyDown={handleKeyDown}
      style={{ cursor: interactive || isClickable ? "pointer" : "default", ...style }}
      {...rest}
    >
      {children}
    </div>
  );
}

export default Card;

