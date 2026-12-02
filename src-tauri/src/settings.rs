//! Settings stored as JSON in the data folder (next to the exe when portable).

use crate::error::AppResult;
use crate::fs::atomic_write::write_atomic;
use serde::{Deserialize, Serialize};
use std::path::Path;

pub const SETTINGS_VERSION: u32 = 1;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Theme {
    Light,
    Dark,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Settings {
    pub version: u32,
    pub remote_images: bool,
    pub theme: Theme,
}

impl Default for Settings {
    fn default() -> Self {
        Settings { version: SETTINGS_VERSION, remote_images: true, theme: Theme::Light }
    }
}

/// Missing file → defaults. Corrupt file → kept as `.bak`, defaults returned.
pub fn load(path: &Path) -> Settings {
    let Ok(raw) = std::fs::read_to_string(path) else {
        return Settings::default();
    };
    match serde_json::from_str::<Settings>(&raw) {
        Ok(s) => Settings { version: SETTINGS_VERSION, ..s },
        Err(_) => {
            let _ = std::fs::rename(path, path.with_extension("json.bak"));
            Settings::default()
        }
    }
}

pub fn save(path: &Path, settings: &Settings) -> AppResult<()> {
    let json = serde_json::to_vec_pretty(settings).map_err(|e| crate::error::AppError::Invalid(e.to_string()))?;
    write_atomic(path, &json)?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn defaults_when_missing() {
        let dir = tempfile::tempdir().unwrap();
        assert_eq!(load(&dir.path().join("none.json")), Settings::default());
    }

    #[test]
    fn saves_and_loads() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("s.json");
        let s = Settings { remote_images: false, theme: Theme::Dark, ..Settings::default() };
        save(&path, &s).unwrap();
        assert_eq!(load(&path), s);
    }

    #[test]
    fn fills_missing_fields_and_backs_up_corrupt_files() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("s.json");
        std::fs::write(&path, r#"{"theme":"dark"}"#).unwrap();
        assert_eq!(load(&path), Settings { theme: Theme::Dark, ..Settings::default() });
        std::fs::write(&path, "{broken").unwrap();
        assert_eq!(load(&path), Settings::default());
        assert!(dir.path().join("s.json.bak").exists());
    }
}
