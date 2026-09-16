variable "project" {
  type    = string
  default = "sentinel"
}

variable "environment" {
  type        = string
  description = "test or prod"

  validation {
    condition     = contains(["test", "prod"], var.environment)
    error_message = "environment must be test or prod."
  }
}

variable "region" {
  type    = string
  default = "af-south-1"
}

variable "vpc_id" {
  type = string
}

variable "private_subnet_ids" {
  type        = list(string)
  description = "Subnets for ECS tasks, RDS, Redis and the internal ALB (at least two AZs)."

  validation {
    condition     = length(var.private_subnet_ids) >= 2
    error_message = "Provide at least two private subnets."
  }
}

variable "client_cidr_blocks" {
  type        = list(string)
  description = "Networks allowed to reach the backend ALB (corporate VPN / office ranges). The ALB is internal."
}

variable "certificate_arn" {
  type        = string
  description = "ACM certificate for the backend HTTPS listener."
}

variable "backend_image_tag" {
  type    = string
  default = "latest"
}

variable "litellm_image_tag" {
  type    = string
  default = "latest"
}

variable "backend_desired_count" {
  type    = number
  default = 2
}

variable "litellm_desired_count" {
  type    = number
  default = 2
}

variable "db_instance_class" {
  type    = string
  default = "db.t4g.small"
}

variable "redis_node_type" {
  type    = string
  default = "cache.t4g.small"
}

variable "monthly_budget_usd" {
  type        = number
  default     = 50
  description = "Per-user monthly LLM allowance enforced by the cost governor."
}

variable "min_confidence" {
  type        = number
  default     = 0.7
  description = "Below this confidence a Datadog incident is suppressed instead of becoming a Jira ticket."
}

variable "allowed_email_domains" {
  type        = list(string)
  description = "Email domains allowed to sign in (invitation-only access is layered on top)."
}

variable "datadog_site" {
  type    = string
  default = "datadoghq.com"
}

variable "jira_base_url" {
  type    = string
  default = ""
}

variable "jira_email" {
  type    = string
  default = ""
}

variable "jira_project_key" {
  type    = string
  default = "SENTINEL"
}

variable "log_retention_days" {
  type    = number
  default = 30
}
