//! `TorrentEngine`: one librqbit session per running app, and every operation on it.
//!
//! Sharing model, in plain terms:
//! - `TorrentEngine` is a cheap handle around `Arc<Inner>`. `Arc` is a shared
//!   pointer with a reference count: cloning it copies the pointer, not the data,
//!   so commands and background tasks can all hold the same engine.
//! - Data that changes lives behind a `Mutex` / `RwLock`. A lock guard is always
//!   dropped before any `.await`, so a waiting task can never block the others.

use std::collections::HashMap;
use std::net::SocketAddr;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, MutexGuard, PoisonError, RwLock, RwLockReadGuard, RwLockWriteGuard};
use std::time::{SystemTime, UNIX_EPOCH};

use librqbit::api::TorrentIdOrHash;
use librqbit::dht::{DhtPersistenceConfig, Id20};
use librqbit::{
    AddTorrent, AddTorrentOptions, AddTorrentResponse, DhtSessionConfig, ListOnlyResponse,
    ListenerOptions, ManagedTorrent, Session, SessionOptions, SessionPersistenceConfig,
    TorrentStats,
};
use tokio::sync::watch;
use tokio::task::AbortHandle;

use super::models::*;
use super::validation::{
    MAX_TORRENT_FILE_BYTES, parse_torrent_id, torrent_subfolder, validate_deletion,
    validate_download_dir, validate_magnet,
};
use crate::error::{AppError, AppResult};

/// Magnets waiting for metadata each hold network resources, so cap them.
const MAX_PENDING_MAGNETS: usize = 16;
const SETTINGS_FILE: &str = "settings.json";

pub struct EngineConfig {
    /// App-private folder for settings, session state and the DHT routing table.
    pub data_dir: PathBuf,
    /// Used until the user picks a download folder.
    pub default_download_dir: PathBuf,
    /// DHT, trackers and local peer discovery. Off only in tests.
    pub discovery: bool,
    /// Remember torrents across restarts.
    pub persistence: bool,
    /// Where to accept incoming peer connections. `None` = outgoing connections only.
    pub listen_addr: Option<SocketAddr>,
}

impl EngineConfig {
    pub fn production(data_dir: PathBuf, default_download_dir: PathBuf) -> Self {
        Self {
            data_dir,
            default_download_dir,
            discovery: true,
            persistence: true,
            // Any free TCP port, IPv4 and IPv6. No UPnP port mapping is requested.
            listen_addr: Some((std::net::Ipv6Addr::UNSPECIFIED, 0).into()),
        }
    }
}

/// The session's lifecycle. `Ready` holds the one shared librqbit session.
enum Lifecycle {
    Initialising,
    Ready(Arc<Session>),
    Failed(String),
    Stopped,
}

/// A magnet whose metadata is still being fetched. librqbit does not list a
/// torrent until its metadata is known, so we track these ourselves.
struct PendingMagnet {
    name: Option<String>,
    added_at_unix_ms: u64,
    error: Option<String>,
    task: Option<AbortHandle>,
}

struct Inner {
    config: EngineConfig,
    lifecycle: RwLock<Lifecycle>,
    start_called: AtomicBool,
    download_dir: RwLock<PathBuf>,
    pending: Mutex<HashMap<Id20, PendingMagnet>>,
    added_at_unix_ms: Mutex<HashMap<Id20, u64>>,
    /// Flips to `true` on shutdown so background workers can stop.
    stop_tx: watch::Sender<bool>,
}

#[derive(Clone)]
pub struct TorrentEngine {
    inner: Arc<Inner>,
}

// A lock is "poisoned" if a thread panicked while holding it. Our guarded data is
// simple maps and values that stay valid, so we keep going instead of panicking too.
fn lock<T>(m: &Mutex<T>) -> MutexGuard<'_, T> {
    m.lock().unwrap_or_else(PoisonError::into_inner)
}
fn read<T>(l: &RwLock<T>) -> RwLockReadGuard<'_, T> {
    l.read().unwrap_or_else(PoisonError::into_inner)
}
fn write<T>(l: &RwLock<T>) -> RwLockWriteGuard<'_, T> {
    l.write().unwrap_or_else(PoisonError::into_inner)
}

/// librqbit errors are `anyhow` errors; `{:#}` prints the whole cause chain on one line.
fn engine_err(e: impl std::fmt::Display) -> AppError {
    AppError::Engine(format!("{e:#}"))
}

fn now_unix_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |d| d.as_millis() as u64)
}

fn by_hash(hash: Id20) -> TorrentIdOrHash {
    TorrentIdOrHash::Hash(hash)
}

impl TorrentEngine {
    /// Creates the engine without starting it. Cheap and synchronous; call `start` next.
    pub fn new(config: EngineConfig) -> Self {
        let download_dir = load_saved_download_dir(&config.data_dir)
            .filter(|dir| dir.is_absolute() && dir.is_dir())
            .unwrap_or_else(|| config.default_download_dir.clone());
        let (stop_tx, _) = watch::channel(false);
        Self {
            inner: Arc::new(Inner {
                config,
                lifecycle: RwLock::new(Lifecycle::Initialising),
                start_called: AtomicBool::new(false),
                download_dir: RwLock::new(download_dir),
                pending: Mutex::new(HashMap::new()),
                added_at_unix_ms: Mutex::new(HashMap::new()),
                stop_tx,
            }),
        }
    }

