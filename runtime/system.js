'use strict';
// Gerçek sistem işlemleri. Her komut sabit argümanlarla execFile ile çalışır (kabuk yok).
const { execFile, spawn } = require('child_process');
const fs = require('fs');
const os = require('os');

const run = (cmd, args, timeout = 4000) => new Promise((resolve) => {
  execFile(cmd, args, { timeout }, (err, stdout) => resolve(err ? null : String(stdout)));
});

// nmcli -t çıktısında değerlerdeki ':' karakteri '\:' olarak kaçırılır.
const splitTerse = (line) => line.split(/(?<!\\):/).map((x) => x.replace(/\\:/g, ':'));

async function volume() {
  const o = await run('wpctl', ['get-volume', '@DEFAULT_AUDIO_SINK@']);
  if (!o) return null;
  const m = o.match(/([\d.]+)/);
  if (!m) return null;
  return /MUTED/.test(o) ? 0 : Math.round(parseFloat(m[1]) * 100);
}

// brightnessctl -l -m: aygıt,sınıf,şimdiki,yüzde%,en çok (her satır bir aygıt)
async function ledDevices(cls) {
  const o = await run('brightnessctl', ['-l', '-m', '-c', cls]);
  if (!o) return [];
  return o.trim().split('\n').filter(Boolean).map((l) => { const p = l.split(','); return { name: p[0], pct: parseInt(p[3], 10) }; });
}
// Ekran: gerçek donanım sürücüsünü (intel_backlight, amdgpu_bl…) acpi_video'ya tercih et
async function screenDevice() {
  const ds = await ledDevices('backlight');
  return ds.find((d) => !/^acpi_video/.test(d.name)) || ds[0] || null;
}
async function kbdDevice() {
  return (await ledDevices('leds')).find((d) => /kbd_backlight/.test(d.name)) || null;
}
async function brightness() {
  const d = await screenDevice();
  return d && Number.isFinite(d.pct) ? d.pct : null;
}

function battery() {
  const dir = '/sys/class/power_supply';
  try {
    for (const n of fs.readdirSync(dir)) {
      const type = fs.readFileSync(`${dir}/${n}/type`, 'utf8').trim();
      if (type !== 'Battery') continue;
      const cap = parseInt(fs.readFileSync(`${dir}/${n}/capacity`, 'utf8'), 10);
      const st = fs.readFileSync(`${dir}/${n}/status`, 'utf8').trim();
      return { bat: Number.isFinite(cap) ? cap : null, charging: st === 'Charging' || st === 'Full' };
    }
  } catch { /* pil yok (masaüstü) */ }
  return { bat: null, charging: false };
}

async function wifi() {
  const r = await run('nmcli', ['-t', '-f', 'WIFI', 'radio']);
  if (r === null) return { wifi: null };
  const on = r.trim() === 'enabled';
  let ssid = '';
  let nets = [];
  if (on) {
    const l = await run('nmcli', ['-t', '-f', 'ACTIVE,SSID,SIGNAL,SECURITY', 'device', 'wifi', 'list', '--rescan', 'no']);
    const seen = new Set();
    for (const line of (l || '').trim().split('\n')) {
      if (!line) continue;
      const [act, s, sig, sec] = splitTerse(line);
      if (!s || seen.has(s)) continue;
      seen.add(s);
      if (act === 'yes') ssid = s;
      nets.push({ ssid: s, active: act === 'yes', signal: parseInt(sig, 10) || 0, secure: !!sec && sec !== '--' });
    }
    nets.sort((a, b) => (b.active - a.active) || (b.signal - a.signal));
    nets = nets.slice(0, 8);
  }
  return { wifi: on, ssid, nets };
}

async function rfkill() {
  const o = await run('rfkill', ['-J']);
  if (!o) return { bt: null, air: null };
  try {
    const list = Object.values(JSON.parse(o))[0] || [];
    const bts = list.filter((d) => d.type === 'bluetooth');
    return {
      bt: bts.length ? bts.some((d) => d.soft === 'unblocked' && d.hard === 'unblocked') : null,
      air: list.length ? list.every((d) => d.soft === 'blocked') : null,
    };
  } catch { return { bt: null, air: null }; }
}

