'use strict';
// Schnell (torrent): aria2c arka planda çalışır, Hama onu yerel JSON-RPC ile yönetir.
// Uygulama kapansa da indirmeler sürer; aria2 Hama kapanınca (--stop-with-process) kendisi de kapanır.
const { spawn } = require('child_process');
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');

const HOME = os.homedir();
const CONF_DIR = path.join(HOME, '.config', 'hama');
const SESSION = path.join(CONF_DIR, 'schnell.session');
const SETTINGS = path.join(CONF_DIR, 'schnell.json');
const PORT = 6807;
const SECRET = crypto.randomBytes(18).toString('hex');
const RPC_CONF = path.join(CONF_DIR, '.schnell-rpc.conf');
const DEF = { dir: '', down: 0, up: 0, ratio: 1, seed: true, max: 5, dht: true };

let proc = null, starting = null, onEvent = () => {}, watchT = null;
const known = new Map(); // gid -> son durum ('active' | 'done' | 'error')

function which(cmd) {
  for (const d of (process.env.PATH || '/usr/bin:/bin').split(':')) { try { fs.accessSync(path.join(d, cmd), fs.constants.X_OK); return true; } catch { /* */ } }
  return false;
}
const available = () => which('aria2c');

function settings() {
  let s = {}; try { s = JSON.parse(fs.readFileSync(SETTINGS, 'utf8')); } catch { /* */ }
  return { ...DEF, ...s };
}
function saveSettings(s) {
  fs.mkdirSync(CONF_DIR, { recursive: true });
  const o = { ...settings(), ...s };
  o.down = Math.max(0, Math.min(1e6, +o.down || 0)); o.up = Math.max(0, Math.min(1e6, +o.up || 0));
  o.ratio = Math.max(0, Math.min(100, +o.ratio || 0)); o.max = Math.max(1, Math.min(20, Math.round(+o.max || 5)));
  o.seed = !!o.seed; o.dht = !!o.dht; o.dir = typeof o.dir === 'string' ? o.dir : '';
  fs.writeFileSync(SETTINGS, JSON.stringify(o));
  return o;
}
// Ayarları çalışan aria2'ye uygula (KiB/s; 0 = sınırsız)
function globalOpts(s) {
  return {
    'max-overall-download-limit': s.down ? `${s.down}K` : '0', 'max-overall-upload-limit': s.up ? `${s.up}K` : '0',
    'max-concurrent-downloads': String(s.max), 'seed-ratio': s.seed ? String(s.ratio || 0) : '0', 'seed-time': s.seed ? '525600' : '0',
  };
}

function rpc(method, params = [], timeout = 8000) {
  return new Promise((res, rej) => {
    const body = JSON.stringify({ jsonrpc: '2.0', id: 'h', method: 'aria2.' + method, params: [`token:${SECRET}`, ...params] });
    const rq = http.request({ host: '127.0.0.1', port: PORT, path: '/jsonrpc', method: 'POST', headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) }, timeout }, (r) => {
      let d = ''; r.setEncoding('utf8'); r.on('data', (c) => { d += c; });
      r.on('end', () => { try { const j = JSON.parse(d); if (j.error) rej(new Error(j.error.message || 'aria2')); else res(j.result); } catch (e) { rej(e); } });
    });
    rq.on('error', rej); rq.on('timeout', () => rq.destroy(new Error('timeout'))); rq.end(body);
  });
}

async function ready(tries = 40) {
  for (let i = 0; i < tries; i++) { try { await rpc('getVersion', [], 1500); return true; } catch { await new Promise((r) => setTimeout(r, 150)); } }
  return false;
}

function defaultDir(dirs) { return (dirs && (dirs.download || dirs.downloads)) || path.join(HOME, 'İndirilenler'); }

