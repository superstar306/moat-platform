# Architecture

## Components

- **Backend** (`services/backend`): thin API. It owns the product logic and holds no provider keys.
- **LiteLLM gateway** (`infra/litellm`): the only component that talks to model providers. Aliases
  (`solve`, `explain`, `score`, `narrate`, `tts`) decouple the code from providers and model versions.
- **Postgres**: LiteLLM keys, users, spend logs. **Redis**: shared response cache and router state.
- **Datadog**: source of incidents (webhooks in) and destination of gateway telemetry (callback out).
- **Jira**: where AI-created tickets land, with the evidence attached.

## Flows

**Absence flow.** Datadog monitor -> signed webhook -> `TicketEngine`:
1. Verify HMAC signature, validate payload.
2. Fingerprint (service, node, message with numbers removed); known ticket means `duplicate`, no tokens spent.
3. `ConfidenceScorer`: known-noise patterns short-circuit low/medium severity; otherwise the `score` model returns
   `{verdict, confidence}`. Unparseable output counts as no ticket. Evidence containing injection phrasing caps confidence at 0.5.
4. Below `MIN_CONFIDENCE` or false positive: suppressed. Otherwise a Jira bug is created "on behalf of" the
   absent developer, with the SVG evidence canvas attached and the node marked as pending in the topology.

**Onboarding flow.** `/ask` checks the learning library first (replay costs nothing), otherwise calls `explain`
with repo context wrapped in untrusted delimiters, token-capped, and stores the answer.

**Fix proposal.** `/simulate` scores a change (migrations, payments, queues, auth, infra) and returns the gate
sequence: docs check, risk score, approvals, rollback readiness, staging smoke.

## Identity

The desktop app authenticates through Microsoft Graph SSO and receives a backend session token. The backend
accepts it only if the email is invited or on an allowed domain, so a forged address inside a valid token is rejected.
This repo verifies HS256 tokens; swapping in Entra ID JWKS (RS256) is the next step.

## AWS topology

Private subnets only. An internal ALB (HTTPS, TLS 1.3 policy) fronts the backend; the gateway is reachable only
from the backend security group through Cloud Map DNS; data stores accept connections only from the gateway.
One KMS key encrypts secrets, database, cache, logs and images. Provider keys are never in Terraform state.

## Known gaps

- Spend, tickets and the learning library are in-memory in the backend; production needs Postgres-backed stores
  (LiteLLM already enforces the hard per-user cap, so overspend is bounded in the meantime).
- Datadog incident screenshots are rendered as SVG canvases from log text, not browser screenshots.
- Redis in-transit encryption is off; access is restricted by security group.
- Repo re-indexing is manual, so topology freshness (and duplicate detection by node) depends on it.
