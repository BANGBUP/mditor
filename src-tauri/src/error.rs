use serde::{Serialize, Serializer};

/// Errors returned to the frontend. Serialised as `{ code, message }`.
#[derive(Debug, thiserror::Error)]
pub enum AppError {
    #[error("이 경로에 대한 접근이 허용되지 않았습니다")]
    NotAllowed,
    #[error("파일을 찾을 수 없습니다")]
    NotFound,
    #[error("현재 인코딩({0})으로 저장할 수 없는 문자가 있습니다")]
    Unencodable(String),
    #[error("잘못된 요청: {0}")]
    Invalid(String),
    #[error("이 파일은 이미 다른 창에서 열려 있습니다")]
    AlreadyOpen,
    #[error("디스크의 파일이 다른 프로그램에 의해 바뀌었습니다")]
    Conflict,
    #[error("입출력 오류: {0}")]
    Io(#[from] std::io::Error),
}

impl AppError {
    pub fn code(&self) -> &'static str {
        match self {
            AppError::NotAllowed => "not_allowed",
            AppError::NotFound => "not_found",
            AppError::Unencodable(_) => "unencodable",
            AppError::Invalid(_) => "invalid",
            AppError::AlreadyOpen => "already_open",
            AppError::Conflict => "conflict",
            AppError::Io(_) => "io",
        }
    }
}

impl Serialize for AppError {
    fn serialize<S: Serializer>(&self, serializer: S) -> Result<S::Ok, S::Error> {
        use serde::ser::SerializeStruct;
        let mut s = serializer.serialize_struct("AppError", 2)?;
        s.serialize_field("code", self.code())?;
        s.serialize_field("message", &self.to_string())?;
        s.end()
    }
}

pub type AppResult<T> = Result<T, AppError>;

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn serialises_code_and_message() {
        let json = serde_json::to_value(AppError::Unencodable("euc-kr".into())).unwrap();
        assert_eq!(json["code"], "unencodable");
        assert!(json["message"].as_str().unwrap().contains("euc-kr"));
        assert_eq!(AppError::NotAllowed.code(), "not_allowed");
        assert_eq!(AppError::NotFound.code(), "not_found");
        assert_eq!(AppError::Invalid("x".into()).code(), "invalid");
        assert_eq!(AppError::AlreadyOpen.code(), "already_open");
        assert_eq!(AppError::Conflict.code(), "conflict");
        assert_eq!(AppError::Io(std::io::Error::other("x")).code(), "io");
    }
}
