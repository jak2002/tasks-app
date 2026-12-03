import "../App.css";

function formatDueDate(dueDate) {
  if (!dueDate) return "";
  const parsed = new Date(dueDate);
  if (Number.isNaN(parsed.getTime())) return dueDate;
  return parsed.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
}

function isTaskOverdue(task) {
  if (!task?.dueDate || task?.completed || task?.archived) return false;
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

export default function TaskCard({
  task,
  onToggle,
  onDelete,
  onEdit,
  onArchive,
  onRestore,
  showArchived = false,
  canDelete = true,
}) {
  if (!task) return null;

  const priority = task.priority || "Medium";
  const priorityClass = priority.toLowerCase();
  const overdue = isTaskOverdue(task);
  const formattedDue = formatDueDate(task.dueDate);

  return (
    <article
      className={`task-card ${task.completed ? "completed" : ""} ${
        overdue ? "overdue" : ""
      }`}
    >
      <div className="task-card-header">
        <label className="task-checkbox-label">
          <input
            type="checkbox"
            checked={Boolean(task.completed)}
            onChange={() => onToggle?.(task.id)}
            disabled={showArchived}
            aria-label={`Mark "${task.title}" as ${
              task.completed ? "incomplete" : "complete"
            }`}
          />
          <h3 className={`task-title ${task.completed ? "done-text" : ""}`}>
            {task.title}
          </h3>
        </label>

        <span className={`priority-pill ${priorityClass}`}>{priority}</span>
      </div>

      {task.description && (
        <p className="task-description">{task.description}</p>
      )}

      <div className="task-card-meta">
        {task.issueKey && (
          <span className="priority-pill low">{task.issueKey}</span>
        )}
        {task.issueType && (
          <span className="task-category">{task.issueType}</span>
        )}
        {task.category && <span className="task-category">{task.category}</span>}
        {task.assigneeName && (
          <span className="task-assignee">@{task.assigneeName}</span>
        )}
        {formattedDue && (
          <span className={`task-due ${overdue ? "task-due-overdue" : ""}`}>
            {overdue ? "Overdue" : "Due"} {formattedDue}
          </span>
        )}
      </div>

      <div className="task-card-actions">
        {!showArchived ? (
          <>
            <button
              type="button"
              className="secondary-action-btn"
              onClick={() => onEdit?.(task)}
            >
              Edit
            </button>
            <button
              type="button"
              className="secondary-action-btn"
              onClick={() => onArchive?.(task.id)}
            >
              Archive
            </button>
          </>
        ) : (
          <button
            type="button"
            className="secondary-action-btn"
            onClick={() => onRestore?.(task.id)}
          >
            Restore
          </button>
        )}

        {canDelete && (
          <button
            type="button"
            className="danger-action-btn"
            onClick={() => onDelete?.(task.id)}
            aria-label={`Delete "${task.title}"`}
          >
            Delete
          </button>
        )}
      </div>
    </article>
  );
}