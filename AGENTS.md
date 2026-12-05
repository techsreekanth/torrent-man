# AGENTS.md — Torrent Man project instructions

This file is the single source of project instructions for every AI coding agent
(Claude Code, Antigravity, Cursor) and for human contributors. `CLAUDE.md` only
points here. Do not duplicate these rules in tool-specific files; change them here.

## What this project is

Torrent Man is a lightweight, cross-platform desktop torrent downloader. First target:
macOS on Apple Silicon. Stack: Rust + Tauri 2 backend, React + TypeScript (strict) +
Vite + Tailwind CSS 4 + shadcn/ui + Zustand frontend, librqbit as the torrent engine,
yarn (v1) as the package manager.

## Before you start

1. Read `docs/PROJECT_STATUS.md` (current state, blockers, next steps).
2. Read `docs/ROADMAP.md` and the current phase file in `docs/phases/`.
3. Work on **one phase only**. Do not implement later phases early.

## Before you finish

1. Run `yarn verify` (typecheck, ESLint, Prettier, Vitest, rustfmt, Clippy, cargo test).
2. Update `docs/PROJECT_STATUS.md`: what was done, files changed, real command results,
   blockers, next steps. Never write that a check passed unless you ran it and it passed.
3. If you changed a command or its types, update `docs/IPC_CONTRACT.md` in the same change.
4. Do not commit or push unless the user has approved it.

## Commands

| Task                         | Command                             |
| ---------------------------- | ----------------------------------- |
| Install dependencies         | `yarn install`                      |
| Run the app in development   | `yarn tauri dev`                    |
| Build the app                | `yarn tauri build`                  |
| Everything below, in one go  | `yarn verify`                       |
| TypeScript typecheck         | `yarn typecheck`                    |
| ESLint                       | `yarn lint`                         |
| Prettier (write / check)     | `yarn format` / `yarn format:check` |
| Frontend tests (Vitest)      | `yarn test`                         |
| rustfmt check                | `yarn rust:fmt`                     |
| Clippy (warnings are errors) | `yarn rust:lint`                    |
| Rust tests                   | `yarn rust:test`                    |

## Module ownership

Each area has one job. Put code where the table says; do not reach across boundaries.

| Path                       | Owns                                                       | Must not                                           |
| -------------------------- | ---------------------------------------------------------- | -------------------------------------------------- |
| `src-tauri/src/lib.rs`     | App startup, command registration                          | Contain business logic                             |
| `src-tauri/src/commands/`  | Tauri commands, one file per feature; thin                 | Import `librqbit`; return anything but `AppResult` |
| `src-tauri/src/torrent/`   | The torrent engine; the only place that imports `librqbit` | Know about Tauri windows or the UI                 |
| `src-tauri/src/events.rs`  | Backend-to-frontend events (the one statistics worker)     | Spawn more than one worker; import `librqbit`      |
| `src-tauri/src/error.rs`   | `AppError`, its codes and wire format                      | —                                                  |
| `src-tauri/src/logging.rs` | Logging setup                                              | Send logs anywhere but stderr / local files        |
| `src-tauri/capabilities/`  | What the webview is permitted to do                        | Grant permissions "just in case"                   |
| `src/services/ipc.ts`      | Every `invoke` call and all IPC types                      | —                                                  |
| `src/stores/`              | Zustand stores (app state, calls `ipc`)                    | Call `invoke` directly                             |
| `src/features/<name>/`     | Feature UI components                                      | Call `invoke` or `ipc` directly; use stores        |
| `src/components/layout/`   | App frame (shell, header, navigation)                      | Hold feature state                                 |
| `src/components/ui/`       | shadcn/ui components, added with `npx shadcn@latest add`   | Be hand-written from scratch                       |
| `src/lib/`                 | Small pure helpers                                         | —                                                  |
| `docs/`                    | Project documentation                                      | Drift from the code                                |

Data flows one way: component → store → `ipc.ts` → Tauri command → `torrent/`.

## Shared files — rules for modifying

These files affect everyone. Change them deliberately, in small diffs, and say so in
`docs/PROJECT_STATUS.md`.

- **IPC contract trio** — a Rust command/struct, its mirror in `src/services/ipc.ts`, and
  `docs/IPC_CONTRACT.md` always change together. Changing a field name or error code is a
  breaking change: update all callers and tests.
