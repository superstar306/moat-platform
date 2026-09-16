output "backend_url" {
  value       = "https://${aws_lb.backend.dns_name}"
  description = "Internal backend endpoint (point a private DNS name at this)."
}

output "ecr_repositories" {
  value = { for k, r in aws_ecr_repository.service : k => r.repository_url }
}

output "litellm_internal_url" {
  value = local.litellm_url
}

output "secret_names_to_populate" {
  value       = [for s in local.external_secrets : "${local.name}/${s}"]
  description = "Set real values with: aws secretsmanager put-secret-value --secret-id <name> --secret-string <value>"
}

output "kms_key_arn" {
  value = aws_kms_key.main.arn
}