async function start(dirs) {
  if (proc && !proc.killed) return true;
  if (starting) return starting;
  if (!available()) return false;
  starting = (async () => {
    fs.mkdirSync(CONF_DIR, { recursive: true });
    if (!fs.existsSync(SESSION)) fs.writeFileSync(SESSION, '');
    const s = settings(); const dir = s.dir && fs.existsSync(s.dir) ? s.dir : defaultDir(dirs);
    try { fs.mkdirSync(dir, { recursive: true }); } catch { /* */ }
    const args = [
      '--enable-rpc', `--rpc-listen-port=${PORT}`, '--rpc-listen-all=false', `--conf-path=${RPC_CONF}`, '--rpc-max-request-size=64M',
      `--dir=${dir}`, '--continue=true', `--input-file=${SESSION}`, `--save-session=${SESSION}`, '--save-session-interval=20', '--force-save=false',
      '--rpc-save-upload-metadata=true', '--bt-save-metadata=true', '--bt-load-saved-metadata=true', '--follow-torrent=mem',
      `--max-concurrent-downloads=${s.max}`, `--seed-ratio=${s.seed ? s.ratio || 0 : 0}`, ...(s.seed ? [] : ['--seed-time=0']),
      `--max-overall-download-limit=${s.down ? s.down + 'K' : 0}`, `--max-overall-upload-limit=${s.up ? s.up + 'K' : 0}`,
      `--enable-dht=${s.dht}`, `--enable-dht6=${s.dht}`, '--bt-enable-lpd=true', '--enable-peer-exchange=true',
      '--listen-port=51413-51420', '--dht-listen-port=51413-51420', '--file-allocation=none', '--auto-file-renaming=true',
      '--max-connection-per-server=8', '--split=8', '--min-split-size=4M', `--stop-with-process=${process.pid}`,
      '--console-log-level=warn', '--summary-interval=0', '--quiet=true',
    ];
    // RPC şifresi komut satırında (işlem listesinde) görünmesin: sadece kullanıcının okuyabildiği dosyadan okunur
    try { fs.rmSync(RPC_CONF, { force: true }); fs.writeFileSync(RPC_CONF, `rpc-secret=${SECRET}\n`, { mode: 0o600 }); } catch { return false; }
    proc = spawn('aria2c', args, { stdio: 'ignore', detached: false });
    proc.on('exit', () => { proc = null; });
    proc.on('error', () => { proc = null; });
    const ok = await ready();
    try { fs.rmSync(RPC_CONF, { force: true }); } catch { /* */ }
    if (!ok) { try { proc && proc.kill(); } catch { /* */ } proc = null; return false; }
    watch();
    return true;
  })();
  try { return await starting; } finally { starting = null; }
}

// aria2 hata kodları -> anlaşılır Türkçe (kabuk İngilizceye çevirir)
const ERR = { 12: 'Bu torrent zaten listede', 2: 'Bağlantı zaman aşımına uğradı', 3: 'Dosya sunucuda bulunamadı', 6: 'Ağ bağlantısı koptu', 9: 'Diskte yer kalmadı', 13: 'Bu dosya indirme klasöründe zaten var', 15: 'Dosya açılamadı', 16: 'Dosya oluşturulamadı', 17: 'Dosyaya yazılamadı', 19: 'Sunucu adresi bulunamadı', 22: 'Sunucu isteği reddetti', 24: 'Bu indirme için giriş gerekiyor', 26: 'Torrent dosyası bozuk', 32: 'İndirilen veri doğrulanamadı' };
// .torrent içindeki "info" sözlüğünün SHA-1'i (bencode okuyucu)
function infoHash(b) {
  try {
    const end = (i) => { const c = b[i];
      if (c === 0x69) return b.indexOf(0x65, i) + 1; // i..e
      if (c === 0x6c || c === 0x64) { i++; while (b[i] !== 0x65) i = end(i); return i + 1; } // l/d..e
      const k = b.indexOf(0x3a, i); return k + 1 + parseInt(b.toString('latin1', i, k), 10); };
    let i = 1;
    while (i < b.length && b[i] !== 0x65) { const ks = i, ke = end(i); const key = b.toString('latin1', b.indexOf(0x3a, ks) + 1, ke); const ve = end(ke);
      if (key === 'info') return require('crypto').createHash('sha1').update(b.subarray(ke, ve)).digest('hex');
      i = ve; }
  } catch { /* */ }
  return null;
}
const FIELDS = ['gid', 'status', 'totalLength', 'completedLength', 'uploadLength', 'downloadSpeed', 'uploadSpeed', 'connections', 'numSeeders', 'seeder', 'errorCode', 'errorMessage', 'dir', 'files', 'bittorrent', 'infoHash', 'followedBy', 'following', 'verifiedLength'];
function nameOf(t) {
  if (t.bittorrent && t.bittorrent.info && t.bittorrent.info.name) return t.bittorrent.info.name;
  const f = (t.files || [])[0]; if (f && f.path) return path.basename(f.path).replace(/^\[METADATA\]/, '');
  if (f && f.uris && f.uris[0]) { try { return decodeURIComponent(new URL(f.uris[0].uri).pathname.split('/').pop()) || f.uris[0].uri; } catch { return f.uris[0].uri; } }
  return '';
}
function shape(t) {
  const tot = +t.totalLength || 0, done = +t.completedLength || 0;
  const meta = !!(t.bittorrent && !t.bittorrent.info) || (t.followedBy && t.followedBy.length);
  const seeding = t.status === 'active' && t.seeder === 'true' && tot > 0 && done >= tot;
  return {
    gid: t.gid, name: nameOf(t) || (t.infoHash ? `Magnet ${t.infoHash.slice(0, 8)}…` : 'İndirme'), status: seeding ? 'seeding' : t.status, meta: !!meta,
    total: tot, done, up: +t.uploadLength || 0, ds: +t.downloadSpeed || 0, us: +t.uploadSpeed || 0, peers: +t.connections || 0, seeds: +t.numSeeders || 0,
    error: t.status === 'error' ? (ERR[t.errorCode] || t.errorMessage || `Hata ${t.errorCode}`) : '', dir: t.dir || '', bt: !!t.bittorrent, hash: t.infoHash || '',
    files: (t.files || []).map((f) => ({ i: +f.index, path: f.path || '', len: +f.length || 0, done: +f.completedLength || 0, sel: f.selected === 'true' })),
    followedBy: t.followedBy || [],
  };
}
async function list() {
  if (!proc) return { running: false, list: [] };
  const [a, w, s, g] = await Promise.all([rpc('tellActive', [FIELDS]), rpc('tellWaiting', [0, 1000, FIELDS]), rpc('tellStopped', [0, 1000, FIELDS]), rpc('getGlobalStat')]);
  // Magnet indirmesi önce üst veriyi indirir, sonra asıl torrent "followedBy" ile başlar: üst veri kaydını gizle
  const all = [...a, ...w, ...s].map(shape).filter((t) => !(t.meta && t.followedBy.length));
  return { running: true, list: all, stat: { ds: +g.downloadSpeed || 0, us: +g.uploadSpeed || 0 } };
}

