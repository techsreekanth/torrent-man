import { useEffect, useMemo, useRef, useState } from "react";

import { AppShell } from "@/components/layout/AppShell";
import { Sidebar } from "@/components/layout/Sidebar";
import { StatusBar } from "@/components/layout/StatusBar";
import { Toolbar } from "@/components/layout/Toolbar";
import { TooltipProvider } from "@/components/ui/tooltip";
import { HealthIndicator } from "@/features/health/HealthIndicator";
import { SettingsView } from "@/features/settings/SettingsView";
import { AddMagnetDialog } from "@/features/torrents/AddMagnetDialog";
import { AddTorrentDialog } from "@/features/torrents/AddTorrentDialog";
import { RemoveTorrentDialog } from "@/features/torrents/RemoveTorrentDialog";
import { TorrentDashboard } from "@/features/torrents/TorrentDashboard";
import { getSidebarSection, type SidebarSectionId } from "@/lib/navigation";
import { subscribeToSystemTheme } from "@/lib/theme";
import { canPauseTorrent, canResumeTorrent, countTorrentsByFilter } from "@/lib/torrents";
import { useAppStore } from "@/stores/appStore";
import { useTorrentStore } from "@/stores/torrentStore";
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

  const engine = useTorrentStore((s) => s.engine);
  const torrents = useTorrentStore((s) => s.torrents);
  const global = useTorrentStore((s) => s.global);
  const selectedTorrentId = useTorrentStore((s) => s.selectedTorrentId);
  const pendingTorrentIds = useTorrentStore((s) => s.pendingTorrentIds);
  const pauseTorrent = useTorrentStore((s) => s.pauseTorrent);
  const resumeTorrent = useTorrentStore((s) => s.resumeTorrent);

  const [addMagnetOpen, setAddMagnetOpen] = useState(false);
  const [addTorrentOpen, setAddTorrentOpen] = useState(false);
  const [removeDialogOpen, setRemoveDialogOpen] = useState(false);

  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    void checkHealth();
  }, [checkHealth]);

  useEffect(() => {
    let cancelled = false;
    const subscription = useTorrentStore.getState().subscribe();
    // Wait until the listener exists. The engine can become ready in the same
    // moment the window opens, and a status read that happens first would miss
    // that one-time event.
    void subscription.ready.then(() => {
      if (cancelled) return;
      void useTorrentStore.getState().loadInitial();
      void useTorrentStore.getState().loadDownloadDirectory();
    });
    return () => {
      cancelled = true;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    syncSystemTheme();
    return subscribeToSystemTheme(syncSystemTheme);
  }, [syncSystemTheme]);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (addMagnetOpen || addTorrentOpen || removeDialogOpen) return;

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
  }, [activeSection, setActiveSection, addMagnetOpen, addTorrentOpen, removeDialogOpen]);

  const counts = useMemo(() => countTorrentsByFilter(torrents), [torrents]);
  const selectedTorrent = useMemo(
    () => torrents.find((item) => item.id === selectedTorrentId) ?? null,
    [torrents, selectedTorrentId],
  );

  const isSettingsView = activeSection === "settings";
  const sectionLabel = getSidebarSection(activeSection).label;
  const isEngineReady = engine?.state === "ready";
  const isSelectedPending = selectedTorrent
    ? Boolean(pendingTorrentIds[selectedTorrent.id])
    : false;

  const canAdd = isEngineReady;
  const canResume =
    isEngineReady &&
    !isSettingsView &&
    selectedTorrent !== null &&
    !isSelectedPending &&
    canResumeTorrent(selectedTorrent.status);
  const canPause =
    isEngineReady &&
    !isSettingsView &&
    selectedTorrent !== null &&
    !isSelectedPending &&
    canPauseTorrent(selectedTorrent.status);
  const canRemove =
    isEngineReady && !isSettingsView && selectedTorrent !== null && !isSelectedPending;

  const addDisabledReason =
    engine?.state === "failed"
      ? "Torrent engine failed to start"
      : "Torrent engine is initialising…";

  const resumeDisabledReason = !isEngineReady
    ? addDisabledReason
    : selectedTorrent === null
      ? "Select a paused or completed torrent to resume"
      : "This torrent cannot be resumed in its current state";

  const pauseDisabledReason = !isEngineReady
    ? addDisabledReason
    : selectedTorrent === null
      ? "Select an active torrent to pause"
      : "This torrent cannot be paused in its current state";

  const removeDisabledReason = !isEngineReady ? addDisabledReason : "Select a torrent to remove";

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
              counts={counts}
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
              canAdd={canAdd}
              canResume={canResume}
              canPause={canPause}
              canRemove={canRemove}
              addDisabledReason={addDisabledReason}
              resumeDisabledReason={resumeDisabledReason}
              pauseDisabledReason={pauseDisabledReason}
              removeDisabledReason={removeDisabledReason}
              onAddTorrent={() => {
                setAddTorrentOpen(true);
              }}
              onAddMagnet={() => {
                setAddMagnetOpen(true);
              }}
              onResume={() => {
                if (selectedTorrent) {
                  void resumeTorrent(selectedTorrent.id);
                }
              }}
              onPause={() => {
                if (selectedTorrent) {
                  void pauseTorrent(selectedTorrent.id);
                }
              }}
              onRemove={() => {
                if (selectedTorrent) {
                  setRemoveDialogOpen(true);
                }
              }}
            />
          }
          statusBar={
            <StatusBar
              engine={engine}
              global={global}
              torrentCountFallback={torrents.length}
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
          {isSettingsView ? (
            <SettingsView />
          ) : (
            <TorrentDashboard
              filter={activeSection}
              onOpenAddTorrent={() => {
                setAddTorrentOpen(true);
              }}
              onOpenAddMagnet={() => {
                setAddMagnetOpen(true);
              }}
            />
          )}
        </AppShell>

        <AddMagnetDialog open={addMagnetOpen} onOpenChange={setAddMagnetOpen} />
        <AddTorrentDialog open={addTorrentOpen} onOpenChange={setAddTorrentOpen} />
        <RemoveTorrentDialog
          key={selectedTorrent?.id ?? "none"}
          torrent={selectedTorrent}
          open={removeDialogOpen}
          onOpenChange={setRemoveDialogOpen}
        />
      </>
    </TooltipProvider>
  );
}
