import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";

import {
  IpcError,
  TORRENTS_UPDATE_EVENT,
  type TorrentSummary,
  type TorrentsUpdate,
} from "@/services/ipc";

import App from "./App";
import { useAppStore } from "./stores/appStore";
import { useTorrentStore } from "./stores/torrentStore";
import { useUiStore } from "./stores/uiStore";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn() }));
vi.mock("@tauri-apps/api/event", () => ({ listen: vi.fn() }));

const SAMPLE_ID = "dd8255ecdc7ca55fb0bbf81323d87062db1f6d1c";

function makeTorrent(overrides: Partial<TorrentSummary> = {}): TorrentSummary {
  return {
    id: SAMPLE_ID,
    infoHash: SAMPLE_ID,
    name: "ubuntu-24.04-desktop.iso",
    status: "downloading",
    totalBytes: 1_048_576_000,
    stats: {
      downloadedBytes: 262_144_000,
      uploadedBytes: 1_048_576,
      progressPercent: 25,
      downloadSpeedBytesPerSec: 2_097_152,
      uploadSpeedBytesPerSec: 65_536,
      connectedPeers: 12,
      etaSeconds: 375,
    },
    downloadDirectory: "/Users/me/Downloads",
    addedAtUnixMs: 1_796_461_752_000,
    error: null,
    ...overrides,
  };
}

function mockDefaultBackend(torrents: TorrentSummary[] = []) {
  const unlisten = vi.fn();
  let updateCallback:
    ((event: { event: string; id: number; payload: TorrentsUpdate }) => void) | null = null;

  vi.mocked(listen).mockImplementation((_event, handler) => {
    updateCallback = handler;
    return Promise.resolve(unlisten);
  });

  vi.mocked(invoke).mockImplementation((command: string) => {
    switch (command) {
      case "health_check":
        return Promise.resolve({ appVersion: "0.1.0", os: "macos", arch: "aarch64" });
      case "get_engine_status":
        return Promise.resolve({
          state: "ready",
          error: null,
          dhtEnabled: true,
          listenPort: 54176,
          persistenceEnabled: true,
          torrentCount: torrents.length,
        });
      case "list_torrents":
        return Promise.resolve(torrents);
      case "get_global_statistics":
        return Promise.resolve({
          downloadSpeedBytesPerSec: torrents.reduce(
            (sum, item) => sum + item.stats.downloadSpeedBytesPerSec,
            0,
          ),
          uploadSpeedBytesPerSec: torrents.reduce(
            (sum, item) => sum + item.stats.uploadSpeedBytesPerSec,
            0,
          ),
          sessionDownloadedBytes: 0,
          sessionUploadedBytes: 0,
          connectedPeers: torrents.reduce((sum, item) => sum + item.stats.connectedPeers, 0),
          torrentCount: torrents.length,
          activeTorrentCount: torrents.filter(
            (item) => item.status === "downloading" || item.status === "seeding",
          ).length,
        });
      case "get_download_directory":
        return Promise.resolve("/Users/me/Downloads");
      default:
        return Promise.resolve(null);
    }
  });

  return {
    unlisten,
    emitUpdate: (payload: TorrentsUpdate) => {
      updateCallback?.({ event: TORRENTS_UPDATE_EVENT, id: 1, payload });
    },
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  document.documentElement.classList.remove("dark");
  useAppStore.setState({ health: { status: "idle" } });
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
  useUiStore.setState({
    activeSection: "all",
    searchQuery: "",
    theme: "light",
    resolvedTheme: "light",
  });
});

