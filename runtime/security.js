'use strict';
// Hama Security: virüs taraması (ClamAV), karantina, indirilenlerin kendiliğinden taranması, güvenlik duvarı (ufw).
// Tarama kullanıcının kendi yetkisiyle yapılır (sadece kendi dosyaları ve takılı USB bellekler).
// Zararlı bulunan dosya karantinaya alınır: içeriği bozularak (XOR) gizli klasöre taşınır, açılamaz ve çalıştırılamaz.
// Karantinadaki dosya geri yüklenebilir; 30 gün sonra kendiliğinden silinir.
const { spawn } = require('child_process');
const fs = require('fs');
const fsp = fs.promises;
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { Transform } = require('stream');
const { pipeline } = require('stream/promises');

const HOME = os.homedir();
const QDIR = path.join(HOME, '.local/share/hama/quarantine');
const STATE = path.join(HOME, '.config/hama/security.json');
const CONF = '/etc/hama/security.conf';
const DBDIR = process.env.HAMA_CLAM_DBDIR || '/var/lib/clamav';
const KEEP = 30 * 86400000;
const OLD_DEFS = 7 * 86400000;
const KEY = 0xA5;

let sys = null;      // system.js (inHome, rootRequest, isLive, authOk, userDirs)
let emit = () => {};
let cur = null;      // elle başlatılan tarama
let auto = null;     // indirilenlerin taraması
const which = (c) => ['/usr/bin/', '/usr/sbin/', '/usr/local/bin/'].map((d) => d + c).find((f) => fs.existsSync(f)) || null;
const clamBin = () => which('clamscan');

function readState() { try { return JSON.parse(fs.readFileSync(STATE, 'utf8')) || {}; } catch { return {}; } }
function writeState(o) {
  try { fs.mkdirSync(path.dirname(STATE), { recursive: true }); fs.writeFileSync(STATE + '.tmp', JSON.stringify(o)); fs.renameSync(STATE + '.tmp', STATE); } catch { /* */ }
}
function conf() {
  const o = {};
  try { for (const l of fs.readFileSync(CONF, 'utf8').split('\n')) { const m = l.match(/^\s*([a-z]+)\s*=\s*(\S*)/); if (m) o[m[1]] = m[2]; } } catch { /* yok: varsayılanlar */ }
  return o;
}
const realtimeOn = () => conf().realtime !== '0';
function firewall() {
  if (!which('ufw')) return null;
  try { return /^\s*ENABLED\s*=\s*yes/m.test(fs.readFileSync('/etc/ufw/ufw.conf', 'utf8')); } catch { return false; }
}

// Virüs tanımları: daily.cvd / daily.cld başlığındaki tarih ("ClamAV-VDB:07 Dec 2026 04-24 -0500:27841:...")
function defs() {
  let files = [];
  try { files = fs.readdirSync(DBDIR); } catch { /* */ }
  const db = files.filter((f) => /\.(cvd|cld|cud|hdb|hsb|ndb|ldb|cdb|mdb|msb)$/.test(f));
  if (!db.length) return { ok: false };
  let date = 0, ver = 0;
  for (const f of files.filter((x) => /^daily\.(cvd|cld|cud)$/.test(x))) {
    try {
      const fd = fs.openSync(path.join(DBDIR, f), 'r'); const b = Buffer.alloc(512); fs.readSync(fd, b, 0, 512, 0); fs.closeSync(fd);
      const p = b.toString('latin1').split(':');
      if (p[0] === 'ClamAV-VDB') {
        const t = Date.parse(String(p[1] || '').replace(/(\d\d)-(\d\d)/, '$1:$2'));
        if (t > date) { date = t; ver = parseInt(p[2], 10) || 0; }
      }
    } catch { /* */ }
  }
  if (!date) for (const f of db) { try { date = Math.max(date, fs.statSync(path.join(DBDIR, f)).mtimeMs); } catch { /* */ } }
  return { ok: true, date, ver, old: Date.now() - date > OLD_DEFS };
}