    /// Starts the librqbit session. Slow (binds sockets, reloads saved torrents), so the
    /// app runs it in a background task. Calling it twice does nothing.
    pub async fn start(&self) {
        if self.inner.start_called.swap(true, Ordering::SeqCst) {
            return;
        }
        match self.create_session().await {
            Ok(session) => {
                // Shutdown may have happened while we were starting: check under the lock,
                // but release the lock before awaiting anything.
                let stopped_meanwhile = {
                    let mut lifecycle = write(&self.inner.lifecycle);
                    if matches!(*lifecycle, Lifecycle::Stopped) {
                        true
                    } else {
                        *lifecycle = Lifecycle::Ready(session.clone());
                        false
                    }
                };
                if stopped_meanwhile {
                    session.stop().await;
                } else {
                    tracing::info!(listen_addr = ?session.listen_addr(), "torrent engine ready");
                }
            }
            Err(error) => {
                tracing::error!(%error, "torrent engine failed to start");
                let mut lifecycle = write(&self.inner.lifecycle);
                if !matches!(*lifecycle, Lifecycle::Stopped) {
                    *lifecycle = Lifecycle::Failed(error.to_string());
                }
            }
        }
    }

    async fn create_session(&self) -> AppResult<Arc<Session>> {
        let config = &self.inner.config;
        tokio::fs::create_dir_all(&config.data_dir).await?;

        let options = SessionOptions {
            // `then` turns a bool into an Option: Some(config) when true, None (disabled) when false.
            dht: config.discovery.then(|| DhtSessionConfig {
                persistence: Some(DhtPersistenceConfig {
                    config_filename: Some(config.data_dir.join("dht.json")),
                    ..Default::default()
                }),
                ..Default::default()
            }),
            disable_trackers: !config.discovery,
            disable_local_service_discovery: !config.discovery,
            persistence: config.persistence.then(|| SessionPersistenceConfig::Json {
                folder: Some(config.data_dir.join("session")),
            }),
            // Off: every restart re-checks files on disk instead of trusting a saved bitmap.
            fastresume: false,
            listen: config.listen_addr.map(|listen_addr| ListenerOptions {
                listen_addr,
                ..Default::default()
            }),
            ..Default::default()
        };
        let default_dir = read(&self.inner.download_dir).clone();
        Session::new_with_opts(default_dir, options)
            .await
            .map_err(engine_err)
    }

    /// Stops background work and the session. Safe to call more than once.
    pub async fn shutdown(&self) {
        self.inner.stop_tx.send_replace(true);
        for (_, pending) in lock(&self.inner.pending).drain() {
            if let Some(task) = pending.task {
                task.abort();
            }
        }
        // The write guard is a temporary that is dropped at the end of this statement,
        // before the `.await` below.
        let previous = std::mem::replace(&mut *write(&self.inner.lifecycle), Lifecycle::Stopped);
        if let Lifecycle::Ready(session) = previous {
            session.stop().await;
            tracing::info!("torrent engine stopped");
        }
    }

    /// Completes once `shutdown` has been called. Background workers wait on this.
    pub async fn stopped(&self) {
        let mut rx = self.inner.stop_tx.subscribe();
        let _ = rx.wait_for(|stopped| *stopped).await;
    }

    fn session(&self) -> AppResult<Arc<Session>> {
        match &*read(&self.inner.lifecycle) {
            Lifecycle::Ready(session) => Ok(session.clone()),
            _ => Err(AppError::EngineNotReady),
        }
    }

    pub fn status(&self) -> TorrentEngineStatus {
        let (state, error, session) = match &*read(&self.inner.lifecycle) {
            Lifecycle::Initialising => (EngineState::Initialising, None, None),
            Lifecycle::Ready(session) => (EngineState::Ready, None, Some(session.clone())),
            Lifecycle::Failed(error) => (EngineState::Failed, Some(error.clone()), None),
            Lifecycle::Stopped => (EngineState::Stopped, None, None),
        };
        let managed = session
            .as_ref()
            .map_or(0, |s| s.with_torrents(|torrents| torrents.count()));
        TorrentEngineStatus {
            state,
            error,
            dht_enabled: session.as_ref().is_some_and(|s| s.get_dht().is_some()),
            listen_port: session
                .as_ref()
                .and_then(|s| s.listen_addr())
                .map(|addr| addr.port()),
            persistence_enabled: self.inner.config.persistence,
            torrent_count: managed + lock(&self.inner.pending).len(),
        }
    }

    // ----- adding -----

    /// Validates the link, registers it and returns at once with status `fetchingMetadata`.
    /// A background task fetches the metadata and then starts the download.
    pub async fn add_magnet(&self, request: TorrentAddRequest) -> AppResult<TorrentSummary> {
        let magnet = validate_magnet(&request.magnet)?;
        let session = self.session()?;
        let hash = magnet.info_hash;
        let added_at = now_unix_ms();

        // Check-and-insert under one lock, so two identical requests cannot both pass.
        {
            let mut pending = lock(&self.inner.pending);
            if pending.contains_key(&hash) || session.get(by_hash(hash)).is_some() {
                return Err(AppError::AlreadyExists(hash.as_string()));
            }
            if pending.len() >= MAX_PENDING_MAGNETS {
                return Err(AppError::LimitExceeded(format!(
                    "{MAX_PENDING_MAGNETS} magnets are already waiting for metadata"
                )));
            }
            pending.insert(
                hash,
                PendingMagnet {
                    name: magnet.name.clone(),
                    added_at_unix_ms: added_at,
                    error: None,
                    task: None,
                },
            );
        }
        // Log the info hash only: a full magnet can contain private tracker keys.
        tracing::info!(info_hash = %hash.as_string(), "magnet added, fetching metadata");

        let engine = self.clone();
        // The task needs its own handle to the session; cloning an `Arc` is just a counter bump.
        let task_session = session.clone();
        let link = magnet.link;
        let paused = request.paused;
        // `tokio::spawn` runs this future as an independent task; `move` gives the task
        // ownership of everything it uses, so it can outlive this function call.
        let task = tokio::spawn(async move {
            let result = async {
                let resolved = engine
                    .resolve(&task_session, AddTorrent::from_url(link), AppError::Engine)
                    .await?;
                // `AbortHandle` is only checked when this task next waits. Removal deletes
                // the pending entry first, so look at that map before starting the torrent.
                if !lock(&engine.inner.pending).contains_key(&hash) {
                    return Ok(None);
                }
                let handle = engine
                    .start_resolved(&task_session, resolved, paused, added_at, Vec::new())
                    .await?;
                if !lock(&engine.inner.pending).contains_key(&hash) {
                    // The user removed it while librqbit was adding it. Undo that add
                    // and keep whatever files were already written.
                    if let Err(error) = task_session.delete(by_hash(hash), false).await {
                        tracing::warn!(
                            info_hash = %hash.as_string(),
                            %error,
                            "removed magnet was still started"
                        );
                    }
                    lock(&engine.inner.added_at_unix_ms).remove(&hash);
                    return Ok(None);
                }
                Ok(Some(handle))
            }
            .await;

            let mut pending = lock(&engine.inner.pending);
            match result {
                Ok(_) | Err(AppError::AlreadyExists(_)) => {
                    pending.remove(&hash);
                }
                Err(error) => {
                    if let Some(entry) = pending.get_mut(&hash) {
                        tracing::warn!(info_hash = %hash.as_string(), %error, "magnet failed");
                        entry.error = Some(error.to_string());
                        entry.task = None;
                    }
                }
            }
        });

        let mut pending = lock(&self.inner.pending);
        match pending.get_mut(&hash) {
            Some(entry) => {
                if entry.error.is_none() {
                    entry.task = Some(task.abort_handle());
                }
                Ok(pending_summary(hash, entry))
            }
            // Finished already, or shutdown removed the entry before we stored the handle.
            // Abort is a no-op on a finished task and cancels one that is still running.
            None => {
                drop(pending);
                task.abort();
                self.find(&session, hash)
                    .map(|handle| self.summarize(&handle))
            }
        }
    }

