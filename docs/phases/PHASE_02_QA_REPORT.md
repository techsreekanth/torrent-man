# Phase 2 QA report

**Date:** 2026-12-05  
**Host:** macOS 27.2.0, arm64 (Apple Silicon), Rust 1.100.1, Node 24.18.0, yarn 1.22.22  
**Scope:** Phase 2 engine (Claude Code) and functional React integration (Antigravity), plus the fixes below. No Phase 3 work.  
**Result: PASS WITH WARNINGS**

The engine, IPC contract, and React shell agree. Local torrent fixtures download, pause, resume, restore, and remove without deleting files. The checks in this session passed. Three integration bugs were fixed and covered by regression tests. Public content downloads, the native pickers, and an interactive Cmd+Q were not exercised here, so they are not marked passed.

Package scripts are yarn 1, not pnpm. `pnpm` was not used.

## Executive summary

Phase 2 is fit to close. Production torrent data comes from librqbit through the Tauri commands and the `torrents:update` event. The webview still has only `core:default`. librqbit is 9.1.0 with default features off and `rust-tls` on; `http-api` and `webui` are not enabled.

Warnings that remain:

- No public torrent payload was downloaded.
- The native file and folder dialogs were not opened.
- Cmd+Q could not be sent from this session. SIGTERM did not log a graceful engine stop.
- `cargo-audit` is not installed.
- Re-adding a torrent whose files were kept still fails, because `overwrite` stays off.
- Magnets that have not received metadata are not restored, and they do not time out.

## Implemented feature verification

| Feature                                                                       | Verdict | Evidence                                                                                                                                        |
| ----------------------------------------------------------------------------- | ------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Engine lifecycle (start once, ready / failed / stopped)                       | PASS    | `starts_reports_status_and_stops`; dev log `torrent engine ready`                                                                               |
| Add magnet, reject malformed and v2-only magnets                              | PASS    | `rejects_malformed_magnets`, `a_magnet_is_tracked_while_waiting_and_can_be_removed`                                                             |
| Add `.torrent` bytes, reject invalid input                                    | PASS    | `adds_lists_and_detects_duplicates`, `invalid_torrent_input_is_rejected`                                                                        |
| Duplicate detection, including a magnet for an existing torrent               | PASS    | `adds_lists_and_detects_duplicates`; UI maps `TORRENT_ALREADY_EXISTS`                                                                           |
| Pause, resume, invalid second pause                                           | PASS    | Local 300 KiB download test                                                                                                                     |
| Remove keeps files unless `deleteFiles` is true                               | PASS    | Same test, plus `removal_with_delete_files_removes_only_the_torrents_files`                                                                     |
| Download directory change and persistence                                     | PASS    | `download_directory_can_be_changed_and_is_remembered` (engine API). Native picker NOT TESTED                                                    |
| Session restore of managed torrents                                           | PASS    | `torrents_are_restored_after_a_restart`. Pending magnets are not restored (known limitation)                                                    |
| Status mapping and ETA / speed units                                          | PASS    | `maps_every_engine_state`, `live_statistics_convert_units_and_derive_eta`. librqbit `Speed::as_bytes` is MiB/s × 1024 × 1024, matching `mbps()` |
| One `torrents:update` worker, no frontend poll                                | PASS    | `events.rs` interval 1s, `MissedTickBehavior::Skip`. `App.tsx` subscribes once                                                                  |
| Search, status filters, toolbar enablement, speed / progress / ETA formatting | PASS    | Vitest in `App.test.tsx`, `format.test.ts`, `torrents.test.ts`                                                                                  |
| IPC names and camelCase models                                                | PASS    | Command list in `lib.rs` matches `ipc.ts` and `docs/IPC_CONTRACT.md`. No contract change in this QA                                             |

## Test results

| Check                     | Command                                            | Result                                            |
| ------------------------- | -------------------------------------------------- | ------------------------------------------------- |
| Typecheck                 | `yarn typecheck`                                   | PASS (inside `yarn verify`)                       |
| ESLint                    | `yarn lint`                                        | PASS                                              |
| Prettier                  | `yarn format:check`                                | PASS                                              |
| Frontend tests            | `yarn test`                                        | PASS. 8 files, 34 tests                           |
| rustfmt                   | `yarn rust:fmt`                                    | PASS                                              |
| Clippy                    | `yarn rust:lint`                                   | PASS (`-D warnings`)                              |
| Rust tests                | `yarn rust:test`                                   | PASS. 34 tests, 0 failed, finished in 2.03s       |
| Cargo check               | `cargo check --manifest-path src-tauri/Cargo.toml` | PASS                                              |
| Frontend production build | `yarn build`                                       | PASS. JS 397.81 kB (gzip 125.97 kB), CSS 57.71 kB |
| npm advisories            | `yarn audit --level moderate`                      | PASS. 0 vulnerabilities, 528 packages             |
| Rust advisories           | `cargo audit`                                      | NOT TESTED. `cargo-audit` is not installed        |
| Development startup       | `yarn tauri dev`                                   | PASS. See below                                   |
| Public content download   | —                                                  | SKIPPED                                           |

