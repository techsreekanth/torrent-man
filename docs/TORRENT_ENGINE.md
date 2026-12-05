# Torrent engine

How the Rust torrent engine works, what librqbit 9.1.0 really provides, and where the
limits are. Code: `src-tauri/src/torrent/`. Commands and JSON shapes:
[IPC_CONTRACT.md](IPC_CONTRACT.md).

## Shape

```
commands/torrents.rs ──▶ TorrentEngine (torrent/engine.rs) ──▶ librqbit::Session
events.rs ── every 1 s ─▶ engine.snapshot() ──▶ "torrents:update" event
```

| File                    | Role                                                              |
| ----------------------- | ----------------------------------------------------------------- |
| `torrent/engine.rs`     | `TorrentEngine`: session lifecycle and every operation            |
| `torrent/models.rs`     | JSON shapes (DTOs) and the conversions from librqbit's statistics |
| `torrent/validation.rs` | Checks on untrusted input: magnets, ids, folders, deletions       |
| `commands/torrents.rs`  | Thin Tauri commands; native file and folder pickers               |
| `events.rs`             | The one statistics worker that emits `torrents:update`            |

`TorrentEngine` is a cheap, cloneable handle (`Arc` inside). One instance is created in
`lib.rs`, stored as Tauri managed state, and owns exactly one `librqbit::Session`.

## Lifecycle

| State          | Meaning                                                        |
| -------------- | -------------------------------------------------------------- |
| `initialising` | `TorrentEngine::new` has run; `start()` is still working       |
| `ready`        | The session exists; all commands work                          |
| `failed`       | The session could not start; `error` says why. Restart the app |
| `stopped`      | `shutdown()` ran (app exit)                                    |

- `start()` runs in a background task from app setup, so the window opens immediately.
  Until it finishes, engine commands reject with `ENGINE_NOT_READY`.
- `shutdown()` runs on Tauri's `RunEvent::Exit`. It stops the statistics worker, aborts
  magnet tasks, and calls `Session::stop()`. librqbit's `stop()` includes a fixed
  one-second wait, so quitting takes about a second.

## What librqbit 9.1.0 supports (verified in its source)

| Feature              | Supported | How we use it / notes                                                                       |
| -------------------- | --------- | ------------------------------------------------------------------------------------------- |
| Magnet links         | Yes       | `Session::add_torrent(AddTorrent::Url)`. BitTorrent v1 info hashes only                     |
| `.torrent` files     | Yes       | `AddTorrent::TorrentFileBytes`                                                              |
| Session management   | Yes       | `Session::new_with_opts`, `Session::stop`                                                   |
| Pause / resume       | Yes       | `Session::pause`, `Session::unpause`                                                        |
| Removal              | Yes       | `Session::delete(id, delete_files)`                                                         |
| Download statistics  | Yes       | `ManagedTorrent::stats()`: progress bytes, total, speed                                     |
| Upload statistics    | Partly    | Speed and bytes uploaded, but only while live and only since the torrent last went live     |
| Peer statistics      | Yes       | Aggregate counts per torrent and per session. Per-peer detail exists but is not exposed yet |
| Metadata retrieval   | Yes       | From peers (DHT / trackers) for magnets. **`add_torrent` does not return until it arrives** |
| DHT                  | Yes       | On by default; routing table saved to the app data folder                                   |
| Session persistence  | Yes       | JSON store: torrent list, `.torrent` bytes, output folder, paused flag                      |
| Fast resume          | Yes       | Available (`fastresume`), **not enabled** — see Persistence                                 |
| "Added at" timestamp | No        | Not stored by librqbit. We keep it in memory for the current run only                       |
| ETA                  | Private   | librqbit computes one but the value is not publicly readable. We derive our own             |
| HTTP API / web UI    | Yes       | **Deliberately not compiled in** (`default-features = false`)                               |

## Adding a torrent: two steps

librqbit fixes one default download folder when the session starts. To let the user change
the folder without restarting, every torrent is added in two steps:

1. **Resolve** — `add_torrent` with `list_only: true`. librqbit parses and validates the
   torrent (for a magnet, it first fetches the metadata from peers) and returns it without
   starting anything.
2. **Start** — we pick the folder (`download dir`, plus a sub-folder named after the
   torrent if it has more than one file) and call `add_torrent` again with the torrent
   bytes and that explicit `output_folder`.

Because step 1 can take a long time for a magnet, `add_magnet` returns immediately. The
magnet is recorded in the engine's own "pending" map and a Tokio task does the two steps.
While pending it is listed with status `fetchingMetadata`. If the task fails, the entry
stays with status `error` until the user removes it.

## Torrent status mapping

| Our status         | librqbit state              | Condition                          |
| ------------------ | --------------------------- | ---------------------------------- |
| `fetchingMetadata` | (not in the session yet)    | Magnet in the engine's pending map |
| `checkingFiles`    | `Initializing`              | Creating / hashing files on disk   |
| `downloading`      | `Live`                      | Not finished                       |
| `seeding`          | `Live`                      | Finished                           |
| `paused`           | `Paused`                    | Not finished                       |
| `completed`        | `Paused`                    | Finished                           |
| `error`            | `Error`, or a failed magnet |                                    |

