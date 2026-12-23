'use strict';
// Web uygulamaları (webview) için tek yetki: bildirimleri Hama OS'a iletmek.
// Sitenin Notification API'si, mesajı kabuğa gönderen küçük bir sınıfla değiştirilir.
const { contextBridge, ipcRenderer, webFrame } = require('electron');

let last = 0;
// Bildirim izni: web uygulamalarında her zaman var, tarayıcı sekmelerinde site sorulur.
// Cevap sayfada saklanır: her soruda ana süreci senkron beklemek (WhatsApp gibi sık soran sitelerde) sayfayı takıyordu.
let permV = null, permAt = 0;
const notifPerm = () => {
  const n = Date.now();
  if (permV && n - permAt < 15000) return permV;
  try { permV = ipcRenderer.sendSync('hama:notif-perm'); } catch { permV = 'denied'; }
  permAt = n; return permV;
};
contextBridge.exposeInMainWorld('__hamaNotifPerm', () => notifPerm());
contextBridge.exposeInMainWorld('__hamaNotifReq', () => ipcRenderer.invoke('hama:notif-req').then((v) => { permV = v; permAt = Date.now(); return v; }).catch(() => 'denied'));
contextBridge.exposeInMainWorld('__hamaNotify', (title, body) => {
  if (notifPerm() !== 'granted') return;
  const now = Date.now();
  if (now - last < 1500) return; // site bildirim yağdırmasın
  last = now;
  ipcRenderer.sendToHost('notify', String(title).slice(0, 120), String(body || '').slice(0, 300));
});

const shim = `(() => {
  const send = window.__hamaNotify, perm = window.__hamaNotifPerm, req = window.__hamaNotifReq;
  class HamaNotification extends EventTarget {
    constructor(title, opts = {}) { super(); this.title = String(title); this.body = String(opts.body || ''); send(this.title, this.body); }
    static get permission() { return perm(); }
    static requestPermission(cb) { return req().then((v) => { if (cb) cb(v); return v; }); }
    close() {}
  }
  window.Notification = HamaNotification;
})();`;
if (contextBridge.executeInMainWorld) contextBridge.executeInMainWorld({ func: new Function(shim) });
else webFrame.executeJavaScript(shim);

// AceTalk ile derin entegrasyon (yalnızca AceTalk web uygulamasında; ana süreç adresi denetler).
// AceTalk mesaj ve aramalarını window.HamaOS.notify ile kabuğa verir; kabuk kendi kartlarını gösterir ve
// kullanıcının cevabını (yaz, aç, kapat) HamaOS.onAction ile geri yollar. Başka hiçbir yetki yoktur.
let atOk = false;
try { atOk = ipcRenderer.sendSync('hama:at-ok') === true; } catch { atOk = false; }
if (atOk) {
  let actCb = null;
  const acts = [];
  const deliver = (a) => { if (actCb) { try { actCb(a); } catch { /* yoksay */ } } else if (acts.length < 20) acts.push(a); };
  // Paylaşım: kabuk dosyanın kendisini değil tek kullanımlık izni yollar; dosya burada okunup sayfaya veri adresi olarak verilir
  const toUrl = (f) => new Promise((res) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = () => res(''); r.readAsDataURL(new Blob([f.data], { type: f.type || 'application/octet-stream' })); });
  ipcRenderer.on('hama:at', async (_e, a) => {
    if (a && a.action === 'share') {
      const peer = String(a.peer || '').slice(0, 128);
      let files = null; try { files = await ipcRenderer.invoke('hama:readUpload', String(a.token || '')); } catch { files = null; }
      const f = files && files[0];
      if (!f) { deliver({ action: 'share', peer, error: 'read' }); return; }
      if (f.data.length > 20 * 1024 * 1024) { deliver({ action: 'share', peer, error: 'big' }); return; }
      deliver({ action: 'share', peer, name: String(f.name).slice(0, 200), type: String(f.type || ''), data: await toUrl(f) });
      return;
    }
    if (a && a.action === 'wa-import') {
      let files = null; try { files = await ipcRenderer.invoke('hama:readUpload', String(a.token || '')); } catch { files = null; }
      const f = files && files[0];
      if (!f) { deliver({ action: 'wa-import', error: 'read' }); return; }
      if (f.data.length > 1024 * 1024 * 1024) { deliver({ action: 'wa-import', error: 'big' }); return; }
      deliver({ action: 'wa-import', name: String(f.name).slice(0, 200), data: new Uint8Array(f.data) });
      return;
    }
    deliver(a);
  });
  const str = (v, n) => String(v == null ? '' : v).slice(0, n);
  const KINDS = ['message', 'call', 'call-end', 'unread', 'ready', 'contacts', 'shared'];
  const AV = /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/;
  contextBridge.exposeInMainWorld('HamaOS', {
    version: 1,
    notify: (n) => {
      if (!n || typeof n !== 'object' || !KINDS.includes(n.kind)) return;
      const av = typeof n.avatar === 'string' && n.avatar.length < 300000 && AV.test(n.avatar) ? n.avatar : '';
      const list = n.kind === 'contacts' && Array.isArray(n.list) ? n.list.slice(0, 150).filter((c) => c && typeof c.peer === 'string' && c.peer).map((c) => ({ peer: str(c.peer, 128), name: str(c.name, 80), avatar: typeof c.avatar === 'string' && c.avatar.length < 120000 && AV.test(c.avatar) ? c.avatar : '' })) : undefined;
      ipcRenderer.sendToHost('at', { kind: n.kind, key: str(n.key, 64), peer: str(n.peer, 128), name: str(n.name, 80), text: str(n.text, 1000), avatar: av, video: !!n.video, n: Math.max(0, Math.min(9999, n.n | 0)), list });
    },
    onAction: (cb) => { if (typeof cb !== 'function') return; actCb = cb; for (const a of acts.splice(0)) { try { cb(a); } catch { /* yoksay */ } } },
  });
}