test("renders shell, live backend health, engine status, and cleans up event listener on unmount", async () => {
  const { unlisten } = mockDefaultBackend([]);
  const { unmount } = render(<App />);

  expect(screen.getByRole("heading", { name: "TorrentFlow" })).toBeTruthy();

  const statusBar = screen.getByRole("contentinfo", { name: "Application status bar" });
  expect(await within(statusBar).findByText(/v0\.1\.0 · macos · aarch64/)).toBeTruthy();
  expect(await within(statusBar).findByText("Engine ready")).toBeTruthy();

  const toolbar = screen.getByRole("toolbar", { name: "Torrent actions" });
  expect(
    within(toolbar).getByRole<HTMLButtonElement>("button", { name: "Add Torrent" }).disabled,
  ).toBe(false);
  expect(
    within(toolbar).getByRole<HTMLButtonElement>("button", { name: "Add Magnet Link" }).disabled,
  ).toBe(false);
  expect(within(toolbar).getByRole<HTMLButtonElement>("button", { name: "Resume" }).disabled).toBe(
    true,
  );
  expect(within(toolbar).getByRole<HTMLButtonElement>("button", { name: "Pause" }).disabled).toBe(
    true,
  );
  expect(within(toolbar).getByRole<HTMLButtonElement>("button", { name: "Remove" }).disabled).toBe(
    true,
  );

  unmount();
  expect(unlisten).toHaveBeenCalledTimes(1);
});

test("displays live torrent stats, applies torrents:update events, and supports pause/resume", async () => {
  const initialTorrent = makeTorrent();
  const { emitUpdate } = mockDefaultBackend([initialTorrent]);

  render(<App />);

  const row = await screen.findByRole("option", { name: /ubuntu-24\.04-desktop\.iso/ });
  expect(within(row).getByText("25.0%")).toBeTruthy();
  expect(within(row).getByText("2.00 MiB/s")).toBeTruthy();
  expect(within(row).getByText("64.0 KiB/s")).toBeTruthy();
  expect(within(row).getByText("6m 15s")).toBeTruthy();
  expect(within(row).getByText("12")).toBeTruthy();

  fireEvent.click(row);

  const toolbar = screen.getByRole("toolbar", { name: "Torrent actions" });
  const pauseBtn = within(toolbar).getByRole<HTMLButtonElement>("button", { name: "Pause" });
  const resumeBtn = within(toolbar).getByRole<HTMLButtonElement>("button", { name: "Resume" });
  expect(pauseBtn.disabled).toBe(false);
  expect(resumeBtn.disabled).toBe(true);

  const pausedTorrent = makeTorrent({
    status: "paused",
    stats: {
      ...initialTorrent.stats,
      downloadSpeedBytesPerSec: 0,
      uploadSpeedBytesPerSec: 0,
      connectedPeers: 0,
      etaSeconds: null,
    },
  });
  vi.mocked(invoke).mockImplementation((command: string) => {
    if (command === "pause_torrent") return Promise.resolve(pausedTorrent);
    if (command === "resume_torrent") return Promise.resolve(initialTorrent);
    return Promise.resolve(null);
  });

  fireEvent.click(pauseBtn);
  await waitFor(() => {
    expect(invoke).toHaveBeenCalledWith("pause_torrent", { id: SAMPLE_ID });
  });
  expect(await within(row).findByText("Paused")).toBeTruthy();
  expect(within(row).getByText("—")).toBeTruthy();
  expect(pauseBtn.disabled).toBe(true);
  expect(resumeBtn.disabled).toBe(false);

  fireEvent.click(resumeBtn);
  await waitFor(() => {
    expect(invoke).toHaveBeenCalledWith("resume_torrent", { id: SAMPLE_ID });
  });
  expect(await within(row).findByText("Downloading")).toBeTruthy();

  emitUpdate({
    engine: {
      state: "ready",
      error: null,
      dhtEnabled: true,
      listenPort: 54176,
      persistenceEnabled: true,
      torrentCount: 1,
    },
    torrents: [
      makeTorrent({
        name: null,
        status: "fetchingMetadata",
        totalBytes: null,
        stats: {
          downloadedBytes: 0,
          uploadedBytes: 0,
          progressPercent: null,
          downloadSpeedBytesPerSec: 0,
          uploadSpeedBytesPerSec: 0,
          connectedPeers: 0,
          etaSeconds: null,
        },
      }),
    ],
    global: {
      downloadSpeedBytesPerSec: 0,
      uploadSpeedBytesPerSec: 0,
      sessionDownloadedBytes: 0,
      sessionUploadedBytes: 0,
      connectedPeers: 0,
      torrentCount: 1,
      activeTorrentCount: 0,
    },
  });

  expect(await screen.findByText("dd8255ec")).toBeTruthy();
  expect(screen.getByText("Resolving magnet metadata…")).toBeTruthy();
});