There is no torrent-level `initialising` status: librqbit's `Initializing` state _is_ the
file check, so the two cannot be told apart. (`initialising` exists for the engine itself.)

## Statistics

All values come from librqbit; nothing is invented.

| Field                      | Source                                                                              |
| -------------------------- | ----------------------------------------------------------------------------------- |
| `downloadedBytes`          | `TorrentStats.progress_bytes` (verified bytes; bytes checked while `checkingFiles`) |
| `uploadedBytes`            | `TorrentStats.uploaded_bytes` (since the torrent last went live)                    |
| `progressPercent`          | `progress_bytes / total_bytes × 100`; `null` if the total is 0                      |
| `download/uploadSpeed…`    | librqbit speed estimators (MiB/s) converted to bytes/s; 0 when not live             |
| `connectedPeers`           | `peer_stats.live`; 0 when not live                                                  |
| `etaSeconds`               | `0` if finished; `remaining ÷ download speed` if live and speed > 0; else `null`    |
| Global speeds and counters | `Session::stats_snapshot()`                                                         |

### Live updates

One Tokio task (`events.rs`) wakes once a second, builds a snapshot
(`engine status + all torrent summaries + global statistics`) and emits `torrents:update`
**only if it differs from the last one sent**. An idle or fully paused app emits nothing.
The task is spawned once in app setup and exits when the engine shuts down.

An event was chosen over frontend polling because one emission serves every listener, the
backend controls the rate, and nothing is sent when nothing changed. The polling commands
(`list_torrents`, `get_global_statistics`) remain for the initial load.

## Persistence

Everything lives in the app data folder (macOS:
`~/Library/Application Support/com.torrent.man/`):

| File / folder   | Written by  | Contents                                           |
| --------------- | ----------- | -------------------------------------------------- |
| `session/`      | librqbit    | `session.json` and one `.torrent` file per torrent |
| `dht.json`      | librqbit    | DHT routing table and port                         |
| `settings.json` | Torrent Man | `{ "downloadDirectory": "..." }`                   |

- **Restored on restart:** the torrent list, each torrent's folder and its paused flag. A
  test proves a torrent added in one engine instance is listed by the next.
- **Fast resume is off.** After a restart librqbit re-checks every torrent's files
  (status `checkingFiles`) before continuing. This is slower for large torrents but never
  trusts stale progress data. Turning on `fastresume` is a later tuning decision.
- **Not restored:** magnets still waiting for metadata (they live only in memory), the
  "added at" time, and lifetime upload totals. No SQLite was added; if these are wanted
  they need a small store of our own.

## Security measures

| Threat                            | Protection                                                                                                                   |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Malformed magnet                  | `validate_magnet`: non-empty, ≤ 8 KiB, must start with `magnet:?`, must parse, must carry a v1 info hash                     |
| Backend made to fetch a URL       | librqbit would download `http(s)` URLs passed to `add_torrent`; only `magnet:` links are let through                         |
| Invalid torrent file              | Size cap 32 MiB checked before reading; librqbit's bencode parser and `validate()`; rejected as `INVALID_TORRENT`            |
| Path traversal in metadata        | librqbit rejects `..` and separators in file paths; we also require the torrent name to be one plain folder name             |
| Webview choosing filesystem paths | It cannot: `.torrent` files and the download folder are chosen in a native picker opened from Rust                           |
| Unsafe download folder            | `validate_download_dir`: absolute, exists, is a directory, not the filesystem root, passes a real write test                 |
| Duplicate requests                | The info hash is the id. Check-and-insert happens under one lock; librqbit's own duplicate check is the second line          |
| Resource exhaustion               | Max 16 magnets waiting for metadata; magnet and file size caps; one statistics worker; ids must be exactly 40 hex characters |
| Deleting unrelated files          | Files are kept by default. With `deleteFiles`, `validate_deletion` must approve every path first (below)                     |
| Overwriting unrelated files       | `overwrite` stays off: librqbit refuses to write over a file that already exists                                             |
| Leaking secrets in logs           | Logs carry the info hash, never the magnet link or tracker URLs                                                              |

### Deleting files

`remove_torrent` keeps downloaded files unless `deleteFiles: true` is sent. librqbit then
deletes only the files listed in the torrent, and removes the torrent's folder only if it
is empty and is not the download folder itself. Before that, `validate_deletion` refuses
the whole operation if the torrent folder is not absolute or is the filesystem root, if
any file path is not a plain relative path, or if any file's real parent directory
(symlinks resolved) is outside the torrent folder.

## Known limitations

- A torrent whose target file already exists goes to `error` (because `overwrite` is off).
  That includes re-adding a torrent you removed while keeping its files. An explicit
  "use existing files" option is future work.
- `uploadedBytes` resets when a torrent is paused or the app restarts.
- Magnets waiting for metadata are lost on restart and never time out; the user removes them.
- BitTorrent v2-only magnets are rejected.
- No per-torrent file selection, speed limits, queueing, or per-peer lists yet.
- The listening port is random on each start and no UPnP mapping is requested, so incoming
  connections usually need manual port forwarding. Outgoing connections work regardless.
- Between `validate_deletion` and the actual deletion there is a short window in which the
  disk could change. Closing it needs deletion code of our own.
- macOS may show its "allow incoming connections" firewall prompt for unsigned builds.