// Sayfaya tıklanınca kabuk açık menüleri (hızlı ayarlar, başlatıcı...) kapatabilsin
let lastDown = 0;
window.addEventListener('pointerdown', () => { const n = Date.now(); if (n - lastDown < 150) return; lastDown = n; ipcRenderer.send('hama:guest-down'); }, true);

// Dosya yükleme: sitenin dosya seçicisi yerine Hama'nın kendi seçicisi açılır.
// Seçilen dosyalar kabuğun verdiği tek kullanımlık izinle okunur ve <input type=file>'a konur.
const pending = new Map();
let seq = 0;
document.addEventListener('click', (e) => {
  const el = (e.composedPath && e.composedPath()[0]) || e.target;
  if (!(el instanceof HTMLInputElement) || el.type !== 'file' || el.disabled) return;
  e.preventDefault();
  const id = ++seq;
  pending.set(id, el);
  ipcRenderer.sendToHost('pickfile', id, { multiple: !!el.multiple, accept: String(el.accept || '').slice(0, 300) });
}, true);
ipcRenderer.on('hama:picked', async (_e, id, token) => {
  const el = pending.get(id);
  pending.delete(id);
  if (!el) return;
  if (!token) { el.dispatchEvent(new Event('cancel')); return; }
  const files = await ipcRenderer.invoke('hama:readUpload', token);
  if (!files) return;
  const dt = new DataTransfer();
  for (const f of files) dt.items.add(new File([f.data], f.name, { type: f.type, lastModified: f.lastModified }));
  el.files = dt.files;
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
});
// Sayfaya eklenmemiş bir dosya kutusu kod ile açılırsa (input.click() / showPicker()) yakalanabilsin diye sayfaya eklenir
const filePatch = `(() => {
  const P = HTMLInputElement.prototype, oc = P.click, os = P.showPicker;
  const attach = (i) => { if (i.type === 'file' && !i.isConnected) { i.style.display = 'none'; (document.body || document.documentElement).appendChild(i); } };
  P.click = function () { attach(this); return oc.call(this); };
  if (os) P.showPicker = function () { if (this.type === 'file') { attach(this); return oc.call(this); } return os.call(this); };
})();`;
if (contextBridge.executeInMainWorld) contextBridge.executeInMainWorld({ func: new Function(filePatch) });
else webFrame.executeJavaScript(filePatch);

