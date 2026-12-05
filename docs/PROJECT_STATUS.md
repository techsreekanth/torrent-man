# Project status

**Last updated:** 2026-12-05 · **Current phase:** 2 — QA result **PASS WITH WARNINGS** ·
**Next phase:** 3 (Downloads UI polish) — not started

The newest section is at the bottom: "Phase 2 — QA".

## Completed in Phase 1

- [x] Inspected the environment and existing scaffold; verified versions against npm and crates.io
- [x] Tauri 2 + React + TypeScript app (kept and extended the existing scaffold)
- [x] Tailwind CSS 4, shadcn/ui, Zustand, Lucide configured
- [x] Rust dependencies configured; librqbit compatibility proven by a compiled, passing test
- [x] Modular frontend and backend structure
- [x] TypeScript strict mode, ESLint, Prettier, rustfmt, Clippy
- [x] Structured logging (`tracing`) and typed errors (`AppError`)
- [x] `health_check` command (app version, OS, architecture)
- [x] Typed IPC service (`src/services/ipc.ts`)
- [x] Minimal capabilities (`core:default` only), strict CSP, no HTTP server, no shell or filesystem permissions
- [x] `.gitignore` files
- [x] App shell that verifies startup
- [x] Vitest and `cargo test` infrastructure
- [x] Documentation set

## Versions in use

| Tool / package | Version           | Note                                                      |
| -------------- | ----------------- | --------------------------------------------------------- |
| Rust           | 1.100.1           | stable                                                    |
| Tauri (crate)  | 2.13.0            | `@tauri-apps/api` and CLI 2.13.0 (must match major.minor) |
| librqbit       | 9.1.0             | `default-features = false`, `rust-tls`                    |
| Tokio          | 1.54.1            |                                                           |
| React          | 19.3.1            |                                                           |
| TypeScript     | 6.0.3             | Not 7.0.2: `typescript-eslint` 8.74 requires `<6.1.0`     |
| Vite           | 8.4.1             |                                                           |
| Tailwind CSS   | 4.3.5             |                                                           |
| Zustand        | 5.1.0             |                                                           |
| ESLint         | 10.16.0           |                                                           |
| Vitest         | 5.1.2             |                                                           |
| Node / yarn    | 24.18.0 / 1.22.22 |                                                           |

`yarn outdated` reports only TypeScript. `cargo update --dry-run --verbose` reports only
two transitive crates held back by their parents (`matchit`, `target-lexicon`).

## Files

**Added**

- `AGENTS.md`, `CLAUDE.md`, `docs/` (all files)
- `eslint.config.js`, `.prettierrc.json`, `.prettierignore`, `components.json`, `yarn.lock`
- `src/index.css`, `src/services/ipc.ts`, `src/services/ipc.test.ts`, `src/stores/appStore.ts`,
  `src/features/health/HealthStatus.tsx`, `src/components/layout/AppShell.tsx`,
  `src/components/ui/button.tsx`, `src/lib/utils.ts`, `src/App.test.tsx`, `src/test/setup.ts`
- `src-tauri/src/error.rs`, `src-tauri/src/logging.rs`, `src-tauri/src/commands/mod.rs`,
  `src-tauri/src/commands/health.rs`, `src-tauri/src/torrent/mod.rs`,
  `src-tauri/rustfmt.toml`, `src-tauri/clippy.toml`, `src-tauri/Cargo.lock`

**Modified**

- `package.json`, `tsconfig.json`, `tsconfig.node.json`, `vite.config.ts`, `index.html`,
  `.gitignore`, `.vscode/extensions.json`, `README.md`, `src/App.tsx`, `src/main.tsx`
- `src-tauri/Cargo.toml`, `src-tauri/tauri.conf.json`, `src-tauri/capabilities/default.json`,
  `src-tauri/src/lib.rs`

**Deleted** (template demo content)

- `src/App.css`, `src/assets/react.svg`, `public/vite.svg`, `public/tauri.svg`

Nothing has been committed. All changes are in the working tree.

## Check results (run on 2026-12-05, macOS 27.2.1, arm64)

`yarn verify` exited 0. It ran:

