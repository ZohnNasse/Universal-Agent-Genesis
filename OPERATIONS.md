# Genesis v1.4 운영 가이드

**볼트당 독립 검증기 하나 + 에이전트별 짧은 로더.** 스킬/프로젝트 지침은 작업 절차를 연결하며, 실제 야간 검증은 모델 밖의 코드에서 실행한다. 기존 볼트의 폴더와 원장을 변경하거나 한국어·영어 스키마를 섞지 않는다.

## Google Drive (클라우드 채팅에 권장)

1. 해당 언어의 `genesis.md`와 로더를 갱신한다. 기존 Apps Script 프로젝트가 있으면 새 프로젝트를 만들지 말고 같은 프로젝트의 `VaultTool.gs`를 v1.4로 교체한다.
2. Project Settings → Script properties: `SECOND_BRAIN_FOLDER_ID` (필수), `DAILY_HOUR=3`, `DAILY_TIMEZONE=Asia/Seoul` (사용자 시간대로 변경). 기존 `GENESIS_CONFIG` 값과 인덱스 문서 ID를 유지한다. 보고 주소/텔레그램 설정은 명시적 동의와 필요한 권한이 있을 때만 사용한다. 기본 메일은 실행 계정이다.
3. `installDailyTrigger()`를 승인 후 실행한다. 같은 프로젝트·현재 계정의 기존 dailyJob 트리거만 교체하며 다른 핸들러는 유지한다. Google은 해당 시간대 안에서 실행 분을 정한다([공식 트리거 문서](https://developers.google.com/apps-script/guides/triggers/installable)).
4. `dailyJob()`를 시험 실행한다. 실제 루트에 Google 문서 `Genesis-Health`가 생성되며 상태와 건수가 기록된다. `checkHealth()` 및 Apps Script 트리거/실행 화면에서 소유 트리거 **1개**와 실행 기록을 확인한다. 다른 소유자·다른 프로젝트의 트리거는 보이지 않으므로 운영 소유자를 하나로 정한다.
5. 아침 GTD 작업은 별도 에이전트 작업이다. 정본과 Routing-Table, Genesis-Health를 읽고 새벽 검사 상태를 알려 준 뒤 이월을 수행한다. 예약 작업에도 `adapters/scheduled-task.md` 로더를 넣는다.

## 로컬 볼트

볼트 밖에 같은 언어판 scripts와 schemas를 두고 실제 경로로 실행한다.

```sh
python3 /absolute/path/scripts/vault_tool.py daily "/absolute/vault"
python3 /absolute/path/scripts/vault_tool.py health "/absolute/vault"
```

시험 기록 확인 후 예시 cron 한 줄(로컬 시간 기준):

```cron
0 3 * * * /absolute/python3 /absolute/path/scripts/vault_tool.py daily "/absolute/vault" >> "/absolute/private/log/genesis-daily.log" 2>&1
```

기존 index/lint 예약 작업을 교체하고, 새 잡을 중복 추가하지 않는다. macOS launchd 또는 Windows 작업 스케줄러를 써도 된다(프로그램은 Python, 인수는 절대 스크립트 경로 + daily + 볼트 경로). 컴퓨터가 꺼져 있으면 로컬 cron은 실행되지 않을 수 있다. OS 예약 작업 실행 이력을 직접 확인한다. stdout은 실패를 포함해 남기되 로그는 접근 제한한 볼트 외부에 보관하고, 알림은 상태가 PASS가 아닐 때만 처리하도록 설정한다. Windows 잠금 구현은 있지만 Windows에서 테스트하지 않았다.

## 검사 결과 해석

`Genesis-Health.md`(Drive는 Google 문서 Genesis-Health)는 생성물이다. 날짜와 읽은 수, 오류/경고, 변경 후보를 보며 30시간 이상 오래된 기록은 미검증 처리한다. v1.4 마커의 존재만으로 설치 완료를 선언할 수 없다.

| 상태 | 행동 |
|---|---|
| PASS | 지난 검사 범위에서 발견사항 없음. 중요한 작업은 여전히 원자료/권한 확인. |
| FINDINGS | 오류·경고 및 누락 후보 확인. 인덱스 재생성 전 발견한 상태이며, 재실행으로 해결 여부 확인. |
| INCOMPLETE | 읽기 실패·시간 한도·목록 변경. 기존 완전 기준선과 인덱스 유지. |
| RUNNING / FAILED / STALE / UNKNOWN | 미완료·실패·오래됨·미확인. 정상으로 보지 않는다. |

`daily`/ `health` 종료 코드: 0 PASS, 1 FINDINGS, 2 실패/미검증. 로컬의 기존 `lint` 명령은 읽기 전용, 1 오류, 2 읽기 불완전. 경고만 있으면 0일 수 있다. `runLint()`은 Drive 수동 검사이며 독립 일일 기록을 대체하지 않는다.

완전 검사끼리 경로/해시를 비교한다(처음 실행엔 역사 없음); 이동과 삭제를 구별하지 않고 후보로만 보고한다. 생성물 외 자동 수정·삭제 없음. 모든 정상 콘텐츠 변경 자체는 오류가 아니다. 전체 기록을 매번 저장하지 않고 최신 상태/기준선만 유지한다. 내용 전체가 아닌 이름과 해시를 저장하지만 경로·발견사항도 민감할 수 있으므로 공유 권한과 알림 주소에 주의한다. 삭제 금지는 실제 백업/권한으로 보강해야 하며, 스캔 중 동시 편집에 대한 원자성이나 모든 의미적 오류 검출은 보장하지 않는다. 실패로 건강 기록을 갱신할 수 없다면 마지막 시각의 만료 및 스케줄러 자체 오류 알림으로 확인한다.

## 클라우드 스킬

- Gemini: Customize → Skills → `adapters/SKILL.md`를 복사하여 볼트·권한 자리 표시자를 실제 값으로 바꿔 업로드. 관련 요청에 자동 선택 또는 명시 호출. 외부 네트워크 스크립트 제한 때문에 검증기는 Apps Script로 별도 설치한다.
- Claude: Skills/Plugins에서 같은 로더를 ZIP 안 루트 SKILL.md로 업로드하거나 프로젝트 지침을 사용한다.
- ChatGPT: 프로젝트 지침 또는 지원하는 계정의 스킬. 예약 작업에 프로젝트 첨부 파일 접근이 보장되지 않으므로 연결 저장소의 실제 읽기·쓰기 권한을 따로 검증한다.
- 어느 플랫폼에서도 라이브 connector 권한과 자동 스킬 선택/예약 작업 실패 여부는 설치자가 확인한다. 인증·프로비저닝 없이 GitHub에서 내려받은 파일만으로 자동 설치되지는 않는다.

[Gemini 공식](https://support.google.com/gemini/answer/17094296?hl=en) · [Claude 공식](https://support.claude.com/en/articles/12512180-use-skills-in-claude) · [ChatGPT 스킬](https://help.openai.com/en/articles/20001066-skills-in-chatgpt) · [ChatGPT 예약 작업](https://help.openai.com/en/articles/10291617-scheduled-tasks-in-chatgpt)

## 검증 범위

`python3 -m unittest discover tests` (영문판은 en/에서). 각 37개 테스트: 기존 린트와 인덱스, Python health 및 Node 모의 Drive/트리거 확인. 실제 운영 볼트나 Drive 인증, 실제 예약 실행 및 클라우드 세션은 미검증. 가상 볼트에서 테스트 후 운영 적용한다.

## 차기 TaskCode 코어 (개발판)

이 문서의 기존 v1.4 운영 절차는 이미 사용 중인 볼트에 대한 설명이다. **새 영구 원장 모드**는 명시적 초기화 또는 이관 후 활성화되며, 실사용 전 별도 테스트 볼트에서 검증한다.

- `TaskRegistry/YYYY/YYYY-MM`의 JSONL 이벤트가 유일한 업무 정본이다. Google Drive에서는 동일 제목 Google Docs, 로컬에서는 .md 파일이다.
- `Registry-Header`, `Registry-Audit`, `Registry-Status`는 필수다. 발급 코드와 이전 이벤트를 변경·삭제하지 않는다. OPEN/CLOSED만 사용하고 CLOSED에는 종료 구분(DONE/DISCARDED/REMOVED_FROM_WORK/BLOCKED), 이유, 시각, 주체가 필요하다. 종료된 업무를 다시 수행하려면 새 연관 업무를 발급한다. 수정 이벤트에는 이유와 최신 revision이 필요하다.
- 검색 색인은 정본에서 생성한다. 기본 10건/페이지, 저장 파일은 500건/청크, 색인 전체를 LLM에 넣지 않는다. 조회 결과의 revision과 상태를 확인한다. 단일 키워드(명시적 별칭 포함) 정확 검색이며 의미 유사도 검색이 아니다.
- 단일 writer의 스크립트가 발급·수정·종료·색인 갱신을 담당한다. 다른 에이전트는 조회와 제안만 한다. actor 문자열은 인증 수단이 아니므로 저장소 ACL과 실제 스크립트 실행 권한으로 통제한다. GAS 잠금은 같은 프로젝트에만 적용되며 동기화된 로컬 폴더·별도 앱에서는 공유되지 않는다.
- 감사 앵커는 월별 이벤트 prefix의 개수·SHA256을 유지해 지난 기록이 제거되거나 변조되면 계속 실패한다. 전체 볼트/앵커가 함께 롤백된 경우는 외부 백업/저장소 버전 기록 없이 보증하지 못한다. 중단 상태(RUNNING), 원장 누락, 조회 실패, 오래된 검색 색인은 정상으로 보고하지 않는다. 손상된 원장을 자동 복구/삭제하지 않는다.
- 신규 업무 요청은 고유 operation_id로 멱등 처리한다. 예외 발생 시 원장과 상태를 확인하고, 같은 요청을 재검증 없이 다른 operation_id로 재발급하지 않는다.
- 미완료 업무의 일일 이월은 `rollover`로 모든 코드를 처리하고, 이미 존재하는 Daily를 덮어쓰지 않는다. 기존 문서에는 누락 수와 최대 10개 샘플을 반환한다.

### 로컬 명령 (Node.js 필요, 기존 v1.4 검사에는 불필요)

```bash
# 기존 TaskCodes / FinishedTasks가 없는 별도 테스트 볼트
python3 scripts/vault_tool.py task /path/to/test-vault init '{"writer":"controller","confirm_empty":true,"aliases":{"월 마감":"월마감"}}'
python3 scripts/vault_tool.py task /path/to/test-vault write '{"action":"issue","actor":"controller","operation_id":"test-001","issued_date":"2026-12-29","title":"ERP 매입대사","keywords":["ERP","월 마감"]}'
python3 scripts/vault_tool.py task /path/to/test-vault query '{"action":"search","keyword":"월마감","page":1}'
python3 scripts/vault_tool.py task /path/to/test-vault query '{"action":"get","code":"<반환된 코드>"}'
python3 scripts/vault_tool.py task /path/to/test-vault write '{"action":"close","actor":"controller","operation_id":"test-002","code":"<코드>","previous_revision":"<조회된 event_id>","close_kind":"DONE","close_reason":"검증 완료"}'
python3 scripts/vault_tool.py task /path/to/test-vault rollover '{"actor":"controller","date":"2026-12-29","sections":{"T":"업무","P":"개인","D":"일정"}}'
python3 scripts/vault_tool.py task /path/to/test-vault check
python3 scripts/vault_tool.py daily /path/to/test-vault
```

수정은 action=update, code, previous_revision, operation_id, actor, change_reason과 바꿀 title/context/owner/notes/keywords를 전달한다. 검색 action=active에 page를 지정하면 미완료 목록을 조회한다. 색인만 손상되면 승인된 writer가 `task ... rebuild '{"actor":"controller"}'` 실행(원장에 미확정 append가 있으면 중단). 중단된 커밋은 원장/감사 기준을 비교하여 원본을 복원한 후 재검사한다. 잠금이 남았으면 실행 중인 프로세스가 없는지 확인 후 관리자가 해제한다.

### Google Drive 실행 경로

`scripts/gas/VaultTool.gs`는 공유 코어를 포함한 단일 파일이다. 별도 테스트 Apps Script 프로젝트에 복사하고 `SECOND_BRAIN_FOLDER_ID`, 시간대 등 기존 설정을 지정한다. `TASK_REGISTRY_REQUEST` 스크립트 속성에 위 JSON 요청을 넣고 편집기에서 아래 함수를 실행한다. 함수 호출권한이 확인된 에이전트는 같은 요청을 직접 전달할 수 있지만 일반 채팅 커넥터가 GAS 실행을 당연히 지원한다고 가정하지 않는다. 실행 불가 환경에서는 쓰기 제안을 만들고 지정 writer가 처리한다.

| 명령 | GAS |
|---|---|
| init | registryInit |
| write | registryWrite |
| query | registryQuery |
| rebuild | registryRebuild |
| rollover | registryRollover |
| migration-plan | registryMigrationPlan |
| migrate (명시적 승인) | registryMigrate |
| lint/daily | runLint / dailyJob |

Apps Script 실행 창/반환값에서 결과를 확인한다. 사용자 승인 후 별도 daily trigger를 기존 방식으로 등록한다. 형식·읽기·스캔·시간 한도 문제가 생기면 보류되고 자동 복구하지 않는다. 조회/쓰기 기능을 별도 외부 URL로 공개하지 않는다.

### 기존 업무 원장 이관

1. 두 원장과 볼트를 백업한다. 기존 TaskCodes/FinishedTasks 원장은 읽기 전용으로 유지.
2. 로컬 `task ... migration-plan '{"open":"03_Resources/TaskCodes.md","finished":"03_Resources/FinishedTasks.md"}'` 또는 GAS registryMigrationPlan의 dry-run JSON을 확보한다. 구버전에서 같은 문구의 완료 표시 행이 완료 대장에도 남은 경우는 한 코드로 합치고 두 원문을 보존한다. 실제 중복·상충은 보류한다.
3. 발급 날짜(연도 없는 구형 코드 포함), 키워드, 완료 이유/시각을 근거로 확인한다. 미상 정보를 만들지 않는다. `records`에 code, issued_date, state, title(필요시), keywords, CLOSED인 경우 close_kind/close_reason/closed_at을 준비한다.
4. 같은 `source_hashes`, open/finished(로컬), writer, aliases, records, approved:true 요청으로 migrate 또는 registryMigrate를 실행한다. 소스 변경, 동일 코드 충돌, 건수/상태 불일치 시 중단한다. 완료 후 설정에 permanent mode가 들어가고 기존 원장은 보존된다.
5. 일치 건수·코드와 검색/이월, nightly health를 확인하고 그다음 seed 로더를 갱신한다. 신규 코드와 기존 코드 형식이 혼합될 수 있으며 구형 코드도 원래 그대로 보존한다.

성능 검증: 10만 건 합성 자료에서 120개 월별 원장, 402개 생성 문서, 5개 문서 읽기로 10개 검색 결과(응답 JSON 2,164바이트)를 반환했다. 스크립트에서 읽은 데이터 141,450바이트와 LLM에 공급하는 결과를 구분한다. Mac 로컬 측정이며 Drive API 실행시간/쿼터/실제 모델 토큰 수는 실증 전 미확인. 현재 검사와 변경 계획은 전수 스캔하고 불변 청크는 다시 쓰지 않지만 Drive 운영 규모·장기 시간 예산은 별도 검증한다. 오래된 파생 청크는 정본이 아니고 manifest에서 제외된다. 승인 없는 파일 삭제를 피하기 위해 자동 정리하지 않는다. 매우 큰 월별 원장/설치에서는 Google Docs 문서·실행 한도를 검토해야 한다.

실증 절차는 `LIVE_TEST_TASK_REGISTRY.md`를 참고한다.

완료 업무는 query action=finished로 페이지 조회한다. TaskRegistry 내부 문서는 일반 Vault-Index와 일반 health 문서의 경로 목록에서 제외하고 전용 감사 앵커와 색인이 검사한다.

저장소 부트스트랩: adapters/STORAGE_SEED.md(SA-1)를 사용한다. Storage-Profile 순수 JSON 및 storage_profile_required 실행 설정을 기록한다. 실제 루트·권한·실행기는 별도 실증하며 프로필 형식 검증은 실제 연결 검증이 아니다.

FP-1: followup/FOLLOW_UP_SEED.md에 실제 네이티브 예약 등록/조회·실행 프롬프트·plan/claim/finish/알림/취소 규격이 있다. 관리 코어는 실제 모델 API·검색·알림을 자체 호출하거나 예약을 설치하지 않는다. 이벤트 이력은 스크립트가 읽고 결과만 페이지로 전달한다. 장기간 대량 이용으로 Google Docs 단일 이벤트 문서 크기/실행 제한이 문제 될 경우 분할을 검토해야 한다(실증 게이트).

## AR-1 (Agent Registry)

[AR-1 설치 및 writer 명령](adapters/AGENT_REGISTRY_SEED.md)을 신규 TaskCode 발급 전에 적용한다.

신규 AR-1 볼트에서는 위 issue/close 예시 실행 전 명부를 초기화하고 등록한다. 모든 issue/update/close 요청에 등록된 agent_number와 agent_id를 포함한다. 예시:

```sh
python3 scripts/vault_tool.py task /path/to/test-vault agents-init '{"writer":"controller","confirm_empty":true}'
python3 scripts/vault_tool.py task /path/to/test-vault agents-write '{"action":"register","actor":"controller","approved":true,"expected_revision":0,"agent_id":"example-agent","display_name":"Example","platform":"test"}'
python3 scripts/vault_tool.py task /path/to/test-vault write '{"action":"issue","actor":"controller","agent_number":"A01","agent_id":"example-agent","operation_id":"AR-test-001","issued_date":"2026-12-29","title":"Test","keywords":["test"]}'
```
