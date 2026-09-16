data "aws_caller_identity" "current" {}

locals {
  name = "${var.project}-${var.environment}"
  prod = var.environment == "prod"

  tags = {
    Project     = var.project
    Environment = var.environment
    ManagedBy   = "terraform"
  }
}