test("Add Magnet Link dialog validates input, handles duplicate errors, and adds valid magnets", async () => {
  mockDefaultBackend([]);
  render(<App />);

  const toolbar = screen.getByRole("toolbar", { name: "Torrent actions" });
  await waitFor(() => {
    expect(
      within(toolbar).getByRole<HTMLButtonElement>("button", { name: "Add Magnet Link" }).disabled,
    ).toBe(false);
  });

  fireEvent.click(within(toolbar).getByRole("button", { name: "Add Magnet Link" }));
  const dialog = await screen.findByRole("dialog");

  fireEvent.click(within(dialog).getByRole("button", { name: "Add Magnet" }));
  expect(within(dialog).getByText("Enter a magnet link.")).toBeTruthy();

  const input = within(dialog).getByLabelText("Magnet link");
  fireEvent.change(input, { target: { value: "https://example.com/file.torrent" } });
  fireEvent.click(within(dialog).getByRole("button", { name: "Add Magnet" }));
  expect(within(dialog).getByText("Magnet link must start with magnet:?.")).toBeTruthy();

  const validMagnet = `magnet:?xt=urn:btih:${SAMPLE_ID}&dn=Example`;
  fireEvent.change(input, { target: { value: validMagnet } });

  const previousMock = vi.mocked(invoke).getMockImplementation();
  vi.mocked(invoke).mockImplementation((command: string, args?: unknown) => {
    if (command === "add_magnet") {
      return Promise.reject(
        new IpcError("TORRENT_ALREADY_EXISTS", `torrent ${SAMPLE_ID} has already been added`),
      );
    }
    return previousMock ? previousMock(command, args as never) : Promise.resolve(null);
  });

  fireEvent.click(within(dialog).getByRole("button", { name: "Add Magnet" }));
  expect(await within(dialog).findByText("This torrent is already in your list.")).toBeTruthy();

  const pendingSummary = makeTorrent({
    name: "Example",
    status: "fetchingMetadata",
    totalBytes: null,
  });
  vi.mocked(invoke).mockImplementation((command: string, args?: unknown) => {
    if (command === "add_magnet") return Promise.resolve(pendingSummary);
    return previousMock ? previousMock(command, args as never) : Promise.resolve(null);
  });

  fireEvent.click(within(dialog).getByRole("button", { name: "Add Magnet" }));
  await waitFor(() => {
    expect(screen.queryByRole("dialog")).toBeNull();
  });
  expect(await screen.findByText("Example")).toBeTruthy();
});

test("Add Torrent dialog handles cancellation, invalid torrent error, and successful pick", async () => {
  mockDefaultBackend([]);
  render(<App />);

  const toolbar = screen.getByRole("toolbar", { name: "Torrent actions" });
  await waitFor(() => {
    expect(
      within(toolbar).getByRole<HTMLButtonElement>("button", { name: "Add Torrent" }).disabled,
    ).toBe(false);
  });

  fireEvent.click(within(toolbar).getByRole("button", { name: "Add Torrent" }));
  const dialog = await screen.findByRole("dialog");

  const previousMock = vi.mocked(invoke).getMockImplementation();
  vi.mocked(invoke).mockImplementation((command: string, args?: unknown) => {
    if (command === "add_torrent_file") return Promise.resolve(null);
    return previousMock ? previousMock(command, args as never) : Promise.resolve(null);
  });

  fireEvent.click(within(dialog).getByRole("button", { name: "Choose .torrent File…" }));
  expect(await within(dialog).findByText(/No file selected/)).toBeTruthy();

  vi.mocked(invoke).mockImplementation((command: string, args?: unknown) => {
    if (command === "add_torrent_file") {
      return Promise.reject(new IpcError("INVALID_TORRENT", "corrupt bencode"));
    }
    return previousMock ? previousMock(command, args as never) : Promise.resolve(null);
  });

  fireEvent.click(within(dialog).getByRole("button", { name: "Choose .torrent File…" }));
  expect(await within(dialog).findByText("corrupt bencode")).toBeTruthy();

  vi.mocked(invoke).mockImplementation((command: string, args?: unknown) => {
    if (command === "add_torrent_file") {
      return Promise.resolve(makeTorrent({ name: "fedora.iso" }));
    }
    return previousMock ? previousMock(command, args as never) : Promise.resolve(null);
  });

  fireEvent.click(within(dialog).getByRole("button", { name: "Choose .torrent File…" }));
  await waitFor(() => {
    expect(screen.queryByRole("dialog")).toBeNull();
  });
  expect(await screen.findByText("fedora.iso")).toBeTruthy();
});

