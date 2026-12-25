'use strict';
// Bluetooth: BlueZ ile doğrudan D-Bus üzerinden konuşur (sistem veri yolu, ek paket gerekmez).
// Ayarlar'daki Bluetooth sayfası açıkken "oturum" açılır: bilgisayar görünür olur, çevre sürekli aranır ve eşleşme
// isteklerini karşılayan aracı (Agent1) kayıtlı kalır; böylece telefon da bilgisayara bağlanabilir. Sayfa kapanınca
// görünürlük, arama ve aracı kalkar: kimse kullanıcı görmeden eşleşemez. Eşleşmiş aygıtlar sonradan kendileri bağlanabilir.
const net = require('net');

const SOCK = () => { const m = /unix:path=([^,;]+)/.exec(process.env.DBUS_SYSTEM_BUS_ADDRESS || ''); return m ? m[1] : '/run/dbus/system_bus_socket'; };
const AGENT = '/org/hama/bluetooth', OM = 'org.freedesktop.DBus.ObjectManager', PROPS = 'org.freedesktop.DBus.Properties', DEV = 'org.bluez.Device1', ADP = 'org.bluez.Adapter1';

// ---------------- D-Bus kodlama ----------------
const ALIGN = { y: 1, g: 1, v: 1, n: 2, q: 2, b: 4, i: 4, u: 4, s: 4, o: 4, a: 4, x: 8, t: 8, d: 8, '(': 8, '{': 8 };
function one(sig, i) { // imzadaki tek türün bittiği yer
  if (sig[i] === 'a') return one(sig, i + 1);
  if (sig[i] === '(' || sig[i] === '{') { const c = sig[i] === '(' ? ')' : '}'; i++; while (sig[i] !== c) i = one(sig, i); return i + 1; }
  return i + 1;
}
const split = (sig) => { const r = []; for (let i = 0; i < sig.length;) { const j = one(sig, i); r.push(sig.slice(i, j)); i = j; } return r; };
class W {
  constructor() { this.b = []; this.n = 0; }
  raw(x) { this.b.push(x); this.n += x.length; }
  pad(a) { const k = (a - (this.n % a)) % a; if (k) this.raw(Buffer.alloc(k)); }
  put(sig, v) {
    const t = sig[0]; this.pad(ALIGN[t]); let q;
    if (t === 'y') this.raw(Buffer.from([v]));
    else if (t === 'q' || t === 'n') { q = Buffer.alloc(2); q.writeUInt16LE(v & 0xffff); this.raw(q); }
    else if (t === 'u' || t === 'i' || t === 'b') { q = Buffer.alloc(4); q.writeUInt32LE((t === 'b' ? (v ? 1 : 0) : v) >>> 0); this.raw(q); }
    else if (t === 's' || t === 'o') { const s = Buffer.from(String(v)); q = Buffer.alloc(4); q.writeUInt32LE(s.length); this.raw(Buffer.concat([q, s, Buffer.from([0])])); }
    else if (t === 'g') this.raw(Buffer.concat([Buffer.from([v.length]), Buffer.from(v), Buffer.from([0])]));
    else if (t === 'v') { this.put('g', v[0]); this.put(v[0], v[1]); }
    else if (t === '(' || t === '{') split(sig.slice(1, -1)).forEach((s, i) => this.put(s, v[i]));
    else if (t === 'a') {
      const el = sig.slice(1), len = Buffer.alloc(4); this.raw(len); this.pad(ALIGN[el[0]]); const at = this.n;
      for (const x of (el[0] === '{' && !Array.isArray(v) ? Object.entries(v) : v)) this.put(el, x);
      len.writeUInt32LE(this.n - at);
    } else throw new Error('tür ' + t);
  }
  end() { return Buffer.concat(this.b); }
}
class R {
  constructor(b, p = 0) { this.b = b; this.p = p; }
  pad(a) { this.p += (a - (this.p % a)) % a; }
  get(sig) {
    const t = sig[0], b = this.b; this.pad(ALIGN[t]); let v;
    switch (t) {
      case 'y': return b[this.p++];
      case 'n': v = b.readInt16LE(this.p); this.p += 2; return v;
      case 'q': v = b.readUInt16LE(this.p); this.p += 2; return v;
      case 'i': v = b.readInt32LE(this.p); this.p += 4; return v;
      case 'u': v = b.readUInt32LE(this.p); this.p += 4; return v;
      case 'b': v = b.readUInt32LE(this.p); this.p += 4; return !!v;
      case 'x': case 't': v = Number(t === 'x' ? b.readBigInt64LE(this.p) : b.readBigUInt64LE(this.p)); this.p += 8; return v;
      case 'd': v = b.readDoubleLE(this.p); this.p += 8; return v;
      case 's': case 'o': { const n = b.readUInt32LE(this.p); v = b.toString('utf8', this.p + 4, this.p + 4 + n); this.p += 5 + n; return v; }
      case 'g': { const n = b[this.p]; v = b.toString('latin1', this.p + 1, this.p + 1 + n); this.p += 2 + n; return v; }
      case 'v': return this.get(this.get('g'));
      case '(': case '{': return split(sig.slice(1, -1)).map((s) => this.get(s));
      case 'a': {
        const n = b.readUInt32LE(this.p); this.p += 4; const el = sig.slice(1); this.pad(ALIGN[el[0]]); const end = this.p + n, r = [];
        while (this.p < end) r.push(this.get(el));
        return el[0] === '{' ? Object.fromEntries(r) : r;
      }
      default: throw new Error('tür ' + t);
    }
  }
}

