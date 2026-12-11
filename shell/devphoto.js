/* Aygıt bağlandı kartının fotoğrafı (internet varsa): Wikipedia'daki ürün sayfasının resmi.
   Sorguya yalnızca modelin adı gider; "Ahmet'in AirPods'u" gibi adlardan kişi adı atılır.
   Sonuç (bulunamadı da) 30 gün saklanır, resim kayıtta durur. Fotoğraf yoksa kartta resim olmaz. */
(function () {
  'use strict';
  const BRANDS = /^(logitech|sony|samsung|apple|jbl|xiaomi|redmi|microsoft|razer|hp|dell|lenovo|kingston|hyperx|bose|anker|soundcore|huawei|honor|google|beats|sennheiser|steelseries|corsair|asus|acer|msi|philips|marshall|nothing|oneplus|realme|oppo|vivo|baseus|edifier|jabra|plantronics|poly|skullcandy|audio-technica|akg|harman|kardon|ugreen|trust|genius|a4tech|rapoo|keychron|8bitdo|nintendo|sennheiser|tws|ltd|inc|co|usb|bt|le)$/;
  const GENERIC = /^(wireless|bluetooth|headphones?|headset|earbuds?|buds?|controller|gamepad|mouse|keyboard|receiver|optical|usb|gaming|pro|max|mini|plus|lite|true|stereo|speaker|audio|portable|the|and|for|with|kulaklık|fare|klavye|hoparlör|series|edition|new|black|white|blue|red|pink|green|silver|gray|grey)$/;
  function query(name) {
    let n = String(name || '').normalize('NFC');
    n = n.replace(/^\S+['’](s|ın|in|un|ün|nın|nin|nun|nün)\s+/i, '');      // "Ahmet's ...", "Ayşe'nin ..."
    n = n.replace(/['’][a-zçğıöşü]+\b/gi, '');                              // "AirPods'u"
    n = n.replace(/^(le|ble|bt)[-_ ]/i, '').replace(/\([^)]*\)|\[[^\]]*\]/g, ' ');
    n = n.replace(/\b[0-9a-f]{2}([:-][0-9a-f]{2}){2,}\b/gi, ' ').replace(/[^\p{L}\p{N}\- +]/gu, ' ').replace(/\s+/g, ' ').trim();
    return n.slice(0, 60);
  }
  const tokens = (s) => s.toLowerCase().split(/[\s\-+]+/).filter((x) => x.length >= 3);
  const KEY = 'hama:devimg';
  const cacheGet = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch { return {}; } };
  function cachePut(k, v) {
    const c = cacheGet(); c[k] = { v, t: Date.now() };
    const ks = Object.keys(c).sort((a, b) => c[b].t - c[a].t); ks.slice(24).forEach((x) => delete c[x]);
    try { localStorage.setItem(KEY, JSON.stringify(c)); } catch { /* dolu */ }
  }
  async function photo(name, online) {
    const q = query(name), key = q.toLowerCase();
    const want = tokens(q).filter((x) => !BRANDS.test(x) && !GENERIC.test(x));
    if (!q || !want.length) return null;
    const c = cacheGet()[key];
    if (c && Date.now() - c.t < 30 * 864e5) return c.v || null;
    if (!online) return null;
    const W = window.hama && window.hama.wiki;
    if (!W) return null;
    try {
      // İstek sistem tarafından gider (main.js: hama:wiki). 429 vb. hata: kaydetme, sonra yeniden denenir
      const j = await W('search', q);
      if (!j || !j.pages) return null;
      const pages = j.pages.slice().sort((a, b) => a.index - b.index);
      // Sayfa başlığı modelin ayırt edici bir kelimesini içermeli (yalnızca marka eşleşmesi = logo, kabul edilmez); SVG (logo/çizim) değil.
      // Birden çok sayfa uyarsa modele en çok benzeyen seçilir ("Galaxy Buds 2" > "Galaxy Buds serisi").
      const score = (title) => {
        const tt = tokens(title), flat = title.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
        return want.reduce((n, w) => n + (flat.includes(w.replace(/[^\p{L}\p{N}]/gu, '')) ? 2 : tt.some((x) => w.length >= 5 && (x.startsWith(w) || w.startsWith(x))) ? 1 : 0), 0);
      };
      let hit = null, best = 0;
      for (const p of pages) {
        if (!p.thumbnail || /\.svg\//i.test(p.thumbnail.source)) continue;
        const sc = score(p.title);
        if (sc > best) { best = sc; hit = p; }
      }
      let v = null;
      if (hit) {
        const r = await W('img', hit.thumbnail.source);
        if (!r || r.status) return null;                                    // resim alınamadı: "yok" diye kaydetme
        v = { img: r.img, title: hit.title };
      }
      cachePut(key, v);
      return v;
    } catch { return null; }
  }

  window.HamaDevPhoto = { photo, query };
})();
