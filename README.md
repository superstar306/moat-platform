# dev-sentinel

Backend and infrastructure for Dev Sentinel: repo intelligence, Datadog-to-Jira ticket automation, topology and
health, change simulation. Every model call goes through a LiteLLM gateway so budgets, fallbacks, caching and
telemetry live in one place.

## Layout

| Path | Purpose |
| --- | --- |
| `services/backend` | Ticket engine, confidence scorer, cost governor, injection guard, topology, change plans, learning library |
| `infra/litellm` | Gateway config and image |
| `infra/docker-compose.yml` | Local stack: Postgres, Redis, LiteLLM, backend |
| `infra/scripts` | Gateway bootstrap and smoke test |
| `docs` | Architecture, cost governance, threat model, decision records |

## Develop

```bash
npm install
npm test
npm run dev
```

Local stack: `cp infra/litellm/.env.example infra/.env`, add provider keys, then
`docker compose -f infra/docker-compose.yml up --build`.
