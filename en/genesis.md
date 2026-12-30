# 🌱 Universal Agent Genesis (`genesis.md`)

**Universal agent bootstrap and self-evolving second-brain operating instructions (v1.4 baseline · permanent TaskCode core development preview)**

This single seed file builds a self-evolving Second Brain vault on Google Drive, cloud storage connected through MCP, or a local filesystem. It gives compatible LLM agents (Gemini, Claude, ChatGPT, Grok, and local LLMs) a common router, GTD daily workflow, and feedback-driven LLM Wiki.

> **Design principle: rules in documents, enforcement in code.** LLMs can skip written rules. Mandatory checks (keeping the index current, code format, duplicate documents and broken links) are therefore handled by `scripts/` rather than left to the agent. See section 6.

## Operating mode (FM-1 development preview)

**Automatic entry enrollment — highest precedence:** Once the user requests Genesis operation and authorizes the target vault and write scope, an unregistered agent must create and verify its own FM-1 roster file even in an existing vault; do not wait for separate user confirmation or another agent. Read the complete legacy AR-1 Agent-Registry and Agents/ roster together. Reuse an existing stable agent ID and number; for a new ID choose the maximum number across both plus one, including retired entries. An identical AR-1 number/ID represented in FM is a reference to the same membership, not a new allocation; contradictory mappings are conflicts. Never modify or migrate legacy AR-1 registries, task records, identities or other agents' files. Creating one's own new file is not migration. Hold only for missing actual capability, incomplete list/read-back, uncertainty or conflict; honor real provider approval prompts. If no FM workspace exists, create only the separate authorized namespace, not a second copy of the managed canon. 

For a new standalone cloud session with verified file creation, update and read-back but no managed script runtime, read the [file-first seed](adapters/FILE_MODE_SEED.md) first. In FILE_MODE its roster, TaskCode, log and index rules replace the managed writer/AR-1 rules within that scope. Existing MANAGED_MODE vaults retain their canon until approved migration. Check independent validation, scheduling and notification capabilities separately.

**First-use completion gate (OB-1, all modes):** First use is per agent, not per vault. Verify storage and actual permissions → reuse/build the authorized files and prepare this agent's identity → select name and persona → save/read back the same personal record and apply the persona as the first block of its own instructions. FILE_MODE automatically enrolls and reads back its identity during file preparation, independently of persona selection. MANAGED_MODE follows its existing designated-writer procedure in Steps 5–6. If enrolled but the profile is missing or unconfirmed, retain `PENDING_PERSONA` and explicitly offer name selection plus the six recommended templates (or Random) in the initial onboarding response; show all 16 on request. Reuse choices already supplied. Only use a user-selected name or a name/template explicitly delegated to the agent. Use neutral style until confirmed; if the user explicitly defers, keep onboarding pending and resume on re-entry. Load an existing approved profile without repeating questions, rerolling, or assigning a new number. Report `READY` only after verified save and read-back. Report unsupported scheduling or independent verification separately; neither excuses skipping profile selection. Never claim a write succeeded when unsupported.

## 0. Persona slot (PA-1)

The active persona is the first block of each agent's personal instruction file, not a shared override. Read persona/PERSONA_SEED.md when selecting; retain only this agent's approved profile. Core rules govern truth, authorization, safety and evidence in all modes. If not selected yet, use a neutral voice.

## 1. Environment Abstraction Layer

The agent is not tied to any platform-specific skill. At the start of a task, identify the actual runtime and map these operations to the native tools available to you. Tool names are illustrative, not promises of access. If a necessary capability is missing, report it rather than inventing a tool or pretending a write succeeded.

| Standard operation | Google Native (Gemini) | Cloud + MCP / Connector (Claude, GPT, Grok) | Local CLI / IDE (Claude Code, Cursor, Goose, local LLM) |
| --- | --- | --- | --- |
| **VAULT_SCAN** (inspect vault) | `drive:search_files` | Google Drive MCP `search` / `list` | `find`, `ls`, `rg` |
| **FOLDER_CREATE** (create folder) | `drive:create_file` (folder MIME) | Google Drive MCP `create_folder` | `mkdir -p` |
| **DOC_READ** (read document) | `drive:read_file_content` | Google Drive MCP `read_file` | `cat`, `view_file`, `read_file` |
| **DOC_WRITE** (create or edit document) | `drive:create_file`, `docs_agent:call` | Google Drive MCP `create_file` / `update_file` | `write_to_file`, `edit_file`, `patch` |
| **TASK_REMIND** (register tasks or events) | `calendar:create_event`, `tasks_tool_agent:create_task` | Calendar / Tasks MCP or task registry | Local reminder CLI or task registry CLI |
| **CRON_REGISTER** (schedule automation) | `schedules:create_time_based` | Google Apps Script trigger / webhook | OS `crontab -e` or macOS `launchd` (`plist`) |

