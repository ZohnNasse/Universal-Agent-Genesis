# Genesis Storage Adapter Seed · SA-1
## Purpose

This seed bootstraps the storage layer of Genesis. **Select the provider and capabilities of the actual connected tools, not the model's name.** No dedicated SDK is assumed. Use the connected storage to build the same logical folder/document structure while respecting the current agent's permissions. TaskRegistry and integrity checks are separate executable layers. This seed does not grant permission or execution capability.

## 1. Resolve one vault

- Inspect only the user-selected storage account/root. If accounts or root candidates are ambiguous, ask for the exact location; never scan unrelated drives.
- Finish all child-list pages and look for genesis, Routing-Table, Vault-Index, Storage-Profile, legacy TaskCodes/FinishedTasks and TaskRegistry. A failed/truncated listing, ambiguous name or online-only file is not an empty folder. Stop if it cannot be verified.
- Preserve an existing vault UUID, root identifier, document format, folder and date layout. Only create a new root when the user approves the selected location; obtain a real UUID from a tool/operator. Do not initialize a second vault simply because a connector changes.
- Never start cross-provider copying or bidirectional synchronization automatically. Migration requires separate approval, backups, exact document/TaskCode coverage checks and a read-only legacy vault after transition.

## 2. Capability discovery and evidence

| Operation | Required evidence |
|---|---|
| LIST | Complete child pages/cursors, duplicate/permission status |
| READ | Complete document body by exact path/ID, not search snippets |
| CREATE_FOLDER | Create one approved test folder, re-list same parent and detect duplicates |
| CREATE_DOC | Create a small UTF-8 multilingual fixture with correct type/path |
| UPDATE_DOC | Update same ID, re-read actual content and verify unchanged rows |
| LOOKUP | Resolve exact ID/path, detect ambiguous names |
| COMPARE_REVISION | Test stale-write rejection via verified revision, hash or lock |
| RUN_REGISTRY | Execute the designated writer's registry command and verify returned state |
| RUN_LINT | Execute independent validator for the exact vault and check scope/result/time |
| SCHEDULE | Verify owner, vault, timezone, no duplicate, actual trial execution |

Use actual exposed tool descriptions/results; never invent a tool or claim a write succeeded from a plan. Test writes only in an approved test vault or approved 00_Inbox/_agent-log/<agent>/Genesis-Probe-<requestID>. Preserve and report probe artifacts unless removal is authorized. Do not retry failed creation with alternate names. Never store credentials, tokens, keys or session cookies.

Per-session capability modes:
- BLOCKED: root or full reads unverified.
- READ_ONLY: LIST, READ and LOOKUP verified; no write.
- PROPOSAL_ONLY: verified reads plus authorized append/create in a designated proposal/log location.
- DOC_WRITER: verified read, folder/document creation, update/read-back and explicit document scope. No direct TaskRegistry writes.
- MANAGED_WRITER: designated single writer's execution authority, registry, validator and scheduled execution verified; fresh health and core constraints required.

Another agent's successful probe does not prove this session's access. Recheck after changed connection/permission or conflicts; do not create probe files on every read. Single writer is the default for every provider: a conditional update on one file does not guarantee a multi-file transaction.

## 3. Common logical structure

```
Second Brain/
  genesis.md
  Storage-Profile.md
  README.md
  Routing-Table.md
  Vault-Index.md      # generated
  Genesis-Health.md   # generated
  genesis.config.json # executable config; Drive uses GENESIS_CONFIG
  00_Inbox/_agent-log/<agent>/
  01_Projects/
  02_Areas/
  03_Resources/
    FollowUps/  # FP-1 core, initialize through authorized script after opt-in
    Persona-Profiles/  # PA-1 profiles selected after setup
    TaskRegistry/     # only registryInit/task init
    Domain-Knowledge/
    Work-Rules/
      Procedure-Learning.md
      Failure-Prevention-Ledger.md
    People-DB/
    Protocols/
  04_Archive/
  Daily/YYYY/MM/YYYY-MM-DD.md
  proposals/
```

Respect the selected language edition's paths, and never translate/rename existing vault filenames. Use canonical NFC relative paths and UTF-8. Do not duplicate name/name.md or create both Google Docs and raw Markdown for one logical record. Detect case/normalization conflicts and stop. Required root documents are genesis, Routing-Table, README and Storage-Profile; permanent registry requires generated header/audit/status. Scripts generate index/health and registry; no invented imitation when unavailable. Reuse verified items, create only missing items within authorization, and handle partial bootstrap as recovery rather than rebuilding.

