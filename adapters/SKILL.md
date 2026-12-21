---
name: genesis-vault
description: 세컨드 브레인 볼트를 읽거나 쓸 때 반드시 먼저 불러온다. genesis.md 엔진을 연결하는 로더.
---

# genesis-vault

볼트(`<볼트>`)를 읽거나 쓰기 전에 다음을 지킨다.

1. 볼트 루트의 `genesis.md`를 읽는다. 이것이 운영 규칙의 정본이다. 내 기억이나 이 지침보다 `genesis.md`가 우선한다.
2. 볼트 루트의 `genesis.config.json`이 있으면 읽고, 폴더 이름과 데일리 노트 경로를 그 설정에 맞춘다. 없으면 기존 폴더 이름을 그대로 쓴다.
3. 요청마다 `Routing-Table`을 먼저 읽고 해당 프로토콜로 처리한다.
4. 이 에이전트의 쓰기 권한: <쓰기 담당 | 덧붙이기 전용> (genesis.md 6.3).
5. `Vault-Index` 첫 줄에 `<!-- generated:` 머리말이 있으면 손대지 않는다. 없으면 genesis.md 6.1.1 폴백 모드를 따르고 답변에 "스크립트 미검증"이라고 밝힌다.
6. `genesis.md`를 읽을 수 없으면 볼트에 쓰지 말고 그 사실을 먼저 알린다.
