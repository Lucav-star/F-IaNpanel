#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck disable=SC1091
source "${SCRIPT_DIR}/scripts/common.sh"

APP_DIR="${INSTALL_DIR:-${SCRIPT_DIR}}"
BRANCH="${FIAN_BRANCH:-main}"

print_header
log_step "Starting safe update in ${APP_DIR}..."

cd "${APP_DIR}"
check_node_runtime

# Backup SQLite database before updating
if [[ -f "data/f-ianpanel.db" ]]; then
  mkdir -p data/backups
  BACKUP_FILE="data/backups/f-ianpanel-$(date +%Y%m%d_%H%M%S).db"
  cp "data/f-ianpanel.db" "${BACKUP_FILE}"
  log_ok "Database backed up to ${BACKUP_FILE}"
fi

# Fetch latest source code without touching .env or data/
if [[ -d ".git" ]]; then
  log_step "Fetching latest changes from origin/${BRANCH}..."
  git fetch origin "${BRANCH}"
  git pull --ff-only origin "${BRANCH}" || {
    log_warn "Fast-forward pull not possible; resetting tracked code while keeping data/ and .env"
    git reset --hard "origin/${BRANCH}"
  }
else
  log_warn "Not a git repository — skipping git pull and rebuilding local code."
fi

log_step "Updating dependencies..."
npm install --workspace=backend --no-audit --no-fund
npm install --workspace=frontend --no-audit --no-fund

log_step "Rebuilding frontend and backend..."
npm run build

log_ok "F-IaNpanel updated successfully."
log_info "Preserved: SQLite database, Admin account, Project files, .env secrets, and Panel config."
log_info "Restart the running process (bash start.sh) to apply the new build."
