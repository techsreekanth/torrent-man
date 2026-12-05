//! Checks on untrusted input. Everything here is a plain function with no engine
//! state, so it can be unit-tested without a network or a session.

use std::path::{Component, Path, PathBuf};
use std::str::FromStr;

use librqbit::Magnet;
use librqbit::dht::Id20;

use crate::error::{AppError, AppResult};

/// Real magnets are a few hundred bytes; this leaves room for long tracker lists.
pub const MAX_MAGNET_LEN: usize = 8 * 1024;
/// Largest `.torrent` file we will read into memory.
pub const MAX_TORRENT_FILE_BYTES: u64 = 32 * 1024 * 1024;
const MAX_NAME_CHARS: usize = 255;

#[derive(Debug)]
pub struct ValidMagnet {
    pub info_hash: Id20,
    pub name: Option<String>,
    /// The trimmed link, safe to hand to librqbit.
    pub link: String,
}

pub fn validate_magnet(input: &str) -> AppResult<ValidMagnet> {
    let link = input.trim();
    if link.is_empty() {
        return Err(AppError::InvalidMagnet("the link is empty".into()));
    }
    if link.len() > MAX_MAGNET_LEN {
        return Err(AppError::InvalidMagnet(format!(
            "longer than {MAX_MAGNET_LEN} bytes"
        )));
    }
    // librqbit would also accept http(s) URLs and download them. We never want the
    // webview to make the backend fetch arbitrary URLs, so only `magnet:` gets through.
    let is_magnet = link
        .get(..8)
        .is_some_and(|p| p.eq_ignore_ascii_case("magnet:?"));
    if !is_magnet {
        return Err(AppError::InvalidMagnet(
            "it must start with \"magnet:?\"".into(),
        ));
    }
    let magnet = Magnet::parse(link).map_err(|e| AppError::InvalidMagnet(format!("{e:#}")))?;
    let info_hash = magnet.as_id20().ok_or_else(|| {
        AppError::InvalidMagnet(
            "no BitTorrent v1 info hash (v2-only magnets are unsupported)".into(),
        )
    })?;
    // The display name is attacker-controlled text: keep it short and printable.
    let name = magnet
        .name
        .map(|n| {
            n.chars()
                .filter(|c| !c.is_control())
                .take(MAX_NAME_CHARS)
                .collect::<String>()
        })
        .filter(|n| !n.trim().is_empty());

    Ok(ValidMagnet {
        info_hash,
        name,
        link: link.to_owned(),
    })
}

/// A torrent id is exactly 40 hex characters (the v1 info hash).
pub fn parse_torrent_id(id: &str) -> AppResult<Id20> {
    if id.len() != 40 || !id.bytes().all(|b| b.is_ascii_hexdigit()) {
        return Err(AppError::InvalidInput(
            "a torrent id is 40 hexadecimal characters".into(),
        ));
    }
    Id20::from_str(id).map_err(|e| AppError::InvalidInput(format!("{e:#}")))
}

/// Sub-folder for a torrent inside the download directory.
///
/// Single-file torrents go straight into the download directory (`None`).
/// Multi-file torrents get a folder named after the torrent, but only if that
/// name is one ordinary path component: no `..`, no `/`, not absolute.
pub fn torrent_subfolder(
    name: Option<&str>,
    file_count: usize,
    info_hash_hex: &str,
) -> AppResult<Option<PathBuf>> {
    if file_count < 2 {
        return Ok(None);
    }
    let name = match name {
        Some(n) if !n.trim().is_empty() => n,
        _ => return Ok(Some(PathBuf::from(info_hash_hex))),
    };
    let mut components = Path::new(name).components();
    match (components.next(), components.next()) {
        (Some(Component::Normal(_)), None) => Ok(Some(PathBuf::from(name))),
        _ => Err(AppError::InvalidTorrent(
            "the torrent name is not a safe folder name".into(),
        )),
    }
}

/// Accepts an existing, writable directory given as an absolute path and returns
/// its canonical form (symlinks resolved).
pub fn validate_download_dir(path: &Path) -> AppResult<PathBuf> {
    if !path.is_absolute() {
        return Err(AppError::InvalidPath(
            "the download folder must be an absolute path".into(),
        ));
    }
    let canonical = path.canonicalize().map_err(|e| {
        AppError::InvalidPath(format!("the download folder is not accessible: {e}"))
    })?;
    if !canonical.is_dir() {
        return Err(AppError::InvalidPath(
            "the download folder is not a directory".into(),
        ));
    }
    if canonical.parent().is_none() {
        return Err(AppError::InvalidPath(
            "the filesystem root cannot be the download folder".into(),
        ));
    }
    // Permission bits do not tell the whole story (ACLs, read-only volumes), so try a real write.
    let probe = canonical.join(format!(".torrent-man-write-test-{}", std::process::id()));
    std::fs::write(&probe, b"")
        .map_err(|e| AppError::InvalidPath(format!("the download folder is not writable: {e}")))?;
    let _ = std::fs::remove_file(&probe);
    Ok(canonical)
}

