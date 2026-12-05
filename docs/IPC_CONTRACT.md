# IPC contract

The complete list of commands the frontend can call. Three places must always agree:

1. the Rust command and its types in `src-tauri/src/commands/`
2. the TypeScript mirror in `src/services/ipc.ts`
3. this document

## Conventions

- Command names are `snake_case` (Rust function names). TypeScript wrappers are `camelCase`
  on the `ipc` object.
- JSON field names are `camelCase`.
- Every command resolves with its result or rejects with an error object.
- Frontend code calls `ipc.someCommand()`; it never calls `invoke` directly.

## Error format

Every rejected command returns:

```json
{ "code": "IO", "message": "I/O error: disk full" }
```

`ipc.ts` turns this into an `IpcError` (`error.code`, `error.message`).

| Code                     | Meaning                                                                        | Typical UI reaction                    |
| ------------------------ | ------------------------------------------------------------------------------ | -------------------------------------- |
| `IO`                     | A file or OS operation failed                                                  | Show the message                       |
| `INTERNAL`               | Unexpected backend failure                                                     | Show the message                       |
| `ENGINE_NOT_READY`       | The torrent engine is still starting, failed to start, or has stopped          | Show engine status; retry when `ready` |
| `ENGINE`                 | librqbit reported a failure                                                    | Show the message                       |
| `INVALID_INPUT`          | An argument is malformed (for example an id that is not 40 hex characters)     | Programming error; log it              |
| `INVALID_MAGNET`         | The magnet link was rejected                                                   | Inline error on the magnet field       |
| `INVALID_TORRENT`        | The `.torrent` file is not a valid or safe torrent                             | Show the message                       |
| `TORRENT_ALREADY_EXISTS` | That torrent is already in the list. The message contains its id               | Select the existing torrent            |
| `TORRENT_NOT_FOUND`      | No torrent has that id                                                         | Refresh the list                       |
| `INVALID_STATE`          | The action does not apply now (pause a paused torrent, pause a pending magnet) | Refresh the list                       |
| `INVALID_PATH`           | A folder or file path failed validation, including a refused file deletion     | Show the message                       |
| `LIMIT_EXCEEDED`         | A safety limit was hit (16 magnets waiting for metadata)                       | Show the message                       |
| `UNKNOWN`                | The rejection was not in the format above (produced by `ipc.ts` only)          | Show the message                       |

Codes are stable. Messages are for display and logs and may change.

## Commands

### `health_check`

Confirms the backend is running and reports what it runs on.

- **TypeScript:** `ipc.healthCheck(): Promise<HealthInfo>`
- **Arguments:** none
- **Result:**

  | Field        | Type   | Example     | Notes                         |
  | ------------ | ------ | ----------- | ----------------------------- |
  | `appVersion` | string | `"0.1.0"`   | Version from `Cargo.toml`     |
  | `os`         | string | `"macos"`   | Rust `std::env::consts::OS`   |
  | `arch`       | string | `"aarch64"` | Rust `std::env::consts::ARCH` |

- **Errors:** none expected.

## Data conventions for torrent commands

- Sizes are **bytes**. Speeds are **bytes per second**. Durations are **seconds**.
  Timestamps are **milliseconds since the Unix epoch**. Progress is a **percentage, 0–100**.
- Every field name carries its unit: `totalBytes`, `downloadSpeedBytesPerSec`,
  `etaSeconds`, `addedAtUnixMs`, `progressPercent`.
- `null` means **unknown or not available**. It never means zero. In particular
  `etaSeconds: null` is "unknown" and `etaSeconds: 0` is "finished".
- A torrent `id` is its BitTorrent v1 info hash: 40 lowercase hex characters. It is stable
  across restarts. `infoHash` currently holds the same value.
- Numbers are JSON numbers. Byte counts stay exact up to 2^53 (about 9 petabytes).

### Types

`TorrentStatus` is one of:

