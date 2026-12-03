import { useState, useMemo } from "react";
import "./KanbanBoard.css";

const COLUMNS = [
  { id: "todo", title: "To Do", accent: "#64748b" },
  { id: "in-progress", title: "In Progress", accent: "#2563eb" },
  { id: "done", title: "Done", accent: "#16a34a" },
];

const ISSUE_TYPES = ["Task", "Bug", "Story", "Epic"];

function getTaskStatus(task) {
  if (
    task.status === "todo" ||
    task.status === "in-progress" ||
    task.status === "done"
  ) {
    return task.status;
  }
  return task.completed ? "done" : "todo";
}

function isOverdue(task) {
  if (!task.dueDate || getTaskStatus(task) === "done") return false;
  const due = new Date(task.dueDate);
  if (Number.isNaN(due.getTime())) return false;
  const now = new Date();
  const startOfToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate()
  );
  return due < startOfToday;
}

function getInitials(label = "") {
  const cleaned = label.trim();
  if (!cleaned) return "?";
  const parts = cleaned.split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return cleaned.slice(0, 2).toUpperCase();
}

export default function KanbanBoard({
  tasks = [],
  allTasks = null,
  teamMembers = [],
  currentUser = null,
  projects = [],
  activeProjectId = "all",
  hideToolbar = false,
  onMoveTask,
  onCreateTask,
  onEditTask,
  onDeleteTask,
  onArchiveTask,
}) {
  const [searchQuery, setSearchQuery] = useState("");
  const [priorityFilter, setPriorityFilter] = useState("All");
  const [issueTypeFilter, setIssueTypeFilter] = useState("All");
  const [assigneeFilter, setAssigneeFilter] = useState("All");
  const [draggedTaskId, setDraggedTaskId] = useState(null);
  const [dragOverColumn, setDragOverColumn] = useState(null);
  const [openMenuId, setOpenMenuId] = useState(null);

  const [isCreating, setIsCreating] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newIssueType, setNewIssueType] = useState("Task");
  const [newProjectId, setNewProjectId] = useState("");
  const [newPriority, setNewPriority] = useState("Medium");
  const [newCategory, setNewCategory] = useState("General");
  const [newDueDate, setNewDueDate] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const lookupTasks = Array.isArray(allTasks) ? allTasks : tasks;

  const getOpenBlockers = (task) => {
    const blockerIds = Array.isArray(task?.blockedBy) ? task.blockedBy : [];
    return blockerIds
      .map((blockerId) => lookupTasks.find((t) => t.id === blockerId))
      .filter((blocker) => blocker && !blocker.completed && !blocker.archived);
  };

  const memberFilters = useMemo(() => {
    const map = new Map();

    if (currentUser?.uid) {
      map.set(currentUser.uid, {
        id: currentUser.uid,
        name: currentUser.displayName || currentUser.email || "Me",
      });
    }

    teamMembers.forEach((m) => {
      const id = m.uid || m.id;
      if (!id) return;
      map.set(id, {
        id,
        name: m.name || m.email || "Member",
      });
    });

    tasks.forEach((t) => {
      if (t.assigneeId && !map.has(t.assigneeId)) {
        map.set(t.assigneeId, {
          id: t.assigneeId,
          name: t.assigneeName || t.assigneeEmail || "Assignee",
        });
      }
    });

    return Array.from(map.values());
  }, [currentUser, teamMembers, tasks]);

  const visibleTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tasks.filter((task) => {
      if (task.archived) return false;

      const matchesPriority =
        priorityFilter === "All" || (task.priority || "Medium") === priorityFilter;

      const matchesIssueType =
        issueTypeFilter === "All" || (task.issueType || "Task") === issueTypeFilter;

      const matchesAssignee =
        assigneeFilter === "All"
          ? true
          : assigneeFilter === "MINE"
          ? currentUser?.uid && task.assigneeId === currentUser.uid
          : task.assigneeId === assigneeFilter;

      const matchesSearch =
        !q ||
        task.title?.toLowerCase().includes(q) ||
        task.issueKey?.toLowerCase().includes(q) ||
        (task.issueType || "Task").toLowerCase().includes(q) ||
        task.description?.toLowerCase().includes(q) ||
        task.category?.toLowerCase().includes(q) ||
        task.assigneeName?.toLowerCase().includes(q);

      return (
        matchesPriority &&
        matchesIssueType &&
        matchesAssignee &&
        matchesSearch
      );
    });
  }, [tasks, searchQuery, priorityFilter, issueTypeFilter, assigneeFilter, currentUser]);

  const tasksByColumn = useMemo(() => {
    const grouped = {
      todo: [],
      "in-progress": [],
      done: [],
    };
    visibleTasks.forEach((task) => {
      const col = getTaskStatus(task);
      grouped[col].push(task);
    });
    return grouped;
  }, [visibleTasks]);

  const openInlineCreate = () => {
    const fallbackProjectId =
      activeProjectId && activeProjectId !== "all"
        ? activeProjectId
        : projects[0]?.id || "";
    setNewProjectId(fallbackProjectId);
    setNewIssueType("Task");
    setIsCreating(true);
  };

  const handleDragStart = (e, taskId) => {
    setDraggedTaskId(taskId);
    e.dataTransfer.setData("text/plain", taskId);
    e.dataTransfer.effectAllowed = "move";
  };

  const handleDragOver = (e, columnId) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    if (dragOverColumn !== columnId) {
      setDragOverColumn(columnId);
    }
  };

  const handleDragLeave = (columnId) => {
    if (dragOverColumn === columnId) {
      setDragOverColumn(null);
    }
  };

  const handleDrop = async (e, targetColumnId) => {
    e.preventDefault();
    const taskId = e.dataTransfer.getData("text/plain") || draggedTaskId;
    setDragOverColumn(null);
    setDraggedTaskId(null);
    setOpenMenuId(null);

    if (!taskId) return;
    const task = tasks.find((t) => t.id === taskId);
    if (!task) return;

    const currentStatus = getTaskStatus(task);
    if (currentStatus === targetColumnId) return;

    await onMoveTask?.(taskId, targetColumnId);
  };

  const handleInlineCreate = async (e) => {
    e.preventDefault();
    const trimmed = newTitle.trim();
    if (!trimmed || !onCreateTask) return;

    const resolvedProjectId =
      newProjectId ||
      (activeProjectId && activeProjectId !== "all"
        ? activeProjectId
        : projects[0]?.id || null);
    const chosenProject =
      projects.find((p) => p.id === resolvedProjectId) || null;

    setIsSubmitting(true);
    try {
      await onCreateTask({
        title: trimmed,
        description: "",
        issueType: newIssueType,
        projectId: resolvedProjectId,
        projectName: chosenProject?.name || "General",
        priority: newPriority,
        category: newCategory.trim() || "General",
        dueDate: newDueDate || "",
        status: "todo",
        completed: false,
        blockedBy: [],
        assigneeId: currentUser?.uid || "",
        assigneeName:
          currentUser?.displayName || currentUser?.email || "Developer",
        assigneeEmail: currentUser?.email || "",
      });
      setNewTitle("");
      setNewIssueType("Task");
      setNewPriority("Medium");
      setNewCategory("General");
      setNewDueDate("");
      setIsCreating(false);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <section className="kanban-board-wrapper" aria-label="Kanban Task Board">
      {!hideToolbar && (
        <div className="kanban-toolbar">
          <input
            type="search"
            className="kanban-search"
            placeholder="Search board items, keys, types, or assignees..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            aria-label="Search board tasks"
          />

          <select
            aria-label="Filter board by issue type"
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

          <div
            className="kanban-priority-pills"
            role="group"
            aria-label="Filter by priority"
          >
            {["All", "High", "Medium", "Low"].map((level) => (
              <button
                key={level}
                type="button"
                className={`kanban-pill ${
                  priorityFilter === level ? "active" : ""
                }`}
                onClick={() => setPriorityFilter(level)}
              >
                {level}
              </button>
            ))}
          </div>

          <div
            className="kanban-assignee-filters"
            role="group"
            aria-label="Filter by team member"
          >
            <button
              type="button"
              className={`kanban-pill ${
                assigneeFilter === "All" ? "active" : ""
              }`}
              onClick={() => setAssigneeFilter("All")}
            >
              Everyone
            </button>

            {currentUser?.uid && (
              <button
                type="button"
                className={`kanban-pill ${
                  assigneeFilter === "MINE" ? "active" : ""
                }`}
                onClick={() =>
                  setAssigneeFilter((prev) => (prev === "MINE" ? "All" : "MINE"))
                }
              >
                My Tasks
              </button>
            )}

            {memberFilters.map((member) => {
              const isSelected = assigneeFilter === member.id;
              return (
                <button
                  key={member.id}
                  type="button"
                  className={`kanban-avatar-btn ${isSelected ? "active" : ""}`}
                  title={`Filter by ${member.name}`}
                  aria-label={`Filter by ${member.name}`}
                  onClick={() =>
                    setAssigneeFilter((prev) =>
                      prev === member.id ? "All" : member.id
                    )
                  }
                >
                  {getInitials(member.name)}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="kanban-columns">
        {COLUMNS.map((col) => {
          const columnTasks = tasksByColumn[col.id] || [];
          const isDropTarget = dragOverColumn === col.id;

          return (
            <div
              key={col.id}
              className={`kanban-column ${isDropTarget ? "drag-over" : ""}`}
              onDragOver={(e) => handleDragOver(e, col.id)}
              onDragLeave={() => handleDragLeave(col.id)}
              onDrop={(e) => handleDrop(e, col.id)}
            >
              <div className="kanban-column-header">
                <div className="kanban-column-title-group">
                  <span
                    className="kanban-status-dot"
                    style={{ backgroundColor: col.accent }}
                  />
                  <h3>{col.title}</h3>
                  <span className="kanban-wip-count">{columnTasks.length}</span>
                </div>
              </div>

              <div className="kanban-cards-list">
                {columnTasks.length === 0 && !isCreating ? (
                  <div className="kanban-empty-col">No issues in {col.title}</div>
                ) : (
                  columnTasks.map((task) => {
                    const priority = (task.priority || "Medium").toLowerCase();
                    const overdue = isOverdue(task);
                    const openBlockers = getOpenBlockers(task);
                    const assigneeLabel =
                      task.assigneeName || task.assigneeEmail || "Unassigned";

                    const subtasks = Array.isArray(task.subtasks)
                      ? task.subtasks
                      : [];
                    const completedSubtasks = subtasks.filter(
                      (item) => item.completed
                    ).length;
                    const totalSubtasks = subtasks.length;
                    const allSubtasksDone =
                      totalSubtasks > 0 && completedSubtasks === totalSubtasks;

                    return (
                      <article
                        key={task.id}
                        draggable
                        onDragStart={(e) => handleDragStart(e, task.id)}
                        onDragEnd={() => {
                          setDraggedTaskId(null);
                          setDragOverColumn(null);
                        }}
                        className={`kanban-card ${
                          draggedTaskId === task.id ? "dragging" : ""
                        } ${col.id === "done" ? "is-done" : ""}`}
                      >
                        <div className="kanban-card-top">
                          <span className="kanban-category-tag">
                            {task.issueKey ? `${task.issueKey} · ` : ""}
                            {task.issueType || "Task"}
                            {task.category ? ` · ${task.category}` : ""}
                          </span>

                          <div className="kanban-card-menu-wrap">
                            <button
                              type="button"
                              className="kanban-menu-trigger"
                              aria-label="Task actions"
                              onClick={() =>
                                setOpenMenuId((prev) =>
                                  prev === task.id ? null : task.id
                                )
                              }
                            >
                              •••
                            </button>

                            {openMenuId === task.id && (
                              <div className="kanban-card-menu">
                                {col.id !== "todo" && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setOpenMenuId(null);
                                      onMoveTask?.(task.id, "todo");
                                    }}
                                  >
                                    Move to To Do
                                  </button>
                                )}
                                {col.id !== "in-progress" && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setOpenMenuId(null);
                                      onMoveTask?.(task.id, "in-progress");
                                    }}
                                  >
                                    Move to In Progress
                                  </button>
                                )}
                                {col.id !== "done" && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setOpenMenuId(null);
                                      onMoveTask?.(task.id, "done");
                                    }}
                                  >
                                    Move to Done
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMenuId(null);
                                    onEditTask?.(task);
                                  }}
                                >
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMenuId(null);
                                    onArchiveTask?.(task.id);
                                  }}
                                >
                                  Archive
                                </button>
                                <button
                                  type="button"
                                  className="danger-action"
                                  onClick={() => {
                                    setOpenMenuId(null);
                                    onDeleteTask?.(task.id);
                                  }}
                                >
                                  Delete
                                </button>
                              </div>
                            )}
                          </div>
                        </div>

                        <h4 className="kanban-card-title">{task.title}</h4>

                        <div className="kanban-card-footer">
                          <div className="kanban-card-footer-left">
                            <span className={`kanban-priority ${priority}`}>
                              {task.priority || "Medium"}
                            </span>

                            {openBlockers.length > 0 && (
                              <span
                                className="kanban-due-badge overdue"
                                title={`Blocked by: ${openBlockers
                                  .map((b) => b.issueKey || b.title)
                                  .join(", ")}`}
                              >
                                🔒 Blocked ({openBlockers.length})
                              </span>
                            )}

                            {totalSubtasks > 0 && (
                              <span
                                className={`kanban-subtask-badge ${
                                  allSubtasksDone ? "complete" : ""
                                }`}
                                title={`${completedSubtasks} of ${totalSubtasks} subtasks completed`}
                                aria-label={`${completedSubtasks} of ${totalSubtasks} subtasks completed`}
                              >
                                <svg
                                  width="12"
                                  height="12"
                                  viewBox="0 0 24 24"
                                  fill="none"
                                  stroke="currentColor"
                                  strokeWidth="2.4"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  aria-hidden="true"
                                >
                                  <polyline points="9 11 12 14 22 4" />
                                  <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
                                </svg>
                                <span>
                                  {completedSubtasks}/{totalSubtasks}
                                </span>
                              </span>
                            )}

                            {task.dueDate && (
                              <span
                                className={`kanban-due-badge ${
                                  overdue ? "overdue" : ""
                                }`}
                              >
                                {overdue ? "⚠️ " : "📅 "}
                                {task.dueDate}
                              </span>
                            )}
                          </div>

                          <span
                            className="kanban-assignee-badge"
                            title={`Assigned to ${assigneeLabel}`}
                            aria-label={`Assigned to ${assigneeLabel}`}
                          >
                            {getInitials(assigneeLabel)}
                          </span>
                        </div>
                      </article>
                    );
                  })
                )}

                {col.id === "todo" && (
                  <>
                    {isCreating ? (
                      <form
                        className="kanban-inline-form"
                        onSubmit={handleInlineCreate}
                      >
                        <textarea
                          rows={2}
                          placeholder="What needs to be done?"
                          value={newTitle}
                          onChange={(e) => setNewTitle(e.target.value)}
                          autoFocus
                          required
                        />

                        <div className="kanban-inline-meta">
                          <select
                            value={newIssueType}
                            onChange={(e) => setNewIssueType(e.target.value)}
                            aria-label="Issue type"
                          >
                            {ISSUE_TYPES.map((type) => (
                              <option key={type} value={type}>
                                {type}
                              </option>
                            ))}
                          </select>

                          {projects.length > 0 && (
                            <select
                              value={newProjectId}
                              onChange={(e) => setNewProjectId(e.target.value)}
                              aria-label="Project"
                            >
                              {projects.map((proj) => (
                                <option key={proj.id} value={proj.id}>
                                  {proj.key ? `${proj.key} · ` : ""}
                                  {proj.name}
                                </option>
                              ))}
                            </select>
                          )}

                          <select
                            value={newPriority}
                            onChange={(e) => setNewPriority(e.target.value)}
                            aria-label="Task priority"
                          >
                            <option value="High">High</option>
                            <option value="Medium">Medium</option>
                            <option value="Low">Low</option>
                          </select>

                          <input
                            type="text"
                            placeholder="Category"
                            value={newCategory}
                            onChange={(e) => setNewCategory(e.target.value)}
                            aria-label="Task category"
                          />

                          <input
                            type="date"
                            value={newDueDate}
                            onChange={(e) => setNewDueDate(e.target.value)}
                            aria-label="Due date"
                          />
                        </div>

                        <div className="kanban-inline-actions">
                          <button
                            type="submit"
                            className="kanban-create-submit"
                            disabled={isSubmitting}
                          >
                            {isSubmitting ? "Adding..." : "Create"}
                          </button>
                          <button
                            type="button"
                            className="kanban-create-cancel"
                            onClick={() => {
                              setIsCreating(false);
                              setNewTitle("");
                            }}
                          >
                            Cancel
                          </button>
                        </div>
                      </form>
                    ) : (
                      <button
                        type="button"
                        className="kanban-add-card-btn"
                        onClick={openInlineCreate}
                      >
                        + Create
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}