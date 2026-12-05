# Project status

**Last updated:** 2026-12-05 · **Current phase:** 1 (Project foundation + Frontend design foundation) — complete ·
**Next phase:** 2 (Engine core) — not started, scope needs owner confirmation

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
