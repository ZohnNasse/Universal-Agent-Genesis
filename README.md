# 🌱 Agent Genesis (`agent-genesis`)

**단 하나의 마크다운 시드 파일(`genesis.md`) 투입만으로 어떤 LLM 환경에서든 자가 진화형 세컨드 브레인(PARA + GTD + Karpathy LLM Wiki)을 자동 구축하는 범용 에이전트 부트스트랩 프로토콜**

## 1. 핵심 철학 및 특징

- **완전한 플랫폼·모델 독립성 (Model & Platform Agnostic)**
  특정 플랫폼 전용 플러그인에 종속되지 않으며 Google Gemini(무료 및 유료 등급), Claude, ChatGPT, Grok, 로컬 코딩 에이전트(Claude Code, Cursor, opencode, Goose 등)에서 동일하게 작동합니다.
- **제로 세팅 부트스트래핑 (Zero-Config Bootstrapping)**
  빈 클라우드 스토리지 폴더(Google Drive 등)나 로컬 디렉터리에 `genesis.md` 파일 하나만 넣고 첫 프롬프트를 실행하면, 에이전트가 사용자 온보딩 인터뷰(3문항) 후 PARA 폴더 구조와 7대 코어 시스템 문서를 스스로 생성합니다.
- **결정론적 인텐트 라우팅 & 긍정 편향 배제 (Rule-First & Anti-Sycophancy)**
  LLM이 기억에 의존해 환각(Hallucination)을 일으키거나 사용자의 틀린 전제에 무조건 동조하지 않도록, 최상단 `Routing-Table`을 먼저 읽고 기존 기록과 교차 검증(Fact-Check)합니다.
- **컨텍스트 엔지니어링 & 장기 실행 하네스 내장**
  - **Context Hub (`📌`)** — 단일 정본 핀포인트 로드 및 하단 `## Annotations` 실전 주석 인라인 누적
  - **Deep Agents (`🏗️`)** — 실시간 체크리스트, 파일 오프로딩, 점진적 공개(Progressive Disclosure), 대용량 툴 출력 관찰 마스킹(Observation Masking), Evaluator-Optimizer 생성-검증 루프

## 2. 리포지토리 구성

이 리포지토리는 개인 데이터나 외부 패키지 의존성 없이 오직 두 개의 순수 마크다운 파일로만 구성됩니다.

| 파일명 | 역할 및 설명 |
| --- | --- |
| `README.md` | 프로젝트 개요, 아키텍처 다이어그램 및 1분 퀵스타트 가이드 |
| `genesis.md` | 에이전트가 읽고 실행할 범용 부트스트랩 및 상시 운영 지침서 정본 (v1.1) |

## 3. 1분 퀵스타트 가이드 (Quick Start)

1. **`genesis.md` 파일 배치**
   - **클라우드 스토리지(Google Drive 등)** — 세컨드 브레인으로 사용할 루트 폴더에 `genesis.md`를 업로드(또는 Google 문서로 저장)합니다.
   - **로컬 워크스페이스(Obsidian / CLI)** — 볼트 루트 폴더에 `genesis.md` 파일을 복사합니다.
2. **최초 부트스트래핑 프롬프트 입력**
   사용 중인 AI 에이전트에게 아래 한 줄을 입력합니다.
   > `"저장소의 genesis.md 문서를 읽고 현재 볼트 상태를 점검해 줘. 볼트가 없으면 Phase 1 온보딩과 부트스트래핑을 시작하고, 이미 볼트가 있으면 Routing-Table에 따라 오늘의 데일리 노트를 브리핑해 줘."`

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
        └─ (상시 운영 시) ──► Phase 2: Routing-Table 결정론적 인텐트 분기 (Rule First)
                                │
                                ├─► Phase 3: GTD Daily Note & TaskCodes 양방향 동기화
                                └─► Phase 4: 절차-학습 / LLM Wiki / Context Hub 자가 진화
```

## 5. 라이선스

MIT License — 누구나 자유롭게 복제, 수정 및 자신의 세컨드 브레인 볼트에 맞게 커스터마이징할 수 있습니다.
