import "./ThemeToggle.css";

export default function ThemeToggle({
  theme,
  toggleTheme,
}) {
  return (
    <button
      className="theme-toggle"
      onClick={toggleTheme}
    >
      {theme === "light" ? "🌙 Dark" : "☀️ Light"}
    </button>
  );
}