// ---------------- Karantina ----------------
const xor = () => new Transform({ transform(c, _e, cb) { for (let i = 0; i < c.length; i++) c[i] ^= KEY; cb(null, c); } });
function qItems() {
  let names = [];
  try { names = fs.readdirSync(QDIR).filter((f) => /^[a-z0-9]+\.json$/.test(f)); } catch { return []; }
  const out = [];
  for (const f of names) {
    try {
      const m = JSON.parse(fs.readFileSync(path.join(QDIR, f), 'utf8'));
      const id = f.slice(0, -5);
      if (!fs.existsSync(path.join(QDIR, id + '.q'))) { fs.rmSync(path.join(QDIR, f), { force: true }); continue; }
      out.push({ id, name: String(m.name || ''), path: String(m.path || ''), threat: String(m.threat || ''), size: +m.size || 0, at: +m.at || 0, until: (+m.at || 0) + KEEP });
    } catch { /* bozuk kayıt */ }
  }
  return out.sort((a, b) => b.at - a.at);
}
async function freeBytes(dir) { try { const s = await fsp.statfs(dir); return s.bavail * s.bsize; } catch { return Infinity; } }
async function quarantine(file, threat) {
  let st;
  try { st = await fsp.lstat(file); } catch { return { error: 'gone' }; }
  if (!st.isFile()) return { error: 'invalid' };
  try { await fsp.mkdir(QDIR, { recursive: true, mode: 0o700 }); await fsp.chmod(QDIR, 0o700); } catch { return { error: 'fail' }; }
  if (st.size + 64e6 > await freeBytes(QDIR)) return { error: 'space' };
  const id = Date.now().toString(36) + crypto.randomBytes(4).toString('hex');
  const q = path.join(QDIR, id + '.q'), meta = path.join(QDIR, id + '.json');
  try {
    await pipeline(fs.createReadStream(file), xor(), fs.createWriteStream(q, { mode: 0o600, flags: 'wx' }));
    await fsp.writeFile(meta, JSON.stringify({ name: path.basename(file), path: file, threat, size: st.size, at: Date.now() }), { mode: 0o600 });
  } catch { await fsp.rm(q, { force: true }); await fsp.rm(meta, { force: true }); return { error: 'fail' }; }
  try { await unlinkFile(file); } catch { await fsp.rm(q, { force: true }); await fsp.rm(meta, { force: true }); return { error: 'perm' }; }
  if (file.startsWith('/media/')) spawn('sync', [], { stdio: 'ignore' }).on('error', () => {});
  return { ok: true, id };
}
// Sil. Kullanıcının kendi klasörü yazmaya kapalıysa (salt okunur kopyalanmış klasör) izin silme süresince açılır.
async function unlinkFile(file) {
  try { await fsp.unlink(file); return; } catch (e) { if (e.code !== 'EACCES' && e.code !== 'EPERM') throw e; }
  const dir = path.dirname(file), st = await fsp.lstat(dir);
  if (!st.isDirectory() || st.uid !== process.getuid() || (st.mode & 0o300) === 0o300) throw new Error('perm');
  await fsp.chmod(dir, (st.mode & 0o7777) | 0o700);
  try { await fsp.unlink(file); } finally { await fsp.chmod(dir, st.mode & 0o7777).catch(() => {}); }
}
// Geri yükle: eski yerine (aynı adda dosya varsa "ad (2).uzantı"); klasör yoksa İndirilenler'e
async function restore(id) {
  if (!/^[a-z0-9]+$/.test(String(id || ''))) return { error: 'invalid' };
  const it = qItems().find((x) => x.id === id); if (!it) return { error: 'gone' };
  let dir = path.dirname(it.path);
  if (!sys.inHome(dir) || !fs.existsSync(dir)) dir = (await sys.userDirs()).download;
  try { fs.mkdirSync(dir, { recursive: true }); } catch { /* */ }
  const base = path.basename(it.name) || 'dosya', ext = path.extname(base), stem = base.slice(0, base.length - ext.length);
  let dst = path.join(dir, base);
  for (let i = 2; fs.existsSync(dst); i++) dst = path.join(dir, `${stem} (${i})${ext}`);
  try { await pipeline(fs.createReadStream(path.join(QDIR, id + '.q')), xor(), fs.createWriteStream(dst, { mode: 0o644, flags: 'wx' })); } catch { await fsp.rm(dst, { force: true }); return { error: 'fail' }; }
  // Kullanıcı bu dosyaya güveniyor: aynı dosya (içerik özeti) bir daha karantinaya alınmaz
  try {
    const h = await sha256(dst); const s = readState(); s.allow = [...new Set([...(s.allow || []), h])].slice(-200); writeState(s);
  } catch { /* */ }
  await qDelete(id);
  return { ok: true, path: dst };
}
async function qDelete(id) {
  if (!/^[a-z0-9]+$/.test(String(id || ''))) return { error: 'invalid' };
  await fsp.rm(path.join(QDIR, id + '.q'), { force: true }); await fsp.rm(path.join(QDIR, id + '.json'), { force: true });
  return { ok: true };
}
async function purge() { for (const it of qItems()) if (Date.now() > it.until) await qDelete(it.id); }
const sha256 = (f) => new Promise((res, rej) => { const h = crypto.createHash('sha256'); fs.createReadStream(f).on('error', rej).on('data', (d) => h.update(d)).on('end', () => res(h.digest('hex'))); });

