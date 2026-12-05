import { invoke } from "@tauri-apps/api/core";
import { render, screen } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";

import App from "./App";
import { useAppStore } from "./stores/appStore";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn() }));

beforeEach(() => {
  useAppStore.setState({ health: { status: "idle" } });
});

test("shows backend details once the health check succeeds", async () => {
  vi.mocked(invoke).mockResolvedValue({ appVersion: "9.9.9", os: "macos", arch: "aarch64" });
  render(<App />);

  expect(screen.getByRole("heading", { name: "Torrent Man" })).toBeTruthy();
  expect(await screen.findByText("9.9.9")).toBeTruthy();
  expect(screen.getByText("aarch64")).toBeTruthy();
});

test("shows the error when the health check fails", async () => {
  vi.mocked(invoke).mockRejectedValue({ code: "INTERNAL", message: "boom" });
  render(<App />);

  expect(await screen.findByText(/Backend unavailable: boom \(INTERNAL\)/)).toBeTruthy();
});
