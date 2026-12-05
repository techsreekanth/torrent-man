import { invoke } from "@tauri-apps/api/core";
import { beforeEach, expect, test, vi } from "vitest";

import type { HealthInfo } from "@/services/ipc";

import { useAppStore } from "./appStore";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn() }));

const newer: HealthInfo = { appVersion: "2.0.0", os: "macos", arch: "aarch64" };
const older: HealthInfo = { appVersion: "1.0.0", os: "macos", arch: "aarch64" };

beforeEach(() => {
  useAppStore.setState({ health: { status: "idle" } });
});

test("a slower health check does not overwrite a newer result", async () => {
  let resolveOlder: (value: HealthInfo) => void = () => {};
  vi.mocked(invoke)
    .mockImplementationOnce(
      () =>
        new Promise<HealthInfo>((resolve) => {
          resolveOlder = resolve;
        }),
    )
    .mockResolvedValueOnce(newer);

  const { checkHealth } = useAppStore.getState();
  const first = checkHealth();
  const second = checkHealth();
  await second;
  resolveOlder(older);
  await first;

  expect(useAppStore.getState().health).toEqual({ status: "ok", info: newer });
});
