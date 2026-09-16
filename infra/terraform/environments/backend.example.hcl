# Copy to test.backend.hcl / prod.backend.hcl and adjust the key per environment.
bucket         = "example-org-terraform-state"
key            = "sentinel/test/terraform.tfstate"
region         = "af-south-1"
dynamodb_table = "terraform-locks"
encrypt        = true
