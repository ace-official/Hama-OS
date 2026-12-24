/* Hama OS'un ana ekranı: televizyon için; kumanda, oyun kolu, klavye, fare ve dokunmatikle kullanılır. Uygulamalar kabuğun
   pencereleridir ve tam ekran açılır. Kabukla bağlantısı yalnızca "S" nesnesidir (index.html, tvEnter).
   Ölçü birimi --u: ekranın genişliğinin 1/128'i ya da yüksekliğinin 1/80'i, hangisi küçükse. */
(function () {
  'use strict';
  const CSS = `
#tv{--u:min(calc(100vw/128),calc(100vh/80));--m:5.6;--e:cubic-bezier(.2,.85,.2,1);position:absolute;inset:0;z-index:8;display:none;overflow:hidden;color:#fff;font-size:calc(1.7*var(--u));line-height:1.35;user-select:none;touch-action:none}
@media (orientation:portrait){#tv,#tvs,#tvc,#tvp{--u:min(calc(100vw/50),calc(100vh/92))!important}#tv{--m:3}}
body.tvos #tv{display:block}
#tv button,#tvs button{font:inherit;color:inherit;background:none;border:0;padding:0;text-align:left;cursor:pointer}
#tv svg,#tvs svg,#tvc svg{display:block;width:100%;height:100%}
#tv *,#tvs *{border-radius:calc(.35*var(--u))}#tv .htv-top *,#tv .htv-bg *,#tvs .pan,#tvs .dim{border-radius:0}#tv .htv-bar{border-radius:calc(.2*var(--u))}
.htv-bg{position:absolute;inset:0;z-index:0;isolation:isolate;overflow:hidden;background:#15181B}.htv-rows,.htv-old{position:absolute;inset:0;z-index:1}.htv-old{pointer-events:none;will-change:transform,opacity}#tv .htv-info{z-index:2;pointer-events:none}
/* Arkada, seçili uygulamanın kendi ikonu: renksiz, ekranın sağından taşar */
.htv-q{position:absolute;right:calc(-16*var(--u));top:50%;width:calc(86*var(--u));height:calc(86*var(--u));margin-top:calc(-46*var(--u));opacity:0;filter:grayscale(1);transition:opacity .3s}
.htv-q.on{opacity:.13}
.htv-top{position:absolute;left:calc(var(--m)*var(--u));right:calc(var(--m)*var(--u));top:calc(3.4*var(--u));display:flex;align-items:center;z-index:3}
.htv-top nav{display:flex;gap:calc(3.2*var(--u));position:relative}
#tv .htv-top nav button{font-size:calc(2.3*var(--u));color:rgba(255,255,255,.66);padding:calc(.6*var(--u)) 0;transition:color .2s;white-space:nowrap}
#tv .htv-top nav button.on{color:#fff}
.htv-bar{position:absolute;left:0;bottom:0;width:100px;height:calc(.35*var(--u));background:#fff;transform-origin:0 0;transition:transform .42s var(--e)}
.htv-stat{margin-left:auto;display:flex;align-items:center;gap:calc(1.5*var(--u));font-size:calc(2.3*var(--u));font-variant-numeric:tabular-nums}
.htv-stat i{width:calc(2.3*var(--u));height:calc(2.3*var(--u))}
.htv-lab{position:absolute;left:0;top:0;font-size:calc(1.7*var(--u));color:rgba(255,255,255,.8);white-space:nowrap;transition:transform .42s var(--e),opacity .25s}
#tv .htv-t{position:absolute;left:0;top:0;width:calc(30*var(--u));height:calc(30*var(--u));transform-origin:0 0;transition:transform .42s var(--e),opacity .25s,visibility .42s;outline:none}
.htv-t>span{position:absolute;inset:0;transition:transform .12s}.htv-t.box>span{overflow:hidden;background:#262C31 center/cover}#tv .htv-t>span>svg{position:absolute;left:4%;top:4%;width:92%;height:92%}#tv .htv-t.box>span>svg{left:22%;top:30%;width:56%;height:56%}
.htv-t.press>span{transform:scale(.95)}
#tv .htv-t,#tv .htv-t>span{border-radius:calc(.8*var(--u))}#tvs .r{border-radius:calc(.7*var(--u))}#tv .htv-hint.dok button{border-radius:calc(.7*var(--u))}
.htv-t .pr{position:absolute;left:0;bottom:0;height:calc(1*var(--u));width:100%;background:#fff;transform:scaleX(0);transform-origin:0 0}
.htv-t .run{position:absolute;left:36%;right:36%;bottom:calc(-1.9*var(--u));height:calc(.7*var(--u));background:#fff;opacity:0}
.htv-t.open .run{opacity:1}
.htv-t .nm{position:absolute;left:8%;right:8%;top:7%;font-size:calc(3*var(--u));line-height:1.15;color:#fff;text-shadow:0 0 6px rgba(0,0,0,.35);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.htv-info{position:absolute;left:calc(var(--m)*var(--u));right:calc(var(--m)*var(--u));top:0;transition:transform .42s var(--e)}
.htv-info h1{margin:0;font-weight:300;font-size:calc(4.8*var(--u));line-height:1.15;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.htv-info p{margin:calc(.4*var(--u)) 0 0;color:rgba(255,255,255,.84);font-size:calc(1.9*var(--u));white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-height:1.35em}
.htv-hint{position:absolute;right:calc(var(--m)*var(--u));bottom:calc(1.6*var(--u));display:flex;gap:calc(2.6*var(--u));z-index:3}
#tv .htv-hint button{display:flex;align-items:center;gap:calc(.8*var(--u));font-size:calc(1.6*var(--u));padding:calc(.4*var(--u)) 0;white-space:nowrap}
.htv-hint kbd{font:500 calc(1.35*var(--u))/1 inherit;font-family:inherit;min-width:calc(2.5*var(--u));height:calc(2.5*var(--u));display:grid;place-items:center;padding:0 calc(.6*var(--u));background:#fff;color:#14181B;border:0;box-shadow:none;box-sizing:border-box}
.htv-hint.dok{gap:calc(1.4*var(--u))}.htv-hint.dok kbd{display:none}#tv .htv-hint.dok button{background:rgba(255,255,255,.16);padding:calc(1*var(--u)) calc(1.8*var(--u))}
@media (orientation:portrait){.htv-top nav{gap:calc(1.7*var(--u))}#tv .htv-top nav button,.htv-stat{font-size:calc(1.95*var(--u))}.htv-stat i{display:none}.htv-hint{left:calc(var(--m)*var(--u));justify-content:space-between}}
/* Yandan gelen hızlı menü */
#tvs{--u:min(calc(100vw/128),calc(100vh/80));--e:cubic-bezier(.2,.85,.2,1);position:absolute;inset:0;z-index:5700;visibility:hidden;transition:visibility 0s .34s;color:#fff}
#tvs.on{visibility:visible;transition:none}
#tvs .dim{position:absolute;inset:0;background:rgba(5,8,12,.6);opacity:0;transition:opacity .25s}#tvs.on .dim{opacity:1}
#tvs .pan{position:absolute;top:0;bottom:0;right:0;width:min(calc(42*var(--u)),92vw);background:#1A1F24;transform:translateX(102%);transition:transform .34s var(--e);padding:calc(3*var(--u)) calc(2.4*var(--u));overflow:hidden auto;scrollbar-width:none;box-sizing:border-box}
#tvs.on .pan{transform:none}
#tvs h2{font-weight:300;font-size:calc(3.2*var(--u));line-height:1.2;margin:0 calc(1.4*var(--u)) calc(1.4*var(--u))}
#tvs .r{display:grid;grid-template-columns:calc(2.5*var(--u)) minmax(0,1fr) auto;align-items:center;gap:0 calc(1.6*var(--u));padding:calc(1.05*var(--u)) calc(1.3*var(--u));font-size:calc(1.85*var(--u));line-height:1.3;width:100%;box-sizing:border-box;transition:scale .16s var(--e)}
#tvs .r.f{background:#38424B;scale:1.03}
#tvs .r>i{width:calc(2.5*var(--u));height:calc(2.5*var(--u))}
#tvs .r>span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#tvs .r small{display:block;font-size:calc(1.5*var(--u));color:#B6C0C8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#tvs .r em{font-style:normal;color:#B6C0C8;font-size:calc(1.6*var(--u));font-variant-numeric:tabular-nums}
#tvs .r.na{opacity:.45}
#tvs .s{grid-column:2/4;height:calc(1*var(--u));background:#3A434B;margin-top:calc(.6*var(--u));overflow:hidden}
#tvs .s b{display:block;height:100%;background:var(--fill);transform-origin:0 0;transition:transform .12s}
#tvs .sep{height:1px;background:#343D45;margin:calc(.8*var(--u)) calc(1.4*var(--u))}
#tvs .sw{width:calc(4.4*var(--u));height:calc(2.4*var(--u));background:#4A545D;position:relative;transition:background .15s;display:block}#tvs .sw::after{content:"";position:absolute;left:calc(.3*var(--u));top:calc(.3*var(--u));width:calc(1.8*var(--u));height:calc(1.8*var(--u));background:#fff;transition:transform .18s var(--e)}
#tvs .sw.on{background:var(--fill)}#tvs .sw.on::after{transform:translateX(calc(2*var(--u)))}
/* Uygulama ikonunun içinden açılır: ikon ortaya gider, arkasındaki yüzey ekranı kaplar, uygulama hazır olunca kalkar */
#tvc{position:absolute;inset:0;z-index:5600;visibility:hidden;overflow:hidden;contain:strict}
#tvc{background:#1C2125}#tvc>div{position:absolute;left:0;top:0;transform-origin:0 0}
/* Oyun kolu imleci */
#tvp{--u:min(calc(100vw/128),calc(100vh/80));position:absolute;left:0;top:0;width:calc(3*var(--u));height:calc(3*var(--u));z-index:99996;pointer-events:none;display:none;will-change:transform}
#tvp svg{width:100%;height:100%;display:block;filter:drop-shadow(0 1px 2px rgba(0,0,0,.5))}
/* Köşeler hafif yumuşak: kutu ve düğmelerde 6-8 px. Yuvarlak simge düğmeleri de aynı köşeyi alır */
body.tvos{--r:8px;--r-s:6px;--r-m:8px;--r-x:8px;--barh:0px}
body.tvos .bar{transform:translateY(110%);visibility:hidden;transition:transform .45s cubic-bezier(.2,.85,.2,1),visibility 0s .45s}body.tvos.bar-top .bar{transform:translateY(-110%)}
body.tvos :is(.bb,.ped,.ppx,.mic,.dvx,.wgx,.atc-x,.atc-r button,.atc-acts i,.mcd button,.hv-chip .x,.hv-ib,.mz-fv,.secsh,.ckr-ic,.ico,.tx,.bsec,.ck-days button,.tv-days button,.tv-day .n){border-radius:7px!important}
/* Doğası gereği yuvarlak olanlar yuvarlak kalır: deklanşör, kayıt noktası, oynat düğmesi, telefon tuşları, kişi resimleri, satranç işaretleri */
body.tvos :is(#lock,#fam,#atn,#toast,.win) :is(.camshut,.camshut i,.camb,.camrec i,.pp,.ck-play,.ck-x,.ph-key,.ph-call,.ph-av,.avatar,.av,.atc-av,.sk-knob,.prdot,.ch-turn i,.ch-think,.badge),body.tvos :is(#lock,.win) .ch-sq:is(.dot,.cap)::after,body.tvos :is(#lock,.win) .mz-ar .cv,body.tvos #recInd i{border-radius:50%!important}
body.tvos :is(#lock,.win) .cam.recording .camshut i{border-radius:3px!important}
body.tvos :is(#lock,.win) :is(.kc,.kt-slot){border-radius:7px!important}
body.tvos .win .wt>svg{width:24px;height:24px;flex:none}
body.tvgrow .win{opacity:0!important}
#tvf{position:fixed;left:0;top:0;z-index:99995;pointer-events:none;display:none;border-radius:8px;background:rgba(255,255,255,.17);transition:opacity .6s,transform .16s cubic-bezier(.2,.85,.2,1),width .16s cubic-bezier(.2,.85,.2,1),height .16s cubic-bezier(.2,.85,.2,1)}#tvf.acik{background:rgba(20,24,27,.13)}
body.noanim #tvf,#tvf.now{transition:none}#tvf.idle{opacity:0}
.htv-t video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
body.tvos .win .wt{height:48px;padding:0 0 0 14px;gap:10px;box-shadow:none}
body.tvos .win .wt button.mx,body.tvos .win .wt button.mn{display:none}
body.tvos .win .wt button.x{width:48px;height:48px}
.wt .tvb{display:none}
body.tvos .win .wt .tvb{display:flex;align-items:center;gap:9px;width:auto;height:48px;margin:0 6px 0 -14px;padding:0 16px 0 14px;font:inherit;font-size:14px;color:inherit;flex:none;order:-1}
body.tvos .win.wbrowser .wt{padding-left:0}body.tvos .win.wbrowser .wt .tvb{margin-left:0}
.wt .tvb svg{width:16px;height:16px}
body.tvos .win>.rz{display:none}
body.tvos .vplay{position:absolute;inset:0;padding:0}body.tvos .vplay video{width:100%;height:100%;max-width:none;max-height:none;object-fit:contain}
body.tvos .win:has(.vplay) .wt{position:absolute;left:0;right:0;top:0;z-index:3;opacity:0;transition:opacity .25s}body.tvos.tvmv .win:has(.vplay) .wt{opacity:1}body.tvos:not(.tvmv) .win:has(.vplay){cursor:none}
body.noanim #tv *,body.noanim #tvs,body.noanim #tvs *{transition:none!important}
`;
  // Menü simgeleri: kendi takımı (24 x 24)
  const L = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
  const IC = {
    ses: L('<path d="M3 9h4l6-5v16l-6-5H3z" fill="currentColor"/><path d="M16.5 8v8M20 5v14"/>'), sus: L('<path d="M3 9h4l6-5v16l-6-5H3z" fill="currentColor"/><path d="m16 9 6 6m0-6-6 6"/>'),
    isik: L('<path d="M8 8h8v8H8z" fill="currentColor"/><path d="M12 1.5v3.5M12 19v3.5M1.5 12H5M19 12h3.5M4.5 4.5 7 7M17 17l2.5 2.5M19.5 4.5 17 7M7 17l-2.5 2.5"/>'),
    wifi: L('<path d="M2 9.5 12 3l10 6.5M5.5 14 12 9.8l6.5 4.2"/><path d="M12 15.5 15.5 18 12 21.5 8.5 18z" fill="currentColor" stroke="none"/>'),
    kablo: L('<path d="M4 4h16v12h-4v4H8v-4H4zM8.5 4v5M12 4v5M15.5 4v5"/>'), bt: L('<path d="m6 7 11 10-5 4.5v-19L17 7 6 17"/>'),
    ay: L('<path d="M10 3 5 6.5v8L11 21l9-2-6-3.5-4-5z" fill="currentColor"/>'), gece: L('<path d="M4 20h16M12 4v5M4.5 9 8 12M19.5 9 16 12M6 16h12"/>'),
    pil: (p, ch) => L(`<path d="M2 7h17v10H2zM19 10.5h3v3h-3"/><path d="M4.5 9.5h${Math.max(1, 12 * (p == null ? 0 : p) / 100).toFixed(1)}v5h-${Math.max(1, 12 * (p == null ? 0 : p) / 100).toFixed(1)}z" fill="currentColor" stroke="none"/>${ch ? '<path d="M12 4 8 12h5l-2 8" stroke="#1A1F24" stroke-width="3.5"/><path d="M12 4.5 8.5 12h5l-2 7.5"/>' : ''}`),
    ev: L('<path d="M3 11.5 12 4l9 7.5M6 10v10h12V10"/>'), ayar: L('<path d="M6 3v18M12 3v18M18 3v18"/><path d="M3.5 13h5v4h-5zM9.5 6h5v4h-5zM15.5 14h5v4h-5z" fill="currentColor" stroke="none"/>'),
    kisi: L('<path d="M8 3h8v8H8z" fill="currentColor"/><path d="M4 21v-6h16v6"/>'),
    kilit: L('<path d="M7 11V4h10v7"/><path d="M4 11h16v10H4z" fill="currentColor"/>'), uyku: L('<path d="M4 5h8l-8 9h8M14 13h6l-6 7h6"/>'), tekrar: L('<path d="M19 5v5h-5M19 10l-3-4H6v13h12v-4"/>'), kapat: L('<path d="M12 2v10M7 5H4v16h16V5h-3"/>'),
    carpi: L('<path d="m5 5 14 14M19 5 5 19"/>'), cal: L('<path d="M7 4v16l13-8z" fill="currentColor" stroke="none"/>'), dur: L('<path d="M6 4h4.5v16H6zM13.5 4H18v16h-4.5z" fill="currentColor" stroke="none"/>'), ileri: L('<path d="M4 4v16l11-8zM17 4h3v16h-3z" fill="currentColor" stroke="none"/>'), zil: L('<path d="M6 17V6h12v11M3 17.5h18M10 21h4"/>'),
  };

  window.HamaTV = function (S) {
    const { st, APPS, I } = S, t = S.t, esc = S.esc, MU = S.music;
    const $ = (s, r = root) => r.querySelector(s), en = () => S.lang() === 'en';
    if (!document.getElementById('hamatv-css')) { const s = document.createElement('style'); s.id = 'hamatv-css'; s.textContent = CSS; document.head.appendChild(s); }
    const mk = (id, h) => { const e = document.createElement('div'); e.id = id; e.innerHTML = h; S.desk.appendChild(e); return e; };
    const ring = document.createElement('div'); ring.id = 'tvf'; document.body.appendChild(ring);
    const root = mk('tv', `<div class="htv-bg"></div><div class="htv-top"><nav role="tablist"></nav><div class="htv-stat"><i class="n"></i><i class="b"></i><span class="notr"></span></div></div><div class="htv-rows"></div><div class="htv-info" aria-live="polite"><h1 class="notr"></h1><p class="notr"></p></div><div class="htv-hint"></div>`);
    const side = mk('tvs', '<div class="dim"></div><div class="pan" role="dialog"></div>'), cov = mk('tvc', '<div></div>'), ptr = mk('tvp', '<svg viewBox="0 0 24 24"><path d="M3 2v18l5-4.5 3.5 7 3.5-1.8-3.5-6.7H18.5z" fill="#fff" stroke="#14181B" stroke-width="1.6" stroke-linejoin="miter"/></svg>');
    const bgs = [0, 1].map(() => { const q = document.createElement('div'); q.className = 'htv-q'; $('.htv-bg').appendChild(q); return q; });
    const noanim = () => document.body.classList.contains('noanim') || matchMedia('(prefers-reduced-motion:reduce)').matches;

    const TV = { on: false };
    let SEC = [], sec = 0, row = 0, idx = [], cur = '', zi = 0, kind = 'tus', menu = false, mf = 0, rows = [], busy = 0, covId = null, navT = 0;

    /* ---------- İçerik ---------- */
    const hash = (s) => { let h = 7; for (const ch of String(s)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; };
    const used = (id) => (st.tvUse && st.tvUse[id]) || 0;
    const mm = (s) => { s = Math.max(0, Math.floor(s || 0)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
    const games = () => { try { return JSON.parse(localStorage.getItem('hama:oyunlar') || '{}') || {}; } catch { return {}; } };
    const DIF = { kolay: 'Kolay', orta: 'Orta', zor: 'Zor' };
    function gameSub(id) {
      const g = games(), best = (v) => (v ? `${t('En iyi süren')} ${mm(v)}` : '');
      if (id === 'sudoku') { const s = g.sudoku; if (s && Array.isArray(s.cur) && !s.done) { const n = s.cur.filter((x) => !x).length; if (n) return `${t(DIF[s.diff] || 'Orta')} · ${en() ? `${n} cell${n > 1 ? 's' : ''} left` : `${n} kare kaldı`}`; } return best(g['sudokuBest_' + (g.sudokuDiff || 'orta')]); }
      if (id === 'solitaire') return best(g['kartBest' + (g.kartDraw === 3 ? 3 : 1)]);
      if (id === 'mines') { const l = g.mayinLv || 'kolay', b = best(g['mayinBest_' + l]); return t(DIF[l]) + (b ? ' · ' + b : ''); }
      return g.chessMode === 'two' ? t('İki kişi') : `${t('Bilgisayara karşı')} · ${t(DIF[g.chessLevel || 'orta'])}`;
    }
    const CAT = new Map(); for (const a of S.STORE) CAT.set(a.id, a); for (const a of S.NATIVE) CAT.set(a.id, a);
    const SUB = { browser: 'İnternette gez', files: 'Belgelerin ve klasörlerin', music: 'Şarkıların ve listelerin', calc: 'Hızlı hesap', notes: 'Aklındakileri yaz', writer: 'Yazı ve rapor', lcalc: 'Hesap tabloları', impress: 'Slayt hazırla', settings: 'Ekran, ses, ağ ve hesap', printers: 'Yazıcı ekle ve yönet', camera: 'Fotoğraf ve video çek', hone: 'Telefonunu bağla', security: 'Virüs taraması', sysmon: 'İşlemci, bellek ve ağ', terminal: 'Komut satırı', install: 'Hama OS\'u diske kur' };
    function appSub(id) {
      const w = S.wins()[id]; if (w && !w._bg) return t('Arka planda açık');
      if (S.GAMES.includes(id)) return gameSub(id) || t(CAT.get(id) ? CAT.get(id).d : '');
      if (id === 'saatler') { const a = S.clock.data().alarms.filter((x) => x.on).map((x) => [S.clock.nextAt(x, Date.now()), x]).sort((x, y) => x[0] - y[0])[0]; return a ? `${t('Alarm')} ${String(a[1].h).padStart(2, '0')}:${String(a[1].m).padStart(2, '0')}` : t('Alarmınız yok, herkes sizi kıskanıyor olmalı.'); }
      if (id === 'takvim') { try { const n = S.cal.today().length; return n ? (en() ? `${n} event${n > 1 ? 's' : ''} today` : `Bugün ${n} etkinlik`) : t('Bugün etkinlik yok'); } catch { return ''; } }
      const c = CAT.get(id); return t(SUB[id] || (c && c.d) || '');
    }
    const appArt = (id) => S.icon(id);
    const appTile = (id) => ({ k: 'app', id, n: t(APPS[id].n), art: () => appArt(id), s: () => (S.isInstalled(id) || !APPS[id].store ? appSub(id) : t(CAT.get(id) ? CAT.get(id).d : '')) });
    const need = (id) => !!APPS[id] && !!APPS[id].store && !S.isInstalled(id);

    let albums = [], lists = [], libN = -1;
    function indexMusic() {
      const A = new Map(); for (const x of MU.list()) { if (!x.al) continue; const k = x.al + '\u0001' + (x.aa || x.p.replace(/\/[^/]+$/, '')); let a = A.get(k); if (!a) A.set(k, a = { n: x.al, L: [], c: '', as: new Set(), aa: x.aa }); a.L.push(x); if (!a.c && x.c) a.c = x.c; if (x.a) a.as.add(x.a); }
      albums = [...A.values()].sort((a, b) => a.n.localeCompare(b.n, S.lang())); for (const a of albums) a.L.sort((x, y) => x.d - y.d || x.n - y.n || x.t.localeCompare(y.t));
      const D = MU.data(), lib = MU.lib(), ok = (p) => p.filter((x) => lib.has(x));
      lists = []; const f = ok(D.fav); if (f.length) lists.push({ n: t('Beğenilenler'), p: f, fav: 1 }); for (const p of D.pl) { const q = ok(p.p); if (q.length) lists.push({ n: p.n, p: q }); }
      if (MU.list().length) lists.push({ n: t('Bütün şarkılar'), p: MU.list().map((x) => x.p), all: 1 });
    }
    const songs = (n) => (en() ? `${n} song${n === 1 ? '' : 's'}` : `${n} şarkı`);
    const url = (p) => 'file://' + p.split('/').map(encodeURIComponent).join('/');
    function musicTile(o, id) {
      const p = o.L ? o.L.map((x) => x.p) : o.p, by = o.L ? o.aa || (o.as.size > 1 ? t('Çeşitli sanatçılar') : [...o.as][0] || '') : '';
      const mine = () => st_play.id === id && !!MU.cur();
      return { k: 'mus', id, n: o.n, img: o.c ? url(o.c) : '', box: 1, art: () => appArt(o.fav ? 'nota' : 'disk'), label: !o.c && !o.fav && o.L ? o.n : '', p,
        s: () => (mine() ? `${t(MU.playing() ? 'Çalıyor' : 'Duraklatıldı')} · ${MU.cur().t}` : [by, songs(p.length)].filter(Boolean).join(' · ')), mine };
    }
    const st_play = { id: null };
    // Videolar klasörü: kutuda videonun kendi karesi görünür
    let vids = [], vidDir = '', lastVid = '';
    async function scanVid() {
      const o = await S.videos().catch(() => null); if (!o) return; const L = o.items.filter((x) => !x.dir && /\.(webm|mp4|mkv|ogv|mov|m4v)$/i.test(x.name)).sort((a, b) => b.mtime - a.mtime).slice(0, 24).map((x) => ({ n: x.name.replace(/\.[^.]+$/, ''), p: o.dir + '/' + x.name, m: x.mtime }));
      const ch = L.map((x) => x.p).join() !== vids.map((x) => x.p).join(); vids = L; vidDir = o.dir; if (ch && TV.on && !S.front() && SEC[sec][0] === 'İzle' && !menu) refresh();
    }
    const vidTile = (v) => ({ k: 'vid', id: 'v:' + v.p, p: v.p, n: v.n, box: 1, vid: url(v.p), art: () => appArt('player'), s: () => new Date(v.m).toLocaleDateString(S.loc(), { day: 'numeric', month: 'long', year: 'numeric' }) });
    function build() {
      const all = S.layout().flatMap((x) => (typeof x === 'string' ? [x] : x.a)).filter((id) => APPS[id] && S.avail(id));
      const byUse = (a, b) => used(b) - used(a), G = [...S.GAMES].sort((a, b) => S.isInstalled(b) - S.isInstalled(a) || byUse(a, b));
      const med = ['w_youtube', 'w_twitch', 'w_tiktok', 'w_soundcloud'].filter((x) => APPS[x]).sort((a, b) => S.isInstalled(b) - S.isInstalled(a) || byUse(a, b));
      const apps = all.filter((x) => !S.GAMES.includes(x) && !med.includes(x)), rec = apps.filter(used).sort(byUse).slice(0, 8);
      for (const x of ['browser', 'files', 'acetalk', 'takvim', 'saatler']) if (rec.length < 6 && apps.includes(x) && !rec.includes(x)) rec.push(x);
      const rest = apps.filter((x) => !rec.includes(x));
      if (libN !== MU.list().length || S.musicDirty()) { libN = MU.list().length; indexMusic(); }
      const mus = libN ? [[t('Albümler'), albums.map((a) => musicTile(a, 'al:' + a.n))], [t('Listeler'), lists.map((a) => musicTile(a, 'pl:' + a.n))]]
        : [[t('Müzik'), [{ k: 'app', id: 'music', n: t('Müzik'), art: () => appArt('klasor'), s: () => (MU.ready() ? t('Henüz şarkı yok. Müzik klasörüne koyunca burada görünür.') : t('Müziklerin taranıyor…')) }]]];
      const shop = [...S.NATIVE.filter((a) => !a.gear && !S.GAMES.includes(a.id)).map((a) => a.id)], web = S.STORE.map((a) => a.id), day = Math.floor((Date.now() - new Date().getTimezoneOffset() * 6e4) / 864e5);
      const feat = web.filter((x) => !S.isInstalled(x)).sort((a, b) => hash(a + day) - hash(b + day)).slice(0, 8);
      SEC = [
        ['İzle', [[t('Yayınlar'), med.map(appTile)], [t('Videoların'), vids.length ? vids.map(vidTile) : [{ k: 'app', id: 'files', n: t('Videolar'), art: () => appArt('videolar'), s: () => t('Videolar klasörüne koyduğun videolar burada görünür.') }]]]],
        ['Oyunlar', [[t('Oyunlar'), G.map(appTile)]]],
        ['Uygulamalar', [[t('Son kullanılanlar'), rec.map(appTile)], [t('Tüm uygulamalar'), rest.map(appTile)]]],
        ['Müzik', mus],
        ['Mağaza', [[t('Bugün öne çıkanlar'), feat.map(appTile)], [t('Hama uygulamaları'), shop.map(appTile)], ...['İletişim', 'Sosyal', 'Eğlence', 'Üretkenlik', 'Öğrenme'].map((c) => [t(c), S.STORE.filter((a) => a.c === c).map((a) => appTile(a.id))])]],
      ].map(([n, r]) => [n, r.filter((x) => x[1].length)]);
      idx = SEC.map((s, i) => s[1].map((r, j) => Math.min(r[1].length - 1, (idx[i] && idx[i][j]) || 0)));
      row = Math.min(row, SEC[sec][1].length - 1);
    }
    const it = () => SEC[sec][1][row][1][idx[sec][row]];

    /* ---------- Çizim ---------- */
    const U = () => parseFloat(getComputedStyle(root).fontSize) / 1.7;
    // Zemin hiç renk değiştirmez; yalnızca arkadaki ikon yumuşakça yer değiştirir
    function bg() { const a = it(), k = a.k + a.id; if (k === cur) return; cur = k; const o = bgs[zi], n = bgs[zi ^= 1]; n.innerHTML = a.art(); n.classList.add('on'); o.classList.remove('on'); }
    // Bölüm değişince eski bölüm tek parça hâlinde çekilir, yenisi ters yandan gelir; kutular ayrı ayrı oynamaz
    let ghost = null;
    function pageTurn(dir) {
      const o = $('.htv-rows'), inf = INF(); if (ghost) ghost.remove(); ghost = document.createElement('div'); ghost.className = 'htv-old'; ghost.setAttribute('aria-hidden', 'true'); ghost.inert = true;
      o.getAnimations().forEach((a) => a.cancel()); inf.getAnimations().forEach((a) => a.cancel()); while (o.firstChild) ghost.append(o.firstChild); ghost.append(inf.cloneNode(true)); o.before(ghost);
      const g = ghost, W = innerWidth * .09 * dir; g.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: `translateX(${-W}px)` }], { duration: 170, easing: 'cubic-bezier(.4,0,1,1)', fill: 'forwards' }).finished.catch(() => {}).then(() => { g.remove(); if (ghost === g) ghost = null; });
      return () => { for (const e of [o, inf]) { const T = e === inf ? getComputedStyle(inf).transform.replace('none', '') : ''; e.animate([{ opacity: 0, transform: `translateX(${W}px) ${T}` }, { opacity: 1, transform: T || 'none' }], { duration: 300, delay: 120, easing: 'cubic-bezier(.16,1,.3,1)', fill: 'backwards' }); } };
    }
    function draw(dir) {
      const come = dir && !noanim() ? pageTurn(dir) : null, R = $('.htv-rows'); R.innerHTML = ''; rows = SEC[sec][1].map(([l, items], r) => {
        const e = document.createElement('div'); e.className = 'htv-lab notr'; e.textContent = l; R.append(e);
        const els = items.map((a, n) => { const b = document.createElement('button'); b.className = 'htv-t' + (a.box ? ' box' : ''); b.tabIndex = -1; b.dataset.r = r; b.dataset.n = n; b.setAttribute('aria-label', a.n); b.innerHTML = '<span></span>'; const s = b.firstChild; if (a.img) s.style.backgroundImage = `url("${a.img.replace(/"/g, '%22')}")`; else s.innerHTML = (a.vid ? `<video muted preload="metadata" src="${esc(a.vid)}#t=12"></video>` : a.art()) + (a.label ? `<span class="nm notr">${esc(a.label)}</span>` : ''); s.insertAdjacentHTML('beforeend', '<span class="run"></span><span class="pr"></span>'); R.append(b); return b; });
        return { lab: e, els, items };
      });
      const N = R.querySelectorAll('.htv-t,.htv-lab'); N.forEach((e) => { e.style.transition = 'none'; }); const inf = INF(); inf.style.transition = 'none'; lay(0); void R.offsetWidth; N.forEach((e) => { e.style.transition = ''; }); inf.style.transition = ''; if (come) come(); marks();
    }
    const X = (n, f, act, m) => { const B = 30, N = act ? 20 : 10, g = act ? 1.9 : 1.5; return act ? (n < f ? m - (f - n) * (N + g) - .4 : n === f ? m : m + B + g + .8 + (n - f - 1) * (N + g)) : m + n * (N + g); };
    function lay(off, stag) {
      const u = U(), por = innerHeight > innerWidth, W = innerWidth / u, H = innerHeight / u, m = por ? 3 : 5.6, base = por ? Math.max(12, (H - 66) / 2 - 2) : 13.2;
      // Seçili satır hep aynı yerde büyür; üstündeki satırlar küçülür, sığmayan yukarı kayar
      let y = base - Math.max(0, row - 1) * 16.8; if (row && base + 16.8 + 46.6 > H - 5) y -= (base + 16.8 + 46.6) - (H - 5);
      rows.forEach((R, r) => {
        const act = r === row, f = idx[sec][r], hid = y < 9 && !act, low = y > H - 14;
        // Pasif satırda seçili kutu ekranın dışında kalmasın
        const sc = act ? 0 : Math.max(0, m + f * 11.5 + 10 - (W - m)); R.lab.style.transform = `translate(${(m + off) * u}px,${y * u}px)`; R.lab.style.opacity = off || hid || low ? 0 : 1; y += 3.4;
        R.els.forEach((e, n) => {
          const sel = act && n === f, s = sel ? 30 : act ? 20 : 10, x = X(n, f, act, m) - sc;
          e.style.transitionDelay = stag ? Math.min(8, Math.abs(n - f)) * 30 + 'ms' : '0s'; e.style.transform = `translate(${(x + off * (1 + Math.min(n, 9) * .12)) * u}px,${(y + (act ? 30 - s : 0)) * u}px) scale(${s / 30})`;
          e.style.opacity = off || hid || low ? 0 : 1; e.style.pointerEvents = hid || low ? 'none' : ''; e.style.visibility = hid || low || x > W + 2 || x < -s - 4 ? 'hidden' : ''; e.style.zIndex = sel ? 2 : 1; e.classList.toggle('f', sel && !off); e.setAttribute('aria-selected', sel);
        });
        y += act ? 30 : 10; if (act) { INF().style.transform = `translateY(${(y + 1.8) * u}px)`; y += 13.2; } else y += 3.4;
      });
      const b = $('.htv-top nav .on'); if (b) $('.htv-bar').style.transform = `translateX(${b.offsetLeft}px) scaleX(${b.offsetWidth / 100})`;
      if (!off) info();
    }
    const INF = () => root.querySelector(':scope > .htv-info') || root.querySelector('.htv-info'); // çekilen eski bölümün içindeki kopya değil
    function info() {
      const a = it(), h = INF().querySelector('h1'), s = need(a.id) && a.k === 'app' ? [a._s || a.s(), t('Yüklemek için seç')].filter(Boolean).join(' · ') : a.s();
      if (h.textContent !== a.n) { h.textContent = a.n; if (!noanim() && !ghost) INF().animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260 }); }
      INF().querySelector('p').textContent = a._s || s; hints();
    }
    function marks() { const w = S.wins(); rows.forEach((R) => R.els.forEach((e, n) => { const a = R.items[n]; e.classList.toggle('open', a.k === 'app' && !!w[a.id] && !w[a.id]._bg); })); prog(); }
    function prog() { const T = MU.time(); rows.forEach((R) => R.els.forEach((e, n) => { const a = R.items[n]; if (a.k === 'mus') e.querySelector('.pr').style.transform = `scaleX(${a.mine() && T.d ? Math.max(.02, T.t / T.d) : 0})`; })); }
    function tabs() { const n = $('.htv-top nav'), B = n.querySelectorAll('button'), L_ = SEC.map(([l]) => t(l)).join('|'); if (n._l === L_ && B.length) { B.forEach((b, k) => { b.classList.toggle('on', k === sec); b.setAttribute('aria-selected', k === sec); }); return; } n._l = L_; n.innerHTML = '<span class="htv-bar"></span>'; SEC.forEach(([l], k) => { const b = document.createElement('button'); b.tabIndex = -1; b.textContent = t(l); b.className = 'notr' + (k === sec ? ' on' : ''); b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', k === sec); b.onclick = () => go(k); n.append(b); }); }
    function stat() {
      const e = $('.htv-stat'), d = new Date(), c = d.toLocaleTimeString(S.loc(), { hour: '2-digit', minute: '2-digit', hour12: !!st.h12 }), k = [c, st.online, st.eth && st.eth.connected, st.bat, st.charging].join();
      if (e._k === k) return; e._k = k; e.querySelector('span').textContent = c;
      e.querySelector('.n').innerHTML = st.eth && st.eth.connected ? IC.kablo : IC.wifi; e.querySelector('.n').style.opacity = st.online ? 1 : .35;
      const b = e.querySelector('.b'); b.hidden = st.bat == null; b.style.display = st.bat == null ? 'none' : ''; b.innerHTML = IC.pil(st.bat, st.charging);
    }
    const PRI = () => { const a = it(); return a.k === 'mus' ? (a.mine() && MU.playing() ? 'Duraklat' : 'Çal') : a.k === 'vid' ? 'Oynat' : need(a.id) ? 'Yükle' : 'Aç'; };
    function hints() {
      const pad = kind === 'kol', a = it(), run = a.k === 'app' && S.wins()[a.id] && !S.wins()[a.id]._bg;
      const H = [[pad ? 'A' : 'Enter', PRI(), open], ...(run ? [[pad ? 'X' : 'Del', 'Kapat', kill]] : []), [pad ? 'LB RB' : 'Q E', 'Bölüm', () => go((sec + 1) % SEC.length)], [pad ? '≡' : 'M', 'Hızlı menü', () => side_(true)]];
      const h = $('.htv-hint'), k = kind + H.map((x) => x[0] + x[1]).join() + S.lang(); if (h._k === k) return; h._k = k; h.classList.toggle('dok', kind === 'dok'); h.innerHTML = '';
      H.forEach(([c, n, f]) => { const b = document.createElement('button'); b.tabIndex = -1; b.innerHTML = `<kbd class="notr">${c}</kbd><span class="notr">${esc(t(n))}</span>`; b.onclick = (e) => { e.stopPropagation(); f(); }; h.append(b); });
    }
    const setKind = (k) => { if (kind === k) return; kind = k; if (k !== 'kol') ptr.style.display = 'none'; if (TV.on && SEC.length) hints(); };

    /* ---------- Gezinme ---------- */
    function go(k) { if (k < 0 || k >= SEC.length || k === sec) return bump(k < sec ? 1 : -1, 0); const d = k > sec ? 1 : -1; sec = k; row = 0; if (SEC[k][0] === 'Müzik' && !MU.ready()) MU.scan(); tabs(); draw(d); bg(); if (SEC[k][0] === 'İzle') scanVid(); }
    function bump(x, y) { if (!noanim()) $('.htv-rows').animate([{ transform: 'none' }, { transform: `translate(${x * 1.2}vmin,${y * 1.2}vmin)` }, { transform: 'none' }], { duration: 180, easing: 'ease-out' }); }
    function mv(dx, dy) {
      if (dy) { const r = row + dy; if (r < 0 || r >= rows.length) return bump(0, -dy); row = r; } else { const n = idx[sec][row] + dx; if (n < 0 || n >= rows[row].items.length) return bump(-dx, 0); idx[sec][row] = n; }
      lay(0); bg();
    }
    const elOf = () => rows[row].els[idx[sec][row]];
    async function open() {
      if (busy || !TV.on) return; const a = it(), e = elOf(); e.classList.add('press'); setTimeout(() => e.classList.remove('press'), 130);
      if (a.k === 'mus') { if (a.mine()) MU.toggle(); else { st_play.id = a.id; MU.play(a.p, 0, MU.data().shuf && !a.id.startsWith('al:')); } return; }
      if (a.k === 'vid') { lastVid = a.id; MU.pause(); return S.play(a.p); }
      if (!need(a.id)) return S.open(a.id);
      if (a._s) return; a._s = t('Yükleniyor…'); info(); const p = e.querySelector('.pr').animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: 700, fill: 'forwards', easing: 'ease-in-out' });
      const [ok] = await Promise.all([S.install(a.id), p.finished.catch(() => {})]); p.cancel(); a._s = ok ? t('Yüklendi') : ''; if (it() === a) info(); if (ok) setTimeout(() => { a._s = ''; if (TV.on && it() === a) info(); }, 2500);
    }
    function kill() { const a = it(); if (a.k === 'app' && S.wins()[a.id]) S.close(a.id); }

    /* ---------- Uygulamaya geçiş ve ana ekrana dönüş ---------- */
    const inner = cov.firstChild, full = () => { const w = cov.clientWidth, h = cov.clientHeight, M = Math.round(Math.min(w, h) * .3); return { x: (w - M) / 2, y: (h - M) / 2, M, w, h }; };
    function tileOf(id) { for (const [r, R] of rows.entries()) for (const [n, a] of R.items.entries()) if ((a.k === 'app' && a.id === id) || (id === 'player' && a.id === lastVid)) return { r, n, e: R.els[n], a }; return null; }
    function rectOf(id) { const f = full(), T = tileOf(id), b = T && +T.e.style.opacity ? T.e.getBoundingClientRect() : null; return b && b.width && b.right > 0 && b.left < f.w ? b : { left: f.w / 2 - 60, top: f.h / 2 - 60, width: 120, height: 120 }; }
    function frames(b) { const f = full(); return [{ transform: `translate(${b.left}px,${b.top}px) scale(${b.width / f.M})` }, { transform: `translate(${f.x}px,${f.y}px)` }]; }
    function clips(b) { const f = full(); return [{ clipPath: `inset(${b.top}px ${f.w - b.left - b.width}px ${f.h - b.top - b.height}px ${b.left}px)` }, { clipPath: 'inset(0px 0px 0px 0px)' }]; }
    function fill(id) { const f = full(); inner.innerHTML = appArt(id); inner.style.width = inner.style.height = f.M + 'px'; cov.style.visibility = 'visible'; cov.style.opacity = 1; cov.getAnimations().forEach((a) => a.cancel()); }
    const EASE = 'cubic-bezier(.2,.85,.2,1)';
    // Kutu büyür ve ekranı örter; pencere hazır olunca örtü kalkar
    TV.cover = (id) => {
      if (!TV.on || S.front() === id || covId === id) return; use(id); side_(false); if (noanim()) return; S.osk.hide(); ringTo(null); covId = id; busy = 1; const b = rectOf(id); fill(id); document.body.classList.add('tvgrow'); const o = { duration: 440, easing: EASE, fill: 'both' };
      inner.animate(frames(b), o); const a = cov.animate(clips(b), o);
      const w = () => S.wins()[id], rdy = new Promise((r) => { const t0 = performance.now(); (function f() { const e = w(); if (!e) { if (performance.now() - t0 > 900) return r(); return setTimeout(f, 40); } const wv = e.querySelector('webview[data-src]'); if (wv && !wv.getAttribute('src')) { wv.addEventListener('dom-ready', () => setTimeout(r, 60), { once: true }); return setTimeout(r, 1800); } Promise.race([e._ready || 0, new Promise((x) => setTimeout(x, 900))]).catch(() => {}).then(() => requestAnimationFrame(() => requestAnimationFrame(r))); })(); });
      const grown = a.finished.catch(() => {}).then(() => document.body.classList.remove('tvgrow'));
      Promise.all([grown, rdy]).then(() => { if (covId !== id) return; const e = w(); busy = 0; if (!e || e.classList.contains('min')) { covId = null; return shrink(id); } const g = cov.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, fill: 'both' }); g.finished.catch(() => {}).then(() => { if (covId === id) { covId = null; cov.style.visibility = 'hidden'; } }); });
    };
    function shrink(id, done) {
      const b = rectOf(id), o = { duration: 380, easing: 'cubic-bezier(.3,.1,.2,1)', fill: 'both' }; busy = 1; inner.getAnimations().forEach((a) => a.cancel()); inner.animate(frames(b).reverse(), o);
      cov.animate(clips(b).reverse(), o).finished.catch(() => {}).then(() => { busy = 0; if (covId === null) { cov.style.visibility = 'hidden'; cov.getAnimations().forEach((a) => a.cancel()); } done && done(); });
    }
    function leaveApp(id, hide, shut) {
      S.osk.hide(); ringTo(null); ptr.style.display = 'none'; const back = () => { hide(); refresh(); };
      const w = id && S.win(id) || shut, H = !!(w && w.isConnected); if (noanim() || !H) { back(); return; }
      covId = null; document.body.classList.remove('tvgrow'); cov.getAnimations().forEach((a) => a.cancel()); cov.style.visibility = 'hidden'; busy = 1; refresh(); awake(); if (!(+w.style.zIndex > 9)) w.style.zIndex = 9000;
      // Uygulama geriye çekilip kaybolur, altındaki ana ekran yerine oturur. Araya perde ya da ikon girmez.
      const live = !!w.querySelector('webview[src]'), a = w.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: live ? 'none' : 'scale(.94)' }], { duration: 210, easing: 'cubic-bezier(.4,0,.6,1)', fill: 'both' });
      root.animate([{ transform: 'scale(1.045)' }, { transform: 'none' }], { duration: 340, easing: 'cubic-bezier(.16,1,.3,1)' });
      a.finished.catch(() => {}).then(() => { busy = 0; hide(); marks(); info(); requestAnimationFrame(() => a.cancel()); });
    }
    // Pencere arka planda açık kalır; kutusunun köşesindeki beyaz üçgen bunu gösterir
    TV.home = () => { side_(false); const id = S.front(); if (!id || busy) return; if (id === 'player') return S.close(id); leaveApp(id, () => S.hideAll()); };
    TV.closing = (id, end, el) => leaveApp(id, end, el);
    TV.changed = () => { if (TV.on) { marks(); info(); } };
    function use(id) { if (!APPS[id] || !S.avail(id)) return; st.tvUse = { ...(st.tvUse || {}), [id]: Date.now() }; S.save(); }
    // Dönünce "son kullanılanlar" yeniden sıralanır; seçili uygulama seçili kalır
    function refresh() { const a = SEC.length ? it() : null, id = a && a.k === 'app' ? a.id : null; build(); if (id) { let f = null; SEC[sec][1].some((R, r) => { const n = R[1].findIndex((x) => x.k === 'app' && x.id === id); if (n >= 0) f = [r, n]; return n >= 0; }); if (f) { row = f[0]; idx[sec][row] = f[1]; } } draw(0); bg(); }

    /* ---------- Hızlı menü ---------- */
    let mrows = [];
    function menuRows() {
      const f = S.front(), c = MU.cur(), wn = st.cap && !st.cap.wifi, bn = st.cap && !st.cap.bt, net = st.eth && st.eth.connected ? t('Kablolu') : st.wifi ? st.ssid || t('Bağlı değil') : t('Kapalı');
      return [
        ...(f ? [['ev', 'Ana ekran', { go: () => TV.home() }], ['carpi', 'Uygulamayı kapat', { sub: t(APPS[f].n), go: () => { side_(false); S.close(f); } }], 0] : []),
        ...(c ? [[MU.playing() ? 'dur' : 'cal', c.t, { raw: 1, sub: c.a, keep: 1, go: () => MU.toggle(), adj: (d) => (d > 0 ? MU.next() : MU.prev()) }], 0] : []),
        [st.vol ? 'ses' : 'sus', 'Ses', { v: () => st.vol, set: (v) => S.vol(v), min: 0, na: st.cap && st.cap.audio === false }], ...(st.cap && st.cap.bri === false ? [] : [['isik', 'Parlaklık', { v: () => st.bri, set: (v) => S.bri(v), min: 10 }]]), 0,
        ['wifi', 'Wi-Fi', { sub: net, on: () => st.wifi, keep: 1, na: wn, go: () => S.toggle('wifi') }], ['bt', 'Bluetooth', { on: () => st.bt, keep: 1, na: bn, go: () => S.toggle('bt') }], ['ay', 'Rahatsız etme', { on: () => st.dnd, keep: 1, go: () => S.toggle('dnd') }], ['gece', 'Gece ışığı', { on: () => st.night, keep: 1, go: () => S.toggle('night') }],
        ...(st.notes.length ? [0, ...st.notes.slice(0, 2).map((n) => ['zil', n.m, { raw: 1, sub: `${t(APPS[n.app] ? APPS[n.app].n : '')} · ${n.t}`, go: () => { side_(false); if (APPS[n.app] && n.app !== 'battery') S.open(n.app); } }])] : []), 0,
        ['ayar', 'Ayarlar', { go: () => { side_(false); S.open('settings'); } }], ['kilit', st.lockPw ? 'Kilitle' : 'Ekran koruyucu', { go: () => S.power('lock') }], ...(S.users() > 1 ? [['kisi', 'Kullanıcı değiştir', { go: () => { side_(false); S.switchUser(); } }]] : []), ['uyku', 'Uyku', { go: () => S.power('suspend') }], ['tekrar', 'Yeniden başlat', { go: () => S.power('reboot') }], ['kapat', 'Bilgisayarı kapat', { go: () => S.power('poweroff') }],
      ];
    }
    function menuDraw() {
      const P = side.querySelector('.pan'), all = menuRows(); mrows = all.filter(Boolean); mf = Math.min(mf, mrows.length - 1); let n = 0;
      const h = `<h2 class="notr">${esc(t('Hızlı menü'))}</h2>` + all.map((m) => { if (!m) return '<div class="sep"></div>'; const [ic, l, o] = m, k = n++, v = o.v && o.v(); return `<button tabindex="-1" class="r notr${k === mf ? ' f' : ''}${o.na ? ' na' : ''}" data-k="${k}"><i>${IC[ic]}</i><span>${esc(o.raw ? l : t(l))}${o.sub ? `<small>${esc(o.sub)}</small>` : ''}</span>${o.v ? `<em>${en() ? v + '%' : '%' + v}</em><span class="s"><b style="transform:scaleX(${v / 100})"></b></span>` : o.on ? `<em class="sw${o.on() ? ' on' : ''}"></em>` : '<em></em>'}</button>`; }).join('');
      if (P._h !== h) { const y = P.scrollTop; P._h = h; P.innerHTML = h; P.scrollTop = y; }
      const F = P.querySelector('.f'); if (F && kind !== 'fare' && kind !== 'dok') { if (mf === 0) P.scrollTop = 0; else F.scrollIntoView({ block: 'nearest' }); }
    }
    function side_(v) { if (menu === v || (v && (!TV.on || busy))) return; menu = v; side.classList.toggle('on', v); if (v) { mf = 0; side.querySelector('.pan').scrollTop = 0; S.pull(); menuDraw(); clearInterval(navT); navT = setInterval(menuDraw, 700); if (document.activeElement && document.activeElement.tagName === 'WEBVIEW') document.activeElement.blur(); } else { clearInterval(navT); const f = S.front(); if (f) S.focusInto(f); } }
    TV.menu = side_; TV.isMenu = () => menu;
    function act(k) { const o = mrows[k][2]; if (o.na || !o.go) return; if (!o.keep) side_(false); o.go(); if (menu) setTimeout(menuDraw, 30); }
    function adj(d) { const o = mrows[mf][2]; if (o.na) return; if (o.set) { o.set(Math.max(o.min, Math.min(100, o.v() + d * 5))); menuDraw(); } else if (o.adj) o.adj(d); else if (o.on && (d > 0) !== !!o.on()) act(mf); }
    const slide = (e, r) => { const o = mrows[+r.dataset.k][2], s = r.querySelector('.s'); if (!s || !o.set || o.na) return false; const b = s.getBoundingClientRect(); o.set(Math.max(o.min, Math.min(100, Math.round((e.clientX - b.left) / b.width * 100)))); r.querySelector('em').textContent = en() ? o.v() + '%' : '%' + o.v(); s.firstChild.style.transform = `scaleX(${o.v() / 100})`; return true; };
    let drag = null;
    side.addEventListener('pointerdown', (e) => { const r = e.target.closest('.r'); if (!r) return; mf = +r.dataset.k; side.querySelectorAll('.r').forEach((x) => x.classList.toggle('f', x === r)); if (e.target.closest('.s') || e.offsetY > r.clientHeight * .5) { if (slide(e, r)) { drag = r; clearInterval(navT); } } });
    addEventListener('pointermove', (e) => { if (drag) slide(e, drag); }); addEventListener('pointerup', () => { if (drag) { drag = null; if (menu) { clearInterval(navT); navT = setInterval(menuDraw, 700); } } });
    side.addEventListener('click', (e) => { if (e.target.closest('.dim')) return side_(false); const r = e.target.closest('.r'); if (r && !mrows[+r.dataset.k][2].set) act(+r.dataset.k); });

    /* ---------- Giriş, çıkış ---------- */
    TV.enter = () => {
      if (TV.on) return; TV.on = true;
      idx = []; sec = 0; row = 0; build(); cur = ''; S.hideAll(); document.body.classList.add('tvos'); tabs(); stat(); bg(); draw(0); scanVid();
      if (!noanim()) {
        for (const q of ['.htv-top', '.htv-hint', '.htv-info']) $(q).animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, delay: 160, fill: 'backwards' });
        const N = $('.htv-rows').querySelectorAll('.htv-t,.htv-lab'); N.forEach((e) => { e.style.transition = 'none'; }); lay(24); void root.offsetWidth; N.forEach((e) => { e.style.transition = ''; }); lay(0, true);
      }
      tick = setInterval(stat, 2000); offMu = MU.on((k) => { if (!TV.on) return; if (k === 'time') return void (!S.front() && prog()); if (SEC[sec][0] === 'Müzik' && MU.list().length !== libN) return refresh(); prog(); if (!S.front()) info(); }); padOn();
    };
    let tick = 0, offMu = null;
    // Ekran koruyucudan dönüş: ana ekran hafifçe yerine oturur
    TV.wake = () => { if (TV.on && !S.front() && !noanim()) root.animate([{ transform: 'scale(1.035)' }, { transform: 'none' }], { duration: 420, easing: EASE }); };
    TV.relang = () => { if (!TV.on) return; libN = -1; build(); tabs(); draw(0); $('.htv-hint')._k = ''; hints(); if (menu) menuDraw(); };

    /* ---------- Klavye, fare, dokunma ---------- */
    function key(k) {
      awake();
      if (menu) { if (k === 'up' || k === 'down') { mf = Math.max(0, Math.min(mrows.length - 1, mf + (k === 'up' ? -1 : 1))); menuDraw(); } else if (k === 'left' || k === 'right') adj(k === 'left' ? -1 : 1); else if (k === 'ok') act(mf); else if (k === 'back' || k === 'menu') side_(false); else if (k === 'home') { side_(false); TV.home(); } return; }
      if (busy) return; if (k === 'menu') return side_(true); if (S.front()) { if (k === 'home') TV.home(); return; }
      ({ left: () => mv(-1, 0), right: () => mv(1, 0), up: () => mv(0, -1), down: () => mv(0, 1), ok: open, back: () => { if (row) { row = 0; lay(0); bg(); } }, lb: () => go(sec - 1), rb: () => go(sec + 1), kill }[k] || (() => {}))();
    }
    const KM = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', Enter: 'ok', ' ': 'ok', Escape: 'back', Backspace: 'back', Delete: 'kill', ContextMenu: 'menu', m: 'menu', M: 'menu', q: 'lb', Q: 'lb', e: 'rb', E: 'rb', PageUp: 'lb', PageDown: 'rb' };
    const DIR = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' };

    /* ---------- Uygulamaların içinde gezinme ----------
       Kumandada ve oyun kolunda imleç yok: ok tuşları beyaz çerçeveyi en yakın düğmeye götürür, Tamam gerçek bir tıklama yapar.
       Klavyesi olan bilgisayarda ok tuşu önce uygulamanındır; uygulama kullanmazsa çerçeve gezer. */
    const SEL = 'button,a[href],input:not([type=hidden]),select,textarea,summary,[role=button],[role=tab],[role=option],[role=menuitem],[tabindex="0"],.frow,.sd-c,.oy-mn-c,.ch-sq,.kc,.kt-slot,.ok';
    let tgt = null, tr = null, tz = null, typed = false, synth = {}, fT = 0;
    const hasKb = () => typed || st.bat != null, typing = () => S.typing();
    // Çerçeve bir süre yerinden oynamazsa yavaşça kaybolur; tuşa basılınca animasyonsuz geri gelir
    let idleT = 0; function awake() {
      if (ring.classList.contains('idle')) { ring.classList.add('now'); ring.classList.remove('idle'); if (tgt) grow(tgt, 0); requestAnimationFrame(() => requestAnimationFrame(() => ring.classList.remove('now'))); }
      clearTimeout(idleT); idleT = setTimeout(() => { ring.classList.add('idle'); grow(null, 500); }, 4000);
    }
    // Seçili öğe hafifçe büyür. Kaydırma çubuğu çıkarmasın diye içinde durduğu kutudan taşmaz.
    let big = null; const scaleOf = (e) => parseFloat(getComputedStyle(e).scale) || 1;
    const bare = (e) => { const b = e.getBoundingClientRect(), k = scaleOf(e), w = b.width / k, h = b.height / k; return { left: b.left + (b.width - w) / 2, top: b.top + (b.height - h) / 2, width: w, height: h }; };
    function factor(e) {
      const b = bare(e); let x = Math.min(b.left, innerWidth - b.left - b.width), y = Math.min(b.top, innerHeight - b.top - b.height);
      for (let q = e.parentElement; q && q !== document.body; q = q.parentElement) if (getComputedStyle(q).overflowX !== 'visible') { const a = q.getBoundingClientRect(); x = Math.min(x, b.left - a.left, a.left + q.clientWidth - b.left - b.width); y = Math.min(y, b.top - a.top, a.bottom - b.top - b.height); }
      const m = Math.max(b.width, b.height); return 1 + Math.max(0, Math.min(.12, 14 / m, 2 * x / b.width, 2 * y / b.height));
    }
    function grow(e, ms) {
      if (big === e && ms === undefined) return; const T = document.body.classList.contains('noanim') || ms === 0 ? 'none' : `scale ${ms || 160}ms cubic-bezier(.2,.85,.2,1)`;
      if (big && big !== e) { const o = big; o.style.transition = T; o.style.scale = ''; setTimeout(() => { if (big !== o) o.style.transition = ''; }, (ms || 160) + 60); }
      big = e; if (e) { e.style.transition = T; e.style.scale = factor(e).toFixed(4); }
    }
    function tone() { let c = null; for (let q = tgt.parentElement; q; q = q.parentElement) { const t = getComputedStyle(q).backgroundColor, m = t.match(/[\d.]+/g); if (m && /^color\(/.test(t)) for (let i = 0; i < 3; i++) m[i] *= 255; if (m && /^okl|^la?[bc]h?\(/.test(t)) m[0] = m[1] = m[2] = m[0] * (/^okl/.test(t) ? 255 : 2.55); if (m && (m[3] === undefined || +m[3] > .5)) { c = m; break; } } ring.classList.toggle('acik', !!c && .3 * c[0] + .59 * c[1] + .11 * c[2] > 140); }
    const okEl = (e) => { if (!e.isConnected || e.disabled || e.closest('[inert]')) return false; const b = e.getBoundingClientRect(); return b.width > 5 && b.height > 5 && e.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && !(e.matches('[tabindex]:not(button,a,input,select,textarea,.frow,.sd-c)') && b.width * b.height > innerWidth * innerHeight * .4); };
    const cands = () => { const z = S.scope(); return z ? [...z.querySelectorAll(z.id === 'osk' ? '.ok' : SEL)].filter(okEl) : []; };
    function ringTo(e) { if (e && e !== tgt) awake(); document.body.classList.toggle('tvn', !!e); tgt = e; tz = S.scope(); if (!e) { grow(null); ring.style.display = 'none'; clearInterval(fT); fT = 0; return; } reveal(e); tone(); grow(e); place_(); if (!fT) fT = setInterval(track, 160); }
    // Yalnızca kaydırılabilen kutular kayar; scrollIntoView gizli taşan sayfayı da kaydırıyordu
    function reveal(e) { for (let q = e.parentElement; q && q !== document.body; q = q.parentElement) { const c = getComputedStyle(q), b = e.getBoundingClientRect(), a = q.getBoundingClientRect(); if (/auto|scroll/.test(c.overflowY) && q.scrollHeight > q.clientHeight) q.scrollTop += b.top < a.top + 12 ? b.top - a.top - 12 : b.bottom > a.bottom - 12 ? b.bottom - a.bottom + 12 : 0; if (/auto|scroll/.test(c.overflowX) && q.scrollWidth > q.clientWidth) q.scrollLeft += b.left < a.left + 8 ? b.left - a.left - 8 : b.right > a.right - 8 ? b.right - a.right + 8 : 0; } }
    // Pencere (iletişim kutusu, hızlı menü) kapanınca seçim eski yerine döner
    const mem = new WeakMap();
    function back_(L, z) { const b = z.id !== 'modal' && z.id !== 'osk' && mem.get(z); if (!b || !tz || tz.id !== 'modal') return first(L, z); const x = b.left + b.width / 2, y = b.top + b.height / 2; return L.reduce((m, e) => (far(e, x, y) < far(m, x, y) ? e : m)); }
    function place_() {
      const b = bare(tgt), k = parseFloat(tgt.style.scale) || 1, w = b.width * k, h = b.height * k, x = b.left - (w - b.width) / 2, y = b.top - (h - b.height) / 2, was = ring.style.display === 'block'; tr = b; mem.set(tz, b); if (!was) { ring.style.transition = 'none'; ring.style.display = 'block'; }
      ring.style.borderRadius = getComputedStyle(tgt).borderRadius === '0px' ? '6px' : getComputedStyle(tgt).borderRadius; ring.style.width = w + 'px'; ring.style.height = h + 'px'; ring.style.transform = `translate(${x}px,${y}px)`; if (!was) { void ring.offsetWidth; ring.style.transition = ''; }
    }
    // Ekran yenilenince (Ayarlar gibi) çerçeve aynı yerdeki yeni düğmeye geçer
    function track() {
      const z = S.scope(); if (!z || !tgt) return ringTo(null); if (z !== tz) { const L = cands(); return ringTo(L.length ? back_(L, z) : null); }
      if (!okEl(tgt)) { const L = cands(), x = tr.left + tr.width / 2, y = tr.top + tr.height / 2; L.sort((a, b) => far(a, x, y) - far(b, x, y)); return ringTo(L[0] || null); }
      const b = bare(tgt); if (['left', 'top', 'width', 'height'].some((k) => Math.abs(b[k] - tr[k]) > .6)) place_();
    }
    const far = (e, x, y) => { const b = e.getBoundingClientRect(); return Math.hypot(b.left + b.width / 2 - x, b.top + b.height / 2 - y); };
    function first(L, z) { const a = document.activeElement; if (z.id === 'osk') return L.find((e) => e.dataset.k === 'g') || L[Math.floor(L.length / 2)]; if (L.includes(a)) return a; const M = L.filter((e) => !e.closest('.wt')); return (M.length ? M : L).reduce((m, e) => { const p = e.getBoundingClientRect(), q = m.getBoundingClientRect(); return p.top < q.top - 8 || (Math.abs(p.top - q.top) <= 8 && p.left < q.left) ? e : m; }); }
    function nav(d) {
      awake();
      const L = cands(); if (!L.length) { ringTo(null); return false; } if (typing() && S.scope().id !== 'osk') { const a = document.activeElement; if (L.includes(a)) { tgt = a; tz = S.scope(); } a.blur(); }
      if (!tgt || tz !== S.scope() || !okEl(tgt)) { ringTo(back_(L, S.scope())); return true; }
      if ((d === 'left' || d === 'right') && tgt.matches('select,input[type=range]')) { step(tgt, d === 'right' ? 1 : -1); return true; }
      const c = tgt.getBoundingClientRect(), cx = c.left + c.width / 2, cy = c.top + c.height / 2, h = d === 'left' || d === 'right', sg = d === 'right' || d === 'down' ? 1 : -1; let best = null, bs = 1e9;
      const sp = tgt.closest('.split'), inSide = !!tgt.closest('.side'); // yukarı/aşağı yan menü ile içerik arasında atlamaz
      for (const e of L) { if (e === tgt || e.contains(tgt)) continue; const b = e.getBoundingClientRect(), x = b.left + b.width / 2, y = b.top + b.height / 2, m = h ? (x - cx) * sg : (y - cy) * sg; if (m < 3 && !tgt.contains(e)) continue; if (m < 0) continue; if (!h && sp && sp.contains(e) && !!e.closest('.side') !== inSide) continue; const out = h && sp && !sp.contains(e) ? 6000 : 0;
        const gap = Math.max(0, h ? (sg > 0 ? b.left - c.right : c.left - b.right) : (sg > 0 ? b.top - c.bottom : c.top - b.bottom)), side = Math.max(0, h ? Math.max(b.top - c.bottom, c.top - b.bottom) : Math.max(b.left - c.right, c.left - b.right)), off = h ? Math.abs(y - cy) : Math.abs(x - cx), v = gap + side * 3 + off * .35 + m * .15 + (h && side > 0 ? 220 : 0) + out; if (v < bs) { bs = v; best = e; } }
      if (best && h && sp && !inSide && best.closest('.side')) best = L.find((e) => e.matches('.side .on') && sp.contains(e)) || best; // menüye dönünce açık olan bölüm
      if (best) { ringTo(best); return true; }
      if (!h) { let q = tgt.parentElement; while (q && !(q.scrollHeight > q.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(q).overflowY))) q = q.parentElement; if (q) q.scrollBy({ top: sg * 160 }); else if (d === 'down' && S.site()) { ringTo(null); toSite('show'); } } return true;
    }
    function step(e, n) { if (e.tagName === 'SELECT') { const i = Math.max(0, Math.min(e.options.length - 1, e.selectedIndex + n)); if (i === e.selectedIndex) return; e.selectedIndex = i; } else { const lo = +e.min || 0, hi = e.max === '' ? 100 : +e.max; e.value = Math.max(lo, Math.min(hi, +e.value + n * Math.max(+e.step || 1, (hi - lo) / 20))); } for (const k of ['input', 'change']) e.dispatchEvent(new Event(k, { bubbles: true })); }
    addEventListener('keydown', (e) => { if (e.key === 'Tab' && tgt) ringTo(null); }, true);
    function press() {
      awake();
      if (!tgt || !okEl(tgt)) return false; const z = S.scope(); if (z && z.id === 'osk') { const k = tgt.dataset.k; if (k === '~bs' || k === '~en') synth[k === '~bs' ? 'Backspace' : 'Enter'] = Date.now(); S.osk.press(k); return true; }
      if (tgt.tagName === 'SELECT') { step(tgt, tgt.selectedIndex === tgt.options.length - 1 ? -tgt.selectedIndex : 1); return true; }
      const e = tgt, b = e.getBoundingClientRect(); S.tap(e, b.left + b.width / 2, b.top + (e.matches('.kc') ? Math.min(b.height / 2, 9) : b.height / 2), e.matches('.frow') ? 2 : 1); if (S.isText(e)) setTimeout(kbd, 60); return true;
    }
    // Yazı alanı: klavye yoksa (ya da elde oyun kolu varsa) ekran klavyesi gelir
    function kbd() { if (typing() && !S.osk.on() && (kind === 'kol' || !hasKb())) { S.osk.show(document.activeElement); setTimeout(() => { if (S.osk.on()) ringTo(first(cands(), S.scope())); }, 300); } }
    /* Siteler: çerçeve sayfanın içinde gezer (runtime/webview-preload.js). Yukarı çıkınca pencerenin düğmelerine, aşağı inince siteye geçilir. */
    let siteAt = 0, backT = 0;
    function toSite(k) { const v = S.site(); if (!v) return false; siteAt = Date.now(); try { if (document.activeElement !== v) v.focus(); v.send('hama:nav', k); return true; } catch { return false; } }
    TV.site = (v, m, a) => {
      if (m === 'key') { siteAt = Date.now(); S.awake(); setKind('tus'); ringTo(null); if (!hid) { ptr.style.display = 'none'; } }
      else if (m === 'vol') S.volStep(+a > 0 ? 5 : -5);
      else if (m === 'done') clearTimeout(backT);
      else if (m === 'back') { clearTimeout(backT); if (S.site() === v) siteOut(); }
      else if (m === 'out' && S.site() === v && !v.matches(':fullscreen')) { v.blur(); const L = cands(), y = v.getBoundingClientRect().top; L.sort((p, q) => Math.abs(p.getBoundingClientRect().bottom - y) - Math.abs(q.getBoundingClientRect().bottom - y) || p.getBoundingClientRect().left - q.getBoundingClientRect().left); if (L[0]) ringTo(L[0]); }
    };
    // Tuşlarla gezilirken yeni sayfa açılınca çerçeve kendiliğinden gelir
    TV.siteReady = (v) => { if (kind === 'tus' || kind === 'kol') setTimeout(() => { if (S.site() === v && !fT && !typing() && !menu && ptr.style.display !== 'block') try { v.send('hama:nav', 'show'); } catch { /* sayfa hazır değil */ } }, 700); };
    function siteOut() { const f = S.front(); if (f && !S.siteBack(f)) TV.home(); }
    function goBack() {
      if (S.osk.on()) return S.osk.hide(); if (menu) return side_(false); if (busy) return; if (S.blocked()) return S.pad({ t: 'key', k: 'Escape' }); const f = S.front(); if (!f) return key('back');
      if (typing()) return document.activeElement.blur(); if (!fT && toSite('back')) { clearTimeout(backT); backT = setTimeout(siteOut, 400); return; } if (S.siteBack(f)) return; if (S.escHome(f)) S.pad({ t: 'key', k: 'Escape' }); else TV.home();
    }
    // Video: Tamam durdurur/oynatır, sağ-sol 10 saniye sarar, yukarı-aşağı sestir
    let mvT = 0; const showBar = () => { document.body.classList.add('tvmv'); clearTimeout(mvT); mvT = setTimeout(() => document.body.classList.remove('tvmv'), 2600); };
    addEventListener('pointermove', () => { if (TV.on && S.front() === 'player') showBar(); });
    function vkey(k) { const v = S.front() === 'player' && !S.blocked() && !menu && S.wins().player.querySelector('video'); if (!v) return false; if (k === 'ok') { v.paused ? v.play().catch(() => {}) : v.pause(); } else if (k === 'left' || k === 'right') v.currentTime = Math.max(0, Math.min((v.duration || 1e9) - .5, v.currentTime + (k === 'left' ? -10 : 10))); else if (k === 'up' || k === 'down') S.volStep(k === 'up' ? 5 : -5); else return false; showBar(); return true; }
    // Kumandanın kendi tuşları (Geri, Ana ekran, Menü, Tamam)
    TV.remote = (k) => { if (!TV.on) return; if (S.asleep()) return; S.awake(); if (S.wake()) return; if (k === 'back') goBack(); else if (S.locked()) { if (k === 'ok') lockOk(); } else if (k === 'home') { if (S.osk.on()) S.osk.hide(); key('home'); } else if (k === 'tvmenu') side_(!menu); else if (k === 'ok') { if (menu || (!S.front() && !S.blocked())) key('ok'); else if (!vkey('ok') && !press() && !toSite('ok')) S.pad({ t: 'key', k: 'Enter' }); } };
    function lockOk() { if (S.osk.on() || (tgt && okEl(tgt) && !typing())) return press(); if (!typing()) S.pad({ t: 'key', k: 'Enter' }); setTimeout(kbd, 220); }
    const eat = (e) => { e.preventDefault(); e.stopImmediatePropagation(); };
    addEventListener('keydown', (e) => {
      if (!TV.on) return; const now = Date.now(); if (synth[e.key] && now - synth[e.key] < 700) { synth[e.key] = 0; return; }
      if (e.isTrusted && e.key.length === 1 && e.key !== ' ' && !S.osk.recent()) { typed = true; if (S.osk.on()) S.osk.hide(); }
      if (e.ctrlKey || e.metaKey || e.altKey) return; const d = DIR[e.key];
      if (S.osk.on()) { if (d) { eat(e); nav(d); } else if (e.key === 'Enter' && tgt) { eat(e); if (!e.repeat) press(); } else if (e.key === 'Escape') { eat(e); S.osk.hide(); } return; }
      if (S.locked()) { if (d && !hasKb()) { eat(e); if (typing()) kbd(); else if (!nav(d)) setTimeout(kbd, 220); } else if (e.key === 'Enter' && !hasKb()) { if (!typing()) setTimeout(kbd, 220); else { eat(e); kbd(); } } return; }
      const f = S.front(), over = S.blocked();
      if (menu || (!f && !over)) { const k = KM[e.key]; if (!k) return; eat(e); if (e.repeat && /ok|menu|kill|back/.test(k)) return; setKind('tus'); key(k); return; }
      // Uygulamada ya da bir pencerede
      const T = e.target, txt = typing();
      if (d || e.key === 'Enter' || e.key === ' ') { const q = d || 'ok'; if (f === 'player' && !(q === 'ok' && e.repeat) && vkey(q)) return eat(e); }
      // Site öndeyken odak kabukta kaldıysa tuş siteye gider
      if ((d || e.key === 'Enter') && !fT && !txt && !over && S.site() && toSite(d || 'ok')) { eat(e); setKind('tus'); return; }
      if (d) { if (txt && !(T.tagName === 'INPUT' && /up|down/.test(d))) return; if (!hasKb() || (tgt && fT)) { if (tgt && T.matches && T.matches('.osk')) return; eat(e); setKind('tus'); nav(d); } return; }
      if (e.key === 'Enter' && tgt && fT && !txt) { eat(e); if (!e.repeat) press(); return; }
      if (e.key === 'Enter' && txt && !hasKb() && T.tagName === 'INPUT') { eat(e); kbd(); return; }
      // Esc ana ekrana döner; uygulama Esc'i kendisi kullandıysa karışılmaz
      if (e.key === 'Escape' && f && !over && !e.repeat) setTimeout(() => { if (!e.defaultPrevented && !e.cancelBubble && TV.on && S.front() === f && S.escHome(f) && !(T.closest && T.closest('input,textarea,select,[contenteditable]'))) TV.home(); });
    }, true);
    addEventListener('keydown', (e) => { const d = DIR[e.key]; if (!TV.on || !d || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || S.locked() || menu || (!S.front() && !S.blocked())) return; if (typing() && !(e.target.tagName === 'INPUT' && /up|down/.test(d))) return; if (e.target.matches && e.target.matches('select,input[type=range]') && !fT) return; e.preventDefault(); nav(d); });
    addEventListener('pointerdown', (e) => { if (e.isTrusted && kind !== 'kol' && Date.now() - S.tapped() > 400) ringTo(null); }, true);
    let wl = 0; root.addEventListener('wheel', (e) => { const n = Date.now(); if (n - wl < 130) return; wl = n; setKind('fare'); mv((Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX) > 0 ? 1 : -1, 0); }, { passive: true });
    let P0 = null, swiped = 0;
    root.addEventListener('pointerdown', (e) => { setKind(e.pointerType === 'touch' ? 'dok' : 'fare'); if (e.pointerType === 'touch') P0 = { x: e.clientX, y: e.clientY }; });
    root.addEventListener('pointerup', (e) => { if (!P0) return; const dx = e.clientX - P0.x, dy = e.clientY - P0.y, u = U(); P0 = null; if (Math.max(Math.abs(dx), Math.abs(dy)) < 26) return; swiped = Date.now();
      if (Math.abs(dx) > Math.abs(dy)) { const n = Math.max(1, Math.round(Math.abs(dx) / (18 * u))), L_ = rows[row].items.length; if (e.clientX - dx > innerWidth - 24) return side_(true); const T = Math.max(0, Math.min(L_ - 1, idx[sec][row] + (dx < 0 ? n : -n))); if (T === idx[sec][row]) return bump(Math.sign(dx), 0); idx[sec][row] = T; lay(0); bg(); } else mv(0, dy < 0 ? 1 : -1); });
    root.addEventListener('pointercancel', () => { P0 = null; });
    root.addEventListener('click', (e) => { if (Date.now() - swiped < 350 || busy) return; const b = e.target.closest('.htv-t'); if (!b) return; const r = +b.dataset.r, n = +b.dataset.n, sel = r === row && n === idx[sec][row]; row = r; idx[sec][r] = n; if (!sel) { lay(0); bg(); if (kind === 'dok') return; } open(); });
    addEventListener('resize', () => { if (!TV.on) return; const N = root.querySelectorAll('.htv-t,.htv-lab,.htv-info'); N.forEach((e) => { e.style.transition = 'none'; }); lay(0); requestAnimationFrame(() => N.forEach((e) => { e.style.transition = ''; })); });

    /* ---------- Oyun kolu ----------
       Ana ekranda yön tuşları gezer. Uygulamada yön tuşları çerçeveyi, sol çubuk imleci götürür; A tıklar, X sağ tıklar, sağ çubuk kaydırır,
       B geri gider, Menü hızlı menüyü, Hama tuşu (Xbox/PS) ana ekranı açar. */
    let raf = 0, ps = {}, pt = {}, px = 0, py = 0, lt = 0, down = false, wheelT = 0;
    const pads = () => [...(navigator.getGamepads ? navigator.getGamepads() : [])].filter((g) => g && g.connected);
    function padOn() { if (!raf && pads().length) { lt = performance.now(); raf = requestAnimationFrame(poll); } }
    addEventListener('gamepadconnected', () => { if (TV.on) padOn(); });
    const dz = (v) => (Math.abs(v || 0) < .18 ? 0 : (v - Math.sign(v) * .18) / .82);
    function poll(now) {
      raf = 0; const G = pads(); if (!TV.on || !G.length) { ps = {}; return; } raf = requestAnimationFrame(poll); const dt = Math.min(50, now - lt); lt = now;
      const b = (n) => G.some((g) => g.buttons[n] && g.buttons[n].pressed), ax = (n) => G.reduce((m, g) => (Math.abs(g.axes[n] || 0) > Math.abs(m) ? g.axes[n] : m), 0), app = !menu && (!!S.front() || S.blocked()), lx = dz(ax(0)), ly = dz(ax(1)), dirs = !app;
      const s = { ok: b(0), back: b(1), kill: b(2), y: b(3), lb: b(4), rb: b(5), menu: b(9) || b(8), home: b(16), up: b(12) || (dirs && ly < -.45), down: b(13) || (dirs && ly > .45), left: b(14) || (dirs && lx < -.45), right: b(15) || (dirs && lx > .45) };
      const any = Object.values(s).some(Boolean) || lx || ly || dz(ax(2)) || dz(ax(3)); if (any) { const z = S.asleep(); S.awake(); setKind('kol'); if (S.locked() && (z || (Object.keys(s).some((k) => s[k] && !ps[k]) && S.wake()))) { ps = s; return; } }
      for (const k in s) { const edge = s[k] && !ps[k], arrow = /up|down|left|right/.test(k), rep = s[k] && ps[k] && arrow && now > pt[k]; if (edge) pt[k] = now + 380; else if (rep) pt[k] = now + 120;
        if (!app) { if (edge || rep) key(k); }
        else if (k === 'ok') { if (edge && vkey('ok')) { /* video */ } else if (edge) { if (fT && ptr.style.display !== 'block') { if (S.locked()) lockOk(); else press(); } else if (ptr.style.display !== 'block' && toSite('ok')) { /* site */ } else { down = true; S.pad({ t: 'down', x: px, y: py }); } } else if (!s.ok && ps.ok && down) { down = false; S.pad({ t: 'up', x: px, y: py }); setTimeout(kbd, 60); } }
        else if (edge && k === 'kill') { if (S.osk.on()) { synth.Backspace = Date.now(); S.osk.press('~bs'); } else { const q = fT && tr ? [tr.left + tr.width / 2, tr.top + tr.height / 2] : [px, py]; S.pad({ t: 'down', x: q[0], y: q[1], b: 'right' }); S.pad({ t: 'up', x: q[0], y: q[1], b: 'right' }); } }
        else if (edge && k === 'back') goBack();
        else if (edge && (k === 'menu' || k === 'home') && !S.blocked()) { if (k === 'menu') side_(true); else { if (S.osk.on()) S.osk.hide(); TV.home(); } }
        else if ((edge || rep) && arrow) { if (vkey(k)) { ps[k] = s[k]; continue; } ptr.style.display = 'none'; hid = true; if (!fT && toSite(k)) { /* çerçeve sitede */ } else if (S.locked() && !tgt && !typing()) lockOk(); else nav(k); }
        ps[k] = s[k]; }
      if (app && !busy) {
        // Sol çubuk oynayınca imleç gelir, yön tuşlarına basınca çerçeveye dönülür
        if (lx || ly) { if (ptr.style.display !== 'block') { ptr.style.display = 'block'; if (fT && tr) { px = tr.left + tr.width / 2; py = tr.top + tr.height / 2; } else if (!hid) { px = innerWidth / 2; py = innerHeight / 2; } ringTo(null); lt = now; }
          const v = innerHeight * .00095 * dt, q = (n) => n * Math.abs(n); px = Math.max(1, Math.min(innerWidth - 2, px + q(lx) * v)); py = Math.max(1, Math.min(innerHeight - 2, py + q(ly) * v)); place(); S.pad({ t: 'move', x: px, y: py, d: down }); }
        const wx = dz(ax(2)), wy = dz(ax(3)); if ((wx || wy) && now - wheelT > 30) { wheelT = now; const q = ptr.style.display === 'block' ? [px, py] : [innerWidth / 2, innerHeight / 2]; S.pad({ t: 'wheel', x: q[0], y: q[1], dx: -wx * 46, dy: -wy * 46 }); }
      } else if (ptr.style.display === 'block') ptr.style.display = 'none';
    }
    let hid = false;
    const place = () => { ptr.style.transform = `translate(${px}px,${py}px)`; };
    return TV;
  };
})();
