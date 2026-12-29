# AR-1 — 에이전트 명부와 작성 출처

새 볼트에는 단일 에이전트만 이용하더라도 필수다.

1. 지정 저장소 연결 후 파일 구성 단계에서 루트의 Agent-Registry 정본(Markdown Agent-Registry.md / Drive Agent-Registry)을 지정 writer로 초기화한다. 파일 작성 또는 TaskCode 발급 전 실제 명부를 읽고 승인된 고정 agent_id(예: yuna)로 자기 번호를 확인한다. 미등록이면 사용자 승인 후 지정 writer에게 등록을 요청하며 번호를 임의 생성·차용하지 않는다. 최초 A01, 다음 A02 순서로 번호 발급. 이름·페르소나·모델·세션이 바뀌어도 번호를 변경하지 않으며 퇴장해도 삭제·재사용하지 않는다. ENROLLED는 등록 상태이지 현재 온라인이라는 뜻이 아니다. 세션의 실제 연결·도구 권한은 별도 검증한다.
2. 사용자 명명·페르소나 선택 후 PA-1 agent_id를 동일 명부 항목에 연결한다. 개인 로더에 승인된 번호를 기록한다. 다른 에이전트의 로더를 덮어쓰지 않는다. 새 세션, 첫 쓰기, 매번 TaskCode 발급 직전에 명부와 권한을 확인한다. 명부가 없거나 읽을 수 없으면 번호 발급과 신규 작성은 보류한다.
3. 개별 에이전트가 생산한 새 파일명은 `A01--20261229-회의정리.md`(Drive는 확장자 없는 제목), 본문 첫 줄은 `<!-- genesis-agent: A01 -->`. 사용자 원본 및 공용 정본(README, Routing-Table, 날짜 Daily, 인물/위키 정본, TaskRegistry, 색인, Agent-Registry, 검사 결과 등)은 정본 이름·링크를 유지한다. 공용 문서의 변경은 기여자 번호·시간·근거를 별도 변경 기록에 남긴다. 번호는 출처 표식이지 실제 권한 또는 인증의 증거가 아니다.
4. 동시 사용 시 개별 작업물·제안은 고유 작업 요청 ID를 이름에 포함하고 새 파일로만 생성·재조회한다. 이름 충돌 시 덮어쓰지 않는다. 단일 공유 로그를 여러 세션이 읽고 수정하지 않는다. 공용 원장·정본·Daily는 지정 writer 한 명만 최신 revision을 확인해 커밋한다. 충돌, 중복, 미등록, 결과 불명 시 멈춰 이유를 보고한다. 과거 파일을 임의로 개명하거나 출처를 추측하지 않는다.
5. TaskCode `TABC-20261229-A01`: 업무 유형 1자+임의 대문자 3자, 실제 발급 날짜 YYYYMMDD, 명부 번호. 요청에 실제 agent_number와 agent_id를 함께 넣는다. 지정 writer가 명부 등록·코드 중복을 잠금 안에서 확인하고 발급한다. 최초 origin_agent/origin_agent_id는 불변, 이후 변경 요청자는 request_agent로 별도 표시한다. 다른 에이전트가 인계·종료해도 코드 번호는 바뀌지 않는다. 이전 코드가 있다면 그대로 보존한다.
6. 로컬 명부: `python3 scripts/vault_tool.py task <볼트> agents-init '{"writer":"<지정 writer>","confirm_empty":true}'`, `agents-list`, `agents-write '{"actor":"<지정 writer>","approved":true,"expected_revision":0,"action":"register","agent_id":"yuna","display_name":"Yuna","platform":"Hermes"}'`. 실제 값으로 바꾸고 사용자 승인하에 실행. 이후 등록/이름 변경/퇴장 요청은 최신 revision을 사용하고 rename/retire에는 number와 agent_id를 명시한다. GAS: agentRegistryInit / agentRegistryWrite / agentRegistryList에 해당 JSON 사용. TaskRegistry와 동일 writer 잠금에서 처리. 기존 명부 재초기화 금지. 로컬 동기화 장치 및 GAS 프로젝트가 달라지면 해당 잠금은 공유되지 않으므로 쓰기 담당은 볼트당 한 곳이다.
7. 독립 lint는 명부 구조·중복 번호·표식 문서명/첫 줄 불일치 및 TaskCode 출처를 검사한다. 과거 표식 없는 문서는 출처 미상으로 보존한다. 실제 클라우드 동시접속·쓰기 권한 및 상호운용은 실증 전 미확인이다. 독립 백업과 권한 통제는 여전히 필요하다.
