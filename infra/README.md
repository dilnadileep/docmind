# DocMind Infrastructure as Code (`infra/`)

This folder automates the AWS EC2 deployment described in [docs/DEPLOYMENT.md](../docs/DEPLOYMENT.md) using **Terraform** (to provision AWS resources) and **Ansible** (to configure Ubuntu, Docker, the DocMind stack, backups, and optional DuckDNS).

- **Manual guide:** [docs/DEPLOYMENT.md](../docs/DEPLOYMENT.md) explains every AWS Console click manually.
- **Automated IaC (`infra/`):** Replaces manual EC2/Security Group/EIP creation and manual SSH setup with reproducible code. The application, `docker-compose.prod.yml`, and `Caddyfile` remain unchanged.

---

## 1. Prerequisites (Windows with WSL2)

Run all Terraform, Ansible, and `make` commands from **WSL2 Ubuntu** (not PowerShell):

```bash
# Inside WSL2 Ubuntu:
sudo apt-get update && sudo apt-get install -y curl unzip make git openssl jq

# 1. Install AWS CLI v2
curl -fsSL "https://awscli.amazonaws.com/awscli-exe-linux-x86_64.zip" -o /tmp/awscliv2.zip
unzip -q /tmp/awscliv2.zip -d /tmp
sudo /tmp/aws/install
rm -rf /tmp/aws /tmp/awscliv2.zip

# 2. Install Terraform >= 1.9.0 (from HashiCorp official apt repo)
curl -fsSL https://apt.releases.hashicorp.com/gpg | sudo gpg --dearmor -o /usr/share/keyrings/hashicorp-archive-keyring.gpg
echo "deb [signed-by=/usr/share/keyrings/hashicorp-archive-keyring.gpg] https://apt.releases.hashicorp.com $(lsb_release -cs) main" \
  | sudo tee /etc/apt/sources.list.d/hashicorp.list
sudo apt-get update && sudo apt-get install -y terraform

# 3. Install Ansible
sudo apt-get install -y ansible

# 4. Generate an SSH key pair (stored in WSL2 ~/.ssh, never committed)
ssh-keygen -t ed25519 -f ~/.ssh/docmind-key -C "docmind-deploy"
```

---

## 2. Create a Least-Privilege IAM User & Named AWS Profile

Never use your AWS root account or `AdministratorAccess` for Terraform. Create an IAM user (e.g., `docmind-terraform`) with **only** the permissions below:

### Least-Privilege IAM Policy (JSON)

