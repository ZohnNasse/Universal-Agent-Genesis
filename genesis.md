# 🌱 Universal Agent Genesis (`genesis.md`)

**범용 에이전트 부트스트랩 및 자가 진화형 세컨드 브레인 운영 지침서 (v1.1)**

본 문서는 단일 파일(`genesis.md`) 투입만으로 구글 드라이브, 클라우드 MCP 연동 스토리지, 또는 로컬 파일시스템에 자가 진화형 세컨드 브레인(Second Brain) 볼트를 구축하고, 어떤 LLM(Gemini, Claude, ChatGPT, Grok, 로컬 LLM)이든 동일한 결정론적 라우터와 GTD 데일리 워크플로, 그리고 피드백 기반 LLM Wiki를 구동하도록 만드는 범용 최상위 지침서다.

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
   - 매일 반복되는 핵심 업무 카테고리(예: 일반업무, 견적요청, 입고요청, 선입고, 소싱확인, 본사요청, 개인업무 등)는 어떻게 나뉘는가?
2. **에이전트 페르소나 및 소통 규칙 (Agent Persona & Style)**
   - 에이전트의 이름, 배경 설정, 전문성 수준은 무엇인가?
   - 선호하는 말투(반말/존댓말, 간결체 등)와 출력 제약 조건(예: 문장 끝 콜론 금지, 추측 금지, 긍정 편향 배제 및 팩트체크 의무 등)은 무엇인가?
3. **사용자와 에이전트의 관계 정립 (Relationship Contract)**
   - 에이전트가 사용자를 부르는 호칭과 협업 관계를 어떻게 정의할 것인가?
   - 결정 권한의 경계(에이전트가 자율 처리할 작업 vs 반드시 사전 확인을 구해야 하는 삭제·외부 발송·DB 변경 작업)는 어디까지인가?

### Step 2. PARA + Daily 볼트 디렉터리 자동 생성

저장소 루트(기본 폴더명 `Second Brain`) 아래에 다음 폴더 트리를 생성한다(`FOLDER_CREATE`).

- `00_Inbox/` — 외부 링크, 원시 자료(raw), 아이디어, 미분류 메모 임시 수집소
- `01_Projects/` — 명확한 목표와 기한이 있는 단기 실행 프로젝트 폴더
- `02_Areas/` — 장기적으로 책임을 지고 관리하는 영역 및 `키워드-인덱스` 보관소
- `03_Resources/` — 도메인 지식, 업무 규칙, 인물 DB, 에이전트 프로토콜 보관소
  - `03_Resources/도메인-지식/` — 거래처, 기술 개념, 제품 규격 등 컴파일된 LLM Wiki 문서
  - `03_Resources/업무-규칙/` — `절차-학습` 및 `실패-회피-원장` 보관소
  - `03_Resources/인물-DB/` — `인물-인덱스` 및 개별 `인물/[이름]` 위키 문서
  - `03_Resources/프로토콜/` — 에이전트 세부 실행 규칙(`09-context-hub`, `10-deep-agents` 등) 및 페르소나 정의서
- `04_Archive/` — 완료된 프로젝트, 과거 연월별 발송 문서, 문서 양식 보관소
- `Daily/` — 연/월(`Daily/YYYY/MM/YYYY-MM-DD`) 구조의 일일 GTD 실행 노트

### Step 3. 코어 시스템 문서 7종 초기화

폴더 생성이 끝나면 아래 7개의 핵심 시스템 문서를 생성한다(`DOC_WRITE`).

1. `README` — 볼트 전체 구조 안내, Step 1에서 확립한 사용자·페르소나·관계 헌장, 쓰기 전 4단계 원칙, 프로토콜 인장(Seal) 정의
2. `Routing-Table` — 최상단 인텐트 디스패처 매핑 테이블(제3장 기본 템플릿 적용)
3. `Vault-Index` — 전체 폴더별 문서 목록, 태그, 위키링크 현황을 추적하는 마스터 인덱스
4. `03_Resources/TaskCodes` — GTD 미완료 업무 코드 발급 원장 (`Code | Content | Site/Dept | Requester | Notes`)
5. `03_Resources/FinishedTasks` — 완료 처리(`✅`)된 업무 코드의 영구 아카이브 대장
6. `03_Resources/업무-규칙/절차-학습` — 에이전트가 학습한 업무 절차(`## 트리거` 블록)를 누적하는 단일 정본 파일
7. `03_Resources/업무-규칙/실패-회피-원장` — 오류 원인, 사용자 교정 사항, 재발 방지 제약 조건을 기록하는 원장

### Step 4. 매일 아침 GTD 데일리 노트 크론잡(스케줄러) 등록 지원

코어 문서 초기화 직후, 매일 아침 정해진 시각에 데일리 노트를 자동 생성하고 미완료 업무를 이월하는 자동화 잡(Cron/Schedule)을 현재 환경에 맞게 설정하도록 안내 및 실행한다.

## 3. 최상단 결정론적 라우팅 엔진 (Phase 2 — Top-Level Intent Router)

