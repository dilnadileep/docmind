TF_DIR := terraform
ANSIBLE_DIR := ansible
APP_DIR ?= /opt/docmind
BACKUP_DIR ?= /var/backups/docmind
DOMAIN ?=

.PHONY: help init plan apply deploy destroy ssh logs backup backup-download restore update smoke-test

help:
	@echo "Targets: init, plan, apply, deploy, destroy, ssh, logs, backup, backup-download, restore, update, smoke-test"

init:
	terraform -chdir=$(TF_DIR) init

plan:
	terraform -chdir=$(TF_DIR) plan -out=terraform.tfplan

# Always plan to a file and apply that exact reviewed plan.
apply:
	terraform -chdir=$(TF_DIR) plan -out=terraform.tfplan
	terraform -chdir=$(TF_DIR) apply terraform.tfplan

deploy:
	cd $(ANSIBLE_DIR) && ansible-playbook site.yml --ask-vault-pass

destroy:
	terraform -chdir=$(TF_DIR) destroy

ssh:
	@$$(terraform -chdir=$(TF_DIR) output -raw ssh_command)

logs:
	@$$(terraform -chdir=$(TF_DIR) output -raw ssh_command) "cd $(APP_DIR) && docker compose -f docker-compose.prod.yml logs -f --tail=100"

backup:
	@$$(terraform -chdir=$(TF_DIR) output -raw ssh_command) "sudo /usr/local/bin/docmind-backup.sh && sudo ls -lh $(BACKUP_DIR)"

backup-download:
	@mkdir -p backups
	@IP=$$(terraform -chdir=$(TF_DIR) output -raw public_ip); \
	KEY=$$(grep -E '^\s*ssh_public_key_path\s*=' $(TF_DIR)/terraform.tfvars | sed -E 's/.*=\s*"([^"]+)".*/\1/' | sed 's/\.pub$$//'); \
	LATEST=$$($$(terraform -chdir=$(TF_DIR) output -raw ssh_command) "sudo ls -1t $(BACKUP_DIR)/docmind_*.sql.gz | head -n 1"); \
	echo "Downloading $$LATEST to backups/..."; \
	$$(terraform -chdir=$(TF_DIR) output -raw ssh_command) "sudo cat $$LATEST" > "backups/$$(basename $$LATEST)"

restore:
	@test -n "$(BACKUP_FILE)" || (echo "Usage: make restore BACKUP_FILE=backups/docmind_YYYYMMDD_HHMMSS.sql.gz" && exit 1)
	@echo "Restoring $(BACKUP_FILE) to docmind-postgres-prod..."
	@gzip -dc "$(BACKUP_FILE)" | $$(terraform -chdir=$(TF_DIR) output -raw ssh_command) "docker exec -i docmind-postgres-prod psql -U docmind -d docmind"

update:
	@$$(terraform -chdir=$(TF_DIR) output -raw ssh_command) "cd $(APP_DIR) && git pull && docker compose -f docker-compose.prod.yml --env-file .env.production up -d --build"

smoke-test:
	@IP=$$(terraform -chdir=$(TF_DIR) output -raw public_ip); \
	if [ -n "$(DOMAIN)" ] && [ "$(DOMAIN)" != ":80" ]; then \
		URL="https://$(DOMAIN)/health"; \
	else \
		URL="http://$${IP}/health"; \
	fi; \
	echo "Checking $$URL ..."; \
	curl -fsS "$$URL" && echo ""
