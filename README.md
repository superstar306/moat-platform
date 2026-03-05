# dev-sentinel

Backend and infrastructure for Dev Sentinel, an assistant that helps developers onboard to repositories and
turns production errors into Jira tickets while the owner is away.

Planned scope for the first release:

- Datadog incident intake that raises Jira tickets with a confidence gate and de-duplication.
- Repo Q&A and a tour for new developers.
- All model calls routed through a LiteLLM gateway with per-user monthly budgets.

Status: early development.