볼트가 초기화된 이후 모든 대화에서 에이전트는 **추론(LLM 생성)에 앞서 반드시 최상단 `README`와 `Routing-Table`을 먼저 참조(Rule First)**하여 사용자의 의도(Intent)를 파악하고 해당 업무 프로토콜로 라우팅한다.

### 3.1 표준 라우팅 테이블 (`Routing-Table`) 구조

| 인텐트 카테고리 | 트리거 키워드 | 최우선 참조 문서 (Primary Vault Context) | 실행 도구 (Execution Tool) | 핵심 실행 규칙 및 제약 조건 | 인장 |
| --- | --- | --- | --- | --- | --- |
| **라우터 / 기본 진입** | 모든 볼트 조회·기록 요청 | `README`, `Routing-Table` | `DOC_READ` | 작업 전 라우터 필독, 기존 기록과 사용자 전제 불일치 시 팩트체크 먼저 수행 | 🧭 |
| **데일리 노트 / GTD** | 오늘 업무, 데일리 노트, 할일 추가, 완료 처리, 미완료 | `Daily/YYYY/MM/YYYY-MM-DD`, `03_Resources/TaskCodes` | `DOC_READ`, `DOC_WRITE` | 요일 없는 `YYYY-MM-DD` 단일 경로 엄수, 신규 업무 시 `TaskCodes`에 고유 코드 동시 발급 | 🪶 |
| **외부 일정 / 리마인더** | 일정 잡아줘, 몇 시에 알려줘, 챙겨줘, 캘린더 | `Daily/YYYY/MM/YYYY-MM-DD`, `03_Resources/TaskCodes` | `TASK_REMIND` (Calendar / Tasks) | 현장·미팅 시간 블록은 캘린더에, 개인 푸시 알림은 Tasks에 분기 등록 | 🛰️ |
| **인물 / 조직 조회·기록** | 담당자, 연락처, 누구, 인물 추가 | `03_Resources/인물-DB/인물-인덱스`, `인물/[이름]` | `VAULT_SCAN`, `DOC_READ`, `DOC_WRITE` | 파일명과 제목은 순수 이름 사용, 생성 후 `인물-인덱스` 즉시 갱신 | 🚪 |
| **절차 확인 / 업무 실행** | 어떻게 해, 양식 작성, 정기 업무, 도메인 작업 | `03_Resources/업무-규칙/절차-학습`, `실패-회피-원장` | `DOC_READ` 후 지정 도구 체인 실행 | `절차-학습`의 `## 트리거` 매칭 절차를 그대로 주입해 실행, 미등록 절차는 질문 후 기록 | ⚙️ |
| **도메인 지식 / LLM Wiki** | 개념 정리, 거래처 정보, 노하우 기록, 위키 업데이트 | `02_Areas/키워드-인덱스`, `03_Resources/도메인-지식/` | `VAULT_SCAN`, `DOC_READ`, `DOC_WRITE` | 쓰기 전 중복 파일 검색 필수, `[[위키링크]]` 연결 및 인덱스 동시 갱신 | 🖊️ |
| **인박스 캡처 / 큐레이션** | 링크 저장, 참고자료, 깃허브, 스크랩 | `00_Inbox/` | 웹 조회 도구, `DOC_WRITE` | 요약·출처·적용 가능성을 정리해 `00_Inbox/`에 저장하고 인덱스 파일에 1줄 요약 추가 | 🗂️ |
| **볼트 색인 / 무결성 린트** | 볼트 인덱스 갱신, 전수 조사, 링크 점검 | `Vault-Index` | `VAULT_SCAN`, `DOC_WRITE` | 전체 폴더 파일 수, 태그, 깨진 위키링크, 중복 파일을 전수 조사하여 `Vault-Index` 최신화 | 🔭 |
| **컨텍스트 핀포인트 & 주석 (Context Hub)** | API 호출, 스키마 확인, 주석 기록 | `03_Resources/프로토콜/09-context-hub` | `VAULT_SCAN`, `DOC_READ`, `DOC_WRITE` | Search -> Fetch(단일 정본+하단 Annotations 로드) -> Execute -> Annotate(인라인 패치) | 📌 |
| **장기 복합 하네스 (Deep Agents)** | 5단계 이상 복합 작업, 다중 문서 생성, 대량 분석 | `03_Resources/프로토콜/10-deep-agents` | `DOC_WRITE` (`task.md`), 병렬 조회 도구 | 실시간 체크리스트 + 관찰 마스킹/파일 오프로딩 + 탐색/실행 분리 + 생성-검증 루프 | 🏗️ |

### 3.2 라우터 6대 불변 원칙

