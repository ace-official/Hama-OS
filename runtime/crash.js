'use strict';
// Çökme kaydı ve ekran kartı için güvenli mod.
// Basamak ~/.config/hama/gpu-safe dosyasındadır: "<Electron sürümü> <1|2> <tarih> <sebep>". Hama güncellenince silinmez:
// eskiden her güncelleme tam hıza dönüyor, aynı ekran kartı yine çöküyordu. Electron değişince ya da 30 gün sonra yeniden denenir.
// Çökme özeti ~/.cache/hama-son-cokme dosyasındadır. Oturum kapanırsa onu hama-session yazar; bilgisayar donar ya da birden
// kapanırsa bir sonraki açılışta burada, önceki açılışın kayıtlarından yazılır.
const fs = require('fs'), path = require('path'), os = require('os');
const { execFile } = require('child_process');
const HOME = os.homedir(), SAFE = path.join(HOME, '.config', 'hama', 'gpu-safe'), CACHE = path.join(HOME, '.cache');
const LAST = path.join(CACHE, 'hama-son-cokme'), SEEN = path.join(CACHE, 'hama-cokme-goruldu'), KUTU = '/var/lib/hama/kara-kutu.txt', KUTU_SEEN = path.join(CACHE, 'hama-kara-kutu'), BOOTS = path.join(CACHE, 'hama-acilislar');
const EV = process.versions.electron || '';
const rd = (f) => { try { return fs.readFileSync(f, 'utf8'); } catch { return ''; } };
const wr = (f, t) => { try { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, t); return true; } catch { return false; } };

// Dosyanın içeriğinden basamak. 2.14.5 ve öncesi ilk sözcüğe Hama sürümünü yazıyordu, onlar da geçerli sayılır
function parse(text, ev = EV, now = Date.now()) {
  const [v, n, d] = String(text).trim().split(/\s+/); if (n !== '1' && n !== '2') return 0;
  if (v !== ev && +String(v).split('.')[0] >= 20) return 0;
  const t = Date.parse(d); if (t && now - t > 30 * 864e5) return 0;
  return +n;
}
// Süresi dolan kayıt silinir ki hama-session de aynı basamağı görsün
const level = () => { const t = rd(SAFE), n = parse(t); if (t && !n) { try { fs.unlinkSync(SAFE); } catch { /* */ } } return n; };
const setLevel = (n, why) => wr(SAFE, `${EV} ${n} ${new Date().toISOString()} ${String(why).replace(/\s+/g, '-').slice(0, 60)}\n`);

