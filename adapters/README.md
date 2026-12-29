# adapters/ — 상시 로드 어댑터 (genesis.md 6.6)

`genesis.md`는 볼트에 넣어 두기만 해서는 새 세션이나 예약 작업이 읽지 않는다. 플랫폼마다 "항상 읽히는 자리"에 아래 로더 중 하나를 넣는다.

- 로더에는 규칙을 복사하지 않는다. 엔진 위치와 읽는 순서만 적는다. 규칙은 언제나 `genesis.md` 정본에서 읽는다.
- `<볼트>`는 볼트 루트 이름(예: 구글 드라이브의 `Second Brain (Docs)`) 또는 로컬 경로로 바꾼다.
- 한 볼트에 쓰는 에이전트가 여럿이면, 지휘 에이전트(6.3)의 로더에만 "쓰기 담당"을 적고 나머지에는 "덧붙이기 전용"을 적는다.

| 파일 | 넣는 자리 |
| --- | --- |
| `claude-project.md` | claude.ai 프로젝트 지침 |
| `CLAUDE.md` | Claude Code로 여는 볼트 루트 (`CLAUDE.md`로 그대로 복사) |
| `gemini-gem.md` | Gemini Gem 지침, Gemini 예약 작업 프롬프트 |
| `chatgpt-project.md` | ChatGPT 프로젝트 지침 또는 맞춤 지침 |
| `scheduled-task.md` | 어느 플랫폼이든 예약 작업 프롬프트 맨 앞 |
| `SKILL.md` | 스킬을 지원하는 에이전트의 스킬 폴더 |

 v1.4에서는 지원되는 Gemini·Claude 스킬에도 이 로더를 사용한다. 스킬 호출은 조건부이며, 저장소 권한과 독립 검사 잡을 별도로 구성한다(6.8).

저장소 부트스트랩: [STORAGE_SEED.md](STORAGE_SEED.md)는 공급자 독립 시드다. 실제 도구 기능으로 Storage-Profile 정본을 설정하며 미지원 API/실행 기능을 가정하지 않는다.

**AR-1:** 작성·TaskCode 발급 전 공용 Agent-Registry에서 자신에게 등록된 A번호와 agent_id를 확인한다. 임의 번호 발급 및 공용 정본 직접 수정 금지. [규칙](AGENT_REGISTRY_SEED.md).
