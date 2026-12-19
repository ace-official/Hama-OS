'use strict';
/*
 * Hama Rivo: Flathub'daki programları (oyunlar dahil) Flatpak ile kurar, kaldırır, çalıştırır.
 * Programlar kullanıcıya özel kurulur (flatpak --user), yönetici şifresi yalnızca Flatpak'in kendisi
 * ilk kez kurulurken gerekir (hama-rivo@<kullanıcı>.service). Programlar kendi kutularında (sandbox) çalışır,
 * ekran sunucusu onlara yalnızca güvenli arayüzleri gösterir (os/src/hama-comp/hama_wm.c).
 *
 * Ölçek: programın arayüz büyüklüğü (Qt, GTK, Steam). Genel değer ve program başına değer;
 * "flatpak run --env=..." ile uygulanır, programın kendi ayarlarına dokunulmaz.
 */
const fs = require('fs');
const path = require('path');
const os = require('os');
const zlib = require('zlib');
const { spawn, execFile } = require('child_process');

const HOME = os.homedir();
const CONF = path.join(HOME, '.config', 'hama');
const MARK = path.join(CONF, 'rivo');
const SETS = path.join(CONF, 'rivo.json');
const CACHE = path.join(HOME, '.cache', 'hama', 'rivo-catalog.json');
const FP = '/usr/bin/flatpak';
const AS = path.join(HOME, '.local', 'share', 'flatpak', 'appstream', 'flathub', os.arch() === 'arm64' ? 'aarch64' : 'x86_64', 'active');
const REPO = 'https://dl.flathub.org/repo/flathub.flatpakrepo';
const ID_RE = /^[A-Za-z0-9_.-]{3,255}$/;
const SCALES = [75, 90, 100, 110, 125, 150, 175, 200];

let emit = () => {};
let display = '';
const jobs = new Map(); // id -> child process

// Kayıt: ~/.cache/hama/rivo.log (Flatpak'in çıktısı; sorun olursa buradan bakılır, ~256 KB'ta yarıya iner)
const LOG = path.join(HOME, '.cache', 'hama', 'rivo.log');
function log(s) {
  try {
    fs.mkdirSync(path.dirname(LOG), { recursive: true });
    if (fs.existsSync(LOG) && fs.statSync(LOG).size > 256 * 1024) { const b = fs.readFileSync(LOG, 'utf8'); fs.writeFileSync(LOG, b.slice(b.length / 2)); }
    fs.appendFileSync(LOG, `[${new Date().toISOString()}] ${String(s).replace(/\r/g, '\n').trimEnd()}\n`);
  } catch { /* */ }
}
// Hatanın kullanıcıya gösterilecek satırı: "error:" satırı, yoksa son anlamlı satır
const errLine = (t) => { const L = String(t || '').replace(/\r/g, '\n').split('\n').map((l) => l.trim()).filter((l) => l && !/^\s*\d{1,3}%|^(Looking|Info:)/i.test(l)); return (L.filter((l) => /error|hata|failed/i.test(l)).pop() || L.pop() || '').replace(/^error:\s*/i, '').slice(0, 300); };
const readJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
const hasFlatpak = () => fs.existsSync(FP);
const enabled = () => fs.existsSync(MARK);

function fp(args, timeout = 60000) {
  return new Promise((resolve) => {
    if (!hasFlatpak()) return resolve({ ok: false, out: '', err: 'flatpak yok', code: -1 });
    execFile(FP, args, { timeout, maxBuffer: 64 * 1024 * 1024, env: { ...process.env, LC_ALL: 'C' } }, (e, out, err) => {
      if (e && !/remote-ls|^list$/.test(args[1] || '')) log(`flatpak ${args.join(' ')} -> ${e.code ?? e.signal ?? -1}\n${String(err || e.message || '').slice(-4000)}`);
      resolve({ ok: !e, out: String(out || ''), err: String(err || (e && e.message) || ''), code: e ? (e.code ?? -1) : 0 });
    });
  });
}