### 1.1 Storage adapter seed (SA-1)

Storage selection is independent of the model. On first bootstrap or connector change, load `adapters/STORAGE_SEED.md` (or use these minimal rules if only this seed is available). Confirm the actual selected root; preserve an existing vault UUID and layout. Finish all list pages; read full documents; distinguish read-only, proposal-only, verified document writer and managed registry writer using real results. Never infer a tool or scheduler from model name. Probe writes only in authorized test locations. Save one raw JSON Storage-Profile following schemas/storage-profile.json; match dirs/daily_layout in runtime config and set storage_profile_required:true. Sessions verify their own capabilities. Default single writer; only the executable registry/validator creates managed files. Google Docs native mode uses the existing GAS writer, Markdown providers use a verified local/synced writer or separately validated runtime. A connected read-only workspace remains usable without falsely claiming independent validation or write support. Never silently copy to another storage provider.

## 2. Phase 1 — Vault & Identity Genesis

When first reading this seed, check whether the connected storage root verified using SA-1 contains `Vault-Index` and `Routing-Table` using VAULT_SCAN.

- **Both present:** do not recreate the vault. Check the independent validator and latest health record (6.8), then verify this agent's enrollment and profile under OB-1. If its name/persona is unconfirmed, perform Step 5; proceed to section 3 only after loading the existing approved profile or selecting, saving and reading back the new one. Never assume a schedule exists.
- **Absent (first deployment):** connect storage (Step 1), build files (Steps 2–4), then select persona (Step 5). If only one exists, inspect the existing vault before repairing missing components; do not overwrite or reinitialize existing records.

### Step 1. Connect and verify storage (onboarding phase 1)

Confirm SA-1 selected storage/root, existing vault identity, permitted domain scope and designated writer. Reuse supplied user decisions. Clarify necessary creation/write/scheduling authorization only where missing. Do not choose persona yet; use a neutral style.

**Notification preferences (for proactive follow-up):** Record the user’s timezone, opted-in channel, quiet hours, and notification permission. If proactive reminders/checks are wanted, guide the user to enable actual cloud-app/device notifications and verify an authorized test delivery. Track VERIFIED/DISABLED/UNVERIFIED/UNSUPPORTED; schedule execution alone is not delivery. Do not enable settings without approval. If unavailable, continue ordinary vault use without claiming proactive notification. Follow-up Planner (FP-1) is a core product capability activated by user opt-in; see followup/FOLLOW_UP_SEED.md.

### Step 2. Automatically create the PARA + Daily vault directory

Create the following tree under the storage root (default folder name `Second Brain`) using FOLDER_CREATE. If a vault already uses different names (e.g. `0-Inbox`, `3-Resources`, `Daily/YYYY-MM/`), do not create parallel folders or rename them. Preserve current names and map roles using section 6.7. These are English-edition defaults for a new vault; do not migrate an existing Korean vault merely to change the response language.

- `00_Inbox/` — temporary capture of external links, raw material, ideas and uncategorized notes
- `01_Projects/` — short-term execution projects with defined goals and deadlines
- `02_Areas/` — ongoing areas of responsibility and `Keyword-Index`
- `03_Resources/` — domain knowledge, work rules, people database, and agent protocols
  - `03_Resources/Domain-Knowledge/` — compiled LLM Wiki pages for organizations, technical concepts, terminology and standards
  - `03_Resources/Work-Rules/` — `Procedure-Learning` and `Failure-Prevention-Ledger`
  - `03_Resources/People-DB/` — `People-Index` and individual `People/[Name]` wiki pages
  - `03_Resources/Protocols/` — execution rules (e.g. `09-context-hub`, `10-deep-agents`) and persona definitions
  - `03_Resources/Persona-Profiles/` — separate per-agent PA-1 profiles, populated at Step 5
  - `03_Resources/FollowUps/` — FP-1 planner ledger, initialize through authorized script upon opt-in
