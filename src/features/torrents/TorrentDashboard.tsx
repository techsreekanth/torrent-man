import { useRef, type KeyboardEvent } from "react";
import {
  AlertCircle,
  ArrowDownCircle,
  ArrowUpCircle,
  CheckCircle2,
  FilePlus2,
  Layers,
  Link2,
  PauseCircle,
  Search,
  type LucideIcon,
} from "lucide-react";

import { EmptyState } from "@/components/states/EmptyState";
import { ErrorState } from "@/components/states/ErrorState";
import { Kbd } from "@/components/states/Kbd";
import { LoadingState } from "@/components/states/LoadingState";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { TorrentRow } from "@/features/torrents/TorrentRow";
import { getSidebarSection, type TorrentFilterId } from "@/lib/navigation";
import { getTorrentDisplayName, matchesTorrentFilter } from "@/lib/torrents";
import { useTorrentStore } from "@/stores/torrentStore";
import { useUiStore } from "@/stores/uiStore";

const FILTER_ICONS: Record<TorrentFilterId, LucideIcon> = {
  all: Layers,
  downloading: ArrowDownCircle,
  completed: CheckCircle2,
  seeding: ArrowUpCircle,
  paused: PauseCircle,
  failed: AlertCircle,
};

interface TorrentDashboardProps {
  filter: TorrentFilterId;
  onOpenAddTorrent: () => void;
  onOpenAddMagnet: () => void;
}

