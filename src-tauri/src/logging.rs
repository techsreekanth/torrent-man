//! Structured logging with `tracing`.
//!
//! Logs go to stderr only. Nothing is sent over the network (no telemetry).
//! Override the level with e.g. `TORRENT_MAN_LOG=debug` or
//! `TORRENT_MAN_LOG=torrent_man_lib=trace,librqbit=warn`.

use tracing_subscriber::EnvFilter;

const LOG_ENV_VAR: &str = "TORRENT_MAN_LOG";

pub fn init() {
    let default_level = if cfg!(debug_assertions) {
        "debug"
    } else {
        "info"
    };
    let filter =
        EnvFilter::try_from_env(LOG_ENV_VAR).unwrap_or_else(|_| EnvFilter::new(default_level));

    // `try_init` returns Err if a logger is already installed (e.g. in tests); that is fine.
    let _ = tracing_subscriber::fmt()
        .with_env_filter(filter)
        .with_writer(std::io::stderr)
        .try_init();
}
