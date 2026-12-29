# Live validation — TaskCode core (three agents)

Use a separate synthetic Google Drive test vault. Do not use real work data. Connect each agent to the same seed/storage but authorize one writer only. Verify actual Drive read/write and Apps Script invocation rights rather than assuming them. If the chat connector cannot invoke GAS, agents submit proposals and the authorized writer/operator executes the functions. Record that boundary.

1. Create test folder, seed, Routing-Table and README; install the complete VaultTool.gs in a separate Apps Script project. Configure SECOND_BRAIN_FOLDER_ID, writer and TASK_REGISTRY_REQUEST; registryInit and dailyJob.
2. Agent A requests issuance for ERP reconciliation with keywords; one OPEN code.
3. Agent B retries the same operation_id; same code, no second issuance.
4. Agent C searches exact keyword and reads by code; same latest state/revision. Search page at most 10.
5. Writer changes keywords with reason; append UPDATE without losing earlier record.
6. Submit stale revision and unauthorized actor requests; reject without overwrite.
7. Close four test tasks with the four closure kinds; all CLOSED with reason/time/actor retained.
8. Roll over OPEN tasks only; rerun on same date without overwriting Daily.
9. On a disposable copy, remove an earlier event/partition and run daily twice; non-PASS both days. Restore evidence before retest. Damage a derived index; report failure and rebuild only if authority is intact.
10. Restart all model sessions and retrieve the same code/keyword without relying on prior chat. Record model-specific connector rights and actual operations.

Record platform, start time, actual connector capability, operation_id, code/revision, health, expectation/result, correction and remaining issue. Do not leak credentials or sensitive records. Pass: zero duplicate issuance, zero lost codes, zero unexplained closures, zero false-green reports, zero omitted OPEN items, bounded output. Live provider quotas and multi-agent conformance are not established by local/mock tests.
