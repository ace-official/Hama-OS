/* Hama Takvim: ay, hafta ve liste görünümü, etkinlik düzenleme, .ics içe/dışa aktarma.
   Etkinlikler ve hatırlatmalar kabukta (UI.cal): pencere kapalıyken de hatırlatır. Tekrar hesabı lib/takvim-core.js'te. */
(function () {
  'use strict';
  const CSS = `
.tv{height:100%;display:flex;flex-direction:column;background:var(--w-bg);color:var(--w-fg);font-size:14px;position:relative;overflow:hidden;container-type:inline-size;outline:none}
body[data-theme=koyu] .tv input,body[data-theme=koyu] .tv select{color-scheme:dark}
:where(.tv) button{font:inherit;color:inherit;cursor:pointer}
.tv-bar{display:flex;align-items:center;gap:8px;padding:12px 16px 10px;flex:none}
.tv-bar h2{margin:0 auto 0 6px;font-size:20px;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}
.tv-ib{width:34px;height:34px;border-radius:var(--r);border:0;background:none;display:grid;place-items:center;flex:none}
.tv-ib:hover{background:var(--w-field)}.tv-ib svg{width:18px;height:18px}
.tv-tb{height:34px;padding:0 14px;border-radius:var(--r);border:1px solid var(--w-line);background:var(--w-card);flex:none}
.tv-tb:hover{background:var(--w-field)}
.tv-add{height:34px;padding:0 14px 0 10px;border-radius:var(--r);border:0;background:var(--fill);color:var(--fill-fg)!important;display:flex;align-items:center;gap:6px;flex:none}.tv-add svg{width:17px;height:17px}
.tv-main{flex:1;min-height:0;display:flex;border-top:1px solid var(--w-line)}
.tv-view{flex:1;min-width:0;min-height:0;display:flex;flex-direction:column}
.tv-side{width:270px;flex:none;border-left:1px solid var(--w-line);display:flex;flex-direction:column;overflow:auto;padding:16px}
.tv-side h3{margin:0 0 12px;font-size:15px;font-weight:500}
.tv-wd{display:grid;grid-template-columns:repeat(7,1fr);flex:none;border-bottom:1px solid var(--w-line)}
.tv-wd span{padding:7px 9px;font-size:12px;opacity:.7}
.tv-grid{flex:1;min-height:0;display:grid;grid-template-columns:repeat(7,minmax(0,1fr));grid-auto-rows:minmax(0,1fr)}
.tv-day{border-right:1px solid var(--w-line);border-bottom:1px solid var(--w-line);padding:5px 5px 2px;overflow:hidden;display:flex;flex-direction:column;gap:2px;cursor:default;min-width:0}
.tv-day:nth-child(7n){border-right:0}.tv-day.o .n{opacity:.4}
.tv-day .n{width:24px;height:24px;border-radius:50%;display:grid;place-items:center;font-size:12.5px;font-variant-numeric:tabular-nums;flex:none}
.tv-day.t .n{background:var(--fill);color:var(--fill-fg);font-weight:600;opacity:1}
.tv-day.s{background:color-mix(in srgb,var(--fill) 10%,transparent)}
.tv-ch{display:flex;gap:5px;align-items:center;height:20px;border:0;border-radius:4px;padding:0 6px;font-size:12px!important;text-align:left;background:color-mix(in srgb,var(--c) 22%,var(--w-card));flex:none;min-width:0;width:100%}
.tv-ch:hover{background:color-mix(in srgb,var(--c) 34%,var(--w-card))}
.tv-ch b{font-weight:400;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;flex:1;min-width:0}.tv-ch i{font-style:normal;opacity:.7;font-variant-numeric:tabular-nums;font-size:11px;flex:none}
.tv-more{font-size:11.5px;opacity:.7;padding:0 6px;line-height:15px}
.tv-dots{display:none;gap:3px;justify-content:center}.tv-dots i{width:5px;height:5px;border-radius:50%;background:var(--c)}
.tv-ev{display:flex;gap:10px;width:100%;border:0;background:none;text-align:left;padding:8px;border-radius:var(--r);align-items:stretch}
.tv-ev:hover{background:var(--w-field)}.tv-ev::before{content:"";width:4px;border-radius:2px;background:var(--c);flex:none}
.tv-ev div{min-width:0;flex:1}.tv-ev b{display:block;font-weight:500;overflow-wrap:anywhere}.tv-ev span{display:block;font-size:12.5px;opacity:.72;overflow-wrap:anywhere}
.tv-ev.past{opacity:.6}
.tv-none{opacity:.6;padding:6px 8px}
.tv-wk{flex:1;min-height:0;display:flex;flex-direction:column}
.tv-wh{display:grid;grid-template-columns:52px repeat(7,minmax(0,1fr));flex:none;border-bottom:1px solid var(--w-line);scrollbar-gutter:stable;overflow:hidden auto;max-height:130px}
.tv-wh>div{padding:6px 3px;min-width:0;display:flex;flex-direction:column;gap:2px;border-left:1px solid var(--w-line)}.tv-wh>div:first-child{border:0}
.tv-wh .h{display:flex;align-items:center;gap:5px;justify-content:center;font-size:12px;border:0;background:none;padding:0 0 3px}
.tv-wh .h em{font-style:normal;opacity:.7}.tv-wh .h b{font-size:15px;font-weight:500;width:27px;height:27px;border-radius:50%;display:grid;place-items:center}
.tv-wh .t b{background:var(--fill);color:var(--fill-fg)}
.tv-ws{flex:1;min-height:0;overflow:hidden auto;scrollbar-gutter:stable}
.tv-wb{display:grid;grid-template-columns:52px repeat(7,minmax(0,1fr));height:1104px;position:relative}
.tv-wb>div{position:relative;border-left:1px solid var(--w-line);background:repeating-linear-gradient(var(--w-line) 0 1px,transparent 1px 46px)}
.tv-wb>.hr{border:0;background:none;font-size:11px;font-variant-numeric:tabular-nums}.hr span{position:absolute;right:7px;transform:translateY(-50%);opacity:.65}
.tv-bk{position:absolute;border:0;border-left:3px solid var(--c);border-radius:4px;background:color-mix(in srgb,var(--c) 24%,var(--w-card));text-align:left;padding:2px 5px;overflow:hidden;font-size:12px!important;line-height:1.25;display:block}
.tv-bk:hover{background:color-mix(in srgb,var(--c) 36%,var(--w-card))}.tv-bk b{font-weight:500;display:block;overflow:hidden;text-overflow:ellipsis}.tv-bk span{opacity:.75;font-size:11px}
.tv-now{position:absolute;left:0;right:0;height:2px;background:#E5484D;z-index:2;pointer-events:none}.tv-now::before{content:"";position:absolute;left:-4px;top:-3px;width:8px;height:8px;border-radius:50%;background:#E5484D}
.tv-li{flex:1;min-height:0;overflow:auto;padding:14px 20px 24px}.tv-li>*{max-width:720px;margin-inline:auto}
.tv-li h4{margin:18px auto 4px;font-size:13px;font-weight:500;opacity:.8;padding:0 8px}.tv-li h4.t{color:var(--ink);opacity:1}
.tv-in{width:100%;height:38px;border-radius:var(--r);border:1px solid transparent;background:var(--w-field);color:inherit;font:inherit;padding:0 12px;box-sizing:border-box;outline:none;min-width:0}
textarea.tv-in{height:76px;padding:9px 12px;resize:none}.tv-in:focus{border-color:var(--fill)}
.tv-li .tv-in{display:block}
.tv-sh{position:absolute;inset:0;background:rgba(10,6,20,.4);display:flex;align-items:center;justify-content:center;z-index:5;padding:14px}
.tv-dl{width:min(440px,100%);max-height:100%;overflow:auto;background:var(--w-card);border-radius:calc(var(--r) + 4px);box-shadow:0 18px 48px rgba(10,6,20,.3);padding:20px 22px;box-sizing:border-box}
.tv-dl h3{margin:0 0 14px;font-size:18px;font-weight:500}
.tv-f{display:grid;grid-template-columns:104px minmax(0,1fr);gap:9px 12px;align-items:center;margin-top:12px}.tv-f>label{opacity:.8}
.tv-2{display:flex;gap:8px}.tv-2 [data-time]{width:92px;flex:none;text-align:center;font-variant-numeric:tabular-nums}.tv-db{text-align:left}.tv-db:hover{background:color-mix(in srgb,var(--w-fg) 8%,var(--w-field))}.tv-db.z{color:color-mix(in srgb,currentColor 60%,transparent)}
.tv-pk{position:fixed;z-index:9;width:252px;background:var(--w-card);border:1px solid var(--w-line);border-radius:var(--r);box-shadow:0 12px 30px rgba(10,6,20,.3);padding:10px;box-sizing:border-box}.tv-ph{display:flex;align-items:center}.tv-ph b{flex:1;text-align:center;font-weight:500}
.tv-pg{display:grid;grid-template-columns:repeat(7,1fr);text-align:center;font-size:13px;margin-top:4px}.tv-pg span{font-size:11px;opacity:.65;padding:4px 0}.tv-pg button{height:30px;border:0;border-radius:6px;background:none;font-size:13px}.tv-pg button:hover{background:var(--w-field)}.tv-pg .o{opacity:.4}.tv-pg .t{box-shadow:inset 0 0 0 1px var(--fill)}.tv-pg .on{background:var(--fill)!important;color:var(--fill-fg)}.tv-pz{width:100%;height:32px;margin-top:6px;border:0;border-radius:6px;background:none}.tv-pz:hover{background:var(--w-field)}
.tv-days{display:flex;gap:5px;flex-wrap:wrap}.tv-days button{width:34px;height:34px;border-radius:50%;border:0;background:var(--w-field);font-size:12px}.tv-days .on{background:var(--fill);color:var(--fill-fg)}
.tv-cs{display:flex;gap:8px}.tv-cs button{width:26px;height:26px;border-radius:50%;border:0;background:var(--c)}.tv-cs .on{box-shadow:0 0 0 2px var(--w-card),0 0 0 4px var(--c)}
.tv-bt{display:flex;gap:8px;justify-content:flex-end;margin:14px -22px -20px;padding:12px 22px 16px;position:sticky;bottom:-20px;background:var(--w-card)}.tv-bt .del{margin-right:auto}
.tv-er{color:#C9372C;font-size:13px;margin:8px 0 0;min-height:0}body[data-theme=koyu] .tv-er{color:#FF8A80}
@container (max-width:820px){.tv-main{flex-direction:column}.tv-side{width:auto;border-left:0;border-top:1px solid var(--w-line);flex:0 0 36%;padding:12px 14px}.tv-add span{display:none}.tv-add{padding:0 9px}}
@container (max-width:600px){.tv-day{align-items:center;padding:4px 0}.tv-ch,.tv-more{display:none}.tv-dots{display:flex}.tv-wd span{text-align:center;padding:7px 0}.tv-tb{display:none}.tv-bar{padding:10px;gap:4px;flex-wrap:wrap}.tv-bar h2{order:-1;flex:1 0 100%;font-size:17px;margin:0 6px 4px}.tv-bar .seg{margin-left:auto}.tv-wh .h{flex-direction:column;gap:0}.tv-f{grid-template-columns:1fr;gap:5px}.tv-f>label{margin-top:5px}}
`;
  const S = (p) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;
  const IC = { prev: S('<path d="m15 6-6 6 6 6"/>'), next: S('<path d="m9 6 6 6-6 6"/>'), plus: S('<path d="M12 5v14M5 12h14"/>'), more: S('<path d="M12 5.5v.01M12 12v.01M12 18.5v.01"/>') };
  const HR = 46;

  window.HamaApps = window.HamaApps || {};
  window.HamaApps.takvim = function (host, UI, file) {
    if (!document.getElementById('tv-css')) { const s = document.createElement('style'); s.id = 'tv-css'; s.textContent = CSS; document.head.appendChild(s); }
    const { t, esc, cal } = UI, C = window.HamaCal, loc = UI.lang === 'en' ? 'en-GB' : 'tr-TR', COL = cal.colors;
    let view = (() => { try { return localStorage.getItem('hama:takvim:view') || 'm'; } catch { return 'm'; } })(), q = '', sheet = null;
    let sel = cal.show || C.key(new Date()); cal.show = null;
    const day = (k) => new Date(C.at(k, 0)), fmt = (k, o) => day(k).toLocaleDateString(loc, o), add = (k, n) => C.str(C.num(k) + n), now = () => C.key(new Date());
    const monday = (k) => add(k, -((C.wday(C.num(k)) + 6) % 7)), hm = cal.hm;
    const wdn = (i, w) => new Date(2024, 0, 1 + i).toLocaleDateString(loc, { weekday: w || 'short' });
    const title = (e) => esc(e.t || t('Adsız etkinlik')), col = (e) => `--c:${COL[e.c] || COL[0]}`;
    const attr = (o) => `data-ev="${esc(o.ev.id)}" data-d="${o.d}"`;
    const list = (a, b) => C.occ(cal.data().evs, a, b);
    const move = (k, n) => { const [y, m, d] = k.split('-').map(Number), x = new Date(y, m - 1 + n, 1); return C.key(new Date(x.getFullYear(), x.getMonth(), Math.min(d, new Date(x.getFullYear(), x.getMonth() + 1, 0).getDate()))); };
    host.innerHTML = `<div class="tv" tabindex="-1"><div class="tv-bar"><button class="tv-tb" data-a="today">${esc(t('Bugün'))}</button>
      <button class="tv-ib" data-a="prev" aria-label="${esc(t('Önceki'))}">${IC.prev}</button><button class="tv-ib" data-a="next" aria-label="${esc(t('Sonraki'))}">${IC.next}</button><h2 class="notr"></h2>
      <div class="seg" role="tablist">${[['m', 'Ay'], ['w', 'Hafta'], ['l', 'Liste']].map(([k, n]) => `<button role="tab" data-v="${k}">${esc(t(n))}</button>`).join('')}</div>
      <button class="tv-add" data-a="new" title="${esc(t('Yeni etkinlik'))}" aria-label="${esc(t('Yeni etkinlik'))}">${IC.plus}<span>${esc(t('Yeni'))}</span></button><button class="tv-ib" data-a="menu" aria-label="${esc(t('Menü'))}">${IC.more}</button></div>
      <div class="tv-main"><div class="tv-view"></div><aside class="tv-side"></aside></div></div>`;
    const root = host.firstElementChild, vw = root.querySelector('.tv-view'), side = root.querySelector('.tv-side'), h2 = root.querySelector('h2');

    const span = (o) => {
      const e = o.ev, many = o.d !== o.e;
      if (e.h1 == null) return many ? `${fmt(o.d, { day: 'numeric', month: 'short' })} – ${fmt(o.e, { day: 'numeric', month: 'short' })}` : t('Tüm gün');
      return many ? `${fmt(o.d, { day: 'numeric', month: 'short' })} ${hm(e.h1)} – ${fmt(o.e, { day: 'numeric', month: 'short' })} ${hm(e.h2)}` : e.h1 === e.h2 ? hm(e.h1) : `${hm(e.h1)} – ${hm(e.h2)}`;
    };
    const row = (o) => `<button class="tv-ev notr${C.stop(o) < Date.now() ? ' past' : ''}" style="${col(o.ev)}" ${attr(o)}><div><b>${title(o.ev)}</b><span>${esc(span(o))}${o.ev.r ? ` · ${esc(t('Tekrarlı'))}` : ''}</span>${o.ev.loc ? `<span>${esc(o.ev.loc)}</span>` : ''}</div></button>`;
    function drawSide() {
      side.hidden = view === 'l'; side.style.display = view === 'l' ? 'none' : ''; if (view === 'l') return;
      const L = list(sel, sel);
      side.innerHTML = `<h3 class="notr">${esc(fmt(sel, { weekday: 'long', day: 'numeric', month: 'long' }))}</h3>${L.map(row).join('') || `<div class="tv-none">${esc(t('Etkinlik yok'))}</div>`}`;
    }
    function drawMonth() {
      const first = sel.slice(0, 8) + '01', a = monday(first), last = add(move(first, 1), -1), weeks = Math.ceil((C.num(last) - C.num(a) + 1) / 7), b = add(a, weeks * 7 - 1), td = now(), by = {};
      for (const o of list(a, b)) for (let n = Math.max(C.num(o.d), C.num(a)); n <= Math.min(C.num(o.e), C.num(b)); n++) (by[C.str(n)] || (by[C.str(n)] = [])).push(o);
      h2.textContent = fmt(sel, { month: 'long', year: 'numeric' });
      vw.innerHTML = `<div class="tv-wd notr">${[0, 1, 2, 3, 4, 5, 6].map((i) => `<span>${esc(wdn(i))}</span>`).join('')}</div><div class="tv-grid notr">${Array.from({ length: weeks * 7 }, (_, i) => add(a, i)).map((k) => `<div class="tv-day${k.slice(0, 7) !== sel.slice(0, 7) ? ' o' : ''}${k === td ? ' t' : ''}${k === sel ? ' s' : ''}" data-day="${k}"><span class="n">${+k.slice(8)}</span></div>`).join('')}</div>`;
      const g = vw.querySelector('.tv-grid'), room = Math.max(0, Math.floor((g.clientHeight / weeks - 33) / 22));
      g.querySelectorAll('.tv-day').forEach((c) => {
        const L = by[c.dataset.day]; if (!L) return; const n = L.length <= room ? L.length : Math.max(0, room - 1);
        c.insertAdjacentHTML('beforeend', L.slice(0, n).map((o) => `<button class="tv-ch" tabindex="-1" style="${col(o.ev)}" ${attr(o)}>${o.ev.h1 != null && o.d === c.dataset.day ? `<i>${esc(hm(o.ev.h1))}</i>` : ''}<b>${title(o.ev)}</b></button>`).join('') + (L.length > n ? `<span class="tv-more">+${L.length - n}</span>` : '') + `<span class="tv-dots">${L.slice(0, 3).map((o) => `<i style="${col(o.ev)}"></i>`).join('')}</span>`);
      });
    }
    function drawWeek(keep) {
      const a = monday(sel), b = add(a, 6), td = now(), L = list(a, b), D = [0, 1, 2, 3, 4, 5, 6].map((i) => add(a, i)), old = vw.querySelector('.tv-ws'), top = keep && old ? old.scrollTop : HR * 7.5;
      const same = a.slice(0, 7) === b.slice(0, 7); h2.textContent = same ? `${+a.slice(8)}–${fmt(b, { day: 'numeric', month: 'long', year: 'numeric' })}` : `${fmt(a, { day: 'numeric', month: 'short' })} – ${fmt(b, { day: 'numeric', month: 'short', year: 'numeric' })}`;
      const long = (o) => o.ev.h1 == null || C.stop(o) - C.start(o) >= 864e5;
      const cols = D.map((k) => {
        const P = L.filter((o) => !long(o) && o.d <= k && o.e >= k).map((o) => ({ o, s: o.d === k ? o.ev.h1 : 0, f: o.e === k ? o.ev.h2 : 1440 })).filter((p) => p.f > 0 || p.s === p.f).map((p) => ({ ...p, f: Math.max(p.f, p.s + 28) })).sort((x, y) => x.s - y.s || y.f - x.f);
        // Çakışanlar yan yana
        let grp = [], end = -1; const flush = () => { const n = Math.max(0, ...grp.map((p) => p.c + 1)); grp.forEach((p) => { p.n = n; }); grp = []; };
        for (const p of P) { if (p.s >= end) { flush(); end = -1; } const used = grp.filter((x) => x.f > p.s).map((x) => x.c); p.c = 0; while (used.includes(p.c)) p.c++; grp.push(p); end = Math.max(end, p.f); } flush();
        return `<div data-col="${k}">${P.map((p) => `<button class="tv-bk" style="${col(p.o.ev)};top:${p.s / 60 * HR}px;height:${Math.max(20, (Math.min(1440, p.f) - p.s) / 60 * HR - 2)}px;left:calc(${100 / p.n * p.c}% + 1px);width:calc(${100 / p.n}% - 3px)" ${attr(p.o)}><b>${title(p.o.ev)}</b>${p.f - p.s >= 45 ? `<span>${esc(hm(p.o.ev.h1))}</span>` : ''}</button>`).join('')}${k === td ? '<div class="tv-now"></div>' : ''}</div>`;
      }).join('');
      vw.innerHTML = `<div class="tv-wk notr"><div class="tv-wh"><div></div>${D.map((k, i) => `<div class="${k === td ? 't' : ''}"><button class="h" data-day="${k}"><em>${esc(wdn(i))}</em><b>${+k.slice(8)}</b></button>${L.filter((o) => long(o) && o.d <= k && o.e >= k).map((o) => `<button class="tv-ch" style="${col(o.ev)}" ${attr(o)}><b>${title(o.ev)}</b></button>`).join('')}</div>`).join('')}</div>
        <div class="tv-ws"><div class="tv-wb"><div class="hr">${Array.from({ length: 23 }, (_, i) => `<span style="top:${(i + 1) * HR}px">${esc(hm((i + 1) * 60))}</span>`).join('')}</div>${cols}</div></div></div>`;
      vw.querySelector('.tv-ws').scrollTop = top; nowLine();
    }
    const nowLine = () => { const l = vw.querySelector('.tv-now'); if (l) { const d = new Date(); l.style.top = (d.getHours() * 60 + d.getMinutes()) / 60 * HR + 'px'; } };
    function drawList(only) {
      h2.textContent = q ? t('Arama sonuçları') : fmt(sel, { month: 'long', year: 'numeric' });
      const k = q.toLocaleLowerCase(loc), td = now();
      const L = (q ? list(add(td, -730), add(td, 730)) : list(sel, add(sel, 120))).filter((o) => !q || [o.ev.t, o.ev.loc, o.ev.note].some((x) => x && x.toLocaleLowerCase(loc).includes(k)));
      let last = ''; const out = L.slice(0, 400).map((o) => { const d = !q && o.d < sel ? sel : o.d, hd = d === last ? '' : `<h4 class="notr${d === td ? ' t' : ''}">${d === td ? esc(t('Bugün')) + ' · ' : ''}${esc(fmt(d, { weekday: 'long', day: 'numeric', month: 'long', ...(d.slice(0, 4) === td.slice(0, 4) ? {} : { year: 'numeric' }) }))}</h4>`; last = d; return hd + row(o); }).join('') || `<div class="tv-none">${esc(t(q ? 'Sonuç yok' : 'Etkinlik yok'))}</div>`;
      if (!only) { vw.innerHTML = `<div class="tv-li"><input class="tv-in notr" type="search" placeholder="${esc(t('Etkinliklerde ara'))}" aria-label="${esc(t('Etkinliklerde ara'))}"><div class="tv-lo"></div></div>`; const i = vw.querySelector('input'); i.value = q; i.oninput = () => { q = i.value.trim(); drawList(true); }; }
      vw.querySelector('.tv-lo').innerHTML = out;
    }
    function draw(keep) {
      root.querySelectorAll('[data-v]').forEach((b) => { b.classList.toggle('on', b.dataset.v === view); b.setAttribute('aria-selected', b.dataset.v === view); });
      drawSide(); if (view === 'm') drawMonth(); else if (view === 'w') drawWeek(keep); else drawList(keep && !!vw.querySelector('.tv-lo'));
    }
    const go = (k) => { sel = k; draw(true); };
    const step = (n) => go(view === 'w' ? add(sel, 7 * n) : move(sel, n));

    // ---------- Düzenleyici ----------
    const T5 = (m) => hm(m);
    // Elle yazılan saat: 8, 830, 8.30, 20:15, 8:30 PM, ÖS 8:30
    const M5 = (s) => {
      const x = /(\d{1,2})\s*[:.\s]?\s*(\d\d)?(?!\d)/.exec(s); if (!x) return null; let h = +x[1]; const m = +(x[2] || 0), pm = /pm|ös/i.test(s), am = /am|öö/i.test(s);
      if ((pm || am) && (h < 1 || h > 12)) return null; if (pm && h < 12) h += 12; if (am && h === 12) h = 0; return h > 23 || m > 59 ? null : h * 60 + m;
    };
    function edit(o, at) {
      const isNew = !o, n = new Date(), h = at != null ? at : sel === now() ? Math.min(23, n.getHours() + 1) * 60 : 540;
      const e = o ? { ...o.ev, d: o.d, e: o.e } : { t: '', d: sel, e: h + 60 >= 1440 ? add(sel, 1) : sel, h1: h, h2: (h + 60) % 1440, r: null, rem: 10, c: 0 };
      let c = e.c || 0, wd = e.r && e.r.wd ? e.r.wd.slice() : [C.wday(C.num(e.d))], wdT = false, all = e.h1 == null;
      const opt = (L, v) => L.map(([k, l]) => `<option value="${k}"${String(k) === String(v) ? ' selected' : ''}>${esc(t(l))}</option>`).join('');
      const REM = [['', 'Yok'], [0, 'Başladığında'], [5, '5 dakika önce'], [10, '10 dakika önce'], [30, '30 dakika önce'], [60, '1 saat önce'], [1440, '1 gün önce'], [10080, '1 hafta önce']], rv = e.rem == null ? '' : e.rem;
      if (!REM.some((x) => String(x[0]) === String(rv))) REM.push([rv, `${rv} ${t('dakika önce')}`]);
      const RE = [['', 'Yok'], ['d1', 'Her gün'], ['w1', 'Her hafta'], ['w2', '2 haftada bir'], ['m1', 'Her ay'], ['m3', '3 ayda bir'], ['m6', '6 ayda bir'], ['y1', 'Her yıl']], rv0 = e.r ? e.r.f + e.r.n : '';
      if (!RE.some((x) => x[0] === rv0)) RE.push([rv0, `${e.r.n} ${t({ d: 'günde bir', w: 'haftada bir', m: 'ayda bir', y: 'yılda bir' }[e.r.f])}`]);
      sheet = document.createElement('div'); sheet.className = 'tv-sh';
      sheet.innerHTML = `<div class="tv-dl" role="dialog" aria-modal="true" aria-label="${esc(t(isNew ? 'Yeni etkinlik' : 'Etkinliği düzenle'))}"><h3>${esc(t(isNew ? 'Yeni etkinlik' : 'Etkinliği düzenle'))}</h3>
        <input class="tv-in notr" data-f="t" maxlength="200" placeholder="${esc(t('Etkinliğin adı'))}" aria-label="${esc(t('Etkinliğin adı'))}">
        <p class="tv-er" role="alert" hidden></p><div class="tv-f"><label>${esc(t('Tüm gün'))}</label><div><button class="sw" aria-pressed="${all}" data-a="all" aria-label="${esc(t('Tüm gün'))}"></button></div>
        <label>${esc(t('Başlangıç'))}</label><div class="tv-2"><input type="hidden" data-f="d" value="${e.d}"><button class="tv-in tv-db notr" data-date="d" aria-label="${esc(t('Başlangıç'))}"></button><input class="tv-in" data-time data-f="h1" value="${T5(all ? 540 : e.h1)}" autocomplete="off" aria-label="${esc(t('Başlangıç saati'))}"></div>
        <label>${esc(t('Bitiş'))}</label><div class="tv-2"><input type="hidden" data-f="e" value="${e.e}"><button class="tv-in tv-db notr" data-date="e" aria-label="${esc(t('Bitiş'))}"></button><input class="tv-in" data-time data-f="h2" value="${T5(all ? 600 : e.h2)}" autocomplete="off" aria-label="${esc(t('Bitiş saati'))}"></div>
        <label>${esc(t('Tekrar'))}</label><select class="tv-in" data-f="r">${opt(RE, rv0)}</select>
        <label data-w>${esc(t('Günler'))}</label><div class="tv-days notr" data-w>${[1, 2, 3, 4, 5, 6, 0].map((x, i) => `<button data-wd="${x}" aria-label="${esc(wdn(i, 'long'))}">${esc(wdn(i).slice(0, 2))}</button>`).join('')}</div>
        <label data-u>${esc(t('Son tekrar'))}</label><div data-u><input type="hidden" data-f="u" value="${(e.r && e.r.u) || ''}"><button class="tv-in tv-db notr" data-date="u" aria-label="${esc(t('Son tekrar'))}"></button></div>
        <label>${esc(t('Hatırlat'))}</label><select class="tv-in" data-f="rem">${opt(REM, rv)}</select>
        <label>${esc(t('Renk'))}</label><div class="tv-cs">${COL.map((x, i) => `<button data-c="${i}" style="--c:${x}" aria-label="${esc(t('Renk'))} ${i + 1}"></button>`).join('')}</div>
        <label>${esc(t('Yer'))}</label><input class="tv-in notr" data-f="loc" maxlength="300">
        <label>${esc(t('Açıklama'))}</label><textarea class="tv-in notr" data-f="note" maxlength="4000"></textarea></div>
        <div class="tv-bt">${isNew ? '' : `<button class="sbtn ghost del" data-a="del">${esc(t('Sil'))}</button>`}<button class="sbtn ghost" data-a="no">${esc(t('Vazgeç'))}</button><button class="sbtn" data-a="ok">${esc(t('Kaydet'))}</button></div></div>`;
      root.appendChild(sheet);
      const F = (k) => sheet.querySelector(`[data-f="${k}"]`), er = sheet.querySelector('.tv-er'); F('t').value = e.t || ''; F('loc').value = e.loc || ''; F('note').value = e.note || '';
      const sync = () => {
        const r = F('r').value.charAt(0); F('h1').hidden = F('h2').hidden = all; F('h1').style.display = F('h2').style.display = all ? 'none' : '';
        const sh = (s, on) => sheet.querySelectorAll(s).forEach((x) => { x.style.display = on ? '' : 'none'; }); sh('[data-w]', r === 'w'); sh('[data-u]', !!r);
        sheet.querySelectorAll('[data-date]').forEach((b) => { const v = F(b.dataset.date).value; b.textContent = v ? fmt(v, { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' }) : t('Süresiz'); b.classList.toggle('z', !v); });
        sheet.querySelectorAll('[data-wd]').forEach((b) => { const on = wd.includes(+b.dataset.wd); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
        sheet.querySelectorAll('[data-c]').forEach((b) => { b.classList.toggle('on', +b.dataset.c === c); b.setAttribute('aria-pressed', +b.dataset.c === c); });
      };
      // Başlangıç değişince süre korunur
      let pd = e.d, ph = all ? 540 : e.h1; const shift = () => {
        const d = F('d').value, h1 = M5(F('h1').value), h2v = M5(F('h2').value); if (!d || h1 == null || h2v == null || !F('e').value) return;
        const dm = (C.num(d) - C.num(pd)) * 1440 + (all ? 0 : h1 - ph), en = C.num(F('e').value) * 1440 + h2v + dm;
        F('e').value = C.str(Math.floor(en / 1440)); F('h2').value = T5(((en % 1440) + 1440) % 1440); if (!wdT && wd.length === 1) wd = [C.wday(C.num(d))]; pd = d; ph = h1; sync();
      };
      F('d').addEventListener('change', shift); F('h1').addEventListener('change', shift);
      for (const k of ['h1', 'h2']) { F(k).addEventListener('focus', () => F(k).select()); F(k).addEventListener('blur', () => { const m = M5(F(k).value); if (m != null) F(k).value = T5(m); }); }
      // Tarih seçici
      let pk = null; const pkOff = () => { if (pk) { pk.remove(); pk = null; } };
      const pick = (b) => {
        const k = b.dataset.date, had = pk && pk._k === k; pkOff(); if (had) return; let cur = F(k).value || F('d').value; const r = b.getBoundingClientRect(), R = sheet.getBoundingClientRect();
        pk = document.createElement('div'); pk._k = k; pk.className = 'tv-pk notr'; sheet.appendChild(pk);
        const put = (v) => { F(k).value = v; pkOff(); F(k).dispatchEvent(new Event('change')); sync(); b.focus(); };
        const dr = () => {
          const f1 = cur.slice(0, 8) + '01', a = monday(f1);
          pk.innerHTML = `<div class="tv-ph"><button class="tv-ib" data-pm="-1" aria-label="${esc(t('Önceki'))}">${IC.prev}</button><b>${esc(fmt(cur, { month: 'long', year: 'numeric' }))}</b><button class="tv-ib" data-pm="1" aria-label="${esc(t('Sonraki'))}">${IC.next}</button></div><div class="tv-pg">${[0, 1, 2, 3, 4, 5, 6].map((i) => `<span>${esc(wdn(i).slice(0, 2))}</span>`).join('')}${Array.from({ length: 42 }, (_, i) => add(a, i)).map((x) => `<button data-pd="${x}" class="${x.slice(0, 7) !== cur.slice(0, 7) ? 'o ' : ''}${x === now() ? 't ' : ''}${x === F(k).value ? 'on' : ''}">${+x.slice(8)}</button>`).join('')}</div>${k === 'u' ? `<button class="tv-pz" data-pd="">${esc(t('Süresiz'))}</button>` : ''}`;
        };
        dr(); const h = pk.offsetHeight; let y = r.bottom + 4; if (y + h > R.bottom - 6) y = Math.max(R.top + 6, r.top - h - 4);
        // Pencere transform'luysa sabit konum pencereye göre hesaplanır
        pk.style.left = '0px'; pk.style.top = '0px'; const z = pk.getBoundingClientRect(); pk.style.left = Math.min(r.left, R.right - 258) - z.left + 'px'; pk.style.top = y - z.top + 'px';
        pk.onclick = (x) => { x.stopPropagation(); const q1 = x.target.closest('[data-pm]'), q2 = x.target.closest('[data-pd]'); if (q1) { cur = move(cur, +q1.dataset.pm); dr(); } else if (q2) put(q2.dataset.pd); };
      };
      sheet.querySelector('.tv-dl').addEventListener('scroll', pkOff); F('r').addEventListener('change', sync);
      const close = () => { if (sheet) { sheet.remove(); sheet = null; draw(true); root.focus(); } };
      const fail = (m) => { er.textContent = t(m); er.hidden = false; sheet.querySelector('.tv-dl').scrollTop = 0; };
      const save = async () => {
        const v = { t: F('t').value.trim(), d: F('d').value, e: F('e').value, h1: all ? null : M5(F('h1').value), h2: all ? null : M5(F('h2').value), rem: F('rem').value === '' ? null : +F('rem').value, c, loc: F('loc').value.trim(), note: F('note').value.trim(), r: null };
        if (!v.t) { F('t').focus(); return fail('Etkinliğe bir ad yaz.'); }
        if (!v.d || !v.e || (!all && (v.h1 == null || v.h2 == null))) return fail('Tarih ve saati kontrol et.');
        if (v.e < v.d || (!all && v.e === v.d && v.h2 < v.h1)) return fail('Bitiş, başlangıçtan önce olamaz.');
        if (F('r').value) { v.r = { f: F('r').value.charAt(0), n: +F('r').value.slice(1) }; if (v.r.f === 'w') v.r.wd = wd.slice().sort(); if (F('u').value) { v.r.u = F('u').value; if (v.r.u < v.d) return fail('Son tekrar, başlangıçtan önce olamaz.'); } }
        if (!v.loc) delete v.loc; if (!v.note) delete v.note;
        if (o && o.ev.r) {
          const k = await UI.choice(t('Tekrarlı etkinlik'), t('Değişiklik hangilerine uygulansın?'), [['0', t('Vazgeç'), 'ghost'], ['1', t('Yalnızca bu'), 'ghost'], ['2', t('Tümü'), '']]);
          if (k === '1') { cal.put({ ...o.ev, x: [...(o.ev.x || []), o.d] }); v.r = null; cal.put(v); sel = v.d; return close(); }
          if (k !== '2') return;
          // Seçilen tekrar kaydırıldıysa dizinin tamamı aynı kadar kayar
          const dn = C.num(v.d) - C.num(o.d), len = C.num(v.e) - C.num(v.d); sel = v.d; v.d = add(o.ev.d, dn); v.e = add(v.d, len); if (o.ev.x) v.x = o.ev.x.map((x) => add(x, dn));
          if (v.r && v.r.f === 'w' && dn && !wdT && v.r.wd.length > 1) v.r.wd = v.r.wd.map((x) => (((x + dn) % 7) + 7) % 7).sort();
        } else sel = v.d;
        if (o) { v.id = o.ev.id; if (o.ev.uid) v.uid = o.ev.uid; }
        cal.put(v); close();
      };
      const del = async () => {
        if (o.ev.r) {
          const k = await UI.choice(t('Etkinlik silinsin mi?'), t('Bu etkinlik tekrarlanıyor.'), [['0', t('Vazgeç'), 'ghost'], ['1', t('Yalnızca bu'), 'ghost'], ['2', t('Tümü'), '']]);
          if (k === '1') cal.put({ ...o.ev, x: [...(o.ev.x || []), o.d] }); else if (k === '2') cal.del(o.ev.id); else return;
        } else { if (!await UI.confirm(t('Etkinlik silinsin mi?'), o.ev.t || t('Adsız etkinlik'), t('Sil'))) return; cal.del(o.ev.id); }
        close();
      };
      sheet.addEventListener('click', (x) => {
        const b = x.target.closest('button'); if (b && b.dataset.date) return pick(b); if (pk) { pkOff(); if (!b) return; } if (x.target === sheet) return; if (!b) return; const a = b.dataset.a;
        if (a === 'all') { all = !all; b.setAttribute('aria-pressed', all); sync(); } else if (a === 'no') close(); else if (a === 'ok') save(); else if (a === 'del') del();
        else if (b.dataset.c) { c = +b.dataset.c; sync(); } else if (b.dataset.wd) { const w = +b.dataset.wd; wdT = true; wd = wd.includes(w) ? (wd.length > 1 ? wd.filter((y) => y !== w) : wd) : [...wd, w]; sync(); }
      });
      sheet.addEventListener('keydown', (k) => { k.stopPropagation(); if (k.key === 'Escape') { if (pk) pkOff(); else close(); } else if (k.key === 'Enter' && k.target.matches('input')) { k.preventDefault(); save(); } });
      sync(); F('t').focus();
    }

    // ---------- .ics ----------
    const cnt = (n) => (UI.lang === 'en' ? `${n} event${n > 1 ? 's' : ''}` : `${n} etkinlik`);
    async function imp(p) {
      const txt = await UI.H.fsRead(p, 'text'); if (txt == null) return UI.errBox(t('Dosya açılamadı'), t('Dosya okunamadı ya da 2 MB\'tan büyük.'));
      let r; try { r = C.parse(txt); } catch { r = { events: [], partial: 0 }; }
      if (!r.events.length) return UI.errBox(t('Etkinlik bulunamadı'), t('Bu dosyada takvime eklenecek bir şey yok.'));
      if (!await UI.confirm(t('Takvime eklensin mi?'), `${cnt(r.events.length)}${r.partial ? `. ${r.partial} ${t('etkinliğin tekrarı desteklenmiyor, yalnızca ilk günü eklenecek.')}` : ''}`, t('Ekle'))) return;
      const n = cal.merge(r.events); if (r.events.length === 1) sel = r.events[0].d; draw(); UI.hint(UI.lang === 'en' ? `${cnt(n)} added` : `${cnt(n)} eklendi`);
    }
    async function exp() {
      const E = cal.data().evs; if (!E.length) return UI.hint(t('Takvim boş'));
      const r = await UI.pickSave({ kind: 'documents', name: t('Takvim') + '.ics', formats: [['ics', 'iCalendar']] }); if (!r) return;
      const p = r.path || r, ok = await UI.H.fsWrite(p, C.write(E)); if (ok) UI.hint(t('Kaydedildi')); else UI.errBox(t('Kaydedilemedi'), t('Dosyaya yazılamadı.'));
    }

    const find = (b) => { const ev = cal.data().evs.find((x) => x.id === b.dataset.ev); return ev && { ev, d: b.dataset.d, e: add(b.dataset.d, C.num(ev.e || ev.d) - C.num(ev.d)) }; };
    root.addEventListener('click', (e) => {
      if (sheet) return; const b = e.target.closest('[data-ev],[data-a],[data-v],[data-day],[data-col]'); if (!b) return;
      if (b.dataset.ev) { const o = find(b); if (o) edit(o); return; }
      if (b.dataset.v) { view = b.dataset.v; q = ''; try { localStorage.setItem('hama:takvim:view', view); } catch {} return draw(); }
      if (b.dataset.day) return go(b.dataset.day);
      if (b.dataset.col) { sel = b.dataset.col; const y = e.clientY - b.getBoundingClientRect().top; return edit(null, Math.max(0, Math.min(1410, Math.floor(y / b.offsetHeight * 48) * 30))); }
      const a = b.dataset.a; if (a === 'today') { q = ''; sel = now(); draw(); } else if (a === 'prev') step(-1); else if (a === 'next') step(1); else if (a === 'new') edit();
      else if (a === 'menu') { const r = b.getBoundingClientRect(); UI.ctxMenu(r.right - 190, r.bottom + 4, [[esc(t('Dosyadan ekle (.ics)')), async () => { const p = await UI.pickFiles({ accept: '.ics' }); if (p && p[0]) imp(p[0]); }], [esc(t('Dışa aktar (.ics)')), exp]]); }
    });
    root.addEventListener('dblclick', (e) => { if (sheet || e.target.closest('[data-ev]')) return; const d = e.target.closest('.tv-day'); if (d) { sel = d.dataset.day; edit(); } });
    root.addEventListener('wheel', (e) => { if (sheet || view !== 'm' || !e.target.closest('.tv-grid') || Date.now() - (root._w || 0) < 260 || Math.abs(e.deltaY) < 20) return; root._w = Date.now(); step(e.deltaY > 0 ? 1 : -1); }, { passive: true });
    const keys = (e) => {
      if (!root.contains(e.target) && !(e.target === document.body && UI.front())) return;
      if (sheet || e.ctrlKey || e.altKey || e.metaKey || e.target.matches('input')) return;
      const k = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
      if (k && view !== 'l' && !e.target.closest('.seg,.tv-side')) { e.preventDefault(); go(add(sel, k)); } else if (e.key === 'PageUp') step(-1); else if (e.key === 'PageDown') step(1); else if (/^n$/i.test(e.key)) { e.preventDefault(); edit(); } else if (/^t$/i.test(e.key)) { sel = now(); draw(); }
    };
    document.addEventListener('keydown', keys);
    let day0 = now(); const iv = setInterval(() => { nowLine(); if (now() !== day0) { if (sel === day0) sel = now(); day0 = now(); if (!sheet) draw(true); } }, 30000);
    let rt = 0; const ro = new ResizeObserver(() => { clearTimeout(rt); rt = setTimeout(() => { if (!sheet && view === 'm') draw(true); }, 60); }); ro.observe(root);
    const off = cal.on(() => { if (!sheet) draw(true); });
    UI.onClose(() => { clearInterval(iv); document.removeEventListener('keydown', keys); ro.disconnect(); off(); });
    UI.api({ open: (p) => { if (p) imp(p); }, show: (k, id) => { if (sheet) return; sel = k; q = ''; if (view === 'l') view = 'm'; draw(); const ev = id && cal.data().evs.find((x) => x.id === id); if (ev) edit({ ev, d: k, e: add(k, C.num(ev.e || ev.d) - C.num(ev.d)) }); }, fresh: (k) => { if (!sheet) { sel = k; edit(); } } });
    draw(); root.focus(); if (file) imp(file);
    if (cal.fresh) { cal.fresh = false; edit(); }
  };
})();
