# Phase 1 QA report

**Date:** 2026-12-05  
**Host:** macOS 27.2.0, arm64 (Apple Silicon), Rust 1.100.1, Node 24.18.0, yarn 1.22.22  
**Scope:** Phase 1 only (foundation plus the frontend design foundation). No Phase 2 work.  
**Result: PASS WITH WARNINGS**

The app builds, lints, tests, and starts on macOS Apple Silicon. `health_check` returns `0.1.0` / `macos` / `aarch64` through the production webview. Dark and light themes render. Nothing here blocks closing Phase 1. Phase 2 still needs the owner to confirm its scope before anyone starts it.

## Test results

Commands are the project scripts in `package.json`. The user-facing list said `pnpm`; this repo uses yarn 1.

| Check                     | Command                                                   | Result                                                                               |
| ------------------------- | --------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Typecheck                 | `yarn typecheck`                                          | Passed                                                                               |
| Vite config types         | `yarn tsc -p tsconfig.node.json --noEmit`                 | Passed. `yarn typecheck` does not build this project reference                       |
| ESLint                    | `yarn lint`                                               | Passed                                                                               |
| Prettier                  | `yarn format:check`                                       | Passed on the code before the doc edits. Re-run with the closing `yarn verify` below |
| Frontend tests            | `yarn test`                                               | Passed: 5 files, 15 tests                                                            |
| rustfmt                   | `yarn rust:fmt`                                           | Passed                                                                               |
| Clippy                    | `yarn rust:lint`                                          | Passed (`-D warnings`) when Cargo was allowed to write outside the sandbox           |
| Rust tests                | `yarn rust:test`                                          | Passed: 5 tests                                                                      |
| Cargo check               | `cargo check --manifest-path src-tauri/Cargo.toml`        | Passed                                                                               |
| Frontend production build | `yarn build` (via `yarn tauri build --debug --no-bundle`) | Passed. JS 350.83 kB, CSS 50.32 kB, Geist woff2 files emitted                        |
| Debug app                 | `yarn tauri build --debug --no-bundle`                    | Passed in 27.68s. Binary: `src-tauri/target/debug/torrent_man`                       |
| npm advisories            | `yarn audit --level moderate`                             | 0 vulnerabilities in 528 packages                                                    |
| Rust advisories           | `cargo audit`                                             | Not run. `cargo-audit` is not installed                                              |

A sandboxed `yarn rust:lint` failed while building `aws-lc-sys` (`Operation not permitted` copying `rust_wrapper.h` into the sandbox target directory). The same command passed when the sandbox was disabled. Do not treat that failure as a source bug.

### Startup

Launched `src-tauri/target/debug/torrent_man`. Stderr:

```text
INFO torrent_man_lib: starting Torrent Man version="0.1.0"
DEBUG tauri_runtime_wry: web content process terminated
DEBUG health_check: info=HealthInfo { app_version: "0.1.0", os: "macos", arch: "aarch64" }
```

The window came up on `tauri://localhost`. The status bar read **Backend connected v0.1.0 · macos · aarch64**. System appearance rendered the dark theme. Cycling the toolbar control rendered the light theme. Settings showed the same version, OS, and architecture, with Light selected and a blue focus ring. Search was disabled on Settings. The download-folder row read **Not configured**.

The web-content process still logs one termination before the page loads. The UI recovered. Same observation as the earlier status note. Cause not found.

## Audit

