# Cost governance

Goal: nobody exceeds $50 a month, and nobody is cut off without warning.

| Layer | Mechanism |
| --- | --- |
| Gateway hard cap | LiteLLM `default_internal_user_params`: `max_budget: 50`, `budget_duration: 30d`, per user |
| Gateway global cap | `litellm_settings.max_budget` backstop across everyone |
| Early throttling | `CostGovernor.maxTokens` halves response caps below 25% remaining and quarters them below 10% |
| Response caps | Every call has `max_tokens`; answers are summarised but keep context |
| Replay | `LearningLibrary` returns earlier answers at zero cost (normalised question per repo) |
| Dedup before scoring | Duplicate incidents never reach a model |
| Noise short-circuit | Known false-positive patterns skip the scoring call |
| Cache | Redis response cache in LiteLLM for identical prompts |
| Visibility | Datadog callback emits cost, tokens, latency per user; `GET /budget` shows the caller's remaining allowance |

Automated triage is billed to `system:ticket-engine` (separate $150 allowance) so absent developers' budgets are not consumed.

Open question: per-user caps versus a pooled budget at organisation scale. Per-user caps are simple and fair for the
pilot; a pooled budget with per-user ceilings would better absorb uneven usage.
