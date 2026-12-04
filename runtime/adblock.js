'use strict';
// Tarayıcı reklam engelleyici: bilinen reklam ve izleme sunucularına giden istekler kesilir,
// reklam kutuları gizlenir. Sadece Tarayıcı sekmelerinde çalışır; web uygulamalarına (AceTalk,
// X, Instagram...) dokunulmaz. Ayar: ~/.config/hama/adblock.json  { on, allow: [site...] }
const fs = require('fs');
const os = require('os');
const path = require('path');

// Reklam ağları ve izleyiciler (alt alan adları da kapsanır)
const HOSTS = new Set(`
doubleclick.net googlesyndication.com googleadservices.com adservice.google.com googletagservices.com
google-analytics.com analytics.google.com ssl.google-analytics.com
amazon-adsystem.com aax.amazon-adsystem.com
adnxs.com adsrvr.org rubiconproject.com pubmatic.com openx.net criteo.com criteo.net casalemedia.com indexww.com
taboola.com outbrain.com revcontent.com mgid.com adform.net smartadserver.com adition.com yieldlab.net teads.tv
sharethrough.com triplelift.com 3lift.com bidswitch.net contextweb.com gumgum.com media.net sovrn.com lijit.com
yieldmo.com adroll.com quantserve.com quantcount.com scorecardresearch.com moatads.com doubleverify.com adsafeprotected.com
serving-sys.com zedo.com popads.net popcash.net propellerads.com adsterra.com exoclick.com juicyads.com
trafficjunky.net hilltopads.net a-ads.com adcash.com onclickads.net clickadu.com
yandexadexchange.net an.yandex.ru adfox.ru adfox.yandex.ru mc.yandex.ru
hotjar.com mouseflow.com clarity.ms static.ads-twitter.com ads.linkedin.com
admatic.com.tr reklamstore.com
33across.com adsymptotic.com advertising.com adtechus.com bluekai.com krxd.net exelator.com rlcdn.com
demdex.net everesttech.net mathtag.com turn.com tapad.com agkn.com crwdcntrl.net
adzerk.net carbonads.com buysellads.com servedby-buysellads.com
`.split(/\s+/).filter(Boolean));

// Yol kalıpları (herhangi bir sitede)
const PATHS = [
  /\/pagead\//i,
  /\/adsbygoogle(\.js)?(\?|$)/i,
  /\/prebid[\w.-]*\.js/i,
  /\/fbevents\.js/i,
  /youtube\.com\/(api\/stats\/ads|pagead\/|ptracking|get_midroll_)/i,
  /youtube\.com\/youtubei\/v1\/player\/ad_break/i,
];

// Reklam kutuları (güvenli, genel seçiciler)
const CSS = `ins.adsbygoogle,.adsbygoogle,[id^="google_ads_iframe"],[id^="div-gpt-ad"],iframe[src*="doubleclick.net"],
iframe[src*="googlesyndication.com"],iframe[src*="amazon-adsystem.com"],[id^="taboola-"],.trc_related_container,
.OUTBRAIN,.ob-widget,amp-ad,amp-embed[type="taboola"],amp-embed[type="outbrain"],
ytd-ad-slot-renderer,ytd-in-feed-ad-layout-renderer,ytd-banner-promo-renderer,ytd-promoted-sparkles-web-renderer,
ytd-statement-banner-renderer,ytd-display-ad-renderer,#player-ads,#masthead-ad,.ytp-ad-overlay-container
{display:none!important}`;

// YouTube: video reklamı başlarsa sessize alınıp sonuna atlanır, "Atla" düğmesi kendiliğinden tıklanır
const YT = `(() => {
  if (window.__hamaYt) return; window.__hamaYt = 1;
  let muted = null;
  setInterval(() => {
    const p = document.querySelector('.html5-video-player'); if (!p) return;
    const v = p.querySelector('video');
    const skip = document.querySelector('.ytp-ad-skip-button,.ytp-ad-skip-button-modern,.ytp-skip-ad-button');
    if (skip) skip.click();
    if (p.classList.contains('ad-showing') && v) {
      if (muted === null) { muted = v.muted; v.muted = true; }
      if (isFinite(v.duration) && v.duration > 0 && v.currentTime < v.duration - 0.2) v.currentTime = v.duration;
    } else if (muted !== null && v) { v.muted = muted; muted = null; }
  }, 400);
})();`;

const FILE = path.join(os.homedir(), '.config', 'hama', 'adblock.json');
let conf = { on: true, allow: [] };
try { const c = JSON.parse(fs.readFileSync(FILE, 'utf8')); conf = { on: c.on !== false, allow: Array.isArray(c.allow) ? c.allow.filter((x) => typeof x === 'string').slice(0, 500) : [] }; } catch { /* varsayılan: açık */ }
const persist = () => { try { fs.mkdirSync(path.dirname(FILE), { recursive: true }); fs.writeFileSync(FILE, JSON.stringify(conf)); } catch { /* yoksay */ } };

const hostOf = (u) => { try { return new URL(u).hostname.toLowerCase(); } catch { return ''; } };
const site = (h) => h.replace(/^www\./, '');
function listed(h) {
  for (let x = h; x; ) {
    if (HOSTS.has(x)) return true;
    const i = x.indexOf('.'); if (i < 0) break; x = x.slice(i + 1);
  }
  return false;
}
const allowed = (pageUrl) => { const h = site(hostOf(pageUrl)); return !!h && conf.allow.includes(h); };

// İstek engellensin mi? (ana sayfa isteği hiçbir zaman engellenmez)
function blocks(url, type, pageUrl) {
  if (!conf.on || type === 'mainFrame' || !/^(https?|wss?):/i.test(url)) return false;
  if (pageUrl && allowed(pageUrl)) return false;
  const h = hostOf(url);
  if (!h) return false;
  // Sitenin kendi alan adındaki istekler (ör. google.com'da google'ın kendi dosyaları) listeden muaf değildir,
  // ama reklam sunucusunun kendisi ziyaret ediliyorsa (doubleclick.net açıldıysa) dokunulmaz
  const ph = hostOf(pageUrl || '');
  if (ph && listed(ph)) return false;
  return listed(h) || PATHS.some((r) => r.test(url));
}

// Sayfaya eklenecekler (gizleme kuralları, YouTube yardımcısı)
function pageExtras(pageUrl) {
  if (!conf.on || allowed(pageUrl)) return null;
  const h = hostOf(pageUrl);
  return { css: CSS, js: /(^|\.)youtube\.com$/.test(h) ? YT : '' };
}

const get = (pageUrl) => ({ on: conf.on, site: site(hostOf(pageUrl || '')), allowed: allowed(pageUrl || '') });
function set(req) {
  if (req && typeof req.on === 'boolean') conf.on = req.on;
  if (req && typeof req.site === 'string' && typeof req.allow === 'boolean') {
    const s = site(req.site.toLowerCase()).slice(0, 253);
    if (/^[a-z0-9.-]+$/.test(s)) {
      conf.allow = conf.allow.filter((x) => x !== s);
      if (req.allow) conf.allow.push(s);
    }
  }
  persist();
  return { on: conf.on, allow: conf.allow.slice() };
}

module.exports = { blocks, pageExtras, get, set, _listed: listed };
