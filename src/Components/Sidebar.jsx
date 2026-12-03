import { useState } from "react";
import "./Sidebar.css";

export default function Sidebar({
  activeView = "dashboard",
  onSelectView,
  counts = {},
}) {
  const [collapsed, setCollapsed] = useState(false);

  const navItems = [
    { id: "dashboard", icon: "📊", label: "Dashboard" },
    { id: "tasks", icon: "✅", label: "Tasks", badge: counts.active },
    { id: "board", icon: "📋", label: "Board" },
    { id: "calendar", icon: "📅", label: "Calendar", badge: counts.upcoming },
    { id: "analytics", icon: "📈", label: "Analytics" },
    { id: "archive", icon: "📦", label: "Archive", badge: counts.archived },
    { id: "settings", icon: "⚙️", label: "Settings" },
  ];

  return (
    <aside className={`sidebar ${collapsed ? "collapsed" : ""}`}>
      <div className="sidebar-logo">
        {!collapsed && <h2>TaskFlow</h2>}
        <button
          type="button"
          className="sidebar-collapse-btn"
          onClick={() => setCollapsed((prev) => !prev)}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          {collapsed ? "▶" : "◀"}
        </button>
      </div>

      <nav className="sidebar-nav" aria-label="Main Navigation">
        {navItems.map((item) => {
          const isActive = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              className={`sidebar-btn ${isActive ? "active" : ""}`}
              onClick={() => onSelectView?.(item.id)}
              title={collapsed ? item.label : undefined}
            >
              <span className="sidebar-icon">{item.icon}</span>
              {!collapsed && <span className="sidebar-text">{item.label}</span>}
              {!collapsed && typeof item.badge === "number" && item.badge > 0 && (
                <span className="sidebar-badge">{item.badge}</span>
              )}
            </button>
          );
        })}
      </nav>
    </aside>
  );
}