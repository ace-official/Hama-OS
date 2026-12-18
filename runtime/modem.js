'use strict';
// Mobil modem (SIM, WWAN): ModemManager ile. Okuma "mmcli -J" ile, yazma (SMS gönder, arama) D-Bus'tan
// "gdbus call" ile yapılır: metinler JSON kaçışlı GVariant dizgesi olarak gider, tırnak sorunu olmaz.
// Mobil veri NetworkManager'ın "gsm" bağlantısıyla (nmcli). Modem yoksa her şey sessizce boş döner.
// Sesli arama yalnızca modem ModemManager'a Voice arayüzü sunuyorsa olur; çoğu dizüstü modeminde ses
// donanımı yoktur, o yüzden arayüz bunu ayrıca belirtir.
const { spawn } = require('child_process');
const fs = require('fs');

const MM = 'org.freedesktop.ModemManager1';
const CON = 'Hama mobil';
let onEvent = () => {}, watcher = null, watchTries = 0, refreshT = null, last = null;
const seenSms = new Set(); let smsInit = false;
const smsCache = new Map(); // SMS yolu -> mesaj
const seenCalls = new Set();

function run(cmd, args, ms = 15000) {
  return new Promise((res) => {
    let out = '', done = false;
    let p;
    try { p = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, LC_ALL: 'C' } }); } catch { res(null); return; }
    const t = setTimeout(() => { if (!done) { done = true; try { p.kill(); } catch { /* */ } res(null); } }, ms);
    p.stdout.on('data', (d) => { out += d; });
    p.on('error', () => { if (!done) { done = true; clearTimeout(t); res(null); } });
    p.on('exit', (c) => { if (!done) { done = true; clearTimeout(t); res(c === 0 ? out : null); } });
  });
}
const json = async (args) => { const o = await run('mmcli', ['-J', ...args]); if (!o) return null; try { return JSON.parse(o); } catch { return null; } };
const has = (bin) => (process.env.PATH || '/usr/bin:/bin').split(':').some((d) => { try { fs.accessSync(d + '/' + bin, fs.constants.X_OK); return true; } catch { return false; } });
const val = (x) => (x == null || x === '--' || x === '' ? null : x);
const gstr = (s) => JSON.stringify(String(s)); // GVariant metin biçimi JSON kaçışlarını kabul eder
const gcall = (obj, method, ...args) => run('gdbus', ['call', '--system', '--dest', MM, '--object-path', obj, '--method', method, ...args], 30000);

// Telefon numarası: yalnızca rakam, +, *, # (USSD/servis numaraları dahil)
const cleanNum = (n) => String(n || '').replace(/[\s().-]/g, '');
const okNum = (n) => /^\+?[0-9*#]{2,20}$/.test(n);

async function modemPath() {
  const l = await json(['-L']);
  const list = (l && l['modem-list']) || [];
  return list.find((p) => /^\/org\/freedesktop\/ModemManager1\/Modem\/\d+$/.test(p)) || null;
}

async function dataState() {
  const o = await run('nmcli', ['-t', '-f', 'TYPE,STATE,CONNECTION', 'device']);
  const line = (o || '').split('\n').find((l) => l.startsWith('gsm:'));
  const [, state, con] = line ? line.split(':') : [];
  const c = await run('nmcli', ['-t', '-f', 'NAME,TYPE', 'connection', 'show']);
  const hasCon = (c || '').split('\n').some((l) => l.endsWith(':gsm'));
  const r = await run('nmcli', ['radio', 'wwan']);
  return { connected: state === 'connected', connecting: /connecting/.test(state || ''), con: con || null, configured: hasCon, radio: (r || '').trim() !== 'disabled' };
}

async function status() {
  if (!has('mmcli')) return { present: false, reason: 'nomm' };
  const path = await modemPath();
  if (!path) return { present: false };
  const j = await json(['-m', path]);
  const m = j && j.modem;
  if (!m) return { present: false };
  const g = m.generic || {}, p3 = m['3gpp'] || {};
  const retries = {};
  for (const r of g['unlock-retries'] || []) { const x = /^([\w-]+) \((\d+)\)$/.exec(r); if (x) retries[x[1]] = +x[2]; }
  const voice = (await run('mmcli', ['-m', path, '--voice-list-calls'])) !== null;
  const lock = val(g['unlock-required']);
  return {
    present: true, path,
    model: [val(g.manufacturer), val(g.model)].filter(Boolean).join(' '),
    state: val(g.state) || 'unknown', failed: val(g['state-failed-reason']),
    lock: lock && lock !== 'none' ? lock : null, retries,
    signal: +(g['signal-quality'] && g['signal-quality'].value) || 0,
    tech: (g['access-technologies'] || []).filter((x) => x && x !== '--'),
    operator: val(p3['operator-name']), reg: val(p3['registration-state']),
    numbers: (g['own-numbers'] || []).filter((x) => x && x !== '--'),
    sim: val(g.sim), voice,
    data: await dataState(),
  };
}

// ---------------- Mesajlar ----------------
async function smsList(path) {
  const l = await json(['-m', path, '--messaging-list-sms']);
  const paths = (l && (l['modem.messaging.sms'] || (l.modem && l.modem.messaging && l.modem.messaging.sms))) || [];
  const out = [];
  for (const k of smsCache.keys()) if (!paths.includes(k)) smsCache.delete(k);
  for (const sp of paths) {
    if (smsCache.has(sp)) { out.push(smsCache.get(sp)); continue; }
    const s = await json(['-s', sp]);
    const x = s && s.sms; if (!x) continue;
    const c = x.content || {}, pr = x.properties || {};
    out.push({
      id: sp, number: val(c.number) || '', text: val(c.text) || '',
      state: val(pr.state) || '', out: pr['pdu-type'] === 'submit' || /^(sent|sending)$/.test(pr.state || ''),
      time: val(pr.timestamp) ? Date.parse(pr.timestamp) || 0 : 0,
    });
    // Alınmış ve gönderilmiş mesaj bir daha değişmez: tekrar sorulmaz
    const m = out[out.length - 1];
    if (/^(received|sent)$/.test(m.state)) smsCache.set(sp, m);
  }
  return out;
}
async function smsSend(path, number, text) {
  const n = cleanNum(number);
  if (!okNum(n)) return { error: 'number' };
  const t = String(text || '');
  if (!t || t.length > 1600) return { error: 'text' };
  const o = await gcall(path, MM + '.Modem.Messaging.Create', `{'number': <${gstr(n)}>, 'text': <${gstr(t)}>}`);
  const sp = o && (/'(\/org\/freedesktop\/ModemManager1\/SMS\/\d+)'/.exec(o) || /objectpath '([^']+)'/.exec(o));
  if (!sp) return { error: 'failed' };
  const r = await gcall(sp[1], MM + '.Sms.Send');
  if (r === null) return { error: 'failed' };
  seenSms.add(sp[1]);
  return { ok: true, id: sp[1] };
}
async function smsDelete(path, id) {
  if (!/^\/org\/freedesktop\/ModemManager1\/SMS\/\d+$/.test(id)) return { error: 'bad' };
  const r = await gcall(path, MM + '.Modem.Messaging.Delete', `objectpath '${id}'`);
  return r === null ? { error: 'failed' } : { ok: true };
}

