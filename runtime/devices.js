'use strict';
// Aygıt bağlandı bildirimi: Bluetooth (kulaklık, fare, klavye, oyun kolu, hoparlör...) ve USB'den takılan
// fare, klavye, oyun kolu, çizim tableti, USB kulaklık. Kabuk bunu adına ve üreticisine göre resimli bir kartla gösterir.
// - Bluetooth: BlueZ'un D-Bus sinyalleri "gdbus monitor" ile dinlenir (ayrıcalık gerekmez); gdbus yoksa 4 sn'de bir sorulur.
// - USB: "udevadm monitor" yalnızca açılıştan SONRA takılanları bildirir; dahili klavye/touchpad hiç görünmez.
const { execFile, spawn } = require('child_process');
const fs = require('fs');

const HAS_SETPRIV = fs.existsSync('/usr/bin/setpriv');
const run = (cmd, args, timeout = 6000) => new Promise((resolve) => {
  execFile(cmd, args, { timeout, env: { ...process.env, LC_ALL: 'C' } }, (err, out) => resolve(err ? null : String(out)));
});
// Kabuk ölürse izleyici de ölsün (öksüz süreç kalmasın)
const watchProc = (cmd, args) => {
  try {
    return spawn(HAS_SETPRIV ? 'setpriv' : cmd, HAS_SETPRIV ? ['--pdeathsig', 'KILL', cmd, ...args] : args,
      { stdio: ['ignore', 'pipe', 'ignore'], env: { ...process.env, LC_ALL: 'C' } });
  } catch { return null; }
};

let emit = () => {};
const recent = new Map(); // aynı aygıt için art arda gelen olayları birleştir
function tell(dev) {
  const key = (dev.id || dev.name || '').toLowerCase();
  const now = Date.now();
  if (recent.get(key) > now - 8000) return;
  recent.set(key, now);
  emit(dev);
}

/* ---------- Bluetooth ---------- */
const MAC = /dev_([0-9A-F]{2}(?:_[0-9A-F]{2}){5})/i;
const connected = new Set();
async function btInfo(mac) {
  const o = await run('bluetoothctl', ['info', mac]);
  if (!o) return null;
  const g = (k) => { const m = o.match(new RegExp(`^\\s*${k}:\\s*(.+)$`, 'm')); return m ? m[1].trim() : ''; };
  const bat = o.match(/Battery Percentage:\s*0x[0-9a-f]+\s*\((\d+)\)/i);
  const mod = g('Modalias').match(/v([0-9A-F]{4})p([0-9A-F]{4})/i);
  return {
    id: 'bt:' + mac, bus: 'bt', name: g('Alias') || g('Name') || mac, icon: g('Icon'),
    vendor: mod ? mod[1].toLowerCase() : '', product: mod ? mod[2].toLowerCase() : '',
    battery: bat ? Math.max(0, Math.min(100, parseInt(bat[1], 10))) : null, connected: /Connected:\s*yes/i.test(o),
  };
}
async function btConnected(mac) {
  // Pil bilgisi bağlandıktan biraz sonra gelir
  await new Promise((r) => setTimeout(r, 1800));
  const d = await btInfo(mac);
  if (d && d.connected) tell(d);
}
function btLine(line) {
  const m = line.match(MAC);
  if (!m || !/PropertiesChanged/.test(line) || !/'Connected': <(true|false)>/.test(line)) return;
  const mac = m[1].replace(/_/g, ':').toUpperCase();
  if (/'Connected': <true>/.test(line)) { if (!connected.has(mac)) { connected.add(mac); btConnected(mac); } } else connected.delete(mac);
}
let btPollT = null;
async function btPoll(first) {
  const o = await run('bluetoothctl', ['devices', 'Connected']);
  if (o !== null) {
    const now = new Set((o.match(/^Device ([0-9A-F:]{17})/gim) || []).map((x) => x.slice(7).toUpperCase()));
    if (!first) for (const mac of now) if (!connected.has(mac)) btConnected(mac);
    connected.clear(); now.forEach((x) => connected.add(x));
  }
  btPollT = setTimeout(() => btPoll(false), 4000);
}
let btTries = 0;
async function btWatch() {
  // Açılışta zaten bağlı olanlar bildirilmez
  const o = await run('bluetoothctl', ['devices', 'Connected']);
  if (o) (o.match(/^Device ([0-9A-F:]{17})/gim) || []).forEach((x) => connected.add(x.slice(7).toUpperCase()));
  const p = fs.existsSync('/usr/bin/gdbus') ? watchProc('gdbus', ['monitor', '--system', '--dest', 'org.bluez']) : null;
  if (!p) { if (fs.existsSync('/usr/bin/bluetoothctl')) btPoll(true); return; }
  let buf = '';
  p.stdout.on('data', (d) => { btTries = 0; buf += d; const l = buf.split('\n'); buf = l.pop(); l.forEach(btLine); });
  p.on('error', () => {});
  p.on('exit', () => { if (++btTries > 5) { if (fs.existsSync('/usr/bin/bluetoothctl')) btPoll(true); return; } setTimeout(btWatch, 5000 * btTries); });
}

