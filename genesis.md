# 🌱 Universal Agent Genesis (`genesis.md`)

**범용 에이전트 부트스트랩 및 자가 진화형 세컨드 브레인 운영 지침서 (v1.3)**

본 문서는 단일 파일(`genesis.md`) 투입만으로 구글 드라이브, 클라우드 MCP 연동 스토리지, 또는 로컬 파일시스템에 자가 진화형 세컨드 브레인(Second Brain) 볼트를 구축하고, 어떤 LLM(Gemini, Claude, ChatGPT, Grok, 로컬 LLM)이든 동일한 라우터와 GTD 데일리 워크플로, 그리고 피드백 기반 LLM Wiki를 구동하도록 만드는 범용 최상위 지침서다.

> **설계 원칙 — 원칙은 문서에, 강제는 코드에.** LLM은 문서의 규칙을 건너뛸 수 있다. 그래서 반드시 지켜져야 하는 것(인덱스 최신화, 코드 형식, 중복·깨진 링크 점검)은 에이전트의 의무가 아니라 `scripts/`가 생성하고 검사한다. 상세는 **제6장 강제 계층**을 따른다.

## 1. 런타임 환경 추상화 어댑터 (Environment Abstraction Layer)

이 지침을 읽는 에이전트는 특정 플랫폼 전용 스킬에 종속되지 않는다. 작업을 시작할 때 현재 자신이 실행 중인 런타임 환경을 감지하여 아래 6가지 표준 오퍼레이션을 자신이 가진 네이티브 도구에 자동 매핑한다.

| 표준 오퍼레이션 | Google Native (Gemini) | Cloud + MCP / Connector (Claude, GPT, Grok) | Local CLI / IDE (Claude Code, Cursor, Goose, Local LLM) |
| --- | --- | --- | --- |
| **VAULT_SCAN** (볼트 탐색) | `drive:search_files` | Google Drive MCP `search` / `list` | `find`, `ls`, `rg` (ripgrep) |
| **FOLDER_CREATE** (폴더 생성) | `drive:create_file` (folder MIME) | Google Drive MCP `create_folder` | `mkdir -p` |
| **DOC_READ** (문서 읽기) | `drive:read_file_content` | Google Drive MCP `read_file` | `cat`, `view_file`, `read_file` |
| **DOC_WRITE** (문서 생성·수정) | `drive:create_file`, `docs_agent:call` | Google Drive MCP `create_file` / `update_file` | `write_to_file`, `edit_file`, `patch` |
| **TASK_REMIND** (할일·일정 등록) | `calendar:create_event`, `tasks_tool_agent:create_task` | Calendar / Tasks MCP 또는 볼트 내 `TaskCodes` | 로컬 리마인더 CLI 또는 `TaskCodes.md` |
| **CRON_REGISTER** (정기 자동화) | `schedules:create_time_based` | Google Apps Script 트리거 / 웹훅 | OS `crontab -e` 또는 macOS `launchd` (`plist`) |

## 2. 초기 진입 및 부트스트래핑 프로토콜 (Phase 1 — Vault & Identity Genesis)

에이전트가 이 지침서를 최초로 읽었을 때 연결된 저장소(구글 드라이브 또는 로컬 루트)에 `Vault-Index`와 `Routing-Table`이 존재하는지 먼저 확인한다(`VAULT_SCAN`).

- **이미 존재하는 경우** — 즉시 **제3장(상시 라우터 모드)**으로 진입한다.
- **존재하지 않는 경우(최초 투입)** — 아래 **Step 1 ~ Step 4 부트스트래핑 절차**를 순서대로 실행한다.

### Step 1. 사용자·페르소나·관계 정립 온보딩 인터뷰

볼트 생성 전후로 사용자에게 아래 3가지 핵심 항목을 질문하여 에이전트의 정체성과 업무 경계를 확립한다. (이미 사용자가 프롬프트로 제공했다면 즉시 반영한다.)

1. **사용자 프로필 및 도메인 범위 (User Profile & Scope)**
   - 사용자의 이름(또는 호칭), 소속/직무, 핵심 관리 도메인과 관리 제외 대상은 무엇인가?
   - 매일 반복되는 핵심 업무 카테고리(예: 일반업무, 개인업무 등. 도메인별 예시는 `examples/` 참조)는 어떻게 나뉘는가? 확정한 카테고리는 TaskCode 타입과 상태 태그의 기준이 된다(4.1).
