//! Document windows: one document per window, all in one process.

use crate::links::is_markdown;
use crate::state::AppState;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU32, Ordering};
use tauri::{AppHandle, Manager, WebviewUrl, WebviewWindowBuilder};

static NEXT_WINDOW: AtomicU32 = AtomicU32::new(1);

/// Markdown files named on a command line (argv[0] and flags skipped).
pub fn files_from_args(argv: &[String], cwd: &Path) -> Vec<PathBuf> {
    argv.iter()
        .skip(1)
        .filter(|a| !a.starts_with('-'))
        .map(|a| {
            let p = PathBuf::from(a);
            if p.is_absolute() { p } else { cwd.join(p) }
        })
        .map(|p| crate::scope::normalize(&p))
        .filter(|p| is_markdown(p))
        .collect()
}

/// Only the bundled app may be shown; every other navigation is refused.
pub fn is_allowed_navigation(url: &tauri::Url) -> bool {
    let dev = cfg!(debug_assertions) && url.scheme() == "http" && url.host_str() == Some("localhost");
    dev || matches!((url.scheme(), url.host_str()), ("tauri", _) | ("http" | "https", Some("tauri.localhost")))
}

pub fn open_doc_window(app: &AppHandle, file: Option<&Path>) -> tauri::Result<()> {
    let state = app.state::<AppState>();
    if let Some(path) = file {
        state.scope.allow(path);
        if let Some(owner) = state.open_docs.owner(path) {
            crate::commands::focus_window(app, &owner);
            return Ok(());
        }
    }
    let label = format!("doc-{}", NEXT_WINDOW.fetch_add(1, Ordering::SeqCst));
    let launch = serde_json::to_string(&file.map(|p| p.to_string_lossy().into_owned()))
        .unwrap_or_else(|_| "null".into());
    WebviewWindowBuilder::new(app, &label, WebviewUrl::App("index.html".into()))
        .title("mditor")
        .inner_size(1040.0, 780.0)
        .min_inner_size(420.0, 320.0)
        .data_directory(state.location.webview_dir())
        .initialization_script(format!("window.__MDITOR_LAUNCH__ = {launch};"))
        .on_navigation(is_allowed_navigation)
        .build()?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_markdown_args() {
        let cwd = std::env::temp_dir();
        let argv = vec!["mditor.exe".into(), "--flag".into(), "note.md".into(), "image.png".into()];
        assert_eq!(files_from_args(&argv, &cwd), vec![crate::scope::normalize(&cwd.join("note.md"))]);
    }

    #[test]
    fn navigation_policy() {
        let ok = |u: &str| is_allowed_navigation(&tauri::Url::parse(u).unwrap());
        assert!(ok("tauri://localhost/index.html"));
        assert!(ok("http://tauri.localhost/index.html"));
        assert!(!ok("https://evil.example.com/"));
        assert!(!ok("file:///C:/Windows/win.ini"));
    }
}
