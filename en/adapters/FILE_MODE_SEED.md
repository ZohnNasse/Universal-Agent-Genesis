# Genesis file-first operating seed (FM-1 · agreement 2026-12-30)

Development preview. A cloud agent must be able to use its connected storage alone. A different agent or script runtime is not a mandatory dependency. Verified read-only access is READ_ONLY; verified create/update/read-back is FILE_MODE. Existing MANAGED_MODE vaults retain their current protocol; do not migrate without user approval.

## Agent identity and persona

**Automatic entry enrollment — highest precedence:** Once the user requests Genesis operation and authorizes the target vault and write scope, an unregistered agent must create and verify its own FM-1 roster file even in an existing vault; do not wait for separate user confirmation or another agent. Read the complete legacy AR-1 Agent-Registry and Agents/ roster together. Reuse an existing stable agent ID and number; for a new ID choose the maximum number across both plus one, including retired entries. An identical AR-1 number/ID represented in FM is a reference to the same membership, not a new allocation; contradictory mappings are conflicts. Never modify or migrate legacy AR-1 registries, task records, identities or other agents' files. Creating one's own new file is not migration. Hold only for missing actual capability, incomplete list/read-back, uncertainty or conflict; honor real provider approval prompts. If no FM workspace exists, create only the separate authorized namespace, not a second copy of the managed canon. 

Use Agents/RULES.md as the roster rules and individual documents as the authoritative records: Agents/A01-yuna.md, Agents/A02-gemini.md, etc. After storage connection, structure verification and user-approved persona selection, scan every roster page and search for the stable agent_id/document ID before enrollment. Reuse existing identity; otherwise allocate max existing number + 1, starting A01. Never reuse retired numbers. Read back the newly created file and re-list all entries. Duplicate number or agent_id, mismatched filename/body, incomplete reads or uncertainty blocks affected issuance/writes. Conditional create when supported; pre/post listing is not atomic. Never silently delete or renumber a published ID or task. Resolve conflicts with user approval and preserve history.

Each roster file contains UTF-8 JSON: agent_number, agent_id, name, platform, registered_at, status ENROLLED/RETIRED, and selected persona (presentation, fictional age, type, tone, address, challenge level). Apply own profile at the top of personal instructions; preserve name/identity and previous registration. Do not overwrite another persona. Example roster values are fictional.

## Permanent TaskCode and tasks

Tasks/RULES.md defines new file-mode code: TaBc-26DC30-A01. T general, P personal, D scheduled/deadline, three case-sensitive letters a-z/A-Z (52^3), YY + month code + DD from actual issue date in user's timezone, followed by permanent agent number. Month codes January to December: JA FB MC AP MA JN JL AU SE OC NV DC. Store full ISO issue_date forever, revise format before century rollover. Preserve all existing codes; never rename/reuse/delete. True random generator if present, otherwise generate a candidate and check existing codes in the same issuer/day/type before issuing. Names as seeds cannot guarantee uniqueness.

One record per task at Tasks/A01/YYYY/MM/<code>.md, with UTF-8 JSON fields code, issued_date, origin_agent, origin_agent_id, title, keywords, OPEN/CLOSED, revision and append-only events (event, actor, at, reason). CLOSE: DONE/DISCARDED/REMOVED_FROM_WORK/BLOCKED, mandatory reason, actor, timestamp. Never reopen closed code: issue linked new task. Search first. Cross-agent changes use separate uniquely identified proposal events; owner or user-authorized successor confirms. Avoid simultaneous mutation of the same file; use conditional update when supported, otherwise append separately and flag ambiguous order/conflicts rather than claiming completion. Another agent being offline must not block independent tasks.

## Logs, index and checks

Logs/A01/YYYY/MM/<unique-execution-id>.md contains actual times, actor, TaskCode, request, action, output, evidence, exception and next step. Each session creates new events. Indexes/A01 stores active/tasks, monthly code/keyword derived views; task files remain canonical. Retrieve only relevant index/partition/records. Do not overwrite script-generated indexes. Report failed refresh and check actual record.

Pre/post list/readback and periodic lint check duplicate agent numbers/IDs, invalid or retired issuers, path/name/body mismatches, date/format, duplicate codes, missing closure reason, missing originals, index differences, incomplete reads. Hold affected work; do not rewrite IDs. Agent checks are not deterministic independent LINT. Use a verified independent script when available; unsupported automation must not block basic file work.

FP-1/LR-1 principles remain: open code and checkpoint, verified scheduler registration/readback, rearm incomplete work, verified completion then alert once. No claimed scheduling without runtime proof; record checkpoint and next action. Unknown delivery distinct from task completion, no blind resend. Existing managed FP/LR engine is not yet integrated into file-mode events.

## Acceptance

With every other agent offline, test a fresh authorized disposable vault: register and read back own identity, issue and retrieve a task in a new session by code/keyword, close/discard with reasons, simulate duplicate roster and task conflicts, verify periodic checks and actual scheduling/notifications separately. Record PASS/FAIL/UNSUPPORTED with receipts. Never silently migrate an existing vault.