// ---------------- Tarama ----------------
const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function clamArgs(extra) {
  return ['-n', '10', clamBin(), '--stdout', '--no-summary', '-r', '--cross-fs=no', '--max-filesize=200M', '--max-scansize=400M',
    '--exclude-dir=^' + escRe(QDIR), ...(process.env.HAMA_CLAM_DBDIR ? ['-d', DBDIR] : []), ...extra];
}
// clamscan satırları: "/yol: OK", "/yol: Win.Test.EICAR_HDB-1 FOUND", "/yol: Empty file", "/yol: Excluded" ...
function runClam(job, extra) {
  return new Promise((resolve) => {
    let p;
    try { p = spawn('nice', clamArgs(extra), { stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, LC_ALL: 'C' } }); } catch { resolve({ code: -1 }); return; }
    job.proc = p;
    // Bellek yetmezse önce tarama kapansın, masaüstü değil
    try { fs.writeFileSync(`/proc/${p.pid}/oom_score_adj`, '1000'); } catch { /* */ }
    // Türkçe harf iki bayttır ve iki okumanın arasında bölünebilir; bölünürse yol bozulur, dosya "yok" sanılıp yerinde kalırdı
    p.stdout.setEncoding('utf8');
    let buf = '', err = '';
    p.stdout.on('data', (d) => {
      buf += d; const lines = buf.split('\n'); buf = lines.pop();
      for (const l of lines) {
        const i = l.lastIndexOf(': '); if (i < 0) continue;
        const file = l.slice(0, i), res = l.slice(i + 2);
        job.files++; job.current = file;
        const m = res.match(/^(.+) FOUND$/);
        if (m) job.found.push({ file, threat: m[1] });
      }
      job.tick();
    });
    p.stderr.on('data', (d) => { err = (err + d).slice(-4000); });
    p.on('error', () => resolve({ code: -1, err }));
    p.on('close', (code, sig) => resolve({ code, sig, err }));
  });
}
function countFiles(paths, job) {
  return new Promise((resolve) => {
    let n = 0;
    const p = spawn('find', [...paths, '-xdev', '-path', QDIR, '-prune', '-o', '-type', 'f', '-printf', '.'], { stdio: ['ignore', 'pipe', 'ignore'] });
    job.counter = p;
    p.stdout.on('data', (d) => { n += d.length; if (n > 2e6) p.kill(); });
    p.on('error', () => resolve(0));
    p.on('close', () => resolve(n));
  });
}
const pub = (j) => j && { kind: j.kind, files: j.files, total: j.total, current: j.current, threats: j.found.length, started: j.started, loading: !j.files };

