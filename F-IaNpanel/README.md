# F-IaNpanel

**Premium Telegram Bot & API Hosting Management Panel**

F-IaNpanel is a full-stack hosting management platform designed to run, monitor, organize, and isolate **Telegram bots** (Node.js / Python) and **REST APIs** (Express.js / Fastify / Flask / FastAPI) on **Ubuntu 24.04** and **Railway Containers** — without requiring Docker or `systemd`.

---

## Features

- **Luxury Dark UI**: Obsidian Black, Metallic Gold, and Champagne Gold design system built with React, TypeScript, Tailwind CSS, Framer Motion, Lucide Icons, and Recharts.
- **Dashboard Overview**: Live CPU, RAM, Disk, Network I/O, active process counts, uptime, recent audit activities, and streaming resource charts.
- **Telegram Bot Manager**: Separate OS child processes per bot, Node.js & Python support, Start/Stop/Restart, auto-restart on crash with exponential backoff, encrypted environment variables, dependency installation (`npm install` / `pip3 install`).
- **API Hosting Manager**: Express.js, Fastify, Flask, and FastAPI support with automatic port allocation, public URL management, HTTP health checks, response status analytics, and request logs.
- **Sandboxed File Manager**: Browse, search, create files/folders, browser code editor, upload, download, and safe ZIP extraction with Zip Slip & path traversal protection.
- **Realtime Console**: Authenticated WebSocket streaming of real `stdout`/`stderr` output, timestamped logs, error highlighting, auto-scroll, copy, and clear.
- **Monitoring System**: Real host metrics from Node `os`, `/proc/net/dev`, and `df -k` persisted in SQLite for historical charts (15m, 1h, 6h, 24h).
- **Authentication & RBAC**: Bcrypt password hashing, JWT sessions (HTTP-only cookie + Bearer), `owner`, `admin`, and `user` roles, and audit logs.
- **Pterodactyl-Style CLI Installer**: Interactive `install.sh`, `update.sh`, `repair.sh`, `uninstall.sh`, and `start.sh`.

---

## Quick Installation (One-Line Wizard)

Replace `USERNAME` with your GitHub username:

```bash
bash <(curl -fsSL https://raw.githubusercontent.com/USERNAME/F-IaNpanel/main/install.sh)
```

Interactive menu options:
- `[1]` Install F-IaNpanel (installs to `/opt/f-ianpanel` or `$HOME/f-ianpanel`)
- `[2]` Update F-IaNpanel (backs up SQLite database, preserves all user data)
- `[3]` Repair Installation (reinstalls dependencies, rebuilds, verifies DB integrity)
- `[4]` Uninstall F-IaNpanel (explicit confirmation required before deleting user data)
- `[5]` Exit

---

## GitHub Setup

1. Create a repository named `F-IaNpanel` on GitHub (`main` branch).
2. Push this project:

```bash
git init
git branch -M main
git add .
git commit -m "Initial F-IaNpanel release"
git remote add origin https://github.com/USERNAME/F-IaNpanel.git
git push -u origin main
```

3. Update `FIAN_REPO` in `.env.example`, `install.sh`, and `scripts/common.sh` if using a custom fork URL.

---

## Railway Deployment

1. Connect your GitHub repository to a new **Railway Service**.
2. Railway automatically detects `railway.json`:
   - Build Command: `npm install --workspace=backend && npm install --workspace=frontend && npm run build`
   - Start Command: `bash start.sh`
   - Healthcheck Path: `/api/health`
3. Add required Environment Variables in the Railway dashboard (see below).
4. Railway injects `PORT` and `RAILWAY_PUBLIC_DOMAIN` automatically; F-IaNpanel binds to `0.0.0.0:$PORT`.

> **Important Ephemeral Filesystem Notice:**
> On Railway containers without a persistent Volume, the filesystem is **ephemeral**. Your SQLite database (`data/f-ianpanel.db`), uploaded project files (`data/projects/`), and logs may be lost whenever the container is redeployed or replaced. Child processes (bots/APIs) also stop when the container stops. Attach a Railway Volume mounted at `/app/data` (or configure `DATA_DIR`) if you require persistence across deployments.

---

## Environment Variables

Copy `.env.example` to `.env` (or let `install.sh` generate it automatically with secure random secrets):

| Variable | Description | Default |
|---|---|---|
| `PORT` | HTTP/WS listening port (auto-set by Railway) | `3000` |
| `JWT_SECRET` | Random hex secret for signing JWT sessions | auto-generated |
| `SESSION_SECRET` | Random hex secret for session cookies | auto-generated |
| `ENCRYPTION_KEY` | Key for AES-256-GCM encryption of project env vars | auto-generated |
| `DATA_DIR` | Root directory for SQLite DB, projects, backups, logs | `./data` |
| `MAX_UPLOAD_SIZE_MB` | Maximum file / ZIP upload size | `50` |
| `MAX_TOTAL_PROCESSES` | Concurrent managed child processes cap | `25` |
| `API_PORT_START` / `END` | Auto-allocated port range for hosted APIs | `3100`–`3999` |
| `ALLOW_PUBLIC_REGISTRATION` | Allow additional users to self-register | `false` |

---

## Update, Repair & Uninstall

- **Update** (preserves database, admin account, project files, `.env`):
  ```bash
  ./update.sh
  ```
- **Repair** (checks runtime, `.env`, dependencies, rebuilds, checks SQLite integrity):
  ```bash
  ./repair.sh
  ```
- **Uninstall** (prompts before removing code, config, or data):
  ```bash
  ./uninstall.sh
  ```

---

## Security Notes

- Passwords are hashed with **bcrypt** (cost factor 12).
- Project environment variables are encrypted at rest with **AES-256-GCM** and masked in API responses.
- Panel secrets (`JWT_SECRET`, `ENCRYPTION_KEY`, etc.) are **never** injected into managed bot/API child processes.
- All file manager operations are strictly jailed inside `data/projects/<projectId>` with path traversal and symlink escape protection.
- ZIP uploads verify magic bytes (`PK`), enforce entry count and uncompressed size caps, and reject Zip Slip paths.
- Start commands are validated against an allowlist of runtimes (`node`, `npm`, `npx`, `python`, `python3`, `uvicorn`, `gunicorn`, `flask`) and reject shell injection operators.
- WebSocket connections require a valid JWT token and verify project ownership/RBAC before streaming logs.

---

## Troubleshooting

- **First Login / Admin Account**: If you started the server manually without `install.sh`, visit the panel URL — the first registration automatically initializes the `owner` account. If you used `install.sh`, use the randomly generated one-time password printed at the end of installation.
- **Health Check Failing**: Confirm the server listens on `0.0.0.0:$PORT` and run `bash scripts/health-check.sh`.
- **Port Already in Use**: Set a different `PORT` environment variable or adjust `API_PORT_START`/`API_PORT_END`.