// Sitenin yazdır komutu (window.print) Hama'nın yazdır penceresini açar
let lastPrint = 0;
contextBridge.exposeInMainWorld('__hamaPrint', () => { const n = Date.now(); if (n - lastPrint < 1500) return; lastPrint = n; ipcRenderer.sendToHost('print'); });
const printPatch = `(() => { const p = window.__hamaPrint; window.print = function () { p(); }; })();`;
if (contextBridge.executeInMainWorld) contextBridge.executeInMainWorld({ func: new Function(printPatch) });
else webFrame.executeJavaScript(printPatch);

// Sitelerin "Farklı kaydet / Aç" penceresi (File System Access API) Electron'un eski GTK penceresini açıyordu.
// Bu özellik kapatılır; siteler normal indirme ve dosya seçme yoluna döner (Firefox'taki gibi).
const fsaPatch = `(() => { for (const k of ['showSaveFilePicker', 'showOpenFilePicker', 'showDirectoryPicker']) { try { delete window[k]; } catch {} try { delete Window.prototype[k]; } catch {} } })();`;
if (contextBridge.executeInMainWorld) contextBridge.executeInMainWorld({ func: new Function(fsaPatch) });
else webFrame.executeJavaScript(fsaPatch);

// Reklam engelleyici (sadece Tarayıcı sekmeleri): reklam kutuları gizlenir, YouTube reklamları atlanır.
// Sekme kaydı sayfa yüklenirken tamamlanmış olsun diye sayfa hazır olunca sorulur.
window.addEventListener('DOMContentLoaded', () => {
  let x = null;
  try { x = ipcRenderer.sendSync('hama:adblock-page'); } catch { return; }
  if (!x) return;
  try { if (x.css) webFrame.insertCSS(String(x.css)); } catch { /* yoksay */ }
  if (x.js) webFrame.executeJavaScript(String(x.js)).catch(() => {});
}, { once: true });

// Sayfanın içine tıklama kabuğa ulaşmaz; açık menü ve paneller "başka yere tıklandı" diye kapanabilsin diye haber verilir
window.addEventListener('pointerdown', () => { try { ipcRenderer.sendToHost('hama-pd'); } catch { /* yoksay */ } }, true);

// Ekran klavyesi: bir yazı alanına odaklanınca ya da dokununca kabuk klavyeyi açar, odak gidince kapatır
const kbEditable = (el) => !!el && (el.isContentEditable || el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && !/^(checkbox|radio|range|button|submit|reset|color|file|image|hidden)$/i.test(el.type || '')));
const kbPath = (e) => (e.composedPath && e.composedPath()[0]) || e.target;
// Odaktaki öğe gölge DOM'un içinde olabilir; çerçeve (iframe) içindeki alanı göremeyiz, o zaman klavye açık kalır
const kbDeep = () => { let a = document.activeElement; while (a && a.shadowRoot && a.shadowRoot.activeElement) a = a.shadowRoot.activeElement; return a && a.tagName === 'IFRAME' ? { isContentEditable: true } : a; };
let kbOn = false, kbT = 0;
const kbSend = (v) => { try { ipcRenderer.sendToHost('hama-kb', v); } catch { /* yoksay */ } };
window.addEventListener('focusin', (e) => { if (!kbEditable(kbPath(e))) return; clearTimeout(kbT); if (!kbOn) { kbOn = true; kbSend('on'); } }, true);
window.addEventListener('focusout', () => { clearTimeout(kbT); kbT = setTimeout(() => { if (kbOn && !kbEditable(kbDeep())) { kbOn = false; kbSend('off'); } }, 150); }, true);
window.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse' && kbEditable(kbPath(e))) { kbOn = true; kbSend('tap'); } }, true);
// Klavye açılınca pencere küçülür; yazılan alan görünür kalsın
ipcRenderer.on('hama:kbshown', () => { const a = kbDeep(); if (a && a.scrollIntoView) try { a.scrollIntoView({ block: 'nearest' }); } catch {} });

