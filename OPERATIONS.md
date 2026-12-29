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