/* ---------- Ayarlar ---------- */
function settings() {
  const s = readJson(SETS, {});
  return { scale: SCALES.includes(s.scale) ? s.scale : 100, apps: (s.apps && typeof s.apps === 'object') ? s.apps : {} };
}
function saveSettings(s) {
  fs.mkdirSync(CONF, { recursive: true });
  const tmp = SETS + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(s));
  fs.renameSync(tmp, SETS);
}
function setScale(id, v) {
  const s = settings();
  v = v === 'auto' || v == null ? null : parseInt(v, 10);
  if (v != null && !SCALES.includes(v)) return { error: 'bad' };
  if (!id) { s.scale = v || 100; } else {
    if (!ID_RE.test(id)) return { error: 'bad' };
    s.apps[id] = s.apps[id] || {};
    if (v == null) delete s.apps[id].scale; else s.apps[id].scale = v;
    if (!Object.keys(s.apps[id]).length) delete s.apps[id];
  }
  saveSettings(s);
  return { ok: true, settings: settings() };
}
// Programın arayüz büyüklüğü: Qt, GTK (yazı ve çoğu öğe), Steam, EFL. Tam katlarda GTK/Chromium (X11) de büyür.
function scaleEnv(id) {
  const s = settings();
  const v = (s.apps[id] && s.apps[id].scale) || s.scale;
  if (!v || v === 100) return [];
  const f = (v / 100).toFixed(2).replace(/\.?0+$/, '');
  const env = [`QT_SCALE_FACTOR=${f}`, `GDK_DPI_SCALE=${f}`, `STEAM_FORCE_DESKTOPUI_SCALING=${f}`, `ELM_SCALE=${f}`];
  if (v % 100 === 0) env.push(`GDK_SCALE=${v / 100}`);
  return env;
}

/* ---------- Durum, açma ---------- */
async function status() {
  const st = { flatpak: hasFlatpak(), enabled: enabled(), remote: false, display, settings: settings(), scales: SCALES,
    pkg: readJson('/run/hama-packages/status.json', null), catalog: fs.existsSync(path.join(AS, 'appstream.xml.gz')) || fs.existsSync(path.join(AS, 'appstream.xml')) };
  if (st.flatpak) st.remote = /(^|\n)flathub(\s|$)/.test((await fp(['--user', 'remotes', '--columns=name'], 15000)).out);
  return st;
}
function enable(on) {
  if (on) { fs.mkdirSync(CONF, { recursive: true }); fs.writeFileSync(MARK, '1\n'); } else { try { fs.unlinkSync(MARK); } catch { /* */ } }
  return { ok: true };
}
// Flathub'ı ekle ve kataloğu indir
async function setupRemote() {
  if (!hasFlatpak()) return { error: 'flatpak' };
  const a = await fp(['--user', 'remote-add', '--if-not-exists', 'flathub', REPO], 120000);
  if (!a.ok) return { error: 'remote', msg: errLine(a.err) };
  const b = await fp(['--user', 'update', '--appstream', 'flathub', '--noninteractive'], 300000);
  if (!b.ok) return { error: 'appstream', msg: errLine(b.err) };
  return { ok: true };
}

