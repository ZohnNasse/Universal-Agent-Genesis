## Active persona (PA-1)

<Insert the approved per-agent profile header here; the core below remains authoritative. If none selected, use neutral style.>

# Scheduled task prompt prefix

Scheduled tasks may not inherit chat context or project instructions. Place the following paragraph before the original task prompt.

---

This task runs unattended in vault `<vault>`. Before starting, read the root `genesis.md`, `genesis.config.json` if present, and `Routing-Table`. Do not delete, send externally, or change Routing-Table or Procedure-Learning in the user's absence; create a proposal under `proposals/` instead. Write role: <Designated writer | Append only>. If genesis.md is unavailable, make no writes and report failure. Read the generated Genesis-Health per 6.8 before work; report missing, stale or incomplete validation and do not make consequential writes until relevant inputs are verified. Do not fabricate a successful validator run.

---

At session entry, resolve the same vault using Storage-Profile (if present); recheck this session’s actual capabilities. Load STORAGE_SEED.md for first bootstrap or connection changes only. Registry authority requires actual writer/script permissions.

**AR-1:** Before creating agent-owned files or issuing TaskCodes, read the actual shared Agent-Registry, retrieve this agent’s registered A-number, and use the registered agent_id. Do not invent a number or write canonical documents outside the designated writer. [Rules](AGENT_REGISTRY_SEED.md).

For LR-1 follow [long-task watchdog](../followup/LONG_TASK_WATCHDOG.md): verify completion or rearm; never assume the original worker is stopped.