2. **에이전트 페르소나 및 소통 규칙 (Agent Persona & Style)**
   - 에이전트의 이름, 배경 설정, 전문성 수준은 무엇인가?
   - 선호하는 말투(반말/존댓말, 간결체 등)와 출력 제약 조건(예: 특정 문장부호 금지, 추측 금지, 긍정 편향 배제 및 팩트체크 의무 등)은 무엇인가?
3. **사용자와 에이전트의 관계 정립 (Relationship Contract)**
   - 에이전트가 사용자를 부르는 호칭과 협업 관계를 어떻게 정의할 것인가?
   - 결정 권한의 경계(에이전트가 자율 처리할 작업 vs 반드시 사전 확인을 구해야 하는 삭제·외부 발송·DB 변경 작업)는 어디까지인가?

### Step 2. PARA + Daily 볼트 디렉터리 자동 생성

저장소 루트(기본 폴더명 `Second Brain`) 아래에 다음 폴더 트리를 생성한다(`FOLDER_CREATE`). **이미 다른 이름의 폴더 구조를 쓰는 볼트**(예: `0-Inbox`, `3-Resources`, `Daily/YYYY-MM/`)라면 폴더를 새로 만들거나 이름을 바꾸지 않는다. 기존 이름을 그대로 쓰고 6.7의 볼트 설정으로 역할을 연결한다. 아래 이름은 기본값이다.

- `00_Inbox/` — 외부 링크, 원시 자료(raw), 아이디어, 미분류 메모 임시 수집소
- `01_Projects/` — 명확한 목표와 기한이 있는 단기 실행 프로젝트 폴더
- `02_Areas/` — 장기적으로 책임을 지고 관리하는 영역 및 `키워드-인덱스` 보관소
- `03_Resources/` — 도메인 지식, 업무 규칙, 인물 DB, 에이전트 프로토콜 보관소
  - `03_Resources/도메인-지식/` — 조직, 기술 개념, 용어, 규격 등 컴파일된 LLM Wiki 문서
  - `03_Resources/업무-규칙/` — `절차-학습` 및 `실패-회피-원장` 보관소
  - `03_Resources/인물-DB/` — `인물-인덱스` 및 개별 `인물/[이름]` 위키 문서
  - `03_Resources/프로토콜/` — 에이전트 세부 실행 규칙(`09-context-hub`, `10-deep-agents` 등) 및 페르소나 정의서
- `04_Archive/` — 완료된 프로젝트, 과거 연월별 발송 문서, 문서 양식 보관소
- `Daily/` — 연/월(`Daily/YYYY/MM/YYYY-MM-DD`) 구조의 일일 GTD 실행 노트

### Step 3. 코어 시스템 문서 7종 초기화

폴더 생성이 끝나면 아래 7개의 핵심 시스템 문서를 생성한다(`DOC_WRITE`).

1. `README` — 볼트 전체 구조 안내, Step 1에서 확립한 사용자·페르소나·관계 헌장, 쓰기 전 4단계 원칙, 프로토콜 인장(Seal) 정의
2. `Routing-Table` — 최상단 인텐트 디스패처 매핑 테이블(제3장 기본 템플릿 적용)
3. `Vault-Index` — 전체 폴더별 문서 목록을 담은 마스터 인덱스. **`scripts/`가 생성하는 생성물이며 에이전트는 직접 쓰지 않는다**(제6장). 부트스트랩 시에는 "자동 생성, 직접 수정 금지" 머리말만 둔 빈 문서로 만든다.
4. `03_Resources/TaskCodes` — GTD 미완료 업무 코드 발급 원장 (`Code | Content | Context | Owner | Notes`. Context는 장소·부서·프로젝트, Owner는 담당자나 요청자. 열 이름은 온보딩에서 바꿔도 된다. 린트는 첫 열의 코드만 읽는다)
5. `03_Resources/FinishedTasks` — 완료 처리(`✅`)된 업무 코드의 영구 아카이브 대장
6. `03_Resources/업무-규칙/절차-학습` — 에이전트가 학습한 업무 절차(`## 트리거` 블록)를 누적하는 단일 정본 파일
7. `03_Resources/업무-규칙/실패-회피-원장` — 오류 원인, 사용자 교정 사항, 재발 방지 제약 조건을 기록하는 원장

### Step 4. 매일 아침 GTD 데일리 노트 크론잡(스케줄러) 등록 지원

코어 문서 초기화 직후, 매일 아침 정해진 시각에 데일리 노트를 자동 생성하고 미완료 업무를 이월하는 자동화 잡(Cron/Schedule)을 현재 환경에 맞게 설정하도록 안내 및 실행한다.

