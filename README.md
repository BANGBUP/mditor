# mditor

설치 없이 실행하는 Windows용 WYSIWYG 마크다운 편집기. 워드처럼 편집하면 저장할 때 마크다운으로 기록되며, 손대지 않은 부분은 원본 그대로 유지됩니다.

## 실행

`mditor.exe` 하나만 복사해서 실행합니다. `.md` 파일을 exe에 끌어다 놓거나 창에 드롭해도 열립니다.

- 설정과 WebView 데이터는 exe 옆(`mditor.settings.json`, `mditor.data\`)에 저장됩니다. exe 폴더에 쓸 수 없으면 `%APPDATA%\mditor`를 쓰고 상태바에 "비포터블 모드"로 표시합니다.
- Windows 10/11 기본 WebView2 런타임을 사용합니다.

## 단축키

| 키 | 동작 |
|---|---|
| Ctrl+N / Ctrl+O | 새 창 / 열기 |
| Ctrl+S / Ctrl+Shift+S | 저장 / 다른 이름으로 저장 |
| Ctrl+/ | 편집 화면 ↔ 마크다운 원문 |
| Ctrl+, | 설정 (테마, 원격 이미지, .md 파일 연결) |
| Ctrl+F | 찾기·바꾸기 (편집 화면/원문 모두) |
| Ctrl+C | 선택 영역(없으면 문서 전체)을 서식 있는 HTML로 복사 |
| Ctrl+클릭 | 링크 열기 (웹 링크는 브라우저, .md 링크는 새 창) |
| `/` (빈 줄에서) | 블록 메뉴 (제목, 표, 코드, 수식 등) |

큰 문서(약 120KB 이상)는 제목 경계에서 약 60KB 단위의 가상 페이지로 나뉘어 한 페이지씩 편집됩니다(상단 ◀ ▶ 또는 Ctrl+PageUp/PageDown). 10MB 문서도 약 1.5초 안에 열립니다. 원문 모드에서는 문서 전체를 한 번에 봅니다.

이미지를 붙여넣거나 드롭하면 `문서폴더\assets\`에 저장되고 상대경로로 삽입됩니다.

Ctrl+C로 복사하면 Confluence·워드 등에 서식 그대로 붙여넣을 수 있는 HTML이 클립보드에 담깁니다. 문서 폴더 안의 이미지(png·jpg·gif·webp·bmp, 32MB 이하)는 base64로 끼워 넣어 붙여넣기 후에도 보입니다. 보안상 문서 폴더 밖의 파일과 SVG는 끼워 넣지 않으며, 원격 이미지는 설정이 켜져 있을 때 주소만 유지됩니다.

## 개발

```powershell
npm install
npm run tauri dev        # 개발 실행
npm test                 # 단위 테스트 (Vitest)
cd src-tauri; cargo test # Rust 테스트
npm run package          # dist-portable\mditor.exe 생성
node tests/e2e/app.e2e.mjs src-tauri\target\release\mditor.exe <작업폴더>  # 실제 exe E2E
```

알려진 제약:
- 줄바꿈이 섞인 파일(CRLF와 LF 혼용)은 저장할 때 다수 쪽으로 통일됩니다.
- 수정한 문단 안의 참조 링크 `[a][ref]`는 인라인 링크 `[a](url)`로 저장됩니다. 수정하지 않은 문단은 원문 그대로 유지됩니다.
- 찾기/바꾸기(Ctrl+F)는 편집 화면과 원문 모드 모두에서 됩니다. 큰 문서를 페이지로 나눠 연 경우 편집 화면의 바꾸기는 현재 페이지에만 적용됩니다.

구조: `src/paging`(가상 페이지), `src/preserve`(원문 보존 병합), `src/state`(불변 문서 상태), `src/editor`(Crepe / CodeMirror), `src/app`(명령·컨트롤러), `src-tauri/src`(파일 IO, 인코딩, 감시, 권한 범위, 설정, 파일 연결).
