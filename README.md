# Torrent Man

A modern, lightweight, cross-platform torrent downloader built with Rust and Tauri 2.
First target: macOS on Apple Silicon.

**Status:** Phase 2 (core torrent engine) is complete in the backend: magnets, `.torrent`
files, pause/resume/remove, statistics and restart recovery, all exposed as typed commands.
The UI does not use them yet. See [docs/PROJECT_STATUS.md](docs/PROJECT_STATUS.md).

## Stack

- **Backend:** Rust (stable), Tauri 2, Tokio, librqbit, Serde, Tracing
- **Frontend:** React 19, TypeScript (strict), Vite, Tailwind CSS 4, shadcn/ui, Zustand, Lucide

There is no Electron, no Node.js backend, no external server and no telemetry.

## Prerequisites

- Rust stable 1.100 or newer (`rustup update stable`)
- Node.js 24 or newer and yarn 1.x
- macOS: Xcode Command Line Tools (`xcode-select --install`)

## Getting started

```sh
yarn install
yarn tauri dev      # run the app with hot reload
yarn tauri build    # build a release bundle
```

## Checks

```sh
yarn verify          # runs everything below
yarn typecheck      # TypeScript
yarn lint           # ESLint
yarn format:check   # Prettier
yarn test           # Vitest (frontend)
yarn rust:fmt       # rustfmt
yarn rust:lint      # Clippy, warnings are errors
yarn rust:test      # cargo test (backend)
```

## Logging

Logs are written to stderr. Set the level with `TORRENT_MAN_LOG`, for example
`TORRENT_MAN_LOG=debug yarn tauri dev`.

## Documentation

- [AGENTS.md](AGENTS.md) — rules for contributors and AI agents
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — structure, security model, decisions
- [docs/TORRENT_ENGINE.md](docs/TORRENT_ENGINE.md) — how the engine works, librqbit support, limits
- [docs/IPC_CONTRACT.md](docs/IPC_CONTRACT.md) — frontend ↔ backend commands
- [docs/ROADMAP.md](docs/ROADMAP.md) — phases
- [docs/PROJECT_STATUS.md](docs/PROJECT_STATUS.md) — current state and next steps
- [docs/phases/PHASE_01.md](docs/phases/PHASE_01.md) — what Phase 1 delivered, with Rust notes
- [docs/DESIGN_SYSTEM.md](docs/DESIGN_SYSTEM.md) — visual language and shell
- [docs/phases/PHASE_01_QA_REPORT.md](docs/phases/PHASE_01_QA_REPORT.md) — Phase 1 QA result
