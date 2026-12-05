import { create } from "zustand";

import type { SidebarSectionId } from "@/lib/navigation";
import {
  applyThemeToDocument,
  getStoredThemePreference,
  resolveTheme,
  saveThemePreference,
  type ResolvedTheme,
  type ThemePreference,
} from "@/lib/theme";

interface UiStore {
  activeSection: SidebarSectionId;
  searchQuery: string;
  theme: ThemePreference;
  resolvedTheme: ResolvedTheme;
  setActiveSection: (section: SidebarSectionId) => void;
  setSearchQuery: (query: string) => void;
  clearSearchQuery: () => void;
  setTheme: (theme: ThemePreference) => void;
  cycleTheme: () => void;
  syncSystemTheme: () => void;
}

const initialTheme = getStoredThemePreference();

export const useUiStore = create<UiStore>()((set, get) => ({
  activeSection: "all",
  searchQuery: "",
  theme: initialTheme,
  resolvedTheme: resolveTheme(initialTheme),

  setActiveSection: (section) => {
    set({ activeSection: section });
  },

  setSearchQuery: (query) => {
    set({ searchQuery: query });
  },

  clearSearchQuery: () => {
    set({ searchQuery: "" });
  },

  setTheme: (theme) => {
    saveThemePreference(theme);
    const resolvedTheme = applyThemeToDocument(theme);
    set({ theme, resolvedTheme });
  },

  cycleTheme: () => {
    const order: readonly ThemePreference[] = ["system", "light", "dark"];
    const current = get().theme;
    const nextIndex = (order.indexOf(current) + 1) % order.length;
    const nextTheme = order[nextIndex] ?? "system";
    get().setTheme(nextTheme);
  },

  syncSystemTheme: () => {
    const { theme } = get();
    const resolvedTheme = applyThemeToDocument(theme);
    set({ resolvedTheme });
  },
}));
