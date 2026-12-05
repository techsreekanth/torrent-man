import { create } from "zustand";

import {
  ipc,
  toIpcError,
  type GlobalStatistics,
  type IpcError,
  type TorrentEngineStatus,
  type TorrentsUpdate,
  type TorrentSummary,
} from "@/services/ipc";

export type InitialLoadStatus = "idle" | "loading" | "ready" | "error";
export type DirectoryStatus = "idle" | "loading" | "saving" | "error";

export interface TorrentSubscription {
  unsubscribe: () => void;
  /** Resolves once the listener is attached, or the attach attempt has finished failing. */
  ready: Promise<void>;
}

interface TorrentStore {
  engine: TorrentEngineStatus | null;
  torrents: TorrentSummary[];
  global: GlobalStatistics | null;
  selectedTorrentId: string | null;

  initialStatus: InitialLoadStatus;
  initialError: IpcError | null;
  actionError: IpcError | null;
  pendingTorrentIds: Record<string, boolean>;

  downloadDirectory: string | null;
  directoryStatus: DirectoryStatus;
  directoryError: IpcError | null;

  apply: (update: TorrentsUpdate) => void;
  subscribe: () => TorrentSubscription;
  loadInitial: () => Promise<void>;
  selectTorrent: (id: string | null) => void;
  clearActionError: () => void;

  addMagnet: (magnet: string, paused?: boolean) => Promise<TorrentSummary>;
  addTorrentFile: (paused?: boolean) => Promise<TorrentSummary | null>;
  pauseTorrent: (id: string) => Promise<void>;
  resumeTorrent: (id: string) => Promise<void>;
  removeTorrent: (id: string, deleteFiles?: boolean) => Promise<void>;

  loadDownloadDirectory: () => Promise<void>;
  changeDownloadDirectory: () => Promise<string | null>;
}

// Guard overlapping initial loads and prevent stale responses from overwriting
// newer `torrents:update` snapshots.
let loadRequestId = 0;
let snapshotVersion = 0;
let directoryRequestId = 0;

function upsertTorrent(
  torrents: readonly TorrentSummary[],
  summary: TorrentSummary,
): TorrentSummary[] {
  const index = torrents.findIndex((item) => item.id === summary.id);
  if (index === -1) {
    return [...torrents, summary];
  }
  return torrents.map((item) => (item.id === summary.id ? summary : item));
}

function setPending(
  pending: Record<string, boolean>,
  id: string,
  isPending: boolean,
): Record<string, boolean> {
  if (isPending) {
    return { ...pending, [id]: true };
  }
  return Object.fromEntries(Object.entries(pending).filter(([key]) => key !== id));
}

