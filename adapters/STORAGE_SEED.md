# Genesis Storage Adapter Seed · SA-1
## 실행 의도

이 문서는 `genesis.md`와 같은 제품의 저장소 부트스트랩용 시드다. **모델의 이름이 아니라 현재 연결된 도구의 기능을 기준으로 실행한다.** SDK 설치가 기본 조건이 아니다. 연결된 저장소를 사용해 동일한 논리 폴더·문서를 만들고, 현재 모델의 실제 권한에 맞춰 작업한다. 코어 TaskRegistry 및 무결성 검사기는 별도 실행 계층이다. 이 시드는 권한이나 스크립트 실행 능력을 새로 부여하지 않는다.

## 1. 단일 볼트 식별

1. 사용자가 연결하고 지정한 저장소와 루트만 탐색한다. 여러 계정/저장소가 있거나 루트 후보가 둘 이상이면 사용자에게 해당 위치만 확인한다. 전체 드라이브를 임의로 스캔하지 않는다.
2. 루트의 직접 자식 목록을 끝까지 조회하고 `genesis.md`(Drive Google Docs 제목 `genesis`), Routing-Table, Vault-Index, Storage-Profile, 기존 TaskCodes/FinishedTasks·TaskRegistry 위치를 확인한다.
3. 조회 실패/잘린 목록/애매한 동일 이름/구름에만 존재하는 파일은 **없음으로 판단하지 않는다**. 재조회할 수 없으면 중단한다. 기존 볼트의 UUID, 저장소 ID, 물리 루트, 폴더명, 날짜 레이아웃을 보존한다.
4. 새 볼트가 필요하고 사용자가 현 저장소·위치에 생성을 승인했을 때만 지정 루트를 만든다. 실제 도구 또는 운영자가 발급한 UUID를 사용한다. 새 연결마다 기존과 다른 UUID나 볼트를 자동 생성하지 않는다.
5. 다른 저장소로 복사하거나 양방향 동기화하는 것을 자동으로 시작하지 않는다. 이관은 별도 승인, 원본 백업, 문서/TaskCode 일대일 확인 및 전환 이후 기존 볼트 읽기 전용 절차다.

## 2. 도구 매핑 및 실제 검증

| 논리 연산 | 검증할 동작 |
|---|---|
| LIST | 지정 루트·폴더의 모든 페이지/커서를 완주, 누락·중복·권한 명시 |
| READ | 정확한 문서 ID/경로로 본문 전체 읽기, 잘림/요약/검색 snippet 구별 |
| CREATE_FOLDER | 승인된 새 테스트 위치에만 1개 생성, 동일 위치 재조회·중복 확인 |
| CREATE_DOC | 작은 UTF-8 한·영 테스트 문서를 정해진 파일 유형과 위치에 생성 |
| UPDATE_DOC | 같은 ID/파일의 테스트 행 변경 후 실제 다시 읽어 비교, 다른 행 보존 |
| LOOKUP | 정확한 경로/ID로 재조회, 동일 이름 다중 후보 감지 |
| COMPARE_REVISION | 서비스 버전/ETag/rev 또는 검증된 해시/락으로 오래된 쓰기를 거절할 수 있는지 확인 |
| RUN_REGISTRY | 승인된 단일 writer의 TaskRegistry 명령을 실제 실행하고 결과/재조회를 확인 |
| RUN_LINT | 해당 볼트의 독립 검사기를 실제 실행하고 검사 시각·범위·결과를 확인 |
| SCHEDULE | 등록 권한, 볼트·실행 주체·시간대·중복 여부, 실제 시험 실행 확인 |

실행 중 도구 설명과 반환값을 우선한다. 이름이 그럴듯하다는 이유로 API 호출, 문서 쓰기, 예약을 지어내지 않는다. 쓰기 실험은 승인된 별도 테스트 볼트 또는 사용자가 승인한 `00_Inbox/_agent-log/<agent>/Genesis-Probe-<요청ID>` 내에서만 한다. 실패한 요청을 다른 파일 이름으로 계속 재시도하지 않는다. 생성된 테스트 파일 이름과 결과를 기록하고 승인 없이 지우지 않는다. 비밀번호·OAuth 토큰·API 키·세션 쿠키는 볼트나 로그에 저장하지 않는다.

각 모델은 **세션별**로 아래 상태를 판정한다. 다른 모델의 성공 기록은 현재 모델의 권한 증거가 아니다.

- BLOCKED: 루트 또는 완전한 읽기 확인 실패. 작업 중단.
- READ_ONLY: LIST·READ·LOOKUP 검증, 쓰기 권한/기능 없음. 조회만.
- PROPOSAL_ONLY: 읽기 검증, 승인된 별도 제안/로그 파일 생성 검증. 원장·공식 문서 수정 금지. writer에게 위임.
- DOC_WRITER: 읽기·폴더·문서 생성 및 같은 ID 수정/재조회 검증, 지정 범위의 문서 쓰기 권한 확인. TaskRegistry 직접 편집 금지.
- MANAGED_WRITER: 지정된 단일 writer의 실제 실행권한·registry·lint·스케줄이 모두 시험 검증되고, 건강 검사가 유효하다. 기존 6.3/6.8 및 권한 경계를 지킨다.

