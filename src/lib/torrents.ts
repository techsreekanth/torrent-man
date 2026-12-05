import type { TorrentFilterId } from "@/lib/navigation";
import type { IpcError, TorrentStatus, TorrentSummary } from "@/services/ipc";

const MAX_MAGNET_LENGTH = 8192;
const HEX_INFO_HASH_PATTERN = /\b([0-9a-f]{40})\b/i;
const MAGNET_BTIH_PATTERN = /xt=urn:btih:([a-z0-9]+)/i;

export const TORRENT_STATUS_LABELS: Record<TorrentStatus, string> = {
  fetchingMetadata: "Fetching metadata",
  checkingFiles: "Checking files",
  downloading: "Downloading",
  paused: "Paused",
  completed: "Completed",
  seeding: "Seeding",
  error: "Error",
};

export function getTorrentDisplayName(torrent: TorrentSummary): string {
  const trimmed = torrent.name?.trim();
  if (trimmed && trimmed.length > 0) {
    return trimmed;
  }
  return torrent.id.slice(0, 8);
}

/**
 * Matches sidebar filters per `docs/phases/PHASE_02.md`:
 * Downloading = downloading | fetchingMetadata | checkingFiles
 * Completed = completed | seeding
 * Seeding = seeding
 * Paused = paused
 * Failed = error
 */
export function matchesTorrentFilter(status: TorrentStatus, filter: TorrentFilterId): boolean {
  switch (filter) {
    case "all":
      return true;
    case "downloading":
      return (
        status === "downloading" || status === "fetchingMetadata" || status === "checkingFiles"
      );
    case "completed":
      return status === "completed" || status === "seeding";
    case "seeding":
      return status === "seeding";
    case "paused":
      return status === "paused";
    case "failed":
      return status === "error";
  }
}

export function canPauseTorrent(status: TorrentStatus): boolean {
  return status === "downloading" || status === "seeding" || status === "checkingFiles";
}

export function canResumeTorrent(status: TorrentStatus): boolean {
  return status === "paused" || status === "completed";
}

export function countTorrentsByFilter(
  torrents: readonly TorrentSummary[],
): Record<TorrentFilterId, number> {
  const counts: Record<TorrentFilterId, number> = {
    all: torrents.length,
    downloading: 0,
    completed: 0,
    seeding: 0,
    paused: 0,
    failed: 0,
  };

  for (const torrent of torrents) {
    if (matchesTorrentFilter(torrent.status, "downloading")) counts.downloading += 1;
    if (matchesTorrentFilter(torrent.status, "completed")) counts.completed += 1;
    if (matchesTorrentFilter(torrent.status, "seeding")) counts.seeding += 1;
    if (matchesTorrentFilter(torrent.status, "paused")) counts.paused += 1;
    if (matchesTorrentFilter(torrent.status, "failed")) counts.failed += 1;
  }

  return counts;
}

/**
 * Extracts the 40-character info hash from a `TORRENT_ALREADY_EXISTS` backend error.
 */
export function extractDuplicateTorrentId(error: IpcError): string | null {
  if (error.code !== "TORRENT_ALREADY_EXISTS") return null;
  const match = HEX_INFO_HASH_PATTERN.exec(error.message);
  return match?.[1]?.toLowerCase() ?? null;
}

/**
 * Lightweight client-side magnet validation matching backend rules before IPC.
 * Rust remains the authoritative validator.
 */
export function validateMagnetInput(raw: string): string | null {
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return "Enter a magnet link.";
  }
  if (!trimmed.toLowerCase().startsWith("magnet:?")) {
    return "Magnet link must start with magnet:?.";
  }
  if (new TextEncoder().encode(trimmed).length > MAX_MAGNET_LENGTH) {
    return "Magnet link exceeds the 8 KiB maximum length.";
  }
  if (!MAGNET_BTIH_PATTERN.test(trimmed)) {
    return "Magnet link must contain a BitTorrent v1 info hash (xt=urn:btih:…).";
  }
  return null;
}
