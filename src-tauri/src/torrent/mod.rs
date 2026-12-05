//! Torrent engine boundary. Intentionally empty in Phase 1.
//!
//! From Phase 2 this module owns the `librqbit::Session`. Nothing outside this
//! module may import `librqbit` directly, so the engine stays replaceable.

// Keeps the dependency linked (and compatibility-checked) until Phase 2 uses it for real.
use librqbit as _;

#[cfg(test)]
mod tests {
    /// Compatibility check: proves librqbit compiles and links with our toolchain
    /// and feature flags. Pure parsing, no network or disk access.
    #[test]
    fn librqbit_links_and_parses_a_magnet() {
        let magnet = "magnet:?xt=urn:btih:dd8255ecdc7ca55fb0bbf81323d87062db1f6d1c&dn=test";
        let parsed = librqbit::Magnet::parse(magnet).unwrap();
        assert!(parsed.as_id20().is_some());
    }
}