function displayName() {
  const u = os.userInfo().username;
  try {
    const line = fs.readFileSync('/etc/passwd', 'utf8').split('\n').find((l) => l.startsWith(u + ':'));
    const gecos = line && line.split(':')[4].split(',')[0].trim();
    if (gecos) return gecos;
  } catch { /* yoksay */ }
  return u.charAt(0).toLocaleUpperCase('tr') + u.slice(1);
}

// İnternet gerçekten var mı (NetworkManager bağlantı denetimi): full = internet var
// İnternet var mı: NetworkManager'ın denetimi kapalı ya da "unknown" ise gerçek bir istekle dene (60 sn önbellek)
let netCache = { at: 0, ok: false };
async function online() {
  const o = await run('nmcli', ['-t', '-f', 'CONNECTIVITY', 'general']);
  const c = o === null ? '' : o.trim();
  if (c === 'full') return true;
  if (c === 'none') return false;
  if (Date.now() - netCache.at < 60000) return netCache.ok;
  let ok = false;
  try { ok = (await fetch('https://api.github.com/zen', { method: 'HEAD', signal: AbortSignal.timeout(4000) })).status < 500; } catch { ok = false; }
  netCache = { at: Date.now(), ok };
  return ok;
}
async function hasWifiCard() {
  const o = await run('nmcli', ['-t', '-f', 'TYPE', 'device']);
  return !!o && o.split('\n').some((l) => l.trim() === 'wifi');
}

async function status() {
  const [vol, bri, w, rf, net, card, kbd] = await Promise.all([volume(), brightness(), wifi(), rfkill(), online(), hasWifiCard(), kbdDevice()]);
  const o = { ...battery(), user: displayName(), version: version(), live: isLive(), online: net,
    // Bulunamayan donanım arayüzde gri görünür
    cap: { wifi: card, bt: rf.bt !== null, audio: vol !== null, bri: bri !== null, kbd: !!kbd, office: fs.existsSync('/usr/bin/libreoffice') },
    kbd: kbd ? kbd.pct : null, sysLang: sysLang(), keyboard: keyboard(), profile: profile() };
  if (vol !== null) o.vol = vol;
  if (bri !== null) o.bri = bri;
  if (w.wifi !== null) Object.assign(o, w);
  if (rf.bt !== null) o.bt = rf.bt;
  if (rf.air !== null) o.air = rf.air;
  return o;
}

async function set(key, value) {
  switch (key) {
    case 'vol': {
      const v = Math.max(0, Math.min(100, Number(value) | 0));
      await run('wpctl', ['set-mute', '@DEFAULT_AUDIO_SINK@', v > 0 ? '0' : '1']);
      if (v > 0) await run('wpctl', ['set-volume', '@DEFAULT_AUDIO_SINK@', (v / 100).toFixed(2)]);
      return true;
    }
    case 'bri': {
      const v = Math.max(5, Math.min(100, Number(value) | 0));
      const d = await screenDevice();
      return !!d && (await run('brightnessctl', ['-q', '-d', d.name, 'set', `${v}%`])) !== null;
    }
    case 'kbd': {
      const v = Math.max(0, Math.min(100, Number(value) | 0));
      const d = await kbdDevice();
      return !!d && (await run('brightnessctl', ['-q', '-d', d.name, 'set', `${v}%`])) !== null;
    }
    case 'wifi':
      return (await run('nmcli', ['radio', 'wifi', value ? 'on' : 'off'])) !== null;
    case 'bt':
      await run('rfkill', [value ? 'unblock' : 'block', 'bluetooth']);
      if (value) await run('bluetoothctl', ['power', 'on']);
      return true;
    case 'air':
      return (await run('rfkill', [value ? 'block' : 'unblock', 'all'])) !== null;
    default:
      return false;
  }
}

async function power(action) {
  const map = { poweroff: 'poweroff', reboot: 'reboot', suspend: 'suspend' };
  if (!map[action]) return false;
  return (await run('systemctl', [map[action]], 10000)) !== null;
}

// Kilit şifresini sistem hesabına karşı doğrular (PAM'in kendi yardımcı programı ile).
function checkPassword(pw) {
  const bin = ['/usr/sbin/unix_chkpwd', '/sbin/unix_chkpwd'].find((p) => fs.existsSync(p));
  if (!bin || typeof pw !== 'string' || !pw) return Promise.resolve(false);
  return new Promise((resolve) => {
    const p = spawn(bin, [os.userInfo().username, 'nonull'], { stdio: ['pipe', 'ignore', 'ignore'] });
    const t = setTimeout(() => { p.kill(); resolve(false); }, 5000);
    p.on('error', () => { clearTimeout(t); resolve(false); });
    p.on('exit', (code) => { clearTimeout(t); resolve(code === 0); });
    p.stdin.end(Buffer.concat([Buffer.from(pw, 'utf8'), Buffer.from([0])]));
  });
}