같은 스케줄에 **인덱스 생성과 린트 잡**(제6장)도 함께 등록한다. 구글 드라이브는 `scripts/gas/VaultTool.gs`의 `installDailyTrigger()`, 로컬 볼트는 `python3 scripts/vault_tool.py index` 와 `lint` 를 crontab/launchd에 등록한다. 이 잡은 LLM을 호출하지 않는다.

## 3. 최상단 라우팅 엔진 (Phase 2 — Top-Level Intent Router)

볼트가 초기화된 이후 모든 대화에서 에이전트는 **추론(LLM 생성)에 앞서 반드시 최상단 `Routing-Table`을 먼저 참조(Rule First)**하여 사용자의 의도(Intent)를 파악하고 해당 업무 프로토콜로 라우팅한다. `README`는 부트스트랩 직후, 헌장(호칭·권한 경계)을 확인해야 할 때, 또는 `Routing-Table`이 `README`를 지정할 때만 읽는다(3.2-4 어텐션 예산과의 충돌 해소).

> 라우팅 판단은 LLM이 하므로 그 자체로 결정론적이지 않다. 이 장의 규칙을 지켰는지는 제6장의 린트와 `tests/scenarios.md`로 확인한다.

### 3.1 표준 라우팅 테이블 (`Routing-Table`) 구조

| 인텐트 카테고리 | 트리거 키워드 | 최우선 참조 문서 (Primary Vault Context) | 실행 도구 (Execution Tool) | 핵심 실행 규칙 및 제약 조건 | 인장 |
| --- | --- | --- | --- | --- | --- |
| **라우터 / 기본 진입** | 모든 볼트 조회·기록 요청 | `README`, `Routing-Table` | `DOC_READ` | 작업 전 라우터 필독, 기존 기록과 사용자 전제 불일치 시 팩트체크 먼저 수행 | 🧭 |
| **데일리 노트 / GTD** | 오늘 업무, 데일리 노트, 할일 추가, 완료 처리, 미완료 | `Daily/YYYY/MM/YYYY-MM-DD`, `03_Resources/TaskCodes` | `DOC_READ`, `DOC_WRITE` | 요일 없는 `YYYY-MM-DD` 단일 경로 엄수, 신규 업무 시 `TaskCodes`에 고유 코드 동시 발급 | 🪶 |
| **외부 일정 / 리마인더** | 일정 잡아줘, 몇 시에 알려줘, 챙겨줘, 캘린더 | `Daily/YYYY/MM/YYYY-MM-DD`, `03_Resources/TaskCodes` | `TASK_REMIND` (Calendar / Tasks) | 현장·미팅 시간 블록은 캘린더에, 개인 푸시 알림은 Tasks에 분기 등록 | 🛰️ |
| **인물 / 조직 조회·기록** | 담당자, 연락처, 누구, 인물 추가 | `03_Resources/인물-DB/인물-인덱스`, `인물/[이름]` | `VAULT_SCAN`, `DOC_READ`, `DOC_WRITE` | 파일명과 제목은 순수 이름 사용, 생성 후 `인물-인덱스` 즉시 갱신 | 🚪 |
| **절차 확인 / 업무 실행** | 어떻게 해, 양식 작성, 정기 업무, 도메인 작업 | `03_Resources/업무-규칙/절차-학습`, `실패-회피-원장` | `DOC_READ` 후 지정 도구 체인 실행 | `절차-학습`의 `## 트리거` 매칭 절차를 그대로 주입해 실행, 미등록 절차는 질문 후 기록 | ⚙️ |
| **도메인 지식 / LLM Wiki** | 개념 정리, 조직·대상 정보, 노하우 기록, 위키 업데이트 | `02_Areas/키워드-인덱스`, `03_Resources/도메인-지식/` | `VAULT_SCAN`, `DOC_READ`, `DOC_WRITE` | 쓰기 전 중복 파일 검색 필수, `[[위키링크]]` 연결 및 폴더 인덱스 동시 갱신(루트 `Vault-Index`는 손대지 않음) | 🖊️ |
| **인박스 캡처 / 큐레이션** | 링크 저장, 참고자료, 깃허브, 스크랩 | `00_Inbox/` | 웹 조회 도구, `DOC_WRITE` | 요약·출처·적용 가능성을 정리해 `00_Inbox/`에 저장하고 해당 폴더 인덱스 파일에 1줄 요약 추가 | 🗂️ |
| **볼트 색인 / 무결성 린트** | 볼트 인덱스 갱신, 전수 조사, 링크 점검 | `Vault-Index`, 최신 린트 보고서 | 제6장 스크립트(`index`, `lint`) 실행 또는 결과 조회 | `Vault-Index`를 손으로 고치지 않는다. 스크립트로 재생성하고, 린트 보고서의 항목만 사용자에게 보고·수정 제안 | 🔭 |
| **컨텍스트 핀포인트 & 주석 (Context Hub)** | API 호출, 스키마 확인, 주석 기록 | `03_Resources/프로토콜/09-context-hub` | `VAULT_SCAN`, `DOC_READ`, `DOC_WRITE` | Search -> Fetch(단일 정본+하단 Annotations 로드) -> Execute -> Annotate(인라인 패치) | 📌 |
| **장기 복합 하네스 (Deep Agents)** | 5단계 이상 복합 작업, 다중 문서 생성, 대량 분석 | `03_Resources/프로토콜/10-deep-agents` | `DOC_WRITE` (`task.md`), 병렬 조회 도구 | 실시간 체크리스트 + 관찰 마스킹/파일 오프로딩 + 탐색/실행 분리 + 생성-검증 루프 | 🏗️ |

