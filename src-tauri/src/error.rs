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
}

impl AppError {
    /// Stable machine-readable code. The frontend switches on this, never on the message.
    pub fn code(&self) -> &'static str {
        match self {
            Self::Io(_) => "IO",
            Self::Internal(_) => "INTERNAL",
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
    fn io_errors_convert_with_question_mark() {
        fn fails() -> AppResult<()> {
            Err(std::io::Error::other("disk"))?;
            Ok(())
        }
        assert_eq!(fails().unwrap_err().code(), "IO");
    }
}