`yarn verify` completed in this session after the fixes (typecheck, lint, Prettier, Vitest, rustfmt, Clippy, `cargo test`).

### Startup log (2026-12-05, `yarn tauri dev`)

```text
INFO torrent_man_lib: starting Torrent Man version="0.1.0"
DEBUG tauri_runtime_wry: web content process terminated
INFO librqbit::listen: Listening on TCP [::]:63453 for incoming peer connections
INFO torrent_man_lib::torrent::engine: torrent engine ready listen_addr=Some([::]:63453)
DEBUG health_check: info=HealthInfo { app_version: "0.1.0", os: "macos", arch: "aarch64" }
```

The health check was logged twice, about 2.4 seconds after ready. `src/main.tsx` renders under `React.StrictMode`, which runs effects twice in development. The listener cleanup test still passes. This is not a second statistics worker.

`web content process terminated` appeared once on the cold start, then the health check succeeded. Same observation as Phase 1.

## Functional scenarios

| #   | Scenario                          | Result            | How it was judged                                                                                                                                                          |
| --- | --------------------------------- | ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Application launches              | PASS              | `yarn tauri dev` reached a running `target/debug/torrent_man` and served the UI from Vite on port 1420                                                                     |
| 2   | Engine initialises                | PASS              | Log line `torrent engine ready` with a TCP listen port. `health_check` returned from the webview                                                                           |
| 3   | Valid magnet accepted             | PASS              | Rust test tracks a v1 magnet while metadata is pending. A public magnet in the window was NOT TESTED                                                                       |
| 4   | Invalid magnet rejected           | PASS              | Validation tests plus the Add Magnet dialog test                                                                                                                           |
| 5   | Valid `.torrent` accepted         | PASS              | Local fixture tests (`adds_lists_and_detects_duplicates`, 300 KiB download)                                                                                                |
| 6   | Invalid `.torrent` rejected       | PASS              | `invalid_torrent_input_is_rejected` and the Add Torrent dialog test                                                                                                        |
| 7   | Duplicate handled                 | PASS              | Second add returns `TORRENT_ALREADY_EXISTS`. The dialog selects the existing row                                                                                           |
| 8   | Download directory can be changed | PASS              | Engine API test. The native folder picker was NOT TESTED                                                                                                                   |
| 9   | Metadata retrieved                | PASS / NOT TESTED | `.torrent` files return name, size, and file list. A network magnet was not fetched. The test magnet fails because discovery is off, and that failure is stored as `error` |
| 10  | Progress updates                  | PASS / NOT TESTED | Local file reaches 100% and 307200 bytes. The UI test applies `torrents:update`. A mid-download tick in the real window was not watched                                    |
| 11  | Download speed updates            | PASS / NOT TESTED | 1 MiB/s converts to 1048576 B/s, and the UI formats speeds. A live speed change in the window was not watched                                                              |
| 12  | Upload speed updates              | PASS / NOT TESTED | 0.5 MiB/s converts to 524288 B/s in the model test. Same window limit as download speed                                                                                    |
| 13  | Pause                             | PASS              | Finished local torrent becomes `completed`. Pausing again returns `INVALID_STATE`, which the store does not surface                                                        |
| 14  | Resume                            | PASS              | Resume returns the torrent to `seeding`                                                                                                                                    |
| 15  | Remove without deleting files     | PASS              | File still 300 KiB after `delete_files: false`. UI default is unchecked                                                                                                    |
| 16  | Multiple torrents                 | PASS              | One managed torrent plus pending magnets; the cap of 16 waiting magnets is enforced. A multi-file torrent lands in its own subfolder                                       |
| 17  | Search and status filters         | PASS              | `App.test.tsx` filters by sidebar status and search query                                                                                                                  |
| 18  | Network failures                  | PASS / NOT TESTED | A magnet with discovery off becomes `error` and can be removed. DHT timeouts in the dev log did not crash the process. A dropped peer mid-download was not tested          |
| 19  | Stays responsive                  | PASS              | Idle startup: health IPC returned, and the second CPU sample was not stuck high. No frame-time measurement                                                                 |
| 20  | Shuts down cleanly                | PASS / NOT TESTED | `engine.shutdown()` passes in the Rust tests. Cmd+Q was not sent. SIGTERM (exit 143) did not log `torrent engine stopped`                                                  |
| 21  | Session restoration               | PASS              | Managed torrents return in `torrents_are_restored_after_a_restart`. Pending magnets are not restored. `addedAtUnixMs` is null after restore                                |

