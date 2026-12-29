#!/usr/bin/env bash
# Scheduled member and subscriber email. Safe to run again: nothing is sent twice.
#
# Usage: bash backend/scripts/run-lifecycle.sh follow-alerts|weekly|win-back|weekly-funnel|index-now
#
# Cron (UTC):
#   */5 * * * *  APP_DIR=/opt/kensigline bash /opt/kensigline/backend/scripts/run-lifecycle.sh follow-alerts
#   0 13 * * *   APP_DIR=/opt/kensigline bash /opt/kensigline/backend/scripts/run-lifecycle.sh weekly
#   0 15 * * *   APP_DIR=/opt/kensigline bash /opt/kensigline/backend/scripts/run-lifecycle.sh win-back
#   0 7 * * 1    APP_DIR=/opt/kensigline bash /opt/kensigline/backend/scripts/run-lifecycle.sh weekly-funnel
#   30 6 * * *   APP_DIR=/opt/kensigline bash /opt/kensigline/backend/scripts/run-lifecycle.sh index-now
set -euo pipefail

JOB="${1:?job name required}"
case "$JOB" in follow-alerts|weekly|win-back|weekly-funnel|index-now) ;; *) echo "unknown job: $JOB" >&2; exit 2 ;; esac

APP_DIR="${APP_DIR:-/opt/kensigline}"
LOG_DIR="${LOG_DIR:-/var/log/kensigline}"
# One file a day: follow-alerts runs every five minutes.
LOG_FILE="${LOG_DIR}/lifecycle-${JOB}-$(date +%Y%m%d).log"

mkdir -p "$LOG_DIR"
cd "$APP_DIR"

if [[ -f .env ]]; then
  set -a
  # shellcheck disable=SC1091
  source .env
  set +a
fi

export DATABASE_SSL_REJECT_UNAUTHORIZED=1
export DATABASE_SSL_CA_FILE="${APP_DIR}/backend/certs/supabase-root-2021.crt"
export AI_RUNTIME_ENABLED=0

exec 9>"${LOG_DIR}/lifecycle-${JOB}.lock"
flock -n 9 || exit 0

node backend/dist/scripts/run-lifecycle.js "$JOB" 2>&1 | tee -a "$LOG_FILE"
