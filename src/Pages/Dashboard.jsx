import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { onAuthStateChanged, signOut, updateProfile } from "firebase/auth";
import {
  collection,
  addDoc,
  getDocs,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  doc,
  query,
  where,
  orderBy,
  limit,
  writeBatch,
  arrayUnion,
  arrayRemove,
  onSnapshot,
} from "firebase/firestore";

import { auth, db } from "../firebase/config";
import Navbar from "../Components/Navbar";
import TaskForm from "../Components/TaskForm";
import TaskCard from "../Components/TaskCard";
import SearchBar from "../Components/SearchBar";
import Filter from "../Components/Filter";
import ThemeToggle from "../Components/ThemeToggle";
import SortTasks from "../Components/SortTasks";
import Sidebar from "../Components/Sidebar";
import TaskCharts from "../Components/TaskCharts";
import KanbanBoard from "../Components/KanbanBoard";
import TeamModal from "../Components/TeamModal";
import UserProfile from "../Components/UserProfile";
import InstitutionalOnboarding from "../Components/InstitutionalOnboarding";
import ErrorBoundary from "../Components/ErrorBoundary";

import "../App.css";

const STORAGE_KEYS = {
  theme: "taskflow_theme_v1",
  sidebarCollapsed: "taskflow_sidebar_collapsed_v1",
  dashboardPrefs: "taskflow_dashboard_prefs_v1",
};

const TASKS_PAGE_SIZE = 150;
const ACTIVITIES_LIMIT = 50;

// Leave empty to allow any domain, or add institutional domains like ["institution.ac.ke"]
const ALLOWED_INSTITUTION_DOMAINS = [];

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const PERSONAL_PROJECT_TEMPLATES = [
  { name: "Coding & Apps", key: "DEV" },
  { name: "Training & Fitness", key: "TRN" },
  { name: "Study & Courses", key: "STU" },
  { name: "Life & Admin", key: "ADM" },
];

const PRIORITY_ORDER = {
  High: 3,
  Medium: 2,
  Low: 1,
};

const ISSUE_TYPES = ["Task", "Bug", "Story", "Epic"];
const QUICK_FILTERS = ["All", "My Tasks", "Watching", "Due Today", "Overdue"];

const WIDGET_META = {
  priorityQueue: { id: "priorityQueue", label: "Priority Queue" },
  deadlinesAndBlockers: {
    id: "deadlinesAndBlockers",
    label: "Deadlines & Blockers",
  },
  watching: { id: "watching", label: "Watching" },
  recentActivity: { id: "recentActivity", label: "Recent Activity" },
};

const DEFAULT_WIDGET_ORDER = [
  "priorityQueue",
  "deadlinesAndBlockers",
  "watching",
  "recentActivity",
];

const DEFAULT_DASHBOARD_PREFS = {
  defaultView: "dashboard",
  personalMode: false,
  widgetOrder: DEFAULT_WIDGET_ORDER,
  visibleWidgets: {
    priorityQueue: true,
    deadlinesAndBlockers: true,
    watching: true,
    recentActivity: true,
  },
};

const VIEW_TITLES = {
  dashboard: {
    title: "Dashboard Overview",
    subtitle: "Your personalized workspace summary, blockers, and deadlines",
  },
  "my-work": {
    title: "My Work Across Workspaces",
    subtitle: "Everything assigned to you across all workspaces in one view",
  },
  tasks: {
    title: "Work Items",
    subtitle: "Search, filter, and manage issues, tasks, and dependencies",
  },
  board: {
    title: "Sprint & Status Board",
    subtitle: "Move work across To Do, In Progress, and Done",
  },
  calendar: {
    title: "Timeline & Due Dates",
    subtitle: "Chronological roadmap, milestones, and schedule dependencies",
  },
  analytics: {
    title: "Workspace Analytics",
    subtitle: "Completion trends, distribution, and workload metrics",
  },
  archive: {
    title: "Archived Items",
    subtitle: "Review, restore, or permanently remove archived work items",
  },
  profile: {
    title: "User Profile",
    subtitle:
      "Manage your identity, department, personal mode, avatar, and role",
  },
  settings: {
    title: "Workspace Settings",
    subtitle:
      "Manage personal mode, project templates, appearance, logs, and session",
  },
};

function normalizeDashboardPrefs(rawPrefs = {}) {
  const incomingOrder = Array.isArray(rawPrefs.widgetOrder)
    ? rawPrefs.widgetOrder
    : [];
  const mergedOrder = [
    ...incomingOrder.filter((id) => DEFAULT_WIDGET_ORDER.includes(id)),
    ...DEFAULT_WIDGET_ORDER.filter((id) => !incomingOrder.includes(id)),
  ];

  return {
    defaultView:
      typeof rawPrefs.defaultView === "string" && VIEW_TITLES[rawPrefs.defaultView]
        ? rawPrefs.defaultView
        : DEFAULT_DASHBOARD_PREFS.defaultView,
    personalMode: Boolean(rawPrefs.personalMode),
    widgetOrder: mergedOrder,
    visibleWidgets: {
      ...DEFAULT_DASHBOARD_PREFS.visibleWidgets,
      ...(rawPrefs.visibleWidgets || {}),
    },
  };
}

function readLocalDashboardPrefs() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.dashboardPrefs);
    if (!raw) return DEFAULT_DASHBOARD_PREFS;
    return normalizeDashboardPrefs(JSON.parse(raw));
  } catch {
    return DEFAULT_DASHBOARD_PREFS;
  }
}

