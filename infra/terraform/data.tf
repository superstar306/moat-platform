resource "aws_db_subnet_group" "main" {
  name       = local.name
  subnet_ids = var.private_subnet_ids
}

resource "aws_db_instance" "main" {
  identifier     = local.name
  engine         = "postgres"
  engine_version = "16"
  instance_class = var.db_instance_class

  db_name  = "litellm"
  username = "litellm"
  password = random_password.db.result

  allocated_storage     = 20
  max_allocated_storage = 100
  storage_type          = "gp3"
  storage_encrypted     = true
  kms_key_id            = aws_kms_key.main.arn

  db_subnet_group_name   = aws_db_subnet_group.main.name
  vpc_security_group_ids = [aws_security_group.data.id]
  publicly_accessible    = false
  multi_az               = local.prod

  backup_retention_period   = local.prod ? 14 : 3
  deletion_protection       = local.prod
  skip_final_snapshot       = !local.prod
  final_snapshot_identifier = local.prod ? "${local.name}-final" : null

  auto_minor_version_upgrade      = true
  performance_insights_enabled    = true
  performance_insights_kms_key_id = aws_kms_key.main.arn
}

resource "aws_elasticache_subnet_group" "main" {
  name       = local.name
  subnet_ids = var.private_subnet_ids
}

# Shared by gateway replicas for the response cache and rate-limit state.
resource "aws_elasticache_replication_group" "main" {
  replication_group_id = local.name
  description          = "${local.name} LiteLLM cache"
  engine               = "redis"
  engine_version       = "7.1"
  node_type            = var.redis_node_type

  num_cache_clusters         = local.prod ? 2 : 1
  automatic_failover_enabled = local.prod

  subnet_group_name  = aws_elasticache_subnet_group.main.name
  security_group_ids = [aws_security_group.data.id]

  at_rest_encryption_enabled = true
  kms_key_id                 = aws_kms_key.main.arn
  # LiteLLM connects with plain TCP here; access is limited to the gateway security group.
  transit_encryption_enabled = false
}
