import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { expect, test, vi } from "vitest";

import { ipc, IpcError, toIpcError } from "./ipc";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn() }));
vi.mock("@tauri-apps/api/event", () => ({ listen: vi.fn() }));

test("healthCheck invokes the health_check command and returns its result", async () => {
  const info = { appVersion: "0.1.0", os: "macos", arch: "aarch64" };
  vi.mocked(invoke).mockResolvedValue(info);

  await expect(ipc.healthCheck()).resolves.toEqual(info);
  expect(invoke).toHaveBeenCalledWith("health_check", undefined);
});

test("a backend error payload becomes an IpcError with its code", async () => {
  vi.mocked(invoke).mockRejectedValue({ code: "IO", message: "disk full" });

  const error: unknown = await ipc.healthCheck().catch((e: unknown) => e);
  expect(error).toBeInstanceOf(IpcError);
  expect(error).toMatchObject({ code: "IO", message: "disk full" });
});

test("anything else becomes an UNKNOWN IpcError", () => {
  expect(toIpcError("nope")).toMatchObject({ code: "UNKNOWN", message: "nope" });
  expect(toIpcError(new Error("bad"))).toMatchObject({ code: "UNKNOWN", message: "bad" });
});

test("torrent commands send the argument names the Rust commands expect", async () => {
  vi.mocked(invoke).mockResolvedValue(null);
  const id = "dd8255ecdc7ca55fb0bbf81323d87062db1f6d1c";

  await ipc.addMagnet({ magnet: "magnet:?xt=urn:btih:" + id });
  expect(invoke).toHaveBeenLastCalledWith("add_magnet", {
    request: { magnet: "magnet:?xt=urn:btih:" + id },
  });

  await ipc.removeTorrent({ id });
  expect(invoke).toHaveBeenLastCalledWith("remove_torrent", { request: { id } });

  await ipc.pauseTorrent(id);
  expect(invoke).toHaveBeenLastCalledWith("pause_torrent", { id });

  await ipc.addTorrentFile();
  expect(invoke).toHaveBeenLastCalledWith("add_torrent_file", {});

  await ipc.setDownloadDirectory();
  expect(invoke).toHaveBeenLastCalledWith("set_download_directory", undefined);
});

test("onTorrentsUpdate listens to torrents:update and unwraps the payload", async () => {
  const unlisten = vi.fn();
  vi.mocked(listen).mockResolvedValue(unlisten);
  const handler = vi.fn();

  await expect(ipc.onTorrentsUpdate(handler)).resolves.toBe(unlisten);

  expect(listen).toHaveBeenCalledWith("torrents:update", expect.any(Function));
  const callback = vi.mocked(listen).mock.calls[0]?.[1];
  const payload = { engine: { state: "ready" }, torrents: [], global: null };
  callback?.({ event: "torrents:update", id: 1, payload });
  expect(handler).toHaveBeenCalledWith(payload);
});
