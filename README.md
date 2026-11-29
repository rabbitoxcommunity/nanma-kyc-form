# Nanma Mall Thodupuzha LLP – Investor KYC

A private KYC web app for invited investors of Nanma Mall Thodupuzha LLP.

- **Investor link** (`/i/<token>`): welcome, email OTP, five form steps (details, documents, bank accounts, declarations, review and sign), then a downloadable PDF. Each link is random, works for one investor, expires, and closes after submission.
- **CMS** (`/admin`): one admin login. Dashboard, Investors (with a details page each), Invite links, Documents (merged PDFs) and Settings.

The approved designs are in `design/` and the master Word form is in `docs/`.

## Stack

| Part | Choice |
| --- | --- |
| App | Next.js 15 (App Router) with TypeScript. The CSS is ported directly from the approved designs, so screens match them. |
| Database | MongoDB on the same VPS, through Mongoose |
| Files | VPS disk, in a private folder outside the web root (`STORAGE_DIR`). Files are only served through signed-in routes. |
| PDFs | pdf-lib. On submit it builds the filled form with the signature, then merges every upload after it. |
| Email | Any SMTP server (Brevo free or Gmail), through Nodemailer. OTP codes are made by the app. |
| Hosting | Your VPS with Node 20+, PM2, Nginx and Let's Encrypt |

## How it works

- **Invites**: the admin enters name, email, mobile, an optional category and an expiry. The app makes a random 32-character token and keeps only its SHA-256 hash, so a database leak does not expose working links. Resending or reminding gives a new token and the old link stops working.
- **Investor sign-in**: every new visit asks for a 6-digit email code. Codes last 10 minutes, allow 5 tries, can be resent after 45 seconds, and at most 6 are sent per hour. After verifying, a browser-session cookie lasts up to 2 hours.
- **Saving**: the form saves itself as the investor types. They can close the page and continue later with the same link.
- **Uploads**: PDF, JPG or PNG, 3 MB each, checked on the server by the file's real bytes, not its name. Phone photos are straightened and shrunk in the browser before upload. Password-protected PDFs are refused with a clear message, because they cannot be merged.
- **Documents per category** follow the Word file: the five "every investor" documents, the checklist for the chosen category, and a bank statement for each account. Nominee PAN and ID become required when a nominee is named.
- **Signing**: drawn on screen, or a typed name confirmed with a fresh email code. Settings decides which are offered. The PDF records the method, time (IST), verified email and IP.
- **On submit**: the app checks everything again on the server, gives a reference such as `NMT-KYC-2026-0001`, builds two PDFs (the full signed KYC with documents for the investor, and a documents-only PDF for the CMS), emails the investor (with the PDF attached when it is under 8 MB), and locks the link.
- **Activity log**: every key step is stored and shown on the dashboard and each investor's page.

### Open points

- **Domain**: set `APP_URL` in `.env`. Invite links use it.
- **Receiving account number (5.2)**: the Word file has none, so it is off. To add it, set `INCLUDE_RECEIVING_ACCOUNT_NUMBER = true` in `src/lib/form-config.ts` and rebuild. The form, the checks, the CMS and the PDF all follow that switch.

## Local development

```bash
cp .env.example .env          # set MONGODB_URI, SESSION_SECRET, and MAIL_DEV_LOG=true to print emails to the console
npm install
npm run admin:create -- admin@example.com 'a-strong-password'
npm run dev                   # http://localhost:3000/admin
```

## Deploying on the VPS (Ubuntu)

These steps assume Ubuntu 22.04 or 24.04 and a domain such as `kyc.nanmamall.com` pointing at the server's IP.

### 1. Node.js, PM2 and Nginx

```bash
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt-get install -y nodejs nginx
sudo npm install -g pm2
```

### 2. MongoDB

```bash
sudo apt-get install -y gnupg curl
curl -fsSL https://www.mongodb.org/static/pgp/server-7.0.asc | sudo gpg -o /usr/share/keyrings/mongodb-server-7.0.gpg --dearmor
echo "deb [ arch=amd64,arm64 signed-by=/usr/share/keyrings/mongodb-server-7.0.gpg ] https://repo.mongodb.org/apt/ubuntu $(lsb_release -cs)/mongodb-org/7.0 multiverse" | sudo tee /etc/apt/sources.list.d/mongodb-org-7.0.list
sudo apt-get update && sudo apt-get install -y mongodb-org mongodb-database-tools
sudo systemctl enable --now mongod
```