1. **Folder structure.** Matches `AGENTS.md`: commands are thin, only `torrent/` references `librqbit`, only `ipc.ts` calls `invoke`, features go through stores. `features/torrents` and `features/settings` are UI shells, not engine code.
2. **Rust dependencies.** Tauri 2.13.0, tauri-build 2.8.0 (what 2.13 resolved), librqbit 9.1.0, Tokio 1.54.1. Edition 2024, `rust-version = "1.100"`. `cargo tree` shows librqbit feature `rust-tls` only.
3. **Tauri config.** Window 1100×720, minimum 800×560, CSP set, identifier `com.torrent.man`. Dev and build commands use yarn.
4. **IPC.** One command, `health_check`, registered in `lib.rs`, mirrored in `ipc.ts`, documented in `docs/IPC_CONTRACT.md`. JSON keys are camelCase. No contract change in this review.
5. **TypeScript.** `strict`, `noUncheckedIndexedAccess`, no `any`. The root cast in `main.tsx` was removed. `yarn typecheck` does not typecheck `vite.config.ts`; that file passed `tsc -p tsconfig.node.json`.
6. **Rust errors.** `AppError` serializes `{ code, message }`. `health_check` returns `AppResult` even though it cannot fail. `unsafe_code = "forbid"`. `unwrap` in tests only. `lib.rs` still uses `expect` if the Tauri runtime fails to start. Clippy's separate `expect_used` lint is not enabled, so this is allowed.
7. **React structure.** Shell, sidebar, toolbar, status bar, empty dashboard, settings. Data flow is component → store → `ipc`.
8. **Zustand.** `appStore` owns health. `uiStore` owns section, search, and theme. The health action now ignores a stale in-flight response.
9. **Themes.** `system`, `light`, and `dark` persist under `torrentflow.theme`. Both light and dark were checked in the native window. `color-scheme` is set by CSS on `:root` and `.dark`.
10. **Accessibility.** Skip link, landmarks, toolbar, disabled actions exposed as disabled, theme radios exposed as a radio group, status speeds named, section changes announced. Arrow keys move the theme radios. Sidebar arrows were already tested.
11. **Dependency security.** `yarn audit` is clean. librqbit `http-api`, `http-api-client`, and `webui` are off (`http_api` and `http_api_client` are `cfg`-gated). `axum` is still in the graph because `axum-extra` is an unconditional librqbit dependency and `librqbit-dualstack-sockets` implements an axum listener trait. No HTTP server is started in Phase 1. RustSec was not scanned.
12. **Capabilities.** `core:default` only. It is wider than "window and event APIs": it includes path-string helpers, monitor and cursor queries, and `allow-internal-toggle-devtools`. No shell, filesystem, HTTP, dialog, or opener. Documented in `docs/ARCHITECTURE.md`. Not narrowed in this review, because replacing `core:default` is an architecture change.
13. **macOS ARM64.** Host `aarch64-apple-darwin`. `aws-lc-sys` built for that target. The running app reported `arch: aarch64`.
14. **Unused code.** No unused direct npm dependency. `serde_json` and `tokio` are direct crates used by tests; production commands do not call them. shadcn chart tokens in `src/index.css` are unused. `tooltip.tsx` still has a Next.js `"use client"` directive, which Vite ignores. Sidebar `section.id.length > 0` is always true. Left as-is.
15. **Docs.** The design-foundation status section pointed at a verify run that was not written down. `PHASE_01.md` still said dark mode and navigation were not done. The roadmap still scheduled them for Phase 5. The architecture frontend map stopped at the first health shell. Those are corrected. `docs/IPC_CONTRACT.md` still matches the code.

## Bugs discovered

| #   | Bug                                                                                                        | Severity | Fixed                |
| --- | ---------------------------------------------------------------------------------------------------------- | -------- | -------------------- |
| 1   | Saved dark theme could paint light first, because the applier lived in a deferred module script            | Medium   | Yes                  |
| 2   | A slower `health_check` could overwrite a newer result                                                     | Low      | Yes                  |
| 3   | Theme `radiogroup` did not move or select with arrow keys, and every radio was tabbable                    | Medium   | Yes                  |
| 4   | Settings displayed `~/Downloads` and `Unlimited` for unimplemented features                                | Low      | Yes                  |
| 5   | `getElementById("root") as HTMLElement` hid a possible null                                                | Low      | Yes                  |
| 6   | Settings shortcut list omitted `7`, which `App` already handles                                            | Low      | Yes                  |
| 7   | Health result was not in a stable live region; speed text had no accessible name; view changes were silent | Low      | Yes                  |
| 8   | Window title and bundle name are **Torrent Man**; the UI brand is **TorrentFlow**                          | Low      | No. Product decision |
| 9   | One `web content process terminated` line on every cold start                                              | Low      | No. App recovers     |
| 10  | `core:default` includes devtools toggle and window introspection                                           | Low      | No. Documented only  |