// ---------------- Bağlantı ----------------
let sock = null, ready = null, serial = 0, buf = Buffer.alloc(0);
const waits = new Map(); // seri no -> { ok, no, t }
let onSignal = () => {}, onCall = () => null, onGone = () => {};
function send(type, f, sig, args, flags = 0) {
  const id = ++serial, body = new W(); split(sig || '').forEach((s, i) => body.put(s, args[i])); const B = body.end(), h = new W();
  h.put('y', 108); h.put('y', type); h.put('y', flags); h.put('y', 1); h.put('u', B.length); h.put('u', id);
  const F = []; if (f.path) F.push([1, ['o', f.path]]); if (f.iface) F.push([2, ['s', f.iface]]); if (f.member) F.push([3, ['s', f.member]]); if (f.error) F.push([4, ['s', f.error]]); if (f.reply) F.push([5, ['u', f.reply]]); if (f.dest) F.push([6, ['s', f.dest]]); if (sig) F.push([8, ['g', sig]]);
  h.put('a(yv)', F); h.pad(8); sock.write(Buffer.concat([h.end(), B])); return id;
}
function call(dest, path, iface, member, sig = '', args = [], ms = 15000) {
  return new Promise((ok, no) => { if (!sock) return no(new Error('kapalı')); const id = send(1, { path, iface, member, dest }, sig, args); waits.set(id, { ok, no, t: setTimeout(() => { waits.delete(id); no(new Error('zaman aşımı')); }, ms) }); });
}
function feed(d) {
  buf = Buffer.concat([buf, d]);
  while (buf.length >= 16) {
    const bl = buf.readUInt32LE(4), fl = buf.readUInt32LE(12), hl = (16 + fl + 7) & ~7, n = hl + bl; if (buf.length < n) return;
    const m = Buffer.from(buf.subarray(0, n)); buf = buf.subarray(n);
    try { message(m, hl); } catch (e) { console.error('bluez:', e.message); }
  }
}
function message(m, hl) {
  const type = m[1], id = m.readUInt32LE(8), H = {}; for (const [k, v] of new R(m, 12).get('a(yv)')) H[k] = v;
  const r = new R(m.subarray(hl)), args = H[8] ? split(H[8]).map((s) => r.get(s)) : [];
  if (type === 2 || type === 3) { const w = waits.get(H[5]); if (!w) return; waits.delete(H[5]); clearTimeout(w.t); if (type === 2) w.ok(args[0]); else w.no(Object.assign(new Error(String(args[0] || H[4])), { code: H[4] })); }
  else if (type === 4) onSignal(H[1], H[2], H[3], args);
  else if (type === 1) {
    Promise.resolve().then(() => (H[1] === AGENT && H[2] === 'org.bluez.Agent1' ? onCall(H[3], args) : Promise.reject(new Error('yok'))))
      .then((o) => sock && send(2, { reply: id, dest: H[7] }, o ? o[0] : '', o ? [o[1]] : [], 1), (e) => sock && send(3, { reply: id, dest: H[7], error: e && e.cancel ? 'org.bluez.Error.Canceled' : 'org.bluez.Error.Rejected' }, 's', [String((e && e.message) || '')], 1));
  }
}
function open() {
  if (ready) return ready;
  ready = new Promise((ok, no) => {
    const s = net.connect(SOCK()); let auth = true, line = '';
    const die = (e) => { if (sock === s || !sock) { sock = null; ready = null; buf = Buffer.alloc(0); for (const w of waits.values()) { clearTimeout(w.t); w.no(new Error('bağlantı koptu')); } waits.clear(); onGone(); } no(e instanceof Error ? e : new Error('kapandı')); };
    s.on('error', die); s.on('close', die);
    s.on('connect', () => s.write('\0AUTH EXTERNAL ' + Buffer.from(String(process.getuid())).toString('hex') + '\r\n'));
    s.on('data', (d) => {
      if (!auth) return feed(d);
      line += d.toString('latin1'); if (!line.includes('\r\n')) return undefined;
      if (!line.startsWith('OK')) return s.destroy(new Error('kimlik'));
      auth = false; s.write('BEGIN\r\n'); sock = s;
      call('org.freedesktop.DBus', '/org/freedesktop/DBus', 'org.freedesktop.DBus', 'Hello').then(ok, die); return undefined;
    });
  });
  return ready;
}

