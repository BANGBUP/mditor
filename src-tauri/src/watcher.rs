//! Detects changes made to open documents by other programs.
//! Parent folders are watched (editors often save by rename); our own saves are
//! recognised by comparing the file hash with the last hash we read or wrote.

use crate::fs::document::hash_file;
use crate::scope::normalize;
use notify::{RecommendedWatcher, RecursiveMode};
use notify_debouncer_mini::{new_debouncer, DebounceEventResult, Debouncer};
use serde::Serialize;
use std::collections::{HashMap, HashSet};
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::Duration;

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct DocChanged {
    pub path: String,
    pub exists: bool,
}

#[derive(Debug)]
struct Watched {
    path: PathBuf,
    windows: HashSet<String>,
    known_hash: Option<String>,
}

/// Pure bookkeeping: which window watches which file, and what we last saw on disk.
#[derive(Debug, Default)]
pub struct Registry {
    files: HashMap<String, Watched>,
}

fn key(path: &Path) -> String {
    let s = normalize(path).to_string_lossy().into_owned();
    if cfg!(windows) { s.to_lowercase() } else { s }
}

impl Registry {
    /// Returns the folder to start watching if this is the first file in it.
    pub fn watch(&mut self, window: &str, path: &Path, hash: Option<String>) -> Option<PathBuf> {
        let dir = path.parent().map(Path::to_path_buf);
        let new_dir = dir.as_ref().filter(|d| !self.watches_dir(d)).cloned();
        let entry = self.files.entry(key(path)).or_insert_with(|| Watched {
            path: normalize(path),
            windows: HashSet::new(),
            known_hash: None,
        });
        entry.windows.insert(window.to_owned());
        entry.known_hash = hash;
        new_dir
    }

    pub fn set_known(&mut self, path: &Path, hash: Option<String>) {
        if let Some(w) = self.files.get_mut(&key(path)) {
            w.known_hash = hash;
        }
    }

    /// Removes a window from every file; returns folders nobody watches any more.
    pub fn unwatch_window(&mut self, window: &str) -> Vec<PathBuf> {
        let before: HashSet<PathBuf> = self.dirs();
        self.files.retain(|_, w| {
            w.windows.remove(window);
            !w.windows.is_empty()
        });
        let after = self.dirs();
        before.difference(&after).cloned().collect()
    }

    fn dirs(&self) -> HashSet<PathBuf> {
        self.files.values().filter_map(|w| w.path.parent().map(Path::to_path_buf)).collect()
    }

    fn watches_dir(&self, dir: &Path) -> bool {
        self.dirs().iter().any(|d| key(d) == key(dir))
    }

    /// For changed paths, returns (window, event) pairs for files whose content differs
    /// from what we know. `current_hash` reads the disk (injected for tests).
    pub fn changes(
        &mut self,
        paths: &[PathBuf],
        current_hash: impl Fn(&Path) -> Option<String>,
    ) -> Vec<(String, DocChanged)> {
        let keys: HashSet<String> = paths.iter().map(|p| key(p)).collect();
        let mut out = Vec::new();
        for (k, w) in self.files.iter_mut() {
            if !keys.contains(k) {
                continue;
            }
            let now = current_hash(&w.path);
            if now == w.known_hash {
                continue;
            }
            w.known_hash = now.clone();
            let event = DocChanged { path: w.path.to_string_lossy().into_owned(), exists: now.is_some() };
            out.extend(w.windows.iter().map(|win| (win.clone(), event.clone())));
        }
        out
    }
}

/// Registry plus the OS watcher.
pub struct DocWatcher {
    pub registry: Mutex<Registry>,
    debouncer: Mutex<Option<Debouncer<RecommendedWatcher>>>,
}

