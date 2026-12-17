#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "${SCRIPT_DIR}"

export NODE_ENV="${NODE_ENV:-production}"
export PORT="${PORT:-3000}"

# Ensure required runtime directories exist (no systemd / Docker required)
mkdir -p data/projects data/backups data/logs

# Load .env if present without overriding Railway-injected PORT
if [[ -f ".env" ]]; then
  RAILWAY_PORT_OVERRIDE="${PORT:-}"
  set -a
  # shellcheck disable=SC1091
  source .env
  set +a
  if [[ -n "${RAILWAY_PORT_OVERRIDE}" ]]; then
    export PORT="${RAILWAY_PORT_OVERRIDE}"
  fi
fi

# Build automatically if dist is missing
if [[ ! -f "backend/dist/index.js" ]]; then
  echo "[F-IaNpanel] backend/dist/index.js not found — running build..."
  npm run build
fi

echo "[F-IaNpanel] Starting production server on port ${PORT}..."
echo "[F-IaNpanel] Note: Container restarts terminate managed child processes until restarted."

# Replace shell with node process so SIGTERM/SIGINT propagate directly for graceful shutdown
exec node backend/dist/index.js