| Check                                   | Result                        |
| --------------------------------------- | ----------------------------- |
| `yarn typecheck` (tsc, strict)          | Passed, no errors             |
| `yarn lint` (ESLint, type-checked)      | Passed, no errors or warnings |
| `yarn format:check` (Prettier)          | Passed                        |
| `yarn test` (Vitest)                    | Passed: 2 files, 5 tests      |
| `yarn rust:fmt` (rustfmt `--check`)     | Passed                        |
| `yarn rust:lint` (Clippy `-D warnings`) | Passed, no warnings           |
| `yarn rust:test` (cargo test)           | Passed: 5 tests               |

Also run:

- `yarn tauri build --debug --no-bundle` — succeeded; produced `src-tauri/target/debug/torrent_man`.
- Launched that binary for a few seconds. The process stayed alive and the Rust log showed
  the frontend's `health_check` call arriving with
  `app_version: "0.1.0", os: "macos", arch: "aarch64"`. This proves startup and the IPC
  round trip under the production CSP.

**Not run / not verified**

- Nobody has looked at the window. Layout, fonts and colours under the CSP are unverified.
- `yarn tauri dev` (hot-reload mode) was not run.
- A release build and a bundled `.app` / `.dmg` (`yarn tauri build`) were not produced.
- Windows and Linux were not built.

## Blockers

None.

## Known issues and observations

- TypeScript is one major version behind latest by necessity (see table above).
- On launch, the log showed one `tauri_runtime_wry: web content process terminated` debug
  line before the health check succeeded. The app recovered and worked; cause not
  investigated. Check whether it repeats when running `yarn tauri dev`.
- In debug builds the default log level is `debug`, which includes chatter from
  dependencies. Narrow it with `TORRENT_MAN_LOG=torrent_man_lib=debug,warn`.
- The bundle identifier is still the scaffold's `com.torrent.man`. Change it before the
  first public release if a different one is wanted; changing it later moves the app's
  data directory.
- The app icon is still the Tauri template icon.
- `yarn check` is a built-in yarn command; the project script is `yarn verify`.

## Instructions for the next agent

1. Read `AGENTS.md` first. It is the rulebook.
2. Run `yarn install && yarn verify` to confirm a green baseline before changing anything.
3. Run `yarn tauri dev` and look at the window; fix anything visibly wrong in the shell.
4. Confirm the Phase 2 scope in `docs/ROADMAP.md` with the project owner, then create
   `docs/phases/PHASE_02.md`.
5. Phase 2 starting points:
   - Put the `librqbit::Session` in `src-tauri/src/torrent/`; store it in Tauri managed
     state (`app.manage(...)`) created in `lib.rs`.
   - Add `AppError` variants (with new `code()` values) for engine failures; update
     `docs/IPC_CONTRACT.md`.
   - Enable more Tokio features in `Cargo.toml` only as needed.
   - Choosing a download folder will need a dialog plugin and a narrowly scoped
     permission; document it in `docs/ARCHITECTURE.md`.
   - Keep librqbit's `http-api` and `webui` features off.
6. Do not commit or push without the owner's approval.

---

## Phase 1 Frontend Design Foundation (appended 2026-12-05)

- [x] Global `oklch` design tokens, surface/border hierarchy, restrained blue accent, and reusable typography classes (`src/index.css`)
- [x] Theme system supporting `system`, `light`, and `dark` modes with `localStorage` persistence and CSP-safe pre-render initialization (`src/lib/theme.ts`, `src/stores/uiStore.ts`, `src/main.tsx`)
- [x] Added shadcn/ui primitives via CLI without extra npm dependencies (`input.tsx`, `badge.tsx`, `separator.tsx`, `tooltip.tsx`)
- [x] Reusable state and shortcut primitives (`LoadingState`, `EmptyState`, `ErrorState`, `Kbd`)
- [x] 3-zone desktop shell (`AppShell`, `Sidebar`, `Toolbar`, `StatusBar`) with all 7 sidebar sections and 6 toolbar controls (disabled placeholders for Phase 2+ torrent actions)
- [x] Empty torrent dashboard (`TorrentDashboard`) with per-filter empty states and interactive search filtering
- [x] Settings view (`SettingsView`) with live theme switching, live Rust `health_check` diagnostics (`HealthStatus`), keyboard shortcuts reference, and disabled Phase 4/5 placeholders
- [x] Live Rust backend health indicator in the bottom status bar (`HealthIndicator`) using the existing typed `ipc.healthCheck()` contract
- [x] Keyboard navigation (`1`–`6`, `7` / `⌘,`, `/`, `Escape`, and sidebar `↑`/`↓`/`Home`/`End`)
- [x] Frontend unit & component tests expanded to 4 files / 13 tests (`src/App.test.tsx`, `src/lib/theme.test.ts`, `src/components/states/States.test.tsx`, `src/services/ipc.test.ts`)
- [x] Design system documented in `docs/DESIGN_SYSTEM.md`