// ---------------- Arama ----------------
async function calls(path) {
  const l = await json(['-m', path, '--voice-list-calls']);
  const paths = (l && (l['modem.voice.call'] || (l.modem && l.modem.voice && l.modem.voice.call))) || [];
  const out = [];
  for (const cp of paths) {
    const c = await json(['-o', cp]);
    const p = c && c.call && c.call.properties; if (!p) continue;
    out.push({ id: cp, number: val(p.number) || '', dir: val(p.direction) || '', state: val(p.state) || '' });
  }
  return out;
}
const okCall = (id) => /^\/org\/freedesktop\/ModemManager1\/Call\/\d+$/.test(id);
async function dial(path, number) {
  const n = cleanNum(number);
  if (!okNum(n)) return { error: 'number' };
  const o = await gcall(path, MM + '.Modem.Voice.CreateCall', `{'number': <${gstr(n)}>}`);
  const cp = o && /'(\/org\/freedesktop\/ModemManager1\/Call\/\d+)'/.exec(o);
  if (!cp) return { error: 'failed' };
  seenCalls.add(cp[1]);
  const r = await gcall(cp[1], MM + '.Call.Start');
  return r === null ? { error: 'failed' } : { ok: true, id: cp[1] };
}

// ---------------- Olaylar ----------------
// ModemManager'ın D-Bus sinyalleri dinlenir (modem takıldı/çıktı, yeni SMS, gelen arama, sinyal değişti).
async function refresh() {
  const s = await status().catch(() => null);
  if (!s) return;
  const key = JSON.stringify(s);
  if (key !== last) { last = key; onEvent({ type: 'status', status: s }); }
  if (!s.present || s.lock) return;
  // Yeni gelen mesajlar
  const list = await smsList(s.path).catch(() => []);
  for (const m of list) {
    if (seenSms.has(m.id)) continue;
    seenSms.add(m.id);
    if (smsInit && !m.out && m.state === 'received') onEvent({ type: 'sms', sms: m });
  }
  if (smsInit) onEvent({ type: 'smsList', list });
  smsInit = true;
  // Gelen arama
  if (s.voice) {
    const cs = await calls(s.path).catch(() => []);
    for (const c of cs) {
      if (c.dir === 'incoming' && c.state === 'ringing-in' && !seenCalls.has(c.id)) { seenCalls.add(c.id); onEvent({ type: 'ring', call: c }); }
    }
    onEvent({ type: 'calls', list: cs });
  }
}
const soon = (ms = 600) => { clearTimeout(refreshT); refreshT = setTimeout(refresh, ms); };
function watch() {
  if (!has('gdbus') || !has('mmcli')) return;
  let p;
  // Kabuk kapanınca/çökünce izleyici öksüz kalmasın (setpriv --pdeathsig)
  const SP = fs.existsSync('/usr/bin/setpriv'), args = ['monitor', '--system', '--dest', MM];
  try { p = spawn(SP ? 'setpriv' : 'gdbus', SP ? ['--pdeathsig', 'KILL', 'gdbus', ...args] : args, { stdio: ['ignore', 'pipe', 'ignore'] }); } catch { return; }
  watcher = p;
  p.stdout.on('data', () => { watchTries = 0; soon(); });
  p.on('error', () => {});
  p.on('exit', () => { watcher = null; if (++watchTries > 5) return; setTimeout(watch, 5000 * watchTries); });
  soon(1500);
}