// ---------------- BlueZ ----------------
const objs = new Map(); // yol -> { arayüz: özellikler }
let emit = () => {}, live = false, evT = 0, ask = null, renewT = 0, watching = false;
const bz = (path, iface, member, sig, args, ms) => call('org.bluez', path, iface, member, sig, args, ms);
const adapter = () => { for (const [p, o] of objs) if (o[ADP]) return { path: p, ...o[ADP] }; return null; };
const setProp = (path, iface, k, t, v) => bz(path, PROPS, 'Set', 'ssv', [iface, k, [t, v]]);
const macish = (n) => /^([0-9A-F]{2}[-:]){5}[0-9A-F]{2}$/i.test(n || '');
function list() {
  const A = adapter(), r = []; if (!A) return r;
  for (const [p, o] of objs) {
    const d = o[DEV]; if (!d || d.Adapter !== A.path) continue; const known = d.Paired || d.Connected, name = d.Name || d.Alias || '';
    // Adı olmayan düşük enerjili yayınlar (etiketler, sensörler) listeyi doldurmasın
    if (!known && (macish(name) || !name || (d.RSSI === undefined && !live))) continue;
    r.push({ mac: d.Address, name: macish(name) ? d.Address : name, paired: !!d.Paired, connected: !!d.Connected, icon: d.Icon || '' , rssi: d.RSSI === undefined ? -200 : d.RSSI });
    objs.get(p).seen = 1;
  }
  return r.sort((a, b) => (b.connected - a.connected) || (b.paired - a.paired) || (/^phone/.test(b.icon) - /^phone/.test(a.icon)) || a.name.localeCompare(b.name));
}
const state = () => { const A = adapter(); return { list: list(), live, me: A ? A.Alias || A.Name || '' : '', visible: !!(A && A.Discoverable), none: !A }; };
// Aygıt aramak Bluetooth'un tek antenini meşgul eder: kulaklıkta ya da telefondan gelen seste kesinti duyulur.
// Sesli bir aygıt bağlıysa sayfa açılınca kısa süre aranır, bağlanınca arama hemen biter; aygıt ayrılınca sürer.
const SCAN = 12000; let scanT = 0, scanning = false;
const talks = () => { const A = adapter(); return !!A && [...objs.values()].some((o) => o[DEV] && o[DEV].Connected && o[DEV].Adapter === A.path && /^(audio|phone|computer)/.test(o[DEV].Icon || '')); };
async function scan(on) {
  const A = adapter(); clearTimeout(scanT); scanT = 0; if (!A) { scanning = false; return; }
  if (on && live && talks()) { scanT = setTimeout(() => scan(false).catch(() => {}), SCAN); scanT.unref(); }
  if (on === scanning) return; scanning = on;
  if (on) { await quiet(bz(A.path, ADP, 'SetDiscoveryFilter', 'a{sv}', [{ Transport: ['s', 'auto'] }])); await quiet(bz(A.path, ADP, 'StartDiscovery')); }
  else await quiet(bz(A.path, ADP, 'StopDiscovery'));
}
function changed() { if (evT) return; evT = setTimeout(() => { evT = 0; emit({ type: 'list', ...state() }); }, 400); }
const nameOf = (p) => { const d = (objs.get(p) || {})[DEV] || {}; return d.Alias || d.Name || d.Address || ''; };
async function trust(p) { try { await setProp(p, DEV, 'Trusted', 'b', true); } catch { /* aygıt gitmiş olabilir */ } }

