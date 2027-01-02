#!/usr/bin/env bash
# Daily copy of the database: the last 7 days and the last 5 Sundays are kept. A copy counts only once it can be read
# back. On Sundays, or with --restore-test, it is also restored into a spare database and compared.
#
# To restore: pg_restore --clean --if-exists --no-owner -d "$DATABASE_URL" <file>
set -euo pipefail
umask 077
trap 'echo "[db-backup] FAILED at line $LINENO" >&2' ERR

APP_DIR="${APP_DIR:-/opt/kensigline}"
DIR="${APP_DIR}/backups/daily"
SPARE=mercerline_restore_test
mkdir -p "$DIR"
cd "$APP_DIR"
set -a
# shellcheck disable=SC1091
source .env
set +a

exec 9>"${DIR}/.lock"
flock -n 9 || exit 0

FILE="${DIR}/mercerline-$(date +%F).dump"
nice -n 19 pg_dump -Fc -f "${FILE}.part" "$DATABASE_URL"
LIST="$(pg_restore --list "${FILE}.part")"
[[ "$LIST" == *"TABLE DATA public filings "* ]]
mv "${FILE}.part" "$FILE"
if [[ "$(date +%u)" == 7 ]]; then cp "$FILE" "${DIR}/sunday-$(date +%F).dump"; fi

if [[ "$(date +%u)" == 7 || "${1:-}" == "--restore-test" ]]; then
  as_postgres() { (cd / && nice -n 19 runuser -u postgres -- "$@"); }
  trap 'as_postgres dropdb --if-exists "$SPARE"' EXIT
  as_postgres dropdb --if-exists "$SPARE"
  as_postgres createdb "$SPARE"
  as_postgres pg_restore --no-owner --no-privileges -d "$SPARE" < "$FILE"
  for t in filings filers insider_transactions politician_transactions institution_transactions; do
    copied="$(as_postgres psql -Atc "SELECT count(*) FROM $t" "$SPARE")"
    echo "[db-backup] restored $t: $copied rows"
    [[ "$copied" -gt 0 ]]
  done
fi

# Only after a good copy, so a run of failures never deletes the last one that works.
ls -1t "$DIR"/mercerline-*.dump | tail -n +8 | xargs -r rm --
ls -1t "$DIR"/sunday-*.dump 2>/dev/null | tail -n +6 | xargs -r rm -- || true
psql "$DATABASE_URL" -qc "INSERT INTO ingest_cursors (pipeline, cursor_key, cursor_value, updated_at) VALUES ('source-health', 'backup', now()::text, now())
  ON CONFLICT (pipeline, cursor_key) DO UPDATE SET cursor_value = EXCLUDED.cursor_value, updated_at = now()"
echo "[db-backup] $(date -Is) saved $(basename "$FILE") $(du -h "$FILE" | cut -f1)"