/* ---------- USB (udev) ---------- */
const clean = (s) => String(s || '').replace(/\\x20/g, ' ').replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
const pending = new Map();
function usbEvent(p) {
  if (p.ACTION !== 'add') return;
  if (p.ID_BUS && p.ID_BUS !== 'usb') return; // Bluetooth aygıtları yukarıda, dahililer (i8042, i2c) hiç
  let type = '';
  if (p.SUBSYSTEM === 'input') {
    if (!/\/event\d+$/.test(p.DEVNAME || '')) return;
    if (p.ID_INPUT_JOYSTICK === '1') type = 'gamepad';
    else if (p.ID_INPUT_TABLET === '1') type = 'pen';
    else if (p.ID_INPUT_MOUSE === '1') type = 'mouse';
    else if (p.ID_INPUT_KEYBOARD === '1') type = 'keyboard';
    else return;
  } else if (p.SUBSYSTEM === 'sound') {
    if (!/\/card\d+$/.test(p.DEVPATH || '')) return;
    type = 'audio';
  } else return;
  const serial = p.ID_SERIAL || `${p.ID_VENDOR_ID}:${p.ID_MODEL_ID}`;
  const name = clean(p.ID_MODEL_FROM_DATABASE || p.ID_MODEL || p.ID_MODEL_ENC || '');
  const vendorName = clean(p.ID_VENDOR_FROM_DATABASE || p.ID_VENDOR || p.ID_VENDOR_ENC || '');
  // Bir USB aygıtı birden çok düğüm açar (klavye + medya tuşları + fare); kısa süre topla, en anlamlısını seç
  const k = 'usb:' + serial;
  const cur = pending.get(k) || { types: new Set(), name, vendorName, vendor: (p.ID_VENDOR_ID || '').toLowerCase(), product: (p.ID_MODEL_ID || '').toLowerCase() };
  cur.types.add(type);
  clearTimeout(cur.t);
  cur.t = setTimeout(() => {
    pending.delete(k);
    const t = cur.types;
    const nm = `${cur.vendorName} ${cur.name}`.toLowerCase();
    const kind = t.has('audio') ? 'audio' : t.has('gamepad') ? 'gamepad' : t.has('pen') ? 'pen'
      : t.has('mouse') && t.has('keyboard') ? (/keyboard|klavye|keys/.test(nm) ? 'keyboard' : /receiver|unifying|dongle|bolt/.test(nm) ? 'receiver' : 'mouse')
      : t.has('mouse') ? 'mouse' : 'keyboard';
    let n = cur.name || cur.vendorName || '';
    if (cur.vendorName && cur.name && !cur.name.toLowerCase().includes(cur.vendorName.split(' ')[0].toLowerCase())) n = `${cur.vendorName.split(/[ ,]/)[0]} ${cur.name}`;
    tell({ id: k, bus: 'usb', kind, name: n, vendor: cur.vendor, product: cur.product });
  }, 700);
  pending.set(k, cur);
}
let usbTries = 0;
function usbWatch() {
  if (!['/usr/bin/udevadm', '/bin/udevadm'].some((f) => fs.existsSync(f))) return;
  const p = watchProc('udevadm', ['monitor', '--udev', '--property', '--subsystem-match=input', '--subsystem-match=sound']);
  if (!p) return;
  let buf = '', blk = {};
  p.stdout.on('data', (d) => {
    usbTries = 0; buf += d; const l = buf.split('\n'); buf = l.pop();
    for (const s of l) {
      if (!s.trim()) { if (blk.ACTION) usbEvent(blk); blk = {}; continue; }
      const i = s.indexOf('=');
      if (i > 0 && /^[A-Z_0-9]+$/.test(s.slice(0, i))) blk[s.slice(0, i)] = s.slice(i + 1);
    }
  });
  p.on('error', () => {});
  p.on('exit', () => { if (++usbTries <= 5) setTimeout(usbWatch, 5000 * usbTries); });
}

function start(onDevice) {
  if (typeof onDevice === 'function') emit = onDevice;
  btWatch();
  usbWatch();
}

module.exports = { start, _test: { btLine, usbEvent, setEmit: (f) => { emit = f; } } };
