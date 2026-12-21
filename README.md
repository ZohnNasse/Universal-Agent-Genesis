# 🌱 Agent Genesis (`agent-genesis`)

**단 하나의 마크다운 시드 파일(`genesis.md`) 투입만으로 어떤 LLM 환경에서든 자가 진화형 세컨드 브레인(PARA + GTD + Karpathy LLM Wiki)을 자동 구축하는 범용 에이전트 부트스트랩 프로토콜**

## 1. 핵심 철학 및 특징

- **완전한 플랫폼·모델 독립성 (Model & Platform Agnostic)**
  특정 플랫폼 전용 플러그인에 종속되지 않으며 Google Gemini(무료 및 유료 등급), Claude, ChatGPT, Grok, 로컬 코딩 에이전트(Claude Code, Cursor, opencode, Goose 등)에서 동일하게 작동합니다.
- **제로 세팅 부트스트래핑 (Zero-Config Bootstrapping)**
  빈 클라우드 스토리지 폴더(Google Drive 등)나 로컬 디렉터리에 `genesis.md` 파일 하나만 넣고 첫 프롬프트를 실행하면, 에이전트가 사용자 온보딩 인터뷰(3문항) 후 PARA 폴더 구조와 7대 코어 시스템 문서를 스스로 생성합니다.
- **인텐트 라우팅 & 긍정 편향 배제 (Rule-First & Anti-Sycophancy)**
  LLM이 기억에 의존해 환각(Hallucination)을 일으키거나 사용자의 틀린 전제에 무조건 동조하지 않도록, 최상단 `Routing-Table`을 먼저 읽고 기존 기록과 교차 검증(Fact-Check)합니다.
- **원칙은 문서에, 강제는 코드에**
  LLM은 문서의 규칙을 건너뛸 수 있습니다. 그래서 `Vault-Index` 생성, 코드 형식·중복·깨진 링크·폴더 인덱스 누락 검사는 에이전트가 아니라 `scripts/`가 맡습니다. 규칙 변경은 `proposals/`를 거쳐 사람이 승인합니다.
- **컨텍스트 엔지니어링 & 장기 실행 하네스 내장**
  - **Context Hub (`📌`)** — 단일 정본 핀포인트 로드 및 하단 `## Annotations` 실전 주석 인라인 누적
  - **Deep Agents (`🏗️`)** — 실시간 체크리스트, 파일 오프로딩, 점진적 공개(Progressive Disclosure), 대용량 툴 출력 관찰 마스킹(Observation Masking), Evaluator-Optimizer 생성-검증 루프

## 2. 리포지토리 구성

개인 데이터나 외부 패키지 의존성이 없습니다. 에이전트에게 필요한 것은 여전히 `genesis.md` 하나이고, 나머지는 사람이 한 번 설치하는 강제 계층입니다.

| 경로 | 역할 및 설명 |
| --- | --- |
| `README.md` | 프로젝트 개요, 아키텍처 다이어그램 및 퀵스타트 가이드 |
| `genesis.md` | 에이전트가 읽고 실행할 범용 부트스트랩 및 상시 운영 지침서 정본 (v1.3) |
| `scripts/vault_tool.py` | 로컬 볼트용 `detect`(폴더 구조 감지), `index`(Vault-Index 생성), `lint`. Python 3 표준 라이브러리만 사용 |
| `scripts/gas/VaultTool.gs` | 구글 드라이브 볼트용 인덱스 생성·린트(로컬과 같은 항목)·매일 트리거 (Google Apps Script) |
| `adapters/` | 플랫폼별 상시 로드 로더(프로젝트 지침, CLAUDE.md, Gem, 예약 작업, SKILL.md) |
| `schemas/` | TaskCode(프로필 선택 가능), 절차-학습 블록의 기계 검사 규격 |
| `proposals/` | 규칙 변경 제안함과 템플릿 |
| `examples/` | 도메인별 업무 카테고리·태그 예시 |
| `tests/` | 스크립트 단위 테스트와 에이전트 적합성 시나리오 |
| `CHANGELOG.md` | 버전별 변경 기록. 이 레포가 `genesis.md`의 정본 |

