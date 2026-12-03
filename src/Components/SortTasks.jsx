import "./SortTasks.css";

export default function SortTasks({
  sortBy,
  setSortBy,
}) {
  return (
    <div className="sort-container">
      <label>Sort By:</label>

      <select
        value={sortBy}
        onChange={(e) =>
          setSortBy(e.target.value)
        }
      >
        <option value="Newest">
          Newest
        </option>

        <option value="Oldest">
          Oldest
        </option>

        <option value="DueDate">
          Due Date
        </option>

        <option value="Priority">
          Priority
        </option>
      </select>
    </div>
  );
}