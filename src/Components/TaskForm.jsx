import { useState, useEffect, useMemo } from "react";
import "./TaskForm.css";

function createSubtaskItem(title = "") {
  return {
    id: `sub_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    title: title.trim(),
    completed: false,
  };
}

export default function TaskForm({
  onAddTask,
  editingTask,
  onUpdateTask,
  teamMembers = [],
  currentUser = null,
}) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState("Medium");
  const [category, setCategory] = useState("General");
  const [dueDate, setDueDate] = useState("");
  const [status, setStatus] = useState("todo");
  const [assigneeId, setAssigneeId] = useState("");
  const [subtasks, setSubtasks] = useState([]);
  const [subtaskDraft, setSubtaskDraft] = useState("");

  const assigneeOptions = useMemo(() => {
    const map = new Map();

    if (currentUser?.uid) {
      map.set(currentUser.uid, {
        id: currentUser.uid,
        name: currentUser.displayName || currentUser.email || "Me",
        email: currentUser.email || "",
      });
    }

    teamMembers.forEach((member) => {
      const optionId = member.uid || member.id;
      if (!optionId) return;
      map.set(optionId, {
        id: optionId,
        name: member.name || member.email || "Team Member",
        email: member.email || "",
      });
    });

    return Array.from(map.values());
  }, [currentUser, teamMembers]);

  useEffect(() => {
    if (editingTask) {
      setTitle(editingTask.title || "");
      setDescription(editingTask.description || "");
      setPriority(editingTask.priority || "Medium");
      setCategory(editingTask.category || "General");
      setDueDate(editingTask.dueDate || "");
      setStatus(editingTask.status || (editingTask.completed ? "done" : "todo"));
      setAssigneeId(editingTask.assigneeId || currentUser?.uid || "");
      setSubtasks(
        Array.isArray(editingTask.subtasks)
          ? editingTask.subtasks.map((item, idx) => ({
              id: item.id || `sub_edit_${idx}`,
              title: item.title || "",
              completed: Boolean(item.completed),
            }))
          : []
      );
      setSubtaskDraft("");
    } else {
      setTitle("");
      setDescription("");
      setPriority("Medium");
      setCategory("General");
      setDueDate("");
      setStatus("todo");
      setAssigneeId(currentUser?.uid || "");
      setSubtasks([]);
      setSubtaskDraft("");
    }
  }, [editingTask, currentUser]);

  const handleAddSubtaskDraft = () => {
    const trimmed = subtaskDraft.trim();
    if (!trimmed) return;
    setSubtasks((prev) => [...prev, createSubtaskItem(trimmed)]);
    setSubtaskDraft("");
  };

  const handleSubtaskKeyDown = (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      handleAddSubtaskDraft();
    }
  };

  const handleToggleSubtask = (id) => {
    setSubtasks((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, completed: !item.completed } : item
      )
    );
  };

  const handleEditSubtaskTitle = (id, nextTitle) => {
    setSubtasks((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, title: nextTitle } : item
      )
    );
  };

  const handleRemoveSubtask = (id) => {
    setSubtasks((prev) => prev.filter((item) => item.id !== id));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const trimmedTitle = title.trim();
    if (!trimmedTitle) return;

    const selected =
      assigneeOptions.find((opt) => opt.id === assigneeId) ||
      assigneeOptions[0] || {
        id: currentUser?.uid || "",
        name: currentUser?.displayName || currentUser?.email || "Unassigned",
        email: currentUser?.email || "",
      };

    const pendingDraft = subtaskDraft.trim();
    const rawSubtasks = pendingDraft
      ? [...subtasks, createSubtaskItem(pendingDraft)]
      : subtasks;

    const cleanedSubtasks = rawSubtasks
      .map((item) => ({ ...item, title: item.title.trim() }))
      .filter((item) => item.title.length > 0);

    const payload = {
      title: trimmedTitle,
      description: description.trim(),
      priority,
      category: category.trim() || "General",
      dueDate,
      status,
      completed: status === "done",
      assigneeId: selected.id,
      assigneeName: selected.name,
      assigneeEmail: selected.email,
      subtasks: cleanedSubtasks,
    };

    if (editingTask?.id) {
      await onUpdateTask?.({ ...editingTask, ...payload });
    } else {
      await onAddTask?.(payload);
    }
  };

  return (
    <form className="task-form" onSubmit={handleSubmit}>
      <input
        type="text"
        placeholder="Task title..."
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        required
      />

      <textarea
        rows={2}
        placeholder="Description (optional)..."
        value={description}
        onChange={(e) => setDescription(e.target.value)}
      />

      <div className="task-form-row">
        <select
          value={priority}
          onChange={(e) => setPriority(e.target.value)}
          aria-label="Priority"
        >
          <option value="High">High Priority</option>
          <option value="Medium">Medium Priority</option>
          <option value="Low">Low Priority</option>
        </select>

        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          aria-label="Workflow status"
        >
          <option value="todo">To Do</option>
          <option value="in-progress">In Progress</option>
          <option value="done">Done</option>
        </select>

        <input
          type="text"
          placeholder="Category"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          aria-label="Category"
        />

        <input
          type="date"
          value={dueDate}
          onChange={(e) => setDueDate(e.target.value)}
          aria-label="Due date"
        />

        <select
          value={assigneeId}
          onChange={(e) => setAssigneeId(e.target.value)}
          aria-label="Assignee"
        >
          {assigneeOptions.length === 0 ? (
            <option value="">Unassigned</option>
          ) : (
            assigneeOptions.map((member) => (
              <option key={member.id} value={member.id}>
                {member.name}
              </option>
            ))
          )}
        </select>
      </div>

      <div className="task-form-subtasks">
        <div className="task-form-subtasks-header">
          <span>Subtasks ({subtasks.length})</span>
        </div>

        <div className="task-form-subtask-input-row">
          <input
            type="text"
            placeholder="Add a subtask and press Enter..."
            value={subtaskDraft}
            onChange={(e) => setSubtaskDraft(e.target.value)}
            onKeyDown={handleSubtaskKeyDown}
            aria-label="New subtask title"
          />
          <button
            type="button"
            className="secondary-action-btn"
            onClick={handleAddSubtaskDraft}
          >
            + Subtask
          </button>
        </div>

        {subtasks.length > 0 && (
          <ul className="task-form-subtask-list">
            {subtasks.map((item) => (
              <li key={item.id} className="task-form-subtask-item">
                <input
                  type="checkbox"
                  checked={item.completed}
                  onChange={() => handleToggleSubtask(item.id)}
                  aria-label={`Mark ${item.title || "subtask"} complete`}
                />
                <input
                  type="text"
                  className={item.completed ? "completed" : ""}
                  value={item.title}
                  onChange={(e) =>
                    handleEditSubtaskTitle(item.id, e.target.value)
                  }
                  aria-label="Edit subtask title"
                />
                <button
                  type="button"
                  className="task-form-subtask-remove"
                  onClick={() => handleRemoveSubtask(item.id)}
                  aria-label="Remove subtask"
                >
                  ✕
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <button type="submit" className="primary-action-btn">
        {editingTask ? "Save Changes" : "Add Task"}
      </button>
    </form>
  );
}