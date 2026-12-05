const BINARY_UNITS = ["B", "KiB", "MiB", "GiB", "TiB", "PiB"] as const;

/**
 * Formats a byte count using binary units (KiB, MiB, GiB).
 * `null` or non-finite values represent unknown data and render as `—`.
 */
export function formatBytes(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined || !Number.isFinite(bytes) || bytes < 0) {
    return "—";
  }
  if (bytes < 1024) {
    return `${Math.round(bytes).toString()} B`;
  }

  let value = bytes;
  let unitIndex = 0;
  while (value >= 1024 && unitIndex < BINARY_UNITS.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }

  const unit = BINARY_UNITS[unitIndex] ?? "B";
  const decimals = value >= 100 ? 0 : value >= 10 ? 1 : 2;
  return `${value.toFixed(decimals)} ${unit}`;
}

/**
 * Formats a transfer rate in bytes per second using binary units.
 */
export function formatSpeed(bytesPerSec: number | null | undefined): string {
  if (
    bytesPerSec === null ||
    bytesPerSec === undefined ||
    !Number.isFinite(bytesPerSec) ||
    bytesPerSec < 0
  ) {
    return "—";
  }
  return `${formatBytes(bytesPerSec)}/s`;
}

/**
 * Formats a torrent ETA in seconds per IPC contract:
 * `null` = unknown (`—`), `0` = finished (`Done`), positive = compact duration.
 */
export function formatEta(etaSeconds: number | null | undefined): string {
  if (etaSeconds === null || etaSeconds === undefined || !Number.isFinite(etaSeconds)) {
    return "—";
  }
  if (etaSeconds <= 0) {
    return "Done";
  }

  const total = Math.floor(etaSeconds);
  const days = Math.floor(total / 86_400);
  const hours = Math.floor((total % 86_400) / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;

  if (days > 0) {
    return `${days.toString()}d ${hours.toString()}h`;
  }
  if (hours > 0) {
    return `${hours.toString()}h ${minutes.toString()}m`;
  }
  if (minutes > 0) {
    return `${minutes.toString()}m ${seconds.toString()}s`;
  }
  return `${seconds.toString()}s`;
}

/**
 * Formats a 0-100 progress percentage. `null` renders as `—`.
 */
export function formatProgress(progressPercent: number | null | undefined): string {
  if (
    progressPercent === null ||
    progressPercent === undefined ||
    !Number.isFinite(progressPercent)
  ) {
    return "—";
  }
  const clamped = Math.min(100, Math.max(0, progressPercent));
  return `${clamped.toFixed(1)}%`;
}