| Value              | Meaning                                     |
| ------------------ | ------------------------------------------- |
| `fetchingMetadata` | Magnet added; metadata not received yet     |
| `checkingFiles`    | Files are being created or verified on disk |
| `downloading`      | Connected and not finished                  |
| `paused`           | Stopped by the user before finishing        |
| `completed`        | Finished and stopped                        |
| `seeding`          | Finished and still uploading                |
| `error`            | Failed; see `error.message`                 |

`TorrentSummary`:

| Field               | Type                  | Notes                                                              |
| ------------------- | --------------------- | ------------------------------------------------------------------ |
| `id`                | string                | Info hash, 40 hex characters                                       |
| `infoHash`          | string                | Same as `id`                                                       |
| `name`              | string \| null        | `null` for a magnet with no display name until metadata arrives    |
| `status`            | `TorrentStatus`       |                                                                    |
| `totalBytes`        | number \| null        | `null` until metadata is known                                     |
| `stats`             | `TorrentStatistics`   |                                                                    |
| `downloadDirectory` | string \| null        | Folder the files are written under. `null` until metadata is known |
| `addedAtUnixMs`     | number \| null        | `null` for torrents restored from a previous run                   |
| `error`             | `{ message }` \| null | Set when `status` is `error`                                       |

`TorrentStatistics`:

| Field                      | Type           | Notes                                                         |
| -------------------------- | -------------- | ------------------------------------------------------------- |
| `downloadedBytes`          | number         | Verified bytes. While `checkingFiles`: bytes checked so far   |
| `uploadedBytes`            | number         | Since the torrent last went live. Resets on pause and restart |
| `progressPercent`          | number \| null | 0–100. `null` when the total size is unknown                  |
| `downloadSpeedBytesPerSec` | number         | 0 when not `downloading`                                      |
| `uploadSpeedBytesPerSec`   | number         | 0 when not live                                               |
| `connectedPeers`           | number         | 0 when not live                                               |
| `etaSeconds`               | number \| null | `null` = unknown, `0` = finished                              |

`TorrentDetails`: `{ summary: TorrentSummary, files: TorrentFile[], peers: PeerStatistics | null }`

- `TorrentFile`: `{ path: string, sizeBytes: number, downloadedBytes: number | null }`.
  `path` is relative to `summary.downloadDirectory`. `files` is empty until metadata is known.
- `PeerStatistics`: `{ connected, connecting, queued, seen, dead }` (all numbers). `null`
  unless the torrent is `downloading` or `seeding`.

`TorrentEngineStatus`:

| Field                | Type           | Notes                                          |
| -------------------- | -------------- | ---------------------------------------------- |
| `state`              | string         | `initialising`, `ready`, `failed` or `stopped` |
| `error`              | string \| null | Set when `state` is `failed`                   |
| `dhtEnabled`         | boolean        |                                                |
| `listenPort`         | number \| null | TCP port for incoming peer connections         |
| `persistenceEnabled` | boolean        | Torrents are restored after a restart          |
| `torrentCount`       | number         | Includes magnets still fetching metadata       |

`GlobalStatistics`:

| Field                      | Type   | Notes                               |
| -------------------------- | ------ | ----------------------------------- |
| `downloadSpeedBytesPerSec` | number | All torrents combined               |
| `uploadSpeedBytesPerSec`   | number | All torrents combined               |
| `sessionDownloadedBytes`   | number | Since the app started               |
| `sessionUploadedBytes`     | number | Since the app started               |
| `connectedPeers`           | number |                                     |
| `torrentCount`             | number |                                     |
| `activeTorrentCount`       | number | Torrents `downloading` or `seeding` |

### `get_engine_status`

- **TypeScript:** `ipc.getEngineStatus(): Promise<TorrentEngineStatus>`
- **Arguments:** none
- **Errors:** none. This is the one torrent command that works before the engine is ready.
- **Example result:**

  ```json
  {
    "state": "ready",
    "error": null,
    "dhtEnabled": true,
    "listenPort": 54176,
    "persistenceEnabled": true,
    "torrentCount": 2
  }
  ```

### `add_magnet`

Validates the link and returns **immediately**; metadata is fetched in the background.