### Files added / modified in Phase 1 Frontend Design Foundation

- **Added:** `docs/DESIGN_SYSTEM.md`, `src/lib/theme.ts`, `src/lib/theme.test.ts`, `src/lib/navigation.ts`, `src/stores/uiStore.ts`, `src/components/ui/input.tsx`, `src/components/ui/badge.tsx`, `src/components/ui/separator.tsx`, `src/components/ui/tooltip.tsx`, `src/components/states/Kbd.tsx`, `src/components/states/LoadingState.tsx`, `src/components/states/EmptyState.tsx`, `src/components/states/ErrorState.tsx`, `src/components/states/States.test.tsx`, `src/components/layout/Sidebar.tsx`, `src/components/layout/Toolbar.tsx`, `src/components/layout/StatusBar.tsx`, `src/features/health/HealthIndicator.tsx`, `src/features/torrents/TorrentDashboard.tsx`, `src/features/settings/SettingsView.tsx`
- **Modified:** `index.html`, `src/index.css`, `src/main.tsx`, `src/App.tsx`, `src/App.test.tsx`, `src/components/layout/AppShell.tsx`, `src/features/health/HealthStatus.tsx`, `docs/PROJECT_STATUS.md`
- **Untouched:** All `src-tauri/` Rust backend/config files, `src/services/ipc.ts`, `src/stores/appStore.ts`, `docs/IPC_CONTRACT.md`, `package.json`, `yarn.lock`. Note: UI displays **TorrentFlow** while `src-tauri/tauri.conf.json` retains `Torrent Man` because backend/Tauri config files were not modified.

### Verification (2026-12-05)

- `yarn verify` (`typecheck`, `lint`, `format:check`, `test`, `rust:fmt`, `rust:lint`, `rust:test`) — run after final edits (see latest run below).
- `yarn build` (`tsc && vite build`) — production frontend bundle built cleanly.
- **Not verified:** Interactive Chrome DevTools visual inspection was blocked because Chrome remote debugging (`DevToolsActivePort`) was not running/available in the environment; `yarn tauri dev` was not launched interactively.

---

## Phase 1 QA review (appended 2026-12-05)

**Result: PASS WITH WARNINGS.** Full write-up: `docs/phases/PHASE_01_QA_REPORT.md`.

Confirmed bugs fixed in this review. No new features and no IPC contract change.

- Theme was applied from a deferred module, so a saved dark theme could flash light. `public/theme-init.js` now sets `.dark` before first paint without an inline script.
- Overlapping `health_check` calls could let a slower response replace a newer one.
- The theme control was a radiogroup without arrow-key behavior.
- Settings showed `~/Downloads` and `Unlimited` for features that do not exist yet. Those rows now say `Not configured`.
- `document.getElementById("root")` was cast past `null`.
- The settings shortcut list omitted `7`, which the app already handles.
- The status bar did not keep one live region across health states, and the speed readouts had no accessible names. Section changes are announced.

### Files touched in the QA review

- **Added:** `public/theme-init.js`, `src/stores/appStore.test.ts`, `docs/phases/PHASE_01_QA_REPORT.md`
- **Modified:** `index.html`, `src/main.tsx`, `src/App.tsx`, `src/App.test.tsx`, `src/lib/theme.ts`, `src/lib/theme.test.ts`, `src/stores/appStore.ts`, `src/features/health/HealthIndicator.tsx`, `src/features/settings/SettingsView.tsx`, `src/components/states/LoadingState.tsx`, `src/components/layout/StatusBar.tsx`, `docs/ARCHITECTURE.md`, `docs/DESIGN_SYSTEM.md`, `docs/ROADMAP.md`, `docs/phases/PHASE_01.md`, `README.md`, `docs/PROJECT_STATUS.md`
- **Untouched:** `src/services/ipc.ts`, `src-tauri/` command and capability files, `docs/IPC_CONTRACT.md`, `package.json`, lockfiles