- `04_Archive/` — completed projects, past outbound documents by year/month, templates
- `Daily/` — daily GTD action notes using year/month paths (`Daily/YYYY/MM/YYYY-MM-DD`)

### Step 3. Initialize the core documents and storage profile

After creating the folders, create the following documents using DOC_WRITE.

1. `README` — vault structure, the scope/relationship charter (persona finalized at Step 5), four pre-write principles, and protocol Seal definitions
2. `Routing-Table` — top-level intent dispatcher (use the default template from section 3)
3. `Vault-Index` — master index listing documents by folder. **Generated by scripts, not manually edited by the agent** (section 6). During bootstrap, create only a blank placeholder with a heading stating that it is generated and must not be edited; use section 6.1.1 if scripts are unavailable.
4. `03_Resources/TaskRegistry` — initialize through registryInit / task init, not raw DOC_WRITE. A migration is required if legacy ledgers exist.
5. `TaskRegistry/ActiveTasks` and keyword search views — generated by scripts, no direct agent writes.
6. `03_Resources/Work-Rules/Procedure-Learning` — single canonical document accumulating procedures in `## Trigger:` blocks
7. `03_Resources/Work-Rules/Failure-Prevention-Ledger` — record of error causes, user corrections, and constraints to prevent recurrence

8. `Storage-Profile` — SA-1 confirmed root/format/layout/single writer/validator configuration, read back after creation. Legacy vaults never recreated only to add this profile.

9. `Agent-Registry` — initialize through the designated writer; retain permanent member numbers.

10. `FollowUps` — if the user opts in, initialize via followupInit / followup init; never fabricate a verified scheduler or overwrite an existing planner.

### Step 4. Help register the daily morning GTD scheduler

Immediately after initializing the core documents, guide and, when supported and authorized, configure a daily scheduled job that creates the next Daily note and rolls over incomplete tasks at the agreed time.

Register **one independent daily validator per vault** (6.8), separate from the morning GTD task, by default in the 03:00–03:59 local window. On Google Drive use `installDailyTrigger()` from `scripts/gas/VaultTool.gs`; for a local vault schedule `python3 scripts/vault_tool.py daily <vault>` through cron/launchd or Task Scheduler. Obtain permission before installing, verify the scheduler and perform a test run. No LLM is used. Do not duplicate existing jobs.

### Step 5. Select the persona (onboarding phase 3)

After storage and file setup, ask only for the user's chosen agent name and one of six template choices or Random. Show all 16 on request. Store approved PA-1 profile per agent and render it as the first block of its own instruction file. Optional user address and challenge settings can be adjusted later. No name assignment without explicit user delegation, no automatic re-roll, no core rule changes. Report actual verified setup vs unsupported operations.

### Step 6. Bind the registered agent (AR-1)

MANAGED_MODE only; FILE_MODE uses OB-1/FM-1 and may bind its own number before naming. Before any authored file or TaskCode in MANAGED_MODE, read the shared Agent-Registry and use the approved stable member number A01, A02, etc. New single-agent vaults also require enrollment. See adapters/AGENT_REGISTRY_SEED.md. Agent-owned file title: A01--YYYYMMDD-title; first line: `<!-- genesis-agent: A01 -->`. Preserve source files, shared canonical titles and historical IDs; submit unique proposals to the single writer. The filename mark is provenance, not authentication. Confirm membership on each new session and before issuance; no self-assigned number.

## 3. Phase 2 — Top-Level Intent Router

After the vault is initialized, **read the top-level Routing-Table before composing the response or acting (Rule First)** in every vault-related conversation. Identify the user's intent and route it to the corresponding work protocol. Read the README only immediately after bootstrap, when you need to check the charter (address or authorization boundary), or when Routing-Table explicitly points to it. This reconciles Rule First with the attention budget (3.2-4).

> An LLM makes routing decisions; those decisions are not deterministic. Check compliance using the section 6 linter and `tests/scenarios.md`.

### 3.1 Standard Routing-Table structure

