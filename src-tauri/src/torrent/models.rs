//! Data transfer objects (DTOs): the exact JSON the frontend sees.
//!
//! Conventions (also in docs/IPC_CONTRACT.md):
//! - field names are camelCase and carry their unit (`...Bytes`, `...BytesPerSec`,
//!   `...Seconds`, `...UnixMs`, `...Percent`)
//! - sizes are bytes, speeds are bytes per second
//! - `null` means "unknown / not available", never zero
//!
//! `Option<T>` is Rust's "maybe a value": `Some(v)` or `None`. Serde writes
//! `None` as JSON `null`.

use librqbit::{TorrentStats, TorrentStatsState};
use serde::{Deserialize, Serialize};

/// What a torrent is doing. Mapped from librqbit's four states by `map_status`.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum TorrentStatus {
    /// A magnet link whose metadata has not arrived yet.
    FetchingMetadata,
    /// librqbit is creating / hashing files on disk before going live.
    CheckingFiles,
    Downloading,
    /// Stopped by the user before it finished.
    Paused,
    /// Finished and stopped.
    Completed,
    /// Finished and still connected, uploading to peers.
    Seeding,
    Error,
}

/// librqbit has no separate "initialising" state: its `Initializing` state *is*
/// the file check, so that is what we report.
pub fn map_status(state: TorrentStatsState, finished: bool) -> TorrentStatus {
    match (state, finished) {
        (TorrentStatsState::Initializing { .. }, _) => TorrentStatus::CheckingFiles,
        (TorrentStatsState::Live, true) => TorrentStatus::Seeding,
        (TorrentStatsState::Live, false) => TorrentStatus::Downloading,
        (TorrentStatsState::Paused, true) => TorrentStatus::Completed,
        (TorrentStatsState::Paused, false) => TorrentStatus::Paused,
        (TorrentStatsState::Error, _) => TorrentStatus::Error,
    }
}

#[derive(Debug, Clone, Default, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TorrentStatistics {
    /// Bytes downloaded and verified. While `checkingFiles`, bytes checked so far.
    pub downloaded_bytes: u64,
    /// Bytes uploaded since the torrent last went live (librqbit does not keep a lifetime total).
    pub uploaded_bytes: u64,
    /// 0.0 to 100.0. `null` when the total size is unknown.
    pub progress_percent: Option<f64>,
    /// 0 when the torrent is not live.
    pub download_speed_bytes_per_sec: u64,
    /// 0 when the torrent is not live.
    pub upload_speed_bytes_per_sec: u64,
    /// Peers with an established connection. 0 when the torrent is not live.
    pub connected_peers: u32,
    /// `null` = unknown (not downloading, or speed is zero). `0` = finished.
    pub eta_seconds: Option<u64>,
}

pub fn statistics_from(stats: &TorrentStats) -> TorrentStatistics {
    let live = stats.live.as_ref();
    let download_speed = live.map_or(0, |l| l.download_speed.as_bytes());
    let remaining = stats.total_bytes.saturating_sub(stats.progress_bytes);

    TorrentStatistics {
        downloaded_bytes: stats.progress_bytes,
        uploaded_bytes: stats.uploaded_bytes,
        progress_percent: (stats.total_bytes > 0)
            .then(|| (stats.progress_bytes as f64 / stats.total_bytes as f64 * 100.0).min(100.0)),
        download_speed_bytes_per_sec: download_speed,
        upload_speed_bytes_per_sec: live.map_or(0, |l| l.upload_speed.as_bytes()),
        connected_peers: live.map_or(0, |l| l.snapshot.peer_stats.live),
        // librqbit's own ETA value is not publicly readable, so derive it from real numbers.
        eta_seconds: if stats.finished {
            Some(0)
        } else if live.is_some() && download_speed > 0 {
            Some(remaining.div_ceil(download_speed))
        } else {
            None
        },
    }
}

