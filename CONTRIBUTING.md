# Contributing

- Branch from `main`, keep commits small and use conventional commits (`feat(tickets): ...`, `fix(infra): ...`).
- `npm test` and `npm run typecheck` must pass; CI also runs `terraform fmt -check`, image scans and secret scanning.
- Model calls go through the LiteLLM gateway only. Do not add provider SDKs or keys to the backend.
- Untrusted text (repo files, logs, tickets) must be wrapped with `wrapUntrusted` before it reaches a prompt.
- Record significant decisions as an ADR in `docs/adr`.