// Tamamlanan indirmeler için kabuğa haber ver (uygulama kapalıyken de)
function watch() {
  clearInterval(watchT);
  let first = true;
  watchT = setInterval(async () => {
    if (!proc) { clearInterval(watchT); return; }
    let r; try { r = await list(); } catch { return; }
    for (const t of r.list) {
      const st = t.status === 'complete' || t.status === 'seeding' ? 'done' : t.status === 'error' ? 'error' : 'active';
      const had = known.has(t.gid); let prev = known.get(t.gid);
      if (!had && !first) prev = 'active'; // magnetten doğan asıl indirme
      known.set(t.gid, st);
      if (t.meta || (first && prev === undefined)) continue;
      if (st === 'done' && prev && prev !== 'done') onEvent({ type: 'done', name: t.name, dir: t.dir, file: t.files.length === 1 ? t.files[0].path : '' });
      if (st === 'error' && prev && prev !== 'error') onEvent({ type: 'error', name: t.name, msg: t.error });
    }
    first = false;
  }, 3000);
}

function insideHome(p) {
  try { const r = fs.realpathSync(p); const h = fs.realpathSync(HOME); return r === h || r.startsWith(h + path.sep); } catch { return false; }
}
// Silinecek yol indirme klasörünün içinde olmalı (torrentteki adlara güvenilmez: "..", "/" vb.)
function insideDir(p, d) {
  try { const r = fs.realpathSync(p), b = fs.realpathSync(d); return r.startsWith(b + path.sep) && insideHome(b); } catch { return false; }
}
async function deleteFiles(gid) {
  let t; try { t = await rpc('tellStatus', [gid, ['dir', 'files', 'bittorrent']]); } catch { return false; }
  const dir = t.dir || '';
  if (!dir) return false;
  const rm = new Set();
  for (const f of t.files || []) if (f.path && insideDir(f.path, dir)) { rm.add(f.path); rm.add(f.path + '.aria2'); }
  // Çok dosyalı torrentin klasörü: tek parça bir ad olmalı ve indirme klasörünün hemen içinde durmalı
  const name = t.bittorrent && t.bittorrent.info && t.bittorrent.info.name;
  const okName = typeof name === 'string' && name && name !== '.' && name !== '..' && !/[\/\\\0]/.test(name);
  const root = okName && (t.files || []).length > 1 ? path.join(dir, name) : null;
  for (const f of rm) { try { fs.rmSync(f, { force: true }); } catch { /* */ } }
  if (root && insideDir(root, dir) && path.dirname(fs.realpathSync(root)) === fs.realpathSync(dir)) {
    try { fs.rmSync(root + '.aria2', { force: true }); } catch { /* */ }
    try { fs.rmSync(root, { recursive: true, force: true }); } catch { /* */ }
  }
  return true;
}

