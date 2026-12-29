# LR-1 long-running task response watchdog (FP-1)

Required for all Genesis agents (Gemini, Claude, ChatGPT, local). Prevent abandoned long tasks and unsupported promises of background work. Native scheduling and delivery require user-authorized capabilities.

## Start
- For tasks unlikely to finish this turn, issue/reuse an OPEN TaskCode. Store a numbered durable checkpoint: intended artifact, acceptance criteria, actual progress, safe next action, worker/execution ID and original authorization.
- **Before promising background work**, create one FP watchdog per TaskCode, register a real one-shot response job, read it back and bind. Choose the expected check time, provider-supported interval (e.g. 5–15 minutes), maximum runs and expiry within the user deadline. Only inspect/continue existing authorized work.
- If actual scheduling is unavailable, finish what fits the current session and report the remaining checkpoint and unverifiable background scheduling.

## Response job
1. Read current Genesis, Agent-Registry, Routing-Table, FP ID, TaskCode and checkpoint. Claim using actual schedule/execution IDs and latest revision. Reject stale/duplicate/cancelled jobs or withdrawn authorization.
2. Check actual files, tool results, logs and acceptance criteria. A verbal promise is not evidence. COMPLETE requires TaskRegistry CLOSED/DONE plus evidence that acceptance criteria are met. Discarded/blocked/unknown is not success.
3. COMPLETE: record watchdog_result and evidence, report final outcome to verified authorized channel, verify native job consumption/cancellation and delivery. If foreground session already delivered final response, record evidence and cancel watchdog. Do not duplicate delivery.
4. INCOMPLETE/UNKNOWN: record evidence and next action, verify one-shot consumption/cancellation, register and verify a **new one-shot response job** for next_at. On delayed setup use watchdog_shift_due; uncertain registration uses setup_unknown and watchdog_setup_absent only after verifying absence. No duplicate jobs.
5. Never restart a running worker. If original worker is verified stopped and safe continuation remains authorized, **secure the next response job first**, then resume checkpoint. Reconcile uncertain external side effects (email, payment, DB write) before any retry; seek approval when needed. Watchdog itself is READ_REPORT_ONLY.
6. BLOCKED requiring user action, deadline, or run limit: report remaining work and blocker, never mark task complete. Cancel immediately on request. Avoid repetitive progress alerts; report material progress, blocking issues and final outcome.

## Supervisor
Register/read back one independent recurring supervisor per vault if supported (typically 5–15 minutes, respecting provider minimum). Inspect FP maintenance: PENDING_SETUP, ACTIVE 5+ minutes overdue, RUNNING 30+ minutes, expiration, pending cancellation/delivery. Missed ACTIVE: watchdog_recover_schedule only with actual cancellation/consumption and verified stopped worker. Stalled RUNNING: recover_run with stopped-worker evidence. Then secure the next response job. If one-shot rearming is unavailable but a recurring scheduler works, use verified RECURRING binding until completion; otherwise disclose unverified unattended recovery. Daily LINT flags FP_WATCHDOG_OVERDUE but does not run an LLM.

## API
FP propose: trigger.kind watchdog, task_code, checkpoint_ref, completion_criteria, interval_minutes, max_runs, expires_at.
- bind: binding_mode ONE_SHOT (preferred)/RECURRING, actual scheduled_at=next_at, scheduler_id, registration_verified, binding_evidence. Recurring must match interval_minutes.
- claim: actual scheduler_id/execution_id and latest revision.
- watchdog_result: task_code, task_status COMPLETE/INCOMPLETE/BLOCKED/UNKNOWN, task_state OPEN/CLOSED/UNKNOWN, summary, actual sources, execution_id. COMPLETE requires close_kind DONE, completion_verified true and completion_evidence; writer re-queries actual TaskRegistry. INCOMPLETE/UNKNOWN require next_step, BLOCKED requires block_reason. For one-shot consumption provide scheduler_consumed_verified and scheduler_consumed_evidence; otherwise confirm_cancel.
- PENDING_SETUP isn't scheduled. Unknown registration: setup_unknown then watchdog_setup_absent or verified bind. watchdog_shift_due only with no unresolved earlier job. New one-shot scheduler ID; previous callbacks rejected.
- Watchdog expiry is not task completion.

## Live gate
Synthetic task: first actual response job → incomplete → new job → CLOSED/DONE and artifact verification → final response and verified cancellation. Test missed scheduler, interrupted callback, uncertain registration, duplicate TaskCode, cancellation, fake completion and bounded failure. Local/mock tests are not proof of actual model scheduling or notification delivery.