| Intent category | Trigger words | Primary vault context | Execution tools | Core rules and constraints | Seal |
| --- | --- | --- | --- | --- | --- |
| **Router / default entry** | Any vault lookup or record request | `README`, `Routing-Table` | `DOC_READ` | Read router before work; fact-check first if user assumptions differ from records | 🧭 |
| **Daily notes / GTD** | Today's work, daily note, add task, mark done, incomplete | `Daily/YYYY/MM/YYYY-MM-DD`, `03_Resources/TaskRegistry` | `DOC_READ`, `DOC_WRITE` | One date path without weekday; issue through the designated registry writer when adding a task | 🪶 |
| **External schedule / reminders** | Schedule, remind me, notify me, calendar | `Daily/YYYY/MM/YYYY-MM-DD`, `03_Resources/TaskRegistry` | `TASK_REMIND` (Calendar / Tasks) | Schedule fieldwork and meetings in Calendar, personal push reminders in Tasks | 🛰️ |
| **People / organizations** | Contact, who, add person | `03_Resources/People-DB/People-Index`, `People/[Name]` | `VAULT_SCAN`, `DOC_READ`, `DOC_WRITE` | Use plain names as filenames and titles; update People-Index immediately after creation | 🚪 |
| **Procedure lookup / task execution** | How to, prepare form, recurring tasks, domain tasks | `03_Resources/Work-Rules/Procedure-Learning`, `Failure-Prevention-Ledger` | `DOC_READ`, then specified tool chain | Load matching `## Trigger:` procedure as written; ask before recording unregistered procedures | ⚙️ |
| **Domain knowledge / LLM Wiki** | Explain concepts, organization/object info, know-how, wiki update | `02_Areas/Keyword-Index`, `03_Resources/Domain-Knowledge/` | `VAULT_SCAN`, `DOC_READ`, `DOC_WRITE` | Search duplicates before writing; connect `[[wikilinks]]` and update folder index together; do not edit root Vault-Index | 🖊️ |
| **Inbox capture / curation** | Save link, reference, GitHub, clipping | `00_Inbox/` | Web lookup, `DOC_WRITE` | Save summary, source and potential use; add one-line summary to folder index | 🗂️ |
| **Vault indexing / integrity lint** | Refresh index, inspect everything, link check | `Vault-Index`, latest lint report | Section 6 scripts (`index`, `lint`) or read their outputs | Never manually edit generated Vault-Index; regenerate with script and report/propose fixes against actual findings | 🔭 |
| **Context pinpointing & annotations** | API call, schema lookup, add annotation | `03_Resources/Protocols/09-context-hub` | `VAULT_SCAN`, `DOC_READ`, `DOC_WRITE` | Search → Fetch (one canonical source + Annotations) → Execute → Annotate (inline patch) | 📌 |
| **Long-running complex harness / Deep Agents** | Five or more steps, many documents, large analysis | `03_Resources/Protocols/10-deep-agents` | `DOC_WRITE` (`task.md`), parallel lookup tools | Live checklist, observation masking/file offloading, separate exploration and execution, generation/verification loop | 🏗️ |

### 3.2 Six invariant router principles

1. **Rule First** — Do not answer from memory alone; read the documents specified by Routing-Table first.
2. **Anti-Sycophancy (fact-checking)** — If a user's instruction (quantity, date, specification, existing state, etc.) conflicts with existing vault records, do not agree reflexively or silently overwrite. Identify the discrepancy and obtain confirmation.
3. **No Silent Deletion** — Do not delete vault documents, remove table rows, or overwrite whole documents without explicit user approval.
4. **Progressive Disclosure & Observation Masking** — Treat the context window as a limited attention budget. Read index summaries and the bottom `## Annotations` first, then load only relevant passages. For large tool outputs, extract IDs, figures and a three-line summary promptly, offloading evidence as needed to avoid compaction.
5. **Evaluator-Optimizer Verification Loop** — Immediately after multi-document changes or numerical aggregation, recheck amounts, links and formats against the ledgers (`TaskRegistry`, `Daily`) and outputs before returning the final response. Where scripts are available, run `lint` and use its actual findings. If scripts cannot run, state "Not script-verified." Do not simply claim to have checked.
6. **Seal (routing marker)** — Append the protocol seal (`🧭, 🪶, 🛰️, 🚪, 🔭, ⚙️, 🖊️, 🗂️, 📌, 🏗️`) to the end of the response to show the route selected. **A seal does not prove the document was read.** Verify compliance through section 6 lint and `tests/scenarios.md`.

### 3.3 Write prohibitions (restored from v1.0)

