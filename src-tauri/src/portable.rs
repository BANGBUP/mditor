//! Where mditor keeps its own data: next to the exe when possible (portable),
//! otherwise %APPDATA%\mditor.

use serde::Serialize;
use std::path::{Path, PathBuf};

pub const SETTINGS_FILE: &str = "mditor.settings.json";
pub const WEBVIEW_DIR: &str = "mditor.data";

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct DataLocation {
    pub dir: PathBuf,
    pub portable: bool,
}

impl DataLocation {
    pub fn settings_file(&self) -> PathBuf {
        self.dir.join(SETTINGS_FILE)
    }
    pub fn webview_dir(&self) -> PathBuf {
        self.dir.join(WEBVIEW_DIR)
    }
}

pub fn is_writable(dir: &Path) -> bool {
    let probe = dir.join(format!(".mditor-write-test-{}", std::process::id()));
    match std::fs::write(&probe, b"") {
        Ok(()) => {
            let _ = std::fs::remove_file(&probe);
            true
        }
        Err(_) => false,
    }
}

/// Picks the exe folder when writable, else the fallback folder.
pub fn resolve(exe_dir: &Path, fallback: &Path) -> DataLocation {
    if is_writable(exe_dir) {
        return DataLocation { dir: exe_dir.to_path_buf(), portable: true };
    }
    let _ = std::fs::create_dir_all(fallback);
    DataLocation { dir: fallback.to_path_buf(), portable: false }
}

pub fn current() -> DataLocation {
    let exe_dir = std::env::current_exe()
        .ok()
        .and_then(|p| p.parent().map(Path::to_path_buf))
        .unwrap_or_else(|| PathBuf::from("."));
    let fallback = std::env::var_os("APPDATA")
        .map(PathBuf::from)
        .unwrap_or_else(std::env::temp_dir)
        .join("mditor");
    resolve(&exe_dir, &fallback)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn prefers_writable_exe_dir() {
        let exe = tempfile::tempdir().unwrap();
        let fallback = tempfile::tempdir().unwrap();
        let loc = resolve(exe.path(), fallback.path());
        assert!(loc.portable);
        assert_eq!(loc.settings_file(), exe.path().join(SETTINGS_FILE));
        assert_eq!(loc.webview_dir(), exe.path().join(WEBVIEW_DIR));
        assert_eq!(std::fs::read_dir(exe.path()).unwrap().count(), 0, "probe file left behind");
    }

    #[test]
    fn falls_back_when_exe_dir_unwritable() {
        let fallback = tempfile::tempdir().unwrap();
        let target = fallback.path().join("mditor");
        let loc = resolve(Path::new("Z:/no/such/dir"), &target);
        assert!(!loc.portable);
        assert!(target.is_dir());
    }

    #[test]
    fn current_returns_some_location() {
        assert!(!current().dir.as_os_str().is_empty());
    }
}
