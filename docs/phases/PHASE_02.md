# Phase 2 — Core torrent engine

**Goal:** a working torrent engine in Rust, reachable through typed Tauri commands and one
live-update event. No UI work.

## Delivered

- `TorrentEngine` (`src-tauri/src/torrent/engine.rs`): one librqbit session per app, started
  in the background, stored as Tauri managed state, stopped cleanly on exit.
- Add by magnet link (returns at once, metadata fetched in a background task) and by
  `.torrent` file (native picker).
- List, details (files and peer counts), pause, resume, remove.
- Removal keeps files by default; deleting files is opt-in and guarded.
- Configurable download folder (native picker), remembered across restarts.
- Per-torrent and global statistics, mapped from librqbit with explicit units.
- `torrents:update` event: about once a second, only when something changed.
- Session persistence through librqbit's JSON store; torrents are restored after a restart.
- 11 new commands, typed wrappers in `src/services/ipc.ts`, full contract in
  `docs/IPC_CONTRACT.md`.
- 28 new Rust tests, including a real download from a local peer.

## Commands added

`get_engine_status`, `add_magnet`, `add_torrent_file`, `list_torrents`,
`get_torrent_details`, `pause_torrent`, `resume_torrent`, `remove_torrent`,
`get_global_statistics`, `get_download_directory`, `set_download_directory`.

## Dependencies changed

| Change                                                        | Why                                                                                   |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Added `tauri-plugin-dialog` 2.9 (Rust only)                   | Native file and folder pickers opened from Rust, so the webview never supplies a path |
| Tokio features: `rt-multi-thread`, `sync`, `time`, `fs` added | librqbit needs the multi-threaded runtime; channels, the 1 s ticker, async file reads |

No npm dependency was added. `@tauri-apps/plugin-dialog` is **not** installed on purpose.

## Tests

`cargo test`: 33 tests (5 from Phase 1, 28 new). All run offline against temporary folders.

| Area                    | What is proven                                                                                                                    |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Magnet validation       | Valid links accepted; empty, oversized, non-magnet, `http(s)`, missing or malformed hashes rejected                               |
| Canonical ids           | Upper-case hex, base32 and reordered parameters give the same id                                                                  |
| State mapping           | Every librqbit state maps to the documented status                                                                                |
| Statistics conversion   | MiB/s to bytes/s, peer count, derived ETA, unknown ETA is `null`, unknown total gives `null` progress                             |
| Duplicate detection     | Same torrent by file and by magnet is refused; duplicate pending magnet is refused                                                |
| Invalid torrent input   | Empty, non-bencode, incomplete, `..` in a file path, `..` as the name, a directory instead of a file                              |
| Missing / malformed ids | `TORRENT_NOT_FOUND` and `INVALID_INPUT` for details, pause, resume, remove                                                        |
| Download folder         | Relative, missing, file, root and read-only folders rejected; change is saved and reloaded                                        |
| Error serialisation     | New error codes serialise as `{ code, message }`                                                                                  |
| Safe removal            | Default removal keeps the file; `deleteFiles` removes only the torrent's file, not a neighbour; symlinked directories are refused |
| Local integration       | A 300 KiB self-made torrent is downloaded from a local librqbit seeder and compared byte for byte; then paused, resumed, removed  |
| Persistence             | A torrent added in one engine instance is listed by a new instance on the same data folder                                        |
| Lifecycle               | Not-ready errors, double start, double shutdown, pending-magnet limit                                                             |

Not tested: a download from the public internet (DHT, trackers), and the native pickers
(they need a person to click).

## Not done on purpose

- No UI changes. No streaming, RSS, VPN binding, scheduling.
- No per-torrent file selection, speed limits or queueing.
- No SQLite. Restart recovery beyond librqbit's own (pending magnets, "added at" times,
  lifetime upload totals, fast resume) is left for the persistence/settings phase.

## Frontend integration instructions (for Antigravity, Phase 3)

