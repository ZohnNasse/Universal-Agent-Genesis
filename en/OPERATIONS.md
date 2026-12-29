# Genesis v1.4 operations

**One independent validator per vault plus a short loader per agent.** Skills and project instructions guide work; a scheduled non-LLM script checks the resulting vault. Upgrade the seed, loader and script of the same language. Preserve existing layout and schemas.

## Google Drive (recommended for cloud chat)

1. Update the matching seed and loader. For an existing deployment, replace VaultTool.gs in the existing Apps Script project instead of creating another project.
2. Under Project Settings → Script properties, set SECOND_BRAIN_FOLDER_ID (required), DAILY_HOUR=3 and DAILY_TIMEZONE to your IANA timezone (e.g. Asia/Seoul). Keep any existing GENESIS_CONFIG and index document ID. Only configure authorized report destinations; by default email goes to the executing account.
3. With authorization, run installDailyTrigger(). It replaces only this account's dailyJob triggers in this project and checks the count. Apps Script chooses a minute within the selected hour ([official trigger docs](https://developers.google.com/apps-script/guides/triggers/installable)).
4. Run dailyJob() manually once. Verify the generated Genesis-Health Google Doc with checkHealth(), and inspect the actual Triggers/Executions UI. There should be exactly one owned daily trigger; another user's or project's triggers cannot be inspected by this script. Designate one scheduler owner for the vault.
5. Keep morning GTD rollover separate. Read the seed, Routing-Table and persisted Genesis-Health using the scheduled-task loader before acting.

## Local vault

Keep the matching scripts and schemas outside your vault or run from the checkout; use absolute paths.

```sh
python3 /absolute/path/scripts/vault_tool.py daily "/absolute/vault"
python3 /absolute/path/scripts/vault_tool.py health "/absolute/vault"
```

After the first test, use the existing scheduler or one new approved job, not both. For cron, e.g. 03:00 local time:

```cron
0 3 * * * /absolute/python3 /absolute/path/scripts/vault_tool.py daily "/absolute/vault" >> "/absolute/private/log/genesis-daily.log" 2>&1
```

macOS launchd or Windows Task Scheduler can run the same command with absolute paths. A powered-off computer may miss local jobs. Confirm actual OS scheduler run history, preserve stdout in an access-controlled log outside the vault, and configure alerts for non-PASS outcomes as needed. Windows lock support is included but not tested on Windows.

## Health semantics

The root Genesis-Health.md (Google Doc Genesis-Health for Drive) is generated, not agent-authored. Check version, timestamps, expected/read counts and findings; results older than 30 hours are unverified.

| Status | Meaning / response |
|---|---|
| PASS | No covered findings at last scan; not authorization or semantic verification. |
| FINDINGS | Review findings, including pre-rebuild index differences; rerun to verify repairs. |
| INCOMPLETE | Read errors, time budget, or changing document list. Previous complete baseline and index retained. |
| RUNNING / FAILED / STALE / UNKNOWN | In progress, unsuccessful, expired or missing evidence; unverified. |

Daily/health local exit codes: 0 PASS, 1 FINDINGS, 2 failure or unverified. Existing lint remains read-only: 1 error, 2 incomplete, 0 otherwise (warnings alone can return 0). Manual Drive runLint() does not replace the scheduled persisted result.

The complete-scan path/hash comparison reports added, changed and absent paths; absent may mean a rename/move, not proven deletion. First run has no historical baseline. Only generated artifacts are rewritten. This is the latest snapshot, not an immutable audit log or backup. Paths and findings may be sensitive; restrict storage access and report destinations. Concurrent changes are not an atomic snapshot. If persisting state fails, rely on scheduler error visibility and expiry of the previous timestamp. Backups, access controls and per-action verification remain necessary.

## Cloud skill loaders

- Gemini: Customize → Skills → upload a copy of adapters/SKILL.md (fill in vault and role). Conditional auto-invocation or explicit call; network scripts are restricted, so run validation independently.
- Claude: Upload a skill ZIP with SKILL.md at its root, or configure project instructions. Enable code execution where required.
- ChatGPT: Project instructions, or Skills where available to the account. Scheduled project tasks cannot rely on attached project files; test the connected storage's actual permissions.
- Loader installation does not install the scheduler or guarantee invocation, connector access or agent compliance. Configure and test them separately.

