'use strict';
// Ses çıkışı yöneticisi (PipeWire, pactl ile)
// - Kulaklık takılınca / Bluetooth ya da USB ses aygıtı bağlanınca ses kendiliğinden ona geçer.
//   (WirePlumber, bir kere varsayılan seçilince yeni aygıtlara geçmiyor.)
// - Varsayılan çıkış "yok"a (Dummy Output) düşerse gerçek bir çıkışa geri alınır.
// - Bluetooth hoparlör/kulaklık düşük kaliteli telefon modunda (HFP) bağlanırsa müzik moduna (A2DP) alınır.
const { execFile, spawn } = require('child_process');

const pactl = (args, timeout = 5000) => new Promise((resolve) => {
  execFile('pactl', args, { timeout, env: { ...process.env, LC_ALL: 'C' } }, (err, out) => resolve(err ? null : String(out)));
});
const list = async (what) => { const o = await pactl(['-f', 'json', 'list', what]); try { const j = JSON.parse(o); return Array.isArray(j) ? j : []; } catch { return null; } };

const isReal = (s) => s && s.name && s.name !== 'auto_null' && !/^(easyeffects|combined)/i.test(s.name) && (s.properties || {})['media.class'] !== 'Audio/Sink/Virtual';
const isHdmi = (s, p) => /hdmi|displayport|iec958/i.test(`${s.name} ${p ? p.name : (s.active_port || '')}`);
const isBt = (s) => /^bluez_/.test(s.name) || (s.properties || {})['device.api'] === 'bluez5';
const isUsb = (s) => (s.properties || {})['device.bus'] === 'usb';
const isPhones = (p) => p && (/headphone|headset/i.test(`${p.type || ''} ${p.name}`));
const avail = (p) => p.availability !== 'not available';

function kind(s, p) {
  if (isBt(s)) return 'bt';
  if (isHdmi(s, p)) return 'hdmi';
  if (isPhones(p)) return 'phones';
  if (isUsb(s)) return 'usb';
  return 'speaker';
}
// Kendiliğinden geçerken tercih sırası: Bluetooth > USB > kulaklık > hoparlör > HDMI
const RANK = { bt: 5, usb: 4, phones: 3, speaker: 2, hdmi: 1 };

let notify = () => {};
let known = null; // sink adı -> { port adı -> takılı mı }
let userPick = null; // kullanıcının en son seçtiği çıkış (sink adı)
let lastSig = '', lastDef = '';
let busy = false, again = false, timer = null, sub = null, subTries = 0;

async function moveStreams(sink) {
  const o = await pactl(['list', 'short', 'sink-inputs']);
  if (!o) return;
  for (const l of o.split('\n')) { const id = l.split('\t')[0]; if (/^\d+$/.test(id)) await pactl(['move-sink-input', id, sink]); }
}
async function useSink(sink, port) {
  if (port) await pactl(['set-sink-port', sink, port]);
  await pactl(['set-default-sink', sink]);
  await moveStreams(sink);
}

async function outputs() {
  const sinks = await list('sinks');
  if (!sinks) return null;
  const def = (await pactl(['get-default-sink']) || '').trim();
  const out = [];
  for (const s of sinks.filter(isReal)) {
    const ports = (s.ports || []).filter(avail);
    const desc = s.description || s.name;
    if (ports.length > 1) {
      for (const p of ports) out.push({ sink: s.name, port: p.name, name: p.description || p.name, dev: desc, kind: kind(s, p), on: s.name === def && s.active_port === p.name });
    } else {
      const p = ports[0] || null;
      // Kartın birden çok girişi var ama şu an biri takılı (ör. kulaklık çıkarıldı): girişin adını göster
      const one = p && (s.ports || []).length > 1;
      out.push({ sink: s.name, port: '', name: one ? (p.description || desc) : desc, dev: one ? desc : '', kind: kind(s, p), on: s.name === def });
    }
  }
  return { list: out, cur: def };
}

// Bluetooth: müzik modu (A2DP) varsa ona geç; kapalı kalmış kartları aç
async function fixCards() {
  const cards = await list('cards');
  if (!cards) return false;
  let changed = false;
  for (const c of cards) {
    const prof = Object.entries(c.profiles || {}).map(([name, p]) => ({ name, ...p })).filter((p) => p.available !== false && p.sinks > 0);
    if (!prof.length) continue;
    const bt = /^bluez_card/.test(c.name);
    const act = c.active_profile || 'off';
    const best = (bt ? prof.filter((p) => /a2dp/.test(p.name)) : []).concat(prof).sort((a, b) => (bt && /a2dp/.test(b.name)) - (bt && /a2dp/.test(a.name)) || b.priority - a.priority)[0];
    if (!best) continue;
    if (act === 'off' || (bt && !/a2dp/.test(act) && /a2dp/.test(best.name))) {
      if (await pactl(['set-card-profile', c.name, best.name]) !== null) changed = true;
    }
  }
  return changed;
}

