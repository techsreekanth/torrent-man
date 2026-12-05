# Roadmap

Phases 1 and 2 are built. Phase 2 delivered the backend and the typed IPC layer; no UI uses
it yet. Phases 3 onward are a **proposal** to be
confirmed by the project owner before work starts; each gets its own file in
`docs/phases/` when it begins.

| Phase | Name                    | Scope                                                                                                                 | Status         |
| ----- | ----------------------- | --------------------------------------------------------------------------------------------------------------------- | -------------- |
| 1     | Project foundation      | Tooling, architecture, logging, errors, health check, typed IPC, app shell, theme, tests, docs                        | Done           |
| 2     | Core torrent engine     | librqbit session, magnets and `.torrent` files, list, pause/resume/remove, statistics, live update event, persistence | Done (backend) |
| 3     | Downloads UI            | Torrent list, add dialog, pause / resume / remove, live progress events                                               | Proposed       |
| 4     | Files and settings      | Choose download folder, select files inside a torrent, persist settings and resume after restart                      | Proposed       |
| 5     | Limits and polish       | Speed limits, queueing, notifications. Dark mode and keyboard shortcuts already shipped in Phase 1                    | Proposed       |
| 6     | Packaging and platforms | Signed macOS bundle, app icon, Windows and Linux builds                                                               | Proposed       |

## Out of scope for every phase

Electron, a Node.js backend, an external backend server, paid APIs, telemetry.
