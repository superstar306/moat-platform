# Threat model (summary)

| Threat | Control | Residual risk |
| --- | --- | --- |
| Prompt injection via repo files, logs or ticket text | Untrusted data wrapped in `<untrusted>` delimiters (closing tag neutralised), guard system prompt, injection phrase detection lowers scoring confidence, model output never executes actions directly | Detection is heuristic; a human reviews every AI-created ticket via its evidence |
| Forged webhook creating tickets | HMAC-SHA256 signature over the raw body, constant-time compare, payload validation | Secret rotation is manual |
| Forged or uninvited user | Token signature and expiry, invitation list or allowed domain checked on the email claim | HS256 shared secret until Entra JWKS is wired in |
| Over-privileged automation (Jira/GitHub tokens) | Tokens in Secrets Manager (KMS), injected at start, scoped task roles; Jira bot should be limited to one project | Token scope is set in Jira, not in this repo |
| Path traversal through repo ids | Repo ids map to a registered allow-list; they are never joined into paths | Registered clones must be trusted checkouts |
| Secret leakage via logs | Prompts are not stored in spend logs; evidence SVG escapes markup | Application logs can still contain incident text |
| Runaway spend | See [cost governance](cost-governance.md) | Pooled-budget model undecided |
| Data egress to providers | Single gateway means one place to enforce provider allow-lists and redaction | Redaction rules are not implemented yet |