    /// Adds a torrent from the bytes of a `.torrent` file.
    pub async fn add_torrent_bytes(
        &self,
        bytes: Vec<u8>,
        paused: bool,
    ) -> AppResult<TorrentSummary> {
        self.add_bytes_with_peers(bytes, paused, Vec::new()).await
    }

    /// Reads a `.torrent` file the user picked and adds it. The size is checked
    /// before reading so a huge file is never loaded into memory.
    pub async fn add_torrent_path(&self, path: &Path, paused: bool) -> AppResult<TorrentSummary> {
        let metadata = tokio::fs::metadata(path).await?;
        if !metadata.is_file() {
            return Err(AppError::InvalidTorrent("not a regular file".into()));
        }
        if metadata.len() > MAX_TORRENT_FILE_BYTES {
            return Err(AppError::InvalidTorrent(format!(
                "larger than {} MiB",
                MAX_TORRENT_FILE_BYTES / (1024 * 1024)
            )));
        }
        self.add_torrent_bytes(tokio::fs::read(path).await?, paused)
            .await
    }

    async fn add_bytes_with_peers(
        &self,
        bytes: Vec<u8>,
        paused: bool,
        initial_peers: Vec<SocketAddr>,
    ) -> AppResult<TorrentSummary> {
        if bytes.is_empty() {
            return Err(AppError::InvalidTorrent("the file is empty".into()));
        }
        if bytes.len() as u64 > MAX_TORRENT_FILE_BYTES {
            return Err(AppError::InvalidTorrent("the file is too large".into()));
        }
        let session = self.session()?;
        let resolved = self
            .resolve(
                &session,
                AddTorrent::from_bytes(bytes),
                AppError::InvalidTorrent,
            )
            .await?;
        if lock(&self.inner.pending).contains_key(&resolved.info_hash) {
            return Err(AppError::AlreadyExists(resolved.info_hash.as_string()));
        }
        let handle = self
            .start_resolved(&session, resolved, paused, now_unix_ms(), initial_peers)
            .await?;
        Ok(self.summarize(&handle))
    }

    /// Step 1 of adding: ask librqbit to parse and validate the torrent (fetching the
    /// metadata from peers first if it is a magnet) without starting it.
    async fn resolve(
        &self,
        session: &Arc<Session>,
        add: AddTorrent<'_>,
        on_error: fn(String) -> AppError,
    ) -> AppResult<ListOnlyResponse> {
        let options = AddTorrentOptions {
            list_only: true,
            ..Default::default()
        };
        match session.add_torrent(add, Some(options)).await {
            Ok(AddTorrentResponse::ListOnly(resolved)) => Ok(resolved),
            Ok(_) => Err(AppError::Internal(
                "the engine did not return torrent metadata".into(),
            )),
            Err(e) => Err(on_error(format!("{e:#}"))),
        }
    }

    /// Step 2 of adding: choose the folder ourselves, then start the torrent.
    async fn start_resolved(
        &self,
        session: &Arc<Session>,
        resolved: ListOnlyResponse,
        paused: bool,
        added_at_unix_ms: u64,
        extra_peers: Vec<SocketAddr>,
    ) -> AppResult<Arc<ManagedTorrent>> {
        let hash = resolved.info_hash;
        let name = resolved.info.name().map(|n| n.into_owned());
        let file_count = resolved.info.iter_file_details().count();

        let mut folder = read(&self.inner.download_dir).clone();
        if let Some(sub) = torrent_subfolder(name.as_deref(), file_count, &hash.as_string())? {
            folder.push(sub);
        }
        let output_folder = folder
            .to_str()
            .ok_or_else(|| AppError::InvalidPath("the download folder is not valid UTF-8".into()))?
            .to_owned();

        // Peers found while fetching magnet metadata are reused so the download starts fast.
        let mut peers = resolved.seen_peers;
        peers.extend(extra_peers);

        let options = AddTorrentOptions {
            paused,
            output_folder: Some(output_folder),
            initial_peers: (!peers.is_empty()).then_some(peers),
            // `overwrite` stays false: librqbit then refuses to write over a file that
            // already exists, so an unrelated file with the same name is never clobbered.
            ..Default::default()
        };
        let add = AddTorrent::from_bytes(resolved.torrent_bytes);
        match session
            .add_torrent(add, Some(options))
            .await
            .map_err(engine_err)?
        {
            AddTorrentResponse::Added(_, handle) => {
                lock(&self.inner.added_at_unix_ms).insert(hash, added_at_unix_ms);
                tracing::info!(info_hash = %hash.as_string(), paused, "torrent started");
                Ok(handle)
            }
            AddTorrentResponse::AlreadyManaged(..) => {
                Err(AppError::AlreadyExists(hash.as_string()))
            }
            AddTorrentResponse::ListOnly(_) => Err(AppError::Internal(
                "the engine did not start the torrent".into(),
            )),
        }
    }

