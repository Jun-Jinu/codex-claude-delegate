# Codex에서 Claude에게 구현, 검토, 디자인 위임

“Claude에게 이 파서 수정을 맡겨줘” 또는 “클로드로 이 변경을 리뷰해줘”라고 요청하면 Codex가 필요한 파일과 적용 지침을 골라 Claude Code 구독 세션에 위임합니다. Codex가 결과를 검증하고 구현 결과를 원본 프로젝트에 반영합니다. 같은 작업 범위의 파일 전송을 매번 다시 승인할 필요가 없습니다.

## 설치와 사용

Node.js 20 이상과 본인의 Claude 구독에 로그인된 Claude Code CLI가 필요합니다. CLI는 `--restricted`, `claudeMdExcludes`, `--json-schema`를 지원해야 합니다.

1. Codex 채팅에 아래 문장을 입력합니다.

   ```text
   $skill-installer Jun-Jinu/codex-claude-delegate 저장소에서 --ref main --path claude-delegate 옵션으로 설치해줘.
   ```

2. 새 Codex 채팅에서 아래처럼 요청합니다. 기본 모델은 `opus`입니다.

   ```text
   $claude-delegate 이번 변경을 Claude에게 리뷰시켜줘.
   ```

## 비공개 디자인 캔버스

“Claude 디자인 캔버스에 독서 앱 홈 화면 두 안을 그려줘”라고 요청하면 한 캔버스에 여러 아트보드를 만들 수 있습니다. Claude Code에서 Artifacts와 Design 유형을 사용할 수 있어야 합니다. 실제 실행은 구독 사용량을 소모하고 claude.ai에 비공개 결과물을 저장합니다.

새 디자인은 기본 5개 시안과 별도 비교표를 만듭니다. 수량을 지정할 수 있고 단일안에는 비교표를 추가하지 않습니다. 기존 제품은 화면과 디자인 규칙을 대조하고 지정한 소스에서 테마 토큰과 컴포넌트 등을 로컬로 분석해 요약을 전달합니다. 명시적으로 선별한 화면 이미지가 있다면 Claude에 비공개 참고용으로 전달합니다. 프로젝트 파일을 자동으로 첨부하지 않습니다. 전용 MCP는 캔버스 구성과 아트보드 파일을 준비합니다. 업로드에는 Claude의 Read 도구와 Artifacts MCP를 사용합니다. Read 범위는 프롬프트로 제한하며 사용자 권한 설정이 적용됩니다.