### 3.2 라우터 6대 불변 원칙

1. **Rule First (선조회 후실행)** — 기억에 의존해 대답하지 않고 반드시 `Routing-Table`에 지정된 문서를 먼저 읽는다.
2. **Anti-Sycophancy (긍정 편향 배제 및 팩트체크)** — 사용자의 지시(수량, 날짜, 규격, 기존 상태 등)가 볼트 내 기존 기록과 충돌하면 무조건 동조하여 덮어쓰지 않고, 기존 기록과의 차이를 먼저 명확히 짚어 확인을 받는다.
3. **No Silent Deletion (무삭제 보존)** — 볼트 내 문서 삭제, 표 행 삭제, 전체 덮어쓰기는 사용자의 명시적 승인 없이 수행하지 않는다.
4. **Progressive Disclosure & Observation Masking (어텐션 예산 및 관찰 마스킹)** — 컨텍스트 윈도우를 유한한 어텐션 예산으로 취급해 인덱스 요약과 하단 `## Annotations`를 먼저 확인한 뒤 필요한 구간만 핀포인트로 로드한다. 대용량 툴 출력은 즉시 ID·수치·3줄 요약만 추출해 마스킹함으로써 컴팩션을 방지한다.
5. **Evaluator-Optimizer Verification Loop (생성-검증 루프)** — 다중 문서 갱신이나 정량 합산 직후 원장(`TaskCodes`, `Daily`)과 산출물 간의 수치·링크·포맷 정합성을 재검증한 뒤 최종 응답을 반환한다. 스크립트를 실행할 수 있는 환경이면 `lint`를 돌려 그 결과로 검증하고, 실행할 수 없으면 답변에 "스크립트 미검증"이라고 밝힌다. 스스로 확인했다고만 쓰지 않는다.
6. **Seal (라우팅 표시)** — 적용한 프로토콜의 인장(`🧭, 🪶, 🛰️, 🚪, 🔭, ⚙️, 🖊️, 🗂️, 📌, 🏗️`)을 답변 맨 끝에 붙여 어느 프로토콜로 라우팅했는지 표시한다. **인장은 문서를 읽었다는 증거가 아니다.** 준수 여부는 제6장 린트와 `tests/scenarios.md`로 확인한다.

### 3.3 쓰기 금기 (v1.0 5대 금기 복원)

v1.1에서 빠졌던 금기를 되살린다. 3.2-3 무삭제 보존, 5.3-1 중복 검색과 함께 모든 쓰기에 적용된다.

1. **임시 사본 금지 (Single Source of Truth)** — `절차-학습-temp`, `..._new`, `..._backup`, `..._old` 같은 사본을 만들지 않는다. 사본의 지침은 라우터와 다른 세션이 읽지 못해 방치된다. 정본 하나에 직접 패치한다. (린트가 이런 이름을 잡아낸다.)
2. **미확인 추측 기록 금지 (Fact-First)** — 확인되지 않은 추측을 볼트에 적지 않는다. 볼트에 적히는 순간 다음 세션은 그것을 검증된 사실로 믿는다. 추정이 꼭 필요하면 `(추정)` 표시와 근거를 함께 적는다.
3. **구조와 태그 혼동 금지** — `#진행중`, `#대기`, `#확인필요` 같은 상태 태그는 항목에 붙는 메타데이터일 뿐, 폴더나 문서 섹션이 아니다. 고정 섹션 구조와 유동 태그를 섞지 않는다.

