# Architecture

## Overview

Torrent Man is one desktop process built with Tauri 2. It has two halves:

- **Backend (Rust, `src-tauri/`)** — owns all real work: the torrent engine, disk and
  network access, logging.
- **Frontend (React, `src/`)** — a web UI rendered in the operating system's own webview.
  It can do nothing on its own except draw and call backend commands.

They talk only through **Tauri IPC**: the frontend calls a named command, Rust runs it and
returns JSON. This is in-process messaging, not a network server. No port is opened.

```
React component → Zustand store → src/services/ipc.ts
                                        │  Tauri IPC (in-process)
                                        ▼
                    src-tauri/src/commands/*  →  src-tauri/src/torrent/ (librqbit)
```

## Backend layout (`src-tauri/src/`)

| File         | Role                                                                  |
| ------------ | --------------------------------------------------------------------- |
| `main.rs`    | Binary entry point; only calls `torrent_man_lib::run()`               |
| `lib.rs`     | Starts logging, builds the Tauri app, registers commands              |
| `commands/`  | One file per feature. Thin: validate input, call a module, map errors |
| `error.rs`   | `AppError` and `AppResult<T>`; defines the error JSON sent to the UI  |
| `logging.rs` | `tracing` setup (stderr, level from `TORRENT_MAN_LOG`)                |
| `torrent/`   | Engine boundary. Empty in Phase 1; will own the `librqbit::Session`   |

## Frontend layout (`src/`)

| Path                   | Role                                                                         |
| ---------------------- | ---------------------------------------------------------------------------- |
| `main.tsx`, `App.tsx`  | Entry point, theme application, global shortcuts                             |
| `public/theme-init.js` | Blocking pre-paint theme script. Must use the same key as `src/lib/theme.ts` |
| `services/ipc.ts`      | The only file that calls Tauri `invoke`; holds all IPC types                 |
| `stores/`              | Zustand stores (`appStore` health, `uiStore` navigation/theme); call `ipc`   |
| `features/<name>/`     | UI for one feature (`health`, `torrents`, `settings`)                        |
| `components/layout/`   | App frame: shell, sidebar, toolbar, status bar                               |
| `components/states/`   | Loading, empty, error, and keyboard-cap primitives                           |
| `components/ui/`       | shadcn/ui components (generated, then owned by us)                           |
| `lib/`                 | Small helpers (`theme`, `navigation`, `cn`)                                  |
| `test/setup.ts`        | Vitest setup                                                                 |

## Errors

Rust commands return `Result<T, AppError>`. `AppError` serializes to
`{ "code": "IO", "message": "..." }`. `ipc.ts` converts any rejection into an `IpcError`
with the same `code` and `message`. UI code branches on `code`, never on message text.

## Logging

`tracing` with structured fields, written to stderr. Default level is `debug` in debug
builds and `info` in release builds; `TORRENT_MAN_LOG` overrides it using the standard
filter syntax (`debug`, or `torrent_man_lib=trace,librqbit=warn`). There is no file
logging and no telemetry.

## Security model

- **No servers.** No HTTP server is started. librqbit is built with
  `default-features = false, features = ["rust-tls"]`, so its `http-api`, `http-api-client`
  and `webui` features are not compiled in.
- **Capabilities.** `src-tauri/capabilities/default.json` grants the `main` window only
  `core:default`. That set expands to the path, event, window, webview, app, image,
  resources, menu, and tray defaults: path-string helpers, window and monitor queries,
  and `core:webview:allow-internal-toggle-devtools`. No shell, filesystem, HTTP, dialog,
  or opener permissions. The template's opener plugin was removed.
- **CSP.** `default-src 'self'; connect-src ipc: http://ipc.localhost; img-src 'self' data:;
font-src 'self' data:; style-src 'self' 'unsafe-inline'`. Scripts load only from the
  app bundle; the webview can only connect to Tauri IPC. `'unsafe-inline'` is allowed for
  styles only, because UI libraries set inline `style` attributes.
- **No remote assets.** The Geist font is bundled from npm, not fetched at runtime.
- **No unsafe Rust.** `unsafe_code = "forbid"` in `Cargo.toml`.

Note: custom commands registered in `lib.rs` are callable by the main window without a
capability entry. That is Tauri's default; capabilities gate plugin and core APIs.

## Decisions

| #   | Decision                                                    | Why                                                                                                                       |
| --- | ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| 1   | Tauri 2.13 (not 3.0 alpha)                                  | 3.0 is pre-release                                                                                                        |
| 2   | TypeScript 6.0.3, not 7.0.2                                 | `typescript-eslint` 8.74 supports TypeScript `<6.1.0` only. Upgrade when it supports 7                                    |
| 3   | librqbit 9.1 with `rust-tls`, default features off          | No HTTP API client, no system OpenSSL; same TLS code on every platform                                                    |
| 4   | Only `torrent/` imports `librqbit`                          | Keeps the engine replaceable and commands thin                                                                            |
| 5   | Only `services/ipc.ts` imports Tauri `invoke` (ESLint rule) | One typed place for the contract; easy to mock in tests                                                                   |
| 6   | Every command returns `AppResult<T>`, even infallible ones  | One error shape on the wire; the frontend handles all commands the same way                                               |
| 7   | Errors carry a stable `code`                                | UI logic must not depend on human-readable text                                                                           |
| 8   | Logs to stderr only                                         | Smallest thing that works; file logging can be added when there is something worth keeping                                |
| 9   | Removed `tauri-plugin-opener`                               | Unused; fewer permissions                                                                                                 |
| 10  | IPC types are hand-mirrored, not generated                  | One command today; a generator (e.g. `tauri-specta`) is a dependency to add only when it pays                             |
| 11  | `rust-version = "1.100"` in `Cargo.toml`                    | A lower value makes Cargo silently pick older crate versions (it selected Tauri 2.11)                                     |
| 12  | shadcn/ui preset `radix-nova`, neutral base colour          | CLI default for Vite + Radix                                                                                              |
| 13  | Blocking `public/theme-init.js`, not an inline script       | CSP has no `script-src 'unsafe-inline'`. Module scripts are deferred, so a classic script sets `.dark` before first paint |
