#!/usr/bin/env bash
# Daily backup of the database and uploaded files, copied off the server with rclone.
# Run from cron as the app user, e.g.:  30 2 * * * /var/www/nanma-kyc/scripts/backup.sh >> /var/log/nanma-kyc-backup.log 2>&1
set -euo pipefail

APP_DIR="$(cd "$(dirname "$0")/.." && pwd)"
set -a; [ -f "$APP_DIR/.env" ] && . "$APP_DIR/.env"; set +a

BACKUP_DIR="${BACKUP_DIR:-/var/backups/nanma-kyc}"
KEEP_DAYS="${BACKUP_KEEP_DAYS:-14}"
REMOTE="${RCLONE_REMOTE:-}"               # e.g. gdrive-crypt:nanma-kyc  (set in .env)
STAMP="$(date +%Y-%m-%d_%H%M)"
OUT="$BACKUP_DIR/$STAMP"

mkdir -p "$OUT"
chmod 700 "$BACKUP_DIR"

echo "[$(date)] Dumping MongoDB"
mongodump --uri="$MONGODB_URI" --archive="$OUT/db.archive.gz" --gzip --quiet

echo "[$(date)] Archiving files from $STORAGE_DIR"
tar -czf "$OUT/files.tar.gz" -C "$(dirname "$STORAGE_DIR")" "$(basename "$STORAGE_DIR")"

if [ -n "$REMOTE" ]; then
  echo "[$(date)] Copying to $REMOTE/$STAMP"
  rclone copy "$OUT" "$REMOTE/$STAMP" --quiet
  # keep 60 days off the server
  rclone delete "$REMOTE" --min-age 60d --quiet || true
  rclone rmdirs "$REMOTE" --leave-root --quiet || true
else
  echo "WARNING: RCLONE_REMOTE is not set, so the backup stays on this server only."
fi

find "$BACKUP_DIR" -mindepth 1 -maxdepth 1 -type d -mtime +"$KEEP_DAYS" -exec rm -rf {} +
echo "[$(date)] Backup done: $OUT"
