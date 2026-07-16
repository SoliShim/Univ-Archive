(function applyArchiveThemeBeforePaint() {
  const themeKey = "solisArchiveTheme";
  let savedTheme = null;

  try {
    savedTheme = window.localStorage.getItem(themeKey);
  } catch {
    // Use the system preference when storage is unavailable.
  }

  const systemTheme = window.matchMedia("(prefers-color-scheme: light)").matches
    ? "light"
    : "dark";

  document.documentElement.dataset.theme =
    savedTheme === "light" || savedTheme === "dark" ? savedTheme : systemTheme;
})();
