//! Paths the frontend may touch: only files the user explicitly chose
//! (open/save dialogs, command line, drag & drop, links followed from an allowed file).

use crate::error::{AppError, AppResult};
use std::collections::HashSet;
use std::path::{Component, Path, PathBuf};
use std::sync::Mutex;

#[derive(Default)]
pub struct AccessScope {
    files: Mutex<HashSet<PathBuf>>,
}

/// Lexically normalises a path (resolves `.` and `..`) without touching the disk,
/// so it works for files that do not exist yet. Comparison is case-insensitive on Windows.
pub fn normalize(path: &Path) -> PathBuf {
    let mut out = PathBuf::new();
    for comp in path.components() {
        match comp {
            Component::CurDir => {}
            Component::ParentDir => {
                out.pop();
            }
            other => out.push(other.as_os_str()),
        }
    }
    out
}

fn key(path: &Path) -> PathBuf {
    let norm = normalize(path);
    if cfg!(windows) {
        PathBuf::from(norm.to_string_lossy().to_lowercase())
    } else {
        norm
    }
}

impl AccessScope {
    pub fn allow(&self, path: &Path) {
        self.files.lock().expect("scope lock").insert(key(path));
    }

    pub fn contains(&self, path: &Path) -> bool {
        self.files.lock().expect("scope lock").contains(&key(path))
    }

    /// Returns the normalised path when allowed, else NotAllowed.
    pub fn check(&self, path: &str) -> AppResult<PathBuf> {
        let p = PathBuf::from(path);
        if !p.is_absolute() || !self.contains(&p) {
            return Err(AppError::NotAllowed);
        }
        Ok(normalize(&p))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn allows_only_registered_files() {
        let scope = AccessScope::default();
        let base = std::env::temp_dir().join("docs");
        scope.allow(&base.join("a.md"));
        assert!(scope.check(base.join("a.md").to_str().unwrap()).is_ok());
        assert!(scope.check(base.join("sub").join("..").join("a.md").to_str().unwrap()).is_ok());
        assert_eq!(scope.check(base.join("b.md").to_str().unwrap()).unwrap_err().code(), "not_allowed");
        assert_eq!(scope.check("relative.md").unwrap_err().code(), "not_allowed");
    }

    #[cfg(windows)]
    #[test]
    fn is_case_insensitive_on_windows() {
        let scope = AccessScope::default();
        scope.allow(Path::new("C:\\Docs\\Read.MD"));
        assert!(scope.contains(Path::new("c:\\docs\\read.md")));
    }

    #[test]
    fn normalize_resolves_dots() {
        let p = normalize(Path::new("/a/./b/../c"));
        assert_eq!(p, PathBuf::from("/a/c"));
    }
}
