//! Torrent Man backend.
//!
//! Module map (see docs/ARCHITECTURE.md):
//! - `commands` - functions the frontend may call over Tauri IPC
//! - `events`   - events the backend pushes to the frontend
//! - `error`    - the single error type every command returns
//! - `logging`  - structured logging setup
//! - `torrent`  - the torrent engine (the only module that uses librqbit)

pub mod commands;
pub mod error;
pub mod events;
pub mod logging;
pub mod torrent;

use tauri::Manager;

use torrent::{EngineConfig, TorrentEngine};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    logging::init();
    tracing::info!(version = env!("CARGO_PKG_VERSION"), "starting Torrent Man");

    tauri::Builder::default()
        // Used from Rust only (native file/folder pickers). The webview gets no dialog permission.
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            let config =
                EngineConfig::production(app.path().app_data_dir()?, app.path().download_dir()?);
            let engine = TorrentEngine::new(config);
            // `manage` stores the engine so commands can borrow it as `State<TorrentEngine>`.
            app.manage(engine.clone());

            // Starting the session is slow, so it runs in the background and the window opens at once.
            let starting = engine.clone();
            tauri::async_runtime::spawn(async move { starting.start().await });
            events::spawn_stats_emitter(app.handle().clone(), engine);
            Ok(())
        })
        // Every command the frontend can call must be listed here.
        .invoke_handler(tauri::generate_handler![
            commands::health::health_check,
            commands::torrents::get_engine_status,
            commands::torrents::add_magnet,
            commands::torrents::add_torrent_file,
            commands::torrents::list_torrents,
            commands::torrents::get_torrent_details,
            commands::torrents::pause_torrent,
            commands::torrents::resume_torrent,
            commands::torrents::remove_torrent,
            commands::torrents::get_global_statistics,
            commands::torrents::get_download_directory,
            commands::torrents::set_download_directory,
        ])
        .build(tauri::generate_context!())
        .expect("error while building tauri application")
        .run(|app, event| {
            // Runs once, after the last window closed: stop the session cleanly.
            if let tauri::RunEvent::Exit = event
                && let Some(engine) = app.try_state::<TorrentEngine>()
            {
                tauri::async_runtime::block_on(engine.shutdown());
            }
        });
}
