import { useState, useEffect } from "react";

export default function InstitutionalOnboarding({
  user,
  pendingInvites = [],
  onAcceptInvite,
  onDeclineInvite,
  profileName = "",
  setProfileName,
  profileRole = "Member",
  setProfileRole,
  profileBio = "",
  setProfileBio,
  onCompleteOnboarding,
  isSaving = false,
  allowedDomains = [],
}) {
  const [department, setDepartment] = useState(profileBio || "");
  const [localError, setLocalError] = useState("");
  const [busyInviteId, setBusyInviteId] = useState(null);

  useEffect(() => {
    if (typeof profileBio === "string") {
      setDepartment(profileBio);
    }
  }, [profileBio]);

  const userEmail = (user?.email || "").toLowerCase();
  const domain = userEmail.includes("@") ? userEmail.split("@")[1] : "";
  const normalizedAllowedDomains = allowedDomains.map((d) => d.toLowerCase());
  const domainAllowed =
    normalizedAllowedDomains.length === 0 ||
    normalizedAllowedDomains.includes(domain);

  const handleAccept = async (invite) => {
    setLocalError("");
    setBusyInviteId(invite.id);
    try {
      await onAcceptInvite?.(invite);
    } catch (err) {
      setLocalError(err?.message || "Could not accept invitation.");
    } finally {
      setBusyInviteId(null);
    }
  };

  const handleDecline = async (invite) => {
    setLocalError("");
    setBusyInviteId(invite.id);
    try {
      await onDeclineInvite?.(invite);
    } catch (err) {
      setLocalError(err?.message || "Could not decline invitation.");
    } finally {
      setBusyInviteId(null);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLocalError("");

    if (!domainAllowed) {
      setLocalError(
        `Please use an approved institutional email domain (${allowedDomains.join(
          ", "
        )}).`
      );
      return;
    }

    const trimmedName = profileName.trim();
    if (!trimmedName) {
      setLocalError("Please enter your full name.");
      return;
    }

    const trimmedDept = department.trim();
    setProfileBio?.(trimmedDept);

    await onCompleteOnboarding?.({
      displayName: trimmedName,
      role: (profileRole || "Member").trim() || "Member",
      department: trimmedDept,
      bio: trimmedDept,
    });
  };

  return (
    <div className="overview-side-stack">
      {pendingInvites.length > 0 && (
        <section
          className="overview-panel"
          aria-label="Pending workspace invitations"
        >
          <div className="panel-header">
            <h2>Pending Workspace Invitations</h2>
            <span className="muted-text">{pendingInvites.length} pending</span>
          </div>

          <div className="priority-queue-list">
            {pendingInvites.map((invite) => {
              const isBusy = busyInviteId === invite.id;
              return (
                <div key={invite.id} className="queue-item">
                  <div className="queue-item-main">
                    <div>
                      <strong>
                        {invite.workspaceName || "Institutional Workspace"}
                      </strong>
                      <span className="queue-due">
                        Role: {(invite.role || "member").toUpperCase()}
                        {invite.invitedBy ? ` · Invited by ${invite.invitedBy}` : ""}
                      </span>
                    </div>
                  </div>

                  <div className="queue-item-actions">
                    <button
                      type="button"
                      className="primary-action-btn"
                      disabled={isBusy}
                      onClick={() => handleAccept(invite)}
                    >
                      {isBusy ? "Joining..." : "Accept Invite"}
                    </button>
                    <button
                      type="button"
                      className="secondary-action-btn"
                      disabled={isBusy}
                      onClick={() => handleDecline(invite)}
                    >
                      Decline
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      <section
        className="overview-panel"
        aria-label="Institutional profile onboarding"
      >
        <div className="panel-header">
          <div>
            <h2>Institutional Onboarding</h2>
            <p className="muted-text">
              Signed in as {user?.email || "member"}
              {domain ? ` · Domain: @${domain}` : ""}
            </p>
          </div>
        </div>

        {localError && (
          <div className="error-banner" role="alert">
            <span>{localError}</span>
          </div>
        )}

        <form className="task-form" onSubmit={handleSubmit}>
          <div className="task-form-row">
            <input
              type="text"
              placeholder="Full name"
              value={profileName}
              onChange={(e) => setProfileName?.(e.target.value)}
              aria-label="Full name"
              required
            />

            <input
              type="text"
              placeholder="Department / Faculty / Unit"
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              aria-label="Department or unit"
            />

            <input
              type="text"
              placeholder="Title or Role (e.g. Coordinator, Lead)"
              value={profileRole}
              onChange={(e) => setProfileRole?.(e.target.value)}
              aria-label="Role or title"
            />
          </div>

          <button
            type="submit"
            className="primary-action-btn"
            disabled={isSaving}
          >
            {isSaving ? "Saving Profile..." : "Save & Continue"}
          </button>
        </form>
      </section>
    </div>
  );
}