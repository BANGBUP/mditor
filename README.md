# mditor

설치 없이 실행하는 WYSIWYG 마크다운 편집기. 워드처럼 편집하면 저장할 때 마크다운으로 기록되며, 손대지 않은 부분은 원본 그대로 유지됩니다. 같은 코드에서 두 가지로 빌드됩니다.

- **mditor.exe** — Windows 네이티브(Tauri + WebView2). 파일을 로컬 디스크에 직접 읽고 씁니다.
- **mditor.html** — 모든 JS/CSS를 담은 단일 HTML 파일. 브라우저에서 바로 실행되어 설치도 실행 파일도 필요 없습니다. exe 반입이 막힌 폐쇄망에 메일 등으로 전달해 쓸 수 있습니다.

## 실행

### 네이티브 (mditor.exe)

`mditor.exe` 하나만 복사해서 실행합니다. `.md` 파일을 exe에 끌어다 놓거나 창에 드롭해도 열립니다.

- 설정과 WebView 데이터는 exe 옆(`mditor.settings.json`, `mditor.data\`)에 저장됩니다. exe 폴더에 쓸 수 없으면 `%APPDATA%\mditor`를 쓰고 상태바에 "비포터블 모드"로 표시합니다.
- Windows 10/11 기본 WebView2 런타임을 사용합니다.

### 브라우저 (mditor.html)

`mditor.html`을 Edge·Chrome에서 더블클릭하면 바로 열립니다. 설치·실행 파일이 필요 없습니다.

- 열기/저장: File System Access API를 지원하는 브라우저(Edge·Chrome)에서는 로컬 `.md` 파일을 그 자리에서 직접 열고 저장합니다. 지원하지 않는 환경에서는 파일 선택 대화상자로 열고, 저장은 내려받기로 동작합니다.
- 설정은 브라우저 `localStorage`에 저장됩니다. 붙여넣은 이미지는 문서에 base64로 끼워 넣어 단일 파일로 유지됩니다.
- 브라우저 샌드박스 제약상 네이티브 전용 기능(여러 창, 문서 폴더의 외부 이미지 파일 읽기, `.md` 파일 연결, 외부 파일 감시)은 빠지거나 제한됩니다. 편집·HTML 복사·찾기/바꾸기·특수문자 팔레트 등 편집 핵심 기능은 동일합니다.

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

표 안에서 **∑ 합계** 버튼을 누르면 숫자 열의 합계·평균·개수를 계산합니다. 빈 셀에 커서를 두면 그 열의 합계를 그 셀에 넣고, 그 밖의 셀에서는 팝오버로 그 열의 합계·평균·개수를 보여 주며 "표 아래 합계·평균·개수 행 추가/갱신" 버튼으로 요약 행을 넣습니다(다시 실행하면 그 행을 교체). 공수 단위 m/h·m/d·m/m 가 섞여 있으면 공통 단위로 환산해 더합니다(기본 1일=8h, 1월=20일 — 설정에서 변경). 단위 없는 숫자가 섞인 공수 열에서는 그 칸을 빼고 더한 뒤 몇 칸을 뺐는지 알려 줍니다.

**⇄ 환산** 버튼은 공수 단위 환산기를 엽니다(값+단위를 넣으면 m/h·m/d·m/m 등가를 보여 줌). 원문 모드에서 Confluence 등에서 복사한 **표·목록이 있는 HTML을 붙여넣으면 마크다운으로 변환**되어 들어갑니다(단순 텍스트는 그대로). 상태바 오른쪽에 **버전과 빌드 시각**이 표시되어 받은 파일이 최신인지 구분할 수 있습니다.

Ctrl+C로 복사하면 Confluence·워드 등에 서식 그대로 붙여넣을 수 있는 HTML이 클립보드에 담깁니다. 문서 폴더 안의 이미지(png·jpg·gif·webp·bmp, 32MB 이하)는 base64로 끼워 넣어 붙여넣기 후에도 보입니다. 보안상 문서 폴더 밖의 파일과 SVG는 끼워 넣지 않으며, 원격 이미지는 설정이 켜져 있을 때 주소만 유지됩니다.

## 개발

```powershell
npm install
npm run tauri dev        # 네이티브 개발 실행
npm run dev:web          # 브라우저 버전 개발 실행 (Vite dev 서버)
npm test                 # 단위 테스트 (Vitest)
cd src-tauri; cargo test # Rust 테스트
npm run package          # dist-portable\mditor.exe 생성
npm run web:build        # dist-web\index.html (단일 파일) 생성
node tests/e2e/app.e2e.mjs src-tauri\target\release\mditor.exe <작업폴더>  # 실제 exe E2E
```

알려진 제약:
- 줄바꿈이 섞인 파일(CRLF와 LF 혼용)은 저장할 때 다수 쪽으로 통일됩니다.
- 수정한 문단 안의 참조 링크 `[a][ref]`는 인라인 링크 `[a](url)`로 저장됩니다. 수정하지 않은 문단은 원문 그대로 유지됩니다.
- 찾기/바꾸기(Ctrl+F)는 편집 화면과 원문 모드 모두에서 됩니다. 큰 문서를 페이지로 나눠 연 경우 편집 화면의 바꾸기는 현재 페이지에만 적용됩니다.

구조: `src/paging`(가상 페이지), `src/preserve`(원문 보존 병합), `src/state`(불변 문서 상태), `src/editor`(Crepe / CodeMirror), `src/app`(명령·컨트롤러), `src/platform`(플랫폼 경계 — `tauri.ts`는 네이티브 IPC, `web/`는 브라우저 File System Access·localStorage; Vite 별칭 `#platform-impl`로 선택), `src-tauri/src`(파일 IO, 인코딩, 감시, 권한 범위, 설정, 파일 연결).
