#!/usr/bin/env bash
set -euo pipefail

# ============================================================
# F-IaNpanel Interactive Installation Wizard (VPS & Railway)
# One-line install:
#   bash <(curl -fsSL https://raw.githubusercontent.com/USERNAME/F-IaNpanel/main/install.sh)
# ============================================================

FIAN_REPO="${FIAN_REPO:-https://github.com/USERNAME/F-IaNpanel}"
FIAN_BRANCH="${FIAN_BRANCH:-main}"
INSTALL_DIR="${INSTALL_DIR:-/opt/f-ianpanel}"
FIAN_VERSION="1.0.0"

C_GOLD='\033[38;5;178m'
C_CYAN='\033[38;5;81m'
C_GREEN='\033[38;5;78m'
C_RED='\033[38;5;203m'
C_DIM='\033[38;5;244m'
C_BOLD='\033[1m'
C_RESET='\033[0m'

print_banner() {
  echo ""
  echo -e "${C_GOLD}${C_BOLD}F-IaNpanel${C_RESET}"
  echo -e "${C_CYAN}Premium Hosting Management System — Edisi Jawa Neo-Brutalism${C_RESET}"
  echo -e "${C_DIM}Version ${FIAN_VERSION} | Installation Wizard${C_RESET}"
  echo ""
}

log_info()  { echo -e "${C_CYAN}[INFO]${C_RESET} $*"; }
log_step()  { echo -e "${C_GOLD}[STEP]${C_RESET} $*"; }
log_ok()    { echo -e "${C_GREEN}[ OK ]${C_RESET} $*"; }
log_warn()  { echo -e "${C_GOLD}[WARN]${C_RESET} $*"; }
log_err()   { echo -e "${C_RED}[ERR ]${C_RESET} $*" >&2; }

check_requirements() {
  log_step "Checking operating system and runtime..."
  if [[ -f /etc/os-release ]]; then
    # shellcheck disable=SC1091
    source /etc/os-release
    log_info "Detected OS: ${NAME:-Linux} ${VERSION_ID:-}"
    if [[ "${ID:-}" == "ubuntu" && "${VERSION_ID:-}" != "24.04" ]]; then
      log_warn "Recommended OS is Ubuntu 24.04. Continuing on ${PRETTY_NAME:-Linux}."
    fi
  fi

  if ! command -v git >/dev/null 2>&1; then
    log_err "git is required. Install it with: apt-get update && apt-get install -y git curl"
    exit 1
  fi

  if ! command -v node >/dev/null 2>&1; then
    log_err "Node.js 18+ is required (20 LTS recommended)."
    exit 1
  fi

  local node_major
  node_major="$(node -p "process.versions.node.split('.')[0]")"
  if (( node_major < 18 )); then
    log_err "Node.js 18+ required. Found: $(node -v)"
    exit 1
  fi
  log_ok "Node.js $(node -v) & npm $(npm -v) ready"

  local parent_dir
  parent_dir="$(dirname "${INSTALL_DIR}")"
  if [[ ! -w "${parent_dir}" && "$(id -u)" -ne 0 ]]; then
    log_warn "No write permission to ${parent_dir}. Falling back to \$HOME/f-ianpanel"
    INSTALL_DIR="${HOME}/f-ianpanel"
  fi
}

