import { useState, useEffect } from "react";

function getInitials(label = "") {
  const parts = label.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "U";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export default function UserProfile({
  user,
  profileName = "",
  setProfileName,
  profilePhoto = "",
  setProfilePhoto,
  profileRole = "Member",
  setProfileRole,
  profileDepartment = "",
  setProfileDepartment,
  profileBio = "",
  setProfileBio,
  personalMode = false,
  onTogglePersonalMode,
  profileNotice = "",
  isSavingProfile = false,
  onSaveProfile,
  totalTasks = 0,
  completedCount = 0,
  workspaceCount = 1,
}) {
  const [departmentDraft, setDepartmentDraft] = useState(
    profileDepartment || profileBio || ""
  );

  useEffect(() => {
    setDepartmentDraft(profileDepartment || profileBio || "");
  }, [profileDepartment, profileBio]);

  const displayName =
    profileName || user?.displayName || user?.email?.split("@")[0] || "Developer";
  const displayEmail = user?.email || "";
  const completionRate =
    totalTasks > 0 ? Math.round((completedCount / totalTasks) * 100) : 0;

  const handleDepartmentChange = (value) => {
    setDepartmentDraft(value);
    setProfileDepartment?.(value);
    setProfileBio?.(value);
  };

  const handleFormSubmit = async (e) => {
    e.preventDefault();
    const trimmedDept = departmentDraft.trim();
    setProfileDepartment?.(trimmedDept);
    setProfileBio?.(trimmedDept);
    await onSaveProfile?.(e, { department: trimmedDept, bio: trimmedDept });
  };

  return (
    <section className="overview-panel" aria-label="User Profile">
      <div className="panel-header">
        <div className="profile-header-identity">
          {profilePhoto ? (
            <img
              src={profilePhoto}
              alt={displayName}
              className="profile-avatar-lg"
            />
          ) : (
            <span className="profile-avatar-fallback-lg" aria-hidden="true">
              {getInitials(displayName)}
            </span>
          )}
          <div>
            <h2>{displayName}</h2>
            <p className="muted-text">
              {displayEmail}
              {departmentDraft ? ` · ${departmentDraft}` : ""}
              {personalMode ? " · Personal Mode" : ""}
            </p>
          </div>
        </div>
        <span className="priority-pill low">{profileRole || "Member"}</span>
      </div>

      <div className="priority-queue-list" style={{ marginBottom: "18px" }}>
        <div className="reminder-card">
          <strong>Workspaces</strong>
          <span>{workspaceCount}</span>
        </div>
        <div className="reminder-card">
          <strong>Completed Items</strong>
          <span>
            {completedCount}/{totalTasks} ({completionRate}%)
          </span>
        </div>
      </div>

      {profileNotice && (
        <div className="info-banner" role="status">
          <span>{profileNotice}</span>
        </div>
      )}

      <form className="task-form" onSubmit={handleFormSubmit}>
        <div className="task-form-row">
          <input
            type="text"
            placeholder="Full / Display Name"
            value={profileName}
            onChange={(e) => setProfileName?.(e.target.value)}
            aria-label="Full or display name"
          />

          <input
            type="text"
            placeholder="Department / Faculty / Unit (optional)"
            value={departmentDraft}
            onChange={(e) => handleDepartmentChange(e.target.value)}
            aria-label="Department"
          />

          <input
            type="text"
            placeholder="Title or Role (e.g. Coordinator, Developer)"
            value={profileRole}
            onChange={(e) => setProfileRole?.(e.target.value)}
            aria-label="Role or title"
          />

          <input
            type="url"
            placeholder="Avatar URL (https://...)"
            value={profilePhoto}
            onChange={(e) => setProfilePhoto?.(e.target.value)}
            aria-label="Avatar URL"
          />
        </div>

        <textarea
          rows={3}
          placeholder="Department notes or personal focus bio (optional)..."
          value={departmentDraft}
          onChange={(e) => handleDepartmentChange(e.target.value)}
          aria-label="Department and bio notes"
        />

        <label className="subtask-row">
          <input
            type="checkbox"
            checked={Boolean(personalMode)}
            onChange={(e) => onTogglePersonalMode?.(e.target.checked)}
          />
          <span>
            <strong>Personal Mode</strong> — Hide team & institutional
            onboarding prompts for solo use
          </span>
        </label>

        <button
          type="submit"
          className="primary-action-btn"
          disabled={isSavingProfile}
        >
          {isSavingProfile ? "Saving Profile..." : "Save Profile"}
        </button>
      </form>
    </section>
  );
}