/// Why a torrent is in the `error` status.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TorrentError {
    pub message: String,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TorrentSummary {
    /// Stable id: the lowercase hex BitTorrent v1 info hash. Survives restarts.
    pub id: String,
    /// Same value as `id` today; kept separate so the id scheme can change later.
    pub info_hash: String,
    /// `null` for a magnet without a display name until its metadata arrives.
    pub name: Option<String>,
    pub status: TorrentStatus,
    /// `null` until metadata is known.
    pub total_bytes: Option<u64>,
    pub stats: TorrentStatistics,
    /// Folder the torrent's files are written under. `null` until metadata is known.
    pub download_directory: Option<String>,
    /// Milliseconds since the Unix epoch. `null` for torrents restored from a previous run.
    pub added_at_unix_ms: Option<u64>,
    pub error: Option<TorrentError>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TorrentFile {
    /// Path relative to the torrent's `downloadDirectory`.
    pub path: String,
    pub size_bytes: u64,
    /// `null` while files are being checked or the torrent is in error.
    pub downloaded_bytes: Option<u64>,
}

/// Peer counts for one torrent, straight from librqbit. Only present while live.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PeerStatistics {
    pub connected: u32,
    pub connecting: u32,
    pub queued: u32,
    pub seen: u32,
    pub dead: u32,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TorrentDetails {
    pub summary: TorrentSummary,
    /// Empty until metadata is known.
    pub files: Vec<TorrentFile>,
    pub peers: Option<PeerStatistics>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum EngineState {
    Initialising,
    Ready,
    Failed,
    Stopped,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TorrentEngineStatus {
    pub state: EngineState,
    /// Set when `state` is `failed`.
    pub error: Option<String>,
    pub dht_enabled: bool,
    /// TCP port accepting incoming peer connections, if listening.
    pub listen_port: Option<u16>,
    pub persistence_enabled: bool,
    pub torrent_count: usize,
}

/// Totals across the whole session, from librqbit's session counters.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GlobalStatistics {
    pub download_speed_bytes_per_sec: u64,
    pub upload_speed_bytes_per_sec: u64,
    /// Bytes fetched from peers since the app started.
    pub session_downloaded_bytes: u64,
    /// Bytes uploaded to peers since the app started.
    pub session_uploaded_bytes: u64,
    pub connected_peers: u32,
    pub torrent_count: usize,
    /// Torrents that are `downloading` or `seeding`.
    pub active_torrent_count: usize,
}

/// Payload of the `torrents:update` event.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TorrentsUpdate {
    pub engine: TorrentEngineStatus,
    pub torrents: Vec<TorrentSummary>,
    /// `null` until the engine is ready.
    pub global: Option<GlobalStatistics>,
}

/// `deny_unknown_fields` rejects misspelled or unexpected keys instead of ignoring them.
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct TorrentAddRequest {
    pub magnet: String,
    /// Add without starting. Defaults to `false`.
    #[serde(default)]
    pub paused: bool,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct TorrentRemoveRequest {
    pub id: String,
    /// Also delete downloaded files. Defaults to `false`: files are kept.
    #[serde(default)]
    pub delete_files: bool,
}

#[cfg(test)]
mod tests {
    use super::*;

    fn stats(state: TorrentStatsState, progress: u64, total: u64) -> TorrentStats {
        TorrentStats {
            state,
            file_progress: vec![],
            error: None,
            progress_bytes: progress,
            uploaded_bytes: 0,
            total_bytes: total,
            finished: total > 0 && progress == total,
            live: None,
        }
    }

    #[test]
    fn maps_every_engine_state() {
        use TorrentStatsState as S;
        let cases = [
            (
                S::Initializing { paused: false },
                false,
                TorrentStatus::CheckingFiles,
            ),
            (
                S::Initializing { paused: true },
                false,
                TorrentStatus::CheckingFiles,
            ),
            (S::Live, false, TorrentStatus::Downloading),
            (S::Live, true, TorrentStatus::Seeding),
            (S::Paused, false, TorrentStatus::Paused),
            (S::Paused, true, TorrentStatus::Completed),
            (S::Error, false, TorrentStatus::Error),
        ];
        for (state, finished, expected) in cases {
            assert_eq!(map_status(state, finished), expected);
        }
    }

    #[test]
    fn live_statistics_convert_units_and_derive_eta() {
        let mut s = stats(TorrentStatsState::Live, 250, 1000 + 2 * 1024 * 1024);
        s.uploaded_bytes = 7;
        // The live-stats type is not exported by librqbit, so let inference build it.
        let live = s.live.insert(Default::default());
        live.download_speed.mbps = 1.0; // librqbit speeds are MiB/s
        live.upload_speed.mbps = 0.5;
        live.snapshot.peer_stats.live = 3;

        let out = statistics_from(&s);
        assert_eq!(out.download_speed_bytes_per_sec, 1024 * 1024);
        assert_eq!(out.upload_speed_bytes_per_sec, 512 * 1024);
        assert_eq!(out.connected_peers, 3);
        assert_eq!(out.downloaded_bytes, 250);
        assert_eq!(out.uploaded_bytes, 7);
        // remaining = 750 + 2 MiB at 1 MiB/s -> rounds up to 3 seconds
        assert_eq!(out.eta_seconds, Some(3));
    }

    #[test]
    fn unknown_eta_is_null_not_zero() {
        // Live but stalled: speed is zero, so the ETA is unknown.
        let mut stalled = stats(TorrentStatsState::Live, 10, 100);
        stalled.live = Some(Default::default());
        assert_eq!(statistics_from(&stalled).eta_seconds, None);

        // Paused part-way: unknown.
        let paused = stats(TorrentStatsState::Paused, 10, 100);
        assert_eq!(statistics_from(&paused).eta_seconds, None);

        // Finished: genuinely zero.
        let done = stats(TorrentStatsState::Paused, 100, 100);
        assert_eq!(statistics_from(&done).eta_seconds, Some(0));
    }

    #[test]
    fn progress_is_null_when_total_is_unknown() {
        let unknown = stats(TorrentStatsState::Error, 0, 0);
        assert_eq!(statistics_from(&unknown).progress_percent, None);

        let half = stats(TorrentStatsState::Paused, 50, 100);
        assert_eq!(statistics_from(&half).progress_percent, Some(50.0));
    }

    #[test]
    fn dtos_serialize_with_documented_names() {
        let summary = TorrentSummary {
            id: "aa".into(),
            info_hash: "aa".into(),
            name: None,
            status: TorrentStatus::FetchingMetadata,
            total_bytes: None,
            stats: TorrentStatistics::default(),
            download_directory: None,
            added_at_unix_ms: Some(5),
            error: None,
        };
        let json = serde_json::to_value(&summary).unwrap();
        assert_eq!(json["status"], "fetchingMetadata");
        assert_eq!(json["infoHash"], "aa");
        assert_eq!(json["addedAtUnixMs"], 5);
        assert!(json["totalBytes"].is_null());
        assert!(json["stats"]["etaSeconds"].is_null());
        assert_eq!(json["stats"]["downloadSpeedBytesPerSec"], 0);
    }

    #[test]
    fn requests_default_to_the_safe_choice_and_reject_unknown_fields() {
        let remove: TorrentRemoveRequest = serde_json::from_str(r#"{"id":"x"}"#).unwrap();
        assert!(!remove.delete_files);

        let add: TorrentAddRequest = serde_json::from_str(r#"{"magnet":"m"}"#).unwrap();
        assert!(!add.paused);

        assert!(serde_json::from_str::<TorrentRemoveRequest>(r#"{"id":"x","path":"/"}"#).is_err());
    }
}
