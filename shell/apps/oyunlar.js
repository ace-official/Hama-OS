/* Oyunlar: Sudoku, Solitaire, Satranç, Mayın Avı ve Kristal Yolu (3D).
   Hepsi kabuğun içinde çizilir: tema renkleri, koyu mod ve ekran ölçeği (HiDPI) kendiliğinden uyar. */
(function () {
  'use strict';
  const CSS = `
.oy{display:flex;height:100%;background:var(--w-bg);color:var(--w-fg);font-size:14px;outline:none;user-select:none;-webkit-user-select:none}
.oy-side{width:196px;flex:none;background:var(--w-side);padding:14px 10px;display:flex;flex-direction:column;gap:2px;border-right:1px solid var(--w-line);overflow:auto}
.oy-side button{display:flex;align-items:center;gap:10px;padding:8px 10px;border-radius:10px;text-align:left;color:var(--w-fg)}
.oy-side button:hover{background:color-mix(in srgb,var(--btn) 12%,transparent)}
.oy-side button.on{background:var(--btn);color:var(--btn-fg)}
.oy-side .gi{width:32px;height:32px;border-radius:9px;display:grid;place-items:center;flex:none;background:color-mix(in srgb,var(--btn) 14%,var(--w-card));color:var(--btn)}
.oy-side button.on .gi{background:rgba(255,255,255,.18);color:inherit}
.oy-side .gi svg{width:19px;height:19px}
.oy-side b{font-weight:500;display:block}.oy-side small{display:block;font-size:11.5px;opacity:.72;margin-top:1px}
.oy-main{flex:1;display:flex;flex-direction:column;min-width:0}
.oy-bar{display:flex;align-items:center;gap:8px;padding:9px 14px;border-bottom:1px solid var(--w-line);background:var(--w-bar);min-height:54px;flex-wrap:wrap}
.oy-bar .sp{flex:1}
.oy-title{font-size:15px;font-weight:600;margin-right:4px}
.oy-ctl{display:flex;gap:6px;align-items:center;flex-wrap:wrap}
.oy-ctl .sbtn{padding:7px 13px;font-size:13px}
.oy-st{font-variant-numeric:tabular-nums;display:flex;gap:14px;align-items:center;font-size:13.5px}
.oy-st span{display:flex;gap:6px;align-items:center}.oy-st i{font-style:normal;opacity:.65}
.oy-seg{display:inline-flex;background:var(--w-field);border-radius:9px;padding:3px;gap:2px}
.oy-seg button{padding:5px 10px;border-radius:7px;font-size:13px;color:var(--w-fg)}
.oy-seg button.on{background:var(--w-card);box-shadow:0 1px 3px rgba(0,0,0,.14);font-weight:500}
.oy-stage{flex:1;position:relative;min-height:0;overflow:hidden}
.oy-over{position:absolute;inset:0;display:grid;place-items:center;background:color-mix(in srgb,var(--w-bg) 50%,transparent);z-index:40;animation:oyIn .22s}
.oy-card{background:var(--w-card);border:1px solid var(--w-line);border-radius:16px;padding:24px 28px;text-align:center;box-shadow:0 18px 50px rgba(0,0,0,.25);max-width:min(400px,90%);display:flex;flex-direction:column;gap:8px;align-items:center;animation:oyPop .28s cubic-bezier(.2,.9,.3,1.2)}
.oy-card h2{margin:0;font-size:21px}.oy-card p{margin:0;opacity:.82;line-height:1.45}.oy-card .row{display:flex;gap:8px;margin-top:10px;flex-wrap:wrap;justify-content:center}
.oy-card .big{font-size:34px;font-weight:600;font-variant-numeric:tabular-nums;color:var(--btn)}
@keyframes oyIn{from{opacity:0}}@keyframes oyPop{from{transform:scale(.92);opacity:0}}
body.noanim .oy-over,body.noanim .oy-card{animation:none}
body[data-theme=koyu] .oy-side .gi,body[data-theme=koyu] .sd-c,body[data-theme=koyu] .oy-card .big{color:color-mix(in srgb,var(--btn) 38%,#fff)}
body[data-theme=koyu] .sd-c.g{color:var(--w-fg)}body[data-theme=koyu] .sd-c.bad{color:#F2788A}
body.tablet .oy-side button{padding:12px 10px}body.tablet .oy-seg button{padding:9px 14px}

/* Sudoku */
.sd{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;gap:28px;padding:18px}
.sd.col{flex-direction:column;gap:16px}
.sd-grid{display:grid;grid-template-columns:repeat(9,1fr);grid-template-rows:repeat(9,1fr);width:var(--sz);height:var(--sz);background:var(--w-card);border:2px solid color-mix(in srgb,var(--w-fg) 80%,transparent);border-radius:10px;overflow:hidden;flex:none}
.sd-c{position:relative;display:grid;place-items:center;font-size:calc(var(--sz) / 17);border-right:1px solid var(--w-line);border-bottom:1px solid var(--w-line);cursor:pointer;color:var(--btn);font-variant-numeric:tabular-nums;transition:background .12s}
.sd-c:nth-child(9n){border-right:0}.sd-c:nth-child(n+73){border-bottom:0}
.sd-c.g{color:var(--w-fg);font-weight:600}
.sd-c:nth-child(9n+3),.sd-c:nth-child(9n+6){border-right:2px solid color-mix(in srgb,var(--w-fg) 55%,transparent)}
.sd-c:nth-child(n+19):nth-child(-n+27),.sd-c:nth-child(n+46):nth-child(-n+54){border-bottom:2px solid color-mix(in srgb,var(--w-fg) 55%,transparent)}
.sd-c.hl{background:color-mix(in srgb,var(--btn) 7%,transparent)}
.sd-c.same{background:color-mix(in srgb,var(--btn) 20%,transparent)}
.sd-c.sel{background:color-mix(in srgb,var(--btn) 32%,transparent)}
.sd-c.bad{color:#D23B4E}
.sd-c.pop{animation:sdPop .3s}@keyframes sdPop{40%{transform:scale(1.18)}}
.sd-n{position:absolute;inset:3px;display:grid;grid-template-columns:repeat(3,1fr);grid-template-rows:repeat(3,1fr);font-size:calc(var(--sz) / 42);color:color-mix(in srgb,var(--w-fg) 62%,transparent);line-height:1;place-items:center;font-weight:400}
.sd-side{display:flex;flex-direction:column;gap:10px;align-items:stretch}
.sd-pad{display:grid;grid-template-columns:repeat(3,var(--pb));gap:8px}
.sd.col .sd-side{flex-direction:row;align-items:center}.sd.col .sd-pad{grid-template-columns:repeat(9,var(--pb))}
.sd-pad button{height:var(--pb);border-radius:12px;background:var(--w-card);border:1px solid var(--w-line);font-size:calc(var(--pb) * .42);color:var(--w-fg);font-variant-numeric:tabular-nums;position:relative}
.sd-pad button:hover{background:var(--w-field)}.sd-pad button.done{opacity:.3}
.sd-pad button small{position:absolute;right:6px;bottom:3px;font-size:10px;opacity:.55}
.sd-tools{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
.sd.col .sd-tools{grid-template-columns:repeat(3,auto)}
.sd-tools button{display:flex;flex-direction:column;align-items:center;gap:3px;padding:8px 6px;border-radius:10px;font-size:12px;color:var(--w-fg)}
.sd-tools button:hover{background:var(--w-field)}.sd-tools button.on{background:var(--btn);color:var(--btn-fg)}
.sd-tools svg{width:20px;height:20px}

/* Solitaire */
.kt{position:absolute;inset:0;touch-action:none}
.kt-slot{position:absolute;width:var(--cw);height:var(--ch);border-radius:calc(var(--cw) * .09);border:2px dashed color-mix(in srgb,var(--w-fg) 18%,transparent);display:grid;place-items:center;color:color-mix(in srgb,var(--w-fg) 22%,transparent);font-size:calc(var(--cw) * .4);box-sizing:border-box}
.kt-slot svg{width:40%;height:40%}
.kc{position:absolute;width:var(--cw);height:var(--ch);border-radius:calc(var(--cw) * .09);background:#FCFBF8;box-shadow:0 1px 2px rgba(0,0,0,.25),0 0 0 1px rgba(0,0,0,.08);color:#26212F;transition:left .2s cubic-bezier(.2,.8,.3,1),top .2s cubic-bezier(.2,.8,.3,1),transform .2s;cursor:pointer;font-family:var(--font);overflow:hidden;will-change:left,top}
.kc.red{color:#C42F45}
.kc .tl,.kc .br{position:absolute;display:flex;flex-direction:column;align-items:center;line-height:.95;font-weight:600;font-size:calc(var(--cw) * .2)}
.kc .tl{left:7%;top:5%}.kc .br{right:7%;bottom:5%;transform:rotate(180deg)}
.kc .tl i,.kc .br i{font-style:normal;font-size:.85em}
.kc .ce{position:absolute;inset:0;display:grid;place-items:center;font-size:calc(var(--cw) * .5);opacity:.9}
.kc.fc .ce{font-size:calc(var(--cw) * .36);font-weight:700;letter-spacing:-.02em}
.kc.down{background:var(--btn);cursor:default}
.kc.down>*{display:none}
.kc.down::after{content:"";position:absolute;inset:6%;border-radius:calc(var(--cw) * .06);border:1.5px solid rgba(255,255,255,.35);background:repeating-linear-gradient(45deg,rgba(255,255,255,.12) 0 3px,transparent 3px 9px),repeating-linear-gradient(-45deg,rgba(255,255,255,.12) 0 3px,transparent 3px 9px)}
.kc.drag{transition:none;box-shadow:0 10px 24px rgba(0,0,0,.3)}
.kc.hint{box-shadow:0 0 0 3px var(--btn),0 4px 12px rgba(0,0,0,.3)}
.kc.shake{animation:ktShake .3s}@keyframes ktShake{25%{transform:translateX(-5px)}75%{transform:translateX(5px)}}
.kt.noanim .kc{transition:none}
body.noanim .kc{transition:none}

/* Satranç */
.ch{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;gap:22px;padding:16px}
.ch-board{display:grid;grid-template-columns:repeat(8,1fr);grid-template-rows:repeat(8,1fr);width:var(--sz);height:var(--sz);border-radius:10px;overflow:hidden;box-shadow:0 6px 24px rgba(0,0,0,.18);flex:none}
.ch-sq{position:relative;display:grid;place-items:center;cursor:pointer;background:color-mix(in srgb,var(--btn) 10%,#F1EDE6)}
.ch-sq.dk{background:color-mix(in srgb,var(--btn) 52%,#9E94AE)}
.ch-sq.last{box-shadow:inset 0 0 0 100px rgba(242,196,107,.42)}
.ch-sq.sel{box-shadow:inset 0 0 0 100px rgba(242,196,107,.7)}
.ch-sq.chk{background:radial-gradient(circle,#F0506A 0,#E0405A 40%,transparent 75%),color-mix(in srgb,var(--btn) 30%,#C9BFD8)}
.ch-sq .pc{font-size:calc(var(--sz) / 8 * .8);line-height:1;font-family:"DejaVu Sans","Noto Sans Symbols 2",sans-serif;pointer-events:none;transition:transform .15s}
.ch-sq .pc.w{color:#FBF8F3;-webkit-text-stroke:1.4px #3A3248;paint-order:stroke fill;text-shadow:0 2px 3px rgba(0,0,0,.25)}
.ch-sq .pc.b{color:#2A2433;text-shadow:0 2px 3px rgba(0,0,0,.25)}
.ch-sq.dot::after{content:"";position:absolute;width:30%;height:30%;border-radius:50%;background:rgba(40,30,60,.28)}
.ch-sq.cap::after{content:"";position:absolute;inset:4%;border-radius:50%;border:5px solid rgba(40,30,60,.3)}
.ch-sq .co{position:absolute;font-size:calc(var(--sz) / 8 * .17);font-weight:600;opacity:.6;pointer-events:none}
.ch-sq .co.f{right:5%;bottom:3%}.ch-sq .co.r{left:5%;top:3%}
.ch-side{width:220px;flex:none;display:flex;flex-direction:column;gap:10px;align-self:stretch;max-height:var(--sz);margin:auto 0}
.ch.col{flex-direction:column}.ch.col .ch-side{width:var(--sz);max-height:none;flex-direction:row;align-self:auto;margin:0}
.ch-box{background:var(--w-card);border:1px solid var(--w-line);border-radius:12px;padding:10px 12px}
.ch-turn{display:flex;align-items:center;gap:9px;font-weight:500}.ch-turn i{width:14px;height:14px;border-radius:50%;border:1.5px solid #3A3248;flex:none}
.ch-turn i.w{background:#FBF8F3}.ch-turn i.b{background:#2A2433}
.ch-think{margin-left:auto;width:16px;height:16px;border-radius:50%;border:2px solid var(--w-line);border-top-color:var(--btn);animation:chSpin .8s linear infinite}
@keyframes chSpin{to{transform:rotate(360deg)}}
.ch-caps{font-size:20px;line-height:1.15;min-height:24px;font-family:"DejaVu Sans",sans-serif;word-break:break-all}
.ch-moves{flex:1;overflow:auto;font-size:13px;font-variant-numeric:tabular-nums;display:grid;grid-template-columns:28px 1fr 1fr;gap:3px 6px;align-content:start;min-height:60px}
.ch.col .ch-moves{display:none}
.ch-moves b{opacity:.5;font-weight:400}
.ch-promo{display:flex;gap:6px}.ch-promo button{width:58px;height:58px;border-radius:12px;background:var(--w-field);font-size:40px;font-family:"DejaVu Sans",sans-serif;color:var(--w-fg)}
.ch-promo button:hover{background:var(--btn);color:var(--btn-fg)}

/* Mayın Avı */
.mn{position:absolute;inset:0;display:grid;place-items:center;padding:14px}
.mn-g{display:grid;gap:2px;padding:6px;border-radius:12px;background:var(--w-line)}
.mn-c{width:var(--cs);height:var(--cs);border-radius:calc(var(--cs) * .18);display:grid;place-items:center;font-size:calc(var(--cs) * .56);font-weight:700;background:color-mix(in srgb,var(--btn) 20%,var(--w-card));cursor:pointer;font-variant-numeric:tabular-nums;transition:background .1s,transform .1s;padding:0}
.mn-c:hover{background:color-mix(in srgb,var(--btn) 30%,var(--w-card))}
.mn-c.o{background:var(--w-card);cursor:default;animation:mnOpen .18s}
@keyframes mnOpen{from{transform:scale(.7);opacity:.4}}
.mn-c svg{width:62%;height:62%}
.mn-c.f{color:#D23B4E}.mn-c.boom{background:#E5485F!important;color:#fff}.mn-c.x{color:var(--w-fg);opacity:.55}
.mn-c.n1{color:#2F6FD0}.mn-c.n2{color:#2B8A4E}.mn-c.n3{color:#D23B4E}.mn-c.n4{color:#5B3FB8}.mn-c.n5{color:#A4532A}.mn-c.n6{color:#1F8A8A}.mn-c.n7{color:#333}.mn-c.n8{color:#777}
body[data-theme=koyu] .mn-c.n1{color:#78A6F2}body[data-theme=koyu] .mn-c.n2{color:#5EC489}body[data-theme=koyu] .mn-c.n3{color:#F2788A}body[data-theme=koyu] .mn-c.n4{color:#B39BF2}body[data-theme=koyu] .mn-c.n5{color:#E3A06F}body[data-theme=koyu] .mn-c.n6{color:#5FD0D0}body[data-theme=koyu] .mn-c.n7{color:#ddd}
body.noanim .mn-c.o{animation:none}

/* Kristal Yolu */
.kr{position:absolute;inset:0;background:#120F1C;touch-action:none}
.kr canvas{position:absolute;inset:0;width:100%!important;height:100%!important;display:block}
.kr-hud{position:absolute;left:16px;top:14px;display:flex;gap:10px;pointer-events:none}
.kr-hud span{background:rgba(20,16,32,.55);color:#fff;border-radius:10px;padding:6px 11px;font-variant-numeric:tabular-nums;font-weight:600;font-size:15px;display:flex;gap:6px;align-items:center}
.kr-hud svg{width:15px;height:15px}
.kr-fps{position:absolute;right:14px;top:14px;color:rgba(255,255,255,.6);font-size:12px;font-variant-numeric:tabular-nums;pointer-events:none}
.kr-q{font-size:12.5px;opacity:.75}
`;
  let styled = false;
  const KEY = 'hama:oyunlar';
  const store = {
    all() { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch { return {}; } },
    get(k, d) { const o = this.all(); return k in o ? o[k] : d; },
    set(k, v) { const o = this.all(); o[k] = v; try { localStorage.setItem(KEY, JSON.stringify(o)); } catch { /* */ } },
  };
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const fmtT = (s) => { s = Math.max(0, Math.floor(s)); const m = Math.floor(s / 60); return `${m}:${String(s % 60).padStart(2, '0')}`; };
  const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const VS = '︎';
  const SV = (d, extra = '') => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" ${extra}>${d}</svg>`;
  const IC = {
    sudoku: SV('<rect x="3.5" y="3.5" width="17" height="17" rx="2.5"/><path d="M9.2 3.5v17M14.8 3.5v17M3.5 9.2h17M3.5 14.8h17"/>'),
    kart: SV('<rect x="8" y="3.5" width="11" height="15" rx="2" transform="rotate(10 13.5 11)"/><rect x="4.5" y="5.5" width="11" height="15" rx="2" fill="var(--w-card)"/><path d="M10 10.5l-2 2.6 2 2.6 2-2.6z" fill="currentColor"/>'),
    satranc: SV('<path d="M6.5 20.5h11M8 17.5h8M9 17.5l.7-7h4.6l.7 7M7.5 4v3.5l1.5 3h6l1.5-3V4h-2.2v1.6h-1.5V4h-1.6v1.6H9.7V4z"/>'),
    mayin: SV('<circle cx="12" cy="13" r="5.5"/><path d="M12 4v2.5M12 19.5V22M3 13h2.5M18.5 13H21M5.6 6.6l1.8 1.8M16.6 17.6l1.8 1.8M18.4 6.6l-1.8 1.8M7.4 17.6l-1.8 1.8"/><path d="M10 11.2a2 2 0 0 1 2-1.4"/>'),
    kristal: SV('<path d="M12 3l6 6.5-6 11.5-6-11.5z"/><path d="M6 9.5h12M12 3l-2.2 6.5L12 21l2.2-11.5z"/>'),
    undo: SV('<path d="M9 14L4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>'),
    pen: SV('<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>'),
    erase: SV('<path d="M20 20H9L4.5 15.5a2 2 0 0 1 0-2.8l8.2-8.2a2 2 0 0 1 2.8 0l4 4a2 2 0 0 1 0 2.8L12 18.8"/>'),
    bulb: SV('<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.4 1.1 2.2h5c0-.8.4-1.6 1.1-2.2A6 6 0 0 0 12 3z"/>'),
    flag: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M6 21V4h1.8v1h10.4l-2.4 4.5 2.4 4.5H7.8v7z"/></svg>',
    mine: '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="12" r="6"/><path d="M11 2h2v4h-2zM11 18h2v4h-2zM2 11h4v2H2zM18 11h4v2h-4zM4.2 5.6l1.4-1.4 2.8 2.8L7 8.4zM16.6 17.6 18 16.2l2.8 2.8-1.4 1.4zM18 4.2l1.4 1.4-2.8 2.8L15.2 7zM5.6 19.8 4.2 18.4 7 15.6l1.4 1.4z"/><circle cx="10" cy="10" r="1.6" fill="#fff" opacity=".7"/></svg>',
    gem: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 3l6 6.5-6 11.5-6-11.5z"/></svg>',
    recycle: SV('<path d="M4 12a8 8 0 0 1 14-5.3L20 9"/><path d="M20 4v5h-5"/><path d="M20 12a8 8 0 0 1-14 5.3L4 15"/><path d="M4 20v-5h5"/>'),
  };

  /* ---------------- Ortak ---------------- */
  function overlay(stage, title, text, btns, big) {
    const o = el('div', 'oy-over');
    o.innerHTML = `<div class="oy-card"><h2></h2>${big != null ? '<div class="big"></div>' : ''}<p></p><div class="row"></div></div>`;
    o.querySelector('h2').textContent = title; o.querySelector('p').textContent = text || ''; if (!text) o.querySelector('p').remove();
    if (big != null) o.querySelector('.big').textContent = big;
    const row = o.querySelector('.row');
    for (const [label, fn, ghost] of btns) { const b = el('button', 'sbtn' + (ghost ? ' ghost' : '')); b.textContent = label; b.onclick = () => { o.remove(); if (fn) fn(); }; row.appendChild(b); }
    stage.appendChild(o); setTimeout(() => { const b = row.querySelector('.sbtn:not(.ghost)') || row.querySelector('.sbtn'); if (b) b.focus(); }, 30);
    return o;
  }
  // Saniye sayacı: pencere küçültülünce durur
  function clock(ctx, onTick) {
    let sec = 0, run = false, tm = null;
    const tick = () => { if (run && !ctx.hidden()) { sec++; onTick(sec); } };
    return {
      start(s) { if (s != null) sec = s; run = true; if (!tm) tm = setInterval(tick, 1000); onTick(sec); },
      stop() { run = false; }, get sec() { return sec; }, reset() { sec = 0; run = false; onTick(0); },
      dispose() { clearInterval(tm); tm = null; },
    };
  }
  const seg = (items, cur, onPick) => {
    const s = el('div', 'oy-seg');
    for (const [k, n] of items) { const b = el('button', k === cur ? 'on' : ''); b.textContent = n; b.onclick = () => { s.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b)); onPick(k); }; s.appendChild(b); }
    return s;
  };
  const btn = (label, fn, ghost = true) => { const b = el('button', 'sbtn' + (ghost ? ' ghost' : '')); b.textContent = label; b.onclick = fn; return b; };

  /* ---------------- Sudoku ---------------- */
  function sdCount(grid, limit, rand) {
    const g = grid.slice(), R = new Array(9).fill(0), C = new Array(9).fill(0), B = new Array(9).fill(0);
    for (let i = 0; i < 81; i++) { const v = g[i]; if (!v) continue; const r = (i / 9) | 0, c = i % 9, b = ((r / 3) | 0) * 3 + ((c / 3) | 0), bit = 1 << v; if ((R[r] | C[c] | B[b]) & bit) return { n: 0 }; R[r] |= bit; C[c] |= bit; B[b] |= bit; }
    let n = 0, sol = null;
    const order = rand ? shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9]) : [1, 2, 3, 4, 5, 6, 7, 8, 9];
    const rec = () => {
      let best = -1, bm = 0, bc = 10;
      for (let i = 0; i < 81; i++) {
        if (g[i]) continue;
        const r = (i / 9) | 0, c = i % 9, b = ((r / 3) | 0) * 3 + ((c / 3) | 0), m = ~(R[r] | C[c] | B[b]) & 0x3FE;
        let cnt = 0; for (let x = m; x; x &= x - 1) cnt++;
        if (cnt < bc) { bc = cnt; best = i; bm = m; if (!cnt) return; }
      }
      if (best < 0) { n++; if (!sol) sol = g.slice(); return; }
      const r = (best / 9) | 0, c = best % 9, b = ((r / 3) | 0) * 3 + ((c / 3) | 0);
      for (const v of order) {
        const bit = 1 << v; if (!(bm & bit)) continue;
        g[best] = v; R[r] |= bit; C[c] |= bit; B[b] |= bit;
        rec();
        g[best] = 0; R[r] &= ~bit; C[c] &= ~bit; B[b] &= ~bit;
        if (n >= limit) return;
      }
    };
    rec();
    return { n, sol };
  }
  function sdMake(diff) {
    const sol = sdCount(new Array(81).fill(0), 1, true).sol;
    const want = { kolay: 38, orta: 47, zor: 54 }[diff] || 47;
    const puz = sol.slice(); let removed = 0;
    for (const i of shuffle([...Array(81).keys()])) {
      if (removed >= want) break;
      const v = puz[i]; puz[i] = 0;
      if (sdCount(puz, 2).n !== 1) puz[i] = v; else removed++;
    }
    return { puz, sol };
  }
  function Sudoku(ctx) {
    const { t, stage, ctl, status } = ctx;
    let S = store.get('sudoku', null), sel = -1, notesMode = false;
    const root = el('div', 'sd'), grid = el('div', 'sd-grid'), side = el('div', 'sd-side'), pad = el('div', 'sd-pad'), tools = el('div', 'sd-tools');
    root.append(grid, side); side.append(pad, tools); stage.appendChild(root);
    for (let i = 0; i < 81; i++) { const c = el('div', 'sd-c'); c.dataset.i = i; grid.appendChild(c); }
    for (let v = 1; v <= 9; v++) { const b = el('button', '', `${v}<small></small>`); b.dataset.v = v; pad.appendChild(b); }
    tools.innerHTML = `<button data-t="undo">${IC.undo}${t('Geri al')}</button><button data-t="erase">${IC.erase}${t('Sil')}</button><button data-t="notes">${IC.pen}${t('Not')}</button><button data-t="hint">${IC.bulb}${t('İpucu')}</button>`;
    tools.style.gridTemplateColumns = 'repeat(4,1fr)';
    let hist = [];
    const st = el('span'); status.append(st);
    const tm = clock(ctx, (s) => { if (S) S.time = s; draw(true); });
    const save = () => { if (S) store.set('sudoku', S); };
    const diffN = { kolay: t('Kolay'), orta: t('Orta'), zor: t('Zor') };
    let diff = (S && S.diff) || store.get('sudokuDiff', 'orta');
    ctl.append(seg([['kolay', t('Kolay')], ['orta', t('Orta')], ['zor', t('Zor')]], diff, (k) => { diff = k; store.set('sudokuDiff', k); newGame(); }), btn(t('Yeni oyun'), () => newGame()));
    function newGame() {
      const g = sdMake(diff);
      S = { diff, puz: g.puz, sol: g.sol, cur: g.puz.slice(), notes: new Array(81).fill(0), time: 0, mist: 0, hints: 0, done: false };
      hist = []; sel = -1; tm.reset(); tm.start(0); save(); draw();
    }
    const peers = (i) => { const r = (i / 9) | 0, c = i % 9, br = r - (r % 3), bc = c - (c % 3), o = []; for (let k = 0; k < 9; k++) { o.push(r * 9 + k, k * 9 + c, (br + ((k / 3) | 0)) * 9 + bc + (k % 3)); } return o; };
    function draw(onlyStatus) {
      if (!S) return;
      st.innerHTML = `<span><i>${diffN[S.diff]}</i></span><span><i>${t('Hata')}</i>${S.mist}</span><span><i>${t('Süre')}</i>${fmtT(S.time)}</span>`;
      if (onlyStatus) return;
      const sv = sel >= 0 ? S.cur[sel] : 0, pe = sel >= 0 ? new Set(peers(sel)) : new Set();
      const cnt = new Array(10).fill(0); S.cur.forEach((v, i) => { if (v && v === S.sol[i]) cnt[v]++; });
      grid.querySelectorAll('.sd-c').forEach((c, i) => {
        const v = S.cur[i], g = !!S.puz[i];
        c.className = 'sd-c' + (g ? ' g' : '') + (i === sel ? ' sel' : sv && v === sv ? ' same' : pe.has(i) ? ' hl' : '') + (v && !g && v !== S.sol[i] ? ' bad' : '');
        if (v) c.textContent = v;
        else if (S.notes[i]) { let h = '<div class="sd-n">'; for (let k = 1; k <= 9; k++) h += `<span>${S.notes[i] & (1 << k) ? k : ''}</span>`; c.innerHTML = h + '</div>'; }
        else c.textContent = '';
      });
      pad.querySelectorAll('button').forEach((b) => { const v = +b.dataset.v; b.classList.toggle('done', cnt[v] >= 9); b.querySelector('small').textContent = cnt[v] >= 9 ? '' : 9 - cnt[v]; });
      tools.querySelector('[data-t="notes"]').classList.toggle('on', notesMode);
    }
    function push() { hist.push({ cur: S.cur.slice(), notes: S.notes.slice() }); if (hist.length > 200) hist.shift(); }
    function put(v) {
      if (!S || S.done || sel < 0 || S.puz[sel]) return;
      push();
      if (notesMode && v) { if (S.cur[sel]) { hist.pop(); return; } S.notes[sel] ^= 1 << v; }
      else if (!v) { S.cur[sel] = 0; S.notes[sel] = 0; }
      else if (S.cur[sel] === v) S.cur[sel] = 0;
      else {
        S.cur[sel] = v; S.notes[sel] = 0;
        if (v !== S.sol[sel]) S.mist++;
        else { for (const p of peers(sel)) S.notes[p] &= ~(1 << v); const c = grid.children[sel]; c.classList.remove('pop'); void c.offsetWidth; c.classList.add('pop'); }
      }
      save(); draw(); check();
    }
    function check() {
      if (!S.cur.every((v, i) => v === S.sol[i])) return;
      S.done = true; tm.stop(); save();
      const bk = 'sudokuBest_' + S.diff, best = store.get(bk, 0), rec = !best || S.time < best;
      if (rec) store.set(bk, S.time);
      overlay(stage, rec ? t('Yeni rekor!') : t('Tebrikler!'), `${diffN[S.diff]} · ${t('Hata')}: ${S.mist}${!rec && best ? ` · ${t('En iyi')}: ${fmtT(best)}` : ''}`, [[t('Yeni oyun'), newGame]], fmtT(S.time));
    }
    grid.addEventListener('pointerdown', (e) => { const c = e.target.closest('.sd-c'); if (!c) return; sel = +c.dataset.i; draw(); });
    pad.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) put(+b.dataset.v); });
    tools.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b || !S) return; const k = b.dataset.t;
      if (k === 'notes') { notesMode = !notesMode; draw(); }
      if (k === 'erase') put(0);
      if (k === 'undo' && hist.length && !S.done) { const h = hist.pop(); S.cur = h.cur; S.notes = h.notes; save(); draw(); }
      if (k === 'hint' && !S.done) {
        let i = sel >= 0 && !S.puz[sel] && S.cur[sel] !== S.sol[sel] ? sel : -1;
        if (i < 0) { const em = []; S.cur.forEach((v, j) => { if (v !== S.sol[j]) em.push(j); }); if (!em.length) return; i = em[(Math.random() * em.length) | 0]; }
        push(); sel = i; S.cur[i] = S.sol[i]; S.notes[i] = 0; S.hints++; for (const p of peers(i)) S.notes[p] &= ~(1 << S.sol[i]); save(); draw(); check();
      }
    });
    const layout = () => {
      const W = stage.clientWidth, H = stage.clientHeight; if (!W || !H) return;
      const row = W - 36 - 230 >= Math.min(H - 36, 640) * 0.8;
      root.classList.toggle('col', !row);
      let sz, pb;
      if (row) { sz = Math.min(H - 36, W - 36 - 240, 660); pb = Math.max(44, Math.min(64, (sz - 120) / 4.2)); }
      else { pb = Math.max(32, Math.min(52, (W - 36 - 8 * 8) / 9)); sz = Math.min(W - 36, H - 36 - pb - 80, 660); }
      root.style.setProperty('--sz', Math.max(200, Math.floor(sz / 9) * 9) + 'px'); root.style.setProperty('--pb', Math.floor(pb) + 'px');
    };
    const ro = new ResizeObserver(layout); ro.observe(stage); layout();
    if (!S || S.done) newGame(); else { diff = S.diff; tm.start(S.time); draw(); }
    return {
      key(e) {
        if (!S) return;
        if (/^[1-9]$/.test(e.key)) { put(+e.key); e.preventDefault(); return; }
        if (e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') { put(0); e.preventDefault(); return; }
        if (e.key === 'n' || e.key === 'N') { notesMode = !notesMode; draw(); return; }
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { tools.querySelector('[data-t="undo"]').click(); e.preventDefault(); return; }
        const mv = { ArrowUp: -9, ArrowDown: 9, ArrowLeft: -1, ArrowRight: 1 }[e.key];
        if (mv) { e.preventDefault(); if (sel < 0) sel = 40; else { const r = (sel / 9) | 0, c = sel % 9; if (mv === -1 && c > 0) sel--; if (mv === 1 && c < 8) sel++; if (mv === -9 && r > 0) sel -= 9; if (mv === 9 && r < 8) sel += 9; } draw(); }
      },
      destroy() { tm.dispose(); ro.disconnect(); save(); },
    };
  }

  /* ---------------- Solitaire (Klondike) ---------------- */
  const SUITS = ['♠', '♥', '♦', '♣'], RANKS = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
  const red = (c) => c.s === 1 || c.s === 2;
  function Solitaire(ctx) {
    const { t, stage, ctl, status } = ctx;
    const root = el('div', 'kt'); stage.appendChild(root);
    let draw3 = store.get('kartDraw', 1) === 3, S = null, hist = [], geo = null, drag = null, auto = null;
    const st = el('span'); status.append(st);
    const tm = clock(ctx, () => drawStatus());
    const cardEl = new Map();
    const slots = { stock: el('div', 'kt-slot', IC.recycle), waste: el('div', 'kt-slot'), f: [0, 1, 2, 3].map(() => el('div', 'kt-slot', 'A')), t: [0, 1, 2, 3, 4, 5, 6].map(() => el('div', 'kt-slot', 'K')) };
    root.append(slots.stock, slots.waste, ...slots.f, ...slots.t);
    slots.stock.style.cursor = 'pointer';
    for (let s = 0; s < 4; s++) for (let r = 1; r <= 13; r++) {
      const id = s * 13 + r - 1, fc = r > 10;
      const e = el('div', 'kc' + (s === 1 || s === 2 ? ' red' : '') + (fc ? ' fc' : ''), `<span class="tl">${RANKS[r]}<i>${SUITS[s]}${VS}</i></span><span class="ce">${fc ? RANKS[r] + '<small style="font-size:.6em">' + SUITS[s] + VS + '</small>' : SUITS[s] + VS}</span><span class="br">${RANKS[r]}<i>${SUITS[s]}${VS}</i></span>`);
      e.dataset.id = id; cardEl.set(id, e); root.appendChild(e);
    }
    const autoBtn = btn(t('Bitir'), () => finish(), false); autoBtn.hidden = true;
    ctl.append(seg([['1', t('1 kart')], ['3', t('3 kart')]], draw3 ? '3' : '1', (k) => { draw3 = k === '3'; store.set('kartDraw', draw3 ? 3 : 1); newGame(); }), btn(t('Yeni oyun'), () => newGame()), btn(t('Geri al'), () => undo()), autoBtn);
    function newGame() {
      clearInterval(auto); auto = null;
      const deck = shuffle([...Array(52).keys()].map((id) => ({ id, s: (id / 13) | 0, r: (id % 13) + 1, up: false })));
      const tab = [[], [], [], [], [], [], []];
      for (let i = 0; i < 7; i++) for (let j = i; j < 7; j++) { const c = deck.pop(); c.up = j === i; tab[j].push(c); }
      S = { stock: deck, waste: [], f: [[], [], [], []], t: tab, moves: 0 };
      hist = []; tm.reset(); tm.start(0);
      root.classList.add('noanim'); layout(); void root.offsetWidth; root.classList.remove('noanim');
    }
    const snap = () => { hist.push(JSON.stringify(S)); if (hist.length > 300) hist.shift(); };
    function undo() { if (!hist.length || auto) return; S = JSON.parse(hist.pop()); layout(); }
    function drawStatus() { st.innerHTML = `<span><i>${t('Hamle')}</i>${S ? S.moves : 0}</span><span><i>${t('Süre')}</i>${fmtT(tm.sec)}</span>`; }
    function computeGeo() {
      const W = root.clientWidth, H = root.clientHeight, pad = Math.max(10, Math.min(22, W * 0.02)), gap = Math.max(6, Math.min(16, W * 0.012));
      let cw = Math.min((W - pad * 2 - gap * 6) / 7, (H - pad * 2) / (1.42 * 2 + 1.42 * 0.26 * 6 + 0.3), 130);
      cw = Math.max(36, Math.floor(cw)); const ch = Math.round(cw * 1.42);
      const x0 = Math.round((W - (cw * 7 + gap * 6)) / 2);
      return { W, H, pad, gap, cw, ch, x: (i) => x0 + i * (cw + gap), top: pad, ty: pad + ch + gap * 1.6 };
    }
    function place(e, x, y, z, up) { e.style.left = x + 'px'; e.style.top = y + 'px'; e.style.zIndex = z; e.classList.toggle('down', !up); }
    function layout() {
      if (!S) return; geo = computeGeo(); const G = geo;
      root.style.setProperty('--cw', G.cw + 'px'); root.style.setProperty('--ch', G.ch + 'px');
      const ps = (e, x, y) => { e.style.left = x + 'px'; e.style.top = y + 'px'; };
      ps(slots.stock, G.x(0), G.top); ps(slots.waste, G.x(1), G.top); slots.f.forEach((s, i) => ps(s, G.x(3 + i), G.top)); slots.t.forEach((s, i) => ps(s, G.x(i), G.ty));
      slots.stock.style.opacity = S.stock.length ? 0 : 1;
      S.stock.forEach((c, i) => place(cardEl.get(c.id), G.x(0), G.top, 10 + i, false));
      const wv = draw3 ? 3 : 1, wn = S.waste.length;
      S.waste.forEach((c, i) => { const k = Math.max(0, i - Math.max(0, wn - wv)); place(cardEl.get(c.id), G.x(1) + k * G.cw * 0.22, G.top, 100 + i, true); });
      S.f.forEach((p, fi) => p.forEach((c, i) => place(cardEl.get(c.id), G.x(3 + fi), G.top, 200 + i, true)));
      S.t.forEach((p, ti) => {
        let du = G.ch * 0.27, dd = G.ch * 0.12; const need = p.reduce((a, c, i) => a + (i < p.length - 1 ? (c.up ? du : dd) : 0), 0), avail = G.H - G.ty - G.pad - G.ch;
        if (need > avail && need > 0) { const k = avail / need; du *= k; dd *= k; }
        let y = G.ty; p.forEach((c, i) => { place(cardEl.get(c.id), G.x(ti), y, 300 + i, c.up); y += c.up ? du : dd; });
      });
      const canAuto = !S.stock.length && !S.waste.length && S.t.every((p) => p.every((c) => c.up)) && S.f.some((p) => p.length < 13);
      autoBtn.hidden = !canAuto; drawStatus();
    }
    const top = (a) => a[a.length - 1];
    const canTab = (c, p) => { const tp = top(p); return tp ? tp.up && red(tp) !== red(c) && tp.r === c.r + 1 : c.r === 13; };
    const canF = (c, p) => { const tp = top(p); return tp ? tp.s === c.s && tp.r === c.r - 1 : c.r === 1; };
    // Kartın yeri: [tür, yığın no, sıra]
    function where(id) {
      let i = S.waste.findIndex((c) => c.id === id); if (i >= 0) return ['w', 0, i];
      for (let k = 0; k < 4; k++) { i = S.f[k].findIndex((c) => c.id === id); if (i >= 0) return ['f', k, i]; }
      for (let k = 0; k < 7; k++) { i = S.t[k].findIndex((c) => c.id === id); if (i >= 0) return ['t', k, i]; }
      i = S.stock.findIndex((c) => c.id === id); if (i >= 0) return ['s', 0, i];
      return null;
    }
    const pileOf = (w) => (w[0] === 'w' ? S.waste : w[0] === 'f' ? S.f[w[1]] : w[0] === 't' ? S.t[w[1]] : S.stock);
    function moveTo(w, dest, di) {
      const src = pileOf(w), cards = src.slice(w[2]), dp = dest === 'f' ? S.f[di] : S.t[di];
      if (dest === 'f' ? cards.length !== 1 || !canF(cards[0], dp) : !canTab(cards[0], dp)) return false;
      snap(); src.splice(w[2]); dp.push(...cards);
      if (w[0] === 't' && src.length && !top(src).up) top(src).up = true;
      S.moves++; layout(); checkWin(); return true;
    }
    function drawStock() {
      if (auto) return; snap();
      if (!S.stock.length) { if (!S.waste.length) { hist.pop(); return; } S.stock = S.waste.reverse().map((c) => ({ ...c, up: false })); S.waste = []; }
      else { const n = draw3 ? 3 : 1; for (let i = 0; i < n && S.stock.length; i++) { const c = S.stock.pop(); c.up = true; S.waste.push(c); } }
      S.moves++; layout();
    }
    function autoMove(id) {
      const w = where(id); if (!w || w[0] === 's') return;
      const src = pileOf(w), c = src[w[2]];
      if (!c.up || (w[0] !== 't' && w[2] !== src.length - 1)) return;
      if (w[2] === src.length - 1 && w[0] !== 'f') for (let k = 0; k < 4; k++) if (moveTo(w, 'f', k)) return;
      const order = [...Array(7).keys()].sort((a, b) => (S.t[b].length > 0) - (S.t[a].length > 0));
      for (const k of order) { if (w[0] === 't' && k === w[1]) continue; if (c.r === 13 && w[0] === 't' && w[2] === 0) continue; if (moveTo(w, 't', k)) return; }
      const e = cardEl.get(id); e.classList.remove('shake'); void e.offsetWidth; e.classList.add('shake');
    }
    function finish() {
      if (auto) return; autoBtn.hidden = true;
      auto = setInterval(() => {
        for (let k = 0; k < 7; k++) { const p = S.t[k]; if (!p.length) continue; for (let f = 0; f < 4; f++) if (canF(top(p), S.f[f])) { S.f[f].push(p.pop()); S.moves++; layout(); if (checkWin()) { clearInterval(auto); auto = null; } return; } }
        clearInterval(auto); auto = null;
      }, ctx.noanim() ? 10 : 90);
    }
    function checkWin() {
      if (!S.f.every((p) => p.length === 13)) return false;
      tm.stop(); const best = store.get('kartBest' + (draw3 ? 3 : 1), 0), rec = !best || tm.sec < best; if (rec) store.set('kartBest' + (draw3 ? 3 : 1), tm.sec);
      setTimeout(() => overlay(stage, rec ? t('Yeni rekor!') : t('Tebrikler!'), `${S.moves} ${t('hamle')}${!rec && best ? ` · ${t('En iyi')}: ${fmtT(best)}` : ''}`, [[t('Yeni oyun'), newGame]], fmtT(tm.sec)), 400);
      return true;
    }
    // Sürükle bırak; sürüklenmeden bırakılırsa en uygun yere gider
    root.addEventListener('pointerdown', (e) => {
      if (e.button > 0 || auto) return;
      if (e.target.closest('.kt-slot') === slots.stock) { drawStock(); return; }
      const ce = e.target.closest('.kc'); if (!ce) return;
      const id = +ce.dataset.id, w = where(id); if (!w) return;
      if (w[0] === 's') { drawStock(); return; }
      const src = pileOf(w); if (!src[w[2]].up) return;
      if (w[0] !== 't' && w[2] !== src.length - 1) return;
      const els = src.slice(w[2]).map((c) => cardEl.get(c.id));
      drag = { id, w, els, x: e.clientX, y: e.clientY, moved: false, start: els.map((x) => [parseFloat(x.style.left), parseFloat(x.style.top)]) };
      root.setPointerCapture(e.pointerId);
    });
    root.addEventListener('pointermove', (e) => {
      if (!drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!drag.moved && Math.hypot(dx, dy) < 5) return;
      if (!drag.moved) { drag.moved = true; drag.els.forEach((x, i) => { x.classList.add('drag'); x.style.zIndex = 1000 + i; }); }
      drag.els.forEach((x, i) => { x.style.left = drag.start[i][0] + dx + 'px'; x.style.top = drag.start[i][1] + dy + 'px'; });
    });
    const endDrag = (e) => {
      if (!drag) return; const d = drag; drag = null; d.els.forEach((x) => x.classList.remove('drag'));
      if (!d.moved) { autoMove(d.id); return; }
      const G = geo, cx = parseFloat(d.els[0].style.left) + G.cw / 2, cy = parseFloat(d.els[0].style.top) + G.ch / 2;
      const col = Math.round((cx - G.x(0) - G.cw / 2) / (G.cw + G.gap));
      let ok = false;
      if (col >= 0 && col < 7) {
        if (cy < G.ty - G.gap / 2 && col >= 3) ok = moveTo(d.w, 'f', col - 3);
        else if (cy >= G.ty - G.ch * 0.4) ok = moveTo(d.w, 't', col);
      }
      if (!ok) layout();
    };
    root.addEventListener('pointerup', endDrag); root.addEventListener('pointercancel', endDrag);
    const ro = new ResizeObserver(() => { if (S) { root.classList.add('noanim'); layout(); void root.offsetWidth; root.classList.remove('noanim'); } }); ro.observe(root);
    newGame();
    return {
      key(e) { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { undo(); e.preventDefault(); } else if (e.key === ' ' || e.key === 'Enter') { drawStock(); e.preventDefault(); } },
      destroy() { tm.dispose(); ro.disconnect(); clearInterval(auto); },
    };
  }

  /* ---------------- Satranç ----------------
     Motor hem pencerede (kurallar) hem ayrı bir işçide (bilgisayarın hamlesi) çalışır; düşünürken masaüstü donmaz. */
  function ChessCore() {
    const KN = [-33, -31, -18, -14, 14, 18, 31, 33], KG = [-17, -16, -15, -1, 1, 15, 16, 17], BD = [-17, -15, 15, 17], RD = [-16, -1, 1, 16];
    const V = { P: 100, N: 320, B: 330, R: 500, Q: 900, K: 0 };
    const ok = (s) => (s & 0x88) === 0;
    const isW = (p) => p !== '' && p === p.toUpperCase();
    const PST = {
      P: [0, 0, 0, 0, 0, 0, 0, 0, 50, 50, 50, 50, 50, 50, 50, 50, 10, 10, 20, 30, 30, 20, 10, 10, 5, 5, 10, 25, 25, 10, 5, 5, 0, 0, 0, 20, 20, 0, 0, 0, 5, -5, -10, 0, 0, -10, -5, 5, 5, 10, 10, -20, -20, 10, 10, 5, 0, 0, 0, 0, 0, 0, 0, 0],
      N: [-50, -40, -30, -30, -30, -30, -40, -50, -40, -20, 0, 0, 0, 0, -20, -40, -30, 0, 10, 15, 15, 10, 0, -30, -30, 5, 15, 20, 20, 15, 5, -30, -30, 0, 15, 20, 20, 15, 0, -30, -30, 5, 10, 15, 15, 10, 5, -30, -40, -20, 0, 5, 5, 0, -20, -40, -50, -40, -30, -30, -30, -30, -40, -50],
      B: [-20, -10, -10, -10, -10, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 10, 10, 5, 0, -10, -10, 5, 5, 10, 10, 5, 5, -10, -10, 0, 10, 10, 10, 10, 0, -10, -10, 10, 10, 10, 10, 10, 10, -10, -10, 5, 0, 0, 0, 0, 5, -10, -20, -10, -10, -10, -10, -10, -10, -20],
      R: [0, 0, 0, 0, 0, 0, 0, 0, 5, 10, 10, 10, 10, 10, 10, 5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, 0, 0, 0, 5, 5, 0, 0, 0],
      Q: [-20, -10, -10, -5, -5, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 5, 5, 5, 0, -10, -5, 0, 5, 5, 5, 5, 0, -5, 0, 0, 5, 5, 5, 5, 0, -5, -10, 5, 5, 5, 5, 5, 0, -10, -10, 0, 5, 0, 0, 0, 0, -10, -20, -10, -10, -5, -5, -10, -10, -20],
      K: [-30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -20, -30, -30, -40, -40, -30, -30, -20, -10, -20, -20, -20, -20, -20, -20, -10, 20, 20, 0, 0, 0, 0, 20, 20, 20, 30, 10, 0, 0, 10, 30, 20],
      E: [-50, -40, -30, -20, -20, -30, -40, -50, -30, -20, -10, 0, 0, -10, -20, -30, -30, -10, 20, 30, 30, 20, -10, -30, -30, -10, 30, 40, 40, 30, -10, -30, -30, -10, 30, 40, 40, 30, -10, -30, -30, -10, 20, 30, 30, 20, -10, -30, -30, -30, 0, 0, 0, 0, -30, -30, -50, -30, -30, -30, -30, -30, -30, -50],
    };
    function start() {
      const b = new Array(128).fill(''), back = 'RNBQKBNR';
      for (let c = 0; c < 8; c++) { b[c] = back[c].toLowerCase(); b[16 + c] = 'p'; b[96 + c] = 'P'; b[112 + c] = back[c]; }
      return { b, w: true, ca: 15, ep: -1, hm: 0, kw: 0x74, kb: 0x04 };
    }
    function attacked(pos, sq, byW) {
      const b = pos.b;
      if (byW) { if (ok(sq + 15) && b[sq + 15] === 'P') return true; if (ok(sq + 17) && b[sq + 17] === 'P') return true; }
      else { if (ok(sq - 15) && b[sq - 15] === 'p') return true; if (ok(sq - 17) && b[sq - 17] === 'p') return true; }
      const n = byW ? 'N' : 'n', k = byW ? 'K' : 'k', bb = byW ? 'B' : 'b', r = byW ? 'R' : 'r', q = byW ? 'Q' : 'q';
      for (const o of KN) { const s = sq + o; if (ok(s) && b[s] === n) return true; }
      for (const o of KG) { const s = sq + o; if (ok(s) && b[s] === k) return true; }
      for (const d of BD) { let s = sq + d; while (ok(s)) { const p = b[s]; if (p) { if (p === bb || p === q) return true; break; } s += d; } }
      for (const d of RD) { let s = sq + d; while (ok(s)) { const p = b[s]; if (p) { if (p === r || p === q) return true; break; } s += d; } }
      return false;
    }
    function gen(pos, capsOnly) {
      const b = pos.b, w = pos.w, out = [];
      const add = (f, t, p, extra) => {
        const c = b[t];
        if (p.toUpperCase() === 'P' && ((t >> 4) === 0 || (t >> 4) === 7)) { for (const pr of 'QRBN') out.push({ f, t, p, c, pr, ...extra }); }
        else out.push({ f, t, p, c, pr: '', ...extra });
      };
      for (let f = 0; f < 128; f++) {
        if (f & 0x88) { f += 7; continue; }
        const p = b[f]; if (!p || isW(p) !== w) continue;
        const T = p.toUpperCase();
        if (T === 'P') {
          const d = w ? -16 : 16, one = f + d;
          if (!capsOnly && ok(one) && !b[one]) { add(f, one, p); const two = one + d; if (((w && (f >> 4) === 6) || (!w && (f >> 4) === 1)) && !b[two]) out.push({ f, t: two, p, c: '', pr: '' }); }
          else if (capsOnly && ok(one) && !b[one] && ((one >> 4) === 0 || (one >> 4) === 7)) add(f, one, p);
          for (const s of [one - 1, one + 1]) { if (!ok(s)) continue; if (b[s] && isW(b[s]) !== w) add(f, s, p); else if (s === pos.ep) out.push({ f, t: s, p, c: w ? 'p' : 'P', pr: '', ep: true }); }
          continue;
        }
        if (T === 'N' || T === 'K') {
          for (const o of T === 'N' ? KN : KG) { const s = f + o; if (!ok(s)) continue; const q = b[s]; if (q ? isW(q) !== w : !capsOnly) add(f, s, p); }
          if (T === 'K' && !capsOnly) {
            if (w && f === 0x74) {
              if (pos.ca & 1 && !b[0x75] && !b[0x76] && b[0x77] === 'R' && !attacked(pos, 0x74, false) && !attacked(pos, 0x75, false) && !attacked(pos, 0x76, false)) out.push({ f, t: 0x76, p, c: '', pr: '', cs: true });
              if (pos.ca & 2 && !b[0x73] && !b[0x72] && !b[0x71] && b[0x70] === 'R' && !attacked(pos, 0x74, false) && !attacked(pos, 0x73, false) && !attacked(pos, 0x72, false)) out.push({ f, t: 0x72, p, c: '', pr: '', cs: true });
            }
            if (!w && f === 0x04) {
              if (pos.ca & 4 && !b[0x05] && !b[0x06] && b[0x07] === 'r' && !attacked(pos, 0x04, true) && !attacked(pos, 0x05, true) && !attacked(pos, 0x06, true)) out.push({ f, t: 0x06, p, c: '', pr: '', cs: true });
              if (pos.ca & 8 && !b[0x03] && !b[0x02] && !b[0x01] && b[0x00] === 'r' && !attacked(pos, 0x04, true) && !attacked(pos, 0x03, true) && !attacked(pos, 0x02, true)) out.push({ f, t: 0x02, p, c: '', pr: '', cs: true });
            }
          }
          continue;
        }
        const dirs = T === 'B' ? BD : T === 'R' ? RD : KG;
        for (const d of dirs) { let s = f + d; while (ok(s)) { const q = b[s]; if (q) { if (isW(q) !== w) add(f, s, p); break; } if (!capsOnly) add(f, s, p); s += d; } }
      }
      return out;
    }
    function make(pos, m) {
      const b = pos.b.slice(), w = pos.w;
      b[m.t] = m.pr ? (w ? m.pr : m.pr.toLowerCase()) : m.p; b[m.f] = '';
      if (m.ep) b[m.t + (w ? 16 : -16)] = '';
      if (m.cs) { if (m.t === 0x76) { b[0x75] = 'R'; b[0x77] = ''; } else if (m.t === 0x72) { b[0x73] = 'R'; b[0x70] = ''; } else if (m.t === 0x06) { b[0x05] = 'r'; b[0x07] = ''; } else if (m.t === 0x02) { b[0x03] = 'r'; b[0x00] = ''; } }
      let ca = pos.ca;
      if (m.p === 'K') ca &= ~3; if (m.p === 'k') ca &= ~12;
      for (const s of [m.f, m.t]) { if (s === 0x77) ca &= ~1; if (s === 0x70) ca &= ~2; if (s === 0x07) ca &= ~4; if (s === 0x00) ca &= ~8; }
      const T = m.p.toUpperCase();
      return { b, w: !w, ca, ep: T === 'P' && Math.abs(m.t - m.f) === 32 ? (m.f + m.t) >> 1 : -1, hm: T === 'P' || m.c ? 0 : pos.hm + 1, kw: m.p === 'K' ? m.t : pos.kw, kb: m.p === 'k' ? m.t : pos.kb };
    }
    const legalAfter = (pos, n) => !attacked(n, pos.w ? n.kw : n.kb, n.w);
    function legal(pos) { return gen(pos).filter((m) => legalAfter(pos, make(pos, m))); }
    const inCheck = (pos) => attacked(pos, pos.w ? pos.kw : pos.kb, !pos.w);
    function evaluate(pos) {
      let s = 0, mat = 0; const b = pos.b;
      for (let q = 0; q < 128; q++) { if (q & 0x88) { q += 7; continue; } const p = b[q]; if (p && p.toUpperCase() !== 'P' && p.toUpperCase() !== 'K') mat += V[p.toUpperCase()]; }
      const end = mat <= 2600;
      for (let q = 0; q < 128; q++) {
        if (q & 0x88) { q += 7; continue; }
        const p = b[q]; if (!p) continue;
        const T = p.toUpperCase(), r = q >> 4, c = q & 7, wp = isW(p);
        const tab = T === 'K' && end ? PST.E : PST[T], i = wp ? r * 8 + c : (7 - r) * 8 + c;
        const v = V[T] + tab[i];
        s += wp ? v : -v;
      }
      return pos.w ? s : -s;
    }
    const MATE = 100000;
    let nodes = 0;
    const order = (ms) => ms.sort((a, b) => (b.c ? V[b.c.toUpperCase()] * 10 - V[b.p.toUpperCase()] : 0) + (b.pr ? 800 : 0) - ((a.c ? V[a.c.toUpperCase()] * 10 - V[a.p.toUpperCase()] : 0) + (a.pr ? 800 : 0)));
    function qs(pos, a, beta, d) {
      nodes++;
      const sp = evaluate(pos); if (sp >= beta) return beta; if (sp > a) a = sp; if (d >= 5) return a;
      for (const m of order(gen(pos, true))) { const n = make(pos, m); if (!legalAfter(pos, n)) continue; const sc = -qs(n, -beta, -a, d + 1); if (sc >= beta) return beta; if (sc > a) a = sc; }
      return a;
    }
    function nega(pos, depth, a, beta, ply) {
      nodes++;
      if (pos.hm >= 100) return 0;
      if (depth <= 0) return qs(pos, a, beta, 0);
      let any = false;
      for (const m of order(gen(pos))) {
        const n = make(pos, m); if (!legalAfter(pos, n)) continue; any = true;
        const sc = -nega(n, depth - 1, -beta, -a, ply + 1);
        if (sc >= beta) return beta; if (sc > a) a = sc;
      }
      if (!any) return inCheck(pos) ? -MATE + ply : 0;
      return a;
    }
    function search(pos, depth, noise) {
      nodes = 0; const ms = order(legal(pos)); if (!ms.length) return null;
      let best = null, bs = -Infinity;
      for (const m of ms) {
        let sc = -nega(make(pos, m), depth - 1, -MATE - 1, MATE + 1, 1);
        if (noise) sc += (Math.random() - 0.5) * noise;
        if (sc > bs) { bs = sc; best = m; }
      }
      return { f: best.f, t: best.t, pr: best.pr, score: bs, nodes };
    }
    return { start, gen, legal, make, inCheck, attacked, search, isW };
  }
  const GLYPH = { K: '♚', Q: '♛', R: '♜', B: '♝', N: '♞', P: '♟' };
  function Chess(ctx) {
    const { t, stage, ctl, status } = ctx;
    const C = ChessCore();
    let mode = store.get('chessMode', 'ai'), level = store.get('chessLevel', 'orta'), human = store.get('chessSide', 'w');
    let pos, hist, keys, moves, sel = -1, last = null, over = false, thinking = false, worker = null, wurl = '', reqId = 0;
    try { wurl = URL.createObjectURL(new Blob([`${ChessCore.toString()};const C=ChessCore();onmessage=e=>{const r=C.search(e.data.pos,e.data.depth,e.data.noise);postMessage({id:e.data.id,r})}`], { type: 'text/javascript' })); worker = new Worker(wurl); } catch { worker = null; }
    const root = el('div', 'ch'), board = el('div', 'ch-board'), side = el('div', 'ch-side');
    side.innerHTML = `<div class="ch-box ch-turn"></div><div class="ch-box"><small style="opacity:.65">${t('Alınan taşlar')}</small><div class="ch-caps" data-c="w"></div><div class="ch-caps" data-c="b"></div></div><div class="ch-box ch-moves"></div>`;
    root.append(board, side); stage.appendChild(root);
    const sqEls = []; for (let i = 0; i < 64; i++) { const s = el('div', 'ch-sq'); s.dataset.i = i; board.appendChild(s); sqEls.push(s); }
    const lvlSeg = seg([['kolay', t('Kolay')], ['orta', t('Orta')], ['zor', t('Zor')]], level, (k) => { level = k; store.set('chessLevel', k); });
    const sideSeg = seg([['w', t('Beyaz')], ['b', t('Siyah')]], human, (k) => { human = k; store.set('chessSide', k); newGame(); });
    ctl.append(seg([['ai', t('Bilgisayara karşı')], ['two', t('İki kişi')]], mode, (k) => { mode = k; store.set('chessMode', k); lvlSeg.hidden = sideSeg.hidden = k !== 'ai'; newGame(); }), lvlSeg, sideSeg, btn(t('Yeni oyun'), () => newGame()), btn(t('Geri al'), () => undo()));
    lvlSeg.hidden = sideSeg.hidden = mode !== 'ai';
    const flip = () => mode === 'ai' && human === 'b';
    const sqOf = (i) => { const d = flip() ? 63 - i : i; return (d >> 3) * 16 + (d & 7); };
    const iOf = (sq) => { const d = (sq >> 4) * 8 + (sq & 7); return flip() ? 63 - d : d; };
    const name = (sq) => 'abcdefgh'[sq & 7] + (8 - (sq >> 4));
    function newGame() { reqId++; thinking = false; pos = C.start(); hist = []; keys = [key(pos)]; moves = []; sel = -1; last = null; over = false; stage.querySelectorAll('.oy-over').forEach((o) => o.remove()); draw(); maybeAI(); }
    const key = (p) => p.b.join('') + p.w + p.ca + p.ep;
    function san(p, m, n) {
      if (m.cs) return m.t === 0x76 || m.t === 0x06 ? 'O-O' : 'O-O-O';
      const T = m.p.toUpperCase();
      let s = T === 'P' ? (m.c ? 'abcdefgh'[m.f & 7] : '') : GLYPH[T] + VS;
      if (T !== 'P' && T !== 'K') { const amb = C.legal(p).filter((o) => o.p === m.p && o.t === m.t && o.f !== m.f); if (amb.length) s += amb.some((o) => (o.f & 7) === (m.f & 7)) ? name(m.f)[1] : name(m.f)[0]; }
      s += (m.c ? '×' : '') + name(m.t) + (m.pr ? '=' + GLYPH[m.pr] + VS : '');
      if (C.inCheck(n)) s += C.legal(n).length ? '+' : '#';
      return s;
    }
    function play(m) {
      const n = C.make(pos, m); hist.push({ pos, last, keys: keys.slice(), moves: moves.slice() });
      moves.push(san(pos, m, n)); pos = n; last = [m.f, m.t]; keys.push(key(pos)); sel = -1; draw(); end();
    }
    function end() {
      const ms = C.legal(pos); let msg = '';
      if (!ms.length) msg = C.inCheck(pos) ? (pos.w ? t('Şah mat! Siyah kazandı.') : t('Şah mat! Beyaz kazandı.')) : t('Pat. Oyun berabere.');
      else if (pos.hm >= 100) msg = t('50 hamle kuralı: berabere.');
      else if (keys.filter((k) => k === keys[keys.length - 1]).length >= 3) msg = t('Üç kez aynı konum: berabere.');
      else { const ps = pos.b.filter((p) => p && p.toUpperCase() !== 'K'); if (!ps.length || (ps.length === 1 && 'BNbn'.includes(ps[0]))) msg = t('Mat edecek taş kalmadı: berabere.'); }
      if (msg) {
        over = true; draw();
        const won = mode === 'ai' && /mat/i.test(msg) && (pos.w ? 'b' : 'w') === human;
        setTimeout(() => overlay(stage, won ? t('Kazandın!') : /mat/i.test(msg) && mode === 'ai' ? t('Kaybettin') : t('Oyun bitti'), msg, [[t('Yeni oyun'), newGame], [t('Tahtaya bak'), null, true]]), 350);
        return;
      }
      maybeAI();
    }
    function maybeAI() {
      if (over || mode !== 'ai' || (pos.w ? 'w' : 'b') === human) return;
      thinking = true; draw();
      const depth = { kolay: 1, orta: 2, zor: 3 }[level], noise = { kolay: 160, orta: 30, zor: 0 }[level], id = ++reqId, p0 = pos;
      const done = (r) => { if (id !== reqId || pos !== p0) return; thinking = false; if (!r) { draw(); return; } const m = C.legal(pos).find((x) => x.f === r.f && x.t === r.t && x.pr === r.pr); if (m) setTimeout(() => { if (id === reqId) play(m); }, 120); else draw(); };
      if (worker) { worker.onmessage = (e) => done(e.data.r); worker.postMessage({ id, pos, depth, noise }); }
      else setTimeout(() => done(C.search(pos, Math.min(depth, 2), noise)), 30);
    }
    function undo() {
      if (!hist.length) return; reqId++; thinking = false;
      let h = hist.pop();
      if (mode === 'ai' && (h.pos.w ? 'w' : 'b') !== human && hist.length) h = hist.pop();
      pos = h.pos; last = h.last; keys = h.keys; moves = h.moves; over = false; sel = -1; stage.querySelectorAll('.oy-over').forEach((o) => o.remove()); draw();
      maybeAI();
    }
    function draw() {
      const legal = sel >= 0 ? C.legal(pos).filter((m) => m.f === sel) : [], tg = new Map(legal.map((m) => [m.t, m])), chk = C.inCheck(pos) ? (pos.w ? pos.kw : pos.kb) : -1;
      sqEls.forEach((e, i) => {
        const sq = sqOf(i), r = sq >> 4, c = sq & 7, p = pos.b[sq];
        e.className = 'ch-sq' + ((r + c) % 2 ? ' dk' : '') + (sq === sel ? ' sel' : last && last.includes(sq) ? ' last' : '') + (sq === chk ? ' chk' : '') + (tg.has(sq) ? (p || tg.get(sq).ep ? ' cap' : ' dot') : '');
        let h = p ? `<span class="pc ${C.isW(p) ? 'w' : 'b'}">${GLYPH[p.toUpperCase()]}${VS}</span>` : '';
        if ((i & 7) === 0) h += `<span class="co r">${8 - (sq >> 4)}</span>`;
        if (i >= 56) h += `<span class="co f">${'abcdefgh'[sq & 7]}</span>`;
        e.innerHTML = h;
      });
      const turnW = pos.w;
      side.querySelector('.ch-turn').innerHTML = `<i class="${turnW ? 'w' : 'b'}"></i>${over ? t('Oyun bitti') : thinking ? t('Bilgisayar düşünüyor') : mode === 'ai' ? ((turnW ? 'w' : 'b') === human ? t('Sıra sende') : t('Sıra bilgisayarda')) : turnW ? t('Sıra beyazda') : t('Sıra siyahta')}${!over && C.inCheck(pos) ? ' · ' + t('Şah!') : ''}${thinking ? '<span class="ch-think"></span>' : ''}`;
      const cnt = { P: 8, N: 2, B: 2, R: 2, Q: 1 }, have = {}; pos.b.forEach((p) => { if (p) have[p] = (have[p] || 0) + 1; });
      // Beyazın aldığı siyah taşlar, siyahın aldığı beyaz taşlar
      for (const col of ['w', 'b']) {
        let s = ''; const sty = col === 'w' ? 'color:#2A2433' : 'color:#FBF8F3;-webkit-text-stroke:1px #3A3248;paint-order:stroke fill';
        for (const T of 'QRBNP') { const p = col === 'w' ? T.toLowerCase() : T; const n = Math.max(0, cnt[T] - (have[p] || 0)); s += `<span style="${sty}">${GLYPH[T]}${VS}</span>`.repeat(n); }
        side.querySelector(`[data-c="${col}"]`).innerHTML = s;
      }
      const mv = side.querySelector('.ch-moves'); let mh = '';
      for (let i = 0; i < moves.length; i += 2) mh += `<b>${i / 2 + 1}.</b><span>${moves[i]}</span><span>${moves[i + 1] || ''}</span>`;
      mv.innerHTML = mh; mv.scrollTop = mv.scrollHeight;
      status.innerHTML = `<span><i>${t('Hamle')}</i>${Math.ceil(moves.length / 2)}</span>`;
    }
    function promo(ms) {
      const o = el('div', 'oy-over'); const w = pos.w;
      o.innerHTML = `<div class="oy-card"><h2>${t('Piyon neye dönüşsün?')}</h2><div class="ch-promo">${'QRBN'.split('').map((p) => `<button data-p="${p}"><span class="pc ${w ? 'w' : 'b'}" style="${w ? 'color:#FBF8F3;-webkit-text-stroke:1.4px #3A3248;paint-order:stroke fill' : 'color:#2A2433'}">${GLYPH[p]}${VS}</span></button>`).join('')}</div><div class="row"><button class="sbtn ghost">${t('Vazgeç')}</button></div></div>`;
      o.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; o.remove(); if (b.dataset.p) play(ms.find((m) => m.pr === b.dataset.p)); else { sel = -1; draw(); } });
      stage.appendChild(o);
    }
    board.addEventListener('pointerdown', (e) => {
      const s = e.target.closest('.ch-sq'); if (!s || over || thinking) return;
      if (mode === 'ai' && (pos.w ? 'w' : 'b') !== human) return;
      const sq = sqOf(+s.dataset.i), p = pos.b[sq];
      if (sel >= 0) { const ms = C.legal(pos).filter((m) => m.f === sel && m.t === sq); if (ms.length) { if (ms.length > 1) promo(ms); else play(ms[0]); return; } }
      sel = p && C.isW(p) === pos.w && sel !== sq ? sq : -1; draw();
    });
    const layout = () => {
      const W = stage.clientWidth, H = stage.clientHeight; if (!W || !H) return;
      const row = W - 32 - 250 >= H * 0.7; root.classList.toggle('col', !row);
      const sz = row ? Math.min(H - 32, W - 32 - 250, 720) : Math.min(W - 32, H - 32 - 130, 720);
      root.style.setProperty('--sz', Math.max(200, Math.floor(sz / 8) * 8) + 'px');
    };
    const ro = new ResizeObserver(layout); ro.observe(stage); layout();
    newGame();
    return {
      key(e) { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { undo(); e.preventDefault(); } else if (e.key === 'Escape' && sel >= 0) { sel = -1; draw(); } },
      destroy() { reqId++; ro.disconnect(); if (worker) worker.terminate(); if (wurl) URL.revokeObjectURL(wurl); },
    };
  }

  /* ---------------- Mayın Avı ---------------- */
  const MN_LV = { kolay: [9, 9, 10], orta: [16, 16, 40], zor: [30, 16, 99] };
  function Mines(ctx) {
    const { t, stage, ctl, status } = ctx;
    let lv = store.get('mayinLv', 'kolay'), W, H, M, mine, open, flag, num, started, over, flagMode = false, openCount;
    const root = el('div', 'mn'), g = el('div', 'mn-g'); root.appendChild(g); stage.appendChild(root);
    const st = el('span'); status.append(st);
    const tm = clock(ctx, () => drawStatus());
    const fb = btn('', () => { flagMode = !flagMode; fb.classList.toggle('ghost', !flagMode); }, true); fb.innerHTML = `<span style="display:inline-flex;width:16px;height:16px;vertical-align:-3px;margin-right:6px">${IC.flag}</span>${t('Bayrak koy')}`;
    ctl.append(seg([['kolay', t('Kolay')], ['orta', t('Orta')], ['zor', t('Zor')]], lv, (k) => { lv = k; store.set('mayinLv', k); newGame(); }), btn(t('Yeni oyun'), () => newGame()), fb);
    function newGame() {
      [W, H, M] = MN_LV[lv]; const N = W * H;
      mine = new Uint8Array(N); open = new Uint8Array(N); flag = new Uint8Array(N); num = new Uint8Array(N); started = false; over = false; openCount = 0;
      tm.reset(); stage.querySelectorAll('.oy-over').forEach((o) => o.remove());
      g.style.gridTemplateColumns = `repeat(${W},var(--cs))`; g.innerHTML = '';
      for (let i = 0; i < N; i++) { const c = el('button', 'mn-c'); c.dataset.i = i; g.appendChild(c); }
      layout(); drawStatus();
    }
    const nb = (i) => { const x = i % W, y = (i / W) | 0, o = []; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { if (!dx && !dy) continue; const nx = x + dx, ny = y + dy; if (nx >= 0 && ny >= 0 && nx < W && ny < H) o.push(ny * W + nx); } return o; };
    function plant(safe) {
      const no = new Set([safe, ...nb(safe)]), cand = shuffle([...Array(W * H).keys()].filter((i) => !no.has(i)));
      for (let k = 0; k < M; k++) mine[cand[k]] = 1;
      for (let i = 0; i < W * H; i++) num[i] = nb(i).reduce((a, j) => a + mine[j], 0);
      started = true; tm.start(0);
    }
    function cell(i) {
      const c = g.children[i]; if (!c) return;
      if (open[i]) { c.className = 'mn-c o' + (mine[i] ? '' : num[i] ? ' n' + num[i] : ''); c.innerHTML = mine[i] ? IC.mine : num[i] || ''; }
      else { c.className = 'mn-c' + (flag[i] ? ' f' : ''); c.innerHTML = flag[i] ? IC.flag : ''; }
    }
    function reveal(i) {
      const q = [i]; while (q.length) { const j = q.pop(); if (open[j] || flag[j]) continue; open[j] = 1; openCount++; cell(j); if (!num[j] && !mine[j]) for (const k of nb(j)) if (!open[k]) q.push(k); }
    }
    function click(i) {
      if (over) return;
      if (flagMode && !open[i]) { toggleFlag(i); return; }
      if (flag[i]) return;
      if (!started) plant(i);
      if (open[i]) { // çevresinde yeterli bayrak varsa komşuları aç
        if (!num[i] || nb(i).reduce((a, j) => a + flag[j], 0) !== num[i]) return;
        for (const j of nb(i)) if (!open[j] && !flag[j]) { if (mine[j]) return lose(j); reveal(j); }
      } else { if (mine[i]) return lose(i); reveal(i); }
      if (openCount === W * H - M) win();
    }
    function toggleFlag(i) { if (over || open[i]) return; flag[i] ^= 1; cell(i); drawStatus(); }
    function lose(i) {
      over = true; tm.stop();
      for (let j = 0; j < W * H; j++) { if (mine[j] && !flag[j]) { open[j] = 1; cell(j); } else if (flag[j] && !mine[j]) { const c = g.children[j]; c.classList.add('x'); c.innerHTML = IC.mine; } }
      g.children[i].classList.add('boom');
      setTimeout(() => overlay(stage, t('Mayına bastın'), t('Bir dahaki sefere şansın açık olsun.'), [[t('Yeni oyun'), newGame], [t('Tahtaya bak'), null, true]]), 600);
    }
    function win() {
      over = true; tm.stop();
      for (let j = 0; j < W * H; j++) if (mine[j] && !flag[j]) { flag[j] = 1; cell(j); }
      drawStatus(); const bk = 'mayinBest_' + lv, best = store.get(bk, 0), rec = !best || tm.sec < best; if (rec) store.set(bk, tm.sec);
      setTimeout(() => overlay(stage, rec ? t('Yeni rekor!') : t('Tebrikler!'), `${{ kolay: t('Kolay'), orta: t('Orta'), zor: t('Zor') }[lv]}${!rec && best ? ` · ${t('En iyi')}: ${fmtT(best)}` : ''}`, [[t('Yeni oyun'), newGame]], fmtT(tm.sec)), 300);
    }
    function drawStatus() { const f = flag ? flag.reduce((a, b) => a + b, 0) : 0; st.innerHTML = `<span><span style="display:inline-flex;width:15px;height:15px;color:#D23B4E">${IC.flag}</span>${M - f}</span><span><i>${t('Süre')}</i>${fmtT(tm.sec)}</span>`; }
    let lp = null;
    g.addEventListener('pointerdown', (e) => {
      const c = e.target.closest('.mn-c'); if (!c) return; const i = +c.dataset.i;
      if (e.button === 2) { e.preventDefault(); toggleFlag(i); return; }
      if (e.button !== 0) return;
      lp = { i, done: false, tm: setTimeout(() => { if (lp && !open[i]) { lp.done = true; toggleFlag(i); } }, 450) };
    });
    g.addEventListener('pointerup', (e) => { if (!lp) return; clearTimeout(lp.tm); const c = e.target.closest('.mn-c'); if (!lp.done && c && +c.dataset.i === lp.i) click(lp.i); lp = null; });
    g.addEventListener('pointerleave', () => { if (lp) { clearTimeout(lp.tm); lp = null; } });
    g.addEventListener('contextmenu', (e) => e.preventDefault());
    const layout = () => { const SW = stage.clientWidth - 40, SH = stage.clientHeight - 40; if (!W || SW <= 0) return; const cs = Math.max(18, Math.min(46, Math.floor(Math.min((SW - 12) / W - 2, (SH - 12) / H - 2)))); root.style.setProperty('--cs', cs + 'px'); };
    const ro = new ResizeObserver(layout); ro.observe(stage);
    newGame();
    return { destroy() { tm.dispose(); ro.disconnect(); } };
  }

  /* ---------------- Kristal Yolu (3D) ----------------
     Üç şeritli yolda kayan top: engellerden kaç, kristal topla. Performans modunda gölgeler ve tam çözünürlük açılır. */
  function Crystal(ctx) {
    const { t, stage, ctl, status, UI } = ctx;
    const root = el('div', 'kr'); stage.appendChild(root);
    const hud = el('div', 'kr-hud', `<span class="d">0 m</span><span class="g"><span style="display:inline-flex;color:#F2C46B">${IC.gem}</span><b>0</b></span>`), fpsEl = el('div', 'kr-fps');
    root.append(hud, fpsEl);
    const hi = !!(UI.pmode && UI.pmode() === 'perf');
    const q = el('span', 'kr-q'); q.textContent = hi ? t('Yüksek kalite (Performans modu)') : t('Normal kalite');
    status.append(q);
    let disposed = false, raf = 0, ro = null, renderer = null;
    const destroyFns = [];
    const best = () => store.get('kristalBest', 0);
    (async () => {
      try { await UI.lib('lib/three-bundle.js'); } catch { /* */ }
      if (disposed) return;
      const X = window.HAMA3D;
      if (!X || !X.THREE) { overlay(stage, t('3D çalışmıyor'), t('3D kütüphanesi yüklenemedi.'), [[t('Tamam'), null]]); return; }
      const T = X.THREE;
      try { renderer = new T.WebGLRenderer({ antialias: hi, powerPreference: hi ? 'high-performance' : 'default' }); }
      catch { overlay(stage, t('3D çalışmıyor'), t('Bu bilgisayarda 3D çizim açılamadı.'), [[t('Tamam'), null]]); return; }
      renderer.setPixelRatio(Math.min(devicePixelRatio || 1, hi ? 2 : 1.25));
      renderer.shadowMap.enabled = hi; renderer.shadowMap.type = T.PCFSoftShadowMap;
      root.prepend(renderer.domElement);
      const acc = (getComputedStyle(root).getPropertyValue('--btn') || '#6B4FD1').trim();
      const accC = new T.Color(); try { accC.set(acc); } catch { accC.set('#6B4FD1'); }
      const sky = new T.Color('#1B1530').lerp(accC, 0.18);
      const scene = new T.Scene(); scene.background = sky; scene.fog = new T.Fog(sky, 28, 92);
      const cam = new T.PerspectiveCamera(62, 1, 0.1, 200); cam.position.set(0, 3.3, 6.6); cam.lookAt(0, 0.4, -7);
      scene.add(new T.HemisphereLight(0xdcd6ff, 0x2a2140, 1.1));
      const sun = new T.DirectionalLight(0xffffff, 1.6); sun.position.set(4, 10, 4); sun.castShadow = hi;
      if (hi) { sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -30, near: 1, far: 40 }); sun.target.position.set(0, 0, -8); scene.add(sun.target); }
      scene.add(sun);
      const LANE = 1.7;
      // Yol: kayan şerit dokusu
      const cv = document.createElement('canvas'); cv.width = 256; cv.height = 256; const g2 = cv.getContext('2d');
      const base = new T.Color('#2B2440').lerp(accC, 0.25), lineC = new T.Color('#ffffff');
      g2.fillStyle = '#' + base.getHexString(); g2.fillRect(0, 0, 256, 256);
      g2.fillStyle = 'rgba(255,255,255,.05)'; g2.fillRect(0, 0, 256, 128);
      g2.fillStyle = '#' + lineC.getHexString(); g2.globalAlpha = 0.35; g2.fillRect(84, 0, 3, 80); g2.fillRect(169, 0, 3, 80); g2.globalAlpha = 1;
      const tex = new T.CanvasTexture(cv); tex.wrapS = tex.wrapT = T.RepeatWrapping; tex.repeat.set(1, 30); tex.colorSpace = T.SRGBColorSpace;
      if (hi) tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
      const road = new T.Mesh(new T.PlaneGeometry(LANE * 3 + 0.6, 160), new T.MeshStandardMaterial({ map: tex, roughness: 0.85 }));
      road.rotation.x = -Math.PI / 2; road.position.z = -70; road.receiveShadow = hi; scene.add(road);
      const railM = new T.MeshStandardMaterial({ color: accC, emissive: accC, emissiveIntensity: 0.9 });
      for (const s of [-1, 1]) { const r = new T.Mesh(new T.BoxGeometry(0.12, 0.12, 160), railM); r.position.set(s * (LANE * 1.5 + 0.36), 0.06, -70); scene.add(r); }
      // Uzaktaki yıldızlar
      const sp = new Float32Array(900); for (let i = 0; i < 300; i++) { sp[i * 3] = (Math.random() - 0.5) * 160; sp[i * 3 + 1] = 4 + Math.random() * 50; sp[i * 3 + 2] = -40 - Math.random() * 120; }
      const sg = new T.BufferGeometry(); sg.setAttribute('position', new T.BufferAttribute(sp, 3));
      scene.add(new T.Points(sg, new T.PointsMaterial({ color: 0xffffff, size: 0.35, transparent: true, opacity: 0.7, fog: false })));
      const ball = new T.Mesh(new T.SphereGeometry(0.42, 32, 20), new T.MeshStandardMaterial({ color: accC.clone().lerp(new T.Color('#ffffff'), 0.25), roughness: 0.25, metalness: 0.3, emissive: accC, emissiveIntensity: 0.25 }));
      ball.castShadow = hi; scene.add(ball);
      const stripe = new T.Mesh(new T.TorusGeometry(0.42, 0.04, 8, 32), new T.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.4 }));
      stripe.rotation.y = Math.PI / 2; ball.add(stripe);
      const blockG = new T.BoxGeometry(LANE * 0.78, 1.1, 0.9), wallG = new T.BoxGeometry(LANE * 3 + 0.4, 0.42, 0.45), gemG = new T.OctahedronGeometry(0.3);
      const blockM = new T.MeshStandardMaterial({ color: new T.Color('#3D3554').lerp(accC, 0.2), roughness: 0.5, emissive: accC, emissiveIntensity: 0.08 });
      const wallM = new T.MeshStandardMaterial({ color: 0xE8743F, roughness: 0.4, emissive: 0xE8743F, emissiveIntensity: 0.25 });
      const gemM = new T.MeshStandardMaterial({ color: 0xF2C46B, roughness: 0.15, metalness: 0.4, emissive: 0x8a6510, emissiveIntensity: 0.6 });
      let objs = [], state = 'ready', lane = 0, bx = 0, by = 0.42, vy = 0, speed = 14, dist = 0, gems = 0, nextZ = -30, shake = 0;
      const spawnRow = (z) => {
        const d = Math.random();
        if (d < 0.18 && dist > 120) { const m = new T.Mesh(wallG, wallM); m.position.set(0, 0.21, z); m.castShadow = hi; scene.add(m); objs.push({ m, k: 'wall', z }); return; }
        const lanes = shuffle([-1, 0, 1]), n = dist < 80 ? 1 : Math.random() < 0.45 ? 2 : 1;
        for (let i = 0; i < n; i++) { const m = new T.Mesh(blockG, blockM); m.position.set(lanes[i] * LANE, 0.55, z); m.castShadow = hi; m.receiveShadow = hi; scene.add(m); objs.push({ m, k: 'block', l: lanes[i], z }); }
        if (Math.random() < 0.75) { const gl = lanes[n]; for (let j = 0; j < 3; j++) { const m = new T.Mesh(gemG, gemM); m.position.set(gl * LANE, 0.75, z - 3 - j * 1.6); m.castShadow = hi; scene.add(m); objs.push({ m, k: 'gem', l: gl, z: z - 3 - j * 1.6 }); } }
      };
      const reset = () => { objs.forEach((o) => scene.remove(o.m)); objs = []; lane = 0; bx = 0; by = 0.42; vy = 0; speed = 14; dist = 0; gems = 0; nextZ = -30; ball.position.set(0, by, 0); hudDraw(); };
      const hudDraw = () => { hud.querySelector('.d').textContent = Math.floor(dist) + ' m'; hud.querySelector('.g b').textContent = gems; };
      const score = () => Math.floor(dist) + gems * 10;
      const startScreen = () => {
        state = 'ready';
        const o = overlay(stage, t('Kristal Yolu'), t('Engellerden kaç, kristalleri topla. Sol/sağ ok ile şerit değiştir, boşluk ya da yukarı ok ile zıpla. Dokunmatik ekranda kaydır.'), [[t('Başla'), () => { reset(); state = 'run'; root.focus && ctx.focus(); }]], best() ? `${t('En iyi')}: ${best()}` : null);
        if (!hi && UI.setPMode) { const b = el('button', 'sbtn ghost'); b.textContent = t('Performans moduna geç'); b.onclick = () => { o.remove(); UI.setPMode('perf'); setTimeout(() => ctx.reopen(), 900); }; o.querySelector('.row').appendChild(b); const p = el('p', 'kr-q'); p.textContent = t('Performans modunda gölgeler ve daha keskin görüntü açılır.'); o.querySelector('.oy-card').appendChild(p); }
      };
      const crash = () => {
        state = 'over'; shake = 0.5; const sc = score(), bs = best(), rec = sc > bs; if (rec) store.set('kristalBest', sc);
        setTimeout(() => { if (!disposed) overlay(stage, rec ? t('Yeni rekor!') : t('Oyun bitti'), `${Math.floor(dist)} m · ${gems} ${t('kristal')}${!rec && bs ? ` · ${t('En iyi')}: ${bs}` : ''}`, [[t('Tekrar oyna'), () => { reset(); state = 'run'; ctx.focus(); }]], String(sc)); }, 650);
      };
      const resize = () => { const w = root.clientWidth, h = root.clientHeight; if (!w || !h) return; renderer.setSize(w, h, false); cam.aspect = w / h; cam.fov = w / h < 1 ? 75 : 62; cam.updateProjectionMatrix(); };
      ro = new ResizeObserver(resize); ro.observe(root); resize();
      let prev = performance.now(), fpsN = 0, fpsT = 0;
      const loop = (now) => {
        raf = requestAnimationFrame(loop);
        let dt = Math.min(0.05, (now - prev) / 1000); prev = now;
        if (ctx.hidden()) return;
        fpsN++; fpsT += dt; if (fpsT >= 0.5) { fpsEl.textContent = Math.round(fpsN / fpsT) + ' FPS'; fpsN = 0; fpsT = 0; }
        if (state === 'pause') dt = 0;
        if (state === 'run') {
          speed = Math.min(34, speed + dt * 0.32); const dz = speed * dt; dist += dz;
          tex.offset.y += dz / (160 / 30);
          bx += (lane * LANE - bx) * (1 - Math.exp(-dt * 14));
          if (by > 0.42 || vy > 0) { vy -= 26 * dt; by += vy * dt; if (by <= 0.42) { by = 0.42; vy = 0; } }
          ball.position.set(bx, by, 0); ball.rotation.x -= dz / 0.42; ball.rotation.z = (bx - lane * LANE) * 0.25;
          nextZ += dz; while (nextZ > -95) { spawnRow(nextZ - 0); nextZ -= Math.max(7, 15 - dist / 120) + Math.random() * 4; }
          for (const o of objs) {
            o.z += dz; o.m.position.z = o.z;
            if (o.k === 'gem') o.m.rotation.y += dt * 3;
            if (o.dead) continue;
            const near = Math.abs(o.z) < (o.k === 'wall' ? 0.6 : o.k === 'gem' ? 0.7 : 0.85);
            if (!near) continue;
            if (o.k === 'gem' && Math.abs(bx - o.l * LANE) < LANE * 0.55 && by < 1.6) { o.dead = true; scene.remove(o.m); gems++; }
            else if (o.k === 'block' && Math.abs(bx - o.l * LANE) < LANE * 0.62 && by - 0.42 < 1.02) { crash(); break; }
            else if (o.k === 'wall' && by - 0.42 < 0.36) { crash(); break; }
          }
          objs = objs.filter((o) => { if (o.z > 9 || o.dead) { if (!o.dead) scene.remove(o.m); return false; } return true; });
          hudDraw();
        } else if (state === 'ready') { tex.offset.y += dt * 0.6; ball.rotation.x -= dt * 1.5; }
        if (shake > 0) { shake = Math.max(0, shake - dt); cam.position.x = (Math.random() - 0.5) * shake * 0.6; cam.position.y = 3.3 + (Math.random() - 0.5) * shake * 0.6; } else { cam.position.x += (bx * 0.35 - cam.position.x) * Math.min(1, dt * 4); cam.position.y = 3.3; }
        cam.lookAt(cam.position.x * 0.5, 0.4, -7);
        renderer.render(scene, cam);
      };
      raf = requestAnimationFrame(loop);
      const left = () => { if (state === 'run') lane = Math.max(-1, lane - 1); }, right = () => { if (state === 'run') lane = Math.min(1, lane + 1); }, jump = () => { if (state === 'run' && by <= 0.43) vy = 8.6; };
      Crystal.keys = (e) => {
        const k = e.key;
        if (k === 'ArrowLeft' || k === 'a' || k === 'A') { left(); e.preventDefault(); }
        else if (k === 'ArrowRight' || k === 'd' || k === 'D') { right(); e.preventDefault(); }
        else if (k === 'ArrowUp' || k === ' ' || k === 'w' || k === 'W') { jump(); e.preventDefault(); }
        else if (k === 'p' || k === 'P') { if (state === 'run') state = 'pause'; else if (state === 'pause') state = 'run'; }
      };
      let pd = null;
      root.addEventListener('pointerdown', (e) => { pd = { x: e.clientX, y: e.clientY }; });
      root.addEventListener('pointerup', (e) => {
        if (!pd) return; const dx = e.clientX - pd.x, dy = e.clientY - pd.y; pd = null;
        if (Math.abs(dx) > 30 && Math.abs(dx) > Math.abs(dy)) (dx < 0 ? left : right)();
        else if (dy < -30) jump();
        else if (Math.hypot(dx, dy) < 10) { const r = root.getBoundingClientRect(), x = (e.clientX - r.left) / r.width; if (x < 0.33) left(); else if (x > 0.67) right(); else jump(); }
      });
      destroyFns.push(() => { scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); tex.dispose(); renderer.dispose(); });
      startScreen();
    })();
    return {
      key(e) { if (Crystal.keys) Crystal.keys(e); },
      destroy() { disposed = true; cancelAnimationFrame(raf); if (ro) ro.disconnect(); Crystal.keys = null; destroyFns.forEach((f) => { try { f(); } catch { /* */ } }); },
    };
  }

  /* ---------------- Uygulama ---------------- */
  window.HamaApps = window.HamaApps || {};
  window.HamaApps.oyunlar = function (host, UI) {
    if (!styled) { const s = document.createElement('style'); s.textContent = CSS; document.head.appendChild(s); styled = true; }
    const t = UI.t;
    const GAMES = [
      ['sudoku', t('Sudoku'), t('Sayı bulmacası'), IC.sudoku, Sudoku],
      ['kart', t('Solitaire'), t('Kart oyunu'), IC.kart, Solitaire],
      ['satranc', t('Satranç'), t('Bilgisayara ya da arkadaşına karşı'), IC.satranc, Chess],
      ['mayin', t('Mayın Avı'), t('Mayınlara basmadan temizle'), IC.mayin, Mines],
      ['kristal', t('Kristal Yolu'), t('3D koşu oyunu'), IC.kristal, Crystal],
    ];
    host.innerHTML = `<div class="oy" tabindex="0"><nav class="oy-side">${GAMES.map(([id, n, d, ic]) => `<button data-g="${id}"><span class="gi">${ic}</span><span><b>${n}</b><small>${d}</small></span></button>`).join('')}</nav>
      <section class="oy-main"><div class="oy-bar"><b class="oy-title"></b><span class="oy-ctl"></span><span class="sp"></span><span class="oy-st"></span></div><div class="oy-stage"></div></section></div>`;
    const root = host.querySelector('.oy'), stage = host.querySelector('.oy-stage'), ctl = host.querySelector('.oy-ctl'), status = host.querySelector('.oy-st'), title = host.querySelector('.oy-title');
    const win = host.closest('.win');
    let cur = null, curId = '';
    const ctx = {
      t, UI, stage, ctl, status,
      hidden: () => !host.isConnected || !!(win && win.classList.contains('min')) || document.hidden,
      noanim: () => document.body.classList.contains('noanim'),
      focus: () => root.focus({ preventScroll: true }),
      reopen: () => open(curId),
    };
    function open(id) {
      const G = GAMES.find((g) => g[0] === id) || GAMES[0];
      if (cur && cur.destroy) try { cur.destroy(); } catch { /* */ }
      stage.innerHTML = ''; ctl.innerHTML = ''; status.innerHTML = '';
      curId = G[0]; title.textContent = G[1]; store.set('last', curId); UI.setTitle(G[1]);
      root.querySelectorAll('.oy-side button').forEach((b) => b.classList.toggle('on', b.dataset.g === curId));
      cur = G[4](ctx); ctx.focus();
    }
    root.querySelector('.oy-side').addEventListener('click', (e) => { const b = e.target.closest('[data-g]'); if (b && b.dataset.g !== curId) open(b.dataset.g); });
    root.addEventListener('keydown', (e) => { if (e.target.closest && e.target.closest('input,textarea,select')) return; if (cur && cur.key) cur.key(e); });
    stage.addEventListener('pointerdown', () => { if (document.activeElement !== root && !root.contains(document.activeElement)) ctx.focus(); });
    UI.beforeClose(() => { if (cur && cur.destroy) try { cur.destroy(); } catch { /* */ } cur = null; return true; });
    open(store.get('last', 'sudoku'));
  };
})();
