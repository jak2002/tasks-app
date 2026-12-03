import { useState, useEffect } from "react";

function getMemberInitials(member) {
  const source = (member?.name || member?.email || "TM").trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "TM";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function normalizeRoleLabel(role) {
  const lower = (role || "member").toLowerCase();
  if (lower === "owner") return "Owner";
  if (lower === "admin") return "Admin";
  return "Member";
}

export default function TeamModal({
  isOpen = false,
  onClose,
  teamMembers = [],
  onInviteMember,
  onRemoveMember,
  onUpdateMemberRole,
  canManageTeam = false,
  isOwner = false,
  currentUserRole = "member",
  workspaceName = "Default Workspace",
}) {
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [role, setRole] = useState("member");
  const [formError, setFormError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      setEmail("");
      setName("");
      setRole("member");
      setFormError("");
      setIsSubmitting(false);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleInviteSubmit = async (e) => {
    e.preventDefault();
    if (!canManageTeam) {
      setFormError("Only workspace Owners and Admins can invite members.");
      return;
    }

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setFormError("Please enter a team member email address.");
      return;
    }

    setIsSubmitting(true);
    setFormError("");

    try {
      await onInviteMember?.({
        email: trimmedEmail,
        name: name.trim(),
        role,
      });
      setEmail("");
      setName("");
      setRole("member");
    } catch (err) {
      setFormError(err?.message || "Could not invite team member.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRoleChange = async (memberId, nextRole) => {
    if (!canManageTeam || !onUpdateMemberRole) return;
    setFormError("");
    try {
      await onUpdateMemberRole(memberId, nextRole);
    } catch (err) {
      setFormError(err?.message || "Could not update member role.");
    }
  };

  const handleRemove = async (memberId) => {
    if (!canManageTeam || !onRemoveMember) return;
    setFormError("");
    try {
      await onRemoveMember(memberId);
    } catch (err) {
      setFormError(err?.message || "Could not remove member.");
    }
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="team-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose?.();
        }
      }}
    >
      <div className="modal-card team-modal-card">
        <div className="panel-header">
          <div>
            <h2 id="team-modal-title">Team &amp; Permissions</h2>
            <p className="muted-text">
              {workspaceName} · Your role:{" "}
              <strong>{normalizeRoleLabel(currentUserRole)}</strong>
            </p>
          </div>
          <button
            type="button"
            className="secondary-action-btn"
            onClick={() => onClose?.()}
            aria-label="Close team modal"
          >
            Close
          </button>
        </div>

        {!canManageTeam && (
          <div className="error-banner" role="status">
            <span>
              View-only access: Only workspace Owners and Admins can invite
              members, change roles, or remove members.
            </span>
          </div>
        )}

        {formError && (
          <div className="error-banner" role="alert">
            <span>{formError}</span>
            <button type="button" onClick={() => setFormError("")}>
              ×
            </button>
          </div>
        )}

        {canManageTeam && (
          <form onSubmit={handleInviteSubmit} className="auth-form">
            <div className="form-group">
              <label htmlFor="team-member-email">Invite by Email</label>
              <input
                id="team-member-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="colleague@company.com"
                disabled={isSubmitting}
                required
              />
            </div>

            <div className="form-group">
              <label htmlFor="team-member-name">Display Name (Optional)</label>
              <input
                id="team-member-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Jane Doe"
                disabled={isSubmitting}
              />
            </div>

            <div className="form-group">
              <label htmlFor="team-member-role">Role</label>
              <select
                id="team-member-role"
                value={role}
                onChange={(e) => setRole(e.target.value)}
                disabled={isSubmitting}
              >
                <option value="member">Member</option>
                <option value="admin">Admin</option>
              </select>
            </div>

            <div className="form-actions">
              <button
                type="submit"
                className="primary-action-btn"
                disabled={isSubmitting}
              >
                {isSubmitting ? "Inviting..." : "Add Member"}
              </button>
            </div>
          </form>
        )}

        <div className="team-members-section">
          <h3>Workspace Members ({teamMembers.length})</h3>

          {teamMembers.length === 0 ? (
            <p className="muted-text">No additional team members added yet.</p>
          ) : (
            <div className="priority-queue-list">
              {teamMembers.map((member) => {
                const normalizedMemberRole = (
                  member.role || "member"
                ).toLowerCase();
                const isMemberOwner = normalizedMemberRole === "owner";

                return (
                  <div key={member.id} className="queue-item">
                    <div className="queue-item-main">
                      <span className="kanban-assignee-badge">
                        {getMemberInitials(member)}
                      </span>
                      <div>
                        <strong>{member.name || member.email}</strong>
                        <span className="queue-due">
                          {member.email} · {member.uid ? "Active" : "Pending invite"}
                        </span>
                      </div>
                    </div>

                    <div className="queue-item-actions">
                      {isMemberOwner ? (
                        <span className="priority-pill">Owner</span>
                      ) : canManageTeam ? (
                        <select
                          aria-label={`Role for ${member.name || member.email}`}
                          value={
                            normalizedMemberRole === "admin" ? "admin" : "member"
                          }
                          onChange={(e) =>
                            handleRoleChange(member.id, e.target.value)
                          }
                        >
                          <option value="member">Member</option>
                          <option value="admin">Admin</option>
                        </select>
                      ) : (
                        <span className="muted-text">
                          {normalizeRoleLabel(normalizedMemberRole)}
                        </span>
                      )}

                      {canManageTeam && !isMemberOwner && (
                        <button
                          type="button"
                          className="secondary-action-btn"
                          onClick={() => handleRemove(member.id)}
                          title={
                            isOwner
                              ? "Remove member from workspace"
                              : "Remove member"
                          }
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}