export const useTorrentStore = create<TorrentStore>()((set, get) => ({
  engine: null,
  torrents: [],
  global: null,
  selectedTorrentId: null,

  initialStatus: "idle",
  initialError: null,
  actionError: null,
  pendingTorrentIds: {},

  downloadDirectory: null,
  directoryStatus: "idle",
  directoryError: null,

  apply: (update) => {
    snapshotVersion += 1;
    set((state) => {
      const stillSelected =
        state.selectedTorrentId !== null &&
        update.torrents.some((item) => item.id === state.selectedTorrentId);

      const nextStatus: InitialLoadStatus = update.engine.state === "failed" ? "error" : "ready";

      return {
        engine: update.engine,
        torrents: update.torrents,
        global: update.global,
        selectedTorrentId: stillSelected ? state.selectedTorrentId : null,
        initialStatus: nextStatus,
        initialError:
          update.engine.state === "ready" || update.engine.state === "initialising"
            ? null
            : state.initialError,
      };
    });
  },

  subscribe: () => {
    let stop: (() => void) | undefined;
    let cancelled = false;
    let markReady: () => void = () => {};
    const ready = new Promise<void>((resolve) => {
      markReady = resolve;
    });

    void ipc
      .onTorrentsUpdate((update) => {
        get().apply(update);
      })
      .then((unlisten) => {
        if (cancelled) {
          unlisten();
        } else {
          stop = unlisten;
        }
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          set({ initialError: toIpcError(error), initialStatus: "error" });
        }
      })
      .finally(markReady);

    return {
      unsubscribe: () => {
        cancelled = true;
        stop?.();
      },
      ready,
    };
  },

  loadInitial: async () => {
    const requestId = ++loadRequestId;
    const startSnapshotVersion = snapshotVersion;
    set({ initialStatus: "loading", initialError: null });

    try {
      const engine = await ipc.getEngineStatus();
      if (requestId !== loadRequestId) return;

      if (engine.state === "failed") {
        set({
          engine,
          initialStatus: "error",
          initialError: null,
        });
        return;
      }

      if (engine.state === "initialising" || engine.state === "stopped") {
        // The listener is already attached. Stay on "loading" until the ready
        // event arrives so an empty list is not shown as a finished load.
        if (snapshotVersion === startSnapshotVersion) {
          set({
            engine,
            initialStatus: engine.state === "initialising" ? "loading" : "ready",
          });
        }
        return;
      }

      const [torrents, global] = await Promise.all([ipc.listTorrents(), ipc.getGlobalStatistics()]);
      if (requestId !== loadRequestId) return;

      // Only apply initial snapshot if no live `torrents:update` event arrived while awaiting.
      if (snapshotVersion === startSnapshotVersion) {
        set((state) => ({
          engine,
          torrents,
          global,
          initialStatus: "ready",
          initialError: null,
          selectedTorrentId:
            state.selectedTorrentId !== null &&
            torrents.some((item) => item.id === state.selectedTorrentId)
              ? state.selectedTorrentId
              : null,
        }));
      }
    } catch (error) {
      if (requestId !== loadRequestId) return;
      const ipcError = toIpcError(error);
      if (ipcError.code === "ENGINE_NOT_READY") {
        // Race between `getEngineStatus` ("ready") and teardown/startup: let events recover.
        set({ initialStatus: "ready" });
        return;
      }
      set({ initialStatus: "error", initialError: ipcError });
    }
  },

  selectTorrent: (id) => {
    set({ selectedTorrentId: id });
  },

  clearActionError: () => {
    set({ actionError: null });
  },

  addMagnet: async (magnet, paused = false) => {
    set({ actionError: null });
    const summary = await ipc.addMagnet({ magnet: magnet.trim(), paused });
    set((state) => ({
      torrents: upsertTorrent(state.torrents, summary),
      selectedTorrentId: summary.id,
    }));
    return summary;
  },

  addTorrentFile: async (paused = false) => {
    set({ actionError: null });
    const summary = await ipc.addTorrentFile({ paused });
    if (summary === null) {
      return null;
    }
    set((state) => ({
      torrents: upsertTorrent(state.torrents, summary),
      selectedTorrentId: summary.id,
    }));
    return summary;
  },

  pauseTorrent: async (id) => {
    if (get().pendingTorrentIds[id]) return;
    set((state) => ({
      pendingTorrentIds: setPending(state.pendingTorrentIds, id, true),
      actionError: null,
    }));
    try {
      const updated = await ipc.pauseTorrent(id);
      set((state) => ({
        torrents: upsertTorrent(state.torrents, updated),
      }));
    } catch (error) {
      const ipcError = toIpcError(error);
      if (ipcError.code !== "INVALID_STATE") {
        set({ actionError: ipcError });
      }
    } finally {
      set((state) => ({
        pendingTorrentIds: setPending(state.pendingTorrentIds, id, false),
      }));
    }
  },

  resumeTorrent: async (id) => {
    if (get().pendingTorrentIds[id]) return;
    set((state) => ({
      pendingTorrentIds: setPending(state.pendingTorrentIds, id, true),
      actionError: null,
    }));
    try {
      const updated = await ipc.resumeTorrent(id);
      set((state) => ({
        torrents: upsertTorrent(state.torrents, updated),
      }));
    } catch (error) {
      const ipcError = toIpcError(error);
      if (ipcError.code !== "INVALID_STATE") {
        set({ actionError: ipcError });
      }
    } finally {
      set((state) => ({
        pendingTorrentIds: setPending(state.pendingTorrentIds, id, false),
      }));
    }
  },

  removeTorrent: async (id, deleteFiles = false) => {
    if (get().pendingTorrentIds[id]) return;
    set((state) => ({
      pendingTorrentIds: setPending(state.pendingTorrentIds, id, true),
      actionError: null,
    }));
    try {
      await ipc.removeTorrent({ id, deleteFiles });
      set((state) => ({
        torrents: state.torrents.filter((item) => item.id !== id),
        selectedTorrentId: state.selectedTorrentId === id ? null : state.selectedTorrentId,
      }));
    } catch (error) {
      const ipcError = toIpcError(error);
      set({ actionError: ipcError });
      throw ipcError;
    } finally {
      set((state) => ({
        pendingTorrentIds: setPending(state.pendingTorrentIds, id, false),
      }));
    }
  },

  loadDownloadDirectory: async () => {
    const requestId = ++directoryRequestId;
    set({ directoryStatus: "loading", directoryError: null });
    try {
      const dir = await ipc.getDownloadDirectory();
      if (requestId !== directoryRequestId) return;
      set({ downloadDirectory: dir, directoryStatus: "idle", directoryError: null });
    } catch (error) {
      if (requestId !== directoryRequestId) return;
      set({ directoryStatus: "error", directoryError: toIpcError(error) });
    }
  },

  changeDownloadDirectory: async () => {
    if (get().directoryStatus === "saving") return null;
    set({ directoryStatus: "saving", directoryError: null });
    try {
      const nextDir = await ipc.setDownloadDirectory();
      if (nextDir === null) {
        set({ directoryStatus: "idle" });
        return null;
      }
      set({
        downloadDirectory: nextDir,
        directoryStatus: "idle",
        directoryError: null,
      });
      return nextDir;
    } catch (error) {
      const ipcError = toIpcError(error);
      set({ directoryStatus: "error", directoryError: ipcError });
      return null;
    }
  },
}));
