//! Reading and writing markdown documents without changing what the user did not touch.

use super::atomic_write::write_atomic;
use super::encoding::{decode, encode, TextEncoding};
use super::line_ending::{detect, from_lf, to_lf, LineEnding};
use crate::error::{AppError, AppResult};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::path::Path;

/// Files above this size are refused; markdown that large is not a document.
pub const MAX_DOCUMENT_BYTES: u64 = 64 * 1024 * 1024;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct TextFormat {
    pub encoding: TextEncoding,
    pub bom: bool,
    pub eol: LineEnding,
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct DocPayload {
    pub path: String,
    /// Text with LF line endings.
    pub text: String,
    pub format: TextFormat,
    pub hash: String,
    /// Some bytes could not be decoded; saving would replace them.
    pub lossy: bool,
}

pub fn hash_bytes(bytes: &[u8]) -> String {
    Sha256::digest(bytes).iter().map(|b| format!("{b:02x}")).collect()
}

/// Hash of the file on disk, or None when it does not exist.
pub fn hash_file(path: &Path) -> Option<String> {
    std::fs::read(path).ok().map(|b| hash_bytes(&b))
}

pub fn read_document(path: &Path) -> AppResult<DocPayload> {
    let meta = std::fs::metadata(path).map_err(|e| match e.kind() {
        std::io::ErrorKind::NotFound => AppError::NotFound,
        _ => AppError::Io(e),
    })?;
    if meta.len() > MAX_DOCUMENT_BYTES {
        return Err(AppError::Invalid("파일이 너무 큽니다 (64MB 초과)".into()));
    }
    let bytes = std::fs::read(path)?;
    let decoded = decode(&bytes);
    Ok(DocPayload {
        path: path.to_string_lossy().into_owned(),
        format: TextFormat { encoding: decoded.encoding, bom: decoded.bom, eol: detect(&decoded.text) },
        text: to_lf(&decoded.text),
        hash: hash_bytes(&bytes),
        lossy: decoded.lossy,
    })
}

/// Refuses to write when the file on disk is no longer the version we know
/// (`expected` = None means the caller confirmed overwriting).
pub fn check_unchanged(path: &Path, expected: Option<&str>) -> AppResult<()> {
    match (expected, hash_file(path)) {
        (Some(known), Some(now)) if known != now => Err(AppError::Conflict),
        _ => Ok(()),
    }
}

/// Writes LF text in the given format and returns the hash of the bytes written.
pub fn write_document(path: &Path, text: &str, format: &TextFormat) -> AppResult<String> {
    let bytes = encode(&from_lf(text, format.eol), format.encoding, format.bom)?;
    write_atomic(path, &bytes)?;
    Ok(hash_bytes(&bytes))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn fixtures() -> Vec<(&'static str, Vec<u8>)> {
        let (cp949, _, _) = encoding_rs::EUC_KR.encode("# 제목\r\n\r\n본문\r\n");
        vec![
            ("lf.md", b"# a\n\n- b\n".to_vec()),
            ("crlf.md", b"# a\r\n\r\n- b\r\n".to_vec()),
            ("bom.md", [&[0xEF, 0xBB, 0xBF][..], "# 한글\n".as_bytes()].concat()),
            ("no-final-newline.md", b"text".to_vec()),
            ("cp949.md", cp949.into_owned()),
            ("empty.md", Vec::new()),
        ]
    }

    #[test]
    fn open_then_save_is_byte_identical() {
        let dir = tempfile::tempdir().unwrap();
        for (name, bytes) in fixtures() {
            let path = dir.path().join(name);
            std::fs::write(&path, &bytes).unwrap();
            let doc = read_document(&path).unwrap();
            assert!(!doc.text.contains('\r'), "{name} should be LF in the editor");
            let hash = write_document(&path, &doc.text, &doc.format).unwrap();
            assert_eq!(std::fs::read(&path).unwrap(), bytes, "{name} changed on save");
            assert_eq!(hash, doc.hash);
            assert_eq!(hash_file(&path), Some(hash));
        }
    }

    #[test]
    fn detects_conflicting_disk_changes() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("c.md");
        std::fs::write(&path, b"one").unwrap();
        let known = hash_bytes(b"one");
        assert!(check_unchanged(&path, Some(&known)).is_ok());
        std::fs::write(&path, b"two").unwrap();
        assert_eq!(check_unchanged(&path, Some(&known)).unwrap_err().code(), "conflict");
        assert!(check_unchanged(&path, None).is_ok(), "overwrite confirmed");
        std::fs::remove_file(&path).unwrap();
        assert!(check_unchanged(&path, Some(&known)).is_ok(), "deleted file may be recreated");
    }

    #[test]
    fn missing_file_is_not_found() {
        let err = read_document(Path::new("Z:/definitely/missing.md")).unwrap_err();
        assert_eq!(err.code(), "not_found");
        assert_eq!(hash_file(Path::new("Z:/definitely/missing.md")), None);
    }

    #[test]
    fn hash_is_hex_sha256() {
        assert_eq!(
            hash_bytes(b""),
            "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
        );
    }
}
