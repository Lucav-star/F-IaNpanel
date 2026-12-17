#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck disable=SC1091
source "${SCRIPT_DIR}/common.sh"

TARGET_ENV="${1:-.env}"
LISTEN_PORT="${PORT:-3000}"

if [[ -f "${TARGET_ENV}" ]]; then
  log_info "Existing ${TARGET_ENV} detected — preserving existing secrets and configuration."
  exit 0
fi

JWT_SECRET="$(generate_secret)"
SESSION_SECRET="$(generate_secret)"
ENCRYPTION_KEY="$(generate_secret)"

cat > "${TARGET_ENV}" <<EOF
NODE_ENV=production
PORT=${LISTEN_PORT}
HOST=0.0.0.0
PUBLIC_URL=${RAILWAY_PUBLIC_DOMAIN:+https://${RAILWAY_PUBLIC_DOMAIN}}

JWT_SECRET=${JWT_SECRET}
SESSION_SECRET=${SESSION_SECRET}
ENCRYPTION_KEY=${ENCRYPTION_KEY}
JWT_EXPIRES_IN=24h

DATA_DIR=./data
SQLITE_PATH=./data/f-ianpanel.db
PROJECTS_DIR=./data/projects
BACKUP_DIR=./data/backups
LOGS_DIR=./data/logs

MAX_UPLOAD_SIZE_MB=50
MAX_PROJECTS_PER_USER=10
MAX_TOTAL_PROCESSES=25
API_PORT_START=3100
API_PORT_END=3999

METRICS_INTERVAL_MS=5000
METRICS_RETENTION_HOURS=24
ALLOW_PUBLIC_REGISTRATION=false
RATE_LIMIT_WINDOW_MS=60000
RATE_LIMIT_MAX=180
AUTH_RATE_LIMIT_MAX=15

FIAN_REPO=${FIAN_REPO:-${FIAN_DEFAULT_REPO}}
FIAN_BRANCH=${FIAN_BRANCH:-${FIAN_DEFAULT_BRANCH}}
INSTALL_DIR=${INSTALL_DIR:-${FIAN_DEFAULT_INSTALL_DIR}}
EOF

chmod 600 "${TARGET_ENV}"
log_ok "Generated secure environment configuration at ${TARGET_ENV}"
