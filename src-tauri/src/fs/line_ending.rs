//! Line ending detection: the editor works in LF, disk keeps the file's style.

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum LineEnding {
    Lf,
    Crlf,
}

/// Majority vote between CRLF and bare LF; LF for files without line breaks.
pub fn detect(text: &str) -> LineEnding {
    let crlf = text.matches("\r\n").count();
    let lf = text.matches('\n').count() - crlf;
    if crlf > lf {
        LineEnding::Crlf
    } else {
        LineEnding::Lf
    }
}

pub fn to_lf(text: &str) -> String {
    text.replace("\r\n", "\n")
}

pub fn from_lf(text: &str, eol: LineEnding) -> String {
    match eol {
        LineEnding::Lf => text.to_owned(),
        LineEnding::Crlf => to_lf(text).replace('\n', "\r\n"),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn detects_majority() {
        assert_eq!(detect("a\r\nb\r\nc\n"), LineEnding::Crlf);
        assert_eq!(detect("a\nb\nc\r\n"), LineEnding::Lf);
        assert_eq!(detect("no breaks"), LineEnding::Lf);
    }

    #[test]
    fn roundtrips_pure_files() {
        let crlf = "# a\r\n\r\ntext\r\n";
        assert_eq!(from_lf(&to_lf(crlf), detect(crlf)), crlf);
        let lf = "# a\n\ntext\n";
        assert_eq!(from_lf(&to_lf(lf), detect(lf)), lf);
    }

    #[test]
    fn from_lf_does_not_double_cr() {
        assert_eq!(from_lf("a\r\nb\n", LineEnding::Crlf), "a\r\nb\r\n");
    }
}
