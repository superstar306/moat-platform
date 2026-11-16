resource "aws_ecs_cluster" "main" {
  name = local.name

  setting {
    name  = "containerInsights"
    value = "enabled"
  }
}

# Backend finds the gateway at litellm.<namespace>:4000 without a public endpoint.
resource "aws_service_discovery_private_dns_namespace" "main" {
  name = "${local.name}.internal"
  vpc  = var.vpc_id
}

resource "aws_service_discovery_service" "litellm" {
  name = "litellm"

  dns_config {
    namespace_id = aws_service_discovery_private_dns_namespace.main.id
    dns_records {
      ttl  = 10
      type = "A"
    }
    routing_policy = "MULTIVALUE"
  }

  health_check_custom_config {
    failure_threshold = 1
  }
}

resource "aws_cloudwatch_log_group" "service" {
  for_each          = toset(["backend", "litellm"])
  name              = "/moat/${var.environment}/${each.key}"
  retention_in_days = var.log_retention_days
  kms_key_id        = aws_kms_key.main.arn
}

locals {
  litellm_url = "http://litellm.${aws_service_discovery_private_dns_namespace.main.name}:4000"

  secret_ref = { for k, arn in local.secret_arns : k => arn }

  backend_environment = [
    { name = "NODE_ENV", value = "production" },
    { name = "PORT", value = "3100" },
    { name = "LITELLM_BASE_URL", value = local.litellm_url },
    { name = "MONTHLY_BUDGET_USD", value = tostring(var.monthly_budget_usd) },
    { name = "MIN_CONFIDENCE", value = tostring(var.min_confidence) },
    { name = "ALLOWED_EMAIL_DOMAINS", value = join(",", var.allowed_email_domains) },
    { name = "JIRA_BASE_URL", value = var.jira_base_url },
    { name = "JIRA_EMAIL", value = var.jira_email },
    { name = "JIRA_PROJECT_KEY", value = var.jira_project_key },
  ]

  backend_secrets = [
    { name = "LITELLM_API_KEY", valueFrom = local.secret_ref["litellm-backend-key"] },
    { name = "WEBHOOK_SECRET", valueFrom = local.secret_ref["webhook-secret"] },
    { name = "JWT_SECRET", valueFrom = local.secret_ref["jwt-secret"] },
    { name = "JIRA_API_TOKEN", valueFrom = local.secret_ref["jira-api-token"] },
  ]

  litellm_environment = [
    { name = "REDIS_HOST", value = aws_elasticache_replication_group.main.primary_endpoint_address },
    { name = "REDIS_PORT", value = "6379" },
    { name = "DD_SITE", value = var.datadog_site },
  ]

  litellm_secrets = [
    { name = "LITELLM_MASTER_KEY", valueFrom = local.secret_ref["litellm-master-key"] },
    { name = "DATABASE_URL", valueFrom = local.secret_ref["database-url"] },
    { name = "ANTHROPIC_API_KEY", valueFrom = local.secret_ref["anthropic-api-key"] },
    { name = "OPENAI_API_KEY", valueFrom = local.secret_ref["openai-api-key"] },
    { name = "DD_API_KEY", valueFrom = local.secret_ref["datadog-api-key"] },
  ]
}

resource "aws_ecs_task_definition" "backend" {
  family                   = "${local.name}-backend"
  requires_compatibilities = ["FARGATE"]
  network_mode             = "awsvpc"
  cpu                      = 512
  memory                   = 1024
  execution_role_arn       = aws_iam_role.execution.arn
  task_role_arn            = aws_iam_role.backend_task.arn

  container_definitions = jsonencode([{
    name         = "backend"
    image        = "${aws_ecr_repository.service["backend"].repository_url}:${var.backend_image_tag}"
    essential    = true
    portMappings = [{ containerPort = 3100 }]
    environment  = local.backend_environment
    secrets      = local.backend_secrets
    healthCheck = {
      command  = ["CMD-SHELL", "wget -qO- http://localhost:3100/health || exit 1"]
      interval = 15
      timeout  = 3
      retries  = 3
    }
    readonlyRootFilesystem = false
    logConfiguration = {
      logDriver = "awslogs"
      options = {
        awslogs-group         = aws_cloudwatch_log_group.service["backend"].name
        awslogs-region        = var.region
        awslogs-stream-prefix = "backend"
      }
    }
  }])
}

resource "aws_ecs_task_definition" "litellm" {
  family                   = "${local.name}-litellm"
  requires_compatibilities = ["FARGATE"]
  network_mode             = "awsvpc"
  cpu                      = 1024
  memory                   = 2048
  execution_role_arn       = aws_iam_role.execution.arn
  task_role_arn            = aws_iam_role.litellm_task.arn

  container_definitions = jsonencode([{
    name         = "litellm"
    image        = "${aws_ecr_repository.service["litellm"].repository_url}:${var.litellm_image_tag}"
    essential    = true
    portMappings = [{ containerPort = 4000 }]
    environment  = local.litellm_environment
    secrets      = local.litellm_secrets
    healthCheck = {
      command     = ["CMD-SHELL", "python -c \"import urllib.request; urllib.request.urlopen('http://localhost:4000/health/liveliness')\""]
      interval    = 15
      timeout     = 5
      retries     = 5
      startPeriod = 60
    }
    logConfiguration = {
      logDriver = "awslogs"
      options = {
        awslogs-group         = aws_cloudwatch_log_group.service["litellm"].name
        awslogs-region        = var.region
        awslogs-stream-prefix = "litellm"
      }
    }
  }])
}

resource "aws_ecs_service" "litellm" {
  name            = "litellm"
  cluster         = aws_ecs_cluster.main.id
  task_definition = aws_ecs_task_definition.litellm.arn
  desired_count   = var.litellm_desired_count
  launch_type     = "FARGATE"

  deployment_circuit_breaker {
    enable   = true
    rollback = true
  }

  network_configuration {
    subnets          = var.private_subnet_ids
    security_groups  = [aws_security_group.litellm.id]
    assign_public_ip = false
  }

  service_registries {
    registry_arn = aws_service_discovery_service.litellm.arn
  }

  # tasks read these secrets at start, so the values must exist first
  depends_on = [
    aws_secretsmanager_secret_version.generated,
    aws_secretsmanager_secret_version.external,
    aws_iam_role_policy.execution_secrets,
  ]

  lifecycle {
    ignore_changes = [desired_count]
  }
}

resource "aws_ecs_service" "backend" {
  name            = "backend"
  cluster         = aws_ecs_cluster.main.id
  task_definition = aws_ecs_task_definition.backend.arn
  desired_count   = var.backend_desired_count
  launch_type     = "FARGATE"

  deployment_circuit_breaker {
    enable   = true
    rollback = true
  }

  network_configuration {
    subnets          = var.private_subnet_ids
    security_groups  = [aws_security_group.backend.id]
    assign_public_ip = false
  }

  load_balancer {
    target_group_arn = aws_lb_target_group.backend.arn
    container_name   = "backend"
    container_port   = 3100
  }

  depends_on = [aws_lb_listener.https, aws_ecs_service.litellm]

  # autoscaling owns the running count after the first apply
  lifecycle {
    ignore_changes = [desired_count]
  }
}