/* ---------- Katalog (Flathub appstream) ---------- */
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const dec = (s) => String(s || '').replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) => e[0] === '#' ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : (ENT[e] ?? m));
const strip = (s) => dec(String(s || '').replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();
function localized(block, tag, lang) {
  const re = new RegExp(`<${tag}(\\s+xml:lang="([^"]*)")?\\s*>([\\s\\S]*?)</${tag}>`, 'g');
  let def = '', loc = '';
  for (const m of block.matchAll(re)) {
    if (!m[1]) { if (!def) def = m[3]; } else if (m[2] === lang || m[2].split(/[_-]/)[0] === lang) { if (!loc) loc = m[3]; }
  }
  return strip(loc || def);
}
function description(block, lang) {
  const d = (block.match(/<description>([\s\S]*?)<\/description>/) || [])[1];
  if (!d) return '';
  // Paragraflar ve maddeler: dil etiketli olanlar varsa onlar, yoksa etiketsizler
  const items = [...d.matchAll(/<(p|li)(\s+xml:lang="([^"]*)")?\s*>([\s\S]*?)<\/\1>/g)];
  const pick = (want) => items.filter((m) => (want ? m[3] && m[3].split(/[_-]/)[0] === want : !m[2]));
  let sel = pick(lang);
  if (!sel.length) sel = pick(null);
  return sel.map((m) => (m[1] === 'li' ? '• ' : '') + strip(m[4])).filter(Boolean).join('\n').slice(0, 2400);
}
function parseComponent(c, lang) {
  const type = (c.match(/^<component[^>]*type="([^"]+)"/) || [])[1] || '';
  if (!/^(desktop|desktop-application|console-application)$/.test(type)) return null;
  const id = strip((c.match(/<id>([\s\S]*?)<\/id>/) || [])[1]).replace(/\.desktop$/, '');
  if (!ID_RE.test(id) || /\.(BaseApp|Platform|Sdk)$/.test(id)) return null;
  const cats = [...((c.match(/<categories>([\s\S]*?)<\/categories>/) || [])[1] || '').matchAll(/<category>([^<]+)<\/category>/g)].map((m) => m[1]);
  // Simgeler: önbellekteki dosyalar (boyut klasörüyle), yoksa Flathub'daki adresi. Hangisinin diskte olduğu catalog() içinde bakılır.
  const icons = [];
  for (const m of c.matchAll(/<icon\s+([^>]*)>([^<]+)<\/icon>/g)) {
    const at = m[1], v = m[2].trim(), w = +((at.match(/width="(\d+)"/) || [])[1] || 0), sc = +((at.match(/scale="(\d+)"/) || [])[1] || 1);
    if (/type="cached"/.test(at) && /^[^/\\]+\.(png|svg)$/i.test(v)) icons.push({ f: v, w, sc });
    else if (/type="remote"/.test(at) && /^https:\/\//.test(v)) icons.push({ u: v, w: w * sc });
  }
  const dev = strip((c.match(/<developer_name>([\s\S]*?)<\/developer_name>/) || [])[1]) ||
    strip(((c.match(/<developer[^>]*>([\s\S]*?)<\/developer>/) || [])[1] || '').match(/<name>([\s\S]*?)<\/name>/)?.[1]);
  const shots = [];
  for (const s of c.matchAll(/<screenshot[^>]*>([\s\S]*?)<\/screenshot>/g)) {
    const imgs = [...s[1].matchAll(/<image type="(source|thumbnail)"(?:[^>]*width="(\d+)")?[^>]*>([^<]+)<\/image>/g)];
    // ~ 750 piksel genişliğe en yakın küçük resim, yoksa kaynak
    const th = imgs.filter((m) => m[1] === 'thumbnail' && m[2]).sort((a, b) => Math.abs(a[2] - 750) - Math.abs(b[2] - 750))[0];
    const src = th || imgs.find((m) => m[1] === 'source');
    if (src && /^https:\/\//.test(src[3].trim())) shots.push(src[3].trim());
    if (shots.length >= 5) break;
  }
  return {
    id,
    n: localized(c, 'name', lang) || id,
    s: localized(c, 'summary', lang),
    d: description(c, lang),
    cat: cats,
    ic: '',
    icons,
    dev,
    lic: strip((c.match(/<project_license>([\s\S]*?)<\/project_license>/) || [])[1]),
    web: strip((c.match(/<url type="homepage">([\s\S]*?)<\/url>/) || [])[1]),
    ver: ((c.match(/<release[^>]*version="([^"]+)"/) || [])[1]) || '',
    ok: /flathub::verification::verified">true</.test(c),
    shots,
  };
}
// En uygun simge: 128 piksele en yakın, diskte olan önbellek dosyası (tam yol), yoksa Flathub adresi
function pickIcon(idir, icons) {
  const near = (w) => Math.abs((w || 64) - 128);
  for (const i of icons.filter((x) => x.f).sort((a, b) => near(a.w * a.sc) - near(b.w * b.sc))) {
    const dirs = [`${i.w}x${i.w}${i.sc > 1 ? '@' + i.sc : ''}`, `${i.w}x${i.w}`, '128x128', '64x64', '128x128@2'];
    for (const d of dirs) { const f = path.join(idir, d, i.f); if (i.w && fs.existsSync(f)) return f; }
    for (const d of ['128x128', '64x64', '128x128@2']) { const f = path.join(idir, d, i.f); if (fs.existsSync(f)) return f; }
  }
  const r = icons.filter((x) => x.u).sort((a, b) => near(a.w) - near(b.w))[0];
  return r ? r.u : '';
}
let catMem = null;
async function catalog(lang = 'tr') {
  const gz = path.join(AS, 'appstream.xml.gz'), xml = path.join(AS, 'appstream.xml');
  const src = fs.existsSync(gz) ? gz : fs.existsSync(xml) ? xml : null;
  if (!src) return { error: 'nocatalog' };
  const mt = fs.statSync(src).mtimeMs;
  if (catMem && catMem.mt === mt && catMem.lang === lang) return catMem.res;
  const cached = readJson(CACHE, null);
  if (cached && cached.v === 2 && cached.mt === mt && cached.lang === lang && Array.isArray(cached.apps)) {
    catMem = { mt, lang, res: { apps: cached.apps, iconDir: path.join(AS, 'icons') } };
    return catMem.res;
  }
  const buf = fs.readFileSync(src);
  const text = (src === gz ? await new Promise((ok, no) => zlib.gunzip(buf, (e, r) => (e ? no(e) : ok(r)))) : buf).toString('utf8');
  const apps = [];
  const seen = new Set();
  for (const m of text.matchAll(/<component[\s>][\s\S]*?<\/component>/g)) {
    const a = parseComponent(m[0], lang);
    if (a && !seen.has(a.id)) { seen.add(a.id); apps.push(a); }
  }
  const idir = path.join(AS, 'icons');
  for (const a of apps) { a.ic = pickIcon(idir, a.icons); delete a.icons; }
  try { fs.mkdirSync(path.dirname(CACHE), { recursive: true }); fs.writeFileSync(CACHE, JSON.stringify({ v: 2, mt, lang, apps })); } catch { /* */ }
  catMem = { mt, lang, res: { apps, iconDir: path.join(AS, 'icons') } };
  return catMem.res;
}

/* ---------- Kurulu programlar ---------- */
async function installed() {
  if (!hasFlatpak()) return [];
  const r = await fp(['--user', 'list', '--app', '--columns=application,name,version,size'], 30000);
  // Katalog (büyük dosya) yalnızca bir programın simgesi bulunamazsa ve bir kez okunur
  let cat = null;
  const catIc = (id) => { if (!cat) cat = new Map(((catMem && catMem.res.apps) || readJson(CACHE, {}).apps || []).filter(Boolean).map((a) => [a.id, a.ic])); return cat.get(id); };
  return r.out.split('\n').filter(Boolean).map((l) => { const [id, n, ver, size] = l.split('\t'); return { id, n: n || id, ver: ver || '', size: size || '', ic: '' }; })
    .filter((a) => ID_RE.test(a.id)).map((a) => { const d = desk(a.id); return { ...a, wm: d.wm, ic: iconOf(a.id, d.icon, catIc) }; });
}
// Programın dışa aktarılan .desktop dosyası: pencere sınıfı (X11 programları rafta buna göre tanınır) ve simge adı
const SHARE = path.join(HOME, '.local', 'share', 'flatpak', 'exports', 'share');
function desk(id) {
  const out = { wm: [], icon: '' };
  let names = [];
  try { names = fs.readdirSync(path.join(SHARE, 'applications')).filter((f) => f.startsWith(id) && f.endsWith('.desktop')); } catch { return out; }
  for (const f of names) {
    let t = '';
    try { t = fs.readFileSync(path.join(SHARE, 'applications', f), 'utf8'); } catch { continue; }
    const main = t.split(/^\[(?!Desktop Entry\])/m)[0];
    const g = (k) => ((main.match(new RegExp('^' + k + '\\s*=\\s*(.+)$', 'm')) || [])[1] || '').trim();
    const w = g('StartupWMClass').toLowerCase();
    if (w && !out.wm.includes(w)) out.wm.push(w);
    if (!out.icon) out.icon = g('Icon');
  }
  return out;
}
// Kurulu programın ikonu: Flatpak'in dışa aktardığı simgeler (her boyut klasörü), yoksa mağaza katalogundaki
const EXP = path.join(SHARE, 'icons', 'hicolor');
function iconOf(id, name, catIc) {
  const want = [...new Set([id, name].filter((x) => x && !x.includes('/') && ID_RE.test(x)))];
  if (name && name.startsWith('/') && /\.(png|svg)$/i.test(name) && name.includes(id) && fs.existsSync(name)) return name;
  let dirs = [];
  try { dirs = fs.readdirSync(EXP); } catch { /* */ }
  // 128 piksele en yakın PNG; yoksa SVG
  const sz = (d) => { const m = /^(\d+)x\d+(@(\d))?$/.exec(d); return m ? +m[1] * (m[3] ? +m[3] : 1) : 0; };
  const pngs = dirs.filter((d) => sz(d) >= 32).sort((a, b) => Math.abs(Math.log(sz(a) / 128)) - Math.abs(Math.log(sz(b) / 128)));
  for (const n of want) {
    for (const d of pngs) { const f = path.join(EXP, d, 'apps', n + '.png'); if (fs.existsSync(f)) return f; }
    const f = path.join(EXP, 'scalable', 'apps', n + '.svg');
    if (fs.existsSync(f)) return f;
  }
  for (const n of want) { const f = path.join(SHARE, 'pixmaps', n + '.png'); if (fs.existsSync(f)) return f; }
  const ci = catIc && catIc(id);
  return ci && !/^https?:/.test(ci) && fs.existsSync(ci) ? ci : '';
}
async function updates() {
  if (!hasFlatpak()) return [];
  const r = await fp(['--user', 'remote-ls', '--updates', '--app', '--columns=application'], 60000);
  return r.out.split('\n').map((s) => s.trim()).filter((s) => ID_RE.test(s));
}

/* ---------- Kur, kaldır, güncelle (ilerleme olaylarla) ---------- */
function job(id, kind, args) {
  if (jobs.has(id)) return { error: 'busy' };
  if (!hasFlatpak()) return { error: 'flatpak' };
  log(`flatpak ${args.join(' ')}`);
  const p = spawn(FP, args, { env: { ...process.env, LC_ALL: 'C' }, stdio: ['ignore', 'pipe', 'pipe'] });
  jobs.set(id, p);
  let last = -1, tail = '', ended = false;
  const onData = (d) => {
    const s = d.toString();
    tail = (tail + s).slice(-2000);
    const all = [...s.matchAll(/(\d{1,3})%/g)];
    if (all.length) {
      const pct = Math.min(100, parseInt(all[all.length - 1][1], 10));
      if (pct !== last) { last = pct; emit({ id, kind, state: 'progress', pct }); }
    }
  };
  p.stdout.on('data', onData);
  p.stderr.on('data', onData);
  emit({ id, kind, state: 'start' });
  const end = (code, sig, extra) => {
    if (ended) return; ended = true; jobs.delete(id);
    log(`-> ${kind} ${id}: ${code === 0 ? 'tamam' : sig || code}${extra ? ' ' + extra : ''}\n${code === 0 ? '' : tail}`);
    if (code === 0) emit({ id, kind, state: 'done' });
    else emit({ id, kind, state: sig ? 'cancelled' : 'error', msg: errLine(extra || tail) });
  };
  p.on('error', (e) => end(-1, null, e.message));
  p.on('close', (code, sig) => end(code, sig));
  return { ok: true };
}
function install(id) {
  if (!ID_RE.test(id)) return { error: 'bad' };
  return job(id, 'install', ['--user', 'install', '-y', '--noninteractive', '--or-update', 'flathub', id]);
}
function uninstall(id) {
  if (!ID_RE.test(id)) return { error: 'bad' };
  const r = job(id, 'remove', ['--user', 'uninstall', '-y', '--noninteractive', id]);
  if (r.ok) jobs.get(id).on('close', (c) => { if (c === 0) fp(['--user', 'uninstall', '--unused', '-y', '--noninteractive'], 300000); });
  return r;
}
function update(id) {
  if (id && !ID_RE.test(id)) return { error: 'bad' };
  return job(id || '*', 'update', ['--user', 'update', '-y', '--noninteractive', ...(id ? [id] : [])]);
}
function cancel(id) { const p = jobs.get(id); if (p) p.kill('SIGTERM'); return { ok: !!p }; }

/* ---------- Çalıştır ---------- */
// Kapat'a cevap vermeyen program (Steam gibi kapanınca arkada kalanlar dahil): tüm süreçleri durdurulur
// Program hâlâ çalışıyor mu (penceresi kapanıp arkada kalanlar)
async function running(id) {
  if (!ID_RE.test(id)) return false;
  const r = await fp(['ps', '--columns=application'], 10000);
  return r.ok && r.out.split('\n').some((l) => l.trim() === id);
}
async function kill(id) {
  if (!ID_RE.test(id)) return { error: 'bad' };
  const r = await fp(['kill', id], 15000);
  return r.ok ? { ok: true } : { error: errLine(r.err) || 'fail' };
}
function run(id) {
  if (!ID_RE.test(id)) return { error: 'bad' };
  if (!hasFlatpak()) return { error: 'flatpak' };
  const env = { ...process.env };
  if (display) env.DISPLAY = display; else delete env.DISPLAY;
  // Electron'un kendi değişkenleri programa geçmesin
  for (const k of Object.keys(env)) if (/^(ELECTRON|CHROME|GOOGLE_API|NODE_)/.test(k)) delete env[k];
  const args = ['run', ...scaleEnv(id).map((e) => `--env=${e}`), id];
  const p = spawn(FP, args, { env, detached: true, stdio: 'ignore' });
  p.on('error', () => emit({ id, kind: 'run', state: 'error' }));
  p.unref();
  return { ok: true };
}

// Tümünü kaldır (Rivo mağazadan kaldırılırken isteğe bağlı)
async function removeAll() {
  const list = await installed();
  for (const a of list) await fp(['--user', 'uninstall', '-y', '--noninteractive', a.id], 600000);
  await fp(['--user', 'uninstall', '--unused', '-y', '--noninteractive'], 600000);
  return { ok: true, n: list.length };
}

module.exports = {
  init(fn) { emit = fn; },
  setDisplay(d) { display = d || ''; },
  enabled, status, enable, setupRemote, catalog, installed, updates, install, uninstall, update, cancel, run, kill, running, removeAll, setScale, SCALES,
};
