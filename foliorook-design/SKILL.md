---
name: foliorook-design
description: FolioRook Windows 데스크톱 앱의 현재 화면 수집, 디자인 시스템 대조와 시안 준비에 사용한다. Docs, Workspace, Mail, Calendar, Manuals, Support 전용 MCP를 사용한다.
---

# FolioRook 화면 수집

1. 앱과 상태를 정하고 `foliorook-design` MCP의 `list_screens`에 `{"app":"mail"}`처럼 요청한다. 이 세션에 도구가 없으면 등록된 stdio 서버에 MCP 클라이언트로 연결한다.
2. `capture_screen`에 `{"app":"mail","screen":"주소록","width":976,"theme":"dark"}`처럼 목록에서 고른 이름을 정확히 지정한다. home은 시작 화면이다. 너비는 976, 1080, 1280, 1480 중 선택하고 테마는 light 또는 dark다. 기본값은 1280과 light다.
3. 결과의 앱과 화면명, 실제 PNG의 선택 표시와 콘텐츠, 폭, 테마를 대조한다. 로컬 디버그 빌드의 수정 시각을 확인한다. 소스가 바뀌었으면 다시 빌드하거나 차이를 밝힌다. 설치판이나 사용자의 열린 화면으로 설명하지 않는다. 요청한 상태가 없거나 다르면 대체 캡처를 성공으로 처리하지 않는다. 임의 클릭이나 Computer Use로 자동 전환하지 않는다.
4. 디자인 작업에서는 해당 앱의 디자인 지침, 테마 토큰, 실제 컴포넌트, 아이콘과 이벤트를 원본과 대조한다. Docs는 docutine, 나머지는 해당 앱과 packages/tine-ui를 함께 확인한다. 좁은 폭의 명령 이동과 누락을 확인한다. 허용된 이미지와 익명화된 관찰만 시안 도구에 전달한다. 캡처 자체는 외부 전송을 요청하지 않는다.

| app | 화면 예시 |
| --- | --- |
| docs | home, insert, layout, references, review, view, navigation, sections, find |
| workspace | 메모, 자동화, 기업 정보 |
| mail | 주소록, 보낸편지함 |
| calendar | 할 일, 캘린더 |
| manuals | 매뉴얼 보관함, 기록 목록 |
| support | FAQ, 상담 현황 |

Docs는 앱 로그인을 유지하고 임시 설정과 빈 Word 문서를 쓴다. 제목 영역을 제외한다. 탭 전환은 디버그 빌드의 내부 좌표에 의존하므로 변경 시 이미지를 확인한다. 홈 리본 영역만 필요하면 기존 `docs_ribbon`에 `{"width":1080,"theme":"dark","state":"paragraph"}`를 보낸다. home 외에 font와 paragraph 팝업은 976, 1080에서 지원한다.

나머지 앱은 WebView2 샘플 프로필에서 현재 보이는 허용 메뉴만 조회한다. 다른 앱 실행, 실제 계정 전환, 임의 URL, 임의 스크립트 실행을 도구로 제공하지 않는다. 목록 조회도 앱을 실행하므로 순차 호출한다.

## 별도 설치

- Windows에서 Python 3.11 이상과 Pillow, WebView 앱에는 Node.js 22 이상과 WebView2가 필요하다. 신뢰하는 개발 저장소의 tests/e2e/cdp.mjs와 의존성, target/debug 아래 앱별 빌드를 준비한다. Docs는 docutine/target/debug/docutine.exe와 기존 로그인이 필요하다.
- server.py, desktop.py, webview.mjs를 ~/.codex/mcp/foliorook-design/에 복사한다. 이 SKILL.md는 ~/.codex/skills/foliorook-design/에 별도로 둔다.
- 저장소의 [설정 예시](config.example.toml)를 참고해 ~/.codex/config.toml의 해당 서버 경로와 FOLIOROOK_ROOT를 맞춘다. 또는 서버 옆 paths.local.json에 `{"root":"C:/work/suite"}`를 저장한다. 환경 변수가 우선한다. 로컬 경로와 캡처를 커밋하지 않는다.
- `codex mcp get foliorook-design`으로 확인하고 새 세션에서 화면 목록과 실제 이미지 반환까지 확인한다.
