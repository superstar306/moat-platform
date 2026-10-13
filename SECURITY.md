# Security

Report vulnerabilities privately to the platform engineering team rather than opening a public issue.

Areas that deserve extra scrutiny: webhook signature verification, token and invitation checks (`services/backend/src/auth.ts`),
the prompt-injection guard (`services/backend/src/llm`), and the Jira/GitHub tokens used for automated tickets.
See [docs/threat-model.md](docs/threat-model.md).
