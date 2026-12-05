//! Torrent commands. Thin on purpose: each one hands off to `TorrentEngine`.
//!
//! `State<'_, TorrentEngine>` is Tauri's "managed state": the one engine created
//! in `lib.rs`, lent to every command that asks for it.
//!
//! The two commands that touch user-chosen paths open a native picker from Rust.
//! The webview never sends a filesystem path, so it cannot point the backend at
//! an arbitrary file or folder.

use std::path::PathBuf;

use tauri::{State, Window};
use tauri_plugin_dialog::DialogExt;

use crate::error::{AppError, AppResult};
use crate::torrent::{
    GlobalStatistics, TorrentAddRequest, TorrentDetails, TorrentEngine, TorrentEngineStatus,
    TorrentRemoveRequest, TorrentSummary,
};

#[tauri::command]
pub async fn get_engine_status(engine: State<'_, TorrentEngine>) -> AppResult<TorrentEngineStatus> {
    Ok(engine.status())
}

#[tauri::command]
pub async fn add_magnet(
    engine: State<'_, TorrentEngine>,
    request: TorrentAddRequest,
) -> AppResult<TorrentSummary> {
    engine.add_magnet(request).await
}

/// Opens a native file picker for a `.torrent` file. Resolves with `null` if the
/// user cancels.
#[tauri::command]
pub async fn add_torrent_file(
    window: Window,
    engine: State<'_, TorrentEngine>,
    paused: Option<bool>,
) -> AppResult<Option<TorrentSummary>> {
    let Some(path) = pick(&window, Pick::TorrentFile).await? else {
        return Ok(None);
    };
    engine
        .add_torrent_path(&path, paused.unwrap_or(false))
        .await
        .map(Some)
}

#[tauri::command]
pub async fn list_torrents(engine: State<'_, TorrentEngine>) -> AppResult<Vec<TorrentSummary>> {
    engine.list()
}

#[tauri::command]
pub async fn get_torrent_details(
    engine: State<'_, TorrentEngine>,
    id: String,
) -> AppResult<TorrentDetails> {
    engine.details(&id)
}

#[tauri::command]
pub async fn pause_torrent(
    engine: State<'_, TorrentEngine>,
    id: String,
) -> AppResult<TorrentSummary> {
    engine.pause(&id).await
}

#[tauri::command]
pub async fn resume_torrent(
    engine: State<'_, TorrentEngine>,
    id: String,
) -> AppResult<TorrentSummary> {
    engine.resume(&id).await
}

#[tauri::command]
pub async fn remove_torrent(
    engine: State<'_, TorrentEngine>,
    request: TorrentRemoveRequest,
) -> AppResult<()> {
    engine.remove(request).await
}

#[tauri::command]
pub async fn get_global_statistics(
    engine: State<'_, TorrentEngine>,
) -> AppResult<GlobalStatistics> {
    engine.global_statistics()
}

#[tauri::command]
pub async fn get_download_directory(engine: State<'_, TorrentEngine>) -> AppResult<String> {
    Ok(engine.download_dir().to_string_lossy().into_owned())
}

/// Opens a native folder picker and saves the choice. Resolves with the new
/// folder, or `null` if the user cancels.
#[tauri::command]
pub async fn set_download_directory(
    window: Window,
    engine: State<'_, TorrentEngine>,
) -> AppResult<Option<String>> {
    let Some(path) = pick(&window, Pick::Folder).await? else {
        return Ok(None);
    };
    let dir = engine.set_download_dir(&path).await?;
    Ok(Some(dir.to_string_lossy().into_owned()))
}

enum Pick {
    TorrentFile,
    Folder,
}

/// Shows a native picker without blocking: the dialog calls us back on another
/// thread, and a one-shot channel carries the answer to this async function.
async fn pick(window: &Window, what: Pick) -> AppResult<Option<PathBuf>> {
    let (tx, rx) = tokio::sync::oneshot::channel();
    let dialog = window.dialog().file().set_parent(window);
    let reply = move |picked| {
        let _ = tx.send(picked);
    };
    match what {
        Pick::TorrentFile => dialog
            .add_filter("Torrent files", &["torrent"])
            .pick_file(reply),
        Pick::Folder => dialog.pick_folder(reply),
    }
    let picked = rx
        .await
        .map_err(|_| AppError::Internal("the dialog closed unexpectedly".into()))?;
    picked
        .map(|file| {
            file.into_path()
                .map_err(|e| AppError::InvalidPath(e.to_string()))
        })
        .transpose()
}
