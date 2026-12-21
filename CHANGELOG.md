# Changelog

이 레포가 `genesis.md`의 정본이다. 구글 드라이브 등 볼트에 둔 `genesis.md`는 이 레포의 사본으로 취급하고, 고칠 때는 레포를 먼저 고친다.

## v1.3 — 2026-12-21

범용화. 본문에 남아 있던 특정 사용자의 운영 흔적을 일반 표현으로 바꾸고 `examples/`로 옮겼다.

### 변경
- TaskCode 기본 형식을 `[Type 1자]-[YYYYMMDD]-[영숫자 3자]`(예: `T-20261221-a7Q`)로 변경. 연도가 들어가 해가 바뀌어도 코드가 다시 나오지 않는다.
- `schemas/taskcode.json`을 프로필 구조로 변경(`date` 기본, `month-code`). 볼트 루트 `genesis.config.json`의 `taskcode_profile`로 고른다. 기존 `TaSZ-XJN18` 형식 볼트는 `{"taskcode_profile": "month-code"}`만 두면 그대로 검사된다.
- 린트 항목 `CONFIG` 추가(없는 프로필 지정).
- 본문 일반화: 출력 규칙 예시, 도메인 지식 예시(거래처 → 조직·용어), 라우팅 트리거, TaskCodes 원장 열(`Context`, `Owner`), 상태 태그 예시, 폴더 인덱스 예시, 제6장 도입부의 특정 사례.
- `examples/mro-domain.md`에 `month-code` 프로필, 원장 열, 출력 규칙 예시 추가.
- 테스트 26개(프로필 선택, 폴더 어댑터, 폴백 인덱스, GAS 동등성).

### 추가 (엔진 교체 보완)
- 폴더 구조 어댑터: 최상위 폴더 역할 자동 감지(`0-Inbox`, `3-Resources`, `4-Archives` 등)와 데일리 레이아웃(`YYYY/MM`, `YYYY-MM`, `flat`) 감지. `genesis.config.json`의 `dirs`, `daily_layout`, `ledgers`, `procedure_file`로 고정. `vault_tool.py detect`, GAS `showLayout()`. 데일리 노트 날짜와 폴더가 어긋나면(11월 노트가 10월 폴더) `DAILY_PATH`로 잡는다.
- 6.1.1 스크립트 미설치 폴백 모드: `<!-- agent-fallback -->` 머리말, 덧붙이기만, "스크립트 미검증" 표기. 린트는 `INDEX_FALLBACK` 경고로 보고하고 스크립트가 처음 실행되면 덮어쓴다.
- GAS 린트를 로컬과 같은 항목으로 확장(문서 본문 읽기). 실행 시간 한도에 걸리면 `PARTIAL` 경고. 로컬과 결과가 같은지 node로 확인하는 동등성 테스트 추가.
- 6.6 상시 로드 어댑터와 `adapters/` 로더 6종.
- 6.7 볼트 설정(`genesis.config.json`) 문서화.

## v1.2 — 2026-12-21

원칙은 문서에, 강제는 코드에. v1.1까지 모든 보장을 LLM이 스스로 지키는 데 맡겼고, 실제 운영에서 루트 `Vault-Index`가 두 달 동안 갱신되지 않았다.

### 추가
- 제6장 강제 계층: 생성물, 린트 항목, 쓰기 담당(단일 작성자), 규칙 변경 제안, 적합성 테스트.
- `scripts/vault_tool.py` — 로컬 볼트용 `index`(Vault-Index 생성), `lint`(12개 항목). 표준 라이브러리만 사용, LLM 호출 없음.
- `scripts/gas/VaultTool.gs` — 구글 드라이브 볼트용 인덱스 생성·린트·매일 트리거, 메일/텔레그램 보고.
- `schemas/taskcode.json`, `schemas/procedure-block.json` — 기계 검사 규격.
- `proposals/` — 규칙 변경 제안함과 템플릿.
- `examples/mro-domain.md` — 도메인별 카테고리·태그 예시.
- `tests/` — 스크립트 단위 테스트, 픽스처 볼트, 에이전트 적합성 시나리오 10개.
- 3.3 쓰기 금기: v1.0에 있었던 임시 사본 금지, 미확인 추측 기록 금지, 구조와 태그 혼동 금지 복원.

### 변경
- `Vault-Index`는 스크립트 생성물. 에이전트의 루트 인덱스 갱신 의무 삭제(Step 3, 4.2-4, 5.3-4). 에이전트는 폴더 인덱스만 갱신한다.
- 5.2 실패·교정 피드백: `Routing-Table`·`절차-학습` 직접 패치 대신 `proposals/`를 거쳐 사용자 승인 후 반영. 오래된 제약 정리 절차 추가.
- 3.2-5 생성-검증 루프: "결정론적 재검증" 대신 스크립트 실행 결과로 검증하고, 실행할 수 없으면 미검증이라고 밝힌다.
- 3.2-6 인장: 준수 증명이 아니라 라우팅 표시로 재정의.
- 제3장 Rule First: 매번 읽는 것은 `Routing-Table`만. `README`는 필요할 때만 읽어 3.2-4 어텐션 예산과의 충돌 해소.
- 4.1-2 TaskCode: 예시와 맞지 않던 형식 표기를 실제 형식 `[Type 1자][영숫자 3자]-X[월 코드 2자][일 2자리]`로 바로잡고 월 코드 12개를 명시.
- 도메인 특화 태그(`#입고요청`, `#선입고`, `#본사요청`, `#견적요청`)와 카테고리 예시를 본문에서 `examples/`로 이동.
- Quick-Start 장 번호 6 → 7.

## v1.1 — 2026-10-31
- 최초 공개. `README.md`, `genesis.md`.

## v1.0
- 구글 드라이브 전용 초판(레포 이전). 5대 절대 금기 포함.
