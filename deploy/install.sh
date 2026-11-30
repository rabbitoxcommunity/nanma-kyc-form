#!/usr/bin/env bash
# One-step install and update for the Nanma investor KYC app on an Ubuntu VPS.
#
# First install (as root, on the VPS):
#   curl -fsSL https://raw.githubusercontent.com/rabbitoxcommunity/nanma-kyc-form/claude/project-thread-novwqr/deploy/install.sh -o install.sh && bash install.sh
#
# Run it again any time to pull the latest code, rebuild and restart. Your .env,
# database and uploaded files are kept. It asks before changing email settings.
#
# What it does, and what it leaves alone:
# - Checks the server first and stops if port 3000 or the domain is already used by something else.
# - Installs only what is missing: Node.js 20, nginx, PM2, MongoDB 8 (bound to 127.0.0.1), certbot.
# - Adds one nginx site for the domain. Other nginx sites are not touched.
# - Runs the app as its own user (nanmakyc) under PM2, started on boot.
# - Does not enable or change the firewall.
set -euo pipefail

DOMAIN="${DOMAIN:-kyc.nanmaconstruct.com}"
REPO="${REPO:-https://github.com/rabbitoxcommunity/nanma-kyc-form.git}"
BRANCH="${BRANCH:-claude/project-thread-novwqr}"
APP_DIR=/var/www/nanma-kyc
DATA_DIR=/var/lib/nanma-kyc
BACKUP_DIR=/var/backups/nanma-kyc
APP_USER=nanmakyc
PORT=3000

say()  { printf '\n\033[1;34m==> %s\033[0m\n' "$*"; }
ok()   { printf '    \033[32m✓\033[0m %s\n' "$*"; }
warn() { printf '    \033[33m!\033[0m %s\n' "$*"; }
die()  { printf '\n\033[1;31mStopped: %s\033[0m\n' "$*" >&2; exit 1; }

[ "$(id -u)" -eq 0 ] || die "run this as root (or with sudo)."
. /etc/os-release
[ "${ID:-}" = "ubuntu" ] || die "this script is for Ubuntu; this server is ${PRETTY_NAME:-unknown}."
export DEBIAN_FRONTEND=noninteractive

