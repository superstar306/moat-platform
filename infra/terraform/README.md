# Terraform

One root module, one state per environment (`test`, `prod`).

```bash
cd infra/terraform
cp environments/test.example.tfvars environments/test.tfvars              # edit
cp environments/backend.example.hcl environments/test.backend.hcl         # edit
terraform init -backend-config=environments/test.backend.hcl
terraform plan -var-file=environments/test.tfvars
```

Provider keys and the Jira token are created as placeholders and never pass through Terraform state; see `docs/runbook.md`
for populating them. Generated secrets (database URL, master key, webhook and JWT secrets) do live in state, so the state
bucket must be encrypted with restricted access.