async function call(op, a = {}, dirs) {
  if (op === 'available') return { available: available(), running: !!proc };
  if (op === 'settings') return { ...settings(), defDir: defaultDir(dirs) };
  if (op === 'saveSettings') {
    const s = saveSettings(a || {});
    if (proc) { try { await rpc('changeGlobalOption', [globalOpts(s)]); if (s.dir && fs.existsSync(s.dir)) await rpc('changeGlobalOption', [{ dir: s.dir }]); } catch { /* */ } }
    return s;
  }
  if (op === 'quit') { clearInterval(watchT); if (proc) { try { await rpc('saveSession', [], 2000); } catch { /* */ } try { proc.kill(); } catch { /* */ } proc = null; } return true; }
  if (!(await start(dirs))) return { error: available() ? 'start' : 'missing' };
  const opt = {};
  if (a.dir && typeof a.dir === 'string' && insideHome(a.dir)) opt.dir = a.dir;
  if (a.paused) opt.pause = 'true';
  // Klasörde aynı dosyalar zaten varsa baştan silmek yerine parçaları doğrulayıp kaldığı yerden sürer
  if (op === 'addTorrent' || (op === 'addUri' && /^magnet:/i.test(String(a.uri || '')))) { opt['check-integrity'] = 'true'; opt['force-save'] = 'true'; } // biten torrentler de yeniden açılışta listede kalsın
  switch (op) {
    case 'list': return list();
    case 'addUri': {
      const u = String(a.uri || '').trim();
      if (!/^(magnet:\?|https?:\/\/|ftp:\/\/)/i.test(u) || u.length > 20000) return { error: 'uri' };
      const mh = (u.match(/xt=urn:btih:([0-9a-f]{40})/i) || [])[1];
      if (mh) { const ex = (await list()).list.find((x) => x.hash === mh.toLowerCase() && x.status !== 'error'); if (ex) return { gid: ex.gid, dup: true }; }
      const gid = await rpc('addUri', [[u], opt]); known.set(gid, 'active'); return { gid };
    }
    case 'addTorrent': {
      const f = String(a.path || ''); if (!insideHome(f)) return { error: 'path' };
      let b; try { const st = fs.statSync(f); if (st.size > 20e6) return { error: 'size' }; b = fs.readFileSync(f); } catch { return { error: 'read' }; }
      if (b[0] !== 0x64) return { error: 'torrent' }; // bencode sözlüğü "d" ile başlar
      // Aynı torrent zaten listedeyse yenisini eklemek yerine onu göster
      const h = infoHash(b); if (h) { const ex = (await list()).list.find((x) => x.hash === h && x.status !== 'error'); if (ex) return { gid: ex.gid, dup: true }; }
      const gid = await rpc('addTorrent', [b.toString('base64'), [], opt]); known.set(gid, 'active'); return { gid };
    }
    case 'pause': return rpc('forcePause', [String(a.gid)]).catch(() => null);
    case 'resume': return rpc('unpause', [String(a.gid)]).catch(() => null);
    case 'pauseAll': return rpc('forcePauseAll').catch(() => null);
    case 'resumeAll': return rpc('unpauseAll').catch(() => null);
    case 'remove': {
      const gid = String(a.gid);
      if (a.files) await deleteFiles(gid);
      try { await rpc('forceRemove', [gid]); } catch { /* zaten durmuş */ }
      for (let i = 0; i < 10; i++) { try { await rpc('removeDownloadResult', [gid]); break; } catch { await new Promise((r) => setTimeout(r, 100)); } }
      known.delete(gid);
      try { await rpc('saveSession'); } catch { /* */ }
      return true;
    }
    case 'retry': {
      // Hatalı/durmuş torrenti aynı bilgilerle yeniden ekle
      let t; try { t = await rpc('tellStatus', [String(a.gid), ['files', 'infoHash', 'dir']]); } catch { return { error: 'gid' }; }
      const uri = t.infoHash ? `magnet:?xt=urn:btih:${t.infoHash}` : t.files && t.files[0] && t.files[0].uris[0] && t.files[0].uris[0].uri;
      if (!uri) return { error: 'uri' };
      try { await rpc('removeDownloadResult', [String(a.gid)]); } catch { /* */ }
      return { gid: await rpc('addUri', [[uri], { dir: t.dir }]) };
    }
    case 'clearDone': { const r = await rpc('purgeDownloadResult').catch(() => null); try { await rpc('saveSession'); } catch { /* */ } return r; }
    case 'files': {
      // Seçili dosyalar (BitTorrent): "1,3,4"
      const idx = (a.select || []).map((x) => parseInt(x, 10)).filter((x) => x > 0);
      if (!idx.length) return { error: 'none' };
      return rpc('changeOption', [String(a.gid), { 'select-file': idx.join(',') }]).catch((e) => ({ error: String(e.message || e) }));
    }
    case 'peers': return rpc('getPeers', [String(a.gid)]).catch(() => []);
    default: return { error: 'op' };
  }
}

module.exports = { call, start, available, setOnEvent: (fn) => { onEvent = fn; } };