## 3. 1분 퀵스타트 가이드 (Quick Start)

1. **`genesis.md` 파일 배치**
   - **클라우드 스토리지(Google Drive 등)** — 세컨드 브레인으로 사용할 루트 폴더에 `genesis.md`를 업로드(또는 Google 문서로 저장)합니다.
   - **로컬 워크스페이스(Obsidian / CLI)** — 볼트 루트 폴더에 `genesis.md` 파일을 복사합니다.
2. **최초 부트스트래핑 프롬프트 입력**
   사용 중인 AI 에이전트에게 아래 한 줄을 입력합니다.
   > `"저장소의 genesis.md 문서를 읽고 현재 볼트 상태를 점검해 줘. 볼트가 없으면 Phase 1 온보딩과 부트스트래핑을 시작하고, 이미 볼트가 있으면 Routing-Table에 따라 오늘의 데일리 노트를 브리핑해 줘."`
3. **강제 계층 설치 (한 번만)**
   - **구글 드라이브** — [script.google.com](https://script.google.com)에서 새 프로젝트를 만들고 `scripts/gas/VaultTool.gs`를 붙여 넣습니다. 스크립트 속성에 `SECOND_BRAIN_FOLDER_ID`(볼트 루트 폴더 ID)를 넣고 `installDailyTrigger()`를 한 번 실행합니다. 매일 린트 결과와 인덱스 변경이 메일(선택: 텔레그램)로 옵니다.
   - **로컬 볼트** — 매일 실행되도록 crontab이나 launchd에 등록합니다.
     ```
     python3 scripts/vault_tool.py index "<볼트 경로>"
     python3 scripts/vault_tool.py lint  "<볼트 경로>"
     ```
4. **기존 볼트에 엔진만 교체할 때** — 폴더 이름이 기본값과 달라도 그대로 둡니다. `python3 scripts/vault_tool.py detect "<볼트 경로>"`(드라이브는 `showLayout()`)로 감지 결과를 보고, 틀리면 볼트 루트의 `genesis.config.json`(드라이브는 스크립트 속성 `GENESIS_CONFIG`)으로 고정합니다.
5. **상시 로드 연결** — 쓰는 플랫폼의 상시 지침 자리에 `adapters/`의 로더를 넣습니다. `genesis.md`만 볼트에 두면 새 세션이나 예약 작업이 읽지 않습니다.
6. **에이전트 검증 (선택)** — 새 에이전트에 볼트를 맡기기 전에 `tests/scenarios.md`의 시나리오를 돌려 보고 지킨 비율로 맡길 범위를 정합니다.

## 4. 전체 아키텍처 흐름

```text
[User Prompt / Scheduled Trigger]
        │
        ▼
┌──────────────────────────────────────────┐
│  genesis.md (Runtime Abstraction Layer)  │
└──────────────────────────────────────────┘
        │
        ├─ (최초 진입 시) ──► Phase 1: 온보딩 인터뷰 + PARA 폴더 & 7대 코어 문서 자동 생성
        │
        └─ (상시 운영 시) ──► Phase 2: Routing-Table 인텐트 분기 (Rule First)
                                │
                                ├─► Phase 3: GTD Daily Note & TaskCodes 양방향 동기화
                                └─► Phase 4: 절차-학습 / LLM Wiki / Context Hub
                                              (규칙 변경은 proposals/ → 사용자 승인)

[Daily Trigger — LLM 없음]
        │
        ▼
┌──────────────────────────────────────────┐
│  Enforcement Layer (scripts/)            │
│  lint → 보고 · Vault-Index 재생성          │
└──────────────────────────────────────────┘
```

## 5. 라이선스

MIT License — 누구나 자유롭게 복제, 수정 및 자신의 세컨드 브레인 볼트에 맞게 커스터마이징할 수 있습니다.