// Şifre kasası (tarayıcı sekmeleri): giriş alanına tıklanınca kabuk kayıtlı hesapları önerir, giriş yapılınca kaydetmeyi
// sorar. Sayfa kayıtlı şifreleri göremez; ana süreç sadece kullanıcı bir hesap seçince ve adres aynıysa doldurur.
{
  const vis = (el) => { try { const r = el.getBoundingClientRect(); return r.width > 20 && r.height > 8 && getComputedStyle(el).visibility !== 'hidden' && !el.disabled; } catch { return false; } };
  const pws = (root) => [...(root || document).querySelectorAll('input[type=password]')].filter(vis);
  const isUser = (el) => !!el && el.tagName === 'INPUT' && /^(text|email|tel|)$/i.test(el.getAttribute('type') || '') && !el.readOnly;
  const hintUser = (el) => isUser(el) && (/username|email/i.test(el.autocomplete || '') || el.type === 'email' || /user|e-?mail|login|eposta|kullan/i.test(`${el.name} ${el.id}`));
  const rootOf = (el) => (el && (el.form || el.closest('form'))) || document;
  const userFor = (pw) => { const a = [...rootOf(pw).querySelectorAll('input')].filter((x) => vis(x) && (isUser(x) || x === pw)), i = a.indexOf(pw), b = a.slice(0, i).filter(isUser); return b.reverse().find(hintUser) || b[0] || null; };
  let last = null, sent = '', watch = null, shown = false;
  const kind = (el) => { if (!el || el.tagName !== 'INPUT') return ''; if (el.type === 'password') { const l = pws(rootOf(el)); return /new-password/i.test(el.autocomplete || '') || l.length > 1 && el !== l[0] || l.length === 2 && l.every((x) => !x.value) && !/current/i.test(l[0].autocomplete || '') ? 'new' : 'login'; } return hintUser(el) || isUser(el) && pws(rootOf(el)).some((p) => userFor(p) === el) ? 'login' : ''; };
  window.addEventListener('click', (e) => {
    if (!e.isTrusted) return; const el = kbPath(e), k = kind(el);
    if (k && vis(el)) { last = el; shown = true; const r = el.getBoundingClientRect(); ipcRenderer.sendToHost('hama-vault', { x: r.left, y: r.top, w: r.width, h: r.height, k, e: !el.value }); return; }
    const b = el && el.closest && el.closest('button,input[type=submit],input[type=image],[role=button],a');
    if (b && (b.form || b.closest('form') ? /^(submit|image)$/.test(b.type || '') : /^\s*(log ?in|sign ?(in|up)|continue|next|register|giriş|oturum|devam|kaydol|üye|ileri)/i.test(b.textContent || b.value || ''))) grab();
  }, true);
  window.addEventListener('input', (e) => { if (shown && e.isTrusted) { shown = false; ipcRenderer.sendToHost('hama-vault', null); } }, true);
  window.addEventListener('keydown', (e) => { if (e.isTrusted && e.key === 'Enter' && kbPath(e).tagName === 'INPUT') grab(); }, true);
  window.addEventListener('submit', () => grab(), true);
  function grab() {
    const P = pws().filter((x) => x.value);
    if (!P.length) { const u = [...document.querySelectorAll('input')].find((x) => vis(x) && hintUser(x) && x.value); if (u) ipcRenderer.send('hama:vault-user', u.value.slice(0, 256)); return; }
    const pw = P[P.length - 1]; let u = userFor(P[0]); if (!u) u = [...rootOf(pw).querySelectorAll('input[autocomplete=username],input[type=email]')].find((x) => x.value) || null; // gizli ad alanı (iki adımlı giriş)
    if (P.length === 2 && P[0].value !== P[1].value && !/current|new/i.test(P[0].autocomplete + P[1].autocomplete)) return; // tekrar alanı tutmuyor
    const key = `${u ? u.value : ''}\n${pw.value}`; if (key !== sent) { sent = key; ipcRenderer.send('hama:vault-cand', u ? u.value.slice(0, 256) : '', pw.value); }
    // Sayfa değişmeden giriş yapan siteler: şifre alanı kaybolunca giriş olmuş sayılır
    clearInterval(watch); let n = 0; watch = setInterval(() => { if (!pw.isConnected || !vis(pw)) { clearInterval(watch); ipcRenderer.send('hama:vault-go'); } else if (++n > 24) { clearInterval(watch); sent = ''; } }, 500);
  }
  const setV = (el, v) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, v); for (const t of ['input', 'change']) el.dispatchEvent(new Event(t, { bubbles: true, composed: true })); };
  ipcRenderer.on('hama:vault-fill', (_e, m) => {
    if (!m || m.o !== location.origin) return; shown = false;
    const root = last && last.isConnected ? rootOf(last) : document, P = pws(root).length ? pws(root) : pws();
    if (m.gen) { P.filter((x) => !x.value || x === last).forEach((x) => setV(x, m.p)); return; }
    const pw = last && last.type === 'password' ? last : P[0], u = pw ? userFor(pw) : last && isUser(last) ? last : [...document.querySelectorAll('input')].find((x) => vis(x) && hintUser(x));
    if (u && m.u) setV(u, m.u); if (pw) { setV(pw, m.p); pw.focus(); }
  });
}

