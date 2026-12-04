# Server dashboard

A small, read-only web page that shows this VPS at a glance:

- Disk, memory and CPU, with 24-hour charts and disk use per day
- Every nginx website, which app it runs, whether that app is up, and SSL expiry
- Every app (PM2, systemd services, Docker, hand-started) with its port, CPU, memory, folder and log size
- Databases (MongoDB, MySQL, PostgreSQL, Redis), their data folder size, and whether they are open to the network
- Folder sizes for each project and for the whole disk (measured in the background at low priority, every 6 hours or on demand)
- Backup folders and cron backup jobs
- Open ports, failed services, pending security updates and reboot-needed warnings

It has no shell, file browser or write actions. It runs as its own user with two read-only
Linux capabilities, behind nginx with HTTPS and a single login.

## Install or update (as root on the VPS)

```bash
curl -fsSL https://raw.githubusercontent.com/rabbitoxcommunity/nanma-kyc-form/main/server-dashboard/install.sh -o dash.sh && bash dash.sh
```

It asks for a username, password and web address. Run the same command again to update.

- Change password: `bash dash.sh --password`
- Remove: `bash dash.sh --uninstall`
- Logs: `journalctl -u server-dash -f`

## Settings

`/etc/server-dash/config.json` (restart with `systemctl restart server-dash` after editing):

- `backups`: list of `{ "name", "path" }` backup folders to watch
- `folders`: extra `{ "name", "path" }` folders to show under "Your projects"
- `scanEveryHours`: how often folder sizes are measured (default 6)