const GPU = /GPU HANG|gpu hang|ring \S+ timeout|\*ERROR\*.*(reset|hang|timed? ?out)|flip_done timed out|nouveau.*(fifo|fault|SCHED_ERROR|timeout)|radeon.*(lockup|stalled)|amdgpu.*reset/i;
const KERN = /Out of memory|oom-kill|segfault|BUG:|Oops|kernel panic|soft lockup|hard LOCKUP|critical temperature|thermal.*(shutdown|critical)|Machine check|I\/O error/i;
// Çekirdeğin çökerken yazdığı son sözler (os/rootfs/usr/local/sbin/hama-saglam, "kutu"). Yalnızca sebebi anlatan satırlar alınır.
// "Unpatched return thunk" uyarısı Broadcom Wi-Fi sürücüsünün her açılışta yazdığı zararsız satırdır, sebep sayılmaz.
const WHY = /hama: |Kernel panic|BUG:|Oops|RIP: |Comm: |LOCKUP|lockup|blocked for more|watchdog|ata\d.*(exception|failed|timeout|frozen|error)|GPU HANG|\*ERROR\*|DMAR|Machine check|NULL pointer/i;
function why(text) {
  const ev = String(text).split(/^== /m)[1]; if (!ev) return null; // en yeni olay en üstte
  const L = ev.split('\n'), out = [];
  for (const l of L.slice(1)) { if (!WHY.test(l) || /return thunk/i.test(l)) continue; const t = l.replace(/^(<\d+>)?\s*\[?\s*[\d.]+\]?\s*(\[[^\]]*\]\s*)?/, '').trim().slice(0, 170); if (t && !out.includes(t)) out.push(t); }
  return { at: L[0].slice(0, 16), lines: out.length > 9 ? [...out.slice(0, 6), ...out.slice(-3)] : out };
}
// Önceki açılışın kaydı: düzgün mü kapandı, ekran kartı sorunu var mı, hangi satırlar önemli
function judge(tail, kern) {
  const clean = /systemd-shutdown|Reached target .*(Power-Off|Reboot|Shutdown|Halt|poweroff|reboot)|System is (powering down|rebooting)|Journal stopped/i.test(tail);
  const L = kern.split('\n'), gpu = L.filter((l) => GPU.test(l)), other = L.filter((l) => KERN.test(l) && !GPU.test(l));
  return { clean, gpu: gpu.length > 0, lines: [...gpu.slice(-4), ...other.slice(-3)].map((l) => l.replace(/^\[?\s*[\d.]+\]?\s*\S+\s+/, '').slice(0, 170)) };
}
const jr = (a) => new Promise((r) => execFile('journalctl', [...a, '--no-pager', '-o', 'short-monotonic'], { timeout: 15000, maxBuffer: 32e6 }, (e, o) => r(e ? null : String(o))));
// Açılışta bir kez: önceki açılış düzgün kapanmadıysa özet yazılır. Sonuç bu açılış için güvenli modu değiştirmez, sonraki için değiştirir
async function checkBoot(version) {
  const id = rd('/proc/sys/kernel/random/boot_id').trim(); if (!id) return;
  const seen = rd(BOOTS).trim().split('\n').filter(Boolean); if (seen.some((l) => l.startsWith(id))) return;
  const first = !seen.length, add = (t) => wr(BOOTS, [...seen, `${id} ${t} ${new Date().toISOString()}`].slice(-8).join('\n') + '\n');
  if (!add('bakiliyor')) return;
  // Çekirdek konuştuysa asıl sebep odur; açılış kayıtlarından tahmin yapılmaz
  const box = rd(KUTU), sig = box.split('\n')[0]; if (sig && sig !== rd(KUTU_SEEN)) {
    wr(KUTU_SEEN, sig); const w = why(box);
    if (w && w.lines.length) { add('kirli'); wr(LAST, `${w.at} · Hama OS ${version}\nBilgisayar kilitlendi. Çekirdeğin son yazdıkları:\n${w.lines.join('\n')}\n`); return; }
  }
  if (first) return add('temiz'); // bu özellikle ilk açılış: önceki açılış hakkında bir şey söylenmez
  const [tail, kern] = [await jr(['-b', '-1', '-n', '80']), await jr(['-k', '-b', '-1'])]; if (tail === null || !tail.trim()) return add('okunamadi');
  const j = judge(tail, kern || ''); if (j.clean) return add('temiz');
  add('kirli');
  const day = seen.filter((l) => / kirli /.test(l) && Date.now() - Date.parse(l.split(' ')[2]) < 864e5).length;
  // Ekran kartı kaydı varsa hemen, yoksa bir günde ikinci kez olunca (güç tuşuyla kapatma da böyle görünür) basamak artar
  const n = level(); if (j.gpu && n < 2) setLevel(n + 1, 'onceki-acilis-ekran-karti'); else if (!j.gpu && day >= 1 && !n) setLevel(1, 'ust-uste-donma');
  wr(LAST, `${new Date().toLocaleString('tr-TR')} · Hama OS ${version}\nBilgisayar düzgün kapanmadan yeniden açıldı (donma ya da güç kesilmesi).\n${j.lines.length ? j.lines.join('\n') : 'Çekirdek kaydında sebep yazmıyor. Kapanmadan önceki son satırlar:\n' + tail.trim().split('\n').slice(-5).map((l) => l.slice(0, 170)).join('\n')}\n`);
}
// Kabuğa bir kez gösterilir; metin Sistem raporunda kalır
function fresh() { const t = rd(LAST); if (!t.trim() || t === rd(SEEN)) return null; return t; }
const last = () => rd(LAST) || rd(SEEN);
const markSeen = () => { const t = rd(LAST); if (t) wr(SEEN, t); return true; };
module.exports = { why, parse, judge, level, setLevel, checkBoot, fresh, last, markSeen };
