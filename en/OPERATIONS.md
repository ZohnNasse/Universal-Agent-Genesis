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
