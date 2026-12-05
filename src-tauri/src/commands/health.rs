use serde::Serialize;

use crate::error::AppResult;

/// Returned by `health_check`. Must stay in sync with `HealthInfo` in src/services/ipc.ts.
/// `rename_all = "camelCase"` makes the JSON keys match TypeScript naming.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct HealthInfo {
    pub app_version: &'static str,
    pub os: &'static str,
    pub arch: &'static str,
}

/// Confirms the backend is alive and reports what it is running on.
// Infallible today, but returns `AppResult` so every command shares one IPC error contract.
#[tauri::command]
#[tracing::instrument]
pub async fn health_check() -> AppResult<HealthInfo> {
    let info = HealthInfo {
        app_version: env!("CARGO_PKG_VERSION"),
        os: std::env::consts::OS,
        arch: std::env::consts::ARCH,
    };
    tracing::debug!(?info, "health check");
    Ok(info)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn reports_version_os_and_arch() {
        let info = health_check().await.unwrap();
        assert_eq!(info.app_version, env!("CARGO_PKG_VERSION"));
        assert_eq!(info.os, std::env::consts::OS);
        assert_eq!(info.arch, std::env::consts::ARCH);
    }

    #[test]
    fn serializes_with_camel_case_keys() {
        let info = HealthInfo {
            app_version: "1.2.3",
            os: "macos",
            arch: "aarch64",
        };
        assert_eq!(
            serde_json::to_value(&info).unwrap(),
            serde_json::json!({ "appVersion": "1.2.3", "os": "macos", "arch": "aarch64" })
        );
    }
}