/// Guard run before the engine is allowed to delete a torrent's files.
///
/// librqbit only deletes the files listed in the torrent, relative to the torrent's
/// folder. The remaining danger is a symlinked directory inside that folder, which
/// would redirect a deletion to somewhere else on disk. So every listed file must
/// be a plain relative path and must really live inside the torrent's folder.
pub fn validate_deletion(output_folder: &Path, files: &[PathBuf]) -> AppResult<()> {
    let refuse = |why: String| AppError::InvalidPath(format!("refusing to delete files: {why}"));

    if !output_folder.is_absolute() {
        return Err(refuse("the torrent folder is not an absolute path".into()));
    }
    let Ok(root) = output_folder.canonicalize() else {
        return Ok(()); // The folder is gone, so there is nothing to delete.
    };
    if root.parent().is_none() {
        return Err(refuse("the torrent folder is the filesystem root".into()));
    }
    for file in files {
        if !file.components().all(|c| matches!(c, Component::Normal(_))) {
            return Err(refuse(format!(
                "{} is not a plain relative path",
                file.display()
            )));
        }
        // Check the containing directory: the file itself may not exist yet, and a
        // symlink in the last position is removed as a link, never followed.
        let Some(parent) = root.join(file).parent().map(Path::to_path_buf) else {
            continue;
        };
        if let Ok(real_parent) = parent.canonicalize()
            && !real_parent.starts_with(&root)
        {
            return Err(refuse(format!(
                "{} is outside the torrent folder",
                file.display()
            )));
        }
    }
    Ok(())
}

#[cfg(test)]
pub(crate) mod testing {
    use std::path::{Path, PathBuf};
    use std::sync::atomic::{AtomicU32, Ordering};

    /// A unique temporary directory, deleted when the value is dropped.
    pub struct TempDir(PathBuf);

    impl TempDir {
        pub fn new() -> Self {
            static NEXT: AtomicU32 = AtomicU32::new(0);
            let name = format!(
                "torrent-man-test-{}-{}",
                std::process::id(),
                NEXT.fetch_add(1, Ordering::Relaxed)
            );
            let path = std::env::temp_dir().join(name);
            std::fs::create_dir_all(&path).unwrap();
            // Canonical, because macOS's temp dir is itself behind a symlink.
            Self(path.canonicalize().unwrap())
        }

        pub fn path(&self) -> &Path {
            &self.0
        }
    }