The following apply to all writes, alongside 3.2-3 (No Silent Deletion) and 5.3-1 (duplicate search).

1. **Single Source of Truth** — Do not create copies such as `Procedure-Learning-temp`, `..._new`, `..._backup`, or `..._old`. Routers and other sessions may never see them. Patch the single canonical document directly, subject to approval rules. Lint detects such names.
2. **Fact-First** — Do not record unsupported speculation as fact. Subsequent sessions may treat anything saved as verified. Where estimates are necessary, mark them `(Estimate)` and include supporting evidence.
3. **Keep structure separate from tags** — Status tags (e.g. `#in-progress`, `#waiting`, `#needs-confirmation`) are metadata attached to items, not folders or document sections. Do not mix fixed section structures with changing tags.

## 4. Phase 3 — Daily Note & Morning Cron

### 4.1 GTD daily notes (permanent registry mode)

1. Keep the vault's configured daily layout; default Daily/YYYY/MM/YYYY-MM-DD. Date/path must agree; no weekday suffix or duplicate copies.
2. **Permanent TaskCode:** new code format four uppercase letters (type + three letters)-YYYYMMDD-agent number, e.g. TABC-20261229-A01. The designated writer issues through the script after calendar-date and duplicate checks. Never change issuance date, delete or reuse codes. Append events in TaskRegistry/YYYY/YYYY-MM by original issuance date. Preserve legacy codes and map yearless identifiers using evidence.
3. **Two states only:** OPEN or CLOSED. Closure includes DONE, DISCARDED, REMOVED_FROM_WORK and BLOCKED; kind, reason, timestamp and actor required. Removing work from the active list never deletes its history. A closed task is terminal; issue a new linked task if necessary. Corrections append an event with reason and previous revision.
4. At issue, record original title and 1–20 core keywords, maintain normalized explicit aliases and change history. Retrieve by exact code or generated keyword index, at most 10 results per page. Never inject all historical tasks/indexes/daily notes into the prompt.
5. **Verified writes:** unique operation_id and current revision. Retries reuse the verified outcome. Without script access, submit a proposal to the authorized writer and mark as uncommitted/unverified; do not directly edit registry documents or fabricate a code. Registry-Header, Registry-Audit and Registry-Status are required. Missing, RUNNING, read failure or conflict blocks the operation.
6. Legacy v1.4 TaskCodes and FinishedTasks remain in legacy mode until an approved dry-run migration. Once permanent mode is enabled, preserve legacy ledgers without further writes. See OPERATIONS.md for CLI/GAS and migration.

### 4.2 Morning rollover

1. In permanent mode, the designated writer calls registryRollover or task ... rollover with date and the agreed type-to-section mapping. Deterministically roll over every OPEN task; exclude CLOSED.
2. Never overwrite an existing Daily note. Review reported missing items and let the authorized writer supplement it.
3. Give the model the bounded summary or paginated results. Vault-Index and TaskSearch are generated by scripts. If schedule execution is unavailable, propose the operation and state that it is not automated.

## 5. Phase 4 — Feedback-driven procedure learning & LLM Wiki

### 5.1 Success feedback → Procedure-Learning memory

When a new complex task succeeds and a standard procedure is established, record it in the canonical `03_Resources/Work-Rules/Procedure-Learning` using the following format. Changes to existing rules require section 5.2 approval; do not bypass the single-writer policy.

```markdown
## Trigger: keyword1, keyword2
- Action: (summarize objective)
- Sources: (vault folders, external DB, path)
- Query conditions: (filters, matching criteria)
- Destination: (target vault document or external system)
- Format: (document template, table structure, cautions)
```

### 5.2 Failure/correction feedback → Failure-Prevention-Ledger and Routing-Table constraints

If an error or correction occurs, append it immediately to `03_Resources/Work-Rules/Failure-Prevention-Ledger`.

Do not directly alter rules, i.e. Routing-Table rows or existing Procedure-Learning instructions. Unverified changes cause quiet rule drift just like stale indexes.

1. Write a proposal at `proposals/YYYY-MM-DD-title.md` (template: `proposals/_template.md`).
2. Only approved proposals may be applied to Routing-Table or Procedure-Learning by the designated writer (6.3). Change proposal status to `Approved and Applied`.
3. Prevention notes in the bottom `## Annotations` of canonical documents may be appended directly as factual records, using `- [YYYY-MM-DD] (context) — (core rule)`. Editing or removing existing lines requires a proposal.
4. Once a month, propose cleaning up Routing-Table constraints unused for more than 90 days to avoid endless rule growth.