prompt_admin_credentials() {
  echo ""
  log_step "Setup Akun Administrator Utama (Owner)"
  echo -e "${C_DIM}Masukkan kredensial admin untuk login ke F-IaNpanel di VPS Anda.${C_RESET}"
  echo ""

  while true; do
    read -r -p "Admin Username [admin]: " INPUT_ADMIN_USER
    INPUT_ADMIN_USER="${INPUT_ADMIN_USER:-admin}"
    if [[ "${INPUT_ADMIN_USER}" =~ ^[a-zA-Z0-9_.-]{3,32}$ ]]; then
      break
    fi
    log_err "Username harus 3-32 karakter (huruf, angka, titik, strip, underscore)."
  done

  read -r -p "Admin Email [admin@localhost.local]: " INPUT_ADMIN_EMAIL
  INPUT_ADMIN_EMAIL="${INPUT_ADMIN_EMAIL:-admin@localhost.local}"

  while true; do
    read -r -s -p "Admin Password (min 8 karakter): " INPUT_ADMIN_PASS
    echo ""
    if (( ${#INPUT_ADMIN_PASS} < 8 )); then
      log_err "Password terlalu pendek. Minimal 8 karakter."
      continue
    fi
    read -r -s -p "Konfirmasi Admin Password: " INPUT_ADMIN_PASS_CONFIRM
    echo ""
    if [[ "${INPUT_ADMIN_PASS}" != "${INPUT_ADMIN_PASS_CONFIRM}" ]]; then
      log_err "Konfirmasi password tidak cocok. Silakan ulangi."
      continue
    fi
    break
  done

  export FIAN_ADMIN_USER="${INPUT_ADMIN_USER}"
  export FIAN_ADMIN_EMAIL="${INPUT_ADMIN_EMAIL}"
  export FIAN_ADMIN_PASSWORD="${INPUT_ADMIN_PASS}"
  export FIAN_ADMIN_PROMPTED="1"
  echo ""
}

do_install() {
  check_requirements
  log_step "Target directory: ${INSTALL_DIR}"

  if [[ -d "${INSTALL_DIR}/.git" ]]; then
    log_info "Existing installation detected. Preserving user data and updating source..."
    cd "${INSTALL_DIR}"
    git fetch origin "${FIAN_BRANCH}"
    git reset --hard "origin/${FIAN_BRANCH}"
  else
    mkdir -p "${INSTALL_DIR}"
    if [[ -f "./package.json" && -d "./backend" && -d "./frontend" ]]; then
      log_info "Installing from local repository checkout..."
      cp -rn ./* "${INSTALL_DIR}/" 2>/dev/null || true
    else
      log_step "Cloning F-IaNpanel from ${FIAN_REPO} (${FIAN_BRANCH})..."
      git clone --depth 1 --branch "${FIAN_BRANCH}" "${FIAN_REPO}" "${INSTALL_DIR}"
    fi
  fi

  cd "${INSTALL_DIR}"
  mkdir -p data/projects data/backups data/logs

  log_step "Configuring secure environment variables..."
  chmod +x scripts/*.sh install.sh update.sh repair.sh uninstall.sh start.sh 2>/dev/null || true
  bash scripts/generate-env.sh "${INSTALL_DIR}/.env"

  log_step "Installing backend and frontend dependencies..."
  npm install --workspace=backend --no-audit --no-fund
  npm install --workspace=frontend --no-audit --no-fund

  log_step "Building production assets..."
  npm run build

  log_step "Initializing SQLite database and admin account..."
  local admin_exists
  admin_exists="$(node scripts/create-admin.mjs --check || echo "NO")"

  local admin_user="existing"
  if [[ "${admin_exists}" == "ADMIN_EXISTS" ]]; then
    log_ok "Existing database and admin account preserved"
  else
    prompt_admin_credentials
    local admin_output
    admin_output="$(node scripts/create-admin.mjs)"
    unset FIAN_ADMIN_PASSWORD INPUT_ADMIN_PASS INPUT_ADMIN_PASS_CONFIRM
    if [[ "${admin_output}" == ADMIN_CREATED:* ]]; then
      admin_user="$(echo "${admin_output}" | cut -d: -f2)"
      log_ok "Admin account '${admin_user}' berhasil dibuat dengan password ter-hash (bcrypt)"
    fi
  fi

  local listen_port="${PORT:-3000}"
  local railway_domain="${RAILWAY_PUBLIC_DOMAIN:-Not set}"
  local panel_url="http://localhost:${listen_port}"
  if [[ -n "${RAILWAY_PUBLIC_DOMAIN:-}" ]]; then
    panel_url="https://${RAILWAY_PUBLIC_DOMAIN}"
  fi

  echo ""
  echo -e "${C_GREEN}${C_BOLD}Installation Complete${C_RESET}"
  echo -e "${C_DIM}Panel Name          :${C_RESET} F-IaNpanel"
  echo -e "${C_DIM}Installation Status :${C_RESET} ${C_GREEN}Installed${C_RESET}"
  echo -e "${C_DIM}Panel URL           :${C_RESET} ${C_CYAN}${panel_url}${C_RESET}"
  echo -e "${C_DIM}Railway Domain      :${C_RESET} ${railway_domain}"
  echo -e "${C_DIM}Listening Port      :${C_RESET} ${listen_port}"
  echo -e "${C_DIM}Admin Username      :${C_RESET} ${admin_user}"
  echo -e "${C_DIM}Password Storage    :${C_RESET} Hashed (bcrypt cost 12 — tidak disimpan plaintext)"
  echo -e "${C_DIM}Database Status     :${C_RESET} ${C_GREEN}Initialized (SQLite WAL)${C_RESET}"
  echo -e "${C_DIM}Start Command       :${C_RESET} cd ${INSTALL_DIR} && bash start.sh"
  echo -e "${C_GOLD}Note:${C_RESET} Railway containers without a persistent Volume use ephemeral storage."
  echo ""
}

print_banner
echo -e "${C_GOLD}F-IaNpanel Installation Wizard${C_RESET}"
echo -e "  ${C_CYAN}[1]${C_RESET} Install F-IaNpanel"
echo -e "  ${C_CYAN}[2]${C_RESET} Update F-IaNpanel"
echo -e "  ${C_CYAN}[3]${C_RESET} Repair Installation"
echo -e "  ${C_CYAN}[4]${C_RESET} Uninstall F-IaNpanel"
echo -e "  ${C_CYAN}[5]${C_RESET} Exit"
echo ""

read -r -p "Select an option [1-5]: " choice
echo ""

case "${choice}" in
  1)
    do_install
    ;;
  2)
    if [[ -f "${INSTALL_DIR}/update.sh" ]]; then
      bash "${INSTALL_DIR}/update.sh"
    else
      log_err "F-IaNpanel is not installed at ${INSTALL_DIR}"
      exit 1
    fi
    ;;
  3)
    if [[ -f "${INSTALL_DIR}/repair.sh" ]]; then
      bash "${INSTALL_DIR}/repair.sh"
    else
      log_err "F-IaNpanel is not installed at ${INSTALL_DIR}"
      exit 1
    fi
    ;;
  4)
    if [[ -f "${INSTALL_DIR}/uninstall.sh" ]]; then
      bash "${INSTALL_DIR}/uninstall.sh"
    else
      log_err "F-IaNpanel is not installed at ${INSTALL_DIR}"
      exit 1
    fi
    ;;
  5)
    log_info "Exited F-IaNpanel Installation Wizard."
    exit 0
    ;;
  *)
    log_err "Invalid option selected."
    exit 1
    ;;
esac
