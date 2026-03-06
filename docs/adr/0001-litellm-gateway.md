# 0001: Route every model call through a LiteLLM gateway

Status: accepted

## Context
The product calls several providers (Claude for solving code, OpenAI for explanations and speech). Budgets, fallbacks,
caching and telemetry would otherwise be re-implemented in each caller, and provider keys would live in the app.

## Decision
Run LiteLLM as the only component that holds provider keys. The backend asks for model aliases (`solve`, `explain`,
`score`, `narrate`, `tts`) through the OpenAI-compatible API and identifies the billed user on every call.

## Consequences
- Per-user budgets, fallbacks, retries and the response cache are configuration, not code.
- Swapping or upgrading a model is a config change and a gateway deploy.
- The gateway becomes a critical dependency: it runs with at least two replicas in production and shares state in Redis/Postgres.
