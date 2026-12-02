//! Byte-faithful text decoding/encoding: keeps the file's encoding and BOM.

use crate::error::{AppError, AppResult};
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum TextEncoding {
    #[serde(rename = "utf-8")]
    Utf8,
    #[serde(rename = "utf-16le")]
    Utf16le,
    #[serde(rename = "utf-16be")]
    Utf16be,
    #[serde(rename = "euc-kr")]
    EucKr,
}

impl TextEncoding {
    pub fn label(self) -> &'static str {
        match self {
            TextEncoding::Utf8 => "utf-8",
            TextEncoding::Utf16le => "utf-16le",
            TextEncoding::Utf16be => "utf-16be",
            TextEncoding::EucKr => "euc-kr",
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Decoded {
    pub text: String,
    pub encoding: TextEncoding,
    pub bom: bool,
    /// Some bytes were invalid and replaced by U+FFFD.
    pub lossy: bool,
}

const UTF8_BOM: &[u8] = &[0xEF, 0xBB, 0xBF];
const UTF16LE_BOM: &[u8] = &[0xFF, 0xFE];
const UTF16BE_BOM: &[u8] = &[0xFE, 0xFF];

/// Detects BOM, then strict UTF-8, otherwise falls back to EUC-KR (CP949).
pub fn decode(bytes: &[u8]) -> Decoded {
    if let Some(rest) = bytes.strip_prefix(UTF8_BOM) {
        let lossy = std::str::from_utf8(rest).is_err();
        let text = String::from_utf8_lossy(rest).into_owned();
        return Decoded { text, encoding: TextEncoding::Utf8, bom: true, lossy };
    }
    if let Some(rest) = bytes.strip_prefix(UTF16LE_BOM) {
        let (text, lossy) = encoding_rs::UTF_16LE.decode_without_bom_handling(rest);
        return Decoded { text: text.into_owned(), encoding: TextEncoding::Utf16le, bom: true, lossy };
    }
    if let Some(rest) = bytes.strip_prefix(UTF16BE_BOM) {
        let (text, lossy) = encoding_rs::UTF_16BE.decode_without_bom_handling(rest);
        return Decoded { text: text.into_owned(), encoding: TextEncoding::Utf16be, bom: true, lossy };
    }
    match std::str::from_utf8(bytes) {
        Ok(text) => Decoded { text: text.to_owned(), encoding: TextEncoding::Utf8, bom: false, lossy: false },
        Err(_) => {
            let (text, lossy) = encoding_rs::EUC_KR.decode_without_bom_handling(bytes);
            Decoded { text: text.into_owned(), encoding: TextEncoding::EucKr, bom: false, lossy }
        }
    }
}

/// Encodes text back; refuses characters the target encoding cannot hold.
pub fn encode(text: &str, encoding: TextEncoding, bom: bool) -> AppResult<Vec<u8>> {
    let mut out = Vec::with_capacity(text.len() + 3);
    match encoding {
        TextEncoding::Utf8 => {
            if bom {
                out.extend_from_slice(UTF8_BOM);
            }
            out.extend_from_slice(text.as_bytes());
        }
        TextEncoding::Utf16le | TextEncoding::Utf16be => {
            let le = encoding == TextEncoding::Utf16le;
            if bom {
                out.extend_from_slice(if le { UTF16LE_BOM } else { UTF16BE_BOM });
            }
            for unit in text.encode_utf16() {
                out.extend_from_slice(&if le { unit.to_le_bytes() } else { unit.to_be_bytes() });
            }
        }
        TextEncoding::EucKr => {
            let (bytes, _, had_errors) = encoding_rs::EUC_KR.encode(text);
            if had_errors {
                return Err(AppError::Unencodable(encoding.label().into()));
            }
            out.extend_from_slice(&bytes);
        }
    }
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn roundtrip(bytes: &[u8]) -> Vec<u8> {
        let d = decode(bytes);
        encode(&d.text, d.encoding, d.bom).unwrap()
    }

    #[test]
    fn plain_utf8() {
        let d = decode("한글 abc".as_bytes());
        assert_eq!(d.encoding, TextEncoding::Utf8);
        assert!(!d.bom);
        assert_eq!(roundtrip("한글 abc".as_bytes()), "한글 abc".as_bytes());
    }

    #[test]
    fn utf8_bom() {
        let bytes = [UTF8_BOM, "# 제목".as_bytes()].concat();
        let d = decode(&bytes);
        assert!(d.bom);
        assert_eq!(d.text, "# 제목");
        assert_eq!(roundtrip(&bytes), bytes);
    }

    #[test]
    fn utf16_both_orders() {
        for (bom, le) in [(UTF16LE_BOM, true), (UTF16BE_BOM, false)] {
            let mut bytes = bom.to_vec();
            for u in "가a".encode_utf16() {
                bytes.extend_from_slice(&if le { u.to_le_bytes() } else { u.to_be_bytes() });
            }
            let d = decode(&bytes);
            assert_eq!(d.text, "가a");
            assert_eq!(roundtrip(&bytes), bytes);
        }
    }

    #[test]
    fn cp949_fallback() {
        let (bytes, _, _) = encoding_rs::EUC_KR.encode("안녕하세요 markdown");
        let d = decode(&bytes);
        assert_eq!(d.encoding, TextEncoding::EucKr);
        assert_eq!(d.text, "안녕하세요 markdown");
        assert_eq!(roundtrip(&bytes), bytes.to_vec());
    }

    #[test]
    fn flags_undecodable_bytes() {
        assert!(decode(&[0xEF, 0xBB, 0xBF, 0xFF]).lossy);
        assert!(decode(&[0x82, 0xA0, 0xFF]).lossy, "not CP949 either");
        assert!(!decode("ok".as_bytes()).lossy);
    }

    #[test]
    fn cp949_rejects_emoji() {
        let err = encode("😀", TextEncoding::EucKr, false).unwrap_err();
        assert_eq!(err.code(), "unencodable");
    }

    #[test]
    fn serde_names_match_labels() {
        for enc in [TextEncoding::Utf8, TextEncoding::Utf16le, TextEncoding::Utf16be, TextEncoding::EucKr] {
            assert_eq!(serde_json::to_value(enc).unwrap(), enc.label());
            assert_eq!(serde_json::from_value::<TextEncoding>(enc.label().into()).unwrap(), enc);
        }
    }

    #[test]
    fn labels() {
        assert_eq!(TextEncoding::Utf8.label(), "utf-8");
        assert_eq!(TextEncoding::Utf16le.label(), "utf-16le");
        assert_eq!(TextEncoding::Utf16be.label(), "utf-16be");
        assert_eq!(TextEncoding::EucKr.label(), "euc-kr");
    }
}
