#!/usr/bin/env bash
set -euo pipefail

PORT_CHECK="${PORT:-3000}"
URL="http://127.0.0.1:${PORT_CHECK}/api/health"
RETRIES="${1:-15}"

for (( i=1; i<=RETRIES; i++ )); do
  if command -v curl >/dev/null 2>&1; then
    if curl -fsS --max-time 3 "${URL}" >/dev/null 2>&1; then
      echo "healthy"
      exit 0
    fi
  elif command -v node >/dev/null 2>&1; then
    if node -e "fetch('${URL}').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))" 2>/dev/null; then
      echo "healthy"
      exit 0
    fi
  fi
  sleep 1
done

echo "unhealthy"
exit 1
