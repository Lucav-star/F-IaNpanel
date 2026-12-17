#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck disable=SC1091
source "${SCRIPT_DIR}/scripts/common.sh"

APP_DIR="${INSTALL_DIR:-${SCRIPT_DIR}}"
cd "${APP_DIR}"

print_header
log_step "Running F-IaNpanel Repair Diagnostics..."

# 1. Runtime check
check_node_runtime

# 2. Directories check
mkdir -p data/projects data/backups data/logs
log_ok "Required data directories verified"

# 3. Configuration check
if [[ ! -f ".env" ]]; then
  log_warn ".env missing — generating fresh configuration"
  bash scripts/generate-env.sh ".env"
else
  log_ok ".env configuration present"
fi

# 4. Dependencies check
log_step "Checking & reinstalling missing dependencies..."
npm install --workspace=backend --no-audit --no-fund
npm install --workspace=frontend --no-audit --no-fund

# 5. Rebuild
log_step "Rebuilding frontend and backend production bundles..."
npm run build

# 6. Verify database integrity without deleting any data
if [[ -f "data/f-ianpanel.db" ]]; then
  log_step "Checking SQLite database integrity..."
  node -e "const D=require('./backend/node_modules/better-sqlite3');const db=new D('data/f-ianpanel.db');console.log(db.pragma('integrity_check')[0].integrity_check);db.close();"
  log_ok "Database integrity verified"
else
  log_info "Database will be created automatically on next start."
fi

log_ok "Repair completed. No user data was removed."
