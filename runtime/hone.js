'use strict';
// Hone: aynı yerel ağdaki Hama OS bilgisayarlarını bulur ve eşleştirir. Eşleşmiş cihazlar arasında
// metin, bağlantı, pano ve dosya gönderir. Sunucu yok; her şey yerel ağda ve şifreli gider.
//   Keşif:    UDP 47160, yayın paketi (kimlik, ad, TCP portu). Görünmez moddayken paket gönderilmez.
//   Bağlantı: TCP 47161. El sıkışma: iki tarafın geçici X25519 anahtarı + Ed25519 kimlik imzası,
//             sonra her yönde ayrı anahtarla AES-256-GCM.
//   Eşleşme:  iki ekranda aynı 6 haneli kod görünür; iki taraf da onaylarsa kimlik anahtarları saklanır.
//             Eşleşmiş bir cihazın anahtarı değişirse bağlantı reddedilir.
const dgram = require('dgram');
const net = require('net');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const os = require('os');

const DIR = path.join(os.homedir(), '.config', 'hama', 'hone');
const UDP = 47160, TCP = Number(process.env.HONE_TCP) || 47161; // HONE_TCP: yalnız test için
const MAXFRAME = 1 << 20, CHUNK = 256 * 1024;
const ID_RE = /^[0-9a-f]{16}$/;

let me = null, peers = {}, conf = { enabled: true, visible: true };
let onEvent = () => {}, getDirs = async () => null;
let udp = null, srv = null, beaconT = null;
const nearby = new Map(); // id -> { id, name, addr, port, seen }
const pairs = new Map(); // cid -> { answer(ok) }
const xfers = new Map(); // xid -> { cancel() }