쓰기 담당이더라도 core writer가 아닐 수 있다. 원장·색인 생성·검사기는 지정 스크립트에 맡긴다. 단일 파일의 조건부 쓰기를 지원한다고 여러 파일 갱신이 원자적이라는 뜻은 아니다. 모든 공급자에서 기본은 단일 writer다. 권한·연결 변경, 충돌 또는 새 세션이면 관련 능력을 다시 검증한다. 반복 읽기의 경우 같은 루트와 최신 READ 근거를 사용하고 매 요청마다 테스트 파일을 새로 만들지 않는다.

## 3. 공통 폴더·문서 규격 (신규 기본값)

```
Second Brain/
  genesis.md
  Storage-Profile.md
  README.md
  Routing-Table.md
  Vault-Index.md       # 생성물
  Genesis-Health.md    # 생성물
  genesis.config.json  # 실제 실행 도구 설정, Drive는 GENESIS_CONFIG 속성
  00_Inbox/
    _agent-log/<agent>/
  01_Projects/
  02_Areas/
  03_Resources/
    FollowUps/  # FP-1 core, initialize through authorized script after opt-in
    Persona-Profiles/  # PA-1 profiles selected after setup
    TaskRegistry/     # registryInit/task init으로만 생성
    도메인-지식/
    업무-규칙/
      절차-학습.md
      실패-회피-원장.md
    인물-DB/
    프로토콜/
  04_Archive/
  Daily/YYYY/MM/YYYY-MM-DD.md
  proposals/
```

한·영판의 기본 지식/절차 폴더명은 각 seed를 따른다. 기존 볼트의 파일명은 번역하지 않고 지금 쓰는 이름을 canonical로 고정한다. 논리 경로는 볼트 상대 경로/NFC/UTF-8로 정의한다. 동일 문서를 `name`과 `name.md`로 중복 생성하거나 Google Docs와 Markdown 두 가지 형태로 만들지 않는다. 대소문자·정규화 차이로 충돌하면 자동 이름 변경하지 않는다.

최소 필수 파일은 genesis, Routing-Table, README, Storage-Profile이며 새 TaskRegistry 모드에서는 Registry-Header/Audit/Status를 실행 도구가 생성한다. Vault-Index 및 Genesis-Health는 스크립트로 생성한다. 이미 있는 파일은 읽어서 누락된 구성 요소만 승인 범위 안에서 만든다. 스크립트 미지원이면 코어를 흉내 낸 원장을 만들지 말고 미설치로 보고한다. 볼트가 부분 초기화되어 있다면 재생성보다 확인/복구가 우선이다.

## 4. 저장소별 프로필

아래는 공급자 **의미 규격**이며 모든 챗봇·MCP가 실제 API 기능을 제공한다는 보장이 아니다.

| provider | 기본 물리 표현 | 루트/식별 기준 | 특이사항·독립 실행기 |
|---|---|---|---|
| google_drive | Google Docs 제목은 확장자 없이 저장(현재 GAS writer 모드), 또는 별도 markdown_text 모드 | Drive 폴더 ID, 자식 ID, namespace | 문서 본문과 검색 결과를 구분. 전체 페이지 확인. native Google Docs writer는 현재 `VaultTool.gs` 연동; raw .md를 혼합해서 같은 문서 만들지 않음. |
| onedrive | UTF-8 .md/JSON | drive ID + item ID, 같은 드라이브의 실제 상대 경로 | Graph 계열 도구의 페이지·버전 지원 여부 확인. 폴더와 SharePoint 라이브러리를 별개 루트로 취급. GAS 대체 실행기는 완전히 동기화된 로컬 폴더에 Node/Python을 연결하거나 실제 검증된 별도 writer 사용. |
| dropbox | UTF-8 .md/JSON | namespace/폴더 ID, path_display 및 path_lower, rev | list_folder의 has_more/cursor 확인, 정규화 경로 충돌 감지, revision 확인. 온라인 전용 문서와 실제 바이트 파일 구별. 단일 writer/동기화 로컬 검사 경로만 검증 후 사용. |
| box | UTF-8 .md/JSON | 폴더/파일 ID, etag·버전 | 목록 페이지, 같은 이름 ID 중복, API의 조건부 새 버전 지원 확인. writer·독립 검사 실행기는 별도 검증하거나 동기화 로컬 경로 이용. |
| icloud_drive | UTF-8 .md/JSON | 사용자 지정 iCloud Drive 폴더, 로컬 동기화 경로 또는 검증된 연결 도구 | 일반 클라우드 채팅에서 직접 API 접근을 가정하지 않음. 파일 전체가 실제 다운로드되고 동기화 완료된 기기를 지정하여 validator 실행. 웹에서 수동 읽기/쓰기만 되면 그 범위에 제한. |
| local | UTF-8 .md/JSON | 사용자가 지정한 정규 절대 경로, 볼트 UUID | 실제 읽기·쓰기 및 Node/Python 실행 확인. 심볼릭 링크/경로 이탈/동기화 충돌 후보 거절. 스케줄러는 해당 기기가 실행 가능한지 확인. |
| other | UTF-8 .md/JSON 기본 | 검증 가능한 루트·문서 ID | 동일 논리 규격으로 새 프로필 작성 가능. 연결·본문·검증을 실제 확인하기 전에는 미검증. |