Replace `<ACCOUNT_ID>` with your 12-digit AWS account ID and adjust `ap-south-1` if you change `aws_region`:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "EC2ReadOnlyDiscovery",
      "Effect": "Allow",
      "Action": [
        "ec2:DescribeImages",
        "ec2:DescribeInstances",
        "ec2:DescribeInstanceAttribute",
        "ec2:DescribeInstanceTypes",
        "ec2:DescribeKeyPairs",
        "ec2:DescribeSecurityGroups",
        "ec2:DescribeSecurityGroupRules",
        "ec2:DescribeSubnets",
        "ec2:DescribeVpcs",
        "ec2:DescribeAddresses",
        "ec2:DescribeAddressesAttribute",
        "ec2:DescribeVolumes",
        "ec2:DescribeTags"
      ],
      "Resource": "*",
      "Condition": {
        "StringEquals": {
          "aws:RequestedRegion": "ap-south-1"
        }
      }
    },
    {
      "Sid": "EC2ComputeAndNetworkLifecycle",
      "Effect": "Allow",
      "Action": [
        "ec2:RunInstances",
        "ec2:StartInstances",
        "ec2:StopInstances",
        "ec2:TerminateInstances",
        "ec2:ModifyInstanceMetadataOptions",
        "ec2:CreateKeyPair",
        "ec2:ImportKeyPair",
        "ec2:DeleteKeyPair",
        "ec2:CreateSecurityGroup",
        "ec2:DeleteSecurityGroup",
        "ec2:AuthorizeSecurityGroupIngress",
        "ec2:RevokeSecurityGroupIngress",
        "ec2:AuthorizeSecurityGroupEgress",
        "ec2:RevokeSecurityGroupEgress",
        "ec2:AllocateAddress",
        "ec2:AssociateAddress",
        "ec2:DisassociateAddress",
        "ec2:ReleaseAddress",
        "ec2:CreateTags",
        "ec2:DeleteTags"
      ],
      "Resource": "*",
      "Condition": {
        "StringEquals": {
          "aws:RequestedRegion": "ap-south-1"
        }
      }
    },
    {
      "Sid": "OptionalMonthlyBudgetAlerts",
      "Effect": "Allow",
      "Action": [
        "budgets:CreateBudgetAction",
        "budgets:ModifyBudget",
        "budgets:ViewBudget",
        "budgets:DeleteBudgetAction",
        "budgets:DescribeBudget*",
        "budgets:CreateNotification",
        "budgets:DeleteNotification"
      ],
      "Resource": "arn:aws:budgets::<ACCOUNT_ID>:budget/*"
    }
  ]
}
```

**What each group of actions does:**
- `EC2ReadOnlyDiscovery`: Lets Terraform look up the default VPC, subnets, latest Ubuntu 24.04 AMI, and read current state of instances, volumes, key pairs, security groups, and Elastic IPs.
- `EC2ComputeAndNetworkLifecycle`: Lets Terraform create/delete the key pair, security group rules, Elastic IP association, encrypted EBS root volume (via `RunInstances`), IMDSv2 settings, tags, and terminate the instance on `destroy`.
- `OptionalMonthlyBudgetAlerts`: Only needed if you set `enable_budget_alert = true` in `terraform.tfvars` (and requires IAM user access to Billing enabled in AWS Account Settings).

### Configure the Named Profile

```bash
aws configure --profile docmind-deploy
# Enter Access Key ID, Secret Access Key, region: ap-south-1, output: json
```

Credentials are saved in `~/.aws/credentials` (outside the git repo, never committed).

---

## 3. Step-by-Step Deployment

```bash
cd infra

# 1. Configure Terraform variables
cp terraform/terraform.tfvars.example terraform/terraform.tfvars
# Find your current public IP:
curl -s https://checkip.amazonaws.com
# Edit terraform/terraform.tfvars and set my_ip_cidr (e.g. "203.0.113.10/32"),
# ssh_public_key_path ("~/.ssh/docmind-key.pub"), and aws_profile ("docmind-deploy").

# 2. Generate hex-only secrets (avoids URL-breaking special characters in DATABASE_URL)
./scripts/generate-secrets.sh

# 3. Create encrypted Ansible Vault
cp ansible/group_vars/all/vault.example.yml ansible/group_vars/all/vault.yml
# Paste the generated hex secrets + your Gemini API key into ansible/group_vars/all/vault.yml, then encrypt:
ansible-vault encrypt ansible/group_vars/all/vault.yml

# 4. Create gitignored local.yml from local.example.yml
cp ansible/group_vars/local.example.yml ansible/group_vars/all/local.yml
# Edit ansible/group_vars/all/local.yml:
#   - Set domain (":80" for IP-only test, or "your-subdomain.duckdns.org" for HTTPS)
#   - Set cors_origins ("http://<YOUR_EC2_PUBLIC_IP>" for :80, or "https://your-subdomain.duckdns.org" for HTTPS; NEVER localhost or "*")
#   - Set repo_url, repo_branch, llm_provider, and optional duckdns settings
#
# Tip: To test the Ansible pre-task secret validation message locally without touching a server:
#   cd ansible && ansible-playbook -i inventory/hosts.ini.example site.yml -e @group_vars/all/vault.example.yml --check

# 5. Provision AWS infrastructure (plans to tfplan first, then applies that exact plan)
make init
make apply

# 6. Configure Ubuntu, Swap, Docker, DocMind app, and daily backups
make deploy