### Check results (this review, macOS 27.2.0, arm64, Rust 1.100.1, Node 24.18.0)

| Check                                              | Result                                                                                                                                                                       |
| -------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `yarn typecheck`                                   | Passed                                                                                                                                                                       |
| `yarn tsc -p tsconfig.node.json --noEmit`          | Passed (`vite.config.ts` is not covered by `yarn typecheck`)                                                                                                                 |
| `yarn lint`                                        | Passed                                                                                                                                                                       |
| `yarn test`                                        | Passed: 5 files, 15 tests                                                                                                                                                    |
| `yarn rust:fmt`                                    | Passed                                                                                                                                                                       |
| `yarn rust:lint`                                   | Passed outside the sandbox. Inside the sandbox, `aws-lc-sys` failed with `Operation not permitted` while copying a header. That is an environment failure, not a code defect |
| `yarn rust:test`                                   | Passed: 5 tests                                                                                                                                                              |
| `cargo check --manifest-path src-tauri/Cargo.toml` | Passed                                                                                                                                                                       |
| `yarn audit --level moderate`                      | 0 vulnerabilities, 528 packages                                                                                                                                              |
| `cargo audit`                                      | Not run. `cargo-audit` is not installed                                                                                                                                      |
| `yarn tauri build --debug --no-bundle`             | Passed. Binary: `src-tauri/target/debug/torrent_man`                                                                                                                         |
| Debug launch                                       | Process stayed up. Log: `health check info=HealthInfo { app_version: "0.1.0", os: "macos", arch: "aarch64" }`                                                                |
| Window                                             | System dark and explicit light both rendered. Settings showed version `0.1.0`, `macos`, `aarch64`. Geist loaded from `tauri://localhost`                                     |

The one `tauri_runtime_wry: web content process terminated` debug line still appears before the health check. The window recovered.

`yarn verify` on the final tree exited 0 (2026-12-05): typecheck, lint, Prettier, 15 frontend tests, rustfmt, Clippy, 5 Rust tests.

---

## Phase 2 — Core torrent engine (appended 2026-12-05)

Phase write-up: `docs/phases/PHASE_02.md`. Engine reference: `docs/TORRENT_ENGINE.md`.

### Phase 1 check before starting

Phase 1 was complete and committed (`953f919`), the working tree was clean, and
`docs/phases/PHASE_01_QA_REPORT.md` listed warnings but no blockers.

The Phase 2 brief named the project "TorrentFlow" and the package manager "pnpm". The
repository says Torrent Man and yarn 1, and `AGENTS.md` is the rulebook, so those were kept.

### Completed

- [x] librqbit 9.1.0 capabilities checked against its source (table in `docs/TORRENT_ENGINE.md`)
- [x] `TorrentEngine`: one managed session, background start, thread-safe state, graceful shutdown
- [x] Add by magnet (non-blocking, tracked while fetching metadata) and by `.torrent` file (native picker)
- [x] Duplicate detection by info hash; list; details; pause; resume; remove
- [x] Removal keeps files by default; file deletion is opt-in and validated
- [x] Configurable, persisted download folder (native picker)
- [x] DTO models with explicit units; unknown values are `null`
- [x] 11 Tauri commands, typed wrappers in `src/services/ipc.ts`, contract documented
- [x] `torrents:update` event from a single worker, about 1/s, only on change
- [x] Session restore after restart through librqbit's JSON store (fast resume off)
- [x] Input validation: magnets, torrent files, ids, folders, metadata paths, deletions
- [x] Rust tests, including a local peer-to-peer download
- [x] Docs: `PHASE_02.md`, `TORRENT_ENGINE.md`, `IPC_CONTRACT.md`, `ARCHITECTURE.md`,
      `learning/PHASE_02_RUST.md`, `ROADMAP.md`, `AGENTS.md`, `README.md`