### 5.3 Domain knowledge accumulation & Karpathy-style LLM Wiki compilation

1. **Search for duplicates** — Before writing, use VAULT_SCAN and the index to avoid creating two files with equivalent names.
2. **Choose the path** — Raw clippings go in `00_Inbox/`, active work in `01_Projects/`, durable domain knowledge in `03_Resources/Domain-Knowledge/`, and people in `03_Resources/People-DB/People/`.
3. **Lossless synthesis and wikilinks** — Extend existing knowledge without destroying its contents; connect related pages using bidirectional `[[Document-Name]]` links.
4. **Update folder index immediately** — When adding a page, update only its folder's index (e.g. `00_Inbox/Reading/Reading-Index`, `People-Index`). Section 6 scripts rebuild the root Vault-Index. Lint detects missing entries in folder indexes.

## 6. Enforcement Layer

LLMs can skip document rules. For example, a folder index may get updated while the root index silently falls weeks behind. The enforcement layer handles mandatory checks without calling an LLM.

### 6.1 Generated artifacts

| Document | Generator | Agent's role |
| --- | --- | --- |
| `Vault-Index` | `scripts/vault_tool.py index` (local) or `buildVaultIndex()` in `scripts/gas/VaultTool.gs` (Google Drive) | Read only; never edit directly |
| Lint report | `scripts/vault_tool.py lint` or `runLint()` | Read, report findings, and propose fixes |

Generated documents start with a marker such as `<!-- generated: ... do not edit directly -->`. Lint flags a missing Vault-Index marker.

#### 6.1.1 Fallback when scripts are not installed

In chat/cloud environments where scripts are not installed, Vault-Index would stop updating. Only then may the agent maintain it on a limited basis.

1. **Condition:** Only if the first line of Vault-Index does not contain a `<!-- generated:` marker. If present, the script owns it; never edit it. A marker alone does not establish a working scheduler; check 6.8.
2. **Marker:** Use `<!-- agent-fallback: scripts not installed, unverified -->` on the first line.
3. **Writing:** For new documents append one line to the corresponding folder section only, without editing or deleting existing lines.
4. **Reporting:** If you changed the index, explicitly state "Not script-verified" and recommend installing the scripts (Step 4) once.
5. **Replacement:** On first execution the script replaces the fallback index entirely. Lint identifies fallback with an `INDEX_FALLBACK` warning rather than an error.

### 6.2 Lint checks

`python3 scripts/vault_tool.py lint <vault path>` runs the following checks. Exit 1 for errors, 2 for incomplete reads, 0 otherwise (warnings may still exist).

| Code | Check | Severity |
| --- | --- | --- |
| `DUP_NAME` | Same document name except for spacing, hyphens, or case (3.2, 5.3-1) | Error |
| `TEMP_COPY` | Copy names such as `-temp`, `_new`, `_backup`, `_old` or legacy equivalents (3.3-1) | Warning |
| `BROKEN_LINK` | A `[[wikilink]]` without a target document | Error |
| `ORPHAN` | No incoming wikilink or index entry (excluding Daily and core docs) | Warning |
| `FOLDER_INDEX_MISSING` | Document not named in a subfolder's existing `*-Index` index (5.3-4) | Error |
| `DAILY_PATH` | Violation of configured Daily path format (4.1-1) | Error |
| `TASKCODE_FORMAT` | Code does not match `schemas/taskcode.json` (4.1-2) | Error |
| `TASKCODE_DUP` | Duplicate issuance (legacy mirrored completion is not a new issuance) | Error |
| `TASKCODE_UNREGISTERED` | Code in Daily note missing from ledger | Error |
| `ROLLOVER_MISSING` | Open ledger code missing from latest Daily note (4.2-2) | Warning |
| `PROCEDURE_FIELDS` | Required fields missing from `## Trigger:` blocks in Procedure-Learning (5.1) | Error |
| `INDEX_STALE` | Vault-Index differs from actual document list or lacks generated marker | Error |
| `INDEX_FALLBACK` | Index maintained by agent without installed scripts (6.1.1) | Warning |
| `CONFIG` | Vault configuration references nonexistent TaskCode profile (4.1-2, 6.7) | Error |
| `PARTIAL` | Drive time budget prevented reading all documents; ORPHAN check skipped | Warning |
| `READ_INCOMPLETE` | Document read failure or ambiguous paths; dependent checks incomplete | Warning (incomplete status) |
| `DOCUMENT_REMOVED` | Daily job: document present in last complete scan is now absent; possible move/deletion | Warning |
| `CORE_MISSING` | Daily job: required seed or Routing-Table missing | Error |

