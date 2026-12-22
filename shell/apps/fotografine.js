/* Fotografine: fotoğraf düzenleyici. Orijinal fotoğraf bozulmaz; ayarlar, filtre, çizim ve nesneler
   ayrı tutulur, dışa aktarırken tam çözünürlükte birleştirilir. */
(function () {
  'use strict';
  const CSS = `
body.tablet .fg-ib{height:44px;min-width:44px}body.tablet .fg-tools .fg-ib{width:48px;height:48px}body.tablet .fg-tabs button{padding:11px 4px;font-size:13.5px}body.tablet .fg-ly button{width:38px;height:38px}body.tablet .fg-sw button{width:30px;height:30px}
.fg{display:grid;grid-template-rows:auto auto 1fr;height:100%;background:var(--w-bg);color:var(--w-fg);font-size:13.5px;outline:none}
.fg-top{display:flex;align-items:center;gap:6px;padding:8px 12px;background:var(--w-bar);border-bottom:1px solid var(--w-line);flex-wrap:wrap}
.fg-top .sp{flex:1}.fg-top .sep{width:1px;height:22px;background:var(--w-line);margin:0 4px}
.fg-ib{height:34px;min-width:34px;padding:0 8px;border-radius:8px;display:inline-flex;align-items:center;justify-content:center;gap:6px;color:var(--w-fg)}
.fg-ib:hover:not(:disabled){background:var(--w-field)}.fg-ib:disabled{opacity:.35;cursor:default}.fg-ib svg{width:18px;height:18px;flex:none}
.fg-ib.on{background:var(--btn);color:var(--btn-fg)}
.fg-zoom{min-width:54px;text-align:center;font-variant-numeric:tabular-nums}
.fg-opts{display:flex;align-items:center;gap:14px;padding:7px 14px;border-bottom:1px solid var(--w-line);background:var(--w-bg);min-height:46px;flex-wrap:wrap}
.fg-opts label{display:flex;align-items:center;gap:8px;white-space:nowrap}.fg-opts input[type=range]{width:120px}
.fg-opts .fg-hint{opacity:.65}
.fg-sw{display:flex;gap:4px;align-items:center}.fg-sw button{width:20px;height:20px;border-radius:50%;border:2px solid var(--w-card);box-shadow:0 0 0 1px var(--w-line)}
.fg-sw button.on{box-shadow:0 0 0 1.5px var(--btn)}
.fg-sw input[type=color]{width:26px;height:26px;border:0;padding:0;background:none;cursor:pointer}
.fg-body{display:grid;grid-template-columns:52px 1fr 300px;min-height:0}
.fg-tools{display:flex;flex-direction:column;gap:4px;padding:8px 6px;border-right:1px solid var(--w-line);background:var(--w-side)}
.fg-tools .fg-ib{width:40px;height:40px}
.fg-stage{position:relative;overflow:hidden;background:color-mix(in srgb,var(--w-bg) 82%,#000);min-width:0}
.fg-stage canvas{position:absolute;inset:0;width:100%;height:100%;touch-action:none}
.fg-empty{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;text-align:center;padding:30px}
.fg-empty .big{width:64px;height:64px;display:grid;place-items:center;opacity:.45}
.fg-empty .big svg{width:56px;height:56px}.fg-empty b{font-size:19px;font-weight:500}.fg-empty p{margin:0;opacity:.75;max-width:380px;line-height:1.5}.fg-empty .row{display:flex;gap:10px}
.fg-busy{position:absolute;left:50%;top:14px;transform:translateX(-50%);background:var(--w-card);padding:7px 14px;border-radius:var(--r);box-shadow:var(--shadow);font-size:12.5px}
.fg-panel{border-left:1px solid var(--w-line);background:var(--w-card);display:flex;flex-direction:column;min-height:0}
.fg-hist{height:86px;margin:12px 14px 6px;border-radius:8px;background:var(--w-field);display:block;width:calc(100% - 28px)}
.fg-tabs{display:flex;gap:2px;padding:6px 10px;border-bottom:1px solid var(--w-line)}
.fg-tabs button{flex:1;padding:7px 4px;border-radius:7px;font-size:12.5px;opacity:.75}.fg-tabs button.on{background:var(--w-field);opacity:1;font-weight:500}
.fg-pb{flex:1;overflow:auto;padding:6px 14px 16px}
.fg-g{margin-top:10px}.fg-g h4{margin:10px 0 6px;font-size:13px;font-weight:500;opacity:.7}
.fg-sl{display:grid;grid-template-columns:1fr 42px;gap:2px 8px;align-items:center;margin:6px 0}
.fg-sl span{font-size:12.5px}.fg-sl output{text-align:right;font-size:12px;opacity:.75;font-variant-numeric:tabular-nums}
.fg-sl input{grid-column:1/3;width:100%}
.fg-sl.mod span{color:var(--ink);font-weight:500}
.fg-fl{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:8px}
.fg-fl button{display:flex;flex-direction:column;gap:4px;align-items:center;font-size:11.5px;padding:4px;border-radius:9px}
.fg-fl button canvas{width:100%;aspect-ratio:1;border-radius:7px;object-fit:cover;display:block;background:var(--w-field)}
.fg-fl button.on{background:color-mix(in srgb,var(--btn) 18%,transparent);font-weight:500}
.fg-row{display:flex;gap:6px;flex-wrap:wrap;margin:6px 0}.fg-row .sbtn{padding:6px 12px;font-size:12.5px}
.fg-ly{display:flex;flex-direction:column;gap:4px;margin-top:8px}
.fg-ly>div{display:grid;grid-template-columns:28px 1fr auto auto;gap:6px;align-items:center;padding:6px 8px;border-radius:8px;background:var(--w-bg);cursor:pointer}
.fg-ly>div.on{box-shadow:0 0 0 1.5px var(--btn) inset}.fg-ly>div.off{opacity:.5}
.fg-ly .lic{width:28px;height:28px;border-radius:6px;background:var(--w-field);display:grid;place-items:center;overflow:hidden;font-size:12px}.fg-ly .lic svg{width:16px;height:16px}
.fg-ly .ln{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.fg-ly button{width:26px;height:26px;border-radius:6px;display:grid;place-items:center;opacity:.7}.fg-ly button:hover{opacity:1;background:var(--w-field)}.fg-ly button svg{width:15px;height:15px}
.fg-f{display:flex;flex-direction:column;gap:8px;margin-top:8px}.fg-f label{display:grid;grid-template-columns:90px 1fr;align-items:center;gap:8px}
.fg-f textarea{min-height:60px;resize:vertical;font:inherit}
.fg-dlg{position:absolute;inset:0;background:rgba(10,6,20,.4);display:grid;place-items:center;z-index:6}
.fg-dlg form{width:min(400px,92%);background:var(--w-card);border-radius:var(--r);padding:22px;display:flex;flex-direction:column;gap:12px;box-shadow:var(--shadow)}
.fg-dlg h3{margin:0 0 2px;font-size:18px;font-weight:500}.fg-dlg label{display:flex;justify-content:space-between;align-items:center;gap:12px}
.fg-dlg .tin{width:170px}.fg-dlg .row{display:flex;justify-content:flex-end;gap:8px;margin-top:6px}.fg-dlg small{opacity:.7}
`;
  const SV = (d, f) => `<svg viewBox="0 0 24 24" ${f ? 'fill="currentColor"' : 'fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"'}>${d}</svg>`;
  const IC = {
    open: SV('<path d="M4 7a2 2 0 0 1 2-2h4l2 2h6a2 2 0 0 1 2 2v1"/><path d="M4 7v10a2 2 0 0 0 2 2h11l3-8H8l-3 8"/>'),
    new: SV('<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M12 8v8M8 12h8"/>'),
    undo: SV('<path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>'), redo: SV('<path d="m15 14 5-5-5-5"/><path d="M20 9H10a6 6 0 0 0 0 12h3"/>'),
    minus: SV('<path d="M5 12h14"/>'), plus: SV('<path d="M12 5v14M5 12h14"/>'), fit: SV('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>'),
    compare: SV('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M12 3v18"/>'),
    save: SV('<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>'),
    move: SV('<path d="M5 3l14 7-6 2-2 6z"/>'),
    crop: SV('<path d="M6 2v14a2 2 0 0 0 2 2h14M2 6h14a2 2 0 0 1 2 2v14"/>'),
    brush: SV('<path d="M18.4 3.6a2 2 0 0 1 2.8 2.8L12 15.6 8.4 12z"/><path d="M8 13c-2.5 0-4 1.6-4 4 0 1.6-.8 2.7-2 3 4 1 9 0 9-4.5"/>'),
    eraser: SV('<path d="M20 20H9l-5-5a2 2 0 0 1 0-2.8l8.2-8.2a2 2 0 0 1 2.8 0l5 5a2 2 0 0 1 0 2.8L13 20"/><path d="m8 10 6 6"/>'),
    text: SV('<path d="M5 6V4h14v2M12 4v16M9 20h6"/>'),
    shape: SV('<rect x="3" y="3" width="10" height="10" rx="1.5"/><circle cx="15.5" cy="15.5" r="5.5"/>'),
    pick: SV('<path d="m14 7 3 3M5 19l1-4 9.6-9.6a2.1 2.1 0 0 1 3 3L9 18z"/>'),
    hand: SV('<path d="M8 13V5.5a1.5 1.5 0 0 1 3 0V12M11 11V4a1.5 1.5 0 0 1 3 0v7M14 11V5.5a1.5 1.5 0 0 1 3 0V13M17 9.5a1.5 1.5 0 0 1 3 0V15a6 6 0 0 1-6 6h-2a6 6 0 0 1-5-2.7L4 14.3a1.6 1.6 0 0 1 2.6-1.8L8 14"/>'),
    eye: SV('<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'),
    trash: SV('<path d="M4 7h16M10 11v6M14 11v6M5 7l1 13h12l1-13M9 7V4h6v3"/>'),
    up: SV('<path d="m6 15 6-6 6 6"/>'), photo: SV('<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-9 8"/>'),
    rotl: SV('<path d="M3 4v6h6"/><path d="M3.5 13a8.5 8.5 0 1 0 2.5-6.5L3 10"/>'), rotr: SV('<path d="M21 4v6h-6"/><path d="M20.5 13A8.5 8.5 0 1 1 18 6.5l3 3.5"/>'),
    fliph: SV('<path d="M12 3v18M8 7 4 12l4 5zM16 7l4 5-4 5z"/>'), flipv: SV('<path d="M3 12h18M7 8l5-4 5 4zM7 16l5 4 5-4z"/>'),
    rect: SV('<rect x="4" y="6" width="16" height="12" rx="1"/>'), ellipse: SV('<ellipse cx="12" cy="12" rx="8.5" ry="6.5"/>'), line: SV('<path d="M5 19 19 5"/>'), arrow: SV('<path d="M5 19 19 5M10 5h9v9"/>'),
  };
  const ADJ = [
    ['Işık', [['exposure', 'Pozlama', -100, 100], ['brightness', 'Parlaklık', -100, 100], ['contrast', 'Kontrast', -100, 100], ['highlights', 'Vurgular', -100, 100], ['shadows', 'Gölgeler', -100, 100]]],
    ['Renk', [['temp', 'Sıcaklık', -100, 100], ['tint', 'Renk tonu', -100, 100], ['saturation', 'Doygunluk', -100, 100], ['vibrance', 'Canlılık', -100, 100], ['hue', 'Renk kaydırma', -180, 180]]],
    ['Detay', [['sharpen', 'Keskinlik', 0, 100], ['blur', 'Bulanıklık', 0, 100], ['grain', 'Gren', 0, 100]]],
    ['Efekt', [['vignette', 'Vinyet', 0, 100], ['fade', 'Soluklaştır', 0, 100]]],
  ];
  const ADJ_KEYS = ADJ.flatMap((g) => g[1].map((a) => a[0]));
  const FILTERS = [
    ['none', 'Orijinal', {}], ['vivid', 'Canlı', { saturation: 35, vibrance: 30, contrast: 15 }], ['warm', 'Sıcak', { temp: 38, saturation: 10, exposure: 6 }],
    ['cool', 'Soğuk', { temp: -38, tint: -6, contrast: 6 }], ['bw', 'Siyah beyaz', { mono: 1, contrast: 22 }], ['sepia', 'Sepya', { sepia: 1, contrast: 6, fade: 12 }],
    ['vintage', 'Vintage', { temp: 25, fade: 38, saturation: -22, vignette: 45, contrast: -10 }], ['film', 'Film', { contrast: 22, fade: 22, saturation: -12, grain: 28, temp: 8 }],
    ['drama', 'Drama', { contrast: 48, highlights: -32, shadows: 22, saturation: -18, vignette: 50 }], ['pastel', 'Pastel', { fade: 32, saturation: -28, brightness: 16, contrast: -22 }],
    ['night', 'Gece', { temp: -48, exposure: -22, contrast: 22, tint: 12 }], ['muted', 'Solgun', { saturation: -58, contrast: -10, fade: 16 }],
  ];
  const SWATCH = ['#FFFFFF', '#1E1A2E', '#E5484D', '#F5A524', '#FFD60A', '#2BB673', '#2F9BF0', '#5A4ED9', '#C2418C', '#8B5E3C'];
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  let styled = false;

  // ---------- Görüntü işleme ----------
  function hueMatrix(deg) {
    const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
    return [0.213 + c * 0.787 - s * 0.213, 0.715 - c * 0.715 - s * 0.715, 0.072 - c * 0.072 + s * 0.928,
      0.213 - c * 0.213 + s * 0.143, 0.715 + c * 0.285 + s * 0.140, 0.072 - c * 0.072 - s * 0.283,
      0.213 - c * 0.213 - s * 0.787, 0.715 - c * 0.715 + s * 0.715, 0.072 + c * 0.928 + s * 0.072];
  }
  const isNeutral = (P) => ADJ_KEYS.every((k) => !P[k]) && !P.mono && !P.sepia;
  // src (canvas) + parametreler -> yeni canvas
  function processCanvas(src, P) {
    const w = src.width, h = src.height;
    const out = document.createElement('canvas'); out.width = w; out.height = h;
    const ctx = out.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(src, 0, 0);
    if (isNeutral(P)) return out;
    if (P.blur > 0) { const r = (P.blur / 100) * Math.max(w, h) * 0.012; ctx.filter = `blur(${r.toFixed(2)}px)`; ctx.drawImage(src, 0, 0); ctx.filter = 'none'; }
    let blurred = null;
    if (P.sharpen > 0) { const b = document.createElement('canvas'); b.width = w; b.height = h; const bc = b.getContext('2d', { willReadFrequently: true }); bc.filter = `blur(${Math.max(0.6, Math.max(w, h) / 1600).toFixed(2)}px)`; bc.drawImage(out, 0, 0); blurred = bc.getImageData(0, 0, w, h).data; }
    const id = ctx.getImageData(0, 0, w, h), d = id.data;
    const lut = new Float32Array(256);
    const ex = Math.pow(2, (P.exposure || 0) / 55), br = ((P.brightness || 0) / 100) * 0.22, c0 = (P.contrast || 0) / 100, ct = c0 > 0 ? 1 + c0 * 1.1 : 1 + c0 * 0.75, fd = (P.fade || 0) / 100;
    for (let i = 0; i < 256; i++) { let v = (i / 255) * ex; v += br * (1 - Math.abs(v - 0.5)); v = (v - 0.5) * ct + 0.5; v = v * (1 - fd * 0.28) + fd * 0.13; lut[i] = v; }
    const hl = ((P.highlights || 0) / 100) * 0.3, sh = ((P.shadows || 0) / 100) * 0.3;
    const tp = ((P.temp || 0) / 100) * 0.11, tn = ((P.tint || 0) / 100) * 0.07;
    const sat = 1 + (P.saturation || 0) / 100, vib = (P.vibrance || 0) / 100;
    const hm = P.hue ? hueMatrix(P.hue) : null, mono = P.mono || 0, sep = P.sepia || 0;
    const vig = (P.vignette || 0) / 100, gr = ((P.grain || 0) / 100) * 0.16, sa = ((P.sharpen || 0) / 100) * 1.6;
    const cx = w / 2, cy = h / 2, md = cx * cx + cy * cy;
    for (let y = 0, i = 0; y < h; y++) {
      const dy2 = (y - cy) * (y - cy);
      for (let x = 0; x < w; x++, i += 4) {
        let r0 = d[i], g0 = d[i + 1], b0 = d[i + 2];
        if (blurred) { r0 = clamp(r0 + sa * (r0 - blurred[i]), 0, 255) | 0; g0 = clamp(g0 + sa * (g0 - blurred[i + 1]), 0, 255) | 0; b0 = clamp(b0 + sa * (b0 - blurred[i + 2]), 0, 255) | 0; }
        let r = lut[r0], g = lut[g0], b = lut[b0];
        if (hl || sh) { const L = 0.299 * r + 0.587 * g + 0.114 * b; const k = hl * smooth(0.45, 1, L) + sh * (1 - smooth(0, 0.55, L)); r += k; g += k; b += k; }
        if (tp || tn) { r += tp + tn * 0.5; g -= tn; b += -tp + tn * 0.5; }
        if (sat !== 1 || vib) { const L = 0.299 * r + 0.587 * g + 0.114 * b; const s0 = Math.max(r, g, b) - Math.min(r, g, b); const f = sat + vib * (1 - clamp(s0, 0, 1)); r = L + (r - L) * f; g = L + (g - L) * f; b = L + (b - L) * f; }
        if (hm) { const R = r, G = g, B = b; r = hm[0] * R + hm[1] * G + hm[2] * B; g = hm[3] * R + hm[4] * G + hm[5] * B; b = hm[6] * R + hm[7] * G + hm[8] * B; }
        if (mono) { const L = 0.299 * r + 0.587 * g + 0.114 * b; r += (L - r) * mono; g += (L - g) * mono; b += (L - b) * mono; }
        if (sep) { const R = r, G = g, B = b; r += (0.393 * R + 0.769 * G + 0.189 * B - R) * sep; g += (0.349 * R + 0.686 * G + 0.168 * B - G) * sep; b += (0.272 * R + 0.534 * G + 0.131 * B - B) * sep; }
        if (vig) { const t = ((x - cx) * (x - cx) + dy2) / md; const f = 1 - vig * smooth(0.18, 1, t) * 0.85; r *= f; g *= f; b *= f; }
        if (gr) { let hsh = (x * 374761393 + y * 668265263) | 0; hsh = Math.imul(hsh ^ (hsh >>> 13), 1274126177); const n = (((hsh ^ (hsh >>> 16)) & 1023) / 1023 - 0.5) * gr; r += n; g += n; b += n; }
        d[i] = r * 255; d[i + 1] = g * 255; d[i + 2] = b * 255;
      }
    }
    ctx.putImageData(id, 0, 0);
    return out;
  }
  function scaled(src, s) {
    if (s >= 0.999) return src;
    let cur = src, cw = src.width, ch = src.height; const tw = Math.max(1, Math.round(src.width * s)), th = Math.max(1, Math.round(src.height * s));
    // Kademeli küçültme: daha keskin
    while (cw / 2 > tw) { const c = document.createElement('canvas'); cw = Math.round(cw / 2); ch = Math.round(ch / 2); c.width = cw; c.height = ch; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(cur, 0, 0, cw, ch); cur = c; }
    const c = document.createElement('canvas'); c.width = tw; c.height = th; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(cur, 0, 0, tw, th); return c;
  }
  const coverScale = (w, h, a) => { const c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a)); return Math.max((w * c + h * s) / w, (w * s + h * c) / h); };
  function rotated(src, deg) {
    if (!deg) return src;
    const w = src.width, h = src.height, a = (deg * Math.PI) / 180, k = coverScale(w, h, a);
    const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high';
    x.translate(w / 2, h / 2); x.rotate(a); x.scale(k, k); x.drawImage(src, -w / 2, -h / 2); return c;
  }
  const copyCanvas = (src) => { const c = document.createElement('canvas'); c.width = src.width; c.height = src.height; c.getContext('2d').drawImage(src, 0, 0); return c; };

  // ---------- Çizim ve nesneler (görüntü koordinatlarında) ----------
  function drawStroke(ctx, s, k) {
    ctx.save(); ctx.globalCompositeOperation = s.mode === 'erase' ? 'destination-out' : 'source-over'; ctx.globalAlpha = s.opacity;
    ctx.strokeStyle = s.color; ctx.fillStyle = s.color; ctx.lineWidth = s.size * k; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const p = s.pts;
    if (p.length <= 2) { ctx.beginPath(); ctx.arc(p[0] * k, p[1] * k, (s.size * k) / 2, 0, Math.PI * 2); ctx.fill(); ctx.restore(); return; }
    ctx.beginPath(); ctx.moveTo(p[0] * k, p[1] * k);
    for (let i = 2; i < p.length - 2; i += 2) { const mx = (p[i] + p[i + 2]) / 2, my = (p[i + 1] + p[i + 3]) / 2; ctx.quadraticCurveTo(p[i] * k, p[i + 1] * k, mx * k, my * k); }
    ctx.lineTo(p[p.length - 2] * k, p[p.length - 1] * k); ctx.stroke(); ctx.restore();
  }
  const FONTS = { sans: 'Ubuntu, "DejaVu Sans", sans-serif', serif: '"DejaVu Serif", Georgia, serif', mono: '"DejaVu Sans Mono", monospace', hand: '"Comic Neue", "Comic Sans MS", cursive' };
  const fontOf = (o) => `${o.italic ? 'italic ' : ''}${o.bold ? '700' : '400'} ${o.size}px ${FONTS[o.font] || FONTS.sans}`;
  let mctx = null;
  function textBox(o) {
    if (!mctx) mctx = document.createElement('canvas').getContext('2d');
    mctx.font = fontOf(o); const lines = String(o.text || ' ').split('\n');
    const w = Math.max(...lines.map((l) => mctx.measureText(l || ' ').width)), lh = o.size * 1.2;
    return { x: o.x, y: o.y, w, h: lh * lines.length, lines, lh };
  }
  function bbox(o) {
    if (o.type === 'text') { const b = textBox(o); return { x: b.x, y: b.y, w: b.w, h: b.h }; }
    const x = Math.min(o.x1, o.x2), y = Math.min(o.y1, o.y2), pad = o.width / 2;
    return { x: x - pad, y: y - pad, w: Math.abs(o.x2 - o.x1) + o.width, h: Math.abs(o.y2 - o.y1) + o.width };
  }
  function drawObject(ctx, o) {
    if (o.hid) return;
    ctx.save();
    if (o.type === 'text') {
      const b = textBox(o); ctx.font = fontOf(o); ctx.textBaseline = 'top'; ctx.fillStyle = o.color;
      if (o.shadow) { ctx.shadowColor = 'rgba(0,0,0,.55)'; ctx.shadowBlur = o.size * 0.12; ctx.shadowOffsetY = o.size * 0.04; }
      if (o.outline) { ctx.lineWidth = Math.max(1, o.size * 0.08); ctx.strokeStyle = o.outlineColor || '#000'; ctx.lineJoin = 'round'; b.lines.forEach((l, i) => ctx.strokeText(l, o.x, o.y + i * b.lh + o.size * 0.1)); }
      b.lines.forEach((l, i) => ctx.fillText(l, o.x, o.y + i * b.lh + o.size * 0.1));
    } else {
      ctx.strokeStyle = o.color; ctx.lineWidth = o.width; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      const x = Math.min(o.x1, o.x2), y = Math.min(o.y1, o.y2), w = Math.abs(o.x2 - o.x1), h = Math.abs(o.y2 - o.y1);
      ctx.beginPath();
      if (o.type === 'rect') ctx.rect(x, y, w, h);
      else if (o.type === 'ellipse') ctx.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
      else { ctx.moveTo(o.x1, o.y1); ctx.lineTo(o.x2, o.y2); }
      if (o.fill && (o.type === 'rect' || o.type === 'ellipse')) { ctx.fillStyle = o.fillColor || o.color; ctx.fill(); }
      if (o.width > 0) ctx.stroke();
      if (o.type === 'arrow') {
        const a = Math.atan2(o.y2 - o.y1, o.x2 - o.x1), L = Math.max(o.width * 4, 12);
        ctx.beginPath(); ctx.moveTo(o.x2, o.y2); ctx.lineTo(o.x2 - L * Math.cos(a - 0.45), o.y2 - L * Math.sin(a - 0.45)); ctx.moveTo(o.x2, o.y2); ctx.lineTo(o.x2 - L * Math.cos(a + 0.45), o.y2 - L * Math.sin(a + 0.45)); ctx.stroke();
      }
    }
    ctx.restore();
  }

  window.HamaApps = window.HamaApps || {};
  window.HamaApps.fotografine = function (host, UI, file) {
    if (!styled) { const s = document.createElement('style'); s.textContent = CSS; document.head.appendChild(s); styled = true; }
    const { H, t, esc } = UI;
    host.innerHTML = `<div class="fg" tabindex="0">
      <div class="fg-top">
        <button class="fg-ib" data-a="open" title="${t('Aç')} (Ctrl+O)">${IC.open}<span>${t('Aç')}</span></button>
        <button class="fg-ib" data-a="new" title="${t('Yeni tuval')}">${IC.new}</button>
        <span class="sep"></span>
        <button class="fg-ib" data-a="undo" title="${t('Geri al')} (Ctrl+Z)" aria-label="${t('Geri al')}">${IC.undo}</button>
        <button class="fg-ib" data-a="redo" title="${t('Yinele')} (Ctrl+Y)" aria-label="${t('Yinele')}">${IC.redo}</button>
        <span class="sep"></span>
        <button class="fg-ib" data-a="zout" title="${t('Uzaklaştır')}" aria-label="${t('Uzaklaştır')}">${IC.minus}</button><span class="fg-zoom notr">%100</span>
        <button class="fg-ib" data-a="zin" title="${t('Yakınlaştır')}" aria-label="${t('Yakınlaştır')}">${IC.plus}</button>
        <button class="fg-ib" data-a="fit" title="${t('Ekrana sığdır')} (Ctrl+0)" aria-label="${t('Ekrana sığdır')}">${IC.fit}</button>
        <span class="sep"></span>
        <button class="fg-ib" data-a="compare" title="${t('Basılı tut: orijinali göster')}">${IC.compare}<span>${t('Önce / sonra')}</span></button>
        <span class="sp"></span>
        <button class="sbtn" data-a="export" style="display:flex;align-items:center;gap:7px">${IC.save.replace('<svg', '<svg width="16" height="16"')}${t('Dışa aktar')}</button>
      </div>
      <div class="fg-opts"></div>
      <div class="fg-body">
        <div class="fg-tools" role="toolbar" aria-label="${t('Araçlar')}">
          ${[['move', 'Seç ve taşı (V)'], ['hand', 'Kaydır (H)'], ['crop', 'Kırp (C)'], ['brush', 'Fırça (B)'], ['eraser', 'Silgi (E)'], ['text', 'Metin (T)'], ['shape', 'Şekil (U)'], ['pick', 'Renk seçici (I)']].map(([k, n]) => `<button class="fg-ib" data-tool="${k}" title="${t(n)}" aria-label="${t(n)}">${IC[k]}</button>`).join('')}
        </div>
        <div class="fg-stage"><canvas></canvas><div class="fg-empty"><span class="big">${IC.photo}</span><b>${t('Bir fotoğraf aç')}</b><p>${t('Işık ve renk ayarları, filtreler, kırpma, çizim ve metin. Orijinal dosyan değişmez.')}</p><div class="row"><button class="sbtn" data-a="open">${t('Fotoğraf aç')}</button><button class="sbtn ghost" data-a="new">${t('Boş tuval')}</button></div></div><div class="fg-busy" hidden></div></div>
        <aside class="fg-panel"><canvas class="fg-hist" width="540" height="160" aria-label="${t('Histogram')}"></canvas>
          <div class="fg-tabs">${[['adj', 'Ayarla'], ['flt', 'Filtre'], ['geo', 'Dönüştür'], ['lay', 'Katmanlar']].map(([k, n]) => `<button data-tab="${k}">${t(n)}</button>`).join('')}</div>
          <div class="fg-pb"></div></aside>
      </div></div>`;
    host.style.position = 'relative';
    // Kaydırıcıların dolu kısmı (sistem teması --v değişkenini kullanır)
    const fillR = (r) => { const mn = +r.min || 0, mx = r.max === '' ? 100 : +r.max; r.style.setProperty('--v', ((+r.value - mn) / ((mx - mn) || 1)) * 100 + '%'); };
    const fillAll = () => host.querySelectorAll('input[type=range]').forEach(fillR);
    host.addEventListener('input', (e) => { if (e.target.type === 'range') fillR(e.target); }, true);
    new MutationObserver(fillAll).observe(host, { childList: true, subtree: true });
    const root = host.querySelector('.fg'), stage = host.querySelector('.fg-stage'), cv = stage.querySelector('canvas'), vctx = cv.getContext('2d');
    const empty = host.querySelector('.fg-empty'), busyEl = host.querySelector('.fg-busy'), optsEl = host.querySelector('.fg-opts'), pb = host.querySelector('.fg-pb'), hist = host.querySelector('.fg-hist');

    // ---------- Durum ----------
    let S = null; // {base, adj, filter, strength, angle, strokes, objects}
    let name = '', path = '', dirty = false, past = [], future = [];
    let tool = 'move', tab = 'adj', zoom = 1, ox = 0, oy = 0, fitMode = true, showOrig = false;
    let brush = { size: 24, opacity: 1, color: '#E5484D' }, eraserSize = 40;
    let textOpt = { color: '#FFFFFF', size: 0, font: 'sans', bold: true, italic: false, shadow: true, outline: false };
    let shapeOpt = { type: 'rect', color: '#FFD60A', width: 6, fill: false, fillColor: '#FFD60A' };
    let selObj = -1, crop = null, cropAspect = 0, drag = null, curStroke = null;
    let prevScale = 1, prevBase = null, procCache = null, procKey = '', strokeCache = null, strokeKey = -1, strokeVer = 0;
    const fresh = () => ({ adj: Object.fromEntries(ADJ_KEYS.map((k) => [k, 0])), filter: 'none', strength: 100, angle: 0, strokes: [], objects: [] });

    const busy = (m) => { busyEl.hidden = !m; busyEl.textContent = m || ''; };
    const params = () => {
      const P = { ...S.adj }; const f = FILTERS.find((x) => x[0] === S.filter); const k = S.strength / 100;
      if (f) for (const [key, v] of Object.entries(f[2])) P[key] = (P[key] || 0) + v * k;
      for (const key of ADJ_KEYS) { const def = ADJ.flatMap((g) => g[1]).find((a) => a[0] === key); P[key] = clamp(P[key] || 0, def[2] === 0 ? 0 : -200, 200); }
      return P;
    };
    // ---------- Geçmiş ----------
    const snap = () => ({ base: S.base, adj: { ...S.adj }, filter: S.filter, strength: S.strength, angle: S.angle, strokes: S.strokes.slice(), objects: JSON.parse(JSON.stringify(S.objects)) });
    const commit = () => { past.push(lastSnap); if (past.length > 80) past.shift(); future = []; lastSnap = snap(); dirty = true; syncBtns(); };
    let lastSnap = null;
    const restore = (x) => { const baseChanged = S.base !== x.base; Object.assign(S, { base: x.base, adj: { ...x.adj }, filter: x.filter, strength: x.strength, angle: x.angle, strokes: x.strokes.slice(), objects: JSON.parse(JSON.stringify(x.objects)) }); lastSnap = snap(); selObj = -1; if (baseChanged) { newBase(); fit(); } strokeVer++; invalidate(); drawPanel(); syncBtns(); dirty = true; };
    const undo = () => { if (!past.length) return; future.push(lastSnap); restore(past.pop()); };
    const redo = () => { if (!future.length) return; past.push(lastSnap); restore(future.pop()); };

    // ---------- Yükleme ----------
    function setImage(canvas, n, p) {
      S = { base: canvas, ...fresh() }; name = n || t('Adsız'); path = p || ''; past = []; future = []; dirty = false; selObj = -1; crop = null;
      textOpt.size = Math.round(Math.max(24, Math.min(canvas.width, canvas.height) * 0.07));
      shapeOpt.width = Math.max(2, Math.round(Math.min(canvas.width, canvas.height) * 0.006));
      brush.size = Math.max(4, Math.round(Math.min(canvas.width, canvas.height) * 0.012)); eraserSize = brush.size * 2;
      lastSnap = snap(); newBase(); empty.hidden = true; fitMode = true; layout(); UI.setTitle(name); drawPanel(); drawOpts(); syncBtns(); root.focus();
    }
    function newBase() {
      prevScale = Math.min(1, 2000 / Math.max(S.base.width, S.base.height)); prevBase = scaled(S.base, prevScale); procKey = ''; strokeVer++;
      filterThumbs = null;
    }
    async function openPath(p) {
      busy(t('Açılıyor…'));
      const data = await H.fsRead(p, 'image').catch(() => null);
      if (!data) { busy(''); UI.errBox(t('Fotoğraf açılamadı'), t('Dosya okunamadı ya da çok büyük (en fazla 25 MB).')); return; }
      const img = new Image();
      img.onload = () => { const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight; c.getContext('2d').drawImage(img, 0, 0); busy(''); setImage(c, p.split('/').pop(), p); };
      img.onerror = () => { busy(''); UI.errBox(t('Fotoğraf açılamadı'), t('Bu dosya biçimi desteklenmiyor.')); };
      img.src = data;
    }
    const guard = async () => !dirty || (await UI.confirm(t('Kaydedilmemiş değişiklikler'), t('Değişikliklerin kaybolacak. Devam edilsin mi?'), t('Devam et')));
    async function doOpen() { if (!(await guard())) return; const ps = await UI.pickFiles({ accept: 'image/*' }); if (ps && ps[0]) openPath(ps[0]); }
    function dialog(html, onOk) {
      const ov = document.createElement('div'); ov.className = 'fg-dlg'; ov.innerHTML = `<form>${html}<div class="row"><button type="button" class="sbtn ghost" data-x>${t('Vazgeç')}</button><button class="sbtn">${t('Tamam')}</button></div></form>`;
      host.appendChild(ov); const close = () => { ov.remove(); root.focus(); };
      ov.querySelector('[data-x]').onclick = close; ov.addEventListener('mousedown', (e) => { if (e.target === ov) close(); });
      ov.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } });
      ov.querySelector('form').onsubmit = (e) => { e.preventDefault(); if (onOk(e.target) !== false) close(); };
      const f = ov.querySelector('input,select'); if (f) setTimeout(() => f.focus(), 30); return ov;
    }
    async function doNew() {
      if (!(await guard())) return;
      dialog(`<h3>${t('Yeni tuval')}</h3><label>${t('Genişlik')}<input class="tin" name="w" type="number" min="16" max="8000" value="1920"></label><label>${t('Yükseklik')}<input class="tin" name="h" type="number" min="16" max="8000" value="1080"></label>
        <label>${t('Arka plan')}<select class="tin" name="bg"><option value="#FFFFFF">${t('Beyaz')}</option><option value="#1E1A2E">${t('Koyu')}</option><option value="">${t('Saydam')}</option></select></label>`, (f) => {
        const w = clamp(+f.w.value | 0, 16, 8000), h = clamp(+f.h.value | 0, 16, 8000); const c = document.createElement('canvas'); c.width = w; c.height = h;
        if (f.bg.value) { const x = c.getContext('2d'); x.fillStyle = f.bg.value; x.fillRect(0, 0, w, h); } setImage(c, t('Yeni resim'), '');
      });
    }

    // ---------- Birleştirme ----------
    function invalidate() { needRender = true; schedule(); }
    let needRender = false, raf = 0;
    const schedule = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; render(); }); };
    function getProc() {
      const P = params(); const key = JSON.stringify(P) + '|' + S.angle + '|' + prevBase.width;
      if (key !== procKey) { procCache = rotated(processCanvas(prevBase, P), S.angle); procKey = key; drawHist(); }
      return procCache;
    }
    function getStrokes() {
      if (strokeKey === strokeVer && strokeCache) return strokeCache;
      const c = strokeCache && strokeCache.width === prevBase.width && strokeCache.height === prevBase.height ? strokeCache : document.createElement('canvas');
      c.width = prevBase.width; c.height = prevBase.height; const x = c.getContext('2d'); x.clearRect(0, 0, c.width, c.height);
      if (!S.strokesHidden) for (const s of S.strokes) drawStroke(x, s, prevScale);
      strokeCache = c; strokeKey = strokeVer; return c;
    }
    // Tam çözünürlükte son görüntü (dışa aktarma)
    function finalCanvas(scale = 1) {
      const src = scale === 1 ? S.base : scaled(S.base, scale);
      const out = rotated(processCanvas(src, params()), S.angle); const x = out.getContext('2d');
      if (!S.strokesHidden && S.strokes.length) { const l = document.createElement('canvas'); l.width = out.width; l.height = out.height; const lx = l.getContext('2d'); for (const s of S.strokes) drawStroke(lx, s, scale); x.drawImage(l, 0, 0); }
      x.save(); x.scale(scale, scale); for (const o of S.objects) drawObject(x, o); x.restore();
      return out;
    }

    // ---------- Görünüm ----------
    let dpr = 1, VW = 0, VH = 0;
    function layout() {
      dpr = window.devicePixelRatio || 1; VW = stage.clientWidth; VH = stage.clientHeight;
      cv.width = Math.max(1, Math.round(VW * dpr)); cv.height = Math.max(1, Math.round(VH * dpr));
      if (S && fitMode) fit(); else invalidate();
    }
    function fit() { if (!S) return; const pad = 28; zoom = Math.min((VW - pad * 2) / S.base.width, (VH - pad * 2) / S.base.height, 4); zoom = Math.max(zoom, 0.02); ox = (VW - S.base.width * zoom) / 2; oy = (VH - S.base.height * zoom) / 2; fitMode = true; syncZoom(); invalidate(); }
    function setZoom(z, cx = VW / 2, cy = VH / 2) { z = clamp(z, 0.02, 16); const ix = (cx - ox) / zoom, iy = (cy - oy) / zoom; zoom = z; ox = cx - ix * zoom; oy = cy - iy * zoom; fitMode = false; syncZoom(); invalidate(); }
    const syncZoom = () => { host.querySelector('.fg-zoom').textContent = '%' + Math.round(zoom * 100); };
    const toImg = (e) => { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left - ox) / zoom, y: (e.clientY - r.top - oy) / zoom, sx: e.clientX - r.left, sy: e.clientY - r.top }; };
    function checker(x, w, h) {
      const s = 10; x.save(); x.fillStyle = '#cfcfd6'; x.fillRect(0, 0, w, h); x.fillStyle = '#eeeef2';
      for (let yy = 0; yy < h; yy += s) for (let xx = (yy / s) % 2 ? s : 0; xx < w; xx += s * 2) x.fillRect(xx, yy, s, s); x.restore();
    }
    function render() {
      const x = vctx; x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, cv.width, cv.height);
      if (!S) return;
      const bw = S.base.width * zoom, bh = S.base.height * zoom;
      x.setTransform(dpr, 0, 0, dpr, 0, 0);
      x.save(); x.translate(ox, oy); x.beginPath(); x.rect(0, 0, bw, bh); x.clip(); checker(x, bw, bh); x.restore();
      x.imageSmoothingEnabled = zoom < 2; x.imageSmoothingQuality = 'high';
      if (showOrig) { x.drawImage(prevBase, ox, oy, bw, bh); drawOverlay(x); return; }
      x.drawImage(getProc(), ox, oy, bw, bh);
      x.drawImage(getStrokes(), ox, oy, bw, bh);
      if (curStroke) { x.save(); x.translate(ox, oy); x.beginPath(); x.rect(0, 0, bw, bh); x.clip(); drawStroke(x, curStroke, zoom); x.restore(); }
      x.save(); x.translate(ox, oy); x.scale(zoom, zoom); x.beginPath(); x.rect(0, 0, S.base.width, S.base.height); x.clip();
      for (const o of S.objects) drawObject(x, o);
      if (drag && drag.kind === 'newshape') drawObject(x, drag.obj);
      x.restore();
      drawOverlay(x);
    }
    function drawOverlay(x) {
      if (selObj >= 0 && S.objects[selObj] && tool === 'move') {
        const b = bbox(S.objects[selObj]); const sx = ox + b.x * zoom - 4, sy = oy + b.y * zoom - 4, sw = b.w * zoom + 8, sh = b.h * zoom + 8;
        x.save(); x.strokeStyle = '#2F9BF0'; x.lineWidth = 1.5; x.setLineDash([5, 4]); x.strokeRect(sx, sy, sw, sh); x.setLineDash([]); x.fillStyle = '#fff'; x.strokeStyle = '#2F9BF0';
        x.beginPath(); x.rect(sx + sw - 6, sy + sh - 6, 12, 12); x.fill(); x.stroke(); x.restore();
      }
      if (crop && tool === 'crop') {
        const cx = ox + crop.x * zoom, cy = oy + crop.y * zoom, cw = crop.w * zoom, ch = crop.h * zoom, bw = S.base.width * zoom, bh = S.base.height * zoom;
        x.save(); x.fillStyle = 'rgba(10,6,20,.55)'; x.beginPath(); x.rect(ox, oy, bw, bh); x.rect(cx, cy, cw, ch); x.fill('evenodd');
        x.strokeStyle = '#fff'; x.lineWidth = 1.5; x.strokeRect(cx, cy, cw, ch); x.globalAlpha = 0.45; x.lineWidth = 1;
        for (let i = 1; i < 3; i++) { x.beginPath(); x.moveTo(cx + (cw * i) / 3, cy); x.lineTo(cx + (cw * i) / 3, cy + ch); x.moveTo(cx, cy + (ch * i) / 3); x.lineTo(cx + cw, cy + (ch * i) / 3); x.stroke(); }
        x.globalAlpha = 1; x.fillStyle = '#fff';
        for (const [hx, hy] of cropHandles()) { x.fillRect(ox + hx * zoom - 5, oy + hy * zoom - 5, 10, 10); }
        x.restore();
      }
      if ((tool === 'brush' || tool === 'eraser') && hover) {
        const r = ((tool === 'brush' ? brush.size : eraserSize) * zoom) / 2;
        x.save(); x.strokeStyle = 'rgba(255,255,255,.9)'; x.lineWidth = 1; x.beginPath(); x.arc(hover.sx, hover.sy, Math.max(1, r), 0, Math.PI * 2); x.stroke(); x.strokeStyle = 'rgba(0,0,0,.5)'; x.beginPath(); x.arc(hover.sx, hover.sy, Math.max(1, r) + 1, 0, Math.PI * 2); x.stroke(); x.restore();
      }
    }
    let hover = null;
    function drawHist() {
      const c = procCache, hx = hist.getContext('2d'); hx.clearRect(0, 0, hist.width, hist.height); if (!c) return;
      const sw = Math.min(c.width, 400), sh = Math.max(1, Math.round((c.height * sw) / c.width)); const tmp = document.createElement('canvas'); tmp.width = sw; tmp.height = sh;
      const tx = tmp.getContext('2d', { willReadFrequently: true }); tx.drawImage(c, 0, 0, sw, sh); const d = tx.getImageData(0, 0, sw, sh).data;
      const R = new Float32Array(256), G = new Float32Array(256), B = new Float32Array(256);
      for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 8) continue; R[d[i]]++; G[d[i + 1]]++; B[d[i + 2]]++; }
      let mx = 1; for (const A of [R, G, B]) { const s = [...A].sort((a, b) => b - a); mx = Math.max(mx, s[3]); }
      const W = hist.width, Hh = hist.height; hx.globalCompositeOperation = 'lighter';
      for (const [A, col] of [[R, 'rgba(235,80,80,.55)'], [G, 'rgba(80,200,110,.55)'], [B, 'rgba(80,130,240,.6)']]) {
        hx.beginPath(); hx.moveTo(0, Hh); for (let i = 0; i < 256; i++) { const v = (A[Math.max(0, i - 1)] + A[i] * 2 + A[Math.min(255, i + 1)]) / 4; hx.lineTo((i / 255) * W, Hh - Math.min(1, v / mx) * (Hh - 6)); } hx.lineTo(W, Hh); hx.closePath(); hx.fillStyle = col; hx.fill();
      }
      hx.globalCompositeOperation = 'source-over';
    }

    // ---------- Paneller ----------
    let filterThumbs = null;
    function thumbsFor() {
      if (filterThumbs) return filterThumbs;
      const s = Math.min(1, 140 / Math.min(prevBase.width, prevBase.height)); const sm = scaled(prevBase, s);
      const side = Math.min(sm.width, sm.height); const sq = document.createElement('canvas'); sq.width = sq.height = side;
      sq.getContext('2d').drawImage(sm, (sm.width - side) / 2, (sm.height - side) / 2, side, side, 0, 0, side, side);
      filterThumbs = FILTERS.map(([, , P]) => processCanvas(sq, { ...Object.fromEntries(ADJ_KEYS.map((k) => [k, 0])), ...P })); return filterThumbs;
    }
    function drawPanel() {
      host.querySelectorAll('.fg-tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === tab));
      if (!S) { pb.innerHTML = `<p style="opacity:.7;line-height:1.5">${t('Düzenlemek için bir fotoğraf aç.')}</p>`; return; }
      if (tab === 'adj') {
        pb.innerHTML = ADJ.map(([g, list]) => `<div class="fg-g"><h4>${t(g)}</h4>${list.map(([k, n, mn, mx]) => `<label class="fg-sl ${S.adj[k] ? 'mod' : ''}" data-k="${k}"><span>${t(n)}</span><output class="notr">${S.adj[k]}</output><input type="range" min="${mn}" max="${mx}" value="${S.adj[k]}" data-adj="${k}" aria-label="${t(n)}"></label>`).join('')}</div>`).join('') +
          `<div class="fg-row" style="margin-top:14px"><button class="sbtn ghost" data-a="resetAdj">${t('Ayarları sıfırla')}</button><button class="sbtn ghost" data-a="auto">${t('Otomatik düzelt')}</button></div><p style="opacity:.6;font-size:12px">${t('Çift tıkla: kaydırıcıyı sıfırla')}</p>`;
      } else if (tab === 'flt') {
        pb.innerHTML = `<div class="fg-fl">${FILTERS.map(([k, n]) => `<button class="${S.filter === k ? 'on' : ''}" data-flt="${k}"><canvas></canvas><span>${t(n)}</span></button>`).join('')}</div>` +
          (S.filter !== 'none' ? `<label class="fg-sl" style="margin-top:14px"><span>${t('Filtre gücü')}</span><output class="notr">${S.strength}</output><input type="range" min="0" max="100" value="${S.strength}" data-str aria-label="${t('Filtre gücü')}"></label>` : '');
        const th = thumbsFor(); pb.querySelectorAll('.fg-fl canvas').forEach((c, i) => { c.width = th[i].width; c.height = th[i].height; c.getContext('2d').drawImage(th[i], 0, 0); });
      } else if (tab === 'geo') {
        pb.innerHTML = `<div class="fg-g"><h4>${t('Döndür ve çevir')}</h4><div class="fg-row"><button class="fg-ib" data-a="rotl" title="${t('Sola döndür')}">${IC.rotl}</button><button class="fg-ib" data-a="rotr" title="${t('Sağa döndür')}">${IC.rotr}</button><button class="fg-ib" data-a="fliph" title="${t('Yatay çevir')}">${IC.fliph}</button><button class="fg-ib" data-a="flipv" title="${t('Dikey çevir')}">${IC.flipv}</button></div></div>
          <div class="fg-g"><h4>${t('Düzleştir')}</h4><label class="fg-sl ${S.angle ? 'mod' : ''}"><span>${t('Açı')}</span><output class="notr">${S.angle}°</output><input type="range" min="-45" max="45" step="0.5" value="${S.angle}" data-angle aria-label="${t('Açı')}"></label></div>
          <div class="fg-g"><h4>${t('Kırp')}</h4><div class="fg-row"><button class="sbtn ghost" data-a="tool-crop">${t('Kırpmaya başla')}</button></div></div>
          <div class="fg-g"><h4>${t('Boyut')}</h4><p class="notr" style="margin:4px 0 8px;opacity:.8">${S.base.width} × ${S.base.height} px</p><div class="fg-row"><button class="sbtn ghost" data-a="resize">${t('Yeniden boyutlandır')}</button></div></div>`;
      } else {
        const rows = S.objects.map((o, i) => ({ o, i })).reverse();
        pb.innerHTML = `<div class="fg-ly">${rows.map(({ o, i }) => `<div class="${selObj === i ? 'on' : ''} ${o.hid ? 'off' : ''}" data-ly="${i}"><span class="lic" style="${o.type === 'text' ? `color:${o.color};background:#555` : ''}">${o.type === 'text' ? 'T' : IC[o.type]}</span><span class="ln notr">${esc(o.type === 'text' ? o.text.split('\n')[0] || t('Metin') : t({ rect: 'Dikdörtgen', ellipse: 'Elips', line: 'Çizgi', arrow: 'Ok' }[o.type]))}</span><button data-lyv="${i}" title="${t('Göster / gizle')}">${IC.eye}</button><button data-lyx="${i}" title="${t('Sil')}">${IC.trash}</button></div>`).join('')}
          ${S.strokes.length ? `<div class="${S.strokesHidden ? 'off' : ''}"><span class="lic">${IC.brush}</span><span class="ln">${t('Çizim')} <small style="opacity:.6">(${S.strokes.length})</small></span><button data-lys title="${t('Göster / gizle')}">${IC.eye}</button><button data-lysx title="${t('Çizimi temizle')}">${IC.trash}</button></div>` : ''}
          <div><span class="lic">${IC.photo}</span><span class="ln">${t('Fotoğraf')}</span><span></span><span></span></div></div>
          ${selObj >= 0 ? `<div class="fg-row" style="margin-top:10px"><button class="sbtn ghost" data-a="raise">${t('Öne getir')}</button><button class="sbtn ghost" data-a="lower">${t('Geri gönder')}</button></div>` : ''}
          ${objForm()}
          <p style="opacity:.6;font-size:12px;margin-top:12px">${t('Metin ve şekiller her zaman düzenlenebilir kalır. Seçip taşı, sağ alt köşeden büyüt.')}</p>`;
      }
    }
    function objForm() {
      const o = S.objects[selObj]; if (!o) return '';
      const colorRow = (k, v) => `<div class="fg-sw">${SWATCH.map((c) => `<button type="button" style="background:${c}" class="${v.toLowerCase() === c.toLowerCase() ? 'on' : ''}" data-oc="${k}" data-c="${c}" aria-label="${c}"></button>`).join('')}<input type="color" data-oci="${k}" value="${v}" aria-label="${t('Renk')}"></div>`;
      if (o.type === 'text') return `<div class="fg-g"><h4>${t('Seçili metin')}</h4><div class="fg-f"><textarea class="tin" data-o="text">${esc(o.text)}</textarea>
        <label>${t('Boyut')}<input type="range" min="8" max="${Math.round(Math.max(S.base.width, S.base.height) / 3)}" value="${o.size}" data-o="size"></label>
        <label>${t('Yazı tipi')}<select class="tin" data-o="font">${[['sans', 'Ubuntu'], ['serif', 'Serif'], ['mono', 'Mono'], ['hand', t('El yazısı')]].map(([k, n]) => `<option value="${k}" ${o.font === k ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
        <label>${t('Renk')}${colorRow('color', o.color)}</label>
        <div class="fg-row"><label class="sch-chk"><input type="checkbox" data-o="bold" ${o.bold ? 'checked' : ''}> ${t('Kalın')}</label><label><input type="checkbox" data-o="italic" ${o.italic ? 'checked' : ''}> ${t('İtalik')}</label><label><input type="checkbox" data-o="shadow" ${o.shadow ? 'checked' : ''}> ${t('Gölge')}</label><label><input type="checkbox" data-o="outline" ${o.outline ? 'checked' : ''}> ${t('Kontur')}</label></div></div></div>`;
      return `<div class="fg-g"><h4>${t('Seçili şekil')}</h4><div class="fg-f"><label>${t('Çizgi rengi')}${colorRow('color', o.color)}</label>
        <label>${t('Kalınlık')}<input type="range" min="0" max="${Math.round(Math.max(S.base.width, S.base.height) / 25)}" value="${o.width}" data-o="width"></label>
        ${o.type === 'rect' || o.type === 'ellipse' ? `<div class="fg-row"><label><input type="checkbox" data-o="fill" ${o.fill ? 'checked' : ''}> ${t('Dolgu')}</label></div>${o.fill ? `<label>${t('Dolgu rengi')}${colorRow('fillColor', o.fillColor || o.color)}</label>` : ''}` : ''}</div></div>`;
    }
    function drawOpts() {
      const sw = (k, v) => `<div class="fg-sw">${SWATCH.map((c) => `<button style="background:${c}" class="${v.toLowerCase() === c.toLowerCase() ? 'on' : ''}" data-sw="${k}" data-c="${c}" aria-label="${c}"></button>`).join('')}<input type="color" data-swi="${k}" value="${v}" aria-label="${t('Renk')}"></div>`;
      host.querySelectorAll('[data-tool]').forEach((b) => b.classList.toggle('on', b.dataset.tool === tool));
      let h = '';
      if (!S) h = `<span class="fg-hint">${t('Fotoğraf açınca araç seçenekleri burada görünür.')}</span>`;
      else if (tool === 'move') h = `<span class="fg-hint">${t('Metin ve şekilleri seç, sürükleyerek taşı. Boş yere sürükle: görüntüyü kaydır. Tekerlek: yakınlaştır.')}</span>`;
      else if (tool === 'hand') h = `<span class="fg-hint">${t('Sürükleyerek görüntüyü kaydır.')}</span>`;
      else if (tool === 'brush') h = `<label>${t('Boyut')}<input type="range" min="1" max="${Math.round(Math.max(S.base.width, S.base.height) / 10)}" value="${brush.size}" data-bo="size"><output class="notr">${brush.size}</output></label><label>${t('Saydamlık')}<input type="range" min="5" max="100" value="${Math.round(brush.opacity * 100)}" data-bo="opacity"></label>${sw('brush', brush.color)}`;
      else if (tool === 'eraser') h = `<label>${t('Boyut')}<input type="range" min="2" max="${Math.round(Math.max(S.base.width, S.base.height) / 8)}" value="${eraserSize}" data-eo="size"><output class="notr">${eraserSize}</output></label><span class="fg-hint">${t('Silgi çizimi siler; fotoğrafın kendisi bozulmaz.')}</span>`;
      else if (tool === 'text') h = `${sw('text', textOpt.color)}<label>${t('Boyut')}<input type="range" min="8" max="${Math.round(Math.max(S.base.width, S.base.height) / 4)}" value="${textOpt.size}" data-to="size"></label><span class="fg-hint">${t('Fotoğrafta bir yere tıkla ve yaz.')}</span>`;
      else if (tool === 'shape') h = `<div class="fg-row" style="margin:0">${['rect', 'ellipse', 'line', 'arrow'].map((k) => `<button class="fg-ib ${shapeOpt.type === k ? 'on' : ''}" data-shape="${k}" title="${t({ rect: 'Dikdörtgen', ellipse: 'Elips', line: 'Çizgi', arrow: 'Ok' }[k])}">${IC[k]}</button>`).join('')}</div>${sw('shape', shapeOpt.color)}<label>${t('Kalınlık')}<input type="range" min="1" max="${Math.round(Math.max(S.base.width, S.base.height) / 40)}" value="${shapeOpt.width}" data-so="width"></label><label><input type="checkbox" data-so="fill" ${shapeOpt.fill ? 'checked' : ''}> ${t('Dolgu')}</label>`;
      else if (tool === 'crop') h = `<div class="fg-row" style="margin:0">${[[0, 'Serbest'], [-1, 'Orijinal'], [1, '1:1'], [4 / 3, '4:3'], [3 / 2, '3:2'], [16 / 9, '16:9'], [9 / 16, '9:16']].map(([v, n]) => `<button class="sbtn ${cropAspect === v ? '' : 'ghost'}" data-ca="${v}">${t(n)}</button>`).join('')}</div><span class="sp" style="flex:1"></span><button class="sbtn ghost" data-a="cropCancel">${t('İptal')}</button><button class="sbtn" data-a="cropApply">${t('Kırp')} (Enter)</button>`;
      else if (tool === 'pick') h = `<span class="fg-hint">${t('Fotoğrafta bir renge tıkla; fırça, metin ve şekil rengi olur.')}</span><span class="fg-sw"><button style="background:${brush.color}" aria-label="${t('Seçili renk')}"></button></span>`;
      optsEl.innerHTML = h;
    }
    function setTool(k) {
      if (!S && k !== 'move') return;
      if (tool === 'crop' && k !== 'crop') crop = null;
      tool = k; if (k === 'crop') { crop = { x: 0, y: 0, w: S.base.width, h: S.base.height }; cropAspect = 0; }
      if (k !== 'move') { selObj = -1; if (tab === 'lay') drawPanel(); }
      cv.style.cursor = { hand: 'grab', brush: 'none', eraser: 'none', text: 'text', shape: 'crosshair', pick: 'crosshair', crop: 'default', move: 'default' }[k];
      drawOpts(); invalidate();
    }
    function syncBtns() {
      host.querySelector('[data-a="undo"]').disabled = !past.length; host.querySelector('[data-a="redo"]').disabled = !future.length;
      ['zout', 'zin', 'fit', 'compare', 'export'].forEach((k) => { const b = host.querySelector(`[data-a="${k}"]`); if (b) b.disabled = !S; });
      UI.setTitle(S ? (dirty ? '• ' : '') + name : '');
    }

    // ---------- Dönüşümler ----------
    function mapAll(fn, sizeK = 1) {
      S.strokes = S.strokes.map((s) => { const pts = []; for (let i = 0; i < s.pts.length; i += 2) { const p = fn(s.pts[i], s.pts[i + 1]); pts.push(p[0], p[1]); } return { ...s, pts, size: s.size * sizeK }; });
      S.objects = S.objects.map((o) => {
        if (o.type === 'text') { const b = textBox(o); const c = fn(o.x + b.w / 2, o.y + b.h / 2); const n = { ...o, size: Math.max(4, Math.round(o.size * sizeK)) }; const b2 = textBox(n); return { ...n, x: c[0] - b2.w / 2, y: c[1] - b2.h / 2 }; }
        const a = fn(o.x1, o.y1), b = fn(o.x2, o.y2); return { ...o, x1: a[0], y1: a[1], x2: b[0], y2: b[1], width: o.width * sizeK };
      });
    }
    function transformBase(kind) {
      const b = S.base, w = b.width, h = b.height; const swap = kind === 'rotl' || kind === 'rotr';
      const c = document.createElement('canvas'); c.width = swap ? h : w; c.height = swap ? w : h; const x = c.getContext('2d');
      if (kind === 'rotr') { x.translate(h, 0); x.rotate(Math.PI / 2); mapAll((px, py) => [h - py, px]); }
      if (kind === 'rotl') { x.translate(0, w); x.rotate(-Math.PI / 2); mapAll((px, py) => [py, w - px]); }
      if (kind === 'fliph') { x.translate(w, 0); x.scale(-1, 1); mapAll((px, py) => [w - px, py]); S.angle = -S.angle; }
      if (kind === 'flipv') { x.translate(0, h); x.scale(1, -1); mapAll((px, py) => [px, h - py]); S.angle = -S.angle; }
      x.drawImage(b, 0, 0); S.base = c; newBase(); commit(); fit(); drawPanel();
    }
    function applyCrop() {
      if (!crop) return; const r = { x: Math.round(crop.x), y: Math.round(crop.y), w: Math.max(1, Math.round(crop.w)), h: Math.max(1, Math.round(crop.h)) };
      // Düzleştirme açısı kırpmadan önce fotoğrafa işlenir (ekranda görünen neyse o kırpılır)
      let src = S.base; if (S.angle) { src = rotated(S.base, S.angle); S.angle = 0; }
      const c = document.createElement('canvas'); c.width = r.w; c.height = r.h; c.getContext('2d').drawImage(src, r.x, r.y, r.w, r.h, 0, 0, r.w, r.h);
      mapAll((px, py) => [px - r.x, py - r.y]); S.base = c; crop = null; newBase(); commit(); setTool('move'); fit(); drawPanel();
    }
    function resizeDlg() {
      const w0 = S.base.width, h0 = S.base.height;
      const ov = dialog(`<h3>${t('Yeniden boyutlandır')}</h3><label>${t('Genişlik')}<input class="tin" name="w" type="number" min="8" max="12000" value="${w0}"></label><label>${t('Yükseklik')}<input class="tin" name="h" type="number" min="8" max="12000" value="${h0}"></label><label class="sch-chk" style="justify-content:flex-start"><input type="checkbox" name="lock" checked> ${t('Oranı koru')}</label>`, (f) => {
        const w = clamp(+f.w.value | 0, 8, 12000), h = clamp(+f.h.value | 0, 8, 12000); if (w === w0 && h === h0) return;
        const c = w < w0 ? scaled(S.base, w / w0) : (() => { const c2 = document.createElement('canvas'); c2.width = w; c2.height = h; const x = c2.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(S.base, 0, 0, w, h); return c2; })();
        let out = c; if (out.width !== w || out.height !== h) { out = document.createElement('canvas'); out.width = w; out.height = h; const x = out.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, w, h); }
        const kx = w / w0, ky = h / h0; mapAll((px, py) => [px * kx, py * ky], Math.sqrt(kx * ky)); S.base = out; newBase(); commit(); fit(); drawPanel();
      });
      const f = ov.querySelector('form');
      f.w.oninput = () => { if (f.lock.checked) f.h.value = Math.max(1, Math.round((+f.w.value * h0) / w0)); };
      f.h.oninput = () => { if (f.lock.checked) f.w.value = Math.max(1, Math.round((+f.h.value * w0) / h0)); };
    }
    function autoFix() {
      // Basit otomatik ayar: histogramın uçlarına göre pozlama/kontrast, ortalama renge göre sıcaklık
      const c = scaled(prevBase, Math.min(1, 300 / Math.max(prevBase.width, prevBase.height))); const d = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, c.width, c.height).data;
      const L = []; let rs = 0, bs = 0, n = 0;
      for (let i = 0; i < d.length; i += 4) { L.push(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]); rs += d[i]; bs += d[i + 2]; n++; }
      L.sort((a, b) => a - b); const lo = L[Math.floor(n * 0.02)], hi = L[Math.floor(n * 0.98)], mid = L[Math.floor(n * 0.5)];
      S.adj.contrast = Math.round(clamp(((255 / Math.max(40, hi - lo)) - 1) * 45, -20, 45));
      S.adj.exposure = Math.round(clamp((118 - mid) * 0.45, -45, 45));
      S.adj.shadows = lo > 30 ? 0 : Math.round(clamp((30 - lo) * 0.8, 0, 25));
      S.adj.temp = Math.round(clamp(((bs - rs) / n) * 0.6, -30, 30));
      S.adj.vibrance = 18; commit(); invalidate(); drawPanel(); UI.hint(t('Otomatik düzeltildi'));
    }

    // ---------- Dışa aktarma ----------
    function exportDlg() {
      if (!S) return;
      const base = (name || 'resim').replace(/\.[^.]+$/, '');
      const ov = dialog(`<h3>${t('Dışa aktar')}</h3>
        <label>${t('Biçim')}<select class="tin" name="fmt"><option value="jpg">JPEG</option><option value="png">PNG</option><option value="webp">WebP</option></select></label>
        <label>${t('Kalite')}<input type="range" name="q" min="40" max="100" value="92" style="width:170px"></label>
        <label>${t('Boyut')}<select class="tin" name="sc"><option value="1">%100 · ${S.base.width}×${S.base.height}</option><option value="0.75">%75</option><option value="0.5">%50</option><option value="0.25">%25</option></select></label>
        <small>${t('Orijinal dosyan değişmez; yeni bir dosya kaydedilir.')}</small>`, (f) => { doExport(f.fmt.value, +f.q.value / 100, +f.sc.value, base); });
      const f = ov.querySelector('form'); const sync = () => { f.q.closest('label').style.display = f.fmt.value === 'png' ? 'none' : ''; }; f.fmt.onchange = sync; sync();
      if (/\.png$/i.test(name)) { f.fmt.value = 'png'; sync(); }
    }
    async function doExport(fmt, q, sc, base) {
      const formats = { jpg: ['jpg', 'JPEG'], png: ['png', 'PNG'], webp: ['webp', 'WebP'] };
      const r = await UI.pickSave({ name: base + '-' + t('düzenlendi'), kind: 'pictures', formats: [formats[fmt], ...Object.values(formats).filter((x) => x[0] !== fmt)] });
      if (!r) return;
      busy(t('Kaydediliyor…')); await new Promise((res) => setTimeout(res, 30));
      try {
        let out = finalCanvas(sc);
        const type = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' }[r.format] || 'image/png';
        if (type === 'image/jpeg') { const c = document.createElement('canvas'); c.width = out.width; c.height = out.height; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(out, 0, 0); out = c; }
        const blob = await new Promise((res) => out.toBlob(res, type, q));
        const ok = blob && (await H.fsWrite(r.path, new Uint8Array(await blob.arrayBuffer())));
        busy('');
        if (!ok) { UI.errBox(t('Kaydedilemedi'), t('Bu klasöre yazılamadı.')); return; }
        dirty = false; syncBtns(); UI.hint(`${r.path.split('/').pop()} ${t('kaydedildi')}`);
      } catch (e) { busy(''); UI.errBox(t('Kaydedilemedi'), t('Resim çok büyük olabilir. Daha küçük bir boyut seç.')); }
    }

    // ---------- Fare ----------
    const hitObj = (p) => { for (let i = S.objects.length - 1; i >= 0; i--) { const o = S.objects[i]; if (o.hid) continue; const b = bbox(o), pad = 6 / zoom; if (p.x >= b.x - pad && p.x <= b.x + b.w + pad && p.y >= b.y - pad && p.y <= b.y + b.h + pad) return i; } return -1; };
    const onHandle = (p) => { if (selObj < 0 || !S.objects[selObj]) return false; const b = bbox(S.objects[selObj]); const hx = b.x + b.w + 4 / zoom, hy = b.y + b.h + 4 / zoom; return Math.abs(p.x - hx) < 10 / zoom && Math.abs(p.y - hy) < 10 / zoom; };
    function cropHandles() { const { x, y, w, h } = crop; return [[x, y], [x + w / 2, y], [x + w, y], [x + w, y + h / 2], [x + w, y + h], [x + w / 2, y + h], [x, y + h], [x, y + h / 2]]; }
    const aspectVal = () => (cropAspect === -1 ? S.base.width / S.base.height : cropAspect);
    function cropDrag(p) {
      const d = drag, W = S.base.width, Hh = S.base.height; let { x, y, w, h } = d.c0; const dx = p.x - d.p0.x, dy = p.y - d.p0.y;
      if (d.h === -1) { x = clamp(x + dx, 0, W - w); y = clamp(y + dy, 0, Hh - h); crop = { x, y, w, h }; return; }
      const L = [0, 6, 7].includes(d.h), R = [2, 3, 4].includes(d.h), T = [0, 1, 2].includes(d.h), B = [4, 5, 6].includes(d.h);
      let x1 = x, y1 = y, x2 = x + w, y2 = y + h;
      if (L) x1 = clamp(x1 + dx, 0, x2 - 8); if (R) x2 = clamp(x2 + dx, x1 + 8, W); if (T) y1 = clamp(y1 + dy, 0, y2 - 8); if (B) y2 = clamp(y2 + dy, y1 + 8, Hh);
      const a = aspectVal();
      if (a) {
        let nw = x2 - x1, nh = y2 - y1;
        if (L || R) nh = nw / a; else nw = nh * a;
        if (T && !B) y1 = y2 - nh; else y2 = y1 + nh; if (L && !R) x1 = x2 - nw; else x2 = x1 + nw;
        if (x1 < 0 || y1 < 0 || x2 > W || y2 > Hh) return;
      }
      crop = { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
    }
    function setAspect(v) {
      cropAspect = v; const a = aspectVal(); if (!a || !crop) { drawOpts(); invalidate(); return; }
      const W = S.base.width, Hh = S.base.height; let w = W, h = w / a; if (h > Hh) { h = Hh; w = h * a; }
      crop = { x: (W - w) / 2, y: (Hh - h) / 2, w, h }; drawOpts(); invalidate();
    }
    cv.addEventListener('pointerdown', (e) => {
      if (!S) return; root.focus(); const p = toImg(e); cv.setPointerCapture(e.pointerId);
      if (e.button === 1 || tool === 'hand' || (e.button === 0 && spaceDown)) { drag = { kind: 'pan', sx: p.sx, sy: p.sy, ox, oy }; cv.style.cursor = 'grabbing'; return; }
      if (e.button !== 0) return;
      if (tool === 'move') {
        if (onHandle(p)) { const o = S.objects[selObj]; drag = { kind: 'resize', p0: p, o0: { ...o }, b0: bbox(o) }; return; }
        const i = hitObj(p); selObj = i; if (tab === 'lay' || i >= 0) { tab = i >= 0 ? 'lay' : tab; drawPanel(); }
        if (i >= 0) drag = { kind: 'move', p0: p, o0: { ...S.objects[i] } }; else drag = { kind: 'pan', sx: p.sx, sy: p.sy, ox, oy };
        invalidate(); return;
      }
      if (tool === 'crop') {
        const hs = cropHandles(); const h = hs.findIndex(([hx, hy]) => Math.abs(hx - p.x) < 10 / zoom && Math.abs(hy - p.y) < 10 / zoom);
        if (h >= 0) drag = { kind: 'crop', h, p0: p, c0: { ...crop } }; else if (p.x > crop.x && p.x < crop.x + crop.w && p.y > crop.y && p.y < crop.y + crop.h) drag = { kind: 'crop', h: -1, p0: p, c0: { ...crop } };
        return;
      }
      if (tool === 'brush' || tool === 'eraser') { curStroke = { mode: tool === 'eraser' ? 'erase' : 'brush', color: brush.color, size: tool === 'eraser' ? eraserSize : brush.size, opacity: tool === 'eraser' ? 1 : brush.opacity, pts: [p.x, p.y] }; drag = { kind: 'stroke' }; invalidate(); return; }
      if (tool === 'shape') { drag = { kind: 'newshape', obj: { type: shapeOpt.type, x1: p.x, y1: p.y, x2: p.x, y2: p.y, color: shapeOpt.color, width: shapeOpt.width, fill: shapeOpt.fill, fillColor: shapeOpt.color } }; return; }
      if (tool === 'text') {
        const i = hitObj(p); if (i >= 0 && S.objects[i].type === 'text') { selObj = i; setTool('move'); tab = 'lay'; drawPanel(); focusText(); return; }
        const o = { type: 'text', x: p.x, y: p.y - textOpt.size * 0.6, text: t('Metin'), size: textOpt.size, color: textOpt.color, font: textOpt.font, bold: textOpt.bold, italic: false, shadow: textOpt.shadow, outline: false };
        S.objects.push(o); selObj = S.objects.length - 1; commit(); setTool('move'); selObj = S.objects.length - 1; tab = 'lay'; drawPanel(); invalidate(); focusText(true); return;
      }
      if (tool === 'pick') {
        const px = vctx.getImageData(Math.round(p.sx * dpr), Math.round(p.sy * dpr), 1, 1).data; const hex = '#' + [px[0], px[1], px[2]].map((v) => v.toString(16).padStart(2, '0')).join('');
        brush.color = textOpt.color = shapeOpt.color = hex.toUpperCase(); if (selObj >= 0 && S.objects[selObj]) { S.objects[selObj].color = brush.color; commit(); }
        drawOpts(); invalidate(); UI.hint(`${t('Renk seçildi')}: ${brush.color}`);
      }
    });
    function focusText(selectAll) { setTimeout(() => { const ta = pb.querySelector('textarea[data-o="text"]'); if (ta) { ta.focus(); if (selectAll) ta.select(); } }, 30); }
    cv.addEventListener('pointermove', (e) => {
      if (!S) return; const p = toImg(e); hover = p;
      if (!drag) { if (tool === 'brush' || tool === 'eraser') invalidate(); else if (tool === 'move') cv.style.cursor = onHandle(p) ? 'nwse-resize' : hitObj(p) >= 0 ? 'move' : 'default'; else if (tool === 'crop') { const h = cropHandles().findIndex(([hx, hy]) => Math.abs(hx - p.x) < 10 / zoom && Math.abs(hy - p.y) < 10 / zoom); cv.style.cursor = h >= 0 ? ['nwse-resize', 'ns-resize', 'nesw-resize', 'ew-resize', 'nwse-resize', 'ns-resize', 'nesw-resize', 'ew-resize'][h] : crop && p.x > crop.x && p.x < crop.x + crop.w && p.y > crop.y && p.y < crop.y + crop.h ? 'move' : 'default'; } return; }
      if (drag.kind === 'pan') { ox = drag.ox + (p.sx - drag.sx); oy = drag.oy + (p.sy - drag.sy); fitMode = false; invalidate(); return; }
      if (drag.kind === 'stroke') { const L = curStroke.pts; const lx = L[L.length - 2], ly = L[L.length - 1]; if (Math.hypot(p.x - lx, p.y - ly) * zoom > 1.5) L.push(p.x, p.y); invalidate(); return; }
      if (drag.kind === 'move') { const o = S.objects[selObj], dx = p.x - drag.p0.x, dy = p.y - drag.p0.y; if (o.type === 'text') { o.x = drag.o0.x + dx; o.y = drag.o0.y + dy; } else { o.x1 = drag.o0.x1 + dx; o.y1 = drag.o0.y1 + dy; o.x2 = drag.o0.x2 + dx; o.y2 = drag.o0.y2 + dy; } drag.moved = true; invalidate(); return; }
      if (drag.kind === 'resize') {
        const o = S.objects[selObj], b = drag.b0; drag.moved = true;
        if (o.type === 'text') { const k = Math.max(0.1, (p.x - b.x) / Math.max(1, b.w)); o.size = Math.max(6, Math.round(drag.o0.size * k)); }
        else { const sx = (p.x - b.x) / Math.max(1, b.w), sy = (p.y - b.y) / Math.max(1, b.h); const ax = Math.min(drag.o0.x1, drag.o0.x2), ay = Math.min(drag.o0.y1, drag.o0.y2); o.x1 = ax + (drag.o0.x1 - ax) * sx; o.x2 = ax + (drag.o0.x2 - ax) * sx; o.y1 = ay + (drag.o0.y1 - ay) * sy; o.y2 = ay + (drag.o0.y2 - ay) * sy; }
        invalidate(); return;
      }
      if (drag.kind === 'newshape') { let x2 = p.x, y2 = p.y; if (e.shiftKey) { if (drag.obj.type === 'line' || drag.obj.type === 'arrow') { const a = Math.round(Math.atan2(y2 - drag.obj.y1, x2 - drag.obj.x1) / (Math.PI / 4)) * (Math.PI / 4), L = Math.hypot(x2 - drag.obj.x1, y2 - drag.obj.y1); x2 = drag.obj.x1 + L * Math.cos(a); y2 = drag.obj.y1 + L * Math.sin(a); } else { const s = Math.max(Math.abs(x2 - drag.obj.x1), Math.abs(y2 - drag.obj.y1)); x2 = drag.obj.x1 + s * Math.sign(x2 - drag.obj.x1 || 1); y2 = drag.obj.y1 + s * Math.sign(y2 - drag.obj.y1 || 1); } } drag.obj.x2 = x2; drag.obj.y2 = y2; invalidate(); return; }
      if (drag.kind === 'crop') { cropDrag(p); invalidate(); }
    });
    const endDrag = () => {
      if (!drag) return; const d = drag; drag = null;
      if (d.kind === 'pan') cv.style.cursor = tool === 'hand' ? 'grab' : 'default';
      if (d.kind === 'stroke' && curStroke) { S.strokes.push(curStroke); curStroke = null; strokeVer++; commit(); invalidate(); if (tab === 'lay') drawPanel(); }
      if ((d.kind === 'move' || d.kind === 'resize') && d.moved) { commit(); if (tab === 'lay') drawPanel(); }
      if (d.kind === 'newshape') { const o = d.obj; if (Math.hypot(o.x2 - o.x1, o.y2 - o.y1) * zoom > 4) { S.objects.push(o); commit(); selObj = S.objects.length - 1; setTool('move'); selObj = S.objects.length - 1; tab = 'lay'; drawPanel(); } invalidate(); }
    };
    cv.addEventListener('pointerup', endDrag); cv.addEventListener('pointercancel', endDrag);
    cv.addEventListener('pointerleave', () => { hover = null; if (tool === 'brush' || tool === 'eraser') invalidate(); });
    cv.addEventListener('wheel', (e) => { if (!S) return; e.preventDefault(); const r = cv.getBoundingClientRect(); setZoom(zoom * Math.pow(1.0015, -e.deltaY), e.clientX - r.left, e.clientY - r.top); }, { passive: false });
    cv.addEventListener('dblclick', (e) => { if (!S || tool !== 'move') return; const i = hitObj(toImg(e)); if (i >= 0 && S.objects[i].type === 'text') { selObj = i; tab = 'lay'; drawPanel(); focusText(true); } });

    // ---------- Panel olayları ----------
    let adjTimer = 0;
    pb.addEventListener('input', (e) => {
      const el = e.target;
      if (el.dataset.adj) { S.adj[el.dataset.adj] = +el.value; el.previousElementSibling.textContent = el.value; el.closest('.fg-sl').classList.toggle('mod', +el.value !== 0); invalidate(); clearTimeout(adjTimer); return; }
      if (el.hasAttribute('data-str')) { S.strength = +el.value; el.previousElementSibling.textContent = el.value; invalidate(); return; }
      if (el.hasAttribute('data-angle')) { S.angle = +el.value; el.previousElementSibling.textContent = el.value + '°'; invalidate(); return; }
      const o = S && S.objects[selObj]; if (!o) return;
      if (el.dataset.o) { const k = el.dataset.o; o[k] = el.type === 'checkbox' ? el.checked : el.type === 'range' ? +el.value : el.value; invalidate(); if (el.type === 'checkbox' && k === 'fill') drawPanel(); }
      if (el.dataset.oci) { o[el.dataset.oci] = el.value; invalidate(); }
    });
    pb.addEventListener('change', (e) => { const el = e.target; if (el.dataset.adj || el.hasAttribute('data-str') || el.hasAttribute('data-angle') || el.dataset.o || el.dataset.oci) { commit(); if (el.dataset.o === 'text' && tab === 'lay') { const ly = pb.querySelector(`[data-ly="${selObj}"] .ln`); if (ly) ly.textContent = S.objects[selObj].text.split('\n')[0]; } } });
    pb.addEventListener('dblclick', (e) => { const el = e.target.closest('[data-adj]'); if (el) { S.adj[el.dataset.adj] = 0; commit(); invalidate(); drawPanel(); } });
    optsEl.addEventListener('input', (e) => {
      const el = e.target;
      if (el.dataset.bo) { if (el.dataset.bo === 'size') { brush.size = +el.value; el.nextElementSibling.textContent = el.value; } else brush.opacity = +el.value / 100; }
      if (el.dataset.eo) { eraserSize = +el.value; el.nextElementSibling.textContent = el.value; }
      if (el.dataset.to) textOpt.size = +el.value;
      if (el.dataset.so) { if (el.dataset.so === 'fill') shapeOpt.fill = el.checked; else shapeOpt.width = +el.value; }
      if (el.dataset.swi) { const k = el.dataset.swi; ({ brush, text: textOpt, shape: shapeOpt })[k].color = el.value; }
    });
    host.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
      if (d.tool) { setTool(d.tool); return; }
      if (d.tab) { tab = d.tab; drawPanel(); return; }
      if (d.flt) { S.filter = d.flt; if (d.flt !== 'none' && !S.strength) S.strength = 100; commit(); invalidate(); drawPanel(); return; }
      if (d.sw) { ({ brush, text: textOpt, shape: shapeOpt })[d.sw].color = d.c; drawOpts(); return; }
      if (d.oc) { const o = S.objects[selObj]; if (o) { o[d.oc] = d.c; commit(); invalidate(); drawPanel(); } return; }
      if (d.shape) { shapeOpt.type = d.shape; drawOpts(); return; }
      if (d.ca !== undefined) { setAspect(+d.ca); return; }
      if (d.ly !== undefined && !e.target.closest('[data-lyv],[data-lyx]')) { selObj = +d.ly; setTool('move'); selObj = +d.ly; tab = 'lay'; drawPanel(); invalidate(); return; }
      if (d.lyv !== undefined) { const o = S.objects[+d.lyv]; o.hid = !o.hid; commit(); invalidate(); drawPanel(); return; }
      if (d.lyx !== undefined) { S.objects.splice(+d.lyx, 1); selObj = -1; commit(); invalidate(); drawPanel(); return; }
      if (b.hasAttribute('data-lys')) { S.strokesHidden = !S.strokesHidden; strokeVer++; invalidate(); drawPanel(); return; }
      if (b.hasAttribute('data-lysx')) { S.strokes = []; strokeVer++; commit(); invalidate(); drawPanel(); return; }
      const a = d.a; if (!a) return;
      if (a === 'open') doOpen(); if (a === 'new') doNew(); if (a === 'undo') undo(); if (a === 'redo') redo();
      if (a === 'zin') setZoom(zoom * 1.25); if (a === 'zout') setZoom(zoom / 1.25); if (a === 'fit') fit();
      if (a === 'export') exportDlg();
      if (a === 'resetAdj') { ADJ_KEYS.forEach((k) => { S.adj[k] = 0; }); commit(); invalidate(); drawPanel(); }
      if (a === 'auto') autoFix();
      if (['rotl', 'rotr', 'fliph', 'flipv'].includes(a)) transformBase(a);
      if (a === 'tool-crop') setTool('crop');
      if (a === 'cropApply') applyCrop(); if (a === 'cropCancel') setTool('move');
      if (a === 'resize') resizeDlg();
      if (a === 'raise' || a === 'lower') { const j = a === 'raise' ? selObj + 1 : selObj - 1; if (j < 0 || j >= S.objects.length) return; const [o] = S.objects.splice(selObj, 1); S.objects.splice(j, 0, o); selObj = j; commit(); invalidate(); drawPanel(); }
    });
    // Önce/sonra: basılı tutunca orijinal
    const cmp = host.querySelector('[data-a="compare"]');
    const cmpOn = () => { if (S) { showOrig = true; invalidate(); } }, cmpOff = () => { if (showOrig) { showOrig = false; invalidate(); } };
    cmp.addEventListener('pointerdown', cmpOn); cmp.addEventListener('pointerup', cmpOff); cmp.addEventListener('pointerleave', cmpOff);
    let spaceDown = false;
    root.addEventListener('keydown', (e) => {
      if (e.target.closest('input,textarea,select')) { if (e.key === 'Escape') { e.target.blur(); root.focus(); } return; }
      const k = e.key.toLowerCase(), c = e.ctrlKey || e.metaKey;
      if (c && k === 'z' && !e.shiftKey) { e.preventDefault(); undo(); return; }
      if (c && (k === 'y' || (k === 'z' && e.shiftKey))) { e.preventDefault(); redo(); return; }
      if (c && k === 'o') { e.preventDefault(); doOpen(); return; }
      if (c && (k === 's' || k === 'e')) { e.preventDefault(); exportDlg(); return; }
      if (c && k === '0') { e.preventDefault(); fit(); return; }
      if (c && k === '1') { e.preventDefault(); setZoom(1); return; }
      if (c && (k === '+' || k === '=')) { e.preventDefault(); setZoom(zoom * 1.25); return; }
      if (c && k === '-') { e.preventDefault(); setZoom(zoom / 1.25); return; }
      if (c) return;
      if (k === ' ') { spaceDown = true; e.preventDefault(); return; }
      if (k === '\\') { cmpOn(); return; }
      const tools = { v: 'move', h: 'hand', c: 'crop', b: 'brush', e: 'eraser', t: 'text', u: 'shape', i: 'pick' }; if (tools[k]) { setTool(tools[k]); return; }
      if (k === 'enter' && tool === 'crop') { applyCrop(); return; }
      if (k === 'escape') { if (tool === 'crop') setTool('move'); else { selObj = -1; invalidate(); if (tab === 'lay') drawPanel(); } return; }
      if ((k === 'delete' || k === 'backspace') && selObj >= 0) { S.objects.splice(selObj, 1); selObj = -1; commit(); invalidate(); drawPanel(); return; }
      if (k === '[' || k === ']') { const f = k === ']' ? 1.2 : 1 / 1.2; if (tool === 'eraser') eraserSize = Math.max(2, Math.round(eraserSize * f)); else brush.size = Math.max(1, Math.round(brush.size * f)); drawOpts(); invalidate(); return; }
      if (selObj >= 0 && k.startsWith('arrow')) { const o = S.objects[selObj], st = (e.shiftKey ? 10 : 1) / zoom; const dx = k === 'arrowleft' ? -st : k === 'arrowright' ? st : 0, dy = k === 'arrowup' ? -st : k === 'arrowdown' ? st : 0; if (o.type === 'text') { o.x += dx; o.y += dy; } else { o.x1 += dx; o.x2 += dx; o.y1 += dy; o.y2 += dy; } e.preventDefault(); invalidate(); clearTimeout(adjTimer); adjTimer = setTimeout(commit, 400); }
    });
    root.addEventListener('keyup', (e) => { if (e.key === ' ') spaceDown = false; if (e.key === '\\') cmpOff(); });

    const ro = new ResizeObserver(() => layout()); ro.observe(stage);
    const gone = setInterval(() => { if (!host.isConnected) { ro.disconnect(); clearInterval(gone); } }, 2000);
    UI.beforeClose(async () => !dirty || (await UI.confirm(t('Kaydedilmemiş değişiklikler'), t('Dışa aktarmadan kapatırsan değişiklikler kaybolur.'), t('Kaydetmeden kapat'))));
    UI.api({ open: async (p) => { if (await guard()) openPath(p); } });
    layout(); drawPanel(); drawOpts(); syncBtns();
    if (file) openPath(file);
  };
})();
