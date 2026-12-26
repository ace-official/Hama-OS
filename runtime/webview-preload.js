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
// Kumandanın imleciyle tıklandı: yazı alanına denk geldiyse kabuk ekran klavyesini açar
ipcRenderer.on('hama:kbask', () => { const a = kbDeep(); if (a && a.tagName && kbEditable(a)) { kbOn = true; kbSend('tap'); } });
// Klavye açılınca pencere küçülür; yazılan alan görünür kalsın
ipcRenderer.on('hama:kbshown', () => { const a = kbDeep(); if (a && a.scrollIntoView) try { a.scrollIntoView({ block: 'nearest' }); } catch {} });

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
// Uykudan önce oynayan video ve ses durur, kilit açılınca kaldığı yerden devam eder. Aramalara (srcObject) dokunulmaz.
let uyuyan = [];
ipcRenderer.on('hama:uyku', (_e, u) => {
  if (u) { for (const m of document.querySelectorAll('video,audio')) if (!m.paused && !m.srcObject && !uyuyan.includes(m)) { uyuyan.push(m); m.pause(); } return; }
  const L = uyuyan; uyuyan = []; for (const m of L) if (m.isConnected && m.paused) m.play().catch(() => {});
});

// Ok bu sitenin üstünde kaldıysa ekrandan yalnızca site silebilir (Chromium oku altındaki sayfadan alır). Kumandaya geçilince
// kabuk haber verir: 0 göster, 1/2 gizle (iki eş değer arasında geçiş, ekrana yeniden "gizle" gönderir).
let curK = null, curM = 0;
const CURS = ['', 'none', 'url(data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAC0lEQVR4nGNgAAIAAAUAAXpeqz8AAAAASUVORK5CYII=) 0 0,none'];
function curPut(m) { const k = curK; curK = m ? webFrame.insertCSS(`*,*::before,*::after{cursor:${CURS[m]}!important}`, { cssOrigin: 'user' }) : null; if (k) webFrame.removeInsertedCSS(k); }
ipcRenderer.on('hama:cur', (_e, m) => { m = CURS[m] ? m : 0; if (m === curM) return; curM = m; try { curPut(m); } catch { /* sayfa kapanıyor */ } });
// Tıklanabilen yerler imleçten anlaşılır (hands): o sırada stil bir anlığına kalkar, ekrana yansımaz
function curBare(f) { if (!curM) return f(); try { curPut(0); return f(); } finally { curPut(curM); } }

// Performans günlüğü: sitenin kendi kodunun ekranı ne kadar takdığı (50 ms'den uzun işler), yarım dakikada bir
if (window.PerformanceObserver) {
  let ms = 0, n = 0;
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) { ms += e.duration; n++; } }).observe({ type: 'longtask', buffered: false }); } catch { /* yok */ }
  setInterval(() => { if (n) { ipcRenderer.send('hama:perf-guest', Math.round(ms), n); ms = 0; n = 0; } }, 30000);
}

