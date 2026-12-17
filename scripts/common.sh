#!/usr/bin/env bash
# Shared helpers and color palette for F-IaNpanel scripts

FIAN_VERSION="1.0.0"
FIAN_DEFAULT_REPO="https://github.com/USERNAME/F-IaNpanel"
FIAN_DEFAULT_BRANCH="main"
FIAN_DEFAULT_INSTALL_DIR="/opt/f-ianpanel"

# Colors (Gold, Cyan, Green, Red) — no ASCII box-drawing
C_GOLD='\033[38;5;220m'
C_CYAN='\033[38;5;81m'
C_GREEN='\033[38;5;78m'
C_RED='\033[38;5;203m'
C_DIM='\033[38;5;244m'
C_BOLD='\033[1m'
C_RESET='\033[0m'

print_header() {
  echo ""
  echo -e "${C_GOLD}${C_BOLD}F-IaNpanel${C_RESET}"
  echo -e "${C_CYAN}Premium Hosting Management System${C_RESET}"
  echo -e "${C_DIM}Version ${FIAN_VERSION} | Installation Wizard${C_RESET}"
  echo ""
}

log_info()    { echo -e "${C_CYAN}[INFO]${C_RESET} $*"; }
log_step()    { echo -e "${C_GOLD}[STEP]${C_RESET} $*"; }
log_ok()      { echo -e "${C_GREEN}[ OK ]${C_RESET} $*"; }
log_warn()    { echo -e "${C_GOLD}[WARN]${C_RESET} $*"; }
log_error()   { echo -e "${C_RED}[ERR ]${C_RESET} $*" >&2; }

detect_os() {
  if [[ -f /etc/os-release ]]; then
    # shellcheck disable=SC1091
    source /etc/os-release
    echo "${NAME:-Linux} ${VERSION_ID:-}"
  else
    uname -srm
  fi
}

generate_secret() {
  if command -v openssl >/dev/null 2>&1; then
    openssl rand -hex 32
  else
    node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
  fi
}

generate_password() {
  if command -v openssl >/dev/null 2>&1; then
    openssl rand -base64 18 | tr -d '/+=' | cut -c1-16
  else
    node -e "console.log(require('crypto').randomBytes(12).toString('base64url'))"
  fi
}

check_node_runtime() {
  if ! command -v node >/dev/null 2>&1; then
    log_error "Node.js is not installed. Please install Node.js 18+ (20 LTS recommended)."
    return 1
  fi
  local major
  major="$(node -p "process.versions.node.split('.')[0]")"
  if (( major < 18 )); then
    log_error "Node.js v18+ is required. Detected: $(node -v)"
    return 1
  fi
  if ! command -v npm >/dev/null 2>&1; then
    log_error "npm is not installed."
    return 1
  fi
  log_ok "Node.js $(node -v) & npm $(npm -v) detected"
}