### Shared files changed (per AGENTS.md)

- `src-tauri/Cargo.toml`: added `tauri-plugin-dialog` 2.9; Tokio features
  `rt-multi-thread`, `sync`, `time`, `fs`. `Cargo.lock` updated by Cargo.
- `src-tauri/src/lib.rs`: dialog plugin, engine setup, 11 commands, shutdown on exit.
- `src-tauri/src/error.rs`: 10 new `AppError` variants and codes.
- `src/services/ipc.ts`: torrent types, wrappers, `onTorrentsUpdate`.
- `AGENTS.md`: `events.rs` ownership row; rules on paths, deletion, logging, locks.
- **Not changed:** `src-tauri/capabilities/default.json` (still `core:default` only),
  `tauri.conf.json`, `package.json`, `yarn.lock`, all UI components and stores.

### Files

- **Added:** `src-tauri/src/torrent/engine.rs`, `src-tauri/src/torrent/models.rs`,
  `src-tauri/src/torrent/validation.rs`, `src-tauri/src/commands/torrents.rs`,
  `src-tauri/src/events.rs`, `docs/TORRENT_ENGINE.md`, `docs/phases/PHASE_02.md`,
  `docs/learning/PHASE_02_RUST.md`
- **Modified:** `src-tauri/src/torrent/mod.rs`, `src-tauri/src/commands/mod.rs`,
  `src-tauri/src/lib.rs`, `src-tauri/src/error.rs`, `src-tauri/Cargo.toml`,
  `src-tauri/Cargo.lock`, `src/services/ipc.ts`, `src/services/ipc.test.ts`,
  `docs/IPC_CONTRACT.md`, `docs/ARCHITECTURE.md`, `docs/ROADMAP.md`,
  `docs/PROJECT_STATUS.md`, `AGENTS.md`, `README.md`

Nothing has been committed. All Phase 2 changes are in the working tree.

### Check results (run 2026-12-05, macOS 27.2.1, arm64, Rust 1.100.1, Node 24.18.0)

`yarn verify` exited 0 on the final code:

| Check                                   | Result                            |
| --------------------------------------- | --------------------------------- |
| `yarn typecheck`                        | Passed                            |
| `yarn lint`                             | Passed, no warnings               |
| `yarn format:check`                     | Passed                            |
| `yarn test` (Vitest)                    | Passed: 5 files, 17 tests (2 new) |
| `yarn rust:fmt`                         | Passed                            |
| `yarn rust:lint` (Clippy `-D warnings`) | Passed, no warnings               |
| `yarn rust:test` (cargo test)           | Passed: 33 tests (28 new)         |
| `cargo check`                           | Passed                            |

Also run:

- `cargo test --lib` five times in a row: 33 passed each time (checks the networking tests
  for flakiness).
- The local integration test really downloads: a 300 KiB torrent created in the test is
  fetched from a librqbit seeder on `127.0.0.1` and compared byte for byte.
- `yarn tauri build --debug --no-bundle`: succeeded.
- Launched the debug binary. Log showed the TCP listener, DHT start, JSON persistence in
  `~/Library/Application Support/com.torrent.man/`, `torrent engine ready`, the frontend's
  `health_check`, and on Cmd+Q `statistics worker stopped` then `torrent engine stopped`.

**Not run / not verified**

- No download from the public internet. DHT bootstrap, trackers and real magnet metadata
  fetching have not been exercised end to end.
- The native file and folder pickers were not opened (they need a person).
  `add_torrent_file` and `set_download_directory` compile and their engine halves are
  tested, but the picker path itself is untested.
- No command was invoked from the webview; the UI does not call the new commands yet.
- The `torrents:update` event was not observed in a webview (the worker's start and stop
  were seen in the log).
- Release build, bundle, Windows and Linux: not built.
- `cargo audit`: not run (`cargo-audit` is not installed).

### Blockers

None.

### Known limitations (details in `docs/TORRENT_ENGINE.md`)

- A torrent whose target file already exists goes to `error`; re-adding a torrent you
  removed while keeping its files therefore fails. Needs an explicit "use existing files" option.