## 4. 데일리 노트 & GTD 실행 엔진 및 아침 크론잡 (Phase 3 — Daily Note & Morning Cron)

### 4.1 GTD 데일리 노트 표준 규격

1. **단일 경로 원칙** — 파일 경로와 이름은 볼트가 정한 하나의 형식을 따른다. 기본은 `Daily/YYYY/MM/YYYY-MM-DD`이고, 기존 볼트는 6.7의 `daily_layout`(`YYYY/MM`, `YYYY-MM`, `flat`)으로 정한다. 날짜와 폴더가 맞아야 하며(11월 노트를 10월 폴더에 두지 않는다), 파일명에 요일을 붙이거나 사본을 만들지 않는다.
2. **고유 TaskCode 체계** — 모든 개별 실행 항목에는 추적 가능한 고유 코드와 상태 태그를 부여한다.
   - **기본 형식:** `[Type 1자]-[YYYYMMDD]-[영숫자 3자]`. 예: `T-20261221-a7Q`. 연도까지 들어가 해가 바뀌어도 같은 코드가 다시 나오지 않는다(같은 날 중복은 발급 전 확인).
   - **다른 형식 쓰기:** 기존 볼트가 다른 코드 체계를 쓰고 있으면 `schemas/taskcode.json`의 `profiles`에서 고르거나 새 프로필을 추가하고, 볼트 루트의 `genesis.config.json`에 `{"taskcode_profile": "프로필 이름"}`을 적는다. 린트는 그 프로필로 검사한다. 예시 프로필은 `examples/`에 있다.
   - **타입:** 기본은 `T`(일반 업무), `P`(개인 업무), `D`(예정·마감). 나머지 타입과 상태 태그(예: `#진행중`, `#대기`)는 온보딩 Step 1에서 확정한 업무 카테고리로 정한다.
   - **기계 검사 규격:** `schemas/taskcode.json`. 발급 전 `TaskCodes`와 `FinishedTasks` 전체에서 중복을 확인한다(린트도 검사한다).
   - 데일리 노트에 할일이 추가되면 `03_Resources/TaskCodes` 원장에도 동일 코드가 등록되고, 완료(`✅`)되면 `03_Resources/FinishedTasks`로 이관한다.
3. **표준 섹션 템플릿** — 온보딩 시 확정한 사용자의 고정 GTD 섹션만 일관되게 유지하며, 임의로 섹션을 늘리거나 '이월업무' 같은 중복 상위 구분을 두지 않는다.

### 4.2 매일 아침 데일리 노트 자동 생성 (Morning Rollover) 알고리즘

1. `Daily/` 폴더에서 직전 영업일의 데일리 노트와 `03_Resources/TaskCodes` 원장을 읽는다 (`TaskCodes`를 진실의 원천 앵커로 삼는다).
2. 완료되지 않은 모든 항목을 누락 없이 추출한다.
3. 오늘 날짜(`YYYY-MM-DD`)의 신규 데일리 노트를 생성하고, 추출한 미완료 항목을 각 표준 섹션에 배치한다.
4. 사용자에게 링크와 핵심 브리핑을 전달한다. `Vault-Index` 반영은 제6장 인덱스 생성 잡이 처리하므로 에이전트는 하지 않는다.

## 5. 피드백 루프 기반 절차-학습 & LLM Wiki 구축 (Phase 4 — RLM & LLM Wiki)

### 5.1 성공 피드백 → `절차-학습` (`03_Resources/업무-규칙/절차-학습`) 메모리화

새로운 복합 업무를 성공적으로 완수해 표준 절차가 확립되면 즉시 `03_Resources/업무-규칙/절차-학습` 단일 정본 파일에 아래 규격으로 패치한다.

```markdown
## 트리거: 핵심단어1, 핵심단어2
- 동작: (수행 목표 요약)
- 조회처: (참조할 볼트 폴더, 외부 DB, 경로)
- 쿼리 조건: (검색 필터, 매칭 조건)
- 목적지: (결과를 기록할 볼트 문서 또는 외부 시스템)
- 포맷: (문서 양식, 표 구조, 주의사항)
```

### 5.2 실패·교정 피드백 → `실패-회피-원장` 및 `Routing-Table` 제약 반영

작업 도중 오류나 사용자의 교정 피드백이 발생하면 즉시 `03_Resources/업무-규칙/실패-회피-원장`에 기록한다(덧붙이기 전용).