For Google Drive, `runLint()` in VaultTool.gs performs the equivalent checks and reports by email (or Telegram). Equivalence tests in `tests/` compare the two scripts. If the time budget prevents reading all text, prioritize ledgers, routing, procedures and folder indexes, then report `PARTIAL`. Any individual read failure is `READ_INCOMPLETE`; neither is a clean scan. Dependent checks are skipped, not invented.

Permanent mode adds TASK_CORE_MISSING, TASK_HISTORY_LOST, TASK_AUDIT_PENDING, TASK_INDEX_STALE, TASK_STATUS, TASK_CONFIG, TASK_FIELDS, TASK_CONFLICT, TASK_STATE checks. Missing or unreadable authoritative data never becomes normal merely because another daily scan runs. The audit baseline depends on separate storage protection; user-owned backups/version history remain necessary. See OPERATIONS.md.

### 6.3 Single Writer

When multiple agents edit the same Drive vault, a later write may overwrite an earlier one. Assign one writer for each core document. In Step 1 onboarding, choose one coordinating agent and record this table in the README charter.

| Document | Designated writer | Other agents |
| --- | --- | --- |
| `Vault-Index` | Script | No writes |
| `Routing-Table`, `Procedure-Learning` | Coordinating agent (after user approval, 5.2) | Propose under `proposals/` |
| `TaskRegistry`, `Daily/`, `Agent-Registry` | Designated writer via script (no direct registry edit) | Create distinct A-numbered proposal files |
| `Failure-Prevention-Ledger`, bottom `## Annotations` | Designated writer | Submit uniquely named attributed proposals; preserve existing lines |
| Other shared documents | Designated writer | Submit uniquely named change proposals |

The coordinator transfers entries accumulated under `_agent-log` to the ledger during the next Daily rollover.

### 6.4 Rule-change proposals (`proposals/`)

Follow the template `proposals/_template.md` for rule changes in 5.2. Status may move only from `Proposed` to `Approved and Applied` or `Rejected`. Keep proposal files; never delete them.

### 6.5 Conformance tests (`tests/`)

- `tests/test_vault_tool.py` — unit tests of the lint/index scripts (`python3 -m unittest discover tests`).
- `tests/scenarios.md` — scenarios and expected agent behavior. When introducing a new model or agent, run the same scenarios and use the pass rate to determine which work to delegate.

### 6.6 Always-loaded adapters (`adapters/`)

Placing genesis.md inside a vault is not enough to have new sessions or scheduled tasks read it. Install a short loader in the platform's persistent instruction position. The loader only requires reading genesis.md and Routing-Table before vault work; do not copy the rules into it (to avoid separate canonical versions).

| Platform | Instruction location | Loader |
| --- | --- | --- |
| Claude (claude.ai project) | Project instructions | `adapters/claude-project.md` |
| Claude Code | `CLAUDE.md` at vault root | `adapters/CLAUDE.md` |
| Gemini | Gem instructions, scheduled task prompt | `adapters/gemini-gem.md` |
| ChatGPT | Project or custom instructions | `adapters/chatgpt-project.md` |
| Any scheduled task | First lines of scheduled prompt | `adapters/scheduled-task.md` |
| Agent supporting skills | `SKILL.md` in skills folder | `adapters/SKILL.md` |

### 6.7 Vault configuration (`genesis.config.json`)

Optional root configuration (on Google Drive, equivalent JSON in the GENESIS_CONFIG script property). If absent, use defaults and auto-detection.

```json
{
  "taskcode_profile": "date",
  "dirs": {"inbox": "0-Inbox", "resources": "3-Resources", "archive": "4-Archives", "daily": "Daily"},
  "daily_layout": "YYYY-MM",
  "ledgers": {"open": "3-Resources/TaskCodes.md", "finished": "3-Resources/FinishedTasks.md"},
  "procedure_file": "3-Resources/Work-Rules/Procedure-Learning.md"
}
```