async function connect(ssid, pw) {
  if (typeof ssid !== 'string' || !ssid || ssid.length > 64) return false;
  const args = ['device', 'wifi', 'connect', ssid];
  if (pw) args.push('password', String(pw));
  return (await run('nmcli', args, 30000)) !== null;
}

// ---------------- Sürüm, canlı oturum ----------------
const HAMA_DIR = process.env.HAMA_DIR || '/opt/hama';
const path = require('path');
function version() {
  for (const f of [path.join(HAMA_DIR, 'VERSION'), path.join(__dirname, '..', 'VERSION')]) {
    try { return fs.readFileSync(f, 'utf8').trim(); } catch { /* sonraki */ }
  }
  return '0.0.0';
}
function isLive() {
  try { return /\bboot=casper\b/.test(fs.readFileSync('/proc/cmdline', 'utf8')); } catch { return false; }
}

// ---------------- Diske kurulum ----------------
const MiB = 1024 * 1024;
const minSize = () => {
  let need = 6e9;
  try { need = parseInt(fs.readFileSync('/cdrom/casper/filesystem.size', 'utf8'), 10) * 1.4; } catch { /* varsayılan */ }
  return Math.max(12e9, need);
};
function liveDisk() {
  try {
    const src = require('child_process').execFileSync('findmnt', ['-n', '-o', 'SOURCE', '/cdrom'], { encoding: 'utf8' }).trim();
    const pk = require('child_process').execFileSync('lsblk', ['-no', 'PKNAME', src], { encoding: 'utf8' }).trim();
    return '/dev/' + (pk || path.basename(src));
  } catch { return ''; }
}
const mounted = (d) => (d.mountpoints || []).some(Boolean) || (d.children || []).some(mounted);

async function disks() {
  const o = await run('lsblk', ['-J', '-b', '-o', 'NAME,PATH,SIZE,TYPE,FSTYPE,LABEL,MOUNTPOINTS,MODEL,RM,RO,START,PARTTYPENAME']);
  if (!o) return [];
  const MIN = minSize();
  const live = liveDisk();
  const out = [];
  for (const d of JSON.parse(o).blockdevices || []) {
    if (d.type !== 'disk' || d.ro || d.size < MIN || /^(loop|sr|zram|ram)/.test(d.name)) continue;
    if (d.path === live) continue; // canlı USB'nin kendisi listelenmez
    const parts = (d.children || []).filter((c) => c.type === 'part').sort((a, b) => a.start - b.start);
    const targets = [];
    // Ayrılmamış boş alanlar (1 MiB hizalı)
    let cur = MiB;
    const gaps = [];
    for (const p of parts) {
      const s = p.start * 512;
      if (s - cur >= MIN) gaps.push([cur, s]);
      cur = Math.max(cur, s + p.size);
    }
    const tail = d.size - MiB;
    if (tail - cur >= MIN) gaps.push([cur, tail]);
    for (const [s, e] of gaps) {
      const S = Math.ceil(s / MiB) * MiB, E = Math.floor(e / MiB) * MiB;
      targets.push({ id: `free:${d.path}:${S}:${E}`, mode: 'free', size: E - S, ok: true, danger: false,
        title: 'Boş alan', note: 'Ayrılmamış alan. Hiçbir şey silinmez.', wipes: 'Hiçbir şey (boş alana kurulur)' });
    }
    for (const p of parts) {
      const busy = mounted(p);
      const esp = /EFI System/i.test(p.parttypename || '') || p.fstype === 'vfat';
      const small = p.size < MIN;
      const what = [p.fstype || 'biçimsiz', p.label].filter(Boolean).join(', ');
      targets.push({ id: `part:${p.path}`, mode: 'part', size: p.size, ok: !busy && !esp && !small, danger: !!p.fstype,
        title: `${p.name} bölümü (${what})`,
        note: busy ? 'Şu an kullanımda, seçilemez' : esp ? 'Açılış bölümü, seçilemez' : small ? 'Bu bölüm çok küçük' : p.fstype ? 'İçindeki her şey silinir' : 'Boş bölüm',
        wipes: p.fstype ? `${p.name} bölümündeki her şey (${what})` : `${p.name} bölümü (boş)` });
    }
    const anyBusy = mounted(d);
    targets.push({ id: `disk:${d.path}`, mode: 'disk', size: d.size, ok: !anyBusy, danger: true,
      title: 'Tüm diski kullan', note: anyBusy ? 'Diskte kullanılan bölüm var, seçilemez' : 'Diskteki bütün bölümler ve sistemler silinir',
      wipes: `${d.path} diskindeki her şey (${parts.length} bölüm)` });
    out.push({ path: d.path, model: (d.model || '').trim(), size: d.size, targets });
  }
  return out;
}

