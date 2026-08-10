resource "aws_security_group" "alb" {
  name_prefix = "${local.name}-alb-"
  description = "Internal backend load balancer"
  vpc_id      = var.vpc_id

  ingress {
    description = "HTTPS from corporate networks"
    from_port   = 443
    to_port     = 443
    protocol    = "tcp"
    cidr_blocks = var.client_cidr_blocks
  }

  egress {
    description     = "To backend tasks"
    from_port       = 3100
    to_port         = 3100
    protocol        = "tcp"
    security_groups = [aws_security_group.backend.id]
  }

  lifecycle {
    create_before_destroy = true
  }
}

resource "aws_security_group" "backend" {
  name_prefix = "${local.name}-backend-"
  description = "SENTINEL backend tasks"
  vpc_id      = var.vpc_id

  # Outbound is open: Jira, Datadog, Microsoft Graph and the gateway are reached by name.
  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }

  lifecycle {
    create_before_destroy = true
  }
}

resource "aws_security_group_rule" "backend_from_alb" {
  type                     = "ingress"
  from_port                = 3100
  to_port                  = 3100
  protocol                 = "tcp"
  security_group_id        = aws_security_group.backend.id
  source_security_group_id = aws_security_group.alb.id
}

resource "aws_security_group" "litellm" {
  name_prefix = "${local.name}-litellm-"
  description = "LiteLLM gateway tasks (only the backend may call them)"
  vpc_id      = var.vpc_id

  ingress {
    description     = "From backend"
    from_port       = 4000
    to_port         = 4000
    protocol        = "tcp"
    security_groups = [aws_security_group.backend.id]
  }

  # Provider APIs (Anthropic, OpenAI) and Datadog
  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }

  lifecycle {
    create_before_destroy = true
  }
}

resource "aws_security_group" "data" {
  name_prefix = "${local.name}-data-"
  description = "Postgres and Redis, reachable from the gateway only"
  vpc_id      = var.vpc_id

  ingress {
    description     = "Postgres"
    from_port       = 5432
    to_port         = 5432
    protocol        = "tcp"
    security_groups = [aws_security_group.litellm.id]
  }

  ingress {
    description     = "Redis"
    from_port       = 6379
    to_port         = 6379
    protocol        = "tcp"
    security_groups = [aws_security_group.litellm.id]
  }

  lifecycle {
    create_before_destroy = true
  }
}
