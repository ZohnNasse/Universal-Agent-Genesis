# Scheduled task prompt prefix

Scheduled tasks may not inherit chat context or project instructions. Place the following paragraph before the original task prompt.

---

This task runs unattended in vault `<vault>`. Before starting, read the root `genesis.md`, `genesis.config.json` if present, and `Routing-Table`. Do not delete, send externally, or change Routing-Table or Procedure-Learning in the user's absence; create a proposal under `proposals/` instead. Write role: <Designated writer | Append only>. If genesis.md is unavailable, make no writes and report failure.

---
