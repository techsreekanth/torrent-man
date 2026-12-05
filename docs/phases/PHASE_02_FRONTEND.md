# Phase 2 — Functional Frontend Integration

**Goal:** connect the Phase 1 TorrentFlow desktop shell to the Rust torrent engine through the existing typed IPC contract (`src/services/ipc.ts`), without fabricating data or modifying backend files.

## Delivered

- **Torrent state & live updates (`src/stores/torrentStore.ts`):**
  - Holds authoritative Rust snapshots (`engine`, `torrents`, `global`), `selectedTorrentId`, `downloadDirectory`, initial/directory loading & error states, and per-torrent pending action tracking (`pendingTorrentIds`).
  - Subscribes once at startup to `torrents:update` via `ipc.onTorrentsUpdate` with cancellation-safe cleanup (`subscribe()`), plus stale-response guarding in `loadInitial()` so slower initial responses never overwrite newer live events.
- **Formatting & torrent helpers (`src/lib/format.ts`, `src/lib/torrents.ts`):**
  - Binary-unit byte/speed formatting (`B`, `KiB`, `MiB`, `GiB`, `TiB`), ETA formatting (`null` → `—`, `0` → `Done`), and progress clamping (`null` → `—`).
  - Sidebar filter predicates (`Downloading` = `downloading | fetchingMetadata | checkingFiles`, `Completed` = `completed | seeding`, `Seeding` = `seeding`, `Paused` = `paused`, `Failed` = `error`), action eligibility (`canPauseTorrent`, `canResumeTorrent`), client-side magnet pre-validation, and duplicate-hash extraction for `TORRENT_ALREADY_EXISTS`.
- **Add Magnet Link dialog (`src/features/torrents/AddMagnetDialog.tsx`):**
  - Magnet URI input, optional clipboard paste (`navigator.clipboard.readText()` where supported), download folder display + native folder picker (`ipc.setDownloadDirectory`), optional `Add in paused state` toggle, inline validation (`INVALID_MAGNET`), duplicate torrent selection + jump (`TORRENT_ALREADY_EXISTS`), pending submission guard, and close-on-success behavior.
- **Add Torrent File dialog (`src/features/torrents/AddTorrentDialog.tsx`):**
  - Download folder display + native folder picker, optional `Add in paused state` toggle, native `.torrent` file picker trigger (`ipc.addTorrentFile`), cancellation handling (`null`), and inline error handling (`INVALID_TORRENT`, `TORRENT_ALREADY_EXISTS`, `IO`, `ENGINE`, `ENGINE_NOT_READY`).
  - Drag-and-drop of local files is intentionally omitted because the backend never accepts filesystem paths from the webview.
- **Functional Torrent Dashboard (`src/features/torrents/TorrentDashboard.tsx`, `src/features/torrents/TorrentRow.tsx`):**
  - Displays torrent name (falling back to the first 8 characters of `id` when `name` is `null`), downloaded/total size, deterministic or indeterminate progress bar + percentage (`checkingFiles` labelled cleanly), download/upload speeds, connected peers, status badge, and ETA.
  - Supports row selection (click and `ArrowUp` / `ArrowDown` / `Home` / `End`), search filtering, status filtering, loading state during engine initialisation, and inline error banners.
- **Toolbar & Removal Confirmation (`src/components/layout/Toolbar.tsx`, `src/features/torrents/RemoveTorrentDialog.tsx`):**
  - Enables/disables `Add Torrent`, `Add Magnet Link`, `Resume`, `Pause`, and `Remove` based on engine readiness, selection, torrent status, and pending state.
  - `RemoveTorrentDialog` keeps downloaded files by default (`deleteFiles: false`) and requires explicit opt-in with a warning before passing `deleteFiles: true`.
- **Status Bar & Download Directory Settings (`src/components/layout/StatusBar.tsx`, `src/features/settings/SettingsView.tsx`):**
  - Status bar displays live engine state alongside `HealthIndicator`, total/active torrent counts, and tabular aggregate download/upload speeds.
  - Settings displays the current default download directory (`ipc.getDownloadDirectory()`), allows changing it via the native folder picker (`ipc.setDownloadDirectory()`), and shows `INVALID_PATH` / `IO` errors inline.

## Tests added

- `src/lib/format.test.ts` (4 tests): binary units, speeds, ETA (`null` vs `0`), progress percentages.
- `src/lib/torrents.test.ts` (4 tests): display name fallback, filter counts, pause/resume eligibility, magnet validation & duplicate id extraction.
- `src/stores/torrentStore.test.ts` (5 tests): `loadInitial`, stale-load protection against concurrent `torrents:update`, unmount-before-resolve listener cleanup, `INVALID_STATE` handling, and `INVALID_PATH` preservation on failed deletion.
- `src/App.test.tsx` (6 tests): shell + listener cleanup, live `torrents:update` + pause/resume, Add Magnet validation/duplicates/success, Add Torrent cancel/invalid/success, Remove confirmation default-keep-files, status filters, search, and Settings download directory updates.

## Constraints & Boundaries Preserved

- No Rust files, capabilities, `tauri.conf.json`, `docs/IPC_CONTRACT.md`, or `src/services/ipc.ts` were modified.
- No extra npm packages were added (`src/components/ui/dialog.tsx` was generated via `shadcn` using the already-installed `radix-ui` dependency).
- No mock torrent data is used in production; IPC is mocked only in Vitest tests.
