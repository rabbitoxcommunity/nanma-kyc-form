#!/usr/bin/env bash
# Sets up the daily encrypted backup of the KYC app to Google Drive. Run as root on the VPS:
#   curl -fsSL https://raw.githubusercontent.com/rabbitoxcommunity/nanma-kyc-form/claude/project-thread-novwqr/deploy/setup-backup.sh -o setup-backup.sh && bash setup-backup.sh
#
# Before running it, on your own computer (it has a browser):
#   rclone authorize "drive" "eyJzY29wZSI6ImRyaXZlLmZpbGUifQ=="
# Sign in with the Google account that should hold the backups, then copy the token it prints.
#
# What it does:
# - Installs rclone and the MongoDB backup tools if missing.
# - Adds two rclone remotes for the app user: "gdrive" (Google Drive, can only see files it creates)
#   and "gdrive-crypt" (encrypts everything, file names too, inside the folder "nanma-kyc-backups").
# - Prints the two encryption passwords ONCE. Without them the backups can't be restored.
# - Schedules scripts/backup.sh every night at 02:30 server time and runs a first backup now.
set -euo pipefail

APP_DIR=/var/www/nanma-kyc
APP_USER=nanmakyc
RC_DIR=/home/$APP_USER/.config/rclone
RC_CONF=$RC_DIR/rclone.conf
FOLDER=nanma-kyc-backups

say()  { printf '\n\033[1;34m==> %s\033[0m\n' "$*"; }
ok()   { printf '    \033[32m✓\033[0m %s\n' "$*"; }
die()  { printf '\n\033[1;31mStopped: %s\033[0m\n' "$*" >&2; exit 1; }

[ "$(id -u)" -eq 0 ] || die "run this as root."
[ -f "$APP_DIR/.env" ] || die "the app isn't installed at $APP_DIR yet. Run install.sh first."
export DEBIAN_FRONTEND=noninteractive

say "Tools"
if ! command -v rclone >/dev/null; then
  apt-get update -qq && apt-get install -y -qq unzip >/dev/null
  curl -fsSL https://rclone.org/install.sh | bash >/dev/null
fi
ok "rclone $(rclone version | head -1 | awk '{print $2}')"
if ! command -v mongodump >/dev/null; then
  apt-get install -y -qq mongodb-database-tools >/dev/null || die "couldn't install mongodump (mongodb-database-tools)."
fi
ok "mongodump $(mongodump --version | head -1 | awk '{print $NF}')"

say "Google Drive"
if [ -f "$RC_CONF" ] && grep -q '^\[gdrive-crypt\]' "$RC_CONF"; then
  ok "Already set up. To start over, delete $RC_CONF and run this again."
else
  echo "    Paste the token that 'rclone authorize' printed on your computer"
  echo "    (the whole line starting with {\"access_token\"...), then press Enter. It isn't shown."
  read -r -s -p "    Token: " TOKEN </dev/tty; echo
  case "$TOKEN" in '{'*'access_token'*'}') ;; *) die "that doesn't look like the token. Copy the whole {...} line and run this again." ;; esac
  install -d -o "$APP_USER" -g "$APP_USER" -m 700 "/home/$APP_USER/.config" "$RC_DIR"
  P1="$(openssl rand -base64 24 | tr -d '/+=' | cut -c1-28)"
  P2="$(openssl rand -base64 24 | tr -d '/+=' | cut -c1-28)"
  su - "$APP_USER" -c "rclone config create gdrive drive scope=drive.file token='$TOKEN' --non-interactive >/dev/null"
  su - "$APP_USER" -c "rclone config create gdrive-crypt crypt remote=gdrive:$FOLDER filename_encryption=standard directory_name_encryption=true password='$P1' password2='$P2' --obscure --non-interactive >/dev/null"
  unset TOKEN
  chmod 600 "$RC_CONF"
  su - "$APP_USER" -c "rclone lsd gdrive: >/dev/null" || die "Google Drive refused the token. Run 'rclone authorize' again and paste the new token."
  ok "Connected to Google Drive (folder: $FOLDER, encrypted)"
  printf '\n\033[1;33m    SAVE THESE TWO PASSWORDS NOW (password manager). They are shown only once.\n'
  printf '    Without them, nobody can restore the backups, including you.\033[0m\n'
  printf '      Encryption password:  %s\n' "$P1"
  printf '      Salt password:        %s\n\n' "$P2"
  unset P1 P2
  read -r -p "    Press Enter once you've saved them... " _ </dev/tty
fi

# Point the backup script at the encrypted remote.
if grep -q '^RCLONE_REMOTE=' "$APP_DIR/.env"; then
  sed -i 's|^RCLONE_REMOTE=.*|RCLONE_REMOTE="gdrive-crypt:kyc"|' "$APP_DIR/.env"
else
  echo 'RCLONE_REMOTE="gdrive-crypt:kyc"' >> "$APP_DIR/.env"
fi
chown "$APP_USER:$APP_USER" "$APP_DIR/.env"; chmod 600 "$APP_DIR/.env"
ok "Backups go to gdrive-crypt (kept 60 days on Drive, 14 days on the server)"

say "Schedule"
touch /var/log/nanma-kyc-backup.log; chown "$APP_USER:$APP_USER" /var/log/nanma-kyc-backup.log
chmod +x "$APP_DIR/scripts/backup.sh"
LINE="30 2 * * * $APP_DIR/scripts/backup.sh >> /var/log/nanma-kyc-backup.log 2>&1"
( crontab -u "$APP_USER" -l 2>/dev/null | grep -v 'scripts/backup.sh' || true; echo "$LINE" ) | crontab -u "$APP_USER" -
ok "Runs every night at 02:30 ($(cat /etc/timezone 2>/dev/null || date +%Z) server time)"

say "First backup"
su - "$APP_USER" -c "$APP_DIR/scripts/backup.sh" || die "the first backup failed (see the message above)."
su - "$APP_USER" -c "rclone ls gdrive-crypt: | tail -2"
ok "Done. In Google Drive you'll see the folder '$FOLDER' with scrambled names: that's the encryption working."
