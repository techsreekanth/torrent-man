// Applies the saved theme before first paint.
// Must stay in sync with THEME_STORAGE_KEY in src/lib/theme.ts.
// External and blocking so the Tauri CSP can keep scripts at 'self' (no inline script).
(() => {
  const storageKey = "torrentflow.theme";
  let preference = "system";
  try {
    const stored = window.localStorage.getItem(storageKey);
    if (stored === "light" || stored === "dark" || stored === "system") {
      preference = stored;
    }
  } catch {
    preference = "system";
  }

  let systemDark = false;
  try {
    systemDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
  } catch {
    systemDark = false;
  }

  const dark = preference === "dark" || (preference === "system" && systemDark);
  const root = document.documentElement;
  root.classList.toggle("dark", dark);
  root.dataset.theme = dark ? "dark" : "light";
})();
