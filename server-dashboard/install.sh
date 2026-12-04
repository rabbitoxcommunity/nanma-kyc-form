#!/usr/bin/env bash
# One-step install and update for the server dashboard (a read-only view of this VPS).
#
# As root on the VPS:
#   curl -fsSL https://raw.githubusercontent.com/rabbitoxcommunity/nanma-kyc-form/main/server-dashboard/install.sh -o dash.sh && bash dash.sh
#
# Run it again any time to update. Your login and history are kept.
#   bash dash.sh --password     change the dashboard login
#   bash dash.sh --uninstall    remove it (nginx site, service, files)
#
# What it does, and what it leaves alone:
# - Runs a small Node.js app as its own user (serverdash) on 127.0.0.1:9800, started on boot.
#   It can read system files but cannot change anything: no shell, no file browser, no write actions.
# - Adds one nginx site with a Let's Encrypt certificate. Other nginx sites, apps, databases
#   and the firewall are not touched.
set -euo pipefail

REF="${REF:-main}"
RAW="https://raw.githubusercontent.com/rabbitoxcommunity/nanma-kyc-form/$REF/server-dashboard"
APP_DIR=/opt/server-dash
CONF_DIR=/etc/server-dash
CONF="$CONF_DIR/config.json"
STATE_DIR=/var/lib/server-dash
SVC_USER=serverdash
PORT=9800
SITE=/etc/nginx/sites-available/server-dash

say()  { printf '\n\033[1;34m==> %s\033[0m\n' "$*"; }
ok()   { printf '    \033[32m✓\033[0m %s\n' "$*"; }
warn() { printf '    \033[33m!\033[0m %s\n' "$*"; }
die()  { printf '\n\033[1;31mStopped: %s\033[0m\n' "$*" >&2; exit 1; }

[ "$(id -u)" -eq 0 ] || die "run this as root (or with sudo)."
. /etc/os-release
[ "${ID:-}" = "ubuntu" ] || [ "${ID:-}" = "debian" ] || die "this script is for Ubuntu; this server is ${PRETTY_NAME:-unknown}."
export DEBIAN_FRONTEND=noninteractive

if [ "${1:-}" = "--uninstall" ]; then
  say "Removing the server dashboard"
  systemctl disable --now server-dash >/dev/null 2>&1 || true
  rm -f /etc/systemd/system/server-dash.service /etc/nginx/sites-enabled/server-dash "$SITE"
  systemctl daemon-reload; nginx -t >/dev/null 2>&1 && systemctl reload nginx
  rm -rf "$APP_DIR" "$CONF_DIR" "$STATE_DIR"
  id "$SVC_USER" >/dev/null 2>&1 && userdel "$SVC_USER" || true
  ok "Removed. The SSL certificate stays in /etc/letsencrypt (harmless)."
  exit 0
fi

# ---------------------------------------------------------------- 1. checks
say "Checking the server"
command -v nginx >/dev/null || die "nginx is not installed. This dashboard sits behind nginx like your other sites."
command -v certbot >/dev/null || apt-get install -y -qq certbot python3-certbot-nginx >/dev/null
node_major="$(node -v 2>/dev/null | sed 's/^v\([0-9]*\).*/\1/' || true)"
if [ -z "$node_major" ] || [ "$node_major" -lt 18 ]; then
  say "Installing Node.js 20"
  curl -fsSL https://deb.nodesource.com/setup_20.x | bash - >/dev/null
  apt-get install -y -qq nodejs >/dev/null
fi
NODE="$(readlink -f "$(command -v node)")"
ok "Node.js $(node -v) at $NODE"
# The service runs as a limited user. If node lives somewhere it can't reach (e.g. nvm under /root),
# give the dashboard its own copy of the node binary.
if ! su -s /bin/sh nobody -c "test -x '$NODE'" 2>/dev/null; then
  mkdir -p /opt/server-dash/bin
  cp -f "$NODE" /opt/server-dash/bin/node && chmod 755 /opt/server-dash/bin /opt/server-dash/bin/node
  NODE=/opt/server-dash/bin/node
  "$NODE" -v >/dev/null || die "could not copy Node.js for the dashboard."
  ok "Copied Node.js to $NODE so the dashboard user can run it"
