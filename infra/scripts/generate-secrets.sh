#!/usr/bin/env bash
set -euo pipefail

# Generate strong random secrets using hex characters only (0-9, a-f).
# Replace the CHANGE_ME_run_generate-secrets.sh placeholders in vault.yml with these values.
# Hex satisfies ^[A-Za-z0-9]+$ and avoids special characters like @, :, /, ?, or #
# that break DATABASE_URL parsing:
# - POSTGRES_PW: 32 hex chars (>= 24 required)
# - JWT_SECRET:  64 hex chars (>= 48 required)

POSTGRES_PW="$(openssl rand -hex 16)"
JWT_SECRET="$(openssl rand -hex 32)"

cat <<EOF
Generated hex-only secrets (paste into infra/ansible/group_vars/all/vault.yml):

vault_postgres_password: "${POSTGRES_PW}"
vault_jwt_secret_key: "${JWT_SECRET}"
EOF
