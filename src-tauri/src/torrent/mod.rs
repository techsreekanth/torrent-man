//! Torrent engine boundary.
//!
//! This module owns the `librqbit::Session`. Nothing outside it may import
//! `librqbit`, so the engine stays replaceable, and nothing inside it may know
//! about Tauri windows or the UI. See docs/TORRENT_ENGINE.md.
//!
//! - `engine`     - `TorrentEngine`: the session and every operation on it
//! - `models`     - the JSON shapes (DTOs) sent to and received from the frontend
//! - `validation` - checks on untrusted input: magnets, ids, folders, deletions

mod engine;
mod models;
mod validation;

pub use engine::{EngineConfig, TorrentEngine};
pub use models::*;
