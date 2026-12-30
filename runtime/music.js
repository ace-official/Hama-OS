'use strict';
// Hama Müzik: klasörleri tarar; şarkı adı, sanatçı, albüm, süre ve kapağı dosyanın içindeki etiketlerden okur.
// ID3v2/v1 (mp3, aac, wav), FLAC, Ogg Vorbis/Opus ve MP4 (m4a) desteklenir. Sonuç önbellekte tutulur; değişmeyen dosya yeniden okunmaz.
const fs = require('fs');
const fsp = fs.promises;
const os = require('os');
const path = require('path');
const crypto = require('crypto');

const EXT = /\.(mp3|flac|ogg|oga|opus|m4a|m4b|aac|wav)$/i;
const DIR = path.join(os.homedir(), '.cache', 'hama', 'muzik');
const INDEX = path.join(DIR, 'liste.json');
const VER = 1, MAX = 30000;
let onEvent = () => {};

const clean = (s) => String(s == null ? '' : s).replace(/\0[\s\S]*$/, '').replace(/[\x01-\x1f]+/g, ' ').trim().slice(0, 300);
const int = (s) => { const n = parseInt(s, 10); return n > 0 && n < 100000 ? n : 0; };
// Eski Türkçe mp3'ler etiketi Windows-1254 ile yazar; "Latin-1" denen metin önce UTF-8, olmazsa 1254 olarak okunur
const L1 = (b) => { try { return new TextDecoder('utf-8', { fatal: true }).decode(b); } catch { return new TextDecoder('windows-1254').decode(b); } };

async function readAt(fh, pos, len) {
  if (len <= 0) return Buffer.alloc(0);
  const b = Buffer.alloc(len), { bytesRead } = await fh.read(b, 0, len, pos); return b.subarray(0, bytesRead);
}

