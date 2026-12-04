#!/usr/bin/env node
// Server dashboard: a read-only, login-protected view of this VPS.
// No npm packages. It only reads system files and runs read-only commands
// (df, ss, du, systemctl list-units). It has no shell, file browser or write actions.
//
//   node server.js                 start (reads /etc/server-dash/config.json)
//   node server.js --hash          read a password on stdin, print its hash (used by install.sh)
'use strict';
const http = require('http');
const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const { execFile, execFileSync } = require('child_process');

const CONFIG_PATH = process.env.DASH_CONFIG || '/etc/server-dash/config.json';
const STATE_DIR = process.env.DASH_STATE || '/var/lib/server-dash';
const PUBLIC_DIR = path.join(__dirname, 'public');

// ------------------------------------------------------------------ password hashing
function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  const key = crypto.scryptSync(pw, salt, 64, { N: 16384, r: 8, p: 1 });
  return `scrypt$${salt.toString('hex')}$${key.toString('hex')}`;
}
function checkPassword(pw, stored) {
  const [kind, saltHex, keyHex] = String(stored || '').split('$');
  if (kind !== 'scrypt' || !saltHex || !keyHex) return false;
  const key = crypto.scryptSync(String(pw), Buffer.from(saltHex, 'hex'), 64, { N: 16384, r: 8, p: 1 });
  const want = Buffer.from(keyHex, 'hex');
  return want.length === key.length && crypto.timingSafeEqual(want, key);
}
if (process.argv.includes('--hash')) {
  const pw = fs.readFileSync(0, 'utf8').replace(/\r?\n$/, '');
  if (!pw) { console.error('empty password'); process.exit(1); }
  process.stdout.write(hashPassword(pw) + '\n');
  process.exit(0);
}

// ------------------------------------------------------------------ config
const config = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
const PORT = Number(config.port || 9800);
const HOST = config.host || '127.0.0.1';
const SECRET = Buffer.from(config.secret, 'hex');
if (!config.user || !config.passHash || SECRET.length < 16) throw new Error('config needs user, passHash and secret');
const BACKUPS = Array.isArray(config.backups) ? config.backups : [{ name: 'KYC app', path: '/var/backups/nanma-kyc' }];
const EXTRA_FOLDERS = (Array.isArray(config.folders) ? config.folders : []).map((f) => typeof f === 'string' ? { name: path.basename(f), path: f } : f).filter((f) => f && f.path);
const SCAN_HOURS = Number(config.scanEveryHours || 6);

// ------------------------------------------------------------------ helpers
const run = (cmd, args, opts = {}) => new Promise((resolve) => {
  execFile(cmd, args, { timeout: opts.timeout || 15000, maxBuffer: 16 * 1024 * 1024, env: { PATH: '/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin', LC_ALL: 'C' } },
    (err, stdout) => resolve(err && !stdout ? '' : String(stdout)));
});
const readText = (p) => fsp.readFile(p, 'utf8').catch(() => null);
const readTextSync = (p) => { try { return fs.readFileSync(p, 'utf8'); } catch { return null; } };
const exists = (p) => fsp.access(p).then(() => true, () => false);
let CLK_TCK = 100;
try { CLK_TCK = Number(execFileSync('getconf', ['CLK_TCK']).toString().trim()) || 100; } catch {}
const PAGE = 4096;

function usersById() {
  const map = {}, homes = {};
  for (const line of (readTextSync('/etc/passwd') || '').split('\n')) {
    const f = line.split(':');
    if (f.length > 5) { map[f[2]] = f[0]; homes[f[0]] = f[5]; }
  }
  return { map, homes };
}

function bootTime() {
  const m = /btime (\d+)/.exec(readTextSync('/proc/stat') || '');
  return m ? Number(m[1]) : Math.floor(Date.now() / 1000 - os.uptime());
}
const BOOT = bootTime();

