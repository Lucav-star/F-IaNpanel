#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck disable=SC1091
source "${SCRIPT_DIR}/scripts/common.sh"

APP_DIR="${INSTALL_DIR:-${SCRIPT_DIR}}"

print_header
echo -e "${C_GOLD}Uninstall F-IaNpanel${C_RESET}"
echo -e "  ${C_CYAN}[1]${C_RESET} Remove Application Only (keep .env & data/)"
echo -e "  ${C_CYAN}[2]${C_RESET} Remove Application and Configuration (keep data/)"
echo -e "  ${C_CYAN}[3]${C_RESET} Remove Application, Configuration, and User Data"
echo -e "  ${C_CYAN}[4]${C_RESET} Cancel"
echo ""

read -r -p "Select an option [1-4]: " opt

case "${opt}" in
  1)
    read -r -p "Confirm removing application code from ${APP_DIR}? [yes/NO]: " confirm
    [[ "${confirm}" == "yes" ]] || { log_info "Cancelled."; exit 0; }
    rm -rf "${APP_DIR}/backend" "${APP_DIR}/frontend" "${APP_DIR}/shared" "${APP_DIR}/node_modules"
    log_ok "Application files removed. Configuration (.env) and data/ preserved."
    ;;
  2)
    read -r -p "Confirm removing application code and .env from ${APP_DIR}? [yes/NO]: " confirm
    [[ "${confirm}" == "yes" ]] || { log_info "Cancelled."; exit 0; }
    rm -rf "${APP_DIR}/backend" "${APP_DIR}/frontend" "${APP_DIR}/shared" "${APP_DIR}/node_modules" "${APP_DIR}/.env"
    log_ok "Application and configuration removed. User data/ preserved."
    ;;
  3)
    log_warn "THIS WILL PERMANENTLY DELETE ALL PROJECTS, BOTS, AND THE SQLITE DATABASE."
    read -r -p "Type DELETE to confirm full removal of ${APP_DIR}: " confirm
    [[ "${confirm}" == "DELETE" ]] || { log_info "Cancelled. No data removed."; exit 0; }
    rm -rf "${APP_DIR}"
    log_ok "F-IaNpanel, configuration, and user data permanently removed."
    ;;
  4)
    log_info "Uninstall cancelled."
    exit 0
    ;;
  *)
    log_error "Invalid option."
    exit 1
    ;;
esac
