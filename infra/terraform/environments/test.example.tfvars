environment           = "test"
region                = "af-south-1"
vpc_id                = "vpc-0123456789abcdef0"
private_subnet_ids    = ["subnet-0aaaaaaaaaaaaaaaa", "subnet-0bbbbbbbbbbbbbbbb"]
client_cidr_blocks    = ["10.20.0.0/16"]
certificate_arn       = "arn:aws:acm:af-south-1:111111111111:certificate/00000000-0000-0000-0000-000000000000"
allowed_email_domains = ["example.com"]

backend_desired_count = 1
litellm_desired_count = 1
db_instance_class     = "db.t4g.micro"
redis_node_type       = "cache.t4g.micro"

jira_base_url = "https://example.atlassian.net"
jira_email    = "sentinel-bot@example.com"