공급자 공식 참고:
- [Google Drive files](https://developers.google.com/workspace/drive/api/guides/about-files), [list](https://developers.google.com/workspace/drive/api/reference/rest/v3/files/list), [shared drives](https://developers.google.com/workspace/drive/api/guides/enable-shareddrives)
- [Microsoft Graph children](https://learn.microsoft.com/en-us/graph/api/driveitem-list-children?view=graph-rest-1.0), [upload session](https://learn.microsoft.com/en-us/graph/api/driveitem-createuploadsession?view=graph-rest-1.0)
- [Dropbox file access](https://docs.dropboxapi.com/dropbox-api/docs/file-access)
- [Box consistency](https://developer.box.com/guides/api-calls/ensure-consistency)
- [iCloud Drive](https://support.apple.com/en-us/118443)

## 5. 볼트 프로필 저장 및 장기 사용

`Storage-Profile.md`는 제목이 아닌 **순수 JSON 본문**이다. `schemas/storage-profile.json`을 따른다. 사용자 지정 위치의 실제 root_ref/vault_id, 저장 표현, 폴더 역할·Daily layout, 지정 writer, 검사기 경로를 넣는다. 값이 불명확하면 빈 문자열/추정 UUID로 채우지 말고 보고한 뒤 확인한다. 공급자별 API 토큰은 저장하지 않는다. 스키마 예시는 `examples/storage-profile.example.json`. 프로필을 생성한 뒤 같은 루트에서 재조회해 검증한다.

- 클라우드 모델의 도구별 권한/검증 시각은 프로필에 공유해서 덮어쓰지 않고 각 세션 결과에 기록한다. 필요 시 승인된 에이전트 로그에 작은 요약으로 남긴다. 문자열 writer ID는 실제 권한의 증거가 아니다.
- `genesis.config.json` 또는 Drive의 GENESIS_CONFIG에 같은 dirs/daily_layout을 반영한다. 신규 프로필 사용 시 `"storage_profile_required": true`를 설정한다. 구조와 본문 표기가 어긋나면 먼저 수정 제안.
- 사용자는 연결을 선택하고 권한·루트·writer·예약 실행을 승인한다. 에이전트는 실제 도구가 되는 범위에서 부트스트랩을 수행한다.
- 검사기가 실행되지 않는 공급자는 기억 공간 자체는 사용할 수 있어도 검증된 TaskRegistry/자동화로 홍보하지 않는다. OneDrive/Dropbox/Box/iCloud 클라우드 전용 실행기는 이번 seed 작성 범위가 아니며 로컬 동기화 방식도 실제 기기에서 검증 전 미확인이다.
- 완료 보고 형식: provider/root/vault_id(필요 범위만), mode, 생성/재사용 개수, 실패/보류, registry/lint/schedule 각각의 실제 증거, 다음 행동. '설치 완료'는 해당 능력의 실제 검증 범위에서만 사용한다.

### 자체 포함 프로필 템플릿

아래는 형식 예시이며 플레이스홀더를 실제 값으로 바꾸기 전 저장하지 않는다. validator.kind는 실제 실행 경로가 설정된 경우 google_apps_script 또는 local_node_python, 아니면 unconfigured다. binding은 승인된 프로젝트/호스트의 참조(비밀값 아님)이고 timezone은 실제 예약 시간대다. 프로필 형식은 검사기 실행 성공이나 사용자 권한을 보증하지 않는다.

```json
{
  "schema": "SA-1",
  "vault_id": "<actual UUID>",
  "provider": "google_drive",
  "root_ref": "<verified root ID or path>",
  "representation": "google_docs",
  "dirs": {
    "inbox": "00_Inbox", "projects": "01_Projects", "areas": "02_Areas",
    "resources": "03_Resources", "archive": "04_Archive", "daily": "Daily"
  },
  "daily_layout": "YYYY/MM",
  "writer": {"policy": "single_writer", "id": "<authorized writer>"},
  "validator": {"kind": "unconfigured", "binding": null, "timezone": null}
}
```

세션 보고 예: root 확인 / LIST 완주 / READ 원문 확인 / CREATE_DOC 성공·동일 ID 재조회 / RUN_REGISTRY 미지원 / SCHEDULE 미검증 / 결과 DOC_WRITER(해당 폴더 한정). 이 에이전트는 TaskRegistry를 직접 쓰지 않는다.

## AR-1

명부 번호는 공용 Agent-Registry에서 확인하며 단일 에이전트도 등록한다. [AR-1](AGENT_REGISTRY_SEED.md) 참조. 페르소나 이름은 쓰기 권한이 아니다.