// ---------- ID3 ----------
function id3text(b) {
  if (!b.length) return ''; const e = b[0], d = b.subarray(1);
  if (e === 1 || e === 2) { let be = e === 2, o = 0; if (d[0] === 0xff && d[1] === 0xfe) { be = false; o = 2; } else if (d[0] === 0xfe && d[1] === 0xff) { be = true; o = 2; } return new TextDecoder(be ? 'utf-16be' : 'utf-16le').decode(d.subarray(o)); }
  return e === 3 ? d.toString('utf8') : L1(d);
}
const unsync = (b) => { const o = Buffer.alloc(b.length); let n = 0; for (let i = 0; i < b.length; i++) { o[n++] = b[i]; if (b[i] === 0xff && b[i + 1] === 0) i++; } return o.subarray(0, n); };
const ss = (b, i) => ((b[i] & 127) << 21) | ((b[i + 1] & 127) << 14) | ((b[i + 2] & 127) << 7) | (b[i + 3] & 127);
function id3v2(buf, m) {
  const v = buf[3], fl = buf[5]; let b = buf.subarray(10); if (v < 4 && fl & 0x80) b = unsync(b);
  let i = 0; if (fl & 0x40 && v > 2) i = v === 4 ? ss(b, 0) : b.readUInt32BE(0) + 4;
  const h = v === 2 ? 6 : 10;
  while (i + h <= b.length && b[i]) {
    const id = b.toString('latin1', i, i + (v === 2 ? 3 : 4)), sz = v === 2 ? b.readUIntBE(i + 3, 3) : v === 4 ? ss(b, i + 4) : b.readUInt32BE(i + 4);
    if (!/^[A-Z0-9]+$/.test(id) || sz <= 0 || i + h + sz > b.length) break;
    let d = b.subarray(i + h, i + h + sz); const f2 = v > 2 ? b[i + 9] : 0; i += h + sz;
    if (v === 4) { if (f2 & 1) d = d.subarray(4); if (f2 & 2) d = unsync(d); if (f2 & 12) continue; } else if (v === 3 && f2 & 0xc0) continue;
    const T = () => clean(id3text(d));
    switch (id) {
      case 'TIT2': case 'TT2': m.t = T(); break; case 'TPE1': case 'TP1': m.a = T(); break; case 'TPE2': case 'TP2': m.aa = T(); break;
      case 'TALB': case 'TAL': m.al = T(); break; case 'TRCK': case 'TRK': m.n = int(T()); break; case 'TPOS': case 'TPA': m.d = int(T()); break;
      case 'TYER': case 'TYE': case 'TDRC': m.y = m.y || int(T().slice(0, 4)); break; case 'TLEN': case 'TLE': m.len = int(T()) / 1000 || 0; break;
      case 'APIC': case 'PIC': {
        const e = d[0]; let j = v === 2 ? 4 : d.indexOf(0, 1) + 1; const type = d[j++]; if (j <= 0) break;
        if (e === 1 || e === 2) { while (j + 1 < d.length && (d[j] || d[j + 1])) j += 2; j += 2; } else { j = d.indexOf(0, j) + 1; if (!j) break; }
        if (!m.pic || type === 3) m.pic = Buffer.from(d.subarray(j)); break;
      }
      default:
    }
  }
}
async function mp3(fh, size, m) {
  let off = 0; const h = await readAt(fh, 0, 10);
  if (h.toString('latin1', 0, 3) === 'ID3') { const n = ss(h, 6); off = 10 + n + (h[5] & 0x10 ? 10 : 0); if (n < 16e6) { try { id3v2(await readAt(fh, 0, 10 + n), m); } catch { /* bozuk etiket */ } } }
  let end = size;
  if (size > 128) { const t = await readAt(fh, size - 128, 128); if (t.toString('latin1', 0, 3) === 'TAG') { end -= 128; const g = (a, b) => clean(L1(t.subarray(a, a + b).subarray(0, (t.subarray(a, a + b).indexOf(0) + 1 || b + 1) - 1))); m.t = m.t || g(3, 30); m.a = m.a || g(33, 30); m.al = m.al || g(63, 30); m.y = m.y || int(g(93, 4)); if (!m.n && !t[125] && t[126]) m.n = t[126]; } }
  // Süre: Xing/VBRI başlığı varsa kare sayısından, yoksa bit hızından
  const b = await readAt(fh, off, 65536);
  for (let i = 0; i + 200 < b.length; i++) {
    if (b[i] !== 0xff || (b[i + 1] & 0xe0) !== 0xe0) continue;
    const ver = (b[i + 1] >> 3) & 3, lay = (b[i + 1] >> 1) & 3, br = b[i + 2] >> 4, sr = (b[i + 2] >> 2) & 3; if (ver === 1 || lay !== 1 || br === 0 || br === 15 || sr === 3) continue;
    const kb = (ver === 3 ? [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320] : [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160])[br], hz = [44100, 48000, 32000][sr] / (ver === 3 ? 1 : ver === 2 ? 2 : 4), spf = ver === 3 ? 1152 : 576;
    const fl = Math.floor(spf / 8 * kb * 1000 / hz) + ((b[i + 2] >> 1) & 1), nx = i + fl; if (nx + 1 < b.length && (b[nx] !== 0xff || (b[nx + 1] & 0xe0) !== 0xe0)) continue;
    const x = i + 4 + (ver === 3 ? ((b[i + 3] >> 6) === 3 ? 17 : 32) : (b[i + 3] >> 6) === 3 ? 9 : 17), tag = b.toString('latin1', x, x + 4);
    if ((tag === 'Xing' || tag === 'Info') && b[x + 7] & 1) m.dur = b.readUInt32BE(x + 8) * spf / hz;
    else if (b.toString('latin1', i + 36, i + 40) === 'VBRI') m.dur = b.readUInt32BE(i + 50) * spf / hz;
    else m.dur = (end - off - i) * 8 / (kb * 1000);
    break;
  }
  if (!m.dur && m.len) m.dur = m.len;
}
// ---------- Vorbis yorumları (FLAC, Ogg, Opus) ----------
function vorbis(b, m) {
  let i = 4 + b.readUInt32LE(0), n = b.readUInt32LE(i); i += 4;
  while (n-- > 0 && i + 4 <= b.length) {
    const l = b.readUInt32LE(i); i += 4; if (i + l > b.length) break; const e = b.indexOf(61, i); if (e < 0 || e > i + l) { i += l; continue; }
    const k = b.toString('latin1', i, e).toUpperCase(), raw = b.subarray(e + 1, i + l); i += l;
    if (k === 'METADATA_BLOCK_PICTURE') { try { flacPic(Buffer.from(raw.toString('latin1'), 'base64'), m); } catch { /* kapak bozuk */ } continue; }
    if (raw.length > 4000) continue; const v = clean(raw.toString('utf8'));
    if (k === 'TITLE') m.t = m.t || v; else if (k === 'ARTIST') m.a = m.a ? `${m.a}, ${v}` : v; else if (k === 'ALBUMARTIST' || k === 'ALBUM ARTIST') m.aa = m.aa || v; else if (k === 'ALBUM') m.al = m.al || v;
    else if (k === 'TRACKNUMBER') m.n = int(v); else if (k === 'DISCNUMBER') m.d = int(v); else if (k === 'DATE' || k === 'YEAR') m.y = m.y || int(v.slice(0, 4));
  }
}
function flacPic(b, m) { let i = 4; const type = b.readUInt32BE(0); i += 4 + b.readUInt32BE(i); i += 4 + b.readUInt32BE(i); i += 16; const n = b.readUInt32BE(i); if (!m.pic || type === 3) m.pic = Buffer.from(b.subarray(i + 4, i + 4 + n)); }
async function flac(fh, size, m) {
  let p = 0; const h = await readAt(fh, 0, 10); if (h.toString('latin1', 0, 3) === 'ID3') p = 10 + ss(h, 6);
  if ((await readAt(fh, p, 4)).toString('latin1') !== 'fLaC') return; p += 4;
  for (let k = 0; k < 64; k++) {
    const q = await readAt(fh, p, 4); if (q.length < 4) break; const t = q[0] & 127, n = q.readUIntBE(1, 3); p += 4;
    if (t === 0) { const b = await readAt(fh, p, 34), hz = b.readUIntBE(10, 3) >> 4; m.dur = hz ? ((b[13] & 15) * 4294967296 + b.readUInt32BE(14)) / hz : 0; }
    else if (t === 4) vorbis(await readAt(fh, p, n), m); else if (t === 6) { try { flacPic(await readAt(fh, p, n), m); } catch { /* bozuk */ } }
    p += n; if (q[0] & 128) break;
  }
}
async function ogg(fh, size, m) {
  // İlk iki paketi sayfalardan birleştir
  let p = 0, hz = 48000, pre = 0, cur = [], len = 0; const pk = [];
  while (p < size && pk.length < 2 && len < 16e6) {
    const h = await readAt(fh, p, 27); if (h.toString('latin1', 0, 4) !== 'OggS') break; const seg = await readAt(fh, p + 27, h[26]); let n = 0; for (const s of seg) n += s;
    const b = await readAt(fh, p + 27 + h[26], n); let i = 0; len += n; for (const s of seg) { cur.push(b.subarray(i, i + s)); i += s; if (s < 255) { pk.push(Buffer.concat(cur)); cur = []; if (pk.length === 2) break; } } p += 27 + h[26] + n;
  }
  if (!pk[0]) return; const opus = pk[0].toString('latin1', 0, 8) === 'OpusHead'; if (opus) pre = pk[0].readUInt16LE(10); else if (pk[0].toString('latin1', 1, 7) === 'vorbis') hz = pk[0].readUInt32LE(12); else return;
  if (pk[1]) { try { vorbis(pk[1].subarray(opus ? 8 : 7), m); } catch { /* bozuk */ } }
  const t = await readAt(fh, Math.max(0, size - 65536), Math.min(size, 65536)), i = t.lastIndexOf('OggS'); if (i >= 0 && i + 14 <= t.length) m.dur = Math.max(0, Number(t.readBigInt64LE(i + 6)) - pre) / hz;
}
// ---------- MP4 ----------
async function mp4(fh, size, m) {
  const boxes = async (a, z, fn) => { let guard = 0; while (a + 8 <= z && guard++ < 4000) { const h = await readAt(fh, a, 16); if (h.length < 8) break; let n = h.readUInt32BE(0), hd = 8; if (n === 1) { n = Number(h.readBigUInt64BE(8)); hd = 16; } else if (n === 0) n = z - a; if (n < hd) break; await fn(h.toString('latin1', 4, 8), a + hd, a + n); a += n; } };
  await boxes(0, size, async (t, a, z) => {
    if (t !== 'moov') return;
    await boxes(a, z, async (t1, a1, z1) => {
      if (t1 === 'mvhd') { const b = await readAt(fh, a1, 32); m.dur = b[0] === 1 ? Number(b.readBigUInt64BE(24)) / b.readUInt32BE(20) : b.readUInt32BE(16) / b.readUInt32BE(12); }
      if (t1 !== 'udta') return;
      await boxes(a1, z1, async (t2, a2, z2) => {
        if (t2 !== 'meta') return;
        await boxes(a2 + 4, z2, async (t3, a3, z3) => {
          if (t3 !== 'ilst') return;
          await boxes(a3, z3, async (k, a4, z4) => {
            if (z4 - a4 > 16e6) return; const b = await readAt(fh, a4, z4 - a4); if (b.toString('latin1', 4, 8) !== 'data') return; const d = b.subarray(16, b.readUInt32BE(0)), s = () => clean(d.toString('utf8'));
            if (k === '\xa9nam') m.t = s(); else if (k === '\xa9ART') m.a = s(); else if (k === 'aART') m.aa = s(); else if (k === '\xa9alb') m.al = s(); else if (k === '\xa9day') m.y = int(s().slice(0, 4)); else if (k === 'trkn') m.n = d.readUInt16BE(2); else if (k === 'disk') m.d = d.readUInt16BE(2); else if (k === 'covr') m.pic = Buffer.from(d);
          });
        });
      });
    });
  });
}
async function wav(fh, size, m) {
  const h = await readAt(fh, 0, 12); if (h.toString('latin1', 8, 12) !== 'WAVE') return; let p = 12, rate = 0;
  for (let k = 0; k < 64 && p + 8 <= size; k++) {
    const c = await readAt(fh, p, 8), id = c.toString('latin1', 0, 4), n = c.readUInt32LE(4); p += 8;
    if (id === 'fmt ') rate = (await readAt(fh, p, 12)).readUInt32LE(8); else if (id === 'data' && rate) m.dur = Math.min(n, size - p) / rate;
    else if (/^id3 $/i.test(id) && n < 16e6) { try { id3v2(await readAt(fh, p, n), m); } catch { /* bozuk */ } }
    else if (id === 'LIST' && n < 1e6) { const b = await readAt(fh, p, n); if (b.toString('latin1', 0, 4) === 'INFO') for (let i = 4; i + 8 <= b.length;) { const q = b.toString('latin1', i, i + 4), l = b.readUInt32LE(i + 4), v = clean(L1(b.subarray(i + 8, i + 8 + l))); if (q === 'INAM') m.t = v; if (q === 'IART') m.a = v; if (q === 'IPRD') m.al = v; i += 8 + l + (l & 1); } }
    p += n + (n & 1);
  }
}

