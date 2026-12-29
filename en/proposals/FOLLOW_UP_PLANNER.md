# Follow-up Planner — optional future module

Control plane implemented in FP-1 development preview; live scheduler/LLM/delivery verification pending. Keep existing PA-1, SA-1, GTD and deterministic lint separate.

Goal: detect future checks during a conversation or task, derive evidence-based due times, register one-off, recurring or verified event-driven runs under the user's delegated scope, and proactively report only meaningful new information. Never imply the model stays awake continuously.

Required user profile: goals/interests, active work, approved scope, timezone, quiet hours, notification channel and consent, importance threshold. If proactive alerts are requested, guide the user to enable the actual cloud app/channel/device notification permissions, change settings only with authorization, and verify a consented test delivery. Record VERIFIED / DISABLED / UNVERIFIED / UNSUPPORTED. A successful schedule is not proof of notification delivery. If unavailable, defer proactive alerts while preserving vault access. No credentials/tokens in memory.

For every follow-up: ID, source TaskCode/context, purpose, exact source, trigger type/time/timezone, next check, stop/expiry condition, approval scope, alert threshold/channel, deduplication key, previous check/delivery, actual scheduler job ID. No job ID means pending setup. Do not invent a date or duplicate an existing task; record the reason for checking. Job search may be recurring; an application result may be one-off; email replies may be event-driven only where supported.

Flow: recognize candidate → verify delegated scope → deduplicate → register and verify scheduler → on wake read current relevant vault records → check sources → notify only meaningful changes → record check/delivery → stop/update when completed, expired, permission revoked or intent changes. No external communications, purchases or submissions without separate approval.

Separate deterministic integrity checks, morning rollover, scheduled LLM/connectors, and actual delivery. If any needed runtime is missing, report the blocker rather than claiming proactive capability. Test one successful delivery, no-change silence, retries, duplicate protection, cancellation and expired work.

Implementation: followup/FOLLOW_UP_SEED.md, scripts/followup_planner.js, followup_cli.js, bundled VaultTool.gs. No actual scheduler registered by this repository.