// Tam ekranda parmakla alttan yukarı çekince Hama'nın barı gelir (tıklamayı ana süreç yakalar)
{
  let y0 = 0; addEventListener('touchstart', (e) => { const y = e.touches[0].clientY; y0 = e.isTrusted && document.fullscreenElement && y > innerHeight - 24 ? y : 0; }, { capture: true, passive: true });
  addEventListener('touchmove', (e) => { if (y0 && y0 - e.touches[0].clientY > 24) { y0 = 0; try { ipcRenderer.sendToHost('hama-nav', 'dock'); } catch { /* yoksay */ } } }, { capture: true, passive: true });
}
// YouTube ve Twitch'in televizyon arayüzleri kumandayı kendisi kullanır: tuşlar olduğu gibi ona gider, çerçeve gezmez
const TVPAGE = (location.hostname === 'www.youtube.com' && /^\/tv(\/|$)/.test(location.pathname)) || /\.tv\.twitch\.tv$/.test(location.hostname)
  || (/ Cobalt\//.test(navigator.userAgent) && location.hostname === 'accounts.google.com');
if (TVPAGE) {
  const K = { up: 'Up', down: 'Down', left: 'Left', right: 'Right', ok: 'Enter', back: 'Escape' };
  ipcRenderer.on('hama:nav', (_e, k) => { if (!K[k]) return; ipcRenderer.send('hama:nav-key', K[k]);
    // Sayfa boşsa (internet yok, hâlâ yükleniyor) geri tuşu yanıtsız kalır: kabuk uygulamadan çıkarır
    if (k === 'back' && document.body && document.body.innerText.trim()) ipcRenderer.sendToHost('hama-nav', 'done'); });
  addEventListener('keydown', (e) => { if (!e.isTrusted) return; ipcRenderer.sendToHost('hama-nav', 'key'); if (e.key === 'Escape' && !e.repeat) geri(); }, true);
  // Geri tuşu hiçbir şeyi değiştirmediyse (internet yok ekranı, takılmış sayfa) kullanıcı içeride kalmaz, uygulamadan çıkılır
  let geriT = 0; function geri() {
    const cik = () => ipcRenderer.sendToHost('hama-nav', 'back'), b = document.body; clearTimeout(geriT);
    if (!navigator.onLine || (/twitch/.test(location.hostname) && location.pathname === '/') || !(b && b.innerText.trim())) return cik();
    const u = location.href, a = document.activeElement; let n = 0; const mo = new MutationObserver((L) => { n += L.length; });
    mo.observe(b, { subtree: true, childList: true, attributes: true });
    geriT = setTimeout(() => { mo.disconnect(); if (!n && location.href === u && document.activeElement === a) cik(); }, 700);
  }
  let mvAt = 0; addEventListener('mousemove', (e) => { if (e.isTrusted && (e.movementX || e.movementY) && Date.now() - mvAt > 500) { mvAt = Date.now(); ipcRenderer.sendToHost('hama-nav', 'mouse'); } }, true);
}
// Sitelerde ok tuşlarıyla gezinme: televizyonda fare ve dokunmatik yüzey yok. Ok tuşu seçimi sayfadaki en yakın bağlantıya
// ya da düğmeye götürür, Enter gerçek bir tıklama yapar. Videoda Enter tam ekrana alır; tam ekranda Enter durdurur/oynatır, sağ-sol
// 10 saniye sarar, yukarı-aşağı sesi değiştirir. Oyun ve harita (canvas) ile çerçeve (iframe) içine Enter'la girilir, Esc ile çıkılır.
if (!TVPAGE) {
  const KEYS = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' };
  const SEL = 'a[href],button,input:not([type=hidden]),select,textarea,summary,video,canvas,iframe,[contenteditable=""],[contenteditable=true],[onclick],[tabindex]:not([tabindex^="-"]),'
    + ['button', 'link', 'tab', 'menuitem', 'menuitemradio', 'menuitemcheckbox', 'option', 'checkbox', 'radio', 'switch', 'slider', 'textbox', 'combobox', 'searchbox', 'treeitem'].map((r) => `[role=${r}]`).join();
  const still = matchMedia('(prefers-reduced-motion:reduce)');
  let own = 0, tgt = null, tr = null, box = null, inside = null, timer = 0, miss = 0, raf = 0, eaten = new Set();
  const host = (...a) => { try { ipcRenderer.sendToHost('hama-nav', ...a); } catch { /* yoksay */ } };
  const rect = (e) => {
    let b = e.getBoundingClientRect();
    // İçi resimle dolu ama kendisi ince satır olan bağlantılar: içindekilerin kutusu alınır
    if ((b.width < 6 || b.height < 6) && e.firstElementChild) b = e.firstElementChild.getBoundingClientRect();
    return b;
  };
  const text = (e) => kbEditable(e);
  const multi = (e) => e && (e.isContentEditable || e.tagName === 'TEXTAREA');
  const up1 = (e) => e.parentElement || (e.getRootNode && e.getRootNode().host) || null;
  const has = (a, b) => { for (let q = b; q; q = up1(q)) if (q === a) return true; return false; };
  function all(root, out) {
    for (const e of root.querySelectorAll(SEL)) out.push(e);
    const w = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT); let n = 0;
    while (w.nextNode() && n++ < 60000) if (w.currentNode.shadowRoot && w.currentNode !== box) all(w.currentNode.shadowRoot, out);
    return out;
  }
  // Düğme diye işaretlenmemiş ama tıklanabilen kutular (sohbet satırı, kart): imleç üstünde el işaretine dönüşen en dıştaki öğe
  function hands(root, out) {
    const w = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT, { acceptNode(e) {
      if (n > 20000 || e === box || /^(SVG|SCRIPT|STYLE|HEAD|TEMPLATE)$/i.test(e.tagName)) return NodeFilter.FILTER_REJECT; n++;
      const c = getComputedStyle(e); if (c.display === 'none') return NodeFilter.FILTER_REJECT;
      if (c.cursor === 'pointer' && c.pointerEvents !== 'none') { const b = e.getBoundingClientRect(); if (b.width >= 16 && b.height >= 16 && !big(b)) { out.push(e); return NodeFilter.FILTER_REJECT; } }
      if (e.shadowRoot) hands(e.shadowRoot, out); return NodeFilter.FILTER_SKIP; } });
    let n = 0; while (w.nextNode()); return out;
  }
  const big = (b) => b.width * b.height > innerWidth * innerHeight * 0.5;
  function ok(e) {
    if (!e.isConnected || e.disabled || e.closest('[inert]') || (e.closest('[aria-hidden=true]') && !(e.tagName === 'A' && e.href && e.offsetWidth > 100 && e.offsetHeight > 60)) || !e.checkVisibility({ visibilityProperty: true })) return false;
    const b = rect(e); if (b.width < 6 || b.height < 6) return false;
    if (e.tagName === 'IFRAME' || e.tagName === 'CANVAS') return b.width > 120 && b.height > 90;
    if (e.tagName === 'VIDEO') return b.width > 160 && b.height > 90;
    return !(big(b) && !e.matches('a[href],textarea'));
  }
  const pinned = (e) => { for (let q = e; q && q.nodeType === 1; q = up1(q)) { const p = getComputedStyle(q).position; if (p === 'fixed' || p === 'sticky') return q; } return null; };
  const deep = (x, y) => { let e = document.elementFromPoint(x, y); while (e && e.shadowRoot) { const i = e.shadowRoot.elementFromPoint(x, y); if (!i || i === e) break; e = i; } return e; };
  // Üstü başka bir şeyle (açılır pencere gibi) kapalı olanlar atlanır. Yapışkan üst çubuğun altında kalanlar sayılır: sayfa kayınca görünür.
  function covered(e, b) {
    if (e.tagName === 'VIDEO' || e.tagName === 'IFRAME' || e.tagName === 'CANVAS') return false;
    const x = (Math.max(0, b.left) + Math.min(innerWidth, b.right)) / 2, y = (Math.max(0, b.top) + Math.min(innerHeight, b.bottom)) / 2;
    if (b.bottom <= 2 || b.top >= innerHeight - 2 || b.right <= 2 || b.left >= innerWidth - 2) return false;
    for (const [px, py] of [[x, y], [Math.max(1, b.left + 5), Math.max(1, b.top + 5)], [Math.min(innerWidth - 1, b.right - 5), Math.min(innerHeight - 1, b.bottom - 5)]]) {
      const h = deep(px, py); if (!h || has(e, h) || has(h, e)) return false;
      const p = pinned(h); if (p && !has(p, e) && p.getBoundingClientRect().height < innerHeight * 0.35) return false;
    }
    return true;
  }
  function modal() { let m = null; for (const e of document.querySelectorAll('dialog[open],[aria-modal=true]')) if (e.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && e.getBoundingClientRect().width > 60) m = e; return m; }
  function cands() {
    const m = modal(), L = [], A = all(m || document, []), H = new Set(A);
    for (const e of curBare(() => hands(m || document.body || document.documentElement, []))) if (!H.has(e) && !(e.tagName === 'LABEL' && e.control && H.has(e.control))) A.push(e);
    for (const e of A) {
      if (!ok(e)) continue; const b = rect(e);
      if (b.bottom < -innerHeight || b.top > innerHeight * 2 || b.right < -innerWidth || b.left > innerWidth * 2) continue;
      if (covered(e, b)) continue; L.push({ e, b });
    }
    // Aynı yeri kaplayan iç içe öğelerden dıştaki, aynı adrese giden bitişik bağlantılardan büyük olan kalır
    const S = new Set(L.map((x) => x.e)), near = (a, b) => Math.abs(a.left - b.left) < 6 && Math.abs(a.top - b.top) < 6 && Math.abs(a.right - b.right) < 6 && Math.abs(a.bottom - b.bottom) < 6;
    const R = new Map(L.map((x) => [x.e, x.b])), hrefs = new Map();
    let K = L.filter(({ e, b }) => { if (text(e) || e.tagName === 'SELECT') return true; for (let q = up1(e); q; q = up1(q)) if (S.has(q) && near(R.get(q), b)) return false; return true; });
    K = K.filter(({ e, b }) => !(e.matches('[tabindex],[onclick]') && !e.matches('a,button,input,select,textarea,summary,[role]') && b.width * b.height > innerWidth * innerHeight * 0.25 && K.some((x) => x.e !== e && has(e, x.e))));
    // Kartın yanındaki yazı kutusu da kartın kendisi sayılır: aynı yere gidenlerden resimli olan kalır
    const pic = (x) => (x.p === undefined ? (x.p = /^(IMG|VIDEO|PICTURE)$/.test(x.e.tagName) || !!x.e.querySelector('img,video,picture') ? (x.e.href ? 2 : 1) : 0) : x.p), goes = (x) => { const q = x.e.href ? x.e : H.has(x.e) || x.e.matches('button,input,select,textarea') ? null : x.e.querySelector('a[href]'); return q && typeof q.href === 'string' ? q.href : ''; };
    for (const x of K) if (goes(x)) { const k = goes(x); if (!hrefs.has(k)) hrefs.set(k, []); hrefs.get(k).push(x); }
    const drop = new Set(); for (const G of hrefs.values()) { if (G.length < 2) continue; G.sort((a, b) => pic(b) * (b.b.width > 60) - pic(a) * (a.b.width > 60) || b.b.width * b.b.height - a.b.width * a.b.height); for (let i = 1; i < G.length; i++) if (G.slice(0, i).some((g) => !drop.has(g) && gapOf(g.b, G[i].b) < 48)) drop.add(G[i]); }
    return K.filter((x) => !drop.has(x));
  }
  const gapOf = (a, b) => Math.max(0, a.left - b.right, b.left - a.right) + Math.max(0, a.top - b.bottom, b.top - a.bottom);

  /* Çerçeve: sayfanın stilinden etkilenmesin diye kapalı gölge DOM'da ve en üst katmanda durur */
  let ring = null;
  function ringOn(e) {
    if (!box) {
      box = document.createElement('div'); box.setAttribute('popover', 'manual'); box.setAttribute('aria-hidden', 'true');
      const s = box.attachShadow({ mode: 'closed' }); ring = document.createElement('div'); s.append(ring);
      Object.assign(ring.style, { position: 'absolute', left: '0', top: '0', borderRadius: '4px', transition: 'transform .13s cubic-bezier(.2,.85,.2,1),width .13s cubic-bezier(.2,.85,.2,1),height .13s cubic-bezier(.2,.85,.2,1),opacity .6s' });
      const I = { position: 'fixed', inset: '0', width: '100vw', height: '100vh', 'max-width': 'none', 'max-height': 'none', margin: '0', padding: '0', border: '0', background: 'transparent', 'pointer-events': 'none', overflow: 'hidden', 'z-index': '2147483647', transform: 'none', opacity: '1' };
      for (const k in I) box.style.setProperty(k, I[k], 'important');
    }
    if (!box.isConnected) document.documentElement.append(box);
    const was = tgt && box._on; tgt = e; miss = 0;
    try { if (box.matches(':popover-open')) { if (!was || modal() !== box._m) { box.hidePopover(); box.showPopover(); } } else box.showPopover(); } catch { /* eski sayfa */ }
    box._m = modal(); box._on = true; box.style.setProperty('display', 'block', 'important'); vis = gut(e); tone(e); place(!was); follow();
    if (!timer) timer = setInterval(track, 200); awake();
  }
  // Bir süre yerinden oynamazsa yavaşça kaybolur; tuşa basılınca animasyonsuz geri gelir
  let idle = 0, faded = false;
  function awake() { if (!ring) return; if (faded) { faded = false; ring.style.transitionDuration = '0s'; ring.style.opacity = '1'; void ring.offsetWidth; requestAnimationFrame(() => { ring.style.transitionDuration = ''; }); } clearTimeout(idle); idle = setTimeout(() => { if (!box || !box._on) return; faded = true; ring.style.opacity = '0'; }, 4000); }
  function ringOff() { if (box) { box._on = false; box.style.setProperty('display', 'none', 'important'); } clearInterval(timer); timer = 0; }
  // Satır içi bağlantının içinde resim ya da kutu varsa çerçeve onu sarar
  let vis = null;
  const gut = (e) => { const c = e.firstElementChild; return getComputedStyle(e).display === 'inline' && c && (/^(IMG|PICTURE|VIDEO|SVG)$/i.test(c.tagName) || getComputedStyle(c).display !== 'inline') && c.getBoundingClientRect().height > 20 ? c : e; };
  // Açık renkli sayfada koyu, koyu sayfada açık tonla belirginleşir
  function tone(e) {
    let q = e.matches('a,video,iframe,canvas') ? e : up1(e), c = null; for (; q; q = up1(q)) { const m = /rgba?\(([\d.]+), ([\d.]+), ([\d.]+)(?:, ([\d.]+))?/.exec(getComputedStyle(q).backgroundColor); if (m && (m[4] === undefined || +m[4] > 0.5)) { c = m; break; } }
    const light = !c || 0.3 * c[1] + 0.59 * c[2] + 0.11 * c[3] > 140, b = rect(e), img = [e, ...e.querySelectorAll('img,video,picture')].filter((q) => /^(IMG|VIDEO|PICTURE)$/.test(q.tagName)).some((q) => { const a = q.getBoundingClientRect(); return a.width * a.height > b.width * b.height * 0.4; });
    ring.style.background = light && !img ? 'rgba(20,24,27,.13)' : 'rgba(255,255,255,.17)'; ring.style.boxShadow = light ? '0 6px 22px rgba(20,24,27,.45)' : '0 6px 22px rgba(0,0,0,.6)';
  }
  function place(jump) {
    const b = tr = rect(vis), p = getComputedStyle(vis).display === 'inline' && vis.tagName !== 'IMG' ? 4 : 0, w = b.width + p * 2, h = b.height + p * 2, l = b.left - (w - b.width) / 2, t = b.top - (h - b.height) / 2;
    if (jump) ring.style.transitionDuration = '0s';
    ring.style.width = w + 'px'; ring.style.height = h + 'px'; ring.style.transform = `translate(${l}px,${t}px)`; const q = getComputedStyle(vis).borderRadius; ring.style.borderRadius = q && !/^0px/.test(q) ? q : '4px';
    if (jump) { void ring.offsetWidth; if (!faded) ring.style.transitionDuration = ''; }
  }
  // Sayfa kayarken çerçeve öğeyle birlikte gider
  function follow() { cancelAnimationFrame(raf); const t0 = performance.now(); const f = () => { if (!box || !box._on || !tgt || !tgt.isConnected) return; if (!vis.isConnected) { vis = gut(tgt); } const b = rect(vis); if (Math.abs(b.left - tr.left) > 0.5 || Math.abs(b.top - tr.top) > 0.5) place(true); if (performance.now() - t0 < 700) raf = requestAnimationFrame(f); }; raf = requestAnimationFrame(f); }
  addEventListener('scroll', () => { if (box && box._on) follow(); }, { capture: true, passive: true });
  const dist = (b, x, y) => Math.hypot(b.left + b.width / 2 - x, b.top + b.height / 2 - y);
  // Sayfa yenilenince (liste değişince) çerçeve aynı yerdeki yeni öğeye geçer
  function track() {
    if (!box || !box._on) return; if (document.fullscreenElement) return ringOff();
    const m = modal(); if (m && tgt && !has(m, tgt)) { const f = first(cands()); if (f) return ringOn(f); }
    // Üstüne pencere açıldıysa seçim onun içine geçer (dialog diye işaretlenmemiş olsa da)
    if (tgt && ok(tgt) && !covered(tgt, rect(tgt))) { miss = 0; if (!vis.isConnected) { vis = gut(tgt); } const b = rect(vis); if (['left', 'top', 'width', 'height'].some((k) => Math.abs(b[k] - tr[k]) > 0.6)) place(false); return; }
    if (++miss < 2) return; const x = tr.left + tr.width / 2, y = tr.top + tr.height / 2, L = cands().filter((c) => c.b.bottom > 0 && c.b.top < innerHeight).sort((a, b) => dist(a.b, x, y) - dist(b.b, x, y));
    if (L[0]) ringOn(L[0].e); else { tgt = null; ringOff(); }
  }
  function first(L) {
    const V = L.filter(({ b }) => b.bottom > 4 && b.top < innerHeight - 4 && b.right > 4 && b.left < innerWidth - 4), M = V.filter(({ e }) => e.closest('main,[role=main],#main,#content,article') && !pinned(e)), Q = M.length ? M : V;
    // Önce büyük video, sonra içerikteki büyük kartlar (küçük resimler), yoksa en üstteki öğe
    const film = V.find(({ e, b }) => e.tagName === 'VIDEO' && b.width * b.height > innerWidth * innerHeight * 0.2); if (film) return film.e;
    const C = V.filter(({ e, b }) => !pinned(e) && b.width >= 110 && b.height >= 70 && !text(e)), P = C.length > 2 ? C : Q;
    return P.length ? P.reduce((m, c) => (c.b.top < m.b.top - 10 || (Math.abs(c.b.top - m.b.top) <= 10 && c.b.left < m.b.left) ? c : m)).e : null;
  }
  function reveal(e) {
    if (pinned(e) && !scroller(e, true)) return; const b = rect(e), y = b.top < innerHeight * 0.14 || b.bottom > innerHeight * 0.86, x = b.left < 12 || b.right > innerWidth - 12; let clip = false;
    for (let q = up1(e); q && q !== document.body && q !== document.documentElement; q = up1(q)) { const c = getComputedStyle(q); if (!/auto|scroll|hidden/.test(c.overflowX + c.overflowY)) continue; const a = q.getBoundingClientRect(); if (b.left < a.left - 2 || b.right > a.right + 2 || b.top < a.top - 2 || b.bottom > a.bottom + 2) clip = true; }
    if (y || x || clip) e.scrollIntoView({ block: b.height > innerHeight * 0.8 ? 'start' : y ? 'center' : 'nearest', inline: x || clip ? 'center' : 'nearest', behavior: still.matches ? 'auto' : 'smooth' });
  }
  function scroller(e, inner) { for (let q = e; q && q !== document.body && q !== document.documentElement; q = up1(q)) if (q.scrollHeight > q.clientHeight + 8 && /auto|scroll/.test(getComputedStyle(q).overflowY)) return q; return inner ? null : document.scrollingElement || document.documentElement; }
  const roll = (q, sg) => { const y0 = q.scrollTop, max = q.scrollHeight - q.clientHeight; if (sg < 0 ? y0 <= 1 : y0 >= max - 1) return false; q.scrollBy({ top: sg * Math.min(innerHeight * 0.6, q.clientHeight * 0.7), behavior: still.matches ? 'auto' : 'smooth' }); return true; };
  function step(e, n) {
    if (e.tagName === 'SELECT') { const i = Math.max(0, Math.min(e.options.length - 1, e.selectedIndex + n)); if (i === e.selectedIndex) return; e.selectedIndex = i; }
    else { const lo = +e.min || 0, hi = e.max === '' ? 100 : +e.max; e.value = Math.max(lo, Math.min(hi, +e.value + n * Math.max(+e.step || 0, (hi - lo) / 20))); }
    for (const k of ['input', 'change']) e.dispatchEvent(new Event(k, { bubbles: true }));
  }
  // Yolun üstündeki kayan alan (sohbet geçmişi, liste): seçili öğe içinde olmasa da ok tuşu önce onu kaydırır
  let lastQ = null, lastC = null, fresh = '';
  function areaAt(c, sg) { const x = Math.max(4, Math.min(innerWidth - 4, c.left + c.width / 2)); for (const k of [40, 110, 200]) { const y = sg < 0 ? c.top - k : c.bottom + k; if (y < 2 || y > innerHeight - 2) break; const h = deep(x, y), q = h && scroller(h, true); if (q && q.clientHeight > 120) return q; } return null; }
  function move(d) {
    const h = d === 'left' || d === 'right', sg = d === 'right' || d === 'down' ? 1 : -1;
    if (h && tgt && box && box._on && tgt.matches('select,input[type=range]')) return step(tgt, sg);
    const L = cands(); if (!L.length) { if (h || !roll(scroller(document.body), sg)) { if (d === 'up') host('out', d); } return; }
    const a = kbDeep(), cur = tgt && ok(tgt) && box && box._on ? tgt : text(a) && ok(a) ? a : null;
    // Sayfa yeni açıldıysa (içerik sonradan yüklenir) ilk ok tuşu asıl içeriğe götürür
    if (fresh !== location.href) { const same = fresh && cur && !covered(cur, rect(cur)); fresh = location.href; if (!same && !text(cur || document.body)) { const f = first(L); if (f && f !== cur) { ringOn(f); reveal(f); return; } } }
    if (!cur) { const f = first(L); if (f) { ringOn(f); reveal(f); } else if (!h) roll(scroller(document.body), sg); return; }
    const c = rect(cur), cx = c.left + c.width / 2, cy = c.top + c.height / 2; let best = null, bs = 1e9, slant = null, ss = 1e9;
    for (const { e, b } of L) {
      if (e === cur) continue; const x = b.left + b.width / 2, y = b.top + b.height / 2, m = h ? (x - cx) * sg : (y - cy) * sg; if (m < 3) continue;
      const over = !h && (has(e, cur) || has(cur, e)), gap = Math.max(0, h ? (sg > 0 ? b.left - c.right : c.left - b.right) : (sg > 0 ? b.top - c.bottom : c.top - b.bottom));
      const side = Math.max(0, h ? Math.max(b.top - c.bottom, c.top - b.bottom) : Math.max(b.left - c.right, c.left - b.right)), off = h ? Math.abs(y - cy) : Math.abs(x - cx);
      if (!h && side > 0 && (sg > 0 ? b.top < c.bottom - 4 : b.bottom > c.top + 4)) continue; // yanındaki öğe aşağı ya da yukarı sayılmaz
      // Yanda tam hizada bir şey yoksa o yöndeki en yakın görünen öğeye gidilir (sohbet listesinden mesaj kutusuna gibi)
      if (h && side > 4) { if ((sg > 0 ? b.left >= c.right - 6 : b.right <= c.left + 6) && b.bottom > 0 && b.top < innerHeight) { const v = gap + side * 1.2 + (pinned(e) && pinned(e) !== pinned(cur) ? innerHeight * 0.6 : 0); if (v < ss) { ss = v; slant = { e, b, gap }; } } continue; }
      const v = gap + side * 3 + off * 0.35 + m * 0.15 + (over ? 40 : 0) + (!h && side > 0 ? innerHeight : 0); if (v < bs) { bs = v; best = { e, b, gap }; }
    }
    if (h && !best) best = slant;
    if (!h) {
      if (lastC !== cur) { lastQ = null; lastC = cur; } let q = areaAt(c, sg); if (q && (q.contains(cur) || (best && q.contains(best.e)))) q = null; if (!q && lastQ && lastQ.isConnected && !lastQ.contains(cur) && !best) q = lastQ;
      if (q && roll(q, sg)) { lastQ = q; if (!text(cur)) ringOn(cur); return; }
    }
    if (text(a)) a.blur();
    // Bir sonraki öğe ekrandan uzaktaysa önce sayfa kayar; aradaki yazılar okunmadan geçilmesin
    if (!h) { const q = scroller(cur), far = best ? (sg > 0 ? best.b.top - innerHeight : -best.b.bottom) : 0; if ((!best || far > innerHeight * 0.45) && roll(q, sg)) { ringOn(cur); return; } if (!best && q !== document.scrollingElement && roll(document.scrollingElement, sg)) return; }
    if (!best) { if (d === 'up') { ringOff(); host('out', d); } return; }
    ringOn(best.e); reveal(best.e);
  }

  /* Tıklama ve video */
  const film = () => { const f = document.fullscreenElement; if (!f) return null; const d = f.tagName === 'VIDEO' ? f : [...f.querySelectorAll('video'), ...all(f, []).filter((e) => e.tagName === 'VIDEO')].find((v) => { const b = v.getBoundingClientRect(); return b.width * b.height > innerWidth * innerHeight * 0.35; }); return d || null; };
  function toggle(v) { if (v.paused) v.play().catch(() => {}); else v.pause(); }
  function cinema(v) {
    const b = v.getBoundingClientRect(); let q = v; for (let p = up1(v); p && p !== document.body && p !== document.documentElement; p = up1(p)) { const r = p.getBoundingClientRect(); if (r.width > b.width * 1.12 || r.height > b.height * 1.35) break; if (r.width > b.width * 0.9 && p instanceof HTMLElement) q = p; }
    if (v.paused) v.play().catch(() => {}); ringOff(); q.requestFullscreen().catch(() => { toggle(v); });
  }
  function press() {
    const m = modal(); if (m && tgt && !has(m, tgt)) track();
    const e = tgt; if (!e || !ok(e) || !box || !box._on) return false;
    if (e.tagName === 'VIDEO') { cinema(e); return true; }
    if (e.tagName === 'SELECT') { step(e, e.selectedIndex === e.options.length - 1 ? -e.selectedIndex : 1); return true; }
    const b = rect(e), x = (Math.max(1, b.left) + Math.min(innerWidth - 1, b.right)) / 2, y = (Math.max(1, b.top) + Math.min(innerHeight - 1, b.bottom)) / 2, h = deep(x, y);
    if (e.tagName === 'CANVAS' || e.tagName === 'IFRAME') { inside = e; ringOff(); host('in', true); }
    // Gerçek fare tıklaması; tam ortası kapalıysa öğeye doğrudan tıklanır
    if (h && (has(e, h) || has(h, e))) { const z = webFrame.getZoomFactor() || 1; own = performance.now(); ipcRenderer.send('hama:nav-click', x * z, y * z); if (text(e)) setTimeout(() => { if (!text(kbDeep())) e.focus(); ringOff(); host('text'); }, 160); }
    else { e.focus({ preventScroll: true }); e.click(); if (text(e)) { ringOff(); host('text'); } }
    return true;
  }
  function leave() { const e = inside; inside = null; host('in', false); if (e && e.isConnected) { const a = document.activeElement; if (a && a !== document.body) a.blur(); window.focus(); ringOn(e); } }
  function nav(k) {
    if (k === 'back') { host(nav('exit') ? 'done' : 'back'); return true; } // önce bu: tam ekran videodan da Geri ile çıkılır
    const v = film(); if (v) {
      if (k === 'ok') toggle(v); else if (k === 'left' || k === 'right') { if (Number.isFinite(v.duration)) v.currentTime = Math.max(0, Math.min(v.duration - 0.5, v.currentTime + (k === 'left' ? -10 : 10))); } else if (k === 'up' || k === 'down') host('vol', k === 'up' ? 5 : -5); else if (k === 'exit') { document.exitFullscreen().catch(() => {}); return true; } else return false; return true; }
    if (k === 'exit') { if (inside) { leave(); return true; } if (document.fullscreenElement) { document.exitFullscreen().catch(() => {}); return true; } return false; }
    if (document.fullscreenElement || inside) return false;
    if (k === 'show') { if (!(box && box._on) && !text(kbDeep())) { const f = tgt && ok(tgt) ? tgt : first(cands()); if (f) ringOn(f); } return true; }
    if (k === 'ok') return press(); if (KEYS['Arrow' + k[0].toUpperCase() + k.slice(1)]) { move(k); return true; } return false;
  }
  const eat = (e) => { e.preventDefault(); e.stopImmediatePropagation(); eaten.add(e.key); };
  addEventListener('keydown', (e) => {
    if (!e.isTrusted || e.ctrlKey || e.altKey || e.metaKey || e.shiftKey || e.isComposing) return; const d = KEYS[e.key], T = kbDeep();
    if (inside) { if (!inside.isConnected) inside = null; else { if (e.key === 'Escape') { eat(e); leave(); } return; } }
    if (d || e.key === 'Enter') { host('key'); awake(); }
    if (text(T)) {
      if (e.key === 'Escape') { const b = T; setTimeout(() => { if (kbDeep() === b && !e.defaultPrevented) { b.blur(); ringOn(b); } }); return; }
      if (d && multi(T)) { // Çok satırlı kutuda ok tuşu önce yazının içinde gezer; imleç yerinden oynamazsa kutudan çıkılır
        const at = () => { const s = getSelection(); return T.isContentEditable ? [s.focusNode, s.focusOffset] : [T.selectionStart, T.selectionEnd]; }, p = at();
        setTimeout(() => { const q = at(); if (!e.defaultPrevented && kbDeep() === T && p[0] === q[0] && p[1] === q[1]) { tgt = T; move(d); } }, 30); return; }
      if (!d) return; if (d === 'left' || d === 'right') { if (T.value) return; }
      // Öneri listesi olan arama kutuları yukarı/aşağıyı kendisi kullanır; kullanmıyorsa çerçeve gezer
      else { const s = T.getAttribute('aria-expanded') === 'true' || (T.closest('[aria-expanded=true]') && true); if (s) return; }
      eat(e); tgt = T; move(d); return;
    }
    if (T && T.tagName === 'IFRAME') return;
    if (e.key === 'Backspace') { setTimeout(() => { if (!e.defaultPrevented) nav('back'); }); return; }
    if (d) { if (document.fullscreenElement && !film()) return; eat(e); nav(d); return; }
    if ((e.key === 'Enter' || e.key === ' ') && (film() || (e.key === 'Enter' && box && box._on))) { eat(e); if (!e.repeat) nav('ok'); }
  }, true);
  for (const t of ['keyup', 'keypress']) addEventListener(t, (e) => { if (eaten.has(e.key)) { if (t === 'keyup') eaten.delete(e.key); e.preventDefault(); e.stopImmediatePropagation(); } }, true);
  addEventListener('blur', () => eaten.clear());
  // Fareyle ya da parmakla tıklanınca çerçeve gizlenir; oyuna (canvas) tıklanırsa tuşlar oyunun olur
  addEventListener('pointerdown', (e) => { if (!e.isTrusted || performance.now() - own < 400) return; const p = kbPath(e); ringOff(); const c = p && p.closest && p.closest('canvas'); if (c && ok(c)) { inside = c; host('in', true); } else if (inside) { inside = null; host('in', false); } }, true);
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && tgt && tgt.isConnected && tgt.tagName === 'VIDEO') setTimeout(() => { if (ok(tgt)) ringOn(tgt); }, 200); });
  ipcRenderer.on('hama:nav', (_e, k) => { awake(); nav(String(k)); });
}
