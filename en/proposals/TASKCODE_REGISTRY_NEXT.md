# Genesis next core specification — permanent TaskCode registry

Decision date: 2026-12-29. Status: agreed design, implementation and verification pending. The released v1.4 tag and existing vaults remain unchanged. Genesis targets cloud LLM sessions connected to an external memory workspace; local CLI tools are supplementary.

## 1. Normative rules for the next seed

- Issue a unique immutable TaskCode when a task is created. Use the AR-1 format four letters-YYYYMMDD-agent number (e.g. `TABC-20261229-A01`), validate calendar dates, never change issuance date, delete or reuse codes. Retry requests idempotently.
- Exactly two states: OPEN (unfinished) and CLOSED (no longer actionable). Waiting/in-progress are metadata, not additional states. Closing requires kind, specific reason, timestamp and actor. DONE, DISCARDED, REMOVED_FROM_WORK and BLOCKED are closure reasons, not states. A request to delete a task closes it; it never deletes its registry identity. Existing authorization rules still govern actual document deletion.
- One logical permanent TaskRegistry is authoritative. No moving/deleting rows between open and finished ledgers. Record the task title, context, owner and keywords at issuance. Preserve original keywords and the history/reason of changes.
- Read only relevant ranges. Generated views and indexes are not sources of truth. Never inject all historical tasks or the entire keyword index into the model context.

## 2. Implementation design

```
03_Resources/
  TaskRegistry/2026/2026-12.md     # append-only events, partitioned by issuance month
  ActiveTasks.md                     # generated OPEN view
  Search/<shard>.md             # generated keyword-to-code index, paginated
  Search/Search-Manifest.md            # schema/version/revision/completeness
  FinishedTasks.md                   # generated CLOSED view, on-demand
```

The storage adapter may represent the same logical schema using Google Docs, Markdown or JSONL. Verify access capabilities; do not silently switch formats. Derive the partition from the code's original issuance date, even when closing in a later month. Append events for issuance, corrections, keyword changes and closure. Fold the valid event history to derive state. Fields: code, event_id, event_type, state, title, context, owner, keywords_original, keywords_normalized, occurred_at, actor, close_kind, close_reason, previous_revision, operation_id. Validate required/prohibited fields by event. Resolve reopening policy before implementation (new linked code or authorized correction event). For legacy yearless month-codes, preserve identifiers and use evidence-based historical mappings; never invent dates or reissue existing codes.

## 3. Retrieval and context budget

Use explicit keyword normalization and aliases, retaining originals and avoiding unsupported equivalence. Example: ERP, month-end reconciliation, purchase reconciliation, quantity discrepancy. Search only the relevant index shards, default top 10 with configured limits, filters and pagination. Read the authoritative record by exact TaskCode. Distinguish stale/partial/unavailable search from a verified empty result. Keyword matching is not semantic search.

The open-task view can also grow: calculate full rollover deterministically in scripts and return summaries/pages to LLMs. Rebuild indexes from the registry; use partition revisions/hashes for incremental work. Measure retrieval output size, not just storage size. No requirement to load history into agent context.

## 4. Integrity and multi-agent writes

Only permit concurrent writes if the adapter provides verified atomic locking or conditional writes. Otherwise use a single authoritative writer plus separate proposals/logs for other agents. Check authorization, revision and idempotency key before writes. Reject stale/conflicting changes.

Validate unique required ledgers, complete reads, code/date format, duplicate issuance across partitions, event integrity, closed reason, generated view consistency, missing previously issued codes/events and stale indexes. Retain a cumulative prior-event baseline or independent audit/backup anchor, not only the latest scan. Missing/altered history remains non-PASS until resolved; incomplete reads cannot advance the baseline. A baseline stored solely in a writable vault is not tamper-proof; use provider permissions, version history and independent backups. No automatic recreation/correction of authoritative records. Existing history before the initial audit cannot be proven.

Migration: backup legacy TaskCodes and FinishedTasks, dry-run compare all codes, report duplicates/conflicts/unknown closure reasons, generate the new registry only after approval, verify one-to-one coverage, rebuild derived views, switch seed only after validation. Retain original ledgers and do not invent missing history.

## 5. Acceptance scenarios (not yet executed)

TC-01 invalid date/duplicate; TC-02 idempotent retry/concurrent request; TC-03 all closure reasons but two states; TC-04 close across month boundary; TC-05 persistent missing code/event on consecutive days; TC-06 missing, ambiguous or unreadable ledger never green; TC-07 stale/corrupt derived views; TC-08 bilingual keyword normalization and provenance; TC-09 100,000 synthetic tasks over ten years with bounded/paginated results and measured index correctness/performance; TC-10 migration conflict/dry-run with no legacy writes; TC-11 stale revision/unauthorized mutation; TC-12 actual supported cloud agents sharing a test vault across sessions, including correction and logged write verification. TC-01–11 are synthetic/regression scenarios, TC-12 requires live validation.

## 6. Product launch backlog

- P0: implement the spec across seed, schemas, Python/GAS validators/retrieval and migration; verify bilingual parity and TC-01–11 before freezing core.
- P1: Google Drive adapter first (authorization, bootstrap, reading/writing/search, scheduled lint, recovery). Then OneDrive; Dropbox/Box/iCloud only after verifying capabilities. Do not assume identical access across cloud models. Local path remains supplementary.
- P1: independent persona configuration, with diverse optional presets and custom styles (tone, relationship, humor, explanation, disagreement), never overriding factual accuracy, security, authorization or accountability.
- P2: nondeveloper onboarding, selected workspace, permissions, bootstrap/migration, loader, persona, scheduler enrollment and test. Document unsupported modes and requirements; package SKILL.md, scripts, references and templates; uninstall preserves user memory.
- P2: run TC-12 with at least two actually supported cloud agents on a test vault; repeated use, drift, collisions, recovery and restart; document capability matrix. At least one independent nondeveloper installs and reproduces core workflows without author assistance.
- P3: separate product version from existing seed/protocol v1.4; declare product 1.0 only after passing release gates. Free Agensi listing only on separate approval, original remains open source; installs alone do not establish paid demand.

This document does not change the released seed, scripts, or any operational vault.

## Implementation update (2026-12-29)

Core development preview implemented in scripts/task_registry.js (shared by GAS), local CLI and both vault tools. ActiveTasks and Search are subpaths of TaskRegistry. Tests and live checklist in tests/ and LIVE_TEST_TASK_REGISTRY.md. Released tag unchanged. Legacy mirrored completed rows are consolidated only when matching. Actual cloud usage remains unverified.

## 1.0 launch gate update

FP-1 is required product functionality (user opt-in activation), not a postponed extra. Validate live one-off/recurring native scheduler registration, LLM task detection, notification delivery and cancellation in supported environments before product 1.0.