fi
owner="$(ss -ltnpH "sport = :$PORT" 2>/dev/null | sed -n 's/.*users:((\"\([^"]*\)".*/\1/p' | head -1)"
if [ -n "$owner" ] && ! systemctl is-active --quiet server-dash; then die "port $PORT is already used by '$owner'."; fi
ok "Port $PORT is free for the dashboard"

# ---------------------------------------------------------------- 2. files
say "Downloading the dashboard ($REF)"
id "$SVC_USER" >/dev/null 2>&1 || useradd --system --no-create-home --home-dir "$STATE_DIR" --shell /usr/sbin/nologin "$SVC_USER"
mkdir -p "$APP_DIR/public" "$CONF_DIR" "$STATE_DIR"
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
for f in server.js public/index.html public/login.html public/app.css public/app.js public/favicon.svg; do
  mkdir -p "$tmp/$(dirname "$f")"
  curl -fsSL "$RAW/$f" -o "$tmp/$f" || die "could not download $f"
done
"$NODE" --check "$tmp/server.js" || die "downloaded server.js is broken; nothing was changed."
cp -r "$tmp/." "$APP_DIR/"
chown -R root:root "$APP_DIR"; chmod -R u=rwX,go=rX "$APP_DIR"; chmod 755 /opt
chown "$SVC_USER:$SVC_USER" "$STATE_DIR"; chmod 700 "$STATE_DIR"
ok "Files in $APP_DIR"

# ---------------------------------------------------------------- 3. login
set_login() {
  local user pw pw2
  read -r -p "    Dashboard username [admin]: " user </dev/tty; user="${user:-admin}"
  while true; do
    read -r -s -p "    Dashboard password (at least 10 characters): " pw </dev/tty; echo
    [ "${#pw}" -ge 10 ] || { warn "Too short."; continue; }
    read -r -s -p "    Type it again: " pw2 </dev/tty; echo
    [ "$pw" = "$pw2" ] && break || warn "They don't match. Try again."
  done
  DASH_USER="$user" DASH_HASH="$(printf '%s' "$pw" | "$NODE" "$APP_DIR/server.js" --hash)" "$NODE" -e '
    const fs = require("fs"), p = process.argv[1];
    let c = {}; try { c = JSON.parse(fs.readFileSync(p, "utf8")); } catch {}
    c.user = process.env.DASH_USER; c.passHash = process.env.DASH_HASH;
    if (!c.secret) c.secret = require("crypto").randomBytes(32).toString("hex");
    if (!c.port) c.port = '"$PORT"';
    if (!c.backups) c.backups = [{ name: "KYC app", path: "/var/backups/nanma-kyc" }];
    if (!c.folders) c.folders = [{ name: "KYC uploads", path: "/var/lib/nanma-kyc" }];
    fs.writeFileSync(p, JSON.stringify(c, null, 2) + "\n", { mode: 0o640 });
  ' "$CONF"
  chown "root:$SVC_USER" "$CONF"; chmod 640 "$CONF"
  ok "Login saved for '$user'"
}
if [ ! -f "$CONF" ] || [ "${1:-}" = "--password" ]; then
  say "Dashboard login"
  set_login
else
  ok "Login already set (change it with: bash dash.sh --password)"
fi

# ---------------------------------------------------------------- 4. service
say "Starting the dashboard service"
cat > /etc/systemd/system/server-dash.service <<EOF
[Unit]
Description=Server dashboard (read-only)
After=network.target

[Service]
User=$SVC_USER
Group=$SVC_USER
ExecStart=$NODE $APP_DIR/server.js
Environment=NODE_ENV=production
Restart=on-failure
RestartSec=5
Nice=5
MemoryMax=256M
# Read-only access to the whole system, nothing more:
# DAC_READ_SEARCH lets it measure folder sizes, SYS_PTRACE lets it see which app owns which port.
AmbientCapabilities=CAP_DAC_READ_SEARCH CAP_SYS_PTRACE
CapabilityBoundingSet=CAP_DAC_READ_SEARCH CAP_SYS_PTRACE
NoNewPrivileges=yes
ProtectSystem=strict
ProtectHome=read-only
ReadWritePaths=$STATE_DIR
ProtectKernelModules=yes
ProtectControlGroups=yes
RestrictSUIDSGID=yes
LockPersonality=yes