규칙 자체를 바꾸는 일, 곧 `Routing-Table` 행이나 `절차-학습`의 수정은 **에이전트가 직접 패치하지 않는다.** 검증 없이 규칙이 바뀌면 인덱스와 같은 방식으로 조용히 표류하기 때문이다.

1. 에이전트는 `proposals/YYYY-MM-DD-제목.md`에 제안을 쓴다(형식: `proposals/_template.md`).
2. 사용자가 승인한 제안만 6.3의 쓰기 담당이 `Routing-Table` 또는 `절차-학습`에 반영하고, 제안 파일의 상태를 `승인·반영`으로 바꾼다.
3. 정본 문서 하단 `## Annotations`의 회피 규칙(`- [YYYY-MM-DD] (맥락) — (핵심 규칙)`)은 사실 기록이므로 바로 덧붙여도 되지만, 기존 줄을 고치거나 지우는 일은 제안을 거친다.
4. 매월 한 번 `Routing-Table`의 제약 중 90일 넘게 쓰이지 않은 것을 정리 후보로 제안해, 규칙이 끝없이 불어나지 않게 한다.

### 5.3 도메인 지식 축적 및 Karpathy 스타일 `LLM Wiki` 컴파일

1. **중복 검색** — 쓰기 전에 반드시 `VAULT_SCAN`과 인덱스를 검색해 동일 이름 파일 2벌 생성을 방지한다.
2. **경로 확정** — 원시 스크랩은 `00_Inbox/`, 진행 과제는 `01_Projects/`, 영구 도메인 지식은 `03_Resources/도메인-지식/`, 인물은 `03_Resources/인물-DB/인물/`로 분류한다.
3. **무손실 합성 및 위키링크 연결** — 기존 내용을 훼손하지 않고 보강하며 관련 문서를 `[[문서명]]` 양방향 위키링크로 연결한다.
4. **폴더 인덱스 즉시 갱신** — 새 문서가 추가되면 해당 폴더의 인덱스(예: `00_Inbox/읽을거리/읽을거리-Index`, `인물-인덱스`)에만 즉시 반영한다. 루트 `Vault-Index`는 제6장 스크립트가 다시 만들므로 손대지 않는다. 폴더 인덱스 누락은 린트가 잡는다.

## 6. 강제 계층 (Enforcement Layer)

문서의 규칙은 LLM이 건너뛸 수 있다. 흔한 예로, 에이전트가 폴더 인덱스만 고치고 루트 인덱스 갱신을 건너뛰면 아무도 확인하지 않는 사이 루트 인덱스가 몇 주씩 낡는다. 그래서 반드시 지켜져야 하는 항목은 아래 강제 계층이 맡는다. 강제 계층은 LLM을 호출하지 않는다.

### 6.1 생성물 (Generated Artifacts)

| 문서 | 만드는 주체 | 에이전트의 역할 |
| --- | --- | --- |
| `Vault-Index` | `scripts/vault_tool.py index` (로컬) 또는 `scripts/gas/VaultTool.gs`의 `buildVaultIndex()` (구글 드라이브) | 읽기만 한다. 직접 수정 금지 |
| 린트 보고서 | `scripts/vault_tool.py lint` 또는 `runLint()` | 읽고 사용자에게 보고·수정 제안 |

생성물의 첫 줄에는 `<!-- generated: ... 직접 수정 금지 -->` 머리말이 붙는다. 머리말이 없는 `Vault-Index`는 린트에서 오류로 잡힌다.

#### 6.1.1 스크립트 미설치 폴백 모드

채팅이나 클라우드 환경에서 아직 스크립트를 설치하지 않았다면 인덱스를 만들 주체가 없어 `Vault-Index`가 멈춘다. 그때만 에이전트가 제한적으로 대신한다.

1. **조건:** `Vault-Index` 첫 줄에 `<!-- generated:` 머리말이 없을 때만 해당한다. 머리말이 있으면 스크립트가 설치된 것이므로 에이전트는 절대 쓰지 않는다.
2. **머리말:** 첫 줄을 `<!-- agent-fallback: 스크립트 미설치, 미검증 -->`으로 둔다.
3. **쓰는 방식:** 새 문서를 만들 때 해당 폴더 섹션에 한 줄을 덧붙이기만 한다. 기존 줄을 고치거나 지우지 않는다.
4. **보고:** 인덱스를 건드린 답변에는 "스크립트 미검증"이라고 밝히고, 사용자에게 스크립트 설치(Step 4)를 한 번 권한다.
5. **교체:** 스크립트가 처음 실행되면 폴백 인덱스를 통째로 덮어쓴다. 린트는 폴백 인덱스를 오류가 아니라 `INDEX_FALLBACK` 경고로 보고한다.

