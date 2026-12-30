'use strict';
// Gerçek sistem işlemleri. Her komut sabit argümanlarla execFile ile çalışır (kabuk yok).
const { execFile, spawn } = require('child_process');
const fs = require('fs');
const os = require('os');

// Komutlar her zaman İngilizce çıktı versin (çıktıdaki "full", "yes", "enabled" gibi kelimeler aranıyor)
const CMD_ENV = { ...process.env, LC_ALL: 'C', LANG: 'C' };
// lsblk, C dilinde Türkçe harfli bellek adlarını \xc3 diye yazar
const UTF_ENV = { ...CMD_ENV, LC_ALL: 'C.UTF-8' };
const run = (cmd, args, timeout = 4000) => new Promise((resolve) => {
  execFile(cmd, args, { timeout, env: cmd === 'lsblk' ? UTF_ENV : CMD_ENV }, (err, stdout) => resolve(err ? null : String(stdout)));
});
// İnternet istekleri Chromium'un ağ katmanıyla (sistem DNS'i, IPv4/IPv6 seçimi, vekil sunucu)
const webFetch = (url, opts = {}) => {
  try { const { net } = require('electron'); if (net && net.fetch) return net.fetch(url, opts); } catch { /* Electron dışı */ }
  return fetch(url, opts);
};

// nmcli -t çıktısında değerlerdeki ':' karakteri '\:' olarak kaçırılır.
const splitTerse = (line) => line.split(/(?<!\\):/).map((x) => x.replace(/\\:/g, ':'));

async function volume() {
  const o = await run('wpctl', ['get-volume', '@DEFAULT_AUDIO_SINK@']);
  const m = o && o.match(/([\d.]+)/);
  if (m) return /MUTED/.test(o) ? 0 : Math.round(parseFloat(m[1]) * 100);
  // Yedek: PulseAudio arayüzü (pipewire-pulse)
  const p = await run('pactl', ['get-sink-volume', '@DEFAULT_SINK@']);
  const pm = p && p.match(/(\d+)%/);
  if (!pm) return null;
  const mute = await run('pactl', ['get-sink-mute', '@DEFAULT_SINK@']);
  return mute && /yes/.test(mute) ? 0 : parseInt(pm[1], 10);
}

// Parlaklık: değer /sys'ten okunur; yazma systemd-logind (Session.SetBrightness) ile yapılır,
// bu yol kullanıcının dosya iznine bağlı değildir. Olmazsa doğrudan /sys, en son brightnessctl.
const readNum = (f) => { try { return parseInt(fs.readFileSync(f, 'utf8'), 10); } catch { return NaN; } };
function ledInfo(cls, name) {
  const d = `/sys/class/${cls}/${name}`, cur = readNum(`${d}/brightness`), max = readNum(`${d}/max_brightness`);
  if (!Number.isFinite(cur) || !(max > 0)) return null;
  return { cls, name, cur, max, pct: Math.round((cur / max) * 100) };
}
const listDir = (d) => { try { return fs.readdirSync(d); } catch { return []; } };
// Ekran: gerçek donanım sürücüsünü tercih et; acpi_video çoğu zaman çalışmaz (MacBook dahil)
const SCREEN_PREF = [/^intel_backlight/, /^gmux_backlight/, /^apple_backlight/, /^amdgpu_bl/, /^radeon_bl/, /^nvidia/, /^(?!acpi_video)/, /./];
function screenDevice() {
  const names = listDir('/sys/class/backlight');
  for (const re of SCREEN_PREF) { const n = names.find((x) => re.test(x)); if (n) { const i = ledInfo('backlight', n); if (i) return i; } }
  return null;
}
function kbdDevice() {
  const n = listDir('/sys/class/leds').find((x) => /kbd_backlight/.test(x));
  return n ? ledInfo('leds', n) : null;
}
async function brightness() { const d = screenDevice(); return d ? d.pct : null; }
async function setLed(dev, pct, min) {
  if (!dev) return false;
  const raw = Math.max(min, Math.round((dev.max * pct) / 100));
  const r1 = await run('busctl', ['call', 'org.freedesktop.login1', '/org/freedesktop/login1/session/auto',
    'org.freedesktop.login1.Session', 'SetBrightness', 'ssu', dev.cls, dev.name, String(raw)]);
  if (r1 !== null) return true;
  try { fs.writeFileSync(`/sys/class/${dev.cls}/${dev.name}/brightness`, String(raw)); return true; } catch { /* izin yok */ }
  return (await run('brightnessctl', ['-q', '-d', dev.name, 'set', String(raw)])) !== null;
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

// Durum birkaç saniyede bir sorulur ve zayıf işlemcide her süreç yüktür: aynı anda soranlar tek nmcli'yi paylaşır
const ortak = (a) => { let p = null; return () => { if (!p) { p = run('nmcli', ['-t', '-f', ...a]); p.finally(() => { p = null; }); } return p; }; };
const nmDev = ortak(['TYPE,STATE', 'device']);
const nmGen = ortak(['WIFI,STATE,CONNECTIVITY', 'general']);
async function wifi() {
  const r = await nmGen();
  if (r === null) return { wifi: null };
  const on = r.trim().split(':')[0] === 'enabled';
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
// İnternet var mı: 1) NetworkManager "full" ya da genel durum "connected" diyorsa evet;
// 2) hiç bağlantı yoksa hayır; 3) emin değilsek iki siteye gerçek istek (sonuç 30 sn saklanır)
let netCache = { at: 0, ok: false };
async function online() {
  const o = await nmGen();
  const [, state = '', conn = ''] = (o || '').trim().split(':');
  if (conn === 'full' || state === 'connected') return true;
  if (state === 'disconnected' || state === 'asleep') return false;
  try { const { net } = require('electron'); if (net && net.isOnline && !net.isOnline()) return false; } catch { /* Electron dışı */ }
  if (Date.now() - netCache.at < 30000) return netCache.ok;
  const probe = (u) => webFetch(u, { method: 'HEAD', signal: AbortSignal.timeout(7000) }).then((r) => r.status < 500, () => false);
  // GitHub API'si burada kullanılmaz: girişsiz saatte 60 istek sınırı var, sık denetim güncelleme kontrolünü kilitliyordu
  const ok = (await probe('https://connectivitycheck.gstatic.com/generate_204')) || (await probe('https://picsum.photos/'));
  netCache = { at: Date.now(), ok };
  return ok;
}
// Ekran ölçeği: cur = şu an kullanılan, auto = ekrana göre önerilen, pref = kullanıcının seçimi ('auto' ya da sayı)
const SCALES = ['1', '1.25', '1.5', '1.75', '2'];
let autoScale = null;
async function scale() {
  if (autoScale === null) autoScale = ((await run('hama-scale', ['--auto'])) || '1').trim() || '1';
  let pref = 'auto';
  try { const v = fs.readFileSync(path.join(CONF, 'scale'), 'utf8').trim(); if (SCALES.includes(v)) pref = v; } catch { /* otomatik */ }
  return { cur: process.env.HAMA_SCALE || '1', auto: autoScale, pref };
}
function cursorPref() {
  const k = readKV(path.join(CONF, 'cursor'));
  const theme = { 'Bibata-Modern-Classic': 'koyu', 'Bibata-Modern-Ice': 'acik', Adwaita: 'klasik' }[k.CUR_THEME] || 'koyu';
  return { theme, size: k.CUR_SIZE || 'normal', cur: `${process.env.XCURSOR_THEME || ''}/${process.env.XCURSOR_SIZE || ''}` };
}
// Yerel uygulamalar (GTK): tam sayı ölçek ya da yazı tipi ölçeği
// Kablolu ağ: kart var mı, bağlı mı (NetworkManager)
async function ethernet() {
  const o = await nmDev();
  if (o === null) return { present: false, connected: false };
  const eth = o.split('\n').map((l) => l.trim().split(':')).filter(([t]) => t === 'ethernet');
  return { present: eth.length > 0, connected: eth.some(([, st]) => /^connected/.test(st || '')) };
}
async function hasWifiCard() {
  const o = await nmDev();
  return !!o && o.split('\n').some((l) => l.trim().split(':')[0] === 'wifi');
}

// Dahili ekranın paneli: EDID'deki ad ve metinlerden OLED olup olmadığı anlaşılır (Her zaman açık ekran için)
let panelCache = null;
function edidTexts(buf) {
  const out = [];
  if (!buf || buf.length < 128) return out;
  for (let o = 54; o <= 108; o += 18) {
    if (buf[o] === 0 && buf[o + 1] === 0 && [0xFC, 0xFE, 0xFF].includes(buf[o + 3])) out.push(buf.slice(o + 5, o + 18).toString('latin1').replace(/[\n\r\0]+.*$/s, '').trim());
  }
  return out.filter(Boolean);
}
function panel() {
  if (panelCache) return panelCache;
  let res = { oled: false, name: '' };
  try {
    for (const c of fs.readdirSync('/sys/class/drm')) {
      if (!/-(eDP|LVDS|DSI)-/i.test(c)) continue;
      let buf = null; try { buf = fs.readFileSync(`/sys/class/drm/${c}/edid`); } catch {}
      const tx = edidTexts(buf); if (!tx.length) continue;
      const all = tx.join(' ');
      // Samsung Display OLED panelleri ATNA/ATNB adıyla gelir; bazı üreticiler doğrudan "OLED" yazar
      res = { oled: /OLED|\bATN[AB]\d/i.test(all), name: all.slice(0, 60) };
      break;
    }
  } catch {}
  panelCache = res; return res;
}

// Pil şarj sınırı: destekleyen bilgisayarlarda charge_control_end_threshold
function charge() {
  try {
    for (const n of fs.readdirSync('/sys/class/power_supply')) {
      const f = `/sys/class/power_supply/${n}/charge_control_end_threshold`;
      if (fs.existsSync(f)) return parseInt(fs.readFileSync(f, 'utf8'), 10) || 100;
    }
  } catch { /* yok */ }
  return null;
}
async function status() {
  const [vol, bri, w, rf, net, card, eth, sc] = await Promise.all([volume(), brightness(), wifi(), rfkill(), online(), hasWifiCard(), ethernet(), scale()]);
  const kbd = kbdDevice();
  const o = { ...battery(), user: displayName(), version: version(), prevVersion: prevVersion(), base: baseRelease(), skipVersion: skippedVersion(), hazir: hazir(), sessiz: (readJson('/run/hama-update/sessiz.json') || {}).durum || '', kuruldu: kuruldu(), live: isLive(), comp: (() => { try { const c = fs.readFileSync(`/proc/${process.ppid}/comm`, 'utf8').trim(); return /^(hama-)?(cage|comp)$/.test(c) ? c : ''; } catch { return ''; } })(), admin: isAdmin(), guest: isGuest(), online: net,
    // Bulunamayan donanım arayüzde gri görünür
    cap: { wifi: card, bt: rf.bt !== null, audio: vol !== null, bri: bri !== null, kbd: !!kbd, charge: charge() !== null },
    eth, scale: sc, cursor: cursorPref(), kbd: kbd ? kbd.pct : null, sysLang: sysLang(), keyboard: keyboard(), keyboard2: keyboard2(), profile: profile(), tz: timezone(), oled: panel().oled, chargeLimit: charge(), channel: channel(), hwvideo: !fs.existsSync(path.join(CONF, 'hwvideo-off')) };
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
      const ok = (await run('wpctl', ['set-mute', '@DEFAULT_AUDIO_SINK@', v > 0 ? '0' : '1'])) !== null;
      if (ok) { if (v > 0) await run('wpctl', ['set-volume', '@DEFAULT_AUDIO_SINK@', (v / 100).toFixed(2)]); return true; }
      await run('pactl', ['set-sink-mute', '@DEFAULT_SINK@', v > 0 ? '0' : '1']);
      return (v === 0) || (await run('pactl', ['set-sink-volume', '@DEFAULT_SINK@', `${v}%`])) !== null;
    }
    case 'bri':
      return setLed(screenDevice(), Math.max(5, Math.min(100, Number(value) | 0)), 1);
    case 'hwvideo': {
      // Donanımla video çözme (VA-API). Bazı sürücülerde görüntü bozulursa kapatılır; yeniden başlatınca geçerli.
      const f = path.join(CONF, 'hwvideo-off');
      fs.mkdirSync(CONF, { recursive: true });
      if (value) { try { fs.unlinkSync(f); } catch { /* yok */ } } else fs.writeFileSync(f, 'off\n');
      return true;
    }
    case 'cursor': {
      const v = value || {};
      const t = { koyu: 'Bibata-Modern-Classic', acik: 'Bibata-Modern-Ice', klasik: 'Adwaita' }[v.theme];
      if (!t || !['kucuk', 'normal', 'buyuk', 'cokbuyuk'].includes(v.size)) return false;
      fs.mkdirSync(CONF, { recursive: true });
      fs.writeFileSync(path.join(CONF, 'cursor'), `CUR_THEME=${t}\nCUR_SIZE=${v.size}\n`);
      return true;
    }
    case 'scale': {
      fs.mkdirSync(CONF, { recursive: true });
      const f = path.join(CONF, 'scale');
      if (value === 'auto') { try { fs.unlinkSync(f); } catch { /* yok */ } return true; }
      if (!SCALES.includes(String(value))) return false;
      fs.writeFileSync(f, String(value) + '\n');
      return true;
    }
    case 'kbd':
      return setLed(kbdDevice(), Math.max(0, Math.min(100, Number(value) | 0)), 0);
    case 'wifi':
      return (await run('nmcli', ['radio', 'wifi', value ? 'on' : 'off'])) !== null;
    case 'bt':
      await run('rfkill', [value ? 'unblock' : 'block', 'bluetooth']);
      if (value) await run('bluetoothctl', ['power', 'on']);
      return true;
    case 'charge': {
      const v = Number(value) >= 100 ? 100 : Math.max(50, Math.min(100, Number(value) | 0));
      if (charge() === null) return false;
      await run('systemctl', ['start', `hama-charge@${v}.service`], 20000);
      return charge() === v;
    }
    case 'channel': {
      const v = value === 'test' ? 'test' : 'stable';
      if (!isAdmin() || isLive()) return false;
      await run('systemctl', ['start', `hama-channel@${v}.service`], 20000);
      return channel() === v;
    }
    case 'air':
      return (await run('rfkill', [value ? 'block' : 'unblock', 'all'])) !== null;
    default:
      return false;
  }
}

const ekranKur = async () => (await run('systemctl', ['start', 'hama-ekran.service'], 15000)) !== null;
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

// Wi-Fi'ye bağlan. Şifre komut satırına yazılmaz (orada diğer kullanıcılar ve programlar görebilir);
// nmcli --ask ile standart girişten verilir.
async function connect(ssid, pw, hidden) {
  if (typeof ssid !== 'string' || !ssid || ssid.length > 64) return false;
  const hid = hidden ? ['hidden', 'yes'] : [];
  if (!pw) return (await run('nmcli', ['device', 'wifi', 'connect', ssid, ...hid], 30000)) !== null;
  pw = String(pw);
  if (/[\r\n]/.test(pw) || pw.length > 128) return false;
  // Bu ağın kayıtlı profili varsa nmcli eski şifreyi kullanıp yenisini sormaz: yeni şifre yazıldıysa eskisi silinir
  const list = await run('nmcli', ['-t', '-f', 'UUID,TYPE', 'connection', 'show'], 8000);
  for (const l of (list || '').split('\n')) {
    const [uuid, type] = splitTerse(l);
    if (type !== '802-11-wireless' || !/^[0-9a-f-]{36}$/i.test(uuid || '')) continue;
    const id = ((await run('nmcli', ['-g', '802-11-wireless.ssid', 'connection', 'show', 'uuid', uuid], 5000)) || '').replace(/\n+$/, '').replace(/\\(.)/g, '$1');
    if (id === ssid) await run('nmcli', ['connection', 'delete', 'uuid', uuid], 10000);
  }
  return new Promise((resolve) => {
    let p;
    try { p = spawn('nmcli', ['--ask', 'device', 'wifi', 'connect', ssid, ...hid], { env: CMD_ENV, stdio: ['pipe', 'ignore', 'ignore'] }); } catch { resolve(false); return; }
    const t = setTimeout(() => { try { p.kill(); } catch { /* */ } }, 45000);
    p.on('error', () => { clearTimeout(t); resolve(false); });
    p.on('exit', (code) => { clearTimeout(t); resolve(code === 0); });
    p.stdin.on('error', () => {});
    p.stdin.end(`${pw}\n`);
  });
}

