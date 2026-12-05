//! Tauri commands: the only functions the frontend can call.
//!
//! Rules: one file per feature, every command returns `AppResult<T>`,
//! and is registered in `lib.rs` and documented in docs/IPC_CONTRACT.md.

pub mod health;
pub mod torrents;
