environment           = "prod"
region                = "af-south-1"
vpc_id                = "vpc-0fedcba9876543210"
private_subnet_ids    = ["subnet-0cccccccccccccccc", "subnet-0dddddddddddddddd"]
client_cidr_blocks    = ["10.20.0.0/16"]
certificate_arn       = "arn:aws:acm:af-south-1:111111111111:certificate/11111111-1111-1111-1111-111111111111"
allowed_email_domains = ["example.com"]

backend_desired_count = 2
litellm_desired_count = 2
db_instance_class     = "db.t4g.small"
redis_node_type       = "cache.t4g.small"
min_confidence        = 0.8

jira_base_url = "https://example.atlassian.net"
jira_email    = "sentinel-bot@example.com"
