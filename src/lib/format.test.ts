import { expect, test } from "vitest";

import { formatBytes, formatEta, formatProgress, formatSpeed } from "./format";

test("formatBytes uses binary units and renders null as em dash", () => {
  expect(formatBytes(null)).toBe("—");
  expect(formatBytes(undefined)).toBe("—");
  expect(formatBytes(-1)).toBe("—");
  expect(formatBytes(0)).toBe("0 B");
  expect(formatBytes(512)).toBe("512 B");
  expect(formatBytes(1024)).toBe("1.00 KiB");
  expect(formatBytes(15 * 1024 * 1024)).toBe("15.0 MiB");
  expect(formatBytes(1024 * 1024 * 1024)).toBe("1.00 GiB");
});

test("formatSpeed formats bytes per second and handles null", () => {
  expect(formatSpeed(null)).toBe("—");
  expect(formatSpeed(0)).toBe("0 B/s");
  expect(formatSpeed(2 * 1024 * 1024)).toBe("2.00 MiB/s");
});

test("formatEta distinguishes null (unknown) from 0 (Done)", () => {
  expect(formatEta(null)).toBe("—");
  expect(formatEta(0)).toBe("Done");
  expect(formatEta(45)).toBe("45s");
  expect(formatEta(375)).toBe("6m 15s");
  expect(formatEta(7800)).toBe("2h 10m");
  expect(formatEta(90_000)).toBe("1d 1h");
});

test("formatProgress clamps 0-100 and renders null as em dash", () => {
  expect(formatProgress(null)).toBe("—");
  expect(formatProgress(0)).toBe("0.0%");
  expect(formatProgress(25.44)).toBe("25.4%");
  expect(formatProgress(120)).toBe("100.0%");
});