function formatActivityTime(isoString) {
  if (!isoString) return "";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;

  const diffSeconds = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diffSeconds < 60) return "Just now";
  if (diffSeconds < 3600) return `${Math.floor(diffSeconds / 60)}m ago`;
  if (diffSeconds < 86400) return `${Math.floor(diffSeconds / 3600)}h ago`;

  return date.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function getInitials(label = "") {
  const parts = label.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "U";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function isValidAvatarUrl(url) {
  if (!url) return true;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function isSameCalendarDay(dateA, dateB) {
  return (
    dateA.getFullYear() === dateB.getFullYear() &&
    dateA.getMonth() === dateB.getMonth() &&
    dateA.getDate() === dateB.getDate()
  );
}

function normalizeRole(roleValue) {
  const lowered = (roleValue || "").toLowerCase();
  if (lowered === "owner" || lowered === "admin" || lowered === "member") {
    return lowered;
  }
  return "member";
}

function buildProjectKey(name = "") {
  const cleaned = name.replace(/[^a-zA-Z]/g, "").toUpperCase();
  return (cleaned.slice(0, 3) || "TF").padEnd(2, "X");
}

function DashboardContent() {
  const navigate = useNavigate();
  const toolbarSearchRef = useRef(null);
  const initialViewAppliedRef = useRef(false);

  const [user, setUser] = useState(() => auth.currentUser);
  const [tasks, setTasks] = useState([]);
  const [myCrossWorkspaceTasks, setMyCrossWorkspaceTasks] = useState([]);
  const [taskLimit, setTaskLimit] = useState(TASKS_PAGE_SIZE);
  const [activities, setActivities] = useState([]);
  const [workspaces, setWorkspaces] = useState([]);
  const [activeWorkspaceId, setActiveWorkspaceId] = useState(null);
  const [projects, setProjects] = useState([]);
  const [activeProjectId, setActiveProjectId] = useState("all");
  const [newProjectName, setNewProjectName] = useState("");
  const [isSeedingTemplates, setIsSeedingTemplates] = useState(false);
  const [teamMembers, setTeamMembers] = useState([]);
  const [pendingInvites, setPendingInvites] = useState([]);
  const [onboardingCompleted, setOnboardingCompleted] = useState(true);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const [confirmDeleteArchived, setConfirmDeleteArchived] = useState(false);
  const [confirmDeleteWorkspace, setConfirmDeleteWorkspace] = useState(false);

  // Per-user dashboard customization state
  const [dashboardPrefs, setDashboardPrefs] = useState(() =>
    readLocalDashboardPrefs()
  );
  const [isCustomizingDashboard, setIsCustomizingDashboard] = useState(false);

  // Create workspace modal state
  const [showWorkspaceModal, setShowWorkspaceModal] = useState(false);
  const [newWorkspaceName, setNewWorkspaceName] = useState("");
  const [isCreatingWorkspace, setIsCreatingWorkspace] = useState(false);

  // Undo toast state for delete / archive
  const [undoAction, setUndoAction] = useState(null);

  // Task comments, subtasks & dependencies inside task detail drawer
  const [selectedTaskId, setSelectedTaskId] = useState(null);
  const [newSubtaskTitle, setNewSubtaskTitle] = useState("");
  const [newCommentText, setNewCommentText] = useState("");
  const [blockerTaskId, setBlockerTaskId] = useState("");

  // User profile state (Firebase Auth + Firestore users/{uid})
  const [profileName, setProfileName] = useState("");
  const [profilePhoto, setProfilePhoto] = useState("");
  const [profileRole, setProfileRole] = useState("Member");
  const [profileDepartment, setProfileDepartment] = useState("");
  const [profileBio, setProfileBio] = useState("");
  const [profileNotice, setProfileNotice] = useState("");
  const [isSavingProfile, setIsSavingProfile] = useState(false);

  const [activeView, setActiveView] = useState(
    () => readLocalDashboardPrefs().defaultView || "dashboard"
  );
  const [tasksLayout, setTasksLayout] = useState("list");
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(() => {
    try {
      return localStorage.getItem(STORAGE_KEYS.sidebarCollapsed) === "true";
    } catch {
      return false;
    }
  });
  const [showQuickCreate, setShowQuickCreate] = useState(false);
  const [showTeamModal, setShowTeamModal] = useState(false);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("All");
  const [issueTypeFilter, setIssueTypeFilter] = useState("All");
  const [quickFilter, setQuickFilter] = useState("All");
  const [sortBy, setSortBy] = useState("Newest");
  const [activityFilter, setActivityFilter] = useState("All");
  const [theme, setTheme] = useState(() => {
    try {
      return localStorage.getItem(STORAGE_KEYS.theme) === "dark"
        ? "dark"
        : "light";
    } catch {
      return "light";
    }
  });
  const [editingTask, setEditingTask] = useState(null);
  const [showArchived, setShowArchived] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.theme, theme);
    } catch {
      // Ignore storage errors
    }
  }, [theme]);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEYS.sidebarCollapsed,
        String(isSidebarCollapsed)
      );
    } catch {
      // Ignore storage errors
    }
  }, [isSidebarCollapsed]);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEYS.dashboardPrefs,
        JSON.stringify(dashboardPrefs)
      );
    } catch {
      // Ignore storage errors
    }
  }, [dashboardPrefs]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      if (!currentUser) {
        navigate("/login", { replace: true });
        return;
      }
      initialViewAppliedRef.current = false;
      setUser(currentUser);
      setProfileName(currentUser.displayName || "");
      setProfilePhoto(currentUser.photoURL || "");
    });

    return () => unsubscribe();
  }, [navigate]);

  useEffect(() => {
    if (!undoAction) return;
    const timer = setTimeout(() => setUndoAction(null), 8000);
    return () => clearTimeout(timer);
  }, [undoAction]);

  useEffect(() => {
    setTaskLimit(TASKS_PAGE_SIZE);
    setActiveProjectId("all");
    setConfirmDeleteWorkspace(false);
    setConfirmDeleteArchived(false);
  }, [activeWorkspaceId]);

  const persistDashboardPrefs = useCallback(
    async (nextPrefs) => {
      const normalized = normalizeDashboardPrefs(nextPrefs);
      setDashboardPrefs(normalized);

      try {
        localStorage.setItem(
          STORAGE_KEYS.dashboardPrefs,
          JSON.stringify(normalized)
        );
      } catch {
        // Ignore storage errors
      }

      if (!user?.uid) return;

      try {
        await setDoc(
          doc(db, "users", user.uid),
          {
            uid: user.uid,
            dashboardPreferences: normalized,
            updatedAt: new Date().toISOString(),
          },
          { merge: true }
        );
      } catch (error) {
        console.error("Failed to save dashboard preferences:", error);
      }
    },
    [user]
  );

  const handleTogglePersonalMode = useCallback(
    (enabled) => {
      persistDashboardPrefs({
        ...dashboardPrefs,
        personalMode: Boolean(enabled),
      });
    },
    [dashboardPrefs, persistDashboardPrefs]
  );

  const handleToggleDashboardWidget = useCallback(
    (widgetId) => {
      const nextPrefs = {
        ...dashboardPrefs,
        visibleWidgets: {
          ...dashboardPrefs.visibleWidgets,
          [widgetId]: !dashboardPrefs.visibleWidgets?.[widgetId],
        },
      };
      persistDashboardPrefs(nextPrefs);
    },
    [dashboardPrefs, persistDashboardPrefs]
  );

  const handleMoveDashboardWidget = useCallback(
    (widgetId, direction) => {
      const currentOrder = [...dashboardPrefs.widgetOrder];
      const idx = currentOrder.indexOf(widgetId);
      if (idx === -1) return;
      const targetIdx = direction === "up" ? idx - 1 : idx + 1;
      if (targetIdx < 0 || targetIdx >= currentOrder.length) return;

      const [moved] = currentOrder.splice(idx, 1);
      currentOrder.splice(targetIdx, 0, moved);

      persistDashboardPrefs({
        ...dashboardPrefs,
        widgetOrder: currentOrder,
      });
    },
    [dashboardPrefs, persistDashboardPrefs]
  );

  const handleResetDashboardPrefs = useCallback(() => {
    persistDashboardPrefs(DEFAULT_DASHBOARD_PREFS);
  }, [persistDashboardPrefs]);

  const focusSearchInput = useCallback(() => {
    setActiveView("tasks");
    setShowArchived(false);
    setFilter("All");
    requestAnimationFrame(() => {
      const input =
        toolbarSearchRef.current?.querySelector("input") ||
        document.querySelector(
          'input[type="search"], input[placeholder*="Search" i]'
        );
      if (input) {
        input.focus();
        input.select?.();
      }
    });
  }, []);

  useEffect(() => {
    const handleKeyDown = (event) => {
      const targetTag = event.target?.tagName;
      const isTyping =
        targetTag === "INPUT" ||
        targetTag === "TEXTAREA" ||
        targetTag === "SELECT" ||
        event.target?.isContentEditable;

      if (event.key === "Escape") {
        setShowQuickCreate(false);
        setShowTeamModal(false);
        setShowWorkspaceModal(false);
        setSelectedTaskId(null);
        setIsCustomizingDashboard(false);
        setConfirmDeleteArchived(false);
        setConfirmDeleteWorkspace(false);
        return;
      }

      if (
        (event.ctrlKey || event.metaKey) &&
        event.key.toLowerCase() === "k"
      ) {
        event.preventDefault();
        focusSearchInput();
        return;
      }

      if (!isTyping && event.key === "/") {
        event.preventDefault();
        focusSearchInput();
        return;
      }

      if (!isTyping && (event.key === "n" || event.key === "N")) {
        event.preventDefault();
        setEditingTask(null);
        setShowQuickCreate((prev) => !prev);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [focusSearchInput]);

  const loadWorkspacesAndProfile = useCallback(async (uid, userEmail) => {
    setIsLoading(true);
    setErrorMessage("");

    try {
      const userProfilePromise = getDoc(doc(db, "users", uid));
      const ownedWorkspacesQ = query(
        collection(db, "workspaces"),
        where("ownerId", "==", uid)
      );
      const memberWorkspacesQ = query(
        collection(db, "workspaces"),
        where("memberIds", "array-contains", uid)
      );

      const [userProfileSnap, ownedWsSnap, memberWsSnap] = await Promise.all([
        userProfilePromise,
        getDocs(ownedWorkspacesQ),
        getDocs(memberWorkspacesQ),
      ]);

      let hasCompletedOnboarding = false;
      if (userProfileSnap.exists()) {
        const profileData = userProfileSnap.data();
        const savedDepartment =
          profileData.department || profileData.bio || "";
        hasCompletedOnboarding = Boolean(
          profileData.onboardingCompleted ||
            profileData.displayName ||
            savedDepartment ||
            profileData.dashboardPreferences?.personalMode
        );
        if (profileData.role) setProfileRole(profileData.role);
        if (savedDepartment) {
          setProfileDepartment(savedDepartment);
          setProfileBio(savedDepartment);
        } else if (typeof profileData.bio === "string") {
          setProfileDepartment(profileData.bio);
          setProfileBio(profileData.bio);
        }
        if (profileData.displayName) {
          setProfileName((prev) => prev || profileData.displayName);
        }
        if (profileData.photoURL) {
          setProfilePhoto((prev) => prev || profileData.photoURL);
        }
        if (profileData.dashboardPreferences) {
          const normalizedPrefs = normalizeDashboardPrefs(
            profileData.dashboardPreferences
          );
          setDashboardPrefs(normalizedPrefs);
          if (!initialViewAppliedRef.current) {
            initialViewAppliedRef.current = true;
            setActiveView(normalizedPrefs.defaultView);
            setShowArchived(normalizedPrefs.defaultView === "archive");
          }
        }
      }
      setOnboardingCompleted(hasCompletedOnboarding);

      const workspaceMap = new Map();
      [...ownedWsSnap.docs, ...memberWsSnap.docs].forEach((d) => {
        workspaceMap.set(d.id, { id: d.id, ...d.data() });
      });

      let invites = [];
      if (userEmail) {
        const inviteQ = query(
          collection(db, "teamMembers"),
          where("email", "==", userEmail.toLowerCase()),
          where("uid", "==", null)
        );
        const inviteSnap = await getDocs(inviteQ);
        invites = await Promise.all(
          inviteSnap.docs.map(async (invDoc) => {
            const invData = invDoc.data();
            let workspaceName =
              invData.workspaceName || "Institutional Workspace";
            if (!invData.workspaceName && invData.workspaceId) {
              try {
                const wsDoc = await getDoc(
                  doc(db, "workspaces", invData.workspaceId)
                );
                if (wsDoc.exists()) {
                  workspaceName = wsDoc.data().name || workspaceName;
                }
              } catch {
                // Keep fallback workspace label
              }
            }
            return {
              id: invDoc.id,
              ...invData,
              workspaceName,
            };
          })
        );
      }
      setPendingInvites(invites);

      let userWorkspaces = Array.from(workspaceMap.values());
      let currentWsId = userWorkspaces[0]?.id || null;

      if (!currentWsId && invites.length === 0) {
        const defaultWs = {
          name: "Default Workspace",
          ownerId: uid,
          memberIds: [uid],
          memberEmails: userEmail ? [userEmail.toLowerCase()] : [],
          rolesByUid: { [uid]: "owner" },
          createdAt: new Date().toISOString(),
        };
        const wsRef = await addDoc(collection(db, "workspaces"), defaultWs);
        const createdWs = { id: wsRef.id, ...defaultWs };
        userWorkspaces = [createdWs];
        currentWsId = createdWs.id;
      }

      setWorkspaces(userWorkspaces);
      setActiveWorkspaceId((prev) =>
        prev && workspaceMap.has(prev) ? prev : currentWsId
      );
    } catch (error) {
      console.error("Failed to load workspaces:", error);
      setErrorMessage(
        error?.message || "Could not load your workspace or profile."
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (user?.uid) {
      loadWorkspacesAndProfile(user.uid, user.email);
    }
  }, [user, loadWorkspacesAndProfile]);

  // Cross-workspace personal listener for work items assigned to current user
  useEffect(() => {
    if (!user?.uid) return;

    const myTasksQ = query(
      collection(db, "tasks"),
      where("assigneeId", "==", user.uid),
      limit(150)
    );

    const unsubMyTasks = onSnapshot(
      myTasksQ,
      (snap) => {
        const loaded = snap.docs
          .map((item) => ({ id: item.id, ...item.data() }))
          .filter((item) => !item.archived);
        setMyCrossWorkspaceTasks(loaded);
      },
      (err) => {
        console.error("Cross-workspace My Work listener error:", err);
      }
    );

    return () => unsubMyTasks();
  }, [user]);

  const workspaceNameMap = useMemo(() => {
    const map = new Map();
    workspaces.forEach((ws) => {
      map.set(ws.id, ws.name || "Workspace");
    });
    return map;
  }, [workspaces]);

  const activeWorkspace = useMemo(
    () => workspaces.find((ws) => ws.id === activeWorkspaceId) || null,
    [workspaces, activeWorkspaceId]
  );

  const currentWorkspaceRole = useMemo(() => {
    if (!user?.uid || !activeWorkspace) return "member";
    if (activeWorkspace.ownerId === user.uid) return "owner";

    const mappedRole = activeWorkspace.rolesByUid?.[user.uid];
    if (mappedRole) {
      return normalizeRole(mappedRole);
    }

    const memberRecord = teamMembers.find((m) => m.uid === user.uid);
    return normalizeRole(memberRecord?.role);
  }, [user, activeWorkspace, teamMembers]);

  const isWorkspaceOwner = currentWorkspaceRole === "owner";
  const canManageTeam =
    currentWorkspaceRole === "owner" || currentWorkspaceRole === "admin";
  const isPersonalMode = Boolean(dashboardPrefs.personalMode);

  const canDeleteTask = useCallback(
    (task) => {
      if (!task || !user?.uid) return false;
      if (canManageTeam) return true;
      return task.userId === user.uid || task.assigneeId === user.uid;
    },
    [canManageTeam, user]
  );

  const handleAcceptInvite = async (invite) => {
    if (!user?.uid || !invite?.id || !invite?.workspaceId) return;
    const claimedRole = normalizeRole(invite.role);

    await updateDoc(doc(db, "teamMembers", invite.id), {
      uid: user.uid,
      role: claimedRole,
      acceptedAt: new Date().toISOString(),
    });

    await updateDoc(doc(db, "workspaces", invite.workspaceId), {
      memberIds: arrayUnion(user.uid),
      [`rolesByUid.${user.uid}`]: claimedRole,
    });

    await loadWorkspacesAndProfile(user.uid, user.email);
    setActiveWorkspaceId(invite.workspaceId);

    await addDoc(collection(db, "activities"), {
      action: `🤝 Accepted invitation as ${
        user.displayName || user.email || "Member"
      } (${claimedRole})`,
      user: user.displayName || user.email || "Member",
      userId: user.uid,
      workspaceId: invite.workspaceId,
      timestamp: new Date().toISOString(),
    });
  };

  const handleDeclineInvite = async (invite) => {
    if (!invite?.id) return;
    await deleteDoc(doc(db, "teamMembers", invite.id));
    setPendingInvites((prev) => prev.filter((item) => item.id !== invite.id));
  };

  const handleCompleteOnboarding = async ({
    displayName,
    role,
    department,
    bio,
  }) => {
    if (!auth.currentUser) return;

    setIsSavingProfile(true);
    setProfileNotice("");
    setErrorMessage("");

    try {
      await updateProfile(auth.currentUser, {
        displayName,
        photoURL: profilePhoto.trim() || null,
      });

      const resolvedDept = (department || bio || "").trim();
      await setDoc(
        doc(db, "users", auth.currentUser.uid),
        {
          uid: auth.currentUser.uid,
          email: auth.currentUser.email || "",
          displayName,
          photoURL: profilePhoto.trim(),
          role: role || "Member",
          department: resolvedDept,
          bio: resolvedDept,
          onboardingCompleted: true,
          dashboardPreferences: normalizeDashboardPrefs(dashboardPrefs),
          updatedAt: new Date().toISOString(),
        },
        { merge: true }
      );

      setUser({
        ...auth.currentUser,
        displayName,
      });
      setProfileName(displayName);
      setProfileRole(role || "Member");
      setProfileDepartment(resolvedDept);
      setProfileBio(resolvedDept);
      setOnboardingCompleted(true);
      setProfileNotice("Institutional profile saved.");
    } catch (error) {
      console.error("Failed to complete onboarding:", error);
      setErrorMessage(
        error?.message || "Could not complete institutional onboarding."
      );
    } finally {
      setIsSavingProfile(false);
    }
  };

  const handleCreateWorkspace = async (e) => {
    e.preventDefault();
    if (!user) return;

    const trimmedName = newWorkspaceName.trim();
    if (!trimmedName) {
      setErrorMessage("Please enter a workspace name.");
      return;
    }

    setIsCreatingWorkspace(true);
    setErrorMessage("");

    const payload = {
      name: trimmedName,
      ownerId: user.uid,
      memberIds: [user.uid],
      memberEmails: user.email ? [user.email.toLowerCase()] : [],
      rolesByUid: { [user.uid]: "owner" },
      createdAt: new Date().toISOString(),
    };

    try {
      const wsRef = await addDoc(collection(db, "workspaces"), payload);
      const created = { id: wsRef.id, ...payload };
      setWorkspaces((prev) => [...prev, created]);
      setActiveWorkspaceId(created.id);
      setNewWorkspaceName("");
      setShowWorkspaceModal(false);
      await addDoc(collection(db, "activities"), {
        action: `🗂️ Created workspace "${trimmedName}"`,
        user: user.displayName || user.email || "Developer",
        userId: user.uid,
        workspaceId: created.id,
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      console.error("Failed to create workspace:", error);
      setErrorMessage(error?.message || "Could not create workspace.");
    } finally {
      setIsCreatingWorkspace(false);
    }
  };

  const handleCreateProject = async (e) => {
    e.preventDefault();
    if (!user || !activeWorkspaceId) return;

    const trimmedName = newProjectName.trim();
    if (!trimmedName) {
      setErrorMessage("Please enter a project name.");
      return;
    }

    const projectPayload = {
      name: trimmedName,
      key: buildProjectKey(trimmedName),
      workspaceId: activeWorkspaceId,
      ownerId: user.uid,
      createdAt: new Date().toISOString(),
    };

    try {
      const ref = await addDoc(collection(db, "projects"), projectPayload);
      setNewProjectName("");
      setActiveProjectId(ref.id);
      await addDoc(collection(db, "activities"), {
        action: `📁 Created project "${trimmedName}" (${projectPayload.key})`,
        user: user.displayName || user.email || "Developer",
        userId: user.uid,
        workspaceId: activeWorkspaceId,
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      console.error("Failed to create project:", error);
      setErrorMessage(error?.message || "Could not create project.");
    }
  };

  const handleCreatePersonalTemplates = async () => {
    if (!user || !activeWorkspaceId) return;

    setIsSeedingTemplates(true);
    setErrorMessage("");

    try {
      const existingKeys = new Set(
        projects.map((p) => (p.key || "").toUpperCase())
      );
      const missing = PERSONAL_PROJECT_TEMPLATES.filter(
        (tpl) => !existingKeys.has(tpl.key)
      );

      if (missing.length === 0) {
        setProfileNotice(
          "All personal project templates (DEV, TRN, STU, ADM) are already in this workspace."
        );
        return;
      }

      const batch = writeBatch(db);
      missing.forEach((tpl) => {
        const projRef = doc(collection(db, "projects"));
        batch.set(projRef, {
          name: tpl.name,
          key: tpl.key,
          workspaceId: activeWorkspaceId,
          ownerId: user.uid,
          createdAt: new Date().toISOString(),
        });
      });

      await batch.commit();
      await addActivity(
        `📁 Added ${missing.length} personal project template${
          missing.length === 1 ? "" : "s"
        }`
      );
    } catch (error) {
      console.error("Failed to seed personal project templates:", error);
      setErrorMessage(
        error?.message || "Could not create personal project templates."
      );
    } finally {
      setIsSeedingTemplates(false);
    }
  };

  useEffect(() => {
    if (!user?.uid || !activeWorkspaceId) return;

    const tasksQ = query(
      collection(db, "tasks"),
      where("workspaceId", "==", activeWorkspaceId),
      orderBy("createdAt", "desc"),
      limit(taskLimit)
    );
    const membersQ = query(
      collection(db, "teamMembers"),
      where("workspaceId", "==", activeWorkspaceId)
    );
    const activitiesQ = query(
      collection(db, "activities"),
      where("workspaceId", "==", activeWorkspaceId),
      orderBy("timestamp", "desc"),
      limit(ACTIVITIES_LIMIT)
    );
    const projectsQ = query(
      collection(db, "projects"),
      where("workspaceId", "==", activeWorkspaceId)
    );

    const unsubTasks = onSnapshot(
      tasksQ,
      (snap) => {
        const loaded = snap.docs.map((item) => ({
          id: item.id,
          ...item.data(),
        }));
        setTasks(loaded);
      },
      (err) => {
        console.error("Tasks listener error:", err);
        setErrorMessage(
          err?.message ||
            "Live task sync encountered an error. Check console for index or rule details."
        );
      }
    );

    const unsubMembers = onSnapshot(
      membersQ,
      (snap) => {
        const loadedMembers = snap.docs.map((item) => ({
          id: item.id,
          ...item.data(),
        }));
        setTeamMembers(loadedMembers);
      },
      (err) => {
        console.error("Members listener error:", err);
      }
    );

    const unsubActivities = onSnapshot(
      activitiesQ,
      (snap) => {
        const loadedActs = snap.docs.map((item) => ({
          id: item.id,
          ...item.data(),
        }));
        setActivities(loadedActs);
      },
      (err) => {
        console.error("Activities listener error:", err);
      }
    );

    const unsubProjects = onSnapshot(
      projectsQ,
      (snap) => {
        const loadedProjects = snap.docs.map((item) => ({
          id: item.id,
          ...item.data(),
        }));
        setProjects(loadedProjects);
      },
      (err) => {
        console.error("Projects listener error:", err);
      }
    );

    return () => {
      unsubTasks();
      unsubMembers();
      unsubActivities();
      unsubProjects();
    };
  }, [user, activeWorkspaceId, taskLimit]);

  useEffect(() => {
    if ("Notification" in window && Notification.permission === "default") {
      Notification.requestPermission();
    }
  }, []);

  const addActivity = useCallback(
    async (action) => {
      if (!user || !activeWorkspaceId) return;

      const activity = {
        action,
        user: user.displayName || user.email || "Developer",
        userId: user.uid,
        workspaceId: activeWorkspaceId,
        timestamp: new Date().toISOString(),
      };

      try {
        await addDoc(collection(db, "activities"), activity);
      } catch (error) {
        console.error("Failed to log activity:", error);
      }
    },
    [user, activeWorkspaceId]
  );

  const handleSaveProfile = async (e, overrides = {}) => {
    e?.preventDefault?.();
    if (!auth.currentUser) return;

    const trimmedName = profileName.trim();
    const trimmedPhoto = profilePhoto.trim();
    const trimmedRole = profileRole.trim() || "Member";
    const resolvedDept = (
      overrides.department ??
      overrides.bio ??
      profileDepartment ??
      profileBio ??
      ""
    ).trim();

    if (!isValidAvatarUrl(trimmedPhoto)) {
      setErrorMessage("Avatar URL must start with https://");
      return;
    }

    setIsSavingProfile(true);
    setProfileNotice("");
    setErrorMessage("");

    try {
      await updateProfile(auth.currentUser, {
        displayName: trimmedName || null,
        photoURL: trimmedPhoto || null,
      });

      await setDoc(
        doc(db, "users", auth.currentUser.uid),
        {
          uid: auth.currentUser.uid,
          email: auth.currentUser.email || "",
          displayName: trimmedName,
          photoURL: trimmedPhoto,
          role: trimmedRole,
          department: resolvedDept,
          bio: resolvedDept,
          onboardingCompleted: true,
          dashboardPreferences: normalizeDashboardPrefs(dashboardPrefs),
          updatedAt: new Date().toISOString(),
        },
        { merge: true }
      );

      setUser({
        ...auth.currentUser,
        displayName: trimmedName || null,
        photoURL: trimmedPhoto || null,
      });
      setProfileDepartment(resolvedDept);
      setProfileBio(resolvedDept);
      setOnboardingCompleted(true);
      setProfileNotice("Profile saved.");
      await addActivity("👤 Updated user profile");
    } catch (error) {
      console.error("Failed to update profile:", error);
      setErrorMessage(error?.message || "Could not update your profile.");
    } finally {
      setIsSavingProfile(false);
    }
  };

  const inviteTeamMember = async ({ email, name, role = "member" }) => {
    if (!user || !activeWorkspaceId) return;

    if (!canManageTeam) {
      setErrorMessage("Only workspace Owners and Admins can invite members.");
      return;
    }

    const normalizedEmail = email.trim().toLowerCase();
    if (!EMAIL_REGEX.test(normalizedEmail)) {
      setErrorMessage("Please enter a valid email address.");
      return;
    }

    const domain = normalizedEmail.split("@")[1];
    if (
      ALLOWED_INSTITUTION_DOMAINS.length > 0 &&
      !ALLOWED_INSTITUTION_DOMAINS.map((d) => d.toLowerCase()).includes(domain)
    ) {
      setErrorMessage(
        `Only institutional emails (${ALLOWED_INSTITUTION_DOMAINS.join(
          ", "
        )}) can be invited.`
      );
      return;
    }

    const alreadyExists = teamMembers.some(
      (m) => m.email?.toLowerCase() === normalizedEmail
    );
    if (alreadyExists) {
      setErrorMessage("That email is already in this workspace.");
      return;
    }

    setErrorMessage("");
    const safeRole =
      normalizeRole(role) === "owner" ? "admin" : normalizeRole(role);
    const derivedName =
      name?.trim() || normalizedEmail.split("@")[0] || "Team Member";

    const memberPayload = {
      workspaceId: activeWorkspaceId,
      workspaceName: activeWorkspace?.name || "Workspace",
      invitedBy: user.displayName || user.email || "Workspace Admin",
      ownerId: user.uid,
      uid: null,
      email: normalizedEmail,
      name: derivedName,
      role: safeRole,
      invitedAt: new Date().toISOString(),
    };

    try {
      await addDoc(collection(db, "teamMembers"), memberPayload);
      await updateDoc(doc(db, "workspaces", activeWorkspaceId), {
        memberEmails: arrayUnion(normalizedEmail),
      });
      await addActivity(`👥 Invited ${derivedName} (${safeRole}) to workspace`);
    } catch (error) {
      console.error("Failed to invite team member:", error);
      setErrorMessage(error?.message || "Could not invite team member.");
    }
  };

  const inviteBulkTeamMembers = async (entries = []) => {
    if (!user || !activeWorkspaceId) return;

    if (!canManageTeam) {
      setErrorMessage("Only workspace Owners and Admins can invite members.");
      return;
    }

    if (!Array.isArray(entries) || entries.length === 0) return;

    const existingEmails = new Set(
      teamMembers
        .map((m) => (m.email || "").trim().toLowerCase())
        .filter(Boolean)
    );
    const allowedSet = new Set(
      ALLOWED_INSTITUTION_DOMAINS.map((d) => d.trim().toLowerCase()).filter(
        Boolean
      )
    );

    const batch = writeBatch(db);
    const newEmails = [];
    let rejectedDomainCount = 0;

    entries.forEach(({ email: rawEmail, name: rawName, role: rawRole }) => {
      const normalizedEmail = (rawEmail || "").trim().toLowerCase();
      if (!EMAIL_REGEX.test(normalizedEmail)) return;
      if (existingEmails.has(normalizedEmail)) return;

      if (allowedSet.size > 0) {
        const domain = normalizedEmail.includes("@")
          ? normalizedEmail.split("@")[1]
          : "";
        if (!allowedSet.has(domain)) {
          rejectedDomainCount += 1;
          return;
        }
      }

      const safeRole =
        normalizeRole(rawRole) === "owner" ? "admin" : normalizeRole(rawRole);
      const derivedName =
        rawName?.trim() || normalizedEmail.split("@")[0] || "Team Member";

      const memberRef = doc(collection(db, "teamMembers"));
      batch.set(memberRef, {
        workspaceId: activeWorkspaceId,
        workspaceName: activeWorkspace?.name || "Workspace",
        invitedBy: user.displayName || user.email || "Workspace Admin",
        ownerId: user.uid,
        uid: null,
        email: normalizedEmail,
        name: derivedName,
        role: safeRole,
        invitedAt: new Date().toISOString(),
      });

      existingEmails.add(normalizedEmail);
      newEmails.push(normalizedEmail);
    });

    if (rejectedDomainCount > 0) {
      setErrorMessage(
        `Skipped ${rejectedDomainCount} address${
          rejectedDomainCount === 1 ? "" : "es"
        } outside approved institutional domains (${ALLOWED_INSTITUTION_DOMAINS.join(
          ", "
        )}).`
      );
    } else {
      setErrorMessage("");
    }

    if (newEmails.length === 0) return;

    try {
      batch.update(doc(db, "workspaces", activeWorkspaceId), {
        memberEmails: arrayUnion(...newEmails),
      });
      await batch.commit();
      await addActivity(
        `👥 Invited ${newEmails.length} institutional member${
          newEmails.length === 1 ? "" : "s"
        }`
      );
    } catch (error) {
      console.error("Failed to invite bulk team members:", error);
      setErrorMessage(error?.message || "Could not send bulk invitations.");
    }
  };

  const updateMemberRole = async (memberId, nextRole) => {
    if (!activeWorkspaceId) return;

    if (!canManageTeam) {
      setErrorMessage(
        "Only workspace Owners and Admins can change member roles."
      );
      return;
    }

    const member = teamMembers.find((m) => m.id === memberId);
    if (!member) return;

    const normalizedNextRole = normalizeRole(nextRole);
    if (
      member.uid === activeWorkspace?.ownerId ||
      activeWorkspace?.rolesByUid?.[member.uid] === "owner" ||
      normalizedNextRole === "owner"
    ) {
      setErrorMessage("Workspace ownership cannot be changed here.");
      return;
    }

    try {
      await updateDoc(doc(db, "teamMembers", member.id), {
        role: normalizedNextRole,
      });

      if (member.uid) {
        await updateDoc(doc(db, "workspaces", activeWorkspaceId), {
          [`rolesByUid.${member.uid}`]: normalizedNextRole,
        });
      }

      await addActivity(
        `🛡️ Set ${member.name || member.email} role to ${normalizedNextRole}`
      );
    } catch (error) {
      console.error("Failed to update member role:", error);
      setErrorMessage(error?.message || "Could not update member role.");
    }
  };

  const removeTeamMember = async (memberId) => {
    if (!canManageTeam) {
      setErrorMessage("Only workspace Owners and Admins can remove members.");
      return;
    }

    const member = teamMembers.find((m) => m.id === memberId);
    if (!member) return;

    if (
      member.uid === activeWorkspace?.ownerId ||
      activeWorkspace?.rolesByUid?.[member.uid] === "owner"
    ) {
      setErrorMessage("The workspace Owner cannot be removed.");
      return;
    }

    try {
      await deleteDoc(doc(db, "teamMembers", member.id));
      if (activeWorkspaceId) {
        const wsUpdates = {};
        if (member.email) {
          wsUpdates.memberEmails = arrayRemove(member.email.toLowerCase());
        }
        if (member.uid) {
          wsUpdates.memberIds = arrayRemove(member.uid);
        }
        if (Object.keys(wsUpdates).length > 0) {
          await updateDoc(doc(db, "workspaces", activeWorkspaceId), wsUpdates);
        }
      }
      await addActivity(`👤 Removed ${member.name || member.email} from team`);
    } catch (error) {
      console.error("Failed to remove team member:", error);
      setErrorMessage(error?.message || "Could not remove team member.");
    }
  };

  const addTask = async (taskData) => {
    if (!user) {
      setErrorMessage("You must be signed in to save tasks.");
      return;
    }
    if (!activeWorkspaceId) {
      setErrorMessage("No active workspace found. Wait for workspace to load.");
      return;
    }

    const trimmedTitle = (taskData.title || "").trim();
    if (!trimmedTitle) {
      setErrorMessage("Task title is required.");
      return;
    }

    setErrorMessage("");
    const selectedProj =
      projects.find((p) => p.id === (taskData.projectId || activeProjectId)) ||
      projects[0] ||
      null;
    const prefix = selectedProj?.key || buildProjectKey(activeWorkspace?.name);
    const nextNumber = 101 + tasks.length;
    const issueKey = taskData.issueKey || `${prefix}-${nextNumber}`;

    const status = taskData.status || (taskData.completed ? "done" : "todo");
    const assigneeId = isPersonalMode
      ? user.uid
      : taskData.assigneeId || user.uid;
    const assigneeEmail =
      assigneeId === user.uid
        ? user.email || ""
        : taskData.assigneeEmail || "";
    const assigneeName =
      assigneeId === user.uid
        ? user.displayName || user.email || "Developer"
        : taskData.assigneeName || assigneeEmail || "Unassigned";

    const payload = {
      ...taskData,
      issueKey,
      issueType: ISSUE_TYPES.includes(taskData.issueType)
        ? taskData.issueType
        : "Task",
      projectId: selectedProj?.id || null,
      projectName: selectedProj?.name || "General",
      title: trimmedTitle,
      workspaceId: activeWorkspaceId,
      userId: user.uid,
      assigneeId,
      assigneeEmail,
      assigneeName,
      status,
      completed: status === "done" || Boolean(taskData.completed),
      subtasks: Array.isArray(taskData.subtasks) ? taskData.subtasks : [],
      comments: Array.isArray(taskData.comments) ? taskData.comments : [],
      blockedBy: Array.isArray(taskData.blockedBy) ? taskData.blockedBy : [],
      watcherIds: Array.isArray(taskData.watcherIds)
        ? Array.from(new Set([...taskData.watcherIds, user.uid]))
        : [user.uid],
      archived: false,
      archivedAt: null,
      createdAt: new Date().toISOString(),
    };

    try {
      await addDoc(collection(db, "tasks"), payload);
      setShowQuickCreate(false);
      await addActivity(
        `✅ Created ${issueKey} "${payload.title}" → ${payload.assigneeName}`
      );
    } catch (error) {
      console.error("Failed to add task:", error);
      setErrorMessage(error?.message || "Could not create task.");
    }
  };

  const updateTask = async (updatedTask) => {
    if (!updatedTask?.id) return;

    const { id, ...fieldsToUpdate } = updatedTask;
    const status =
      fieldsToUpdate.status || (fieldsToUpdate.completed ? "done" : "todo");
    const normalizedTask = {
      ...fieldsToUpdate,
      issueType: ISSUE_TYPES.includes(fieldsToUpdate.issueType)
        ? fieldsToUpdate.issueType
        : "Task",
      workspaceId: fieldsToUpdate.workspaceId || activeWorkspaceId,
      assigneeId: fieldsToUpdate.assigneeId || user?.uid || "",
      assigneeEmail: fieldsToUpdate.assigneeEmail || "",
      assigneeName:
        fieldsToUpdate.assigneeName ||
        user?.displayName ||
        user?.email ||
        "Developer",
      status,
      completed: status === "done",
      subtasks: Array.isArray(fieldsToUpdate.subtasks)
        ? fieldsToUpdate.subtasks
        : [],
      comments: Array.isArray(fieldsToUpdate.comments)
        ? fieldsToUpdate.comments
        : [],
      blockedBy: Array.isArray(fieldsToUpdate.blockedBy)
        ? fieldsToUpdate.blockedBy
        : [],
      watcherIds: Array.isArray(fieldsToUpdate.watcherIds)
        ? fieldsToUpdate.watcherIds
        : [],
      archived: Boolean(fieldsToUpdate.archived),
      archivedAt: fieldsToUpdate.archivedAt ?? null,
      createdAt: fieldsToUpdate.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    try {
      await updateDoc(doc(db, "tasks", id), normalizedTask);
      setEditingTask(null);
      setShowQuickCreate(false);
      await addActivity(`✏️ Updated "${normalizedTask.title}"`);
    } catch (error) {
      console.error("Failed to update task:", error);
      setErrorMessage(error?.message || "Could not update task.");
    }
  };

  const getOpenBlockers = useCallback(
    (task) => {
      const blockerIds = Array.isArray(task?.blockedBy) ? task.blockedBy : [];
      return blockerIds
        .map((blockerId) => tasks.find((t) => t.id === blockerId))
        .filter((blocker) => blocker && !blocker.completed && !blocker.archived);
    },
    [tasks]
  );

  const handleAddBlocker = async (taskId, e) => {
    e.preventDefault();
    if (!blockerTaskId || blockerTaskId === taskId) return;
    const task = tasks.find((t) => t.id === taskId);
    if (!task) return;

    const currentBlockers = Array.isArray(task.blockedBy) ? task.blockedBy : [];
    if (currentBlockers.includes(blockerTaskId)) return;

    try {
      await updateDoc(doc(db, "tasks", taskId), {
        blockedBy: [...currentBlockers, blockerTaskId],
        updatedAt: new Date().toISOString(),
      });
      setBlockerTaskId("");
      await addActivity(`🔗 Linked dependency on "${task.title}"`);
    } catch (error) {
      console.error("Failed to add blocker:", error);
      setErrorMessage(error?.message || "Could not link blocker.");
    }
  };

  const handleRemoveBlocker = async (taskId, blockerIdToRemove) => {
    const task = tasks.find((t) => t.id === taskId);
    if (!task) return;

    const nextBlockers = (task.blockedBy || []).filter(
      (id) => id !== blockerIdToRemove
    );
    try {
      await updateDoc(doc(db, "tasks", taskId), {
        blockedBy: nextBlockers,
        updatedAt: new Date().toISOString(),
      });
    } catch (error) {
      console.error("Failed to remove blocker:", error);
      setErrorMessage(error?.message || "Could not remove blocker.");
    }
  };

  const handleToggleWatcher = async (taskId) => {
    if (!user?.uid) return;
    const task = tasks.find((t) => t.id === taskId);
    if (!task) return;

    const currentWatchers = Array.isArray(task.watcherIds)
      ? task.watcherIds
      : [];
    const isWatching = currentWatchers.includes(user.uid);
    const nextWatchers = isWatching
      ? currentWatchers.filter((id) => id !== user.uid)
      : [...currentWatchers, user.uid];

    try {
      await updateDoc(doc(db, "tasks", taskId), {
        watcherIds: nextWatchers,
        updatedAt: new Date().toISOString(),
      });
    } catch (error) {
      console.error("Failed to toggle watcher:", error);
      setErrorMessage(error?.message || "Could not update watcher status.");
    }
  };

  const handleAddSubtask = async (taskId, e) => {
    e.preventDefault();
    const trimmed = newSubtaskTitle.trim();
    if (!trimmed) return;
    const task = tasks.find((t) => t.id === taskId);
    if (!task) return;

    const nextSubtasks = [
      ...(task.subtasks || []),
      {
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        title: trimmed,
        completed: false,
      },
    ];

    try {
      await updateDoc(doc(db, "tasks", taskId), {
        subtasks: nextSubtasks,
        updatedAt: new Date().toISOString(),
      });
      setNewSubtaskTitle("");
    } catch (error) {
      console.error("Failed to add subtask:", error);
      setErrorMessage(error?.message || "Could not add subtask.");
    }
  };

  const handleToggleSubtask = async (taskId, subtaskId) => {
    const task = tasks.find((t) => t.id === taskId);
    if (!task) return;

    const nextSubtasks = (task.subtasks || []).map((sub) =>
      sub.id === subtaskId ? { ...sub, completed: !sub.completed } : sub
    );

    try {
      await updateDoc(doc(db, "tasks", taskId), {
        subtasks: nextSubtasks,
        updatedAt: new Date().toISOString(),
      });
    } catch (error) {
      console.error("Failed to toggle subtask:", error);
      setErrorMessage(error?.message || "Could not update subtask.");
    }
  };

  const handleAddComment = async (taskId, e) => {
    e.preventDefault();
    const trimmed = newCommentText.trim();
    if (!trimmed || !user) return;
    const task = tasks.find((t) => t.id === taskId);
    if (!task) return;

    const comment = {
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      text: trimmed,
      author: user.displayName || user.email || "Developer",
      userId: user.uid,
      createdAt: new Date().toISOString(),
    };

    const nextComments = [...(task.comments || []), comment];

    try {
      await updateDoc(doc(db, "tasks", taskId), {
        comments: nextComments,
        updatedAt: new Date().toISOString(),
      });
      setNewCommentText("");
      await addActivity(`💬 Commented on "${task.title}"`);
    } catch (error) {
      console.error("Failed to add comment:", error);
      setErrorMessage(error?.message || "Could not post comment.");
    }
  };

  const editTask = (task) => {
    setEditingTask(task);
    setShowQuickCreate(true);
  };

  const toggleTask = async (id) => {
    const targetTask =
      tasks.find((task) => task.id === id) ||
      myCrossWorkspaceTasks.find((task) => task.id === id);
    if (!targetTask) return;

    const nextCompleted = !targetTask.completed;
    if (nextCompleted) {
      const openBlockers = getOpenBlockers(targetTask);
      if (openBlockers.length > 0) {
        setErrorMessage(
          `Blocked by open item(s): ${openBlockers
            .map((b) => b.issueKey || b.title)
            .join(", ")}.`
        );
        return;
      }
    }

    const nextStatus = nextCompleted ? "done" : "todo";

    try {
      await updateDoc(doc(db, "tasks", id), {
        completed: nextCompleted,
        status: nextStatus,
        updatedAt: new Date().toISOString(),
      });
      if (targetTask.workspaceId === activeWorkspaceId) {
        await addActivity(
          nextCompleted
            ? `✔️ Completed "${targetTask.title}"`
            : `↩️ Reopened "${targetTask.title}"`
        );
      }
    } catch (error) {
      console.error("Failed to toggle task:", error);
      setErrorMessage(error?.message || "Could not update task status.");
    }
  };

  const moveTaskStatus = async (taskId, nextStatus) => {
    const targetTask = tasks.find((task) => task.id === taskId);
    if (!targetTask) return;

    const nextCompleted = nextStatus === "done";
    if (nextCompleted) {
      const openBlockers = getOpenBlockers(targetTask);
      if (openBlockers.length > 0) {
        setErrorMessage(
          `Cannot move to Done while blocked by: ${openBlockers
            .map((b) => b.issueKey || b.title)
            .join(", ")}.`
        );
        return;
      }
    }

    const statusLabel =
      nextStatus === "todo"
        ? "To Do"
        : nextStatus === "in-progress"
        ? "In Progress"
        : "Done";

    try {
      await updateDoc(doc(db, "tasks", taskId), {
        status: nextStatus,
        completed: nextCompleted,
        updatedAt: new Date().toISOString(),
      });
      await addActivity(`📌 Moved "${targetTask.title}" to ${statusLabel}`);
    } catch (error) {
      console.error("Failed to move task:", error);
      setErrorMessage(error?.message || "Could not update task status.");
    }
  };

  const deleteTask = async (id) => {
    const targetTask = tasks.find((task) => task.id === id);
    if (!targetTask) return;

    if (!canDeleteTask(targetTask)) {
      setErrorMessage(
        "Only Owners, Admins, or the task creator/assignee can delete this task."
      );
      return;
    }

    const { id: _removedId, ...taskSnapshot } = targetTask;

    try {
      await deleteDoc(doc(db, "tasks", id));
      if (editingTask?.id === id) {
        setEditingTask(null);
      }
      if (selectedTaskId === id) {
        setSelectedTaskId(null);
      }
      setUndoAction({
        type: "delete",
        label: `Deleted "${targetTask.title}"`,
        taskData: taskSnapshot,
      });
      await addActivity(`🗑️ Deleted "${targetTask.title}"`);
    } catch (error) {
      console.error("Failed to delete task:", error);
      setErrorMessage(error?.message || "Could not delete task.");
    }
  };

  const archiveTask = async (id) => {
    const targetTask = tasks.find((task) => task.id === id);
    if (!targetTask) return;

    const archivedAt = new Date().toISOString();

    try {
      await updateDoc(doc(db, "tasks", id), {
        archived: true,
        archivedAt,
      });
      setUndoAction({
        type: "archive",
        label: `Archived "${targetTask.title}"`,
        taskId: id,
      });
      await addActivity(`📦 Archived "${targetTask.title}"`);
    } catch (error) {
      console.error("Failed to archive task:", error);
      setErrorMessage(error?.message || "Could not archive task.");
    }
  };

  const handleUndo = async () => {
    if (!undoAction) return;
    const actionToUndo = undoAction;
    setUndoAction(null);

    try {
      if (actionToUndo.type === "delete" && actionToUndo.taskData) {
        await addDoc(collection(db, "tasks"), actionToUndo.taskData);
        await addActivity(`↩️ Restored deleted "${actionToUndo.taskData.title}"`);
      } else if (actionToUndo.type === "archive" && actionToUndo.taskId) {
        await updateDoc(doc(db, "tasks", actionToUndo.taskId), {
          archived: false,
          archivedAt: null,
        });
      }
    } catch (error) {
      console.error("Failed to undo action:", error);
      setErrorMessage(error?.message || "Could not undo last action.");
    }
  };

  const restoreTask = async (id) => {
    const targetTask = tasks.find((task) => task.id === id);
    if (!targetTask) return;

    try {
      await updateDoc(doc(db, "tasks", id), {
        archived: false,
        archivedAt: null,
      });
      await addActivity(`♻️ Restored "${targetTask.title}"`);
    } catch (error) {
      console.error("Failed to restore task:", error);
      setErrorMessage(error?.message || "Could not restore task.");
    }
  };

  const archiveCompleted = async () => {
    const completedToArchive = tasks.filter(
      (task) => task.completed && !task.archived
    );
    if (completedToArchive.length === 0) return;

    const archivedAt = new Date().toISOString();

    try {
      const batch = writeBatch(db);
      completedToArchive.forEach((task) => {
        batch.update(doc(db, "tasks", task.id), {
          archived: true,
          archivedAt,
        });
      });
      await batch.commit();
      await addActivity(
        `📦 Archived ${completedToArchive.length} completed tasks`
      );
    } catch (error) {
      console.error("Failed to archive completed tasks:", error);
      setErrorMessage(error?.message || "Could not archive completed tasks.");
    }
  };

  const restoreAll = async () => {
    const archivedTasks = tasks.filter((task) => task.archived);
    if (archivedTasks.length === 0) return;

    try {
      const batch = writeBatch(db);
      archivedTasks.forEach((task) => {
        batch.update(doc(db, "tasks", task.id), {
          archived: false,
          archivedAt: null,
        });
      });
      await batch.commit();
      await addActivity(`♻️ Restored ${archivedTasks.length} archived tasks`);
    } catch (error) {
      console.error("Failed to restore tasks:", error);
      setErrorMessage(error?.message || "Could not restore archived tasks.");
    }
  };

  const deleteAllArchived = async () => {
    if (!canManageTeam) {
      setErrorMessage(
        "Only workspace Owners and Admins can permanently delete archived tasks."
      );
      return;
    }

    const archivedTasks = tasks.filter((task) => task.archived);
    if (archivedTasks.length === 0) return;

    try {
      const batch = writeBatch(db);
      archivedTasks.forEach((task) => {
        batch.delete(doc(db, "tasks", task.id));
      });
      await batch.commit();
      setConfirmDeleteArchived(false);
      await addActivity(`🗑️ Deleted ${archivedTasks.length} archived tasks`);
    } catch (error) {
      console.error("Failed to delete archived tasks:", error);
      setErrorMessage(error?.message || "Could not delete archived tasks.");
    }
  };

  const handleDeleteWorkspace = async () => {
    if (!activeWorkspace || !activeWorkspaceId) return;

    if (!isWorkspaceOwner) {
      setErrorMessage("Only the workspace Owner can delete this workspace.");
      return;
    }

    if (workspaces.length <= 1) {
      setErrorMessage("You must keep at least one workspace.");
      return;
    }

    try {
      await deleteDoc(doc(db, "workspaces", activeWorkspaceId));
      const remaining = workspaces.filter((ws) => ws.id !== activeWorkspaceId);
      setWorkspaces(remaining);
      setActiveWorkspaceId(remaining[0]?.id || null);
      setConfirmDeleteWorkspace(false);
      setActiveView("dashboard");
    } catch (error) {
      console.error("Failed to delete workspace:", error);
      setErrorMessage(error?.message || "Could not delete workspace.");
    }
  };

  const handleSelectView = useCallback((view) => {
    setActiveView(view);
    setShowArchived(view === "archive");
    setConfirmDeleteArchived(false);
    setConfirmDeleteWorkspace(false);
    if (view === "tasks" || view === "archive") {
      setFilter("All");
    }
  }, []);

  const handleNavbarSearchChange = useCallback(
    (value) => {
      setSearch(value);
      if (value.trim() && activeView !== "tasks" && activeView !== "board") {
        handleSelectView("tasks");
      }
    },
    [activeView, handleSelectView]
  );

  const resetFilters = () => {
    setSearch("");
    setFilter("All");
    setIssueTypeFilter("All");
    setQuickFilter("All");
    setActiveProjectId("all");
    setSortBy("Newest");
  };

  const toggleTheme = () => {
    setTheme((prev) => (prev === "light" ? "dark" : "light"));
  };

  const handleLogout = async () => {
    try {
      await signOut(auth);
      navigate("/login", { replace: true });
    } catch (error) {
      console.error("Logout failed:", error);
      setErrorMessage("Could not log out. Please try again.");
    }
  };

  const exportActivities = () => {
    const content = JSON.stringify(activities, null, 2);
    const blob = new Blob([content], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = "activity-log.json";
    link.click();
    URL.revokeObjectURL(url);
  };

  const projectScopedTasks = useMemo(() => {
    if (activeProjectId === "all") return tasks;
    return tasks.filter((task) => task.projectId === activeProjectId);
  }, [tasks, activeProjectId]);

  const watchingTasks = useMemo(() => {
    if (!user?.uid) return [];
    return projectScopedTasks.filter(
      (task) => !task.archived && (task.watcherIds || []).includes(user.uid)
    );
  }, [projectScopedTasks, user]);

  const {
    totalTasks,
    completedCount,
    progressPercentage,
    upcomingTasks,
    overdueTasks,
    blockedCount,
    archivedCount,
    activeCount,
    priorityQueue,
    scheduledTasks,
  } = useMemo(() => {
    const now = new Date();
    const startOfToday = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate()
    );

    const total = projectScopedTasks.length;
    const completed = projectScopedTasks.filter((task) => task.completed).length;
    const rate = total > 0 ? Math.round((completed / total) * 100) : 0;

    const upcoming = projectScopedTasks.filter((task) => {
      if (!task.dueDate || task.completed || task.archived) return false;
      const due = new Date(task.dueDate);
      if (Number.isNaN(due.getTime())) return false;
      const diffDays = Math.ceil((due - now) / (1000 * 60 * 60 * 24));
      return diffDays >= 0 && diffDays <= 3;
    });

    const overdue = projectScopedTasks.filter((task) => {
      if (!task.dueDate || task.completed || task.archived) return false;
      const due = new Date(task.dueDate);
      if (Number.isNaN(due.getTime())) return false;
      return due < startOfToday;
    });

    const blocked = projectScopedTasks.filter(
      (task) =>
        !task.archived && !task.completed && getOpenBlockers(task).length > 0
    ).length;

    const archived = projectScopedTasks.filter((task) => task.archived).length;
    const active = total - archived;

    const queue = projectScopedTasks
      .filter((task) => !task.archived && !task.completed)
      .sort((a, b) => {
        const pDiff =
          (PRIORITY_ORDER[b.priority] || 0) - (PRIORITY_ORDER[a.priority] || 0);
        if (pDiff !== 0) return pDiff;
        if (a.dueDate && b.dueDate) {
          return new Date(a.dueDate) - new Date(b.dueDate);
        }
        return a.dueDate ? -1 : b.dueDate ? 1 : 0;
      })
      .slice(0, 5);

    const scheduled = projectScopedTasks
      .filter((task) => !task.archived && task.dueDate)
      .sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate));

    return {
      totalTasks: total,
      completedCount: completed,
      progressPercentage: rate,
      upcomingTasks: upcoming,
      overdueTasks: overdue,
      blockedCount: blocked,
      archivedCount: archived,
      activeCount: active,
      priorityQueue: queue,
      scheduledTasks: scheduled,
    };
  }, [projectScopedTasks, getOpenBlockers]);

  const notifications = useMemo(() => {
    if (!user?.uid) return [];
    const items = [];

    overdueTasks.forEach((task) => {
      items.push({
        id: `overdue_${task.id}`,
        type: "overdue",
        title: `Overdue: ${
          task.issueKey ? `${task.issueKey} · ` : ""
        }${task.title}`,
        time: task.dueDate,
        taskId: task.id,
      });
    });

    projectScopedTasks.forEach((task) => {
      if (task.archived || task.completed) return;
      if (task.assigneeId === user.uid && task.userId !== user.uid) {
        items.push({
          id: `assigned_${task.id}`,
          type: "assigned",
          title: `Assigned to you: ${task.title}`,
          time: task.createdAt,
          taskId: task.id,
        });
      }

      const comments = Array.isArray(task.comments) ? task.comments : [];
      const latestOtherComment = [...comments]
        .reverse()
        .find((c) => c.userId && c.userId !== user.uid);
      if (
        latestOtherComment &&
        (task.userId === user.uid ||
          task.assigneeId === user.uid ||
          (task.watcherIds || []).includes(user.uid))
      ) {
        items.push({
          id: `comment_${task.id}_${latestOtherComment.id}`,
          type: "comment",
          title: `${latestOtherComment.author} commented on "${task.title}"`,
          time: latestOtherComment.createdAt,
          taskId: task.id,
        });
      }
    });

    return items.slice(0, 12);
  }, [projectScopedTasks, overdueTasks, user]);

  const filteredTasks = useMemo(() => {
    const q = search.trim().toLowerCase();
    const today = new Date();
    const startOfToday = new Date(
      today.getFullYear(),
      today.getMonth(),
      today.getDate()
    );

    return projectScopedTasks
      .filter((task) => {
        if (showArchived) {
          if (!task.archived) return false;
        } else if (task.archived) {
          return false;
        }

        if (
          issueTypeFilter !== "All" &&
          (task.issueType || "Task") !== issueTypeFilter
        ) {
          return false;
        }

        if (filter === "Active" && task.completed) return false;
        if (filter === "Completed" && !task.completed) return false;
        if (filter === "High" && task.priority !== "High") return false;
        if (filter === "Medium" && task.priority !== "Medium") return false;
        if (filter === "Low" && task.priority !== "Low") return false;

        if (quickFilter === "My Tasks") {
          const isMine =
            user?.uid &&
            (task.assigneeId === user.uid || task.userId === user.uid);
          if (!isMine) return false;
        } else if (quickFilter === "Watching") {
          if (!user?.uid || !(task.watcherIds || []).includes(user.uid)) {
            return false;
          }
        } else if (quickFilter === "Due Today") {
          if (!task.dueDate || task.completed) return false;
          const due = new Date(task.dueDate);
          if (Number.isNaN(due.getTime()) || !isSameCalendarDay(due, today)) {
            return false;
          }
        } else if (quickFilter === "Overdue") {
          if (!task.dueDate || task.completed) return false;
          const due = new Date(task.dueDate);
          if (Number.isNaN(due.getTime()) || due >= startOfToday) return false;
        }

        if (!q) return true;
        return (
          task.title?.toLowerCase().includes(q) ||
          task.issueKey?.toLowerCase().includes(q) ||
          task.description?.toLowerCase().includes(q) ||
          task.category?.toLowerCase().includes(q) ||
          task.assigneeName?.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (sortBy === "Priority") {
          return (
            (PRIORITY_ORDER[b.priority] || 0) -
            (PRIORITY_ORDER[a.priority] || 0)
          );
        }
        if (sortBy === "Due Date") {
          if (!a.dueDate && !b.dueDate) return 0;
          if (!a.dueDate) return 1;
          if (!b.dueDate) return -1;
          return new Date(a.dueDate) - new Date(b.dueDate);
        }
        if (sortBy === "Title") {
          return (a.title || "").localeCompare(b.title || "");
        }
        return (b.createdAt || "").localeCompare(a.createdAt || "");
      });
  }, [
    projectScopedTasks,
    showArchived,
    issueTypeFilter,
    filter,
    quickFilter,
    search,
    sortBy,
    user,
  ]);

  const filteredActivities = useMemo(() => {
    if (activityFilter === "All") return activities;
    return activities.filter((item) => {
      const text = (item.action || "").toLowerCase();
      if (activityFilter === "Tasks") {
        return (
          text.includes("task") ||
          text.includes("completed") ||
          text.includes("reopened") ||
          text.includes("moved") ||
          text.includes("archived") ||
          text.includes("deleted") ||
          text.includes("restored") ||
          text.includes("created") ||
          text.includes("updated") ||
          text.includes("dependency")
        );
      }
      if (activityFilter === "Team") {
        return (
          text.includes("team") ||
          text.includes("workspace") ||
          text.includes("project") ||
          text.includes("profile") ||
          text.includes("member") ||
          text.includes("role") ||
          text.includes("invitation")
        );
      }
      return true;
    });
  }, [activities, activityFilter]);

  const selectedTask = useMemo(
    () =>
      tasks.find((t) => t.id === selectedTaskId) ||
      myCrossWorkspaceTasks.find((t) => t.id === selectedTaskId) ||
      null,
    [tasks, myCrossWorkspaceTasks, selectedTaskId]
  );

  const hasMoreTasks = tasks.length >= taskLimit;

  const hasActiveFilters =
    search.trim() !== "" ||
    filter !== "All" ||
    issueTypeFilter !== "All" ||
    quickFilter !== "All" ||
    activeProjectId !== "all" ||
    sortBy !== "Newest";

  const currentViewMeta = VIEW_TITLES[activeView] || VIEW_TITLES.dashboard;
  const formattedToday = useMemo(
    () =>
      new Date().toLocaleDateString(undefined, {
        weekday: "short",
        month: "short",
        day: "numeric",
      }),
    []
  );

  const renderDashboardWidget = (widgetId) => {
    if (!dashboardPrefs.visibleWidgets?.[widgetId]) return null;

    if (widgetId === "priorityQueue") {
      return (
        <section key={widgetId} className="overview-panel">
          <div className="panel-header">
            <h2>Priority Queue</h2>
            <button
              type="button"
              className="link-btn"
              onClick={() => handleSelectView("tasks")}
            >
              View all ({activeCount})
            </button>
          </div>

          {priorityQueue.length === 0 ? (
            <div className="panel-empty">
              <p className="muted-text">
                No open items in your priority queue.
              </p>
              <button
                type="button"
                className="primary-action-btn"
                onClick={() => {
                  setEditingTask(null);
                  setShowQuickCreate(true);
                }}
              >
                + Add Item
              </button>
            </div>
          ) : (
            <div className="priority-queue-list">
              {priorityQueue.map((task) => {
                const pClass = (task.priority || "Medium").toLowerCase();
                return (
                  <div key={task.id} className="queue-item">
                    <div className="queue-item-main">
                      <span className={`priority-pill ${pClass}`}>
                        {task.issueKey || task.priority || "Medium"}
                      </span>
                      <div>
                        <strong>{task.title}</strong>
                        {task.dueDate && (
                          <span className="queue-due">Due {task.dueDate}</span>
                        )}
                      </div>
                    </div>

                    <div className="queue-item-actions">
                      <button
                        type="button"
                        className="complete-quick-btn"
                        onClick={() => toggleTask(task.id)}
                      >
                        Done
                      </button>
                      <button type="button" onClick={() => editTask(task)}>
                        Edit
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      );
    }

    if (widgetId === "deadlinesAndBlockers") {
      return (
        <section key={widgetId} className="overview-panel">
          <div className="panel-header">
            <h2>Deadlines &amp; Blockers</h2>
            <button
              type="button"
              className="link-btn"
              onClick={() => handleSelectView("calendar")}
            >
              Timeline
            </button>
          </div>

          <div className="priority-queue-list">
            <div className="reminder-card">
              <strong>Blocked Items</strong>
              <span>{blockedCount}</span>
            </div>
            <div className="reminder-card">
              <strong>Overdue Items</strong>
              <span>{overdueTasks.length}</span>
            </div>
            <div className="reminder-card">
              <strong>Due Within 3 Days</strong>
              <span>{upcomingTasks.length}</span>
            </div>
            <div className="reminder-card">
              <strong>Completion Progress</strong>
              <span>
                {completedCount}/{totalTasks} ({progressPercentage}%)
              </span>
            </div>
          </div>
        </section>
      );
    }

    if (widgetId === "watching") {
      return (
        <section key={widgetId} className="overview-panel">
          <div className="panel-header">
            <h2>Watching ({watchingTasks.length})</h2>
            <button
              type="button"
              className="link-btn"
              onClick={() => {
                setQuickFilter("Watching");
                handleSelectView("tasks");
              }}
            >
              Filter watched
            </button>
          </div>

          {watchingTasks.length === 0 ? (
            <p className="muted-text">
              You are not watching any active items in this scope yet.
            </p>
          ) : (
            <div className="priority-queue-list">
              {watchingTasks.slice(0, 5).map((task) => (
                <div key={task.id} className="queue-item">
                  <div className="queue-item-main">
                    <span className="priority-pill low">
                      {task.issueKey || task.issueType || "Task"}
                    </span>
                    <div>
                      <strong>{task.title}</strong>
                      <span className="queue-due">
                        {task.assigneeName || "Unassigned"}
                        {task.dueDate ? ` · Due ${task.dueDate}` : ""}
                      </span>
                    </div>
                  </div>
                  <div className="queue-item-actions">
                    <button
                      type="button"
                      className="link-btn"
                      onClick={() => setSelectedTaskId(task.id)}
                    >
                      Details
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      );
    }

    return (
      <section key={widgetId} className="overview-panel">
        <div className="panel-header">
          <h2>Recent Activity</h2>
          <div className="view-mode-toggle">
            {["All", "Tasks", "Team"].map((tab) => (
              <button
                key={tab}
                type="button"
                className={`view-mode-btn ${
                  activityFilter === tab ? "active" : ""
                }`}
                onClick={() => setActivityFilter(tab)}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>

        {filteredActivities.length === 0 ? (
          <p className="muted-text">No recent activity yet.</p>
        ) : (
          <div className="priority-queue-list">
            {filteredActivities.slice(0, 8).map((act) => (
              <div key={act.id} className="queue-item">
                <div className="queue-item-main">
                  <span className="kanban-assignee-badge">
                    {getInitials(act.user)}
                  </span>
                  <div>
                    <strong>{act.action}</strong>
                    <span className="queue-due">
                      {act.user} · {formatActivityTime(act.timestamp)}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    );
  };

  const renderTaskListSection = ({ showToolbar = true } = {}) => (
    <section className="overview-panel" aria-label="Tasks list">
      <div className="panel-header">
        <h2>{showArchived ? "Archived Work Items" : "Work Items"}</h2>
        <div className="view-mode-toggle" role="group" aria-label="List layout">
          <button
            type="button"
            className={`view-mode-btn ${tasksLayout === "list" ? "active" : ""}`}
            onClick={() => setTasksLayout("list")}
          >
            List
          </button>
          <button
            type="button"
            className={`view-mode-btn ${tasksLayout === "grid" ? "active" : ""}`}
            onClick={() => setTasksLayout("grid")}
          >
            Grid
          </button>
        </div>
      </div>

      {showToolbar && (
        <>
          <div
            className="quick-filter-chips"
            role="group"
            aria-label="Quick filters"
          >
            {QUICK_FILTERS.map((qf) => (
              <button
                key={qf}
                type="button"
                className={`chip-btn ${quickFilter === qf ? "active" : ""}`}
                onClick={() => setQuickFilter(qf)}
              >
                {qf}
              </button>
            ))}
          </div>

          <div className="toolbar-row" ref={toolbarSearchRef}>
            <SearchBar search={search} setSearch={handleNavbarSearchChange} />
            <select
              aria-label="Filter by project"
              value={activeProjectId}
              onChange={(e) => setActiveProjectId(e.target.value)}
            >
              <option value="all">All Projects</option>
              {projects.map((proj) => (
                <option key={proj.id} value={proj.id}>
                  {proj.key} · {proj.name}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter by issue type"
              value={issueTypeFilter}
              onChange={(e) => setIssueTypeFilter(e.target.value)}
            >
              <option value="All">All Types</option>
              {ISSUE_TYPES.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </select>
            <Filter filter={filter} setFilter={setFilter} />
            <SortTasks sortBy={sortBy} setSortBy={setSortBy} />
            {hasActiveFilters && (
              <button
                type="button"
                className="secondary-action-btn"
                onClick={resetFilters}
              >
                Reset
              </button>
            )}
          </div>
        </>
      )}

      <div className="toolbar-meta">
        <span className="muted-text">
          Showing {filteredTasks.length}{" "}
          {filteredTasks.length === 1 ? "item" : "items"}
        </span>
      </div>

      {filteredTasks.length === 0 ? (
        <div className="panel-empty">
          <p className="muted-text">
            {hasActiveFilters
              ? "No items match your current search or filters."
              : showArchived
              ? "No archived items yet."
              : "No work items in this project yet."}
          </p>
          {hasActiveFilters ? (
            <button
              type="button"
              className="secondary-action-btn"
              onClick={resetFilters}
            >
              Clear Filters
            </button>
          ) : (
            !showArchived && (
              <button
                type="button"
                className="primary-action-btn"
                onClick={() => {
                  setEditingTask(null);
                  setShowQuickCreate(true);
                }}
              >
                + Create First Item
              </button>
            )
          )}
        </div>
      ) : (
        <>
          <div className={tasksLayout === "grid" ? "tasks-grid" : "tasks-list"}>
            {filteredTasks.map((task) => {
              const openBlockers = getOpenBlockers(task);
              const isWatching =
                Boolean(user?.uid) &&
                (task.watcherIds || []).includes(user.uid);

              return (
                <div key={task.id} className="task-card-wrapper">
                  <TaskCard
                    task={task}
                    onToggle={toggleTask}
                    onDelete={deleteTask}
                    onEdit={editTask}
                    onArchive={archiveTask}
                    onRestore={restoreTask}
                    showArchived={showArchived}
                    canDelete={canDeleteTask(task)}
                  />
                  <div className="task-card-meta-bar">
                    <span className="muted-text">
                      {task.issueKey ? `${task.issueKey} · ` : ""}
                      {task.issueType || "Task"} ·{" "}
                      {(task.subtasks || []).filter((s) => s.completed).length}/
                      {(task.subtasks || []).length} subtasks ·{" "}
                      {(task.comments || []).length} comments
                      {openBlockers.length > 0
                        ? ` · Blocked (${openBlockers.length})`
                        : ""}
                    </span>
                    <div className="queue-item-actions">
                      <button
                        type="button"
                        className="link-btn"
                        onClick={() => handleToggleWatcher(task.id)}
                      >
                        {isWatching ? "Watching" : "Watch"}
                      </button>
                      <button
                        type="button"
                        className="link-btn"
                        onClick={() =>
                          setSelectedTaskId((prev) =>
                            prev === task.id ? null : task.id
                          )
                        }
                      >
                        {selectedTaskId === task.id
                          ? "Close Details"
                          : "Details"}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {hasMoreTasks && (
            <div className="form-actions" style={{ marginTop: "16px" }}>
              <button
                type="button"
                className="secondary-action-btn"
                onClick={() => setTaskLimit((prev) => prev + TASKS_PAGE_SIZE)}
              >
                Load More Items
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );

  const orderedWidgets = dashboardPrefs.widgetOrder || DEFAULT_WIDGET_ORDER;
  const leftWidgets = orderedWidgets.filter((_, index) => index % 2 === 0);
  const rightWidgets = orderedWidgets.filter((_, index) => index % 2 === 1);
  const needsOnboarding =
    !isPersonalMode && (!onboardingCompleted || pendingInvites.length > 0);
  const showTeamControls = !isPersonalMode || teamMembers.length > 1;

  return (
    <div className={`app ${theme === "dark" ? "dark" : ""}`}>
      <Sidebar
        activeView={activeView}
        onSelectView={handleSelectView}
        collapsed={isSidebarCollapsed}
        onToggleCollapse={() => setIsSidebarCollapsed((prev) => !prev)}
        activeCount={activeCount}
        archivedCount={archivedCount}
        overdueCount={overdueTasks.length}
        onOpenTeam={showTeamControls ? () => setShowTeamModal(true) : undefined}
        onLogout={handleLogout}
        user={user}
        profileRole={currentWorkspaceRole}
      />

      <div
        className={`main-content ${
          isSidebarCollapsed ? "sidebar-collapsed" : ""
        }`}
      >
        <Navbar
          user={user}
          workspaces={workspaces}
          activeWorkspaceId={activeWorkspaceId}
          onSelectWorkspace={(wsId) => setActiveWorkspaceId(wsId)}
          onOpenCreateWorkspace={() => setShowWorkspaceModal(true)}
          workspaceName={activeWorkspace?.name || "Default Workspace"}
          profileRole={currentWorkspaceRole}
          searchQuery={search}
          onSearchChange={handleNavbarSearchChange}
          onOpenProfile={() => handleSelectView("profile")}
          onOpenSettings={() => handleSelectView("settings")}
          onOpenTeam={showTeamControls ? () => setShowTeamModal(true) : undefined}
          onNewTask={() => {
            setEditingTask(null);
            setShowQuickCreate((prev) => !prev);
          }}
          onLogout={handleLogout}
          overdueCount={overdueTasks.length}
          notifications={notifications}
          onSelectNotification={(notif) => {
            if (notif?.taskId) {
              setSelectedTaskId(notif.taskId);
            }
          }}
          onOpenSchedule={() => handleSelectView("calendar")}
        />

        <main className="dashboard-body" style={{ padding: "24px" }}>
          <header className="dashboard-header">
            <div className="dashboard-title-block">
              <span className="dashboard-date-pill">
                {formattedToday} · {activeWorkspace?.name || "Workspace"} ·{" "}
                {isPersonalMode
                  ? "PERSONAL MODE"
                  : `Role: ${currentWorkspaceRole.toUpperCase()}`}
              </span>
              <h1>{currentViewMeta.title}</h1>
              <p className="dashboard-subtitle">{currentViewMeta.subtitle}</p>
            </div>

            <div className="dashboard-header-actions">
              <button
                type="button"
                className={`secondary-action-btn ${
                  activeView === "my-work" ? "active" : ""
                }`}
                onClick={() =>
                  handleSelectView(
                    activeView === "my-work" ? "dashboard" : "my-work"
                  )
                }
              >
                My Work ({myCrossWorkspaceTasks.length})
              </button>

              {activeView === "dashboard" && !needsOnboarding && (
                <button
                  type="button"
                  className="secondary-action-btn"
                  onClick={() => setIsCustomizingDashboard((prev) => !prev)}
                >
                  {isCustomizingDashboard ? "Done Customizing" : "Customize"}
                </button>
              )}

              <select
                aria-label="Active project switcher"
                value={activeProjectId}
                onChange={(e) => setActiveProjectId(e.target.value)}
              >
                <option value="all">All Projects ({tasks.length})</option>
                {projects.map((proj) => (
                  <option key={proj.id} value={proj.id}>
                    {proj.key} · {proj.name}
                  </option>
                ))}
              </select>

              <button
                type="button"
                className="secondary-action-btn"
                onClick={focusSearchInput}
                title="Shortcut: / or Ctrl+K"
              >
                Search <span className="kbd-badge">/</span>
              </button>

              {showTeamControls && (
                <button
                  type="button"
                  className="secondary-action-btn"
                  onClick={() => setShowTeamModal(true)}
                >
                  Team ({teamMembers.length})
                </button>
              )}

              <button
                type="button"
                className="primary-action-btn"
                onClick={() => {
                  setEditingTask(null);
                  setShowQuickCreate((prev) => !prev);
                }}
              >
                <span>{showQuickCreate ? "Close Form" : "+ New Item"}</span>
                <span className="kbd-badge">N</span>
              </button>
            </div>
          </header>

          {activeView === "dashboard" &&
            !needsOnboarding &&
            isCustomizingDashboard && (
              <section
                className="overview-panel"
                aria-label="Customize personal dashboard layout"
              >
                <div className="panel-header">
                  <h2>Personal Dashboard Widgets</h2>
                  <button
                    type="button"
                    className="secondary-action-btn"
                    onClick={handleResetDashboardPrefs}
                  >
                    Reset Layout
                  </button>
                </div>

                <div className="priority-queue-list">
                  {orderedWidgets.map((widgetId, index) => {
                    const meta = WIDGET_META[widgetId];
                    if (!meta) return null;
                    const isVisible = Boolean(
                      dashboardPrefs.visibleWidgets?.[widgetId]
                    );

                    return (
                      <div key={widgetId} className="queue-item">
                        <label className="subtask-row">
                          <input
                            type="checkbox"
                            checked={isVisible}
                            onChange={() =>
                              handleToggleDashboardWidget(widgetId)
                            }
                          />
                          <strong>{meta.label}</strong>
                        </label>

                        <div className="queue-item-actions">
                          <button
                            type="button"
                            className="secondary-action-btn"
                            disabled={index === 0}
                            onClick={() =>
                              handleMoveDashboardWidget(widgetId, "up")
                            }
                          >
                            Up
                          </button>
                          <button
                            type="button"
                            className="secondary-action-btn"
                            disabled={index === orderedWidgets.length - 1}
                            onClick={() =>
                              handleMoveDashboardWidget(widgetId, "down")
                            }
                          >
                            Down
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

          {errorMessage && (
            <div className="error-banner" role="alert">
              <span>{errorMessage}</span>
              <button type="button" onClick={() => setErrorMessage("")}>
                Dismiss
              </button>
            </div>
          )}

          {showQuickCreate && (
            <section
              className="quick-create-drawer"
              aria-label={editingTask ? "Edit item" : "Create item"}
            >
              <TaskForm
                onAddTask={addTask}
                editingTask={editingTask}
                onUpdateTask={updateTask}
                teamMembers={teamMembers}
                currentUser={user}
                projects={projects}
                defaultProjectId={activeProjectId}
                availableTasks={tasks}
              />
            </section>
          )}

          {selectedTask && (
            <section
              className="task-detail-drawer"
              aria-label={`Details for ${selectedTask.title}`}
            >
              <div className="panel-header">
                <div>
                  <span className="muted-text">
                    {selectedTask.issueKey || "ITEM"} ·{" "}
                    {selectedTask.issueType || "Task"} ·{" "}
                    {selectedTask.projectName || "General"}
                  </span>
                  <h3>{selectedTask.title}</h3>
                </div>
                <div className="queue-item-actions">
                  <button
                    type="button"
                    className="secondary-action-btn"
                    onClick={() => handleToggleWatcher(selectedTask.id)}
                  >
                    {(selectedTask.watcherIds || []).includes(user?.uid)
                      ? "Unwatch"
                      : "Watch"}
                  </button>
                  <button
                    type="button"
                    className="secondary-action-btn"
                    onClick={() => setSelectedTaskId(null)}
                  >
                    Close
                  </button>
                </div>
              </div>

              {selectedTask.description && (
                <p className="muted-text">{selectedTask.description}</p>
              )}

              <div className="subtasks-box">
                <h4>Dependencies (Blocked By)</h4>
                {(selectedTask.blockedBy || []).length === 0 ? (
                  <p className="muted-text">No blocking items linked.</p>
                ) : (
                  (selectedTask.blockedBy || []).map((blockerId) => {
                    const blockerTask = tasks.find((t) => t.id === blockerId);
                    return (
                      <div key={blockerId} className="queue-item">
                        <span>
                          <strong>
                            {blockerTask?.issueKey || "ITEM"}:{" "}
                            {blockerTask?.title || blockerId}
                          </strong>{" "}
                          <small className="muted-text">
                            ({blockerTask?.completed ? "Done" : "Open"})
                          </small>
                        </span>
                        <button
                          type="button"
                          className="link-btn"
                          onClick={() =>
                            handleRemoveBlocker(selectedTask.id, blockerId)
                          }
                        >
                          Unlink
                        </button>
                      </div>
                    );
                  })
                )}

                <form
                  className="inline-add-form"
                  onSubmit={(e) => handleAddBlocker(selectedTask.id, e)}
                >
                  <select
                    aria-label="Select blocking item"
                    value={blockerTaskId}
                    onChange={(e) => setBlockerTaskId(e.target.value)}
                  >
                    <option value="">Link blocking work item...</option>
                    {tasks
                      .filter(
                        (t) =>
                          t.id !== selectedTask.id &&
                          !t.archived &&
                          !(selectedTask.blockedBy || []).includes(t.id)
                      )
                      .map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.issueKey ? `${t.issueKey}: ` : ""}
                          {t.title}
                        </option>
                      ))}
                  </select>
                  <button type="submit" className="secondary-action-btn">
                    Link
                  </button>
                </form>
              </div>

              <div className="subtasks-box">
                <h4>Subtasks</h4>
                {(selectedTask.subtasks || []).length === 0 ? (
                  <p className="muted-text">No subtasks yet.</p>
                ) : (
                  (selectedTask.subtasks || []).map((sub) => (
                    <label key={sub.id} className="subtask-row">
                      <input
                        type="checkbox"
                        checked={Boolean(sub.completed)}
                        onChange={() =>
                          handleToggleSubtask(selectedTask.id, sub.id)
                        }
                      />
                      <span className={sub.completed ? "done-text" : ""}>
                        {sub.title}
                      </span>
                    </label>
                  ))
                )}

                <form
                  className="inline-add-form"
                  onSubmit={(e) => handleAddSubtask(selectedTask.id, e)}
                >
                  <input
                    type="text"
                    placeholder="Add a subtask..."
                    value={newSubtaskTitle}
                    onChange={(e) => setNewSubtaskTitle(e.target.value)}
                  />
                  <button type="submit" className="secondary-action-btn">
                    Add
                  </button>
                </form>
              </div>

              <div className="comments-box">
                <h4>Comments</h4>
                {(selectedTask.comments || []).length === 0 ? (
                  <p className="muted-text">No comments yet.</p>
                ) : (
                  (selectedTask.comments || []).map((c) => (
                    <div key={c.id} className="comment-item">
                      <strong>{c.author}</strong>
                      <small>{formatActivityTime(c.createdAt)}</small>
                      <p>{c.text}</p>
                    </div>
                  ))
                )}

                <form
                  className="inline-add-form"
                  onSubmit={(e) => handleAddComment(selectedTask.id, e)}
                >
                  <input
                    type="text"
                    placeholder="Write a comment..."
                    value={newCommentText}
                    onChange={(e) => setNewCommentText(e.target.value)}
                  />
                  <button type="submit" className="primary-action-btn">
                    Post
                  </button>
                </form>
              </div>
            </section>
          )}

          {isLoading ? (
            <section className="overview-panel">
              <p className="muted-text">Loading workspace...</p>
            </section>
          ) : needsOnboarding &&
            activeView !== "profile" &&
            activeView !== "settings" ? (
            <InstitutionalOnboarding
              user={user}
              pendingInvites={pendingInvites}
              onAcceptInvite={handleAcceptInvite}
              onDeclineInvite={handleDeclineInvite}
              profileName={profileName}
              setProfileName={setProfileName}
              profileRole={profileRole}
              setProfileRole={setProfileRole}
              profileBio={profileDepartment}
              setProfileBio={(val) => {
                setProfileDepartment(val);
                setProfileBio(val);
              }}
              onCompleteOnboarding={handleCompleteOnboarding}
              isSaving={isSavingProfile}
              allowedDomains={ALLOWED_INSTITUTION_DOMAINS}
            />
          ) : activeView === "my-work" ? (
            <section
              className="overview-panel"
              aria-label="My work across workspaces"
            >
              <div className="panel-header">
                <h2>Assigned to You Across Workspaces</h2>
                <span className="muted-text">
                  {myCrossWorkspaceTasks.length} active item
                  {myCrossWorkspaceTasks.length === 1 ? "" : "s"}
                </span>
              </div>

              {myCrossWorkspaceTasks.length === 0 ? (
                <p className="muted-text">
                  No active work items are currently assigned to you.
                </p>
              ) : (
                <div className="priority-queue-list">
                  {myCrossWorkspaceTasks.map((task) => {
                    const wsLabel =
                      workspaceNameMap.get(task.workspaceId) ||
                      task.projectName ||
                      "Workspace";
                    return (
                      <div key={task.id} className="queue-item">
                        <div className="queue-item-main">
                          <span className="priority-pill low">
                            {task.issueKey || task.issueType || "Task"}
                          </span>
                          <div>
                            <strong
                              className={task.completed ? "done-text" : ""}
                            >
                              {task.title}
                            </strong>
                            <span className="queue-due">
                              {wsLabel}
                              {task.dueDate ? ` · Due ${task.dueDate}` : ""}
                              {task.priority ? ` · ${task.priority}` : ""}
                            </span>
                          </div>
                        </div>

                        <div className="queue-item-actions">
                          <button
                            type="button"
                            className="complete-quick-btn"
                            onClick={() => toggleTask(task.id)}
                          >
                            {task.completed ? "Reopen" : "Done"}
                          </button>
                          {task.workspaceId &&
                            task.workspaceId !== activeWorkspaceId && (
                              <button
                                type="button"
                                className="secondary-action-btn"
                                onClick={() =>
                                  setActiveWorkspaceId(task.workspaceId)
                                }
                              >
                                Open Workspace
                              </button>
                            )}
                          <button
                            type="button"
                            onClick={() => setSelectedTaskId(task.id)}
                          >
                            Details
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          ) : activeView === "dashboard" ? (
            <div className="overview-grid">
              <div className="overview-side-stack">
                {leftWidgets.map(renderDashboardWidget)}
              </div>
              <div className="overview-side-stack">
                {rightWidgets.map(renderDashboardWidget)}
              </div>
            </div>
          ) : activeView === "tasks" ? (
            renderTaskListSection({ showToolbar: true })
          ) : activeView === "board" ? (
            <KanbanBoard
              tasks={projectScopedTasks}
              allTasks={tasks}
              teamMembers={teamMembers}
              currentUser={user}
              projects={projects}
              activeProjectId={activeProjectId}
              onMoveTask={moveTaskStatus}
              onCreateTask={addTask}
              onEditTask={editTask}
              onDeleteTask={deleteTask}
              onArchiveTask={archiveTask}
            />
          ) : activeView === "calendar" ? (
            <section className="overview-panel">
              <div className="panel-header">
                <h2>Timeline &amp; Scheduled Work</h2>
                <span className="muted-text">
                  {scheduledTasks.length} dated items
                </span>
              </div>
              {scheduledTasks.length === 0 ? (
                <p className="muted-text">No items with due dates set.</p>
              ) : (
                <div className="priority-queue-list">
                  {scheduledTasks.map((task) => {
                    const openBlockers = getOpenBlockers(task);
                    return (
                      <div key={task.id} className="queue-item">
                        <div className="queue-item-main">
                          <div>
                            <strong>
                              {task.issueKey ? `${task.issueKey} · ` : ""}
                              {task.title}
                            </strong>
                            <span className="queue-due">
                              Due {task.dueDate} · {task.issueType || "Task"} ·{" "}
                              {task.projectName || task.category || "General"}
                              {openBlockers.length > 0
                                ? ` · Blocked by ${openBlockers.length}`
                                : ""}
                            </span>
                          </div>
                        </div>
                        <div className="queue-item-actions">
                          <button
                            type="button"
                            onClick={() => toggleTask(task.id)}
                          >
                            {task.completed ? "Reopen" : "Complete"}
                          </button>
                          <button type="button" onClick={() => editTask(task)}>
                            Edit
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          ) : activeView === "analytics" ? (
            <TaskCharts tasks={projectScopedTasks} />
          ) : activeView === "archive" ? (
            <div className="overview-side-stack">
              <section className="overview-panel">
                <div className="panel-header">
                  <h2>Archive Actions</h2>
                  <div className="dashboard-header-actions">
                    <button
                      type="button"
                      className="secondary-action-btn"
                      onClick={archiveCompleted}
                    >
                      Archive Completed
                    </button>
                    <button
                      type="button"
                      className="secondary-action-btn"
                      onClick={restoreAll}
                      disabled={archivedCount === 0}
                    >
                      Restore All ({archivedCount})
                    </button>
                    {!confirmDeleteArchived ? (
                      <button
                        type="button"
                        className="secondary-action-btn"
                        onClick={() => setConfirmDeleteArchived(true)}
                        disabled={archivedCount === 0 || !canManageTeam}
                        title={
                          !canManageTeam
                            ? "Requires Owner or Admin role"
                            : "Delete all archived items"
                        }
                      >
                        Delete All Archived
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="primary-action-btn"
                        onClick={deleteAllArchived}
                        disabled={!canManageTeam}
                      >
                        Confirm Delete ({archivedCount})
                      </button>
                    )}
                  </div>
                </div>
              </section>
              {renderTaskListSection({ showToolbar: false })}
            </div>
          ) : activeView === "profile" ? (
            <UserProfile
              user={user}
              profileName={profileName}
              setProfileName={setProfileName}
              profilePhoto={profilePhoto}
              setProfilePhoto={setProfilePhoto}
              profileRole={profileRole}
              setProfileRole={setProfileRole}
              profileDepartment={profileDepartment}
              setProfileDepartment={(val) => {
                setProfileDepartment(val);
                setProfileBio(val);
              }}
              profileBio={profileBio}
              setProfileBio={(val) => {
                setProfileDepartment(val);
                setProfileBio(val);
              }}
              personalMode={isPersonalMode}
              onTogglePersonalMode={handleTogglePersonalMode}
              profileNotice={profileNotice}
              isSavingProfile={isSavingProfile}
              onSaveProfile={handleSaveProfile}
              totalTasks={totalTasks}
              completedCount={completedCount}
              workspaceCount={workspaces.length}
            />
          ) : (
            <section className="overview-panel">
              <div className="panel-header">
                <h2>Default View, Projects, Appearance &amp; Session</h2>
              </div>
              <div className="priority-queue-list">
                <div className="queue-item">
                  <div>
                    <strong>Personal Mode</strong>
                    <span className="queue-due">
                      Hide team &amp; institutional onboarding prompts when
                      working solo
                    </span>
                  </div>
                  <label className="subtask-row">
                    <input
                      type="checkbox"
                      checked={isPersonalMode}
                      onChange={(e) => handleTogglePersonalMode(e.target.checked)}
                    />
                    <span>{isPersonalMode ? "Enabled" : "Disabled"}</span>
                  </label>
                </div>

                <div className="queue-item">
                  <div>
                    <strong>Default Landing View</strong>
                    <span className="queue-due">
                      Saved per user in your profile
                    </span>
                  </div>
                  <select
                    aria-label="Default landing view"
                    value={dashboardPrefs.defaultView}
                    onChange={(e) =>
                      persistDashboardPrefs({
                        ...dashboardPrefs,
                        defaultView: e.target.value,
                      })
                    }
                  >
                    <option value="dashboard">Dashboard Overview</option>
                    <option value="my-work">My Work (Cross-Workspace)</option>
                    <option value="tasks">Work Items</option>
                    <option value="board">Sprint &amp; Status Board</option>
                    <option value="calendar">Timeline &amp; Due Dates</option>
                  </select>
                </div>

                <div className="queue-item">
                  <div>
                    <strong>Personal Project Templates</strong>
                    <span className="queue-due">
                      Seed Coding &amp; Apps (DEV), Training (TRN), Study
                      (STU), and Life (ADM)
                    </span>
                  </div>
                  <button
                    type="button"
                    className="secondary-action-btn"
                    onClick={handleCreatePersonalTemplates}
                    disabled={isSeedingTemplates}
                  >
                    {isSeedingTemplates ? "Adding..." : "Add Starter Projects"}
                  </button>
                </div>

                <form
                  className="inline-add-form"
                  onSubmit={handleCreateProject}
                >
                  <input
                    type="text"
                    placeholder="New project name (e.g. Web Platform, Mobile App)..."
                    value={newProjectName}
                    onChange={(e) => setNewProjectName(e.target.value)}
                  />
                  <button type="submit" className="primary-action-btn">
                    Add Project
                  </button>
                </form>

                <div className="queue-item">
                  <div>
                    <strong>Theme Mode</strong>
                    <span className="queue-due">
                      Current: {theme === "dark" ? "Dark" : "Light"}
                    </span>
                  </div>
                  <ThemeToggle theme={theme} toggleTheme={toggleTheme} />
                </div>

                <div className="queue-item">
                  <div>
                    <strong>Activity Log Export</strong>
                    <span className="queue-due">
                      Download {activities.length} workspace events as JSON
                    </span>
                  </div>
                  <button
                    type="button"
                    className="secondary-action-btn"
                    onClick={exportActivities}
                  >
                    Export JSON
                  </button>
                </div>

                {isWorkspaceOwner && workspaces.length > 1 && (
                  <div className="queue-item">
                    <div>
                      <strong>Delete Current Workspace</strong>
                      <span className="queue-due">
                        Owner-only action for &ldquo;{activeWorkspace?.name}
                        &rdquo;
                      </span>
                    </div>
                    {!confirmDeleteWorkspace ? (
                      <button
                        type="button"
                        className="secondary-action-btn"
                        onClick={() => setConfirmDeleteWorkspace(true)}
                      >
                        Delete Workspace
                      </button>
                    ) : (
                      <div className="queue-item-actions">
                        <button
                          type="button"
                          className="secondary-action-btn"
                          onClick={() => setConfirmDeleteWorkspace(false)}
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          className="danger-action-btn"
                          onClick={handleDeleteWorkspace}
                        >
                          Confirm Delete
                        </button>
                      </div>
                    )}
                  </div>
                )}

                <div className="queue-item">
                  <div>
                    <strong>Session</strong>
                    <span className="queue-due">
                      Signed in as {user?.email || "Developer"}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="primary-action-btn"
                    onClick={handleLogout}
                  >
                    Sign Out
                  </button>
                </div>
              </div>
            </section>
          )}
        </main>
      </div>

      {showWorkspaceModal && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-workspace-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setShowWorkspaceModal(false);
            }
          }}
        >
          <form className="modal-card" onSubmit={handleCreateWorkspace}>
            <h2 id="create-workspace-title">Create Workspace</h2>
            <div className="form-group">
              <label htmlFor="new-workspace-name">Workspace Name</label>
              <input
                id="new-workspace-name"
                type="text"
                value={newWorkspaceName}
                onChange={(e) => setNewWorkspaceName(e.target.value)}
                placeholder="e.g. Product Launch, Mobile App..."
                autoFocus
                required
              />
            </div>
            <div className="form-actions">
              <button
                type="button"
                className="secondary-action-btn"
                onClick={() => setShowWorkspaceModal(false)}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="primary-action-btn"
                disabled={isCreatingWorkspace}
              >
                {isCreatingWorkspace ? "Creating..." : "Create"}
              </button>
            </div>
          </form>
        </div>
      )}

      {showTeamModal && (
        <TeamModal
          isOpen={showTeamModal}
          onClose={() => setShowTeamModal(false)}
          teamMembers={teamMembers}
          onInviteMember={inviteTeamMember}
          onInviteBulkMembers={inviteBulkTeamMembers}
          onRemoveMember={removeTeamMember}
          onUpdateMemberRole={updateMemberRole}
          canManageTeam={canManageTeam}
          isOwner={isWorkspaceOwner}
          currentUserRole={currentWorkspaceRole}
          workspaceName={activeWorkspace?.name || "Default Workspace"}
          allowedDomains={ALLOWED_INSTITUTION_DOMAINS}
        />
      )}

      {undoAction && (
        <div className="undo-banner" role="status">
          <span>{undoAction.label}</span>
          <button type="button" onClick={handleUndo}>
            Undo
          </button>
          <button
            type="button"
            onClick={() => setUndoAction(null)}
            aria-label="Dismiss notification"
          >
            ×
          </button>
        </div>
      )}
    </div>
  );
}

export default function Dashboard() {
  return (
    <ErrorBoundary>
      <DashboardContent />
    </ErrorBoundary>
  );
}