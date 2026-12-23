'use strict';
// Dosya geçmişi: Hama uygulamaları bir dosyanın üstüne yazmadan önce eski hâli saklanır.
// Eski dosya kopyalanmaz, aynı diskte ikinci bir ad (hard link) verilir; yenisi ayrı yazılıp yerine konur.
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');

const HOME = (() => { try { return fs.realpathSync(os.homedir()); } catch { return os.homedir(); } })();
const DIR = path.join(HOME, '.local/share/hama/gecmis'), IDX = path.join(DIR, 'liste.json'), OFF = path.join(DIR, 'kapali');
const DAY = 86400000, MAX_FILE = 100e6, MAX_VER = 30, KEEP_DAYS = 30, MAX_ALL = 2e9, GAP = 180000;
let idx = null; // yol -> [{ f, t, s, k }]  f: dosya adı, t: içeriğin kaydedildiği an, s: boyut, k: saklandığı an
const load = () => { if (!idx) { try { idx = JSON.parse(fs.readFileSync(IDX, 'utf8')); } catch { idx = {}; } if (!idx || typeof idx !== 'object' || Array.isArray(idx)) idx = {}; } return idx; };
const store = () => { try { fs.mkdirSync(DIR, { recursive: true, mode: 0o700 }); fs.writeFileSync(IDX + '.yeni', JSON.stringify(idx), { mode: 0o600 }); fs.renameSync(IDX + '.yeni', IDX); } catch { /* disk dolu */ } };
const on = () => !fs.existsSync(OFF);
const file = (v) => path.join(DIR, path.basename(String(v.f)));
const drop = (v) => { try { fs.unlinkSync(file(v)); } catch { /* yok */ } };
// Gizli klasörler (ayarlar, önbellek, çöp) ve USB saklanmaz
const wants = (f) => on() && f.startsWith(HOME + path.sep) && !f.slice(HOME.length + 1).split(path.sep).some((x) => x.startsWith('.'));
function prune() {
  const I = load(), now = Date.now(), all = [];
  for (const p of Object.keys(I)) {
    const v = I[p].filter((x) => { const ok = now - x.k < KEEP_DAYS * DAY && fs.existsSync(file(x)); if (!ok) drop(x); return ok; });
    while (v.length > MAX_VER) drop(v.shift());
    if (v.length) { I[p] = v; for (const x of v) all.push([p, x]); } else delete I[p];
  }
  let sum = all.reduce((a, x) => a + x[1].s, 0);
  if (sum > MAX_ALL) for (const [p, x] of all.sort((a, b) => a[1].k - b[1].k)) { if (sum <= MAX_ALL) break; sum -= x.s; drop(x); I[p] = I[p].filter((y) => y !== x); if (!I[p].length) delete I[p]; }
  store();
}
let lastPrune = 0;
// Güvenli yazma: true (yazıldı), false (yazılamadı), null (geçmiş bu dosya için geçerli değil, normal yazılsın)
function write(f, buf, force) {
  if (!wants(f)) return null;
  let st; try { st = fs.lstatSync(f); } catch { return null; }
  if (!st.isFile() || st.nlink > 1 || !st.size || st.size > MAX_FILE) return null;
  const tmp = path.join(path.dirname(f), `.hama-yaz-${crypto.randomBytes(5).toString('hex')}`);
  try {
    fs.accessSync(f, fs.constants.W_OK);
    if (st.size === buf.length && fs.readFileSync(f).equals(buf)) return true; // değişiklik yok
    const I = load(), v = I[f] || [], last = v[v.length - 1], now = Date.now();
    fs.writeFileSync(tmp, buf, { mode: st.mode & 0o777 }); fs.chmodSync(tmp, st.mode & 0o777);
    // Art arda kaydederken her basış ayrı sürüm olmasın
    if (force || !last || now - last.k > GAP) {
      fs.mkdirSync(DIR, { recursive: true, mode: 0o700 });
      const n = `${now.toString(36)}${crypto.randomBytes(3).toString('hex')}${path.extname(f).slice(0, 12)}`;
      fs.linkSync(f, path.join(DIR, n));
      v.push({ f: n, t: Math.round(st.mtimeMs), s: st.size, k: now }); I[f] = v;
      if (v.length > MAX_VER) drop(v.shift());
      if (now - lastPrune > DAY / 4) { lastPrune = now; prune(); } else store();
    }
    fs.renameSync(tmp, f);
    return true;
  } catch (e) { try { fs.unlinkSync(tmp); } catch { /* yok */ } return e.code === 'EACCES' && !canWrite(f) ? false : null; }
}
const canWrite = (f) => { try { fs.accessSync(f, fs.constants.W_OK); return true; } catch { return false; } };
const under = (p, base) => p === base || p.startsWith(base + path.sep);
function moved(from, to) {
  const I = load(); let ch = false;
  for (const p of Object.keys(I)) if (under(p, from)) { const n = to + p.slice(from.length), v = [...(I[n] || []), ...I[p]].sort((a, b) => a.k - b.k); delete I[p]; I[n] = v; ch = true; }
  if (ch) store();
}
function forget(p) { const I = load(); let ch = false; for (const k of Object.keys(I)) if (under(k, p)) { I[k].forEach(drop); delete I[k]; ch = true; } if (ch) store(); }
const list = (f) => (load()[f] || []).filter((v) => fs.existsSync(file(v))).map((v) => ({ id: v.f, time: v.t, size: v.s, path: file(v) })).reverse();
const get = (f, id) => { const v = (load()[f] || []).find((x) => x.f === id); try { return v ? fs.readFileSync(file(v)) : null; } catch { return null; } };
function info() { const I = load(); let size = 0, files = 0; for (const p of Object.keys(I)) { files++; for (const v of I[p]) size += v.s; } return { on: on(), size, files }; }
function clear() { const I = load(); for (const p of Object.keys(I)) I[p].forEach(drop); idx = {}; store(); return true; }
function set(v) { try { if (v) fs.rmSync(OFF, { force: true }); else { fs.mkdirSync(DIR, { recursive: true, mode: 0o700 }); fs.writeFileSync(OFF, ''); } return true; } catch { return false; } }
module.exports = { write, moved, forget, list, get, info, clear, set };