MongoDB listens on `127.0.0.1` only by default. Keep it that way, and don't open port 27017 in the firewall. On Ubuntu 24.04, use the `jammy` line if `noble` is not yet listed.

### 3. The app

```bash
sudo mkdir -p /var/www/nanma-kyc /var/lib/nanma-kyc
sudo chown $USER /var/www/nanma-kyc /var/lib/nanma-kyc
chmod 750 /var/lib/nanma-kyc
git clone https://github.com/rabbitoxcommunity/nanma-kyc-form.git /var/www/nanma-kyc
cd /var/www/nanma-kyc
cp .env.example .env && nano .env      # fill in every value, see below
chmod 600 .env
npm ci
npm run build
npm run admin:create -- admin@nanmamall.com 'a-strong-password'
pm2 start ecosystem.config.cjs
pm2 save && pm2 startup                # run the command it prints, so the app starts after a reboot
```

Fill in `.env`:

- `APP_URL`: `https://` plus your domain, with no trailing slash.
- `SESSION_SECRET`: run `openssl rand -hex 32` and paste the result.
- `STORAGE_DIR`: `/var/lib/nanma-kyc`
- **Brevo**: create a free account, verify the sender email or domain, then go to SMTP & API and create an SMTP key. Use `SMTP_HOST=smtp-relay.brevo.com`, `SMTP_PORT=587`, your Brevo login as `SMTP_USER` and the key as `SMTP_PASS`. Set `MAIL_FROM` to the verified sender.
- **Gmail instead**: turn on 2-step verification, create an app password, and use `smtp.gmail.com`, port `465`, `SMTP_SECURE=true`.

### 4. Nginx and SSL

```bash
sudo cp deploy/nginx.conf /etc/nginx/sites-available/nanma-kyc
sudo sed -i 's/kyc.example.com/YOUR.DOMAIN/' /etc/nginx/sites-available/nanma-kyc
sudo ln -s /etc/nginx/sites-available/nanma-kyc /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
sudo apt-get install -y certbot python3-certbot-nginx
sudo certbot --nginx -d YOUR.DOMAIN --redirect
sudo ufw allow OpenSSH && sudo ufw allow 'Nginx Full' && sudo ufw enable
```

Cookies are marked secure automatically when `APP_URL` starts with `https://`.

### 5. Backups (do this before inviting anyone)

`scripts/backup.sh` dumps MongoDB, archives the uploads folder, keeps 14 days on the server and copies each backup off the server with [rclone](https://rclone.org).

```bash
sudo apt-get install -y rclone
rclone config        # add a Google Drive or Backblaze B2 remote, then a "crypt" remote on top of it so KYC files are encrypted
nano .env            # set RCLONE_REMOTE=yourcryptremote:nanma-kyc
sudo mkdir -p /var/backups/nanma-kyc && sudo chown $USER /var/backups/nanma-kyc
./scripts/backup.sh  # test it once
crontab -e           # add:  30 2 * * * /var/www/nanma-kyc/scripts/backup.sh >> $HOME/nanma-kyc-backup.log 2>&1
```

To restore: `./scripts/restore.sh /var/backups/nanma-kyc/<folder>` (download the folder from the remote first with `rclone copy` if the server was lost).

### Updating

```bash
cd /var/www/nanma-kyc && git pull && npm ci && npm run build && pm2 restart nanma-kyc
```

## Security notes

- Invite tokens and OTP codes are stored only as hashes. OTP hashes are keyed with `SESSION_SECRET`.
- Rate limits cover admin sign-in (10 tries per 15 minutes per IP), OTP sends and checks, uploads and link opens. They are kept in memory, so run a single PM2 process.
- Every write request must come from the site itself (Origin check), and cookies are `httpOnly` and `SameSite`.
- Changing the admin password signs out every other session.
- Uploads live outside `public/` and are served only to the signed-in admin, or to the verified investor for their own PDF.
- Spreadsheet export escapes values that start with `=`, `+`, `-` or `@`.

## Project layout

```
src/app/i/[token]          investor link page
src/app/admin              CMS pages (login, dashboard, investors, invite, documents, settings)
src/app/api                API routes for the investor flow and the CMS
src/components             icons, CMS chrome, investor form (KycApp, uploads, signature pad, OTP boxes)
src/lib/form-config.ts     every field, checklist and declaration from the Word file
src/lib/server             database, sessions, email, storage, PDF building
scripts                    create-admin, backup, restore
deploy/nginx.conf          Nginx site
design/, docs/             approved designs and the Word template
```
