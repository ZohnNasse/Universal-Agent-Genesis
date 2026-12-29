# 🌱 Universal Agent Genesis — English edition (v1.4)

> **2026-12-30 FM-1 design update:** [File-first standalone cloud-agent seed](adapters/FILE_MODE_SEED.md). Authorized existing vaults also allow automatic self-enrollment in FM-1: union legacy and file rosters, preserve identifiers, do not migrate managed records. Published preview assets remain unchanged pending implementation and live validation.

> **Development preview (post-v1.4):** [Full installation ZIP](https://github.com/ZohnNasse/Universal-Agent-Genesis/releases/download/preview-2026.12.29/Genesis-install-38db999.zip) · [Release notes](https://github.com/ZohnNasse/Universal-Agent-Genesis/releases/tag/preview-2026.12.29). Source snapshot `38db999` passed 54/54 regression tests per edition. Live cloud compatibility is pending; the original v1.4 release tag is unchanged.


Genesis is a single Markdown seed for giving compatible agents a persistent, user-owned knowledge workspace across cloud conversational environments and local coding agents. It is not a hosted memory service or a new LLM. The agent needs permission to read and write the chosen storage.

## What it provides

- Platform-independent bootstrap: connect storage, configure the vault and verification tools, then select a named persona.
- Rule-first routing, evidence checks, anti-sycophancy and explicit approval boundaries.
- GTD daily notes and TaskCode ledger synchronization.
- Feedback-driven procedure learning, failure prevention, and a linked LLM Wiki.
- Context Hub and Deep Agents: selective loading, annotations, checklists and verification.
- Deterministic script-based index/lint checks, and human-approved rule changes.
- Optional communication style presets after storage and file configuration. These change presentation, never the agent's verification or authority.

## Quick start

1. For a **new English vault**, copy only this edition's `genesis.md` to the chosen root as `genesis.md`. Connect Google Drive or another supported read/write file service in cloud chat; or open the local vault in a coding agent. Never load both Korean and English seeds as separate operating authorities.
2. Ask: "Read genesis.md in my storage and inspect the vault. If absent, begin Phase 1 onboarding and bootstrap. If present, follow Routing-Table and brief me on today's Daily note."
3. Use the matching loader in [adapters/](adapters/README.md) for persistent sessions and schedule prompts. Merely placing the seed in storage does not guarantee that new sessions read it.
4. For a local English vault, copy this edition's `scripts/` and `schemas/` to a tool location outside the vault (or run in place from this edition). Then run:

   ```sh
   python3 scripts/vault_tool.py detect "/path/to/vault"
   python3 scripts/vault_tool.py daily "/path/to/vault"
   python3 scripts/vault_tool.py health "/path/to/vault"
   ```

   For Drive, place this edition's `scripts/gas/VaultTool.gs` in Apps Script, set SECOND_BRAIN_FOLDER_ID and optional GENESIS_CONFIG, then installDailyTrigger(), manually run dailyJob(), and checkHealth(). See the [operations guide](OPERATIONS.md). Local/Drive tools do not call an LLM. In chat without scripts, use the explicitly unverified fallback (6.1.1).
5. Preserve existing vault layout; use genesis.config.json to map folder roles. This edition uses English procedure file and field names and corresponding English enforcement scripts. For an existing Korean vault retain the Korean seed and original scripts, and configure English response style instead. This avoids implicit data migration. Do not mix the English and Korean schema/script sets.
6. Run [conformance scenarios](tests/scenarios.md) on a disposable copy before broadening autonomy. Different agents have different tool access; no universal runtime compatibility or compliance guarantee is implied.

## Architecture

User prompt / scheduled trigger → canonical genesis.md → bootstrap or Routing-Table → GTD / procedure learning / Wiki / Context Hub.
A separate scheduled script handles deterministic indexing, lint, and the generated Genesis-Health snapshot. Changes to canonical rules go through proposals and human approval.

## Files

- [genesis.md](genesis.md): English seed (source Korean v1.4 at repository root)
- [adapters/](adapters/README.md): platform loaders
- `schemas/`: matching procedure/TaskCode schema
- `scripts/`: matching Python and Google Apps Script enforcement
- [proposals/](proposals/README.md): proposal workflow
- [examples/](examples/mro-domain.md): optional domain configuration
- [tests/scenarios.md](tests/scenarios.md): agent acceptance tests

The English enforcement scripts share the v1.4 health and validation behavior while retaining English structural labels. User-facing diagnostic messages are localized; some source comments and compatibility aliases remain in Korean. The Korean canonical edition is maintained in parallel; existing stored records and their schema are untouched. Repository README declares MIT licensing; this edition is a translation and adaptation, not a replacement for the Korean source.

Storage adapter seed: [SA-1](adapters/STORAGE_SEED.md). Provider templates do not imply live connector verification.

Persona templates: [PA-1](persona/PERSONA_SEED.md). Three-step onboarding: storage → files → persona; name chosen by user; six quick templates, sixteen total.

Core proactive follow-up: [FP-1](followup/FOLLOW_UP_SEED.md), opt-in activation, native scheduler and delivery capability verification required.

### AR-1 multi-agent identity

Every new vault has an agent registry, including single-agent installations. New TaskCodes use a permanent member suffix, e.g. TABC-20261229-A01. See [setup](adapters/AGENT_REGISTRY_SEED.md).

Long-task response watchdog: [LR-1](followup/LONG_TASK_WATCHDOG.md). Native scheduling, execution and delivery need live verification.
