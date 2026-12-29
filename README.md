# 🌱 Universal Agent Genesis

> **2026-12-30 FM-1 design update:** [File-first standalone cloud-agent seed](adapters/FILE_MODE_SEED.md). Authorized existing vaults also allow automatic self-enrollment in FM-1: union legacy and file rosters, preserve identifiers, do not migrate managed records. Published preview assets remain unchanged pending implementation and live validation.

> **Development preview / 개발 프리뷰:** post-v1.4, source snapshot `38db999`. Permanent TaskCodes, agent identity, storage adapters, personas, follow-ups and long-task watchdogs. Live cloud verification is pending; the original v1.4 tag is unchanged.


**Current distribution: development preview (English and Korean editions) · [Release notes](https://github.com/ZohnNasse/Universal-Agent-Genesis/releases/tag/preview-2026.12.29)**

[English](#english) · [한국어](#korean)

<a id="english"></a>

**One Markdown seed. A persistent, user-owned second brain for compatible AI agents across cloud chats and local coding environments.**

Genesis combines PARA, GTD and a feedback-driven LLM Wiki in a model-agnostic operating protocol. It is not a hosted memory service or a new model. It uses the storage you connect, with the read/write permissions you grant.

## Download and install

| Download | Who should use it | How to apply |
| --- | --- | --- |
| [Full installation ZIP](https://github.com/ZohnNasse/Universal-Agent-Genesis/releases/download/preview-2026.12.29/Genesis-install-38db999.zip) | Local agents, or users setting up the enforcement scripts | Extract the archive, choose one language edition, and follow its `genesis.md` and `OPERATIONS.md`. |
| [Cloud-chat seed TXT (Korean)](https://github.com/ZohnNasse/Universal-Agent-Genesis/releases/download/preview-2026.12.29/Genesis-chat-seed-38db999.txt) | Gemini or other chat sessions that cannot fetch GitHub or extract ZIP files | Download the TXT and attach it directly to the chat. It includes 15 source documents with their original paths. |

Both files are available in [GitHub Releases](https://github.com/ZohnNasse/Universal-Agent-Genesis/releases/tag/preview-2026.12.29) and correspond to commit `38db999`. The TXT is a consolidated reference, not an installer. Uploading it does not install scripts, grant storage access, or schedule jobs. Use the ZIP for scripts and English instructions; preserve existing vault data, agent identities and persona settings. The release notes include SHA-256 checksums.

**Suggested prompt for an existing vault:** Read the attached Genesis seed and inspect my connected vault. Preserve existing data and identities; report the current configuration and any required changes. Only claim capabilities after actual verification.

## Choose your edition

| Language | Seed | Documentation |
| --- | --- | --- |
| English | [en/genesis.md](en/genesis.md) | [English setup guide](en/README.md) |
| 한국어 | [genesis.md](genesis.md) | [한국어 안내](#korean) |

For a new vault, use one edition only. For an existing Korean vault, retain the Korean seed, schema and scripts; configure English as the response language if desired. There is no implicit migration of existing records.

## 1. Design principles and features

- **Model and platform agnostic.** Map six standard operations to available native tools in compatible cloud conversational agents (Gemini, Claude, ChatGPT, Grok) and local coding agents (Claude Code, Cursor, opencode, Goose).
- **Minimal bootstrap.** Connect storage, configure the vault and verification tools, then choose a named persona. Required capabilities are verified before setup is declared complete.
- **Rule-first routing and anti-sycophancy.** Read the Routing-Table before acting. Check conflicting premises against existing evidence; do not silently overwrite records.
- **Rules in documents, enforcement in code.** Deterministic scripts generate the Vault-Index and check format, duplicates, broken links and missing folder indexes. Changes to operating rules are proposed for human approval.
- **Context engineering and long-running workflows.** Context Hub retrieves authoritative documents selectively and records practical annotations. Deep Agents uses checklists, file offloading, observation masking and generation-verification loops.
- **Independent daily validation.** The script—not the chat model—maintains a timestamped health record, flags incomplete scans, and compares document paths and hashes to the previous complete scan.
- **Personas (PA-1).** Six recommended presets, sixteen total, with user-chosen names and consistent profiles.
- **Permanent TaskCodes and agent identity (AR-1).** Append-only task histories, bounded keyword retrieval, and non-reused agent numbers.
- **Follow-ups and watchdogs (FP-1/LR-1).** Opt-in scheduled follow-up and long-task completion checks; actual scheduler and notification support must be verified.

## 2. Quick start

1. Copy [en/genesis.md](en/genesis.md) into the root of your new English vault **as `genesis.md`**. Connect the chosen cloud storage or open the vault in your local agent.
2. Ask your agent:

   > Read genesis.md in my storage and inspect the vault. If absent, begin Phase 1 onboarding and bootstrap. If present, follow Routing-Table and brief me on today's Daily note.

3. Install the appropriate [platform loader](en/adapters/README.md) so future sessions and scheduled tasks read the canonical seed.
4. Use the matching English enforcement scripts from the repository root:

   ```sh
   python3 en/scripts/vault_tool.py detect "/path/to/vault"
   python3 en/scripts/vault_tool.py daily "/path/to/vault"
   python3 en/scripts/vault_tool.py health "/path/to/vault"
   ```

   Set up one independent validator per vault, by default around 03:00, before the morning GTD task. Follow the [English operations guide](en/OPERATIONS.md) for Drive and local schedulers, initial test and health checks. The enforcement job does not call an LLM.
5. Run the [agent conformance scenarios](en/tests/scenarios.md) on a disposable copy before granting more autonomy.

The seed can bootstrap a new vault, but persistent loading and deterministic enforcement require the matching adapters and scripts. Tool availability and agent compliance vary by runtime.

## 3. Architecture

```text
User prompt / scheduled task
        |
        v
Canonical genesis.md
        |
        +-- New vault: onboarding -> PARA + core documents
        |
        +-- Existing vault: Routing-Table -> GTD / LLM Wiki
                             |             / Context Hub
                             +-- Procedure learning
                             +-- Rule changes -> human approval

Independent scheduled script (no LLM)
        -> lint, persist Genesis-Health, regenerate Vault-Index only on complete scan
```

## 4. Repository layout and validation

| Location | Purpose |
| --- | --- |
| [en/](en/README.md) | English seed, adapters, schemas, scripts, proposals, examples and tests |
| [genesis.md](genesis.md) | Korean canonical seed (v1.4) |
| [adapters/](adapters/README.md) | Korean edition platform loaders |
| `scripts/` and `schemas/` | Korean edition deterministic enforcement |
| [tests/scenarios.md](tests/scenarios.md) | Korean edition agent conformance scenarios |
| [CHANGELOG.md](CHANGELOG.md) | Version history |

The release snapshot passed 54/54 regression tests per edition, including Node-based Apps Script core parity and mocked runtime checks. Live storage authorization, multi-agent concurrency, native scheduling and notification delivery are not yet verified. See [operations and limitations](en/OPERATIONS.md).

## 5. License

MIT License, as declared in the original repository README. The English edition is a translation and adaptation, not a replacement for the Korean source.

---

<a id="korean"></a>

# 한국어 안내

# 🌱 Agent Genesis (`agent-genesis`)

**단 하나의 마크다운 시드 파일(`genesis.md`) 투입만으로 어떤 LLM 환경에서든 자가 진화형 세컨드 브레인(PARA + GTD + Karpathy LLM Wiki)을 자동 구축하는 범용 에이전트 부트스트랩 프로토콜**

## 다운로드 및 적용

- [전체 설치본 ZIP](https://github.com/ZohnNasse/Universal-Agent-Genesis/releases/download/preview-2026.12.29/Genesis-install-38db999.zip) — 한·영 지침, 저장소 어댑터, 스크립트, 스키마, 예제, 테스트 포함. 압축을 푼 뒤 하나의 언어판을 선택하고 `genesis.md`와 `OPERATIONS.md`에 따라 설치합니다.
- [클라우드 채팅용 통합 지침 TXT (한국어)](https://github.com/ZohnNasse/Universal-Agent-Genesis/releases/download/preview-2026.12.29/Genesis-chat-seed-38db999.txt) — Gemini 등 GitHub 직접 접근이 제한된 채팅 세션에 다운로드한 파일을 첨부합니다. 원본 문서 15개를 경로별로 수록했습니다.
- [프리뷰 릴리스 안내 및 SHA-256 검증값](https://github.com/ZohnNasse/Universal-Agent-Genesis/releases/tag/preview-2026.12.29) — 기준 커밋 `38db999`, 한·영 회귀 테스트 각각 54/54 통과.

TXT 첨부만으로는 스크립트 실행, 저장소 연결, 크론 등록이 완료되지 않습니다. 기존 볼트와 TaskCode·에이전트 번호·페르소나는 보존하고 실제 도구 권한 및 실행 결과를 확인하세요.

**기존 볼트 업데이트 프롬프트:** 첨부한 Genesis 지침을 읽고 연결된 볼트를 확인해 줘. 기존 데이터와 식별자를 보존하고 필요한 변경 사항을 보고해. 실제 검증한 기능만 완료로 표시해.

## 1. 핵심 철학 및 특징

- **플랫폼·모델 독립 설계 (Model & Platform Agnostic)**
  특정 플랫폼 전용 플러그인에 종속되지 않으며 Google Gemini(무료 및 유료 등급), Claude, ChatGPT, Grok, 로컬 코딩 에이전트(Claude Code, Cursor, opencode, Goose 등)을 대상으로 하며 실제 도구와 권한에 따라 지원 범위가 달라집니다.
- **제로 세팅 부트스트래핑 (Zero-Config Bootstrapping)**
  저장소 연결 → 파일 및 검증 도구 구성 → 사용자 이름 지정·페르소나 설정 순서로 온보딩합니다. 실제 권한이 있는 기능만 구성합니다.
- **인텐트 라우팅 & 긍정 편향 배제 (Rule-First & Anti-Sycophancy)**
  LLM이 기억에 의존해 환각(Hallucination)을 일으키거나 사용자의 틀린 전제에 무조건 동조하지 않도록, 최상단 `Routing-Table`을 먼저 읽고 기존 기록과 교차 검증(Fact-Check)합니다.
- **원칙은 문서에, 강제는 코드에**
  LLM은 문서의 규칙을 건너뛸 수 있습니다. 그래서 `Vault-Index` 생성, 코드 형식·중복·깨진 링크·폴더 인덱스 누락 검사는 에이전트가 아니라 `scripts/`가 맡습니다. 규칙 변경은 `proposals/`를 거쳐 사람이 승인합니다.
- **독립 정기 검증(v1.4)** — 새벽 독립 잡이 문서 읽기 누락을 표시하고 `Genesis-Health`에 상태·시각·검사 범위·변경 후보를 남깁니다. 스킬은 지침 로더이며 검사 자체를 보장하지 않습니다.
- **컨텍스트 엔지니어링 & 장기 실행 하네스 내장**
  - **Context Hub (`📌`)** — 단일 정본 핀포인트 로드 및 하단 `## Annotations` 실전 주석 인라인 누적
  - **Deep Agents (`🏗️`)** — 실시간 체크리스트, 파일 오프로딩, 점진적 공개(Progressive Disclosure), 대용량 툴 출력 관찰 마스킹(Observation Masking), Evaluator-Optimizer 생성-검증 루프

## 2. 리포지토리 구성

배포 패키지는 개인 볼트 데이터를 담지 않습니다. 기본 검사기는 Python 3 표준 라이브러리를 사용하며 신규 원장 등의 로컬 관리 스크립트는 Node.js도 필요합니다. Google Docs 방식은 Apps Script를 사용합니다.

| 경로 | 역할 및 설명 |
| --- | --- |
| `README.md` | 프로젝트 개요, 아키텍처 다이어그램 및 퀵스타트 가이드 |
| `genesis.md` | 에이전트가 읽고 실행할 범용 부트스트랩 및 상시 운영 지침서 정본 (v1.4) |
| `scripts/vault_tool.py` | 로컬 볼트용 `detect`(폴더 구조 감지), `index`, `lint`, `daily`, `health`. 기본 검사 Python 3, 신규 원장 명령 Node.js 필요 |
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
   - **구글 드라이브** — [script.google.com](https://script.google.com)에서 같은 언어판 `VaultTool.gs`를 설정하고 `installDailyTrigger()`, 시험 `dailyJob()`, `checkHealth()`로 확인합니다.
   - **로컬 볼트** — 아래 명령으로 시험한 뒤 새벽 정기 잡을 하나 설치합니다. [운영 가이드](OPERATIONS.md) 참고.
     ```
     python3 scripts/vault_tool.py daily "<볼트 경로>"
     python3 scripts/vault_tool.py health "<볼트 경로>"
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
        ├─ (최초 진입 시) ──► Phase 1: 온보딩 인터뷰 + 저장소·PARA·코어 문서·페르소나 구성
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
│  lint → Genesis-Health · 완전 검사 시 색인 │
└──────────────────────────────────────────┘
```

## 5. 라이선스

MIT License — 누구나 자유롭게 복제, 수정 및 자신의 세컨드 브레인 볼트에 맞게 커스터마이징할 수 있습니다.

저장소 어댑터 시드 / Storage adapter seed: [SA-1](adapters/STORAGE_SEED.md) · [English](en/adapters/STORAGE_SEED.md). 공급자 프로필은 실연동 검증을 의미하지 않는다.

페르소나 템플릿 / Persona: [PA-1](persona/PERSONA_SEED.md) · [English](en/persona/PERSONA_SEED.md). 저장소 연결 → 파일 구성 → 사용자 이름 지정·페르소나 선택. 기본 6개, 전체 16개.

핵심 선제 후속 작업 / Core Follow-up Planner: [FP-1](followup/FOLLOW_UP_SEED.md) · [English](en/followup/FOLLOW_UP_SEED.md). 실제 예약·알림 연결 검증 및 사용자 opt-in 필요.

### AR-1 multi-agent identity

신규 볼트는 단일 사용도 에이전트 명부 필수. TaskCode 예시 TABC-20261229-A01. [AR-1 설치·등록 규칙](adapters/AGENT_REGISTRY_SEED.md). English: [AR-1](en/adapters/AGENT_REGISTRY_SEED.md).

장기 작업 응답 및 중단 감시: [LR-1](followup/LONG_TASK_WATCHDOG.md) · [English](en/followup/LONG_TASK_WATCHDOG.md). 실제 예약·실행·알림 검증 필요.