// ---------- Kapaklar ----------
let nimg = null; try { nimg = require('electron').nativeImage || null; } catch { /* sınama */ }
const covers = new Map();   // özet → dosya
async function cover(buf) {
  if (!buf || buf.length < 64) return '';
  const png = buf[0] === 0x89 && buf[1] === 0x50, jpg = buf[0] === 0xff && buf[1] === 0xd8, webp = buf.toString('latin1', 8, 12) === 'WEBP'; if (!png && !jpg && !webp) return '';
  const h = crypto.createHash('sha1').update(buf).digest('hex').slice(0, 20); if (covers.has(h)) return covers.get(h);
  let out = buf, ext = png ? 'png' : jpg ? 'jpg' : 'webp', p = path.join(DIR, `${h}.jpg`);
  try { await fsp.access(p); covers.set(h, p); return p; } catch { /* yeni */ }
  if (nimg) { try { const im = nimg.createFromBuffer(buf); if (!im.isEmpty()) { const s = im.getSize(), k = Math.max(s.width, s.height); out = (k > 512 ? im.resize(s.width >= s.height ? { width: 512, quality: 'good' } : { height: 512, quality: 'good' }) : im).toJPEG(86); ext = 'jpg'; } } catch { /* özgün hâli */ } }
  p = path.join(DIR, `${h}.${ext}`); try { await fsp.writeFile(p, out); } catch { return ''; } covers.set(h, p); return p;
}
const SIDE = /^(cover|folder|front|album|kapak)\.(jpe?g|png|webp)$/i;

