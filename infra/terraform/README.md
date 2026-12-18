# Terraform (`infra/terraform`)

This directory provisions the AWS infrastructure for DocMind:
- EC2 key pair (from your `.pub` file)
- Security Group (`22` from `my_ip_cidr` only, `80` and `443` from anywhere)
- Ubuntu 24.04 LTS EC2 instance (`t3.small` default, `t3.medium` safer, 25 GB encrypted `gp3` root volume, IMDSv2 required)
- Elastic IP + optional AWS Budgets monthly alert
- Generated Ansible inventory at `infra/ansible/inventory/hosts.ini` (gitignored)

> **Important (AMI Lifecycle):** `aws_instance.docmind` uses `lifecycle { ignore_changes = [ami] }` so a new Ubuntu 24.04 AMI release never triggers an unexpected instance replacement that would wipe your local Docker volumes (`postgres_data`, `documents_storage`, `models_cache`). To deliberately upgrade to a new AMI, back up your database first and set `ami_id` explicitly.

## Commands

```bash
cd infra/terraform
cp terraform.tfvars.example terraform.tfvars   # Edit with your IP, key path, and profile

terraform init                                  # Initialize providers and modules
terraform plan -out=tfplan                      # Preview changes and save the exact plan
terraform apply tfplan                          # Apply the reviewed plan
terraform output                                # View public_ip, ssh_command, and inventory
terraform destroy                               # Tear down all AWS resources
```
