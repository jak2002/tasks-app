import "./SearchBar.css";

export default function SearchBar({
  search,
  setSearch,
}) {
  const clearSearch = () => {
    setSearch("");
  };

  return (
    <div className="search-container">
      <input
        type="text"
        placeholder="🔍 Search tasks..."
        value={search}
        onChange={(e) =>
          setSearch(e.target.value)
        }
        className="search-input"
      />

      {search && (
        <button
          className="clear-search-btn"
          onClick={clearSearch}
        >
          ✕
        </button>
      )}
    </div>
  );
}
