# Runbook

## First deployment

1. Create the state bucket and lock table; copy `infra/terraform/environments/backend.example.hcl` to `<env>.backend.hcl`.
2. Copy `<env>.example.tfvars` to `<env>.tfvars` and fill in the VPC, subnets, certificate and email domains.
3. `terraform init -backend-config=environments/<env>.backend.hcl && terraform apply` (first apply creates ECR and secrets; tasks stay unhealthy until step 4).
4. Push images (the `deploy` workflow does this), then set the external secrets:
   `aws secretsmanager put-secret-value --secret-id sentinel-<env>/anthropic-api-key --secret-string ...` for
   `anthropic-api-key`, `openai-api-key`, `datadog-api-key`, `jira-api-token`.
5. Create gateway identities: `LITELLM_MASTER_KEY=... bash infra/scripts/bootstrap-litellm.sh user1@example.com ...`,
   then store the printed key as `sentinel-<env>/litellm-backend-key`.
6. Restart the backend service and run `infra/scripts/smoke.sh`.

## Routine

- **Rotate a provider key:** put the new value in Secrets Manager, then `aws ecs update-service --force-new-deployment` for the gateway.
- **Change models or budgets:** edit `infra/litellm/config.yaml`, deploy (the config is baked into the image).
- **Roll back:** the ECS deployment circuit breaker rolls back failed deployments; for a bad but healthy release redeploy the previous image tag (tags are immutable).

## Alerts to create in Datadog

- Gateway 5xx rate and p95 latency; provider fallback rate rising.
- Daily LLM spend versus forecast; any user above 80% of budget.
- Tickets created per hour (a spike means a scoring or dedup regression); suppressed ratio dropping to zero.
