/**
 * The only module allowed to call Tauri `invoke`. Everything else imports the
 * typed functions exported here. Types mirror the Rust structs; the contract is
 * documented in docs/IPC_CONTRACT.md and all three must change together.
 */
import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";

/** Mirrors `HealthInfo` in src-tauri/src/commands/health.rs. */
export interface HealthInfo {
  appVersion: string;
  os: string;
  arch: string;
}

// ----- Torrent engine (mirrors src-tauri/src/torrent/models.rs) -----
// Units: sizes in bytes, speeds in bytes per second. `null` means unknown, never zero.

export type TorrentStatus =
  | "fetchingMetadata"
  | "checkingFiles"
  | "downloading"
  | "paused"
  | "completed"
  | "seeding"
  | "error";

export interface TorrentStatistics {
  downloadedBytes: number;
  uploadedBytes: number;
  /** 0 to 100. `null` when the total size is unknown. */
  progressPercent: number | null;
  downloadSpeedBytesPerSec: number;
  uploadSpeedBytesPerSec: number;
  connectedPeers: number;
  /** `null` = unknown, `0` = finished. */
  etaSeconds: number | null;
}

export interface TorrentError {
  message: string;
}

export interface TorrentSummary {
  /** Stable id: the lowercase hex info hash. */
  id: string;
  infoHash: string;
  name: string | null;
  status: TorrentStatus;
  totalBytes: number | null;
  stats: TorrentStatistics;
  downloadDirectory: string | null;
  /** `null` for torrents restored from a previous run. */
  addedAtUnixMs: number | null;
  error: TorrentError | null;
}

export interface TorrentFile {
  /** Relative to the torrent's `downloadDirectory`. */
  path: string;
  sizeBytes: number;
  downloadedBytes: number | null;
}

export interface PeerStatistics {
  connected: number;
  connecting: number;
  queued: number;
  seen: number;
  dead: number;
}

export interface TorrentDetails {
  summary: TorrentSummary;
  files: TorrentFile[];
  /** Only present while the torrent is live. */
  peers: PeerStatistics | null;
}

export type EngineState = "initialising" | "ready" | "failed" | "stopped";

export interface TorrentEngineStatus {
  state: EngineState;
  error: string | null;
  dhtEnabled: boolean;
  listenPort: number | null;
  persistenceEnabled: boolean;
  torrentCount: number;
}

export interface GlobalStatistics {
  downloadSpeedBytesPerSec: number;
  uploadSpeedBytesPerSec: number;
  sessionDownloadedBytes: number;
  sessionUploadedBytes: number;
  connectedPeers: number;
  torrentCount: number;
  activeTorrentCount: number;
}

/** Payload of the `torrents:update` event. */
export interface TorrentsUpdate {
  engine: TorrentEngineStatus;
  torrents: TorrentSummary[];
  /** `null` until the engine is ready. */
  global: GlobalStatistics | null;
}

export interface TorrentAddRequest {
  magnet: string;
  /** Add without starting. Defaults to `false`. */
  paused?: boolean;
}

export interface TorrentRemoveRequest {
  id: string;
  /** Also delete downloaded files. Defaults to `false`: files are kept. */
  deleteFiles?: boolean;
}

/** Stable error codes the backend can reject with (see docs/IPC_CONTRACT.md). */
export type IpcErrorCode =
  | "IO"
  | "INTERNAL"
  | "ENGINE_NOT_READY"
  | "ENGINE"
  | "INVALID_INPUT"
  | "INVALID_MAGNET"
  | "INVALID_TORRENT"
  | "TORRENT_ALREADY_EXISTS"
  | "TORRENT_NOT_FOUND"
  | "INVALID_STATE"
  | "INVALID_PATH"
  | "LIMIT_EXCEEDED"
  | "UNKNOWN";

export const TORRENTS_UPDATE_EVENT = "torrents:update";

/** Mirrors the serialized `AppError` in src-tauri/src/error.rs. */
export interface IpcErrorPayload {
  code: string;
  message: string;
}

/** Every failed command rejects with this, whatever the backend actually threw. */
export class IpcError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = "IpcError";
    this.code = code;
  }
}

/** Command name -> argument and result types. Add new commands here first. */
interface Commands {
  health_check: { args: undefined; result: HealthInfo };
  get_engine_status: { args: undefined; result: TorrentEngineStatus };
  add_magnet: { args: { request: TorrentAddRequest }; result: TorrentSummary };
  add_torrent_file: { args: { paused?: boolean }; result: TorrentSummary | null };
  list_torrents: { args: undefined; result: TorrentSummary[] };
  get_torrent_details: { args: { id: string }; result: TorrentDetails };
  pause_torrent: { args: { id: string }; result: TorrentSummary };
  resume_torrent: { args: { id: string }; result: TorrentSummary };
  remove_torrent: { args: { request: TorrentRemoveRequest }; result: null };
  get_global_statistics: { args: undefined; result: GlobalStatistics };
  get_download_directory: { args: undefined; result: string };
  set_download_directory: { args: undefined; result: string | null };
}

function isErrorPayload(value: unknown): value is IpcErrorPayload {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Record<string, unknown>;
  return typeof v.code === "string" && typeof v.message === "string";
}

export function toIpcError(error: unknown): IpcError {
  if (error instanceof IpcError) return error;
  if (isErrorPayload(error)) return new IpcError(error.code, error.message);
  return new IpcError("UNKNOWN", error instanceof Error ? error.message : String(error));
}

async function call<K extends keyof Commands>(
  command: K,
  args?: Commands[K]["args"],
): Promise<Commands[K]["result"]> {
  try {
    return await invoke<Commands[K]["result"]>(command, args);
  } catch (error) {
    throw toIpcError(error);
  }
}

export const ipc = {
  healthCheck: () => call("health_check"),

  getEngineStatus: () => call("get_engine_status"),
  /** Resolves at once with status `fetchingMetadata`; progress arrives via updates. */
  addMagnet: (request: TorrentAddRequest) => call("add_magnet", { request }),
  /** Opens the native `.torrent` file picker. Resolves with `null` if cancelled. */
  addTorrentFile: (options: { paused?: boolean } = {}) => call("add_torrent_file", options),
  listTorrents: () => call("list_torrents"),
  getTorrentDetails: (id: string) => call("get_torrent_details", { id }),
  pauseTorrent: (id: string) => call("pause_torrent", { id }),
  resumeTorrent: (id: string) => call("resume_torrent", { id }),
  /** Keeps downloaded files unless `deleteFiles` is `true`. */
  removeTorrent: (request: TorrentRemoveRequest) => call("remove_torrent", { request }),
  getGlobalStatistics: () => call("get_global_statistics"),
  getDownloadDirectory: () => call("get_download_directory"),
  /** Opens the native folder picker. Resolves with the new folder, or `null` if cancelled. */
  setDownloadDirectory: () => call("set_download_directory"),

  /**
   * Subscribes to live updates (about one per second, only when something changed).
   * Resolves with a function that stops listening.
   */
  onTorrentsUpdate: (handler: (update: TorrentsUpdate) => void): Promise<UnlistenFn> =>
    listen<TorrentsUpdate>(TORRENTS_UPDATE_EVENT, (event) => {
      handler(event.payload);
    }),
};
