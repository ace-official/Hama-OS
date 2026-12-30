'use strict';
// Hama OS kabuğu: shell/index.html'i tam ekran açar ve gerçek sisteme köprü kurar.
const { app, BrowserWindow, WebContentsView, ipcMain, session, webContents, screen, Menu } = require('electron');
const path = require('path');
// Açılışta beklenmeyen bir hata olursa Electron görünmez bir hata kutusuyla asılı kalıyor ve ekran siyah
// kalıyordu. Pencere açılmadan önceki hatalarda kapanılır; hama-session da güncellemeyi geri alır.
let started = false;
process.on('uncaughtException', (e) => {
  console.error('hama: yakalanmamış hata', e);
  if (!started) app.exit(1);
});
// hama-login, kilit ekranından geçişte şifre doğrulandıysa HAMA_AUTHED=1 verir. Kabuk yeniden
// başlatılınca (dil değişimi vb.) tekrar kullanılmasın diye ortamdan hemen silinir.
let AUTHED = process.env.HAMA_AUTHED === '1';
delete process.env.HAMA_AUTHED;
const sys = require('./system');
const audio = require('./audio');
const sec = require('./security');
const rivo = require('./rivo');
const hone = require('./hone');
const modem = require('./modem');
// Eksik/bozuk isteğe bağlı modüller masaüstünün açılmasını engellemesin
const optional = (name, fallback) => { try { return require(name); } catch (e) { console.error(`hama: ${name} yüklenemedi`, e.message); return fallback; } };
const torrent = optional('./torrent', { call: async () => ({ error: 'missing' }), setOnEvent: () => {} });
const adblock = optional('./adblock', { blocks: () => false, pageExtras: () => null, get: () => ({ on: false }), set: () => null });
const music = optional('./music', { init: () => {}, scan: async () => null, info: async () => null });
const devices = optional('./devices', { start: () => {} });

const SHELL = process.env.HAMA_SHELL || path.join(__dirname, '..', 'shell', 'index.html');
const DEV = !!process.env.HAMA_DEV;
// "Hama OS Developer" açılışı (ayrı katman): terminal yalnızca burada
const DEVMODE = sys.devMode();

// Siteler Hama'yı normal Chrome olarak görsün. Electron'un varsayılan kimliğinde "hama-shell/…" ve "Electron/…"
// geçiyor; WhatsApp Web gibi siteler bu yüzden "tarayıcın desteklenmiyor" deyip açılmıyordu.
const CHROME_MAJOR = String(process.versions.chrome || '130').split('.')[0];
const CHROME_UA = `Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${CHROME_MAJOR}.0.0.0 Safari/537.36`;
// Google girişi: Google, kimliği taklit edilmiş tarayıcıyı e-posta adımında "Bu tarayıcı veya uygulama güvenli olmayabilir"
// diye kesiyor (Chrome taklidi de, 1.5.1.1'den beri kullanılan Firefox taklidi de). Giriş sayfaları bu yüzden Electron'un kendi
// gerçek kimliğiyle açılır: istek başlığı, navigator.userAgent ve istemci ipuçları aynı tarayıcıyı anlatır.
const REAL_UA = app.userAgentFallback;
app.userAgentFallback = CHROME_UA;
const AUTH_HOSTS = new Set(['accounts.google.com', 'accounts.youtube.com']);
const isAuthUrl = (u) => { try { return AUTH_HOSTS.has(new URL(u).hostname); } catch { return false; } };

app.commandLine.appendSwitch('ozone-platform-hint', 'auto');

// Ekran kartı hızlandırması: Chromium bazı ekran kartlarını kara listede tutup çizimi işlemciye bırakıyor,
// animasyonlar bu yüzden kasıyordu. Kara liste yok sayılır, sayfa çizimi de ekran kartında yapılır.
// Ekran kartı süreci üst üste çökerse bu sürüm güvenli modda (bayraksız) açılır; güncellemeden sonra yeniden denenir.
const GPU_SAFE = path.join(require('os').homedir(), '.config', 'hama', 'gpu-safe');
const gpuSafe = (() => { try { return require('fs').readFileSync(GPU_SAFE, 'utf8').split(' ')[0] === sys.version(); } catch { return false; } })();
if (!gpuSafe) {
  app.commandLine.appendSwitch('ignore-gpu-blocklist');
  app.commandLine.appendSwitch('enable-gpu-rasterization');
  app.commandLine.appendSwitch('enable-zero-copy');
  // Video: kareler ekran kartının video birimiyle çözülür (VA-API). Yoksa YouTube'daki VP9/AV1 videolar
  // işlemcide çözülüyor, 1080p60 ve üstünde kare atlıyordu. Sürücü yoksa Chromium kendisi yazılıma döner.
  // Kabuk zaten --enable-features ile açılıyor; aynı anahtar iki kez verilirse biri kaybolur, birleştirilir.
  const hwVideo = !require('fs').existsSync(path.join(require('os').homedir(), '.config', 'hama', 'hwvideo-off'));
  const feats = new Set((app.commandLine.getSwitchValue('enable-features') || '').split(',').filter(Boolean));
  if (hwVideo) {
    ['AcceleratedVideoDecodeLinuxGL', 'AcceleratedVideoDecodeLinuxZeroCopyGL', 'VaapiVideoDecoder', 'VaapiVideoDecodeLinuxGL',
      'VaapiIgnoreDriverChecks', 'AcceleratedVideoEncoder'].forEach((f) => feats.add(f));
    app.commandLine.appendSwitch('enable-features', [...feats].join(','));
  } else app.commandLine.appendSwitch('disable-accelerated-video-decode');
}
let gpuCrashes = 0, gpuKill = 0;
app.on('child-process-gone', (_e, d) => {
  if (d.type === 'GPU' && Date.now() - gpuKill < 5000) return; // uyanınca takılan süreci biz yeniledik, çökme sayılmaz
  if (d.type !== 'GPU' || gpuSafe || d.reason === 'clean-exit') return;
  if (++gpuCrashes >= 2) try { require('fs').mkdirSync(path.dirname(GPU_SAFE), { recursive: true }); require('fs').writeFileSync(GPU_SAFE, `${sys.version()} ${new Date().toISOString()} ${d.reason}\n`); } catch { /* */ }
});
global.hamaGpu = () => ({ safe: gpuSafe, status: app.getGPUFeatureStatus() });

// Ekran ölçeği (HiDPI). hama-comp ile (HAMA_NATIVE_SCALE=1) ölçeği ekran sunucusu verir: Chromium her şeyi
// ekranın gerçek pikselinde ve doğru ölçekte (1,75 gibi küsuratlıda da) vektörel çizer, yakınlaştırma yok.
// Eski ekran sunucularında (cage) küsuratlı ölçek yok; orada sayfa yakınlaştırmasıyla uygulanır.
const SCALE = Math.min(2, Math.max(1, parseFloat(process.env.HAMA_SCALE) || 1));
const NATIVE_SCALE = process.env.HAMA_NATIVE_SCALE === '1';
const ZOOM = NATIVE_SCALE ? 1 : SCALE;
const keepZoom = (c) => { const z = () => { if (Math.abs(c.getZoomFactor() - ZOOM) > 0.01) c.setZoomFactor(ZOOM); }; c.on('did-finish-load', z); c.on('did-navigate', z); c.on('did-navigate-in-page', z); };

// Web uygulamaları (webview) da aynı ölçekte kalsın; site değişince Chromium yakınlaştırmayı sıfırlayabiliyor
app.on('web-contents-created', (_e, c) => { if (c.getType() === 'webview') keepZoom(c); });

// Site tam ekrandayken ekranın en altına tıklanınca Hama'nın barı gelir. Tıklamayı sayfadan önce burası alır:
// Chromium'un video denetimleri kendi tıklamalarını sayfaya bildirmiyor.
app.on('web-contents-created', (_e, c) => {
  if (c.getType() !== 'webview') return; let fs = false, eat = false; c.on('enter-html-full-screen', () => { fs = true; }); c.on('leave-html-full-screen', () => { fs = eat = false; });
  c.on('before-mouse-event', (e, m) => {
    if (!fs || !win || win.isDestroyed()) return; const low = m.y > win.getContentBounds().height - 10;
    if (m.type === 'mouseDown' && low) { eat = true; e.preventDefault(); win.webContents.send('hama:dock', c.id); } else if (m.type === 'mouseUp' && eat) { eat = false; e.preventDefault(); }
  });
});

// Tanılama: çöken/yanıt vermeyen süreçler masaüstü kaydına yazılır (Ayarlar > Hakkında > Sistem raporu)
const diag = (m) => { try { process.stderr.write(`[hama ${new Date().toISOString()}] ${m}\n`); } catch { /* */ } };
app.on('render-process-gone', (_e, wc, d) => diag(`sayfa süreci kapandı: ${wc.getType()} ${(wc.getURL() || '').slice(0, 80)} sebep=${d.reason} kod=${d.exitCode}`));
app.on('child-process-gone', (_e, d) => diag(`alt süreç kapandı: ${d.type} sebep=${d.reason} kod=${d.exitCode} ${d.name || ''}`));
app.on('web-contents-created', (_e, c) => { c.on('unresponsive', () => diag(`yanıt vermiyor: ${c.getType()} ${(c.getURL() || '').slice(0, 80)}`)); c.on('responsive', () => diag(`yeniden yanıt veriyor: ${c.getType()}`)); });
// Electron'un varsayılan menüsü kaldırılır: kısayolları (Ctrl+Shift+I geliştirici araçları, Ctrl+R yeniden yükle,
// Ctrl+Shift+R, Ctrl+W pencereyi kapat...) kilit ekranında bile çalışıyordu.
if (!DEV) Menu.setApplicationMenu(null);
app.whenReady().then(() => setTimeout(() => diag('GPU: ' + JSON.stringify(app.getGPUFeatureStatus())), 3000));

let win;
function createWindow() {
  win = new BrowserWindow({
    fullscreen: !DEV,
    kiosk: !DEV,
    width: 1280,
    height: 800,
    frame: DEV,
    backgroundColor: '#1a1230',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webviewTag: true,
      zoomFactor: ZOOM,
      // Kabuk, ekran sunucusuna koordinat gönderirken bunu bilmeli (yerel ölçekte çarpan 1)
      additionalArguments: [...(NATIVE_SCALE ? ['--hama-native-scale'] : []), ...(DEVMODE ? ['--hama-dev'] : [])],
      // Güvenlik: geliştirici araçları kapalı. Açık olsaydı kilit ekranında Ctrl+Shift+I ile kabuğun
      // konsolu açılıp kilit atlanabilir ve sistem köprüsü kullanılabilirdi.
      devTools: DEV,
    },
  });
  keepZoom(win.webContents);
  win.once('ready-to-show', () => { started = true; win.show(); });
  win.loadFile(SHELL);

  // Test için: HAMA_SNAPSHOT=/yol/ekran.png  -> açılıştan 4 sn sonra ekran görüntüsü alıp kapanır.
  if (process.env.HAMA_SNAPSHOT) {
    win.webContents.once('did-finish-load', () => setTimeout(async () => {
      const info = await win.webContents.executeJavaScript(
        'window.hama ? window.hama.status().then(s => JSON.stringify({bridge: true, status: s})) : JSON.stringify({bridge: false})');
      console.log('HAMA_TEST', info);
      require('fs').writeFileSync(process.env.HAMA_SNAPSHOT, (await win.webContents.capturePage()).toPNG());
      app.quit();
    }, 4000));
  }
}

