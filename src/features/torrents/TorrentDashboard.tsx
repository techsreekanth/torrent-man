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
  Settings,
  type LucideIcon,
} from "lucide-react";

import { EmptyState } from "@/components/states/EmptyState";
import { ErrorState } from "@/components/states/ErrorState";
import { Kbd } from "@/components/states/Kbd";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getSidebarSection, type TorrentFilterId } from "@/lib/navigation";
import { useAppStore } from "@/stores/appStore";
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
}

export function TorrentDashboard({ filter }: TorrentDashboardProps) {
  const searchQuery = useUiStore((s) => s.searchQuery);
  const clearSearchQuery = useUiStore((s) => s.clearSearchQuery);
  const setActiveSection = useUiStore((s) => s.setActiveSection);

  const health = useAppStore((s) => s.health);
  const checkHealth = useAppStore((s) => s.checkHealth);

  const section = getSidebarSection(filter);
  const SectionIcon = FILTER_ICONS[filter];
  const trimmedQuery = searchQuery.trim();
  const isSearching = trimmedQuery.length > 0;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="border-border-subtle flex shrink-0 items-center justify-between border-b px-5 py-2.5">
        <div className="flex items-center gap-2.5">
          <h2 className="tf-heading-page">{section.label}</h2>
          <span className="tf-mono-meta text-muted-foreground">0 items</span>
          {isSearching ? (
            <Badge variant="outline" className="h-5 gap-1 px-1.5 text-[11px] font-normal">
              Filter: &ldquo;{trimmedQuery}&rdquo;
            </Badge>
          ) : null}
        </div>

        <Badge variant="secondary" className="text-muted-foreground text-[11px] font-normal">
          Phase 1 · Engine integration in Phase 2
        </Badge>
      </div>

      {health.status === "error" ? (
        <div className="border-border-subtle border-b px-5 py-2.5">
          <ErrorState
            compact
            title="Backend unavailable"
            message={health.error.message}
            code={health.error.code}
            onRetry={() => {
              void checkHealth();
            }}
            retryLabel="Retry"
          />
        </div>
      ) : null}

      <div
        aria-hidden="true"
        className="border-border-subtle bg-surface-subtle/50 text-muted-foreground hidden grid-cols-[minmax(180px,2fr)_88px_120px_92px_96px_76px] items-center gap-3 border-b px-5 py-1.5 text-[11px] font-medium select-none sm:grid"
      >
        <span>Name</span>
        <span>Size</span>
        <span>Progress</span>
        <span>Status</span>
        <span>Speed</span>
        <span className="text-right">ETA</span>
      </div>

      <div className="flex flex-1 items-center justify-center p-6">
        {isSearching ? (
          <EmptyState
            icon={Search}
            title="No matching torrents"
            description={`No torrents match "${trimmedQuery}". Torrent operations and queue persistence are not active in Phase 1.`}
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
            badge={
              <Badge variant="outline" className="text-muted-foreground text-[11px] font-normal">
                Empty workspace
              </Badge>
            }
            actions={
              filter === "all" ? (
                <>
                  <Button type="button" variant="outline" size="sm" disabled>
                    <FilePlus2 aria-hidden="true" />
                    Add .torrent (Phase 2)
                  </Button>
                  <Button type="button" variant="outline" size="sm" disabled>
                    <Link2 aria-hidden="true" />
                    Add magnet link (Phase 2)
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setActiveSection("settings");
                    }}
                  >
                    <Settings aria-hidden="true" />
                    Settings &amp; Diagnostics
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
    </div>
  );
}