async function install(req) {
  if (!isLive() || !req || typeof req.target !== 'string') return false;
  const name = String(req.name || '').slice(0, 40), pw = String(req.password || '');
  if (!name || pw.length < 4) return false;
  // Hedef, şu anki disk listesinde seçilebilir olmalı
  const t = (await disks()).flatMap((d) => d.targets.map((x) => ({ ...x, disk: d.path }))).find((x) => x.id === req.target && x.ok);
  if (!t) return false;
  const [mode, a, b, c] = t.id.split(':');
  const lang = ['tr', 'en'].includes(req.lang) ? req.lang : 'en';
  const kb = LAYOUTS[req.keyboard] ? req.keyboard : 'us';
  const color = /^#[0-9A-Fa-f]{6}$/.test(String(req.color || '')) ? req.color : '';
  const f = { MODE: mode, DISK: mode === 'part' ? '' : a, PART: mode === 'part' ? a : '', START: b || '', END: c || '', NAME: name, PASS: pw,
    LANG: lang === 'tr' ? 'tr_TR.UTF-8' : 'en_US.UTF-8', XKBLAYOUT: LAYOUTS[kb][0], XKBVARIANT: LAYOUTS[kb][1], COLOR: color };
  if (mode === 'part') f.DISK = t.disk;
  const body = Object.entries(f).map(([k, v]) => `${k}=${Buffer.from(String(v)).toString('base64')}`).join('\n') + '\n';
  const file = '/tmp/hama-install-request';
  try { fs.rmSync(file, { force: true }); } catch { /* yoksay */ }
  fs.writeFileSync(file, body, { mode: 0o600 });
  return (await run('systemctl', ['start', '--no-block', 'hama-install.service'])) !== null;
}

const readJson = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
const installStatus = () => readJson('/run/hama-install/status.json');

// ---------------- Güncellemeler ----------------
function updateConf() {
  const c = { REPO: 'ace-official/Hama-OS', BRANCH: 'main', TOKEN: '' };
  try {
    for (const l of fs.readFileSync('/etc/hama/update.conf', 'utf8').split('\n')) {
      const m = l.match(/^\s*([A-Z_]+)\s*=\s*"?([^"]*)"?\s*$/);
      if (m && m[1] in c) c[m[1]] = m[2];
    }
  } catch { /* varsayılanlar */ }
  return c;
}
const verParts = (v) => String(v).split(/[.-]/).map((x) => parseInt(x, 10) || 0);
const newer = (a, b) => { const x = verParts(a), y = verParts(b); for (let i = 0; i < Math.max(x.length, y.length); i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); } return false; };

async function updateCheck() {
  if (isLive()) return { available: false, live: true };
  const c = updateConf();
  const headers = { 'User-Agent': 'hama-os', Accept: 'application/vnd.github.raw' };
  if (c.TOKEN) headers.Authorization = `Bearer ${c.TOKEN}`;
  let res;
  try {
    res = await fetch(`https://api.github.com/repos/${c.REPO}/contents/VERSION?ref=${encodeURIComponent(c.BRANCH)}`, { headers, signal: AbortSignal.timeout(15000) });
  } catch { return { error: 'Güncelleme sunucusuna ulaşılamadı. İnternet bağlantını kontrol et.' }; }
  if (res.status === 404 || res.status === 401 || res.status === 403) return { error: 'Güncelleme deposuna erişilemedi (depo gizli olabilir).' };
  if (!res.ok) return { error: `Sunucu hatası (${res.status})` };
  const latest = (await res.text()).trim();
  return { available: newer(latest, version()), latest, current: version() };
}
async function updateApply() {
  if (isLive()) return false;
  return (await run('systemctl', ['start', '--no-block', 'hama-update.service'])) !== null;
}
const updateStatus = () => readJson('/run/hama-update/status.json');