async function check() {
  if (busy) { again = true; return; }
  busy = true;
  try {
    const sinks = await list('sinks');
    if (!sinks) return;
    const def = (await pactl(['get-default-sink']) || '').trim();
    const real = sinks.filter(isReal);
    const first = known === null;
    const prev = known || {};
    const now = {};
    for (const s of real) { now[s.name] = {}; for (const p of s.ports || []) now[s.name][p.name] = avail(p); }
    known = now;
    let target = null, reason = '';
    if (!first) {
      // Yeni bağlanan aygıt (HDMI hariç: ekran takınca ses kendiliğinden oraya gitmesin)
      const fresh = real.filter((s) => !prev[s.name] && !isHdmi(s)).sort((a, b) => RANK[kind(b)] - RANK[kind(a)]);
      if (fresh.length) { target = { sink: fresh[0].name, port: '' }; reason = 'new'; }
      // Kulaklık takıldı (aynı ses kartında bir giriş "takılı" oldu)
      if (!target) {
        for (const s of real) {
          const p = (s.ports || []).find((q) => isPhones(q) && avail(q) && prev[s.name] && prev[s.name][q.name] === false);
          if (p) { target = { sink: s.name, port: p.name }; reason = 'plug'; break; }
        }
      }
    }
    // Kulaklık çıkarıldı: etkin giriş artık takılı değilse en iyi takılı girişe geç
    if (!target) {
      const ds = real.find((s) => s.name === def);
      const ap = ds && (ds.ports || []).find((p) => p.name === ds.active_port);
      if (ap && !avail(ap)) {
        const alt = (ds.ports || []).filter(avail).sort((a, b) => b.priority - a.priority)[0];
        if (alt) { target = { sink: ds.name, port: alt.name }; reason = 'unplug'; }
      }
    }
    // Varsayılan çıkış yok ya da "Dummy Output": gerçek bir çıkışa dön
    if (!target && !real.some((s) => s.name === def)) {
      if (!real.length) { if (await fixCards()) again = true; return; }
      const pick = real.find((s) => s.name === userPick) || real.slice().sort((a, b) => RANK[kind(b)] - RANK[kind(a)])[0];
      target = { sink: pick.name, port: '' }; reason = 'none';
    }
    if (!first && real.some((s) => isBt(s) && !prev[s.name])) await fixCards();
    let told = false;
    if (target && (target.sink !== def || target.port)) {
      await useSink(target.sink, target.port);
      const o = await outputs();
      const cur = o && (o.list.find((x) => x.on) || o.list.find((x) => x.sink === target.sink));
      if (reason !== 'none' || !first) { notify({ reason, name: cur ? cur.name : target.sink, kind: cur ? cur.kind : 'speaker' }); told = true; }
    }
    // Liste ya da varsayılan değiştiyse (ör. Bluetooth koptu, ses hoparlöre döndü) kabuğa haber ver
    const o = told ? null : await outputs();
    if (o) {
      const sig = JSON.stringify(o.list);
      if (!first && sig !== lastSig) {
        const cur = o.list.find((x) => x.on);
        const gone = lastDef && lastDef !== o.cur && !real.some((s) => s.name === lastDef);
        notify(gone && cur ? { reason: 'fallback', name: cur.name, kind: cur.kind } : { reason: 'list' });
      }
      lastSig = sig; lastDef = o.cur;
    } else { lastSig = ''; lastDef = (await pactl(['get-default-sink']) || '').trim(); }
    // Bluetooth kart A2DP dışında kaldıysa düzelt (yeni sink gelir, bir sonraki turda ona geçilir)
    if (await fixCards()) again = true;
  } catch { /* sessiz geç */ } finally {
    busy = false;
    if (again) { again = false; schedule(300); }
  }
}
function schedule(ms = 500) { clearTimeout(timer); timer = setTimeout(check, ms); }

function watch() {
  if (sub) return;
  try { sub = spawn('pactl', ['subscribe'], { env: { ...process.env, LC_ALL: 'C' } }); } catch { sub = null; }
  if (!sub) return;
  let buf = '';
  sub.stdout.on('data', (d) => {
    buf += d; const lines = buf.split('\n'); buf = lines.pop();
    if (lines.some((l) => /on (sink|card|server) /.test(l) && !/on sink-input/.test(l))) { subTries = 0; schedule(); }
  });
  sub.on('error', () => {});
  sub.on('exit', () => { sub = null; setTimeout(watch, Math.min(30000, 2000 * ++subTries)); });
}

function start(onChange) {
  if (typeof onChange === 'function') notify = onChange;
  watch();
  schedule(1500);
}
async function select(sink, port) {
  sink = String(sink || ''); port = String(port || '');
  if (!/^[\w.:-]+$/.test(sink) || (port && !/^[\w.:-]+$/.test(port))) return false;
  userPick = sink;
  await useSink(sink, port);
  return true;
}
function stop() { if (sub) { sub.removeAllListeners('exit'); sub.kill(); sub = null; } clearTimeout(timer); }

module.exports = { start, stop, outputs, select, check };
