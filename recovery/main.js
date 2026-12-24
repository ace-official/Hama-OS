'use strict';
// Hama Recovery: açılış menüsünden (hama.recovery=1) açılan kurtarma ekranı. Kabuktan (shell/, runtime/) tamamen ayrıdır:
// ağa bağlanma, tarayıcı, son kararlı sürümü kurma, yeniden başlatma. Root işini hama-recovery-run yapar.
const { app, BrowserWindow, WebContentsView, ipcMain, session, Menu } = require('electron');
const { execFile, spawn } = require('child_process');
const fs = require('fs'), path = require('path');

const DEV = !!process.env.HAMA_DEV;
const ZOOM = process.env.HAMA_NATIVE_SCALE === '1' ? 1 : Math.min(4, Math.max(1, parseFloat(process.env.HAMA_SCALE) || 1));
const ENV = { ...process.env, LC_ALL: 'C' };
const INFO = '/run/hama-recovery-info/info.json', STATUS = '/run/hama-update/status.json';
const readJson = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
const run = (cmd, args, ms = 10000) => new Promise((ok) => execFile(cmd, args, { timeout: ms, env: ENV }, (e, out) => ok(e ? null : out)));
// nmcli -t çıktısı: ':' ayraç, '\:' kaçış
const terse = (l) => { const a = ['']; for (let i = 0; i < l.length; i++) { if (l[i] === '\\') a[a.length - 1] += l[++i] || ''; else if (l[i] === ':') a.push(''); else a[a.length - 1] += l[i]; } return a; };
const lines = (o) => (o || '').split('\n').filter(Boolean).map(terse);

app.commandLine.appendSwitch('disable-features', 'Translate');
Menu.setApplicationMenu(null);
let win = null, web = null, updating = false, startedAt = 0;

function repo() {
  const o = { REPO: 'ace-official/Hama-OS', BRANCH: 'main' };
  try { for (const l of fs.readFileSync('/etc/hama/update.conf', 'utf8').split('\n')) { const m = l.match(/^(REPO|BRANCH)="?([A-Za-z0-9._/-]+)"?$/); if (m) o[m[1]] = m[2]; } } catch { /* varsayılan */ }
  return o;
}
async function stable() {
  const { REPO, BRANCH } = repo();
  try {
    const r = await session.defaultSession.fetch(`https://raw.githubusercontent.com/${REPO}/${BRANCH}/VERSION?t=${Date.now()}`, { cache: 'no-store', signal: AbortSignal.timeout(12000) });
    const v = (await r.text()).trim();
    return r.ok && /^\d+(\.\d+){1,3}$/.test(v) ? v : '';
  } catch { return ''; }
}
async function net() {
  const dev = lines(await run('nmcli', ['-t', '-f', 'DEVICE,TYPE,STATE,CONNECTION', 'device']));
  const eth = dev.filter((d) => d[1] === 'ethernet'), wifi = dev.filter((d) => d[1] === 'wifi');
  const up = (d) => /^connected/.test(d[2] || '');
  return { eth: { present: eth.length > 0, up: eth.some(up) }, wifi: { present: wifi.length > 0, up: wifi.some(up), name: (wifi.find(up) || [])[3] || '' }, online: !!(await stable()) };
}
async function scan() {
  await run('nmcli', ['radio', 'wifi', 'on']);
  const seen = new Map();
  for (const [use, ssid, sig, sec] of lines(await run('nmcli', ['-t', '-f', 'IN-USE,SSID,SIGNAL,SECURITY', 'device', 'wifi', 'list', '--rescan', 'yes'], 20000))) {
    if (!ssid) continue; const o = { ssid, sig: +sig || 0, sec: sec && sec !== '--' ? (/802\.1X/.test(sec) ? 'eap' : 'psk') : '', on: use === '*' };
    const p = seen.get(ssid); if (!p || o.on || (!p.on && o.sig > p.sig)) seen.set(ssid, o);
  }
  return [...seen.values()].sort((a, b) => b.on - a.on || b.sig - a.sig).slice(0, 40);
}
// Şifre komut satırına yazılmaz, nmcli'ye standart girişten verilir
async function connect(ssid, pw) {
  if (typeof ssid !== 'string' || !ssid || ssid.length > 64 || /[\r\n]/.test(String(pw || ''))) return false;
  if (pw) for (const [id, type, uuid] of lines(await run('nmcli', ['-t', '-f', 'NAME,TYPE,UUID', 'connection', 'show']))) if (type === '802-11-wireless' && id === ssid) await run('nmcli', ['connection', 'delete', 'uuid', uuid]);
  return new Promise((ok) => {
    const p = spawn('nmcli', [...(pw ? ['--ask'] : []), 'device', 'wifi', 'connect', ssid], { env: ENV, stdio: ['pipe', 'ignore', 'ignore'] });
    const t = setTimeout(() => p.kill(), 45000);
    p.on('error', () => ok(false)); p.on('exit', (c) => { clearTimeout(t); ok(c === 0); });
    p.stdin.on('error', () => {}); p.stdin.end(pw ? `${pw}\n` : '');
  });
}

