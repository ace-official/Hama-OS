/* Hama Müzik: albümler, sanatçılar, şarkılar, beğenilenler ve listeler. Çalma kabuktadır (UI.music): pencere kapansa da sürer. */
(function () {
  'use strict';
  const CSS = `
.mz{height:100%;display:flex;flex-direction:column;background:var(--w-bg);color:var(--w-fg);font-size:14px;container-type:inline-size;overflow:hidden;position:relative}
:where(.mz) button{font:inherit;color:inherit;border:0;background:none;cursor:pointer;padding:0}
.mz-m{flex:1;min-height:0;display:flex}
.mz-s{width:196px;flex:none;overflow:auto;padding:12px 10px;border-right:1px solid var(--w-line);display:flex;flex-direction:column;gap:2px}
.mz-s button{display:flex;align-items:center;gap:10px;height:36px;padding:0 10px;border-radius:var(--r);text-align:left;flex:none}
.mz-s button span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;flex:1;min-width:0}.mz-s svg{width:18px;height:18px;flex:none;opacity:.8}
.mz-s button:hover{background:var(--w-field)}.mz-s .on{background:var(--soft-h);color:var(--ink);font-weight:500}
.mz-s h4{margin:14px 10px 4px;font-size:12.5px;font-weight:500;opacity:.7}
.mz-c{flex:1;min-width:0;min-height:0;display:flex;flex-direction:column}
.mz-t{display:flex;align-items:center;gap:8px;padding:12px 18px;flex:none}
.mz-t h2{margin:0 auto 0 0;font-size:20px;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}
.mz-ib{width:34px;height:34px;border-radius:var(--r)!important;display:grid;place-items:center;flex:none}.mz-ib:hover{background:var(--w-field)}.mz-ib svg{width:19px;height:19px}.mz-ib.act{color:var(--ink);background:var(--soft-h)}
.mz-q{width:210px;height:34px;border-radius:var(--r);border:1px solid transparent;background:var(--w-field);color:inherit;font:inherit;padding:0 12px;outline:none;min-width:80px;flex:0 1 auto}.mz-q:focus{border-color:var(--fill)}
.mz-v{flex:1;min-height:0;overflow:auto;padding:0 18px 20px}
.mz-g{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:18px 16px}
.mz-al{text-align:left;min-width:0;display:block;border-radius:var(--r)}.mz-al .cv{width:100%;aspect-ratio:1;border-radius:var(--r);object-fit:cover;display:grid;place-items:center;background:var(--w-field)}
.mz-al:hover .cv{filter:brightness(1.07)}.mz-al b{display:block;font-weight:500;margin-top:8px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.mz-al small{display:block;font-size:12.5px;opacity:.7;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.mz .mnoc{display:grid;place-items:center;background:var(--w-field)}.mz .mnoc svg{width:34%;height:34%;opacity:.45}
.mz-ar .cv{border-radius:50%}.mz-ar b,.mz-ar small{text-align:center}
.mz-h{display:flex;gap:20px;align-items:flex-end;margin:4px 0 18px}.mz-h .cv{width:164px;height:164px;border-radius:var(--r);object-fit:cover;flex:none}
.mz-h h3{margin:0;font-size:26px;font-weight:500;line-height:1.2;overflow-wrap:anywhere}.mz-h p{margin:5px 0 14px;opacity:.75}.mz-h .bt{display:flex;gap:8px;flex-wrap:wrap}
.mz-r{display:grid;grid-template-columns:40px minmax(0,1.4fr) minmax(0,1fr) 34px 52px;align-items:center;gap:12px;height:50px;padding:0 8px;border-radius:var(--r);cursor:default;box-sizing:border-box}
.mz-r:hover,.mz-r:focus-visible{background:var(--w-field)}.mz-r .no{text-align:center;opacity:.65;font-variant-numeric:tabular-nums}
.mz-r .cv{width:38px;height:38px;border-radius:3px;object-fit:cover}.mz-r .x{min-width:0}.mz-r .x b,.mz-r .x span,.mz-r .y{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.mz-r .x b{font-weight:400}.mz-r .x span,.mz-r .y{font-size:12.5px;opacity:.7}.mz-r .du{text-align:right;font-size:12.5px;opacity:.7;font-variant-numeric:tabular-nums}
.mz-r.on b,.mz-r.on .no{color:var(--filt,var(--fill));font-weight:500;opacity:1}
.mz-fv{width:32px;height:32px;display:grid;place-items:center;border-radius:50%;opacity:0}.mz-r:hover .mz-fv,.mz-fv.on,.mz-fv:focus-visible{opacity:1}.mz-fv svg{width:17px;height:17px}.mz-fv.on svg{fill:currentColor}
.mz-e{height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;gap:8px;padding:20px;box-sizing:border-box}.mz-e svg{width:44px;height:44px;opacity:.4}.mz-e b{font-weight:500;font-size:16px}.mz-e p{margin:0;opacity:.7;max-width:340px}.mz-e .bt{display:flex;gap:8px;margin-top:10px;flex-wrap:wrap;justify-content:center}
.mz-p{flex:none;display:grid;grid-template-columns:minmax(0,1fr) minmax(200px,1.5fr) minmax(0,1fr);align-items:center;gap:16px;padding:10px 16px;border-top:1px solid var(--w-line);background:var(--w-card)}
.mz-n{display:flex;align-items:center;gap:12px;min-width:0}.mz-n .cv{width:50px;height:50px;border-radius:3px;object-fit:cover;flex:none}.mz-n div{min-width:0}.mz-n b,.mz-n span{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.mz-n b{font-weight:500}.mz-n div span{font-size:12.5px;opacity:.72}
.mz-k{display:flex;flex-direction:column;align-items:center;gap:4px}.mz-b{display:flex;align-items:center;gap:8px}
.mz-b .pp{width:40px;height:40px;border-radius:50%;background:var(--fill);color:var(--fill-fg);display:grid;place-items:center}.mz-b .pp svg{width:22px;height:22px}
.mz-sk{display:flex;align-items:center;gap:10px;width:100%;font-size:12px;font-variant-numeric:tabular-nums}.mz-sk span{opacity:.7;min-width:34px}.mz-sk span:last-child{text-align:right}
.mz-sk input{flex:1;min-width:0}
.mz-x{display:flex;justify-content:flex-end;gap:4px}.mz-ib[data-a=fav].act{background:none;color:var(--filt,var(--fill))}.mz-ib[data-a=fav].act svg{fill:currentColor}.mz-fv.on{color:var(--filt,var(--fill))}.mz-one{position:relative}.mz-one[data-n]::after{content:attr(data-n);position:absolute;right:5px;bottom:3px;font-size:10px;font-weight:700}
@container (max-width:760px){.mz-m{flex-direction:column}.mz-s{width:auto;flex-direction:row;border-right:0;border-bottom:1px solid var(--w-line);padding:8px 10px;overflow:auto hidden;scrollbar-width:none}.mz-s h4{display:none}.mz-s button span{max-width:130px}.mz-p{grid-template-columns:minmax(0,1fr) auto}.mz-k{grid-column:1/-1;grid-row:2;width:100%}.mz-r{grid-template-columns:40px minmax(0,1fr) 32px 44px}.mz-r .y{display:none}.mz-g{grid-template-columns:repeat(auto-fill,minmax(120px,1fr))}.mz-h .cv{width:110px;height:110px}.mz-h h3{font-size:20px}}
`;
  const S = (p) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;
  const IC = {
    al: S('<rect x="4" y="4" width="16" height="16" rx="2"/><circle cx="12" cy="12" r="3.5"/>'), ar: S('<circle cx="12" cy="8" r="4"/><path d="M4.5 20c1-4 4-5.5 7.5-5.5s6.5 1.5 7.5 5.5"/>'), so: S('<path d="M9 18V6l10-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/>'),
    fv: S('<path d="M12 20s-7.5-4.6-7.5-10A4.2 4.2 0 0 1 12 7.3 4.2 4.2 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z"/>'), pl: S('<path d="M4 6h16M4 12h10M4 18h10M17 14.5v6l4-3z"/>'), plus: S('<path d="M12 5v14M5 12h14"/>'), more: S('<path d="M12 5.5v.01M12 12v.01M12 18.5v.01"/>'), back: S('<path d="m15 6-6 6 6 6"/>'),
    sh: S('<path d="M4 6h3.5l9 12H20M4 18h3.5l2.5-3.300M14 9.300 16.5 6H20M18 4l2 2-2 2M18 16l2 2-2 2"/>'), rp: S('<path d="M5 11V9a3 3 0 0 1 3-3h10M15.5 3.5 18 6l-2.5 2.5M19 13v2a3 3 0 0 1-3 3H6M8.5 20.5 6 18l2.5-2.5"/>'),
    prev: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M6 6h2v12H6zM9.5 12l8.5 6V6z"/></svg>', next: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M16 6h2v12h-2zM6 18l8.5-6L6 6z"/></svg>',
  };
  const ROW = 50;

  window.HamaApps = window.HamaApps || {};
  window.HamaApps.music = function (host, UI) {
    if (!document.getElementById('mz-css')) { const s = document.createElement('style'); s.id = 'mz-css'; s.textContent = CSS; document.head.appendChild(s); }
    const { t, esc, H, I } = UI, MU = UI.music, loc = UI.lang === 'en' ? 'en' : 'tr', D = () => MU.data();
    const cmp = (a, b) => a.localeCompare(b, loc, { numeric: true, sensitivity: 'base' });
    const url = (p) => 'file://' + p.split('/').map(encodeURIComponent).join('/');
    const cv = (c) => (c ? `<img class="cv" loading="lazy" decoding="async" src="${esc(url(c))}" alt="" draggable="false">` : `<span class="cv mnoc">${I.music}</span>`);
    const mm = (s) => { s = Math.max(0, Math.floor(s || 0)); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return (h ? `${h}:${String(m).padStart(2, '0')}` : m) + ':' + String(s % 60).padStart(2, '0'); };
    const en = UI.lang === 'en', cnt = (n) => (en ? `${n} song${n === 1 ? '' : 's'}` : `${n} şarkı`), long = (s) => { const m = Math.round(s / 60); return m >= 60 ? `${Math.floor(m / 60)} ${en ? 'h' : 'sa'} ${m % 60} ${en ? 'min' : 'dk'}` : `${Math.max(1, m)} ${en ? 'min' : 'dk'}`; };
    let tab = (() => { try { return localStorage.getItem('hama:muzik:tab') || 'al'; } catch { return 'al'; } })(), sub = null, q = '', albums = new Map(), artists = new Map(), songs = [], rows = [], rowOpt = {}, scroll = {};
    host.innerHTML = `<div class="mz"><div class="mz-m"><nav class="mz-s"></nav><div class="mz-c"><div class="mz-t"><button class="mz-ib" data-a="back" aria-label="${esc(t('Geri'))}">${IC.back}</button><h2 class="notr"></h2><input class="mz-q notr" type="search" placeholder="${esc(t('Müzikte ara'))}" aria-label="${esc(t('Müzikte ara'))}"><button class="mz-ib" data-a="menu" aria-label="${esc(t('Menü'))}">${IC.more}</button></div><div class="mz-v notr"></div></div></div><div class="mz-p" hidden></div></div>`;
    const root = host.firstElementChild, nav = root.querySelector('.mz-s'), vw = root.querySelector('.mz-v'), h2 = root.querySelector('h2'), bar = root.querySelector('.mz-p'), qi = root.querySelector('.mz-q');

    function index() {
      albums = new Map(); artists = new Map(); const L = MU.list(), same = new Map(); // aynı ad ve aynı kapak: klasörü farklı olsa da tek albüm
      for (const x of L) {
        if (x.al) { const k = x.al + '\u0001' + (x.aa || x.p.replace(/\/[^/]+$/, '')); const ck = !x.aa && x.c && x.al + x.c; let A = albums.get(k) || (ck && same.get(ck)); if (!A) albums.set(k, A = { k, n: x.al, L: [], c: '', y: 0, as: new Set(), aa: x.aa }); A.L.push(x); if (!A.c) A.c = x.c; if (ck && !same.has(ck)) same.set(ck, A); A.y = A.y || x.y; if (x.a) A.as.add(x.a); }
        const a = x.aa || x.a; if (a) { let R = artists.get(a); if (!R) artists.set(a, R = { n: a, L: [], c: '' }); R.L.push(x); if (!R.c) R.c = x.c; }
      }
      const tr = (a, b) => a.d - b.d || a.n - b.n || cmp(a.t, b.t);
      for (const A of albums.values()) { A.L.sort(tr); if (A.c) A.L.forEach((x) => { if (!x.c) x.c = A.c; }); A.a = A.aa || (A.as.size > 1 ? t('Çeşitli sanatçılar') : [...A.as][0] || t('Bilinmeyen sanatçı')); }
      for (const R of artists.values()) R.L.sort((a, b) => cmp(a.al || '\uffff', b.al || '\uffff') || tr(a, b));
      songs = L.slice().sort((a, b) => cmp(a.t, b.t));
    }
    const get = (p) => MU.lib().get(p), known = (L) => L.map(get).filter(Boolean);
    const hit = (x, k) => [x.t, x.a, x.aa, x.al].some((s) => s && s.toLocaleLowerCase(loc).includes(k));

    function drawNav() {
      const T = [['al', 'Albümler', IC.al], ['ar', 'Sanatçılar', IC.ar], ['so', 'Şarkılar', IC.so], ['fv', 'Beğenilenler', IC.fv]], c = sub ? sub.k : tab;
      nav.innerHTML = T.map(([k, n, i]) => `<button data-tab="${k}" class="${tab === k ? 'on' : ''}">${i}<span>${esc(t(n))}</span></button>`).join('') + `<h4>${esc(t('Listeler'))}</h4>` + D().pl.map((p) => `<button class="notr${tab === 'pl:' + p.id ? ' on' : ''}" data-tab="pl:${esc(p.id)}">${IC.pl}<span>${esc(p.n)}</span></button>`).join('') + `<button data-a="newpl">${IC.plus}<span>${esc(t('Yeni liste'))}</span></button>`;
    }
    const card = (c, n, s, attr, ar) => `<button class="mz-al${ar ? ' mz-ar' : ''}" ${attr}>${cv(c)}<b>${esc(n)}</b><small>${esc(s)}</small></button>`;
    const head = (c, n, s, L, ar) => `<div class="mz-h">${cv(c)}<div><h3>${esc(n)}</h3><p>${esc(s)}</p><div class="bt"><button class="sbtn" data-a="play"${L.length ? '' : ' disabled'}>${esc(t('Çal'))}</button><button class="sbtn ghost" data-a="shuf"${L.length ? '' : ' disabled'}>${esc(t('Karışık çal'))}</button></div></div></div>`;
    const empty = (b, p, btn = '') => `<div class="mz-e">${IC.so}<b>${esc(t(b))}</b><p>${esc(t(p))}</p>${btn ? `<div class="bt">${btn}</div>` : ''}</div>`;
    // Uzun listelerde yalnızca görünen satırlar çizilir
    function list(L, o = {}) { rows = L; rowOpt = o; return `<div class="mz-ls" style="height:${L.length * ROW}px;position:relative"></div>`; }
    function paint() {
      const ls = vw.querySelector('.mz-ls'); if (!ls) return; const top = ls.offsetTop - vw.offsetTop, a = Math.max(0, Math.floor((vw.scrollTop - top) / ROW) - 6), b = Math.min(rows.length, Math.ceil((vw.scrollTop - top + vw.clientHeight) / ROW) + 6), c = MU.cur(), fv = new Set(D().fav), key = `${a}-${b}-${c && c.p}-${D().fav.length}-${D().i}`;
      if (ls._k === key && ls._r === rows) return; ls._k = key; ls._r = rows; const foc = document.activeElement && document.activeElement.dataset && ls.contains(document.activeElement) ? document.activeElement.dataset.i : null;
      ls.innerHTML = rows.slice(a, b).map((x, j) => { const i = a + j, on = rowOpt.queue ? i === D().i : c && c.p === x.p; return `<div class="mz-r${on ? ' on' : ''}" tabindex="0" data-i="${i}" style="position:absolute;left:0;right:0;top:${i * ROW}px">${rowOpt.num ? `<span class="no">${x.n || i + 1}</span>` : cv(x.c)}<div class="x"><b>${esc(x.t)}</b><span>${esc(x.a || t('Bilinmeyen sanatçı'))}</span></div><span class="y">${esc(rowOpt.num ? '' : x.al || '')}</span><button class="mz-fv${fv.has(x.p) ? ' on' : ''}" data-fv aria-label="${esc(t('Beğen'))}" aria-pressed="${fv.has(x.p)}">${IC.fv}</button><span class="du">${x.dur ? mm(x.dur) : ''}</span></div>`; }).join('');
      if (foc != null) { const e = ls.querySelector(`[data-i="${foc}"]`); if (e) e.focus({ preventScroll: true }); }
    }
    function draw(keep) {
      const st0 = vw.scrollTop; drawNav(); rows = []; root.querySelector('[data-a=back]').style.display = sub ? '' : 'none'; let h = '', title = '';
      const k = q.toLocaleLowerCase(loc);
      if (!MU.ready()) { const p = MU.prog(); h2.textContent = ''; vw.innerHTML = `<div class="mz-e"><p>${esc(t('Müziklerin taranıyor…'))}${p && p.total > 50 ? ` ${p.done}/${p.total}` : ''}</p></div>`; return drawBar(); }
      if (sub && sub.t === 'q') { title = t('Çalma sırası'); const L = D().q.map((p) => get(p) || { p, t: p.split('/').pop(), a: '', al: '', c: '', dur: 0, n: 0 }); h = L.length ? list(L, { queue: 1 }) : empty('Sıra boş', 'Bir albüm ya da şarkı çalınca burada görünür.'); }
      else if (q) {
        title = t('Arama sonuçları'); const L = songs.filter((x) => hit(x, k)), A = [...albums.values()].filter((x) => x.n.toLocaleLowerCase(loc).includes(k) || x.a.toLocaleLowerCase(loc).includes(k)).sort((a, b) => cmp(a.n, b.n)).slice(0, 12);
        h = A.length || L.length ? (A.length ? `<div class="mz-g" style="margin-bottom:18px">${A.map((x) => card(x.c, x.n, x.a, `data-al="${esc(x.k)}"`)).join('')}</div>` : '') + list(L) : empty('Sonuç yok', 'Başka bir ad dene.');
      } else if (!MU.list().length && !/^pl:/.test(tab)) h = empty('Henüz müzik yok', 'Şarkılarını Müzik klasörüne koy ya da başka bir klasör ekle.', `<button class="sbtn ghost" data-a="open">${esc(t('Müzik klasörünü aç'))}</button><button class="sbtn" data-a="adddir">${esc(t('Klasör ekle'))}</button>`);
      else if (sub && sub.t === 'al' && albums.has(sub.k)) { const A = albums.get(sub.k); title = t('Albüm'); h = head(A.c, A.n, [A.a, A.y || '', cnt(A.L.length), long(A.L.reduce((s, x) => s + x.dur, 0))].filter(Boolean).join(' · '), A.L) + list(A.L, { num: 1 }); }
      else if (sub && sub.t === 'ar' && artists.has(sub.k)) { const R = artists.get(sub.k), A = [...albums.values()].filter((x) => x.L.some((y) => (y.aa || y.a) === R.n)).sort((a, b) => b.y - a.y || cmp(a.n, b.n)); title = t('Sanatçı'); h = head(R.c, R.n, cnt(R.L.length), R.L, 1) + (A.length ? `<div class="mz-g" style="margin-bottom:18px">${A.map((x) => card(x.c, x.n, x.y || x.a, `data-al="${esc(x.k)}"`)).join('')}</div>` : '') + list(R.L); }
      else if (/^pl:/.test(tab)) { const P = D().pl.find((x) => x.id === tab.slice(3)); if (!P) { tab = 'al'; return draw(); } const L = known(P.p); title = t('Liste'); h = head((L.find((x) => x.c) || {}).c, P.n, cnt(L.length) + (L.length ? ' · ' + long(L.reduce((s, x) => s + x.dur, 0)) : ''), L) + (L.length ? list(L, { pl: P }) : `<p style="opacity:.7">${esc(t('Bir şarkıya sağ tıklayıp bu listeye ekle.'))}</p>`); }
      else if (tab === 'fv') { const L = known(D().fav); title = t('Beğenilenler'); h = L.length ? list(L) : empty('Beğenilen şarkı yok', 'Şarkının yanındaki kalbe basınca burada toplanır.'); }
      else if (tab === 'ar') { title = t('Sanatçılar'); h = `<div class="mz-g">${[...artists.values()].sort((a, b) => cmp(a.n, b.n)).map((x) => card(x.c, x.n, cnt(x.L.length), `data-ar="${esc(x.n)}"`, 1)).join('')}</div>`; }
      else if (tab === 'so' || !albums.size) { title = t('Şarkılar'); h = list(songs); }
      else { title = t('Albümler'); h = `<div class="mz-g">${[...albums.values()].sort((a, b) => cmp(a.n, b.n)).map((x) => card(x.c, x.n, x.a, `data-al="${esc(x.k)}"`)).join('')}</div>`; }
      h2.textContent = title; vw.innerHTML = h; vw.scrollTop = keep ? st0 : 0; paint(); drawBar();
    }
    let seeking = false;
    function drawBar() {
      const c = MU.cur(); bar.hidden = !c; bar.style.display = c ? '' : 'none'; if (!c) return; const on = MU.playing(), d = D(), k = [c.p, on, d.shuf, d.rep, sub && sub.t === 'q', c.t, d.fav.includes(c.p)].join('|');
      if (bar._k !== k) {
        bar._k = k; const foc = bar.contains(document.activeElement) && document.activeElement.dataset.a;
        bar.innerHTML = `<div class="mz-n notr">${cv(c.c)}<div><b>${esc(c.t)}</b><span>${esc([c.a, c.al].filter(Boolean).join(' · ') || t('Bilinmeyen sanatçı'))}</span></div></div>
          <div class="mz-k"><div class="mz-b"><button class="mz-ib${d.shuf ? ' act' : ''}" data-a="bshuf" aria-pressed="${d.shuf}" title="${esc(t('Karışık çal'))}" aria-label="${esc(t('Karışık çal'))}">${IC.sh}</button><button class="mz-ib" data-a="prev" aria-label="${esc(t('Önceki'))}">${IC.prev}</button><button class="pp" data-a="toggle" aria-label="${esc(t(on ? 'Duraklat' : 'Çal'))}">${on ? I.pause : I.play}</button><button class="mz-ib" data-a="next" aria-label="${esc(t('Sonraki'))}">${IC.next}</button><button class="mz-ib mz-one${d.rep ? ' act' : ''}" data-a="rep"${d.rep === 2 ? ' data-n="1"' : ''} title="${esc(t(['Tekrar kapalı', 'Tümünü tekrarla', 'Şarkıyı tekrarla'][d.rep]))}" aria-label="${esc(t(['Tekrar kapalı', 'Tümünü tekrarla', 'Şarkıyı tekrarla'][d.rep]))}">${IC.rp}</button></div>
          <div class="mz-sk notr"><span></span><input type="range" min="0" max="1000" value="0" aria-label="${esc(t('Konum'))}"><span></span></div></div>
          <div class="mz-x"><button class="mz-ib${d.fav.includes(c.p) ? ' act' : ''}" data-a="fav" aria-pressed="${d.fav.includes(c.p)}" title="${esc(t('Beğen'))}" aria-label="${esc(t('Beğen'))}">${IC.fv}</button><button class="mz-ib${sub && sub.t === 'q' ? ' act' : ''}" data-a="queue" title="${esc(t('Çalma sırası'))}" aria-label="${esc(t('Çalma sırası'))}">${IC.pl}</button></div>`;
        const r = bar.querySelector('input'); r.oninput = () => { seeking = true; const T = MU.time(), v = r.value / 1000 * T.d; r.style.setProperty('--v', r.value / 10 + '%'); bar.querySelector('.mz-sk span').textContent = mm(v); }; r.onchange = () => { const T = MU.time(); seeking = false; if (T.d) MU.seek(r.value / 1000 * T.d); };
        if (foc) { const e = bar.querySelector(`[data-a="${foc}"]`); if (e) e.focus(); }
      }
      time();
    }
    function time() { if (seeking || bar.hidden) return; const s = bar.querySelector('.mz-sk'); if (!s) return; const T = MU.time(), v = T.d ? Math.min(1000, T.t / T.d * 1000) : 0, r = s.querySelector('input'); r.value = v; r.style.setProperty('--v', v / 10 + '%'); s.firstElementChild.textContent = mm(T.t); s.lastElementChild.textContent = mm(T.d); }

    const ps = (L) => L.map((x) => x.p), nowL = () => rows.length ? rows : songs;
    const newPl = (add) => UI.ask(t('Yeni liste'), t('Listenin adı'), '', (n) => { const P = { id: Date.now().toString(36), n: n.slice(0, 80), p: add || [] }; D().pl.push(P); MU.save(); if (!add) { tab = 'pl:' + P.id; sub = null; draw(); } else UI.hint(`${P.n}: ${t('eklendi')}`); });
    const addTo = (P, L) => { const s = new Set(P.p); L.forEach((p) => { if (!s.has(p)) P.p.push(p); }); MU.save(); UI.hint(`${P.n}: ${t('eklendi')}`); };
    const plMenu = (x, y, L) => UI.ctxMenu(x, y, [...D().pl.map((P) => [esc(P.n), () => addTo(P, L)]), [esc(t('Yeni liste')) + '…', () => newPl(L)]]);
    const menu = (x, y, L, i) => {
      const it = [];
      if (rowOpt.queue && i != null) { it.push([esc(t('Çal')), () => MU.jump(i)]); if (i !== D().i) it.push([esc(t('Sıradan çıkar')), () => MU.drop(i)]); } else it.push([esc(t('Çal')), () => (i != null ? MU.play(ps(rows), i, false) : MU.play(L, 0, false))], [esc(t('Sonra çal')), () => { MU.add(L, true); UI.hint(t('Sıraya eklendi')); }], [esc(t('Sıraya ekle')), () => { MU.add(L); UI.hint(t('Sıraya eklendi')); }]);
      it.push([esc(t('Listeye ekle')) + '…', () => setTimeout(() => plMenu(x, y, L))]);
      if (rowOpt.pl && i != null) it.push([esc(t('Listeden çıkar')), () => { const P = rowOpt.pl; P.p = P.p.filter((p) => p !== L[0]); MU.save(); }]);
      if (L.length === 1) it.push([esc(t('Klasörde göster')), () => UI.showFolder(L[0].replace(/\/[^/]+$/, ''))]);
      UI.ctxMenu(x, y, it);
    };
    async function addDir() { const r = await UI.pickFiles({ folder: true }); if (!r || !r[0]) return; const d = r[0]; if (!D().dirs.includes(d)) D().dirs.push(d); D().noMain = false; MU.save(); await MU.scan(); UI.hint(cnt(MU.list().length)); }

    root.addEventListener('click', async (e) => {
      const r = e.target.closest('.mz-r'), b = e.target.closest('button');
      if (r && b && b.hasAttribute('data-fv')) { MU.fav(rows[+r.dataset.i].p); return; }
      if (!b) return; const a = b.dataset.a;
      if (b.dataset.tab) { tab = b.dataset.tab; sub = null; q = ''; qi.value = ''; try { localStorage.setItem('hama:muzik:tab', tab); } catch {} draw(); return; }
      if (b.dataset.al != null) { scroll.top = vw.scrollTop; sub = { t: 'al', k: b.dataset.al, up: sub, q }; q = ''; draw(); return; } if (b.dataset.ar != null) { scroll.top = vw.scrollTop; sub = { t: 'ar', k: b.dataset.ar, up: sub, q }; q = ''; draw(); return; }
      if (a === 'back') { const s = sub; sub = s && s.up || null; q = (s && s.q) || ''; qi.value = q; draw(); if (!sub && scroll.top) { vw.scrollTop = scroll.top; paint(); } } else if (a === 'play') MU.play(ps(rows), 0, false); else if (a === 'shuf') MU.play(ps(rows), Math.floor(Math.random() * rows.length), true);
      else if (a === 'toggle') MU.toggle(); else if (a === 'next') MU.next(); else if (a === 'prev') MU.prev(); else if (a === 'bshuf') MU.shuffle(); else if (a === 'rep') MU.repeat(); else if (a === 'fav') MU.fav(MU.cur().p);
      else if (a === 'queue') { if (sub && sub.t === 'q') sub = sub.up || null; else sub = { t: 'q', up: sub, q }; q = sub ? '' : q; qi.value = q; draw(); if (sub && sub.t === 'q') { vw.scrollTop = Math.max(0, D().i * ROW - 120); paint(); } }
      else if (a === 'newpl') newPl(); else if (a === 'adddir') addDir(); else if (a === 'open') { const d = await H.userDirs(); UI.showFolder(d.music); }
      else if (a === 'menu') {
        const z = b.getBoundingClientRect(), P = /^pl:/.test(tab) && !sub && D().pl.find((x) => x.id === tab.slice(3)), it = [];
        if (P) it.push([esc(t('Listeyi yeniden adlandır')), () => UI.ask(t('Listeyi yeniden adlandır'), t('Listenin adı'), P.n, (n) => { P.n = n.slice(0, 80); MU.save(); })], [esc(t('Listeyi sil')), async () => { if (await UI.confirm(t('Liste silinsin mi?'), t('Şarkı dosyaların silinmez.'), t('Sil'))) { D().pl = D().pl.filter((x) => x !== P); tab = 'al'; MU.save(); draw(); } }]);
        it.push([esc(t('Klasör ekle')) + '…', addDir], ...D().dirs.map((d) => [`${esc(t('Klasörü çıkar'))}: ${esc(d.split('/').pop())}`, async () => { D().dirs = D().dirs.filter((x) => x !== d); MU.save(); await MU.scan(); }]), [esc(t('Yeniden tara')), async () => { await MU.scan(); UI.hint(cnt(MU.list().length)); }]);
        UI.ctxMenu(z.right - 200, z.bottom + 4, it);
      }
    });
    const start = (r) => { const i = +r.dataset.i; if (rowOpt.queue) MU.jump(i); else MU.play(ps(rows), i, false); };
    root.addEventListener('dblclick', (e) => { const r = e.target.closest('.mz-r'); if (r && !e.target.closest('button')) start(r); });
    root.addEventListener('contextmenu', (e) => { const r = e.target.closest('.mz-r'), al = e.target.closest('[data-al]'), ar = e.target.closest('[data-ar]'); if (!r && !al && !ar) return; e.preventDefault(); e.stopPropagation(); if (r) { const i = +r.dataset.i; menu(e.clientX, e.clientY, [rows[i].p], i); } else menu(e.clientX, e.clientY, ps(al ? albums.get(al.dataset.al).L : artists.get(ar.dataset.ar).L)); });
    const keys = (e) => {
      if (!root.contains(e.target) && !(e.target === document.body && UI.front())) return; if (e.target.matches('input')) { if (e.key === 'Escape' && e.target === qi && q) { e.stopPropagation(); qi.value = q = ''; draw(); } return; } if (e.altKey || e.metaKey) return;
      if (e.ctrlKey) { if (/^f$/i.test(e.key)) { e.preventDefault(); qi.focus(); qi.select(); } return; }
      const r = e.target.closest && e.target.closest('.mz-r');
      if (e.key === ' ' && !e.target.closest('button')) { e.preventDefault(); MU.toggle(); } else if (e.key === 'Enter' && r) { e.preventDefault(); start(r); } else if (r && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
        e.preventDefault(); const i = Math.max(0, Math.min(rows.length - 1, +r.dataset.i + (e.key === 'ArrowDown' ? 1 : -1))), ls = vw.querySelector('.mz-ls'), top = ls.offsetTop - vw.offsetTop + i * ROW; if (top < vw.scrollTop) vw.scrollTop = top; else if (top + ROW > vw.scrollTop + vw.clientHeight) vw.scrollTop = top + ROW - vw.clientHeight; paint(); const n = ls.querySelector(`[data-i="${i}"]`); if (n) n.focus({ preventScroll: true });
      } else if (e.key === 'F5') { e.preventDefault(); MU.scan(); }
    };
    document.addEventListener('keydown', keys);
    vw.addEventListener('scroll', paint, { passive: true }); const ro = new ResizeObserver(() => paint()); ro.observe(vw);
    qi.oninput = () => { q = qi.value.trim(); if (sub) sub = null; draw(); };
    const off = MU.on((k) => {
      if (k === 'time') return time(); if (k === 'prog') { if (!MU.ready()) draw(); return; }
      if (k === 'lib') { index(); return draw(true); } if (k === 'data' || (k === 'track' && sub && sub.t === 'q')) return draw(true); paint(); drawBar();
    });
    UI.onClose(() => { off(); ro.disconnect(); document.removeEventListener('keydown', keys); });
    index(); draw(); MU.scan();
  };
})();