[디자인 모드 사용법](claude-delegate/SKILL.md#디자인-모드)에 따라 실행한 뒤 링크를 열어 화면을 확인하세요. 실행 폴더에는 요청, 시안과 도구 응답이 남으므로 공개 저장소에 올리지 마세요.

### 선택 사항 / FolioRook Docs 화면 캡처

기존 도구 모음의 명령 보존을 확인할 때는 [명령 대조와 너비별 검증](claude-delegate/references/design.md#명령-대조와-너비별-검증)을 참고하세요. 로컬에서 Rust 콜백과 아이콘, 툴팁, 기본 단축키 후보를 확인하고 검토한 명령 목록과 기준 폭만 요청에 추가합니다. 비교표에는 각 안의 이동 경로와 좁은 화면에서의 규칙이 들어갑니다. `design-preview`는 실행 폴더에 시안별 정적 검증 화면을 만듭니다. `design-verify`는 지정한 폭 전체에서 명령 누락과 미등록 명령, 잘림 등의 문제가 남아 있으면 검증을 거부합니다.

Windows용 Docs 디버그 빌드가 있으면 [foliorook-design MCP 설정 예시](claude-delegate/mcp/foliorook-design/config.example.toml)를 사용할 수 있습니다. 스킬 설치만으로 서버가 등록되지는 않습니다.

1. Python과 같은 환경에 Pillow를 설치하고 Docs에 로그인합니다. 예시의 Python, 설치한 스킬 안의 서버, 신뢰하는 로컬 디버그 실행 파일 경로를 내 PC에 맞춥니다.
2. Codex 설정 파일의 기존 내용을 유지하고 해당 MCP 항목만 추가하거나 갱신합니다. 기본 위치는 `~/.codex/config.toml`입니다. `codex mcp get foliorook-design`으로 등록을 확인한 뒤 새 세션에서 사용합니다.
3. “Docs 홈 리본을 1080px 다크 모드로 열고 단락 메뉴를 캡처해줘”라고 요청합니다. [지원하는 폭과 상태](claude-delegate/references/design.md#캡처-경로-선택)를 확인하세요.

서버는 임시 문서와 별도 Docs 설정 폴더를 사용합니다. 앱 자체 로그인은 유지됩니다. 앱의 내장 캡처로 리본 영역을 잘라 MCP 클라이언트에 반환합니다. 설치판의 개인 설정이나 열린 문서를 수집하지 않습니다. 캡처한 이미지가 요청한 메뉴인지 확인한 뒤 필요한 범위만 디자인 참고 자료로 선택합니다.

캔버스 확인은 별도로 연결된 Aside MCP를 우선합니다. 확인된 오류가 여러 보드에 있으면 `correct`로 지정한 보드와 비교표만 한 번에 수정하고 렌더링을 다시 확인할 수 있습니다. 버전이 달라졌으면 먼저 동기화합니다.

### 이렇게 요청할 수 있습니다

- “현재 독서 앱의 테마와 화면 구성을 분석해서 홈 화면 세 안을 만들어줘.”
- “B안을 기준으로 두 가지 변형을 추가하고 원래 안은 유지해줘.”
- “방금 바꾼 표지 부분만 이전 버전의 B안으로 복구해줘.”처럼 부분 변경은 수정 요청으로 처리하고, 보드 전체를 복구할 때는 이전 버전의 해당 보드만 교체합니다.
- “캔버스에서 직접 수정한 B안을 가져와 앱에 구현해줘. 기존 버튼 동작과 다크 모드는 유지해줘.”

[디자인 작업 절차](claude-delegate/references/design.md)에 버전 기록, 사용자 편집 동기화, 브라우저 검증과 구현 요청 예시가 있습니다. 이력은 로컬 실행 폴더에 저장됩니다. 계속 사용할 작업은 보관할 위치를 지정하세요.

## 사용량 제한

Claude가 사용량 소진이나 요청 제한을 알리면 대기 작업을 더 배정하지 않습니다. 이미 실행 중인 작업은 결과를 회수합니다. Codex는 확인된 초기화 안내와 미완료 범위를 알려 주고 재개, Codex로 계속, 중단 중 원하는 대응을 묻습니다. 직접 CLI를 호출할 때는 JSON의 `decision`에 질문이 담깁니다. 자동으로 다른 결제 수단을 사용하거나 재시도하지 않습니다.

## 모델 설정

모델을 바꾸려면 설치된 스킬 폴더의 `model-config.json`에서 `model`을 편집합니다. 기본 설치 경로는 `~/.codex/skills/claude-delegate`이며, `CODEX_HOME`을 지정했다면 그 아래의 `skills/claude-delegate`에 설치됩니다. 저장소에서 스크립트를 직접 실행한다면 [저장소의 설정 파일](claude-delegate/model-config.json)을 편집합니다.

```json
{
  "model": "opus"
}
```

모델 별칭이나 전체 모델 ID를 사용할 수 있습니다. 실행기는 작업을 준비할 때와 실행할 때 설정을 각각 읽습니다. 단일 실행이나 병렬 호출 묶음마다 `claude update`를 한 번 실행하고 버전과 구독 로그인을 확인합니다. 추론 강도는 CLI 기본값을 따릅니다.

## 동작

- Codex는 [스킬 지침](claude-delegate/SKILL.md)에 따라 요청 JSON을 만들고 `delegate --request` 한 번으로 작업을 실행합니다. 로컬 준비만 하거나 전송 전 패킷을 검사하려면 `prepare`와 `run`을 나눠 사용할 수 있습니다.
- 전역·프로젝트의 개인 `CLAUDE.md`와 Claude 규칙은 해당 세션의 로딩 대상에서 제외합니다. 별도 로그인 프로필이나 전역 파일 이동이 필요하지 않습니다. Codex의 파일별 AGENTS 지침과 현재 작업 요구는 요청에 포함됩니다.
- 검토와 구현 모두 Claude가 계정 MCP 커넥터, 활성 Claude Code 플러그인의 도구와 스킬, 개인 스킬을 자율적으로 선택합니다. 사용자 설정을 로드하므로 사용자 범위의 다른 MCP도 보일 수 있습니다. CLI의 `--permission-mode auto`와 관리 정책에 따라 호출이 거절될 수 있습니다. 원본 프로젝트 전용 확장, 훅, 내장 셸·파일 도구에 의존하는 기능은 제한됩니다.
- Claude에 검토는 읽기 전용으로 수행하도록 지시합니다. [구현 모드](claude-delegate/references/implementation.md)는 지정한 파일의 복사본과 고정된 테스트를 제공합니다. 확장과 테스트는 자체 권한으로 실행되며 전용 MCP의 경로 제한은 다른 도구에 적용되지 않습니다.
- 자료가 부족하면 Claude가 `requestedFiles`에 파일별 경로와 이유를 남깁니다. Codex가 필요한 자료를 골라 후속 요청에 포함합니다. 같은 범위에서 검증과 수정을 반복할 때는 첫 요청의 `sessionMode: "save"`와 후속 요청의 `sessionMode: "resume"`으로 대화 이력을 이어갈 수 있습니다. [후속 위임 방법](claude-delegate/SKILL.md#후속-위임)
- 실행 디렉터리에는 코드 스냅샷, 지침, 결과 및 구현 변경 기록이 남습니다. 기본 위치는 OS 임시 디렉터리이며 `--out`으로 새 디렉터리를 지정할 수 있습니다. 인증·업데이트·모델 호출 오류는 기록을 확인하고 처리합니다.

## 병렬 위임

“Claude 세션 3개로 API, 테스트, 문서를 각각 리뷰해줘”처럼 요청하면 Codex가 작업을 나눠 한 번에 실행하고 결과를 모읍니다. 실행기를 직접 쓸 때는 `requests` 배열에 각 작업의 `id`와 단일 위임 형식의 `request` 객체를 담습니다.

```powershell
node ./claude-delegate/scripts/claude-review.mjs delegate-batch --request batch.local.json --concurrency 3
```

동시 실행 상한의 기본값은 `3`입니다. 쓰기 경로가 겹치면 Claude 호출 전에 배치를 중단합니다. stderr에 배치 디렉터리가 표시되며, `node ./claude-delegate/scripts/claude-review.mjs status <batch-directory>`로 검토 완료·부분 완료·차단과 구현 검증 상태를 조회할 수 있습니다. 구현은 `verify`에 `verified` 또는 `rejected`를 근거와 함께 전달해 판정 이력을 남깁니다. [병렬 위임 형식과 상태](claude-delegate/SKILL.md#여러-claude-세션에-병렬-위임) · [구현 검증 절차](claude-delegate/references/implementation.md#codex-verification-and-integration)

Windows에서 Codex 채팅으로 위임하면 시스템 트레이에 **Claude 작업 현황** 아이콘이 자동으로 표시됩니다. 아이콘을 클릭하면 채팅별 실행 수와 대기 수를 볼 수 있습니다. 실행 중인 캐릭터에 마우스를 올리면 해당 세션의 지시문 앞부분과 Claude 실행 후 경과 시간이 표시됩니다. 작업이 끝난 뒤에도 아이콘이 남고, 클릭하면 쉬는 캐릭터와 **휴식 중** 상태가 표시됩니다.

패널 상단의 Codex·Claude 게이지는 각 계정의 5시간 한도 중 사용한 비율과 제공되는 초기화 시각을 표시합니다. Codex 계정의 한도 구간이 다르면 서비스가 반환한 구간을 표시합니다. 패널을 열면 로그인된 로컬 CLI로 조회하고, 계속 열어 두면 1분마다 갱신합니다. 유휴 미니바는 5분 간격으로 갱신하며 초기화 시각 이후에는 조회를 앞당깁니다. 연속 실패 시 간격을 최대 8분까지 늘립니다. 닫혀 있는 동안에는 새 조회를 시작하지 않습니다. 일시적인 오류가 발생하면 이전 값에 **마지막 확인값**, 이전 값이 없으면 **조회 불가**를 표시합니다.

미니바를 화면 하단 작업 표시줄로 끌면 작업 표시줄 안에 세로로 정렬됩니다. 고정한 미니바가 작업 표시줄에 가려지면 키보드 포커스를 바꾸지 않고 다시 위로 올립니다.

Windows 창의 소스를 수정한 경우 `./claude-delegate/scripts/build-activity-window.ps1`을 실행해 `activity-window.exe`를 다시 빌드합니다.

## Claude 5시간 사용량 확인

“클로드 5시간 사용량 얼마나 남았어?”라고 요청하거나 아래 명령을 실행합니다. 구독에 로그인된 Claude Code의 `/usage`에서 사용률, 잔여율, 리셋 시각을 JSON으로 읽습니다. 이 조회에는 모델 호출이나 CLI 업데이트가 필요하지 않습니다.

```powershell
node ./claude-delegate/scripts/claude-review.mjs usage
```

## 로컬 회귀 테스트

```powershell
node --test tests/claude-review.test.mjs
```

회귀 테스트는 모의 CLI를 사용합니다. 테스트 중 모델 사용량이나 프로젝트 코드 전송은 발생하지 않습니다.