- After a restart every torrent re-checks its files (fast resume is off).
- Magnets still waiting for metadata are not restored after a restart and never time out.
- `addedAtUnixMs` is `null` for restored torrents; `uploadedBytes` resets on pause/restart.
- Random listening port, no UPnP: incoming connections usually need manual port forwarding.
- BitTorrent v2-only magnets are rejected.
- Quitting takes about one second (fixed wait inside librqbit's `Session::stop`).
- The UI shows "TorrentFlow"; the app, window and bundle say "Torrent Man". Owner decision needed.
- The launch during verification created the real app data folder
  `~/Library/Application Support/com.torrent.man/` (empty session store). It is safe to delete.

### Instructions for the next agent (Phase 3, frontend)

1. Read `AGENTS.md`, then `docs/phases/PHASE_02.md` section "Frontend integration
   instructions". It lists the store shape, the subscription code, error handling per
   code, and rendering rules.
2. Run `yarn install && yarn verify` first to confirm the green baseline.
3. Use only `src/services/ipc.ts`. Do not install `@tauri-apps/plugin-dialog` and do not
   add capabilities: file and folder pickers are opened by the backend.
4. First manual test to do in the running app (`yarn tauri dev`): add a legally
   distributed torrent, for example an official Linux distribution image, by magnet and by
   file. This is the first real-network run; record the result here.
5. Do not send `deleteFiles: true` without an explicit confirmation dialog.
6. If the backend contract must change, change the Rust type, `ipc.ts` and
   `docs/IPC_CONTRACT.md` together.
7. Do not commit or push without the owner's approval.

---

## Phase 2 — Functional frontend integration (appended 2026-12-05)

Phase write-up: `docs/phases/PHASE_02_FRONTEND.md`.

### Completed

- [x] Typed torrent Zustand store (`src/stores/torrentStore.ts`) connected to `src/services/ipc.ts`, with single `torrents:update` subscription, cancellation-safe cleanup, and stale-load guarding
- [x] Binary-unit statistics formatting and torrent filter/eligibility helpers (`src/lib/format.ts`, `src/lib/torrents.ts`)
- [x] `AddMagnetDialog` with client + backend validation, optional clipboard paste, download folder picker trigger, pending guard, and duplicate torrent handling (`TORRENT_ALREADY_EXISTS`)
- [x] `AddTorrentDialog` using the native `.torrent` picker (`ipc.addTorrentFile`), download folder selector, cancellation handling, and `INVALID_TORRENT` error display
- [x] `RemoveTorrentDialog` defaulting to keeping files (`deleteFiles: false`) with explicit opt-in for validated file deletion
- [x] Connected `TorrentDashboard` and `TorrentRow` to real torrent summaries, supporting row selection, keyboard navigation, search, status filters, loading/empty/error states, and `null`/unknown rendering rules
- [x] Connected `Toolbar` (`Add Torrent`, `Add Magnet Link`, `Resume`, `Pause`, `Remove`, `Search`) and `StatusBar` (live engine status, torrent counts, aggregate speeds)
- [x] Connected `SettingsView` Downloads & Storage section to `get_download_directory` and `set_download_directory` with inline error reporting
- [x] Added shadcn/ui `Dialog` primitive (`src/components/ui/dialog.tsx`) with zero new npm dependencies
- [x] Added Vitest coverage across formatters, helpers, store lifecycle, and full UI flows (8 test files, 32 tests)

### Files

- **Added:** `src/lib/format.ts`, `src/lib/format.test.ts`, `src/lib/torrents.ts`, `src/lib/torrents.test.ts`, `src/stores/torrentStore.ts`, `src/stores/torrentStore.test.ts`, `src/components/ui/dialog.tsx`, `src/features/torrents/TorrentRow.tsx`, `src/features/torrents/AddMagnetDialog.tsx`, `src/features/torrents/AddTorrentDialog.tsx`, `src/features/torrents/RemoveTorrentDialog.tsx`, `docs/phases/PHASE_02_FRONTEND.md`
- **Modified:** `src/App.tsx`, `src/App.test.tsx`, `src/lib/navigation.ts`, `src/components/layout/Sidebar.tsx`, `src/components/layout/Toolbar.tsx`, `src/components/layout/StatusBar.tsx`, `src/features/torrents/TorrentDashboard.tsx`, `src/features/settings/SettingsView.tsx`, `docs/PROJECT_STATUS.md`
- **Untouched:** All `src-tauri/` Rust backend/config files, `src/services/ipc.ts`, `docs/IPC_CONTRACT.md`, `package.json`, `yarn.lock`.

### Verification (2026-12-05)

- `yarn verify` (`typecheck`, `lint`, `format:check`, `test`, `rust:fmt`, `rust:lint`, `rust:test`) and `yarn build` — run after final edits (results below).
- `yarn tauri build --debug --no-bundle` — verified desktop binary compilation/bundling with the integrated frontend.

### Backend integration notes & known limitations

- No backend changes were required; all 11 Phase 2 torrent commands and the `torrents:update` event match `docs/IPC_CONTRACT.md`.
- Drag-and-drop of local `.torrent` files onto the window is not implemented because `src-tauri` does not expose filesystem paths from the webview (`add_torrent_file` opens the native picker in Rust).
- `add_magnet` and `add_torrent_file` use the engine's default download directory (`set_download_directory`), so changing the folder inside either add dialog updates the default save directory for newly added torrents.
- Re-adding a previously removed torrent whose downloaded files still exist on disk enters `error` status on the backend because `overwrite` is disabled.

### Manual testing instructions (for Cursor / owner)

1. Run `yarn tauri dev` (or launch `src-tauri/target/debug/torrent_man`) and verify the bottom status bar transitions from `Engine initialising` to `Engine ready` alongside `Backend connected · v0.1.0 · macos · aarch64`.
2. Open **Settings** → **Downloads & Storage**, click **Change…**, pick a writable folder, and confirm the displayed path updates (and test cancelling the picker leaves the path unchanged).
3. Click **Add Magnet Link**, test invalid input validation, then paste a legal open-source distribution magnet link (e.g., Ubuntu/Debian) and click **Add Magnet**. Verify the row enters `Fetching metadata` with `—` for unknown size/ETA, then updates live via `torrents:update`.
4. Click **Add Torrent**, click **Choose .torrent File…**, test cancelling once, then pick a valid `.torrent` file and confirm it appears in the dashboard.
5. Select an active torrent and test **Pause**, **Resume**, sidebar status filters (`1`–`6`), and search (`/`).
6. Click **Remove** and confirm default removal keeps files on disk; optionally test removing another test torrent with **Also permanently delete downloaded files** checked.

---

## Phase 2 — QA (appended 2026-12-05)

Report: `docs/phases/PHASE_02_QA_REPORT.md`.

**Result: PASS WITH WARNINGS.** Phase 3 was not started. Nothing was committed.

### Fixes

- The torrent event listener is attached before the first engine read, so a ready snapshot that fires once cannot be missed. The dashboard stays in a loading state while the engine is still initialising.
- A magnet removed during metadata fetch is not started; if librqbit already added it, that add is undone and the files are kept.
- A failed `torrents:update` emit is retried on the next tick.

### Verification run in this QA session

- `yarn verify` — passed. Vitest 8 files / 34 tests. `cargo test` 34 tests.
- `cargo check --manifest-path src-tauri/Cargo.toml` — passed.
- `yarn build` — passed. JS 397.81 kB (gzip 125.97 kB), CSS 57.71 kB.
- `yarn audit --level moderate` — 0 vulnerabilities in 528 packages.
- `cargo audit` — not run. `cargo-audit` is not installed.
- `yarn tauri dev` — started. Log: `starting Torrent Man version="0.1.0"`, then `torrent engine ready listen_addr=Some([::]:63453)`, then `health_check` for `0.1.0` / `macos` / `aarch64`. Debug process RSS about 123 MB. One `ps` sample showed 14.0% CPU just after ready and 0.0% about three seconds later. Not a benchmark.
- Public torrent downloads — skipped. DHT bootstrap did contact public nodes during launch; that is not a content download.
- Native file and folder pickers, and Cmd+Q — not tested. Sending Cmd+Q from this session was refused (`osascript` error 1002, keystrokes not allowed). SIGTERM exited 143 and did not log `torrent engine stopped`. `engine.shutdown()` is covered by the Rust tests.

### Blockers

None for Phase 2. The untested GUI paths above are warnings, not blockers.