# Values typed into .env must not contain characters that .env files treat specially.
safe_value() { case "$1" in *'"'*|*'$'*|*'\'*|*'`'*) return 1;; esac; return 0; }
ask() { # ask VAR "Question" [default]
  local v; read -r -p "    $2${3:+ [$3]}: " v </dev/tty; v="${v:-${3:-}}"
  while ! safe_value "$v"; do read -r -p "    Please avoid \" \$ \\ and \` characters. $2: " v </dev/tty; done
  printf -v "$1" '%s' "$v"
}
ask_secret() { # ask_secret VAR "Question"
  local v; read -r -s -p "    $2: " v </dev/tty; echo
  while ! safe_value "$v"; do read -r -s -p "    Please avoid \" \$ \\ and \` characters. $2: " v </dev/tty; echo; done
  printf -v "$1" '%s' "$v"
}

# ---------------------------------------------------------------- 1. look first
say "Checking the server ($PRETTY_NAME, $(nproc) CPU, $(free -m | awk '/Mem:/{print $2}') MB RAM)"
FIRST_RUN=1; [ -f "$APP_DIR/.env" ] && FIRST_RUN=0

port_owner() { ss -ltnpH "sport = :$1" 2>/dev/null | sed -n 's/.*users:((\"\([^"]*\)".*/\1/p' | head -1; }
P3000="$(port_owner $PORT)"; P80="$(port_owner 80)"; P443="$(port_owner 443)"
echo "    Port 80: ${P80:-free}   Port 443: ${P443:-free}   Port $PORT: ${P3000:-free}"
for p in "$P80" "$P443"; do
  [ -z "$p" ] || [ "$p" = "nginx" ] || die "port 80/443 is used by '$p', not nginx. Another web server or panel is running; tell Claude what it is before continuing."
done
if [ -n "$P3000" ] && [ "$FIRST_RUN" = 1 ]; then
  die "port $PORT is already used by '$P3000'. Tell Claude, and it will pick another port."
fi
if [ -d /etc/nginx/sites-enabled ]; then
  others="$(grep -lsr "server_name[^;]*\b$DOMAIN\b" /etc/nginx/sites-enabled/ /etc/nginx/conf.d/ | grep -v '/nanma-kyc$' || true)"
  [ -z "$others" ] || die "another nginx site already uses $DOMAIN: $others"
  existing="$(ls /etc/nginx/sites-enabled/ 2>/dev/null | grep -v '^nanma-kyc$' | tr '\n' ' ')"
  [ -z "$existing" ] || ok "Existing nginx sites (left as they are): $existing"
fi
grep -qw avx /proc/cpuinfo || die "this CPU has no AVX, which MongoDB 5+ needs."
myip="$(curl -fsS4 --max-time 8 https://api.ipify.org || true)"
dnsip="$(getent ahostsv4 "$DOMAIN" | awk 'NR==1{print $1}')"
[ -n "$dnsip" ] || die "$DOMAIN does not resolve yet."
[ -z "$myip" ] || [ "$myip" = "$dnsip" ] || die "$DOMAIN points to $dnsip, but this server is $myip."
ok "$DOMAIN points to this server ($dnsip)"

# ---------------------------------------------------------------- 2. questions
ask_admin() {
  ask ADMIN_EMAIL "Admin login email for the CMS (e.g. name@gmail.com)"
  while ! [[ "$ADMIN_EMAIL" =~ ^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$ ]]; do
    warn "That isn't an email address."; ask ADMIN_EMAIL "Admin login email for the CMS"
  done
  while :; do
    ask_secret ADMIN_PASS "Admin password (8+ characters)"; ask_secret ADMIN_PASS2 "Type it again"
    [ "$ADMIN_PASS" = "$ADMIN_PASS2" ] && [ ${#ADMIN_PASS} -ge 8 ] && break; warn "They don't match or are too short. Try again."
  done
}
if [ "$FIRST_RUN" = 1 ]; then
  say "A few details (typed here, never shown or sent anywhere)"
  ask_admin
  SET_MAIL=y
else
  read -r -p "    Change the email (SMTP) settings? [y/N]: " SET_MAIL </dev/tty; SET_MAIL="${SET_MAIL:-n}"
fi
if [ "${SET_MAIL,,}" = y ]; then
  echo "    Email settings for sending invite links and OTP codes. Brevo: host smtp-relay.brevo.com, port 587,"
  echo "    user = the SMTP login shown in Brevo, password = an SMTP key. Just press Enter to skip for now."
  ask SMTP_HOST "SMTP host (Enter to skip)"
  if [ -n "$SMTP_HOST" ]; then
    ask SMTP_PORT "SMTP port" "587"
    SMTP_SECURE=false; [ "$SMTP_PORT" = 465 ] && SMTP_SECURE=true
    ask SMTP_USER "SMTP user"
    ask_secret SMTP_PASS "SMTP password / key"
    ask MAIL_FROM_ADDR "Send emails from (a sender address verified in Brevo)"
  else
    SMTP_HOST=""; SMTP_PORT=587; SMTP_SECURE=false; SMTP_USER=""; SMTP_PASS=""; MAIL_FROM_ADDR="${ADMIN_EMAIL:-kyc@nanmaconstruct.com}"
    warn "Skipped. Emails won't send until you run this script again and add them."
  fi
fi

# ---------------------------------------------------------------- 3. packages
say "Installing what's missing"
need_apt=()
command -v nginx   >/dev/null || need_apt+=(nginx)
command -v git     >/dev/null || need_apt+=(git)
command -v certbot >/dev/null || need_apt+=(certbot python3-certbot-nginx)
dpkg -s python3-certbot-nginx >/dev/null 2>&1 || need_apt+=(python3-certbot-nginx)
command -v gpg     >/dev/null || need_apt+=(gnupg)
apt-get update -qq
[ ${#need_apt[@]} -eq 0 ] || apt-get install -y -qq "${need_apt[@]}"

node_major="$(node -v 2>/dev/null | sed 's/^v\([0-9]*\).*/\1/' || true)"
if [ -z "$node_major" ] || [ "$node_major" -lt 20 ]; then
  [ -z "$node_major" ] || warn "Node.js $node_major is too old; upgrading to 20."
  curl -fsSL https://deb.nodesource.com/setup_20.x | bash - >/dev/null
  apt-get install -y -qq nodejs
fi
ok "Node.js $(node -v)"
command -v pm2 >/dev/null || npm install -g pm2@latest --silent
ok "PM2 $(pm2 -v 2>/dev/null | tail -1)"

if ! command -v mongod >/dev/null; then
  codename="$VERSION_CODENAME"; case "$codename" in jammy|noble) ;; *) codename=jammy;; esac
  curl -fsSL https://www.mongodb.org/static/pgp/server-8.0.asc | gpg --dearmor --yes -o /usr/share/keyrings/mongodb-server-8.0.gpg
  echo "deb [ arch=amd64,arm64 signed-by=/usr/share/keyrings/mongodb-server-8.0.gpg ] https://repo.mongodb.org/apt/ubuntu $codename/mongodb-org/8.0 multiverse" > /etc/apt/sources.list.d/mongodb-org-8.0.list
  apt-get update -qq && apt-get install -y -qq mongodb-org mongodb-database-tools
fi
systemctl enable --now mongod >/dev/null 2>&1
for i in $(seq 1 30); do ss -ltnH 'sport = :27017' | grep -q . && break; sleep 1; done
ss -ltnH 'sport = :27017' | grep -q . || die "MongoDB did not start. See: journalctl -u mongod -n 50"
ss -ltnH 'sport = :27017' | awk '{print $4}' | grep -qvE '^(127\.0\.0\.1|\[::1\]):' && warn "MongoDB is listening beyond 127.0.0.1. Check /etc/mongod.conf (bindIp)."
ok "MongoDB $(mongod --version | awk '/db version/{print $3}') on 127.0.0.1"

# ---------------------------------------------------------------- 4. the app
say "Getting the app"
id "$APP_USER" >/dev/null 2>&1 || useradd --system --create-home --home-dir /home/$APP_USER --shell /bin/bash "$APP_USER"
install -d -o "$APP_USER" -g "$APP_USER" -m 750 "$DATA_DIR"
install -d -o "$APP_USER" -g "$APP_USER" -m 700 "$BACKUP_DIR"
install -d -o "$APP_USER" -g "$APP_USER" -m 755 "$APP_DIR"
as_app() { su - "$APP_USER" -c "cd $APP_DIR && $*"; }
if [ -d "$APP_DIR/.git" ]; then
  as_app "git fetch -q origin $BRANCH && git checkout -q -B $BRANCH FETCH_HEAD"
else
  as_app "git clone -q --branch $BRANCH $REPO ."
fi
ok "Code at $(as_app 'git log -1 --format="%h %s"')"

set_env() { # set_env KEY VALUE  (replaces or appends, value always double-quoted)
  local f="$APP_DIR/.env"
  if grep -q "^$1=" "$f"; then
    local tmp; tmp="$(mktemp)"; awk -v k="$1" -v v="$2" 'BEGIN{FS=OFS="="} $1==k{print k "=\"" v "\""; next} {print}' "$f" > "$tmp"; cat "$tmp" > "$f"; rm -f "$tmp"
  else printf '%s="%s"\n' "$1" "$2" >> "$f"; fi
}
if [ "$FIRST_RUN" = 1 ]; then
  install -o "$APP_USER" -g "$APP_USER" -m 600 "$APP_DIR/.env.example" "$APP_DIR/.env"
  set_env APP_URL "https://$DOMAIN"
  set_env MONGODB_URI "mongodb://127.0.0.1:27017/nanma_kyc"
  set_env SESSION_SECRET "$(openssl rand -hex 32)"
  set_env STORAGE_DIR "$DATA_DIR"
  set_env BACKUP_DIR "$BACKUP_DIR"
  set_env MAIL_DEV_LOG "false"
fi
if [ "${SET_MAIL,,}" = y ]; then
  set_env SMTP_HOST "$SMTP_HOST"; set_env SMTP_PORT "$SMTP_PORT"; set_env SMTP_SECURE "$SMTP_SECURE"
  set_env SMTP_USER "$SMTP_USER"; set_env SMTP_PASS "$SMTP_PASS"
  set_env MAIL_FROM "Nanma Mall Thodupuzha LLP <$MAIL_FROM_ADDR>"
fi
chown "$APP_USER:$APP_USER" "$APP_DIR/.env"; chmod 600 "$APP_DIR/.env"
ok ".env ready (only $APP_USER can read it)"

say "Installing packages and building (takes a few minutes)"
as_app "npm ci --no-audit --no-fund --loglevel=error"
as_app "NODE_OPTIONS=--max-old-space-size=2048 npm run build" > /tmp/nanma-kyc-build.log 2>&1 || { tail -40 /tmp/nanma-kyc-build.log; die "the build failed (full log: /tmp/nanma-kyc-build.log)."; }
ok "Built"

say "Database"
# Small helper: runs a JS snippet with the app's MongoDB driver, as the app user.
run_mongo_js() { # run_mongo_js NAME  (script body on stdin, values through environment)
  local f="$APP_DIR/.install-$1.cjs"
  cat > "$f"; chown "$APP_USER:$APP_USER" "$f"
  su "$APP_USER" -s /bin/bash -c "cd $APP_DIR && node $f"; local rc=$?; rm -f "$f"; return $rc
}
db_state() {
  MONGO_URI="$(grep '^MONGODB_URI=' "$APP_DIR/.env" | head -1 | cut -d= -f2- | tr -d '"')" run_mongo_js check <<'JS'
const { MongoClient } = require('mongodb');
(async () => {
  const c = new MongoClient(process.env.MONGO_URI, { serverSelectionTimeoutMS: 8000 });
  try { await c.connect(); const n = await c.db().collection('admins').countDocuments(); console.log('ADMINS ' + n); }
  catch (e) { console.log([13, 18].includes(e.code) || /auth/i.test(e.message) ? 'AUTH' : 'ERROR ' + e.message); }
  finally { await c.close().catch(() => {}); }
})();
JS
}
state="$(db_state)"
make_app_user() { # make_app_user URI [ADMIN_USER ADMIN_PASS ADMIN_DB]  -> creates/updates nanma_kyc user, password in $NEW_PW
  NEW_PW="$(openssl rand -hex 24)"
  M_URI="$1" MADMIN_USER="${2:-}" MADMIN_PASS="${3:-}" MADMIN_DB="${4:-admin}" NEW_PW="$NEW_PW" run_mongo_js user <<'JS'
const { MongoClient } = require('mongodb');
(async () => {
  const opts = { serverSelectionTimeoutMS: 15000 };
  if (process.env.MADMIN_USER) Object.assign(opts, { auth: { username: process.env.MADMIN_USER, password: process.env.MADMIN_PASS }, authSource: process.env.MADMIN_DB });
  const c = new MongoClient(process.env.M_URI, opts);
  try {
    await c.connect();
    const db = c.db('nanma_kyc');
    const roles = [{ role: 'readWrite', db: 'nanma_kyc' }];
    const have = await db.command({ usersInfo: 'nanma_kyc' });
    if (have.users.length) await db.command({ updateUser: 'nanma_kyc', pwd: process.env.NEW_PW, roles });
    else await db.command({ createUser: 'nanma_kyc', pwd: process.env.NEW_PW, roles });
    console.log('    ✓ MongoDB user nanma_kyc ready (access to the nanma_kyc database only)');
  } catch (e) {
    console.error('    ' + (process.env.MADMIN_USER && /auth/i.test(e.message) ? 'That MongoDB login was refused. Check the username, password and database. ' : '') + '(' + e.message + ')');
    process.exitCode = 1;
  } finally { await c.close().catch(() => {}); }
})();
JS
}

# A separate MongoDB just for this app on 127.0.0.1 (port 27117 or the next free one), with its own data folder.
# The existing MongoDB on 27017 and its databases are not touched.
private_mongo() {
  local KDATA=/var/lib/mongodb-kyc KCONF=/etc/mongod-kyc.conf MUSER=mongodb KPORT
  id "$MUSER" >/dev/null 2>&1 || MUSER="$(stat -c %U /var/lib/mongodb 2>/dev/null || echo root)"
  # Never wipe an instance the app is already set up to use.
  if [ -f "$KCONF" ]; then
    local oldport; oldport="$(awk '/port:/{print $2}' "$KCONF")"
    grep -q "^MONGODB_URI=.*127.0.0.1:$oldport/" "$APP_DIR/.env" && die "the app's own MongoDB (port $oldport) is set up but refused the login. Not touching it; tell Claude."
  fi
  # Clear any unfinished attempt from an earlier run (it holds no app data yet).
  systemctl stop mongod-kyc 2>/dev/null || true
  pkill -f "mongod --config $KCONF" 2>/dev/null || true; sleep 1
  rm -rf "$KDATA"
  # Pick a port nothing else uses. (27018 is often taken by another MongoDB already.)
  KPORT=""
  for p in 27117 27118 27119 27120 27121; do ss -ltnH "sport = :$p" | grep -q . || { KPORT=$p; break; }; done
  [ -n "$KPORT" ] || die "no free port found for the app's MongoDB (tried 27117-27121)."
  install -d -o "$MUSER" -g "$MUSER" -m 750 "$KDATA" /var/log/mongodb
  write_kconf() { # write_kconf enabled|disabled
    cat > "$KCONF" <<CONF
storage:
  dbPath: $KDATA
  wiredTiger:
    engineConfig:
      cacheSizeGB: 0.25
systemLog:
  destination: file
  path: /var/log/mongodb/mongod-kyc.log
  logAppend: true
net:
  port: $KPORT
  bindIp: 127.0.0.1
security:
  authorization: $1
processManagement:
  timeZoneInfo: /usr/share/zoneinfo
CONF
  }
  cat > /etc/systemd/system/mongod-kyc.service <<UNIT
[Unit]
Description=MongoDB for the Nanma KYC app
After=network-online.target

[Service]
User=$MUSER
Group=$MUSER
ExecStart=$(command -v mongod) --config $KCONF
Restart=on-failure
LimitNOFILE=64000

[Install]
WantedBy=multi-user.target
UNIT
  start_kyc_mongo() { # restarts the service and checks that OUR process is the one listening
    systemctl restart mongod-kyc
    local pid=""
    for i in $(seq 1 40); do
      pid="$(systemctl show -p MainPID --value mongod-kyc)"
      [ "$pid" != 0 ] && ss -ltnpH "sport = :$KPORT" | grep -q "pid=$pid," && return 0
      sleep 1
    done
    journalctl -u mongod-kyc -n 20 --no-pager; tail -5 /var/log/mongodb/mongod-kyc.log 2>/dev/null
    die "the app's MongoDB did not start on port $KPORT (details above)."
  }
  # Start it briefly without passwords (only reachable from this server, and empty),
  # create the app's user, then switch passwords on and restart.
  systemctl daemon-reload; systemctl enable mongod-kyc >/dev/null 2>&1
  write_kconf disabled; start_kyc_mongo
  make_app_user "mongodb://127.0.0.1:$KPORT/" "" "" "" || die "couldn't create the database user (see the message above)."
  write_kconf enabled; start_kyc_mongo
  set_env MONGODB_URI "mongodb://nanma_kyc:$NEW_PW@127.0.0.1:$KPORT/nanma_kyc?authSource=nanma_kyc"
  ok "Separate MongoDB for the app running on 127.0.0.1:$KPORT with its password on"
}

if [ "$state" = AUTH ]; then
  warn "MongoDB on this server already has passwords switched on (your other sites use it)."
  echo "    The app gets its own database and MongoDB user. If you know an existing MongoDB admin login"
  echo "    (often admin or root), type it and the app's database goes in the existing MongoDB."
  echo "    If you don't know it, just press Enter: the app gets its own separate MongoDB instead,"
  echo "    which doesn't touch the existing one. Either way the login isn't saved."
  ask MADMIN_USER "Existing MongoDB admin username (Enter if you don't know it)"
  if [ -n "$MADMIN_USER" ]; then
    ask_secret MADMIN_PASS "Its password"
    ask MADMIN_DB "Database it belongs to" "admin"
    make_app_user "mongodb://127.0.0.1:27017/" "$MADMIN_USER" "$MADMIN_PASS" "$MADMIN_DB" || die "couldn't create the database user (see the message above). Run again and press Enter at the username to use a separate MongoDB."
    unset MADMIN_PASS
    set_env MONGODB_URI "mongodb://nanma_kyc:$NEW_PW@127.0.0.1:27017/nanma_kyc?authSource=nanma_kyc"
  else
    private_mongo
  fi
  chown "$APP_USER:$APP_USER" "$APP_DIR/.env"; chmod 600 "$APP_DIR/.env"
  state="$(db_state)"
fi
case "$state" in
  ADMINS*) ok "Connected to the nanma_kyc database" ;;
  *) die "couldn't use MongoDB: $state" ;;
esac
if [ "$state" = "ADMINS 0" ]; then
  [ -n "${ADMIN_PASS:-}" ] || { say "CMS admin login"; ask_admin; }
  ADMIN_EMAIL="$ADMIN_EMAIL" ADMIN_PASS="$ADMIN_PASS" su "$APP_USER" -s /bin/bash -c "cd $APP_DIR && node scripts/create-admin.mjs \"\$ADMIN_EMAIL\" \"\$ADMIN_PASS\""
  unset ADMIN_PASS ADMIN_PASS2
else
  ok "CMS admin login already exists"
fi

say "Starting the app with PM2"
if as_app "pm2 describe nanma-kyc" >/dev/null 2>&1; then as_app "pm2 restart nanma-kyc --update-env >/dev/null"
else as_app "pm2 start ecosystem.config.cjs >/dev/null"; fi
as_app "pm2 save >/dev/null"
[ -f /etc/systemd/system/pm2-$APP_USER.service ] || env PATH="$PATH" pm2 startup systemd -u "$APP_USER" --hp "/home/$APP_USER" >/dev/null
for i in $(seq 1 30); do curl -fsS -o /dev/null "http://127.0.0.1:$PORT/admin/login" && break; sleep 1; done
curl -fsS -o /dev/null "http://127.0.0.1:$PORT/admin/login" || { as_app "pm2 logs nanma-kyc --lines 40 --nostream"; die "the app did not start."; }
ok "App running on 127.0.0.1:$PORT and set to start after a reboot"

# ---------------------------------------------------------------- 5. nginx + SSL
say "Web server and SSL for $DOMAIN"
SITE=/etc/nginx/sites-available/nanma-kyc
if [ ! -f "$SITE" ]; then
  sed "s/kyc.example.com/$DOMAIN/" "$APP_DIR/deploy/nginx.conf" > "$SITE"
  ln -sf "$SITE" /etc/nginx/sites-enabled/nanma-kyc
fi
nginx -t >/dev/null 2>&1 || { nginx -t; die "nginx config test failed."; }
systemctl enable --now nginx >/dev/null 2>&1; systemctl reload nginx
if [ ! -d "/etc/letsencrypt/live/$DOMAIN" ]; then
  CERT_EMAIL="${ADMIN_EMAIL:-}"
  if [ -n "$CERT_EMAIL" ]; then certbot --nginx -d "$DOMAIN" --redirect --non-interactive --agree-tos -m "$CERT_EMAIL"
  else certbot --nginx -d "$DOMAIN" --redirect --non-interactive --agree-tos --register-unsafely-without-email; fi
else
  certbot install --nginx --cert-name "$DOMAIN" --redirect --non-interactive >/dev/null 2>&1 || true
fi
systemctl reload nginx
code="$(curl -s -o /dev/null -w '%{http_code}' "https://$DOMAIN/admin/login" || true)"
[ "$code" = 200 ] && ok "https://$DOMAIN is live" || warn "https://$DOMAIN answered $code; check 'nginx -t' and 'pm2 logs'."

if command -v ufw >/dev/null && ufw status | grep -q 'Status: active'; then
  ufw allow 'Nginx Full' >/dev/null && ok "Firewall: allowed web traffic (ports 80, 443)"
fi

say "Done"
echo "    CMS:      https://$DOMAIN/admin"
echo "    Logs:     su - $APP_USER -c 'pm2 logs nanma-kyc'"
echo "    Update:   bash install.sh   (run again, same command)"
grep -q '^SMTP_HOST=""' "$APP_DIR/.env" && warn "Email is not set up yet, so invites and OTP codes won't send. Run this script again when you have SMTP details."
echo "    Backups are not scheduled yet. See 'Backups' in $APP_DIR/README.md."
