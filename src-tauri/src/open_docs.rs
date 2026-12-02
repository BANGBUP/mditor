//! Which window shows which file: a file is open in at most one window, so two
//! windows can never overwrite each other's saves.

use crate::scope::normalize;
use std::collections::HashMap;
use std::path::Path;
use std::sync::Mutex;

#[derive(Default)]
pub struct OpenDocs {
    by_file: Mutex<HashMap<String, String>>,
}

fn key(path: &Path) -> String {
    let s = normalize(path).to_string_lossy().into_owned();
    if cfg!(windows) { s.to_lowercase() } else { s }
}

impl OpenDocs {
    /// The other window that already shows this file, if any.
    pub fn owner_other_than(&self, path: &Path, window: &str) -> Option<String> {
        self.by_file.lock().expect("open docs").get(&key(path)).filter(|w| *w != window).cloned()
    }

    pub fn owner(&self, path: &Path) -> Option<String> {
        self.by_file.lock().expect("open docs").get(&key(path)).cloned()
    }

    /// Records that `window` now shows `path` (and nothing else).
    pub fn claim(&self, window: &str, path: &Path) {
        let mut map = self.by_file.lock().expect("open docs");
        map.retain(|_, w| w != window);
        map.insert(key(path), window.to_owned());
    }

    pub fn release_window(&self, window: &str) {
        self.by_file.lock().expect("open docs").retain(|_, w| w != window);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn one_window_per_file() {
        let docs = OpenDocs::default();
        let a = std::env::temp_dir().join("A.md");
        docs.claim("doc-1", &a);
        assert_eq!(docs.owner_other_than(&a, "doc-2"), Some("doc-1".into()));
        assert_eq!(docs.owner_other_than(&a, "doc-1"), None);
        if cfg!(windows) {
            assert_eq!(docs.owner(&std::env::temp_dir().join("a.MD")), Some("doc-1".into()));
        }
        let b = std::env::temp_dir().join("b.md");
        docs.claim("doc-1", &b);
        assert_eq!(docs.owner(&a), None, "save-as moves the claim");
        docs.release_window("doc-1");
        assert_eq!(docs.owner(&b), None);
    }
}
