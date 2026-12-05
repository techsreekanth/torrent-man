import { beforeEach, expect, test } from "vitest";

import {
  applyThemeToDocument,
  getStoredThemePreference,
  isThemePreference,
  resolveTheme,
  saveThemePreference,
} from "./theme";

beforeEach(() => {
  window.localStorage.clear();
  document.documentElement.classList.remove("dark");
  delete document.documentElement.dataset.theme;
});

test("validates theme preferences", () => {
  expect(isThemePreference("system")).toBe(true);
  expect(isThemePreference("light")).toBe(true);
  expect(isThemePreference("dark")).toBe(true);
  expect(isThemePreference("sepia")).toBe(false);
});

test("persists and restores stored theme preference", () => {
  expect(getStoredThemePreference()).toBe("system");
  saveThemePreference("dark");
  expect(getStoredThemePreference()).toBe("dark");
});

test("applies dark and light classes to document root", () => {
  expect(resolveTheme("dark")).toBe("dark");
  applyThemeToDocument("dark");
  expect(document.documentElement.classList.contains("dark")).toBe(true);
  expect(document.documentElement.dataset.theme).toBe("dark");

  applyThemeToDocument("light");
  expect(document.documentElement.classList.contains("dark")).toBe(false);
  expect(document.documentElement.dataset.theme).toBe("light");
});