## Bugs discovered

1. **Missed ready event.** `subscribe()` attached the listener asynchronously, while `loadInitial()` ran immediately. The engine emits the initialising → ready change once. If that event was sent before the listener existed, later identical snapshots were suppressed and the UI could stay on "Engine initialising".
2. **Removed magnet could still be started.** `AbortHandle` is only observed at the next `.await`. `remove` deleted the pending entry and, if librqbit did not have the torrent yet, returned success. The background task could then call `add_torrent` and the torrent came back. Shutdown had the same hole if it drained the pending map before the abort handle was stored.
3. **A failed event emit was treated as delivered.** `last_sent` was updated even when `app.emit` failed, so that snapshot was never retried.

Reviewed and not changed:

- `pause` / `resume` map librqbit errors to `INVALID_STATE`. librqbit's `Session::pause` only returns the handle error; persistence failures are logged inside librqbit and do not fail the call. The UI ignoring `INVALID_STATE` matches that.
- `snapshot()` calls `list()` and `global_statistics()` calls `list()` again. Extra work once a second, not a correctness bug.
- `stopped()` subscribes a new watch receiver each tick. The previous receiver is dropped. Shutdown is not missed, because `watch` keeps the latest value.
- `RunEvent::Exit` uses `block_on` on the Tauri main thread, which is not a Tokio worker. The Rust tests call `shutdown()` directly and pass. The GUI path was not confirmed this session.

## Fixes implemented

| Fix                                                                                                                                                                                                                                                    | Where                                       | Regression test                                                                                                                                                                                        |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Wait until the listener is attached, then load status, the torrent list, and the download directory. Stay on `loading` while the engine is `initialising`                                                                                              | `src/App.tsx`, `src/stores/torrentStore.ts` | `subscribe does not resolve ready until the listener is attached`; `loadInitial stays loading while the engine is still initialising`                                                                  |
| Before and after starting a magnet, require the pending entry to still exist. If it was removed after librqbit added the torrent, delete that torrent and keep files. If the entry is already gone when `add_magnet` stores the handle, abort the task | `src-tauri/src/torrent/engine.rs`           | `a_removed_magnet_does_not_reappear_after_metadata_fails` (metadata-failure path). The success-then-undo path is covered by inspection; the test runtime has discovery off, so a magnet cannot resolve |
| Update `last_sent` only after a successful emit                                                                                                                                                                                                        | `src-tauri/src/events.rs`                   | No isolated test. `AppHandle::emit` needs a Tauri app. Clippy and the existing engine tests passed                                                                                                     |

IPC types were not changed. `docs/IPC_CONTRACT.md` was not changed.

## Security findings

| Check                        | Result                                                                                                                                                                                                                        |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Malformed magnet links       | PASS. Must be `magnet:?`, at most 8 KiB, and carry a v1 info hash                                                                                                                                                             |
| Invalid torrent files        | PASS. Bad bytes return `INVALID_TORRENT`                                                                                                                                                                                      |
| Duplicate adds               | PASS. `TORRENT_ALREADY_EXISTS`                                                                                                                                                                                                |
| Unknown torrent ids          | PASS. `TORRENT_NOT_FOUND` / malformed id rejected                                                                                                                                                                             |
| Invalid download directories | PASS. Must be an existing absolute directory, not the filesystem root, and writable                                                                                                                                           |
| Permission errors            | PASS. Unix read-only directory test                                                                                                                                                                                           |
| Path traversal               | PASS. `..`, absolute components, and paths outside the torrent folder are refused                                                                                                                                             |
| Unsafe torrent names         | PASS for multi-file subfolders (`torrent_subfolder`). Single-file names are not given a subfolder                                                                                                                             |
| Symlink escape on delete     | PASS. `deletion_is_refused_through_a_symlinked_directory`                                                                                                                                                                     |
| Accidental deletion          | PASS. `deleteFiles` defaults to false in serde, the store, and the dialog. The local download file is still on disk after removal                                                                                             |
| Tauri permissions            | Unchanged. `capabilities/default.json` is only `core:default`. No shell, fs, HTTP, or dialog capability. The dialog plugin is initialised from Rust. Whether a picker opens was NOT TESTED                                    |
| Sensitive logs               | Our `tracing` calls log the info hash, not the magnet URI or the download path. librqbit itself logged the app-data paths `.../com.torrent.man/dht.json` and `.../session` at info during startup. Those are not user content |
| Dependency vulnerabilities   | `yarn audit --level moderate`: 0 findings. Rust advisory database NOT TESTED                                                                                                                                                  |
| `overwrite`                  | Stays false, so an existing unrelated file is not replaced                                                                                                                                                                    |
| librqbit features            | `default-features = false`, feature `rust-tls` only                                                                                                                                                                           |