// ---------------- Ağ: kayıtlı ağlar, erişim noktası, VPN ----------------
const HOTSPOT = 'Hama Erişim Noktası';
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
async function wifiDev() {
  const o = await run('nmcli', ['-t', '-f', 'DEVICE,TYPE', 'device'], 5000);
  for (const l of (o || '').split('\n')) { const [d, t] = splitTerse(l); if (t === 'wifi' && d && !/^p2p/.test(d)) return d; }
  return '';
}
async function netExtra() {
  const out = { saved: [], vpns: [], hotspot: null, ap: false };
  const dev = await wifiDev();
  if (dev) out.ap = /:yes$/m.test((await run('nmcli', ['-t', '-f', 'WIFI-PROPERTIES.AP', 'device', 'show', dev], 5000)) || '');
  const l = await run('nmcli', ['-t', '-f', 'NAME,UUID,TYPE,ACTIVE', 'connection', 'show'], 8000);
  for (const line of (l || '').split('\n')) {
    const [name, uuid, type, act] = splitTerse(line);
    if (!name || !UUID_RE.test(uuid || '')) continue;
    const active = act === 'yes';
    if (type === '802-11-wireless') {
      if (name === HOTSPOT) {
        const ssid = ((await run('nmcli', ['-g', '802-11-wireless.ssid', 'connection', 'show', 'uuid', uuid], 5000)) || '').trim().replace(/\\(.)/g, '$1');
        out.hotspot = { active, ssid };
      } else out.saved.push({ uuid, name, active });
    } else if (type === 'vpn' || type === 'wireguard') {
      let kind = 'WireGuard';
      if (type === 'vpn') { const st = (await run('nmcli', ['-g', 'vpn.service-type', 'connection', 'show', 'uuid', uuid], 5000)) || ''; kind = /openvpn/i.test(st) ? 'OpenVPN' : 'VPN'; }
      out.vpns.push({ uuid, name, kind, active });
    }
  }
  out.saved.sort((a, b) => (b.active - a.active) || a.name.localeCompare(b.name, 'tr'));
  return out;
}
async function netForget(uuid) {
  if (!UUID_RE.test(uuid || '')) return false;
  return (await run('nmcli', ['connection', 'delete', 'uuid', uuid], 15000)) !== null;
}
// Erişim noktası: Wi-Fi kartı aynı anda hem ağa bağlanıp hem yayın yapamayabilir; kart desteklemiyorsa nmcli hata verir
async function hotspot(on, ssid, pw) {
  if (!on) return (await run('nmcli', ['connection', 'down', 'id', HOTSPOT], 15000)) !== null;
  if (typeof ssid !== 'string' || !ssid.trim() || ssid.length > 32 || /[\r\n]/.test(ssid)) return { ok: false, error: 'name' };
  if (typeof pw !== 'string' || pw.length < 8 || pw.length > 63 || /[\r\n]/.test(pw)) return { ok: false, error: 'pw' };
  const dev = await wifiDev();
  if (!dev) return { ok: false, error: 'nodev' };
  await run('nmcli', ['connection', 'delete', 'id', HOTSPOT], 10000);
  const r = await runAll('nmcli', ['device', 'wifi', 'hotspot', 'ifname', dev, 'con-name', HOTSPOT, 'ssid', ssid, 'password', pw], 30000);
  if (r.code === 0) { await run('nmcli', ['connection', 'modify', 'id', HOTSPOT, 'connection.autoconnect', 'no'], 8000); return { ok: true }; }
  return { ok: false, error: /AP mode|not support|doesn.t support/i.test(r.out) ? 'noap' : 'fail' };
}
async function vpnUp(uuid, on) {
  if (!UUID_RE.test(uuid || '')) return false;
  return (await run('nmcli', ['connection', on ? 'up' : 'down', 'uuid', uuid], 45000)) !== null;
}
// VPN dosyası içe aktarma: WireGuard (.conf) ya da OpenVPN (.ovpn). Ad, bağlantı adı ve (WireGuard'da) arayüz adı olur:
// geçerli bir arayüz adı için dosya kısa, düz bir adla geçici klasöre kopyalanır.
async function vpnImport(file) {
  const f = inHome(file);
  if (!f) return { ok: false, error: 'file' };
  const ext = path.extname(f).toLowerCase();
  const type = ext === '.conf' ? 'wireguard' : ext === '.ovpn' ? 'openvpn' : null;
  if (!type) return { ok: false, error: 'type' };
  if (type === 'openvpn' && !fs.existsSync('/usr/lib/NetworkManager/VPN/nm-openvpn-service.name')) return { ok: false, error: 'plugin' };
  let st; try { st = fs.statSync(f); } catch { return { ok: false, error: 'file' }; }
  if (!st.isFile() || st.size > 512 * 1024) return { ok: false, error: 'file' };
  const base = (path.basename(f, ext).normalize('NFKD').replace(/[^A-Za-z0-9_-]+/g, '').slice(0, 15)) || (type === 'wireguard' ? 'wg0' : 'vpn');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hama-vpn-'));
  try {
    const tmp = path.join(dir, base + ext);
    fs.copyFileSync(f, tmp); fs.chmodSync(tmp, 0o600);
    const r = await runAll('nmcli', ['connection', 'import', 'type', type, 'file', tmp], 30000);
    return r.code === 0 ? { ok: true, name: base } : { ok: false, error: 'bad' };
  } finally { try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* geç */ } }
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
// "Hama OS Developer" açılışı: ayrı katman gerçekten kurulduysa (initramfs) bu işaret vardır
const devMode = () => fs.existsSync('/run/hama-dev-active');
// Developer terminali: root kabuk servisi. Yönetici ve şifre onayı ister (betik de denetler).
async function devShell() {
  if (!devMode()) return { error: 'fail' };
  if (!isAdmin()) return { error: 'admin' };
  if (!authOk()) return { error: 'auth' };
  const unit = `hama-devshell@${ME}.service`;
  if ((await run('systemctl', ['start', unit], 20000)) !== null) return { ok: true };
  const code = parseInt(await run('systemctl', ['show', '-p', 'ExecMainStatus', '--value', unit]) || '', 10);
  authAt = 0; return { error: code === 10 ? 'auth' : 'fail' };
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
    LANG: lang === 'tr' ? 'tr_TR.UTF-8' : 'en_US.UTF-8', XKBLAYOUT: LAYOUTS[kb][0], XKBVARIANT: LAYOUTS[kb][1], COLOR: color,
    TZ: validTz(req.tz) ? req.tz : 'UTC' };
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
  const c = { REPO: 'ace-official/Hama-OS', BRANCH: 'main', TEST_BRANCH: 'test', TOKEN: '' };
  try {
    for (const l of fs.readFileSync('/etc/hama/update.conf', 'utf8').split('\n')) {
      const m = l.match(/^\s*([A-Z_]+)\s*=\s*"?([^"]*)"?\s*$/);
      if (m && m[1] in c) c[m[1]] = m[2];
    }
  } catch { /* varsayılanlar */ }
  if (channel() === 'test') c.BRANCH = c.TEST_BRANCH;
  return c;
}
// Güncelleme kanalı: stable (kararlı) ya da test. hama-channel@*.service yazar, hama-update okur.
const channel = () => { try { return fs.readFileSync('/var/lib/hama/channel', 'utf8').trim() === 'test' ? 'test' : 'stable'; } catch { return 'stable'; } };
const verParts = (v) => String(v).split(/[.-]/).map((x) => parseInt(x, 10) || 0);
const newer = (a, b) => { const x = verParts(a), y = verParts(b); for (let i = 0; i < Math.max(x.length, y.length); i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); } return false; };

// Sürüm bilgisi önce raw.githubusercontent.com'dan okunur (GitHub API'sinin saatlik istek sınırı yok).
// Token varsa (gizli depo) API kullanılır. API sınırı dolarsa açıkça söylenir.
async function updateCheck() {
  if (isLive()) return { available: false, live: true };
  const c = updateConf();
  // Sürüm numarası 3.N.k: N yeni sürüm, k küçük düzeltme. Aynı N içindeki düzeltmeler arkadan kurulur (hama-sessiz)
  const got = (latest) => {
    const h = hazir(), cur = version(), [a, b, x, y] = [...verParts(latest), 0, 0].slice(0, 2).concat(verParts(cur).slice(0, 2));
    if (h && !newer(latest, h.v)) return { available: false, pending: h.v, latest, current: cur };
    return { available: newer(latest, cur), kucuk: a === 3 && a === x && b === y, latest, current: cur };
  };
  const sane = (t) => /^\d+(\.\d+){1,3}$/.test(t);
  let netErr = false;
  if (!c.TOKEN) {
    try {
      const r = await webFetch(`https://raw.githubusercontent.com/${c.REPO}/${encodeURIComponent(c.BRANCH)}/VERSION?t=${Date.now()}`, { headers: { 'User-Agent': 'hama-os' }, cache: 'no-store', signal: AbortSignal.timeout(15000) });
      if (r.ok) { const t = (await r.text()).trim(); if (sane(t)) return got(t); }
    } catch { netErr = true; }
  }
  const headers = { 'User-Agent': 'hama-os', Accept: 'application/vnd.github.raw' };
  if (c.TOKEN) headers.Authorization = `Bearer ${c.TOKEN}`;
  let res;
  try {
    res = await webFetch(`https://api.github.com/repos/${c.REPO}/contents/VERSION?ref=${encodeURIComponent(c.BRANCH)}`, { headers, signal: AbortSignal.timeout(15000) });
  } catch { return { error: 'Güncelleme sunucusuna ulaşılamadı. İnternet bağlantını kontrol et.' }; }
  if ((res.status === 403 || res.status === 429) && res.headers.get('x-ratelimit-remaining') === '0') return { error: 'GitHub şu an çok fazla istek aldı. Biraz sonra tekrar dene.' };
  if (res.status === 404 || res.status === 401 || res.status === 403) return { error: netErr ? 'Güncelleme sunucusuna ulaşılamadı. İnternet bağlantını kontrol et.' : 'Güncelleme deposuna erişilemedi (depo gizli olabilir).' };
  if (!res.ok) return { error: `Sunucu hatası (${res.status})` };
  const latest = (await res.text()).trim();
  return got(latest);
}
async function updateApply() {
  if (isLive()) return false;
  return (await run('systemctl', ['start', '--no-block', 'hama-update.service'])) !== null;
}
// Arkadan inip yerine konmayı bekleyen güncelleme (/opt/hama/hazir). canli: bilgisayar kapanmadan, boştayken de yerine konabilir
function hazir() {
  const z = path.join(HAMA_DIR, 'hazir'), var_ = (f) => fs.existsSync(path.join(z, f));
  if (!var_('tamam')) return null;
  try { return { v: fs.readFileSync(path.join(z, 'VERSION'), 'utf8').trim(), canli: !var_('acilis') && !var_('runtime') && !var_('electron') }; } catch { return null; }
}
async function hazirUygula() {
  const h = hazir();
  if (!h || !h.canli || isLive()) return false;
  await run('systemctl', ['start', 'hama-hazir.service'], 60000);
  return version() === h.v;
}
const sessizBaslat = async () => !isLive() && (await run('systemctl', ['start', '--no-block', 'hama-sessiz.service'])) !== null;
// Kendiliğinden geri dönüş: yalnızca henüz sorunsuz açılmamış güncelleme varsa çalışır (betik denetler)
const otoGeri = async () => (await run('systemctl', ['start', 'hama-rollback.service'], 120000)) !== null;
// Son kurulan güncellemenin zamanı
const kuruldu = () => { try { return fs.statSync(path.join(HAMA_DIR, 'VERSION')).mtimeMs; } catch { return 0; } };
const updateStatus = () => readJson('/run/hama-update/status.json');

// Önceki sürüm (son güncellemenin yedeği): Ayarlar > Güncellemeler > "Önceki sürüme dön"
function prevVersion() {
  try {
    const p = path.join(HAMA_DIR, 'prev');
    const v = fs.readFileSync(path.join(p, 'VERSION'), 'utf8').trim();
    return v && v !== version() && fs.existsSync(path.join(p, 'shell')) && fs.existsSync(path.join(p, 'runtime')) ? v : '';
  } catch { return ''; }
}
// Geri dönülen sürüm bir daha kendiliğinden önerilmez
const skippedVersion = () => { try { return fs.readFileSync(path.join(HAMA_DIR, 'state', 'skip'), 'utf8').trim(); } catch { return ''; } };
async function rollback() {
  if (isLive() || !prevVersion()) return { error: 'fail' };
  if (!authOk()) return { error: 'auth' };
  const prev = prevVersion(), unit = `hama-rollback@${ME}.service`;
  await run('systemctl', ['start', unit], 180000);
  if (version() === prev) return { ok: true };
  const code = parseInt(await run('systemctl', ['show', '-p', 'ExecMainStatus', '--value', unit]) || '', 10);
  if (code === 10) { authAt = 0; return { error: 'auth' }; }
  return { error: 'fail' };
}