async function tags(p, st) {
  const m = { t: '', a: '', aa: '', al: '', n: 0, d: 0, y: 0, dur: 0 }; let fh;
  try {
    fh = await fsp.open(p, 'r'); const x = path.extname(p).toLowerCase(), s = st.size;
    if (x === '.mp3' || x === '.aac') await mp3(fh, s, m); else if (x === '.flac') await flac(fh, s, m); else if (/^\.(ogg|oga|opus)$/.test(x)) await ogg(fh, s, m); else if (/^\.m4[ab]$/.test(x)) await mp4(fh, s, m); else if (x === '.wav') await wav(fh, s, m);
  } catch { /* etiketi okunamayan dosya adıyla görünür */ } finally { if (fh) await fh.close().catch(() => {}); }
  if (!m.t) {
    // "03 - Sanatçı - Şarkı.mp3" gibi adlardan çıkar
    let b = path.basename(p).replace(/\.[^.]+$/, '').replace(/_/g, ' ').trim(); const q = /^(\d{1,3})\s*[-.)]\s*(.+)$/.exec(b); if (q) { m.n = m.n || int(q[1]); b = q[2]; }
    const k = b.split(/\s+-\s+/); if (k.length > 1 && !m.a) { m.a = k.shift().trim(); b = k.join(' - '); } m.t = b;
  }
  const r = { p, t: m.t, a: m.a, aa: m.aa, al: m.al, n: m.n, d: m.d, y: m.y, dur: Number.isFinite(m.dur) ? Math.round(m.dur) : 0, c: await cover(m.pic) };
  return r;
}

