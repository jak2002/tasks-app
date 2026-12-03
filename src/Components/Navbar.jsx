import { useState, useRef, useEffect } from "react";
import "./Navbar.css";

function getInitials(label = "") {
  const parts = label.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "U";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function Navbar({
  user,
  workspaces = [],
  activeWorkspaceId,
  onSelectWorkspace,
  onOpenCreateWorkspace,
  workspaceName = "Default Workspace",
  profileRole = "Member",
  searchQuery = "",
  onSearchChange,
  onOpenSearch,
  onOpenProfile,
  onOpenSettings,
  onOpenTeam,
  onNewTask,
  onLogout,
  overdueCount = 0,
  onOpenSchedule,
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(Boolean(searchQuery?.trim()));
  const [localSearch, setLocalSearch] = useState("");
  const menuRef = useRef(null);
  const searchInputRef = useRef(null);

  const isControlled = typeof onSearchChange === "function";
  const effectiveSearch = isControlled ? searchQuery : localSearch;

  const displayName =
    user?.displayName || user?.email?.split("@")[0] || "Developer";
  const displayEmail = user?.email || "";
  const avatarUrl = user?.photoURL || "";

  useEffect(() => {
    if (typeof searchQuery === "string" && searchQuery.trim().length > 0) {
      setSearchOpen(true);
    }
  }, [searchQuery]);

  useEffect(() => {
    const handleOutsideClick = (event) => {
      if (menuRef.current && !menuRef.current.contains(event.target)) {
        setMenuOpen(false);
      }
    };

    const handleEscape = (event) => {
      if (event.key === "Escape") {
        setMenuOpen(false);
        setSearchOpen(false);
      }
    };

    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleEscape);
    };
  }, []);

  useEffect(() => {
    if (searchOpen && searchInputRef.current) {
      searchInputRef.current.focus();
    }
  }, [searchOpen]);

  const handleInputChange = (value) => {
    if (isControlled) {
      onSearchChange(value);
    } else {
      setLocalSearch(value);
    }
  };

  const handleSearchToggle = () => {
    if (typeof onOpenSearch === "function") {
      onOpenSearch();
    }
    setSearchOpen((prev) => {
      const next = !prev;
      if (!next && effectiveSearch) {
        handleInputChange("");
      }
      return next;
    });
  };

  const triggerAction = (callback) => {
    setMenuOpen(false);
    if (typeof callback === "function") {
      callback();
    }
  };

  return (
    <header className="top-navbar" role="banner">
      <div className="navbar-left">
        <div className="navbar-brand">
          <span className="navbar-brand-mark" aria-hidden="true">
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="currentColor"
              aria-hidden="true"
            >
              <polygon points="12 2 22 12 12 22 2 12" />
            </svg>
          </span>
          <span className="navbar-brand-name">TaskFlow</span>
        </div>

        <span className="navbar-divider" aria-hidden="true">
          /
        </span>

        {workspaces.length > 0 && typeof onSelectWorkspace === "function" ? (
          <select
            aria-label="Select Workspace"
            className="navbar-workspace-select"
            value={activeWorkspaceId || ""}
            onChange={(e) => onSelectWorkspace(e.target.value)}
          >
            {workspaces.map((ws) => (
              <option key={ws.id} value={ws.id}>
                {ws.name || "Workspace"}
              </option>
            ))}
          </select>
        ) : (
          <div className="navbar-workspace-chip" title="Active Workspace">
            <span className="workspace-dot" aria-hidden="true" />
            <span>{workspaceName}</span>
          </div>
        )}

        {typeof onOpenCreateWorkspace === "function" && (
          <button
            type="button"
            className="navbar-secondary-btn"
            onClick={onOpenCreateWorkspace}
            title="Create a new workspace"
          >
            <svg
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <line x1="12" y1="5" x2="12" y2="19" />
              <line x1="5" y1="12" x2="19" y2="12" />
            </svg>
            <span>Workspace</span>
          </button>
        )}
      </div>

      <div className="navbar-right">
        <div className={`navbar-search-box ${searchOpen ? "expanded" : ""}`}>
          {searchOpen && (
            <>
              <input
                ref={searchInputRef}
                type="search"
                className="navbar-search-input"
                placeholder="Search tasks..."
                value={effectiveSearch}
                onChange={(e) => handleInputChange(e.target.value)}
                aria-label="Search tasks"
              />
              {effectiveSearch && (
                <button
                  type="button"
                  className="navbar-search-clear"
                  onClick={() => handleInputChange("")}
                  aria-label="Clear search"
                  title="Clear search"
                >
                  <svg
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <line x1="18" y1="6" x2="6" y2="18" />
                    <line x1="6" y1="6" x2="18" y2="18" />
                  </svg>
                </button>
              )}
            </>
          )}

          <button
            type="button"
            className={`navbar-icon-btn ${searchOpen ? "active" : ""}`}
            onClick={handleSearchToggle}
            title="Search tasks"
            aria-label="Search tasks"
            aria-expanded={searchOpen}
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <circle cx="11" cy="11" r="8" />
              <line x1="21" y1="21" x2="16.65" y2="16.65" />
            </svg>
          </button>
        </div>

        {typeof onNewTask === "function" && (
          <button
            type="button"
            className="navbar-primary-btn"
            onClick={onNewTask}
            title="New Task (Shortcut: N)"
          >
            <svg
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <line x1="12" y1="5" x2="12" y2="19" />
              <line x1="5" y1="12" x2="19" y2="12" />
            </svg>
            <span>New Task</span>
          </button>
        )}

        {overdueCount > 0 && typeof onOpenSchedule === "function" && (
          <button
            type="button"
            className="navbar-icon-btn alert"
            onClick={onOpenSchedule}
            title={`${overdueCount} overdue task${overdueCount === 1 ? "" : "s"}`}
            aria-label={`${overdueCount} overdue tasks`}
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
              <path d="M13.73 21a2 2 0 0 1-3.46 0" />
            </svg>
            <span className="navbar-badge">{overdueCount}</span>
          </button>
        )}

        <div className="navbar-profile-wrapper" ref={menuRef}>
          <button
            type="button"
            className="navbar-profile-trigger"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-expanded={menuOpen}
            aria-haspopup="menu"
            title="Profile & account"
          >
            {avatarUrl ? (
              <img
                src={avatarUrl}
                alt={displayName}
                className="navbar-avatar-img"
              />
            ) : (
              <span className="navbar-avatar-fallback" aria-hidden="true">
                {getInitials(displayName)}
              </span>
            )}

            <span className="navbar-profile-meta">
              <span className="navbar-profile-name">{displayName}</span>
              <span className="navbar-profile-role">{profileRole}</span>
            </span>

            <svg
              className={`navbar-chevron ${menuOpen ? "open" : ""}`}
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <polyline points="6 9 12 15 18 9" />
            </svg>
          </button>

          {menuOpen && (
            <div className="navbar-dropdown" role="menu">
              <div className="navbar-dropdown-header">
                <strong>{displayName}</strong>
                {displayEmail && <span>{displayEmail}</span>}
              </div>

              <button
                type="button"
                role="menuitem"
                className="navbar-dropdown-item"
                onClick={() => triggerAction(onOpenProfile)}
              >
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                  <circle cx="12" cy="7" r="4" />
                </svg>
                <span>View & Edit Profile</span>
              </button>

              {typeof onOpenCreateWorkspace === "function" && (
                <button
                  type="button"
                  role="menuitem"
                  className="navbar-dropdown-item"
                  onClick={() => triggerAction(onOpenCreateWorkspace)}
                >
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
                    <line x1="12" y1="8" x2="12" y2="16" />
                    <line x1="8" y1="12" x2="16" y2="12" />
                  </svg>
                  <span>Create Workspace</span>
                </button>
              )}

              {typeof onOpenTeam === "function" && (
                <button
                  type="button"
                  role="menuitem"
                  className="navbar-dropdown-item"
                  onClick={() => triggerAction(onOpenTeam)}
                >
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                    <circle cx="9" cy="7" r="4" />
                    <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
                    <path d="M16 3.13a4 4 0 0 1 0 7.75" />
                  </svg>
                  <span>Team Members</span>
                </button>
              )}

              {typeof onOpenSettings === "function" && (
                <button
                  type="button"
                  role="menuitem"
                  className="navbar-dropdown-item"
                  onClick={() => triggerAction(onOpenSettings)}
                >
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <circle cx="12" cy="12" r="3" />
                    <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
                  </svg>
                  <span>Settings</span>
                </button>
              )}

              {typeof onLogout === "function" && (
                <>
                  <div className="navbar-dropdown-divider" role="separator" />
                  <button
                    type="button"
                    role="menuitem"
                    className="navbar-dropdown-item danger"
                    onClick={() => triggerAction(onLogout)}
                  >
                    <svg
                      width="16"
                      height="16"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                      <polyline points="16 17 21 12 16 7" />
                      <line x1="21" y1="12" x2="9" y2="12" />
                    </svg>
                    <span>Sign Out</span>
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </header>
  );
}

export default Navbar;