test("Remove confirmation keeps files by default and supports optional deletion", async () => {
  const torrent = makeTorrent();
  mockDefaultBackend([torrent]);
  render(<App />);

  const row = await screen.findByRole("option", { name: /ubuntu-24\.04-desktop\.iso/ });
  fireEvent.click(row);

  const toolbar = screen.getByRole("toolbar", { name: "Torrent actions" });
  fireEvent.click(within(toolbar).getByRole("button", { name: "Remove" }));

  const dialog = await screen.findByRole("dialog");
  const deleteCheckbox = within(dialog).getByRole<HTMLInputElement>("checkbox");
  expect(deleteCheckbox.checked).toBe(false);

  const previousMock = vi.mocked(invoke).getMockImplementation();
  vi.mocked(invoke).mockImplementation((command: string, args?: unknown) => {
    if (command === "remove_torrent") return Promise.resolve(null);
    return previousMock ? previousMock(command, args as never) : Promise.resolve(null);
  });

  fireEvent.click(within(dialog).getByRole("button", { name: "Remove (Keep Files)" }));
  await waitFor(() => {
    expect(invoke).toHaveBeenCalledWith("remove_torrent", {
      request: { id: SAMPLE_ID, deleteFiles: false },
    });
  });
  await waitFor(() => {
    expect(screen.queryByRole("dialog")).toBeNull();
  });
  expect(screen.queryByRole("option", { name: /ubuntu-24\.04-desktop\.iso/ })).toBeNull();
});

test("filters torrents by sidebar status and search query, and updates download directory in Settings", async () => {
  const downloading = makeTorrent({ id: "1".repeat(40), name: "arch.iso", status: "downloading" });
  const paused = makeTorrent({ id: "2".repeat(40), name: "debian.iso", status: "paused" });
  const failed = makeTorrent({
    id: "3".repeat(40),
    name: "broken.iso",
    status: "error",
    error: { message: "tracker failed" },
  });
  mockDefaultBackend([downloading, paused, failed]);

  render(<App />);
  await screen.findByText("arch.iso");

  fireEvent.keyDown(window, { key: "5" });
  expect(screen.getByRole("heading", { name: "Paused" })).toBeTruthy();
  expect(screen.getByText("debian.iso")).toBeTruthy();
  expect(screen.queryByText("arch.iso")).toBeNull();

  fireEvent.keyDown(window, { key: "1" });
  const searchInput = screen.getByRole("searchbox", { name: "Search torrents" });
  fireEvent.change(searchInput, { target: { value: "broken" } });
  expect(screen.getByText("broken.iso")).toBeTruthy();
  expect(screen.queryByText("arch.iso")).toBeNull();

  fireEvent.keyDown(window, { key: ",", metaKey: true });
  expect(screen.getByRole("heading", { name: "Settings" })).toBeTruthy();
  expect(await screen.findByText("/Users/me/Downloads")).toBeTruthy();

  const previousMock = vi.mocked(invoke).getMockImplementation();
  vi.mocked(invoke).mockImplementation((command: string, args?: unknown) => {
    if (command === "set_download_directory") {
      return Promise.reject(new IpcError("INVALID_PATH", "folder is read-only"));
    }
    return previousMock ? previousMock(command, args as never) : Promise.resolve(null);
  });

  fireEvent.click(screen.getByRole("button", { name: "Change…" }));
  expect(await screen.findByText("folder is read-only")).toBeTruthy();

  vi.mocked(invoke).mockImplementation((command: string, args?: unknown) => {
    if (command === "set_download_directory") {
      return Promise.resolve("/Volumes/External/Torrents");
    }
    return previousMock ? previousMock(command, args as never) : Promise.resolve(null);
  });

  fireEvent.click(screen.getByRole("button", { name: "Change…" }));
  expect(await screen.findByText("/Volumes/External/Torrents")).toBeTruthy();
});
