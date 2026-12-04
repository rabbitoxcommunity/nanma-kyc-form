'use strict';
(() => {
  const $ = (s) => document.querySelector(s);
  const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const bytes = (n) => {
    if (n == null || isNaN(n)) return '–';
    const u = ['B', 'KB', 'MB', 'GB', 'TB']; let i = 0; n = Number(n);
    while (n >= 1024 && i < u.length - 1) { n /= 1024; i++; }
    return (n >= 100 || i === 0 ? Math.round(n) : n.toFixed(1)) + ' ' + u[i];
  };
  const dur = (s) => {
    if (s == null) return '–'; s = Math.max(0, Math.floor(s));
    const d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60);
    if (d) return d + 'd ' + h + 'h'; if (h) return h + 'h ' + m + 'm'; if (m) return m + 'm'; return s + 's';
  };
  const ago = (t, now) => t ? dur(now - t) + ' ago' : 'never';
  const pct = (a, b) => b ? Math.round(a / b * 1000) / 10 : 0;
  const level = (p, w, c) => p >= c ? 'crit' : p >= w ? 'warn' : '';
  const clock = (t) => new Date(t * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const day = (d) => new Date(d + 'T00:00:00').toLocaleDateString([], { day: 'numeric', month: 'short' });

  let data = null, open = new Set(['/var', '/var/www']), lastOk = 0;

  function sizeOf(p) {
    const s = data.sizes; if (!s || !p) return null;
    if (p in s.tree) return s.tree[p];
    if (p in s.extra) return s.extra[p];
    return null;
  }
  const kindLabel = { pm2: 'PM2', service: 'Service', docker: 'Docker', manual: 'Started by hand' };

  // -------------------------------------------------------------- health checks
  function checks(d) {
    const a = [];
    const root = d.disks.find((x) => x.mount === '/') || d.disks[0];
    for (const k of d.disks) { const p = pct(k.used, k.total); if (p >= 85) a.push(['crit', `Disk <b>${esc(k.mount)}</b> is ${p}% full`, `${bytes(k.free)} left.`]); else if (p >= 75) a.push(['warn', `Disk <b>${esc(k.mount)}</b> is ${p}% full`, `${bytes(k.free)} left.`]); }
    const mp = pct(d.memory.used, d.memory.total);
    if (mp >= 90) a.push(['crit', `Memory is ${mp}% used`, 'Apps may slow down or be stopped by the system.']); else if (mp >= 80) a.push(['warn', `Memory is ${mp}% used`, '']);
    for (const u of d.system.failed) a.push(['serious', `Service <b>${esc(u)}</b> has failed`, 'Check it with: <code>systemctl status ' + esc(u) + '</code>']);
    for (const ap of d.apps) {
      if (ap.status === 'stopped') a.push(['serious', `App <b>${esc(ap.name)}</b> is saved in PM2 but not running`, `User ${esc(ap.user)}. Start it with <code>pm2 start ${esc(ap.name)}</code> as that user.`]);
      if (ap.logBytes > 500 * 1048576) a.push(['warn', `Logs of <b>${esc(ap.name)}</b> are ${bytes(ap.logBytes)}`, 'Run <code>pm2 flush</code> as ' + esc(ap.user) + ', or install pm2-logrotate.']);
      if (ap.db) for (const p of ap.ports) if (p.addr === '0.0.0.0' || p.addr === '*' || p.addr === '::') a.push(['serious', `${esc(ap.db.engine)} on port ${p.port} accepts connections from any address`, 'Make sure the firewall blocks this port, or bind it to 127.0.0.1.']);
    }
    for (const s of d.sites) {
      if (s.certExpires) { const days = Math.floor((s.certExpires - d.now) / 86400); if (days < 0) a.push(['crit', `SSL for <b>${esc(s.domain)}</b> has expired`, '']); else if (days < 14) a.push([days < 5 ? 'crit' : 'warn', `SSL for <b>${esc(s.domain)}</b> expires in ${days} days`, 'Check with: <code>certbot renew --dry-run</code>']); }
      for (const up of s.upstreams) if (typeof up === 'number' && !d.ports.some((p) => p.port === up)) a.push(['crit', `<b>${esc(s.domain)}</b> points to port ${up}, but nothing is running there`, 'The site shows an error (502) until its app is started.']);
    }
    for (const b of d.backups.folders) {
      if (!b.exists || !b.newest) a.push(['warn', `No backups found for <b>${esc(b.name)}</b>`, `Nothing in ${esc(b.path)} yet.`]);
      else if (d.now - b.newest > 36 * 3600) a.push(['warn', `Last backup of <b>${esc(b.name)}</b> was ${ago(b.newest, d.now)}`, '']);
    }
    if (d.system.security) a.push(['warn', `${d.system.security} security updates are waiting`, 'Install with: <code>apt update && apt upgrade</code>']);
    if (d.system.reboot) a.push(['warn', 'A restart is needed to finish updates', 'Run <code>reboot</code> at a quiet time.']);
    return { list: a, root };
  }

  // -------------------------------------------------------------- charts
  function spark(points, max) {
    if (!points.length) return '';
    const w = 300, h = 38, n = points.length;
    const xy = points.map((v, i) => [n === 1 ? w : i / (n - 1) * w, h - 2 - Math.min(1, v / max) * (h - 4)]);
    const d = xy.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('');
    return `<svg class="spark" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true"><path class="area" d="${d}L${w} ${h}L0 ${h}Z" style="fill:var(--bar);opacity:.1"/><path d="${d}" fill="none" stroke="var(--bar)" stroke-width="1.5" vector-effect="non-scaling-stroke"/></svg>`;
  }

  // points: [{x: label, v: number, t: tooltip}]
  let charts = [];
  function lineChart(id, points, opts) { charts.push({ id, points, opts }); return `<div class="chart" id="${id}"></div>`; }
  function drawCharts() { for (const c of charts) drawChart(c.id, c.points, c.opts); }
  function drawChart(id, points, opts) {
    const host = document.getElementById(id); if (!host) return;
    const W = Math.max(240, Math.round(host.clientWidth)), H = 150, L = opts.left || 40, R = 8, T = 8, B = 22;
    const max = opts.max || Math.max(1, ...points.map((p) => p.v)) * 1.15;
    const n = points.length;
    const X = (i) => L + (n === 1 ? (W - L - R) : i / (n - 1) * (W - L - R));
    const Y = (v) => T + (1 - Math.min(1, v / max)) * (H - T - B);
    const ticks = [0, max / 2, max];
    let g = '<g class="grid axis">';
    for (const t of ticks) g += `<line x1="${L}" x2="${W - R}" y1="${Y(t)}" y2="${Y(t)}"/><text x="${L - 6}" y="${Y(t) + 4}" text-anchor="end">${esc(opts.tick(t))}</text>`;
    const step = Math.max(1, Math.ceil(n / Math.max(2, Math.floor((W - L) / 90))));
    for (let i = 0; i < n; i += step) g += `<text x="${X(i)}" y="${H - 5}" text-anchor="middle">${esc(points[i].x)}</text>`;
    g += '</g>';
    const d = points.map((p, i) => (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(p.v).toFixed(1)).join('');
    const area = n ? `<path class="area" d="${d}L${X(n - 1)} ${Y(0)}L${X(0)} ${Y(0)}Z"/>` : '';
    host.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(opts.label)}">${g}${area}<path class="series" d="${d}" vector-effect="non-scaling-stroke"/><line class="cross" y1="${T}" y2="${H - B}" visibility="hidden" vector-effect="non-scaling-stroke"/><circle class="dot" r="4" visibility="hidden" vector-effect="non-scaling-stroke"/><rect x="${L}" y="0" width="${W - L - R}" height="${H}" fill="transparent"/></svg>`;
    {
      const s = host.querySelector('svg'), cross = s.querySelector('.cross'), dot = s.querySelector('.dot'), tip = $('#tip');
      const hide = () => { cross.setAttribute('visibility', 'hidden'); dot.setAttribute('visibility', 'hidden'); tip.hidden = true; };
      s.addEventListener('pointermove', (e) => {
        if (!n) return;
        const r = s.getBoundingClientRect(), vx = (e.clientX - r.left) / r.width * W;
        const i = Math.max(0, Math.min(n - 1, Math.round((vx - L) / (W - L - R) * (n - 1))));
        cross.setAttribute('x1', X(i)); cross.setAttribute('x2', X(i)); cross.setAttribute('visibility', 'visible');
        dot.setAttribute('cx', X(i)); dot.setAttribute('cy', Y(points[i].v)); dot.setAttribute('visibility', 'visible');
        tip.innerHTML = points[i].t; tip.hidden = false;
        const tx = r.left + X(i) / W * r.width, ty = r.top + Y(points[i].v) / H * r.height;
        tip.style.left = Math.min(window.innerWidth - tip.offsetWidth - 8, Math.max(8, tx - tip.offsetWidth / 2)) + 'px';
        tip.style.top = Math.max(8, ty - tip.offsetHeight - 10) + 'px';
      });
      s.addEventListener('pointerleave', hide);
    }
  }

  // -------------------------------------------------------------- sections
  function tiles(d, root) {
    const dp = pct(root.used, root.total), mp = pct(d.memory.used, d.memory.total);
    const mins = d.history.minutes.slice(-120);
    return `<div class="tiles">
      <div class="tile"><div class="label">Disk</div><div class="big">${bytes(root.used)} <small>of ${bytes(root.total)}</small></div>
        <div class="meter" role="meter" aria-valuenow="${dp}" aria-valuemin="0" aria-valuemax="100" aria-label="Disk used"><i class="${level(dp, 75, 85)}" style="width:${dp}%"></i></div>
        <div class="note">${dp}% used · ${bytes(root.free)} free</div></div>
      <div class="tile"><div class="label">Memory</div><div class="big">${bytes(d.memory.used)} <small>of ${bytes(d.memory.total)}</small></div>
        <div class="meter" role="meter" aria-valuenow="${mp}" aria-valuemin="0" aria-valuemax="100" aria-label="Memory used"><i class="${level(mp, 80, 90)}" style="width:${mp}%"></i></div>
        <div class="note">${mp}% used${d.memory.swapTotal ? ' · swap ' + bytes(d.memory.swapUsed) + ' of ' + bytes(d.memory.swapTotal) : ' · no swap'}</div></div>
      <div class="tile"><div class="label">CPU · ${d.system.cpus} core${d.system.cpus > 1 ? 's' : ''}</div><div class="big">${d.cpu}<small>%</small></div>
        <div class="note">Load ${d.system.load.join(' · ')}</div>${spark(mins.map((m) => m[1]), 100)}</div>
      <div class="tile"><div class="label">Running for</div><div class="big">${dur(d.system.uptime)}</div>
        <div class="note">${d.apps.filter((a) => a.status === 'running').length} apps running · ${d.sites.length} websites</div>
        <div class="note">${d.system.updates ? d.system.updates + ' updates available' : 'System up to date'}</div></div>
    </div>`;
  }

  function appForPort(port) { return data.apps.find((a) => a.ports.some((p) => p.port === port)); }

  function sitesCard(d) {
    if (!d.sites.length) return card('Websites', '<div class="empty">No nginx sites found.</div>');
    const rows = d.sites.map((s) => {
      let target = '', folder = null, st = ['good', 'Online'];
      for (const up of s.upstreams) {
        if (typeof up !== 'number') { target += `<span class="sub">${esc(up)}</span>`; continue; }
        const ap = appForPort(up);
        if (ap) { target += `${esc(ap.name)} <span class="muted">:${up}</span>`; folder = folder || ap.cwd; }
        else { target += `<span class="muted">port ${up}</span>`; st = ['crit', 'App down']; }
      }
      if (!s.upstreams.length && s.roots.length) { target = 'Static files'; folder = s.roots[0]; }
      if (!target) target = '<span class="muted">Redirect only</span>';
      let ssl = '<span class="badge warn">No SSL</span>';
      if (s.certExpires) { const days = Math.floor((s.certExpires - d.now) / 86400); ssl = `<span class="badge ${days < 5 ? 'crit' : days < 14 ? 'warn' : 'good'}">${days < 0 ? 'Expired' : days + ' days left'}</span>`; }
      else if (s.ssl) ssl = '<span class="badge plain">SSL on</span>';
      const others = s.names.filter((n) => n !== s.domain);
      return `<tr><td><a href="https://${esc(s.domain)}" target="_blank" rel="noopener noreferrer">${esc(s.domain)}</a>${others.length ? `<span class="sub">also ${esc(others.join(', '))}</span>` : ''}</td>
        <td>${target}${folder ? `<span class="sub mono">${esc(folder)}</span>` : ''}</td>
        <td><span class="badge ${st[0]}">${st[1]}</span></td><td>${ssl}</td>
        <td class="num">${folder ? bytes(sizeOf(folder)) : '–'}</td></tr>`;
    }).join('');
    return card('Websites', `<div class="tw"><table><thead><tr><th>Domain</th><th>Runs</th><th>Status</th><th>SSL certificate</th><th class="num">Folder size</th></tr></thead><tbody>${rows}</tbody></table></div>`, `${d.sites.length} in nginx`);
  }

  function appsCard(d) {
    const list = d.apps.filter((a) => !a.db);
    if (!list.length) return card('Apps', '<div class="empty">No apps found.</div>');
    const rows = list.map((a) => `<tr>
      <td><b>${esc(a.name)}</b><span class="sub">${esc(kindLabel[a.kind] || a.kind)} · user ${esc(a.user)}</span></td>
      <td>${a.status === 'running' ? '<span class="badge good">Running</span>' : '<span class="badge serious">Stopped</span>'}</td>
      <td>${a.ports.map((p) => `<span class="mono">${p.port}</span>${/^(127\.|::1)/.test(p.addr) ? '' : ' <span class="badge plain info">public</span>'}`).join('<br>') || '<span class="muted">–</span>'}</td>
      <td class="num">${a.status === 'running' ? a.cpu + '%' : '–'}</td>
      <td class="num">${a.status === 'running' ? bytes(a.rss) : '–'}</td>
      <td class="num">${a.started ? dur(d.now - a.started) : '–'}</td>
      <td>${a.cwd ? `<span class="mono">${esc(a.cwd)}</span><span class="sub">${bytes(sizeOf(a.cwd))}${a.logBytes ? ' · logs ' + bytes(a.logBytes) : ''}</span>` : '<span class="muted">–</span>'}</td></tr>`).join('');
    return card('Apps and services', `<div class="tw"><table><thead><tr><th>Name</th><th>Status</th><th>Port</th><th class="num">CPU</th><th class="num">Memory</th><th class="num">Up for</th><th>Folder</th></tr></thead><tbody>${rows}</tbody></table></div>`, 'Anything run by PM2 or listening on a port');
  }

  function dbCard(d) {
    const list = d.apps.filter((a) => a.db);
    if (!list.length) return card('Databases', '<div class="empty">No databases found.</div>');
    const rows = list.map((a) => {
      const pub = a.ports.some((p) => !/^(127\.|::1)/.test(p.addr));
      return `<tr><td><b>${esc(a.db.engine)}</b><span class="sub">${esc(a.name)} · user ${esc(a.user)}</span></td>
      <td>${a.ports.map((p) => `<span class="mono">${esc(p.addr)}:${p.port}</span>`).join('<br>')}</td>
      <td>${pub ? '<span class="badge serious">Open on network</span>' : '<span class="badge good">This server only</span>'}</td>
      <td class="num">${bytes(a.rss)}</td>
      <td><span class="mono">${esc(a.db.dataDir)}</span></td><td class="num">${bytes(sizeOf(a.db.dataDir))}</td></tr>`;
    }).join('');
    return card('Databases', `<div class="tw"><table><thead><tr><th>Database</th><th>Address</th><th>Reachable from</th><th class="num">Memory</th><th>Data folder</th><th class="num">Size</th></tr></thead><tbody>${rows}</tbody></table></div>`);
  }

  function projectFolders(d) {
    const seen = new Map();
    const add = (p, label) => { if (p && p !== '/' && !seen.has(p)) seen.set(p, label); };
    for (const f of d.folders || []) add(f.path, f.name);
    for (const a of d.apps) { if (a.db) add(a.db.dataDir, a.db.engine + ' data (' + a.name + ')'); else add(a.cwd, a.name); }
    for (const s of d.sites) for (const r of s.roots) add(r, s.domain);
    for (const b of d.backups.folders) add(b.path, 'Backups: ' + b.name);
    for (const f of d.folders || []) add(f.path, f.name);
    return [...seen].map(([p, label]) => ({ p, label, size: sizeOf(p) })).filter((x) => x.size != null).sort((a, b) => b.size - a.size);
  }

  function storageCard(d, root) {
    const s = d.sizes;
    const head = `<small>${s ? 'Measured ' + ago(s.at, d.now) + ' (took ' + dur(s.seconds) + ')' : 'Not measured yet'}</small> ${s && d.now - s.at < 300 && !d.scanning ? '' : `<button id="rescan" ${d.scanning ? 'disabled' : ''}>${d.scanning ? 'Measuring…' : 'Measure now'}</button>`}`;
    if (!s) return card('Storage', `<div class="empty">${d.scanning ? 'Measuring folder sizes. This takes a minute or two at low priority.' : 'Folder sizes have not been measured yet.'}</div>`, head);
    const total = root.total;
    const kids = (parent) => Object.entries(s.tree).filter(([p]) => p !== parent && p.startsWith(parent === '/' ? '/' : parent + '/') && p.slice(parent.length + (parent === '/' ? 0 : 1)).split('/').filter(Boolean).length === 1).sort((a, b) => b[1] - a[1]);
    const row = (p, v, child) => {
      const hasKids = !child && kids(p).length > 0, isOpen = open.has(p);
      return `<div class="brow${child ? ' child' : ''}${hasKids ? ' click' : ''}" ${hasKids ? `data-path="${esc(p)}" role="button" tabindex="0" aria-expanded="${isOpen}"` : ''}>
        <div class="name mono">${child ? '' : `<span class="caret">${hasKids ? (isOpen ? '▾' : '▸') : ''}</span>`}${esc(child ? p.split('/').pop() : p)}</div>
        <div class="track"><i style="width:${Math.max(0.3, v / total * 100)}%"></i></div><div class="val">${bytes(v)}</div></div>`;
    };
    let tree = '';
    for (const [p, v] of kids('/').filter(([, v]) => v > 1048576)) {
      tree += row(p, v, false);
      if (open.has(p)) for (const [c, cv] of kids(p).filter(([, v]) => v > 5 * 1048576).slice(0, 12)) tree += row(c, cv, true);
    }
    const pf = projectFolders(d);
    const proj = pf.map((x) => `<div class="brow"><div class="name" title="${esc(x.p)}">${esc(x.label)}<span class="sub mono">${esc(x.p)}</span></div><div class="track"><i style="width:${Math.max(0.3, x.size / total * 100)}%"></i></div><div class="val">${bytes(x.size)}</div></div>`).join('');
    const days = Object.entries(d.history.days).sort();
    const growth = days.length >= 2 ? `<div style="margin-top:18px"><p class="chart-title">Disk used per day <span>last ${days.length} days</span></p>${lineChart('c-days', days.map(([k, v]) => ({ x: day(k), v: v[0], t: `${day(k)}: <b>${bytes(v[0])}</b> used` })), { left: 52, tick: (t) => bytes(t), label: 'Disk used per day' })}</div>` : '';
    return card('Storage', `<div class="body grid2">
      <div><p class="chart-title">Your projects <span>size on disk</span></p><div class="bars">${proj || '<span class="muted">None found.</span>'}</div></div>
      <div><p class="chart-title">Whole disk by folder <span>click to open</span></p><div class="bars" id="tree">${tree}</div>
      <p class="legend-note">Bar length is the share of the ${bytes(total)} disk.</p></div></div>
      ${growth ? `<div class="body">${growth}</div>` : ''}`, head);
  }

  function historyCard(d) {
    const m = d.history.minutes;
    if (m.length < 2) return card('Last 24 hours', '<div class="empty">Collecting data. Charts appear after a few minutes.</div>');
    const pts = (k, label) => m.map((r) => ({ x: clock(r[0]), v: r[k], t: `${clock(r[0])} · ${label} <b>${r[k]}%</b>` }));
    return card('Last 24 hours', `<div class="body grid2">
      <div><p class="chart-title">CPU <span>average per minute</span></p>${lineChart('c-cpu', pts(1, 'CPU'), { max: 100, tick: (t) => Math.round(t) + '%', label: 'CPU use over the last 24 hours' })}</div>
      <div><p class="chart-title">Memory <span>share in use</span></p>${lineChart('c-mem', pts(2, 'Memory'), { max: 100, tick: (t) => Math.round(t) + '%', label: 'Memory use over the last 24 hours' })}</div></div>`);
  }

  function backupsCard(d) {
    const b = d.backups;
    const rows = b.folders.map((f) => {
      const age = f.newest ? d.now - f.newest : null;
      const badge = !f.newest ? '<span class="badge warn">None yet</span>' : age > 36 * 3600 ? '<span class="badge warn">Old</span>' : '<span class="badge good">Recent</span>';
      return `<tr><td><b>${esc(f.name)}</b><span class="sub mono">${esc(f.path)}</span></td><td>${badge}</td><td>${f.newest ? ago(f.newest, d.now) + `<span class="sub mono">${esc(f.newestName)}</span>` : '–'}</td><td class="num">${f.count}</td><td class="num">${bytes(sizeOf(f.path))}</td></tr>`;
    }).join('');
    const jobs = b.jobs.length ? `<ul class="jobs">${b.jobs.map((j) => `<li class="mono">${j.user ? '<span class="muted">' + esc(j.user) + ':</span> ' : ''}${esc(j.line)}</li>`).join('')}</ul>` : '<p class="muted" style="margin:0">No scheduled backup jobs found in cron.</p>';
    return card('Backups', `<div class="tw"><table><thead><tr><th>Backup folder</th><th>Status</th><th>Latest</th><th class="num">Copies</th><th class="num">Size</th></tr></thead><tbody>${rows}</tbody></table></div>
      <div class="body"><p class="chart-title">Scheduled jobs <span>${b.rclone ? 'rclone is installed' : 'rclone is not installed, so copies stay on this server'}</span></p>${jobs}</div>`);
  }

  function portsCard(d) {
    const rows = d.ports.slice().sort((a, b) => a.port - b.port).map((p) => {
      const local = /^(127\.|::1)/.test(p.addr);
      return `<tr><td class="mono">${p.port}</td><td class="mono">${esc(p.addr)}</td><td>${esc(p.name)}</td><td>${local ? '<span class="badge good">This server only</span>' : '<span class="badge info">Open on network</span>'}</td></tr>`;
    }).join('');
    return card('Open ports', `<div class="tw"><table><thead><tr><th>Port</th><th>Address</th><th>Program</th><th>Reachable from</th></tr></thead><tbody>${rows}</tbody></table></div>`, 'Open on network still depends on the firewall');
  }

  function card(title, body, aside) { return `<section class="card"><h2>${esc(title)}${aside ? `<span>${aside.startsWith('<') ? aside : `<small>${esc(aside)}</small>`}</span>` : ''}</h2>${body}</section>`; }

  function render() {
    const d = data;
    const { list, root } = checks(d);
    $('#host').textContent = d.system.hostname;
    $('#sub').textContent = `${d.system.os} · ${d.system.cpus} CPU · ${bytes(d.memory.total)} RAM`;
    const alerts = list.length
      ? list.map(([lv, t, s]) => `<div class="alert ${lv}"><span class="ic" aria-hidden="true">${lv === 'warn' ? '!' : lv === 'good' ? '✓' : '!'}</span><div><span class="sr">${lv === 'crit' ? 'Critical: ' : lv === 'serious' ? 'Problem: ' : 'Warning: '}</span>${t}${s ? `<div style="font-size:12.5px;opacity:.9">${s}</div>` : ''}</div></div>`).join('')
      : '<div class="alert good"><span class="ic" aria-hidden="true">✓</span><div><b>All good.</b> No problems found.</div></div>';
    const y = window.scrollY; charts = [];
    $('#app').innerHTML = `<div class="alerts" role="status">${alerts}</div>${tiles(d, root)}${sitesCard(d)}${appsCard(d)}${dbCard(d)}${storageCard(d, root)}${historyCard(d)}${backupsCard(d)}${portsCard(d)}`;
    drawCharts();
    window.scrollTo(0, y);
    const rs = $('#rescan');
    if (rs) rs.onclick = async () => { rs.disabled = true; rs.textContent = 'Measuring…'; await fetch('/api/rescan', { method: 'POST', headers: { 'X-Dash': '1' } }); setTimeout(load, 1500); };
    const tree = $('#tree');
    if (tree) {
      const toggle = (el) => { const p = el.dataset.path; if (open.has(p)) open.delete(p); else open.add(p); render(); };
      tree.onclick = (e) => { const el = e.target.closest('[data-path]'); if (el) toggle(el); };
      tree.onkeydown = (e) => { const el = e.target.closest('[data-path]'); if (el && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); toggle(el); } };
    }
  }

  async function load() {
    try {
      const r = await fetch('/api/status', { cache: 'no-store' });
      if (r.status === 401) { location.href = '/login'; return; }
      if (!r.ok) throw new Error('HTTP ' + r.status);
      data = await r.json(); lastOk = Date.now();
      if (!$('#tip').hidden) return; // don't redraw under the pointer
      render();
    } catch (e) {
      $('#updated').textContent = 'Could not refresh: ' + e.message;
    }
  }
  let rt; window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(drawCharts, 150); });
  setInterval(() => { if (lastOk) $('#updated').textContent = 'Updated ' + dur((Date.now() - lastOk) / 1000) + ' ago'; }, 1000);
  setInterval(() => { if (!document.hidden) load(); }, 15000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) load(); });
  load();
})();