process.on('exit', () => { try { if (watcher) watcher.kill(); } catch { /* */ } });

function init(opts) {
  onEvent = (opts && opts.onEvent) || onEvent;
  watch();
  // Sinyal gücü ve operatör için yavaş yoklama (bir sinyal kaçarsa da durum güncel kalsın)
  if (has('mmcli')) setInterval(() => { if (last && JSON.parse(last).present) soon(0); }, 30000);
}

async function call(op, a) {
  a = a && typeof a === 'object' ? a : {};
  if (op === 'status') return status();
  const s = await status();
  if (!s.present) return { error: 'nomodem' };
  switch (op) {
    case 'unlock': {
      const pin = String(a.pin || '');
      if (!/^\d{4,8}$/.test(pin) || !s.sim) return { error: 'bad' };
      const r = await gcall(s.sim, MM + '.Sim.SendPin', gstr(pin));
      soon(1500);
      return r === null ? { error: 'pin', retries: (await status()).retries } : { ok: true };
    }
    case 'data': {
      if (a.on) {
        await run('nmcli', ['radio', 'wwan', 'on']);
        if (!s.data.configured) {
          // APN boşsa NetworkManager operatöre göre kendisi bulur (mobile-broadband-provider-info)
          const args = ['connection', 'add', 'type', 'gsm', 'ifname', '*', 'con-name', CON, 'connection.autoconnect', 'yes'];
          const apn = String(a.apn || '').trim();
          if (apn) { if (!/^[\w.-]{1,62}$/.test(apn)) return { error: 'apn' }; args.push('gsm.apn', apn); }
          if ((await run('nmcli', args)) === null) return { error: 'failed' };
        }
        const name = (await run('nmcli', ['-t', '-f', 'NAME,TYPE', 'connection', 'show']) || '').split('\n').find((l) => l.endsWith(':gsm'));
        const r = await run('nmcli', ['connection', 'up', name ? name.slice(0, -4) : CON], 90000);
        soon(500);
        return r === null ? { error: 'connect' } : { ok: true };
      }
      if (s.data.con) await run('nmcli', ['connection', 'down', s.data.con]);
      soon(500);
      return { ok: true };
    }
    case 'apn': {
      const apn = String(a.apn || '').trim();
      if (apn && !/^[\w.-]{1,62}$/.test(apn)) return { error: 'apn' };
      if (!s.data.configured) return { ok: true };
      const name = (await run('nmcli', ['-t', '-f', 'NAME,TYPE', 'connection', 'show']) || '').split('\n').find((l) => l.endsWith(':gsm'));
      const r = await run('nmcli', ['connection', 'modify', name ? name.slice(0, -4) : CON, 'gsm.apn', apn]);
      return r === null ? { error: 'failed' } : { ok: true };
    }
    case 'sms': if (s.lock) return { error: 'locked' }; return { list: await smsList(s.path) };
    case 'smsSend': if (s.lock) return { error: 'locked' }; { const r = await smsSend(s.path, a.number, a.text); soon(800); return r; }
    case 'smsDelete': { const r = await smsDelete(s.path, String(a.id || '')); soon(300); return r; }
    case 'calls': return s.voice ? { list: await calls(s.path) } : { error: 'novoice' };
    case 'dial': if (!s.voice) return { error: 'novoice' }; { const r = await dial(s.path, a.number); soon(300); return r; }
    case 'accept': if (!okCall(String(a.id))) return { error: 'bad' }; { const r = await gcall(String(a.id), MM + '.Call.Accept'); soon(300); return r === null ? { error: 'failed' } : { ok: true }; }
    case 'hangup': if (!okCall(String(a.id))) return { error: 'bad' }; { const r = await gcall(String(a.id), MM + '.Call.Hangup'); soon(300); return r === null ? { error: 'failed' } : { ok: true }; }
    case 'dtmf': {
      if (!okCall(String(a.id)) || !/^[0-9*#]$/.test(String(a.key))) return { error: 'bad' };
      const r = await gcall(String(a.id), MM + '.Call.SendDtmf', gstr(a.key));
      return r === null ? { error: 'failed' } : { ok: true };
    }
    default: return { error: 'bad' };
  }
}

module.exports = { init, call };
