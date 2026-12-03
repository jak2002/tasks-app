import "./Filter.css";

export default function Filter({
  filter,
  setFilter,
}) {
  return (
    <div className="filter-container">
      <label>Filter Tasks:</label>

      <select
        value={filter}
        onChange={(e) =>
          setFilter(e.target.value)
        }
      >
        <option value="All">
          All Tasks
        </option>

        <option value="Completed">
          Completed
        </option>

        <option value="Pending">
          Pending
        </option>

        <option value="High">
          High Priority
        </option>

        <option value="Medium">
          Medium Priority
        </option>

        <option value="Low">
          Low Priority
        </option>
      </select>
    </div>
  );
}