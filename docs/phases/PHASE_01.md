# Phase 1 — Project foundation

**Goal:** a project that builds, lints, tests and starts, with the structure later phases
will fill in. No torrent functionality.

## Delivered

- Tauri 2 + React + TypeScript app, built on the existing `create-tauri-app` scaffold.
- Tailwind CSS 4 (Vite plugin), shadcn/ui (`button` component), Zustand, Lucide icons.
- Rust backend split into `commands/`, `error.rs`, `logging.rs`, `torrent/`.
- `health_check` command returning app version, OS and architecture.
- Typed IPC service (`src/services/ipc.ts`) with a single error type.
- App shell that calls the health check on start and shows the result or the error.
- librqbit 9.1 added and proven to compile and link by a unit test that parses a magnet link.
- Minimal capabilities (`core:default` only) and a strict CSP.
- TypeScript strict mode, ESLint (type-checked), Prettier, rustfmt, Clippy.
- Vitest + Testing Library (frontend) and `cargo test` (backend).

## Dependencies added and why

| Dependency                                                                                             | Why                                                   |
| ------------------------------------------------------------------------------------------------------ | ----------------------------------------------------- |
| `librqbit` (Rust)                                                                                      | Torrent engine for Phase 2; compatibility checked now |
| `tokio` (Rust)                                                                                         | Async runtime; used by async command tests            |
| `tracing`, `tracing-subscriber` (Rust)                                                                 | Structured logging                                    |
| `thiserror` (Rust)                                                                                     | Typed errors without boilerplate                      |
| `zustand`, `lucide-react`                                                                              | State and icons (requested stack)                     |
| `tailwindcss`, `@tailwindcss/vite`                                                                     | Styling                                               |
| `radix-ui`, `class-variance-authority`, `cn`, `tw-animate-css`, `@fontsource-variable/geist`, `shadcn` | Installed by the shadcn/ui CLI                        |
| `eslint` and plugins, `prettier`                                                                       | Linting and formatting                                |
| `vitest`, `jsdom`, `@testing-library/react`, `@testing-library/dom`                                    | Frontend tests                                        |

Removed: `tauri-plugin-opener` / `@tauri-apps/plugin-opener` (unused) and the template's
`greet` demo command, logos and CSS.

## Not done on purpose

- No torrent session, downloads, or persistence (later phases). Settings in this phase are appearance and diagnostics only.
- No file logging or client-side router. Dark mode, sidebar navigation, and keyboard shortcuts were added in the design foundation (see the QA correction below).
- No end-to-end (WebDriver) tests; unit and component tests only.
- No CI workflow.

## Rust concepts used in this phase, in plain terms

- **Crate and module.** A crate is one compiled package (ours is `torrent_man_lib`). A
  module (`mod commands;`) is a namespace inside it, usually one file. `pub` makes an item
  visible outside its module.
- **`Result<T, E>` and `?`.** Rust has no exceptions. A function that can fail returns
  `Result`: `Ok(value)` or `Err(error)`. Putting `?` after a call means "if this is an
  error, return it from my function now; otherwise give me the value".
- **`enum` with data.** `AppError` is an enum: a value that is exactly one of several
  named variants, each of which can carry data. `match` forces you to handle every
  variant, so adding a new error kind cannot be forgotten somewhere.
- **Traits and `derive`.** A trait is a set of behaviours a type can have (like an
  interface). `#[derive(Serialize)]` asks the compiler to write the "convert to JSON"
  code for a struct. `thiserror` derives the standard `Error` trait the same way.
- **`From` and `#[from]`.** `From<A> for B` says how to turn an `A` into a `B`.
  `#[from] std::io::Error` generates that for `AppError`, which is what lets `?` convert
  an I/O error into our error automatically.
- **`&'static str`.** A reference to text baked into the program, valid for its whole
  run. `HealthInfo` uses it because version, OS and architecture are compile-time constants.
- **`async fn` and Tokio.** An `async` function returns a task that makes progress when
  awaited instead of blocking a thread. Tokio is the runtime that drives those tasks.
  Tauri runs async commands on it, so slow work never freezes the window.
- **Attribute macros.** `#[tauri::command]` generates the glue that lets JavaScript call
  a Rust function. `#[tracing::instrument]` wraps a function in a named log span.
  `#[cfg(test)]` compiles a block only when running tests.
- **`unsafe`.** A keyword that switches off some compiler safety checks. We forbid it
  for the whole crate (`unsafe_code = "forbid"`), so the compiler rejects any use.
- **Cargo features.** Optional parts of a dependency chosen at compile time. We turn
  librqbit's defaults off so its HTTP API code is never compiled into the app.

## QA correction (2026-12-05)

The original "Not done" list was written before the frontend design foundation. Dark mode,
sidebar navigation, keyboard shortcuts, and the settings view are in Phase 1. File logging,
a torrent session, and a client-side router are still out. The review and its result are in
[PHASE_01_QA_REPORT.md](PHASE_01_QA_REPORT.md).