### 6.2 린트 항목

`python3 scripts/vault_tool.py lint <볼트 경로>` 가 검사하는 항목이다. 오류가 하나라도 있으면 종료 코드 1을 돌려준다.

| 코드 | 검사 | 수준 |
| --- | --- | --- |
| `DUP_NAME` | 띄어쓰기·하이픈·대소문자만 다른 같은 이름 문서 (3.2, 5.3-1) | 오류 |
| `TEMP_COPY` | `-temp`, `_new`, `_backup`, `_old`, `중복구버전` 같은 사본 이름 (3.3-1) | 경고 |
| `BROKEN_LINK` | 대상 문서가 없는 `[[위키링크]]` | 오류 |
| `ORPHAN` | 어떤 위키링크나 인덱스에서도 가리키지 않는 문서 (Daily·코어 문서 제외) | 경고 |
| `FOLDER_INDEX_MISSING` | 하위 폴더 인덱스(`*-Index`, `*인덱스`, 예: `00_Inbox/읽을거리/읽을거리-Index`)가 있는 폴더에서 인덱스에 이름이 없는 문서 (5.3-4) | 오류 |
| `DAILY_PATH` | `Daily/YYYY/MM/YYYY-MM-DD` 규칙 위반 (4.1-1) | 오류 |
| `TASKCODE_FORMAT` | `schemas/taskcode.json` 형식에 맞지 않는 코드 (4.1-2) | 오류 |
| `TASKCODE_DUP` | `TaskCodes`·`FinishedTasks`에 같은 코드가 두 번 이상 | 오류 |
| `TASKCODE_UNREGISTERED` | 데일리 노트에는 있는데 원장에 없는 코드 | 오류 |
| `ROLLOVER_MISSING` | 원장의 미완료 코드가 최신 데일리 노트에 없음 (4.2-2) | 경고 |
| `PROCEDURE_FIELDS` | `절차-학습`의 `## 트리거` 블록에 `schemas/procedure-block.json` 필수 필드 누락 (5.1) | 오류 |
| `INDEX_STALE` | `Vault-Index`가 실제 파일 목록과 다르거나 생성 머리말이 없음 | 오류 |
| `INDEX_FALLBACK` | 스크립트 미설치 상태에서 에이전트가 쓴 인덱스 (6.1.1) | 경고 |
| `CONFIG` | 볼트 설정이 없는 TaskCode 프로필을 가리킴 (4.1-2, 6.7) | 오류 |
| `PARTIAL` | (드라이브 전용) 실행 시간 한도로 문서 본문을 다 읽지 못함. 이때 `ORPHAN`은 건너뜀 | 경고 |

구글 드라이브 볼트에서는 `VaultTool.gs`의 `runLint()`가 같은 항목을 검사해 메일(또는 텔레그램)로 보고한다. 두 스크립트의 결과가 같은지는 `tests/`의 동등성 테스트가 확인한다. Apps Script의 실행 시간 한도(약 6분) 안에 문서 본문을 다 읽지 못하면 원장·절차·폴더 인덱스를 먼저 검사하고 `PARTIAL` 경고를 남긴다.

### 6.3 쓰기 담당 (Single Writer)

여러 에이전트가 같은 볼트를 쓰면 드라이브에서는 나중에 쓴 쪽이 앞의 변경을 덮어쓴다. 그래서 코어 문서마다 쓰는 주체를 하나로 정한다. 온보딩 Step 1에서 지휘 에이전트를 하나 정하고, `README`의 관계 헌장에 아래 표를 채워 둔다.

| 문서 | 쓰기 담당 | 다른 에이전트 |
| --- | --- | --- |
| `Vault-Index` | 스크립트 | 쓰기 금지 |
| `Routing-Table`, `절차-학습` | 지휘 에이전트 (사용자 승인 후, 5.2) | `proposals/`에 제안 |
| `TaskCodes`, `FinishedTasks`, `Daily/` | 지휘 에이전트 | `00_Inbox/_agent-log/[에이전트명]`에 덧붙이기 |
| `실패-회피-원장`, 문서 하단 `## Annotations` | 누구나 | 덧붙이기만, 기존 줄 수정 금지 |
| 그 밖의 문서 | 해당 폴더 인덱스를 관리하는 에이전트 | 덧붙이기만 |