    // ----- reading -----

    pub fn list(&self) -> AppResult<Vec<TorrentSummary>> {
        let session = self.session()?;
        // Copy the handles out so librqbit's internal lock is released immediately.
        let mut handles: Vec<(usize, Arc<ManagedTorrent>)> = session
            .with_torrents(|torrents| torrents.map(|(id, handle)| (id, handle.clone())).collect());
        handles.sort_by_key(|(id, _)| *id); // librqbit ids grow in the order torrents were added

        let mut summaries: Vec<_> = handles.iter().map(|(_, h)| self.summarize(h)).collect();
        let pending = lock(&self.inner.pending);
        let mut waiting: Vec<_> = pending
            .iter()
            .map(|(h, p)| pending_summary(*h, p))
            .collect();
        waiting.sort_by_key(|s| s.added_at_unix_ms);
        summaries.extend(waiting);
        Ok(summaries)
    }

    pub fn details(&self, id: &str) -> AppResult<TorrentDetails> {
        let hash = parse_torrent_id(id)?;
        let session = self.session()?;
        if let Some(pending) = lock(&self.inner.pending).get(&hash) {
            return Ok(TorrentDetails {
                summary: pending_summary(hash, pending),
                files: Vec::new(),
                peers: None,
            });
        }
        let handle = self.find(&session, hash)?;
        let stats = handle.stats();
        let files = handle
            .with_metadata(|metadata| {
                metadata
                    .file_infos
                    .iter()
                    .enumerate()
                    .map(|(index, file)| TorrentFile {
                        path: file.relative_filename.to_string_lossy().into_owned(),
                        size_bytes: file.len,
                        downloaded_bytes: stats.file_progress.get(index).copied(),
                    })
                    .collect()
            })
            .unwrap_or_default();
        let peers = stats.live.as_ref().map(|live| {
            let p = &live.snapshot.peer_stats;
            PeerStatistics {
                connected: p.live,
                connecting: p.connecting,
                queued: p.queued,
                seen: p.seen,
                dead: p.dead,
            }
        });
        Ok(TorrentDetails {
            summary: self.summary_from(&handle, &stats),
            files,
            peers,
        })
    }

    pub fn global_statistics(&self) -> AppResult<GlobalStatistics> {
        let session = self.session()?;
        let snapshot = session.stats_snapshot();
        let torrents = self.list()?;
        Ok(GlobalStatistics {
            download_speed_bytes_per_sec: snapshot.download_speed.as_bytes(),
            upload_speed_bytes_per_sec: snapshot.upload_speed.as_bytes(),
            session_downloaded_bytes: snapshot.counters.fetched_bytes,
            session_uploaded_bytes: snapshot.counters.uploaded_bytes,
            connected_peers: snapshot.peers.live,
            torrent_count: torrents.len(),
            active_torrent_count: torrents
                .iter()
                .filter(|t| {
                    matches!(
                        t.status,
                        TorrentStatus::Downloading | TorrentStatus::Seeding
                    )
                })
                .count(),
        })
    }

    /// Everything the UI needs in one value. Used for the `torrents:update` event.
    pub fn snapshot(&self) -> TorrentsUpdate {
        TorrentsUpdate {
            engine: self.status(),
            torrents: self.list().unwrap_or_default(),
            global: self.global_statistics().ok(),
        }
    }

    // ----- controlling -----

    pub async fn pause(&self, id: &str) -> AppResult<TorrentSummary> {
        let (session, handle) = self.managed(id)?;
        session
            .pause(&handle)
            .await
            .map_err(|e| AppError::InvalidState(format!("{e:#}")))?;
        tracing::info!(info_hash = %handle.info_hash().as_string(), "torrent paused");
        Ok(self.summarize(&handle))
    }

    pub async fn resume(&self, id: &str) -> AppResult<TorrentSummary> {
        let (session, handle) = self.managed(id)?;
        session
            .unpause(&handle)
            .await
            .map_err(|e| AppError::InvalidState(format!("{e:#}")))?;
        tracing::info!(info_hash = %handle.info_hash().as_string(), "torrent resumed");
        Ok(self.summarize(&handle))
    }

    /// Removes a torrent. Downloaded files are kept unless `delete_files` is set, and
    /// even then only after `validate_deletion` has approved every path.
    pub async fn remove(&self, request: TorrentRemoveRequest) -> AppResult<()> {
        let hash = parse_torrent_id(&request.id)?;
        let session = self.session()?;

        let was_pending = match lock(&self.inner.pending).remove(&hash) {
            Some(pending) => {
                if let Some(task) = pending.task {
                    task.abort();
                }
                true
            }
            None => false,
        };
        // Also look in the session: the magnet task may have just handed the torrent over.
        let Some(handle) = session.get(by_hash(hash)) else {
            return if was_pending {
                Ok(())
            } else {
                Err(AppError::TorrentNotFound)
            };
        };

        if request.delete_files {
            let folder = handle.output_folder().to_path_buf();
            let files: Vec<PathBuf> = handle
                .with_metadata(|m| {
                    m.file_infos
                        .iter()
                        .map(|f| f.relative_filename.clone())
                        .collect()
                })
                .map_err(engine_err)?;
            // Filesystem checks can be slow for big torrents: run them on a blocking
            // thread so the async runtime keeps serving other work.
            tokio::task::spawn_blocking(move || validate_deletion(&folder, &files))
                .await
                .map_err(|e| AppError::Internal(e.to_string()))??;
        }
        session
            .delete(by_hash(hash), request.delete_files)
            .await
            .map_err(engine_err)?;
        lock(&self.inner.added_at_unix_ms).remove(&hash);
        tracing::info!(
            info_hash = %hash.as_string(),
            delete_files = request.delete_files,
            "torrent removed"
        );
        Ok(())
    }

