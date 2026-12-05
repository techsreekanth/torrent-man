# Rust notes for Phase 2

The Rust ideas the torrent engine relies on, each shown with code from this project.
Read alongside `src-tauri/src/torrent/engine.rs`.

## Ownership and borrowing

Every value in Rust has exactly one owner. When the owner goes out of scope the value is
freed. You can lend a value with `&` (a borrow) without giving it away.

```rust
pub async fn add_torrent_path(&self, path: &Path, paused: bool) -> AppResult<TorrentSummary>
```

`path: &Path` borrows the path: the caller still owns it afterwards. `paused: bool` is
copied because small simple types implement `Copy`.

Moving is the other half. In `add_magnet` the background task must keep working after the
function has returned, so it takes ownership of what it needs:

```rust
let task = tokio::spawn(async move { /* uses engine, task_session, link */ });
```

`move` transfers those variables into the task. The compiler then refused a later use of
`session` in the same function ("value borrowed here after move"), which is why the code
makes a second handle first: `let task_session = session.clone();`. That error is the
borrow checker preventing two owners of one value.

**Why it matters here:** it is what makes the engine safe to use from many commands at
once without a garbage collector and without data races.

## `Arc` and shared state

Many things need the same engine: every command, the statistics worker, each magnet task.
`Arc<T>` ("atomically reference counted") is a shared pointer. Cloning it copies the
pointer and bumps a counter; the data is freed when the last clone is dropped.

```rust
#[derive(Clone)]
pub struct TorrentEngine {
    inner: Arc<Inner>,
}
```

So `engine.clone()` is cheap and every clone is the same engine. librqbit does the same:
`Arc<Session>` and `Arc<ManagedTorrent>`.

**Decision:** one `TorrentEngine` holding one `Session`, shared by `Arc`, instead of a
global variable. It can be created freely in tests (each test builds its own engine in a
temp folder) and passed to Tauri as managed state.

## `Mutex` and `RwLock`

`Arc` gives shared _read_ access. To change shared data you wrap it in a lock:

- `Mutex<T>` — one user at a time. Used for the `pending` magnets map.
- `RwLock<T>` — many readers or one writer. Used for the lifecycle and the download folder,
  which are read constantly and written rarely.

```rust
let mut pending = lock(&self.inner.pending);
if pending.contains_key(&hash) || session.get(by_hash(hash)).is_some() {
    return Err(AppError::AlreadyExists(hash.as_string()));
}
pending.insert(hash, PendingMagnet { /* ... */ });
```

The check and the insert happen under one lock, so two identical requests arriving
together cannot both pass. The lock is released when `pending` goes out of scope.

**The rule we follow: never hold a lock across `.await`.** An `.await` can pause a task for
a long time; a lock held meanwhile would stall everyone else. Look at `shutdown`:

```rust
let previous = std::mem::replace(&mut *write(&self.inner.lifecycle), Lifecycle::Stopped);
if let Lifecycle::Ready(session) = previous {
    session.stop().await;
}
```

The write guard exists only inside the first statement. By the time `.await` runs it is
gone. This is also why we can use the simple `std::sync` locks instead of async ones.

(`lock()`, `read()` and `write()` are three tiny helpers that handle "poisoning": Rust
marks a lock poisoned if a thread panicked while holding it. Our data stays valid, so we
carry on.)

## `async` and `await`

An `async fn` does not run when called. It returns a _future_: a paused computation.
`.await` runs it and, whenever it has to wait (network, disk, timer), hands the thread
back so other work can proceed.

```rust
let resolved = engine.resolve(&task_session, AddTorrent::from_url(link), AppError::Engine).await?;
engine.start_resolved(&task_session, resolved, paused, added_at, Vec::new()).await
```

Fetching magnet metadata can take minutes. With `await` no thread sits blocked for that
time, and the window stays responsive. Every Tauri command in `commands/torrents.rs` is an
`async fn` for the same reason: Tauri runs them on its Tokio runtime, never on the UI thread.

## Tokio tasks

Tokio is the runtime that drives futures. `tokio::spawn` starts a future as an independent
task, like a very cheap thread.

We spawn three kinds:

1. **Engine start** (`lib.rs`) — so the window opens before the session is ready.
2. **One task per magnet** (`add_magnet`) — returns an `AbortHandle`, kept so that removing
   the magnet or shutting down can cancel it.
3. **The statistics worker** (`events.rs`) — loops with `tokio::select!`, which waits for
   whichever comes first:

```rust
tokio::select! {
    _ = engine.stopped() => break,
    _ = ticker.tick() => {}
}
```

`engine.stopped()` is backed by a `watch` channel that `shutdown` flips to `true`, so the
worker ends itself. Nothing is left running after exit.

For slow _synchronous_ work (filesystem checks before a deletion) we use
`tokio::task::spawn_blocking`, which runs it on a thread pool meant for blocking code.

## `Result` and `Option`

Rust has no `null` and no exceptions.

- `Option<T>` is `Some(value)` or `None`. `TorrentSummary.total_bytes: Option<u64>` is
  `None` until a magnet's metadata arrives. Serde writes `None` as JSON `null`.
- `Result<T, E>` is `Ok(value)` or `Err(error)`. Every engine operation returns
  `AppResult<T>`, which is `Result<T, AppError>`.

This is how "unknown ETA" stays different from "zero seconds":

```rust
eta_seconds: if stats.finished {
    Some(0)
} else if live.is_some() && download_speed > 0 {
    Some(remaining.div_ceil(download_speed))
} else {
    None
},
```

The compiler forces every caller to handle the `None` and `Err` cases; they cannot be
forgotten.

## Error propagation

The `?` operator means "if this is an error, return it from my function now; otherwise
give me the value".

```rust
let hash = parse_torrent_id(&request.id)?;
let session = self.session()?;
```

Errors from other libraries are converted at the boundary. librqbit returns `anyhow`
errors; we turn them into our own type with `map_err`:

```rust
session.pause(&handle).await.map_err(|e| AppError::InvalidState(format!("{e:#}")))?;
```

`#[from]` on `AppError::Io` generates the conversion from `std::io::Error`, so `?` alone is
enough after `tokio::fs::read(path).await`.

**Decision:** one error enum (`AppError`) with a stable `code()` per variant. The frontend
branches on the code (`TORRENT_ALREADY_EXISTS`), never on message text, so messages can be
reworded freely.

## Serde serialisation

`#[derive(Serialize)]` generates the code that turns a struct into JSON;
`#[derive(Deserialize)]` does the reverse.

```rust
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct TorrentRemoveRequest {
    pub id: String,
    #[serde(default)]
    pub delete_files: bool,
}
```

- `rename_all = "camelCase"`: Rust's `delete_files` is `deleteFiles` in JSON.
- `#[serde(default)]`: if the field is missing, use the type's default, `false`. So
  forgetting the flag can never delete files.
- `deny_unknown_fields`: an unexpected key is an error, not silently ignored.

Enums serialise as strings: `TorrentStatus::FetchingMetadata` becomes `"fetchingMetadata"`.

**Decision:** our own DTOs instead of exposing librqbit's types. The JSON contract stays
stable if librqbit changes, and every field name carries its unit.

## Tauri managed state

Tauri keeps one instance of a type for the whole app and lends it to commands.

```rust
// lib.rs, during setup
app.manage(engine.clone());

// commands/torrents.rs
#[tauri::command]
pub async fn list_torrents(engine: State<'_, TorrentEngine>) -> AppResult<Vec<TorrentSummary>> {
    engine.list()
}
```

`State<'_, TorrentEngine>` is a borrow of that one instance; the `'_` is a _lifetime_,
telling the compiler the borrow cannot outlive the app. Tauri requires managed state to be
safe to share between threads (`Send + Sync`), which `TorrentEngine` is because all its
changing data sits behind `Arc`, `Mutex` and `RwLock`.

## Why the pieces are arranged this way

| Decision                                            | Reason                                                                                 |
| --------------------------------------------------- | -------------------------------------------------------------------------------------- |
| Only `torrent/` imports librqbit                    | The engine can be upgraded or replaced without touching commands or the UI             |
| `torrent/` knows nothing about Tauri                | It can be tested as plain Rust; the event worker lives outside it in `events.rs`       |
| Validation is plain functions in `validation.rs`    | Security checks are testable without a session or a network                            |
| Add in two steps (resolve, then start)              | Lets us choose the folder per torrent and validate metadata before anything is written |
| Pending magnets tracked by the engine               | librqbit does not list a torrent until its metadata is known                           |
| Push events, deduplicated, once a second            | One worker, bounded rate, silence when idle                                            |
| Native pickers opened from Rust                     | The webview never supplies a filesystem path                                           |
| `unsafe` forbidden, `unwrap()` banned outside tests | Failures become `AppError` values instead of crashes                                   |