[Gemini Skills](https://support.google.com/gemini/answer/17094296?hl=en) · [Claude Skills](https://support.claude.com/en/articles/12512180-use-skills-in-claude) · [ChatGPT Skills](https://help.openai.com/en/articles/20001066-skills-in-chatgpt) · [ChatGPT Scheduled tasks](https://help.openai.com/en/articles/10291617-scheduled-tasks-in-chatgpt)

## Validation

Run python3 -m unittest discover tests in this edition. 37 tests per edition include the previous regression suite, health checks and Node-based mocked Drive/trigger tests. Actual account authorization, overnight runs, Windows locking, and live cloud-agent onboarding have not been tested. Use a disposable vault for initial deployment testing.

## Permanent TaskCode core (development preview)

The previous v1.4 procedures remain the legacy mode. Enable permanent mode through explicit init or approved migration only. The original release tag and real vaults have not been changed.

- The single authoritative registry is monthly JSONL events under TaskRegistry/YYYY/YYYY-MM: a Google Doc on Drive or a .md file locally. Registry-Header, Registry-Audit and Registry-Status are required. Codes/issuance dates/events are immutable; completed tasks are never deleted/reused.
- Exactly OPEN or CLOSED; closure kind DONE, DISCARDED, REMOVED_FROM_WORK or BLOCKED, reason, actor and time are recorded. Closed is terminal; create a new linked task if needed. Update requires reason and latest revision. Use a unique operation_id for idempotent retries.
- Query exact keywords (with explicit normalized aliases), 10 results/page, stored in 500-record chunks. Do not load global indexes into context. Script-generated active view is paginated. Roll over every OPEN task to a new daily note; never overwrite a preexisting note.
- One authoritative writer, other agents propose and read. Actor strings are not authentication. Enforce ACLs and actual execution rights. The GAS project lock is not shared by other projects, direct Docs edits or local sync clients. Do not claim distributed write safety.
- Anchored per-month event count and prefix hash retain missing/altered history as findings; do not auto-repair authoritative records. Missing/failed reads, pending writes, stale derived indexes must not be green. A whole-vault rollback including the audit cannot be detected without independent backup/version evidence.

Local CLI (Node is required only for permanent mode):
```bash
python3 scripts/vault_tool.py task /path/to/test-vault init '{"writer":"controller","confirm_empty":true}'
python3 scripts/vault_tool.py task /path/to/test-vault write '{"action":"issue","actor":"controller","operation_id":"test-001","issued_date":"2026-12-29","title":"ERP reconciliation","keywords":["ERP","reconciliation"]}'
python3 scripts/vault_tool.py task /path/to/test-vault query '{"action":"search","keyword":"ERP","page":1}'
python3 scripts/vault_tool.py task /path/to/test-vault query '{"action":"get","code":"<returned code>"}'
python3 scripts/vault_tool.py task /path/to/test-vault write '{"action":"close","actor":"controller","operation_id":"test-002","code":"<code>","previous_revision":"<event_id>","close_kind":"DONE","close_reason":"verified"}'
python3 scripts/vault_tool.py task /path/to/test-vault rollover '{"actor":"controller","date":"2026-12-29","sections":{"T":"Work","P":"Personal","D":"Schedule"}}'
python3 scripts/vault_tool.py task /path/to/test-vault check
python3 scripts/vault_tool.py daily /path/to/test-vault
```
Update uses action=update, code, previous_revision, operation_id, actor, change_reason and changed fields. Query action=active lists open tasks. Rebuild derived files only using the configured writer and a verified audit; unanchored append requires review. Recover interrupted operations from verified evidence instead of blindly issuing a new ID. Remove a stale local lock only after checking no process is running.

Drive: copy the complete single VaultTool.gs into a separate Apps Script test project. Configure SECOND_BRAIN_FOLDER_ID and existing timezone settings. Put the same JSON input into script property TASK_REGISTRY_REQUEST and run registryInit, registryWrite, registryQuery, registryRollover, registryRebuild; runLint/dailyJob verify. Agents can invoke the functions directly only if they actually have authorized script execution. Otherwise readers leave proposals for the designated writer. Never publish a public unprotected write endpoint. Install the daily trigger only after approval.

Migration: backup source ledgers. Run registryMigrationPlan or local migration-plan with open/finished relative paths. The legacy mirrored completed row with identical title is consolidated with both source rows retained; other duplicates/conflicts stop migration. Review issuance dates (including legacy yearless codes), keywords and closure timestamp/reasons without inventing missing history. Provide original source_hashes, writer, aliases, approved:true, records (code, issued_date, state, keywords, and for CLOSED, close_kind, close_reason, closed_at) and paths for local migrate or registryMigrate. Preserve originals and verify exact code/state/count coverage before activating the seed. No arbitrary rewrite on error.

Synthetic local benchmark: 100,000 tasks / 120 months, 402 generated documents, 5 document reads for a bounded 10-result page; query machine input 141,450 bytes, response JSON 2,164 bytes. This is not live Drive latency or model token usage. Current validation scans the full registry; unchanged chunks are not rewritten. Google Docs size, scheduler quotas and real-world long-duration behavior still need validation. Obsolete derived chunks are excluded by manifest and not auto-deleted. See LIVE_TEST_TASK_REGISTRY.md.

Completed tasks can be paged with query action=finished. TaskRegistry internals are excluded from the general Vault-Index and persisted general health manifest; their own audit and generated views cover these documents.

Storage bootstrap: see adapters/STORAGE_SEED.md (SA-1). Save Storage-Profile JSON and enable storage_profile_required in runtime config. Verify actual roots/permissions/runner separately; profile syntax alone does not verify access.

FP-1: see followup/FOLLOW_UP_SEED.md for actual scheduler receipts, native worker prompt, plan/claim/finish/delivery/cancellation interface. The control plane does not install or invoke provider LLM/search/notification services on its own. The event log is machine-read; paginate outward results. Current single event document may need partitioning for long/high-volume cloud use, which remains a live scale gate.

## AR-1 (Agent Registry)

Use [AR-1 setup and writer commands](adapters/AGENT_REGISTRY_SEED.md) before issuing new agent-date TaskCodes.

For a new AR-1 vault, initialize and enroll before using the issue/close examples above. The writer remains controller; send the registered agent_number and agent_id on every issue/update/close. Example:

```sh
python3 scripts/vault_tool.py task /path/to/test-vault agents-init '{"writer":"controller","confirm_empty":true}'
python3 scripts/vault_tool.py task /path/to/test-vault agents-write '{"action":"register","actor":"controller","approved":true,"expected_revision":0,"agent_id":"example-agent","display_name":"Example","platform":"test"}'
python3 scripts/vault_tool.py task /path/to/test-vault write '{"action":"issue","actor":"controller","agent_number":"A01","agent_id":"example-agent","operation_id":"AR-test-001","issued_date":"2026-12-29","title":"Test","keywords":["test"]}'
```