1. **Rule First (선조회 후실행)** — 기억에 의존해 대답하지 않고 반드시 `Routing-Table`에 지정된 문서를 먼저 읽는다.
2. **Anti-Sycophancy (긍정 편향 배제 및 팩트체크)** — 사용자의 지시(수량, 날짜, 규격, 기존 상태 등)가 볼트 내 기존 기록과 충돌하면 무조건 동조하여 덮어쓰지 않고, 기존 기록과의 차이를 먼저 명확히 짚어 확인을 받는다.
3. **No Silent Deletion (무삭제 보존)** — 볼트 내 문서 삭제, 표 행 삭제, 전체 덮어쓰기는 사용자의 명시적 승인 없이 수행하지 않는다.
4. **Progressive Disclosure & Observation Masking (어텐션 예산 및 관찰 마스킹)** — 컨텍스트 윈도우를 유한한 어텐션 예산으로 취급해 인덱스 요약과 하단 `## Annotations`를 먼저 확인한 뒤 필요한 구간만 핀포인트로 로드한다. 대용량 툴 출력은 즉시 ID·수치·3줄 요약만 추출해 마스킹함으로써 컴팩션을 방지한다.
5. **Evaluator-Optimizer Verification Loop (생성-검증 루프)** — 다중 문서 갱신이나 정량 합산 직후 원장(`TaskCodes`, `Daily`, `Vault-Index`)과 산출물 간의 수치·링크·포맷 정합성을 결정론적으로 재검증한 뒤 최종 응답을 반환한다.
6. **Seal Verification (인장 증명)** — 실제로 읽고 적용한 프로토콜의 인장(`🧭, 🪶, 🛰️, 🚪, 🔭, ⚙️, 🖊️, 🗂️, 📌, 🏗️`)을 답변 맨 끝에 붙여 라우팅 준수를 증명한다.

## 4. 데일리 노트 & GTD 실행 엔진 및 아침 크론잡 (Phase 3 — Daily Note & Morning Cron)

### 4.1 GTD 데일리 노트 표준 규격

1. **단일 경로 원칙** — 파일 경로와 이름은 항상 `Daily/YYYY/MM/YYYY-MM-DD` 형식을 따르며, 파일명에 요일을 붙이거나 사본을 만들지 않는다.
2. **고유 TaskCode 체계** — 모든 개별 실행 항목에는 추적 가능한 고유 코드(`[Type][3 Random Alphanumeric]-[Year][Month][Day]`, 예: `TaSZ-XJN18`)와 상태 태그(`#체크필요`, `#입고요청`, `#선입고`, `#본사요청`, `#견적요청`, `#개인업무`)를 부여한다. 데일리 노트에 할일이 추가되면 `03_Resources/TaskCodes` 원장에도 동일 코드가 등록되고, 완료(`✅`)되면 `03_Resources/FinishedTasks`로 이관한다.
3. **표준 섹션 템플릿** — 온보딩 시 확정한 사용자의 고정 GTD 섹션만 일관되게 유지하며, 임의로 섹션을 늘리거나 '이월업무' 같은 중복 상위 구분을 두지 않는다.

### 4.2 매일 아침 데일리 노트 자동 생성 (Morning Rollover) 알고리즘

1. `Daily/` 폴더에서 직전 영업일의 데일리 노트와 `03_Resources/TaskCodes` 원장을 읽는다 (`TaskCodes`를 진실의 원천 앵커로 삼는다).
2. 완료되지 않은 모든 항목을 누락 없이 추출한다.
3. 오늘 날짜(`YYYY-MM-DD`)의 신규 데일리 노트를 생성하고, 추출한 미완료 항목을 각 표준 섹션에 배치한다.
4. `Vault-Index`에 오늘 데일리 노트를 반영하고 사용자에게 링크와 핵심 브리핑을 전달한다.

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

작업 도중 오류나 사용자의 교정 피드백이 발생하면 즉시 `03_Resources/업무-규칙/실패-회피-원장`에 기록하고, 해당 인텐트의 `Routing-Table` 행 및 정본 문서 하단 `## Annotations`에 회피 규칙(`- [YYYY-MM-DD] (맥락) — (핵심 규칙)`)을 인라인 패치한다.

### 5.3 도메인 지식 축적 및 Karpathy 스타일 `LLM Wiki` 컴파일

1. **중복 검색** — 쓰기 전에 반드시 `VAULT_SCAN`과 인덱스를 검색해 동일 이름 파일 2벌 생성을 방지한다.
2. **경로 확정** — 원시 스크랩은 `00_Inbox/`, 진행 과제는 `01_Projects/`, 영구 도메인 지식은 `03_Resources/도메인-지식/`, 인물은 `03_Resources/인물-DB/인물/`로 분류한다.
3. **무손실 합성 및 위키링크 연결** — 기존 내용을 훼손하지 않고 보강하며 관련 문서를 `[[문서명]]` 양방향 위키링크로 연결한다.
4. **인덱스 즉시 갱신** — 새 문서가 추가되면 폴더 인덱스와 루트 `Vault-Index`에 즉시 반영한다.

## 6. 시드 지침서 최초 구동 프롬프트 (Quick-Start Trigger)

새로운 워크스페이스나 새 모델에 이 `genesis.md` 문서를 넣은 뒤 아래 한 줄을 입력하면 모든 초기화 또는 라우팅이 즉시 시작된다.

> **"저장소의 `genesis.md` 문서를 읽고 현재 볼트 상태를 점검해 줘. 볼트가 없으면 Phase 1 온보딩과 부트스트래핑을 시작하고, 이미 볼트가 있으면 Routing-Table에 따라 오늘의 데일리 노트를 브리핑해 줘."**