onSignal = (path, iface, member, a) => {
  if (iface === OM && member === 'InterfacesAdded') objs.set(a[0], { ...(objs.get(a[0]) || {}), ...a[1] });
  else if (iface === OM && member === 'InterfacesRemoved') { const o = objs.get(a[0]); if (o) { for (const i of a[1]) delete o[i]; if (!o[DEV] && !o[ADP]) objs.delete(a[0]); } }
  else if (iface === PROPS && member === 'PropertiesChanged') {
    const o = objs.get(path); if (!o || !o[a[0]]) return; Object.assign(o[a[0]], a[1]); for (const k of a[2] || []) delete o[a[0]][k];
    // Telefon eşleşmeyi kendisi başlattıysa da güvenilir olsun: sonra sormadan bağlanabilsin
    if (live && a[0] === DEV && a[1].Paired === true) trust(path);
    if (live && a[0] === DEV && a[1].Connected !== undefined) { const t = talks(); if (t && a[1].Connected) scan(false).catch(() => {}); else if (!t) scan(true).catch(() => {}); }
  } else if (iface === 'org.freedesktop.DBus' && member === 'NameOwnerChanged' && a[0] === 'org.bluez') { objs.clear(); if (a[2]) load().then(() => { if (live) begin(); }).catch(() => {}); }
  else return;
  changed();
};
onGone = () => { objs.clear(); watching = false; scanning = false; clearTimeout(scanT); if (ask) ask.end(false); };

// Eşleşme aracısı: soruları ekrana taşır
function question(q) {
  if (ask) ask.end(false);
  return new Promise((ok, no) => { const id = Date.now(); const t = setTimeout(() => ask && ask.id === id && ask.end(false), 50000);
    ask = { id, end(v) { ask = null; clearTimeout(t); emit({ type: 'askEnd', id }); if (v) ok(null); else no(new Error('reddedildi')); } }; emit({ type: 'ask', id, ...q }); });
}
const six = (n) => String(n).padStart(6, '0');
let mine = ''; // eşleşmeyi buradan başlattığımız aygıt: kodsuz eşleşmede yeniden sorulmaz
onCall = (m, a) => {
  if (!live) throw new Error('kapalı');
  if (m === 'RequestConfirmation') return question({ name: nameOf(a[0]), code: six(a[1]) });
  if (m === 'RequestAuthorization') return a[0] === mine ? null : question({ name: nameOf(a[0]), code: '' });
  if (m === 'AuthorizeService') { const d = (objs.get(a[0]) || {})[DEV]; if (d && d.Paired) return null; throw new Error('eşleşmemiş'); }
  if (m === 'DisplayPasskey' || m === 'DisplayPinCode') { emit({ type: 'show', name: nameOf(a[0]), code: m === 'DisplayPasskey' ? six(a[1]) : a[1] }); return null; }
  if (m === 'RequestPinCode') return ['s', '0000'];
  if (m === 'RequestPasskey') return ['u', 0];
  if (m === 'Cancel') { if (ask) ask.end(false); emit({ type: 'showEnd' }); return null; }
  return null; // Release
};