// Masaüstü sorunsuz açıldı: güncelleme sonrası geri dönme gerekmez.
function healthy() {
  try { fs.writeFileSync(path.join(HAMA_DIR, 'state', `ok-${version()}`), new Date().toISOString()); return true; } catch { return false; }
}

// ---------------- Dil ve klavye ----------------
const HOME = os.homedir();
const CONF = path.join(HOME, '.config', 'hama');
const readKV = (f) => { const o = {}; try { for (const l of fs.readFileSync(f, 'utf8').split('\n')) { const m = l.match(/^\s*(?:export\s+)?([A-Z_]+)=["']?([^"'\n]*)["']?/); if (m) o[m[1]] = m[2]; } } catch { /* yok */ } return o; };
const LAYOUTS = { tr: ['tr', ''], 'tr-f': ['tr', 'f'], us: ['us', ''], gb: ['gb', ''], de: ['de', ''], fr: ['fr', ''], es: ['es', ''], ru: ['ru', ''], az: ['az', ''] };
function sysLang() {
  const l = process.env.LANG || readKV('/etc/default/locale').LANG || 'en_US.UTF-8';
  return /^tr/.test(l) ? 'tr' : 'en';
}
function keyboard() {
  const u = readKV(path.join(CONF, 'keyboard'));
  const sys = readKV('/etc/default/keyboard');
  const layout = u.XKB_DEFAULT_LAYOUT || sys.XKBLAYOUT || 'us', variant = u.XKB_DEFAULT_VARIANT || sys.XKBVARIANT || '';
  return Object.keys(LAYOUTS).find((k) => LAYOUTS[k][0] === layout && LAYOUTS[k][1] === variant) || 'us';
}
function profile() { try { return JSON.parse(fs.readFileSync(path.join(CONF, 'profile.json'), 'utf8')); } catch { return null; } }

// Klavye: kullanıcının ayarı (oturum açılırken cage'e verilir) + sistem geneli (konsol, kurulu sistem)
async function setKeyboard(id) {
  const l = LAYOUTS[id];
  if (!l) return false;
  fs.mkdirSync(CONF, { recursive: true });
  fs.writeFileSync(path.join(CONF, 'keyboard'), `XKB_DEFAULT_LAYOUT=${l[0]}\nXKB_DEFAULT_VARIANT=${l[1]}\n`);
  if (!isLive()) await run('localectl', ['set-x11-keymap', l[0], '', l[1]], 10000);
  return true;
}
// Sistem dili: sonraki oturumda geçerli olur (LibreOffice gibi programlar da bu dili kullanır)
async function setLocale(lang) {
  if (!['tr', 'en'].includes(lang)) return false;
  const loc = lang === 'tr' ? 'tr_TR.UTF-8' : 'en_US.UTF-8';
  fs.mkdirSync(CONF, { recursive: true });
  fs.writeFileSync(path.join(CONF, 'locale'), `LANG=${loc}\n`);
  if (!isLive()) await run('localectl', ['set-locale', `LANG=${loc}`], 10000);
  return true;
}

// ---------------- Masaüstü programları (LibreOffice) ----------------
// --nologo: LibreOffice'in açılış penceresi kapanırken cage 0.1.5 çöküyordu (wlroots dinleyici hatası)
const NATIVE = { writer: ['libreoffice', ['--writer', '--nologo']], calc: ['libreoffice', ['--calc', '--nologo']], impress: ['libreoffice', ['--impress', '--nologo']] };
function launch(id) {
  const n = NATIVE[id];
  if (!n || !fs.existsSync('/usr/bin/' + n[0])) return false;
  const env = { ...process.env, ...readKV(path.join(CONF, 'locale')), GDK_BACKEND: 'wayland', SAL_USE_VCLPLUGIN: 'gtk3' };
  const p = spawn(n[0], n[1], { detached: true, stdio: 'ignore', env });
  p.unref();
  return true;
}

module.exports = { status, set, power, checkPassword, connect, disks, install, installStatus, updateCheck, updateApply, updateStatus, healthy, version, isLive,
  setKeyboard, setLocale, launch, screenDevice, kbdDevice, LAYOUTS };
