'use strict';
// Arşivler (zip, 7z, rar, tar...): listele, çıkar, sıkıştır. İşi libarchive'ın bsdtar aracı yapar (libarchive-tools paketi).
// Çıkarma her zaman hedefin içindeki gizli geçici klasöre yapılır; bitince yerine taşınır. Yarıda kalırsa iz bırakmaz.
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const sys = require('./system');

const BIN = '/usr/bin/bsdtar';
const CACHE = path.join(os.homedir(), '.cache', 'hama', 'arsiv');
const ENV = { ...process.env, LC_ALL: 'C.UTF-8', LANG: 'C.UTF-8' };
const NOPW = '\u0001hama';   // Şifre verilmediyse bsdtar sormasın diye gönderilen, kimsenin kullanmadığı değer
const ready = () => fs.existsSync(BIN);
const jobs = new Map();
let onEvent = () => {};

function run(args, { id, input, total, timeout = 0, max = 32e6 } = {}) {
  return new Promise((resolve) => {
    const p = spawn(BIN, args, { env: ENV, stdio: [input === undefined ? 'ignore' : 'pipe', 'pipe', 'pipe'], detached: true });
    const out = []; let n = 0, err = '', over = false, stop = false, timer = null;
    const kill = () => { try { process.kill(p.pid, 'SIGKILL'); } catch { /* bitti */ } };
    p.stdout.on('data', (d) => { n += d.length; if (n > max) { over = true; kill(); } else out.push(d); });
    p.stderr.on('data', (d) => { if (err.length < 20000) err += d; });
    if (input !== undefined) { p.stdin.on('error', () => {}); p.stdin.end(input); }
    if (timeout) timer = setTimeout(() => { over = true; kill(); }, timeout);
    // İlerleme: sürecin okuduğu bayt / okunacak bayt
    let prog = null;
    if (id) {
      jobs.set(id, () => { stop = true; kill(); });
      if (total) prog = setInterval(() => { try { const r = +/rchar: (\d+)/.exec(fs.readFileSync(`/proc/${p.pid}/io`, 'utf8'))[1]; onEvent({ id, p: Math.min(0.99, r / total) }); } catch { /* bitti */ } }, 300);
    }
    const fin = (code) => { clearTimeout(timer); clearInterval(prog); if (id) jobs.delete(id); resolve({ code, out: Buffer.concat(out).toString('utf8'), err, over, stop }); };
    p.on('error', () => fin(-1)); p.on('close', fin);
  });
}
function why(r) {
  const e = r.err || '';
  if (r.stop) return 'cancel';
  if (/No space left/i.test(e)) return 'space';
  if (/encryption is not supported|encrypted .*not supported|Encrypted file is unsupported|header is encrypted|encrypted but.*not supported/i.test(e)) return 'enc';
  if (/passphrase/i.test(e)) return 'pw';
  if (/Unrecognized archive format/i.test(e)) return 'format';
  if (/Permission denied|Read-only file system/i.test(e)) return 'perm';
  return 'broken';
}
// Eski Windows zip'lerinde adlar Türkçe DOS kod sayfasıyla (857) yazılır; UTF-8 olarak okunamıyorsa öyle çözülür
const cs = (alt) => (alt ? ['--options', 'hdrcharset=CP857'] : []);
const ROW = /^([-dlhcbps])\S{9}\S?\s+\d+\s+\S+\s+\S+\s+(\d+)\s+[A-Z][a-z]{2}\s+\d+\s+[\d:]+\s(.*)$/;
const unesc = (s) => s.replace(/\\([\\abfnrtv])/g, (m, c) => ({ '\\': '\\', a: '\x07', b: '\b', f: '\f', n: '\n', r: '\r', t: '\t', v: '\v' }[c]));
async function scan(f, id) {
  let alt = false, r = await run(['--numeric-owner', '-tvf', f, '--passphrase', NOPW], { id, timeout: 120000 });
  if (/\\[2-3]\d\d|\ufffd/.test(r.out) && /\.(zip|cbz)$/i.test(f)) {
    const r2 = await run([...cs(true), '--numeric-owner', '-tvf', f, '--passphrase', NOPW], { id, timeout: 120000 });
    if (r2.code === 0 && !/\\[2-3]\d\d|\ufffd/.test(r2.out)) { r = r2; alt = true; }
  }
  const items = []; let total = 0;
  for (const l of r.out.split('\n')) {
    const m = ROW.exec(l); if (!m) continue;
    let n = m[3]; if (m[1] === 'l') n = n.replace(/ -> .*$/, ''); if (m[1] === 'h') n = n.replace(/ link to .*$/, '');
    n = unesc(n); const dir = m[1] === 'd' || n.endsWith('/'); const size = dir ? 0 : +m[2]; total += size;
    items.push({ n: n.replace(/\/+$/, ''), dir, size });
  }
  return { r, items, total, alt };
}
const isFile = (f) => { try { return fs.statSync(f).isFile(); } catch { return false; } };
async function list(p) {
  const f = sys.inHome(p); if (!f || !isFile(f)) return { error: 'fail' };
  if (!ready()) return { error: 'nopkg' };
  const s = await scan(f);
  if (s.r.code !== 0 && !s.items.length) return { error: s.r.over ? 'big' : why(s.r) };
  return { ok: true, items: s.items.slice(0, 20000), count: s.items.length, total: s.total, size: fs.statSync(f).size };
}
const stemOf = (f) => path.basename(f).replace(/(\.tar)?\.[A-Za-z0-9]{1,5}$/, '').trim() || 'Arşiv';
function unique(dir, name, ext = '') { let n = name + ext, i = 2; while (fs.existsSync(path.join(dir, n))) n = `${name} (${i++})${ext}`; return path.join(dir, n); }
// Arşivden gelen izinler dosyaları açılamaz ya da silinemez yapmasın
function fixModes(d) {
  let ents; try { fs.chmodSync(d, 0o755); ents = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
  for (const e of ents) { const f = path.join(d, e.name); if (e.isDirectory()) fixModes(f); else if (e.isFile()) try { fs.chmodSync(f, 0o644 | (fs.statSync(f).mode & 0o100 ? 0o111 : 0)); } catch { /* */ } }
}
const wipe = (d) => { try { fs.rmSync(d, { recursive: true, force: true }); } catch { fixModes(d); try { fs.rmSync(d, { recursive: true, force: true }); } catch { /* */ } } };
// Desenler düz ad sayılsın: bsdtar *, ?, [ ve \ karakterlerini joker sanıyor
const lit = (s) => s.replace(/[\\*?[\]]/g, '\\$&');
async function unpack(f, tmp, { id, pw, only }) {
  const s = await scan(f, id);
  if (s.r.stop) return 'cancel';
  if (s.r.code !== 0 && !s.items.length) return why(s.r);
  let need = s.total;
  if (only) { need = 0; for (const x of s.items) if (only.some((o) => x.n === o || x.n.startsWith(o + '/'))) need += x.size; }
  try { const v = fs.statfsSync(path.dirname(tmp)); if (need > v.bavail * v.bsize - 100e6) return 'space'; } catch { /* bilinmiyor */ }
  fs.mkdirSync(tmp, { mode: 0o700, recursive: true });
  const args = [...cs(s.alt), '-xf', f, '-C', tmp, '--no-same-owner', '--no-same-permissions', '--no-acls', '--no-xattrs', '--no-fflags', '--passphrase', pw || NOPW];
  if (only) args.push('--', ...only.map(lit));
  const r = await run(args, { id, total: fs.statSync(f).size });
  if (r.code !== 0) return why(r);
  fixModes(tmp);
  return null;
}
async function extract({ id, p, dir, pw, only }) {
  const f = sys.inHome(p), d = sys.inHome(dir); if (!f || !d || !isFile(f)) return { error: 'fail' };
  if (!ready()) return { error: 'nopkg' };
  if (only && (!Array.isArray(only) || !only.length || only.length > 5000 || only.some((x) => typeof x !== 'string' || x.split('/').includes('..')))) return { error: 'fail' };
  const tmp = path.join(d, `.hama-cikar-${crypto.randomBytes(5).toString('hex')}`);
  try {
    const e = await unpack(f, tmp, { id, pw: pw ? String(pw).slice(0, 500) : '', only });
    if (e) return { error: e };
    const names = [];
    const place = (from, base) => { const isDir = fs.lstatSync(from).isDirectory(), ext = isDir ? '' : path.extname(base); const to = unique(d, ext ? base.slice(0, -ext.length) : base, ext); fs.renameSync(from, to); names.push(path.basename(to)); };
    if (only) { for (const o of only) { const from = path.join(tmp, o); if (fs.existsSync(from)) place(from, path.basename(o)); } }
    else {
      const top = fs.readdirSync(tmp);
      // Tek klasör ya da tek dosya varsa doğrudan, birden çok öğe varsa arşivin adıyla bir klasörde
      if (top.length === 1) place(path.join(tmp, top[0]), top[0]); else place(tmp, stemOf(f));
    }
    return names.length ? { ok: true, names } : { error: 'broken' };
  } catch (x) { return { error: x && x.code === 'ENOSPC' ? 'space' : x && /EACCES|EPERM|EROFS/.test(x.code) ? 'perm' : 'fail' }; } finally { wipe(tmp); }
}
// Arşivin içindeki tek dosyayı açmak için önbelleğe çıkarır (salt okunur; açılışta temizlenir)
async function peek({ p, name, pw }) {
  const f = sys.inHome(p); if (!f || !isFile(f) || typeof name !== 'string' || name.split('/').includes('..')) return { error: 'fail' };
  if (!ready()) return { error: 'nopkg' };
  const tmp = path.join(CACHE, crypto.randomBytes(8).toString('hex'));
  try {
    fs.mkdirSync(CACHE, { recursive: true, mode: 0o700 });
    const e = await unpack(f, tmp, { pw: pw ? String(pw).slice(0, 500) : '', only: [name] });
    const out = path.join(tmp, name);
    if (e || !isFile(out)) { wipe(tmp); return { error: e || 'broken' }; }
    fs.chmodSync(out, 0o444);
    return { ok: true, path: out };
  } catch { wipe(tmp); return { error: 'fail' }; }
}
const FMT = { zip: ['zip', '.zip'], '7z': ['7zip', '.7z'], 'tar.gz': ['pax', '.tar.gz'] };
async function create({ id, paths, name, fmt }) {
  const F = FMT[fmt]; if (!F || !Array.isArray(paths) || !paths.length || paths.length > 20000) return { error: 'fail' };
  if (!ready()) return { error: 'nopkg' };
  const src = paths.map((x) => sys.inHome(x)); if (src.some((x) => !x)) return { error: 'fail' };
  // Hedef, seçilen öğelerin göründüğü klasör (sembolik bağın gösterdiği yer değil)
  const d = sys.inHome(path.dirname(path.resolve(os.homedir(), paths[0]))); if (!d) return { error: 'fail' };
  const names = paths.map((x) => path.basename(x));
  const base = String(name || '').replace(/[/\0]/g, '').trim().slice(0, 150); if (!base || base === '.' || base === '..') return { error: 'fail' };
  const tmp = path.join(d, `.hama-sikistir-${crypto.randomBytes(5).toString('hex')}`);
  try {
    let total = 0; for (const x of src) { const i = await sys.fsInfo(x); total += (i && i.size) || 0; }
    const args = ['-cf', tmp, '--format', F[0], ...(fmt === 'tar.gz' ? ['--gzip'] : []), '--no-xattrs', '--no-acls', '--no-fflags', '--uid', '0', '--gid', '0', '-C', d, '--null', '-T', '-'];
    const r = await run(args, { id, total: Math.max(1, total), input: names.join('\0') + '\0' });
    if (r.code !== 0) return { error: why(r) === 'broken' ? 'fail' : why(r) };
    const to = unique(d, base, F[1]); fs.renameSync(tmp, to);
    return { ok: true, name: path.basename(to) };
  } catch (x) { return { error: x && x.code === 'ENOSPC' ? 'space' : 'fail' }; } finally { wipe(tmp); }
}
const cancel = (id) => { const j = jobs.get(id); if (j) j(); return !!j; };
module.exports = { list, extract, peek, create, cancel, clean: () => wipe(CACHE), setOnEvent: (f) => { onEvent = f; } };