Everything you need is exported from `src/services/ipc.ts`. Do **not** call `invoke` or
`listen` anywhere else, and do not install `@tauri-apps/plugin-dialog`.

1. **Create `src/stores/torrentStore.ts`** (Zustand) holding
   `engine: TorrentEngineStatus | null`, `torrents: TorrentSummary[]`,
   `global: GlobalStatistics | null`.
2. **Subscribe once at app start** (in `App.tsx`, inside a `useEffect`):

   ```ts
   useEffect(() => {
     let stop: (() => void) | undefined;
     let cancelled = false;
     void ipc
       .onTorrentsUpdate((update) => useTorrentStore.getState().apply(update))
       .then((unlisten) => {
         if (cancelled) unlisten();
         else stop = unlisten;
       });
     void useTorrentStore.getState().loadInitial();
     return () => {
       cancelled = true;
       stop?.();
     };
   }, []);
   ```

   `apply(update)` replaces `engine`, `torrents` and `global` with the payload. It is always
   the full list, never a diff.

3. **`loadInitial()`**: call `ipc.getEngineStatus()`. If `state` is `ready`, call
   `ipc.listTorrents()` and `ipc.getGlobalStatistics()`. If it is `initialising`, do nothing:
   the first `torrents:update` arrives within about a second of the engine becoming ready.
   If `failed`, show `engine.error`.
4. **Do not poll.** Updates arrive only when something changed; silence means "no change".
5. **Add magnet:** `await ipc.addMagnet({ magnet })`. Map errors by `error.code`:
   `INVALID_MAGNET` → inline field error; `TORRENT_ALREADY_EXISTS` → select the existing
   row (`error.message` contains the id); `LIMIT_EXCEEDED` and others → show `error.message`.
6. **Add file:** `const added = await ipc.addTorrentFile()`. `null` means the user cancelled;
   do nothing. The native picker is opened by the backend.
7. **Row actions:** `ipc.pauseTorrent(id)`, `ipc.resumeTorrent(id)`. Enable Pause for
   `downloading`, `seeding`, `checkingFiles`; Resume for `paused`, `completed`. Neither for
   `fetchingMetadata` or `error`. On `INVALID_STATE`, ignore: the next update corrects the row.
8. **Remove:** `ipc.removeTorrent({ id })` keeps files. Only send `deleteFiles: true` after
   an explicit confirmation dialog that names the torrent and says the files will be deleted
   permanently. Make "keep files" the default button.
9. **Download folder:** show `await ipc.getDownloadDirectory()` in Settings; the "Change…"
   button calls `ipc.setDownloadDirectory()` and uses the returned path (`null` = cancelled).
   Say that it applies to new torrents only.
10. **Rendering rules:**
    - `null` is "unknown": render `—`, never `0`. `etaSeconds: null` → `—`;
      `etaSeconds: 0` → "Done".
    - `progressPercent: null` → indeterminate progress bar.
    - `name: null` → show the first 8 characters of `id`.
    - While `checkingFiles`, the progress bar shows the check, not the download; label it.
    - Sizes and speeds are bytes and bytes/s; format in the UI (binary units: KiB, MiB, GiB).
    - `addedAtUnixMs: null` (restored torrents) → `—`. The list order is already "oldest first".
11. **Status bar:** use `global.downloadSpeedBytesPerSec` / `uploadSpeedBytesPerSec` and
    `engine.state`.
12. **Sidebar filters** map to `status`: Downloading = `downloading`, `fetchingMetadata`,
    `checkingFiles`; Seeding = `seeding`; Completed = `completed`, `seeding`;
    Paused = `paused`; Errors = `error`.
13. **Tests:** mock `@/services/ipc` in store and component tests. `ipc.test.ts` shows how
    to mock `@tauri-apps/api/core` and `@tauri-apps/api/event`.
14. **Naming:** the UI currently says "TorrentFlow" while the app, window and bundle are
    "Torrent Man". Ask the owner which name wins before adding more UI text.
