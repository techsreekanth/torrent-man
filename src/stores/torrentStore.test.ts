import { beforeEach, expect, test, vi } from "vitest";

import { ipc, IpcError, type TorrentSummary } from "@/services/ipc";

import { useTorrentStore } from "./torrentStore";

vi.mock("@/services/ipc", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/ipc")>();
  return {
    ...actual,
    ipc: {
      healthCheck: vi.fn(),
      getEngineStatus: vi.fn(),
      addMagnet: vi.fn(),
      addTorrentFile: vi.fn(),
      listTorrents: vi.fn(),
      getTorrentDetails: vi.fn(),
      pauseTorrent: vi.fn(),
      resumeTorrent: vi.fn(),
      removeTorrent: vi.fn(),
      getGlobalStatistics: vi.fn(),
      getDownloadDirectory: vi.fn(),
      setDownloadDirectory: vi.fn(),
      onTorrentsUpdate: vi.fn(),
    },
  };
});

const SAMPLE_TORRENT: TorrentSummary = {
  id: "dd8255ecdc7ca55fb0bbf81323d87062db1f6d1c",
  infoHash: "dd8255ecdc7ca55fb0bbf81323d87062db1f6d1c",
  name: "example.iso",
  status: "downloading",
  totalBytes: 1000,
  stats: {
    downloadedBytes: 250,
    uploadedBytes: 0,
    progressPercent: 25,
    downloadSpeedBytesPerSec: 100,
    uploadSpeedBytesPerSec: 0,
    connectedPeers: 3,
    etaSeconds: 7,
  },
  downloadDirectory: "/Downloads",
  addedAtUnixMs: 1_700_000_000_000,
  error: null,
};

beforeEach(() => {
  vi.clearAllMocks();
  useTorrentStore.setState({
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
  });
});

test("loadInitial loads torrents and global stats when engine is ready", async () => {
  vi.mocked(ipc.getEngineStatus).mockResolvedValue({
    state: "ready",
    error: null,
    dhtEnabled: true,
    listenPort: 54176,
    persistenceEnabled: true,
    torrentCount: 1,
  });
  vi.mocked(ipc.listTorrents).mockResolvedValue([SAMPLE_TORRENT]);
  vi.mocked(ipc.getGlobalStatistics).mockResolvedValue({
    downloadSpeedBytesPerSec: 100,
    uploadSpeedBytesPerSec: 0,
    sessionDownloadedBytes: 250,
    sessionUploadedBytes: 0,
    connectedPeers: 3,
    torrentCount: 1,
    activeTorrentCount: 1,
  });

  await useTorrentStore.getState().loadInitial();

  const state = useTorrentStore.getState();
  expect(state.initialStatus).toBe("ready");
  expect(state.torrents).toEqual([SAMPLE_TORRENT]);
  expect(state.global?.activeTorrentCount).toBe(1);
});

test("loadInitial stays loading while the engine is still initialising", async () => {
  vi.mocked(ipc.getEngineStatus).mockResolvedValue({
    state: "initialising",
    error: null,
    dhtEnabled: false,
    listenPort: null,
    persistenceEnabled: true,
    torrentCount: 0,
  });

  await useTorrentStore.getState().loadInitial();

  expect(useTorrentStore.getState().initialStatus).toBe("loading");
  expect(useTorrentStore.getState().engine?.state).toBe("initialising");
  expect(ipc.listTorrents).not.toHaveBeenCalled();
});

test("loadInitial ignores stale response if torrents:update arrives mid-flight", async () => {
  let resolveList!: (value: TorrentSummary[]) => void;
  vi.mocked(ipc.getEngineStatus).mockResolvedValue({
    state: "ready",
    error: null,
    dhtEnabled: true,
    listenPort: 54176,
    persistenceEnabled: true,
    torrentCount: 0,
  });
  vi.mocked(ipc.listTorrents).mockReturnValue(
    new Promise((resolve) => {
      resolveList = resolve;
    }),
  );
  vi.mocked(ipc.getGlobalStatistics).mockResolvedValue({
    downloadSpeedBytesPerSec: 0,
    uploadSpeedBytesPerSec: 0,
    sessionDownloadedBytes: 0,
    sessionUploadedBytes: 0,
    connectedPeers: 0,
    torrentCount: 0,
    activeTorrentCount: 0,
  });

  const pendingLoad = useTorrentStore.getState().loadInitial();
  await Promise.resolve();

  // Live update arrives while listTorrents is still awaiting.
  useTorrentStore.getState().apply({
    engine: {
      state: "ready",
      error: null,
      dhtEnabled: true,
      listenPort: 54176,
      persistenceEnabled: true,
      torrentCount: 1,
    },
    torrents: [SAMPLE_TORRENT],
    global: {
      downloadSpeedBytesPerSec: 100,
      uploadSpeedBytesPerSec: 0,
      sessionDownloadedBytes: 250,
      sessionUploadedBytes: 0,
      connectedPeers: 3,
      torrentCount: 1,
      activeTorrentCount: 1,
    },
  });

  resolveList([]);
  await pendingLoad;

  expect(useTorrentStore.getState().torrents).toEqual([SAMPLE_TORRENT]);
});

test("subscribe cleans up immediately if unmounted before onTorrentsUpdate resolves", async () => {
  let resolveListen!: (fn: () => void) => void;
  const unlisten = vi.fn();
  vi.mocked(ipc.onTorrentsUpdate).mockReturnValue(
    new Promise((resolve) => {
      resolveListen = resolve;
    }),
  );

  const subscription = useTorrentStore.getState().subscribe();
  subscription.unsubscribe();
  resolveListen(unlisten);
  await subscription.ready;

  expect(unlisten).toHaveBeenCalledTimes(1);
});

test("subscribe does not resolve ready until the listener is attached", async () => {
  let resolveListen!: (fn: () => void) => void;
  vi.mocked(ipc.onTorrentsUpdate).mockReturnValue(
    new Promise((resolve) => {
      resolveListen = resolve;
    }),
  );

  const subscription = useTorrentStore.getState().subscribe();
  let attached = false;
  void subscription.ready.then(() => {
    attached = true;
  });
  await Promise.resolve();
  expect(attached).toBe(false);

  resolveListen(vi.fn());
  await subscription.ready;
  expect(attached).toBe(true);
  subscription.unsubscribe();
});

test("pauseTorrent ignores INVALID_STATE errors without surfacing actionError", async () => {
  useTorrentStore.setState({ torrents: [SAMPLE_TORRENT] });
  vi.mocked(ipc.pauseTorrent).mockRejectedValue(new IpcError("INVALID_STATE", "already paused"));

  await useTorrentStore.getState().pauseTorrent(SAMPLE_TORRENT.id);

  expect(useTorrentStore.getState().actionError).toBeNull();
  expect(useTorrentStore.getState().pendingTorrentIds[SAMPLE_TORRENT.id]).toBeUndefined();
});

test("removeTorrent keeps list entry when backend rejects deleteFiles with INVALID_PATH", async () => {
  useTorrentStore.setState({ torrents: [SAMPLE_TORRENT], selectedTorrentId: SAMPLE_TORRENT.id });
  vi.mocked(ipc.removeTorrent).mockRejectedValue(
    new IpcError("INVALID_PATH", "symlink escape refused"),
  );

  await expect(
    useTorrentStore.getState().removeTorrent(SAMPLE_TORRENT.id, true),
  ).rejects.toMatchObject({ code: "INVALID_PATH" });

  expect(useTorrentStore.getState().torrents).toHaveLength(1);
  expect(useTorrentStore.getState().selectedTorrentId).toBe(SAMPLE_TORRENT.id);
});