[Install]
WantedBy=multi-user.target
EOF
systemctl daemon-reload
systemctl enable server-dash >/dev/null 2>&1
systemctl restart server-dash
for i in $(seq 1 20); do curl -fs -o /dev/null "http://127.0.0.1:$PORT/login" && break; sleep 1; done
curl -fsS -o /dev/null "http://127.0.0.1:$PORT/login" || { journalctl -u server-dash -n 30 --no-pager; die "the dashboard did not start."; }
ok "Running on 127.0.0.1:$PORT and set to start after a reboot"

# ---------------------------------------------------------------- 5. nginx + SSL
if [ -f "$SITE" ]; then
  DOMAIN="$(sed -n 's/^\s*server_name\s\+\([^ ;]*\).*/\1/p' "$SITE" | head -1)"
  say "Web address: $DOMAIN (already set up)"
else
  say "Web address for the dashboard"
  IP="$(ip -4 route get 1.1.1.1 2>/dev/null | sed -n 's/.* src \([0-9.]*\).*/\1/p')"
  [ -n "$IP" ] || IP="$(hostname -I | awk '{print $1}')"
  HOSTFQDN="$(hostname -f 2>/dev/null || true)"
  SUGGEST="$(echo "$IP" | tr . -).sslip.io"
  case "$HOSTFQDN" in *.*) [ "$(getent ahostsv4 "$HOSTFQDN" | awk 'NR==1{print $1}')" = "$IP" ] && SUGGEST="$HOSTFQDN";; esac
  echo "    Use a name that already points to this server ($IP)."
  echo "    The suggestion below works with no DNS changes. Or type your own, e.g. server.yourdomain.com"
  read -r -p "    Address [$SUGGEST]: " DOMAIN </dev/tty; DOMAIN="${DOMAIN:-$SUGGEST}"
  DOMAIN="$(echo "$DOMAIN" | tr 'A-Z' 'a-z' | sed 's#^https\?://##; s#/.*##')"
  echo "$DOMAIN" | grep -Eq '^[a-z0-9.-]+\.[a-z]{2,}$' || die "'$DOMAIN' is not a valid address."
  RESOLVED="$(getent ahostsv4 "$DOMAIN" | awk 'NR==1{print $1}')"
  [ "$RESOLVED" = "$IP" ] || die "$DOMAIN points to '${RESOLVED:-nothing}', not this server ($IP). Add an A record first, then run this again."
  grep -rlsE "server_name[^;]*[[:space:]]$DOMAIN[[:space:];]" /etc/nginx/sites-enabled /etc/nginx/conf.d >/dev/null && die "another nginx site already uses $DOMAIN."
  cat > "$SITE" <<EOF
# Server dashboard (read-only). Managed by server-dashboard/install.sh
server {
    listen 80;
    listen [::]:80;
    server_name $DOMAIN;
    client_max_body_size 16k;

    location / {
        proxy_pass http://127.0.0.1:$PORT;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_read_timeout 60s;
    }
}
EOF
  ln -sf "$SITE" /etc/nginx/sites-enabled/server-dash
fi
nginx -t >/dev/null 2>&1 || { nginx -t; rm -f /etc/nginx/sites-enabled/server-dash; die "nginx config test failed, so the dashboard site was not enabled."; }
systemctl reload nginx
if [ ! -d "/etc/letsencrypt/live/$DOMAIN" ]; then
  certbot --nginx -d "$DOMAIN" --redirect --non-interactive --agree-tos --register-unsafely-without-email \
    || die "could not get an SSL certificate for $DOMAIN. The dashboard is not public until it has one."
else
  certbot install --nginx --cert-name "$DOMAIN" --redirect --non-interactive >/dev/null 2>&1 || true
fi
systemctl reload nginx
code="$(curl -s -o /dev/null -w '%{http_code}' "https://$DOMAIN/login" || true)"
[ "$code" = 200 ] && ok "https://$DOMAIN is live" || warn "https://$DOMAIN answered $code; check 'nginx -t' and 'journalctl -u server-dash'."

say "Done"
echo "    Dashboard:  https://$DOMAIN"
echo "    Update:     bash dash.sh   (same command again)"
echo "    Password:   bash dash.sh --password"
echo "    Logs:       journalctl -u server-dash -f"
echo "    Folder sizes are measured in the background at low priority; the first result appears within a few minutes."
