# Use the account's default VPC for a single-instance deployment to avoid
# unnecessary NAT/IGW/route-table boilerplate while isolating ports via Security Group.
data "aws_vpc" "default" {
  default = true
}

data "aws_subnets" "default" {
  filter {
    name   = "vpc-id"
    values = [data.aws_vpc.default.id]
  }
}

data "aws_ami" "ubuntu" {
  most_recent = true
  owners      = ["099720109477"] # Canonical

  filter {
    name   = "name"
    values = ["ubuntu/images/hvm-ssd-gp3/ubuntu-noble-24.04-amd64-server-*"]
  }

  filter {
    name   = "virtualization-type"
    values = ["hvm"]
  }

  filter {
    name   = "architecture"
    values = ["x86_64"]
  }
}

resource "aws_key_pair" "docmind" {
  key_name   = var.key_name
  public_key = file(pathexpand(var.ssh_public_key_path))
}

resource "aws_security_group" "docmind" {
  name        = "docmind-sg"
  description = "Allow SSH from my IP only, plus HTTP and HTTPS from anywhere"
  vpc_id      = data.aws_vpc.default.id

  ingress {
    description = "SSH from operator IP only"
    from_port   = 22
    to_port     = 22
    protocol    = "tcp"
    cidr_blocks = [var.my_ip_cidr]
  }

  ingress {
    description = "HTTP for Caddy / ACME challenge"
    from_port   = 80
    to_port     = 80
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }

  ingress {
    description = "HTTPS for Caddy"
    from_port   = 443
    to_port     = 443
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }

  egress {
    description = "Allow all outbound traffic"
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }

  tags = {
    Name = "docmind-sg"
  }
}

resource "aws_instance" "docmind" {
  ami                         = var.ami_id != "" ? var.ami_id : data.aws_ami.ubuntu.id
  instance_type               = var.instance_type
  subnet_id                   = sort(data.aws_subnets.default.ids)[0]
  vpc_security_group_ids      = [aws_security_group.docmind.id]
  key_name                    = aws_key_pair.docmind.key_name
  associate_public_ip_address = true

  root_block_device {
    volume_type           = "gp3"
    volume_size           = var.root_volume_size_gb
    encrypted             = true
    delete_on_termination = true
  }

  # Enforce IMDSv2 to protect instance metadata from SSRF.
  # hop_limit = 1 prevents Docker containers on bridge networks from reaching IMDSv2.
  metadata_options {
    http_endpoint               = "enabled"
    http_tokens                 = "required"
    http_put_response_hop_limit = 1
  }

  # Never replace the running EC2 instance automatically when Canonical publishes
  # a newer Ubuntu 24.04 AMI, as replacing the instance would wipe local Docker volumes.
  # To upgrade deliberately, set var.ami_id and taint/replace intentionally after backing up.
  lifecycle {
    ignore_changes = [ami]
  }

  tags = {
    Name = "docmind-prod"
  }
}

resource "aws_eip" "docmind" {
  domain = "vpc"

  tags = {
    Name = "docmind-eip"
  }
}

resource "aws_eip_association" "docmind" {
  instance_id   = aws_instance.docmind.id
  allocation_id = aws_eip.docmind.id
}

resource "aws_budgets_budget" "monthly" {
  count = var.enable_budget_alert ? 1 : 0

  name         = "docmind-monthly-budget"
  budget_type  = "COST"
  limit_amount = tostring(var.budget_limit_usd)
  limit_unit   = "USD"
  time_unit    = "MONTHLY"

  notification {
    comparison_operator        = "GREATER_THAN"
    threshold                  = 50
    threshold_type             = "PERCENTAGE"
    notification_type          = "ACTUAL"
    subscriber_email_addresses = [var.budget_alert_email]
  }

  notification {
    comparison_operator        = "GREATER_THAN"
    threshold                  = 80
    threshold_type             = "PERCENTAGE"
    notification_type          = "ACTUAL"
    subscriber_email_addresses = [var.budget_alert_email]
  }
}
