#!/bin/sh
set -eu

PB_DIR="/workspace/pocketbase-bin"
PB_BIN="${PB_DIR}/pocketbase"
PB_DATA="${PB_DIR}/pb_data"
PB_HOOKS="${PB_DIR}/pb_hooks"
LOG_DIR="/workspace/logs"

mkdir -p "${PB_DATA}" "${LOG_DIR}"

export VIBEX_APP_ID="${VIBEX_APP_ID:-app-97b9c39d5cc44f92868206b9027e648c}"
# Keep Go/Goja memory safely inside 512MB Render Free container limit (leave ~250MB headroom for Nginx + Python + OS)
export GOMEMLIMIT="${GOMEMLIMIT:-260MiB}"
export GOGC="${GOGC:-40}"
PB_HOOKS_POOL="${PB_HOOKS_POOL:-4}"

# Restore SQLite DB from GitHub Private Repo backup before PocketBase starts (prevents data loss on Render Free)
if [ -f /usr/local/bin/pb_sync.py ]; then
  python3 /usr/local/bin/pb_sync.py restore || true
fi

# Optional: auto-create/update PocketBase superuser if env vars are provided
if [ -n "${PB_ADMIN_EMAIL:-}" ] && [ -n "${PB_ADMIN_PASSWORD:-}" ]; then
  echo "[entrypoint] Ensuring PocketBase superuser: ${PB_ADMIN_EMAIL}"
  "${PB_BIN}" superuser upsert "${PB_ADMIN_EMAIL}" "${PB_ADMIN_PASSWORD}" --dir="${PB_DATA}" || true
fi

echo "[entrypoint] Starting PocketBase on 127.0.0.1:7000 (hooksPool=${PB_HOOKS_POOL}, GOMEMLIMIT=${GOMEMLIMIT})..."
"${PB_BIN}" serve \
  --http=127.0.0.1:7000 \
  --dir="${PB_DATA}" \
  --hooksDir="${PB_HOOKS}" \
  --hooksPool="${PB_HOOKS_POOL}" &
PB_PID=$!

# Wait for PocketBase to become healthy
READY=0
for i in $(seq 1 30); do
  if ! kill -0 "${PB_PID}" 2>/dev/null; then
    echo "[entrypoint] PocketBase exited unexpectedly!" >&2
    exit 1
  fi
  if curl -fsS http://127.0.0.1:7000/api/health >/dev/null 2>&1; then
    READY=1
    break
  fi
  sleep 1
done

if [ "${READY}" -ne 1 ]; then
  echo "[entrypoint] PocketBase health check timed out!" >&2
  exit 1
fi
echo "[entrypoint] PocketBase is healthy."

# Start video reconcile background daemon if present
RECONCILE_PID=""
if [ -f "${PB_HOOKS}/video_reconcile_svc.py" ]; then
  echo "[entrypoint] Starting video_reconcile_svc.py..."
  python3 "${PB_HOOKS}/video_reconcile_svc.py" &
  RECONCILE_PID=$!
fi

# Start SQLite cloud backup watcher if configured
SYNC_PID=""
if [ -f /usr/local/bin/pb_sync.py ] && [ -n "${PB_BACKUP_GITHUB_REPO:-}" ] && [ -n "${PB_BACKUP_GITHUB_TOKEN:-}" ]; then
  echo "[entrypoint] Starting pb_sync.py watcher..."
  python3 /usr/local/bin/pb_sync.py watch &
  SYNC_PID=$!
fi

cleanup() {
  echo "[entrypoint] Shutting down gracefully..."
  if [ -n "${SYNC_PID}" ]; then
    kill "${SYNC_PID}" 2>/dev/null || true
  fi
  if [ -f /usr/local/bin/pb_sync.py ]; then
    python3 /usr/local/bin/pb_sync.py backup || true
  fi
  if [ -n "${RECONCILE_PID}" ]; then
    kill "${RECONCILE_PID}" 2>/dev/null || true
  fi
  kill "${PB_PID}" 2>/dev/null || true
  wait "${PB_PID}" 2>/dev/null || true
}
trap cleanup TERM INT

echo "[entrypoint] Starting Nginx on :8080..."
nginx -g "daemon off;" &
NGINX_PID=$!

# Exit if either Nginx or PocketBase stops
wait -n "${NGINX_PID}" "${PB_PID}" 2>/dev/null || wait "${NGINX_PID}"
cleanup
