# Changelog

## v0.3.0 (2026-12-10)
- Backend rejects oversized request bodies (413) and shuts down gracefully on SIGTERM.
- Terraform: CPU autoscaling for backend and gateway, CloudWatch alarms with an encrypted SNS topic.
- Dependabot, PR template, contributing and security notes; ADRs for the gateway, the confidence gate and the thin backend.

## v0.2.0 (2026-10-02)
- Project renamed from Dev Sentinel to MOAT; the platform now targets the desktop client.
- AWS infrastructure as code: KMS, Secrets Manager, RDS, ElastiCache, ECR, ECS Fargate, internal ALB.
- Deploy workflow with OIDC, immutable image tags and a post-deploy smoke test.

## v0.1.0 (2026-07-23)
- Dev Sentinel v1 backend: Datadog incident to Jira ticket pipeline with confidence gate, dedup and evidence.
- LiteLLM gateway with model aliases, fallbacks, Redis cache and $50 per-user monthly budgets.
- Cost governor, prompt-injection guard, learning library with encrypted export, topology, change simulation.