    // ----- download folder -----

    pub fn download_dir(&self) -> PathBuf {
        read(&self.inner.download_dir).clone()
    }

    /// Changes where *new* torrents are saved. Existing torrents stay where they are.
    pub async fn set_download_dir(&self, path: &Path) -> AppResult<PathBuf> {
        let candidate = path.to_path_buf();
        let dir = tokio::task::spawn_blocking(move || validate_download_dir(&candidate))
            .await
            .map_err(|e| AppError::Internal(e.to_string()))??;

        let settings = serde_json::json!({ "downloadDirectory": dir });
        tokio::fs::create_dir_all(&self.inner.config.data_dir).await?;
        tokio::fs::write(
            self.inner.config.data_dir.join(SETTINGS_FILE),
            settings.to_string(),
        )
        .await?;
        *write(&self.inner.download_dir) = dir.clone();
        tracing::info!("download folder changed");
        Ok(dir)
    }

    // ----- helpers -----

    fn find(&self, session: &Arc<Session>, hash: Id20) -> AppResult<Arc<ManagedTorrent>> {
        session.get(by_hash(hash)).ok_or(AppError::TorrentNotFound)
    }

    /// Looks up a torrent that can be paused or resumed.
    fn managed(&self, id: &str) -> AppResult<(Arc<Session>, Arc<ManagedTorrent>)> {
        let hash = parse_torrent_id(id)?;
        let session = self.session()?;
        if lock(&self.inner.pending).contains_key(&hash) {
            return Err(AppError::InvalidState(
                "its metadata is still being fetched".into(),
            ));
        }
        let handle = self.find(&session, hash)?;
        Ok((session, handle))
    }

    fn summarize(&self, handle: &ManagedTorrent) -> TorrentSummary {
        self.summary_from(handle, &handle.stats())
    }

    fn summary_from(&self, handle: &ManagedTorrent, stats: &TorrentStats) -> TorrentSummary {
        let hash = handle.info_hash();
        let id = hash.as_string();
        TorrentSummary {
            info_hash: id.clone(),
            id,
            name: handle.name(),
            status: map_status(stats.state, stats.finished),
            total_bytes: Some(stats.total_bytes),
            stats: statistics_from(stats),
            download_directory: Some(handle.output_folder().to_string_lossy().into_owned()),
            added_at_unix_ms: lock(&self.inner.added_at_unix_ms).get(&hash).copied(),
            error: stats.error.clone().map(|message| TorrentError { message }),
        }
    }
}

fn pending_summary(hash: Id20, pending: &PendingMagnet) -> TorrentSummary {
    let id = hash.as_string();
    TorrentSummary {
        info_hash: id.clone(),
        id,
        name: pending.name.clone(),
        status: if pending.error.is_some() {
            TorrentStatus::Error
        } else {
            TorrentStatus::FetchingMetadata
        },
        total_bytes: None,
        stats: TorrentStatistics::default(),
        download_directory: None,
        added_at_unix_ms: Some(pending.added_at_unix_ms),
        error: pending
            .error
            .clone()
            .map(|message| TorrentError { message }),
    }
}

/// Reads the saved download folder. Any problem simply means "use the default".
fn load_saved_download_dir(data_dir: &Path) -> Option<PathBuf> {
    let text = std::fs::read_to_string(data_dir.join(SETTINGS_FILE)).ok()?;
    let json: serde_json::Value = serde_json::from_str(&text).ok()?;
    Some(PathBuf::from(json.get("downloadDirectory")?.as_str()?))
}

#[cfg(test)]
mod tests {
    use std::time::Duration;

    use librqbit::CreateTorrentOptions;
    use librqbit::spawn_utils::BlockingSpawner;

    use super::super::validation::testing::TempDir;
    use super::*;

    const MISSING: &str = "0000000000000000000000000000000000000001";

    fn config(root: &Path, persistence: bool) -> EngineConfig {
        let downloads = root.join("downloads");
        std::fs::create_dir_all(&downloads).unwrap();
        EngineConfig {
            data_dir: root.join("data"),
            default_download_dir: downloads,
            discovery: false, // tests never touch the internet
            persistence,
            listen_addr: Some((std::net::Ipv4Addr::LOCALHOST, 0).into()),
        }
    }

    async fn engine(root: &Path) -> TorrentEngine {
        let engine = TorrentEngine::new(config(root, false));
        engine.start().await;
        assert_eq!(
            engine.status().state,
            EngineState::Ready,
            "{:?}",
            engine.status().error
        );
        engine
    }

    /// Deterministic, non-repeating bytes so every piece has a different hash.
    fn payload(len: usize) -> Vec<u8> {
        let mut x: u32 = 0x9E37_79B9;
        (0..len)
            .map(|_| {
                x ^= x << 13;
                x ^= x >> 17;
                x ^= x << 5;
                x as u8
            })
            .collect()
    }

    /// Writes `name` into `dir` and returns (torrent file bytes, info hash hex).
    async fn make_torrent(dir: &Path, name: &str, len: usize) -> (Vec<u8>, String) {
        std::fs::create_dir_all(dir).unwrap();
        let file = dir.join(name);
        std::fs::write(&file, payload(len)).unwrap();
        let options = CreateTorrentOptions {
            name: None,
            trackers: vec![],
            piece_length: Some(16384),
        };
        let torrent = librqbit::create_torrent(&file, options, &BlockingSpawner::new(1))
            .await
            .unwrap();
        (
            torrent.as_bytes().unwrap().to_vec(),
            torrent.info_hash().as_string(),
        )
    }

