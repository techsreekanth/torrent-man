# Roadmap

Only Phase 1 has been specified and built. Phases 2 onward are a **proposal** to be
confirmed by the project owner before work starts; each gets its own file in
`docs/phases/` when it begins.

| Phase | Name                    | Scope                                                                                                 | Status   |
| ----- | ----------------------- | ----------------------------------------------------------------------------------------------------- | -------- |
| 1     | Project foundation      | Tooling, architecture, logging, errors, health check, typed IPC, app shell, tests, docs               | Done     |
| 2     | Engine core             | Start a librqbit session; add a torrent by magnet link or `.torrent` file; list torrents and progress | Proposed |
| 3     | Downloads UI            | Torrent list, add dialog, pause / resume / remove, live progress events                               | Proposed |
| 4     | Files and settings      | Choose download folder, select files inside a torrent, persist settings and resume after restart      | Proposed |
| 5     | Limits and polish       | Speed limits, queueing, notifications, dark mode, keyboard shortcuts                                  | Proposed |
| 6     | Packaging and platforms | Signed macOS bundle, app icon, Windows and Linux builds                                               | Proposed |

## Out of scope for every phase

Electron, a Node.js backend, an external backend server, paid APIs, telemetry.
