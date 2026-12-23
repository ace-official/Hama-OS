'use strict';
// Şifre kasası: tarayıcıda kaydedilen giriş bilgileri. ~/.config/hama/kasa.json
// İçerik rastgele bir anahtarla (AES-256-GCM) şifrelenir; o anahtar da hesap şifresinden türetilen (scrypt) anahtarla
// kilitlidir. Hesap şifresi hiçbir yere yazılmaz. Kasa giriş yapınca açılır, ekran kilitlenince bellekten silinir.
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');

const FILE = process.env.HAMA_KASA || path.join(os.homedir(), '.config', 'hama', 'kasa.json');
const AAD = Buffer.from('hama-kasa-1');
const MAX = 5000;
let dk = null, data = null, stale = false;

const kdf = (pw, salt) => new Promise((ok, no) => crypto.scrypt(Buffer.from(String(pw), 'utf8'), salt, 32, { N: 32768, r: 8, p: 1, maxmem: 96 * 1024 * 1024 }, (e, k) => (e ? no(e) : ok(k))));
const seal = (key, buf) => { const n = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', key, n); c.setAAD(AAD); const x = Buffer.concat([c.update(buf), c.final()]); return { n: n.toString('base64'), c: x.toString('base64'), t: c.getAuthTag().toString('base64') }; };
const open1 = (key, o) => { const b = (x) => Buffer.from(String(x || ''), 'base64'), tag = b(o.t); if (tag.length !== 16) throw new Error('kasa'); const d = crypto.createDecipheriv('aes-256-gcm', key, b(o.n)); d.setAAD(AAD); d.setAuthTag(tag); return Buffer.concat([d.update(b(o.c)), d.final()]); };
const clean = (s, n) => String(s == null ? '' : s).replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').slice(0, n);
const originOf = (u) => { try { const x = new URL(/^[a-z]+:\/\//i.test(u) ? u : 'https://' + u); return /^https?:$/.test(x.protocol) ? x.origin : ''; } catch { return ''; } };

function readFile() {
  let t; try { t = fs.readFileSync(FILE, 'utf8'); } catch (e) { return e.code === 'ENOENT' ? null : { err: 1 }; }
  try { const j = JSON.parse(t); if (j && j.v === 1 && j.k && j.d) return j; } catch { /* bozuk */ }
  return { err: 1 };
}
function writeFile(j) {
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  const tmp = FILE + '.tmp', fd = fs.openSync(tmp, 'w', 0o600);
  try { fs.writeSync(fd, JSON.stringify(j)); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
  fs.renameSync(tmp, FILE);
}
const wrap = async (pw) => { const s = crypto.randomBytes(16); return { s: s.toString('base64'), ...seal(await kdf(pw, s), dk) }; };
let kdfRec = null; // dosyadaki anahtar bölümü (kaydederken olduğu gibi geri yazılır)
function save() { if (!dk) return false; try { writeFile({ v: 1, k: kdfRec, d: seal(dk, Buffer.from(JSON.stringify(data), 'utf8')) }); return true; } catch { return false; } }

function close() { if (dk) dk.fill(0); dk = null; data = null; kdfRec = null; }
// Sonuç: 'ok' | 'stale' (hesap şifresi kasadan bağımsız değişmiş, eskisi gerekli) | 'fail'
let busy = Promise.resolve();
const queue = (f) => { const p = busy.then(f, f); busy = p.catch(() => {}); return p; };
const open = (pw) => queue(async () => {
  if (dk) return 'ok';
  if (!pw) return 'fail';
  let j = readFile();
  if (j && j.err) { try { fs.renameSync(FILE, `${FILE}.bozuk-${Date.now()}`); } catch { return 'fail'; } j = null; }
  try {
    if (!j) { dk = crypto.randomBytes(32); data = { items: [], never: [], seq: 0 }; kdfRec = await wrap(pw); stale = false; return 'ok'; } // ilk kayıtta yazılır
    let k; try { k = open1(await kdf(pw, Buffer.from(j.k.s, 'base64')), j.k); } catch { stale = true; return 'stale'; }
    const d = JSON.parse(open1(k, j.d).toString('utf8'));
    dk = k; data = { items: Array.isArray(d.items) ? d.items : [], never: Array.isArray(d.never) ? d.never : [], seq: +d.seq || 0 }; kdfRec = j.k; stale = false; return 'ok';
  } catch { close(); return 'fail'; }
});
// Hesap şifresi Ayarlar'dan değişti: kasanın kilidi de yeni şifreye geçer
const rekey = (oldPw, newPw) => open(oldPw).then((r) => (r !== 'ok' ? r : queue(async () => { kdfRec = await wrap(newPw); return !readFile() || save() ? 'ok' : 'fail'; })));
// Şifre başka yoldan değiştiyse: eski şifreyle açıp yenisiyle kilitle
const recover = async (oldPw, newPw) => { const r = await rekey(oldPw, newPw); return r === 'stale' ? 'wrong' : r; };
function reset() { close(); stale = false; try { if (fs.existsSync(FILE)) fs.renameSync(FILE, `${FILE}.eski-${Date.now()}`); return true; } catch { return false; } }

const state = () => ({ open: !!dk, stale: !dk && stale, count: dk ? data.items.length : null });
const pub = (x) => ({ id: x.id, o: x.o, u: x.u, at: x.at, used: x.used || 0 });
function list() {
  if (!dk) return [];
  const n = new Map(); for (const x of data.items) n.set(x.p, (n.get(x.p) || 0) + 1);
  return data.items.map((x) => ({ ...pub(x), weak: x.p.length < 8 || /^(\d+|[a-zçğıöşü]+)$/i.test(x.p) && x.p.length < 14, same: n.get(x.p) })).sort((a, b) => a.o.replace(/^https?:\/\/(www\.)?/, '').localeCompare(b.o.replace(/^https?:\/\/(www\.)?/, '')) || a.u.localeCompare(b.u));
}
const forOrigin = (o) => (dk && o ? data.items.filter((x) => x.o === o).sort((a, b) => (b.used || 0) - (a.used || 0)).map(pub) : []);
const get = (id) => (dk && data.items.find((x) => x.id === id)) || null;
// Kayıt gerekli mi? null: gerekmez; {upd}: soru sorulur
function wants(o, u, p) {
  if (!dk) return stale ? null : { upd: false };
  if (data.never.includes(o)) return null;
  const same = data.items.filter((x) => x.o === o);
  if (same.some((x) => (x.u === u || !u) && x.p === p)) return null;
  return { upd: same.some((x) => x.u === u) || !u && same.length === 1 };
}
function put(o, u, p) {
  o = originOf(o); u = clean(u, 256); p = String(p == null ? '' : p).slice(0, 1024);
  if (!dk || !o || !p) return false;
  const same = data.items.filter((x) => x.o === o), x = same.find((y) => y.u === u) || (!u && same.length === 1 ? same[0] : null);
  if (x) { x.p = p; x.at = Date.now(); } else { if (data.items.length >= MAX) return false; data.items.push({ id: ++data.seq, o, u, p, at: Date.now(), used: 0 }); }
  return save();
}
function edit(id, u, p) { const x = get(id); if (!x) return false; if (u != null) x.u = clean(u, 256); if (p) { x.p = String(p).slice(0, 1024); x.at = Date.now(); } return save(); }
function del(id) { if (!dk) return false; const n = data.items.length; data.items = data.items.filter((x) => x.id !== id); return n !== data.items.length && save(); }
function used(id) { const x = get(id); if (x) { x.used = Date.now(); save(); } }
function never(o, on) { if (!dk || !o) return false; data.never = data.never.filter((x) => x !== o); if (on) data.never.push(o); return save(); }
const neverList = () => (dk ? [...data.never] : []);
// Karışması kolay karakterler (0 O 1 l I) yok; her türden en az bir karakter var
function generate(len = 18) {
  const S = ['abcdefghijkmnpqrstuvwxyz', 'ABCDEFGHJKLMNPQRSTUVWXYZ', '23456789', '-_!.+*'], all = S.join(''), pick = (s) => s[crypto.randomInt(s.length)];
  const a = [...S.map(pick), ...Array.from({ length: len - S.length }, () => pick(all))];
  for (let i = a.length - 1; i > 0; i--) { const j = crypto.randomInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a.join('');
}
// Diğer tarayıcıların CSV dosyası (Chrome, Firefox, Edge, Safari)
function parseCsv(t) {
  const rows = []; let row = [], f = '', q = false; t = String(t).replace(/^\ufeff/, '');
  for (let i = 0; i < t.length; i++) { const c = t[i];
    if (q) { if (c === '"') { if (t[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true; else if (c === ',') { row.push(f); f = ''; } else if (c === '\n' || c === '\r') { if (c === '\r' && t[i + 1] === '\n') i++; row.push(f); f = ''; if (row.some((x) => x)) rows.push(row); row = []; } else f += c; }
  row.push(f); if (row.some((x) => x)) rows.push(row);
  return rows;
}
function importCsv(t) {
  if (!dk) return { error: 'closed' };
  const R = parseCsv(t), H = (R.shift() || []).map((x) => x.trim().toLowerCase()), col = (...n) => H.findIndex((h) => n.includes(h));
  const cu = col('url', 'website', 'login_uri', 'origin'), cn = col('username', 'login_username', 'user'), cp = col('password', 'login_password');
  if (cu < 0 || cp < 0) return { error: 'format' };
  let add = 0, upd = 0, skip = 0;
  for (const r of R) { const o = originOf((r[cu] || '').trim()), u = clean(cn < 0 ? '' : r[cn], 256), p = String(r[cp] || '').slice(0, 1024); if (!o || !p) { skip++; continue; }
    const x = data.items.find((y) => y.o === o && y.u === u); if (x) { if (x.p === p) { skip++; continue; } x.p = p; x.at = Date.now(); upd++; } else if (data.items.length < MAX) { data.items.push({ id: ++data.seq, o, u, p, at: Date.now(), used: 0 }); add++; } else skip++; }
  return save() ? { ok: true, add, upd, skip } : { error: 'fail' };
}
function exportCsv() { if (!dk) return null; const q = (x) => `"${String(x).replace(/"/g, '""')}"`; return 'name,url,username,password\r\n' + data.items.map((x) => [x.o.replace(/^https?:\/\//, ''), x.o + '/', x.u, x.p].map(q).join(',')).join('\r\n') + '\r\n'; }

module.exports = { open, close, rekey, recover, reset, state, list, forOrigin, get, wants, put, edit, del, used, never, neverList, generate, importCsv, exportCsv, originOf };