    /// A raw librqbit session that already has the file and serves it on localhost.
    async fn seeder(dir: &Path, torrent: &[u8]) -> (Arc<Session>, SocketAddr) {
        let options = SessionOptions {
            dht: None,
            disable_trackers: true,
            disable_local_service_discovery: true,
            listen: Some(ListenerOptions {
                listen_addr: (std::net::Ipv4Addr::LOCALHOST, 0).into(),
                ..Default::default()
            }),
            ..Default::default()
        };
        let session = Session::new_with_opts(dir.to_path_buf(), options)
            .await
            .unwrap();
        let add_options = AddTorrentOptions {
            overwrite: true, // required by librqbit to seed files that already exist
            output_folder: Some(dir.to_str().unwrap().to_owned()),
            ..Default::default()
        };
        let handle = session
            .add_torrent(AddTorrent::from_bytes(torrent.to_vec()), Some(add_options))
            .await
            .unwrap()
            .into_handle()
            .unwrap();
        handle.wait_until_initialized().await.unwrap();
        assert!(
            handle.stats().finished,
            "seeder must already have the whole file"
        );
        let addr = session.listen_addr().unwrap();
        (session, addr)
    }

    async fn wait_for_status(
        engine: &TorrentEngine,
        id: &str,
        wanted: TorrentStatus,
    ) -> TorrentSummary {
        for _ in 0..300 {
            let summary = engine.details(id).unwrap().summary;
            if summary.status == wanted {
                return summary;
            }
            assert_ne!(summary.status, TorrentStatus::Error, "{:?}", summary.error);
            tokio::time::sleep(Duration::from_millis(100)).await;
        }
        panic!(
            "torrent never reached {wanted:?}: {:?}",
            engine.details(id).unwrap().summary
        );
    }

    /// Downloads a self-made 300 KiB torrent from a local seeder through the engine.
    async fn download(root: &Path) -> (TorrentEngine, Arc<Session>, String, PathBuf) {
        let (torrent, id) = make_torrent(&root.join("seed"), "sample.bin", 300 * 1024).await;
        let (seed_session, seed_addr) = seeder(&root.join("seed"), &torrent).await;
        let engine = engine(root).await;
        let added = engine
            .add_bytes_with_peers(torrent, false, vec![seed_addr])
            .await
            .unwrap();
        assert_eq!(added.id, id);
        wait_for_status(&engine, &id, TorrentStatus::Seeding).await;
        let downloaded = root.join("downloads").join("sample.bin");
        (engine, seed_session, id, downloaded)
    }

    // librqbit uses `block_in_place`, which needs Tokio's multi-threaded runtime.
    #[tokio::test(flavor = "multi_thread")]
    async fn commands_fail_cleanly_before_the_engine_is_ready() {
        let tmp = TempDir::new();
        let engine = TorrentEngine::new(config(tmp.path(), false));
        assert_eq!(engine.status().state, EngineState::Initialising);
        assert_eq!(engine.list().unwrap_err().code(), "ENGINE_NOT_READY");
        assert_eq!(
            engine.pause(MISSING).await.unwrap_err().code(),
            "ENGINE_NOT_READY"
        );
        let snapshot = engine.snapshot();
        assert!(snapshot.torrents.is_empty() && snapshot.global.is_none());
    }

    #[tokio::test(flavor = "multi_thread")]
    async fn starts_reports_status_and_stops() {
        let tmp = TempDir::new();
        let engine = engine(tmp.path()).await;
        engine.start().await; // a second start is ignored

        let status = engine.status();
        assert!(!status.dht_enabled && !status.persistence_enabled);
        assert!(status.listen_port.is_some());
        assert_eq!(status.torrent_count, 0);
        assert_eq!(engine.global_statistics().unwrap().torrent_count, 0);

        engine.shutdown().await;
        engine.shutdown().await; // idempotent
        assert_eq!(engine.status().state, EngineState::Stopped);
        assert_eq!(engine.list().unwrap_err().code(), "ENGINE_NOT_READY");
        // `stopped()` resolves immediately once shut down.
        tokio::time::timeout(Duration::from_secs(1), engine.stopped())
            .await
            .unwrap();
    }

    #[tokio::test(flavor = "multi_thread")]
    async fn unknown_and_malformed_ids_are_rejected() {
        let tmp = TempDir::new();
        let engine = engine(tmp.path()).await;
        let remove = |id: &str| TorrentRemoveRequest {
            id: id.into(),
            delete_files: false,
        };

        assert_eq!(
            engine.details(MISSING).unwrap_err().code(),
            "TORRENT_NOT_FOUND"
        );
        assert_eq!(
            engine.pause(MISSING).await.unwrap_err().code(),
            "TORRENT_NOT_FOUND"
        );
        assert_eq!(
            engine.resume(MISSING).await.unwrap_err().code(),
            "TORRENT_NOT_FOUND"
        );
        assert_eq!(
            engine.remove(remove(MISSING)).await.unwrap_err().code(),
            "TORRENT_NOT_FOUND"
        );

        assert_eq!(engine.details("nope").unwrap_err().code(), "INVALID_INPUT");
        assert_eq!(
            engine.remove(remove("../x")).await.unwrap_err().code(),
            "INVALID_INPUT"
        );
        engine.shutdown().await;
    }