// Masaüstü sorunsuz açıldı: güncelleme sonrası geri dönme gerekmez.
function healthy() {
  const f = path.join(HAMA_DIR, 'state', `ok-${version()}`);
  // Developer katmanı bu işareti göremezse her üç açılışta bir kendini sıfırlar (initramfs, hama-dev)
  if (devMode()) try { fs.writeFileSync(path.join(HAMA_DIR, 'state', 'dev-ok'), ''); } catch { /* */ }
  // Başka bir kullanıcı daha önce yazdıysa dosya onundur (yazılamaz) ama işaret yerinde
  try { fs.writeFileSync(f, new Date().toISOString()); return true; } catch { return fs.existsSync(f); }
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
function kbIds() {
  const u = readKV(path.join(CONF, 'keyboard'));
  const sys = readKV('/etc/default/keyboard');
  const ls = (u.XKB_DEFAULT_LAYOUT || sys.XKBLAYOUT || 'us').split(','), vs = (u.XKB_DEFAULT_VARIANT || sys.XKBVARIANT || '').split(',');
  return ls.slice(0, 2).map((l, i) => Object.keys(LAYOUTS).find((k) => LAYOUTS[k][0] === l && LAYOUTS[k][1] === (vs[i] || '')) || (i ? '' : 'us'));
}
function keyboard() { return kbIds()[0]; }
// İkinci düzen (Super+Boşluk ile geçilir); yoksa boş
function keyboard2() { return kbIds()[1] || ''; }
function profile() { try { return JSON.parse(fs.readFileSync(path.join(CONF, 'profile.json'), 'utf8')); } catch { return null; } }

// Klavye: kullanıcının ayarı (oturum açılırken cage'e verilir) + sistem geneli (konsol, kurulu sistem)
async function setKeyboard(id, id2) {
  const l = LAYOUTS[id];
  if (!l) return false;
  const l2 = id2 && id2 !== id ? LAYOUTS[id2] : null;
  const lay = l2 ? `${l[0]},${l2[0]}` : l[0], vari = l2 ? `${l[1]},${l2[1]}` : l[1], opt = l2 ? 'grp:win_space_toggle' : '';
  fs.mkdirSync(CONF, { recursive: true });
  fs.writeFileSync(path.join(CONF, 'keyboard'), `XKB_DEFAULT_LAYOUT=${lay}\nXKB_DEFAULT_VARIANT=${vari}\nXKB_DEFAULT_OPTIONS=${opt}\n`);
  if (!isLive()) await run('localectl', ['set-x11-keymap', lay, '', vari, opt], 10000);
  return true;
}
// Sistem dili: sonraki oturumda geçerli olur
async function setLocale(lang) {
  if (!['tr', 'en'].includes(lang)) return false;
  const loc = lang === 'tr' ? 'tr_TR.UTF-8' : 'en_US.UTF-8';
  fs.mkdirSync(CONF, { recursive: true });
  fs.writeFileSync(path.join(CONF, 'locale'), `LANG=${loc}\n`);
  if (!isLive()) await run('localectl', ['set-locale', `LANG=${loc}`], 10000);
  return true;
}

// ---------------- Saat dilimi ----------------
function timezone() {
  try { return fs.readlinkSync('/etc/localtime').replace(/^.*zoneinfo\//, ''); } catch {}
  // /etc/localtime bağlantı değil de dosya olarak kopyalandıysa
  try { const t = fs.readFileSync('/etc/timezone', 'utf8').trim(); if (validTz(t)) return t; } catch {}
  return 'UTC';
}
const validTz = (tz) => typeof tz === 'string' && /^[A-Za-z_]+(\/[A-Za-z0-9_+-]+){0,2}$/.test(tz) && fs.existsSync('/usr/share/zoneinfo/' + tz);
async function setTimezone(tz) {
  if (!validTz(tz)) return false;
  if (timezone() === tz) return true;
  // Yönetici timedated ile değiştirir; olmazsa (yönetici değil, timedated yanıt vermedi) hama-tz@ servisi (masaüstündeki herkes)
  if ((await run('timedatectl', ['--no-ask-password', 'set-timezone', tz], 10000)) !== null && timezone() === tz) return true;
  const inst = tz.split('/').map((p) => p.replace(/[^A-Za-z0-9_]/g, (c) => '\\x' + c.charCodeAt(0).toString(16).padStart(2, '0'))).join('-');
  await run('systemctl', ['--no-ask-password', 'start', `hama-tz@${inst}.service`], 20000);
  return timezone() === tz;
}

// ---------------- Sistem raporu (sorun bulmak için) ----------------
async function report() {
  const sh = async (title, cmd, args, n = 12) => { const o = await run(cmd, args, 6000); return `## ${title}\n${o === null ? '(çalıştırılamadı)' : o.trim().split('\n').slice(0, n).join('\n')}\n`; };
  const rd = (f) => { try { return fs.readFileSync(f, 'utf8').trim(); } catch { return '-'; } };
  // Büyüyebilen kayıt dosyalarının yalnızca sonu okunur (tamamı belleğe alınırsa sistem kilitlenir)
  const tail = (f, n) => { let fd; try { fd = fs.openSync(f, 'r'); const sz = fs.fstatSync(fd).size; const len = Math.min(sz, n); const b = Buffer.alloc(len); fs.readSync(fd, b, 0, len, sz - len); return b.toString('utf8').trim(); } catch { return '-'; } finally { if (fd !== undefined) try { fs.closeSync(fd); } catch { /* */ } } };
  const leds = (cls) => listDir(`/sys/class/${cls}`).map((n) => {
    const i = ledInfo(cls, n); let w = 'yazılamaz'; try { fs.accessSync(`/sys/class/${cls}/${n}/brightness`, fs.constants.W_OK); w = 'yazılabilir'; } catch { /* */ }
    return i ? `${n}: ${i.cur}/${i.max} (%${i.pct}) ${w}` : `${n}: okunamadı`; }).join('\n') || '(yok)';
  const sid = process.env.XDG_SESSION_ID || 'auto';
  const parts = [
    `Hama OS ${version()}  ${isLive() ? '(canlı USB)' : '(diske kurulu)'}  ${new Date().toISOString()}`,
    `Bilgisayar: ${rd('/sys/class/dmi/id/sys_vendor')} ${rd('/sys/class/dmi/id/product_name')}  Çekirdek: ${os.release()}`,
    `Kullanıcı: ${os.userInfo().username}  XDG_RUNTIME_DIR=${process.env.XDG_RUNTIME_DIR || '-'}  oturum=${sid}`,
    `Ekran sunucusu: ${(() => { try { return fs.readFileSync(`/proc/${process.ppid}/comm`, 'utf8').trim(); } catch { return '-'; } })()}`,
    `Dil: ${process.env.LANG || '-'}  Klavye: ${keyboard()}  Saat dilimi: ${timezone()}\n`,
    await sh('Gruplar', 'id', []),
    await sh('Oturum (logind)', 'loginctl', ['show-session', sid, '-p', 'Active', '-p', 'Seat', '-p', 'Type', '-p', 'Remote']),
    `## Ekran parlaklığı (seçilen: ${(screenDevice() || {}).name || 'yok'})\n${leds('backlight')}\n`,
    `## Işıklar (klavye ışığı: ${(kbdDevice() || {}).name || 'yok'})\n${leds('leds')}\n`,
    await sh('Ses (wpctl)', 'wpctl', ['status'], 30),
    await sh('Ses kartları', 'aplay', ['-l']),
    await sh('Ağ', 'nmcli', ['-t', '-f', 'DEVICE,TYPE,STATE,CONNECTION', 'device']),
    await sh('İnternet (NetworkManager)', 'nmcli', ['-t', '-f', 'STATE,CONNECTIVITY', 'general']),
    `## DNS\nresolv.conf -> ${(() => { try { return fs.readlinkSync('/etc/resolv.conf'); } catch { return fs.existsSync('/etc/resolv.conf') ? 'dosya' : 'YOK'; } })()}\n${(rd('/etc/resolv.conf').match(/^nameserver .*$/gm) || ['(nameserver yok)']).join('\n')}\n`,
    `## Ağ sürücüleri\n${listDir('/sys/class/net').map((n) => { let d = '-'; try { d = path.basename(fs.readlinkSync(`/sys/class/net/${n}/device/driver`)); } catch { /* */ } return `${n}: ${d}`; }).join('\n')}\n`,
    await sh('Radyolar (rfkill)', 'rfkill', ['list']),
    `## Pil\n${listDir('/sys/class/power_supply').map((n) => `${n}: ${rd(`/sys/class/power_supply/${n}/type`)} ${rd(`/sys/class/power_supply/${n}/status`)} ${rd(`/sys/class/power_supply/${n}/capacity`)}`).join('\n') || '(yok)'}\n`,
    `## Ekran ölçeği\nşu an: ${process.env.HAMA_SCALE || '1'}  otomatik: ${autoScale || '-'}\n${listDir('/sys/class/drm').filter((n) => /-/.test(n) && rd(`/sys/class/drm/${n}/status`) === 'connected').map((n) => `${n}: ${rd(`/sys/class/drm/${n}/modes`).split('\n')[0]}`).join('\n')}\n`,
    `## Ekran kartı${global.hamaGpu && global.hamaGpu().safe ? ' (güvenli mod: hızlandırma bayrakları kapalı)' : ''}\n${(() => { try { return Object.entries(global.hamaGpu().status).map(([k, v]) => `${k}: ${v}`).join('\n'); } catch { return '(okunamadı)'; } })()}\n`,
    `## Fn tuşları\nokunan aygıtlar: ${((global.hamaInput || {}).watching || []).join(', ') || '(yok)'}\nson tuşlar: ${((global.hamaInput || {}).last || []).join(' ') || '(yok)'}\n`,
    `## Giriş aygıtları\n${(rd('/proc/bus/input/devices').match(/^N: Name=.*$/gm) || []).map((x) => x.slice(8)).join('\n')}\n`,
    `## Giriş denetimi\ntouchpad görünüyor mu: ${/touchpad/i.test(rd('/proc/bus/input/devices')) ? 'evet' : 'HAYIR'}\ni2c/ACPI aygıtları: ${[...listDir('/sys/bus/i2c/devices'), ...listDir('/sys/bus/acpi/devices').filter((n) => /GXTP|ELAN|SYNA|ALPS|MSFT0001|PNP0C50|DLL\d|^LEN\d{4}:/i.test(n))].join(' ') || '(yok)'}\ntouchpad sürücüsü: ${listDir('/sys/bus/hid/devices').filter((n) => /27C6|GXTP/i.test(n)).map((n) => { let d = '-'; try { d = path.basename(fs.readlinkSync(`/sys/bus/hid/devices/${n}/driver`)); } catch { /* */ } return `${n}=${d}`; }).join(' ') || '-'}\nonarım kaydı:\n${tail('/var/log/hama-input-fix.log', 2048) || '(yok)'}\n`,
    `## Giriş: kesmeler ve libinput uyarıları\nkesmeler (i2c/touchpad):\n${rd('/proc/interrupts').split('\n').filter((l) => /i2c|GXTP|designware|ELAN|idma64/i.test(l)).map((l) => l.replace(/\s+/g, ' ').trim()).slice(0, 8).join('\n') || '(yok)'}\nlibinput uyarıları (masaüstü kaydından):\n${tail(path.join(HOME, '.cache', 'hama-session.log'), 524288).split('\n').filter((l) => /libinput|lagging|jump|palm|kernel bug|firmware/i.test(l)).slice(-15).join('\n') || '(yok)'}\n`,
    await (async () => { const o = await run('journalctl', ['-k', '-b', '--no-pager', '-o', 'short-monotonic'], 8000); return `## Giriş ile ilgili çekirdek kayıtları\n${o === null ? '(okunamadı)' : (o.split('\n').filter((l) => /i2c_hid|hid-multitouch|GXTP|psmouse|synaptics|elan|libinput|input:.*(touchpad|mouse)|usb .*(reset|disconnect|error)/i.test(l)).slice(-25).join('\n') || '(yok)')}\n`; })(),
    // Donma olursa sebebi: çekirdeğin çökerken yazdıkları (hama-saglam) ve önceki açılış
    `## Kara kutu: çekirdeğin çökerken yazdıkları\n${rd('/var/lib/hama/kara-kutu.txt').split('\n').slice(1).join('\n').trim().slice(0, 24000) || '(kayıt yok)'}\n`,
    `## Uyku kaydı (${rd('/sys/power/mem_sleep')})\n${tail('/var/lib/hama/uyku.log', 4000).split('\n').slice(-30).join('\n')}\nuyandırabilenler: ${rd('/proc/acpi/wakeup').split('\n').filter((l) => /\*enabled/.test(l)).map((l) => l.split(/\s/)[0]).join(' ') || '-'}\n`,
    `## Uykudan uyanınca görüntü\n${tail(path.join(HOME, '.cache', 'hama-uyku.txt'), 6000).split('\n').slice(-28).join('\n') || '(kayıt yok)'}\n`,
    // Uykudan sonra çöktüyse: uyku ve sürücü hatalarıyla ilgili çekirdek satırları, önceki ve şimdiki açılıştan
    await (async () => { let t = '## Uyku ve çekirdek hataları\n'; for (const b of ['-3', '-2', '-1', '0']) { const o = await run('journalctl', ['-k', '-b', b, '-n', '6000', '--no-pager', '-o', 'short-monotonic'], 8000); t += `${b === '0' ? 'bu açılış' : `önceki açılış ${b}`}:\n${o === null ? '(okunamadı)' : o.split('\n').filter((l) => /PM: |ACPI: PM|BUG|Oops|WARNING|RIP:|Call Trace|panic|soft lockup|hung task|\bwl_|i915.*(ERROR|hang|reset)|ata\d.*(error|fail|reset)/i.test(l)).slice(-40).join('\n') || '(yok)'}\n`; } return t; })(),
    `## Hata olunca yeniden başlatma\n${['panic', 'panic_on_oops', 'softlockup_panic', 'hardlockup_panic'].map((k) => `${k}=${rd('/proc/sys/kernel/' + k)}`).join(' ')}\n`,
    `## Disk\n${listDir('/sys/block').filter((n) => !/^(loop|ram|zram)/.test(n)).map((n) => `${n}: ${rd(`/sys/block/${n}/device/model`).trim()} ${rd(`/sys/block/${n}/device/rev`).trim()} (${rd(`/sys/block/${n}/queue/rotational`).trim() === '0' ? 'SSD' : 'HDD'})`).join('\n')}\n`,
    await (async () => { const o = await run('lspci', ['-nnk'], 8000); return `## Aygıtlar (ekran, disk, ağ)\n${o === null ? '(okunamadı)' : o.split(/\n(?=\S)/).filter((b) => /VGA|3D|Display|SATA|Non-Volatile|Network|Ethernet/i.test(b.split('\n')[0])).join('\n').trim()}\n`; })(),
    await sh('Son açılışlar', 'journalctl', ['--list-boots', '-n', '5', '--no-pager'], 6),
    await sh('Önceki açılış: hatalar', 'journalctl', ['-b', '-1', '-p', 'err', '-n', '30', '--no-pager', '-o', 'short-monotonic'], 30),
    await sh('Önceki açılış: son satırlar (düzgün kapandı mı)', 'journalctl', ['-b', '-1', '-n', '12', '--no-pager', '-o', 'short-monotonic'], 12),
    `## Bellek\n${rd('/proc/meminfo').split('\n').filter((l) => /^(MemTotal|MemAvailable|SwapTotal|SwapFree):/.test(l)).join('\n')}\n`,
    await sh('Bellek yöneticisi', 'journalctl', ['-u', 'hama-ram', '-n', '40', '--no-pager', '-o', 'short'], 40),
    await sh('Son hatalar', 'journalctl', ['-b', '-p', 'err', '-n', '15', '--no-pager', '-o', 'short-monotonic'], 15),
    `## Performans (dakikada bir, son 45)\n${(() => { try { return fs.readFileSync(global.hamaPerfFile, 'utf8').trim().split('\n').slice(-45).join('\n'); } catch { return '(henüz yok)'; } })()}\n`,
    `## Ekran sunucusu (çizici ve kare süreleri)\n${rd(path.join(HOME, '.cache', 'hama-comp.txt'))}\n`,
    await sh('Ekran sunucusu süreci', 'ps', ['-o', 'pid,etime,args', '-C', 'hama-comp,cage,hama-cage'], 5),
    `## Masaüstü kaydı (boyut ${(() => { try { return (fs.statSync(path.join(HOME, '.cache', 'hama-session.log')).size / 1048576).toFixed(1) + ' MB'; } catch { return '-'; } })()}, son satırlar)\n${tail(path.join(HOME, '.cache', 'hama-session.log'), 65536).split('\n').filter((l) => !/Could not resolve keysym|xkbcomp|dbus|Fontconfig/i.test(l)).slice(-30).join('\n')}\n`,
  ];
  const text = parts.join('\n');
  const file = path.join(HOME, 'hama-rapor.txt');
  try { fs.writeFileSync(file, text); } catch { /* yoksay */ }
  return { text, file };
}

// ---------------- Fare ve touchpad (cage'e yüklenen libhama-input.so okur) ----------------
const INPUT_DEF = { tap: 1, natural_tp: 1, dwt: 1, clickfinger: -1, natural_mouse: 0, left_handed: 0, speed_tp: 0, speed_mouse: 0 };
function inputDevices() {
  let txt = ''; try { txt = fs.readFileSync('/proc/bus/input/devices', 'utf8'); } catch { /* yok */ }
  let touchpad = false, mouse = false;
  for (const b of txt.split(/\n\s*\n/)) {
    const name = (b.match(/^N: Name="(.*)"$/m) || [])[1] || '', h = (b.match(/^H: Handlers=(.*)$/m) || [])[1] || '';
    if (!/\bmouse\d/.test(h)) continue;
    if (/touchpad|trackpad|synaptics|bcm5974|glidepoint/i.test(name) || /(elan|alps).*(touch|pad)/i.test(name)) touchpad = true; else mouse = true;
  }
  return { touchpad, mouse };
}
function inputGet() {
  const c = { ...INPUT_DEF };
  try {
    for (const l of fs.readFileSync(path.join(CONF, 'input'), 'utf8').split('\n')) {
      const m = l.match(/^(\w+)=(-?[\d.]+)$/); if (m && m[1] in c) c[m[1]] = parseFloat(m[2]);
    }
  } catch { /* henüz ayar yok */ }
  return { cfg: c, ...inputDevices(), active: process.env.HAMA_INPUT_SHIM === '1' };
}
function inputSet(o) {
  if (!o || typeof o !== 'object') return false;
  const c = inputGet().cfg;
  for (const k of Object.keys(INPUT_DEF)) {
    if (!(k in o)) continue; const v = Number(o[k]); if (!Number.isFinite(v)) continue;
    c[k] = k.startsWith('speed_') ? Math.max(-1, Math.min(1, Math.round(v * 100) / 100)) : k === 'clickfinger' ? (v > 0 ? 1 : v < 0 ? -1 : 0) : (v ? 1 : 0);
  }
  try {
    fs.mkdirSync(CONF, { recursive: true });
    const f = path.join(CONF, 'input');
    fs.writeFileSync(f + '.tmp', Object.entries(c).map(([k, v]) => `${k}=${v}`).join('\n') + '\n'); fs.renameSync(f + '.tmp', f);
    return true;
  } catch { return false; }
}

// ---------------- Çizim tableti ----------------
// hama-comp / hama-cage bu dosyayı kalem yaklaştıkça yeniden okur; yeniden başlatma gerekmez.
const TABLET_DEF = { mode: 'pen', left: 0, ratio: 0, curve: 1, output: '' };
function keyBit(hex, bit) {
  const w = (hex || '').trim().split(/\s+/).reverse(), i = Math.floor(bit / 64);
  if (i >= w.length) return false;
  try { return (BigInt('0x' + w[i]) >> BigInt(bit % 64)) & 1n ? true : false; } catch { return false; }
}
function tabletDevices() {
  let txt = ''; try { txt = fs.readFileSync('/proc/bus/input/devices', 'utf8'); } catch { /* yok */ }
  const out = [];
  for (const b of txt.split(/\n\s*\n/)) {
    const name = (b.match(/^N: Name="(.*)"$/m) || [])[1] || '', key = (b.match(/^B: KEY=(.*)$/m) || [])[1] || '';
    // BTN_TOOL_PEN (0x140): kalemli tablet ya da kalemli dokunmatik ekran
    if (keyBit(key, 0x140) && !/\b(Pad|Finger|Touch)\b$/i.test(name)) out.push(name.replace(/\s+(Pen|Stylus)( \(\d+\))?$/i, '').trim() || name);
  }
  return [...new Set(out)];
}
function drmOutputs() {
  const r = [];
  try {
    for (const d of fs.readdirSync('/sys/class/drm')) {
      const m = d.match(/^card\d+-(.+)$/); if (!m) continue;
      try { if (fs.readFileSync(`/sys/class/drm/${d}/status`, 'utf8').trim() === 'connected') r.push(m[1]); } catch { /* yok */ }
    }
  } catch { /* yok */ }
  return [...new Set(r)].sort();
}
function tabletGet() {
  const c = { ...TABLET_DEF };
  try {
    for (const l of fs.readFileSync(path.join(CONF, 'tablet'), 'utf8').split('\n')) {
      const m = l.match(/^(\w+)=(.*)$/); if (!m || !(m[1] in c)) continue;
      c[m[1]] = typeof TABLET_DEF[m[1]] === 'number' ? (parseFloat(m[2]) || 0) : m[2].trim();
    }
  } catch { /* henüz ayar yok */ }
  let shim = false; try { shim = /^hama-(cage|comp)$/.test(fs.readFileSync(`/proc/${process.ppid}/comm`, 'utf8').trim()); } catch { /* yok */ }
  return { cfg: c, devices: tabletDevices(), outputs: drmOutputs(), active: shim };
}
function tabletSet(o) {
  if (!o || typeof o !== 'object') return false;
  const c = tabletGet().cfg;
  if (o.mode === 'pen' || o.mode === 'mouse') c.mode = o.mode;
  for (const k of ['left', 'ratio']) if (k in o) c[k] = o[k] ? 1 : 0;
  if ('curve' in o) { const v = Number(o.curve); if (Number.isFinite(v)) c.curve = Math.max(0.3, Math.min(3, Math.round(v * 100) / 100)); }
  if ('output' in o) c.output = /^[\w.-]{0,60}$/.test(String(o.output)) ? String(o.output) : '';
  try {
    fs.mkdirSync(CONF, { recursive: true });
    const f = path.join(CONF, 'tablet');
    fs.writeFileSync(f + '.tmp', Object.entries(c).map(([k, v]) => `${k}=${v}`).join('\n') + '\n'); fs.renameSync(f + '.tmp', f);
    return true;
  } catch { return false; }
}

// ---------------- Sistem izleyici ----------------
let cpuPrev = null, netPrev = null;
function cpuPct() {
  try {
    const l = fs.readFileSync('/proc/stat', 'utf8').split('\n')[0].trim().split(/\s+/).slice(1).map(Number);
    const idle = l[3] + (l[4] || 0), total = l.reduce((a, b) => a + b, 0);
    const prev = cpuPrev; cpuPrev = { idle, total };
    if (!prev || total === prev.total) return null;
    return Math.max(0, Math.min(100, 100 * (1 - (idle - prev.idle) / (total - prev.total))));
  } catch { return null; }
}
function memInfo() {
  try {
    const m = {}; for (const l of fs.readFileSync('/proc/meminfo', 'utf8').split('\n')) { const x = l.match(/^(\w+):\s+(\d+)/); if (x) m[x[1]] = +x[2] * 1024; }
    return { total: m.MemTotal || 0, used: (m.MemTotal || 0) - (m.MemAvailable || 0), swapTotal: m.SwapTotal || 0, swapUsed: (m.SwapTotal || 0) - (m.SwapFree || 0) };
  } catch { return null; }
}
function netRate() {
  try {
    let rx = 0, tx = 0;
    for (const l of fs.readFileSync('/proc/net/dev', 'utf8').split('\n').slice(2)) {
      const x = l.trim().split(/[:\s]+/); if (!x[0] || x[0] === 'lo') continue; rx += +x[1] || 0; tx += +x[9] || 0;
    }
    const now = Date.now(), prev = netPrev; netPrev = { rx, tx, now };
    if (!prev || now === prev.now) return { down: 0, up: 0 };
    const dt = (now - prev.now) / 1000; return { down: Math.max(0, (rx - prev.rx) / dt), up: Math.max(0, (tx - prev.tx) / dt) };
  } catch { return null; }
}
function tempC() {
  let best = null;
  try {
    for (const n of fs.readdirSync('/sys/class/thermal')) {
      if (!n.startsWith('thermal_zone')) continue;
      let type = ''; try { type = fs.readFileSync(`/sys/class/thermal/${n}/type`, 'utf8').trim(); } catch { /* yok */ }
      const t = parseInt(fs.readFileSync(`/sys/class/thermal/${n}/temp`, 'utf8'), 10) / 1000;
      if (!Number.isFinite(t) || t <= 0 || t > 125) continue;
      if (type === 'x86_pkg_temp') return t;
      if (best === null || t > best) best = t;
    }
  } catch { /* sensör yok */ }
  return best;
}
function resources() {
  let disk = null;
  try { const f = fs.statfsSync('/'); disk = { total: f.blocks * f.bsize, used: (f.blocks - f.bfree) * f.bsize }; } catch { /* yok */ }
  let up = null; try { up = parseFloat(fs.readFileSync('/proc/uptime', 'utf8')); } catch { /* yok */ }
  return { cpu: cpuPct(), cores: os.cpus().length, cpuName: (os.cpus()[0] || {}).model || '', mem: memInfo(), disk, net: netRate(), temp: tempC(), uptime: up, ...battery() };
}

// ---------------- Dosyalar (sadece ev klasörü) ----------------
async function userDirs() {
  const keys = { DESKTOP: 'Masaüstü', DOCUMENTS: 'Belgeler', DOWNLOAD: 'İndirilenler', PICTURES: 'Resimler', MUSIC: 'Müzik', VIDEOS: 'Videolar' };
  const out = { home: HOME };
  for (const k of Object.keys(keys)) {
    const o = await run('xdg-user-dir', [k]);
    const p = o && o.trim();
    out[k.toLowerCase()] = p && p !== HOME ? p : path.join(HOME, keys[k]);
  }
  out.trash = path.join(HOME, '.local/share/Trash/files');
  return out;
}
// Yol her zaman ev klasörünün ya da takılı USB belleklerin (/media/<kullanıcı>/...) içinde kalmalı (sembolik bağlar çözülerek)
const MEDIA = path.join('/media', os.userInfo().username);
function inHome(p) {
  if (typeof p !== 'string' || !p) return null;
  const abs = path.resolve(HOME, p);
  let real = abs;
  try { real = fs.realpathSync(abs); } catch { try { real = path.join(fs.realpathSync(path.dirname(abs)), path.basename(abs)); } catch { return null; } }
  const home = fs.realpathSync(HOME);
  if (real === home || real.startsWith(home + path.sep)) return real;
  // USB: /media/<kullanıcı>/<bellek>/... (kökün kendisi değil)
  if (real.startsWith(MEDIA + path.sep) && real.slice(MEDIA.length + 1)) return real;
  return null;
}
// Bir USB belleğin bağlama noktası (yeniden adlandırma ve çöpe atma yapılamaz)
const isMediaRoot = (f) => path.dirname(f) === MEDIA;

// ---------------- USB bellekler ----------------
const FS_OK = /^(vfat|exfat|ntfs|ext2|ext3|ext4|btrfs|xfs)$/;
const LIVE_MP = /^\/(cdrom|rofs|isodevice|run\/live|boot|$)/;
async function drives() {
  const o = await run('lsblk', ['-J', '-b', '-o', 'NAME,TYPE,TRAN,RM,HOTPLUG,SIZE,LABEL,FSTYPE,MOUNTPOINT,MODEL']);
  if (!o) return [];
  let j; try { j = JSON.parse(o); } catch { return []; }
  const yes = (v) => v === true || v === '1' || v === 1;
  const out = [];
  for (const d of j.blockdevices || []) {
    if (d.type !== 'disk') continue;
    const removable = d.tran === 'usb' || yes(d.rm) || yes(d.hotplug) || /^mmcblk/.test(d.name);
    if (!removable) continue;
    const parts = d.children && d.children.length ? d.children : [d];
    const all = [d, ...(d.children || [])];
    // Sistemin kendisinin açıldığı USB (canlı oturum) listelenmez
    if (all.some((x) => x.mountpoint && (LIVE_MP.test(x.mountpoint) || !x.mountpoint.startsWith('/media/')))) continue;
    const model = (d.model || '').trim(), n0 = out.length;
    for (const x of parts) {
      if (!FS_OK.test(x.fstype || '')) continue;
      const size = Number(x.size) || 0;
      out.push({ dev: x.name, label: (x.label || '').trim() || model || 'USB bellek', size, fstype: x.fstype, mount: x.mountpoint || null, disk: d.name });
    }
    // Biçimlendirilmemiş ya da ISO yazılmış bellek: açılamaz ama görünür ki yeniden biçimlendirilebilsin
    if (out.length === n0 && Number(d.size) > 0) out.push({ dev: d.name, label: model || 'USB bellek', size: Number(d.size), fstype: '', mount: null, disk: d.name, raw: true });
  }
  return out;
}
async function driveOp(op, dev) {
  if (!/^(mount|umount)$/.test(op) || typeof dev !== 'string' || !/^[a-z0-9]+$/.test(dev)) return { ok: false };
  const list = await drives();
  if (!list.some((x) => x.dev === dev)) return { ok: false };
  const ok = (await run('systemctl', ['start', `hama-${op}@${dev}.service`], 30000)) !== null;
  const after = (await drives()).find((x) => x.dev === dev);
  if (op === 'mount') return after && after.mount ? { ok: true, mount: after.mount } : { ok: false };
  return { ok: ok && !(after && after.mount) };
}
// ---------------- Diskler sayfası: doluluk, biçimlendirme, ISO yazdırma ----------------
// Silen işi root betiği yapar (hama-disk@<kullanıcı>); diskin çıkarılabilir, boşta ve sorulan disk olduğunu o yeniden denetler.
async function diskList() {
  const o = await run('lsblk', ['-J', '-b', '-o', 'NAME,TYPE,TRAN,RM,RO,SIZE,LABEL,FSTYPE,MOUNTPOINTS,MODEL,VENDOR']);
  const use = (m) => { try { const f = fs.statfsSync(m); return { total: f.blocks * f.bsize, free: f.bavail * f.bsize }; } catch { return {}; } };
  const root = { ...use('/'), home: HOME };
  try { if (fs.statSync('/').dev !== fs.statSync(HOME).dev) root.homeUse = use(HOME); } catch { /* aynı disk say */ }
  const out = { root, usb: [] };
  let j; try { j = JSON.parse(o || '{}'); } catch { return out; }
  const yes = (v) => v === true || v === '1' || v === 1;
  for (const d of j.blockdevices || []) {
    if (d.type !== 'disk' || !/^(sd[a-z]{1,3}|mmcblk\d{1,3})$/.test(d.name) || !(Number(d.size) > 0)) continue;
    if (/^mmc/.test(d.name)) { let t = ''; try { t = fs.readFileSync(`/sys/block/${d.name}/device/type`, 'utf8').trim(); } catch { /* bilinmiyor */ } if (t !== 'SD') continue; } else if (d.tran !== 'usb' && !yes(d.rm)) continue;
    const all = []; const walk = (x) => { all.push(x); (x.children || []).forEach(walk); }; walk(d);
    const mps = (x) => (x.mountpoints || []).filter(Boolean);
    if (all.some((x) => mps(x).some((m) => !m.startsWith('/media/')))) continue; // sistemin kendi diski
    const parts = (d.children && d.children.length ? d.children : [d]).filter((x) => FS_OK.test(x.fstype || '')).map((x) => {
      const m = mps(x)[0] || null, u = m ? use(m) : {};
      return { dev: x.name, label: (x.label || '').trim(), fs: x.fstype, size: Number(x.size) || 0, mount: m, free: u.free };
    });
    const name = [(d.vendor || '').trim(), (d.model || '').trim()].filter(Boolean).join(' ').replace(/_/g, ' ');
    const iso = all.find((x) => x.fstype === 'iso9660');
    out.usb.push({ disk: d.name, name: name || (/^mmc/.test(d.name) ? 'SD kart' : 'USB bellek'), sd: /^mmc/.test(d.name), size: Number(d.size), ro: yes(d.ro), parts, count: (d.children || []).length, iso: iso ? (iso.label || 'ISO').trim() : '' });
  }
  return out;
}
async function diskIdent(disk) {
  const d = (await diskList()).usb.find((x) => x.disk === disk); if (!d) return null;
  const p = await run('udevadm', ['info', '-q', 'property', '-n', `/dev/${disk}`]) || '', m = /^ID_SERIAL=(.*)$/m.exec(p);
  return `${d.size}:${(m ? m[1] : '').replace(/[^A-Za-z0-9._-]/g, '')}`;
}
const diskRun = () => process.env.XDG_RUNTIME_DIR || `/run/user/${os.userInfo().uid}`;
const diskUnit = () => `hama-disk@${ME}.service`;
let diskNo = '';
async function diskStart(op, disk, a, b) {
  if (!['format', 'iso'].includes(op) || !/^[a-z0-9]{1,16}$/.test(String(disk))) return { error: 'istek' };
  if (!isLive() && !authOk()) return { error: 'auth' };
  if ((await diskStatus()).state === 'run') return { error: 'mesgul' };
  const id = await diskIdent(disk); if (!id) return { error: 'disk' };
  if (op === 'iso') { b = inHome(a); if (!b) return { error: 'dosya' }; a = b; b = ''; } else if (!['exfat', 'vfat', 'ntfs', 'ext4'].includes(a)) return { error: 'istek' };
  const file = path.join(diskRun(), 'hama-disk'), no = String(Date.now());
  const L = op === 'iso' ? [op, disk, id, b64(a), '', no] : [op, disk, id, a, b64(String(b || '').slice(0, 64)), no];
  try { fs.rmSync(file, { force: true }); fs.writeFileSync(file, L.join('\n') + '\n', { mode: 0o600, flag: 'wx' }); } catch { return { error: 'fail' }; }
  // İş uzun sürer: servis beklenmez, durumu /run/hama-disk/status.json'dan okunur
  if (await run('systemctl', ['start', '--no-block', diskUnit()], 15000) === null) { try { fs.rmSync(file, { force: true }); } catch { /* yok */ } return { error: 'fail' }; }
  diskNo = no; return { ok: true };
}
async function diskStatus() {
  let s = null; try { s = JSON.parse(fs.readFileSync('/run/hama-disk/status.json', 'utf8')); } catch { /* hiç çalışmadı */ }
  const mine = s && (!diskNo || s.no === diskNo);
  if (mine && s.state !== 'run') return s;
  const act = ((await run('systemctl', ['show', '-p', 'ActiveState', '--value', diskUnit()])) || '').trim();
  if (/^(activating|active|reloading)$/.test(act)) return mine ? s : { state: 'run', step: 'hazir', done: 0, total: 0 };
  if (!mine && !diskNo) return { state: 'none' };
  // Bu arada bitmiş olabilir: bir kez daha bakılır
  try { const t = JSON.parse(fs.readFileSync('/run/hama-disk/status.json', 'utf8')); if ((!diskNo || t.no === diskNo) && t.state !== 'run') return t; } catch { /* yok */ }
  return { state: 'error', err: 'fail', disk: s ? s.disk : '', op: s ? s.op : '' };
}
function diskCancel() { try { fs.writeFileSync(path.join(diskRun(), 'hama-disk-iptal'), ''); return true; } catch { return false; } }
// Doğrulama kodu (SHA-256): indirilen dosyanın sağlam olduğunu karşılaştırmak için
function fsHash(p) {
  const f = inHome(p); if (!f) return null;
  return new Promise((res) => {
    const h = require('crypto').createHash('sha256'), r = fs.createReadStream(f, { highWaterMark: 1 << 20 });
    r.on('data', (d) => h.update(d)); r.on('error', () => res(null)); r.on('end', () => res(h.digest('hex')));
  });
}
function fsList(dir, hidden) {
  const d = inHome(dir);
  if (!d) return { error: 'Bu klasöre erişilemez' };
  let names;
  try { names = fs.readdirSync(d); } catch (e) { return { error: e.code === 'ENOENT' ? 'Klasör bulunamadı' : 'Klasör açılamadı' }; }
  const T = path.join(HOME, '.local/share/Trash'), inTrash = d === path.join(T, 'files');
  const items = [];
  for (const n of names) {
    if (!hidden && n.startsWith('.')) continue;
    try {
      const full = path.join(d, n), ls = fs.lstatSync(full), st = ls.isSymbolicLink() ? fs.statSync(full) : ls;
      const it = { name: n, dir: st.isDirectory(), size: st.size, mtime: st.mtimeMs, ctime: st.birthtimeMs || undefined, mode: (st.mode & 0o777).toString(8), link: ls.isSymbolicLink() || undefined };
      // Çöpteki öğenin eski yeri ve silinme zamanı
      if (inTrash) { try { const inf = fs.readFileSync(path.join(T, 'info', n + '.trashinfo'), 'utf8'); const m = /^Path=(.*)$/m.exec(inf), t = /^DeletionDate=(.*)$/m.exec(inf); if (m) it.orig = decodeURI(m[1]); if (t) it.del = Date.parse(t[1]) || undefined; } catch { /* bilgi yok */ } }
      items.push(it);
    } catch { /* bozuk bağ */ }
  }
  items.sort((a, b) => (b.dir - a.dir) || a.name.localeCompare(b.name, 'tr'));
  let free = null; try { const f = fs.statfsSync(d); free = f.bavail * f.bsize; } catch { /* bilinmiyor */ }
  return { path: d, items, free };
}
const ownerName = (uid) => { try { const l = fs.readFileSync('/etc/passwd', 'utf8').split('\n').find((x) => x.split(':')[2] === String(uid)); return l ? l.split(':')[0] : String(uid); } catch { return String(uid); } };
// Özellikler: klasörün toplam boyutu ve içindeki öğe sayısı (süre ve öğe sınırlı)
async function fsInfo(p) {
  const f = inHome(p); if (!f) return null;
  try {
    const st = await fs.promises.stat(f);
    const o = { dir: st.isDirectory(), size: st.size, mtime: st.mtimeMs, ctime: st.birthtimeMs || st.ctimeMs, mode: (st.mode & 0o777).toString(8), files: 0, dirs: 0, partial: false };
    o.owner = ownerName(st.uid); try { if ((await fs.promises.lstat(p)).isSymbolicLink()) o.link = await fs.promises.readlink(p); } catch { /* bağ değil */ }
    if (!o.dir) return o;
    o.size = 0; const t0 = Date.now(); let stack = [f], n = 0;
    while (stack.length) {
      if (Date.now() - t0 > 2500 || n > 200000) { o.partial = true; break; }
      const d = stack.pop(); let ents;
      try { ents = await fs.promises.readdir(d, { withFileTypes: true }); } catch { continue; }
      for (const e of ents) {
        n++; const full = path.join(d, e.name);
        if (e.isDirectory()) { o.dirs++; stack.push(full); }
        else if (e.isFile()) { o.files++; try { o.size += (await fs.promises.stat(full)).size; } catch { /* yok */ } }
      }
    }
    return o;
  } catch { return null; }
}
// Izgara görünümünde resim küçük resimleri (büyük dosyalar atlanır)
function fsThumb(p, size) {
  const f = inHome(p); if (!f) return null;
  try {
    if (fs.statSync(f).size > 30e6) return null;
    const { nativeImage } = require('electron');
    const im = nativeImage.createFromPath(f); if (im.isEmpty()) return null;
    const s = im.getSize(), px = Math.max(32, Math.min(512, Number(size) || 160)), k = Math.min(1, px / Math.max(s.width, s.height));
    return (k < 1 ? im.resize({ width: Math.round(s.width * k), height: Math.round(s.height * k), quality: 'good' }) : im).toDataURL();
  } catch { return null; }
}
// Başlatıcı araması: ev klasöründe adı aranan metni içeren dosya ve klasörler (gizli klasörlere girilmez, süre sınırlı)
function fsSearch(q) {
  q = String(q || '').trim().toLocaleLowerCase('tr');
  if (q.length < 2) return [];
  const out = [], t0 = Date.now(), skip = new Set(['node_modules', 'snap', '__pycache__']);
  let queue = [fs.realpathSync(HOME)], dirs = 0;
  for (let depth = 0; depth < 7 && queue.length && out.length < 30; depth++) {
    const next = [];
    for (const d of queue) {
      if (Date.now() - t0 > 350 || ++dirs > 4000) { queue = []; break; }
      let ents; try { ents = fs.readdirSync(d, { withFileTypes: true }); } catch { continue; }
      for (const e of ents) {
        if (e.name.startsWith('.')) continue;
        const full = path.join(d, e.name), isDir = e.isDirectory();
        if (e.name.toLocaleLowerCase('tr').includes(q)) out.push({ path: full, name: e.name, dir: isDir });
        if (isDir && !e.isSymbolicLink() && !skip.has(e.name)) next.push(full);
      }
    }
    queue = next;
  }
  const rank = (x) => (x.name.toLocaleLowerCase('tr').startsWith(q) ? 0 : 1);
  return out.sort((a, b) => rank(a) - rank(b) || a.name.length - b.name.length).slice(0, 6);
}
const validName = (n) => typeof n === 'string' && n.trim() && n.length <= 200 && !/[\/\0]/.test(n) && n !== '.' && n !== '..';
function fsOp(op, a, b) {
  try {
    if (op === 'mkdir') { const d = inHome(a); if (!d || !validName(b)) return false; fs.mkdirSync(path.join(d, b.trim())); return true; }
    if (op === 'rename') { const f = inHome(a); if (!f || !validName(b) || f === fs.realpathSync(HOME) || isMediaRoot(f)) return false; const to = path.join(path.dirname(f), b.trim()); if (fs.existsSync(to)) return false; fs.renameSync(f, to); return true; }
    if (op === 'trash') {
      const f = inHome(a); if (!f || f === fs.realpathSync(HOME) || isMediaRoot(f)) return false;
      const T = path.join(HOME, '.local/share/Trash'); fs.mkdirSync(path.join(T, 'files'), { recursive: true }); fs.mkdirSync(path.join(T, 'info'), { recursive: true });
      let n = path.basename(f), i = 1; while (fs.existsSync(path.join(T, 'files', n))) n = `${path.basename(f)}.${i++}`;
      const info = (m) => fs.writeFileSync(path.join(T, 'info', m + '.trashinfo'), `[Trash Info]\nPath=${encodeURI(f)}\nDeletionDate=${new Date().toISOString().slice(0, 19)}\n`);
      // USB'den çöpe: farklı disk olduğu için kopyalanıp silinir (arka planda; büyük dosyada ekran donmasın)
      try { fs.renameSync(f, path.join(T, 'files', n)); } catch (e) {
        if (e.code !== 'EXDEV') throw e;
        return xRun(f, path.join(T, 'files'), n, { move: true }).then((m) => { info(m); return true; }, () => false);
      }
      info(n); return true;
    }
    if (op === 'newfile') { const d = inHome(a); if (!d || !validName(b)) return false; const to = path.join(d, b.trim()); if (fs.existsSync(to)) return false; fs.writeFileSync(to, ''); return true; }
    if (op === 'restore' || op === 'delete') {
      // Sadece çöpteki öğeler: geri yükle ya da kalıcı sil
      const T = path.join(HOME, '.local/share/Trash'), f = inHome(a);
      if (!f || path.dirname(f) !== path.join(fs.realpathSync(HOME), '.local/share/Trash/files')) return false;
      const info = path.join(T, 'info', path.basename(f) + '.trashinfo');
      if (op === 'delete') { fs.rmSync(f, { recursive: true, force: true }); fs.rmSync(info, { force: true }); return true; }
      let orig = null; try { const m = /^Path=(.*)$/m.exec(fs.readFileSync(info, 'utf8')); if (m) orig = decodeURI(m[1]); } catch { /* bilgi yok */ }
      let dir = orig && inHome(path.dirname(orig)); if (!dir || !fs.existsSync(dir)) dir = fs.realpathSync(HOME);
      const base = orig ? path.basename(orig) : path.basename(f), ext = fs.statSync(f).isDirectory() ? '' : path.extname(base), stem = path.basename(base, ext);
      let name = base, i = 2; while (fs.existsSync(path.join(dir, name))) name = `${stem} (${i++})${ext}`;
      try { fs.renameSync(f, path.join(dir, name)); } catch (e) {
        if (e.code !== 'EXDEV') throw e;
        return xRun(f, dir, base, { move: true, usb: dir.startsWith(MEDIA + path.sep) }).then(() => { fs.rmSync(info, { force: true }); return true; }, () => false);
      }
      fs.rmSync(info, { force: true });
      return true;
    }
    if (op === 'emptytrash') { const T = path.join(HOME, '.local/share/Trash'); fs.rmSync(path.join(T, 'files'), { recursive: true, force: true }); fs.rmSync(path.join(T, 'info'), { recursive: true, force: true }); return true; }
  } catch { return false; }
  return false;
}
// ---------------- Kopyalama ----------------
// Büyük dosyalar için parça parça kopyalama: ilerleme ve iptal. USB'de veri her 32 MB'ta gerçekten belleğe yazılır;
// yoksa gigabaytlarca veri RAM'de birikir, hem bilgisayar kasılır hem de "bitti" denince iş aslında bitmemiş olur.
// İş bitene kadar geçici adla durur, yarım dosya tam sanılmaz.
let xJob = null, xQ = Promise.resolve(), xN = 0;
const xErr = (code) => Object.assign(new Error(code), { code });
const xferStatus = () => (xJob ? { name: xJob.name, done: xJob.done, total: xJob.total, ms: Date.now() - xJob.t0, move: xJob.move } : null);
const xferCancel = () => { if (xJob) xJob.stop = true; return !!xJob; };
const FSM = { 0x4d44: 'vfat', 0x2011bab0: 'exfat' };
const fsType = async (d) => { try { const s = await fs.promises.statfs(d); return { t: FSM[s.type] || '', free: s.bavail * s.bsize }; } catch { return { t: '', free: Infinity }; } };
// FAT32 ve exFAT adda şunları kabul etmez: \ : * ? " < > | ile sondaki nokta ve boşluk
const fatName = (n) => n.replace(/[\\:*?"<>|\x00-\x1f]/g, '_').replace(/[. ]+$/, '') || '_';
const freeName = (dir, base, isDir) => { const ext = isDir ? '' : path.extname(base), stem = path.basename(base, ext); let n = base, i = 2; while (fs.existsSync(path.join(dir, n))) n = `${stem} (${i++})${ext}`; return n; };
async function xWalk(f, st, out) {
  if (st.isDirectory()) { out.push({ k: 'd', f, st, n: (await fs.promises.readdir(f)) }); for (const n of out[out.length - 1].n) { const p = path.join(f, n); await xWalk(p, await fs.promises.lstat(p), out); } }
  else if (st.isFile()) { out.size += st.size; out.max = Math.max(out.max, st.size); out.push({ k: 'f', f, st }); }
  else if (st.isSymbolicLink()) out.push({ k: 'l', f, st }); // soket, boru gibi özel dosyalar atlanır
  return out;
}
async function xFile(from, to, st, job) {
  const tmp = path.join(path.dirname(to), `.hama-kopya-${process.pid}-${++xN}`), P = fs.promises;
  const r = await P.open(from, 'r'); let w = null, pen = null;
  try {
    w = await P.open(tmp, 'wx', (st.mode & 0o777) | 0o600);
    const buf = Buffer.allocUnsafeSlow(4 << 20); let since = 0;
    for (;;) {
      if (job.stop) throw xErr('CANCEL');
      const { bytesRead: n } = await r.read(buf, 0, buf.length, null); if (!n) break;
      let o = 0; while (o < n) { const x = await w.write(buf, o, n - o, null); if (!x.bytesWritten) throw xErr('EIO'); o += x.bytesWritten; }
      job.done += n; since += n;
      // Belleğe yazılırken bir sonraki parça hazırlanır; en çok iki parça bekler
      if (job.usb && since >= 32 << 20) { since = 0; if (pen) await pen; pen = w.datasync(); pen.catch(() => {}); }
    }
    await w.utimes(st.atimeMs / 1000, st.mtimeMs / 1000).catch(() => {});
    if (pen) { await pen; pen = null; } if (job.usb) await w.sync();
    await w.close(); w = null;
    await P.rename(tmp, to);
  } catch (e) { if (pen) await pen.catch(() => {}); if (w) await w.close().catch(() => {}); await P.rm(tmp, { force: true }).catch(() => {}); throw e; }
  finally { await r.close().catch(() => {}); }
}
// f'yi dir içine name adıyla kopyalar; move ise bitince kaynağı siler. Oluşan adı döndürür.
async function xCopy(f, dir, base, { move, usb }) {
  const P = fs.promises, st = await P.stat(f), T = await fsType(dir), L = await xWalk(f, st, Object.assign([], { size: 0, max: 0 }));
  if (T.t === 'vfat' && L.max > 4294967295) throw xErr('EFBIG');
  if (L.size > T.free) throw xErr('ENOSPC');
  const nm = T.t ? fatName : (n) => n, name = freeName(dir, nm(base), st.isDirectory()), top = path.join(dir, name), map = new Map([[f, top]]);
  const job = { name, done: 0, total: L.size, t0: Date.now(), move, usb, stop: false }; let atla = 0; xJob = job;
  try {
    for (const x of L) {
      if (job.stop) throw xErr('CANCEL');
      let to = map.get(x.f); if (!to) { const d = map.get(path.dirname(x.f)); to = path.join(d, freeName(d, nm(path.basename(x.f)), x.k === 'd')); map.set(x.f, to); }
      if (x.k === 'd') await P.mkdir(to, { mode: (x.st.mode & 0o777) | 0o700 });
      else if (x.k === 'f') await xFile(x.f, to, x.st, job);
      else { try { await P.symlink(await P.readlink(x.f), to); } catch { atla++; } } // USB biçimleri bağlantı tutamaz
    }
    for (const x of L) if (x.k === 'd') await P.utimes(map.get(x.f), x.st.atimeMs / 1000, x.st.mtimeMs / 1000).catch(() => {});
    if (usb) { try { const h = await P.open(dir, 'r'); try { await h.sync(); } finally { await h.close(); } } catch { /* klasör eşitleme desteklenmiyor */ } }
  } catch (e) { await P.rm(top, { recursive: true, force: true }).catch(() => {}); throw e; } finally { xJob = null; }
  if (move && !atla) await P.rm(f, { recursive: true, force: true });
  return name;
}
// Aynı anda tek iş: ikinci kopyalama sırada bekler (USB'de de böylesi daha hızlı)
const xRun = (...a) => { const p = xQ.then(() => xCopy(...a)); xQ = p.catch(() => {}); return p; };
const xCode = (e) => ({ ENOSPC: 'space', EDQUOT: 'space', EACCES: 'perm', EPERM: 'perm', EROFS: 'perm', EFBIG: 'fat32', EIO: 'gitti', ENXIO: 'gitti', ENODEV: 'gitti', CANCEL: 'iptal' })[e && e.code] || 'fail';
// Sürükle-bırak: dosya/klasörü başka klasöre ya da USB'ye taşır veya kopyalar.
// mode 'auto': aynı diskteyse taşır, farklı diskteyse (ör. USB) kopyalar. Aynı adda öğe varsa "ad (2).uzantı" olur.
async function fsXfer(src, dstDir, mode) {
  const f = inHome(src), d = inHome(dstDir);
  if (!f || !d || !['move', 'copy', 'auto'].includes(mode)) return { error: 'invalid' };
  try {
    const sf = await fs.promises.stat(f), sd = await fs.promises.stat(d);
    if (!sd.isDirectory()) return { error: 'invalid' };
    if (path.dirname(f) === d && mode !== 'copy') return { error: 'same' };
    if (d === f || d.startsWith(f + path.sep)) return { error: 'inside' };
    const copy = mode === 'copy' || (mode === 'auto' && sf.dev !== sd.dev);
    if (!copy && (f === fs.realpathSync(HOME) || isMediaRoot(f))) return { error: 'invalid' };
    if (!copy) {
      const name = freeName(d, path.basename(f), sf.isDirectory());
      try { await fs.promises.rename(f, path.join(d, name)); return { ok: true, name, copied: false }; } catch (e) { if (e.code !== 'EXDEV') throw e; }
    }
    return { ok: true, name: await xRun(f, d, path.basename(f), { move: !copy, usb: d.startsWith(MEDIA + path.sep) }), copied: copy };
  } catch (e) { return { error: xCode(e) }; }
}
// Dosya içeriği: resimler (görüntüleyici) ve metin (düzenleyici); büyük dosyalar okunmaz
function fsRead(p, kind) {
  const f = inHome(p); if (!f) return null;
  try {
    const st = fs.statSync(f);
    if (kind === 'image') { if (st.size > 60e6) return null; const ext = path.extname(f).slice(1).toLowerCase().replace('jpg', 'jpeg'); return `data:image/${ext === 'svg' ? 'svg+xml' : ext};base64,` + fs.readFileSync(f).toString('base64'); }
    if (kind === 'text') { if (st.size > 2e6) return null; return fs.readFileSync(f, 'utf8'); }
    if (kind === 'binary') { if (st.size > 100e6) return null; return fs.readFileSync(f); }
  } catch { return null; }
  return null;
}
function fsWrite(p, data) {
  const f = inHome(p); if (!f) return false;
  const bin = data instanceof Uint8Array || Buffer.isBuffer(data);
  if (!bin && (typeof data !== 'string' || data.length > 20e6)) return false;
  if (bin && data.length > 200e6) return false;
  try { fs.writeFileSync(f, bin ? Buffer.from(data.buffer ? data : data) : data); return true; } catch { return false; }
}
// Ekran kaydı gibi parça parça yazılan dosyalar
function fsAppend(p, data) {
  if (typeof p !== 'string' || !(data instanceof Uint8Array || Buffer.isBuffer(data)) || data.length > 64e6) return false;
  // Klasör henüz yoksa (ilk kayıt) üst klasörü ev dizinindeyse oluşturulur
  const dir = path.dirname(path.resolve(HOME, p));
  if (!fs.existsSync(dir)) {
    let up = dir; while (!fs.existsSync(up) && up !== path.dirname(up)) up = path.dirname(up);
    if (!inHome(up) || path.relative(HOME, dir).startsWith('..')) return false;
    try { fs.mkdirSync(dir, { recursive: true }); } catch { return false; }
  }
  const f = inHome(p); if (!f) return false;
  try { fs.appendFileSync(f, Buffer.from(data)); return true; } catch { return false; }
}
// ---------------- Bluetooth aygıtları ----------------
const MAC = /^([0-9A-F]{2}:){5}[0-9A-F]{2}$/i;
async function btDevices(scan) {
  if (scan) await run('bluetoothctl', ['--timeout', '8', 'scan', 'on'], 12000);
  const o = await run('bluetoothctl', ['devices']);
  const list = [];
  for (const l of (o || '').split('\n')) {
    const m = l.match(/^Device ((?:[0-9A-F]{2}:){5}[0-9A-F]{2}) (.+)$/i);
    if (!m) continue;
    const info = (await run('bluetoothctl', ['info', m[1]])) || '';
    list.push({ mac: m[1], name: m[2], icon: (info.match(/^\s*Icon: (\S+)/m) || [])[1] || '', paired: /Paired: yes/.test(info), connected: /Connected: yes/.test(info) });
  }
  return list.sort((a, b) => (b.connected - a.connected) || (b.paired - a.paired));
}
async function btAction(op, mac) {
  if (!MAC.test(String(mac))) return false;
  if (op === 'connect') {
    await run('bluetoothctl', ['--agent', 'NoInputNoOutput', 'pair', mac], 25000);
    await run('bluetoothctl', ['trust', mac]);
    return (await run('bluetoothctl', ['connect', mac], 20000)) !== null;
  }
  if (op === 'disconnect') return (await run('bluetoothctl', ['disconnect', mac], 10000)) !== null;
  if (op === 'remove') return (await run('bluetoothctl', ['remove', mac], 10000)) !== null;
  return false;
}

// ---------------- Şifre değiştirme ----------------
// Önce mevcut şifre doğrulanır; sonra root servisi isteği yazan kullanıcının şifresini değiştirir.
async function changePassword(oldPw, newPw) {
  if (isLive()) return { error: 'live' };
  if (typeof newPw !== 'string' || newPw.length < 4) return { error: 'short' };
  if (!(await checkPassword(oldPw))) return { error: 'wrong' };
  const file = '/tmp/hama-passwd-request';
  try { fs.rmSync(file, { force: true }); fs.writeFileSync(file, `${Buffer.from(String(oldPw), 'utf8').toString('base64')}\n${Buffer.from(newPw, 'utf8').toString('base64')}\n`, { mode: 0o600 }); } catch { return { error: 'fail' }; }
  const ok = (await run('systemctl', ['start', 'hama-passwd.service'], 20000)) !== null;
  try { fs.rmSync(file, { force: true }); } catch { /* servis sildi */ }
  return ok && (await checkPassword(newPw)) ? { ok: true } : { error: 'fail' };
}

// ---------------- Kullanıcılar ----------------
// Hesaplar /etc/passwd'den okunur. Ekleme, silme ve kullanıcı değiştirme root servisleriyle yapılır
// (hama-users@, hama-switch@); istek, kullanıcının kendi /run/user/<uid> klasörüne yazılır.
const USER_RE = /^[a-z_][a-z0-9_-]{0,31}$/;
const ME = os.userInfo().username;
function groupMembers(g) {
  try { const l = fs.readFileSync('/etc/group', 'utf8').split('\n').find((x) => x.startsWith(g + ':')); return l ? (l.split(':')[3] || '').split(',').filter(Boolean) : []; } catch { return []; }
}
function users() {
  let pw = '';
  try { pw = fs.readFileSync('/etc/passwd', 'utf8'); } catch { return []; }
  const sudo = groupMembers('sudo');
  const out = [];
  for (const l of pw.split('\n')) {
    const f = l.split(':');
    if (f.length < 7 || !USER_RE.test(f[0])) continue;
    const uid = parseInt(f[2], 10);
    if (!(uid >= 1000 && uid < 60000) || /(nologin|false)$/.test(f[6]) || !f[6]) continue;
    if (f[0] === 'misafir' && isGuestHome(f[5])) continue;
    const gecos = f[4].split(',')[0].trim();
    const pr = profileOf(f[0], uid);
    out.push({ user: f[0], name: pr.name || gecos || f[0].charAt(0).toLocaleUpperCase('tr') + f[0].slice(1), color: pr.color || '', admin: sudo.includes(f[0]), me: f[0] === ME });
  }
  // Misafir (yönetici açtıysa): kilit ekranından şifresiz girilir
  if (guestOn() || isGuest()) out.push({ user: 'misafir', name: 'Misafir', color: '#8E8A99', admin: false, me: isGuest(), guest: true });
  return out;
}
// Misafir hesabı: Hama'nın oluşturduğu (ev klasöründe root'a ait .hama-guest işareti olan) "misafir" kullanıcısı
const GUEST_FLAG = '/var/lib/hama/guest';
function guestOn() { return fs.existsSync(GUEST_FLAG); }
function isGuestHome(h) { try { const s = fs.lstatSync(path.join(h, '.hama-guest')); return s.isFile() && s.uid === 0; } catch { return false; } }
function isGuest() { return ME === 'misafir' && isGuestHome(HOME); }
async function guestSet(on, own) {
  if (isLive()) return { error: 'live' };
  if (!own && !authOk()) return { error: 'auth' };
  return authed(own, rootRequest('users', ['guest', b64(own), 'misafir', '', '', on ? '1' : '0']));
}
async function guestLogout() {
  if (!isGuest()) return { error: 'invalid' };
  return rootRequest('switch', ['-', '']);
}
const isAdmin = () => groupMembers('sudo').includes(ME);
// Kilit ekranında diğer hesapların rengi ve adı: herkes kendi dosyasını /var/lib/hama/profiles/<ad> yazar.
// Klasör herkese yazılabilir (1777); bu yüzden sadece sahibi o kullanıcı olan dosyaya güvenilir.
const PROF_DIR = '/var/lib/hama/profiles';
const COLOR_RE = /^#[0-9a-f]{6}$/i;
const cleanName = (n) => String(n || '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 40);
function profileOf(user, uid) {
  try {
    const f = path.join(PROF_DIR, user), s = fs.lstatSync(f);
    if (!s.isFile() || s.uid !== uid || s.size > 2048) return {};
    const j = JSON.parse(fs.readFileSync(f, 'utf8'));
    return { color: COLOR_RE.test(j.color) ? j.color : '', name: cleanName(j.name) };
  } catch { return {}; }
}
let lastProf = '';
function profileSave(o) {
  if (isLive()) return false;
  const j = JSON.stringify({ color: COLOR_RE.test(o && o.color) ? o.color : '', name: cleanName(o && o.name) });
  if (j === lastProf) return true;
  const C = fs.constants;
  try {
    // Bağlantı (symlink) izlenmez: başkasının koyduğu bir bağlantı üzerinden başka dosyaya yazılmasın
    const fd = fs.openSync(path.join(PROF_DIR, ME), C.O_WRONLY | C.O_CREAT | C.O_TRUNC | C.O_NOFOLLOW, 0o644);
    try { fs.writeSync(fd, j); } finally { fs.closeSync(fd); }
    lastProf = j; return true;
  } catch { return false; }
}
const b64 = (x) => Buffer.from(String(x), 'utf8').toString('base64');
const USER_ERR = { 2: 'fail', 3: 'denied', 4: 'invalid', 5: 'exists', 6: 'wrong', 7: 'busy', 8: 'fail', 9: 'live', 10: 'auth' };
// ---------------- Şifre onayı ----------------
// Tehlikeli işlemler (eski sürüme dönme, sistem paketleri, kullanıcılar, Ubuntu yükseltmesi, Hama Security'yi kapatma)
// şifre ister. Doğru şifreden sonra 5 dakika tekrar sorulmaz. Asıl denetim root betiklerinde (/run/hama-auth);
// buradaki zaman sadece arayüzün gereksiz yere sormaması için.
let authAt = 0;
const authOk = () => Date.now() - authAt < 285000;
const authed = async (pw, p) => { const r = await p; if (r && r.ok && pw) authAt = Date.now(); if (r && r.error === 'auth') authAt = 0; return r; };
async function authCheck(pw) {
  if (typeof pw !== 'string' || !pw || pw.length > 1024) return { error: 'wrong' };
  const r = await rootRequest('auth', ['check', b64(pw)]);
  if (r.ok) authAt = Date.now();
  return r;
}
async function authForget() { authAt = 0; if (isLive()) return { ok: true }; return rootRequest('auth', ['forget']); }
const authState = () => ({ ok: authOk(), admin: isAdmin(), live: isLive() });
async function rootRequest(kind, lines) {
  const dir = process.env.XDG_RUNTIME_DIR || `/run/user/${os.userInfo().uid}`;
  const file = path.join(dir, `hama-${kind}`);
  const unit = `hama-${kind}@${ME}.service`;
  try { fs.rmSync(file, { force: true }); fs.writeFileSync(file, lines.join('\n') + '\n', { mode: 0o600, flag: 'wx' }); } catch { return { error: 'fail' }; }
  const ok = (await run('systemctl', ['start', unit], 30000)) !== null;
  try { fs.rmSync(file, { force: true }); } catch { /* servis sildi */ }
  if (ok) return { ok: true };
  const code = parseInt(await run('systemctl', ['show', '-p', 'ExecMainStatus', '--value', unit]) || '', 10);
  return { error: USER_ERR[code] || 'fail' };
}
async function userAdd(o) {
  if (isLive()) return { error: 'live' };
  o = o || {};
  const user = String(o.user || ''), name = String(o.name || '').slice(0, 64), pw = String(o.pw || ''), own = String(o.own || '');
  if (!/^[a-z][a-z0-9_-]{0,31}$/.test(user) || /[\n\r]/.test(name)) return { error: 'invalid' };
  if (pw.length < 4 || /\n/.test(pw)) return { error: 'short' };
  if (!own && !authOk()) return { error: 'auth' };
  if (users().some((u) => u.user === user)) return { error: 'exists' };
  return authed(own, rootRequest('users', ['add', b64(own), user, b64(name), b64(pw), o.admin ? '1' : '0']));
}
async function userDel(user, own) {
  if (isLive()) return { error: 'live' };
  user = String(user || '');
  if (!USER_RE.test(user) || user === ME) return { error: 'invalid' };
  if (!own && !authOk()) return { error: 'auth' };
  return authed(own, rootRequest('users', ['del', b64(own), user, '', '', '0']));
}
async function userAdmin(user, admin, own) {
  if (isLive()) return { error: 'live' };
  user = String(user || '');
  if (!USER_RE.test(user) || user === ME) return { error: 'invalid' };
  if (!own && !authOk()) return { error: 'auth' };
  return authed(own, rootRequest('users', ['admin', b64(own), user, '', '', admin ? '1' : '0']));
}
// Başka kullanıcıya geç: şifre doğruysa masaüstü kapanır, hama-login o kullanıcıyla açar
async function switchUser(user, pw) {
  user = String(user || '');
  if (!USER_RE.test(user) || user === ME || !users().some((u) => u.user === user)) return { error: 'invalid' };
  if (user === 'misafir' && guestOn()) return rootRequest('switch', ['misafir', '']);
  if (!pw) return { error: 'wrong' };
  return rootRequest('switch', [user, b64(pw)]);
}

// ---------------- Depolama ----------------
// Ayarlar > Depolama: diskin ne kadarını neyin kapladığı (sadece bu kullanıcının ev klasörü ayrıntılı),
// en büyük dosyalar, çöp ve önbellek temizliği.
async function duSizes(paths, timeout = 90000) {
  const ex = paths.filter((p) => { try { return fs.lstatSync(p).isDirectory(); } catch { return false; } });
  const out = {};
  if (!ex.length) return out;
  // -l: iç içe verilen klasörler de kendi boyutuyla sayılsın (yoksa du daha önce saydığını 0 yazar)
  const r = await runAll('du', ['-sbxl', '--', ...ex], timeout);
  for (const l of r.out.split('\n')) { const m = l.match(/^(\d+)\t(.+)$/); if (m) out[m[2]] = parseInt(m[1], 10); }
  return out;
}
async function storage(appCaches = []) {
  let total = 0, free = 0;
  try { const f = fs.statfsSync(HOME); total = f.blocks * f.bsize; free = f.bavail * f.bsize; } catch { /* yok */ }
  const d = await userDirs();
  const cats = [['documents', 'Belgeler'], ['pictures', 'Resimler'], ['videos', 'Videolar'], ['music', 'Müzik'], ['download', 'İndirilenler'], ['desktop', 'Masaüstü']]
    .map(([k, n]) => ({ key: k, name: n, path: d[k] })).filter((x) => x.path && x.path !== HOME && x.path.startsWith(HOME + '/'));
  const TRASH = path.join(HOME, '.local/share/Trash'), CACHE = path.join(HOME, '.cache');
  const CONFIG = path.join(HOME, '.config'), SHARE = path.join(HOME, '.local/share');
  const caches = appCaches.filter((p) => typeof p === 'string' && p.startsWith(HOME + '/'));
  const sz = await duSizes([HOME, ...cats.map((c) => c.path), TRASH, CACHE, CONFIG, SHARE, ...caches]);
  const g = (p) => sz[p] || 0;
  const cacheSize = g(CACHE) + caches.reduce((a, p) => a + g(p), 0);
  const appData = Math.max(0, g(CONFIG) + g(SHARE) - g(TRASH) - caches.reduce((a, p) => a + g(p), 0));
  const mine = cats.reduce((a, c) => a + g(c.path), 0);
  const home = g(HOME);
  const other = Math.max(0, home - mine - g(TRASH) - g(CACHE) - g(CONFIG) - g(SHARE));
  // En büyük dosyalar (100 MB üstü, ev klasöründe)
  const big = [];
  const r = await runAll('find', [HOME, '-xdev', '-type', 'f', '-size', '+100M', '-printf', '%s\t%p\n'], 30000);
  for (const l of r.out.split('\n')) { const m = l.match(/^(\d+)\t(.+)$/); if (m) big.push({ size: parseInt(m[1], 10), path: m[2] }); }
  big.sort((a, b) => b.size - a.size);
  return {
    total, free, used: Math.max(0, total - free), home, homeDir: HOME,
    cats: cats.map((c) => ({ key: c.key, name: c.name, path: c.path, size: g(c.path) })),
    other, appData, cache: cacheSize, trash: g(TRASH),
    big: big.slice(0, 8).map((b) => ({ ...b, name: path.basename(b.path), dir: path.dirname(b.path) })),
  };
}
// ~/.cache temizliği: Hama'nın kendi kayıt dosyaları (hama-*) kalır; diğer programlar gerekeni yeniden oluşturur
function clearUserCache() {
  const C = path.join(HOME, '.cache');
  let n = 0;
  for (const e of listDir(C)) {
    if (/^hama-/.test(e)) continue;
    try { fs.rmSync(path.join(C, e), { recursive: true, force: true }); n++; } catch { /* kullanımda */ }
  }
  return n;
}

// ---------------- Parmak izi (fprintd) ----------------
// Okuyucu fprintd ile kullanılır (libfprint'in desteklediği okuyucular). Parmak izleri /var/lib/fprint'te durur.
const FINGERS = ['right-index-finger', 'left-index-finger', 'right-thumb', 'left-thumb', 'right-middle-finger', 'left-middle-finger',
  'right-ring-finger', 'left-ring-finger', 'right-little-finger', 'left-little-finger'];
const fpCmd = (c, args) => (fs.existsSync('/usr/bin/stdbuf') ? ['/usr/bin/stdbuf', ['-oL', '-eL', c, ...args]] : [c, args]);
const runAll = (cmd, args, timeout = 8000) => new Promise((resolve) => {
  execFile(cmd, args, { timeout, env: CMD_ENV }, (err, out, er) => resolve({ code: err ? (typeof err.code === 'number' ? err.code : -1) : 0, out: `${out || ''}${er || ''}` }));
});
let fpProc = null;
async function fpStatus() {
  if (isLive() || !fs.existsSync('/usr/bin/fprintd-list')) return { device: false };
  const r = await runAll('fprintd-list', [ME], 10000);
  if (/No devices available/i.test(r.out)) return { device: false };
  if (!/found [1-9]\d* devices?/i.test(r.out)) return { device: false, err: fpErrText(r.out) || (r.code ? `fprintd-list kod ${r.code}` : '') };
  const fingers = [...r.out.matchAll(/^\s*-\s*#\d+:\s*([a-z-]+)/gm)].map((m) => m[1]).filter((f) => FINGERS.includes(f));
  return { device: true, fingers, lastErr: fpLastErr };
}
// Okuyucuyu bir anda tek işlem kullanabilir (claim). Önceki işlem kapanmadan yenisi başlarsa "already claimed" hatası
// alıyordu: kaydetme, silme ve okuma üçü birden çalışmıyordu. İptal, süreç gerçekten bitene kadar (en fazla 2 sn) bekler.
function fpCancel() {
  const p = fpProc; fpProc = null;
  if (!p || p.exitCode !== null || p.signalCode !== null) return Promise.resolve(true);
  return new Promise((res) => {
    const t = setTimeout(() => { try { p.kill('SIGKILL'); } catch { /* */ } res(true); }, 2000);
    p.once('exit', () => { clearTimeout(t); setTimeout(() => res(true), 150); });
    try { p.kill('SIGTERM'); } catch { clearTimeout(t); res(true); }
  });
}
// Son parmak izi hatasının okuyucudan gelen metni (Ayarlar'da gösterilir, sorun bulmak için)
let fpLastErr = '';
const fpBusy = (t) => /already claimed|AlreadyInUse|Device busy|claimed by|PermissionDenied.*claim/i.test(t);
const fpErrText = (t) => (String(t).split('\n').map((l) => l.trim()).filter((l) => /error|fail|denied|claim|not|no /i.test(l)).pop() || '').slice(0, 200);
// Kilit ekranı: bir parmak okutulana kadar bekler. Sonuç: match, nomatch, none (okuyucu ya da kayıtlı parmak yok), cancel, error
// Oturum önde mi (kullanıcı değiştirince arkadaki oturumun kilit ekranı okuyucuyu tutmaya devam ediyordu:
// öndeki oturum "okuyucu başka işlemde kullanılıyor" hatası alıyordu)
async function sessionActive() {
  const sid = process.env.XDG_SESSION_ID;
  if (!sid || !/^[A-Za-z0-9._-]+$/.test(sid)) return true;
  const r = await runAll('loginctl', ['show-session', sid, '-p', 'Active', '--value'], 4000);
  return r.code !== 0 || r.out.trim() !== 'no';
}
async function fpVerify() {
  await fpCancel();
  if (isLive() || !fs.existsSync('/usr/bin/fprintd-verify')) return 'none';
  if (!(await sessionActive())) return 'inactive';
  for (let i = 0; ; i++) {
    const r = await fpVerifyOnce();
    if (r !== 'busy' || i >= 3) return r === 'busy' ? 'error' : r;
    await new Promise((z) => setTimeout(z, 700));
  }
}
function fpVerifyOnce() {
  return new Promise((resolve) => {
    const [c, a] = fpCmd('fprintd-verify', [ME]);
    let p; try { p = spawn(c, a, { env: CMD_ENV }); } catch { resolve('error'); return; }
    fpProc = p; let out = '', done = false, exited = false;
    p.once('exit', () => { exited = true; });
    // Oturum arkaya düşünce okuyucu bırakılır
    const watch = setInterval(() => { sessionActive().then((a) => { if (!a && !done) fin('inactive'); }); }, 2500);
    // Sonuç, okuma süreci gerçekten kapandıktan sonra döner: yeni okuma eskisi okuyucuyu bırakmadan başlamasın
    const fin = (r) => {
      if (done) return; done = true; clearInterval(watch); if (fpProc === p) fpProc = null;
      if (exited) { resolve(r); return; }
      const t = setTimeout(() => { try { p.kill('SIGKILL'); } catch { /* */ } resolve(r); }, 1500);
      p.once('exit', () => { clearTimeout(t); setTimeout(() => resolve(r), 150); });
      try { p.kill('SIGTERM'); } catch { clearTimeout(t); resolve(r); }
    };
    const on = (d) => { out += d; if (out.length > 20000) out = out.slice(-5000); if (/verify-match/.test(out)) fin('match'); else if (/verify-no-match/.test(out)) fin('nomatch'); };
    p.stdout.on('data', on); p.stderr.on('data', on);
    p.on('error', () => fin('error'));
    p.on('exit', (code, sig) => {
      if (done) return;
      if (sig) return fin('cancel');
      if (/NoEnrolledPrints|no fingers enrolled|has no fingers|No devices available|NoSuchDevice/i.test(out)) return fin('none');
      if (fpBusy(out)) return fin('busy');
      fpLastErr = fpErrText(out); fin('error');
    });
  });
}
// Yeni parmak kaydı: okuyucuya birkaç kez dokunulur; her adım onEv ile kabuğa bildirilir
async function fpEnroll(onEv) {
  const s = await fpStatus();
  if (!s.device) return { error: 'nodevice' };
  const finger = FINGERS.find((f) => !s.fingers.includes(f));
  if (!finger) return { error: 'full' };
  await fpCancel();
  for (let i = 0; ; i++) {
    const r = await fpEnrollOnce(finger, onEv);
    if (r.error !== 'busy' || i >= 3) return r.error === 'busy' ? { error: 'busy', detail: r.detail } : r;
    await new Promise((z) => setTimeout(z, 700));
  }
}
function fpEnrollOnce(finger, onEv) {
  return new Promise((resolve) => {
    const [c, a] = fpCmd('fprintd-enroll', ['-f', finger, ME]);
    let p; try { p = spawn(c, a, { env: CMD_ENV }); } catch { resolve({ error: 'fail' }); return; }
    fpProc = p; let buf = '', all = '', done = false, stage = 0;
    const t = setTimeout(() => fin({ error: 'timeout' }), 180000);
    const fin = (r) => { if (done) return; done = true; clearTimeout(t); if (fpProc === p) fpProc = null; try { p.kill('SIGTERM'); } catch { /* */ } resolve(r); };
    const on = (d) => {
      buf += d; all += d; const lines = buf.split('\n'); buf = lines.pop();
      for (const l of lines) {
        const m = l.match(/Enroll result:\s*([a-z-]+)/); if (!m) continue;
        const res = m[1];
        if (res === 'enroll-stage-passed') { stage++; onEv({ stage }); }
        else if (res === 'enroll-completed') { fin({ ok: true, finger }); return; }
        else if (/retry|too-short|not-centered|remove-and-retry/.test(res)) onEv({ retry: res.replace(/^enroll-/, '') });
        else { fpLastErr = l.trim().slice(0, 200); fin({ error: res.replace(/^enroll-/, ''), detail: fpLastErr }); return; }
      }
    };
    p.stdout.on('data', on); p.stderr.on('data', on);
    p.on('error', () => fin({ error: 'fail' }));
    p.on('exit', (code, sig) => {
      if (sig) return fin({ error: 'cancel' });
      if (code === 0) return fin({ ok: true, finger });
      if (fpBusy(all)) return fin({ error: 'busy', detail: fpErrText(all) });
      fpLastErr = fpErrText(all);
      fin({ error: /PermissionDenied|Not Authorized/i.test(all) ? 'denied' : 'fail', detail: fpLastErr });
    });
  });
}
async function fpDelete() {
  await fpCancel();
  if (!fs.existsSync('/usr/bin/fprintd-delete')) return { ok: false, detail: 'fprintd-delete yok' };
  for (let i = 0; ; i++) {
    const r = await runAll('fprintd-delete', [ME], 15000);
    // Silinecek parmak yoksa da başarılı say
    if (r.code === 0 || /no fingers enrolled|NoEnrolledPrints|has no fingers/i.test(r.out)) return { ok: true };
    if (!fpBusy(r.out) || i >= 3) { fpLastErr = fpErrText(r.out) || `kod ${r.code}`; return { ok: false, detail: fpLastErr }; }
    await new Promise((z) => setTimeout(z, 700));
  }
}

// ---------------- Yazdırma (CUPS) ----------------
// Bütün işler lp/lpstat/lpadmin ile, argümanlar dizi olarak (kabuk yok). Yazıcı adları sıkı denetlenir.
const runE = (cmd, args, timeout = 8000) => new Promise((resolve) => {
  execFile(cmd, args, { timeout, env: CMD_ENV }, (err, stdout, stderr) => resolve({ ok: !err, out: String(stdout || ''), err: String(stderr || (err && err.message) || '') }));
});
const PNAME = /^[A-Za-z0-9][\w.@-]{0,126}$/;
const hasCups = () => fs.existsSync('/usr/bin/lp') && fs.existsSync('/usr/bin/lpstat');
// Bizim gönderdiğimiz işlerin adları (lpstat iş adını göstermiyor); yeniden başlatınca da kalsın
const JOBS_FILE = path.join(os.homedir(), '.cache', 'hama', 'printjobs.json');
const jobTitles = new Map();
try { for (const [k, v] of Object.entries(JSON.parse(fs.readFileSync(JOBS_FILE, 'utf8')))) jobTitles.set(k, String(v)); } catch { /* ilk kullanım */ }
const saveTitles = () => { try { fs.mkdirSync(path.dirname(JOBS_FILE), { recursive: true }); fs.writeFileSync(JOBS_FILE, JSON.stringify(Object.fromEntries(jobTitles))); } catch { /* */ } };
function parseJobs(o, done) {
  const jobs = [];
  for (const l of (o || '').split('\n')) {
    const m = l.match(/^(\S+)-(\d+)\s+(\S+)\s+(\d+)\s+(.+)$/);
    if (!m) continue;
    const id = `${m[1]}-${m[2]}`;
    jobs.push({ id, printer: m[1], user: m[3], size: +m[4], date: m[5].trim(), title: jobTitles.get(id) || '', done });
  }
  return jobs;
}
async function printers() {
  const inst = readJson('/run/hama-packages/status.json');
  if (!hasCups()) return { cups: false, running: false, list: [], jobs: [], inst };
  const r = await runE('lpstat', ['-r']);
  if (!/scheduler is running/.test(r.out)) return { cups: true, running: false, list: [], jobs: [], inst };
  const [pl, dl, vl, al, el, jo, jd] = await Promise.all([
    runE('lpstat', ['-l', '-p']), runE('lpstat', ['-d']), runE('lpstat', ['-v']), runE('lpstat', ['-a']),
    runE('lpstat', ['-e'], 6000), runE('lpstat', ['-o']), runE('lpstat', ['-W', 'completed', '-o'])]);
  const list = [], by = {};
  let cur = null;
  for (const l of pl.out.split('\n')) {
    const m = l.match(/^printer (\S+) (?:is (idle)|(now printing) (\S+)|(disabled))/);
    if (m) {
      cur = { name: m[1], state: m[2] ? 'idle' : m[3] ? 'printing' : 'stopped', job: m[4] ? m[4].replace(/\.$/, '') : '', desc: '', location: '', uri: '', msg: '', accepting: true, isDefault: false, temp: false };
      list.push(cur); by[cur.name] = cur; continue;
    }
    if (!cur) continue;
    const d = l.match(/^\s+Description: (.*)$/); if (d) { cur.desc = d[1].trim(); continue; }
    const lo = l.match(/^\s+Location: (.*)$/); if (lo) { cur.location = lo[1].trim(); continue; }
    // Yazıcı satırından hemen sonraki girintili satır, varsa durum iletisidir
    if (/^\t[^\t]/.test(l) && !/:\s/.test(l) && !/^\s*Paused\s*$/i.test(l) && !cur.msg && !/^\t(Form mounted|Content types|Printer types|Alerts|Connection|Interface|On fault|After fault|Users allowed|Forms allowed|Banner|Charset|Default)/.test(l)) cur.msg = l.trim();
  }
  for (const l of vl.out.split('\n')) { const m = l.match(/^device for (\S+): (.*)$/); if (m && by[m[1]]) by[m[1]].uri = m[2].trim(); }
  for (const l of al.out.split('\n')) { const m = l.match(/^(\S+) not accepting/); if (m && by[m[1]]) by[m[1]].accepting = false; }
  // Ağda bulunan ve kurulmadan kullanılabilen (IPP Everywhere) yazıcılar
  for (const n of el.out.split('\n').map((x) => x.trim()).filter(Boolean)) {
    if (by[n] || !PNAME.test(n)) continue;
    const t = { name: n, state: 'idle', job: '', desc: n.replace(/_/g, ' '), location: '', uri: '', msg: '', accepting: true, isDefault: false, temp: true };
    list.push(t); by[n] = t;
  }
  const dm = dl.out.match(/destination: (\S+)/);
  if (dm && by[dm[1]]) by[dm[1]].isDefault = true;
  const num = (j) => +j.id.slice(j.id.lastIndexOf('-') + 1);
  const jobs = parseJobs(jo.out, false).sort((a, b) => num(a) - num(b)).concat(parseJobs(jd.out, true).sort((a, b) => num(b) - num(a)).slice(0, 15));
  return { cups: true, running: true, admin: await isPrintAdmin(), list, jobs };
}
async function isPrintAdmin() {
  try {
    const conf = fs.readFileSync('/etc/cups/cups-files.conf', 'utf8');
    const m = conf.match(/^\s*SystemGroup\s+(.+)$/m);
    const groups = m ? m[1].trim().split(/\s+/) : ['lpadmin'];
    const mine = String(await run('id', ['-Gn']) || '').trim().split(/\s+/);
    return process.getuid && process.getuid() === 0 ? true : groups.some((g) => mine.includes(g));
  } catch { return false; }
}
// Yeni yazıcı arama: USB ve ağdaki (DNS-SD) yazıcılar
async function printerDiscover() {
  if (!hasCups()) return [];
  const r = await runE('lpinfo', ['-l', '--timeout', '6', '-v'], 20000);
  const out = [], seen = new Set();
  let cur = null;
  const push = () => { if (cur && cur.uri && /^(usb|dnssd|ipps?|socket|lpd|hp|implicitclass):\/\/./.test(cur.uri) && !seen.has(cur.uri)) { seen.add(cur.uri); out.push(cur); } };
  for (const l of r.out.split('\n')) {
    const d = l.match(/^Device: uri = (.*)$/); if (d) { push(); cur = { uri: d[1].trim(), info: '', model: '', cls: '', location: '' }; continue; }
    if (!cur) continue;
    const k = l.match(/^\s+(class|info|make-and-model|location) = (.*)$/);
    if (k) { const v = k[2].trim(); if (k[1] === 'class') cur.cls = v; else if (k[1] === 'info') cur.info = v; else if (k[1] === 'make-and-model') cur.model = v === 'Unknown' ? '' : v; else cur.location = v; }
  }
  push();
  // Aynı yazıcının IPP üzerinden ve eski yoldan iki kaydı varsa driverless (dnssd/ipp) olan kalsın
  return out.filter((x) => !(x.cls === 'network' && /^(lpd|socket):/.test(x.uri) && out.some((y) => y !== x && /^(dnssd|ipps?):/.test(y.uri) && y.info === x.info)));
}
const safeName = (s) => (String(s || 'Yazici').normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/ı/g, 'i').replace(/İ/g, 'I').replace(/[^A-Za-z0-9_.-]+/g, '_').replace(/^[^A-Za-z0-9]+|_+$/g, '') || 'Yazici').slice(0, 60);
async function printerAdd(o) {
  if (!hasCups() || !o) return { ok: false, err: 'cups' };
  let uri = String(o.uri || '').trim();
  // Elle adres: IP ya da ad yazıldıysa IPP Everywhere adresi
  if (/^[A-Za-z0-9.:\-[\]]+$/.test(uri) && !/:\/\//.test(uri)) uri = `ipp://${uri}/ipp/print`;
  if (!/^(usb|dnssd|ipps?|socket|lpd|hp):\/\/[^\s]+$/.test(uri) || uri.length > 600) return { ok: false, err: 'uri' };
  const desc = String(o.info || o.model || '').slice(0, 120) || uri.replace(/^\w+:\/\//, '').split(/[/?]/)[0];
  const cur = await printers();
  let name = safeName(o.name || desc), i = 2;
  while (cur.list.some((p) => p.name.toLowerCase() === name.toLowerCase() && !p.temp)) name = `${safeName(o.name || desc)}_${i++}`;
  const base = ['-p', name, '-E', '-v', uri, '-D', desc];
  if (o.location) base.push('-L', String(o.location).slice(0, 120));
  // Önce sürücüsüz (IPP Everywhere), olmazsa modele uyan sürücü
  let r = await runE('lpadmin', [...base, '-m', 'everywhere'], 60000);
  if (!r.ok && o.model) {
    const m = await runE('lpinfo', ['--make-and-model', String(o.model).slice(0, 120), '-m'], 20000);
    const ppd = (m.out.split('\n').map((x) => x.split(' ')[0]).find((x) => x && !/^everywhere$/.test(x)));
    if (ppd) r = await runE('lpadmin', [...base, '-m', ppd], 60000);
  }
  // Olmazsa yarım kalan kayıt silinsin (lpadmin hata verse de kuyruğu oluşturmuş olabiliyor)
  if (!r.ok) await runE('lpadmin', ['-x', name]);
  if (!r.ok) return { ok: false, err: /Forbidden|not authorized|Unauthorized/i.test(r.err) ? 'perm' : /Unable to|connect|resolve/i.test(r.err) ? 'conn' : 'fail', detail: r.err.slice(0, 300) };
  await runE('cupsenable', [name]); await runE('cupsaccept', [name]);
  const anyDefault = cur.list.some((p) => p.isDefault);
  if (!anyDefault) await runE('lpadmin', ['-d', name]);
  return { ok: true, name };
}
async function printerOp(op, name) {
  if (!hasCups() || !PNAME.test(String(name || ''))) return { ok: false, err: 'arg' };
  let r;
  if (op === 'default') { r = await runE('lpadmin', ['-d', name]); if (!r.ok) r = await runE('lpoptions', ['-d', name]); }
  else if (op === 'remove') r = await runE('lpadmin', ['-x', name]);
  else if (op === 'pause') r = await runE('cupsdisable', [name]);
  else if (op === 'resume') { r = await runE('cupsenable', [name]); await runE('cupsaccept', [name]); }
  else if (op === 'clear') r = await runE('cancel', ['-a', name]);
  else return { ok: false, err: 'op' };
  return { ok: r.ok, err: r.ok ? '' : (/Forbidden|not authorized|Unauthorized/i.test(r.err) ? 'perm' : 'fail') };
}
async function printCancel(id) {
  if (!/^[A-Za-z0-9][\w.@-]*-\d+$/.test(String(id || ''))) return false;
  return (await runE('cancel', [id])).ok;
}
// Renk: istenen her iki durumda da açıkça söylenir. Söylenmezse yazıcının varsayılanı geçer ve birçok
// sürücüde o "gri"dir (renkli seçilse bile siyah beyaz basılıyordu). Sürücülerin renk seçeneği adı ve
// değerleri farklı (ColorModel=RGB/CMYK, ColorMode=Color, HPColorMode=..., CNIJColorMode=...):
// yazıcının kendi seçeneklerinden (lpoptions -l) uygun olan bulunur.
// Yalnız hem gri hem renkli seçeneği olan ayarlara dokunulur (ör. Brother BRMonoColor=Mono/FullColor)
const COLOR_KEY = /colou?r|mono|outputmode/i;
const IS_GRAY = /gray|grey|mono|black|kgray|bw\b|^b$|grayscale/i;
const IS_COLOR = /^(rgb|cmyk|kcmy|cmy|rgbw|rgbk|color|colour|colou?rprint|fullcolou?r|auto(color)?|on|true)$|colou?r/i;
async function colorOpts(name, color) {
  const out = ['-o', 'print-color-mode=' + (color ? 'color' : 'monochrome')];
  const r = await runE('lpoptions', ['-p', name, '-l'], 8000);
  if (!r.ok) { out.push('-o', 'ColorModel=' + (color ? 'RGB' : 'Gray')); return out; }
  for (const line of r.out.split('\n')) {
    const m = line.match(/^([^/:\s]+)(?:\/[^:]*)?:\s*(.*)$/);
    if (!m || !COLOR_KEY.test(m[1])) continue;
    const vals = m[2].split(/\s+/).filter(Boolean).map((v) => v.replace(/^\*/, ''));
    const col = vals.find((v) => IS_COLOR.test(v) && !IS_GRAY.test(v)), gray = vals.find((v) => IS_GRAY.test(v));
    if (!col || !gray) continue;
    const pick = color ? col : gray;
    if (pick && /^[\w.+-]{1,64}$/.test(pick)) out.push('-o', `${m[1]}=${pick}`);
  }
  return out;
}
// Hazır PDF dosyasını yazıcıya gönder
async function printFile(file, name, o = {}) {
  if (!hasCups()) return { ok: false, err: 'cups' };
  if (!PNAME.test(String(name || ''))) return { ok: false, err: 'arg' };
  const a = ['-d', name, '-t', String(o.title || 'Belge').replace(/[\x00-\x1f]/g, ' ').slice(0, 120)];
  const n = Math.max(1, Math.min(99, parseInt(o.copies, 10) || 1));
  if (n > 1) a.push('-n', String(n), '-o', 'collate=true');
  if (o.pages && /^\s*\d+(\s*-\s*\d*)?(\s*,\s*\d+(\s*-\s*\d*)?)*\s*$/.test(o.pages)) a.push('-o', 'page-ranges=' + o.pages.replace(/\s+/g, ''));
  const sides = { long: 'two-sided-long-edge', short: 'two-sided-short-edge', one: 'one-sided' }[o.duplex];
  if (sides) a.push('-o', 'sides=' + sides);
  a.push(...await colorOpts(name, o.color !== false));
  if (o.paper === 'A4' || o.paper === 'Letter' || o.paper === 'A5' || o.paper === 'Legal') a.push('-o', 'media=' + o.paper);
  a.push('--', file);
  const r = await runE('lp', a, 30000);
  if (!r.ok) return { ok: false, err: /not accepting/i.test(r.err) ? 'paused' : /does not exist|not found/i.test(r.err) ? 'missing' : 'fail', detail: r.err.slice(0, 300) };
  const m = r.out.match(/request id is (\S+)/);
  if (m) { jobTitles.set(m[1], o.title || ''); while (jobTitles.size > 200) jobTitles.delete(jobTitles.keys().next().value); saveTitles(); }
  return { ok: true, job: m ? m[1] : '' };
}

// Sistem paketlerini kur (yazdırma, torrent motoru): hama-packages@<kullanıcı>, son 5 dakikadaki şifre onayıyla
// Ubuntu tabanı (Ayarlar > Güncellemeler: 24.04 ise 26.04'e yükseltme önerilir)
function baseRelease() { const o = readKV('/etc/os-release'); return { codename: (o.VERSION_CODENAME || '').toLowerCase(), version: o.VERSION_ID || '' }; }
const relUpStatus = () => readJson('/run/hama-release-upgrade/status.json');
async function relUpStart() {
  if (isLive()) return { error: 'live' };
  if (!isAdmin()) return { error: 'denied' };
  if (!authOk()) return { error: 'auth' };
  try { const s = fs.statfsSync('/'); if (s.bavail * s.bsize < 5e9) return { error: 'space' }; } catch { /* */ }
  const b = battery(); if (b.bat != null && !b.charging && b.bat < 50) return { error: 'battery' };
  return (await run('systemctl', ['start', '--no-block', `hama-release-upgrade@${ME}.service`], 10000)) !== null ? { ok: true } : { error: 'fail' };
}
// Hama Rivo: Flatpak ve yardımcıları (hama-rivo@<kullanıcı>), yönetici + son 5 dakikadaki şifre onayı
const rivoInstall = async () => {
  if (isLive()) return { error: 'live' };
  if (!isAdmin()) return { error: 'denied' };
  if (!authOk()) return { error: 'auth' };
  return (await run('systemctl', ['start', '--no-block', `hama-rivo@${ME}.service`], 10000)) !== null ? { ok: true } : { error: 'fail' };
};
const printingInstall = async () => {
  if (!authOk()) return { error: 'auth' };
  return (await run('systemctl', ['start', '--no-block', `hama-packages@${ME}.service`], 10000)) !== null ? { ok: true } : { error: 'fail' };
};
// Yazdır önizlemesi: PDF sayfaları küçük resim olarak (poppler, cups-filters ile gelir)
async function pdfPreview(file, max = 40, width = 1000) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hama-prv-'));
  try {
    const r = await runE('pdftoppm', ['-jpeg', '-jpegopt', 'quality=82', '-l', String(max), '-scale-to-x', String(width), '-scale-to-y', '-1', '--', file, path.join(dir, 's')], 45000);
    if (!r.ok) return null;
    const out = fs.readdirSync(dir).filter((f) => /^s-\d+\.jpg$/.test(f)).sort((a, b) => parseInt(a.slice(2), 10) - parseInt(b.slice(2), 10));
    return out.map((f) => 'data:image/jpeg;base64,' + fs.readFileSync(path.join(dir, f)).toString('base64'));
  } catch { return null; } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

module.exports = { tempC, hazirUygula, sessizBaslat, otoGeri, xferStatus, xferCancel, diskList, diskStart, diskStatus, diskCancel, fsHash, devMode, devShell, ekranKur, tabletGet, tabletSet, fsInfo, fsThumb, authCheck, authForget, authState, rootRequest, baseRelease, relUpStatus, relUpStart, fsSearch, guestSet, guestLogout, netExtra, netForget, hotspot, vpnUp, vpnImport, storage, clearUserCache, users, userAdd, userDel, userAdmin, switchUser, profileSave, fpStatus, fpVerify, fpCancel, fpEnroll, fpDelete, printers, pdfPreview, printingInstall, rivoInstall, printerDiscover, printerAdd, printerOp, printCancel, printFile, inputGet, inputSet, resources, drives, driveOp, fsAppend, inHome, changePassword, setTimezone, report, userDirs, fsList, fsOp, fsXfer, fsRead, fsWrite, btDevices, btAction, status, set, power, checkPassword, connect, disks, install, installStatus, updateCheck, updateApply, updateStatus, healthy, prevVersion, rollback, version, isLive,
  setKeyboard, setLocale, screenDevice, kbdDevice, LAYOUTS };
