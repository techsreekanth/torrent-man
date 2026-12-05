import { useEffect, useRef } from "react";

import { AppShell } from "@/components/layout/AppShell";
import { Sidebar } from "@/components/layout/Sidebar";
import { StatusBar } from "@/components/layout/StatusBar";
import { Toolbar } from "@/components/layout/Toolbar";
import { TooltipProvider } from "@/components/ui/tooltip";
import { HealthIndicator } from "@/features/health/HealthIndicator";
import { SettingsView } from "@/features/settings/SettingsView";
import { TorrentDashboard } from "@/features/torrents/TorrentDashboard";
import { getSidebarSection, type SidebarSectionId } from "@/lib/navigation";
import { subscribeToSystemTheme } from "@/lib/theme";
import { useAppStore } from "@/stores/appStore";
import { useUiStore } from "@/stores/uiStore";

const SHORTCUT_TO_SECTION: Record<string, SidebarSectionId> = {
  "1": "all",
  "2": "downloading",
  "3": "completed",
  "4": "seeding",
  "5": "paused",
  "6": "failed",
  "7": "settings",
};

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tagName = target.tagName;
  return (
    target.isContentEditable ||
    tagName === "INPUT" ||
    tagName === "TEXTAREA" ||
    tagName === "SELECT"
  );
}

export default function App() {
  const activeSection = useUiStore((s) => s.activeSection);
  const searchQuery = useUiStore((s) => s.searchQuery);
  const theme = useUiStore((s) => s.theme);
  const resolvedTheme = useUiStore((s) => s.resolvedTheme);
  const setActiveSection = useUiStore((s) => s.setActiveSection);
  const setSearchQuery = useUiStore((s) => s.setSearchQuery);
  const clearSearchQuery = useUiStore((s) => s.clearSearchQuery);
  const cycleTheme = useUiStore((s) => s.cycleTheme);
  const syncSystemTheme = useUiStore((s) => s.syncSystemTheme);

  const checkHealth = useAppStore((s) => s.checkHealth);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    void checkHealth();
  }, [checkHealth]);

  useEffect(() => {
    syncSystemTheme();
    return subscribeToSystemTheme(syncSystemTheme);
  }, [syncSystemTheme]);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key === ",") {
        event.preventDefault();
        setActiveSection("settings");
        return;
      }

      if (isEditableElement(event.target)) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;

      if (event.key === "/") {
        if (activeSection !== "settings") {
          event.preventDefault();
          searchInputRef.current?.focus();
        }
        return;
      }

      const mappedSection = SHORTCUT_TO_SECTION[event.key];
      if (mappedSection) {
        event.preventDefault();
        setActiveSection(mappedSection);
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [activeSection, setActiveSection]);

  const isSettingsView = activeSection === "settings";
  const sectionLabel = getSidebarSection(activeSection).label;

  return (
    <TooltipProvider delayDuration={300}>
      <>
        <div className="sr-only" aria-live="polite">
          {sectionLabel}
        </div>
        <AppShell
          sidebar={
            <Sidebar
              activeSection={activeSection}
              onSelectSection={setActiveSection}
              counts={{
                all: 0,
                downloading: 0,
                completed: 0,
                seeding: 0,
                paused: 0,
                failed: 0,
              }}
            />
          }
          toolbar={
            <Toolbar
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              onClearSearch={clearSearchQuery}
              isSearchDisabled={isSettingsView}
              searchInputRef={searchInputRef}
              theme={theme}
              resolvedTheme={resolvedTheme}
              onCycleTheme={cycleTheme}
            />
          }
          statusBar={
            <StatusBar
              leftSlot={
                <HealthIndicator
                  onOpenDiagnostics={() => {
                    setActiveSection("settings");
                  }}
                />
              }
            />
          }
        >
          {isSettingsView ? <SettingsView /> : <TorrentDashboard filter={activeSection} />}
        </AppShell>
      </>
    </TooltipProvider>
  );
}