async function load() {
  await open();
  if (!watching) {
    watching = true; const B = ['org.freedesktop.DBus', '/org/freedesktop/DBus', 'org.freedesktop.DBus', 'AddMatch', 's'];
    for (const r of ["type='signal',sender='org.bluez'", "type='signal',sender='org.freedesktop.DBus',member='NameOwnerChanged',arg0='org.bluez'"]) await call(...B, [r]);
  }
  const o = await bz('/', OM, 'GetManagedObjects'); objs.clear(); for (const p in o) if (o[p][DEV] || o[p][ADP]) objs.set(p, o[p]);
}
const quiet = (p) => p.catch((e) => { if (!/AlreadyExists|InProgress|DoesNotExist|NotReady/.test(e.code || '')) console.error('bluez:', e.message); });
async function begin() {
  const A = adapter(); if (!A) return;
  if (!A.Powered) await quiet(setProp(A.path, ADP, 'Powered', 'b', true));
  await quiet(bz('/org/bluez', 'org.bluez.AgentManager1', 'RegisterAgent', 'os', [AGENT, 'KeyboardDisplay'])); await quiet(bz('/org/bluez', 'org.bluez.AgentManager1', 'RequestDefaultAgent', 'o', [AGENT]));
  await quiet(setProp(A.path, ADP, 'Pairable', 'b', true));
  // Süre sınırı: uygulama çökse bile bilgisayar en çok 3 dakika görünür kalır; sayfa açıkken yenilenir
  await quiet(setProp(A.path, ADP, 'DiscoverableTimeout', 'u', 180)); await quiet(setProp(A.path, ADP, 'Discoverable', 'b', true));
  scanning = false; await scan(true);
  if (!live) return end();
}
async function end() {
  const A = adapter(); if (!A || !sock) return; if (ask) ask.end(false);
  await scan(false); await quiet(setProp(A.path, ADP, 'Discoverable', 'b', false)); await quiet(bz('/org/bluez', 'org.bluez.AgentManager1', 'UnregisterAgent', 'o', [AGENT]));
}
let turn = Promise.resolve();
const session = (on) => (turn = turn.then(() => sessionDo(on), () => sessionDo(on)));
async function sessionDo(on) {
  if (on === live) return state(); live = on; clearInterval(renewT);
  try { await load(); } catch { live = false; return { ...state(), none: true }; }
  if (on) { await begin(); renewT = setInterval(() => { const A = adapter(); if (A && live) quiet(setProp(A.path, ADP, 'Discoverable', 'b', true)); }, 150000); renewT.unref(); } else await end();
  return state();
}
async function devices() { if (!sock || !watching) await load(); return list(); }
async function action(op, mac) {
  if (!/^([0-9A-F]{2}:){5}[0-9A-F]{2}$/i.test(String(mac))) return { ok: false }; if (!sock) await load();
  const f = [...objs].find(([, o]) => o[DEV] && o[DEV].Address.toUpperCase() === mac.toUpperCase()); if (!f) return { ok: false, why: 'yok' }; const [p, o] = f, A = adapter();
  try {
    if (op === 'disconnect') await bz(p, DEV, 'Disconnect', '', [], 15000);
    else if (op === 'remove') await bz(A.path, ADP, 'RemoveDevice', 'o', [p]);
    else if (op === 'connect') {
      mine = p; let paired = o[DEV].Paired;
      if (!paired) { try { await bz(p, DEV, 'Pair', '', [], 70000); } catch (e) { if (!/AlreadyExists/.test(e.code || '')) return { ok: false, why: /Rejected|Canceled/.test(e.code || '') ? 'red' : 'pair' }; } paired = true; }
      await trust(p);
      // Telefon eşleşince iş tamamdır: bağlanmayı telefon kendisi başlatır, buradan bağlanamaması hata sayılmaz
      try { await bz(p, DEV, 'Connect', '', [], 30000); } catch (e) { if (!/AlreadyConnected/.test(e.code || '')) return { ok: /^phone|^computer/.test(o[DEV].Icon || ''), paired: true, why: 'connect' }; }
    } else return { ok: false };
    return { ok: true };
  } catch { return { ok: false }; } finally { mine = ''; changed(); }
}
module.exports = { init: (f) => { emit = f; }, session, devices, action, answer: (id, ok) => { if (ask && ask.id === id) ask.end(!!ok); return true; }, state };