    #[tokio::test(flavor = "multi_thread")]
    async fn invalid_torrent_input_is_rejected() {
        let tmp = TempDir::new();
        let engine = engine(tmp.path()).await;
        let code = |bytes: &[u8]| {
            let engine = engine.clone();
            let bytes = bytes.to_vec();
            async move {
                engine
                    .add_torrent_bytes(bytes, true)
                    .await
                    .unwrap_err()
                    .code()
            }
        };

        assert_eq!(code(b"").await, "INVALID_TORRENT");
        assert_eq!(code(b"this is not bencode").await, "INVALID_TORRENT");
        assert_eq!(code(b"d4:infod4:name1:aee").await, "INVALID_TORRENT"); // no pieces or length

        // Hand-written torrents whose metadata tries to escape the download folder.
        let pieces = "6:pieces20:aaaaaaaaaaaaaaaaaaaa";
        let dotdot_file = format!(
            "d4:infod5:filesld6:lengthi1e4:pathl2:..4:evileee4:name1:x12:piece lengthi16384e{pieces}ee"
        );
        let dotdot_name = format!(
            "d4:infod5:filesld6:lengthi1e4:pathl1:aeed6:lengthi1e4:pathl1:beee4:name2:..12:piece lengthi16384e{pieces}ee"
        );
        assert_eq!(code(dotdot_file.as_bytes()).await, "INVALID_TORRENT");
        assert_eq!(code(dotdot_name.as_bytes()).await, "INVALID_TORRENT");

        assert!(engine.list().unwrap().is_empty());
        // Nothing was written outside the download folder.
        assert!(!tmp.path().join("evil").exists());

        let dir = tmp.path().join("not-a-file");
        std::fs::create_dir_all(&dir).unwrap();
        assert_eq!(
            engine
                .add_torrent_path(&dir, true)
                .await
                .unwrap_err()
                .code(),
            "INVALID_TORRENT"
        );
        let missing = tmp.path().join("missing.torrent");
        assert_eq!(
            engine
                .add_torrent_path(&missing, true)
                .await
                .unwrap_err()
                .code(),
            "IO"
        );
        engine.shutdown().await;
    }

    #[tokio::test(flavor = "multi_thread")]
    async fn adds_lists_and_detects_duplicates() {
        let tmp = TempDir::new();
        let (torrent, id) = make_torrent(&tmp.path().join("src"), "one.bin", 40_000).await;
        let torrent_path = tmp.path().join("one.torrent");
        std::fs::write(&torrent_path, &torrent).unwrap();
        let engine = engine(tmp.path()).await;

        let added = engine.add_torrent_path(&torrent_path, true).await.unwrap();
        assert_eq!(added.id, id);
        assert_eq!(added.info_hash, id);
        assert_eq!(added.name.as_deref(), Some("one.bin"));
        assert_eq!(added.total_bytes, Some(40_000));
        assert!(added.added_at_unix_ms.is_some());
        // Single-file torrents are saved directly in the download folder.
        let downloads = tmp.path().join("downloads");
        assert_eq!(added.download_directory.as_deref(), downloads.to_str());

        // The same torrent again, by file or by magnet, is refused.
        let again = engine.add_torrent_bytes(torrent, false).await.unwrap_err();
        assert_eq!(again.code(), "TORRENT_ALREADY_EXISTS");
        let magnet = TorrentAddRequest {
            magnet: format!("magnet:?xt=urn:btih:{}", id.to_uppercase()),
            paused: false,
        };
        assert_eq!(
            engine.add_magnet(magnet).await.unwrap_err().code(),
            "TORRENT_ALREADY_EXISTS"
        );

        let list = engine.list().unwrap();
        assert_eq!(list.len(), 1);
        let details = engine.details(&id).unwrap();
        assert_eq!(details.files.len(), 1);
        assert_eq!(details.files[0].path, "one.bin");
        assert_eq!(details.files[0].size_bytes, 40_000);
        assert_eq!(engine.status().torrent_count, 1);
        engine.shutdown().await;
    }

    #[tokio::test(flavor = "multi_thread")]
    async fn a_magnet_is_tracked_while_waiting_and_can_be_removed() {
        let tmp = TempDir::new();
        let engine = engine(tmp.path()).await;
        let request = || TorrentAddRequest {
            magnet: format!("magnet:?xt=urn:btih:{MISSING}&dn=Example"),
            paused: false,
        };

        let added = engine.add_magnet(request()).await.unwrap();
        assert_eq!(added.id, MISSING);
        assert_eq!(added.name.as_deref(), Some("Example"));
        assert_eq!(added.total_bytes, None);
        assert_eq!(added.stats.eta_seconds, None);

        assert_eq!(
            engine.add_magnet(request()).await.unwrap_err().code(),
            "TORRENT_ALREADY_EXISTS"
        );
        assert_eq!(
            engine.pause(MISSING).await.unwrap_err().code(),
            "INVALID_STATE"
        );

        // Discovery is off in tests, so the metadata fetch fails and is reported as an error.
        tokio::time::sleep(Duration::from_millis(300)).await;
        let listed = engine.list().unwrap();
        assert_eq!(listed.len(), 1);
        assert_eq!(listed[0].status, TorrentStatus::Error);
        assert!(listed[0].error.is_some());

        let remove = TorrentRemoveRequest {
            id: MISSING.into(),
            delete_files: false,
        };
        engine.remove(remove).await.unwrap();
        assert!(engine.list().unwrap().is_empty());
        engine.shutdown().await;
    }

    #[tokio::test(flavor = "multi_thread")]
    async fn a_removed_magnet_does_not_reappear_after_metadata_fails() {
        let tmp = TempDir::new();
        let engine = engine(tmp.path()).await;
        let id = format!("{:040x}", 42u32);
        engine
            .add_magnet(TorrentAddRequest {
                magnet: format!("magnet:?xt=urn:btih:{id}&dn=Gone"),
                paused: false,
            })
            .await
            .unwrap();
        // Remove before the metadata fetch finishes. delete_files is set on purpose:
        // a magnet that never became a torrent has nothing on disk, and must still go.
        engine
            .remove(TorrentRemoveRequest {
                id: id.clone(),
                delete_files: true,
            })
            .await
            .unwrap();
        tokio::time::sleep(Duration::from_millis(500)).await;
        assert!(engine.list().unwrap().is_empty());
        assert_eq!(engine.details(&id).unwrap_err().code(), "TORRENT_NOT_FOUND");
        engine.shutdown().await;
    }

