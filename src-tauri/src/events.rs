//! Backend-to-frontend events.
//!
//! One background task pushes a `torrents:update` event about once a second, and
//! only when something actually changed, so an idle app sends nothing.

use std::time::Duration;

use tauri::{AppHandle, Emitter};
use tokio::time::MissedTickBehavior;

use crate::torrent::TorrentEngine;

pub const TORRENTS_UPDATE_EVENT: &str = "torrents:update";
const UPDATE_INTERVAL: Duration = Duration::from_secs(1);

/// Starts the single statistics worker. Call once, from app setup. The worker
/// ends by itself when the engine shuts down.
pub fn spawn_stats_emitter(app: AppHandle, engine: TorrentEngine) {
    tauri::async_runtime::spawn(async move {
        let mut ticker = tokio::time::interval(UPDATE_INTERVAL);
        // If the app was busy or asleep, do not fire a burst of catch-up ticks.
        ticker.set_missed_tick_behavior(MissedTickBehavior::Skip);
        let mut last_sent = None;

        loop {
            // `select!` waits for whichever happens first: the next tick or shutdown.
            tokio::select! {
                _ = engine.stopped() => break,
                _ = ticker.tick() => {}
            }
            let update = engine.snapshot();
            if last_sent.as_ref() == Some(&update) {
                continue;
            }
            // Keep the previous snapshot when the emit fails so the next tick retries.
            // The ready transition is sent only once; dropping it would leave the UI waiting.
            if let Err(error) = app.emit(TORRENTS_UPDATE_EVENT, &update) {
                tracing::warn!(%error, "could not emit torrents:update");
                continue;
            }
            last_sent = Some(update);
        }
        tracing::debug!("statistics worker stopped");
    });
}