// ---------------- Kayıtlar ----------------
function readJSON(f, d) { try { return JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8')); } catch { return d; } }
function writeJSON(f, v) {
  fs.mkdirSync(DIR, { recursive: true, mode: 0o700 });
  const p = path.join(DIR, f);
  fs.writeFileSync(p + '.tmp', JSON.stringify(v), { mode: 0o600 });
  fs.renameSync(p + '.tmp', p);
}
function defName() {
  const rd = (f) => { try { return fs.readFileSync(f, 'utf8').trim(); } catch { return ''; } };
  const fam = rd('/sys/class/dmi/id/product_family'), prod = rd('/sys/class/dmi/id/product_version');
  const n = [fam, prod].find((x) => x && !/^(none|default string|to be filled|system version)/i.test(x) && !/^\d/.test(x));
  return (n || os.hostname() || 'Hama OS').slice(0, 40);
}
function load() {
  if (me) return;
  let j = readJSON('identity.json', null);
  if (!j || !j.priv || !ID_RE.test(j.id || '')) {
    const { privateKey, publicKey } = crypto.generateKeyPairSync('ed25519');
    j = {
      id: crypto.randomBytes(8).toString('hex'), name: defName(),
      priv: privateKey.export({ type: 'pkcs8', format: 'pem' }),
      pub: publicKey.export({ type: 'spki', format: 'der' }).toString('base64'),
    };
    writeJSON('identity.json', j);
  }
  me = { ...j, key: crypto.createPrivateKey(j.priv) };
  peers = readJSON('peers.json', {}) || {};
  conf = { ...conf, ...(readJSON('settings.json', {}) || {}) };
}
const savePeers = () => writeJSON('peers.json', peers);
const saveMe = () => writeJSON('identity.json', { id: me.id, name: me.name, priv: me.priv, pub: me.pub });

// ---------------- Keşif ----------------
function broadcasts() {
  const out = new Set(['255.255.255.255']);
  for (const list of Object.values(os.networkInterfaces())) {
    for (const i of list || []) {
      if (i.family !== 'IPv4' || i.internal) continue;
      const ip = i.address.split('.').map(Number), m = i.netmask.split('.').map(Number);
      out.add(ip.map((x, k) => (x & m[k]) | (~m[k] & 255)).join('.'));
    }
  }
  return [...out];
}
function beacon(to, query) {
  if (!udp) return;
  // Görünmez modda kendini duyurmaz, yalnızca çevreyi sorar (soru paketi ad içermez)
  const pkt = conf.visible ? { h: 'hone', v: 1, id: me.id, name: me.name, port: TCP, q: query ? 1 : 0 } : (query ? { h: 'hone', v: 1, q: 1 } : null);
  if (!pkt) return;
  const b = Buffer.from(JSON.stringify(pkt));
  for (const a of to ? [to] : broadcasts()) udp.send(b, UDP, a, () => {});
}
function emitNearby() { onEvent({ type: 'nearby', list: nearbyList() }); }
function nearbyList() {
  return [...nearby.values()].map((n) => ({ id: n.id, name: n.name, paired: !!peers[n.id] }));
}
function startUdp() {
  udp = dgram.createSocket({ type: 'udp4', reuseAddr: true });
  udp.on('error', () => {});
  udp.on('message', (m, r) => {
    let j; try { j = JSON.parse(m); } catch { return; }
    if (!j || j.h !== 'hone') return;
    if (j.q && !j.id) { beacon(r.address, false); return; }
    if (!ID_RE.test(j.id || '') || j.id === me.id) return;
    const name = String(j.name || 'Hama OS').slice(0, 40), p = Number(j.port), port = Number.isInteger(p) && p >= 1024 && p < 65536 ? p : TCP;
    const was = nearby.get(j.id);
    nearby.set(j.id, { id: j.id, name, addr: r.address, port, seen: Date.now() });
    if (peers[j.id] && peers[j.id].name !== name) { peers[j.id].name = name; savePeers(); }
    if (!was || was.name !== name || was.addr !== r.address) emitNearby();
    if (j.q) beacon(r.address, false);
  });
  udp.bind(UDP, () => { try { udp.setBroadcast(true); } catch { /* */ } beacon(null, true); });
  beaconT = setInterval(() => {
    beacon(null, false);
    let gone = false;
    for (const [id, n] of nearby) if (Date.now() - n.seen > 13000) { nearby.delete(id); gone = true; }
    if (gone) emitNearby();
  }, 4000);
}

// ---------------- Çerçeveleme ve el sıkışma ----------------
const frame = (b) => { const h = Buffer.alloc(4); h.writeUInt32BE(b.length); return Buffer.concat([h, b]); };
function framer(sock, onFrame) {
  let buf = Buffer.alloc(0);
  sock.on('data', (d) => {
    buf = buf.length ? Buffer.concat([buf, d]) : d;
    while (buf.length >= 4) {
      const n = buf.readUInt32BE(0);
      if (n > MAXFRAME) { sock.destroy(); return; }
      if (buf.length < 4 + n) break;
      const f = buf.subarray(4, 4 + n); buf = buf.subarray(4 + n);
      onFrame(f);
    }
  });
}
const spki = (b64, type) => crypto.createPublicKey({ key: Buffer.from(String(b64), 'base64'), format: 'der', type: 'spki' });

// Bağlantıyı doğrular; çözülürse şifreli kanal döner. Eşleşmemiş cihaz da kanal alır (paired=false):
// o kanal yalnızca eşleşme için kullanılabilir.
function handshake(sock) {
  return new Promise((resolve, reject) => {
    const eph = crypto.generateKeyPairSync('x25519');
    const ephPub = eph.publicKey.export({ type: 'spki', format: 'der' }).toString('base64');
    let peer = null, T = null, handler = null, done = false;
    const fail = (why) => { if (done) return; done = true; clearTimeout(t); sock.destroy(); reject(new Error(why || 'handshake')); };
    const t = setTimeout(() => fail('timeout'), 10000);
    framer(sock, (f) => handler && handler(f));
    const plain = (o) => sock.write(frame(Buffer.from(JSON.stringify(o))));
    plain({ h: 'hone', v: 1, id: me.id, name: me.name, ipub: me.pub, eph: ephPub });
    sock.on('close', () => fail('closed'));
    handler = (f) => {
      let j; try { j = JSON.parse(f); } catch { return fail(); }
      if (!peer) {
        if (!j || j.h !== 'hone' || !ID_RE.test(j.id || '') || j.id === me.id || typeof j.ipub !== 'string' || typeof j.eph !== 'string') return fail();
        peer = { id: j.id, name: String(j.name || 'Hama OS').slice(0, 40), ipub: j.ipub, eph: j.eph };
        const side = (x) => [x.id, x.ipub, x.eph].join('|');
        const a = { id: me.id, ipub: me.pub, eph: ephPub };
        T = crypto.createHash('sha256').update('hone1|' + (me.id < peer.id ? side(a) + '|' + side(peer) : side(peer) + '|' + side(a))).digest();
        plain({ sig: crypto.sign(null, T, me.key).toString('base64') });
        return;
      }
      let ok = false;
      try { ok = crypto.verify(null, T, spki(peer.ipub, 'ed25519'), Buffer.from(String(j && j.sig), 'base64')); } catch { /* */ }
      if (!ok) return fail('sig');
      const known = peers[peer.id];
      if (known && known.pub !== peer.ipub) return fail('key');
      let okm;
      try {
        const shared = crypto.diffieHellman({ privateKey: eph.privateKey, publicKey: spki(peer.eph) });
        okm = Buffer.from(crypto.hkdfSync('sha256', shared, T, Buffer.from('hone keys'), 64));
      } catch { return fail('dh'); }
      const lo = me.id < peer.id;
      const sk = lo ? okm.subarray(0, 32) : okm.subarray(32), rk = lo ? okm.subarray(32) : okm.subarray(0, 32);
      const code = String(T.readUInt32BE(0) % 1000000).padStart(6, '0');
      done = true; clearTimeout(t);
      sock.removeAllListeners('close');
      const ch = channel(sock, sk, rk, peer, code, !!known);
      handler = (fr) => ch._recv(fr);
      resolve(ch);
    };
  });
}

function channel(sock, sk, rk, peer, code, paired) {
  let sc = 0n, rc = 0n;
  const L = [];
  const nonce = (c) => { const n = Buffer.alloc(12); n.writeBigUInt64BE(c, 4); return n; };
  const enc = (type, data) => {
    const c = crypto.createCipheriv('aes-256-gcm', sk, nonce(sc++));
    return frame(Buffer.concat([c.update(Buffer.concat([Buffer.from([type]), data])), c.final(), c.getAuthTag()]));
  };
  const ch = {
    peer, code, paired, sock,
    send: (o) => sock.write(enc(0, Buffer.from(JSON.stringify(o)))),
    bin: (b) => sock.write(enc(1, b)),
    on: (f) => L.push(f),
    // Sıradaki iletiyi bekler (zaman aşımında null)
    next: (ms) => new Promise((res) => {
      const t = setTimeout(() => { off(); res(null); }, ms);
      const f = (m) => { off(); res(m); };
      const c = () => { off(); res(null); };
      const off = () => { clearTimeout(t); const i = L.indexOf(f); if (i >= 0) L.splice(i, 1); sock.removeListener('close', c); };
      L.push(f); sock.once('close', c);
    }),
    close: () => sock.end(),
    _recv(f) {
      if (f.length < 17) return sock.destroy();
      let m;
      try {
        const d = crypto.createDecipheriv('aes-256-gcm', rk, nonce(rc++));
        d.setAuthTag(f.subarray(f.length - 16));
        const p = Buffer.concat([d.update(f.subarray(0, f.length - 16)), d.final()]);
        m = p[0] === 0 ? JSON.parse(p.subarray(1)) : { bin: p.subarray(1) };
      } catch { sock.destroy(); return; }
      for (const l of [...L]) l(m);
    },
  };
  return ch;
}

// ---------------- Eşleşme ----------------
let cidN = 0;
// İki taraf da aynı akışı yürütür: kullanıcı onayı + karşı tarafın onayı
function pairFlow(ch, outgoing) {
  return new Promise((resolve) => {
    const cid = 'p' + (++cidN);
    let local = null, remote = null, end = false;
    const finish = (ok, why) => {
      if (end) return; end = true; clearTimeout(t); pairs.delete(cid);
      if (ok) {
        peers[ch.peer.id] = { name: ch.peer.name, pub: ch.peer.ipub, at: Date.now() }; savePeers();
        onEvent({ type: 'pairDone', cid, id: ch.peer.id, name: ch.peer.name }); emitNearby();
      } else onEvent({ type: 'pairFail', cid, id: ch.peer.id, name: ch.peer.name, why: why || 'no' });
      setTimeout(() => ch.close(), 300);
      resolve(ok);
    };
    const check = () => {
      if (local === false) return finish(false, 'no');
      if (remote === false) return finish(false, 'remote');
      if (local && remote) finish(true);
    };
    const t = setTimeout(() => finish(false, 'timeout'), 90000);
    ch.on((m) => { if (m.t === 'pair-ok') { remote = true; check(); } else if (m.t === 'pair-no') { remote = false; check(); } });
    ch.sock.once('close', () => { if (!end) finish(false, local === null ? 'closed' : 'remote'); });
    pairs.set(cid, { answer: (ok) => { if (local !== null) return; local = !!ok; ch.send({ t: ok ? 'pair-ok' : 'pair-no' }); check(); } });
    onEvent({ type: 'pair', cid, id: ch.peer.id, name: ch.peer.name, code: ch.code, out: !!outgoing });
  });
}

// ---------------- Gelen bağlantılar ----------------
async function recvDir() {
  const d = await getDirs().catch(() => null);
  const dir = path.join((d && d.download) || path.join(os.homedir(), 'İndirilenler'), 'Hone');
  await fs.promises.mkdir(dir, { recursive: true });
  return dir;
}
async function uniquePath(dir, name) {
  const safe = path.basename(String(name || 'dosya')).replace(/[\x00-\x1f/\\]/g, '_').slice(0, 180) || 'dosya';
  const ext = path.extname(safe), base = safe.slice(0, safe.length - ext.length);
  for (let i = 0; i < 1000; i++) {
    const p = path.join(dir, i ? `${base} (${i})${ext}` : safe);
    try { await fs.promises.access(p); } catch { return p; }
  }
  return path.join(dir, `${base}-${Date.now()}${ext}`);
}
async function serve(ch) {
  const first = await ch.next(30000);
  if (!first) return ch.close();
  if (!ch.paired) {
    if (first.t !== 'pair' || first.check || pairs.size >= 3) { ch.send({ t: 'err', e: 'unpaired' }); return ch.close(); }
    return pairFlow(ch, false);
  }
  const from = { id: ch.peer.id, name: ch.peer.name };
  if (first.t === 'pair') { ch.send({ t: 'pair-ok' }); ch.send({ t: 'already' }); return ch.close(); }
  if (first.t === 'text' || first.t === 'link' || first.t === 'clip') {
    const text = String(first.text || '').slice(0, 100000);
    if (first.t === 'link' && !/^https?:\/\//i.test(text)) { ch.send({ t: 'err', e: 'bad' }); return ch.close(); }
    if (first.t === 'clip') { try { require('electron').clipboard.writeText(text); } catch { /* */ } }
    ch.send({ t: 'ok' }); ch.close();
    onEvent({ type: 'recv', kind: first.t, from, text });
    return;
  }
  if (first.t === 'file') {
    const size = Number(first.size);
    if (!Number.isSafeInteger(size) || size < 0) { ch.send({ t: 'err', e: 'bad' }); return ch.close(); }
    let dir, file;
    try { dir = await recvDir(); file = await uniquePath(dir, first.name); } catch { ch.send({ t: 'err', e: 'disk' }); return ch.close(); }
    const part = file + '.hone-part';
    const out = fs.createWriteStream(part, { mode: 0o644 });
    const xid = 'r' + (++cidN);
    let got = 0, lastEmit = 0, ended = false;
    const fail = (why) => {
      if (ended) return; ended = true; xfers.delete(xid); out.destroy();
      fs.promises.unlink(part).catch(() => {});
      onEvent({ type: 'xfer', xid, dir: 'in', from, name: path.basename(file), state: 'error', why });
      ch.sock.destroy();
    };
    xfers.set(xid, { cancel: () => fail('cancel') });
    ch.sock.on('close', () => { if (!ended) fail('closed'); });
    onEvent({ type: 'xfer', xid, dir: 'in', from, name: path.basename(file), size, got: 0, state: 'run' });
    ch.on((m) => {
      if (ended) return;
      if (m.bin) {
        got += m.bin.length;
        if (got > size) return fail('size');
        if (!out.write(m.bin)) { ch.sock.pause(); out.once('drain', () => ch.sock.resume()); }
        if (Date.now() - lastEmit > 250) { lastEmit = Date.now(); onEvent({ type: 'xfer', xid, dir: 'in', from, name: path.basename(file), size, got, state: 'run' }); }
      } else if (m.t === 'end') {
        if (got !== size) return fail('size');
        out.end(async () => {
          try { await fs.promises.rename(part, file); } catch { return fail('disk'); }
          ended = true; xfers.delete(xid);
          ch.send({ t: 'ok' }); ch.close();
          onEvent({ type: 'xfer', xid, dir: 'in', from, name: path.basename(file), size, got, state: 'done', path: file });
          onEvent({ type: 'recv', kind: 'file', from, path: file, name: path.basename(file), size });
        });
      }
    });
    ch.send({ t: 'go' });
    return;
  }
  ch.send({ t: 'err', e: 'bad' }); ch.close();
}
function startSrv() {
  srv = net.createServer((sock) => {
    sock.on('error', () => {});
    sock.setNoDelay(true);
    handshake(sock).then(serve).catch(() => sock.destroy());
  });
  srv.on('error', () => {});
  srv.listen(TCP, '0.0.0.0');
}

// ---------------- Giden bağlantılar ----------------
function connectTo(id) {
  const n = nearby.get(id);
  if (!n) return Promise.reject(new Error('offline'));
  return new Promise((resolve, reject) => {
    const sock = net.connect({ host: n.addr, port: n.port });
    sock.setNoDelay(true);
    const t = setTimeout(() => { sock.destroy(); reject(new Error('offline')); }, 6000);
    sock.once('error', () => { clearTimeout(t); reject(new Error('offline')); });
    sock.once('connect', () => { clearTimeout(t); sock.on('error', () => {}); handshake(sock).then(resolve, reject); });
  });
}
async function pair(id) {
  const ch = await connectTo(id).catch((e) => ({ error: e.message === 'key' ? 'key' : 'offline' }));
  if (ch.error) return ch;
  if (ch.paired) {
    // Karşı taraf da tanıyor mu? Tanımıyorsa yeniden eşleşme gerekir
    ch.send({ t: 'pair', check: 1 });
    const m = await ch.next(5000);
    if (m && m.t === 'pair-ok') { ch.close(); return { ok: true, already: true }; }
    ch.close();
    delete peers[id]; savePeers();
    return pair(id);
  }
  ch.send({ t: 'pair' });
  const ok = await pairFlow(ch, true);
  return { ok };
}
async function sendMsg(id, t, text) {
  if (!peers[id]) return { error: 'unpaired' };
  const ch = await connectTo(id).catch((e) => ({ error: e.message === 'key' ? 'key' : 'offline' }));
  if (ch.error) return ch;
  if (!ch.paired) { ch.close(); return { error: 'unpaired' }; }
  ch.send({ t, text: String(text || '').slice(0, 100000) });
  const m = await ch.next(8000);
  ch.close();
  if (m && m.t === 'ok') return { ok: true };
  return { error: m && m.e === 'unpaired' ? 'remoteUnpaired' : 'failed' };
}
async function sendFile(id, file) {
  if (!peers[id]) return { error: 'unpaired' };
  let stat;
  try { stat = await fs.promises.stat(file); } catch { return { error: 'nofile' }; }
  if (!stat.isFile()) return { error: 'nofile' };
  const ch = await connectTo(id).catch((e) => ({ error: e.message === 'key' ? 'key' : 'offline' }));
  if (ch.error) return ch;
  if (!ch.paired) { ch.close(); return { error: 'unpaired' }; }
  const name = path.basename(file), size = stat.size, xid = 's' + (++cidN), to = { id, name: ch.peer.name };
  ch.send({ t: 'file', name, size });
  const go = await ch.next(15000);
  if (!go || go.t !== 'go') { ch.close(); return { error: go && go.e === 'unpaired' ? 'remoteUnpaired' : 'failed' }; }
  return new Promise((resolve) => {
    let sent = 0, lastEmit = 0, ended = false;
    const rs = fs.createReadStream(file, { highWaterMark: CHUNK });
    const finish = (res, state) => {
      if (ended) return; ended = true; xfers.delete(xid); rs.destroy();
      onEvent({ type: 'xfer', xid, dir: 'out', to, name, size, got: sent, state });
      resolve(res);
    };
    xfers.set(xid, { cancel: () => { ch.sock.destroy(); finish({ error: 'cancel' }, 'error'); } });
    onEvent({ type: 'xfer', xid, dir: 'out', to, name, size, got: 0, state: 'run' });
    ch.sock.on('close', () => finish({ error: 'failed' }, 'error'));
    ch.sock.on('drain', () => rs.resume());
    rs.on('error', () => { ch.sock.destroy(); finish({ error: 'nofile' }, 'error'); });
    rs.on('data', (b) => {
      sent += b.length;
      if (!ch.bin(b)) rs.pause();
      if (Date.now() - lastEmit > 250) { lastEmit = Date.now(); onEvent({ type: 'xfer', xid, dir: 'out', to, name, size, got: sent, state: 'run' }); }
    });
    rs.on('end', async () => {
      ch.send({ t: 'end' });
      const m = await ch.next(60000);
      ch.close();
      if (m && m.t === 'ok') finish({ ok: true }, 'done'); else finish({ error: 'failed' }, 'error');
    });
  });
}

// ---------------- Aç / kapat ----------------
function start() {
  if (udp || srv) return;
  try { startUdp(); } catch { udp = null; }
  try { startSrv(); } catch { srv = null; }
}
function stop() {
  clearInterval(beaconT); beaconT = null;
  try { udp && udp.close(); } catch { /* */ }
  try { srv && srv.close(); } catch { /* */ }
  udp = null; srv = null; nearby.clear(); emitNearby();
}
function init(opts) {
  onEvent = (opts && opts.onEvent) || onEvent;
  getDirs = (opts && opts.dirs) || getDirs;
  try { load(); } catch { return; }
  if (conf.enabled) start();
}
function status() {
  return {
    enabled: !!conf.enabled, visible: !!conf.visible, me: { id: me.id, name: me.name },
    nearby: nearbyList(),
    peers: Object.entries(peers).map(([id, p]) => ({ id, name: p.name, at: p.at, online: nearby.has(id) })),
  };
}

async function call(op, a) {
  if (!me) { try { load(); } catch { return { error: 'init' }; } }
  a = a && typeof a === 'object' ? a : {};
  const id = String(a.id || '');
  switch (op) {
    case 'status': return status();
    case 'refresh': beacon(null, true); return status();
    case 'setName': {
      const n = String(a.name || '').replace(/[\x00-\x1f]/g, '').trim().slice(0, 40);
      if (!n) return { error: 'bad' };
      me.name = n; saveMe(); beacon(null, false); return status();
    }
    case 'setEnabled': conf.enabled = !!a.on; writeJSON('settings.json', conf); if (conf.enabled) start(); else stop(); return status();
    case 'setVisible': conf.visible = !!a.on; writeJSON('settings.json', conf); if (conf.visible) beacon(null, true); return status();
    case 'pair': if (!ID_RE.test(id)) return { error: 'bad' }; return pair(id);
    case 'answer': { const p = pairs.get(String(a.cid)); if (p) p.answer(!!a.ok); return { ok: !!p }; }
    case 'unpair': delete peers[id]; savePeers(); emitNearby(); return status();
    case 'text': case 'link': case 'clip':
      if (!ID_RE.test(id)) return { error: 'bad' };
      if (op === 'link' && !/^https?:\/\//i.test(String(a.text || ''))) return { error: 'bad' };
      return sendMsg(id, op, a.text);
    case 'file': if (!ID_RE.test(id)) return { error: 'bad' }; return sendFile(id, String(a.path || ''));
    case 'cancel': { const x = xfers.get(String(a.xid)); if (x) x.cancel(); return { ok: !!x }; }
    default: return { error: 'bad' };
  }
}

module.exports = { init, call, stop };
