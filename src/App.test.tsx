import { invoke } from "@tauri-apps/api/core";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";

import App from "./App";
import { useAppStore } from "./stores/appStore";
import { useUiStore } from "./stores/uiStore";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn() }));

beforeEach(() => {
  window.localStorage.clear();
  document.documentElement.classList.remove("dark");
  useAppStore.setState({ health: { status: "idle" } });
  useUiStore.setState({
    activeSection: "all",
    searchQuery: "",
    theme: "light",
    resolvedTheme: "light",
  });
});

test("renders shell, sidebar sections, disabled toolbar controls, and live backend health", async () => {
  vi.mocked(invoke).mockResolvedValue({ appVersion: "9.9.9", os: "macos", arch: "aarch64" });
  render(<App />);

  expect(screen.getByRole("heading", { name: "TorrentFlow" })).toBeTruthy();

  const nav = screen.getByRole("navigation", { name: "Primary navigation" });
  for (const label of [
    "All Torrents",
    "Downloading",
    "Completed",
    "Seeding",
    "Paused",
    "Failed",
    "Settings",
  ]) {
    expect(within(nav).getByRole("button", { name: new RegExp(label) })).toBeTruthy();
  }

  const toolbar = screen.getByRole("toolbar", { name: "Torrent actions" });
  for (const action of ["Add Torrent", "Add Magnet Link", "Start", "Pause", "Remove"]) {
    const button = within(toolbar).getByRole("button", { name: action });
    expect((button as HTMLButtonElement).disabled).toBe(true);
  }
  expect(screen.getByRole("searchbox", { name: "Search torrents" })).toBeTruthy();

  expect(await screen.findByText(/v9\.9\.9 · macos · aarch64/)).toBeTruthy();
  expect(screen.getByText("No torrents in your workspace")).toBeTruthy();
});

test("shows backend error state and recovers on retry", async () => {
  vi.mocked(invoke)
    .mockRejectedValueOnce({ code: "INTERNAL", message: "boom" })
    .mockResolvedValueOnce({ appVersion: "0.1.0", os: "macos", arch: "aarch64" });

  render(<App />);

  const statusBar = screen.getByRole("contentinfo", { name: "Application status bar" });
  expect(await within(statusBar).findByText(/Backend unavailable: boom \(INTERNAL\)/)).toBeTruthy();

  fireEvent.click(within(statusBar).getByRole("button", { name: "Retry" }));
  expect(await within(statusBar).findByText(/v0\.1\.0 · macos · aarch64/)).toBeTruthy();
});

test("navigates sections via click and keyboard shortcuts, and toggles theme in Settings", async () => {
  vi.mocked(invoke).mockResolvedValue({ appVersion: "0.1.0", os: "macos", arch: "aarch64" });
  render(<App />);

  await screen.findByText(/v0\.1\.0/);

  fireEvent.keyDown(window, { key: "2" });
  expect(screen.getByRole("heading", { name: "Downloading" })).toBeTruthy();
  expect(screen.getByText("No active downloads")).toBeTruthy();

  const searchInput = screen.getByRole("searchbox", { name: "Search torrents" });
  fireEvent.keyDown(window, { key: "/" });
  expect(document.activeElement).toBe(searchInput);

  fireEvent.change(searchInput, { target: { value: "ubuntu" } });
  expect(screen.getByText("No matching torrents")).toBeTruthy();
  const main = screen.getByRole("main");
  fireEvent.click(within(main).getByRole("button", { name: "Clear search" }));
  expect(screen.getByText("No active downloads")).toBeTruthy();

  fireEvent.keyDown(window, { key: "7" });
  expect(screen.getByRole("heading", { name: "Settings" })).toBeTruthy();

  fireEvent.keyDown(window, { key: "1" });
  expect(screen.getByRole("heading", { name: "All Torrents" })).toBeTruthy();

  fireEvent.keyDown(window, { key: ",", metaKey: true });
  expect(screen.getByRole("heading", { name: "Settings" })).toBeTruthy();
  expect(screen.getByText("Backend Health & Runtime")).toBeTruthy();
  expect(screen.getByText("0.1.0")).toBeTruthy();
  expect(screen.getByText("aarch64")).toBeTruthy();

  fireEvent.click(screen.getByRole("radio", { name: /Dark/ }));
  expect(document.documentElement.classList.contains("dark")).toBe(true);

  const lightRadio = screen.getByRole("radio", { name: /Light/ });
  const darkRadio = screen.getByRole("radio", { name: /Dark/ });
  expect(darkRadio.tabIndex).toBe(0);
  expect(lightRadio.tabIndex).toBe(-1);

  fireEvent.keyDown(darkRadio, { key: "ArrowLeft" });
  expect(document.documentElement.classList.contains("dark")).toBe(false);
  expect(document.activeElement).toBe(lightRadio);
});

test("supports arrow key navigation inside sidebar", async () => {
  vi.mocked(invoke).mockResolvedValue({ appVersion: "0.1.0", os: "macos", arch: "aarch64" });
  render(<App />);
  await screen.findByText(/v0\.1\.0/);

  const nav = screen.getByRole("navigation", { name: "Primary navigation" });
  const allBtn = within(nav).getByRole("button", { name: /All Torrents/ });
  const downloadingBtn = within(nav).getByRole("button", { name: /Downloading/ });

  allBtn.focus();
  fireEvent.keyDown(nav, { key: "ArrowDown" });
  expect(document.activeElement).toBe(downloadingBtn);
});
