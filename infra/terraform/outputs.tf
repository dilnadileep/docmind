locals {
  ssh_private_key_hint = replace(var.ssh_public_key_path, "/\\.pub$/", "")
  ansible_inventory_content = templatefile("${path.module}/templates/hosts.ini.tftpl", {
    public_ip            = aws_eip.docmind.public_ip
    ssh_private_key_path = local.ssh_private_key_hint
  })
}

resource "local_file" "ansible_inventory" {
  content         = local.ansible_inventory_content
  filename        = "${path.module}/../ansible/inventory/hosts.ini"
  file_permission = "0644"
}

output "public_ip" {
  description = "Elastic IP address of the DocMind EC2 instance."
  value       = aws_eip.docmind.public_ip
}

output "ssh_command" {
  description = "SSH command to connect to the DocMind server."
  value       = "ssh -i ${local.ssh_private_key_hint} ubuntu@${aws_eip.docmind.public_ip}"
}

output "ansible_inventory" {
  description = "Generated Ansible inventory snippet."
  value       = local.ansible_inventory_content
}
