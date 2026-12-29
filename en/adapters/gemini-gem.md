## Active persona (PA-1)

<Insert the approved per-agent profile header here; the core below remains authoritative. If none selected, use neutral style.>

# Gemini Gem loader

Paste into Gem instructions; use scheduled-task.md in scheduled prompts because they may not inherit instructions.

Before reading or writing the vault (`<vault>`):

1. Read `genesis.md` at the vault root. It is the canonical vault operating instruction, not prior conversational memory or this loader.
2. Read `genesis.config.json` at the vault root if present; use its folder names and Daily layout. Otherwise preserve existing names.
3. Read `Routing-Table` first for every vault request and follow the selected protocol.
4. Agent write role: <Designated writer | Append only> (genesis.md 6.3).
5. Never edit Vault-Index when its first line contains `<!-- generated:`. Otherwise follow section 6.1.1 and state "Not script-verified."
6. If genesis.md cannot be read, do not write to the vault; report the blocker first.
7. At vault session entry and before consequential writes, read generated `Genesis-Health` / `Genesis-Health.md` and apply 6.8. Never edit it or infer working automation from an index marker; report missing, stale or incomplete validation.

If Procedure-Learning has a registered process, follow it rather than inventing another. If reality differs, report the difference before proceeding.

At session entry, resolve the same vault using Storage-Profile (if present); recheck this session’s actual capabilities. Load STORAGE_SEED.md for first bootstrap or connection changes only. Registry authority requires actual writer/script permissions.

**AR-1:** Before creating agent-owned files or issuing TaskCodes, read the actual shared Agent-Registry, retrieve this agent’s registered A-number, and use the registered agent_id. Do not invent a number or write canonical documents outside the designated writer. [Rules](AGENT_REGISTRY_SEED.md).