// Güvenlik: web uygulamaları (webview) hiçbir zaman Node ya da köprüye erişemez.
app.on('web-contents-created', (_e, wc) => {
  wc.on('will-attach-webview', (e, prefs, params) => {
    // Siteler sistem köprüsüne erişemez; sadece bildirim iletme köprüsü yüklenir
    prefs.preload = path.join(__dirname, 'webview-preload.js');
    prefs.devTools = DEV;
    prefs.nodeIntegration = false;
    prefs.contextIsolation = true;
    prefs.sandbox = true;
    prefs.zoomFactor = ZOOM;
    // PDF görüntüleyici: sadece ev klasöründeki .pdf dosyaları, Chromium'un PDF eklentisiyle
    let local = null;
    try { local = /^file:\/\//.test(params.src || '') ? decodeURI(new URL(params.src).pathname) : null; } catch { local = null; }
    if (local) {
      const f = sys.inHome(local);
      if (!f || !/\.pdf$/i.test(f) || params.partition !== 'pdfview') { e.preventDefault(); return; }
      prefs.plugins = true;
      return;
    }
    // Tarayıcı sekmeleri boş sayfayla açılıp kaydedildikten sonra adrese gider
    if (params.src !== 'about:blank' && !/^https:\/\//.test(params.src || '')) e.preventDefault();
  });
  // PDF görüntüleyicinin iç sayfası (yazdır önizlemesi): Esc kabuğa gitsin, yazdır penceresi kapansın
  if (wc.getType() === 'remote') {
    wc.on('before-input-event', (e, i) => {
      if (!win || i.type !== 'keyDown' || i.key !== 'Escape' || wc.session !== session.fromPartition('pdfview')) return;
      win.webContents.send('hama:guest-key', wc.id, { type: 'keyDown', key: 'Escape', code: 'Escape', control: false, alt: false, shift: false, meta: false, browser: false, print: false });
    });
  }
  if (wc.getType() === 'webview') {
    // Yeni pencere isteyen linkler kabuğa iletilir: tarayıcıda yeni sekme, web uygulamasında
    // aynı site / giriş sayfasıysa aynı pencere, değilse tarayıcıda yeni sekme.
    // window.open(..., 'width=...') ile açılan pencereler (Google/Discord girişi gibi) Hama'nın içinde
    // açılır pencere olarak gösterilir; window.opener bağı korunur, giriş bitince site pencereyi kapatabilir.
    // Torrent (magnet:) bağlantıları Schnell'e gider
    const magnet = (e, url) => { if (/^magnet:\?/i.test(url || '')) { e.preventDefault(); if (win) win.webContents.send('hama:magnet', String(url).slice(0, 20000)); } };
    wc.on('will-navigate', magnet);
    wc.on('will-frame-navigate', (e) => magnet(e, e.url));
    wc.setWindowOpenHandler(({ url, disposition, features }) => {
      if (/^magnet:\?/i.test(url)) { if (win) win.webContents.send('hama:magnet', url.slice(0, 20000)); return { action: 'deny' }; }
      if (disposition === 'new-window' && win && popups.size < 4 && /^(https:\/\/|about:blank)/.test(url)) {
        return { action: 'allow', createWindow: (o) => makePopup(o, url, features) };
      }
      if (/^https?:\/\//.test(url) && win) win.webContents.send('hama:open-url', wc.id, url, disposition);
      return { action: 'deny' };
    });
    // Sayfanın içine tıklanmışken de Hama ve tarayıcı kısayolları çalışsın (tuşlar normalde siteye gider)
    let escAt = 0;
    wc.on('before-input-event', (e, i) => {
      if (!win || (i.type !== 'keyDown' && i.type !== 'keyUp')) return;
      // Kilit ekranı açıkken klavye bir sitede kaldıysa tuş siteye gitmez, kabuğa döner ve kilidi açar
      if (shellLocked && wc.getType() === 'webview') {
        e.preventDefault(); if (i.type !== 'keyDown' || i.isAutoRepeat) return; win.webContents.focus();
        for (const type of ['keyDown', 'keyUp']) win.webContents.sendInputEvent({ type, keyCode: 'Escape' }); return;
      }
      const k = i.key, lower = k.length === 1 ? k.toLowerCase() : k;
      const hama = i.meta || k === 'Meta' || (i.alt && (k === 'F4' || k === 'Tab')) || k === 'F11' || k === 'PrintScreen';
      const browser = browserTabs.has(wc.id) && i.type === 'keyDown' && (
        (i.control && (['t', 'w', 'l', 'r', 'f', 'd', 'j', 'Tab', 'PageUp', 'PageDown', '+', '=', '-', '0'].includes(lower) || /^[1-9]$/.test(k))) ||
        (i.alt && (k === 'ArrowLeft' || k === 'ArrowRight' || k === 'Home')) || k === 'F5' || k === 'F6' || (k === 'Escape' && (findOpen.has(wc.id) || popOpen.has(wc.id))));
      // Ctrl+P: sayfayı Hama'nın yazdır penceresiyle yazdır (tarayıcı ve web uygulamaları)
      const print = i.type === 'keyDown' && i.control && !i.alt && !i.meta && lower === 'p';
      // Yazdır önizlemesinde (PDF) Esc pencereyi kapatsın
      const pdfEsc = k === 'Escape' && i.type === 'keyDown' && wc.session === session.fromPartition('pdfview');
      // Esc sayfaya da gider; açık sağ tık menüsü kapanır
      // Esc basılı tutulursa sayfa ne yaparsa yapsın ana ekrana dönülür
      if (k === 'Escape' && i.type === 'keyDown') {
        if (!i.isAutoRepeat) escAt = Date.now();
        else { e.preventDefault(); if (escAt && Date.now() - escAt > 700) { escAt = 0; win.webContents.send('hama:hwkey', 'home'); } return; }
      }
      if (k === 'Escape' && i.type === 'keyDown' && !browser && !pdfEsc) { win.webContents.send('hama:guest-down'); }
      if (!hama && !browser && !print && !pdfEsc) return;
      if (i.type === 'keyUp' && k !== 'Meta') return;
      // Yalnız Super'e basılınca olay durdurulmaz: durdurulursa Chromium bırakılışını hiç bildirmiyor, ana ekrana dönülmüyordu
      if (k !== 'Meta' || i.type !== 'keyDown') e.preventDefault();
      win.webContents.send('hama:guest-key', wc.id, { type: i.type, key: k, code: i.code, control: i.control, alt: i.alt, shift: i.shift, meta: i.meta, browser, print });
    });
    // Tarayıcının açılır paneli açıkken sayfanın içine tıklanırsa panel kapansın (kabuk bu tıklamayı göremez)
    wc.on('focus', () => { if (win && popOpen.has(wc.id)) win.webContents.send('hama:guest-focus', wc.id); });
    // Sağ tık: Hama'nın kendi menüsü (Electron'da varsayılan menü yok)
    wc.on('context-menu', (_e, p) => {
      if (!win) return;
      // p.x/p.y pencereye göre DIP; kabuk CSS pikseline çevir (eski yöntemde kabuk yakınlaştırılmış)
      const zf = win.webContents.getZoomFactor() || 1;
      win.webContents.send('hama:guest-ctx', wc.id, { x: p.x / zf, y: p.y / zf, link: p.linkURL || '', src: p.srcURL || '', media: p.mediaType, sel: (p.selectionText || '').slice(0, 200),
        edit: p.isEditable, canCut: p.editFlags.canCut, canCopy: p.editFlags.canCopy, canPaste: p.editFlags.canPaste,
        back: wc.navigationHistory.canGoBack(), fwd: wc.navigationHistory.canGoForward() });
    });
  } else if (wc.getType() === 'window') {
    wc.setWindowOpenHandler(() => ({ action: 'deny' }));
    // Açılır pencereler (sitelerin açtığı) web sayfasıdır; sadece kabuk penceresi file:// ile sınırlı
    // Kabuk penceresi sadece kendi sayfasında kalır: masaüstüne bırakılan bir dosya kabuğun yerine açılamaz
    const shellUrl = require('url').pathToFileURL(SHELL).href;
    wc.on('will-navigate', (e, url) => { if (popupWcs.has(wc.id) || wc.opener) return; if (url.split(/[?#]/)[0] !== shellUrl) e.preventDefault(); });
  }
});

const browserTabs = new Set(), findOpen = new Set(), popOpen = new Set();

// Giriş sayfasına geçerken sayfanın kimliği gerçek kimliğe çevrilir. Sayfa yüklenirken kimlik değişirse Chromium sayfayı
// yeniden yükler; bu yüzden gidiş durdurulur, kimlik değişir, aynı adres yeniden açılır (adres çubuğu ve açılır
// pencerelerde gidiş başlamış olur, o zaman hemen ardından yeniden açılır; window.opener bağı korunur).
// Girişten çıkarken gidiş bozulmasın diye (giriş sonucu POST ile dönebilir) Chrome kimliğine sayfa yüklenince dönülür.
app.on('web-contents-created', (_e, wc) => {
  const shellWin = () => win && !win.isDestroyed() && wc.id === win.webContents.id;
  const enter = (e, url, main) => {
    if (e.defaultPrevented || !main || shellWin() || !isAuthUrl(url) || wc.getUserAgent() === REAL_UA) return;
    e.preventDefault(); wc.setUserAgent(REAL_UA); wc.loadURL(url).catch(() => {});
  };
  wc.on('will-navigate', (e, url) => enter(e, e.url || url, true));
  wc.on('will-redirect', (e, url, _ip, main) => enter(e, e.url || url, e.isMainFrame ?? main));
  wc.on('did-start-navigation', (e, url, _ip, main) => {
    const u = e.url || url;
    if (!(e.isMainFrame ?? main) || e.isSameDocument || shellWin() || !isAuthUrl(u) || wc.getUserAgent() === REAL_UA) return;
    setImmediate(() => { if (wc.isDestroyed()) return; wc.setUserAgent(REAL_UA); wc.loadURL(u).catch(() => {}); });
  });
  wc.on('did-stop-loading', () => {
    if (wc.getUserAgent() === REAL_UA && !isAuthUrl(wc.getURL())) wc.setUserAgent(CHROME_UA);
  });
});

// ---- Sitelerin açtığı açılır pencereler ----
const popups = new Map(), popupWcs = new Set();
let popSeq = 0;
function makePopup(o, url, features) {
  const id = ++popSeq;
  const view = new WebContentsView({ webContents: o.webContents });
  const pc = view.webContents;
  popups.set(id, view); popupWcs.add(pc.id);
  view.setBounds({ x: 0, y: 0, width: 0, height: 0 });
  view.setBackgroundColor('#ffffff');
  win.contentView.addChildView(view);
  keepZoom(pc);
  const send = (ch, ...a) => { if (win && !win.isDestroyed()) win.webContents.send(ch, id, ...a); };
  const gone = () => {
    if (!popups.has(id)) return;
    popups.delete(id); popupWcs.delete(pc.id);
    try { win.contentView.removeChildView(view); } catch { /* */ }
    send('hama:popup-gone');
  };
  pc.on('page-title-updated', (_e, t) => send('hama:popup-title', String(t).slice(0, 200), pc.getURL()));
  pc.on('did-navigate', (_e, u) => send('hama:popup-title', pc.getTitle(), u));
  pc.on('close', gone);
  pc.on('destroyed', gone);
  pc.on('render-process-gone', () => { try { pc.close(); } catch { /* */ } gone(); });
  // Açılır pencerenin açtığı yeni pencereler tarayıcıda sekme olur
  pc.setWindowOpenHandler(({ url: u, disposition }) => {
    if (/^https?:\/\//.test(u) && win) win.webContents.send('hama:open-url', -1, u, disposition);
    return { action: 'deny' };
  });
  pc.on('before-input-event', (e, i) => {
    if (i.type === 'keyDown' && ((i.control && (i.key === 'w' || i.key === 'W')) || (i.alt && i.key === 'F4'))) { e.preventDefault(); try { pc.close(); } catch { /* */ } }
  });
  const num = (k) => { const m = String(features || '').match(new RegExp('(?:^|,)\\s*' + k + '\\s*=\\s*(\\d+)')); return m ? +m[1] : 0; };
  send('hama:popup', { url: String(url), w: num('width') || o.width || 520, h: num('height') || o.height || 640 });
  return pc;
}
const handle = (name, fn) => ipcMain.handle(name, async (e, ...args) => {
  if (!win || e.sender !== win.webContents) throw new Error('izin yok');
  return fn(...args);
});
// ---------------- Büyüteç (Erişilebilirlik) ----------------
// İmlecin çevresi kabuğun görüntüsünden (web sayfaları dahil) alınıp ayrı bir katmanda büyütülerek gösterilir.
// Mercek imlecin sağ altında durur, kenara gelince öbür yana geçer; imleç merceğin üstüne hiç gelmez.
const MAG_W = 380, MAG_H = 230;
let mag = null;
const MAG_HTML = `<!doctype html><meta charset="utf-8"><style>html,body{margin:0;height:100%;overflow:hidden;background:transparent}
#b{position:fixed;inset:4px;border-radius:14px;overflow:hidden;background:#111;box-shadow:0 0 0 3px #fff,0 0 0 5px #3b2a55,0 10px 30px rgba(0,0,0,.45)}
img{width:100%;height:100%;display:block}#c{position:absolute;left:50%;top:50%;width:18px;height:18px;margin:-9px 0 0 -9px;pointer-events:none}
#c:before,#c:after{content:"";position:absolute;background:#fff;box-shadow:0 0 0 1px #000}#c:before{left:8px;top:0;width:2px;height:18px}#c:after{top:8px;left:0;height:2px;width:18px}</style>
<div id="b"><img id="i" alt=""><div id="c"></div></div>`;
function magStop() {
  if (!mag) return;
  clearInterval(mag.timer);
  try { win.contentView.removeChildView(mag.view); } catch { /* */ }
  try { mag.view.webContents.close(); } catch { /* */ }
  mag = null;
}
async function magTick() {
  if (!mag || mag.busy || !win || win.isDestroyed()) return;
  const b = win.getContentBounds();
  let p = null;
  try { const c = screen.getCursorScreenPoint(); p = { x: c.x - b.x, y: c.y - b.y }; } catch { /* */ }
  // Sistem konumu değişmediyse kabuğun bildirdiği (daha yeni) konum kullanılır
  if (p && mag.sys && p.x === mag.sys.x && p.y === mag.sys.y && mag.shell && mag.shell.t > mag.sysT) p = { x: mag.shell.x, y: mag.shell.y };
  else if (p && (!mag.sys || p.x !== mag.sys.x || p.y !== mag.sys.y)) { mag.sys = p; mag.sysT = Date.now(); }
  if (!p) p = mag.shell || { x: b.width / 2, y: b.height / 2 };
  const now = Date.now(), moved = !mag.last || mag.last.x !== p.x || mag.last.y !== p.y || mag.last.l !== mag.level;
  if (!moved && now - mag.at < 250) return;
  mag.busy = true;
  try {
    const sw = Math.round(MAG_W / mag.level), sh = Math.round(MAG_H / mag.level);
    const sx = Math.max(0, Math.min(b.width - sw, Math.round(p.x - sw / 2))), sy = Math.max(0, Math.min(b.height - sh, Math.round(p.y - sh / 2)));
    // Mercek: imlecin sağ altı, sığmazsa sol/üst
    let vx = p.x + 28, vy = p.y + 28;
    if (vx + MAG_W > b.width) vx = p.x - 28 - MAG_W;
    if (vy + MAG_H > b.height) vy = p.y - 28 - MAG_H;
    vx = Math.max(0, Math.min(b.width - MAG_W, vx)); vy = Math.max(0, Math.min(b.height - MAG_H, vy));
    const img = await win.webContents.capturePage({ x: sx, y: sy, width: sw, height: sh });
    if (!mag) return;
    const url = img.toDataURL();
    await mag.view.webContents.executeJavaScript(`document.getElementById('i').src=${JSON.stringify(url)};0`);
    if (!mag) return;
    mag.view.setBounds({ x: Math.round(vx), y: Math.round(vy), width: MAG_W, height: MAG_H });
    // Sonradan açılan açılır pencerelerin (giriş pencereleri) de üstünde kalsın
    if (mag.top !== win.contentView.children.length) { win.contentView.addChildView(mag.view); mag.top = win.contentView.children.length; }
    mag.last = { ...p, l: mag.level }; mag.at = now;
  } catch { /* sayfa yükleniyor */ } finally { if (mag) mag.busy = false; }
}
handle('hama:mag', (on, level) => {
  const l = [1.5, 2, 3, 4].includes(+level) ? +level : 2;
  if (!on) { magStop(); return true; }
  if (mag) { mag.level = l; return true; }
  const view = new WebContentsView({ webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false } });
  view.setBackgroundColor('#00000000');
  view.webContents.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(MAG_HTML));
  view.setBounds({ x: 0, y: 0, width: 0, height: 0 });
  win.contentView.addChildView(view);
  mag = { view, level: l, timer: setInterval(magTick, perfMode ? 20 : 40), busy: false, at: 0, last: null, sys: null, sysT: 0, shell: null, top: win.contentView.children.length };
  return true;
});
ipcMain.on('hama:magPos', (e, x, y) => {
  if (!mag || !win || e.sender !== win.webContents || !Number.isFinite(x) || !Number.isFinite(y)) return;
  mag.shell = { x: x * ZOOM, y: y * ZOOM, t: Date.now() };
});

// ---------------- Pano geçmişi (Super+V) ----------------
// Kopyalanan metinler sadece bellekte tutulur; oturum kapanınca silinir. Resim tutulmaz.
// Electron 45'te ana süreçteki pano asenkron (Promise döner); eski sürümde senkron. İkisi de desteklenir.
const { clipboard } = require('electron');
const clipHist = [];
let clipSeq = 0, clipText = null, clipBusy = false;
const CLIP_MAX = 30;
const clipRead = async () => { const v = clipboard.readText(); return String((v && typeof v.then === 'function' ? await v : v) || ''); };
const clipWrite = async (t) => { const v = clipboard.writeText(t); if (v && typeof v.then === 'function') await v; };
function clipPush(text) {
  const i = clipHist.findIndex((x) => x.text === text); if (i >= 0) clipHist.splice(i, 1);
  clipHist.unshift({ id: ++clipSeq, at: Date.now(), type: 'text', text });
  if (clipHist.length > CLIP_MAX) clipHist.length = CLIP_MAX;
}
// Pano okuması ana süreci bekletir (Wayland'de panonun sahibi olan program yanıt verene kadar). Yavaş kalırsa
// daha seyrek bakılır: yanıt vermeyen bir program yüzünden bütün masaüstü takılmasın.
let clipSlow = 0; global.hamaClipMs = 0;
async function clipTick() {
  if (clipBusy) return; clipBusy = true;
  const t0 = Date.now();
  try {
    const t = await clipRead();
    if (t !== clipText) { clipText = t; if (t.trim() && t.length <= 200000) clipPush(t); }
  } catch { /* pano okunamadı */ } finally {
    clipBusy = false; const ms = Date.now() - t0;
    global.hamaClipMs = Math.max(global.hamaClipMs, ms);
    clipSlow = ms > 40 ? Math.min(clipSlow + 1, 6) : Math.max(clipSlow - 1, 0);
  }
}
const clipLoop = () => clipTick().finally(() => setTimeout(clipLoop, clipSlow ? 900 * 2 ** clipSlow : 900));
app.whenReady().then(() => setTimeout(clipLoop, 900));
// Hedef: kabuğun kendisi ya da kabuktaki bir <webview>
function typeTarget(id) {
  if (!win) return null;
  if (!id) return win.webContents;
  const wc = webContents.fromId(id);
  return wc && wc.getType() === 'webview' && wc.hostWebContents === win.webContents ? wc : null;
}
handle('hama:clipList', () => clipHist.map((x) => ({ ...x })));
handle('hama:clipDel', (id) => { const i = clipHist.findIndex((x) => x.id === id); if (i >= 0) clipHist.splice(i, 1); return true; });
handle('hama:clipClear', () => { clipHist.length = 0; return true; });
handle('hama:clipUse', async (id, target, paste) => {
  const it = clipHist.find((x) => x.id === id); if (!it) return false;
  await clipWrite(it.text); clipText = it.text; clipPush(it.text);
  const wc = paste ? typeTarget(target) : null;
  if (wc) wc.paste();
  return true;
});
handle('hama:typeText', (target, text) => {
  const wc = typeTarget(target); if (!wc || typeof text !== 'string' || text.length > 64) return false;
  wc.insertText(text); return true;
});
// Tablet modunda imleç gizlenir: kabukta CSS ile, sayfalarda (webview) buradan eklenen stil ile
let hideCursor = false;
const CUR_CSS = '*,*::before,*::after{cursor:none!important}';
const curKeys = new Map();
async function cursorTo(wc) {
  if (!wc || wc.isDestroyed() || wc.getType() !== 'webview') return;
  const k = curKeys.get(wc.id);
  if (hideCursor && !k) { try { curKeys.set(wc.id, await wc.insertCSS(CUR_CSS)); } catch {} }
  else if (!hideCursor && k) { curKeys.delete(wc.id); try { await wc.removeInsertedCSS(k); } catch {} }
}
app.on('web-contents-created', (_e, c) => {
  if (c.getType() !== 'webview') return;
  c.on('did-navigate', () => curKeys.delete(c.id));
  c.on('dom-ready', () => cursorTo(c));
  c.once('destroyed', () => curKeys.delete(c.id));
});
handle('hama:hideCursor', (on) => { hideCursor = !!on; webContents.getAllWebContents().forEach(cursorTo); return true; });
// Kumandaya geçilince farenin son bulunduğu sitedeki ok (webview-preload.js 'hama:cur'); alt çerçevelere (gömülü oynatıcı) ayrıca yazılır
handle('hama:siteCur', (id, m) => {
  const wc = typeTarget(id); if (!wc || ![0, 1, 2].includes(m)) return false; wc.send('hama:cur', m);
  const js = `(()=>{let s=window.__hamaCur;if(!s){if(!${m})return;s=window.__hamaCur=new CSSStyleSheet();document.adoptedStyleSheets=[...document.adoptedStyleSheets,s]}s.replaceSync(${m}?'*,*::before,*::after{cursor:none!important}':'')})()`;
  try { for (const f of wc.mainFrame.framesInSubtree.slice(1, 40)) f.executeJavaScript(js).catch(() => {}); } catch { /* çerçeve kapandı */ }
  return true;
});
// Ekran klavyesinin özel tuşları (silme, Enter, oklar...) odaktaki alana gerçek tuş olarak gider
const OSK_KEYS = new Set(['Backspace', 'Enter', 'Tab', 'Left', 'Right', 'Up', 'Down', 'Delete', 'Home', 'End']);
handle('hama:typeKey', (target, key) => {
  const wc = typeTarget(target); if (!wc || !OSK_KEYS.has(key)) return false;
  wc.sendInputEvent({ type: 'keyDown', keyCode: key });
  if (key === 'Enter') wc.sendInputEvent({ type: 'char', keyCode: '\r' });
  wc.sendInputEvent({ type: 'keyUp', keyCode: key });
  return true;
});
// Tam ekran mod: oyun kolunun imleci ve tuşları kabuğa gerçek girdi olarak gelir (siteler kabukta webview.sendInputEvent ile)
const PAD_KEYS = new Set(['Up', 'Down', 'Left', 'Right', 'Escape', 'Enter']);
handle('hama:padInput', (o) => {
  if (!win || !o || typeof o !== 'object') return false; const wc = win.webContents;
  if (o.t === 'key') { if (!PAD_KEYS.has(o.k)) return false; wc.sendInputEvent({ type: 'keyDown', keyCode: o.k }); wc.sendInputEvent({ type: 'keyUp', keyCode: o.k }); return true; }
  const x = Math.round(+o.x), y = Math.round(+o.y), type = { move: 'mouseMove', down: 'mouseDown', up: 'mouseUp', wheel: 'mouseWheel' }[o.t]; if (!type || !Number.isFinite(x) || !Number.isFinite(y)) return false;
  if (type === 'mouseWheel') wc.sendInputEvent({ type, x, y, deltaX: +o.dx || 0, deltaY: +o.dy || 0, canScroll: true });
  else wc.sendInputEvent({ type, x, y, button: o.b === 'right' ? 'right' : 'left', clickCount: type === 'mouseMove' ? 0 : o.n === 2 ? 2 : 1, modifiers: o.d ? ['leftButtonDown'] : [] });
  return true;
});
handle('hama:popupBounds', (id, r) => {
  const v = popups.get(id); if (!v || !r) return false;
  const k = ZOOM, b = { x: Math.round(r.x * k), y: Math.round(r.y * k), width: Math.max(0, Math.round(r.w * k)), height: Math.max(0, Math.round(r.h * k)) };
  v.setBounds(b); if (r.focus) v.webContents.focus(); return true;
});
// Sistem izleyici: genel kaynaklar + her uygulamanın (sayfa süreci) işlemci ve bellek kullanımı
handle('hama:resources', () => {
  const r = sys.resources();
  const byPid = new Map();
  for (const wc of webContents.getAllWebContents()) {
    try {
      if (wc.isDestroyed()) continue; const pid = wc.getOSProcessId(); if (!pid) continue;
      const t = wc === (win && win.webContents) ? 'shell' : wc.getType(), o = byPid.get(pid) || { kind: t, wcids: [] };
      if (t === 'shell' || (t === 'webview' && o.kind !== 'shell')) o.kind = t; o.wcids.push(wc.id); byPid.set(pid, o);
    } catch { /* kapanıyor */ }
  }
  r.procs = app.getAppMetrics().map((m) => {
    const w = byPid.get(m.pid);
    return { pid: m.pid, type: m.type, cpu: (m.cpu && m.cpu.percentUsage) || 0, mem: ((m.memory && m.memory.workingSetSize) || 0) * 1024, kind: w ? w.kind : null, wcids: w ? w.wcids : [] };
  });
  return r;
});
// Performans günlüğü (~/.cache/hama/perf.log, dakikada bir satır; Sistem raporuna eklenir).
// Uzun kullanımda kasma olursa neyin büyüdüğü (bellek, işlemci, ekran kartı, takılmalar) buradan görülür.
const PERF = { lag: 0, shellLong: 0, shellLongN: 0, file: path.join(require('os').homedir(), '.cache', 'hama', 'perf.log') };
global.hamaPerfFile = PERF.file;
{ let last = Date.now(); setInterval(() => { const n = Date.now(); PERF.lag = Math.max(PERF.lag, n - last - 500); last = n; }, 500).unref(); }
ipcMain.on('hama:perf-shell', (e, ms, n) => { if (!win || e.sender !== win.webContents) return; PERF.shellLong += +ms || 0; PERF.shellLongN += +n || 0; });
PERF.guest = new Map();
ipcMain.on('hama:perf-guest', (e, ms, n) => {
  let h = 'site'; try { h = new URL(e.sender.getURL()).hostname.replace(/^www\./, '') || 'site'; } catch { /* */ }
  const o = PERF.guest.get(h) || { ms: 0, n: 0 }; o.ms += +ms || 0; o.n += +n || 0; PERF.guest.set(h, o);
});
// Bellek yöneticisine (hama-ram, os/src/hama-ram.c) hangi sürecin ne olduğu yazılır: 0 korunur, 1 öndeki uygulama,
// 2 arka planda ses çalan, 3+ arka plan (büyük sayı = daha uzun süredir kullanılmıyor, bellek biterse önce o kapanır)
const RAM = { map: new Map(), t: null, last: '', file: path.join(process.env.XDG_RUNTIME_DIR || '/nonexistent', 'hama-ram') };
function ramWrite() {
  RAM.t = null; const r = new Map(), low = (pid, k, g) => { if (pid > 1 && (!r.has(pid) || r.get(pid)[0] > k)) r.set(pid, [k, g]); };
  for (const wc of webContents.getAllWebContents()) { // kabuğun çerçeve listesinde açık sayfalar da var: onun yalnızca kendi süreci alınır
    try {
      if (wc.isDestroyed() || wc.isCrashed()) continue; const k = wc === (win && win.webContents) ? 0 : wc.getType() === 'webview' ? (RAM.map.get(wc.id) || 1) : 1;
      low(wc.getOSProcessId(), k); if (k) for (const f of wc.mainFrame.framesInSubtree) low(f.osProcessId, k);
    } catch { /* kapanıyor */ }
  }
  for (const m of app.getAppMetrics()) if (m.type !== 'Tab' && m.type !== 'Zygote') low(m.pid, 0, m.type === 'GPU');
  low(process.ppid, 0, true);
  const s = [...r].map(([p, [k, g]]) => `${p} ${k}${g ? ' c' : ''}`).sort().join('\n') + '\n'; if (s === RAM.last) return; RAM.last = s;
  const f = require('fs'); f.writeFile(RAM.file + '.yeni', s, { mode: 0o600 }, (e) => { if (!e) f.rename(RAM.file + '.yeni', RAM.file, () => {}); });
}
const ramSoon = () => { if (!RAM.t) RAM.t = setTimeout(ramWrite, 700); };
ipcMain.on('hama:ram', (e, l) => { if (!win || e.sender !== win.webContents || !Array.isArray(l)) return; RAM.map = new Map(l.filter((x) => Array.isArray(x) && x.every(Number.isInteger)).map(([id, k]) => [id, Math.max(1, Math.min(99, k))])); ramSoon(); });
app.on('web-contents-created', (_e, c) => { ramSoon(); c.on('did-frame-navigate', ramSoon); c.once('destroyed', ramSoon); });
app.on('child-process-gone', ramSoon);
function perfLine() {
  ramSoon();
  const pfs2 = require('fs'), os2 = require('os');
  const mi = (() => { try { return pfs2.readFileSync('/proc/meminfo', 'utf8'); } catch { return ''; } })();
  const kb = (k) => +((mi.match(new RegExp('^' + k + ':\\s+(\\d+)', 'm')) || [])[1] || 0);
  const G = (v) => (v / 1048576).toFixed(1) + 'G', M = (b) => Math.round(b / 1048576) + 'M';
  const byPid = new Map();
  for (const wc of webContents.getAllWebContents()) {
    try {
      if (wc.isDestroyed()) continue; const pid = wc.getOSProcessId(); if (!pid) continue;
      let n = wc === (win && win.webContents) ? 'kabuk' : wc.getType();
      if (n === 'webview') { try { n = new URL(wc.getURL()).hostname.replace(/^www\./, '') || 'boş'; } catch { n = 'site'; } }
      byPid.set(pid, byPid.has(pid) ? byPid.get(pid) + '+' + n : n);
    } catch { /* kapanıyor */ }
  }
  const procs = app.getAppMetrics().map((m) => ({ n: byPid.get(m.pid) || (m.type === 'Browser' ? 'ana' : m.type === 'GPU' ? 'gpu' : m.type.toLowerCase()), cpu: (m.cpu && m.cpu.percentCPUUsage) || 0, mem: ((m.memory && m.memory.workingSetSize) || 0) * 1024 }));
  const sum = procs.reduce((a, p) => a + p.mem, 0);
  procs.sort((a, b) => b.mem - a.mem);
  const top = procs.slice(0, 8).map((p) => `${p.n} ${p.cpu.toFixed(0)}% ${M(p.mem)}`).join(' | ');
  const T = sys.tempC(), isi = `${T ? ` ${Math.round(T)}°` : ''}${performance.now() - kilitAt < 90000 ? ' kilitli' : ''}`;
  const d = new Date(), hh = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  const l = `${hh} açık ${Math.round(process.uptime() / 60)}dk yük ${os2.loadavg()[0].toFixed(1)}${isi} boş ${G(kb('MemAvailable'))} swap ${G(kb('SwapTotal') - kb('SwapFree'))} hama ${M(sum)} süreç ${procs.length} takılma ${PERF.lag}ms kabuk-uzun ${Math.round(PERF.shellLong)}ms/${PERF.shellLongN} pano ${global.hamaClipMs}ms || ${top}`;
  const g = [...PERF.guest].sort((a, b) => b[1].ms - a[1].ms).slice(0, 5).map(([h, o]) => `${h} ${o.ms}ms/${o.n}`).join(', ');
  PERF.lag = 0; PERF.shellLong = 0; PERF.shellLongN = 0; global.hamaClipMs = 0; PERF.guest.clear();
  return g ? `${l} || site-uzun: ${g}` : l;
}
app.whenReady().then(() => {
  try { require('fs').mkdirSync(path.dirname(PERF.file), { recursive: true }); } catch { /* */ }
  setInterval(() => {
    const fs3 = require('fs');
    try {
      const st = fs3.statSync(PERF.file); if (st.size > 512 * 1024) fs3.renameSync(PERF.file, PERF.file + '.1');
    } catch { /* yok */ }
    try { fs3.appendFileSync(PERF.file, perfLine() + '\n'); } catch { /* yazılamadı */ }
  }, 60000).unref();
});
handle('hama:display', () => {
  const { screen } = require('electron'); const d = screen.getPrimaryDisplay();
  return { w: Math.round(d.size.width * d.scaleFactor), h: Math.round(d.size.height * d.scaleFactor), hz: Math.round(d.displayFrequency || 0) };
});
handle('hama:tablet', () => tabletState());
handle('hama:log', (m) => { diag(String(m).slice(0, 300)); return true; });
// Bir web sayfasına tıklanınca kabuk açık menüleri kapatır (tıklama kabuğa ulaşmaz)
// Sitede ok tuşlarıyla seçilen öğeye tıklama: olay yalnızca isteyen sayfanın kendisine gider
ipcMain.on('hama:nav-click', (e, x, y) => {
  const wc = e.sender; if (wc.isDestroyed() || !(wc.getType() === 'webview' || popupWcs.has(wc.id)) || !Number.isFinite(x) || !Number.isFinite(y)) return;
  const p = { x: Math.round(x), y: Math.round(y) }; wc.sendInputEvent({ type: 'mouseMove', ...p });
  for (const type of ['mouseDown', 'mouseUp']) wc.sendInputEvent({ type, ...p, button: 'left', clickCount: 1 });
});
// Kendi kumanda desteği olan sayfa (YouTube TV): tuş sayfaya gerçek tuş olarak gider
ipcMain.on('hama:nav-key', (e, k) => { const wc = e.sender; if (wc.isDestroyed() || wc.getType() !== 'webview' || !PAD_KEYS.has(k)) return; for (const type of ['keyDown', 'keyUp']) wc.sendInputEvent({ type, keyCode: k }); });
let shellLocked = false; ipcMain.on('hama:lockState', (e, v) => { if (win && e.sender === win.webContents) shellLocked = v === true; });
ipcMain.on('hama:guest-down', (e) => { if (win && !win.isDestroyed() && e.sender !== win.webContents) win.webContents.send('hama:guest-down'); });
handle('hama:popupClose', (id) => { const v = popups.get(id); if (v) { try { v.webContents.close(); } catch { /* */ } } return true; });
handle('hama:popupShow', (show) => { for (const v of popups.values()) v.setVisible(!!show); return true; });

handle('hama:status', () => sys.status());
handle('hama:audioOuts', () => audio.outputs());
handle('hama:audioSelect', (sink, port) => audio.select(sink, port));
handle('hama:mic', () => audio.mic());
handle('hama:micSet', (o) => { o = o && typeof o === 'object' ? o : {}; const q = {};
  if (o.vol !== undefined) q.vol = Number(o.vol);
  if (o.mute !== undefined) q.mute = o.mute === 'toggle' ? 'toggle' : !!o.mute;
  return audio.setMic(q); });
handle('hama:set', (k, v) => sys.set(k, v));
handle('hama:power', (a) => { flushStore(); return sys.power(a); });
handle('hama:unlock', (pw) => sys.checkPassword(pw));
handle('hama:auth', (pw) => sys.authCheck(pw));
handle('hama:authState', () => sys.authState());
handle('hama:relUpStatus', () => sys.relUpStatus());
handle('hama:relUpStart', () => sys.relUpStart());
// Hama Security
handle('hama:secStatus', () => sec.status());
handle('hama:secScan', (kind, target) => sec.scan(String(kind || ''), typeof target === 'string' ? target : ''));
handle('hama:secStop', () => sec.stop());
handle('hama:secRestore', (id) => sec.restore(String(id || '')));
handle('hama:secDelete', (id) => sec.qDelete(String(id || '')));
handle('hama:secRemove', (f) => sec.removeFile(String(f || '')));
handle('hama:secSet', (k, on) => sec.set(String(k || ''), !!on));
handle('hama:secUpdate', () => sec.update());
handle('hama:authForget', () => sys.authForget());
handle('hama:connect', (ssid, pw, hidden) => sys.connect(ssid, pw, !!hidden));
handle('hama:disks', () => sys.disks());
handle('hama:install', (req) => sys.install(req));
handle('hama:installStatus', () => sys.installStatus());
handle('hama:updateCheck', () => sys.updateCheck());
handle('hama:updateApply', () => sys.updateApply());
handle('hama:updateStatus', () => sys.updateStatus());
// ---------------- Hama OS Developer: root terminali ve "hama" komutu ----------------
if (DEVMODE) {
  const net = require('net'), TSOCK = '/run/hama-devshell/term.sock';
  const terms = new Map(); let termSeq = 0;
  const conn = () => new Promise((ok) => { const c = net.createConnection(TSOCK); c.once('connect', () => { c.removeAllListeners('error'); ok(c); }); c.once('error', () => ok(null)); });
  const frame = (k, d) => { const b = Buffer.from(d, 'utf8'), h = Buffer.alloc(5); h.write(k, 0); h.writeUInt32BE(b.length, 1); return Buffer.concat([h, b]); };
  const trusted = (e) => win && !win.isDestroyed() && e.sender === win.webContents;
  ipcMain.handle('hama:termOpen', async (e, cols, rows) => {
    if (!trusted(e)) throw new Error('izin yok');
    let c = await conn();
    if (!c) {
      const r = await sys.devShell(); if (!r.ok) return r;
      for (let i = 0; i < 30 && !c; i++) { c = await conn(); if (!c) await new Promise((k) => setTimeout(k, 100)); }
      if (!c) return { error: 'fail' };
    }
    const id = ++termSeq, wc = e.sender; terms.set(id, { c, wc });
    const send = (m) => { if (!wc.isDestroyed()) wc.send('hama:term', { id, ...m }); };
    const dec = new (require('string_decoder').StringDecoder)('utf8');
    c.on('data', (d) => send({ d: dec.write(d) }));
    c.on('error', () => {});
    c.on('close', () => { terms.delete(id); send({ end: true }); });
    wc.once('destroyed', () => c.destroy());
    c.write(frame('r', `${cols} ${rows}`));
    return { id };
  });
  ipcMain.on('hama:termIn', (e, id, k, d) => { const t = terms.get(id); if (!t || t.wc !== e.sender) return; if (k === 'x') t.c.destroy(); else if (k === 'i' || k === 'r') t.c.write(frame(k, String(d))); });
  // "hama" komutu (/usr/local/bin/hama): tek satır JSON istek, tek satır JSON cevap; işi kabuk yapar
  const DSOCK = path.join(process.env.XDG_RUNTIME_DIR || `/run/user/${process.getuid()}`, 'hama-dev.sock');
  const waits = new Map(); let cmdSeq = 0;
  ipcMain.on('hama:devReply', (e, rid, v) => { if (!win || e.sender !== win.webContents) return; const f = waits.get(rid); if (f) { waits.delete(rid); f(v); } });
  try { require('fs').rmSync(DSOCK, { force: true }); } catch { /* */ }
  net.createServer((c) => {
    let b = ''; c.setEncoding('utf8'); c.on('error', () => {});
    c.on('data', (d) => {
      b += d; if (b.length > 65536) return c.destroy(); const i = b.indexOf('\n'); if (i < 0) return;
      let q = null; try { q = JSON.parse(b.slice(0, i)); } catch { /* */ } b = '';
      if (!q || !['install', 'remove', 'open', 'list', 'reload'].includes(q.op) || !win || win.isDestroyed()) return c.end('{}\n');
      const rid = ++cmdSeq, end = (v) => { waits.delete(rid); if (!c.destroyed) c.end(JSON.stringify(v || {}) + '\n'); };
      waits.set(rid, end); setTimeout(() => { if (waits.has(rid)) end({ msg: 'The Hama OS desktop did not answer.' }); }, 60000);
      win.webContents.send('hama:devCmd', { rid, op: q.op, arg: String(q.arg || '').slice(0, 100) });
    });
  }).on('error', (er) => console.error('hama-dev.sock', er.message)).listen(DSOCK, () => { try { require('fs').chmodSync(DSOCK, 0o600); } catch { /* */ } });
}
handle('hama:healthy', () => { clearTimeout(tazeT); tazeT = null; return sys.healthy(); });
// Arkadan inen küçük güncelleme: masaüstü boştayken dosyalar yerine konur ve sayfa yenilenir, oturum kapanmaz.
// Yeni sayfa 60 saniyede "hazırım" demezse ya da çökerse önceki sürüm geri gelir ve sayfa bir daha yenilenir.
let tazeT = null;
async function tazeGeri(why) {
  if (!tazeT) return; clearTimeout(tazeT); tazeT = null;
  diag(`güncellenen arayüz açılmadı (${why}), önceki sürüme dönülüyor`);
  await sys.otoGeri(); if (win && !win.isDestroyed()) win.webContents.reloadIgnoringCache();
}
handle('hama:hazirUygula', async () => {
  if (tazeT || sys.xferStatus()) return false;
  if (!await sys.hazirUygula()) return false;
  diag('küçük güncelleme yerine kondu, arayüz yenileniyor'); flushStore();
  tazeT = setTimeout(() => tazeGeri('süre doldu'), 60000);
  win.webContents.once('render-process-gone', (_e, d) => tazeGeri(d.reason));
  win.setBackgroundColor('#000000');
  setTimeout(() => win.webContents.reloadIgnoringCache(), 150);
  return true;
});
handle('hama:sessizBaslat', () => sys.sessizBaslat());
handle('hama:rollback', () => sys.rollback());
// Masaüstünü yeniden başlat: kabuk kapanır, oturum kendiliğinden yeniden açılır.
handle('hama:setKeyboard', (id, id2) => sys.setKeyboard(id, id2));
handle('hama:setTimezone', (tz) => sys.setTimezone(tz));
handle('hama:changePassword', (o, n) => sys.changePassword(o, n));
handle('hama:report', () => sys.report());
handle('hama:userDirs', () => sys.userDirs());
handle('hama:fsList', (d, h) => sys.fsList(d, h));
handle('hama:fsInfo', (p) => sys.fsInfo(p));
handle('hama:fsThumb', (p, n) => sys.fsThumb(p, n));
handle('hama:fsSearch', (q) => sys.fsSearch(q));
handle('hama:drives', () => sys.drives());
handle('hama:inputGet', () => sys.inputGet());
handle('hama:inputSet', (o) => sys.inputSet(o));
handle('hama:tabletGet', () => sys.tabletGet());
handle('hama:tabletSet', (o) => sys.tabletSet(o));
handle('hama:driveOp', (op, dev) => sys.driveOp(op, dev));
handle('hama:diskList', () => sys.diskList());
handle('hama:diskStart', (op, disk, a, b) => sys.diskStart(op, disk, a, b));
handle('hama:diskStatus', () => sys.diskStatus());
handle('hama:diskCancel', () => sys.diskCancel());
handle('hama:fsHash', (p) => sys.fsHash(p));
// Uzun kopyalama sürerken bilgisayar uyumasın (uyursa bellek kopar, dosya yarım kalır). 3 saniyeden kısa işlerde gerekmez.
let copyN = 0, copyHold = null;
const awake = async (p) => {
  copyN++; const t = setTimeout(() => {
    if (copyHold || !HAS_SETPRIV || !['/usr/bin/systemd-inhibit', '/bin/systemd-inhibit'].some((f) => fs.existsSync(f))) return;
    try { const h = copyHold = spawn('setpriv', ['--pdeathsig', 'KILL', 'systemd-inhibit', '--what=sleep:handle-lid-switch', '--who=Hama OS', '--why=Dosya kopyalanıyor', '--mode=block', 'sleep', 'infinity'], { stdio: 'ignore' }); h.on('error', () => {}); h.on('exit', () => { if (copyHold === h) copyHold = null; }); } catch { copyHold = null; }
  }, 3000);
  try { return await p; } finally { clearTimeout(t); if (!--copyN && copyHold) { const h = copyHold; copyHold = null; try { h.kill('SIGTERM'); } catch { /* zaten bitti */ } } }
};
handle('hama:fsOp', (op, a, b) => awake(sys.fsOp(op, a, b)));
handle('hama:fsXfer', (a, b, m) => awake(sys.fsXfer(a, b, m)));
handle('hama:xferStatus', () => sys.xferStatus());
handle('hama:xferCancel', () => sys.xferCancel());
handle('hama:fsRead', (p, k) => sys.fsRead(p, k));
handle('hama:fsWrite', (p, t) => sys.fsWrite(p, t));
handle('hama:fsAppend', (p, d) => sys.fsAppend(p, d));
// Ofis: belgeyi PDF'e aktar (gizli pencerede Chromium'un yazdırma motoru ile)
handle('hama:htmlToPdf', async (html, p) => {
  const f = sys.inHome(p); if (!f || typeof html !== 'string' || html.length > 60e6) return false;
  const w = new BrowserWindow({ show: false, webPreferences: { sandbox: true, contextIsolation: true, javascript: false } });
  const tmp = path.join(require('os').tmpdir(), `hama-pdf-${process.pid}-${Date.now()}.html`);
  try {
    fs.writeFileSync(tmp, html, { mode: 0o600 });
    await w.loadFile(tmp);
    const pdf = await w.webContents.printToPDF({ pageSize: 'A4', printBackground: true, preferCSSPageSize: true, margins: { marginType: 'none' } });
    fs.writeFileSync(f, pdf);
    return true;
  } catch { return false; } finally { w.destroy(); fs.rmSync(tmp, { force: true }); }
});
// Yazdırma: önce PDF hazırlanır (önizleme bununla gösterilir), sonra CUPS'a (lp) gönderilir.
// Kaynak: kabuğun verdiği HTML (Ofis) ya da kabuğun içindeki bir web sayfası (tarayıcı sekmesi, web uygulaması).
const PRINT_DIR = path.join(require('os').homedir(), '.cache', 'hama', 'print');
const printTmp = () => {
  fs.mkdirSync(PRINT_DIR, { recursive: true, mode: 0o700 });
  try { for (const f of fs.readdirSync(PRINT_DIR)) { const q = path.join(PRINT_DIR, f); if (Date.now() - fs.statSync(q).mtimeMs > 3600e3) fs.rmSync(q, { force: true }); } } catch { /* */ }
  return path.join(PRINT_DIR, `yazdir-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.pdf`);
};
const inPrintDir = (f) => typeof f === 'string' && path.dirname(path.resolve(f)) === PRINT_DIR && /^yazdir-[\w-]+\.pdf$/.test(path.basename(f));
const pdfPages = (buf) => { const m = buf.toString('latin1').match(/\/Type\s*\/Page(?![s\w])/g); return m ? m.length : 0; };
handle('hama:printPrep', async (src, o = {}) => {
  if (!src) return null;
  const paper = ['A4', 'Letter', 'A5', 'Legal'].includes(o.paper) ? o.paper : 'A4';
  const ranges = typeof o.pages === 'string' && /^[\d,\-\s]{1,200}$/.test(o.pages) ? { pageRanges: o.pages.replace(/\s+/g, '') } : {};
  let pdf;
  try {
    if (typeof src.html === 'string') {
      if (src.html.length > 60e6) return null;
      const w = new BrowserWindow({ show: false, webPreferences: { sandbox: true, contextIsolation: true, javascript: false } });
      const tmp = path.join(require('os').tmpdir(), `hama-print-${process.pid}-${Date.now()}.html`);
      try {
        fs.writeFileSync(tmp, src.html, { mode: 0o600 });
        await w.loadFile(tmp);
        pdf = await w.webContents.printToPDF({ pageSize: paper, landscape: !!o.landscape, printBackground: true, preferCSSPageSize: !!src.cssPage, margins: { marginType: 'none' }, ...ranges });
      } finally { w.destroy(); fs.rmSync(tmp, { force: true }); }
    } else if (typeof src.file === 'string') {
      // Hazır PDF dosyası (PDF uygulaması)
      const f = sys.inHome(src.file);
      if (!f || !/\.pdf$/i.test(f) || fs.statSync(f).size > 200e6) return null;
      pdf = fs.readFileSync(f); // sayfa aralığı yazıcıya (lp) verilir
    } else if (src.wc) {
      const g = webContents.fromId(+src.wc);
      // Sadece kabuğun içindeki web sayfaları
      if (!g || g.isDestroyed() || g.getType() !== 'webview' || !win || g.hostWebContents !== win.webContents) return null;
      pdf = await g.printToPDF({ ...ranges, pageSize: paper, landscape: !!o.landscape, printBackground: !!o.background, margins: { marginType: 'default' }, scale: Math.max(0.3, Math.min(2, (+o.scale || 100) / 100)), displayHeaderFooter: !!o.headers,
        headerTemplate: '<div style="font-size:8px;width:100%;padding:0 10mm;display:flex;justify-content:space-between;color:#555"><span class="date"></span><span class="title"></span></div>',
        footerTemplate: '<div style="font-size:8px;width:100%;padding:0 10mm;display:flex;justify-content:space-between;color:#555"><span class="url"></span><span><span class="pageNumber"></span>/<span class="totalPages"></span></span></div>' });
    } else return null;
  } catch { return null; }
  const f = printTmp();
  fs.writeFileSync(f, pdf, { mode: 0o600 });
  return { path: f, pages: pdfPages(pdf) };
});
handle('hama:printSend', async (f, printer, o = {}) => {
  if (!inPrintDir(f) || !fs.existsSync(f)) return { ok: false, err: 'file' };
  return sys.printFile(f, printer, o || {});
});
// "PDF olarak kaydet": hazırlanan dosya ev klasörüne kopyalanır
handle('hama:printSave', async (f, dest) => {
  const d = sys.inHome(dest);
  if (!inPrintDir(f) || !d || !/\.pdf$/i.test(d)) return false;
  try { fs.copyFileSync(f, d); return true; } catch { return false; }
});
handle('hama:printPreview', (f) => (inPrintDir(f) && fs.existsSync(f) ? sys.pdfPreview(f) : null));
handle('hama:printers', () => sys.printers());
handle('hama:printingInstall', () => sys.printingInstall());
handle('hama:printerDiscover', () => sys.printerDiscover());
handle('hama:printerAdd', (o) => sys.printerAdd(o));
handle('hama:printerOp', (op, n) => sys.printerOp(op, n));
handle('hama:printCancel', (id) => sys.printCancel(id));
// Schnell (torrent): aria2 yönetimi runtime/torrent.js'te
// Ekran sunucusu animasyonları (hama-comp, os/src/hama-comp/hama_anim.c): kabuk pencere animasyonlarını
// ekran sunucusuna yaptırır; pencerenin görüntüsü ekran kartında taşınır, Chromium bu sırada çizmez.
// hama-cage altında soket yoktur, kabuk eski yolu (anlık görüntü + sayfa içi animasyon) kullanır.
// Rivo pencereleri de buradan yönetilir (hama_wm.c): "!" ile başlayan satırlar ekran sunucusunun olaylarıdır
// (yeni pencere, başlık, odak, Super tuşu); kabuğa "hama:compev" ile iletilir.
let comp = null, compReq = 0, compBuf = '';
const compWait = new Map();
const compEv = (ev) => { if (win && !win.isDestroyed()) win.webContents.send('hama:compev', ev); };
function compParse(l) {
  const m = l.match(/^! (\w+) ?(.*)$/); if (!m) return;
  const [t, rest] = [m[1], m[2]];
  // deco: başlık çubuğunu kabuk çizsin mi (program kendi çerçevesini çizmiyor)
  if (t === 'view') { const [id, app, title, shown, deco] = rest.split('\t'); compEv({ t, id: +id, app: app || '', title: title || '', shown: shown !== '0', deco: deco === '1' }); }
  else if (t === 'title') { const [id, title] = rest.split('\t'); compEv({ t, id: +id, title: title || '' }); }
  else if (t === 'gone' || t === 'focus' || t === 'minreq') compEv({ t, id: +rest || 0 });
  else if (t === 'key') compEv({ t, key: rest });
}
function compSend(cmds, ms = 3000) {
  return new Promise((res) => {
    if (!comp) return res({ st: 'off', msg: '' });
    const id = 'r' + (++compReq); compWait.set(id, res);
    comp.write(`${id} ${String(cmds).replace(/[\r\n]/g, ' ')}\n`);
    setTimeout(() => { if (compWait.has(id)) { compWait.delete(id); res({ st: 'timeout', msg: '' }); } }, ms);
  });
}
// Rivo açıksa ekran sunucusuna bildirilir: Flatpak programları bağlanabilir, X11 (oyunlar) hazırlanır
async function compRivo() {
  if (!rivo.enabled()) return;
  const r = await compSend('rivo 1');
  if (r.st === 'ok') rivo.setDisplay(r.msg.trim());
}
function compConnect() {
  const p = process.env.HAMA_COMP_SOCK; if (!p) return;
  const s = require('net').createConnection(p);
  s.setNoDelay(true);
  s.on('connect', () => { comp = s; compRivo(); compEv({ t: 'connect' }); });
  s.on('data', (d) => {
    compBuf += d;
    for (let i; (i = compBuf.indexOf('\n')) >= 0;) {
      const l = compBuf.slice(0, i); compBuf = compBuf.slice(i + 1);
      if (l[0] === '!') { compParse(l); continue; }
      const [id, st, ...m] = l.split(' '); const r = compWait.get(id);
      if (r) { compWait.delete(id); r({ st, msg: m.join(' ') }); }
    }
  });
  s.on('error', () => {});
  s.on('close', () => { comp = null; for (const r of compWait.values()) r({ st: 'off', msg: '' }); compWait.clear(); setTimeout(compConnect, 2000); });
}
compConnect();
handle('hama:comp', async (cmds) => { const r = await compSend(cmds); return r.st === 'ok' ? true : r.st === 'err' ? (r.msg || 'hata') : false; });
// Hama Rivo (runtime/rivo.js)
rivo.init((ev) => { if (win && !win.isDestroyed()) win.webContents.send('hama:rivoEvent', ev); });
handle('hama:rivo', async (op, a) => {
  const id = typeof a === 'string' ? a : (a && typeof a.id === 'string' ? a.id : '');
  switch (op) {
    case 'status': return rivo.status();
    case 'enable': { const r = rivo.enable(!!a); if (a) await compRivo(); return r; }
    case 'setup': return sys.rivoInstall();
    case 'remote': return rivo.setupRemote();
    case 'catalog': return rivo.catalog(a === 'en' ? 'en' : 'tr');
    case 'installed': return rivo.installed();
    case 'updates': return rivo.updates();
    case 'install': return rivo.install(id);
    case 'uninstall': return rivo.uninstall(id);
    case 'update': return rivo.update(id || '');
    case 'cancel': return rivo.cancel(id);
    case 'run': { await compRivo(); return rivo.run(id); }
    case 'scale': return rivo.setScale(a && a.id ? a.id : null, a ? a.v : null);
    case 'removeAll': return rivo.removeAll();
    default: return { error: 'bad' };
  }
});
torrent.setOnEvent((ev) => { if (win) win.webContents.send('hama:torEvent', ev); });
// Hone: yerel ağdaki Hama bilgisayarlarıyla eşleşme ve gönderim (runtime/hone.js)
hone.init({ onEvent: (ev) => { if (win) win.webContents.send('hama:honeEvent', ev); }, dirs: () => sys.userDirs() });
handle('hama:hone', async (op, a) => hone.call(String(op), a && typeof a === 'object' ? a : {}));
// Mobil modem (SIM): ModemManager (runtime/modem.js)
modem.init({ onEvent: (ev) => { if (win) win.webContents.send('hama:modemEvent', ev); } });
handle('hama:modem', async (op, a) => modem.call(String(op), a && typeof a === 'object' ? a : {}));
music.init({ onEvent: (ev) => { if (win) win.webContents.send('hama:musProg', ev); } });
handle('hama:musScan', (dirs) => music.scan((Array.isArray(dirs) ? dirs : []).filter((d) => typeof d === 'string' && sys.inHome(d)).slice(0, 40)));
handle('hama:musInfo', (p) => (sys.inHome(String(p)) ? music.info(String(p)) : null));
handle('hama:tor', async (op, a) => torrent.call(String(op), a && typeof a === 'object' ? a : {}, await sys.userDirs().catch(() => null)));
// Yapay zeka özelliği kaldırıldı (0.9.19): eski sürümün indirdiği motor ve model (~2,5 GB) silinir
require('fs').promises.rm(path.join(require('os').homedir(), '.local', 'share', 'hama', 'ai'), { recursive: true, force: true }).catch(() => {});
// Güç modu (pil tasarrufu / dengeli / performans): power-profiles-daemon ile işlemci profili.
const ppctl = (args) => new Promise((res) => {
  let out = ''; const p = spawn('powerprofilesctl', args, { stdio: ['ignore', 'pipe', 'ignore'] });
  p.stdout.on('data', (d) => { out += d; }); p.on('error', () => res(null)); p.on('exit', (c) => res(c === 0 ? out.trim() : null));
});
// Performans modunda arka plandaki (küçültülmüş, gizli sekme) web uygulamaları yavaşlatılmaz:
// müzik, görüntülü görüşme ve indirmeler tam hızda sürer. Büyüteç de daha akıcı çizer.
let perfMode = false;
function applyThrottle(c) { try { if (!c.isDestroyed() && c.getType() === 'webview') c.setBackgroundThrottling(!perfMode); } catch { /* */ } }
app.on('web-contents-created', (_e, c) => { if (perfMode) { applyThrottle(c); c.once('dom-ready', () => applyThrottle(c)); } });
handle('hama:profile', async (m) => {
  const P = { saver: 'power-saver', balanced: 'balanced', perf: 'performance' }[m];
  if (!P) return { ok: false };
  const was = perfMode; perfMode = m === 'perf';
  if (was !== perfMode) {
    for (const c of webContents.getAllWebContents()) applyThrottle(c);
    if (mag) { clearInterval(mag.timer); mag.timer = setInterval(magTick, perfMode ? 20 : 40); }
  }
  const cur = await ppctl(['get']); if (cur == null) return { ok: false, missing: true };
  if (cur === P) return { ok: true };
  // Performans profili her işlemcide yok (listede yoksa ayarlanamaz)
  return { ok: (await ppctl(['set', P])) != null };
});
handle('hama:btDevices', (scan) => sys.btDevices(!!scan));
handle('hama:btAction', (op, mac) => sys.btAction(op, mac));
handle('hama:setLocale', (l) => sys.setLocale(l));
// Ekran görüntüsü: grim (wlroots ekran kopyalama; tam ekran uygulamalar da görünür), yoksa kabuğun kendi görüntüsü.
// rect CSS pikseli. Yerel ölçekte grim de CSS pikseli (mantıksal birim) alır ve görüntüyü tam çözünürlükte
// kaydeder; eski yöntemde ekran ölçeğiyle gerçek piksele çevrilir.
handle('hama:screenshot', async (rect) => {
  const dirs = await sys.userDirs();
  const dir = path.join(dirs.pictures, 'Ekran görüntüleri');
  fs.mkdirSync(dir, { recursive: true });
  const d = new Date(), z = (n) => String(n).padStart(2, '0');
  const name = `Ekran görüntüsü ${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())} ${z(d.getHours())}.${z(d.getMinutes())}.${z(d.getSeconds())}.png`;
  const file = path.join(dir, name);
  const r = rect && [rect.x, rect.y, rect.w, rect.h].every(Number.isFinite) && rect.w >= 2 && rect.h >= 2
    ? { x: Math.round(rect.x * ZOOM), y: Math.round(rect.y * ZOOM), w: Math.round(rect.w * ZOOM), h: Math.round(rect.h * ZOOM) } : null;
  const grim = await new Promise((res) => {
    const p = spawn('grim', r ? ['-g', `${r.x},${r.y} ${r.w}x${r.h}`, file] : [file], { stdio: 'ignore' });
    p.on('error', () => res(false)); p.on('exit', (c) => res(c === 0));
  });
  if (!grim) {
    const img = await win.webContents.capturePage(r ? { x: r.x, y: r.y, width: r.w, height: r.h } : undefined);
    fs.writeFileSync(file, img.toPNG());
  }
  return { file, dir, name };
});
// Web uygulamalarına dosya yükleme. Site dosya seçici açmak isteyince kabuk Hama'nın kendi seçicisini gösterir;
// kullanıcının seçtiği dosyalar için tek kullanımlık bir izin (token) verilir. Site yalnızca bu izinle ve
// yalnızca o dosyaları okuyabilir; başka bir yol isteyemez.
const uploadGrants = new Map();
const MIME = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml', bmp: 'image/bmp', heic: 'image/heic',
  pdf: 'application/pdf', txt: 'text/plain', md: 'text/markdown', csv: 'text/csv', json: 'application/json', zip: 'application/zip',
  mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime', mkv: 'video/x-matroska', mp3: 'audio/mpeg', ogg: 'audio/ogg', wav: 'audio/wav', m4a: 'audio/mp4',
  doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', odt: 'application/vnd.oasis.opendocument.text',
  ods: 'application/vnd.oasis.opendocument.spreadsheet', odp: 'application/vnd.oasis.opendocument.presentation' };
handle('hama:grantUpload', (wcId, paths) => {
  if (!Number.isInteger(wcId) || !Array.isArray(paths) || !paths.length || paths.length > 100) return null;
  const files = []; let total = 0;
  for (const p of paths) {
    const r = sys.inHome(p); if (!r) return null;
    let st; try { st = fs.statSync(r); } catch { return null; }
    if (!st.isFile()) return null;
    total += st.size; files.push(r);
  }
  if (total > 1024 * 1024 * 1024) return { error: 'big' };
  const token = require('crypto').randomUUID();
  uploadGrants.set(token, { wcId, files });
  setTimeout(() => uploadGrants.delete(token), 120000);
  return token;
});
ipcMain.handle('hama:readUpload', (e, token) => {
  const g = typeof token === 'string' && uploadGrants.get(token);
  if (!g || e.sender.id !== g.wcId || e.sender.getType() !== 'webview') return null;
  uploadGrants.delete(token);
  return g.files.map((f) => { const st = fs.statSync(f); return { name: path.basename(f), type: MIME[path.extname(f).slice(1).toLowerCase()] || '', data: fs.readFileSync(f), lastModified: st.mtimeMs }; });
});
// ---------------- Site izinleri (tarayıcı) ----------------
// ~/.config/hama/siteperms.json: { "https://site.com": { camera: "allow"|"block", microphone: ..., notifications: ... } }
const pfs = require('fs');
const PERM_FILE = path.join(require('os').homedir(), '.config', 'hama', 'siteperms.json');
const PERM_KINDS = ['camera', 'microphone', 'notifications'];
let perms = {};
try { perms = JSON.parse(pfs.readFileSync(PERM_FILE, 'utf8')) || {}; } catch { perms = {}; }
const originOf = (u) => { try { const x = new URL(u); return /^https?:$/.test(x.protocol) ? x.origin : ''; } catch { return ''; } };
const permGet = (o, k) => (perms[o] && perms[o][k]) || null;
function permSave() { try { pfs.mkdirSync(path.dirname(PERM_FILE), { recursive: true }); pfs.writeFileSync(PERM_FILE + '.tmp', JSON.stringify(perms)); pfs.renameSync(PERM_FILE + '.tmp', PERM_FILE); } catch { /* yazılamadı */ } }
function permPut(o, k, v) {
  if (!o || !PERM_KINDS.includes(k)) return;
  if (v === 'allow' || v === 'block') { perms[o] = perms[o] || {}; perms[o][k] = v; } else if (perms[o]) { delete perms[o][k]; if (!Object.keys(perms[o]).length) delete perms[o]; }
  permSave();
}
const permWait = new Map(); let permSeq = 0;
// Kayıtlı karar varsa hemen, yoksa kabuk sekmede sorar; cevap hatırlanır
function permAsk(wc, origin, kinds, ek) {
  if (!origin) return Promise.resolve(false);
  const d = kinds.map((k) => permGet(origin, k));
  if (d.includes('block')) return Promise.resolve(false);
  if (d.every((x) => x === 'allow')) return Promise.resolve(true);
  if (!win || win.isDestroyed()) return Promise.resolve(false);
  return new Promise((res) => {
    const id = ++permSeq;
    const t = setTimeout(() => { if (permWait.delete(id)) { res(false); if (win && !win.isDestroyed()) win.webContents.send('hama:perm-ask', { id, gone: true }); } }, 5 * 60000);
    permWait.set(id, { origin, kinds, done: (ok) => { clearTimeout(t); res(ok); } });
    if (ek && ek.no) ek.no(id);
    win.webContents.send('hama:perm-ask', { id, wcid: wc.id, origin, kinds, dev: ek ? ek.dev : undefined });
    wc.once('destroyed', () => { const w = permWait.get(id); if (w) { permWait.delete(id); w.done(false); if (win && !win.isDestroyed()) win.webContents.send('hama:perm-ask', { id, gone: true }); } });
  });
}
// Soru kendiliğinden kapanır (cevap beklenmez)
function permDrop(id) { const w = permWait.get(id); if (!w) return; permWait.delete(id); w.done(false); if (win && !win.isDestroyed()) win.webContents.send('hama:perm-ask', { id, gone: true }); }
// WebUSB: siteler (WebADB, flash.android.com...) yalnızca adb ya da fastboot konuşan telefonları görebilir. Her seferinde
// sorulur, karar kaydedilmez. Telefon takılı değilse kart telefonu bekler.
// Arayüzler çekirdekten okunur: Electron yalnızca son arayüzü bildiriyor, dosya aktarımı da açık telefonlarda adb görünmüyordu.
function isPhone(d) {
  const R = '/sys/bus/usb/devices', rd = (...f) => { try { return pfs.readFileSync(path.join(R, ...f), 'utf8').trim(); } catch { return ''; } };
  const hex = (n) => Number(n).toString(16).padStart(4, '0');
  let all; try { all = pfs.readdirSync(R); } catch { return false; }
  return !!d && all.some((n) => !n.includes(':') && rd(n, 'idVendor') === hex(d.vendorId) && rd(n, 'idProduct') === hex(d.productId)
    && (!d.serialNumber || rd(n, 'serial') === d.serialNumber)
    && all.some((x) => x.startsWith(n + ':') && rd(x, 'bInterfaceClass') === 'ff' && rd(x, 'bInterfaceSubClass') === '42' && /^0[13]$/.test(rd(x, 'bInterfaceProtocol'))));
}
const phoneName = (d) => (String(d.productName || d.manufacturerName || '').replace(/[\x00-\x1f]/g, '').replace(/_/g, ' ').trim() || 'Android').slice(0, 40);
async function usbPick(s, wc, origin, list) {
  const q = (list || []).filter(isPhone); let wake = null;
  if (!q.length && list && list.length) return undefined; // site telefon değil, başka bir aygıt arıyor
  // Yeni takılan telefonun arayüzleri çekirdekte bir an sonra belirir
  const add = (_e, d, w) => { if (w && w.id !== wc.id) return; setTimeout(() => { if (!isPhone(d) || q.some((x) => x.deviceId === d.deviceId)) return; q.push(d); if (wake) wake(); }, 400); };
  s.on('usb-device-added', add);
  try {
    for (;;) {
      const d = q.shift();
      if (d) { if (await permAsk(wc, origin, ['usb'], { dev: phoneName(d) })) return d.deviceId; if (q.length) continue; return undefined; }
      let no = 0;
      const r = await Promise.race([permAsk(wc, origin, ['usb'], { dev: '', no: (i) => { no = i; } }), new Promise((k) => { wake = () => k('geldi'); })]);
      if (r !== 'geldi') return undefined;
      wake = null; permDrop(no);
    }
  } finally { s.removeListener('usb-device-added', add); }
}
handle('hama:permReply', (id, allow) => {
  const w = permWait.get(id); if (!w) return false; permWait.delete(id);
  if (allow !== null) for (const k of w.kinds) permPut(w.origin, k, allow ? 'allow' : 'block');
  w.done(!!allow); return true;
});
handle('hama:permList', (o) => (o ? { [o]: perms[o] || {} } : perms));
handle('hama:permSet', (o, k, v) => { permPut(String(o || ''), String(k || ''), v); return true; });
// Reklam engelleyici: tarayıcı sekmesindeki sayfa, gizleme kurallarını buradan alır (web uygulamaları almaz)
ipcMain.on('hama:adblock-page', (e) => {
  const wc = e.sender;
  e.returnValue = browserTabs.has(wc.id) ? adblock.pageExtras(wc.getURL()) : null;
});
const adCount = new Map(), adPage = new Map(), adSent = new Map();
const adPush = (id) => {
  if (adSent.has(id)) return;
  adSent.set(id, setTimeout(() => { adSent.delete(id); if (win) win.webContents.send('hama:adcount', id, adCount.get(id) || 0); }, 300));
};
handle('hama:adblockGet', (id) => {
  const wc = Number.isInteger(id) ? webContents.fromId(id) : null;
  return { ...adblock.get(wc ? wc.getURL() : ''), count: adCount.get(id) || 0 };
});
handle('hama:adblockSet', (req) => adblock.set(req && typeof req === 'object' ? req : {}));

// Aygıt kartının fotoğrafı: Wikipedia araması ve küçük resim. Kabuk değil buradan istenir; Wikimedia, tarayıcı kimliğiyle
// gelen otomatik istekleri engelliyor; kimliğinde iletişim adresi (proje sayfası) olan istemciye izin veriyor. Yalnızca modelin adı gider, kişisel bilgi yok.
const WIKI_UA = 'HamaOS/1 (https://github.com/ace-official/Hama-OS)';
// TV yayını açıkken kabuğun yayın istekleri: listede kanal için yazan Referer ve tarayıcı kimliği gönderilir. Oynatıcı
// programların yollamadığı Origin çıkarılır, sunucuların bir kısmı "Origin: file://" görünce yayını vermiyor.
let tvHead = null;
const tvReq = (d) => d.resourceType === 'xhr' && win && !win.isDestroyed() && d.webContentsId === win.webContents.id && !/^https:\/\/[^/]*\.(open-meteo\.com|unsplash\.com|wikimedia\.org)\//.test(d.url);
const tvHeaders = (h) => { for (const k of Object.keys(h)) if (/^(origin|referer|user-agent)$/i.test(k)) delete h[k]; h['User-Agent'] = tvHead.g || CHROME_UA; if (tvHead.r) { h.Referer = tvHead.r; if (tvHead.o) h.Origin = tvHead.o; } };
handle('hama:tvHead', (o) => {
  const s = (v) => { v = String(v || '').slice(0, 500); return /^[\x20-\x7e]+$/.test(v) ? v : ''; };
  tvHead = o && typeof o === 'object' ? { r: s(o.r), g: s(o.g), o: s(o.o) } : null; return true;
});
// TV kanalları: kullanıcının yazdığı adresteki M3U listesi (en çok 5 MB metin)
handle('hama:m3u', async (u) => {
  if (!/^https?:\/\//i.test(String(u || ''))) return null;
  try {
    const r = await require('electron').net.fetch(String(u), { credentials: 'omit', signal: AbortSignal.timeout(20000) }); if (!r.ok || !r.body) return null;
    const c = []; let n = 0; for await (const b of r.body) { n += b.length; if (n > 5e6) return null; c.push(Buffer.from(b)); } return Buffer.concat(c).toString('utf8');
  } catch { return null; }
});
ipcMain.handle('hama:wiki', async (e, kind, arg) => {
  if (!win || win.isDestroyed() || e.sender !== win.webContents) return null;
  const { net } = require('electron');
  const get = (u) => net.fetch(u, { headers: { 'User-Agent': WIKI_UA, 'Api-User-Agent': WIKI_UA }, credentials: 'omit', signal: AbortSignal.timeout(8000) });
  try {
    if (kind === 'search') {
      const q = String(arg || '').slice(0, 60).trim(); if (!q) return null;
      const r = await get('https://en.wikipedia.org/w/api.php?action=query&format=json&generator=search&gsrlimit=5&prop=pageimages&piprop=thumbnail&pithumbsize=320&gsrsearch=' + encodeURIComponent(q));
      if (!r.ok) return { status: r.status };
      const j = await r.json();
      return { pages: Object.values((j.query && j.query.pages) || {}).map((p) => ({ index: p.index, title: String(p.title || ''), thumbnail: p.thumbnail ? { source: String(p.thumbnail.source) } : null })) };
    }
    if (kind === 'img') {
      const u = new URL(String(arg || ''));
      if (u.protocol !== 'https:' || !/^(upload|thumb)\.wikimedia\.org$/.test(u.hostname)) return null;
      const r = await get(u.href);
      if (!r.ok) return { status: r.status };
      const type = String(r.headers.get('content-type') || '').split(';')[0];
      if (!/^image\/(jpeg|png|webp|gif)$/.test(type)) return null;
      const buf = Buffer.from(await r.arrayBuffer());
      return buf.length < 400000 ? { img: `data:${type};base64,${buf.toString('base64')}` } : null;
    }
  } catch { /* çevrimdışı ya da zaman aşımı */ }
  return null;
});
// Sayfanın Notification API'si (webview-preload) izni buradan sorar
ipcMain.on('hama:notif-perm', (e) => {
  const wc = e.sender;
  if (!browserTabs.has(wc.id)) { e.returnValue = 'granted'; return; }
  const v = permGet(originOf(wc.getURL()), 'notifications'); e.returnValue = v === 'allow' ? 'granted' : v === 'block' ? 'denied' : 'default';
});
ipcMain.handle('hama:notif-req', async (e) => {
  const wc = e.sender;
  if (!browserTabs.has(wc.id)) return 'granted';
  const o = originOf(wc.getURL()), v = permGet(o, 'notifications');
  if (v) return v === 'allow' ? 'granted' : 'denied';
  const ok = await permAsk(wc, o, ['notifications']); const now = permGet(o, 'notifications');
  return ok ? 'granted' : now === 'block' ? 'denied' : 'default';
});
// Pencere küçültme/açma animasyonu için pencerenin anlık görüntüsü (kabuk + içindeki site).
// Canlı pencere ölçeklenince içindeki site her karede yeni ölçekte yeniden çiziliyor ve kasıyordu.
handle('hama:captureWin', async (r) => {
  if (!win || !r) return null;
  const z = win.webContents.getZoomFactor() || 1;
  const rect = { x: Math.max(0, Math.round(r.x * z)), y: Math.max(0, Math.round(r.y * z)), width: Math.max(1, Math.round(r.width * z)), height: Math.max(1, Math.round(r.height * z)) };
  try {
    let img = await win.webContents.capturePage(rect);
    if (img.isEmpty()) return null;
    // Animasyonda pencere küçüldüğü için tam çözünürlük gerekmez; kodlama ve aktarım 3-4 kat hızlanır
    if (z > 1.2) img = img.resize({ width: Math.round(rect.width / z * 1.25), quality: 'good' });
    return 'data:image/jpeg;base64,' + img.toJPEG(84).toString('base64');
  } catch { return null; }
});
handle('hama:browserTab', (id, on, find, pop) => {
  if (!Number.isInteger(id)) return false;
  // Tarayıcının açılır paneli (İndirilenler, reklam engelleyici) açıkken Esc sayfaya değil panele gitsin
  if (typeof pop === 'boolean') { if (pop) popOpen.add(id); else popOpen.delete(id); return true; }
  if (find !== undefined) { if (find) findOpen.add(id); else findOpen.delete(id); return true; }
  if (on) browserTabs.add(id); else { browserTabs.delete(id); findOpen.delete(id); popOpen.delete(id); }
  return true;
});
// Kabuğu yeniden başlat: önce Fn okuyucuları, sonra cage kapatılır (cage kapanınca oturum baştan açılır).
// Sadece Electron'dan çıkmak yetmiyordu: geride bir süreç kalırsa cage beklemeye devam edip ekranı donduruyordu.
// app.exit localStorage'ı diske yazmadan çıkıyordu (ör. dil ayarı kayboluyordu): önce yazdır.
function flushStore() { try { session.defaultSession.flushStorageData(); } catch { /* */ } }
function endShell(ms) {
  setTimeout(() => {
    flushStore();
    for (const p of watching.values()) { try { p.kill('SIGKILL'); } catch { /* */ } }
    try { if (fs.readFileSync(`/proc/${process.ppid}/comm`, 'utf8').trim().match(/^(hama-)?cage$|^hama-comp$/)) process.kill(process.ppid, 'SIGTERM'); } catch { /* cage altında değil (geliştirme) */ }
    app.exit(0);
  }, ms);
}
handle('hama:restartShell', () => { endShell(200); return true; });
// Kullanıcılar. Başka kullanıcıya geçiş onaylanınca masaüstü kapanır; oturum yeni kullanıcıyla açılır.
handle('hama:users', () => sys.users());
handle('hama:userAdd', (o) => sys.userAdd(o));
handle('hama:userDel', (u, own) => sys.userDel(u, own));
handle('hama:userAdmin', (u, on, own) => sys.userAdmin(u, on, own));
handle('hama:guestSet', (on, own) => sys.guestSet(!!on, String(own || '')));
handle('hama:guestLogout', async () => { const r = await sys.guestLogout(); if (r && r.ok) endShell(900); return r; });
handle('hama:profileSave', (o) => sys.profileSave(o));
// Depolama: tarayıcı ve web uygulamalarının önbellek klasörleri de "Önbellek" sayılır
function cacheDirs() {
  const ud = app.getPath('userData'), out = [];
  const add = (b) => { for (const n of ['Cache', 'Code Cache', 'GPUCache', 'DawnGraphiteCache', 'DawnWebGPUCache']) out.push(path.join(b, n)); };
  add(ud);
  try { for (const p of pfs.readdirSync(path.join(ud, 'Partitions'))) add(path.join(ud, 'Partitions', p)); } catch { /* yok */ }
  return out;
}
handle('hama:netExtra', () => sys.netExtra());
handle('hama:netForget', (u) => sys.netForget(u));
handle('hama:hotspot', (on, s, p) => sys.hotspot(!!on, s, p));
handle('hama:vpnUp', (u, on) => sys.vpnUp(u, !!on));
handle('hama:vpnImport', (f) => sys.vpnImport(f));
handle('hama:storage', () => sys.storage(cacheDirs()));
const TVPARTS = ['persist:tvyoutube', 'persist:tvtwitch'];
// Televizyon arayüzü ısrarla açılmıyorsa kendi oturumu sıfırlanır (tarayıcıdaki hesaplara dokunulmaz)
handle('hama:tvReset', async (p) => {
  if (!TVPARTS.includes(p)) return false;
  const s = session.fromPartition(p); try { await s.clearStorageData(); await s.clearCache(); return true; } catch { return false; }
});
handle('hama:clearCache', async () => {
  const parts = [session.defaultSession];
  try { for (const p of pfs.readdirSync(path.join(app.getPath('userData'), 'Partitions'))) parts.push(session.fromPartition(`persist:${p}`)); } catch { /* yok */ }
  for (const s of parts) { try { await s.clearCache(); await s.clearCodeCaches({}); } catch { /* geç */ } }
  sys.clearUserCache();
  return true;
});
// Parmak izi: kayıt için önce hesabın şifresi doğrulanır (açık bırakılan masaüstünde başkası parmağını eklemesin)
handle('hama:fpStatus', () => sys.fpStatus());
handle('hama:fpVerify', () => sys.fpVerify());
handle('hama:fpCancel', () => sys.fpCancel());
handle('hama:fpDelete', () => sys.fpDelete());
handle('hama:fpEnroll', async (pw) => {
  if (!(await sys.checkPassword(pw))) return { error: 'wrong' };
  return sys.fpEnroll((ev) => { if (win && !win.isDestroyed()) win.webContents.send('hama:fp', ev); });
});
handle('hama:switchUser', async (u, pw) => {
  const r = await sys.switchUser(u, pw);
  if (r && r.ok) endShell(900);
  return r;
});
// Kilit ekranından geçişte şifre zaten doğrulandı: yeni oturumun masaüstü kilitsiz açılır (bir kez)
handle('hama:authed', () => { const a = AUTHED; AUTHED = false; return a; });

// Fn tuşları (ses, parlaklık, klavye ışığı): doğrudan çekirdekten okunur, kabuğa iletilir.
// input_event (64 bit): 16 bayt zaman + 2 bayt tür + 2 bayt kod + 4 bayt değer
const fs = require('fs');
const HWKEYS = { 158: 'back', 174: 'back', 172: 'home', 139: 'tvmenu', 618: 'tvmenu', 352: 'ok', 353: 'ok', 99: 'print', 113: 'mute', 114: 'voldown', 115: 'volup', 248: 'micmute', 190: 'micmute', 224: 'bridown', 225: 'briup', 228: 'kbdtoggle', 229: 'kbddown', 230: 'kbdup', 116: 'power', 163: 'mnext', 164: 'mplay', 165: 'mprev', 166: 'mstop', 200: 'mplay', 201: 'mpause', 207: 'mplay',
  // Kumandanın kanal ve sayı tuşları
  402: 'chup', 403: 'chdown', ...Object.fromEntries([...Array(10)].map((_, i) => [512 + i, 'n' + i])) };
const { spawn } = require('child_process');
const watching = new Map();
const HAS_SETPRIV = fs.existsSync('/usr/bin/setpriv');
global.hamaInput = { watching: [], last: [] }; // sistem raporu için
let lastActivity = 0;
// Not: /dev/input fs.createReadStream ile okunursa her aygıt Node'un 4 iş parçacığından birini
// sonsuza kadar kilitler; aygıt çoksa (MacBook) Electron sayfayı bile yükleyemiyordu.
// Her aygıt ayrı bir "cat" işlemiyle okunur; veri boru üzerinden gelir, iş parçacığı kilitlenmez.
// EV_KEY (0x2): tuşlar; EV_SW (0x20): kapak anahtarı
const hasKeys = (n) => { try { return (parseInt(fs.readFileSync(`/sys/class/input/${n}/device/capabilities/ev`, 'utf8'), 16) & 0x22) !== 0; } catch { return false; } };
// Güç tuşunu kabuk yönetsin: logind'in varsayılanı (kapat) devre dışı kalır. Kabuk OLED'de AOD'ye geçer,
// değilse uyutur. Kilit süreç yaşadıkça geçerli; kabuk ölürse (pdeathsig) logind eski davranışına döner.
let powerHold = null;
// Kumanda ve oyun kolu takılınca tanınır (tuşa basılması beklenmez): kabuk imleci gizler.
// 304: oyun kolunun A tuşu; 0x1e: HDMI üzerinden gelen TV kumandası (CEC)
const sysRead = (n, f) => { try { return fs.readFileSync(`/sys/class/input/${n}/device/${f}`, 'utf8').trim(); } catch { return ''; } };
const hasBit = (map, bit) => { const w = map.split(/\s+/).reverse()[bit >> 6]; return !!w && ((BigInt('0x' + w) >> BigInt(bit & 63)) & 1n) === 1n; };
const isRemote = (n) => { try { return parseInt(sysRead(n, 'id/bustype'), 16) === 0x1e || (hasBit(sysRead(n, 'capabilities/key'), 304) && (parseInt(sysRead(n, 'capabilities/ev'), 16) & 8) !== 0); } catch { return false; } };
const isPad = (n) => { try { return hasBit(sysRead(n, 'capabilities/key'), 325); } catch { return false; } }; // touchpad: parmak algılar, dokunmatik ekranda yoktur
const remotes = new Set(); let lastMouse = 0, backAt = 0;
const remotePush = () => { if (win && !win.isDestroyed()) win.webContents.send('hama:remote', remotes.size > 0); };
handle('hama:hasRemote', () => remotes.size > 0);
function holdPowerKey() {
  if (powerHold || !['/usr/bin/systemd-inhibit', '/bin/systemd-inhibit'].some((f) => fs.existsSync(f))) return;
  const args = ['--what=handle-power-key', '--who=Hama OS', '--why=Güç tuşunu Hama OS yönetiyor', '--mode=block', 'sleep', 'infinity'];
  try { powerHold = spawn(HAS_SETPRIV ? 'setpriv' : 'systemd-inhibit', HAS_SETPRIV ? ['--pdeathsig', 'KILL', 'systemd-inhibit', ...args] : args, { stdio: 'ignore' }); } catch { powerHold = null; return; }
  powerHold.on('error', () => {});
  powerHold.on('exit', () => { powerHold = null; setTimeout(holdPowerKey, 30000); });
}
// Uykudan hemen önce kısa bir iş yapabilmek için logind'den gecikme istenir (engel değil: kapak yine uyutur)
let sleepHold = null, sleepT = 0;
function holdSleep() {
  if (sleepHold || !['/usr/bin/systemd-inhibit', '/bin/systemd-inhibit'].some((f) => fs.existsSync(f))) return;
  const args = ['--what=sleep', '--who=Hama OS', '--why=Kilit ekranı çiziliyor', '--mode=delay', 'sleep', 'infinity'];
  let p; try { p = spawn(HAS_SETPRIV ? 'setpriv' : 'systemd-inhibit', HAS_SETPRIV ? ['--pdeathsig', 'KILL', 'systemd-inhibit', ...args] : args, { stdio: 'ignore' }); } catch { return; }
  sleepHold = p; const off = () => { if (sleepHold === p) { sleepHold = null; setTimeout(holdSleep, 30000); } }; p.on('error', off); p.on('exit', off);
}
function sleepGo() { const p = sleepHold; sleepHold = null; if (p) try { p.kill('SIGTERM'); } catch { /* zaten bitti */ } }
// Uyanınca görüntünün aktığı ölçülür ve sistem raporu için diske yazılır: kabuk ve görünen siteler saniyede kaç kare çiziyor,
// video ilerliyor mu. Ekran donarsa hangisinin durduğu buradan anlaşılır.
const WAKE_JS = `new Promise((ok) => { let n = 0, on = true; const V = [...document.querySelectorAll('video')].filter((v) => !v.paused && v.readyState > 1).slice(0, 2).map((v) => [v, v.currentTime, v.getVideoPlaybackQuality().totalVideoFrames]); requestAnimationFrame(function f() { n++; if (on) requestAnimationFrame(f); }); setTimeout(() => { on = false; const L = document.querySelector('#lock'); ok((L ? 'kilit ' + (L.classList.contains('show') ? 'açık' : 'kapalı') + ', ' : '') + n + ' kare/sn' + V.map(([v, t, k]) => ', video ' + (v.currentTime - t).toFixed(1) + ' sn ilerledi ' + (v.getVideoPlaybackQuality().totalVideoFrames - k) + ' kare').join('')); }, 1000); })`;
let wakeN = 0, guardN = 0, wokeAt = -1e9;
const wakePut = (s) => { try { const file = path.join(app.getPath('home'), '.cache', 'hama-uyku.txt'); let old = ''; try { old = fs.readFileSync(file, 'utf8'); } catch { /* ilk kayıt */ } const fd = fs.openSync(file, 'w', 0o600); fs.writeSync(fd, [...old.split('\n').filter(Boolean).slice(-49), s].join('\n') + '\n'); fs.fsyncSync(fd); fs.closeSync(fd); } catch { /* disk dolu */ } };
/* Uyanınca çizim bekçisi. Mac'te uykudan sonra her şey çalıştığı hâlde ekran saniyede 0 kare çiziyor, bilgisayarı zorla
   kapatmak gerekiyordu. Çizim durduysa önce kimin durduğu sorulur (ekran sunucusu mu, Electron'un grafik süreci mi), o
   yenilenir; açık uygulamalar kapanmaz. Hiçbiri tutmazsa oturum yeniden açılır. Ne işe yaradığı rapora yazılır. */
const bekle = (ms) => new Promise((r) => setTimeout(r, ms));
const FPS_JS = 'new Promise((ok) => { let n = 0, on = true; requestAnimationFrame(function f() { n++; if (on) requestAnimationFrame(f); }); setTimeout(() => { on = false; ok(n); }, 600); })';
const drawing = async () => { const L = BrowserWindow.getAllWindows().filter((w) => !w.isDestroyed() && w.isVisible()); if (!L.length) return true; return Math.max(...await Promise.all(L.map((w) => Promise.race([w.webContents.executeJavaScript(FPS_JS).catch(() => 0), bekle(2000).then(() => 0)])))) > 2; }; // takılınca da kuyrukta kalan bir iki kare gelebilir
const rdLine = (f) => { try { return fs.readFileSync(f, 'utf8').trim(); } catch { return ''; } };
const lidShut = () => { try { return fs.readdirSync('/proc/acpi/button/lid').some((d) => /closed/.test(rdLine(`/proc/acpi/button/lid/${d}/state`))); } catch { return false; } };
const TTY = rdLine('/sys/class/tty/tty0/active');
// Ekran sunucusu kare çiziyor mu: 4 piksellik kısa bir animasyon ancak kareler akıyorsa biter. null: sorulamıyor
async function compAlive() { if (!comp) return null; const r = await compSend('snap hamab 0 0 4 4; anim hamab 0 0 4 4 1 120 0 0 1 1; wait hamab', 1500); compSend('drop hamab', 500); return r.st === 'timeout' ? false : r.st === 'ok' ? true : null; }
async function wakeGuard(my) {
  const off = () => my !== guardN || !win || win.isDestroyed() || (TTY && rdLine('/sys/class/tty/tty0/active') !== TTY);
  const ok = async () => { for (let i = 0; i < 2; i++) { if (await drawing()) return true; await bekle(400); } return false; };
  await bekle(1000);
  for (let tur = 0; tur < 8; tur++) {
    if (off()) return; if (await ok()) { await bekle(4000); continue; } if (off()) return;
    const c = await compAlive(); wakePut(`ÇİZİM DURDU | ekran sunucusu: ${c === null ? 'sorulamadı' : c ? 'çiziyor' : 'çizmiyor'}`);
    try { win.webContents.invalidate(); } catch { /* kapanıyor */ }
    const gpu = ['grafik süreci yenilendi', 2500, () => { const p = app.getAppMetrics().find((m) => m.type === 'GPU'); if (p) { gpuKill = Date.now(); try { process.kill(p.pid, 'SIGKILL'); } catch { /* zaten yok */ } } }];
    const ekr = ['ekran yeniden kuruldu', 2500, () => sys.ekranKur()];
    let iyi = await ok(); if (iyi) wakePut('dürtünce düzeldi');
    for (const [ad, ms, f] of c === false ? [ekr, gpu] : [gpu, ekr]) { if (iyi) break; if (my !== guardN) return; await f(); await bekle(ms); if (my !== guardN) return; iyi = await ok(); wakePut(`${ad}: ${iyi ? 'DÜZELDİ' : 'olmadı'}`); }
    if (iyi) continue; if (off() || lidShut()) return;
    wakePut('hiçbiri olmadı, oturum yeniden açılıyor'); const pp = process.ppid;
    // Ekran sunucusu da takıldıysa kapanmaz: 3 saniye sonra zorla kapatılır, giriş hizmeti oturumu yeniden açar
    if (rdLine(`/proc/${pp}/comm`) === 'hama-comp') try { spawn('sh', ['-c', `sleep 3; [ "$(cat /proc/${pp}/comm 2>/dev/null)" = hama-comp ] && kill -9 ${pp}`], { detached: true, stdio: 'ignore' }).unref(); } catch { /* */ }
    app.exit(0); return;
  }
}
/* Kilit bekçisi. Ekran saatlerce kilitli kalınca da çizim durabiliyor, o zaman uyanma olmadığı için yukarıdaki bekçi hiç
   çalışmıyordu. Kilitliyken (ve kilit yeni açıldıysa) dakikada bir bakılır; üç bakışta da kare yoksa aynı onarım yapılır.
   Kapak kapalıyken, ekran bağlı değilken ya da kapalıyken, bellek sıkışıkken ve başka yazı ekranındayken karışılmaz. */
let kilitAt = -1e9, kilitIs = false;
const KILIT_MS = 60000, KILIT_JS = "document.querySelector('#lock').classList.contains('show')";
const ekranAcik = () => { try { return fs.readdirSync('/sys/class/drm').some((d) => { const f = (k) => rdLine(`/sys/class/drm/${d}/${k}`); return /^card\d+-/.test(d) && f('status') === 'connected' && f('enabled') === 'enabled' && f('dpms') !== 'Off'; }); } catch { return false; } };
const bellekDar = () => { const m = /^full avg10=([\d.]+)/m.exec(rdLine('/proc/pressure/memory')); return !!m && +m[1] > 25; };
async function kilitBak() {
  const bos = () => !win || win.isDestroyed() || !win.isVisible() || performance.now() - wokeAt < 90000 || lidShut() || !ekranAcik() || bellekDar() || (TTY && rdLine('/sys/class/tty/tty0/active') !== TTY);
  if (kilitIs || process.uptime() < 300 || bos()) return; kilitIs = true;
  try {
    const k = await Promise.race([win.webContents.executeJavaScript(KILIT_JS).catch(() => null), bekle(4000).then(() => null)]);
    if (k) kilitAt = performance.now(); if (performance.now() - kilitAt > 600000) return;
    for (let i = 0; i < 3; i++) { if (i) await bekle(KILIT_MS / 10); if (bos() || await drawing()) return; }
    wakePut(`== kilitteyken ekran durdu ${new Date().toLocaleString('tr-TR')}`); await wakeGuard(++guardN);
  } catch { /* pencere kapanıyor */ } finally { kilitIs = false; }
}
function wakeLog() {
  const my = ++wakeN, put = wakePut;
  put(`== uyandı ${new Date().toLocaleString('tr-TR')}`);
  for (const sec of [3, 8, 20]) setTimeout(async () => {
    if (my !== wakeN || !win || win.isDestroyed()) return;
    const L = [win.webContents, ...webContents.getAllWebContents().filter((c) => c.getType() === 'webview')].slice(0, 6);
    const R = await Promise.all(L.map(async (c, i) => { let h = 'kabuk'; if (i) try { h = new URL(c.getURL()).hostname; } catch { h = 'site'; } return `${h}: ${await Promise.race([c.executeJavaScript(WAKE_JS).catch(() => 'okunamadı'), new Promise((r) => setTimeout(r, 2500, 'YANIT YOK'))])}`; }));
    put(`${sec}. sn | ${R.join(' | ')}`);
  }, sec * 1000);
}
function watchInput() {
  let names = [];
  try { names = fs.readdirSync('/dev/input').filter((n) => /^event\d+$/.test(n)); } catch { return; }
  for (const n of names) {
    if (watching.has(n) || !hasKeys(n)) continue;
    let p;
    // setpriv --pdeathsig: kabuk ölürse (çökme, yeniden başlatma) okuyucular da ölür. Yoksa öksüz kalan bu süreçler
    // cage'in "uygulama kapandı" bilgisini engelliyor, ekran son görüntüde donup kalıyordu.
    try { p = spawn(HAS_SETPRIV ? 'setpriv' : 'cat', HAS_SETPRIV ? ['--pdeathsig', 'KILL', 'cat', '/dev/input/' + n] : ['/dev/input/' + n], { stdio: ['ignore', 'pipe', 'ignore'] }); } catch { continue; }
    watching.set(n, p); const pad = isPad(n); if (isRemote(n)) { remotes.add(n); remotePush(); }
    global.hamaInput.watching = [...watching.keys()];
    let buf = Buffer.alloc(0), mvN = 0, mvAt = 0;
    p.stdout.on('data', (d) => {
      buf = Buffer.concat([buf, d]);
      while (buf.length >= 24) {
        const type = buf.readUInt16LE(16), code = buf.readUInt16LE(18), value = buf.readInt32LE(20), at = Number(buf.readBigInt64LE(0)) * 1000;
        buf = buf.subarray(24);
        // Uyanırken donuk ekranda basılan tuşlar birikip sonradan topluca gelmesin (güç tuşu yeniden uyutuyordu). Kapak sayılır
        if (type === 1 && value > 0 && at > 0 && Date.now() - at > 3000) continue;
        if (type === 1 && value === 1 && HWKEYS[code]) { const L = global.hamaInput.last; L.push(`${n}:${code}`); if (L.length > 12) L.shift(); }
        // Güç tuşu basılı tutulunca tekrar gelmesin (value 2): bir basış = bir olay
        if (type === 1 && value > 0 && HWKEYS[code] && win && !(value !== 1 && (code === 116 || /^(back|home|ok|tvmenu)$/.test(HWKEYS[code])))) win.webContents.send('hama:hwkey', HWKEYS[code]);
        if (type === 1 && value === 0 && HWKEYS[code] === 'ok' && win) win.webContents.send('hama:hwkey', 'okup'); // bırakıldı: uzun basış ayırt edilsin
        // Kumandanın Geri tuşu basılı tutulursa ana ekrana dönülür
        if (type === 1 && HWKEYS[code] === 'back' && win) { if (value === 1) backAt = Date.now(); else if (value === 0) backAt = 0; else if (backAt && Date.now() - backAt > 700) { backAt = 0; win.webContents.send('hama:hwkey', 'home'); } }
        // EV_SW / SW_LID: kapak kapandı (1) -> kilitle
        if (type === 5 && code === 0 && value === 1 && win) win.webContents.send('hama:hwkey', 'lid');
        // EV_SW / SW_TABLET_MODE: 2'si 1 arada bilgisayar katlandı (1) ya da açıldı (0)
        if (type === 5 && code === 1 && win) win.webContents.send('hama:hwkey', value ? 'tablet-on' : 'tablet-off');
        // Gerçek fare ya da touchpad'e dokunuldu: kabuk imleci gösterir
        // Titreyen kumanda ya da uykudan uyanan touchpad'in tek tük sinyali sayılmaz: yarım saniyede birkaç birimlik gerçek hareket gerekir
        const kip = type === 2 && code < 2 ? Math.abs(value) : pad && type === 3 && (code < 2 || code === 53 || code === 54) ? 1 : 0;
        if (kip) { if (Date.now() - mvAt > 500) mvN = 0; mvAt = Date.now(); mvN += kip; }
        if (win && Date.now() - lastMouse > 300 && ((kip && mvN >= 6) || (type === 2 && (code === 8 || code === 11)) || (type === 1 && value === 1 && code >= 272 && code <= 279))) { lastMouse = Date.now(); win.webContents.send('hama:mouse'); }
        // Herhangi bir tuş, fare ya da dokunmatik yüzey hareketi: kabuk boşta sayacını sıfırlasın
        if (type >= 1 && type <= 3 && win && Date.now() - lastActivity > 3000) { lastActivity = Date.now(); win.webContents.send('hama:activity'); }
      }
    });
    p.on('exit', () => { watching.delete(n); if (remotes.delete(n)) remotePush(); global.hamaInput.watching = [...watching.keys()]; }); // izin yok ya da aygıt çıkarıldı
  }
}
app.on('will-quit', () => { for (const p of watching.values()) p.kill(); audio.stop(); sys.fpCancel(); });
// Açılıştaki tablet durumu: SW_TABLET_MODE olan aygıtların anahtar durumu (EVIOCGSW) okunur.
// Anahtar yoksa null (MacBook gibi): kabuk kullanıcının seçimini kullanır.
function tabletState() {
  let devs = [];
  try {
    devs = fs.readdirSync('/dev/input').filter((n) => /^event\d+$/.test(n)).filter((n) => {
      try { const w = fs.readFileSync(`/sys/class/input/${n}/device/capabilities/sw`, 'utf8').trim().split(/\s+/).pop(); return (parseInt(w, 16) & 2) !== 0; } catch { return false; }
    });
  } catch { return Promise.resolve(null); }
  if (!devs.length) return Promise.resolve(null);
  const py = "import fcntl,sys\nfor p in sys.argv[1:]:\n  try:\n    b=bytearray(8)\n    with open(p,'rb') as f: fcntl.ioctl(f,0x8008451b,b)\n    print(1 if b[0]&2 else 0)\n  except Exception: pass\n";
  return new Promise((res) => {
    let out = '';
    let p;
    try { p = spawn('python3', ['-c', py, ...devs.map((n) => '/dev/input/' + n)], { stdio: ['ignore', 'pipe', 'ignore'] }); } catch { res(null); return; }
    const t = setTimeout(() => { try { p.kill(); } catch { /* */ } res(null); }, 3000);
    p.stdout.on('data', (d) => { out += d; });
    p.on('error', () => { clearTimeout(t); res(null); });
    p.on('close', () => { clearTimeout(t); const v = out.split('\n').filter(Boolean); res(v.length ? v.includes('1') : null); });
  });
}

// ---------------- İndirilenler (Tarayıcı > İndirilenler) ----------------
// Son 100 indirme ~/.config/hama/downloads.json'da tutulur; süren indirmeler duraklatılıp sürdürülebilir.
const downloads = new Map();
let dlSeq = 0;
const DLF = path.join(require('os').homedir(), '.config', 'hama', 'downloads.json');
const dlPub = (d) => ({ id: d.id, name: d.name, file: d.file, url: d.url, total: d.total, got: d.got, state: d.state, paused: !!d.paused, speed: d.speed || 0, t: d.t, canResume: !!(d.item && d.item.canResume && d.item.canResume()) });
const dlTimers = new Map();
function dlPush(d, now) {
  const send = () => { dlTimers.delete(d.id); if (win) win.webContents.send('hama:dl', dlPub(d)); };
  if (now) { clearTimeout(dlTimers.get(d.id)); send(); return; }
  if (!dlTimers.has(d.id)) dlTimers.set(d.id, setTimeout(send, 400));
}
function dlSave() {
  const done = [...downloads.values()].filter((d) => !d.item).sort((a, b) => b.t - a.t).slice(0, 100).map(dlPub);
  try { fs.mkdirSync(path.dirname(DLF), { recursive: true }); fs.writeFileSync(DLF, JSON.stringify(done)); } catch { /* yoksay */ }
}
try {
  for (const x of JSON.parse(fs.readFileSync(DLF, 'utf8')).reverse()) {
    if (!x || typeof x.name !== 'string' || typeof x.file !== 'string') continue;
    const st = ['completed', 'cancelled', 'interrupted'].includes(x.state) ? x.state : 'interrupted';
    const d = { id: ++dlSeq, item: null, name: x.name, file: x.file, url: String(x.url || ''), total: +x.total || 0, got: +x.got || 0, state: st, paused: false, speed: 0, t: +x.t || 0 };
    downloads.set(d.id, d);
  }
} catch { /* liste yok */ }
handle('hama:dlList', () => [...downloads.values()].sort((a, b) => b.t - a.t).map((d) => ({ ...dlPub(d), exists: d.state === 'completed' ? fs.existsSync(d.file) : false })));
handle('hama:dlAct', (id, act) => {
  if (act === 'clear') { for (const [k, d] of downloads) if (!d.item) downloads.delete(k); dlSave(); return true; }
  const d = downloads.get(id); if (!d) return false;
  const it = d.item;
  if (act === 'pause' && it) { it.pause(); d.paused = true; dlPush(d, true); return true; }
  if (act === 'resume' && it && it.canResume()) { it.resume(); d.paused = false; dlPush(d, true); return true; }
  if (act === 'cancel' && it) { it.cancel(); return true; }
  if (act === 'remove') { if (it) it.cancel(); downloads.delete(id); dlSave(); return true; }
  if (act === 'retry' && d.url && /^https?:/i.test(d.url) && win) { downloads.delete(id); dlSave(); session.fromPartition('persist:web').downloadURL(d.url); return true; }
  return false;
});

app.whenReady().then(() => {
  // Ekran kaydı: sadece kabuk kendi penceresini kaydedebilir (web siteleri ayrı oturumda, bu izni alamaz)
  // Kabuk kodu sadece kendi dosyalarından çalışır: ekrana yazılan bir metinden (ör. Wi-Fi adı) bir şey
  // sızsa bile internetten betik, çerçeve ya da eklenti yükleyemesin. Siteler (webview) bundan etkilenmez.
  session.defaultSession.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*'] }, (d, cb) => {
    const fromShell = win && !win.isDestroyed() && d.webContentsId === win.webContents.id;
    cb({ cancel: !!fromShell && ['script', 'subFrame', 'object', 'webSocket'].includes(d.resourceType) });
  });
  session.defaultSession.setDisplayMediaRequestHandler((req, cb) => {
    if (win && req.frame === win.webContents.mainFrame) cb({ video: win.webContents.mainFrame }); else cb({});
  });
  watchInput();
  holdPowerKey();
  // Uyku: kapak kapanınca sistem uyursa uyanırken ekran kilitli olsun
  const { powerMonitor } = require('electron');
  // Kabuk kilidi tam çizip oynayan videoyu durdurana kadar uyku en fazla 2 sn bekletilir. Yoksa kilit yarı saydamken ekran
  // donuyor, uyanınca saat ile açık uygulama iç içe görünüyordu.
  holdSleep();
  powerMonitor.on('suspend', () => { guardN++; if (win && !win.isDestroyed()) win.webContents.send('hama:uyku'); clearTimeout(sleepT); sleepT = setTimeout(sleepGo, 2000); });
  ipcMain.on('hama:uykuHazir', (e) => { if (win && e.sender === win.webContents) { clearTimeout(sleepT); sleepGo(); } });
  powerMonitor.on('resume', () => { clearTimeout(sleepT); setTimeout(holdSleep, 500); if (performance.now() - wokeAt < 1500) return; wokeAt = performance.now(); if (win && !win.isDestroyed()) win.webContents.send('hama:uyandi'); wakeLog(); wakeGuard(++guardN).catch(() => {}); });
  powerMonitor.on('lock-screen', () => win && win.webContents.send('hama:hwkey', 'lid'));
  setInterval(watchInput, 10000); setInterval(kilitBak, KILIT_MS);
  // Aygıt takılıp çıkınca (uykudan uyanınca, Bluetooth kumanda bağlanınca) hemen dinlenir. Ekran sunucusu o sırada oku
  // kendisi yeniden çizer; kabuk gizliyse bir daha gizler
  let aygT = []; const aygit = () => { aygT.forEach(clearTimeout); aygT = [300, 1200, 3500].map((ms) => setTimeout(() => { watchInput(); if (win && !win.isDestroyed()) win.webContents.send('hama:aygit'); }, ms)); };
  try { fs.watch('/dev/input', aygit).on('error', () => {}); } catch { /* klasör yok */ }
  powerMonitor.on('resume', aygit);
  // Web uygulamalarına izin verilenler: AceTalk aramaları için kamera/mikrofon, bildirimler, tam ekran.
  const allowed = new Set(['media', 'notifications', 'fullscreen', 'clipboard-sanitized-write', 'pointerLock']);
  const web = session.fromPartition('persist:web');
  // Tarayıcı kimliği: Chrome gibi (yukarıdaki CHROME_UA). İstemci ipuçlarına (sec-ch-ua) dokunulmaz: sayfanın
  // navigator.userAgentData ile gördüğüyle aynı kalmalı, ikisi tutmazsa Google ve Cloudflare tarayıcıyı şüpheli sayıyor.
  // Giriş sayfaları (isAuthUrl) Electron'un gerçek kimliğiyle gider.
  for (const s of [web, session.defaultSession]) {
    s.setUserAgent(CHROME_UA);
    s.webRequest.onBeforeSendHeaders((d, cb) => {
      const h = d.requestHeaders;
      if (tvHead && s === session.defaultSession && tvReq(d)) { tvHeaders(h); cb({ requestHeaders: h }); return; }
      const ua = d.resourceType === 'mainFrame' ? (isAuthUrl(d.url) ? REAL_UA : CHROME_UA) : ((d.webContents && d.webContents.getUserAgent()) || CHROME_UA);
      if (h['User-Agent']) h['User-Agent'] = ua === REAL_UA ? REAL_UA : CHROME_UA;
      cb({ requestHeaders: h });
    });
  }
  // Tarayıcı sekmelerinde kamera, mikrofon ve bildirim izni sorulur; web uygulamaları (AceTalk, Discord...) eskisi gibi izinli
  web.webRequest.onBeforeRequest((d, cb) => {
    const id = d.webContentsId;
    if (!id || !browserTabs.has(id)) { cb({}); return; }
    if (d.resourceType === 'mainFrame') { adPage.set(id, d.url); adCount.set(id, 0); adPush(id); cb({}); return; }
    let page = adPage.get(id);
    if (!page) { const wc = webContents.fromId(id); page = wc ? wc.getURL() : ''; }
    if (adblock.blocks(d.url, d.resourceType, page)) { adCount.set(id, (adCount.get(id) || 0) + 1); adPush(id); cb({ cancel: true }); return; }
    cb({});
  });
  // Ana ekrandaki TV yayını: kanal sunucularının çoğu CORS başlığı göndermez, yalnızca kabuğun kendi istekleri için eklenir
  session.defaultSession.webRequest.onHeadersReceived((d, cb) => {
    if (d.resourceType !== 'xhr' || !win || win.isDestroyed() || d.webContentsId !== win.webContents.id) { cb({}); return; }
    const h = {}; for (const k in d.responseHeaders) if (!/^access-control-allow-(origin|credentials)$/i.test(k)) h[k] = d.responseHeaders[k];
    h['Access-Control-Allow-Origin'] = ['*']; cb({ responseHeaders: h });
  });
  // YouTube ve Twitch'in televizyon arayüzleri ayrı oturumda açılır; izin kuralları diğer web uygulamalarıyla aynı
  const izinli = [web, ...TVPARTS.map((p) => session.fromPartition(p))];
  for (const s of izinli) s.setPermissionRequestHandler((wc, perm, cb, details) => {
    if (!wc || !browserTabs.has(wc.id)) { cb(allowed.has(perm)); return; }
    if (['fullscreen', 'clipboard-sanitized-write', 'pointerLock'].includes(perm)) { cb(true); return; }
    let kinds = null;
    if (perm === 'media') { const t = (details && details.mediaTypes) || []; kinds = [...(t.includes('video') ? ['camera'] : []), ...(t.includes('audio') ? ['microphone'] : [])]; }
    else if (perm === 'notifications') kinds = ['notifications'];
    if (!kinds || !kinds.length) { cb(false); return; }
    permAsk(wc, originOf((details && details.requestingUrl) || wc.getURL()), kinds).then(cb);
  });
  for (const s of izinli) s.setPermissionCheckHandler((wc, perm, origin, details) => {
    if (!wc || !browserTabs.has(wc.id)) return allowed.has(perm);
    if (['fullscreen', 'clipboard-sanitized-write', 'pointerLock'].includes(perm)) return true;
    const o = originOf(origin || (details && details.requestingUrl) || wc.getURL());
    if (perm === 'media') { const k = details && details.mediaType === 'audio' ? 'microphone' : details && details.mediaType === 'video' ? 'camera' : null; return !!k && permGet(o, k) === 'allow'; }
    if (perm === 'notifications') return permGet(o, 'notifications') === 'allow';
    if (perm === 'usb') return true; // hangi telefon olduğu select-usb-device'ta sorulur
    return false;
  });
  web.on('select-usb-device', (e, details, cb) => {
    e.preventDefault();
    const fr = details.frame, wc = fr && webContents.fromFrame(fr);
    const end = (id) => { try { if (id) cb(id); else cb(); } catch { /* sayfa kapandı */ } };
    if (!wc || !browserTabs.has(wc.id)) { end(); return; }
    usbPick(web, wc, originOf(fr.origin || wc.getURL()), details.deviceList).then(end, () => end());
  });
  // İndirmeler İndirilenler klasörüne; aynı adlı dosya varsa numara eklenir.
  // Kayıt yeri olayın içinde hemen (beklemeden) verilmeli; yoksa Electron kendi (GTK) kaydet penceresini açıyor.
  let dlDir = path.join(require('os').homedir(), 'İndirilenler');
  const dlRefresh = () => sys.userDirs().then((d) => { if (d && d.download) dlDir = d.download; }).catch(() => {});
  dlRefresh();
  const onDownload = (_e, item) => {
    try { fs.mkdirSync(dlDir, { recursive: true }); } catch { /* */ }
    const dir = dlDir;
    const base = path.basename(item.getFilename() || 'indirilen').replace(/[\/\0]/g, '_') || 'indirilen';
    let name = base, i = 1;
    const ext = path.extname(base), stem = base.slice(0, base.length - ext.length);
    while (fs.existsSync(path.join(dir, name))) name = `${stem} (${i++})${ext}`;
    item.setSavePath(path.join(dir, name));
    const d = { id: ++dlSeq, item, name, file: path.join(dir, name), url: String(item.getURL() || '').slice(0, 2000), total: item.getTotalBytes(), got: 0, state: 'progressing', paused: false, speed: 0, t: Date.now() };
    let lastAt = Date.now(), lastGot = 0;
    downloads.set(d.id, d); dlPush(d, true);
    item.on('updated', (_ev, state) => {
      const now = Date.now(), got = item.getReceivedBytes();
      if (now - lastAt >= 900) { d.speed = Math.round(((got - lastGot) * 1000) / (now - lastAt)); lastAt = now; lastGot = got; }
      d.got = got; d.total = item.getTotalBytes(); d.paused = item.isPaused();
      const st = state === 'interrupted' ? 'interrupted' : 'progressing';
      dlPush(d, st !== d.state); d.state = st;
    });
    item.once('done', (_ev, state) => {
      d.state = state; d.got = item.getReceivedBytes(); d.total = item.getTotalBytes() || d.got; d.speed = 0; d.item = null;
      dlPush(d, true); dlSave();
      if (state === 'completed') sec.downloaded(path.join(dir, name));
      if (win) win.webContents.send('hama:download', { name, state, dir, file: path.join(dir, name) });
    });
    dlRefresh();
  };
  // Bütün oturumlar: siteler, web uygulamaları, PDF görüntüleyici, kabuk
  for (const s of [web, session.defaultSession, session.fromPartition('pdfview')]) s.on('will-download', onDownload);
  app.on('session-created', (s) => { if (![web, session.defaultSession].includes(s)) s.on('will-download', onDownload); });
  createWindow();
  sec.init(sys, (ev) => { if (win && !win.isDestroyed()) win.webContents.send('hama:sec', ev); }).catch(() => {});
  // Ses çıkışı: kulaklık / Bluetooth bağlanınca ona geç, "çıkış yok"a düşerse düzelt
  audio.start((info) => { if (win) win.webContents.send('hama:audio', info); }, (m) => { if (win) win.webContents.send('hama:mic', m); });
  // Kulaklık, fare, klavye, oyun kolu... bağlanınca kabuk resimli bir kart gösterir
  devices.start((d) => { if (win && !win.isDestroyed()) win.webContents.send('hama:device', d); });
});
app.on('window-all-closed', () => app.quit());
