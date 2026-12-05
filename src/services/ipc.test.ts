import { invoke } from "@tauri-apps/api/core";
import { expect, test, vi } from "vitest";

import { ipc, IpcError, toIpcError } from "./ipc";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn() }));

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
