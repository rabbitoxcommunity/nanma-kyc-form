#!/usr/bin/env bash
# Restores a backup folder made by backup.sh.  Usage: scripts/restore.sh /var/backups/nanma-kyc/2026-12-01_0230
set -euo pipefail
APP_DIR="$(cd "$(dirname "$0")/.." && pwd)"
set -a; . "$APP_DIR/.env"; set +a
SRC="${1:?Give the backup folder}"
read -r -p "This replaces the current database and files with $SRC. Type RESTORE to continue: " ok
[ "$ok" = "RESTORE" ] || exit 1
mongorestore --uri="$MONGODB_URI" --archive="$SRC/db.archive.gz" --gzip --drop
tar -xzf "$SRC/files.tar.gz" -C "$(dirname "$STORAGE_DIR")"
echo "Restored. Restart the app: pm2 restart nanma-kyc"