    #[tokio::test(flavor = "multi_thread")]
    async fn too_many_waiting_magnets_are_refused() {
        let tmp = TempDir::new();
        let engine = engine(tmp.path()).await;
        for n in 0..MAX_PENDING_MAGNETS {
            let magnet = format!("magnet:?xt=urn:btih:{n:040x}");
            engine
                .add_magnet(TorrentAddRequest {
                    magnet,
                    paused: false,
                })
                .await
                .unwrap();
        }
        let one_more = TorrentAddRequest {
            magnet: format!("magnet:?xt=urn:btih:{:040x}", 999),
            paused: false,
        };
        assert_eq!(
            engine.add_magnet(one_more).await.unwrap_err().code(),
            "LIMIT_EXCEEDED"
        );
        engine.shutdown().await;
    }

    #[tokio::test(flavor = "multi_thread")]
    async fn download_directory_can_be_changed_and_is_remembered() {
        let tmp = TempDir::new();
        let engine = engine(tmp.path()).await;
        assert_eq!(engine.download_dir(), tmp.path().join("downloads"));

        let missing = tmp.path().join("missing");
        assert_eq!(
            engine.set_download_dir(&missing).await.unwrap_err().code(),
            "INVALID_PATH"
        );
        assert_eq!(engine.download_dir(), tmp.path().join("downloads"));

        let other = tmp.path().join("other");
        std::fs::create_dir_all(&other).unwrap();
        assert_eq!(engine.set_download_dir(&other).await.unwrap(), other);

        // New torrents use the new folder; multi-file torrents get their own sub-folder.
        let src = tmp.path().join("src").join("Album");
        std::fs::create_dir_all(&src).unwrap();
        std::fs::write(src.join("a.bin"), payload(20_000)).unwrap();
        std::fs::write(src.join("b.bin"), payload(30_000)).unwrap();
        let options = CreateTorrentOptions {
            name: None,
            trackers: vec![],
            piece_length: Some(16384),
        };
        let torrent = librqbit::create_torrent(&src, options, &BlockingSpawner::new(1))
            .await
            .unwrap();
        let added = engine
            .add_torrent_bytes(torrent.as_bytes().unwrap().to_vec(), true)
            .await
            .unwrap();
        assert_eq!(
            added.download_directory.as_deref(),
            other.join("Album").to_str()
        );
        engine.shutdown().await;

        // A new engine instance reads the saved setting.
        let reopened = TorrentEngine::new(config(tmp.path(), false));
        assert_eq!(reopened.download_dir(), other);
    }

    #[tokio::test(flavor = "multi_thread")]
    async fn downloads_from_a_local_peer_then_pauses_resumes_and_keeps_files_on_removal() {
        let tmp = TempDir::new();
        let (engine, _seeder, id, downloaded) = download(tmp.path()).await;

        // The downloaded file is byte-for-byte the seeded one.
        assert_eq!(std::fs::read(&downloaded).unwrap(), payload(300 * 1024));

        let done = engine.details(&id).unwrap();
        assert_eq!(done.summary.stats.progress_percent, Some(100.0));
        assert_eq!(done.summary.stats.downloaded_bytes, 300 * 1024);
        assert_eq!(done.summary.stats.eta_seconds, Some(0));
        assert_eq!(done.files[0].downloaded_bytes, Some(300 * 1024));
        assert!(done.peers.is_some());
        let global = engine.global_statistics().unwrap();
        assert_eq!(global.active_torrent_count, 1);
        assert!(global.session_downloaded_bytes >= 300 * 1024);

        // Pause a finished torrent -> completed; pausing twice is an error; resume -> seeding.
        assert_eq!(
            engine.pause(&id).await.unwrap().status,
            TorrentStatus::Completed
        );
        assert_eq!(engine.pause(&id).await.unwrap_err().code(), "INVALID_STATE");
        engine.resume(&id).await.unwrap();
        wait_for_status(&engine, &id, TorrentStatus::Seeding).await;

        // Default removal keeps the data.
        engine
            .remove(TorrentRemoveRequest {
                id: id.clone(),
                delete_files: false,
            })
            .await
            .unwrap();
        assert!(engine.list().unwrap().is_empty());
        assert_eq!(std::fs::read(&downloaded).unwrap().len(), 300 * 1024);
        engine.shutdown().await;
    }

    #[tokio::test(flavor = "multi_thread")]
    async fn removal_with_delete_files_removes_only_the_torrents_files() {
        let tmp = TempDir::new();
        let (engine, _seeder, id, downloaded) = download(tmp.path()).await;
        let unrelated = tmp.path().join("downloads").join("my-notes.txt");
        std::fs::write(&unrelated, b"not part of any torrent").unwrap();

        engine
            .remove(TorrentRemoveRequest {
                id,
                delete_files: true,
            })
            .await
            .unwrap();

        assert!(!downloaded.exists(), "the torrent's file should be deleted");
        assert!(unrelated.exists(), "unrelated files must survive");
        assert!(
            tmp.path().join("downloads").is_dir(),
            "the download folder itself must survive"
        );
        engine.shutdown().await;
    }

    #[tokio::test(flavor = "multi_thread")]
    async fn torrents_are_restored_after_a_restart() {
        let tmp = TempDir::new();
        let (torrent, id) = make_torrent(&tmp.path().join("src"), "keep.bin", 50_000).await;

        let first = TorrentEngine::new(config(tmp.path(), true));
        first.start().await;
        assert!(first.status().persistence_enabled);
        first.add_torrent_bytes(torrent, true).await.unwrap();
        first.shutdown().await;

        let second = TorrentEngine::new(config(tmp.path(), true));
        second.start().await;
        assert_eq!(
            second.status().state,
            EngineState::Ready,
            "{:?}",
            second.status().error
        );
        let restored = second.list().unwrap();
        assert_eq!(restored.len(), 1);
        assert_eq!(restored[0].id, id);
        assert_eq!(restored[0].name.as_deref(), Some("keep.bin"));
        // librqbit does not store when a torrent was added.
        assert_eq!(restored[0].added_at_unix_ms, None);
        second.shutdown().await;
    }
}
