//! Torrent Man backend.
//!
//! Module map (see docs/ARCHITECTURE.md):
//! - `commands` - functions the frontend may call over Tauri IPC
//! - `error`    - the single error type every command returns
//! - `logging`  - structured logging setup
//! - `torrent`  - torrent engine boundary (empty until Phase 2)

pub mod commands;
pub mod error;
pub mod logging;
pub mod torrent;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    logging::init();
    tracing::info!(version = env!("CARGO_PKG_VERSION"), "starting Torrent Man");

    tauri::Builder::default()
        // Every command the frontend can call must be listed here.
        .invoke_handler(tauri::generate_handler![commands::health::health_check])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
