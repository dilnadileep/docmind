variable "aws_region" {
  description = "AWS region to deploy DocMind into."
  type        = string
  default     = "ap-south-1"
}

variable "aws_profile" {
  description = "Optional AWS CLI named profile (leave empty to use environment/default profile)."
  type        = string
  default     = ""
}

variable "my_ip_cidr" {
  description = "Your public IP in CIDR notation for SSH access (e.g. 203.0.113.10/32). Never 0.0.0.0/0."
  type        = string

  validation {
    condition = (
      can(cidrhost(var.my_ip_cidr, 0)) &&
      var.my_ip_cidr != "0.0.0.0/0" &&
      var.my_ip_cidr != "::/0" &&
      tonumber(split("/", var.my_ip_cidr)[1]) >= 24
    )
    error_message = "my_ip_cidr must be a valid CIDR block with prefix length >= 24 (e.g. /32) and must NOT be 0.0.0.0/0 or ::/0."
  }
}

variable "ssh_public_key_path" {
  description = "Path to your SSH public key file (.pub). Private keys must never be passed to Terraform."
  type        = string
}

variable "key_name" {
  description = "Name for the AWS EC2 key pair."
  type        = string
  default     = "docmind-key"
}

variable "instance_type" {
  description = "EC2 instance type. Default t3.small (2 GB RAM + 2 GB swap); t3.medium (4 GB RAM) is the safer choice for FastEmbed."
  type        = string
  default     = "t3.small"
}

variable "ami_id" {
  description = "Optional explicit Ubuntu 24.04 AMI ID. Leave empty to use the latest Ubuntu 24.04 LTS AMI on initial creation."
  type        = string
  default     = ""
}

variable "root_volume_size_gb" {
  description = "Root EBS volume size in GB (gp3, encrypted)."
  type        = number
  default     = 25
}

variable "enable_budget_alert" {
  description = "Whether to create an AWS Budgets monthly cost alert (requires budgets IAM permissions)."
  type        = bool
  default     = false
}

variable "budget_limit_usd" {
  description = "Monthly AWS cost budget limit in USD (used when enable_budget_alert is true)."
  type        = number
  default     = 15
}

variable "budget_alert_email" {
  description = "Email address for 50% and 80% budget alerts (required when enable_budget_alert is true)."
  type        = string
  default     = ""

  validation {
    condition     = !var.enable_budget_alert || length(trimspace(var.budget_alert_email)) > 3
    error_message = "budget_alert_email must be provided when enable_budget_alert is true."
  }
}