- **`src-tauri/src/lib.rs`** — only add a command to `generate_handler!` or a plugin. A new
  plugin needs a matching, minimal capability entry and a note in `docs/ARCHITECTURE.md`.
- **`src-tauri/capabilities/*.json` and `tauri.conf.json` (`security`)** — any new
  permission or CSP relaxation must be the narrowest that works and be justified in
  `docs/ARCHITECTURE.md` (Security section).
- **`Cargo.toml` / `package.json`** — no new dependency for something a few lines or an
  existing dependency can do. Record why in the phase doc. Keep `yarn.lock` and
  `Cargo.lock` committed; never hand-edit them.
- **Lint/format/TS config** (`eslint.config.js`, `tsconfig*.json`, `clippy.toml`,
  `rustfmt.toml`, `[lints]` in `Cargo.toml`) — never loosen a rule to make an error go
  away. Fix the code, or add a narrowly scoped exception with a one-line reason.
- **`src/index.css`** — theme tokens are managed by shadcn; do not restyle ad hoc.
- **`AGENTS.md` and `docs/`** — keep accurate. Do not rewrite another agent's status
  history; append.
- Never overwrite or delete work you did not create without the user's approval.

## Coding conventions

### Rust

- Stable Rust, edition 2024. `unsafe` is forbidden by a crate-wide lint. If it ever
  becomes truly unavoidable, get user approval and document it in `docs/ARCHITECTURE.md`.
- Every command returns `AppResult<T>`. Add failures as `AppError` variants with a stable
  `code()`. No `unwrap()` outside tests (Clippy enforces it); use `?`.
- Structs sent to the frontend derive `Serialize` with `#[serde(rename_all = "camelCase")]`.
- Log with `tracing` macros and structured fields (`tracing::info!(id = %id, "added")`),
  never `println!`. Never log secrets or full file-system paths of user content at `info`.
- Long-running work is `async` on the Tokio runtime; never block it with heavy sync work
  (use `tokio::task::spawn_blocking` for slow filesystem checks).
- Never hold a `Mutex`/`RwLock` guard across an `.await`.
- The user is learning Rust: add a short plain-English comment where a Rust concept
  (ownership, traits, `?`, lifetimes, async) is doing non-obvious work.
- Unit tests live next to the code in a `#[cfg(test)] mod tests` block.

### TypeScript / React

- `strict` TypeScript; no `any`, no non-null `!` (ESLint `strictTypeChecked` enforces it).
- Import with the `@/` alias (`@/services/ipc`). Only `src/services/ipc.ts` may import
  `@tauri-apps/api/core` (ESLint enforces it).
- Function components and hooks only. Shared state in Zustand; local state in `useState`.
- Style with Tailwind classes and shadcn tokens (`bg-background`, `text-muted-foreground`).
  Icons from `lucide-react`. Mark decorative icons `aria-hidden`; keep UI keyboard-usable.
- Tests sit next to the code as `*.test.ts(x)`; mock `@tauri-apps/api/core`.
- Prettier formats everything; do not argue with it.

## Security requirements

- No HTTP server, no external backend, no telemetry, no paid APIs. librqbit's `http-api`
  and `webui` features must stay disabled.
- No shell plugin. No broad filesystem permission. If file access is needed later, scope
  it to the specific directory the user picked.
- The webview is untrusted input: validate every command argument in Rust.
- Commands never accept a filesystem path from the webview. To let the user choose a file
  or folder, open the native picker from Rust (see `commands/torrents.rs`).
- Removing a torrent keeps its files unless `deleteFiles` is explicitly `true`, and file
  deletion must pass `validate_deletion` first.
- Never pass an `http(s)` URL to librqbit's `add_torrent`; only validated `magnet:` links.
- Do not log magnet links or tracker URLs (they can contain private keys); log the info hash.
- Keep the CSP in `tauri.conf.json` strict; never set it to `null`.
- No remote code or assets: fonts, scripts and styles are bundled.
- Do not commit secrets or `.env` files.

## Architecture decisions

The log of decisions and their reasons is in `docs/ARCHITECTURE.md` (section
"Decisions"). Add an entry there when you make a choice the next agent could not guess.

## Hard constraints

No Electron. No Node.js backend. No external backend server. No paid APIs. No telemetry.
No unnecessary dependencies. Do not commit or push without approval.