let idx = null;
async function load() { if (idx) return idx; idx = {}; try { const j = JSON.parse(await fsp.readFile(INDEX, 'utf8')); if (j.v === VER) idx = j.f; } catch { /* ilk tarama */ } return idx; }
let running = null;
async function doScan(dirs) {
  await fsp.mkdir(DIR, { recursive: true }); const old = await load(), next = {}, out = [], files = [], sides = new Map(), seen = new Set(), missing = [];
  const walk = async (d, depth) => {
    if (depth > 12 || files.length >= MAX) return; let L; try { const r = await fsp.realpath(d); if (seen.has(r)) return; seen.add(r); L = await fsp.readdir(d, { withFileTypes: true }); } catch { return; }
    for (const e of L) { if (e.name.startsWith('.')) continue; const p = path.join(d, e.name); if (e.isDirectory()) await walk(p, depth + 1); else if (e.isFile()) { if (EXT.test(e.name)) files.push(p); else if (SIDE.test(e.name)) sides.set(d, p); } }
  };
  for (const d of dirs) { try { await fsp.access(d); } catch { missing.push(d); continue; } await walk(d, 0); }
  const side = new Map(); let done = 0, t0 = Date.now();
  const one = async (p) => {
    let st; try { st = await fsp.stat(p); } catch { return; } const c = old[p], sd = path.dirname(p);
    let r = c && c.m === Math.round(st.mtimeMs) && c.s === st.size ? c.r : null; if (r && r.c) { try { await fsp.access(r.c); } catch { r = null; } }
    if (!r) r = await tags(p, st);
    next[p] = { m: Math.round(st.mtimeMs), s: st.size, r }; const o = { ...r, add: Math.round(st.mtimeMs) };
    if (!o.c && sides.has(sd)) { if (!side.has(sd)) side.set(sd, fsp.readFile(sides.get(sd)).then(cover, () => '')); o.c = await side.get(sd); }
    out.push(o); done++; if (Date.now() - t0 > 300) { t0 = Date.now(); onEvent({ done, total: files.length }); }
  };
  let i = 0; await Promise.all([0, 1, 2, 3].map(async () => { while (i < files.length) await one(files[i++]); }));
  // Takılı olmayan bir diskteki klasörün kaydı silinmez
  for (const [p, v] of Object.entries(old)) if (!next[p] && missing.some((d) => p.startsWith(d + '/'))) next[p] = v;
  idx = next; const tmp = `${INDEX}.yeni`; try { await fsp.writeFile(tmp, JSON.stringify({ v: VER, f: next })); await fsp.rename(tmp, INDEX); } catch { /* önbelleksiz sürer */ }
  // Hiçbir şarkının kullanmadığı kapaklar silinir
  try { const used = new Set([...Object.values(next).map((x) => x.r.c), ...out.map((x) => x.c)].filter(Boolean)); for (const f of await fsp.readdir(DIR)) { const p = path.join(DIR, f); if (/^[0-9a-f]{20}\.(jpg|png|webp)$/.test(f) && !used.has(p)) { await fsp.unlink(p); covers.delete(f.slice(0, 20)); } } } catch { /* önemli değil */ }
  return { tracks: out, missing, more: files.length >= MAX };
}
// Aynı anda tek tarama; sırada bekleyen klasör listesi farklıysa bitince yeniden taranır
function scan(dirs) { const run = () => { running = doScan(dirs).finally(() => { running = null; }); return running; }; return running ? running.then(run, run) : run(); }
async function info(p) { if (!EXT.test(p)) return null; try { await fsp.mkdir(DIR, { recursive: true }); const st = await fsp.stat(p); return { ...(await tags(p, st)), add: Math.round(st.mtimeMs) }; } catch { return null; } }
module.exports = { scan, info, EXT, init: (o) => { onEvent = o.onEvent || onEvent; } };