- **TypeScript:** `ipc.addMagnet(request: TorrentAddRequest): Promise<TorrentSummary>`
- **Arguments:** `{ "request": { "magnet": string, "paused"?: boolean } }`
  - `magnet` must start with `magnet:?`, be at most 8 KiB, and contain a v1 info hash.
  - `paused` (default `false`) adds the torrent without starting it.
  - Unknown fields in `request` are rejected.
- **Result:** a `TorrentSummary` with `status: "fetchingMetadata"`. Follow progress through
  the `torrents:update` event. If fetching fails, the torrent stays listed with
  `status: "error"` until removed.
- **Errors:** `INVALID_MAGNET`, `TORRENT_ALREADY_EXISTS`, `LIMIT_EXCEEDED`, `ENGINE_NOT_READY`.
- **Example:**

  ```json
  {
    "request": {
      "magnet": "magnet:?xt=urn:btih:dd8255ecdc7ca55fb0bbf81323d87062db1f6d1c&dn=Example"
    }
  }
  ```

  ```json
  {
    "id": "dd8255ecdc7ca55fb0bbf81323d87062db1f6d1c",
    "infoHash": "dd8255ecdc7ca55fb0bbf81323d87062db1f6d1c",
    "name": "Example",
    "status": "fetchingMetadata",
    "totalBytes": null,
    "stats": {
      "downloadedBytes": 0,
      "uploadedBytes": 0,
      "progressPercent": null,
      "downloadSpeedBytesPerSec": 0,
      "uploadSpeedBytesPerSec": 0,
      "connectedPeers": 0,
      "etaSeconds": null
    },
    "downloadDirectory": null,
    "addedAtUnixMs": 1796461752000,
    "error": null
  }
  ```

### `add_torrent_file`

Opens the **native file picker** (filtered to `.torrent`) and adds the chosen file. The
frontend does not, and cannot, pass a path.

- **TypeScript:** `ipc.addTorrentFile(options?: { paused?: boolean }): Promise<TorrentSummary | null>`
- **Arguments:** `{ "paused"?: boolean }`
- **Result:** the new `TorrentSummary`, or `null` if the user cancelled the picker.
- **Errors:** `INVALID_TORRENT` (not a torrent, unsafe paths, larger than 32 MiB),
  `TORRENT_ALREADY_EXISTS`, `IO`, `ENGINE`, `ENGINE_NOT_READY`.

### `list_torrents`

- **TypeScript:** `ipc.listTorrents(): Promise<TorrentSummary[]>`
- **Arguments:** none
- **Result:** all torrents in the order they were added, then magnets still fetching metadata.
- **Errors:** `ENGINE_NOT_READY`.

### `get_torrent_details`

- **TypeScript:** `ipc.getTorrentDetails(id: string): Promise<TorrentDetails>`
- **Arguments:** `{ "id": string }`
- **Errors:** `INVALID_INPUT`, `TORRENT_NOT_FOUND`, `ENGINE_NOT_READY`.
- **Example result (downloading):**

  ```json
  {
    "summary": {
      "id": "dd8255ecdc7ca55fb0bbf81323d87062db1f6d1c",
      "infoHash": "dd8255ecdc7ca55fb0bbf81323d87062db1f6d1c",
      "name": "example.iso",
      "status": "downloading",
      "totalBytes": 1048576000,
      "stats": {
        "downloadedBytes": 262144000,
        "uploadedBytes": 1048576,
        "progressPercent": 25.0,
        "downloadSpeedBytesPerSec": 2097152,
        "uploadSpeedBytesPerSec": 65536,
        "connectedPeers": 12,
        "etaSeconds": 375
      },
      "downloadDirectory": "/Users/me/Downloads",
      "addedAtUnixMs": 1796461752000,
      "error": null
    },
    "files": [{ "path": "example.iso", "sizeBytes": 1048576000, "downloadedBytes": 262144000 }],
    "peers": { "connected": 12, "connecting": 3, "queued": 40, "seen": 120, "dead": 8 }
  }
  ```

### `pause_torrent` / `resume_torrent`