    impl Drop for TempDir {
        fn drop(&mut self) {
            let _ = std::fs::remove_dir_all(&self.0);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::testing::TempDir;
    use super::*;

    const HASH: &str = "dd8255ecdc7ca55fb0bbf81323d87062db1f6d1c";

    #[test]
    fn accepts_a_valid_magnet_and_extracts_hash_and_name() {
        let m = validate_magnet(&format!("  magnet:?xt=urn:btih:{HASH}&dn=Some+File  ")).unwrap();
        assert_eq!(m.info_hash.as_string(), HASH);
        assert_eq!(m.name.as_deref(), Some("Some File"));
        assert!(m.link.starts_with("magnet:?"));
    }

    #[test]
    fn the_same_torrent_always_yields_the_same_canonical_id() {
        // Upper-case hex, base32 and extra parameters all identify one torrent.
        let hex = validate_magnet(&format!("magnet:?xt=urn:btih:{}", HASH.to_uppercase())).unwrap();
        let extra = validate_magnet(&format!(
            "MAGNET:?dn=x&tr=udp%3A%2F%2Ft.example%3A1&xt=urn:btih:{HASH}"
        ))
        .unwrap();
        let base32 =
            validate_magnet("magnet:?xt=urn:btih:3WBFL3G4PSSV7MF37AJSHWDQMLNR63I4").unwrap();
        assert_eq!(hex.info_hash, extra.info_hash);
        assert_eq!(hex.info_hash, base32.info_hash);
    }

    #[test]
    fn rejects_malformed_magnets() {
        let too_long = format!(
            "magnet:?xt=urn:btih:{HASH}&dn={}",
            "a".repeat(MAX_MAGNET_LEN)
        );
        let bad = [
            "",
            "   ",
            "not a magnet",
            HASH,                               // bare hash: not a link
            "https://example.com/file.torrent", // must never trigger an HTTP fetch
            "magnet:?dn=no-hash",
            "magnet:?xt=urn:btih:tooshort",
            "magnet:?xt=urn:btih:zz8255ecdc7ca55fb0bbf81323d87062db1f6d1c",
            too_long.as_str(),
        ];
        for input in bad {
            let err = validate_magnet(input).unwrap_err();
            assert_eq!(err.code(), "INVALID_MAGNET", "input: {:.40}", input);
        }
    }

    #[test]
    fn magnet_names_are_cleaned() {
        let m = validate_magnet(&format!("magnet:?xt=urn:btih:{HASH}&dn=a%00b%0Ac")).unwrap();
        assert_eq!(m.name.as_deref(), Some("abc"));
        let long = validate_magnet(&format!(
            "magnet:?xt=urn:btih:{HASH}&dn={}",
            "n".repeat(600)
        ));
        assert_eq!(long.unwrap().name.unwrap().chars().count(), 255);
    }

    #[test]
    fn torrent_ids_must_be_forty_hex_characters() {
        assert_eq!(parse_torrent_id(HASH).unwrap().as_string(), HASH);
        assert_eq!(
            parse_torrent_id(&HASH.to_uppercase()).unwrap().as_string(),
            HASH
        );
        for bad in [
            "",
            "1",
            "../../etc/passwd",
            &HASH[..39],
            &format!("{HASH}0"),
        ] {
            assert_eq!(parse_torrent_id(bad).unwrap_err().code(), "INVALID_INPUT");
        }
    }

    #[test]
    fn subfolder_only_for_multi_file_torrents_with_safe_names() {
        assert_eq!(torrent_subfolder(Some("x"), 1, HASH).unwrap(), None);
        assert_eq!(
            torrent_subfolder(Some("Album"), 3, HASH).unwrap(),
            Some("Album".into())
        );
        assert_eq!(torrent_subfolder(None, 3, HASH).unwrap(), Some(HASH.into()));
        for evil in ["..", "../evil", "/etc", "a/b", "."] {
            let err = torrent_subfolder(Some(evil), 2, HASH).unwrap_err();
            assert_eq!(err.code(), "INVALID_TORRENT", "name: {evil}");
        }
    }

    #[test]
    fn download_dir_must_be_an_existing_writable_absolute_directory() {
        let tmp = TempDir::new();
        assert_eq!(validate_download_dir(tmp.path()).unwrap(), tmp.path());

        let file = tmp.path().join("file.txt");
        std::fs::write(&file, b"x").unwrap();
        let bad = [
            PathBuf::from("relative/dir"),
            tmp.path().join("missing"),
            file,
            PathBuf::from("/"),
        ];
        for path in bad {
            let err = validate_download_dir(&path).unwrap_err();
            assert_eq!(err.code(), "INVALID_PATH", "path: {}", path.display());
        }
        // The write probe cleans up after itself.
        assert_eq!(std::fs::read_dir(tmp.path()).unwrap().count(), 1);
    }

    #[cfg(unix)]
    #[test]
    fn download_dir_must_be_writable() {
        use std::os::unix::fs::PermissionsExt;
        let tmp = TempDir::new();
        let locked = tmp.path().join("locked");
        std::fs::create_dir(&locked).unwrap();
        std::fs::set_permissions(&locked, std::fs::Permissions::from_mode(0o555)).unwrap();
        assert_eq!(
            validate_download_dir(&locked).unwrap_err().code(),
            "INVALID_PATH"
        );
        std::fs::set_permissions(&locked, std::fs::Permissions::from_mode(0o755)).unwrap();
    }

    #[test]
    fn deletion_is_allowed_for_plain_files_inside_the_folder() {
        let tmp = TempDir::new();
        std::fs::create_dir(tmp.path().join("sub")).unwrap();
        let files = [
            PathBuf::from("a.bin"),
            PathBuf::from("sub/b.bin"),
            PathBuf::from("new/c.bin"),
        ];
        validate_deletion(tmp.path(), &files).unwrap();
        // A folder that no longer exists has nothing to delete.
        validate_deletion(&tmp.path().join("gone"), &files).unwrap();
    }

    #[test]
    fn deletion_is_refused_for_unsafe_paths() {
        let tmp = TempDir::new();
        let refused = |folder: &Path, file: &str| {
            let err = validate_deletion(folder, &[PathBuf::from(file)]).unwrap_err();
            assert_eq!(err.code(), "INVALID_PATH", "file: {file}");
        };
        refused(tmp.path(), "../outside.bin");
        refused(tmp.path(), "/etc/hosts");
        refused(tmp.path(), "a/../../b");
        refused(Path::new("relative"), "a.bin");
        refused(Path::new("/"), "a.bin");
    }

    #[cfg(unix)]
    #[test]
    fn deletion_is_refused_through_a_symlinked_directory() {
        let tmp = TempDir::new();
        let torrent_dir = tmp.path().join("torrent");
        let elsewhere = tmp.path().join("elsewhere");
        std::fs::create_dir_all(&torrent_dir).unwrap();
        std::fs::create_dir_all(&elsewhere).unwrap();
        std::fs::write(elsewhere.join("precious.txt"), b"keep me").unwrap();
        std::os::unix::fs::symlink(&elsewhere, torrent_dir.join("link")).unwrap();

        let err =
            validate_deletion(&torrent_dir, &[PathBuf::from("link/precious.txt")]).unwrap_err();
        assert_eq!(err.code(), "INVALID_PATH");
    }
}