# 7. Verify /health returns 200 OK
make smoke-test
```

---

## 4. Operational Notes & Gotchas

- **Dynamic IP Address (`my_ip_cidr`)**: If your ISP assigns you a new IP, SSH on port 22 will time out. Update `my_ip_cidr` in `terraform/terraform.tfvars` with `curl -s https://checkip.amazonaws.com` and run `make apply` — Terraform updates only the Security Group rule in-place.
- **AMI Lifecycle Protection**: `aws_instance.docmind` has `lifecycle { ignore_changes = [ami] }` so a new Canonical Ubuntu AMI release never replaces your EC2 instance and wipes your Docker volumes (`postgres_data`, `documents_storage`, `models_cache`). To upgrade to a newer AMI deliberately, take a backup first, set `ami_id` in `terraform.tfvars`, and replace intentionally.
- **Caddy / Let's Encrypt Rate Limits & Staging (`acme_staging`)**: Let's Encrypt enforces a limit of **5 duplicate certificates per week** for the exact same hostname. If you `make destroy` and recreate with the same hostname repeatedly, Caddy's `caddy_data` volume is wiped and re-requests certificates.
  - To test DNS and ports `80`/`443` safely first, set `acme_staging: true` in `ansible/group_vars/all/local.yml` (which sets `ACME_CA=https://acme-staging-v02.api.letsencrypt.org/directory`) and run `make deploy`.
  - **Important:** Staging certificates are **not trusted by browsers** (you will see a browser TLS warning). Once you confirm the staging certificate is issued without errors, switch `acme_staging: false` and re-run `make deploy` to get a trusted Let's Encrypt production certificate. (Alternatively, use `domain: ":80"` for plain HTTP IP-only testing.)
- **Memory & Build Time on `t3.small`**: Building both Docker images (`pip install` + `ng build`) on 2 GB RAM + 2 GB swap takes ~5–8 minutes on the first `make deploy`. Keep `web_concurrency: 1`. If you see OOM kills during builds or uploads, switch `instance_type` to `t3.medium` (4 GB RAM).
- **Firewall (`ufw` vs AWS Security Group)**: `ufw` is intentionally **not** enabled because Docker's published ports bypass `ufw` rules via `iptables`. The AWS Security Group is the single authoritative firewall (`22` from `my_ip_cidr`, `80`/`443` from anywhere).

---

## 5. Backups, Download & Restore

The `backup` role runs `pg_dump` daily at 02:30 UTC to `/var/backups/docmind/docmind_YYYYMMDD_HHMMSS.sql.gz` with 7-day retention.

> **Important:** Backups stored on the EC2 instance's disk do **not** survive `make destroy` or EBS volume loss. Always download backups locally before destroying or replacing the server (off-site S3 backup is a future improvement).

```bash
# Run an immediate backup on the server
make backup

# Download the latest backup to infra/backups/ (gitignored)
make backup-download

# Restore a backup (test on a non-production DB or after verifying the file):
make restore BACKUP_FILE=backups/docmind_YYYYMMDD_HHMMSS.sql.gz
```

To **verify a backup locally** without touching production:
```bash
gzip -t infra/backups/docmind_YYYYMMDD_HHMMSS.sql.gz   # Verify archive integrity
gzip -dc infra/backups/docmind_YYYYMMDD_HHMMSS.sql.gz | head -n 30  # Inspect SQL header
```

---

## 6. Updating & Destroying

- **Update DocMind** (`git pull` + rebuild):
  ```bash
  make update
  ```
- **Destroy all AWS resources** (stops EC2, EBS, and Elastic IP billing):
  ```bash
  make backup-download   # Save your database first!
  make destroy
  ```

---

## 7. Cost Explanation & Security Checklist

- **Costs:** `t3.small` (or `t3.medium`) EC2 hourly compute, 25 GB `gp3` EBS storage, Elastic IP hourly fee, outbound data transfer, and Gemini API usage. Always check current [AWS EC2 Pricing](https://aws.amazon.com/ec2/pricing/) rather than assuming free-tier coverage.
- **Security Checklist:**
  - [ ] Named IAM user with least-privilege policy (no `AdministratorAccess`, no `ec2:*`).
  - [ ] `my_ip_cidr` restricted to `/32` (never `0.0.0.0/0`).
  - [ ] IMDSv2 enforced (`http_tokens = "required"`), EBS root volume encrypted.
  - [ ] SSH password authentication and root login disabled.
  - [ ] Secrets stored only in encrypted `ansible-vault` (`vault.yml`), never in git or `.tfstate` committed to git.
  - [ ] `daily_question_limit_per_user` and optional `vault_registration_invite_code` set to protect your Gemini quota.