- **TypeScript:** `ipc.pauseTorrent(id)`, `ipc.resumeTorrent(id)` → `Promise<TorrentSummary>`
- **Arguments:** `{ "id": string }`
- **Result:** the torrent's summary after the change. Pausing a finished torrent gives
  `completed`; resuming it gives `seeding`.
- **Errors:** `INVALID_STATE` (already paused, already running, in error, or still
  `fetchingMetadata`), `INVALID_INPUT`, `TORRENT_NOT_FOUND`, `ENGINE_NOT_READY`.

### `remove_torrent`

Removes a torrent from the list. **Downloaded files are kept unless `deleteFiles` is `true`.**

- **TypeScript:** `ipc.removeTorrent(request: TorrentRemoveRequest): Promise<null>`
- **Arguments:** `{ "request": { "id": string, "deleteFiles"?: boolean } }`. Unknown fields
  are rejected.
- **Result:** `null`.
- **Behaviour with `deleteFiles: true`:** only the files listed in the torrent are deleted.
  Before anything is deleted the backend checks every path; if a check fails the command
  rejects with `INVALID_PATH` and **nothing is removed**, not even the list entry.
- **Errors:** `INVALID_INPUT`, `TORRENT_NOT_FOUND`, `INVALID_PATH`, `ENGINE`, `ENGINE_NOT_READY`.
- **Example:**

  ```json
  { "request": { "id": "dd8255ecdc7ca55fb0bbf81323d87062db1f6d1c", "deleteFiles": false } }
  ```

### `get_global_statistics`

- **TypeScript:** `ipc.getGlobalStatistics(): Promise<GlobalStatistics>`
- **Arguments:** none
- **Errors:** `ENGINE_NOT_READY`.
- **Example result:**

  ```json
  {
    "downloadSpeedBytesPerSec": 2097152,
    "uploadSpeedBytesPerSec": 65536,
    "sessionDownloadedBytes": 262144000,
    "sessionUploadedBytes": 1048576,
    "connectedPeers": 12,
    "torrentCount": 2,
    "activeTorrentCount": 1
  }
  ```

### `get_download_directory`

- **TypeScript:** `ipc.getDownloadDirectory(): Promise<string>`
- **Arguments:** none
- **Result:** absolute path where **new** torrents are saved. Defaults to the user's
  Downloads folder. Works before the engine is ready.
- **Errors:** none.

### `set_download_directory`

Opens the **native folder picker** and saves the choice. The frontend does not pass a path.

- **TypeScript:** `ipc.setDownloadDirectory(): Promise<string | null>`
- **Arguments:** none
- **Result:** the new absolute path, or `null` if the user cancelled.
- **Behaviour:** applies to torrents added afterwards; existing torrents stay where they
  are. The choice is remembered across restarts.
- **Errors:** `INVALID_PATH` (not writable, not a directory, filesystem root), `IO`.

## Events

### `torrents:update`

Live state for the whole UI in one payload.

- **TypeScript:** `ipc.onTorrentsUpdate(handler): Promise<UnlistenFn>`; the handler
  receives a `TorrentsUpdate`. Call the returned function to stop listening.
- **Payload (`TorrentsUpdate`):**

  ```json
  {
    "engine": {
      "state": "ready",
      "error": null,
      "dhtEnabled": true,
      "listenPort": 54176,
      "persistenceEnabled": true,
      "torrentCount": 1
    },
    "torrents": [/* TorrentSummary, same order as list_torrents */],
    "global": {/* GlobalStatistics, or null until the engine is ready */}
  }
  ```

- **Timing:** checked once per second; emitted **only when the payload differs from the
  previous one**. An idle app emits nothing, so do not treat silence as a failure.
- **Always the full list**, never a diff: replace your state with the payload.
- Call `list_torrents` (or wait for the first event) for the initial state; an event sent
  before the listener was registered is not replayed.

## Adding a command

1. Write the function in `src-tauri/src/commands/<feature>.rs`, returning `AppResult<T>`.
2. Register it in `generate_handler!` in `src-tauri/src/lib.rs`.
3. Add it to the `Commands` interface and the `ipc` object in `src/services/ipc.ts`.
4. Document it here.
5. Add a Rust unit test and a Vitest test.