// ---------------- Tarayıcı: tek sayfa, geçmişi ve çerezleri bellekte; indirme, izin ve yerel dosya kapalı ----------------
const HOME_URL = 'https://www.google.com/';
const okUrl = (u) => /^https?:\/\//i.test(u);
function toUrl(q) {
  q = String(q || '').trim(); if (okUrl(q)) return q;
  if (/^[a-z][a-z0-9+.-]*:/i.test(q) && !/^[\w.-]+:\d+/.test(q)) return HOME_URL;
  if (/^[^\s/]+\.[a-z]{2,}(:\d+)?(\/.*)?$/i.test(q)) return 'https://' + q;
  return 'https://www.google.com/search?q=' + encodeURIComponent(q);
}
const webState = () => { if (web && win) win.webContents.send('web', { url: web.webContents.getURL(), title: web.webContents.getTitle(), back: web.webContents.navigationHistory.canGoBack(), fwd: web.webContents.navigationHistory.canGoForward(), busy: web.webContents.isLoading() }); };
const BAR = 52;
function place() { if (!web || !win) return; const [w, h] = win.getContentSize(), top = Math.round(BAR * ZOOM); web.setBounds({ x: 0, y: top, width: w, height: h - top }); }
function webOpen() {
  if (web || updating) return;
  const ses = session.fromPartition('recovery-web');
  ses.setPermissionRequestHandler((_w, _p, cb) => cb(false)); ses.setPermissionCheckHandler(() => false);
  ses.removeAllListeners('will-download'); ses.on('will-download', (e) => e.preventDefault());
  web = new WebContentsView({ webPreferences: { session: ses, sandbox: true, contextIsolation: true, nodeIntegration: false, zoomFactor: ZOOM, devTools: false } });
  const wc = web.webContents;
  wc.setUserAgent(wc.getUserAgent().replace(/ (hama-recovery|Electron)\/\S+/gi, ''));
  wc.setWindowOpenHandler(({ url }) => { if (okUrl(url)) wc.loadURL(url).catch(() => {}); return { action: 'deny' }; });
  wc.on('will-navigate', (e, u) => { if (!okUrl(u)) e.preventDefault(); });
  for (const ev of ['did-navigate', 'did-navigate-in-page', 'did-start-loading', 'did-stop-loading', 'page-title-updated']) wc.on(ev, webState);
  wc.on('did-fail-load', (_e, code, _d, url, main) => { if (main && code !== -3) win.webContents.send('web', { fail: true, url }); });
  win.contentView.addChildView(web); place(); wc.loadURL(HOME_URL).catch(() => {}); wc.focus();
}
function webClose() { if (!web) return; win.contentView.removeChildView(web); web.webContents.close(); web = null; }

const H = {
  info: () => ({ ...(readJson(INFO) || {}), updating }),
  net, scan, connect, stable,
  shown: () => { try { fs.writeFileSync(path.join(process.env.HOME || '/tmp', 'shown'), ''); } catch { /* */ } },
  update: async () => {
    if (updating) return true; webClose();
    updating = true; startedAt = Date.now();
    const ok = (await run('systemctl', ['start', '--no-block', 'hama-recovery-update.service'])) !== null;
    if (!ok) updating = false;
    return ok;
  },
  progress: async () => {
    // Önceki denemeden kalan sonuç bu denemeninki sanılmasın
    let at = 0; try { at = fs.statSync(STATUS).mtimeMs; } catch { /* henüz yok */ }
    const s = (at >= startedAt - 50 && readJson(STATUS)) || { state: 'running', step: '', percent: 0 };
    if (s.state !== 'running') updating = false;
    // Servis durduysa ama sonuç yazmadıysa ekran beklemede kalmasın
    else if (/^(failed|inactive)/.test((await run('systemctl', ['show', '-p', 'ActiveState', '--value', 'hama-recovery-update.service'])) || '')) { const n = readJson(STATUS) || {}; return n.state === 'running' ? { state: 'error', step: '' } : n; }
    return s;
  },
  power: (a) => { if (updating) return false; run('systemctl', [a === 'off' ? 'poweroff' : 'reboot'], 20000); return true; },
  webOpen, webClose,
  webNav: (op, q) => {
    if (!web) return; const wc = web.webContents, n = wc.navigationHistory;
    if (op === 'back' && n.canGoBack()) n.goBack(); else if (op === 'fwd' && n.canGoForward()) n.goForward();
    else if (op === 'reload') { if (wc.isLoading()) wc.stop(); else wc.reload(); } else if (op === 'go') { wc.loadURL(toUrl(q)).catch(() => {}); wc.focus(); }
  },
};
for (const [k, f] of Object.entries(H)) ipcMain.handle(k, (e, ...a) => { if (!win || e.sender !== win.webContents) throw new Error('no'); return f(...a); });

app.whenReady().then(() => {
  win = new BrowserWindow({ fullscreen: !DEV, kiosk: !DEV, width: 1280, height: 800, frame: DEV, backgroundColor: '#000000', show: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), sandbox: true, contextIsolation: true, nodeIntegration: false, zoomFactor: ZOOM, devTools: DEV } });
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('render-process-gone', () => app.exit(1));
  win.on('resize', place);
  win.loadFile(path.join(__dirname, 'index.html'));
});
app.on('window-all-closed', () => app.quit());
