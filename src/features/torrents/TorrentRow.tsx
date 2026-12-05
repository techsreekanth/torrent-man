import type { KeyboardEvent } from "react";
import { AlertCircle, ArrowDown, ArrowUp, LoaderCircle } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { formatBytes, formatEta, formatProgress, formatSpeed } from "@/lib/format";
import { getTorrentDisplayName, TORRENT_STATUS_LABELS } from "@/lib/torrents";
import { cn } from "@/lib/utils";
import type { TorrentStatus, TorrentSummary } from "@/services/ipc";

interface TorrentRowProps {
  torrent: TorrentSummary;
  isSelected: boolean;
  isPending: boolean;
  onSelect: () => void;
  onKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => void;
  buttonRef: (el: HTMLButtonElement | null) => void;
}

const STATUS_BADGE_CLASSES: Record<TorrentStatus, string> = {
  fetchingMetadata: "border-primary/25 bg-accent-subtle text-accent-text",
  checkingFiles: "border-status-warning/30 bg-status-warning-subtle text-status-warning",
  downloading: "border-primary/30 bg-accent-subtle text-accent-text",
  paused: "border-border bg-muted text-muted-foreground",
  completed: "border-status-success/30 bg-status-success-subtle text-status-success",
  seeding: "border-status-success/30 bg-status-success-subtle text-status-success",
  error: "border-destructive/30 bg-status-danger-subtle text-status-danger",
};

const PROGRESS_BAR_CLASSES: Record<TorrentStatus, string> = {
  fetchingMetadata: "bg-primary/70",
  checkingFiles: "bg-status-warning",
  downloading: "bg-primary",
  paused: "bg-muted-foreground/50",
  completed: "bg-status-success",
  seeding: "bg-status-success",
  error: "bg-status-danger",
};

export function TorrentRow({
  torrent,
  isSelected,
  isPending,
  onSelect,
  onKeyDown,
  buttonRef,
}: TorrentRowProps) {
  const displayName = getTorrentDisplayName(torrent);
  const { stats, status, totalBytes, error } = torrent;
  const isIndeterminate = stats.progressPercent === null;
  const progressValue = stats.progressPercent ?? 0;
  const statusLabel = TORRENT_STATUS_LABELS[status];

  return (
    <button
      ref={buttonRef}
      type="button"
      role="option"
      aria-selected={isSelected}
      onClick={onSelect}
      onKeyDown={onKeyDown}
      className={cn(
        "border-border-subtle grid w-full grid-cols-[minmax(180px,2.2fr)_132px_136px_112px_56px_108px_64px] items-center gap-3 border-b px-5 py-2.5 text-left transition-colors outline-none",
        "focus-visible:ring-ring/60 focus-visible:ring-2 focus-visible:ring-inset",
        isSelected ? "bg-accent-subtle/55" : "hover:bg-muted/45",
      )}
    >
      {/* Name & secondary info */}
      <div className="min-w-0">
        <div className="flex items-center gap-1.5">
          {isPending ? (
            <LoaderCircle
              className="text-muted-foreground size-3.5 shrink-0 animate-spin"
              aria-hidden="true"
            />
          ) : null}
          <span className="text-foreground truncate text-[13px] font-medium">{displayName}</span>
        </div>
        {status === "error" && error ? (
          <p className="text-status-danger mt-0.5 flex items-center gap-1 truncate text-[11px]">
            <AlertCircle className="size-3 shrink-0" aria-hidden="true" />
            <span className="truncate">{error.message}</span>
          </p>
        ) : torrent.name === null ? (
          <p className="tf-caption mt-0.5 truncate text-[11px]">Resolving magnet metadata…</p>
        ) : null}
      </div>

      {/* Downloaded / Total size */}
      <div className="tf-mono-meta text-muted-foreground truncate text-[11px]">
        <span className="text-foreground/90">{formatBytes(stats.downloadedBytes)}</span>
        <span> / {formatBytes(totalBytes)}</span>
      </div>

      {/* Progress bar + percentage */}
      <div className="flex min-w-0 items-center gap-2">
        <div
          role="progressbar"
          aria-label={
            status === "checkingFiles"
              ? `Checking files for ${displayName}`
              : `Progress for ${displayName}`
          }
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={isIndeterminate ? undefined : Math.round(progressValue)}
          className="bg-muted relative h-1.5 flex-1 overflow-hidden rounded-full"
        >
          {isIndeterminate ? (
            <div
              className={cn(
                "h-full w-1/3 rounded-full",
                PROGRESS_BAR_CLASSES[status],
                status === "fetchingMetadata" || status === "checkingFiles" ? "animate-pulse" : "",
              )}
            />
          ) : (
            <div
              className={cn(
                "h-full rounded-full transition-[width] duration-200",
                PROGRESS_BAR_CLASSES[status],
              )}
              style={{ width: `${Math.min(100, Math.max(0, progressValue)).toFixed(1)}%` }}
            />
          )}
        </div>
        <span className="tf-mono-meta text-foreground/90 w-11 shrink-0 text-right text-[11px]">
          {formatProgress(stats.progressPercent)}
        </span>
      </div>

      {/* Download / Upload speed */}
      <div className="tf-mono-meta flex flex-col items-end text-[11px] leading-tight">
        <span className="text-foreground/90 inline-flex items-center gap-1">
          <ArrowDown className="text-muted-foreground size-2.5" aria-hidden="true" />
          {formatSpeed(stats.downloadSpeedBytesPerSec)}
        </span>
        <span className="text-muted-foreground inline-flex items-center gap-1">
          <ArrowUp className="size-2.5" aria-hidden="true" />
          {formatSpeed(stats.uploadSpeedBytesPerSec)}
        </span>
      </div>

      {/* Peers */}
      <div className="tf-mono-meta text-muted-foreground text-right text-[11px]">
        {stats.connectedPeers}
      </div>

      {/* Status */}
      <div className="flex justify-start">
        <Badge
          variant="outline"
          className={cn("h-5 px-1.5 text-[10px] font-medium", STATUS_BADGE_CLASSES[status])}
        >
          {statusLabel}
        </Badge>
      </div>

      {/* ETA */}
      <div className="tf-mono-meta text-muted-foreground text-right text-[11px]">
        {formatEta(stats.etaSeconds)}
      </div>
    </button>
  );
}