// Bulunanlar: daha önce kullanıcının geri yüklediği (güvendiği) dosya değilse karantinaya
// Karantinaya alınamayan (yer yok, yazma izni yok) bulunanlar: kullanıcı "Sil" diyebilir. Sadece bunlar silinir.
const leftover = new Set();
let lastRes = null; // son sonuç: pencere sonradan açılınca da görünür
async function removeFile(file) {
  if (!leftover.has(file)) return { error: 'invalid' };
  try { await unlinkFile(file); } catch (e) {
    if (e.code !== 'ENOENT') {
      // Dosya ya da klasör başkasının (yönetici yetkisiyle oluşmuş): son 5 dakikada şifre girildiyse root siler
      if (e.code === 'EROFS') return { error: 'ro' };
      if (!sys.isLive() && !sys.authState().ok) return { error: 'auth' };
      const r = await sys.rootRequest('security', ['rm', 'off', Buffer.from(file).toString('base64')]);
      if (!r.ok) return { error: r.error === 'auth' || r.error === 'denied' ? r.error : 'perm' };
    }
  }
  if (fs.existsSync(file)) return { error: 'perm' };
  leftover.delete(file); if (lastRes) lastRes.items = lastRes.items.filter((i) => i.file !== file);
  return { ok: true };
}
async function handleFound(found) {
  const allow = new Set(readState().allow || []);
  const out = [];
  for (const f of found) {
    let h = ''; try { h = await sha256(f.file); } catch { /* */ }
    if (h && allow.has(h)) { out.push({ ...f, name: path.basename(f.file), state: 'allowed' }); continue; }
    const r = await quarantine(f.file, f.threat);
    if (!r.ok && r.error !== 'gone') leftover.add(f.file);
    out.push({ ...f, name: path.basename(f.file), state: r.ok ? 'quarantined' : r.error === 'gone' ? 'gone' : 'left', error: r.error });
  }
  return out;
}

async function targets(kind, target) {
  const d = await sys.userDirs();
  if (kind === 'quick') return [d.download, d.desktop].filter((p) => p && fs.existsSync(p));
  if (kind === 'full') return [HOME];
  if (kind === 'folder' || kind === 'usb') {
    const p = sys.inHome(target); if (!p) return null;
    try { if (!fs.statSync(p).isDirectory()) return null; } catch { return null; }
    if (kind === 'usb' && !p.startsWith('/media/')) return null;
    return [p];
  }
  return null;
}
async function scan(kind, target) {
  if (cur) return { error: 'busy' };
  if (!clamBin()) return { error: 'missing' };
  if (!defs().ok) return { error: 'nodefs' };
  const paths = await targets(kind, target);
  if (!paths || !paths.length) return { error: 'invalid' };
  const job = cur = { kind, paths, files: 0, total: 0, current: '', found: [], started: Date.now(), stopped: false, proc: null, counter: null, t: 0 };
  job.tick = () => { if (job.t) return; job.t = setTimeout(() => { job.t = 0; if (cur === job) emit({ type: 'progress', scan: pub(job) }); }, 250); };
  countFiles(paths, job).then((n) => { job.total = n; job.tick(); });
  emit({ type: 'progress', scan: pub(job) });
  (async () => {
    const r = await runClam(job, ['--', ...paths]);
    clearTimeout(job.t);
    if (job.counter) try { job.counter.kill(); } catch { /* */ }
    const items = await handleFound(job.found);
    let error = '';
    if (!job.stopped) {
      if (r.code === -1) error = 'fail';
      else if (r.sig) error = 'memory';
      else if (r.code === 2 && !job.files) error = /memory|alloc/i.test(r.err || '') ? 'memory' : 'fail';
    }
    const res = { kind, paths, files: job.files, items, at: Date.now(), secs: Math.round((Date.now() - job.started) / 1000), stopped: job.stopped, error };
    const s = readState();
    if (!error) { s.last = { kind, at: res.at, files: res.files, threats: items.length, stopped: job.stopped }; if (!job.stopped && kind !== 'folder' && kind !== 'usb') s.lastFull = kind === 'full' ? res.at : s.lastFull; }
    writeState(s);
    cur = null; lastRes = res;
    emit({ type: 'done', result: res });
  })();
  return { ok: true };
}
function stop() {
  if (!cur) return false;
  cur.stopped = true;
  try { cur.proc && cur.proc.kill('SIGTERM'); } catch { /* */ }
  try { cur.counter && cur.counter.kill(); } catch { /* */ }
  return true;
}