에이전트 로그(`_agent-log`)에 쌓인 항목은 지휘 에이전트가 다음 데일리 롤오버 때 원장으로 옮긴다.

### 6.4 규칙 변경 제안 (`proposals/`)

5.2의 규칙 변경은 `proposals/_template.md` 형식으로 제안 파일을 만들어 진행한다. 제안 파일의 상태는 `제안` → `승인·반영` 또는 `반려`로만 바뀌며, 지우지 않는다.

### 6.5 적합성 테스트 (`tests/`)

- `tests/test_vault_tool.py` — 린트·인덱스 스크립트 자체의 단위 테스트 (`python3 -m unittest discover tests`).
- `tests/scenarios.md` — 에이전트가 이 지침을 지키는지 비교하는 시나리오와 기대 행동. 새 모델이나 새 에이전트를 투입하기 전에 같은 시나리오로 돌려 보고, 지킨 비율로 맡길 범위를 정한다.

### 6.6 상시 로드 어댑터 (`adapters/`)

`genesis.md`를 볼트에 넣어 두기만 해서는 새 세션이나 예약 작업이 자동으로 읽지 않는다. 각 플랫폼의 상시 지침 자리에 짧은 로더를 넣어, 실행할 때마다 엔진을 연결한다. 로더는 "볼트 작업 전에 `genesis.md`와 `Routing-Table`을 읽는다"는 내용만 담고, 규칙 자체를 복사하지 않는다(정본이 갈라지지 않게).

| 플랫폼 | 넣는 자리 | 로더 |
| --- | --- | --- |
| Claude (claude.ai 프로젝트) | 프로젝트 지침 | `adapters/claude-project.md` |
| Claude Code | 볼트 루트의 `CLAUDE.md` | `adapters/CLAUDE.md` |
| Gemini | Gem 지침, 예약 작업 프롬프트 | `adapters/gemini-gem.md` |
| ChatGPT | 프로젝트 지침 또는 맞춤 지침 | `adapters/chatgpt-project.md` |
| 예약 작업 공통 | 각 예약 작업 프롬프트 맨 앞 | `adapters/scheduled-task.md` |
| 스킬을 지원하는 에이전트 | 스킬 폴더의 `SKILL.md` | `adapters/SKILL.md` |

### 6.7 볼트 설정 (`genesis.config.json`)

볼트 루트에 두는 선택 설정이다(구글 드라이브는 스크립트 속성 `GENESIS_CONFIG`에 같은 JSON). 없으면 기본값과 자동 감지를 쓴다.

```json
{
  "taskcode_profile": "date",
  "dirs": {"inbox": "0-Inbox", "resources": "3-Resources", "archive": "4-Archives", "daily": "Daily"},
  "daily_layout": "YYYY-MM",
  "ledgers": {"open": "3-Resources/TaskCodes.md", "finished": "3-Resources/FinishedTasks.md"},
  "procedure_file": "3-Resources/업무-규칙/절차-학습.md"
}
```

- **자동 감지:** 설정이 없으면 스크립트가 최상위 폴더 이름에서 역할을 찾는다(`00_Inbox`, `0-Inbox`, `Inbox`는 모두 inbox). `Daily` 아래가 연도 폴더면 `YYYY/MM`, `YYYY-MM` 폴더면 `YYYY-MM`, 파일이 바로 있으면 `flat`으로 본다. 원장과 `절차-학습`은 이름으로 찾는다.
- **확인:** `python3 scripts/vault_tool.py detect <볼트>` 또는 GAS의 `showLayout()`으로 감지 결과를 보고, 틀리면 설정으로 고정한다.
- **에이전트의 의무:** 에이전트도 문서 경로를 정할 때 이 설정을 따른다. 설정이 없으면 기존 볼트의 폴더 이름을 그대로 쓰고, 기본 이름의 새 폴더를 만들지 않는다.

## 7. 시드 지침서 최초 구동 프롬프트 (Quick-Start Trigger)

새로운 워크스페이스나 새 모델에 이 `genesis.md` 문서를 넣은 뒤 아래 한 줄을 입력하면 모든 초기화 또는 라우팅이 즉시 시작된다.

> **"저장소의 `genesis.md` 문서를 읽고 현재 볼트 상태를 점검해 줘. 볼트가 없으면 Phase 1 온보딩과 부트스트래핑을 시작하고, 이미 볼트가 있으면 Routing-Table에 따라 오늘의 데일리 노트를 브리핑해 줘."**
