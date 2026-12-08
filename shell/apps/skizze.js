/* Skizze: çizim uygulaması. Kalem basıncı ve eğimiyle çalışan fırçalar, katmanlar, simetri,
   sınırsıza yakın geri alma. Katmanlar .skizze dosyasında saklanır, resim olarak dışa aktarılır. */
(function () {
  'use strict';
  const CSS = `
.sk{display:grid;grid-template-rows:auto auto 1fr;height:100%;background:var(--w-bg);color:var(--w-fg);font-size:13.5px;outline:none;user-select:none}
.sk-top{display:flex;align-items:center;gap:4px;padding:8px 12px;background:var(--w-bar);border-bottom:1px solid var(--w-line);flex-wrap:wrap}
.sk-top .sp{flex:1}.sk-top .sep{width:1px;height:22px;background:var(--w-line);margin:0 4px}
.sk-ib{height:34px;min-width:34px;padding:0 8px;border-radius:8px;display:inline-flex;align-items:center;justify-content:center;gap:6px;color:var(--w-fg)}
.sk-ib:hover:not(:disabled){background:var(--w-field)}.sk-ib:disabled{opacity:.35;cursor:default}.sk-ib svg{width:18px;height:18px;flex:none}
.sk-ib.on{background:var(--btn);color:var(--btn-fg)}
.sk-zoom{min-width:54px;text-align:center;font-variant-numeric:tabular-nums;border-radius:8px;padding:6px 4px}.sk-zoom:hover{background:var(--w-field)}
.sk-opts{display:flex;align-items:center;gap:18px;padding:7px 14px;border-bottom:1px solid var(--w-line);background:var(--w-bg);min-height:46px;flex-wrap:wrap}
.sk-opts label{display:flex;align-items:center;gap:8px;white-space:nowrap}.sk-opts input[type=range]{width:130px}
.sk-opts .v{min-width:38px;font-variant-numeric:tabular-nums;opacity:.8}.sk-opts b{font-weight:500}
.sk-body{display:grid;grid-template-columns:54px 1fr 272px;min-height:0}
.sk-tools{display:flex;flex-direction:column;gap:3px;padding:8px 6px;border-right:1px solid var(--w-line);background:var(--w-side);overflow-y:auto;overflow-x:hidden;scrollbar-width:none}
.sk-tools .sk-ib{width:42px;height:40px}.sk-tools hr{border:0;border-top:1px solid var(--w-line);margin:4px 2px;width:auto}
.sk-stage{position:relative;overflow:hidden;background:color-mix(in srgb,var(--w-bg) 80%,#000);min-width:0;touch-action:none}
.sk-stage canvas{position:absolute;inset:0;width:100%;height:100%;touch-action:none}
.sk-stage.nocur canvas{cursor:none}.sk-stage.cross canvas{cursor:crosshair}.sk-stage.grab canvas{cursor:grab}.sk-stage.grabbing canvas{cursor:grabbing}
.sk-busy{position:absolute;left:50%;top:14px;transform:translateX(-50%);background:var(--w-card);padding:7px 14px;border-radius:18px;box-shadow:var(--shadow);font-size:12.5px}
.sk-panel{border-left:1px solid var(--w-line);background:var(--w-side);display:flex;flex-direction:column;min-height:0;overflow-y:auto}
.sk-sec{padding:12px 14px;border-bottom:1px solid var(--w-line)}.sk-sec h4{margin:0 0 10px;font-size:12px;font-weight:500;text-transform:uppercase;letter-spacing:.04em;opacity:.65;display:flex;align-items:center;gap:6px}
.sk-sv{position:relative;height:138px;border-radius:8px;overflow:hidden;touch-action:none;cursor:crosshair}
.sk-sv canvas,.sk-hue canvas{width:100%;height:100%;display:block}
.sk-knob{position:absolute;width:14px;height:14px;margin:-7px 0 0 -7px;border-radius:50%;border:2px solid #fff;box-shadow:0 0 0 1px rgba(0,0,0,.45);pointer-events:none}
.sk-hue{position:relative;height:14px;border-radius:7px;overflow:hidden;margin-top:10px;touch-action:none;cursor:pointer}
.sk-hue .sk-knob{top:50%}
.sk-crow{display:flex;align-items:center;gap:8px;margin-top:10px}
.sk-cur{width:30px;height:30px;border-radius:8px;box-shadow:inset 0 0 0 1px rgba(0,0,0,.18);flex:none}
.sk-crow input{flex:1;min-width:0;font-family:inherit;text-transform:uppercase}
.sk-sw{display:grid;grid-template-columns:repeat(7,1fr);gap:6px;margin-top:10px}
.sk-sw button{aspect-ratio:1;border-radius:50%;box-shadow:inset 0 0 0 1px rgba(0,0,0,.16)}
.sk-sw button.on{box-shadow:0 0 0 2px var(--w-side),0 0 0 3.5px var(--btn)}
.sk-sw.rec{margin-top:8px}.sk-sw.rec:empty{display:none}
.sk-lays{display:flex;flex-direction:column;gap:3px;max-height:260px;overflow-y:auto;margin:0 -4px;padding:0 4px}
.sk-ly{display:flex;align-items:center;gap:8px;padding:5px 6px;border-radius:9px;cursor:pointer}
.sk-ly:hover{background:var(--w-field)}.sk-ly.on{background:color-mix(in srgb,var(--btn) 16%,transparent)}
.sk-ly canvas{width:44px;height:32px;border-radius:5px;flex:none;box-shadow:inset 0 0 0 1px var(--w-line);background:repeating-conic-gradient(#d9d9d9 0 25%,#fff 0 50%) 0 0/10px 10px}
.sk-ly span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.sk-ly .eye{width:28px;height:28px;border-radius:7px;display:grid;place-items:center;color:var(--w-fg);flex:none}.sk-ly .eye:hover{background:var(--w-field)}
.sk-ly .eye svg{width:16px;height:16px}.sk-ly.hid span,.sk-ly.hid canvas{opacity:.4}
.sk-ly .lk{opacity:.6;display:grid}.sk-ly .lk svg{width:13px;height:13px}
.sk-lbtn{display:flex;justify-content:space-between;margin-top:8px}.sk-lbtn .sk-ib{height:32px;min-width:28px;padding:0 4px}
.sk-lprop{display:flex;flex-direction:column;gap:9px;margin-top:10px}
.sk-lprop label{display:flex;align-items:center;justify-content:space-between;gap:10px}
.sk-lprop input[type=range]{flex:1;min-width:0}.sk-lprop select{width:132px}
.sk-dlg{position:absolute;inset:0;display:grid;place-items:center;z-index:6}
.sk-dlg form{width:min(430px,92%);background:var(--w-card);border-radius:14px;padding:22px;display:flex;flex-direction:column;gap:12px;box-shadow:0 10px 40px rgba(0,0,0,.28),0 0 0 1px var(--w-line)}
.sk-dlg h3{margin:0 0 2px;font-size:18px;font-weight:500}.sk-dlg label{display:flex;justify-content:space-between;align-items:center;gap:12px}
.sk-dlg .tin{width:190px}.sk-dlg .row{display:flex;justify-content:flex-end;gap:8px;margin-top:6px}.sk-dlg small{opacity:.7;line-height:1.45}
.sk-pre{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}
.sk-pre button{padding:9px 6px;border-radius:9px;background:var(--w-field);color:var(--w-fg);display:flex;flex-direction:column;gap:2px;align-items:center;font-size:12.5px}
.sk-pre button small{font-size:11px}.sk-pre button.on{background:var(--btn);color:var(--btn-fg)}
@container (max-width:860px){.sk-body{grid-template-columns:54px 1fr 228px}.sk-top .lbl{display:none}}
@container (max-width:620px){.sk-body{grid-template-columns:54px 1fr}.sk-panel{display:none}.sk-panel.show{display:flex;position:absolute;right:0;top:0;bottom:0;width:250px;z-index:5;box-shadow:var(--shadow)}.sk-body{position:relative}}
.sk-ptog{display:none}@container (max-width:620px){.sk-ptog{display:inline-flex}}
body.tablet .sk-ib{height:44px;min-width:44px}body.tablet .sk-tools .sk-ib{width:46px;height:48px}body.tablet .sk-body{grid-template-columns:60px 1fr 290px}
body.tablet .sk-ly{padding:8px 6px}body.tablet .sk-sw{gap:8px}`;
  let styled = false;

  const ic = (d, f) => `<svg viewBox="0 0 24 24" fill="${f ? 'currentColor' : 'none'}" stroke="${f ? 'none' : 'currentColor'}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
  const IC = {
    newf: ic('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M12 11v6M9 14h6"/>'),
    open: ic('<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>'),
    save: ic('<path d="M5 4h11l3 3v12a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z"/><path d="M8 4v5h7V4M8 20v-6h8v6"/>'),
    exp: ic('<path d="M12 15V4M8 8l4-4 4 4"/><path d="M5 13v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5"/>'),
    undo: ic('<path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>'),
    redo: ic('<path d="m15 14 5-5-5-5"/><path d="M20 9H10a6 6 0 0 0 0 12h3"/>'),
    minus: ic('<path d="M6 12h12"/>'), plus: ic('<path d="M12 6v12M6 12h12"/>'),
    fit: ic('<path d="M4 9V5a1 1 0 0 1 1-1h4M15 4h4a1 1 0 0 1 1 1v4M20 15v4a1 1 0 0 1-1 1h-4M9 20H5a1 1 0 0 1-1-1v-4"/>'),
    rotl: ic('<path d="M4 12a8 8 0 1 0 2.4-5.7"/><path d="M4 4v4h4"/>'), rotr: ic('<path d="M20 12a8 8 0 1 1-2.4-5.7"/><path d="M20 4v4h-4"/>'),
    sym: ic('<path d="M12 3v18" stroke-dasharray="2 2.6"/><path d="M9 7 4 12l5 5zM15 7l5 5-5 5z"/>'),
    sym4: ic('<path d="M12 3v18M3 12h18" stroke-dasharray="2 2.6"/><path d="M5 5h4v4H5zM15 15h4v4h-4zM15 5h4v4h-4zM5 15h4v4H5z"/>'),
    flip: ic('<path d="M12 3v18"/><path d="M8 7 3 12l5 5M16 7l5 5-5 5"/>'),
    pen: ic('<path d="m15 4 5 5L9 20H4v-5z"/><path d="m13 6 5 5"/>'),
    ink: ic('<path d="M12 3c3 4 5 7 5 10a5 5 0 0 1-10 0c0-3 2-6 5-10z"/><path d="M12 13v8"/>'),
    pencil: ic('<path d="M6 18 18 6l-2-2L4 16l-1 5 5-1 1-1"/><path d="m14 6 4 4"/><path d="M4.5 19.5 6 18" stroke-width="2.6"/>'),
    brush: ic('<path d="M19.5 3.5c-3 1-8 6-10 9l2 2c3-2 8-7 9-10z"/><path d="M8.5 13.5c-2 0-3.5 1.5-3.5 3.5 0 1.5-1 2.5-2 3 3 1 7 0 7-3.5"/>'),
    marker: ic('<path d="m14 4 6 6-8 8H6v-6z"/><path d="M6 18 3 21h6"/><path d="m11 7 6 6"/>'),
    air: ic('<path d="M9 9h7v11H9z"/><path d="M11 9V6h3v3M14 4h3"/><circle cx="19" cy="7" r=".6" fill="currentColor"/><circle cx="21" cy="5" r=".6" fill="currentColor"/><circle cx="21" cy="9" r=".6" fill="currentColor"/>'),
    eraser: ic('<path d="m7 21-4-4L14 6l7 7-8 8z"/><path d="M7 21h13M9 11l7 7"/>'),
    fill: ic('<path d="m11 3 8 8-7 7-8-8 7-7z"/><path d="M4 10h15"/><path d="M20 15s2 2.4 2 3.6a2 2 0 0 1-4 0c0-1.2 2-3.6 2-3.6z"/>'),
    pick: ic('<path d="m14.5 5.5 4 4"/><path d="M17 3a2.1 2.1 0 0 1 3 3l-2 2-3-3z"/><path d="M15 7 6 16l-1 4 4-1 9-9"/>'),
    hand: ic('<path d="M8 12V6a1.5 1.5 0 0 1 3 0v5V4.5a1.5 1.5 0 0 1 3 0V11 6a1.5 1.5 0 0 1 3 0v8a6 6 0 0 1-6 6h-1a6 6 0 0 1-5-2.7L3.5 14a1.5 1.5 0 0 1 2.5-1.6L8 15"/>'),
    eye: ic('<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'),
    eyeoff: ic('<path d="M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4M6.6 6.6A17 17 0 0 0 2 12s3.6 7 10 7a9.6 9.6 0 0 0 5.4-1.6"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>'),
    ladd: ic('<path d="M12 5v14M5 12h14"/>'), ldup: ic('<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>'),
    ldel: ic('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>'), lup: ic('<path d="M12 19V5M6 11l6-6 6 6"/>'), ldown: ic('<path d="M12 5v14M6 13l6 6 6-6"/>'),
    lmerge: ic('<path d="M12 4v10M8 10l4 4 4-4"/><path d="M4 18h16"/>'), lclear: ic('<path d="M5 5l14 14M19 5 5 19"/>'),
    lock: ic('<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'),
    img: ic('<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m21 17-5-5-9 8"/>'),
    panel: ic('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M15 4v16"/>'),
  };
  // Fırçalar. size: px, op: fırça darbesinin opaklığı, flow: her damganın yoğunluğu, spacing: damga aralığı (boyuta oranla),
  // pSize/pOp: basıncın boyuta/yoğunluğa etkisi, min: en düşük boyut oranı
  const BR = {
    pen: { n: 'Kalem', k: 'P', tip: 'hard', size: 6, op: 1, flow: 1, spacing: 0.1, pSize: 1, pOp: 0, min: 0.12 },
    ink: { n: 'Mürekkep', k: 'N', tip: 'hard', size: 12, op: 1, flow: 1, spacing: 0.06, pSize: 1, pOp: 0, min: 0.04, speed: 1 },
    pencil: { n: 'Kurşun kalem', k: 'K', tip: 'grain', size: 5, op: 0.9, flow: 0.5, spacing: 0.16, pSize: 0.35, pOp: 1, min: 0.25, tilt: 1 },
    brush: { n: 'Boya fırçası', k: 'B', tip: 'soft', size: 34, op: 1, flow: 0.3, spacing: 0.07, pSize: 0.75, pOp: 0.6, min: 0.15 },
    marker: { n: 'Keçeli kalem', k: 'M', tip: 'hard', size: 20, op: 0.5, flow: 1, spacing: 0.06, pSize: 0.2, pOp: 0, min: 0.7, blend: 'multiply' },
    air: { n: 'Hava fırçası', k: 'A', tip: 'soft', size: 90, op: 1, flow: 0.05, spacing: 0.05, pSize: 0, pOp: 1, min: 1 },
    eraser: { n: 'Silgi', k: 'E', tip: 'firm', size: 40, op: 1, flow: 1, spacing: 0.06, pSize: 0.6, pOp: 0, min: 0.3, erase: 1 },
  };
  const BRUSH_IDS = ['pen', 'ink', 'pencil', 'brush', 'marker', 'air'];
  const SWATCH = ['#111111', '#5B5F66', '#A3A7AE', '#FFFFFF', '#E5484D', '#F76B15', '#FFC53D', '#46A758', '#12A594', '#0090FF', '#3E63DD', '#8E4EC6', '#D6409F', '#A1795C'];
  const BLENDS = [['source-over', 'Normal'], ['multiply', 'Çarp'], ['screen', 'Ekran'], ['overlay', 'Kaplama'], ['darken', 'Koyulaştır'], ['lighten', 'Aydınlat'], ['color', 'Renk']];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const MAXPX = 40e6, MAXSIDE = 8192;

  // Fırça ucu (128 px, beyaz + alfa)
  const TIPS = {};
  function tip(kind) {
    if (TIPS[kind]) return TIPS[kind];
    const N = 128, c = canvas(N, N), x = c.getContext('2d');
    if (kind === 'hard') { x.fillStyle = '#fff'; x.beginPath(); x.arc(64, 64, 63, 0, Math.PI * 2); x.fill(); }
    else if (kind === 'soft' || kind === 'firm') {
      const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
      if (kind === 'soft') { g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.3, 'rgba(255,255,255,.82)'); g.addColorStop(0.62, 'rgba(255,255,255,.34)'); g.addColorStop(1, 'rgba(255,255,255,0)'); }
      else { g.addColorStop(0, '#fff'); g.addColorStop(0.78, '#fff'); g.addColorStop(1, 'rgba(255,255,255,0)'); }
      x.fillStyle = g; x.fillRect(0, 0, N, N);
    } else if (kind === 'grain') {
      const d = x.createImageData(N, N);
      for (let i = 0; i < N * N; i++) {
        const px = i % N - 63.5, py = ((i / N) | 0) - 63.5, r = Math.hypot(px, py) / 64;
        if (r >= 1) continue;
        const edge = r > 0.75 ? (1 - r) / 0.25 : 1, n = Math.random();
        d.data[i * 4] = d.data[i * 4 + 1] = d.data[i * 4 + 2] = 255; d.data[i * 4 + 3] = n < 0.35 ? 0 : 255 * edge * (0.35 + 0.65 * n);
      }
      x.putImageData(d, 0, 0);
    }
    return (TIPS[kind] = c);
  }
  function tinted(kind, color) {
    const t = tip(kind), c = canvas(t.width, t.height), x = c.getContext('2d');
    x.fillStyle = color; x.fillRect(0, 0, c.width, c.height); x.globalCompositeOperation = 'destination-in'; x.drawImage(t, 0, 0);
    return c;
  }
  // Renk dönüşümleri
  const hex2rgb = (h) => { h = h.replace('#', ''); if (h.length === 3) h = h.split('').map((c) => c + c).join(''); const n = parseInt(h, 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  const rgb2hex = (r, g, b) => '#' + [r, g, b].map((v) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')).join('').toUpperCase();
  function hsv2rgb(h, s, v) { const f = (n) => { const k = (n + h / 60) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); }; return [f(5) * 255, f(3) * 255, f(1) * 255]; }
  function rgb2hsv(r, g, b) { r /= 255; g /= 255; b /= 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; let h = 0;
    if (d) h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h = (h * 60 + 360) % 360; return [h, mx ? d / mx : 0, mx]; }

  window.HamaApps = window.HamaApps || {};
  window.HamaApps.skizze = function (host, UI, file) {
    if (!styled) { const s = document.createElement('style'); s.textContent = CSS; document.head.appendChild(s); styled = true; }
    const { H, t, esc } = UI;
    // ---------- Tercihler ----------
    let P = {}; try { P = JSON.parse(localStorage.getItem('hama:skizze') || '{}') || {}; } catch { P = {}; }
    const bset = {}; for (const k of Object.keys(BR)) bset[k] = { size: BR[k].size, op: BR[k].op, ...((P.b || {})[k] || {}) };
    let color = /^#[0-9A-F]{6}$/i.test(P.color || '') ? P.color.toUpperCase() : '#111111', recent = Array.isArray(P.recent) ? P.recent.filter((c) => /^#[0-9A-F]{6}$/i.test(c)).slice(0, 7) : [];
    let stab = clamp(+P.stab || 0.3, 0, 1), tol = clamp(P.tol == null ? 24 : +P.tol, 0, 255), fillAll = P.fillAll !== false;
    let savePrefsT = 0;
    const savePrefs = () => { clearTimeout(savePrefsT); savePrefsT = setTimeout(() => { try { localStorage.setItem('hama:skizze', JSON.stringify({ b: bset, color, recent, stab, tol, fillAll })); } catch { /* yok */ } }, 400); };

    host.innerHTML = `<div class="sk" tabindex="0">
      <div class="sk-top">
        <button class="sk-ib" data-a="new" title="${t('Yeni çizim')} (Ctrl+N)">${IC.newf}<span class="lbl">${t('Yeni')}</span></button>
        <button class="sk-ib" data-a="open" title="${t('Aç')} (Ctrl+O)">${IC.open}<span class="lbl">${t('Aç')}</span></button>
        <button class="sk-ib" data-a="save" title="${t('Kaydet')} (Ctrl+S)">${IC.save}<span class="lbl">${t('Kaydet')}</span></button>
        <span class="sep"></span>
        <button class="sk-ib" data-a="undo" title="${t('Geri al')} (Ctrl+Z)" aria-label="${t('Geri al')}">${IC.undo}</button>
        <button class="sk-ib" data-a="redo" title="${t('Yinele')} (Ctrl+Y)" aria-label="${t('Yinele')}">${IC.redo}</button>
        <span class="sep"></span>
        <button class="sk-ib" data-a="zout" title="${t('Uzaklaştır')}" aria-label="${t('Uzaklaştır')}">${IC.minus}</button>
        <button class="sk-zoom notr" data-a="z100" title="${t('Gerçek boyut')} (Ctrl+1)">%100</button>
        <button class="sk-ib" data-a="zin" title="${t('Yakınlaştır')}" aria-label="${t('Yakınlaştır')}">${IC.plus}</button>
        <button class="sk-ib" data-a="fit" title="${t('Ekrana sığdır')} (Ctrl+0)" aria-label="${t('Ekrana sığdır')}">${IC.fit}</button>
        <button class="sk-ib" data-a="rotl" title="${t('Tuvali sola döndür')}" aria-label="${t('Tuvali sola döndür')}">${IC.rotl}</button>
        <button class="sk-ib" data-a="rotr" title="${t('Tuvali sağa döndür')}" aria-label="${t('Tuvali sağa döndür')}">${IC.rotr}</button>
        <button class="sk-ib" data-a="flip" title="${t('Görünümü aynala')}" aria-label="${t('Görünümü aynala')}">${IC.flip}</button>
        <span class="sep"></span>
        <button class="sk-ib" data-a="sym" title="${t('Simetri')}">${IC.sym}<span class="lbl">${t('Simetri')}</span></button>
        <span class="sp"></span>
        <button class="sk-ib sk-ptog" data-a="panel" title="${t('Renk ve katmanlar')}" aria-label="${t('Renk ve katmanlar')}">${IC.panel}</button>
        <button class="sbtn" data-a="export" style="display:flex;align-items:center;gap:7px">${IC.exp.replace('<svg', '<svg width="16" height="16"')}${t('Dışa aktar')}</button>
      </div>
      <div class="sk-opts"></div>
      <div class="sk-body">
        <div class="sk-tools" role="toolbar" aria-label="${t('Araçlar')}">
          ${BRUSH_IDS.map((k) => `<button class="sk-ib" data-tool="${k}" title="${t(BR[k].n)} (${BR[k].k})" aria-label="${t(BR[k].n)}">${IC[k]}</button>`).join('')}
          <hr>
          <button class="sk-ib" data-tool="eraser" title="${t('Silgi')} (E)" aria-label="${t('Silgi')}">${IC.eraser}</button>
          <button class="sk-ib" data-tool="fill" title="${t('Doldur')} (G)" aria-label="${t('Doldur')}">${IC.fill}</button>
          <button class="sk-ib" data-tool="pick" title="${t('Renk seçici')} (I, Alt)" aria-label="${t('Renk seçici')}">${IC.pick}</button>
          <button class="sk-ib" data-tool="hand" title="${t('Kaydır')} (H, ${t('Boşluk')})" aria-label="${t('Kaydır')}">${IC.hand}</button>
        </div>
        <div class="sk-stage"><canvas></canvas><div class="sk-busy" hidden></div></div>
        <aside class="sk-panel">
          <div class="sk-sec"><h4>${t('Renk')}</h4>
            <div class="sk-sv"><canvas width="240" height="138"></canvas><i class="sk-knob"></i></div>
            <div class="sk-hue"><canvas width="240" height="14"></canvas><i class="sk-knob"></i></div>
            <div class="sk-crow"><span class="sk-cur"></span><input class="tin notr" maxlength="7" spellcheck="false" aria-label="${t('Renk kodu')}"></div>
            <div class="sk-sw">${SWATCH.map((c) => `<button data-c="${c}" style="background:${c}" aria-label="${c}"></button>`).join('')}</div>
            <div class="sk-sw rec"></div>
          </div>
          <div class="sk-sec"><h4>${t('Katmanlar')}</h4><div class="sk-lays"></div>
            <div class="sk-lbtn">
              <button class="sk-ib" data-l="add" title="${t('Yeni katman')} (Ctrl+Shift+N)" aria-label="${t('Yeni katman')}">${IC.ladd}</button>
              <button class="sk-ib" data-l="dup" title="${t('Katmanı çoğalt')}" aria-label="${t('Katmanı çoğalt')}">${IC.ldup}</button>
              <button class="sk-ib" data-l="up" title="${t('Yukarı taşı')}" aria-label="${t('Yukarı taşı')}">${IC.lup}</button>
              <button class="sk-ib" data-l="down" title="${t('Aşağı taşı')}" aria-label="${t('Aşağı taşı')}">${IC.ldown}</button>
              <button class="sk-ib" data-l="merge" title="${t('Alttakiyle birleştir')}" aria-label="${t('Alttakiyle birleştir')}">${IC.lmerge}</button>
              <button class="sk-ib" data-l="img" title="${t('Resmi katman olarak ekle')}" aria-label="${t('Resmi katman olarak ekle')}">${IC.img}</button>
              <button class="sk-ib" data-l="clear" title="${t('Katmanı temizle')} (Delete)" aria-label="${t('Katmanı temizle')}">${IC.lclear}</button>
              <button class="sk-ib" data-l="del" title="${t('Katmanı sil')}" aria-label="${t('Katmanı sil')}">${IC.ldel}</button>
            </div>
            <div class="sk-lprop">
              <label>${t('Opaklık')}<input type="range" min="0" max="100" data-lp="op"><span class="v notr"></span></label>
              <label>${t('Karışım')}<select class="tin" data-lp="blend">${BLENDS.map(([k, n]) => `<option value="${k}">${t(n)}</option>`).join('')}</select></label>
              <label>${t('Saydam alanları kilitle')}<button class="sw" data-lp="lock" aria-label="${t('Saydam alanları kilitle')}"></button></label>
            </div>
          </div>
        </aside>
      </div></div>`;
    host.style.position = 'relative'; host.style.containerType = 'inline-size';
    const fillR = (r) => { const mn = +r.min || 0, mx = r.max === '' ? 100 : +r.max; r.style.setProperty('--v', ((+r.value - mn) / ((mx - mn) || 1)) * 100 + '%'); };
    host.addEventListener('input', (e) => { if (e.target.type === 'range') fillR(e.target); }, true);
    const root = host.querySelector('.sk'), stage = host.querySelector('.sk-stage'), cv = stage.querySelector('canvas'), vx = cv.getContext('2d');
    const optsEl = host.querySelector('.sk-opts'), busyEl = host.querySelector('.sk-busy'), laysEl = host.querySelector('.sk-lays'), panel = host.querySelector('.sk-panel');
    const busy = (m) => { busyEl.hidden = !m; busyEl.textContent = m || ''; };

    // ---------- Belge ----------
    let doc = null; // {w,h,bg}
    let layers = [], cur = 0, lid = 0, name = '', path = '', dirty = false;
    let past = [], future = [], histBytes = 0;
    let buf = null, bx = null, work = null, wx = null; // darbe tamponu ve etkin katmanın önizlemesi
    const L = () => layers[cur];
    function mkLayer(nm, src) {
      const c = canvas(doc.w, doc.h), x = c.getContext('2d', { willReadFrequently: false });
      if (src) x.drawImage(src, 0, 0);
      return { id: ++lid, name: nm || `${t('Katman')} ${lid}`, canvas: c, ctx: x, visible: true, opacity: 1, blend: 'source-over', lock: false };
    }
    function newDoc(w, h, bg, nm) {
      doc = { w, h, bg }; lid = 0; layers = [mkLayer()]; cur = 0; name = nm || t('Adsız çizim'); path = '';
      past = []; future = []; histBytes = 0; dirty = false; stroke = null;
      buf = canvas(w, h); bx = buf.getContext('2d'); work = canvas(w, h); wx = work.getContext('2d');
      fit(); title(); drawLayers(); syncBtns(); invalidate();
    }

    // ---------- Görünüm ----------
    const view = { z: 1, x: 0, y: 0, r: 0, flip: false };
    let dpr = window.devicePixelRatio || 1, SW = 0, SH = 0, hover = null, needs = false;
    const mtx = () => { let m = new DOMMatrix().translate(view.x, view.y).rotate(view.r).scale(view.z); if (view.flip) m = m.translate(doc.w, 0).scale(-1, 1); return m; };
    const toDoc = (sx, sy) => { const p = mtx().inverse().transformPoint(new DOMPoint(sx, sy)); return [p.x, p.y]; };
    const toScr = (x, y) => { const p = mtx().transformPoint(new DOMPoint(x, y)); return [p.x, p.y]; };
    function layout() {
      // Pencere açılırken ölçeklenir; getBoundingClientRect yerine gerçek yerleşim boyutu
      dpr = window.devicePixelRatio || 1;
      const ow = SW, oh = SH; SW = stage.clientWidth; SH = stage.clientHeight;
      if (!SW || !SH) return;
      cv.width = Math.max(1, Math.round(SW * dpr)); cv.height = Math.max(1, Math.round(SH * dpr));
      if (doc && !ow) fit();
      else if (doc && (ow !== SW || oh !== SH)) { view.x += (SW - ow) / 2; view.y += (SH - oh) / 2; }
      invalidate();
    }
    function fit() {
      if (!doc || !SW) return; view.r = 0; view.flip = false;
      view.z = clamp(Math.min((SW - 48) / doc.w, (SH - 48) / doc.h), 0.02, 4);
      view.x = (SW - doc.w * view.z) / 2; view.y = (SH - doc.h * view.z) / 2; zoomLbl(); invalidate();
    }
    function zoomAt(f, sx, sy) {
      if (!doc) return; const [dx, dy] = toDoc(sx, sy); view.z = clamp(view.z * f, 0.02, 32);
      const [nx, ny] = toScr(dx, dy); view.x += sx - nx; view.y += sy - ny; zoomLbl(); invalidate();
    }
    function setZoom(z) { zoomAt(z / view.z, SW / 2, SH / 2); }
    function rotate(deg) {
      if (!doc) return; const [dx, dy] = toDoc(SW / 2, SH / 2); view.r = Math.round((view.r + deg) / 15) * 15 % 360;
      const [nx, ny] = toScr(dx, dy); view.x += SW / 2 - nx; view.y += SH / 2 - ny; invalidate();
    }
    function flipView() { if (!doc) return; const [dx, dy] = toDoc(SW / 2, SH / 2); view.flip = !view.flip; const [nx, ny] = toScr(dx, dy); view.x += SW / 2 - nx; view.y += SH / 2 - ny; syncBtns(); invalidate(); }
    const zoomLbl = () => { host.querySelector('.sk-zoom').textContent = '%' + Math.round(view.z * 100); };
    const invalidate = () => { if (needs) return; needs = true; requestAnimationFrame(render); };
    let checker = null;
    function render() {
      needs = false; if (!doc) return;
      const cs = getComputedStyle(stage);
      vx.setTransform(1, 0, 0, 1, 0, 0); vx.globalAlpha = 1; vx.globalCompositeOperation = 'source-over';
      vx.fillStyle = cs.backgroundColor; vx.fillRect(0, 0, cv.width, cv.height);
      const m = new DOMMatrix().scale(dpr).multiply(mtx());
      vx.setTransform(m);
      // Kağıt ve gölgesi
      vx.save(); vx.shadowColor = 'rgba(0,0,0,.28)'; vx.shadowBlur = 18 * dpr; vx.shadowOffsetY = 3 * dpr;
      if (doc.bg) { vx.fillStyle = doc.bg; vx.fillRect(0, 0, doc.w, doc.h); }
      else { if (!checker) { const c = canvas(16, 16), x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 16, 16); x.fillStyle = '#d9d9d9'; x.fillRect(0, 0, 8, 8); x.fillRect(8, 8, 8, 8); checker = vx.createPattern(c, 'repeat'); }
        vx.fillStyle = '#fff'; vx.fillRect(0, 0, doc.w, doc.h); vx.shadowColor = 'transparent'; vx.save(); vx.scale(1 / view.z, 1 / view.z); vx.fillStyle = checker; vx.fillRect(0, 0, doc.w * view.z, doc.h * view.z); vx.restore(); }
      vx.restore();
      vx.imageSmoothingEnabled = view.z < 2; vx.imageSmoothingQuality = 'high';
      vx.save(); vx.beginPath(); vx.rect(0, 0, doc.w, doc.h); vx.clip();
      for (let i = 0; i < layers.length; i++) {
        const l = layers[i]; if (!l.visible) continue;
        vx.globalAlpha = l.opacity; vx.globalCompositeOperation = l.blend;
        vx.drawImage(i === cur && stroke && stroke.started ? composeActive() : l.canvas, 0, 0);
      }
      vx.restore(); vx.globalAlpha = 1; vx.globalCompositeOperation = 'source-over';
      // Simetri ekseni
      if (sym) {
        vx.save(); vx.setLineDash([6 / view.z, 5 / view.z]); vx.lineWidth = 1.2 / view.z; vx.strokeStyle = 'rgba(80,120,255,.75)';
        vx.beginPath(); vx.moveTo(doc.w / 2, 0); vx.lineTo(doc.w / 2, doc.h); if (sym === 2) { vx.moveTo(0, doc.h / 2); vx.lineTo(doc.w, doc.h / 2); } vx.stroke(); vx.restore();
      }
      // Fırça imleci
      if (hover && isPaint(effTool()) && !panning) {
        const b = bset[effTool()], r = Math.max(0.5, b.size / 2) * view.z;
        vx.setTransform(dpr, 0, 0, dpr, 0, 0); vx.lineWidth = 1;
        vx.beginPath(); vx.arc(hover[0], hover[1], Math.max(r, 2), 0, Math.PI * 2); vx.strokeStyle = 'rgba(255,255,255,.9)'; vx.stroke();
        vx.beginPath(); vx.arc(hover[0], hover[1], Math.max(r, 2) + 1, 0, Math.PI * 2); vx.strokeStyle = 'rgba(0,0,0,.6)'; vx.stroke();
        if (r < 4) { vx.fillStyle = 'rgba(0,0,0,.6)'; vx.fillRect(hover[0] - 0.5, hover[1] - 8, 1, 4); vx.fillRect(hover[0] - 0.5, hover[1] + 4, 1, 4); vx.fillRect(hover[0] - 8, hover[1] - 0.5, 4, 1); vx.fillRect(hover[0] + 4, hover[1] - 0.5, 4, 1); }
      }
    }

    // ---------- Araçlar ----------
    let tool = BRUSH_IDS.includes(P.tool) || ['eraser', 'fill'].includes(P.tool) ? P.tool : 'pen', tmpTool = null, sym = 0, spaceDown = false, panning = null;
    const isPaint = (k) => !!BR[k];
    const effTool = () => tmpTool || tool;
    function setTool(k) { tool = k; tmpTool = null; P.tool = k; try { const o = JSON.parse(localStorage.getItem('hama:skizze') || '{}'); o.tool = k; localStorage.setItem('hama:skizze', JSON.stringify(o)); } catch { /* yok */ } host.querySelectorAll('[data-tool]').forEach((b) => b.classList.toggle('on', b.dataset.tool === k)); drawOpts(); cursorCls(); invalidate(); }
    function cursorCls() {
      const k = effTool(); stage.classList.toggle('nocur', isPaint(k) && !spaceDown && !panning); stage.classList.toggle('cross', k === 'fill' || k === 'pick');
      stage.classList.toggle('grab', (k === 'hand' || spaceDown) && !panning); stage.classList.toggle('grabbing', !!panning);
    }
    const sizeVal = (v) => Math.round(Math.pow(v / 100, 2.2) * 499 + 1); // kaydırıcı (0-100) → 1-500 px
    const sizePos = (s) => Math.round(Math.pow((s - 1) / 499, 1 / 2.2) * 100);
    function drawOpts() {
      const k = tool;
      if (isPaint(k)) {
        const b = bset[k];
        optsEl.innerHTML = `<b>${t(BR[k].n)}</b>
          <label>${t('Boyut')}<input type="range" min="0" max="100" value="${sizePos(b.size)}" data-o="size"><span class="v notr">${b.size} px</span></label>
          <label>${t('Opaklık')}<input type="range" min="1" max="100" value="${Math.round(b.op * 100)}" data-o="op"><span class="v notr">%${Math.round(b.op * 100)}</span></label>
          <label title="${t('Titreyen çizgileri yumuşatır')}">${t('Düzeltme')}<input type="range" min="0" max="100" value="${Math.round(stab * 100)}" data-o="stab"><span class="v notr">%${Math.round(stab * 100)}</span></label>`;
      } else if (k === 'fill') {
        optsEl.innerHTML = `<b>${t('Doldur')}</b>
          <label>${t('Tolerans')}<input type="range" min="0" max="128" value="${tol}" data-o="tol"><span class="v notr">${tol}</span></label>
          <label>${t('Tüm katmanlara bak')}<button class="sw" data-o="all" aria-pressed="${fillAll}" aria-label="${t('Tüm katmanlara bak')}"></button></label>`;
      } else if (k === 'pick') optsEl.innerHTML = `<b>${t('Renk seçici')}</b><span style="opacity:.7">${t('Tuvalde bir renge dokun. Çizerken Alt tuşunu basılı tutarak da seçebilirsin.')}</span>`;
      else optsEl.innerHTML = `<b>${t('Kaydır')}</b><span style="opacity:.7">${t('Sürükleyerek tuvali kaydır. Ctrl + tekerlek ya da iki parmakla yakınlaştır.')}</span>`;
      optsEl.querySelectorAll('input[type=range]').forEach(fillR);
    }
    optsEl.addEventListener('input', (e) => {
      const o = e.target.dataset.o; if (!o) return; const v = +e.target.value, lab = e.target.nextElementSibling;
      if (o === 'size') { bset[tool].size = sizeVal(v); lab.textContent = bset[tool].size + ' px'; }
      else if (o === 'op') { bset[tool].op = v / 100; lab.textContent = '%' + v; }
      else if (o === 'stab') { stab = v / 100; lab.textContent = '%' + v; }
      else if (o === 'tol') { tol = v; lab.textContent = v; }
      savePrefs(); invalidate();
    });
    optsEl.addEventListener('click', (e) => { const b = e.target.closest('[data-o="all"]'); if (b) { fillAll = !fillAll; b.setAttribute('aria-pressed', fillAll); savePrefs(); } });

    // ---------- Renk ----------
    let hsv = rgb2hsv(...hex2rgb(color));
    const sv = host.querySelector('.sk-sv'), svc = sv.querySelector('canvas'), hue = host.querySelector('.sk-hue'), huc = hue.querySelector('canvas');
    const hexIn = host.querySelector('.sk-crow input'), curSw = host.querySelector('.sk-cur'), recEl = host.querySelector('.sk-sw.rec');
    (() => { const x = huc.getContext('2d'), g = x.createLinearGradient(0, 0, 240, 0); for (let i = 0; i <= 6; i++) g.addColorStop(i / 6, `hsl(${i * 60},100%,50%)`); x.fillStyle = g; x.fillRect(0, 0, 240, 14); })();
    function drawSV() {
      const x = svc.getContext('2d'), w = svc.width, h = svc.height; x.fillStyle = `hsl(${hsv[0]},100%,50%)`; x.fillRect(0, 0, w, h);
      let g = x.createLinearGradient(0, 0, w, 0); g.addColorStop(0, '#fff'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h);
      g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, '#000'); x.fillStyle = g; x.fillRect(0, 0, w, h);
    }
    function syncColor(skipHex) {
      drawSV(); const k1 = sv.querySelector('.sk-knob'), k2 = hue.querySelector('.sk-knob');
      k1.style.left = hsv[1] * 100 + '%'; k1.style.top = (1 - hsv[2]) * 100 + '%'; k1.style.background = color;
      k2.style.left = (hsv[0] / 360) * 100 + '%'; k2.style.background = `hsl(${hsv[0]},100%,50%)`;
      curSw.style.background = color; if (!skipHex) hexIn.value = color;
      host.querySelectorAll('.sk-sw button').forEach((b) => b.classList.toggle('on', b.dataset.c === color));
      tintCache = {};
    }
    function setColor(c, fromHsv) { color = c.toUpperCase(); if (!fromHsv) hsv = rgb2hsv(...hex2rgb(color)); syncColor(); savePrefs(); }
    const drawRecent = () => { recEl.innerHTML = recent.map((c) => `<button data-c="${c}" style="background:${c}" aria-label="${c}" title="${t('Son kullanılan')}"></button>`).join(''); host.querySelectorAll('.sk-sw button').forEach((b) => b.classList.toggle('on', b.dataset.c === color)); };
    function pushRecent() { if (SWATCH.includes(color)) return; recent = [color, ...recent.filter((c) => c !== color)].slice(0, 7); drawRecent(); savePrefs(); }
    const drag = (el, fn) => el.addEventListener('pointerdown', (e) => { e.preventDefault(); el.setPointerCapture(e.pointerId); const mv = (ev) => { const r = el.getBoundingClientRect(); fn(clamp((ev.clientX - r.left) / r.width, 0, 1), clamp((ev.clientY - r.top) / r.height, 0, 1)); }; mv(e); el.onpointermove = mv; el.onpointerup = el.onpointercancel = () => { el.onpointermove = null; }; });
    drag(sv, (x, y) => { hsv = [hsv[0], x, 1 - y]; setColor(rgb2hex(...hsv2rgb(...hsv)), true); });
    drag(hue, (x) => { hsv = [Math.min(359.9, x * 360), hsv[1], hsv[2]]; setColor(rgb2hex(...hsv2rgb(...hsv)), true); });
    hexIn.addEventListener('input', () => { let v = hexIn.value.trim(); if (!v.startsWith('#')) v = '#' + v; if (/^#[0-9A-F]{6}$/i.test(v)) { color = v.toUpperCase(); hsv = rgb2hsv(...hex2rgb(color)); syncColor(true); savePrefs(); } });
    hexIn.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter' || e.key === 'Escape') { hexIn.value = color; root.focus(); } });
    host.querySelector('.sk-panel').addEventListener('click', (e) => { const b = e.target.closest('.sk-sw button'); if (b) setColor(b.dataset.c); });
    let tintCache = {};
    const tipFor = (k) => { const b = BR[k], key = b.tip + (b.erase ? '' : color); return tintCache[key] || (tintCache[key] = tinted(b.tip, b.erase ? '#000' : color)); };
    const grainTips = [];
    const grainTip = () => { if (!grainTips.length || grainTips.c !== color) { grainTips.length = 0; grainTips.c = color; for (let i = 0; i < 4; i++) { delete TIPS.grain; grainTips.push(tinted('grain', color)); } } return grainTips[(Math.random() * 4) | 0]; };

    // ---------- Darbe motoru ----------
    let stroke = null, lastEnd = null;
    function sizeAt(s, p) { const b = BR[s.k]; let f = 1 - b.pSize + b.pSize * p; if (b.speed) f *= s.spd; return Math.max(0.5, s.size * Math.max(b.min, f) * s.tiltF); }
    function stamp(s, x, y, p) {
      const b = BR[s.k], d = sizeAt(s, p), r = d / 2, a = clamp(b.flow * (1 - b.pOp + b.pOp * p), 0.003, 1);
      const img = b.tip === 'grain' ? grainTip() : s.tip;
      bx.globalAlpha = a;
      const put = (px, py) => {
        if (b.tip === 'grain') { bx.save(); bx.translate(px, py); bx.rotate(Math.random() * 6.283); bx.drawImage(img, -r, -r, d, d); bx.restore(); }
        else bx.drawImage(img, px - r, py - r, d, d);
        const e = r + 2; s.x0 = Math.min(s.x0, px - e); s.y0 = Math.min(s.y0, py - e); s.x1 = Math.max(s.x1, px + e); s.y1 = Math.max(s.y1, py + e);
        s.fx0 = Math.min(s.fx0, px - e); s.fy0 = Math.min(s.fy0, py - e); s.fx1 = Math.max(s.fx1, px + e); s.fy1 = Math.max(s.fy1, py + e);
      };
      put(x, y);
      if (sym) { put(doc.w - x, y); if (sym === 2) { put(x, doc.h - y); put(doc.w - x, doc.h - y); } }
    }
    function segTo(s, x, y, p) {
      const a = s.last, dx = x - a.x, dy = y - a.y, d = Math.hypot(dx, dy); let pos = s.rest;
      while (pos <= d) { const k = d ? pos / d : 0, pp = a.p + (p - a.p) * k; stamp(s, a.x + dx * k, a.y + dy * k, pp); pos += Math.max(0.4, sizeAt(s, pp) * BR[s.k].spacing); }
      s.rest = pos - d; s.last = { x, y, p };
    }
    function beginStroke(k, x, y, p, tiltF) {
      const b = BR[k];
      stroke = { k, size: bset[k].size, op: bset[k].op, tip: b.tip === 'grain' ? null : tipFor(k), started: false, last: null, rest: 0, sm: null, raw: null, spd: 1, vel: 0, tiltF: tiltF || 1,
        x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity, fx0: Infinity, fy0: Infinity, fx1: -Infinity, fy1: -Infinity, t: performance.now() };
      bx.setTransform(1, 0, 0, 1, 0, 0); bx.globalCompositeOperation = 'source-over'; bx.clearRect(0, 0, doc.w, doc.h);
      wx.globalAlpha = 1; wx.globalCompositeOperation = 'copy'; wx.drawImage(L().canvas, 0, 0); wx.globalCompositeOperation = 'source-over';
      if (p != null) startAt(x, y, p);
      else stroke.pend = { x, y };
    }
    function startAt(x, y, p) { const s = stroke; s.started = true; s.last = { x, y, p }; s.sm = { x, y, p }; s.raw = { x, y, p }; stamp(s, x, y, p); s.rest = Math.max(0.4, sizeAt(s, p) * BR[s.k].spacing); invalidate(); }
    function moveStroke(x, y, p, tm, tiltF) {
      const s = stroke; if (!s) return;
      if (!s.started) { if (p == null) return; startAt(s.pend.x, s.pend.y, p); }
      if (p == null) p = s.raw.p;
      if (tiltF) s.tiltF = s.tiltF * 0.7 + tiltF * 0.3;
      // hız (mürekkep: hızlı çizgi incelir)
      const dt = Math.max(1, tm - s.t), v = (Math.hypot(x - s.raw.x, y - s.raw.y) * view.z) / dt; s.t = tm;
      s.vel = s.vel * 0.85 + v * 0.15; s.spd = clamp(1.2 - s.vel * 0.22, 0.35, 1.2);
      s.raw = { x, y, p };
      const k = 1 - stab * 0.9; s.sm = { x: s.sm.x + (x - s.sm.x) * k, y: s.sm.y + (y - s.sm.y) * k, p: s.sm.p + (p - s.sm.p) * Math.min(1, k * 1.6) };
      segTo(s, s.sm.x, s.sm.y, s.sm.p); invalidate();
    }
    function composeActive() {
      const s = stroke, l = L();
      if (s.fx1 >= s.fx0) {
        const x0 = Math.max(0, Math.floor(s.fx0)), y0 = Math.max(0, Math.floor(s.fy0)), x1 = Math.min(doc.w, Math.ceil(s.fx1)), y1 = Math.min(doc.h, Math.ceil(s.fy1));
        if (x1 > x0 && y1 > y0) {
          wx.save(); wx.beginPath(); wx.rect(x0, y0, x1 - x0, y1 - y0); wx.clip();
          wx.globalAlpha = 1; wx.globalCompositeOperation = 'copy'; wx.drawImage(l.canvas, 0, 0);
          applyBuf(wx, s, l); wx.restore();
        }
        s.fx0 = s.fy0 = Infinity; s.fx1 = s.fy1 = -Infinity;
      }
      return work;
    }
    function applyBuf(x, s, l) {
      const b = BR[s.k]; x.globalAlpha = s.op;
      x.globalCompositeOperation = b.erase ? 'destination-out' : l.lock ? 'source-atop' : b.blend || 'source-over';
      x.drawImage(buf, 0, 0); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over';
    }
    function endStroke() {
      const s = stroke; if (!s) return;
      if (!s.started) startAt(s.pend.x, s.pend.y, 0.5);
      else if (Math.hypot(s.raw.x - s.sm.x, s.raw.y - s.sm.y) > 0.5) segTo(s, s.raw.x, s.raw.y, s.sm.p);
      const l = L(), x0 = Math.max(0, Math.floor(s.x0)), y0 = Math.max(0, Math.floor(s.y0)), x1 = Math.min(doc.w, Math.ceil(s.x1)), y1 = Math.min(doc.h, Math.ceil(s.y1));
      lastEnd = { x: s.raw.x, y: s.raw.y, p: s.raw.p };
      if (x1 > x0 && y1 > y0) {
        const before = l.ctx.getImageData(x0, y0, x1 - x0, y1 - y0);
        l.ctx.save(); l.ctx.beginPath(); l.ctx.rect(x0, y0, x1 - x0, y1 - y0); l.ctx.clip(); applyBuf(l.ctx, s, l); l.ctx.restore();
        push({ k: 'px', l, x: x0, y: y0, b: before, a: l.ctx.getImageData(x0, y0, x1 - x0, y1 - y0) });
        if (!BR[s.k].erase) pushRecent();
      }
      stroke = null; thumbSoon(); invalidate();
    }
    function cancelStroke() { stroke = null; invalidate(); }

    // ---------- Geçmiş ----------
    const bytesOf = (e) => e.k === 'px' ? e.b.data.length + e.a.data.length : e.k === 'multi' ? e.items.reduce((n, x) => n + bytesOf(x), 0) : 0;
    function push(e) {
      past.push(e); histBytes += bytesOf(e);
      for (const x of future) histBytes -= bytesOf(x); future = [];
      while (past.length > 1 && (histBytes > 400e6 || past.length > 120)) histBytes -= bytesOf(past.shift());
      dirty = true; title(); syncBtns();
    }
    const layerState = () => ({ list: layers.slice(), props: layers.map((l) => ({ name: l.name, visible: l.visible, opacity: l.opacity, blend: l.blend, lock: l.lock })), cur });
    function setState(S) { layers = S.list.slice(); S.props.forEach((p, i) => Object.assign(layers[i], p)); cur = clamp(S.cur, 0, layers.length - 1); }
    function apply(e, undo) {
      if (e.k === 'px') e.l.ctx.putImageData(undo ? e.b : e.a, e.x, e.y);
      else if (e.k === 'st') setState(undo ? e.b : e.a);
      else if (e.k === 'multi') (undo ? e.items.slice().reverse() : e.items).forEach((x) => apply(x, undo));
    }
    function undo() { if (stroke || !past.length) return; const e = past.pop(); apply(e, true); future.push(e); dirty = true; after(); }
    function redo() { if (stroke || !future.length) return; const e = future.pop(); apply(e, false); past.push(e); dirty = true; after(); }
    const after = () => { title(); syncBtns(); drawLayers(); invalidate(); };
    // Katman yapısı değişikliği: önce/sonra durumları kaydedilir
    function structural(fn, extra) { const b = layerState(); fn(); const st = { k: 'st', b, a: layerState() }; push(extra ? { k: 'multi', items: [...extra(), st] } : st); after(); }

    // ---------- Katmanlar ----------
    let thumbT = 0; const thumbSoon = () => { clearTimeout(thumbT); thumbT = setTimeout(drawThumbs, 250); };
    function drawLayers() {
      if (!doc) { laysEl.innerHTML = ''; return; }
      laysEl.innerHTML = layers.map((l, i) => ({ l, i })).reverse().map(({ l, i }) => `<div class="sk-ly ${i === cur ? 'on' : ''} ${l.visible ? '' : 'hid'}" data-i="${i}" title="${t('Adını değiştirmek için çift tıkla')}">
        <button class="eye" data-eye="${i}" aria-label="${t('Göster/gizle')}">${l.visible ? IC.eye : IC.eyeoff}</button><canvas width="88" height="64"></canvas><span class="notr">${esc(l.name)}</span>${l.lock ? `<i class="lk">${IC.lock}</i>` : ''}</div>`).join('');
      drawThumbs(); drawLProps();
    }
    function drawThumbs() {
      laysEl.querySelectorAll('.sk-ly').forEach((row) => {
        const l = layers[+row.dataset.i], c = row.querySelector('canvas'); if (!l) return; const x = c.getContext('2d');
        x.clearRect(0, 0, c.width, c.height); const s = Math.min(c.width / doc.w, c.height / doc.h);
        x.imageSmoothingQuality = 'high'; x.drawImage(l.canvas, (c.width - doc.w * s) / 2, (c.height - doc.h * s) / 2, doc.w * s, doc.h * s);
      });
    }
    function drawLProps() {
      const l = L(); if (!l) return; const r = host.querySelector('[data-lp="op"]');
      r.value = Math.round(l.opacity * 100); fillR(r); r.nextElementSibling.textContent = '%' + r.value;
      host.querySelector('[data-lp="blend"]').value = l.blend; host.querySelector('[data-lp="lock"]').setAttribute('aria-pressed', l.lock);
      const hb = (k, d) => { const b = host.querySelector(`[data-l="${k}"]`); if (b) b.disabled = d; };
      hb('up', cur >= layers.length - 1); hb('down', cur <= 0); hb('merge', cur <= 0); hb('del', layers.length <= 1); hb('add', layers.length >= maxLayers()); hb('dup', layers.length >= maxLayers());
    }
    const maxLayers = () => clamp(Math.floor(900e6 / (doc.w * doc.h * 4)) - 3, 2, 40);
    laysEl.addEventListener('click', (e) => {
      const eye = e.target.closest('[data-eye]');
      if (eye) { const i = +eye.dataset.eye; structural(() => { layers[i].visible = !layers[i].visible; }); return; }
      const row = e.target.closest('.sk-ly'); if (row) { cur = +row.dataset.i; drawLayers(); }
    });
    laysEl.addEventListener('dblclick', (e) => { const row = e.target.closest('.sk-ly'); if (!row || e.target.closest('[data-eye]')) return; const l = layers[+row.dataset.i];
      UI.ask(t('Katmanın adı'), t('Ad'), l.name, (v) => structural(() => { l.name = v.slice(0, 40); })); });
    host.querySelector('.sk-lbtn').addEventListener('click', (e) => { const b = e.target.closest('[data-l]'); if (b && !b.disabled) layerOp(b.dataset.l); });
    function layerOp(op) {
      if (!doc || stroke) return; const l = L();
      if (op === 'add' && layers.length < maxLayers()) structural(() => { layers.splice(cur + 1, 0, mkLayer()); cur++; });
      else if (op === 'dup' && layers.length < maxLayers()) structural(() => { const n = mkLayer(l.name + ' ' + t('kopya'), l.canvas); Object.assign(n, { opacity: l.opacity, blend: l.blend, lock: l.lock, visible: l.visible }); layers.splice(cur + 1, 0, n); cur++; });
      else if (op === 'up' && cur < layers.length - 1) structural(() => { [layers[cur], layers[cur + 1]] = [layers[cur + 1], layers[cur]]; cur++; });
      else if (op === 'down' && cur > 0) structural(() => { [layers[cur], layers[cur - 1]] = [layers[cur - 1], layers[cur]]; cur--; });
      else if (op === 'del' && layers.length > 1) structural(() => { layers.splice(cur, 1); cur = Math.max(0, cur - 1); });
      else if (op === 'clear') { const b = l.ctx.getImageData(0, 0, doc.w, doc.h); l.ctx.clearRect(0, 0, doc.w, doc.h); push({ k: 'px', l, x: 0, y: 0, b, a: l.ctx.getImageData(0, 0, doc.w, doc.h) }); after(); }
      else if (op === 'merge' && cur > 0) {
        const lo = layers[cur - 1], b = lo.ctx.getImageData(0, 0, doc.w, doc.h);
        // Alttaki katmanın opaklığı/karışımı korunur; üstteki kendi ayarlarıyla onun üzerine işlenir
        lo.ctx.globalAlpha = l.opacity; lo.ctx.globalCompositeOperation = lo.lock ? 'source-atop' : l.blend; if (l.visible) lo.ctx.drawImage(l.canvas, 0, 0); lo.ctx.globalAlpha = 1; lo.ctx.globalCompositeOperation = 'source-over';
        const px = { k: 'px', l: lo, x: 0, y: 0, b, a: lo.ctx.getImageData(0, 0, doc.w, doc.h) };
        structural(() => { layers.splice(cur, 1); cur--; }, () => [px]);
      } else if (op === 'img') importImage();
    }
    host.querySelector('.sk-lprop').addEventListener('input', (e) => { const k = e.target.dataset.lp; if (k === 'op') { L().opacity = +e.target.value / 100; e.target.nextElementSibling.textContent = '%' + e.target.value; invalidate(); } });
    let opBefore = null;
    host.querySelector('[data-lp="op"]').addEventListener('pointerdown', () => { opBefore = layerState(); });
    host.querySelector('.sk-lprop').addEventListener('change', (e) => {
      const k = e.target.dataset.lp;
      if (k === 'op') { const b = opBefore || layerState(); opBefore = null; push({ k: 'st', b, a: layerState() }); }
      else if (k === 'blend') structural(() => { L().blend = e.target.value; });
    });
    host.querySelector('[data-lp="lock"]').addEventListener('click', () => structural(() => { L().lock = !L().lock; }));

    // ---------- Doldurma ve renk seçme ----------
    function flatten(withBg) {
      const c = canvas(doc.w, doc.h), x = c.getContext('2d');
      if (withBg && doc.bg) { x.fillStyle = doc.bg; x.fillRect(0, 0, doc.w, doc.h); }
      for (const l of layers) { if (!l.visible) continue; x.globalAlpha = l.opacity; x.globalCompositeOperation = l.blend; x.drawImage(l.canvas, 0, 0); }
      return c;
    }
    function pickAt(x, y) {
      x = Math.floor(x); y = Math.floor(y); if (x < 0 || y < 0 || x >= doc.w || y >= doc.h) return;
      const c = canvas(1, 1), cx = c.getContext('2d', { willReadFrequently: true });
      if (doc.bg) { cx.fillStyle = doc.bg; cx.fillRect(0, 0, 1, 1); }
      for (const l of layers) { if (!l.visible) continue; cx.globalAlpha = l.opacity; cx.globalCompositeOperation = l.blend; cx.drawImage(l.canvas, -x, -y); }
      const d = cx.getImageData(0, 0, 1, 1).data; if (d[3] < 8) return;
      setColor(rgb2hex(d[0], d[1], d[2]));
    }
    function floodFill(x, y) {
      x = Math.floor(x); y = Math.floor(y); const W = doc.w, Hh = doc.h; if (x < 0 || y < 0 || x >= W || y >= Hh) return;
      busy(t('Dolduruluyor…'));
      setTimeout(() => {
        try {
          const l = L(), src = fillAll ? flatten(false) : l.canvas;
          const d = src.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, W, Hh).data, i0 = (y * W + x) * 4;
          const tr = d[i0], tg = d[i0 + 1], tb = d[i0 + 2], ta = d[i0 + 3], T = tol;
          const same = (i) => { const o = i * 4, a = d[o + 3]; if (ta === 0 && a === 0) return true; return Math.abs(d[o] - tr) <= T && Math.abs(d[o + 1] - tg) <= T && Math.abs(d[o + 2] - tb) <= T && Math.abs(a - ta) <= T; };
          const m = new Uint8Array(W * Hh), st = [x, y]; let x0 = x, x1 = x, y0 = y, y1 = y;
          while (st.length) {
            const py = st.pop(), px0 = st.pop(); let lx = px0, rx = px0; const row = py * W;
            if (m[row + px0] || !same(row + px0)) continue;
            while (lx > 0 && !m[row + lx - 1] && same(row + lx - 1)) lx--;
            while (rx < W - 1 && !m[row + rx + 1] && same(row + rx + 1)) rx++;
            for (let i = lx; i <= rx; i++) m[row + i] = 1;
            if (lx < x0) x0 = lx; if (rx > x1) x1 = rx; if (py < y0) y0 = py; if (py > y1) y1 = py;
            for (const ny of [py - 1, py + 1]) {
              if (ny < 0 || ny >= Hh) continue; const nr = ny * W; let inRun = false;
              for (let i = lx; i <= rx; i++) { const ok = !m[nr + i] && same(nr + i); if (ok && !inRun) { st.push(i, ny); inRun = true; } else if (!ok) inRun = false; }
            }
          }
          // Kenar yumuşatmasındaki boşluk kalmasın diye alan 1 px genişletilir
          x0 = Math.max(0, x0 - 1); y0 = Math.max(0, y0 - 1); x1 = Math.min(W - 1, x1 + 1); y1 = Math.min(Hh - 1, y1 + 1);
          const bw = x1 - x0 + 1, bh = y1 - y0 + 1, fc = canvas(bw, bh), fx = fc.getContext('2d'), id = fx.createImageData(bw, bh), [r, g, b] = hex2rgb(color);
          for (let yy = 0; yy < bh; yy++) for (let xx = 0; xx < bw; xx++) {
            const gx = xx + x0, gy = yy + y0, k = gy * W + gx;
            const on = m[k] || (gx > 0 && m[k - 1]) || (gx < W - 1 && m[k + 1]) || (gy > 0 && m[k - W]) || (gy < Hh - 1 && m[k + W]);
            if (on) { const o = (yy * bw + xx) * 4; id.data[o] = r; id.data[o + 1] = g; id.data[o + 2] = b; id.data[o + 3] = 255; }
          }
          fx.putImageData(id, 0, 0);
          const before = l.ctx.getImageData(x0, y0, bw, bh);
          l.ctx.globalAlpha = 1; l.ctx.globalCompositeOperation = l.lock ? 'source-atop' : 'source-over'; l.ctx.drawImage(fc, x0, y0); l.ctx.globalCompositeOperation = 'source-over';
          push({ k: 'px', l, x: x0, y: y0, b: before, a: l.ctx.getImageData(x0, y0, bw, bh) }); pushRecent(); thumbSoon(); invalidate();
        } catch { UI.errBox(t('Doldurulamadı'), t('Tuval çok büyük olabilir.')); }
        busy('');
      }, 20);
    }

    // ---------- İşaretçi ----------
    const ptrs = new Map(); let gesture = null, penSeen = false;
    const pos = (e) => { const r = cv.getBoundingClientRect(), k = cv.clientWidth ? r.width / cv.clientWidth : 1; return [(e.clientX - r.left) / k, (e.clientY - r.top) / k]; };
    const pressOf = (e) => e.pointerType === 'pen' ? (e.pressure > 0 ? e.pressure : null) : 1;
    const tiltOf = (e, k) => { if (e.pointerType !== 'pen' || !BR[k] || !BR[k].tilt) return 1; const tl = Math.min(80, Math.hypot(e.tiltX || 0, e.tiltY || 0)); return 1 + (tl / 80) * 2.2; };
    function startGesture() {
      const [a, b] = [...ptrs.values()]; if (stroke) cancelStroke();
      gesture = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, z: view.z, vx: view.x, vy: view.y };
      const [dx, dy] = toDoc(gesture.cx, gesture.cy); gesture.dx = dx; gesture.dy = dy;
    }
    cv.addEventListener('pointerdown', (e) => {
      if (!doc) return; root.focus({ preventScroll: true });
      const [sx, sy] = pos(e);
      if (e.pointerType === 'pen') penSeen = true;
      if (e.pointerType === 'touch') {
        ptrs.set(e.pointerId, { x: sx, y: sy }); cv.setPointerCapture(e.pointerId);
        if (ptrs.size === 2) { startGesture(); return; }
        if (ptrs.size > 2 || penSeen) { if (ptrs.size === 1 && penSeen) { panning = { sx, sy, vx: view.x, vy: view.y, id: e.pointerId }; cursorCls(); } return; }
      }
      const k = effTool();
      if (e.button === 1 || k === 'hand' || spaceDown) { e.preventDefault(); cv.setPointerCapture(e.pointerId); panning = { sx, sy, vx: view.x, vy: view.y, id: e.pointerId }; cursorCls(); invalidate(); return; }
      if (e.button === 2) { const [x, y] = toDoc(sx, sy); pickAt(x, y); return; }
      if (e.button !== 0 && !(e.pointerType === 'pen' && e.button === 5)) return;
      const [x, y] = toDoc(sx, sy);
      if (k === 'pick') { pickAt(x, y); cv.setPointerCapture(e.pointerId); stroke = null; panning = null; picking = e.pointerId; return; }
      if (k === 'fill') { floodFill(x, y); return; }
      if (!isPaint(k)) return;
      const bk = e.pointerType === 'pen' && (e.button === 5 || (e.buttons & 32)) ? 'eraser' : k;
      cv.setPointerCapture(e.pointerId); e.preventDefault();
      if (e.shiftKey && lastEnd) { const p = pressOf(e) || lastEnd.p; beginStroke(bk, lastEnd.x, lastEnd.y, lastEnd.p, tiltOf(e, bk)); stroke.id = e.pointerId; segTo(stroke, x, y, p); stroke.raw = { x, y, p }; stroke.sm = { x, y, p }; return; }
      beginStroke(bk, x, y, pressOf(e), tiltOf(e, bk)); stroke.id = e.pointerId;
    });
    let picking = null;
    cv.addEventListener('pointermove', (e) => {
      if (!doc) return; const [sx, sy] = pos(e);
      if (e.pointerType === 'touch' && ptrs.has(e.pointerId)) {
        ptrs.get(e.pointerId).x = sx; ptrs.get(e.pointerId).y = sy;
        if (gesture && ptrs.size >= 2) {
          const [a, b] = [...ptrs.values()], d = Math.hypot(a.x - b.x, a.y - b.y) || 1, cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
          view.z = clamp(gesture.z * (d / gesture.d), 0.02, 32); const [nx, ny] = toScr(gesture.dx, gesture.dy); view.x += cx - nx; view.y += cy - ny; zoomLbl(); invalidate(); return;
        }
      }
      if (panning && panning.id === e.pointerId) { view.x = panning.vx + sx - panning.sx; view.y = panning.vy + sy - panning.sy; invalidate(); return; }
      if (picking === e.pointerId) { const [x, y] = toDoc(sx, sy); pickAt(x, y); return; }
      hover = e.pointerType === 'touch' ? null : [sx, sy];
      if (stroke && stroke.id === e.pointerId) {
        const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
        for (const ev of evs.length ? evs : [e]) { const [qx, qy] = pos(ev), [x, y] = toDoc(qx, qy); moveStroke(x, y, pressOf(ev), ev.timeStamp, tiltOf(ev, stroke.k)); }
      } else invalidate();
    });
    const up = (e) => {
      if (e.pointerType === 'touch') { ptrs.delete(e.pointerId); if (ptrs.size < 2) gesture = null; }
      if (panning && panning.id === e.pointerId) { panning = null; cursorCls(); invalidate(); }
      if (picking === e.pointerId) picking = null;
      if (stroke && stroke.id === e.pointerId) { if (e.type === 'pointercancel') cancelStroke(); else endStroke(); }
    };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.addEventListener('pointerleave', (e) => { if (e.pointerType !== 'touch') { hover = null; invalidate(); } });
    cv.addEventListener('contextmenu', (e) => e.preventDefault());
    cv.addEventListener('wheel', (e) => {
      if (!doc) return; e.preventDefault(); const [sx, sy] = pos(e);
      if (e.ctrlKey || e.metaKey) zoomAt(Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : 0.0022)), sx, sy);
      else { const m = e.deltaMode ? 30 : 1; view.x -= (e.shiftKey ? e.deltaY : e.deltaX) * m; view.y -= (e.shiftKey ? 0 : e.deltaY) * m; invalidate(); }
    }, { passive: false });

    // ---------- Dosya ----------
    const title = () => UI.setTitle(doc ? (dirty ? '• ' : '') + name : '');
    function syncBtns() {
      const q = (a) => host.querySelector(`[data-a="${a}"]`);
      q('undo').disabled = !past.length; q('redo').disabled = !future.length; q('flip').classList.toggle('on', view.flip);
      const s = q('sym'); s.classList.toggle('on', !!sym); s.innerHTML = (sym === 2 ? IC.sym4 : IC.sym) + `<span class="lbl">${t(sym === 2 ? 'Dörtlü simetri' : 'Simetri')}</span>`;
    }
    const guard = async () => !dirty || (await UI.confirm(t('Kaydedilmemiş değişiklikler'), t('Çizimindeki değişiklikler kaybolacak. Devam edilsin mi?'), t('Devam et')));
    function dialog(html, onOk) {
      const ov = document.createElement('div'); ov.className = 'sk-dlg'; ov.innerHTML = `<form>${html}<div class="row"><button type="button" class="sbtn ghost" data-x>${t('Vazgeç')}</button><button class="sbtn">${t('Tamam')}</button></div></form>`;
      host.appendChild(ov); const close = () => { ov.remove(); root.focus(); };
      ov.querySelector('[data-x]').onclick = close; ov.addEventListener('mousedown', (e) => { if (e.target === ov) close(); });
      ov.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') close(); });
      ov.querySelector('form').onsubmit = (e) => { e.preventDefault(); if (onOk(e.target) !== false) close(); };
      return ov;
    }
    async function doNew() {
      if (!(await guard())) return;
      const sw = Math.round(screen.width * dpr), sh = Math.round(screen.height * dpr);
      const pre = [[t('Ekran'), sw, sh], ['HD', 1920, 1080], [t('Kare'), 2048, 2048], ['A4', 2480, 3508], [t('A4 yatay'), 3508, 2480], [t('Dikey'), 1440, 2560]];
      const ov = dialog(`<h3>${t('Yeni çizim')}</h3><div class="sk-pre">${pre.map(([n, w, h], i) => `<button type="button" data-w="${w}" data-h="${h}" class="${i ? '' : 'on'}">${esc(n)}<small class="notr">${w}×${h}</small></button>`).join('')}</div>
        <label>${t('Genişlik')}<input class="tin" name="w" type="number" min="16" max="${MAXSIDE}" value="${sw}"></label><label>${t('Yükseklik')}<input class="tin" name="h" type="number" min="16" max="${MAXSIDE}" value="${sh}"></label>
        <label>${t('Kağıt')}<select class="tin" name="bg"><option value="#FFFFFF">${t('Beyaz')}</option><option value="#F4EEDF">${t('Krem')}</option><option value="#2A2A2E">${t('Koyu')}</option><option value="">${t('Saydam')}</option></select></label>`, (f) => {
        let w = clamp(+f.w.value | 0, 16, MAXSIDE), h = clamp(+f.h.value | 0, 16, MAXSIDE);
        if (w * h > MAXPX) { const s = Math.sqrt(MAXPX / (w * h)); w = Math.floor(w * s); h = Math.floor(h * s); }
        newDoc(w, h, f.bg.value || null);
      });
      ov.querySelector('.sk-pre').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; ov.querySelectorAll('.sk-pre button').forEach((x) => x.classList.toggle('on', x === b)); const f = ov.querySelector('form'); f.w.value = b.dataset.w; f.h.value = b.dataset.h; });
      ov.querySelector('form').addEventListener('input', (e) => { if (e.target.name === 'w' || e.target.name === 'h') ov.querySelectorAll('.sk-pre button').forEach((x) => x.classList.remove('on')); });
    }
    const loadImg = (src) => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
    async function openPath(p) {
      busy(t('Açılıyor…'));
      try {
        if (/\.skizze$/i.test(p)) {
          const raw = await H.fsRead(p, 'binary'); if (!raw) throw 0;
          const u8 = raw instanceof Uint8Array ? raw : new Uint8Array(raw), dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
          if (String.fromCharCode(...u8.subarray(0, 4)) !== 'SKZ1') throw 0;
          const hl = dv.getUint32(4), hd = JSON.parse(new TextDecoder().decode(u8.subarray(8, 8 + hl))), base = 8 + hl;
          const w = clamp(hd.w | 0, 1, MAXSIDE), h = clamp(hd.h | 0, 1, MAXSIDE);
          const imgs = await Promise.all(hd.layers.map((l) => createImageBitmap(new Blob([u8.subarray(base + l.off, base + l.off + l.len)], { type: 'image/png' }))));
          newDoc(w, h, hd.bg || null, p.split('/').pop().replace(/\.skizze$/i, ''));
          lid = 0; layers = hd.layers.map((l, i) => { const n = mkLayer(String(l.name || '').slice(0, 40), imgs[i]); Object.assign(n, { visible: l.visible !== false, opacity: clamp(+l.opacity, 0, 1), blend: BLENDS.some((b) => b[0] === l.blend) ? l.blend : 'source-over', lock: !!l.lock }); return n; });
          if (!layers.length) layers = [mkLayer()];
          cur = clamp(hd.cur | 0, 0, layers.length - 1); path = p;
        } else {
          const data = await H.fsRead(p, 'image'); if (!data) throw 0;
          const img = await loadImg(data); let w = img.naturalWidth, h = img.naturalHeight, s = Math.min(1, MAXSIDE / Math.max(w, h)); if (w * h * s * s > MAXPX) s = Math.sqrt(MAXPX / (w * h));
          w = Math.round(w * s); h = Math.round(h * s);
          newDoc(w, h, '#FFFFFF', p.split('/').pop().replace(/\.[^.]+$/, ''));
          const l0 = mkLayer(t('Resim')); l0.ctx.imageSmoothingQuality = 'high'; l0.ctx.drawImage(img, 0, 0, w, h); layers = [l0, mkLayer()]; cur = 1;
        }
        dirty = false; title(); drawLayers(); syncBtns(); fit(); busy('');
      } catch { busy(''); UI.errBox(t('Açılamadı'), t('Dosya okunamadı ya da bozuk.')); }
    }
    async function doOpen() { if (!(await guard())) return; const ps = await UI.pickFiles({ accept: 'image/*,.skizze' }); if (ps && ps[0]) openPath(ps[0]); }
    async function importImage() {
      if (!doc || layers.length >= maxLayers()) return; const ps = await UI.pickFiles({ accept: 'image/*' }); if (!ps || !ps[0]) return;
      try {
        const data = await H.fsRead(ps[0], 'image'); if (!data) throw 0; const img = await loadImg(data);
        const s = Math.min(1, doc.w / img.naturalWidth, doc.h / img.naturalHeight), w = img.naturalWidth * s, h = img.naturalHeight * s;
        structural(() => { const n = mkLayer(ps[0].split('/').pop().replace(/\.[^.]+$/, '').slice(0, 40)); n.ctx.imageSmoothingQuality = 'high'; n.ctx.drawImage(img, (doc.w - w) / 2, (doc.h - h) / 2, w, h); layers.splice(cur + 1, 0, n); cur++; });
      } catch { UI.errBox(t('Resim eklenemedi'), t('Dosya okunamadı ya da bu biçim desteklenmiyor.')); }
    }
    const toPng = (c) => new Promise((res) => c.toBlob((b) => (b ? b.arrayBuffer().then((a) => res(new Uint8Array(a))) : res(null)), 'image/png'));
    async function doSave(as) {
      if (!doc) return false;
      let p = path;
      if (as || !p) { const r = await UI.pickSave({ name, kind: 'pictures', formats: [['skizze', t('Skizze çizimi')]] }); if (!r) return false; p = /\.skizze$/i.test(r.path) ? r.path : r.path + '.skizze'; }
      busy(t('Kaydediliyor…'));
      try {
        const blobs = await Promise.all(layers.map((l) => toPng(l.canvas))); if (blobs.some((b) => !b)) throw 0;
        let off = 0; const hd = { app: 'skizze', v: 1, w: doc.w, h: doc.h, bg: doc.bg, cur, layers: layers.map((l, i) => { const o = { name: l.name, visible: l.visible, opacity: l.opacity, blend: l.blend, lock: l.lock, off, len: blobs[i].length }; off += blobs[i].length; return o; }) };
        const hb = new TextEncoder().encode(JSON.stringify(hd)), out = new Uint8Array(8 + hb.length + off);
        out.set([83, 75, 90, 49]); new DataView(out.buffer).setUint32(4, hb.length); out.set(hb, 8);
        let at = 8 + hb.length; for (const b of blobs) { out.set(b, at); at += b.length; }
        const ok = await H.fsWrite(p, out); busy('');
        if (!ok) { UI.errBox(t('Kaydedilemedi'), t('Bu klasöre yazılamadı ya da çizim çok büyük.')); return false; }
        path = p; name = p.split('/').pop().replace(/\.skizze$/i, ''); dirty = false; title(); UI.hint(`${p.split('/').pop()} ${t('kaydedildi')}`); return true;
      } catch { busy(''); UI.errBox(t('Kaydedilemedi'), t('Çizim çok büyük olabilir.')); return false; }
    }
    async function doExport() {
      if (!doc) return;
      const formats = [['png', 'PNG'], ['jpg', 'JPEG'], ['webp', 'WebP']];
      const r = await UI.pickSave({ name, kind: 'pictures', formats }); if (!r) return;
      busy(t('Dışa aktarılıyor…')); await new Promise((res) => setTimeout(res, 30));
      try {
        const type = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' }[r.format] || 'image/png';
        let out = flatten(true);
        if (type === 'image/jpeg' && !doc.bg) { const c = canvas(doc.w, doc.h), x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(out, 0, 0); out = c; }
        const blob = await new Promise((res) => out.toBlob(res, type, 0.92));
        const ok = blob && (await H.fsWrite(r.path, new Uint8Array(await blob.arrayBuffer()))); busy('');
        if (!ok) { UI.errBox(t('Kaydedilemedi'), t('Bu klasöre yazılamadı.')); return; }
        UI.hint(`${r.path.split('/').pop()} ${t('kaydedildi')}`);
      } catch { busy(''); UI.errBox(t('Kaydedilemedi'), t('Çizim çok büyük olabilir.')); }
    }

    // ---------- Düğmeler ve klavye ----------
    host.querySelector('.sk-top').addEventListener('click', (e) => {
      const b = e.target.closest('[data-a]'); if (!b || b.disabled) return;
      ({ new: doNew, open: doOpen, save: () => doSave(false), export: doExport, undo, redo, zin: () => setZoom(view.z * 1.25), zout: () => setZoom(view.z / 1.25), z100: () => setZoom(1), fit,
        rotl: () => rotate(-15), rotr: () => rotate(15), flip: flipView, sym: () => { sym = (sym + 1) % 3; syncBtns(); invalidate(); }, panel: () => panel.classList.toggle('show') })[b.dataset.a]();
    });
    host.querySelector('.sk-tools').addEventListener('click', (e) => { const b = e.target.closest('[data-tool]'); if (b) setTool(b.dataset.tool); });
    root.addEventListener('keydown', (e) => {
      if (e.target.closest('input,select,textarea')) return;
      const k = e.key.toLowerCase(), c = e.ctrlKey || e.metaKey;
      if (c && k === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
      if (c && k === 'y') { e.preventDefault(); redo(); return; }
      if (c && k === 's') { e.preventDefault(); doSave(e.shiftKey); return; }
      if (c && k === 'e') { e.preventDefault(); doExport(); return; }
      if (c && k === 'o') { e.preventDefault(); doOpen(); return; }
      if (c && k === 'n') { e.preventDefault(); if (e.shiftKey) layerOp('add'); else doNew(); return; }
      if (c && k === '0') { e.preventDefault(); fit(); return; }
      if (c && k === '1') { e.preventDefault(); setZoom(1); return; }
      if (c && (k === '+' || k === '=')) { e.preventDefault(); setZoom(view.z * 1.25); return; }
      if (c && k === '-') { e.preventDefault(); setZoom(view.z / 1.25); return; }
      if (c || e.altKey && k !== 'alt') return;
      if (k === ' ') { e.preventDefault(); if (!spaceDown) { spaceDown = true; cursorCls(); invalidate(); } return; }
      if (k === 'alt') { e.preventDefault(); if (!tmpTool && isPaint(tool)) { tmpTool = 'pick'; cursorCls(); invalidate(); } return; }
      const map = { p: 'pen', n: 'ink', k: 'pencil', b: 'brush', m: 'marker', a: 'air', e: 'eraser', g: 'fill', i: 'pick', h: 'hand' };
      if (map[k]) { setTool(map[k]); return; }
      if ((k === '[' || k === ']') && isPaint(tool)) { const b = bset[tool]; b.size = clamp(Math.round(b.size * (k === ']' ? 1.2 : 1 / 1.2) + (k === ']' ? 1 : -1) * (b.size < 6 ? 1 : 0)), 1, 500); drawOpts(); savePrefs(); invalidate(); return; }
      if (k === 'r') { rotate(e.shiftKey ? -15 : 15); return; }
      if (k === 'delete' || k === 'backspace') { layerOp('clear'); return; }
    });
    root.addEventListener('keyup', (e) => { if (e.key === ' ') { spaceDown = false; cursorCls(); invalidate(); } if (e.key === 'Alt' && tmpTool) { tmpTool = null; cursorCls(); invalidate(); } });
    root.addEventListener('blur', () => { spaceDown = false; if (tmpTool) { tmpTool = null; cursorCls(); } });

    const ro = new ResizeObserver(() => layout()); ro.observe(stage);
    const mq = matchMedia('(prefers-color-scheme: dark)'), onTheme = () => invalidate(); mq.addEventListener('change', onTheme);
    const mo = new MutationObserver(() => invalidate()); mo.observe(document.body, { attributes: true, attributeFilter: ['data-theme', 'class'] });
    const gone = setInterval(() => { if (!host.isConnected) { ro.disconnect(); mo.disconnect(); mq.removeEventListener('change', onTheme); clearInterval(gone); } }, 2000);
    UI.beforeClose(async () => {
      if (!dirty) return true;
      const c = await UI.choice(t('Çizim kaydedilmedi'), t('Kapatmadan önce çizimini kaydetmek ister misin?'), [['cancel', t('Vazgeç'), 'ghost'], ['discard', t('Kaydetme'), 'ghost'], ['save', t('Kaydet'), '']]);
      if (c === 'save') return doSave(false); return c === 'discard';
    });
    UI.api({ open: async (p) => { if (await guard()) openPath(p); } });
    layout(); setTool(tool); drawRecent(); syncColor();
    requestAnimationFrame(() => { layout(); if (file) openPath(file); else newDoc(Math.round(Math.min(screen.width * dpr, 2560)), Math.round(Math.min(screen.height * dpr, 1600)), '#FFFFFF'); root.focus(); });
  };
})();