// ---------------- İndirilenleri kendiliğinden tarama ----------------
// İndirme bitince dosya sakinleşince (birkaç saniye değişmeyince) taranır. Yarım dosyalar (.crdownload, .part, .aria2) atlanır.
const TMP = /\.(crdownload|part|partial|aria2|tmp|download)$/i;
let watcher = null, watchDir = '', pend = new Map(), pendT = null;
function queue(file) {
  if (!file || TMP.test(file)) return;
  pend.set(file, Date.now());
  clearTimeout(pendT); pendT = setTimeout(flush, 4000);
}
async function flush() {
  pendT = null;
  if (auto) { pendT = setTimeout(flush, 5000); return; }
  if (!realtimeOn() || !clamBin() || !defs().ok) { pend.clear(); return; }
  const ready = [];
  for (const [f] of pend) {
    let st; try { st = fs.lstatSync(f); } catch { pend.delete(f); continue; }
    if (!st.isFile() || st.size === 0) { pend.delete(f); continue; }
    // Hâlâ yazılıyor (ya da Schnell indiriyor): sonra
    if (Date.now() - st.mtimeMs < 3000 || fs.existsSync(f + '.aria2')) continue;
    pend.delete(f); ready.push(f);
  }
  if (pend.size) pendT = setTimeout(flush, 5000);
  if (!ready.length) return;
  const list = path.join(os.tmpdir(), `hama-sec-${process.pid}-${Date.now()}.txt`);
  try { fs.writeFileSync(list, ready.join('\n') + '\n', { mode: 0o600 }); } catch { return; }
  const job = auto = { kind: 'auto', files: 0, found: [], current: '', tick: () => {} };
  try {
    await runClam(job, ['--file-list=' + list]);
    const items = await handleFound(job.found);
    const bad = items.filter((x) => x.state !== 'allowed');
    if (bad.length) {
      if (bad.some((x) => x.state === 'left')) lastRes = { kind: 'auto', files: job.files, items: bad, at: Date.now(), secs: 1, stopped: false, error: '' };
      emit({ type: 'threat', items: bad });
    }
  } finally { fs.rmSync(list, { force: true }); auto = null; }
}
function watchStart(dir) {
  if (watcher && watchDir === dir) return;
  watchStop();
  if (!dir) return;
  try { fs.mkdirSync(dir, { recursive: true }); } catch { /* */ }
  try {
    watcher = fs.watch(dir, { recursive: true }, (_ev, name) => { if (name) queue(path.join(dir, String(name))); });
    watcher.on('error', () => { watchStop(); setTimeout(() => watchStart(dir), 30000); });
    watchDir = dir;
  } catch { watcher = null; }
}
function watchStop() { if (watcher) try { watcher.close(); } catch { /* */ } watcher = null; watchDir = ''; }

// ---------------- Durum ve ayarlar ----------------
function status() {
  const s = readState();
  return { installed: !!clamBin(), defs: defs(), realtime: realtimeOn(), firewall: firewall(), last: s.last || null, scan: pub(cur), result: lastRes,
    quarantine: qItems(), live: sys.isLive(), admin: sys.authState().admin, home: HOME };
}
// Açmak serbest; kapatmak yönetici + son 5 dakikadaki şifre onayı (root betiği de ayrıca denetler)
async function set(key, on) {
  if (!['fw', 'rt'].includes(key)) return { error: 'invalid' };
  if (!on && !sys.isLive() && !sys.authState().ok) return { error: 'auth' };
  const r = await sys.rootRequest('security', [key, on ? 'on' : 'off']);
  if (r.ok && key === 'rt') init();
  return r;
}
const update = () => sys.rootRequest('security', ['update', 'on']);

let purgeT = null;
async function init(s, cb) {
  if (s) sys = s;
  if (cb) emit = cb;
  if (!purgeT) { purge().catch(() => {}); purgeT = setInterval(() => purge().catch(() => {}), 6 * 3600000); }
  if (realtimeOn() && clamBin()) watchStart((await sys.userDirs()).download); else watchStop();
}
// Tarayıcı indirmesi bitti: izleyici kaçırdıysa (başka klasöre kaydedildiyse) yine taransın
function downloaded(file) { if (file && realtimeOn()) queue(file); }

module.exports = { init, status, scan, stop, restore, qDelete, removeFile, set, update, downloaded, quarantine, purge, _test: { defs, flush, qItems } };