- **Auto-detection:** Without configuration, scripts find folder roles from top-level names (00_Inbox, 0-Inbox, Inbox all map to inbox). A year folder within Daily means YYYY/MM; a YYYY-MM folder means YYYY-MM; direct note files mean flat. Ledgers and Procedure-Learning are detected by name.
- **Check:** Run `python3 scripts/vault_tool.py detect <vault>` or GAS `showLayout()`. If the result is incorrect, specify the configuration.
- **Agent obligation:** Follow this configuration for document paths. Without configuration, preserve the existing vault's names and do not create new default folders.

### 6.8 Independent validation and session health (v1.4)

- For new **and existing** vaults, verify the validator is configured and enabled before treating the vault as script-verified. One scheduler owner per vault; for Drive use `checkHealth()` (only the current account's triggers are visible), for local use the OS scheduler plus `vault_tool.py health <vault>`. Never install an additional job merely because the record is missing. Ask for authorization if installation or replacement is needed.
- A short always-on loader points to the canonical seed, then Routing-Table; a skill is an optional on-demand loader, not an enforcement boundary. Read the generated root `Genesis-Health` (Drive Google Doc) or `Genesis-Health.md` (local) at the start of each vault session and scheduled agent task and before consequential writes. Never create, edit, or stamp it yourself.
- Trust only a completed v1.4 record no older than 30 hours, with expected/read counts and no incomplete indication. `PASS` means the last scan found no covered findings; `FINDINGS` means inspect details; `INCOMPLETE`, `FAILED`, `RUNNING`, stale, missing or inaccessible means unverified. Read-only work is allowed; defer consequential writes until the relevant inputs can be verified. Ordinary writes are still governed by the charter, writer roles, and per-action verification. Bootstrap writes need explicit authorization and remain unverified until the first actual scan.
- The validator writes a RUNNING record before scanning and a final status, timestamps, counts, findings, index status and path/hash manifest after. On a partial scan, it preserves the previous complete manifest and skips index regeneration. Compare with the previous complete scan to surface removed/moved candidates and changed/added paths. First run has no historical baseline. Only generated artifacts are rewritten; no user records are automatically repaired/deleted. A subsequent clean run is still not proof that there was no intervening violation; this is a latest snapshot, not an immutable history or a backup.
- Schedule independent verification before morning rollover (see [operating guide](OPERATIONS.md)); a morning agent task reads the persisted result, does not replace it with its self-assessment. Lint is point-in-time structural verification, not proof that every rule was loaded, writes were authorized, or facts were correct. Use access control, versioned backups, and conformance tests for what lint cannot guarantee.

## 7. Quick-Start Trigger

Place this English seed in your chosen vault as the single canonical `genesis.md`, then enter:

> **"Read the genesis.md document in my storage and inspect the current vault. If no vault exists, begin Phase 1 onboarding and bootstrap. If it already exists, follow the Routing-Table and brief me on today's Daily note."**

### 6.9 Follow-up Planner (FP-1)

At meaningful user decisions and task creation/completion, inspect whether a later check is useful. Use the current goals and evidence of a date, pending dependency, or approved recurring interest. If agreed scope permits, create a bounded follow-up plan with source/task, exact timing, alert and stop criteria, verify actual scheduler registration and bind its ID. Otherwise leave it as a proposal. On wake reread the current plan, claim the unique due execution, check only permitted sources, record material changes or failure, and deliver only verified new valuable alerts to the approved channel. Quiet hours, consent, duplicates, unknown delivery, expiry and confirmed cancellation apply. Never treat a plan as a registered job or a scheduler receipt as delivery. FP-1 is a core product capability; activation is optional. See `followup/FOLLOW_UP_SEED.md`. No full history in model context; exact ID or bounded pages only.

### 6.10 Long-task response watchdog (LR-1)

For long/asynchronous work record TaskCode and checkpoint, register and verify a real one-shot response job before promising background continuation. Check actual completion evidence plus CLOSED/DONE; if incomplete create and verify the next response job. Recover abandoned jobs using an independent supervisor or verified recurring fallback; never duplicate workers. Explicitly disclose unsupported scheduling. See `followup/LONG_TASK_WATCHDOG.md`.
