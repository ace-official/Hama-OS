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

async function brightness() {
  // Biçim: aygıt,sınıf,şimdiki,yüzde%,en çok
  const o = await run('brightnessctl', ['-m', '-c', 'backlight']);
  if (!o) return null;
  const p = o.trim().split('\n')[0].split(',');
  const v = parseInt(p[3], 10);
  return Number.isFinite(v) ? v : null;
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

async function status() {
  const [vol, bri, w, rf] = await Promise.all([volume(), brightness(), wifi(), rfkill()]);
  const o = { ...battery(), user: displayName() };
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
      return (await run('brightnessctl', ['-q', '-c', 'backlight', 'set', `${v}%`])) !== null;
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

module.exports = { status, set, power, checkPassword, connect };
