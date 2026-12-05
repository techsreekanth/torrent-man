import { expect, test } from "vitest";

import { IpcError, type TorrentSummary } from "@/services/ipc";

import {
  canPauseTorrent,
  canResumeTorrent,
  countTorrentsByFilter,
  extractDuplicateTorrentId,
  getTorrentDisplayName,
  matchesTorrentFilter,
  validateMagnetInput,
} from "./torrents";

function makeTorrent(overrides: Partial<TorrentSummary> = {}): TorrentSummary {
  return {
    id: "dd8255ecdc7ca55fb0bbf81323d87062db1f6d1c",
    infoHash: "dd8255ecdc7ca55fb0bbf81323d87062db1f6d1c",
    name: "ubuntu.iso",
    status: "downloading",
    totalBytes: 1024,
    stats: {
      downloadedBytes: 256,
      uploadedBytes: 0,
      progressPercent: 25,
      downloadSpeedBytesPerSec: 128,
      uploadSpeedBytesPerSec: 0,
      connectedPeers: 4,
      etaSeconds: 6,
    },
    downloadDirectory: "/Downloads",
    addedAtUnixMs: 1_700_000_000_000,
    error: null,
    ...overrides,
  };
}

test("getTorrentDisplayName falls back to first 8 chars of id when name is null", () => {
  expect(getTorrentDisplayName(makeTorrent({ name: "debian.iso" }))).toBe("debian.iso");
  expect(getTorrentDisplayName(makeTorrent({ name: null }))).toBe("dd8255ec");
});

test("matchesTorrentFilter and countTorrentsByFilter follow Phase 2 rules", () => {
  const torrents = [
    makeTorrent({ id: "1".repeat(40), status: "downloading" }),
    makeTorrent({ id: "2".repeat(40), status: "fetchingMetadata" }),
    makeTorrent({ id: "3".repeat(40), status: "checkingFiles" }),
    makeTorrent({ id: "4".repeat(40), status: "completed" }),
    makeTorrent({ id: "5".repeat(40), status: "seeding" }),
    makeTorrent({ id: "6".repeat(40), status: "paused" }),
    makeTorrent({ id: "7".repeat(40), status: "error" }),
  ];

  expect(matchesTorrentFilter("fetchingMetadata", "downloading")).toBe(true);
  expect(matchesTorrentFilter("seeding", "completed")).toBe(true);
  expect(countTorrentsByFilter(torrents)).toEqual({
    all: 7,
    downloading: 3,
    completed: 2,
    seeding: 1,
    paused: 1,
    failed: 1,
  });
});

test("canPauseTorrent and canResumeTorrent match engine state rules", () => {
  expect(canPauseTorrent("downloading")).toBe(true);
  expect(canPauseTorrent("seeding")).toBe(true);
  expect(canPauseTorrent("checkingFiles")).toBe(true);
  expect(canPauseTorrent("paused")).toBe(false);
  expect(canPauseTorrent("fetchingMetadata")).toBe(false);
  expect(canPauseTorrent("error")).toBe(false);

  expect(canResumeTorrent("paused")).toBe(true);
  expect(canResumeTorrent("completed")).toBe(true);
  expect(canResumeTorrent("downloading")).toBe(false);
  expect(canResumeTorrent("fetchingMetadata")).toBe(false);
  expect(canResumeTorrent("error")).toBe(false);
});

test("validateMagnetInput and extractDuplicateTorrentId validate magnet strings", () => {
  const hash = "dd8255ecdc7ca55fb0bbf81323d87062db1f6d1c";
  expect(validateMagnetInput("")).toBe("Enter a magnet link.");
  expect(validateMagnetInput("https://example.com/a.torrent")).toBe(
    "Magnet link must start with magnet:?.",
  );
  expect(validateMagnetInput("magnet:?dn=MissingHash")).toContain("xt=urn:btih:");
  expect(validateMagnetInput(`magnet:?xt=urn:btih:${hash}&dn=Example`)).toBeNull();

  const dupError = new IpcError("TORRENT_ALREADY_EXISTS", `torrent ${hash} has already been added`);
  expect(extractDuplicateTorrentId(dupError)).toBe(hash);
});
