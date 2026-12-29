# Always-loaded adapters

Install one short loader in the platform's persistent instruction location so new sessions and scheduled jobs read the seed. Do not copy the engine rules into loaders: retain one canonical genesis.md in each vault. Replace `<vault>` with the correct root, and choose the designated writer role only for the coordinator. Other agents are append-only.

| File | Place it here |
|---|---|
| claude-project.md | Claude project instructions |
| CLAUDE.md | Vault root used by Claude Code |
| gemini-gem.md | Gemini Gem and scheduled prompts |
| chatgpt-project.md | ChatGPT project or custom instructions |
| scheduled-task.md | Before each scheduled prompt |
| SKILL.md | Skills folder of a compatible agent |

For v1.4, use the same loader for native Gemini/Claude skills where supported. Native skill selection is conditional, and credentials, storage access and the scheduled validator must be configured separately. See the seed section 6.8.

Storage bootstrap: [STORAGE_SEED.md](STORAGE_SEED.md) is provider-neutral and uses observed connector capabilities. Storage-Profile is the stable vault contract; no unsupported API or execution capability is implied.

**AR-1:** Before creating agent-owned files or issuing TaskCodes, read the actual shared Agent-Registry, retrieve this agent’s registered A-number, and use the registered agent_id. Do not invent a number or write canonical documents outside the designated writer. [Rules](AGENT_REGISTRY_SEED.md).