## Fixes implemented

- `public/theme-init.js` plus a script tag in `index.html`. Same storage key as `THEME_STORAGE_KEY`. CSP stays free of inline scripts.
- `appStore.checkHealth` drops responses from older calls. Covered by `src/stores/appStore.test.ts`.
- Theme radios use a roving tab index and arrow / Home / End keys.
- Placeholder values that looked like real settings now say **Not configured**.
- Root element lookup throws if `#root` is missing.
- Shortcut reference includes `7 / ⌘ ,`.
- One polite live region for backend health, accessible names on the speed readouts, and a polite announcement when the sidebar section changes.

## Security findings

- No HTTP server, no shell plugin, no filesystem permission, no telemetry, no remote assets. CSP is not `null`.
- librqbit HTTP API and web UI features are not compiled. Confirmed from the crate's `Cargo.toml` feature gates and `cargo tree -p librqbit`.
- `axum` is still compiled transitively. It does not listen in Phase 1. Phase 2 must not enable `http-api` or `webui`.
- The webview origin is `tauri://localhost`. Bundled fonts and `theme-init.js` loaded from that origin.
- `core:webview:allow-internal-toggle-devtools` is granted by `core:default`. The UI never calls it. A later phase can replace `core:default` with an explicit list if that permission is unwanted.
- `yarn audit` reported no advisories. Rust crates were not checked against RustSec because `cargo-audit` is absent.
- No secrets or `.env` files added.

## Remaining blockers

None for Phase 1.

These are warnings, not blockers:

- Choose one product name before the first public build. The window title and `productName` are `Torrent Man`. The sidebar and HTML title are `TorrentFlow`. The bundle id is still `com.torrent.man`. Changing the id later moves the app data directory.
- The wry web-content restart on launch is unexplained.
- `core:default` is broader than the original one-line description.
- Rust advisory scanning is not part of `yarn verify`.
- No release `.app` / `.dmg`, no Windows or Linux build, no CI.
- Phase 2 scope in `docs/ROADMAP.md` is still a proposal.

## Manual testing instructions

```sh
yarn install
yarn tauri dev
```

1. Confirm the status bar shows `Backend connected`, version `0.1.0`, `macos`, and `aarch64`.
2. Press `2`. The heading becomes Downloading and the empty copy changes. Press `1` to return.
3. Press `/`, type `ubuntu`, and confirm the empty search state. Press Escape and confirm the query clears.
4. Press `7`, then `⌘,`. Both open Settings. Search is disabled there.
5. In Settings, arrow between System, Light, and Dark. The window theme and the "Active" label follow. Quit and relaunch. The choice should stick.
6. Set the theme to Dark, quit, and launch the debug binary (`yarn tauri build --debug --no-bundle`, then `src-tauri/target/debug/torrent_man`). The first paint should already be dark.
7. Tab to **Add Torrent**. It is disabled. The status bar still shows `0 active` and `0 B/s`.

`yarn tauri dev` was not left running in this review. The checks above were done on the debug binary, which uses the production CSP.

## Phase 2 readiness

Ready to start after the owner confirms the Phase 2 scope. Do not start it from this report.

The engine boundary is empty except for a magnet-parse test. `librqbit` links with `rust-tls` and without the HTTP API. The next agent should follow the starting points already in `docs/PROJECT_STATUS.md`: put the session in `src-tauri/src/torrent/`, add `AppError` variants and the IPC rows together, and keep `http-api` and `webui` off. A download-folder dialog needs its own narrow permission, not a broader `core:default`.

## Closing verify

`yarn verify` exited 0 on 2026-12-05 after this report was formatted. It ran typecheck, lint, Prettier, 15 frontend tests, rustfmt, Clippy, and 5 Rust tests.
