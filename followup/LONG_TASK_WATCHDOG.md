# LR-1 장기 작업 응답 감시 (FP-1 watchdog)

Gemini, Claude, ChatGPT, 로컬 등 모든 Genesis 에이전트에 필수 적용. 작업하겠다고 답한 뒤 세션이 멈추는 문제를 막는다. 실제 예약 및 전달은 사용자에게 위임된 기능 범위에서만 실행한다.

## 시작
- 현재 턴에 끝내기 어려운 업무는 OPEN TaskCode를 발급/재사용하고 A번호 표식 체크포인트에 목표 결과물, 완료 기준, 실제 진행 단계, 다음 안전한 행동, 실행 ID, 위임 범위를 기록한다.
- **백그라운드에서 진행한다고 답하기 전에** 같은 TaskCode에 FP watchdog 하나를 생성하고 실제 응답용 일회성 크론을 등록·재조회하여 bind 한다. 첫 확인 및 재확인 간격은 예상 시간과 플랫폼 최소 단위(예: 5~15분), 최대 횟수·만료는 사용자 기한 내로 정한다. 기존 업무 확인과 위임받은 범위만 수행한다.
- 실제 예약 지원이 없으면 무인 작업을 약속하지 않는다. 가능한 작업은 현재 세션에서 끝내고 남은 체크포인트와 예약 미검증 상태를 보고한다.

## 응답용 크론
1. 최신 지침, 명부, Routing-Table, FP ID, TaskCode 및 체크포인트를 읽는다. 실제 예약 ID/실행 ID와 최신 revision으로 claim. 취소, 권한 철회, 오래된/중복 예약은 중단.
2. 실제 파일/도구 결과/로그/완료 기준을 검증한다. 에이전트의 구두 약속은 증거가 아니다. TaskRegistry CLOSED/DONE과 완료 기준의 실제 증거가 모두 있을 때 COMPLETE. 폐기·진행 불가·미확인은 성공이 아니다.
3. 완료: watchdog_result COMPLETE로 결과·근거를 내구성 있게 기록하고 검증된 개인 채널에 최종 응답. 실제 예약 소비/취소와 전달을 확인한다. 본 세션에서 이미 최종 응답했다면 실제 응답 근거를 기록하고 워치독 취소. 중복 발송 금지.
4. 미완료/확인 불가: watchdog_result INCOMPLETE/UNKNOWN, 다음 행동과 근거 기록. 일회성 잡의 소비/취소를 확인한 뒤 다음 시각에 **새 응답용 일회성 크론**을 등록하고 재조회·bind. 등록 지연 시 watchdog_shift_due, 결과 불명은 setup_unknown, 실제 예약 부재 확인 후 watchdog_setup_absent. 중복 등록 금지.
5. 진행 중인 작업을 중복 실행하지 않는다. 이전 worker가 확실히 중단됐고 원래 승인 범위에서 안전하게 이어갈 수 있을 때, **다음 응답용 크론을 먼저 등록한 후** 체크포인트부터 이어간다. 외부 발송·결제·DB 변경 등 결과 불명 부작용은 실제 상태 대조 및 별도 승인 없이는 재시도 금지. 워치독 자체는 READ_REPORT_ONLY.
6. 사용자 개입이 필요한 BLOCKED, 만료/횟수 한도는 미완료 이유와 남은 일 보고. 작업 완료로 바꾸지 않는다. 취소 시 즉시 중지. 매회 진행중 메시지를 보내지 않고 실제 중요한 진척·차단·최종 응답만 전달한다.

## 크론 자체가 멈추면
볼트당 독립적인 주기적 supervisor 하나를 승인·실제 등록해 FP maintenance 조회(가능하면 5~15분, 플랫폼 최소 단위 준수). PENDING_SETUP, 5분 이상 기한 초과 ACTIVE, 30분 이상 RUNNING, 만료·취소 미확인·알림 대기를 확인. 미실행 ACTIVE는 실제 이전 잡 소비/취소 및 worker 중단 증거로 watchdog_recover_schedule, 중단 RUNNING은 recover_run 후 새 응답 크론을 확보한다. 일회성 재등록 기능이 없고 고정 반복 예약은 가능하면 RECURRING 결속으로 완료까지 검사한다. 둘 다 불가능하면 무인 복구 미검증. 독립 LINT는 FP_WATCHDOG_OVERDUE를 표시할 뿐 LLM을 호출하지 않는다.

## API
FP propose: trigger.kind=watchdog, task_code, checkpoint_ref, completion_criteria, interval_minutes, max_runs, expires_at.
- bind: binding_mode ONE_SHOT(권장)/RECURRING, 실제 scheduled_at=next_at, scheduler_id, registration_verified, binding_evidence. 반복은 interval_minutes 일치.
- claim: 실제 scheduler_id/execution_id, 최신 revision.
- watchdog_result: task_code, task_status COMPLETE/INCOMPLETE/BLOCKED/UNKNOWN, task_state OPEN/CLOSED/UNKNOWN, summary, 실제 sources, execution_id. COMPLETE는 close_kind DONE, completion_verified true, completion_evidence 필수. writer가 실제 TaskRegistry를 다시 조회한다. INCOMPLETE/UNKNOWN은 next_step, BLOCKED는 block_reason 필수. 일회성 소비는 scheduler_consumed_verified 및 scheduler_consumed_evidence로 확인하고, 증거 없으면 confirm_cancel.
- PENDING_SETUP은 예약 성공 아님. 예약 결과 불명은 setup_unknown → watchdog_setup_absent 또는 실제 bind. watchdog_shift_due는 기존 잡 불확실성이 없을 때만. 다음 잡은 새로운 ID, 이전 콜백 거부.
- 워치독 만료는 본 업무 완료가 아님.

## 실증
허구 작업으로 첫 응답 크론 → 미완료 → 새 크론 → CLOSED/DONE 및 결과물 검증 → 최종 응답·예약 종료. 실행 누락, 콜백 중단, 예약 결과 불명, 같은 TaskCode 중복, 취소, 거짓 완료, 한도 초과도 확인. 로컬/모의 테스트는 실제 모델 예약·전달 실증이 아니다.
