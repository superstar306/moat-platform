# moat-platform

Infrastructure and backend for MOAT, the developer operations assistant: repo intelligence, Datadog-to-Jira
ticket automation, topology and health, change simulation. Every model call goes through a
[LiteLLM](https://docs.litellm.ai) gateway so budgets, fallbacks, caching and telemetry live in one place.

The desktop shell (Electron, voice, VS Code-like workspace) is out of scope here: this repo is the platform it talks to.

```
desktop app --JWT--> backend (Fastify) --OpenAI-compatible--> LiteLLM --> Claude / OpenAI / TTS
                        |  ticket engine, cost governor,        |  Postgres (keys, spend)  Redis (cache)
                        |  topology, simulation, library        |  Datadog callback
                        +--> Jira   <-- Datadog webhooks (HMAC signed)
```

## Layout

| Path | Purpose |
| --- | --- |
| `services/backend` | Ticket engine, confidence scorer, cost governor, injection guard, topology, change plans, learning library |
| `infra/litellm` | Gateway config (model aliases, fallbacks, cache, per-user budgets) and image |
| `infra/docker-compose.yml` | Local stack: Postgres, Redis, LiteLLM, backend |
| `infra/terraform` | AWS: KMS, Secrets Manager, RDS, ElastiCache, ECR, ECS Fargate, internal ALB, autoscaling, alarms |
| `infra/scripts` | `bootstrap-litellm.sh` (keys and user budgets), `smoke.sh` (end-to-end check) |
| `.github/workflows` | CI (tests, terraform validate, image scans, secret scan) and deploy |
| `docs` | Architecture, cost governance, threat model, runbook, ADRs |

## Develop

```bash
npm install
npm test                      # no network or API keys needed
npm run dev                   # backend on :3100 (talks to LiteLLM on :4000)
```

Full local stack (needs Docker and provider keys):

```bash
cp infra/litellm/.env.example infra/.env     # add ANTHROPIC_API_KEY / OPENAI_API_KEY
docker compose -f infra/docker-compose.yml up --build
LITELLM_MASTER_KEY=... WEBHOOK_SECRET=... bash infra/scripts/smoke.sh
```

See [docs/architecture.md](docs/architecture.md), [docs/runbook.md](docs/runbook.md) and the [changelog](CHANGELOG.md).
