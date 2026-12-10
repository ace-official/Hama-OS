/* Hama Rivo: Flathub'daki programları ve oyunları kurar, açar, günceller (runtime/rivo.js).
   Programlar Flatpak kutusunda çalışır; pencerelerini ekran sunucusu yönetir, kabuk rafta gösterir.
   Kurulu programlar başlatıcıda görünmez, buradaki Kütüphane'den açılır. Terminal yok. */
(function () {
  'use strict';
  const STYLE = `
.rv{display:flex;flex-direction:column;height:100%;background:var(--w-bg);color:var(--w-fg);font-size:14px}
.rv-top{display:flex;align-items:center;gap:12px;padding:10px 18px;border-bottom:1px solid var(--w-line);background:var(--w-bar);flex:none;flex-wrap:wrap}
.rv-tabs{display:inline-flex;background:var(--w-field);border-radius:10px;padding:3px;gap:2px}
.rv-tabs button{padding:6px 13px;border-radius:8px;font-size:13.5px;color:var(--w-fg);display:flex;align-items:center;gap:6px}
.rv-tabs button.on{background:var(--w-card);box-shadow:0 1px 3px rgba(0,0,0,.14);font-weight:500}
.rv-tabs i{font-style:normal;font-size:11px;min-width:18px;padding:1px 5px;border-radius:9px;background:var(--btn);color:var(--btn-fg)}
.rv-tabs i:empty{display:none}
.rv-top .sp{flex:1}
.rv-q{width:min(320px,100%);flex:0 1 320px}
.rv-body{flex:1;overflow:auto;padding:16px 20px 24px;position:relative}
.rv-chips{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:14px}
.rv-chips button{padding:6px 12px;border-radius:16px;border:1px solid var(--w-line);font-size:13px;color:var(--w-fg);background:var(--w-card)}
.rv-chips button.on{background:var(--btn);color:var(--btn-fg);border-color:transparent}
.rv h3{margin:18px 0 10px;font-size:15px;font-weight:600}.rv h3:first-child{margin-top:0}
.rv-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:10px}
.rv-card{display:flex;gap:12px;align-items:center;text-align:left;padding:12px;border-radius:12px;background:var(--w-card);border:1px solid var(--w-line);color:var(--w-fg);min-width:0;position:relative}
.rv-card{transition:border-color .18s,box-shadow .18s,transform .18s cubic-bezier(.2,.8,.3,1)}
.rv-card:hover{border-color:color-mix(in srgb,var(--btn) 45%,var(--w-line));box-shadow:0 4px 14px rgba(0,0,0,.08);transform:translateY(-1px)}
.rv-card:active{transform:scale(.985)}
.rv-tabs button,.rv-chips button{transition:background-color .18s,color .18s,box-shadow .18s}
/* Sayfa geçişi: sekme değişince içerik aşağıdan, ayrıntı sayfası sağdan gelir */
.rv-body.rv-in{animation:rvIn .26s cubic-bezier(.2,.8,.3,1)}.rv-body.rv-inr{animation:rvInR .28s cubic-bezier(.2,.8,.3,1)}
@keyframes rvIn{from{opacity:0;transform:translateY(10px)}}@keyframes rvInR{from{opacity:0;transform:translateX(22px)}}
.rv img.rv-ic{animation:rvFade .3s ease-out}@keyframes rvFade{from{opacity:0}}
body.noanim .rv *,body.noanim .rv-body{animation:none!important;transition:none!important}
.rv-card>div{min-width:0;flex:1}.rv-card b{display:block;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.rv-card small{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;opacity:.72;font-size:12.5px;line-height:1.35;margin-top:2px}
.rv-tag{position:absolute;top:8px;right:10px;font-size:11px;opacity:.7}
.rv-ic{width:48px;height:48px;flex:none;border-radius:11px;object-fit:contain}
.rv-ic.big{width:84px;height:84px;border-radius:18px}
.rv-lt{display:grid;place-items:center;color:#fff;font-weight:600;font-size:20px}.rv-ic.big.rv-lt{font-size:34px}
.rv-more{display:flex;justify-content:center;margin-top:14px}
.rv-empty{padding:40px 10px;text-align:center;opacity:.75;line-height:1.5}
.rv-det .rv-back{display:inline-flex;align-items:center;gap:6px;padding:6px 10px 6px 6px;border-radius:8px;color:var(--w-fg);margin-bottom:10px}
.rv-det .rv-back:hover{background:var(--w-field)}.rv-back svg{width:18px;height:18px}
.rv-dh{display:flex;gap:18px;align-items:center;flex-wrap:wrap}
.rv-dh>div{flex:1;min-width:220px}.rv-dh h2{margin:0;font-size:22px}
.rv-dh small{opacity:.72;display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:3px}.rv-dh p{margin:6px 0 0;opacity:.85}
.rv-ok{color:var(--btn);font-weight:500}
.rv-act{display:flex;gap:8px;align-items:center}
.rv-prog{display:flex;gap:10px;align-items:center;margin-top:14px;max-width:520px}
.rv-prog .tr{flex:1;height:6px;border-radius:3px;background:var(--w-field);overflow:hidden}
.rv-prog .tr i{display:block;height:100%;width:0;background:var(--btn);border-radius:3px;transition:width .3s}
.rv-prog span{font-size:12.5px;opacity:.8;min-width:90px;font-variant-numeric:tabular-nums}
.rv-shots{display:flex;gap:10px;overflow-x:auto;margin:18px 0 6px;padding-bottom:6px;scroll-snap-type:x mandatory}
.rv-shots img{height:260px;border-radius:10px;border:1px solid var(--w-line);flex:none;scroll-snap-align:start;background:var(--w-field);max-width:none}
.rv-desc{line-height:1.55;max-width:760px;white-space:pre-line;margin-top:12px}
.rv-meta{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px;margin-top:18px;max-width:760px}
.rv-meta div{background:var(--w-card);border:1px solid var(--w-line);border-radius:10px;padding:9px 12px;font-size:12.5px;overflow-wrap:anywhere}
.rv-meta b{display:block;font-size:11.5px;opacity:.65;font-weight:500;margin-bottom:2px}
.rv-scl{display:flex;align-items:center;gap:10px;margin-top:18px;flex-wrap:wrap;background:var(--w-card);border:1px solid var(--w-line);border-radius:12px;padding:12px 14px;max-width:760px}
.rv-scl>span{flex:1;min-width:200px}.rv-scl small{display:block;opacity:.68;font-size:12px;margin-top:2px}
.rv-row{display:flex;gap:12px;align-items:center;padding:10px 12px;border-radius:12px;background:var(--w-card);border:1px solid var(--w-line);margin-bottom:8px;flex-wrap:wrap}
.rv-row>div{flex:1;min-width:160px}.rv-row b{display:block}.rv-row small{opacity:.7;font-size:12.5px}
.rv-row .rv-prog{margin:0;flex:1 1 220px}
.rv-seg{display:inline-flex;flex-wrap:wrap;background:var(--w-field);border-radius:9px;padding:3px;gap:2px}
.rv-seg button{padding:6px 10px;border-radius:7px;font-size:13px;color:var(--w-fg);font-variant-numeric:tabular-nums}
.rv-seg button.on{background:var(--w-card);box-shadow:0 1px 3px rgba(0,0,0,.14);font-weight:500}
.rv-card2{background:var(--w-card);border:1px solid var(--w-line);border-radius:12px;padding:16px 18px;max-width:760px;margin-bottom:12px}
.rv-card2 h4{margin:0 0 4px;font-size:14.5px}.rv-card2 p{margin:0 0 12px;opacity:.78;line-height:1.45;font-size:13px}
.rv-setup{max-width:520px;margin:6vh auto 0;text-align:center;display:flex;flex-direction:column;align-items:center;gap:10px}
.rv-setup h2{margin:8px 0 0;font-size:22px}.rv-setup p{margin:0;opacity:.8;line-height:1.5}
.rv-setup .rv-prog{width:100%;justify-content:center}
.rv-msg{min-height:20px;font-size:13px;opacity:.85}.rv-msg.err{color:#D9534F;opacity:1}
.rv-spin{width:26px;height:26px;border-radius:50%;border:3px solid var(--w-field);border-top-color:var(--btn);animation:rvSpin .8s linear infinite}
@keyframes rvSpin{to{transform:rotate(360deg)}}
body.noanim .rv-spin{animation-duration:2s}
body.tablet .rv-tabs button{padding:9px 15px}
`;
  const SCALES = [75, 90, 100, 110, 125, 150, 175, 200];
  const CATS = [['', 'Keşfet'], ['Game', 'Oyunlar'], ['AudioVideo', 'Ses ve video'], ['Graphics', 'Grafik'], ['Development', 'Geliştirme'], ['Office', 'Ofis'], ['Network', 'İnternet'], ['Education', 'Eğitim'], ['Science', 'Bilim'], ['Utility', 'Araçlar']];
  // Öne çıkanlar: önce oyun araçları
  const FEAT = ['com.valvesoftware.Steam', 'net.lutris.Lutris', 'com.heroicgameslauncher.hgl', 'net.davidotek.pupgui2', 'com.usebottles.bottles', 'org.prismlauncher.PrismLauncher',
    'org.libretro.RetroArch', 'com.obsproject.Studio', 'org.gimp.GIMP', 'org.blender.Blender', 'org.kde.krita', 'org.inkscape.Inkscape', 'org.kde.kdenlive', 'org.audacityteam.Audacity', 'org.videolan.VLC'];
  const PAGE = 60;
  const TINTS = ['#2563C9', '#0E7C6B', '#C2417A', '#7A4FD0', '#E8572A', '#3B4250', '#1F7A4D', '#B7791F'];

  // Olaylar tek yerden dağıtılır (uygulama penceresi kapanıp açılınca dinleyici birikmesin)
  let bus = null;
  const onEv = (H, fn) => { if (!H || !H.onRivo) return () => {}; if (!bus) { bus = new Set(); H.onRivo((e) => bus.forEach((f) => { try { f(e); } catch { /* */ } })); } bus.add(fn); return () => bus.delete(fn); };
  const jobs = {}; // id -> {kind,pct}
  let catCache = null;

  window.HamaApps = window.HamaApps || {};
  window.HamaApps.rivo = function (host, UI) {
    const H = UI.H, t = UI.t, esc = UI.esc;
    if (!document.getElementById('rv-css')) { const s = document.createElement('style'); s.id = 'rv-css'; s.textContent = STYLE; document.head.appendChild(s); }
    const S = { tab: 'disc', cat: '', q: '', n: PAGE, detail: null, apps: [], iconDir: '', inst: [], upd: [], settings: { scale: 100, apps: {} }, ready: false };
    host.innerHTML = `<div class="rv"><div class="rv-top" hidden><nav class="rv-tabs" role="tablist">
      <button data-tab="disc" class="on">${esc(t('Keşfet'))}</button><button data-tab="lib">${esc(t('Kütüphane'))}</button><button data-tab="upd">${esc(t('Güncellemeler'))}<i id="rvUn"></i></button><button data-tab="set">${esc(t('Ayarlar'))}</button></nav>
      <span class="sp"></span><input class="tin rv-q" type="search" placeholder="${esc(t('Flathub\'da ara'))}" aria-label="${esc(t('Ara'))}"></div><div class="rv-body"></div></div>`;
    const top = host.querySelector('.rv-top'), body = host.querySelector('.rv-body'), q = host.querySelector('.rv-q');
    const byId = (id) => S.apps.find((a) => a.id === id);
    const isInst = (id) => S.inst.some((a) => a.id === id);
    const name = (id) => (byId(id) || S.inst.find((a) => a.id === id) || { n: id }).n;

    function icon(id, big) {
      const a = byId(id), i = S.inst.find((x) => x.id === id);
      const src = i && i.ic ? i.ic : a && a.ic && S.iconDir ? `${S.iconDir}/128x128/${a.ic}` : '';
      const n = (a || i || { n: id }).n || id;
      if (src) return `<img class="rv-ic${big ? ' big' : ''}" src="${esc('file://' + encodeURI(src))}" alt="" data-n="${esc(n)}" loading="lazy">`;
      return letter(n, big);
    }
    function letter(n, big) {
      let h = 0; for (const c of n) h = (h * 31 + c.charCodeAt(0)) >>> 0;
      return `<span class="rv-ic rv-lt${big ? ' big' : ''}" style="background:${TINTS[h % TINTS.length]}">${esc((n.trim()[0] || '?').toUpperCase())}</span>`;
    }
    // İkon dosyası yoksa harfli kare
    host.addEventListener('error', (e) => { const im = e.target; if (im.tagName === 'IMG' && im.classList.contains('rv-ic')) im.outerHTML = letter(im.dataset.n || '?', im.classList.contains('big')); }, true);

    /* ---------- Hazırlık: Flatpak (sistem paketi) ve Flathub ---------- */
    function setupView(msg, err) {
      top.hidden = true;
      body.innerHTML = `<div class="rv-setup">${UI.I.rivo || ''}<h2>${esc(t('Rivo\'yu hazırlayalım'))}</h2>
        <p>${esc(t('Rivo, programları Flatpak ile kurar. Bunun için bir kerelik sistem paketleri kurulacak; yönetici şifren gerekir. Sonra Flathub kataloğu indirilir.'))}</p>
        <button class="sbtn" id="rvGo">${esc(t('Hazırla'))}</button><div class="rv-msg${err ? ' err' : ''}">${esc(msg || '')}</div></div>`;
      const ic = body.querySelector('.rv-setup svg'); if (ic) { ic.style.width = '84px'; ic.style.height = '84px'; }
      body.querySelector('#rvGo').onclick = setup;
    }
    function busyView(msg) {
      top.hidden = true;
      body.innerHTML = `<div class="rv-setup"><div class="rv-spin"></div><p>${esc(msg)}</p></div>`;
    }
    const ERR = { live: 'Canlı oturumda Rivo kurulamaz. Önce Hama OS\'u bilgisayarına kur.', denied: 'Bunu sadece yönetici hesabı yapabilir.', auth: 'Şifre doğrulanamadı. Tekrar dene.', fail: 'Kurulum başlatılamadı.' };
    async function setup() {
      if (!(await UI.auth('Rivo\'nun sistem paketlerini kurmak için şifreni yaz.', { admin: true }))) return;
      const t0 = Date.now() / 1000 - 2;
      const r = await H.rivo('setup').catch(() => ({ error: 'fail' }));
      if (!r || r.error) { setupView(t(ERR[r && r.error] || ERR.fail), true); return; }
      busyView(t('Sistem paketleri kuruluyor. Bu birkaç dakika sürebilir.'));
      for (;;) {
        await new Promise((ok) => setTimeout(ok, 2000));
        if (!host.isConnected) return;
        const st = await H.rivo('status').catch(() => null);
        if (!st) continue;
        if (st.flatpak && (!st.pkg || st.pkg.state !== 'running')) break;
        if (st.pkg && st.pkg.state === 'error' && st.pkg.time >= t0) { setupView(st.pkg.msg ? t(st.pkg.msg) : t('Kurulum tamamlanamadı.'), true); return; }
        if (st.pkg && st.pkg.state === 'done' && st.pkg.time >= t0 && !st.flatpak) { setupView(t('Kurulum tamamlanamadı.'), true); return; }
      }
      remote();
    }
    async function remote() {
      busyView(t('Flathub kataloğu indiriliyor…'));
      const r = await H.rivo('remote').catch(() => ({ error: 'remote' }));
      if (!host.isConnected) return;
      if (!r || r.error) {
        body.innerHTML = `<div class="rv-setup"><h2>${esc(t('Flathub\'a ulaşılamadı'))}</h2><p>${esc(t('İnternet bağlantını kontrol edip tekrar dene.'))}</p><button class="sbtn" id="rvRe">${esc(t('Tekrar dene'))}</button><div class="rv-msg err">${esc(r && r.msg ? r.msg : '')}</div></div>`;
        body.querySelector('#rvRe').onclick = remote; return;
      }
      catCache = null; start();
    }

    /* ---------- Veriler ---------- */
    async function loadCat() {
      if (!catCache || catCache.lang !== UI.lang) {
        const c = await H.rivo('catalog', UI.lang === 'en' ? 'en' : 'tr').catch(() => null);
        if (!c || c.error) return false;
        // Doğrulanmış yayıncılar önce, sonra ada göre
        c.apps.sort((a, b) => (b.ok - a.ok) || a.n.localeCompare(b.n));
        catCache = { lang: UI.lang, apps: c.apps, iconDir: c.iconDir };
      }
      S.apps = catCache.apps; S.iconDir = catCache.iconDir; return true;
    }
    async function loadInst() { const l = await H.rivo('installed').catch(() => []); S.inst = Array.isArray(l) ? l : []; }
    async function loadUpd() {
      const l = await H.rivo('updates').catch(() => []); S.upd = Array.isArray(l) ? l : [];
      const n = host.querySelector('#rvUn'); if (n) n.textContent = S.upd.length ? String(S.upd.length) : '';
      if (S.tab === 'upd') draw();
    }
    async function loadSet() { const st = await H.rivo('status').catch(() => null); if (st && st.settings) S.settings = st.settings; return st; }

    async function start() {
      busyView(t('Hazırlanıyor…'));
      const st = await loadSet();
      if (!host.isConnected) return;
      if (!st) { setupView(t('Rivo şu an kullanılamıyor.'), true); return; }
      if (!st.flatpak) { setupView(st.pkg && st.pkg.state === 'running' ? t('Sistem paketleri kuruluyor…') : ''); if (st.pkg && st.pkg.state === 'running') setup2(); return; }
      if (!st.remote || !st.catalog) { remote(); return; }
      await Promise.all([loadCat(), loadInst()]);
      if (!host.isConnected) return;
      S.ready = true; top.hidden = false; draw(); loadUpd();
    }
    // Kurulum zaten sürüyorsa (pencere kapatılıp açıldı) beklemeye devam
    async function setup2() {
      busyView(t('Sistem paketleri kuruluyor. Bu birkaç dakika sürebilir.'));
      for (;;) { await new Promise((ok) => setTimeout(ok, 2000)); if (!host.isConnected) return; const st = await H.rivo('status').catch(() => null); if (st && st.flatpak && (!st.pkg || st.pkg.state !== 'running')) break; if (st && st.pkg && st.pkg.state === 'error') { setupView(t(st.pkg.msg || 'Kurulum tamamlanamadı.'), true); return; } }
      remote();
    }

    /* ---------- Çizim ---------- */
    function card(a) {
      return `<button class="rv-card" data-d="${esc(a.id)}">${icon(a.id)}<div><b class="notr">${esc(a.n)}</b><small class="notr">${esc(a.s || '')}</small></div>${isInst(a.id) ? `<span class="rv-tag">${esc(t('Kurulu'))}</span>` : ''}</button>`;
    }
    function filtered() {
      const qq = S.q.trim().toLowerCase();
      let L = S.apps;
      if (S.cat) L = L.filter((a) => a.cat.includes(S.cat));
      if (qq) {
        const sc = (a) => (a.n.toLowerCase() === qq ? 4 : a.n.toLowerCase().startsWith(qq) ? 3 : a.n.toLowerCase().includes(qq) ? 2 : 1);
        L = L.filter((a) => a.n.toLowerCase().includes(qq) || (a.s || '').toLowerCase().includes(qq) || a.id.toLowerCase().includes(qq)).sort((a, b) => sc(b) - sc(a));
      }
      return L;
    }
    function progHtml(id) {
      const j = jobs[id]; if (!j) return '';
      const k = { install: 'Kuruluyor', remove: 'Kaldırılıyor', update: 'Güncelleniyor' }[j.kind] || '';
      return `<div class="rv-prog"><div class="tr"><i style="width:${j.pct || 0}%"></i></div><span>${esc(t(k))} ${j.pct != null ? j.pct + '%' : ''}</span><button class="sbtn ghost" data-cancel="${esc(id)}">${esc(t('Vazgeç'))}</button></div>`;
    }
    function scaleSel(id) {
      const own = S.settings.apps[id] && S.settings.apps[id].scale;
      return `<select class="tin" data-scale="${esc(id)}" aria-label="${esc(t('Arayüz büyüklüğü'))}"><option value="">${esc(t('Genel ayar'))} (%${S.settings.scale})</option>${SCALES.map((v) => `<option value="${v}"${own === v ? ' selected' : ''}>%${v}</option>`).join('')}</select>`;
    }
    function drawDisc() {
      const chips = `<div class="rv-chips">${CATS.map(([k, n]) => `<button data-cat="${k}" class="${S.cat === k ? 'on' : ''}">${esc(t(n))}</button>`).join('')}</div>`;
      if (!S.apps.length) return chips + `<div class="rv-empty">${esc(t('Katalog boş. Ayarlar\'dan kataloğu yenile.'))}</div>`;
      if (!S.cat && !S.q.trim()) {
        const f = FEAT.map(byId).filter(Boolean);
        const games = S.apps.filter((a) => a.cat.includes('Game') && a.ok && !FEAT.includes(a.id)).slice(0, 12);
        const news = S.apps.filter((a) => a.ok && !FEAT.includes(a.id) && !a.cat.includes('Game')).slice(0, 12);
        return chips + (f.length ? `<h3>${esc(t('Öne çıkanlar'))}</h3><div class="rv-grid">${f.map(card).join('')}</div>` : '') +
          (games.length ? `<h3>${esc(t('Oyunlar'))}</h3><div class="rv-grid">${games.map(card).join('')}</div>` : '') +
          (news.length ? `<h3>${esc(t('Doğrulanmış yayıncılardan'))}</h3><div class="rv-grid">${news.map(card).join('')}</div>` : '');
      }
      const L = filtered();
      if (!L.length) return chips + `<div class="rv-empty">${esc(t('Sonuç yok.'))}</div>`;
      return chips + `<div class="rv-grid">${L.slice(0, S.n).map(card).join('')}</div>` + (L.length > S.n ? `<div class="rv-more"><button class="sbtn ghost" data-more>${esc(t('Daha fazla göster'))}</button></div>` : '');
    }
    function drawDetail(id) {
      const a = byId(id) || S.inst.find((x) => x.id === id) || { id, n: id };
      const on = isInst(id), j = jobs[id];
      const acts = j ? '' : on ? `<button class="sbtn" data-run="${esc(id)}">${esc(t('Aç'))}</button><button class="sbtn ghost" data-rm="${esc(id)}">${esc(t('Kaldır'))}</button>` : `<button class="sbtn" data-add="${esc(id)}">${esc(t('Kur'))}</button>`;
      const meta = [['Sürüm', a.ver], ['Lisans', a.lic], ['Web sitesi', a.web], ['Kimlik', a.id]].filter((m) => m[1]);
      return `<div class="rv-det"><button class="rv-back" data-back>${UI.I.back || '‹'} ${esc(t('Geri'))}</button>
        <div class="rv-dh">${icon(id, true)}<div><h2 class="notr">${esc(a.n)}</h2><small>${a.dev ? `<span class="notr">${esc(a.dev)}</span>` : ''}${a.ok ? `<span class="rv-ok">✓ ${esc(t('Doğrulanmış yayıncı'))}</span>` : ''}</small>${a.s ? `<p class="notr">${esc(a.s)}</p>` : ''}</div><div class="rv-act">${acts}</div></div>
        ${progHtml(id)}
        ${a.shots && a.shots.length ? `<div class="rv-shots">${a.shots.map((u) => `<img src="${esc(u)}" alt="" loading="lazy" referrerpolicy="no-referrer">`).join('')}</div>` : ''}
        ${a.d ? `<div class="rv-desc notr">${esc(a.d)}</div>` : ''}
        ${on ? `<div class="rv-scl"><span>${esc(t('Arayüz büyüklüğü'))}<small>${esc(t('Program yeniden açılınca uygulanır.'))}</small></span>${scaleSel(id)}</div>` : ''}
        ${meta.length ? `<div class="rv-meta">${meta.map(([k, v]) => `<div><b>${esc(t(k))}</b><span class="notr">${esc(v)}</span></div>`).join('')}</div>` : ''}</div>`;
    }
    function drawLib() {
      if (!S.inst.length) return `<div class="rv-empty">${esc(t('Henüz program kurmadın. Keşfet\'ten bir şey seç.'))}</div>`;
      return S.inst.slice().sort((a, b) => name(a.id).localeCompare(name(b.id))).map((a) => `<div class="rv-row">${icon(a.id)}<div><b class="notr" data-d="${esc(a.id)}" style="cursor:pointer">${esc(name(a.id))}</b><small class="notr">${esc([a.ver, a.size].filter(Boolean).join(' · '))}</small></div>
        ${jobs[a.id] ? progHtml(a.id) : `${scaleSel(a.id)}<button class="sbtn" data-run="${esc(a.id)}">${esc(t('Aç'))}</button><button class="sbtn ghost" data-rm="${esc(a.id)}">${esc(t('Kaldır'))}</button>`}</div>`).join('');
    }
    function drawUpd() {
      const all = jobs['*'];
      if (!S.upd.length && !all) return `<div class="rv-empty">${esc(t('Her şey güncel.'))}</div><div class="rv-more"><button class="sbtn ghost" data-recheck>${esc(t('Denetle'))}</button></div>`;
      return (all ? progHtml('*') : `<div class="rv-more" style="justify-content:flex-start;margin:0 0 12px"><button class="sbtn" data-upall>${esc(t('Tümünü güncelle'))}</button></div>`) +
        S.upd.map((id) => `<div class="rv-row">${icon(id)}<div><b class="notr">${esc(name(id))}</b><small class="notr">${esc(id)}</small></div>${jobs[id] ? progHtml(id) : all ? '' : `<button class="sbtn ghost" data-up="${esc(id)}">${esc(t('Güncelle'))}</button>`}</div>`).join('');
    }
    function drawSet() {
      return `<div class="rv-card2"><h4>${esc(t('Arayüz büyüklüğü'))}</h4><p>${esc(t('Rivo programlarının yazı ve düğme büyüklüğü. Her program için Kütüphane\'den ayrı değer seçebilirsin. Program yeniden açılınca uygulanır.'))}</p>
        <div class="rv-seg" role="radiogroup">${SCALES.map((v) => `<button data-gscale="${v}" class="${S.settings.scale === v ? 'on' : ''}">%${v}</button>`).join('')}</div></div>
        <div class="rv-card2"><h4>${esc(t('Katalog'))}</h4><p>${esc(t('Flathub kataloğunu yeniden indirir.'))}</p><button class="sbtn ghost" data-recat>${esc(t('Kataloğu yenile'))}</button></div>
        <div class="rv-card2"><h4>${esc(t('Güvenlik'))}</h4><p style="margin:0">${esc(t('Programlar Flathub\'dan gelir ve kendi kutularında çalışır: ekranda yalnızca kendi pencerelerini görür, Hama\'nın ayarlarına ve diğer programlara erişemez.'))}</p></div>`;
    }
    function draw() {
      if (!S.ready) return;
      host.querySelectorAll('.rv-tabs [data-tab]').forEach((b) => b.classList.toggle('on', b.dataset.tab === S.tab));
      q.hidden = S.tab !== 'disc';
      const sc = body.scrollTop, keep = body._keep;
      body.innerHTML = S.detail ? drawDetail(S.detail) : S.tab === 'disc' ? drawDisc() : S.tab === 'lib' ? drawLib() : S.tab === 'upd' ? drawUpd() : drawSet();
      keep ? (body.scrollTop = sc) : (body.scrollTop = 0); body._keep = false;
      if (!keep) { body.classList.remove('rv-in', 'rv-inr'); void body.offsetWidth; body.classList.add(S.detail ? 'rv-inr' : 'rv-in'); }
    }
    const redraw = () => { body._keep = true; draw(); };
    // İlerleme: yalnızca çubuk güncellenir (her yüzdede sayfa yeniden çizilmesin)
    function progOnly(id) {
      const j = jobs[id]; if (!j) return false;
      const b = body.querySelector(`[data-cancel="${CSS.escape(id)}"]`); if (!b) return false;
      const p = b.parentElement; p.querySelector('i').style.width = (j.pct || 0) + '%';
      const k = { install: 'Kuruluyor', remove: 'Kaldırılıyor', update: 'Güncelleniyor' }[j.kind] || '';
      p.querySelector('span').textContent = `${t(k)} ${j.pct != null ? j.pct + '%' : ''}`; return true;
    }

    const off = onEv(H, async (e) => {
      if (!e || !e.id) return;
      if (e.kind === 'run') { if (e.state === 'error') UI.errBox(t('Açılamadı'), name(e.id)); return; }
      if (e.state === 'start') { jobs[e.id] = { kind: e.kind, pct: null }; redraw(); return; }
      if (e.state === 'progress') { if (jobs[e.id]) jobs[e.id].pct = e.pct; if (!progOnly(e.id)) redraw(); return; }
      delete jobs[e.id];
      if (e.state === 'error') UI.errBox({ install: 'Kurulamadı', remove: 'Kaldırılamadı', update: 'Güncellenemedi' }[e.kind] || 'Hata', `${e.id === '*' ? t('Güncellemeler') : name(e.id)}${e.msg ? '\n\n' + e.msg : ''}\n\n${t('Ayrıntılar')}: ~/.cache/hama/rivo.log`);
      if (e.state === 'done') UI.hint(`${e.id === '*' ? t('Programlar') : name(e.id)} ${t({ install: 'kuruldu', remove: 'kaldırıldı', update: 'güncellendi' }[e.kind] || '')}`);
      await loadInst(); if (e.kind === 'update' || e.kind === 'remove') loadUpd(); redraw();
    });
    UI.beforeClose(() => { off(); return true; });

    host.addEventListener('click', async (e) => {
      const b = e.target.closest('button,[data-d]'); if (!b) return;
      const d = b.dataset;
      if (d.tab) { S.tab = d.tab; S.detail = null; draw(); if (d.tab === 'upd') loadUpd(); return; }
      if (d.cat != null && b.closest('.rv-chips')) { S.cat = d.cat; S.n = PAGE; draw(); return; }
      if ('more' in d) { S.n += PAGE; redraw(); return; }
      if ('back' in d) { S.detail = null; draw(); return; }
      if (d.d) { S.detail = d.d; draw(); return; }
      if (d.add) { const r = await H.rivo('install', d.add).catch(() => null); if (!r || r.error) UI.errBox(t('Kurulamadı'), `${name(d.add)}\n\n${t({ busy: 'Bu program için başka bir işlem sürüyor.', flatpak: 'Flatpak kurulu değil. Rivo\'yu kapatıp açınca hazırlık ekranı gelir.' }[r && r.error] || 'Kurulum başlatılamadı.')}`); return; }
      if (d.rm) {
        if (!(await UI.confirm(`${name(d.rm)} ${t('kaldırılsın mı?')}`, t('Programın kayıtlı verileri (oyun ilerlemesi dahil) de silinebilir.'), t('Kaldır')))) return;
        const r = await H.rivo('uninstall', d.rm).catch(() => null); if (!r || r.error) UI.errBox(t('Kaldırılamadı'), name(d.rm)); return;
      }
      if (d.run) { const r = await H.rivo('run', d.run).catch(() => null); if (!r || r.error) UI.errBox(t('Açılamadı'), name(d.run)); else UI.hint(`${name(d.run)} ${t('açılıyor')}`); return; }
      if (d.cancel) { H.rivo('cancel', d.cancel).catch(() => {}); return; }
      if ('upall' in d) { H.rivo('update', '').catch(() => {}); return; }
      if (d.up) { H.rivo('update', d.up).catch(() => {}); return; }
      if ('recheck' in d) { b.disabled = true; await loadUpd(); return; }
      if (d.gscale) { const r = await H.rivo('scale', { id: null, v: +d.gscale }).catch(() => null); if (r && r.settings) S.settings = r.settings; redraw(); return; }
      if ('recat' in d) { catCache = null; S.ready = false; remote(); }
    });
    host.addEventListener('change', async (e) => {
      const s = e.target.closest('[data-scale]'); if (!s) return;
      const r = await H.rivo('scale', { id: s.dataset.scale, v: s.value === '' ? null : +s.value }).catch(() => null);
      if (r && r.settings) S.settings = r.settings;
    });
    let qT = 0;
    q.addEventListener('input', () => { clearTimeout(qT); qT = setTimeout(() => { S.q = q.value; if (S.q.trim()) S.cat = ''; S.n = PAGE; S.detail = null; draw(); }, 160); });
    host.addEventListener('keydown', (e) => { if (e.key === 'Escape' && S.detail) { e.stopPropagation(); S.detail = null; draw(); } });
    if (!H || !H.rivo) { body.innerHTML = `<div class="rv-empty">${esc(t('Rivo, Hama OS kurulu bilgisayarda çalışır.'))}</div>`; return; }
    return start();
  };
})();