export function TorrentDashboard({
  filter,
  onOpenAddTorrent,
  onOpenAddMagnet,
}: TorrentDashboardProps) {
  const searchQuery = useUiStore((s) => s.searchQuery);
  const clearSearchQuery = useUiStore((s) => s.clearSearchQuery);
  const setActiveSection = useUiStore((s) => s.setActiveSection);

  const engine = useTorrentStore((s) => s.engine);
  const torrents = useTorrentStore((s) => s.torrents);
  const selectedTorrentId = useTorrentStore((s) => s.selectedTorrentId);
  const initialStatus = useTorrentStore((s) => s.initialStatus);
  const initialError = useTorrentStore((s) => s.initialError);
  const actionError = useTorrentStore((s) => s.actionError);
  const pendingTorrentIds = useTorrentStore((s) => s.pendingTorrentIds);
  const selectTorrent = useTorrentStore((s) => s.selectTorrent);
  const loadInitial = useTorrentStore((s) => s.loadInitial);
  const clearActionError = useTorrentStore((s) => s.clearActionError);

  const rowRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const section = getSidebarSection(filter);
  const SectionIcon = FILTER_ICONS[filter];
  const trimmedQuery = searchQuery.trim();
  const normalizedQuery = trimmedQuery.toLowerCase();
  const isSearching = trimmedQuery.length > 0;
  const isEngineReady = engine?.state === "ready";

  const filteredTorrents = torrents.filter((torrent) => {
    if (!matchesTorrentFilter(torrent.status, filter)) return false;
    if (!isSearching) return true;
    const displayName = getTorrentDisplayName(torrent).toLowerCase();
    return (
      displayName.includes(normalizedQuery) || torrent.id.toLowerCase().includes(normalizedQuery)
    );
  });

  function handleRowKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    if (filteredTorrents.length === 0) return;

    let nextIndex: number | null = null;
    if (event.key === "ArrowDown") {
      nextIndex = Math.min(filteredTorrents.length - 1, index + 1);
    } else if (event.key === "ArrowUp") {
      nextIndex = Math.max(0, index - 1);
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = filteredTorrents.length - 1;
    }

    if (nextIndex === null) return;
    event.preventDefault();
    const target = filteredTorrents[nextIndex];
    if (target) {
      selectTorrent(target.id);
      rowRefs.current[nextIndex]?.focus();
    }
  }

  const isLoadingEngine =
    torrents.length === 0 &&
    (initialStatus === "loading" || engine?.state === "initialising") &&
    initialError === null;

  const engineFailedMessage =
    engine?.state === "failed"
      ? (engine.error ?? "The torrent engine failed to start.")
      : initialError?.message;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="border-border-subtle flex shrink-0 items-center justify-between border-b px-5 py-2.5">
        <div className="flex items-center gap-2.5">
          <h2 className="tf-heading-page">{section.label}</h2>
          <span className="tf-mono-meta text-muted-foreground">
            {filteredTorrents.length} {filteredTorrents.length === 1 ? "item" : "items"}
          </span>
          {isSearching ? (
            <Badge variant="outline" className="h-5 gap-1 px-1.5 text-[11px] font-normal">
              Filter: &ldquo;{trimmedQuery}&rdquo;
            </Badge>
          ) : null}
        </div>

        {engine?.state === "initialising" ? (
          <Badge variant="secondary" className="text-muted-foreground text-[11px] font-normal">
            Engine initialising…
          </Badge>
        ) : engine?.state === "failed" ? (
          <Badge variant="destructive" className="text-[11px] font-normal">
            Engine failed
          </Badge>
        ) : null}
      </div>

      {engineFailedMessage ? (
        <div className="border-border-subtle border-b px-5 py-2.5">
          <ErrorState
            compact
            title="Torrent engine unavailable"
            message={engineFailedMessage}
            code={initialError?.code}
            onRetry={
              engine?.state !== "failed"
                ? () => {
                    void loadInitial();
                  }
                : undefined
            }
            retryLabel="Retry"
          />
        </div>
      ) : null}

      {actionError ? (
        <div className="border-border-subtle border-b px-5 py-2.5">
          <ErrorState
            compact
            title="Action failed"
            message={actionError.message}
            code={actionError.code}
            onRetry={clearActionError}
            retryLabel="Dismiss"
          />
        </div>
      ) : null}

      <div className="flex min-h-0 flex-1 flex-col overflow-x-auto">
        <div className="min-w-[740px] flex-1 flex-col flex min-h-0">
          <div
            aria-hidden="true"
            className="border-border-subtle bg-surface-subtle/50 text-muted-foreground grid grid-cols-[minmax(180px,2.2fr)_132px_136px_112px_56px_108px_64px] items-center gap-3 border-b px-5 py-1.5 text-[11px] font-medium select-none"
          >
            <span>Name</span>
            <span>Size</span>
            <span>Progress</span>
            <span className="text-right">Speed</span>
            <span className="text-right">Peers</span>
            <span>Status</span>
            <span className="text-right">ETA</span>
          </div>

          {isLoadingEngine ? (
            <div className="flex flex-1 items-center justify-center p-6">
              <LoadingState
                label="Starting torrent engine…"
                description="Initialising BitTorrent session and loading saved transfers."
              />
            </div>
          ) : filteredTorrents.length === 0 ? (
            <div className="flex flex-1 items-center justify-center p-6">
              {isSearching ? (
                <EmptyState
                  icon={Search}
                  title="No matching torrents"
                  description={`No torrents match "${trimmedQuery}" in ${section.label}.`}
                  actions={
                    <Button type="button" variant="outline" size="sm" onClick={clearSearchQuery}>
                      Clear search
                    </Button>
                  }
                />
              ) : (
                <EmptyState
                  icon={SectionIcon}
                  title={section.emptyTitle}
                  description={section.emptyDescription}
                  actions={
                    filter === "all" ? (
                      <>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={!isEngineReady}
                          onClick={onOpenAddTorrent}
                        >
                          <FilePlus2 aria-hidden="true" />
                          Add Torrent
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={!isEngineReady}
                          onClick={onOpenAddMagnet}
                        >
                          <Link2 aria-hidden="true" />
                          Add Magnet Link
                        </Button>
                      </>
                    ) : (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setActiveSection("all");
                        }}
                      >
                        View All Torrents
                      </Button>
                    )
                  }
                  footer={
                    <p className="tf-caption flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
                      <span className="inline-flex items-center gap-1">
                        <Kbd>1</Kbd>–<Kbd>6</Kbd> Views
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Kbd>/</Kbd> Search
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Kbd>⌘,</Kbd> Settings
                      </span>
                    </p>
                  }
                />
              )}
            </div>
          ) : (
            <div
              role="listbox"
              aria-label={`${section.label} list`}
              className="min-h-0 flex-1 overflow-y-auto"
            >
              {filteredTorrents.map((torrent, index) => (
                <TorrentRow
                  key={torrent.id}
                  torrent={torrent}
                  isSelected={selectedTorrentId === torrent.id}
                  isPending={Boolean(pendingTorrentIds[torrent.id])}
                  onSelect={() => {
                    selectTorrent(torrent.id);
                  }}
                  onKeyDown={(event) => {
                    handleRowKeyDown(event, index);
                  }}
                  buttonRef={(el) => {
                    rowRefs.current[index] = el;
                  }}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
