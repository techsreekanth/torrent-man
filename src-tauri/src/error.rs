//! Typed error handling.
//!
//! Rust has no exceptions. A function that can fail returns `Result<T, E>`:
//! either `Ok(value)` or `Err(error)`. `AppError` is our `E` for every command.

use serde::Serialize;

/// Every way a command can fail. `thiserror` writes the `Display` and
/// `std::error::Error` boilerplate from the `#[error("...")]` attributes.
#[derive(Debug, thiserror::Error)]
pub enum AppError {
    /// `#[from]` lets the `?` operator turn a `std::io::Error` into this variant.
    #[error("I/O error: {0}")]
    Io(#[from] std::io::Error),

    #[error("{0}")]
    Internal(String),

    #[error("the torrent engine is not ready")]
    EngineNotReady,

    /// The torrent engine (librqbit) reported a failure.
    #[error("torrent engine error: {0}")]
    Engine(String),

    #[error("invalid input: {0}")]
    InvalidInput(String),

    #[error("invalid magnet link: {0}")]
    InvalidMagnet(String),

    #[error("invalid torrent file: {0}")]
    InvalidTorrent(String),

    /// Carries the id (info hash) of the torrent that is already there.
    #[error("torrent {0} has already been added")]
    AlreadyExists(String),

    #[error("no torrent with that id")]
    TorrentNotFound,

    #[error("not possible in the torrent's current state: {0}")]
    InvalidState(String),

    #[error("invalid path: {0}")]
    InvalidPath(String),

    #[error("limit reached: {0}")]
    LimitExceeded(String),
}

impl AppError {
    /// Stable machine-readable code. The frontend switches on this, never on the message.
    pub fn code(&self) -> &'static str {
        match self {
            Self::Io(_) => "IO",
            Self::Internal(_) => "INTERNAL",
            Self::EngineNotReady => "ENGINE_NOT_READY",
            Self::Engine(_) => "ENGINE",
            Self::InvalidInput(_) => "INVALID_INPUT",
            Self::InvalidMagnet(_) => "INVALID_MAGNET",
            Self::InvalidTorrent(_) => "INVALID_TORRENT",
            Self::AlreadyExists(_) => "TORRENT_ALREADY_EXISTS",
            Self::TorrentNotFound => "TORRENT_NOT_FOUND",
            Self::InvalidState(_) => "INVALID_STATE",
            Self::InvalidPath(_) => "INVALID_PATH",
            Self::LimitExceeded(_) => "LIMIT_EXCEEDED",
        }
    }
}

/// Wire format sent to the frontend: `{ "code": "...", "message": "..." }`.
/// Must stay in sync with `IpcErrorPayload` in src/services/ipc.ts.
#[derive(Serialize)]
struct ErrorPayload<'a> {
    code: &'a str,
    message: String,
}

// Tauri requires command errors to be serializable; we choose the exact shape here.
impl Serialize for AppError {
    fn serialize<S: serde::Serializer>(&self, serializer: S) -> Result<S::Ok, S::Error> {
        ErrorPayload {
            code: self.code(),
            message: self.to_string(),
        }
        .serialize(serializer)
    }
}

/// Shorthand so commands can write `AppResult<T>` instead of `Result<T, AppError>`.
pub type AppResult<T> = Result<T, AppError>;

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn serializes_as_code_and_message() {
        let err = AppError::Internal("boom".into());
        let json = serde_json::to_value(&err).unwrap();
        assert_eq!(
            json,
            serde_json::json!({ "code": "INTERNAL", "message": "boom" })
        );
    }

    #[test]
    fn torrent_errors_serialize_with_stable_codes() {
        let err = AppError::AlreadyExists("abc".into());
        assert_eq!(
            serde_json::to_value(&err).unwrap(),
            serde_json::json!({
                "code": "TORRENT_ALREADY_EXISTS",
                "message": "torrent abc has already been added"
            })
        );
        assert_eq!(AppError::TorrentNotFound.code(), "TORRENT_NOT_FOUND");
        assert_eq!(AppError::EngineNotReady.code(), "ENGINE_NOT_READY");
        assert_eq!(AppError::InvalidMagnet("x".into()).code(), "INVALID_MAGNET");
        assert_eq!(
            AppError::InvalidTorrent("x".into()).code(),
            "INVALID_TORRENT"
        );
        assert_eq!(AppError::InvalidPath("x".into()).code(), "INVALID_PATH");
    }

    #[test]
    fn io_errors_convert_with_question_mark() {
        fn fails() -> AppResult<()> {
            Err(std::io::Error::other("disk"))?;
            Ok(())
        }
        assert_eq!(fails().unwrap_err().code(), "IO");
    }
}
