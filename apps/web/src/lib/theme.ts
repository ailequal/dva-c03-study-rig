export type ThemeChoice = "system" | "light" | "dark";

/**
 * Inline script that applies the theme before the first paint, so the page
 * does not flash in the wrong theme. The server renders the chosen theme in
 * `data-theme` on the `html` element. With "system", the script follows the
 * color scheme of the operating system, also when it changes.
 */
export const themeScript = `(function () {
  var root = document.documentElement;
  var query = window.matchMedia("(prefers-color-scheme: dark)");
  function apply() {
    var theme = root.dataset.theme;
    root.classList.toggle("dark", theme === "dark" || (theme !== "light" && query.matches));
  }
  apply();
  query.addEventListener("change", apply);
})();`;

/** Applies a theme chosen on the settings page without a reload. */
export function applyTheme(theme: ThemeChoice): void {
  const root = document.documentElement;
  root.dataset.theme = theme;
  const systemDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
  root.classList.toggle("dark", theme === "dark" || (theme === "system" && systemDark));
}