## 4. Provider profiles (not guarantees of connector support)

| provider | storage representation | identity | boundaries/validator |
|---|---|---|---|
| google_drive | extensionless native Docs for current GAS writer, or separate markdown_text mode | folder/file ID and namespace | Complete listing, read full body, do not mix raw and native copies. Current VaultTool.gs provides native Docs writer. |
| onedrive | UTF-8 .md/JSON | drive ID + item ID/path | Graph pages and revision only if exposed. Distinct SharePoint library root. Use verified local sync Node/Python writer or provider-specific runtime after testing. |
| dropbox | UTF-8 .md/JSON | namespace, file/folder ID, path_display/path_lower and rev | Complete has_more/cursor; detect normalized collisions, verify version, distinguish online-only files. Verified local single writer or separate tested runtime. |
| box | UTF-8 .md/JSON | folder/file ID and version/etag | Complete listing and check version capability for updates, unique identity. Separate tested writer or local sync. |
| icloud_drive | UTF-8 .md/JSON | selected iCloud Drive folder/fully hydrated sync path | Do not assume direct cloud chat API. Verify local hydration/sync and actual validation host. Web-only operations stay within their tested capabilities. |
| local | UTF-8 .md/JSON | user-approved canonical local path and vault UUID | Verify read/write and Node/Python, no symlink/escape or sync conflicts; scheduler must be on an available host. |
| other | UTF-8 .md/JSON default | verifiable root/document identity | Map the same logical interface. Report unverified until tested. |

Official provider references: [Drive files](https://developers.google.com/workspace/drive/api/guides/about-files), [listing](https://developers.google.com/workspace/drive/api/reference/rest/v3/files/list), [shared drives](https://developers.google.com/workspace/drive/api/guides/enable-shareddrives); [Graph folder listing](https://learn.microsoft.com/en-us/graph/api/driveitem-list-children?view=graph-rest-1.0), [upload session](https://learn.microsoft.com/en-us/graph/api/driveitem-createuploadsession?view=graph-rest-1.0); [Dropbox](https://docs.dropboxapi.com/dropbox-api/docs/file-access); [Box](https://developer.box.com/guides/api-calls/ensure-consistency); [iCloud Drive](https://support.apple.com/en-us/118443).

## 5. Persist the selected storage contract

Storage-Profile.md contains raw JSON matching schemas/storage-profile.json. Record actual root_ref, vault_id, provider/content representation, directory mapping/date layout, single writer and validator configuration. Unknown required values must be resolved rather than invented. Example: examples/storage-profile.example.json. Re-read it in the selected root after creation. Set storage_profile_required:true and matching dirs/daily_layout in genesis.config.json or Drive GENESIS_CONFIG. Per-session capabilities/evidence belong in the session report or approved scoped agent log, not as a shared profile overwrite. Writer names are not authentication.

Report provider/root/vault_id (only necessary detail), effective mode, created/reused counts, failures/holds, registry/lint/scheduler evidence and next action. If independent execution is unavailable, provide memory access/proposals without claiming verified registry automation. Cloud-only OneDrive/Dropbox/Box/iCloud executable writers are not supplied by this seed; synced-local routes need real verification. Consent is required for root creation, writer delegation, schedule and migration. Existing vaults with no profile are legacy, not automatically reinitialized.

### Self-contained profile template

Replace placeholders with actual verified values before saving. validator.kind is google_apps_script or local_node_python only when an actual runner is configured; otherwise unconfigured. binding is a non-secret reference to the authorized project/host, timezone the actual schedule timezone. A structurally valid profile is not capability proof.

```json
{
  "schema": "SA-1",
  "vault_id": "<actual UUID>",
  "provider": "google_drive",
  "root_ref": "<verified root ID or path>",
  "representation": "google_docs",
  "dirs": {
    "inbox": "00_Inbox", "projects": "01_Projects", "areas": "02_Areas",
    "resources": "03_Resources", "archive": "04_Archive", "daily": "Daily"
  },
  "daily_layout": "YYYY/MM",
  "writer": {"policy": "single_writer", "id": "<authorized writer>"},
  "validator": {"kind": "unconfigured", "binding": null, "timezone": null}
}
```

Session evidence example: root verified / complete LIST / full READ / CREATE_DOC read-back by same ID / RUN_REGISTRY unsupported / SCHEDULE unverified / DOC_WRITER within approved folder only. Never directly edit the task registry.

## AR-1

Before agent-authored files or TaskCode issuance register the agent in the shared root Agent-Registry. See [AR-1](AGENT_REGISTRY_SEED.md). Do not use a persona name as a writer credential.