impl DocWatcher {
    pub fn new(on_change: impl Fn(Vec<(String, DocChanged)>) + Send + 'static) -> std::sync::Arc<Self> {
        let me = std::sync::Arc::new(DocWatcher { registry: Mutex::default(), debouncer: Mutex::new(None) });
        let weak = std::sync::Arc::downgrade(&me);
        let debouncer = new_debouncer(Duration::from_millis(300), move |res: DebounceEventResult| {
            let (Ok(events), Some(me)) = (res, weak.upgrade()) else { return };
            let paths: Vec<PathBuf> = events.into_iter().map(|e| e.path).collect();
            let changes = me.registry.lock().expect("registry").changes(&paths, hash_file);
            if !changes.is_empty() {
                on_change(changes);
            }
        })
        .ok();
        *me.debouncer.lock().expect("debouncer") = debouncer;
        me
    }

    pub fn watch(&self, window: &str, path: &Path, hash: Option<String>) {
        let new_dir = self.registry.lock().expect("registry").watch(window, path, hash);
        if let (Some(dir), Some(d)) = (new_dir, self.debouncer.lock().expect("debouncer").as_mut()) {
            let _ = d.watcher().watch(&dir, RecursiveMode::NonRecursive);
        }
    }

    pub fn set_known(&self, path: &Path, hash: Option<String>) {
        self.registry.lock().expect("registry").set_known(path, hash);
    }

    pub fn unwatch_window(&self, window: &str) {
        let gone = self.registry.lock().expect("registry").unwatch_window(window);
        if let Some(d) = self.debouncer.lock().expect("debouncer").as_mut() {
            for dir in gone {
                let _ = d.watcher().unwatch(&dir);
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn p(s: &str) -> PathBuf {
        std::env::temp_dir().join(s)
    }

    #[test]
    fn ignores_own_saves_and_reports_external_changes() {
        let mut reg = Registry::default();
        assert!(reg.watch("doc-1", &p("d/a.md"), Some("h1".into())).is_some());
        let hash = |h: &'static str| move |_: &Path| Some(h.to_string());
        assert!(reg.changes(&[p("d/a.md")], hash("h1")).is_empty(), "own content");
        let changes = reg.changes(&[p("d/a.md")], hash("h2"));
        assert_eq!(changes.len(), 1);
        assert_eq!(changes[0].0, "doc-1");
        assert!(changes[0].1.exists);
        assert!(reg.changes(&[p("d/a.md")], hash("h2")).is_empty(), "already reported");
    }

    #[test]
    fn reports_deletion_and_ignores_unrelated_files() {
        let mut reg = Registry::default();
        reg.watch("doc-1", &p("d/a.md"), Some("h1".into()));
        assert!(reg.changes(&[p("d/other.md")], |_| None).is_empty());
        let changes = reg.changes(&[p("d/a.md")], |_| None);
        assert!(!changes[0].1.exists);
    }

    #[test]
    fn set_known_marks_our_own_write() {
        let mut reg = Registry::default();
        reg.watch("doc-1", &p("d/a.md"), Some("h1".into()));
        reg.set_known(&p("d/a.md"), Some("h2".into()));
        assert!(reg.changes(&[p("d/a.md")], |_| Some("h2".into())).is_empty());
    }

    #[test]
    fn folders_are_shared_and_released() {
        let mut reg = Registry::default();
        assert!(reg.watch("doc-1", &p("d/a.md"), None).is_some());
        assert!(reg.watch("doc-2", &p("d/b.md"), None).is_none(), "same folder");
        assert!(reg.unwatch_window("doc-1").is_empty(), "doc-2 still uses the folder");
        assert_eq!(reg.unwatch_window("doc-2"), vec![normalize(&p("d"))]);
    }

    #[test]
    fn os_watcher_reports_external_write() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("w.md");
        std::fs::write(&file, b"one").unwrap();
        let (tx, rx) = std::sync::mpsc::channel();
        let watcher = DocWatcher::new(move |c| {
            let _ = tx.send(c);
        });
        watcher.watch("doc-1", &file, hash_file(&file));
        std::thread::sleep(Duration::from_millis(200));
        std::fs::write(&file, b"two").unwrap();
        let changes = rx.recv_timeout(Duration::from_secs(5)).expect("change event");
        assert_eq!(changes[0].0, "doc-1");
        watcher.unwatch_window("doc-1");
    }
}
