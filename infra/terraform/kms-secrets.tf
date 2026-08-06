# One customer-managed key encrypts secrets, database, cache, logs and images.
resource "aws_kms_key" "main" {
  description             = "${local.name} data encryption"
  enable_key_rotation     = true
  deletion_window_in_days = local.prod ? 30 : 7
  policy                  = data.aws_iam_policy_document.kms.json
}

resource "aws_kms_alias" "main" {
  name          = "alias/${local.name}"
  target_key_id = aws_kms_key.main.key_id
}

data "aws_iam_policy_document" "kms" {
  statement {
    sid       = "AccountAdmin"
    actions   = ["kms:*"]
    resources = ["*"]
    principals {
      type        = "AWS"
      identifiers = ["arn:aws:iam::${data.aws_caller_identity.current.account_id}:root"]
    }
  }

  statement {
    sid       = "CloudWatchLogs"
    actions   = ["kms:Encrypt*", "kms:Decrypt*", "kms:ReEncrypt*", "kms:GenerateDataKey*", "kms:Describe*"]
    resources = ["*"]
    principals {
      type        = "Service"
      identifiers = ["logs.${var.region}.amazonaws.com"]
    }
  }
}

# Generated values: written once by Terraform. They live in state, so the state bucket must be encrypted.
resource "random_password" "db" {
  length  = 32
  special = false
}

resource "random_password" "litellm_master_key" {
  length  = 40
  special = false
}

resource "random_password" "webhook" {
  length  = 40
  special = false
}

resource "random_password" "jwt" {
  length  = 48
  special = false
}

locals {
  generated_secrets = {
    litellm-master-key = "sk-${random_password.litellm_master_key.result}"
    webhook-secret     = random_password.webhook.result
    jwt-secret         = random_password.jwt.result
    database-url       = "postgresql://litellm:${random_password.db.result}@${aws_db_instance.main.address}:5432/litellm"
  }

  # Provider keys and tokens never touch Terraform state: the secret is created with a placeholder
  # and the real value is set out of band: aws secretsmanager put-secret-value
  external_secrets = [
    "anthropic-api-key",
    "openai-api-key",
    "datadog-api-key",
    "jira-api-token",
    "litellm-backend-key", # created by infra/scripts/bootstrap-litellm.sh
  ]
}

resource "aws_secretsmanager_secret" "generated" {
  for_each                = local.generated_secrets
  name                    = "${local.name}/${each.key}"
  kms_key_id              = aws_kms_key.main.arn
  recovery_window_in_days = local.prod ? 30 : 0
}

resource "aws_secretsmanager_secret_version" "generated" {
  for_each      = local.generated_secrets
  secret_id     = aws_secretsmanager_secret.generated[each.key].id
  secret_string = each.value
}

resource "aws_secretsmanager_secret" "external" {
  for_each                = toset(local.external_secrets)
  name                    = "${local.name}/${each.key}"
  kms_key_id              = aws_kms_key.main.arn
  recovery_window_in_days = local.prod ? 30 : 0
}

resource "aws_secretsmanager_secret_version" "external" {
  for_each      = toset(local.external_secrets)
  secret_id     = aws_secretsmanager_secret.external[each.key].id
  secret_string = "REPLACE_ME"

  lifecycle {
    ignore_changes = [secret_string]
  }
}

locals {
  secret_arns = merge(
    { for k, s in aws_secretsmanager_secret.generated : k => s.arn },
    { for k, s in aws_secretsmanager_secret.external : k => s.arn },
  )
}