// Gizli site (küçültülmüş pencere, başka masaüstü, arka sekme, kilit ekranı) arka planda tam hızla çizmeye devam ediyordu:
// Electron'da <webview>'i gizlemek sayfaya "gizlisin" demiyor. Kabuk haber verir; sayfa kendini arka planda sanar
// (visibilitychange: siteler işini azaltır), animasyon kareleri ve CSS animasyonları durur, görününce kaldığı yerden devam eder.
// Zamanlayıcılar ve bağlantılar çalışmaya devam eder: bildirimler gelir, müzik çalar.
const visPatch = `(() => {
  if (window.__hamaVis) return;
  let hidden = false, seq = 0, css = null;
  const q = new Map(), raf = window.requestAnimationFrame.bind(window), caf = window.cancelAnimationFrame.bind(window);
  const D = Document.prototype, vs = Object.getOwnPropertyDescriptor(D, 'visibilityState'), hd = Object.getOwnPropertyDescriptor(D, 'hidden');
  try {
    Object.defineProperty(D, 'visibilityState', { configurable: true, enumerable: true, get() { return hidden ? 'hidden' : vs.get.call(this); } });
    Object.defineProperty(D, 'hidden', { configurable: true, enumerable: true, get() { return hidden || hd.get.call(this); } });
  } catch {}
  window.requestAnimationFrame = function requestAnimationFrame(cb) { if (!hidden) return raf(cb); const id = -(++seq); q.set(id, cb); return id; };
  window.cancelAnimationFrame = function cancelAnimationFrame(id) { if (id < 0) q.delete(id); else caf(id); };
  window.__hamaVis = (h) => {
    h = !!h; if (h === hidden) return; hidden = h;
    if (h) { css = document.createElement('style'); css.textContent = '*,*::before,*::after{animation-play-state:paused!important}'; (document.head || document.documentElement).appendChild(css); }
    else if (css) { css.remove(); css = null; }
    try { document.dispatchEvent(new Event('visibilitychange')); } catch {}
    if (!h) { const cbs = [...q.values()]; q.clear(); for (const cb of cbs) raf(cb); }
  };
})();`;
if (contextBridge.executeInMainWorld) contextBridge.executeInMainWorld({ func: new Function(visPatch) });
else webFrame.executeJavaScript(visPatch);
const setVis = (h) => {
  const f = new Function('h', 'if (window.__hamaVis) window.__hamaVis(h);');
  if (contextBridge.executeInMainWorld) { try { contextBridge.executeInMainWorld({ func: f, args: [!!h] }); return; } catch { /* eski sürüm */ } }
  webFrame.executeJavaScript(`window.__hamaVis && window.__hamaVis(${h ? 'true' : 'false'})`).catch(() => {});
};
ipcRenderer.on('hama:vis', (_e, h) => setVis(h));

// Performans günlüğü: sitenin kendi kodunun ekranı ne kadar takdığı (50 ms'den uzun işler), yarım dakikada bir
if (window.PerformanceObserver) {
  let ms = 0, n = 0;
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) { ms += e.duration; n++; } }).observe({ type: 'longtask', buffered: false }); } catch { /* yok */ }
  setInterval(() => { if (n) { ipcRenderer.send('hama:perf-guest', Math.round(ms), n); ms = 0; n = 0; } }, 30000);
}