// ------------------------------------------------------------------ persistent state (charts)
const STATE_FILE = path.join(STATE_DIR, 'state.json');
let state = { minutes: [], days: {}, sizes: null };
try { state = Object.assign(state, JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'))); } catch {}
function saveState() {
  try { fs.writeFileSync(STATE_FILE + '.tmp', JSON.stringify(state)); fs.renameSync(STATE_FILE + '.tmp', STATE_FILE); } catch (e) { console.error('save state:', e.message); }
}

// ------------------------------------------------------------------ CPU / memory sampler
let lastCpu = null, cpuNow = 0, minuteAcc = [], lastProcTicks = new Map(), procCpu = new Map(), lastProcAt = 0;
function readCpu() {
  const line = (readTextSync('/proc/stat') || '').split('\n')[0].trim().split(/\s+/).slice(1).map(Number);
  const idle = line[3] + (line[4] || 0);
  const total = line.reduce((a, b) => a + b, 0);
  return { idle, total };
}
function readMem() {
  const t = readTextSync('/proc/meminfo') || '', g = (k) => { const m = new RegExp('^' + k + ':\\s+(\\d+)', 'm').exec(t); return m ? Number(m[1]) * 1024 : 0; };
  const total = g('MemTotal'), avail = g('MemAvailable');
  return { total, available: avail, used: total - avail, swapTotal: g('SwapTotal'), swapUsed: g('SwapTotal') - g('SwapFree') };
}
function sampleProcTicks() {
  const now = Date.now(), ticks = new Map();
  let pids = [];
  try { pids = fs.readdirSync('/proc').filter((d) => /^\d+$/.test(d)); } catch {}
  for (const pid of pids) {
    const s = readTextSync(`/proc/${pid}/stat`);
    if (!s) continue;
    const f = s.slice(s.lastIndexOf(')') + 2).split(' ');
    ticks.set(pid, Number(f[11]) + Number(f[12]));
  }
  if (lastProcAt) {
    const secs = (now - lastProcAt) / 1000, out = new Map();
    for (const [pid, t] of ticks) { const prev = lastProcTicks.get(pid); if (prev !== undefined) out.set(pid, Math.max(0, (t - prev) / CLK_TCK / secs * 100)); }
    procCpu = out;
  }
  lastProcTicks = ticks; lastProcAt = now;
}
function tick() {
  const c = readCpu();
  if (lastCpu) {
    const dt = c.total - lastCpu.total, di = c.idle - lastCpu.idle;
    cpuNow = dt > 0 ? Math.max(0, Math.min(100, (1 - di / dt) * 100)) : 0;
    minuteAcc.push(cpuNow);
  }
  lastCpu = c;
  sampleProcTicks();
}
function minuteTick() {
  if (!minuteAcc.length) return;
  const mem = readMem();
  const cpu = minuteAcc.reduce((a, b) => a + b, 0) / minuteAcc.length; minuteAcc = [];
  state.minutes.push([Math.floor(Date.now() / 1000), Math.round(cpu * 10) / 10, Math.round(mem.used / mem.total * 1000) / 10]);
  if (state.minutes.length > 1440) state.minutes.splice(0, state.minutes.length - 1440);
}
tick();
setInterval(tick, 10000).unref();
setInterval(minuteTick, 60000).unref();
setInterval(saveState, 5 * 60000).unref();

// ------------------------------------------------------------------ disks
async function disks() {
  const out = await run('df', ['-B1', '-T', '-x', 'tmpfs', '-x', 'devtmpfs', '-x', 'squashfs', '-x', 'overlay', '-x', 'efivarfs', '-x', 'vfat']);
  const rows = [];
  for (const line of out.trim().split('\n').slice(1)) {
    const f = line.trim().split(/\s+/);
    if (f.length < 7) continue;
    rows.push({ device: f[0], type: f[1], total: Number(f[2]), used: Number(f[3]), free: Number(f[4]), mount: f.slice(6).join(' ') });
  }
  return rows;
}

// ------------------------------------------------------------------ listening ports
// Read listening TCP sockets straight from /proc (same data as `ss -ltnp`, no extra tools needed).
function hexToAddr(h) {
  if (h.length === 8) return [3, 2, 1, 0].map((i) => parseInt(h.substr(i * 2, 2), 16)).join('.');
  const words = [];
  for (let w = 0; w < 4; w++) { const x = h.substr(w * 8, 8); words.push(x.substr(6, 2) + x.substr(4, 2) + x.substr(2, 2) + x.substr(0, 2)); }
  const full = words.join('').toLowerCase();
  if (/^0{32}$/.test(full)) return '::';
  if (full === '0'.repeat(31) + '1') return '::1';
  if (full.startsWith('0'.repeat(20) + 'ffff')) return hexToAddr(full.slice(24).match(/../g).reverse().join(''));
  return full.match(/.{4}/g).map((g) => g.replace(/^0+(?=.)/, '')).join(':');
}
async function listening() {
  const socks = new Map();
  for (const f of ['/proc/net/tcp', '/proc/net/tcp6']) {
    for (const line of ((await readText(f)) || '').split('\n').slice(1)) {
      const c = line.trim().split(/\s+/);
      if (c.length < 10 || c[3] !== '0A') continue;
      const [a, p] = c[1].split(':');
      socks.set(c[9], { addr: hexToAddr(a), port: parseInt(p, 16), pids: [], name: '' });
    }
  }
  let pids = [];
  try { pids = await fsp.readdir('/proc'); } catch {}
  for (const pid of pids) {
    if (!/^\d+$/.test(pid)) continue;
    let fds = [];
    try { fds = await fsp.readdir(`/proc/${pid}/fd`); } catch { continue; }
    for (const fd of fds) {
      let l; try { l = await fsp.readlink(`/proc/${pid}/fd/${fd}`); } catch { continue; }
      const m = /^socket:\[(\d+)\]$/.exec(l);
      if (m && socks.has(m[1])) { const s = socks.get(m[1]); if (!s.pids.includes(pid)) s.pids.push(pid); if (!s.name) s.name = ((await readText(`/proc/${pid}/comm`)) || '').trim(); }
    }
  }
  const seen = new Set(), rows = [];
  for (const s of socks.values()) { const k = s.addr + ':' + s.port; if (seen.has(k)) continue; seen.add(k); rows.push(s); }
  return rows;
}
const isLocalAddr = (a) => a === '127.0.0.1' || a === '::1' || a.startsWith('127.') || a === 'localhost';
const isAnyAddr = (a) => a === '0.0.0.0' || a === '*' || a === '::';

// ------------------------------------------------------------------ processes
function readProc(pid, uidMap) {
  const status = readTextSync(`/proc/${pid}/status`);
  if (!status) return null;
  const g = (k) => (new RegExp('^' + k + ':\\s+(.*)$', 'm').exec(status) || [])[1] || '';
  const stat = readTextSync(`/proc/${pid}/stat`) || '';
  const sf = stat.slice(stat.lastIndexOf(')') + 2).split(' ');
  const cmd = (readTextSync(`/proc/${pid}/cmdline`) || '').split('\0').filter(Boolean);
  let cwd = null; try { cwd = fs.readlinkSync(`/proc/${pid}/cwd`); } catch {}
  const cg = readTextSync(`/proc/${pid}/cgroup`) || '';
  const env = {};
  const rawEnv = readTextSync(`/proc/${pid}/environ`);
  if (rawEnv) for (const kv of rawEnv.split('\0')) { const j = kv.indexOf('='); const k = kv.slice(0, j); if (k === 'pm_id' || k === 'name' || k === 'PM2_HOME' || k === 'pm_out_log_path' || k === 'pm_err_log_path') env[k] = kv.slice(j + 1); }
  const uid = g('Uid').split(/\s+/)[0];
  return {
    pid: Number(pid), ppid: Number(g('PPid')), name: g('Name'), user: uidMap[uid] || uid,
    rss: Number((g('VmRSS').match(/\d+/) || [0])[0]) * 1024,
    started: BOOT + Number(sf[19] || 0) / CLK_TCK,
    cmd: cmd.join(' ').slice(0, 300), exe: cmd[0] || '', args: cmd, cwd, cgroup: cg, env,
    cpu: procCpu.get(String(pid)) || 0,
  };
}
function unitOf(cgroup) {
  const m = /\/([^/\n]+\.(service|scope))\s*$/m.exec(cgroup);
  if (/docker[-/]([0-9a-f]{12})/.test(cgroup)) return { kind: 'docker', unit: 'docker:' + /docker[-/]([0-9a-f]{12})/.exec(cgroup)[1] };
  if (!m) return { kind: 'other', unit: '' };
  if (/^session-\d+\.scope$/.test(m[1]) || /^user@/.test(m[1])) return { kind: 'manual', unit: m[1] };
  return { kind: 'systemd', unit: m[1] };
}

async function pm2Dumps(homes) {
  const out = [];
  const dirs = new Set();
  for (const [user, home] of Object.entries(homes)) if (home && home !== '/' && !home.startsWith('/nonexistent')) dirs.add(JSON.stringify([user, path.join(home, '.pm2')]));
  for (const d of dirs) {
    const [user, pm2home] = JSON.parse(d);
    const txt = await readText(path.join(pm2home, 'dump.pm2'));
    if (!txt) continue;
    try {
      for (const e of JSON.parse(txt)) out.push({ user, pm2home, name: e.name, cwd: e.pm_cwd || (e.pm_exec_path ? path.dirname(e.pm_exec_path) : null), out: e.pm_out_log_path, err: e.pm_err_log_path });
    } catch {}
  }
  return out;
}

async function fileSize(p) { try { return (await fsp.stat(p)).size; } catch { return null; } }

async function apps(ports) {
  const { map: uidMap, homes } = usersById();
  let pids = [];
  try { pids = fs.readdirSync('/proc').filter((d) => /^\d+$/.test(d)); } catch {}
  const procs = [];
  for (const pid of pids) { const p = readProc(pid, uidMap); if (p && p.exe) procs.push(p); }
  const byPid = new Map(procs.map((p) => [String(p.pid), p]));
  const portByPid = new Map();
  for (const l of ports) for (const pid of l.pids) { if (!portByPid.has(pid)) portByPid.set(pid, []); portByPid.get(pid).push(l); }

  const groups = new Map();
  const add = (key, base, p) => {
    if (!groups.has(key)) groups.set(key, Object.assign({ pids: [], rss: 0, cpu: 0, ports: [], started: Infinity, cwd: null, cmd: '', status: 'running' }, base));
    const g = groups.get(key);
    g.pids.push(p.pid); g.rss += p.rss; g.cpu += p.cpu;
    if (p.started < g.started) { g.started = p.started; g.cmd = p.cmd; }
    if (!g.cwd && p.cwd && p.cwd !== '/') g.cwd = p.cwd;
    for (const l of portByPid.get(String(p.pid)) || []) if (!g.ports.some((x) => x.port === l.port && x.addr === l.addr)) g.ports.push({ port: l.port, addr: l.addr });
    return g;
  };
  // Children (worker processes) inherit their parent's group.
  const groupOfPid = new Map();
  const sorted = procs.slice().sort((a, b) => a.pid - b.pid);
  for (const p of sorted) {
    let key = null, base = null;
    const u = unitOf(p.cgroup);
    if (p.env.pm_id !== undefined && p.env.name) {
      key = `pm2:${p.user}:${p.env.name}`;
      base = { kind: 'pm2', name: p.env.name, user: p.user, pm2home: p.env.PM2_HOME || null, outLog: p.env.pm_out_log_path, errLog: p.env.pm_err_log_path };
    } else if (/^PM2 v[\d.]+: God Daemon/.test(p.cmd)) {
      continue; // pm2's own manager process
    } else if (groupOfPid.has(String(p.ppid)) && groupOfPid.get(String(p.ppid)).cg === p.cgroup) {
      key = groupOfPid.get(String(p.ppid)).key;
    } else if (portByPid.has(String(p.pid))) {
      if (u.kind === 'systemd') { key = `svc:${u.unit}`; base = { kind: 'service', name: u.unit.replace(/\.service$/, ''), user: p.user }; }
      else if (u.kind === 'docker') { key = u.unit; base = { kind: 'docker', name: u.unit, user: p.user }; }
      else { key = `proc:${p.pid}`; base = { kind: 'manual', name: p.name, user: p.user }; }
    }
    if (!key) continue;
    groupOfPid.set(String(p.pid), { key, cg: p.cgroup });
    add(key, base || {}, p);
  }
  // Service units without a direct listener but with listening children (e.g. nginx workers) are covered above.
  const list = [...groups.values()];

  // PM2 apps that are saved but not running.
  const dumps = await pm2Dumps(homes);
  for (const d of dumps) {
    const running = list.find((g) => g.kind === 'pm2' && g.name === d.name && g.user === d.user);
    if (running) { running.outLog = running.outLog || d.out; running.errLog = running.errLog || d.err; if (!running.cwd) running.cwd = d.cwd; continue; }
    list.push({ kind: 'pm2', name: d.name, user: d.user, pids: [], rss: 0, cpu: 0, ports: [], started: null, cwd: d.cwd, cmd: '', status: 'stopped', outLog: d.out, errLog: d.err });
  }
  for (const g of list) {
    if (g.started === Infinity) g.started = null;
    g.cpu = Math.round(g.cpu * 10) / 10;
    g.ports.sort((a, b) => a.port - b.port);
    if (g.kind === 'pm2') {
      const [a, b] = await Promise.all([g.outLog ? fileSize(g.outLog) : null, g.errLog ? fileSize(g.errLog) : null]);
      g.logBytes = (a || 0) + (b || 0);
    }
    delete g.outLog; delete g.errLog;
  }
  // Databases: read their data folder from the config file or command line.
  for (const g of list) {
    const p = byPid.get(String(g.pids[0]));
    if (!p) continue;
    const exe = path.basename(p.exe);
    let engine = null, dataDir = null;
    if (/^mongod/.test(exe) || p.name === 'mongod') {
      engine = 'MongoDB';
      const ci = p.args.indexOf('--config') >= 0 ? p.args.indexOf('--config') : p.args.indexOf('-f');
      const confPath = ci >= 0 ? p.args[ci + 1] : (p.args.find((a) => a.startsWith('--config=')) || '').slice(9) || null;
      const dbi = p.args.indexOf('--dbpath');
      if (dbi >= 0) dataDir = p.args[dbi + 1];
      else if (confPath) { const c = readTextSync(confPath) || ''; dataDir = ((/^\s*dbPath:\s*["']?([^\s"']+)/m.exec(c)) || [])[1] || null; }
      if (!dataDir) dataDir = '/data/db';
    } else if (/^(mysqld|mariadbd)$/.test(p.name)) { engine = p.name === 'mariadbd' ? 'MariaDB' : 'MySQL'; dataDir = '/var/lib/mysql'; }
    else if (/^postgres/.test(p.name)) { engine = 'PostgreSQL'; const di = p.args.indexOf('-D'); dataDir = di >= 0 ? p.args[di + 1] : '/var/lib/postgresql'; }
    else if (/^redis-server/.test(p.name)) { engine = 'Redis'; dataDir = '/var/lib/redis'; }
    if (engine) { g.db = { engine, dataDir }; }
  }
  list.sort((a, b) => (a.kind === 'pm2' ? 0 : 1) - (b.kind === 'pm2' ? 0 : 1) || a.name.localeCompare(b.name));
  return list;
}

// ------------------------------------------------------------------ nginx sites
function stripComments(t) { return t.split('\n').map((l) => l.replace(/(^|\s)#.*$/, '')).join('\n'); }
function serverBlocks(text) {
  const t = stripComments(text), blocks = [];
  const re = /\bserver\s*\{/g; let m;
  while ((m = re.exec(t))) {
    let depth = 1, i = m.index + m[0].length;
    for (; i < t.length && depth; i++) { if (t[i] === '{') depth++; else if (t[i] === '}') depth--; }
    blocks.push(t.slice(m.index + m[0].length, i - 1));
    re.lastIndex = i;
  }
  return blocks;
}
const directive = (body, name) => [...body.matchAll(new RegExp('(?:^|[;{}\\s])' + name + '\\s+([^;{}]+);', 'g'))].map((m) => m[1].trim());

const certCache = new Map();
async function certInfo(p) {
  if (certCache.has(p) && Date.now() - certCache.get(p).at < 3600e3) return certCache.get(p).v;
  let v = null;
  try {
    const pem = await fsp.readFile(p, 'utf8');
    const first = pem.match(/-----BEGIN CERTIFICATE-----[\s\S]+?-----END CERTIFICATE-----/);
    const c = new crypto.X509Certificate(first ? first[0] : pem);
    v = { expires: Math.floor(new Date(c.validTo).getTime() / 1000), issuer: (/O=([^\n]+)/.exec(c.issuer) || [])[1] || '' };
  } catch {}
  certCache.set(p, { at: Date.now(), v });
  return v;
}

async function sites() {
  const files = [];
  for (const dir of ['/etc/nginx/sites-enabled', '/etc/nginx/conf.d']) {
    let names = [];
    try { names = await fsp.readdir(dir); } catch { continue; }
    for (const n of names) if (dir.endsWith('sites-enabled') || n.endsWith('.conf')) files.push(path.join(dir, n));
  }
  const bySite = new Map();
  for (const f of files) {
    const text = await readText(f);
    if (!text) continue;
    for (const b of serverBlocks(text)) {
      const names = directive(b, 'server_name').flatMap((s) => s.split(/\s+/)).filter((n) => n && n !== '_' && n !== 'localhost');
      if (!names.length) continue;
      const key = names[0].replace(/^www\./, '');
      if (!bySite.has(key)) bySite.set(key, { domain: key, names: new Set(), file: f, ssl: false, cert: null, upstreams: new Set(), roots: new Set(), redirectOnly: true });
      const s = bySite.get(key);
      names.forEach((n) => s.names.add(n));
      const listens = directive(b, 'listen');
      if (listens.some((l) => /\b443\b|ssl/.test(l))) s.ssl = true;
      const cert = directive(b, 'ssl_certificate')[0];
      if (cert) s.cert = cert;
      for (const pp of directive(b, 'proxy_pass')) {
        const m = /^https?:\/\/(?:\[[^\]]+\]|[^:/]+):(\d+)/.exec(pp);
        s.upstreams.add(m ? Number(m[1]) : pp);
      }
      for (const r of directive(b, 'root')) s.roots.add(r);
      if (!/^\s*return\s+30[12]/m.test(b) || directive(b, 'proxy_pass').length || directive(b, 'root').length) s.redirectOnly = false;
    }
  }
  const out = [];
  for (const s of bySite.values()) {
    const c = s.cert ? await certInfo(s.cert) : null;
    out.push({ domain: s.domain, names: [...s.names], file: s.file, ssl: s.ssl, certExpires: c ? c.expires : null, certIssuer: c ? c.issuer : null, upstreams: [...s.upstreams], roots: [...s.roots] });
  }
  out.sort((a, b) => a.domain.localeCompare(b.domain));
  return out;
}

// ------------------------------------------------------------------ folder sizes (slow, cached)
let scanning = false, scanStarted = 0;
async function scanSizes(extraPaths) {
  if (scanning) return; scanning = true; scanStarted = Date.now();
  try {
    const nice = ['-n', '19', 'ionice', '-c3', 'du', '-xb', '-d2', '/'];
    const out = await run('nice', nice, { timeout: 20 * 60000 });
    const tree = {};
    for (const line of out.trim().split('\n')) { const i = line.indexOf('\t'); if (i > 0) tree[line.slice(i + 1)] = Number(line.slice(0, i)); }
    const extra = {};
    const todo = [...new Set(extraPaths)].filter((p) => p && p.startsWith('/') && !(p in tree));
    for (const p of todo) {
      if (!(await exists(p))) continue;
      const o = await run('nice', ['-n', '19', 'ionice', '-c3', 'du', '-sb', p], { timeout: 10 * 60000 });
      const n = Number(o.split('\t')[0]); if (!Number.isNaN(n) && o) extra[p] = n;
    }
    state.sizes = { at: Math.floor(Date.now() / 1000), seconds: Math.round((Date.now() - scanStarted) / 1000), tree, extra };
    saveState();
  } catch (e) { console.error('scan:', e.message); }
  scanning = false;
}
let lastExtraPaths = [];
function scheduleScans() {
  const due = () => !state.sizes || Date.now() / 1000 - state.sizes.at > SCAN_HOURS * 3600;
  setTimeout(() => { if (due()) scanSizes(lastExtraPaths); }, 20000).unref();
  setInterval(() => { if (due()) scanSizes(lastExtraPaths); }, 15 * 60000).unref();
}

// ------------------------------------------------------------------ backups
async function backups() {
  const out = [];
  for (const b of BACKUPS) {
    const r = { name: b.name, path: b.path, exists: false, count: 0, newest: null, newestName: null };
    let entries = [];
    try { entries = await fsp.readdir(b.path); r.exists = true; } catch {}
    for (const e of entries) {
      try { const st = await fsp.stat(path.join(b.path, e)); r.count++; if (!r.newest || st.mtimeMs > r.newest * 1000) { r.newest = Math.floor(st.mtimeMs / 1000); r.newestName = e; } } catch {}
    }
    out.push(r);
  }
  // Scheduled jobs that mention backups (cron), shown so you can see what runs and when.
  const jobs = [];
  const cronFiles = ['/etc/crontab'];
  for (const d of ['/etc/cron.d', '/var/spool/cron/crontabs']) { try { for (const n of await fsp.readdir(d)) cronFiles.push(path.join(d, n)); } catch {} }
  for (const f of cronFiles) {
    const t = await readText(f); if (!t) continue;
    for (const line of t.split('\n')) {
      if (/^\s*#/.test(line) || !/backup|dump|rclone|restic|borg/i.test(line)) continue;
      const user = f.startsWith('/var/spool') ? path.basename(f) : null;
      jobs.push({ file: f, user, line: line.trim().replace(/(--password[= ]|PASSWORD=|:\/\/[^:@\s]+:)[^\s@]+/gi, '$1•••').slice(0, 220) });
    }
  }
  for (const d of ['/etc/cron.daily', '/etc/cron.weekly']) { try { for (const n of await fsp.readdir(d)) if (/backup/i.test(n)) jobs.push({ file: path.join(d, n), user: 'root', line: `${path.basename(d)}: ${n}` }); } catch {} }
  const rclone = (await run('sh', ['-c', 'command -v rclone'])).trim() !== '';
  return { folders: out, jobs, rclone };
}

// ------------------------------------------------------------------ health / updates
async function systemInfo() {
  const osr = (await readText('/etc/os-release')) || '';
  const pretty = (/^PRETTY_NAME="?([^"\n]+)/m.exec(osr) || [])[1] || os.type();
  const upd = (await readText('/var/lib/update-notifier/updates-available')) || '';
  const updates = Number((/(\d+) updates? can be applied/.exec(upd) || [])[1] || 0);
  const security = Number((/(\d+) of these updates? (?:is a|are) (?:standard )?security update/.exec(upd) || /(\d+) (?:standard )?security updates?/.exec(upd) || [])[1] || 0);
  const reboot = await exists('/var/run/reboot-required');
  const failedOut = await run('systemctl', ['list-units', '--failed', '--no-legend', '--plain', '--no-pager']);
  const failed = failedOut.trim().split('\n').filter(Boolean).map((l) => l.trim().split(/\s+/)[0]);
  return { hostname: os.hostname(), os: pretty, kernel: os.release(), cpus: os.cpus().length, uptime: Math.floor(os.uptime()), load: os.loadavg().map((x) => Math.round(x * 100) / 100), updates, security, reboot, failed };
}

let cache = null, cacheAt = 0, building = null;
async function status() {
  if (cache && Date.now() - cacheAt < 4000) return cache;
  if (building) return building;
  building = (async () => {
    const [sys, dsk, ports, st, bk] = await Promise.all([systemInfo(), disks(), listening(), sites(), backups()]);
    const ap = await apps(ports);
    const mem = readMem();
    // Paths whose size we want even when they are deeper than two levels.
    lastExtraPaths = [
      ...ap.map((a) => a.cwd), ...ap.filter((a) => a.db).map((a) => a.db.dataDir),
      ...st.flatMap((s) => s.roots), ...BACKUPS.map((b) => b.path), ...EXTRA_FOLDERS.map((f) => f.path),
      ...ap.filter((a) => a.kind === 'pm2').map((a) => { const { homes } = usersById(); return homes[a.user] ? path.join(homes[a.user], '.pm2') : null; }),
    ].filter(Boolean);
    const root = dsk.find((d) => d.mount === '/') || dsk[0];
    if (root) { const day = new Date().toISOString().slice(0, 10); state.days[day] = [root.used, root.total]; const keys = Object.keys(state.days).sort(); while (keys.length > 180) delete state.days[keys.shift()]; }
    cache = {
      now: Math.floor(Date.now() / 1000), system: sys, cpu: Math.round(cpuNow * 10) / 10, memory: mem, disks: dsk,
      ports: ports.map(({ addr, port, name }) => ({ addr, port, name })), sites: st, apps: ap, backups: bk, folders: EXTRA_FOLDERS,
      sizes: state.sizes, scanning, scanStarted: scanning ? Math.floor(scanStarted / 1000) : null, scanEveryHours: SCAN_HOURS,
      history: { minutes: state.minutes, days: state.days },
    };
    cacheAt = Date.now();
    return cache;
  })().finally(() => { building = null; });
  return building;
}

// ------------------------------------------------------------------ auth
const COOKIE = 'sdash';
const SESSION_HOURS = 12;
const sign = (v) => crypto.createHmac('sha256', SECRET).update(v + '|' + config.passHash).digest('base64url');
function makeSession() { const exp = Math.floor(Date.now() / 1000) + SESSION_HOURS * 3600; const v = `${exp}.${crypto.randomBytes(8).toString('hex')}`; return `${v}.${sign(v)}`; }
function validSession(req) {
  const m = new RegExp('(?:^|;\\s*)' + COOKIE + '=([^;]+)').exec(req.headers.cookie || '');
  if (!m) return false;
  const parts = m[1].split('.'); if (parts.length !== 3) return false;
  const v = parts[0] + '.' + parts[1], want = sign(v);
  if (want.length !== parts[2].length || !crypto.timingSafeEqual(Buffer.from(want), Buffer.from(parts[2]))) return false;
  return Number(parts[0]) > Date.now() / 1000;
}
const failures = new Map();
function clientIp(req) { const ra = req.socket.remoteAddress || ''; return (isLocalAddr(ra.replace(/^::ffff:/, '')) && req.headers['x-real-ip']) || ra; }
function locked(ip) { const f = failures.get(ip); return f && f.count >= 8 && Date.now() - f.first < 15 * 60000; }
function fail(ip) { const f = failures.get(ip); if (!f || Date.now() - f.first > 15 * 60000) failures.set(ip, { count: 1, first: Date.now() }); else f.count++; }

// ------------------------------------------------------------------ http
const SEC_HEADERS = {
  'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
  'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'X-Frame-Options': 'DENY', 'Cache-Control': 'no-store',
  'X-Robots-Tag': 'noindex, nofollow',
};
const STATIC = { '/app.js': 'application/javascript; charset=utf-8', '/app.css': 'text/css; charset=utf-8', '/favicon.svg': 'image/svg+xml' };
function send(res, code, body, type = 'text/html; charset=utf-8', extra = {}) { res.writeHead(code, Object.assign({ 'Content-Type': type }, SEC_HEADERS, extra)); res.end(body); }
function readBody(req, limit = 4096) {
  return new Promise((resolve, reject) => { let b = ''; req.on('data', (c) => { b += c; if (b.length > limit) { reject(new Error('too large')); req.destroy(); } }); req.on('end', () => resolve(b)); });
}
const page = (name) => fs.readFileSync(path.join(PUBLIC_DIR, name), 'utf8');

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://x');
    const p = url.pathname;
    const secure = req.headers['x-forwarded-proto'] === 'https';
    if (STATIC[p] && req.method === 'GET') return send(res, 200, page(p.slice(1)), STATIC[p], { 'Cache-Control': 'no-cache' });
    if (p === '/login' && req.method === 'GET') return send(res, 200, page('login.html'));
    if (p === '/login' && req.method === 'POST') {
      const ip = clientIp(req);
      if (locked(ip)) return send(res, 429, page('login.html').replace('<!--msg-->', '<p class="err">Too many tries. Wait 15 minutes.</p>'));
      const form = new URLSearchParams(await readBody(req));
      const userOk = crypto.timingSafeEqual(crypto.createHash('sha256').update(String(form.get('user') || '')).digest(), crypto.createHash('sha256').update(config.user).digest());
      const passOk = checkPassword(form.get('password') || '', config.passHash);
      if (!(userOk && passOk)) { fail(ip); return send(res, 401, page('login.html').replace('<!--msg-->', '<p class="err">Wrong username or password.</p>')); }
      failures.delete(ip);
      return send(res, 303, '', 'text/plain', { Location: '/', 'Set-Cookie': `${COOKIE}=${makeSession()}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${SESSION_HOURS * 3600}${secure ? '; Secure' : ''}` });
    }
    if (p === '/logout' && req.method === 'POST') return send(res, 303, '', 'text/plain', { Location: '/login', 'Set-Cookie': `${COOKIE}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0${secure ? '; Secure' : ''}` });

    if (!validSession(req)) {
      if (p.startsWith('/api/')) return send(res, 401, '{"error":"login"}', 'application/json');
      return send(res, 303, '', 'text/plain', { Location: '/login' });
    }
    if (p === '/' && req.method === 'GET') return send(res, 200, page('index.html'));
    if (p === '/api/status' && req.method === 'GET') return send(res, 200, JSON.stringify(await status()), 'application/json');
    if (p === '/api/rescan' && req.method === 'POST') {
      if (req.headers['x-dash'] !== '1') return send(res, 403, '{}', 'application/json');
      if (!scanning && (!state.sizes || Date.now() / 1000 - state.sizes.at > 300)) { await status(); scanSizes(lastExtraPaths); cache = null; }
      return send(res, 202, '{"ok":true}', 'application/json');
    }
    send(res, 404, 'Not found', 'text/plain');
  } catch (e) {
    console.error(e);
    send(res, 500, 'Error', 'text/plain');
  }
});
server.listen(PORT, HOST, () => { console.log(`server dashboard on http://${HOST}:${PORT}`); scheduleScans(); });
process.on('SIGTERM', () => { saveState(); process.exit(0); });