Destructive tests in the suite use `tempfile` directories. This QA did not delete anything under the user home directory except stopping the dev process. The launch did let librqbit write its session and DHT files under `~/Library/Application Support/com.torrent.man/`, which earlier Phase 2 runs already created.

## Performance observations

Measured on the debug `yarn tauri dev` process, not a release build and not a repeated benchmark:

- Just after ready, `ps` reported **14.0% CPU** and **RSS 121392 KB**.
- About three seconds later, the same process reported **0.0% CPU** and **RSS 122992 KB**.

From the code, not from a profiler:

- One statistics task, one-second interval, missed ticks skipped. No second Tokio worker was started.
- The frontend does not poll. It applies `torrents:update`.
- Each tick walks the torrent list twice (`snapshot` and `global_statistics`).
- The event payload is compared with `PartialEq`, including `progressPercent` as `f64`. During an active download that can emit every second, which is the intended rate. Identical idle snapshots are not sent.
- There is no unbounded event queue in our code. The watch channel holds the latest stop flag only.
- The initial load no longer races the listener, so it does not add a retry loop.

No UI-thread freeze was observed during idle startup. A freeze during add or delete was not measured.

## Public network test results

**SKIPPED** for content. No Linux distribution torrent or other public payload was added.

During the second dev launch, librqbit's DHT bootstrap logged contact with public bootstrap nodes (`dht.libtorrent.org` finished with 96 successes and 38 timeouts; `dht.transmissionbt.com` finished with 12 successes). The process stayed up. That is not a download test and is not counted as one.

## Manual test results

| Action                                                | Result                                                                                              |
| ----------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Dev launch, engine ready, health IPC                  | PASS                                                                                                |
| Idle CPU sample                                       | Recorded above. Not a benchmark                                                                     |
| Cmd+Q                                                 | NOT TESTED. `osascript` could not send keystrokes (error 1002)                                      |
| SIGTERM                                               | Process exited 143. The log did not contain `torrent engine stopped` or `statistics worker stopped` |
| Native "Change…" folder picker                        | NOT TESTED                                                                                          |
| Native `.torrent` file picker                         | NOT TESTED                                                                                          |
| Add a legal public magnet or `.torrent` in the window | SKIPPED                                                                                             |
| Pause / resume / search / remove in the real window   | NOT TESTED. Covered by Vitest with a mocked backend and by Rust tests on a local fixture            |

## Known limitations

These were already documented and were not treated as new defects:

- Re-adding a removed torrent whose files are still on disk goes to `error`, because `overwrite` is false.
- Restored torrents re-check files. Fast resume is off.
- Pending magnets are dropped on shutdown and never time out. The pending cap is 16.
- `addedAtUnixMs` is null after restore. `uploadedBytes` resets on pause and restart.
- Listening port is random. UPnP is not requested.
- v2-only magnets are rejected.
- `Session::stop` has a fixed wait of about one second.
- The window title and bundle id say "Torrent Man". The UI says "TorrentFlow".
- Drag-and-drop of a `.torrent` onto the window is not implemented.
- `core:default` still expands to a broad set of Tauri core helpers. No extra capability was added in Phase 2.

## Deferred features

Not in Phase 2, and not added here: file selection inside a torrent, speed limits, queueing, SQLite, fast resume, UPnP, v2 magnets, drag-and-drop, and a "use existing files" option for re-adds.

## Remaining blockers

None that fail Phase 2. The warnings are untested GUI paths and the known limitations above.

## Phase 3 readiness

**Ready to plan, not started.** Phase 3 can polish the downloads UI on top of this engine and store. Before calling the desktop flow fully proven, someone should run `yarn tauri dev` and, with a legal torrent, open both native pickers, add a magnet, pause, resume, and quit with Cmd+Q. That pass was not possible from this session.

Suggested first manual check, unchanged from the frontend notes: an official Linux distribution image, by magnet and by file, into a directory the tester chooses. Do not use `deleteFiles: true` except on that test directory.
