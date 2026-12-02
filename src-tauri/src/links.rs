//! Pure path helpers: following relative markdown links and naming pasted images.

use crate::error::{AppError, AppResult};
use crate::scope::normalize;
use std::path::{Path, PathBuf};

const MARKDOWN_EXTENSIONS: &[&str] = &["md", "markdown", "mdown", "mkd"];
pub const IMAGE_EXTENSIONS: &[&str] = &["png", "jpg", "jpeg", "gif", "webp", "bmp"];

pub fn is_markdown(path: &Path) -> bool {
    path.extension()
        .and_then(|e| e.to_str())
        .is_some_and(|e| MARKDOWN_EXTENSIONS.contains(&e.to_ascii_lowercase().as_str()))
}

fn percent_decode(s: &str) -> String {
    let bytes = s.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    let hex = |b: u8| (b as char).to_digit(16).map(|d| d as u8);
    while i < bytes.len() {
        if bytes[i] == b'%' && i + 2 < bytes.len() {
            if let (Some(hi), Some(lo)) = (hex(bytes[i + 1]), hex(bytes[i + 2])) {
                out.push(hi * 16 + lo);
                i += 3;
                continue;
            }
        }
        out.push(bytes[i]);
        i += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}

/// Resolves a link target found in `base_file` to a markdown file path.
/// Strips `#fragment` and `?query`; refuses URLs with a scheme and non-markdown targets.
pub fn resolve_markdown_link(base_file: &Path, href: &str) -> AppResult<PathBuf> {
    let target = href.split(['#', '?']).next().unwrap_or_default();
    if target.is_empty() || target.contains("://") || target.starts_with("mailto:") {
        return Err(AppError::Invalid("마크다운 파일 링크가 아닙니다".into()));
    }
    let decoded = percent_decode(target);
    let rel = Path::new(&decoded);
    let base_dir = base_file.parent().ok_or_else(|| AppError::Invalid("기준 경로 없음".into()))?;
    let joined = if rel.is_absolute() { rel.to_path_buf() } else { base_dir.join(rel) };
    let resolved = normalize(&joined);
    // Never follow a link onto another drive or network share: touching `\\host\...`
    // sends the user's Windows credentials to that host.
    if root_of(&resolved) != root_of(base_file) {
        return Err(AppError::Invalid("다른 드라이브나 네트워크 위치를 가리키는 링크는 열지 않습니다".into()));
    }
    if !is_markdown(&resolved) {
        return Err(AppError::Invalid("마크다운 파일 링크가 아닙니다".into()));
    }
    Ok(resolved)
}

/// Drive letter or `\\server\share` of a path (lower-case), None for relative paths.
fn root_of(path: &Path) -> Option<String> {
    match path.components().next() {
        Some(std::path::Component::Prefix(p)) => Some(p.as_os_str().to_string_lossy().to_lowercase()),
        Some(std::path::Component::RootDir) => Some("/".into()),
        _ => None,
    }
}

/// `<stem>-<stamp>.<ext>`, adding `-2`, `-3`… until the name is free in `dir`.
pub fn unique_image_name(dir: &Path, doc_stem: &str, stamp: &str, ext: &str) -> String {
    let safe_stem: String = doc_stem
        .chars()
        .map(|c| if c.is_alphanumeric() || c == '-' || c == '_' { c } else { '_' })
        .collect();
    let base = format!("{safe_stem}-{stamp}");
    let mut name = format!("{base}.{ext}");
    let mut n = 2;
    while dir.join(&name).exists() {
        name = format!("{base}-{n}.{ext}");
        n += 1;
    }
    name
}

/// The frontend sends a local-time stamp `YYYYMMDD-HHmmss`; anything else is rejected.
pub fn is_valid_stamp(stamp: &str) -> bool {
    stamp.len() == 15
        && stamp.char_indices().all(|(i, c)| if i == 8 { c == '-' } else { c.is_ascii_digit() })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn resolves_relative_links() {
        let base = Path::new("C:/notes/daily/today.md");
        assert_eq!(resolve_markdown_link(base, "../todo.md#top").unwrap(), normalize(Path::new("C:/notes/todo.md")));
        assert_eq!(
            resolve_markdown_link(base, "%ED%95%9C%EA%B8%80%20%EB%AC%B8%EC%84%9C.md").unwrap(),
            normalize(Path::new("C:/notes/daily/한글 문서.md"))
        );
    }

    #[test]
    fn rejects_non_markdown_links() {
        let base = Path::new("C:/notes/a.md");
        for href in ["https://x.com/a.md", "mailto:a@b.c", "image.png", "#anchor", "../evil.exe"] {
            assert!(resolve_markdown_link(base, href).is_err(), "{href}");
        }
    }

    #[cfg(windows)]
    #[test]
    fn refuses_links_to_other_drives_and_shares() {
        let base = Path::new("C:\\notes\\a.md");
        for href in ["\\\\attacker\\s\\x.md", "%5C%5Cattacker%5Cs%5Cx.md", "D:/other.md", "//host/s/x.md"] {
            assert!(resolve_markdown_link(base, href).is_err(), "{href}");
        }
        assert!(resolve_markdown_link(base, "/root.md").is_ok(), "same drive root");
        let unc = Path::new("\\\\nas\\docs\\a.md");
        assert!(resolve_markdown_link(unc, "sub/b.md").is_ok());
        assert!(resolve_markdown_link(unc, "\\\\evil\\docs\\b.md").is_err());
    }

    #[test]
    fn markdown_extensions() {
        assert!(is_markdown(Path::new("a.MD")));
        assert!(is_markdown(Path::new("a.markdown")));
        assert!(!is_markdown(Path::new("a.txt")));
        assert!(!is_markdown(Path::new("noext")));
    }

    #[test]
    fn image_names_are_unique_and_safe() {
        let dir = tempfile::tempdir().unwrap();
        let first = unique_image_name(dir.path(), "내 문서", "20261202-101010", "png");
        assert_eq!(first, "내_문서-20261202-101010.png");
        std::fs::write(dir.path().join(&first), b"").unwrap();
        assert_eq!(unique_image_name(dir.path(), "내 문서", "20261202-101010", "png"), "내_문서-20261202-101010-2.png");
    }

    #[test]
    fn stamps() {
        assert!(is_valid_stamp("20261202-104456"));
        assert!(!is_valid_stamp("20261202_104456"));
        assert!(!is_valid_stamp("../../evil"));
        assert!(!is_valid_stamp("2026120-1044560"));
    }

    #[test]
    fn percent_decoding_keeps_invalid_sequences() {
        assert_eq!(percent_decode("a%2"), "a%2");
        assert_eq!(percent_decode("a%zzb"), "a%zzb");
        assert_eq!(percent_decode("%41"), "A");
    }
}
