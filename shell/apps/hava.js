/* Hava: sade hava durumu uygulaması. Veriler Open-Meteo'dan (anahtar gerekmez, CC BY 4.0).
   Şehirler ve son veriler hama:hava kaydında durur; çevrimdışıyken son veri gösterilir. */
(function () {
  'use strict';
  const CSS = `
.hv{position:relative;height:100%;overflow:hidden;color:#fff;font-size:14px;display:flex;flex-direction:column;background:#3E7BD0;container-type:inline-size}
.hv-bg{position:absolute;inset:0;transition:opacity .7s ease}
.hv-top{position:relative;display:flex;gap:8px;align-items:center;padding:12px 16px 6px;flex:none;z-index:3}
.hv-chips{display:flex;gap:6px;overflow-x:auto;flex:1;min-width:0;scrollbar-width:none}
.hv-chips::-webkit-scrollbar{display:none}
.hv-chip{height:32px;padding:0 6px 0 14px;border-radius:var(--r);background:rgba(255,255,255,.16);color:#fff;font:inherit;font-size:13px;white-space:nowrap;display:flex;align-items:center;gap:4px;border:0;flex:none;cursor:pointer}
.hv-chip:hover{background:rgba(255,255,255,.24)}
.hv-chip.on{background:#fff;color:#1C2A43}
.hv-chip .x{width:22px;height:22px;border-radius:50%;display:grid;place-items:center;opacity:0}
.hv-chip:hover .x,.hv-chip.on .x{opacity:.7}.hv-chip .x:hover{opacity:1;background:rgba(127,127,127,.22)}
.hv-chip .x svg{width:12px;height:12px}
.hv-chip.solo{padding-right:14px}.hv-chip.solo .x{display:none}
.hv-ib{width:34px;height:34px;border-radius:50%;display:grid;place-items:center;color:#fff;background:rgba(255,255,255,.16);border:0;flex:none;cursor:pointer}
.hv-ib:hover{background:rgba(255,255,255,.26)}.hv-ib svg{width:18px;height:18px}
.hv-ib.spin svg{animation:hvSpin .9s linear infinite}
.hv-seg{display:flex;background:rgba(255,255,255,.16);border-radius:var(--r);padding:3px;flex:none}
.hv-seg button{height:28px;min-width:38px;border-radius:var(--r);border:0;background:none;color:#fff;font:inherit;font-size:13px;cursor:pointer}
.hv-seg button.on{background:#fff;color:#1C2A43}
.hv-find{position:absolute;top:52px;right:16px;width:min(360px,calc(100% - 32px));background:#fff;color:#1F2633;border-radius:var(--r);box-shadow:0 10px 30px rgba(10,20,40,.28);padding:8px;z-index:5}
.hv-find input{width:100%;height:42px;border-radius:var(--r);border:0;background:#EEF2F7;padding:0 14px;font:inherit;font-size:14.5px;color:inherit;outline:none;box-sizing:border-box}
.hv-find input:focus{box-shadow:inset 0 0 0 2px var(--btn)}
.hv-res{max-height:280px;overflow:auto;margin-top:4px}
.hv-res button{display:block;width:100%;text-align:left;border:0;background:none;padding:9px 12px;border-radius:10px;font:inherit;color:inherit;cursor:pointer}
.hv-res button:hover,.hv-res button.on{background:#EEF2F7}
.hv-res small{display:block;opacity:.62;font-size:12px;margin-top:1px}
.hv-res p{margin:10px 12px;opacity:.65;font-size:13px}
.hv-body{position:relative;flex:1;min-height:0;display:flex;flex-direction:column}
.hv-main{position:relative;flex:1;overflow-y:auto;overflow-x:hidden;padding:0 22px 18px;z-index:1;scrollbar-color:rgba(255,255,255,.3) transparent}
.hv-hero{display:flex;align-items:center;justify-content:space-between;gap:10px;min-height:196px}
.hv-now{min-width:0}
.hv-city{font-size:21px;font-weight:500;display:flex;align-items:center;gap:6px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.hv-city small{font-size:13px;font-weight:400;opacity:.75}
.hv-temp{font-size:96px;font-weight:300;line-height:1;letter-spacing:-3px;margin:4px 0 2px;font-variant-numeric:tabular-nums}
.hv-cond{font-size:17px}
.hv-hl{opacity:.82;margin-top:3px;font-variant-numeric:tabular-nums}
.hv-scene{position:relative;width:230px;height:178px;flex:none}
.hv-scene>svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
.hv-card{background:rgba(255,255,255,.14);border-radius:calc(var(--r) + 4px);padding:12px 16px 10px;margin-top:12px}
.hv-card h4{margin:0 0 6px;font-size:12.5px;font-weight:500;opacity:.78;display:flex;align-items:center;gap:6px}
.hv-card h4 svg{width:15px;height:15px}
.hv-hours{display:flex;overflow-x:auto;margin:0 -8px;padding-bottom:4px;scrollbar-width:none}
.hv-hours::-webkit-scrollbar{display:none}
.hv-h{flex:none;width:60px;display:flex;flex-direction:column;align-items:center;gap:5px;padding:4px 0;font-variant-numeric:tabular-nums}
.hv-h .t{font-size:12.5px;opacity:.85}.hv-h .v{font-size:15px;font-weight:500}
.hv-h svg{width:30px;height:30px}
.hv-h .p{font-size:11px;color:#C4E6FF;min-height:13px;line-height:13px}
.hv-cols{display:grid;grid-template-columns:minmax(0,1.25fr) minmax(0,1fr);gap:12px;align-items:start}
.hv-day{display:grid;grid-template-columns:minmax(52px,72px) 28px 34px 34px minmax(40px,1fr) 34px;align-items:center;gap:8px;height:40px;font-variant-numeric:tabular-nums}
.hv-day+.hv-day{border-top:1px solid rgba(255,255,255,.12)}
.hv-day .n{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.hv-day svg{width:26px;height:26px}
.hv-day .p{font-size:11.5px;color:#C4E6FF}.hv-day .lo{opacity:.7;text-align:right}.hv-day .hi{text-align:right}
.hv-bar{height:6px;border-radius:3px;background:rgba(0,0,0,.16);position:relative}
.hv-bar i{position:absolute;top:0;bottom:0;border-radius:3px}
.hv-bar b{position:absolute;top:-2px;width:10px;height:10px;margin-left:-5px;border-radius:50%;background:#fff;box-shadow:0 0 0 2px rgba(0,0,0,.18)}
.hv-det{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin-top:12px}
.hv-d{background:rgba(255,255,255,.14);border-radius:var(--r);padding:12px 14px;min-height:84px;box-sizing:border-box}
.hv-d h5{margin:0;font-size:12.5px;font-weight:500;opacity:.78;display:flex;align-items:center;gap:6px}
.hv-d h5 svg{width:15px;height:15px}
.hv-d .v{font-size:24px;margin-top:6px;display:flex;align-items:center;gap:8px;font-variant-numeric:tabular-nums}
.hv-d .s{font-size:12.5px;opacity:.78;margin-top:2px}
.hv-d .ar{width:20px;height:20px;color:#fff;transition:transform .6s ease}
.hv-uv{height:5px;border-radius:3px;margin-top:8px;position:relative;background:linear-gradient(90deg,#6FD36F,#F5D94A,#F5A34A,#EE5A4A,#A65BD6)}
.hv-uv b{position:absolute;top:-2.5px;width:10px;height:10px;margin-left:-5px;border-radius:50%;background:#fff;box-shadow:0 0 0 2px rgba(0,0,0,.2)}
.hv-foot{margin-top:14px;font-size:12px;opacity:.7;text-align:center}
.hv-err{margin-top:10px;background:rgba(0,0,0,.22);border-radius:var(--r);padding:8px 12px;font-size:13px;display:flex;gap:10px;align-items:center}
.hv-err button{margin-left:auto;border:0;border-radius:10px;padding:5px 12px;background:#fff;color:#1C2A43;font:inherit;font-size:12.5px;cursor:pointer}
.hv-empty{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;text-align:center;padding:30px;z-index:1}
.hv-empty .hv-scene{width:200px;height:150px}
.hv-empty b{font-size:20px;font-weight:500}.hv-empty p{margin:0;opacity:.82;max-width:330px}
.hv-empty button{margin-top:6px;border:0;border-radius:var(--r);height:40px;padding:0 20px;background:#fff;color:#1C2A43;font:inherit;font-weight:500;cursor:pointer}
@container (max-width:700px){.hv-cols{grid-template-columns:minmax(0,1fr)}.hv-temp{font-size:80px}.hv-scene{width:180px;height:140px}}
@container (max-width:460px){.hv-hero .hv-scene{display:none}}
.hv-in{animation:hvIn .45s cubic-bezier(.2,.7,.2,1) both}
@keyframes hvIn{from{opacity:0;transform:translateY(10px)}}
@keyframes hvSpin{to{transform:rotate(360deg)}}
@keyframes hvPulse{to{transform:scale(1.06)}}
@keyframes hvDrift{from{transform:translateX(-7px)}to{transform:translateX(9px)}}
@keyframes hvRain{0%{transform:translate(0,-6px);opacity:0}20%{opacity:1}100%{transform:translate(-7px,36px);opacity:0}}
@keyframes hvSnow{0%{transform:translate(0,-6px);opacity:0}15%{opacity:1}50%{transform:translate(6px,18px)}100%{transform:translate(-3px,44px);opacity:0}}
@keyframes hvBolt{0%,78%,100%{opacity:1}81%{opacity:.15}84%{opacity:1}87%{opacity:.3}}
@keyframes hvTw{from{opacity:.2}to{opacity:1}}
.hv-rays{animation:hvSpin 48s linear infinite}
.hv-core{animation:hvPulse 3.6s ease-in-out infinite alternate}
.hv-cl{animation:hvDrift 9s ease-in-out infinite alternate}.hv-cl.b{animation-duration:13s;animation-direction:alternate-reverse}
.hv-drop{animation:hvRain 1.05s linear infinite}
.hv-flake{animation:hvSnow 4.2s linear infinite}
.hv-bolt{animation:hvBolt 5.5s infinite}
.hv-star{animation:hvTw 2.8s ease-in-out infinite alternate}
.hv-fogl{animation:hvDrift 6s ease-in-out infinite alternate}
body.noanim .hv *,body.noanim .hv{animation:none!important;transition:none!important}
.win.min .hv *,.win.offd .hv *{animation-play-state:paused!important}
@media (prefers-reduced-motion:reduce){.hv *{animation:none!important;transition:none!important}}
`;
  let styled = false;
  const KEY = 'hama:hava';
  const SV = (d, w) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w || 1.8}" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
  const IC = {
    plus: SV('<path d="M12 5v14M5 12h14"/>', 2),
    ref: SV('<path d="M20 12a8 8 0 1 1-2.4-5.7"/><path d="M20 4v5h-5"/>'),
    x: SV('<path d="M6 6l12 12M18 6 6 18"/>', 2.4),
    pin: SV('<path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/>'),
    clock: SV('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'),
    cal: SV('<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>'),
    therm: SV('<path d="M14 14.8V5a2 2 0 0 0-4 0v9.8a4 4 0 1 0 4 0z"/>'),
    drop: SV('<path d="M12 3.5s6 6.4 6 10.6a6 6 0 0 1-12 0C6 9.9 12 3.5 12 3.5z"/>'),
    wind: SV('<path d="M3 8.5h11a2.8 2.8 0 1 0-2.8-2.8M3 12.5h15a2.8 2.8 0 1 1-2.8 2.8M3 16.5h7"/>'),
    uv: SV('<circle cx="12" cy="12" r="4"/><path d="M12 2.8v2M12 19.2v2M2.8 12h2M19.2 12h2M5.5 5.5l1.4 1.4M17.1 17.1l1.4 1.4M5.5 18.5l1.4-1.4M17.1 6.9l1.4-1.4"/>'),
    rise: SV('<path d="M4 18h16M7.5 18a4.5 4.5 0 0 1 9 0M12 4v6M9 7l3-3 3 3"/>'),
    gauge: SV('<path d="M4.5 17a8.5 8.5 0 1 1 15 0"/><path d="M12 13l3.5-4"/>'),
    arrow: '<svg class="ar" viewBox="0 0 24 24"><path d="M12 3.5 18 19l-6-3.4L6 19z" fill="currentColor"/></svg>',
  };

  // Hava kodu (WMO) → tür ve ad
  const kind = (c) => c === 0 ? 'clear' : c <= 2 ? 'part' : c === 3 ? 'cloud' : c <= 48 ? 'fog' : (c <= 67 || (c >= 80 && c <= 82)) ? 'rain' : (c <= 77 || c === 85 || c === 86) ? 'snow' : 'storm';
  const COND = { 0: 'Açık hava', 1: 'Çoğunlukla açık', 2: 'Parçalı bulutlu', 3: 'Kapalı hava', 45: 'Sisli', 48: 'Kırağılı sis', 51: 'Hafif çisenti', 53: 'Çisenti', 55: 'Yoğun çisenti', 56: 'Donan çisenti', 57: 'Donan çisenti',
    61: 'Hafif yağmur', 63: 'Yağmur', 65: 'Şiddetli yağmur', 66: 'Donan yağmur', 67: 'Donan yağmur', 71: 'Hafif kar', 73: 'Kar', 75: 'Yoğun kar', 77: 'Kar taneleri',
    80: 'Hafif sağanak', 81: 'Sağanak', 82: 'Şiddetli sağanak', 85: 'Kar sağanağı', 86: 'Yoğun kar sağanağı', 95: 'Gök gürültülü fırtına', 96: 'Dolulu fırtına', 99: 'Dolulu fırtına' };
  const BG = {
    clear: ['#2F74D0', '#6AAEEF', '#0E1836', '#2A3A6C'], part: ['#3F7CC8', '#8AB4E2', '#18223F', '#38466F'],
    cloud: ['#5F7189', '#97A6B8', '#232A39', '#434D62'], fog: ['#717C87', '#A8B1B9', '#363C45', '#58606A'],
    rain: ['#41566E', '#6D8199', '#1C2533', '#384457'], snow: ['#62809F', '#9CB0C8', '#2A374D', '#4F607A'],
    storm: ['#2C3044', '#525872', '#171924', '#353A4F'],
  };

  // Küçük renkli simgeler (saatlik ve günlük liste)
  const CLD = 'M7 18.5h9.5a4 4 0 0 0 .6-7.95A5.6 5.6 0 0 0 6.4 9.6 4.5 4.5 0 0 0 7 18.5z';
  const CLDH = 'M7 15.5h9.5a4 4 0 0 0 .6-7.95A5.6 5.6 0 0 0 6.4 6.6 4.5 4.5 0 0 0 7 15.5z';
  const MOON = 'M19.5 14.6A8 8 0 0 1 9.4 4.5 8 8 0 1 0 19.5 14.6z';
  function icon(code, day) {
    const k = kind(code), s = (b) => `<svg viewBox="0 0 24 24">${b}</svg>`;
    const sun = (cx, cy, r) => `<g stroke="#FFC93C" stroke-width="1.7" stroke-linecap="round">${[0, 45, 90, 135, 180, 225, 270, 315].map((a) => { const t = a * Math.PI / 180, c = Math.cos(t), n = Math.sin(t); return `<path d="M${(cx + c * (r + 2.2)).toFixed(2)} ${(cy + n * (r + 2.2)).toFixed(2)}L${(cx + c * (r + 4)).toFixed(2)} ${(cy + n * (r + 4)).toFixed(2)}"/>`; }).join('')}</g><circle cx="${cx}" cy="${cy}" r="${r}" fill="#FFC93C"/>`;
    if (k === 'clear') return s(day ? sun(12, 12, 4.6) : `<path d="${MOON}" fill="#F4E4A6"/>`);
    if (k === 'part') return s((day ? sun(8.6, 8.6, 3.3) : `<path d="${MOON}" transform="translate(1 .5) scale(.62)" fill="#F4E4A6"/>`) + `<path d="${CLD}" transform="translate(2.2 1.6) scale(.92)" fill="#F7F9FC"/>`);
    if (k === 'cloud') return s(`<path d="${CLD}" transform="translate(-1.6 -3.4) scale(.86)" fill="#C9D3DF"/><path d="${CLD}" transform="translate(1.6 .4) scale(.9)" fill="#F2F5F9"/>`);
    if (k === 'fog') return s(`<path d="${CLDH}" fill="#E4E9EF" transform="translate(0 -1.5)"/><path d="M4 17.5h16M6.5 21h11" stroke="#E4E9EF" stroke-width="1.8" stroke-linecap="round"/>`);
    if (k === 'rain') return s(`<path d="${CLDH}" fill="#E4E9EF" transform="translate(0 -1.5)"/><path d="M8.5 17l-1 3M12.5 17l-1 3M16.5 17l-1 3" stroke="#7FC6FF" stroke-width="1.8" stroke-linecap="round"/>`);
    if (k === 'snow') return s(`<path d="${CLDH}" fill="#E4E9EF" transform="translate(0 -1.5)"/><g fill="#fff"><circle cx="8.3" cy="18.2" r="1.2"/><circle cx="12" cy="20.6" r="1.2"/><circle cx="15.7" cy="18.2" r="1.2"/></g>`);
    return s(`<path d="${CLDH}" fill="#C4CCD8" transform="translate(0 -1.5)"/><path d="M12.8 13.2 10 18h3l-1.8 4.3 4.3-6h-3l1.6-3.1z" fill="#FFCF3F"/>`);
  }

  // Büyük, hafif hareketli sahne
  // Büyük, hafif hareketli sahne. Her hareketli parça ayrı bir katman (<svg>): tarayıcı bunları ekran kartında
  // kaydırır/döndürür, sayfa her karede yeniden çizilmez (SVG içindeki öğeler canlandırılınca her kare baştan çiziliyordu).
  function scene(code, day) {
    const k = kind(code), W = 230, Hh = 178;
    const L = (cls, inner, st) => `<svg class="${cls}" viewBox="0 0 ${W} ${Hh}"${st ? ` style="${st}"` : ''}>${inner}</svg>`;
    const org = (x, y) => `transform-origin:${(x / W * 100).toFixed(2)}% ${(y / Hh * 100).toFixed(2)}%`;
    const cl = (x, y, sc, fill, cls) => L(`hv-cl ${cls || ''}`, `<path d="${CLD}" transform="translate(${x} ${y}) scale(${sc})" fill="${fill}"/>`);
    const sun = (cx, cy, r) => L('hv-rays', `<g stroke="#FFD565" stroke-width="5" stroke-linecap="round">${[0, 45, 90, 135, 180, 225, 270, 315].map((a) => { const t = a * Math.PI / 180, c = Math.cos(t), n = Math.sin(t); return `<path d="M${(cx + c * (r + 10)).toFixed(1)} ${(cy + n * (r + 10)).toFixed(1)}L${(cx + c * (r + 21)).toFixed(1)} ${(cy + n * (r + 21)).toFixed(1)}"/>`; }).join('')}</g>`, org(cx, cy))
      + L('hv-core', `<defs><radialGradient id="hvSunG" cx=".4" cy=".38" r=".7"><stop offset="0" stop-color="#FFEB98"/><stop offset="1" stop-color="#FFB72C"/></radialGradient></defs><circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#hvSunG)"/>`, org(cx, cy));
    const moon = (x, y, sc) => L('', `<defs><radialGradient id="hvGlow"><stop offset=".45" stop-color="#F4E4A6" stop-opacity=".16"/><stop offset="1" stop-color="#F4E4A6" stop-opacity="0"/></radialGradient></defs><circle cx="${x + 11.5 * sc}" cy="${y + 12 * sc}" r="${13 * sc}" fill="url(#hvGlow)"/><path d="${MOON}" transform="translate(${x} ${y}) scale(${sc})" fill="#F4E4A6"/>`);
    const stars = (pts) => pts.map(([x, y, r, d]) => L('hv-star', `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff"/>`, `animation-delay:${d}s`)).join('');
    const drops = (n, x0, y0, col) => Array.from({ length: n }, (_, i) => L('hv-drop', `<path d="M${x0 + i * 17 + (i % 2) * 4} ${y0 + (i % 3) * 7}l-2.5 9" stroke="${col || '#A6D8FF'}" stroke-width="3.4" stroke-linecap="round"/>`, `animation-delay:${((i * 0.37) % 1).toFixed(2)}s`)).join('');
    const flakes = (n, x0, y0) => Array.from({ length: n }, (_, i) => L('hv-flake', `<circle cx="${x0 + i * 18 + (i % 2) * 5}" cy="${y0 + (i % 3) * 6}" r="${i % 2 ? 3.4 : 2.6}" fill="#fff"/>`, `animation-delay:${((i * 0.83) % 4.2).toFixed(2)}s`)).join('');
    const fog = (d, delay) => L('hv-fogl', `<path d="${d}" stroke="rgba(255,255,255,.8)" stroke-width="7" stroke-linecap="round"/>`, delay ? `animation-delay:${delay}s` : '');
    const night = stars([[34, 30, 1.8, 0], [190, 22, 1.5, 1.1], [168, 120, 1.6, .5], [22, 110, 1.3, 1.7], [204, 76, 1.9, 2.2], [60, 150, 1.4, .9]]);
    let b = '';
    if (k === 'clear') b = day ? sun(115, 86, 38) : night + moon(68, 28, 4.6);
    else if (k === 'part') b = (day ? sun(84, 60, 29) : night + moon(34, 8, 3.6)) + cl(44, 20, 7.2, '#F7F9FC');
    else if (k === 'cloud') b = (day ? '' : night) + cl(6, -6, 5.6, 'rgba(255,255,255,.5)', 'b') + cl(46, 24, 7, '#F1F4F8');
    else if (k === 'fog') b = cl(30, -2, 6.6, 'rgba(255,255,255,.88)') + fog('M40 132h140') + fog('M62 152h104', -2);
    else if (k === 'rain') b = cl(-6, -16, 5, 'rgba(255,255,255,.45)', 'b') + drops(7, 62, 120) + cl(34, -6, 6.6, '#E5EBF2');
    else if (k === 'snow') b = cl(-6, -16, 5, 'rgba(255,255,255,.45)', 'b') + flakes(7, 60, 118) + cl(34, -6, 6.6, '#F2F5F9');
    else b = cl(-6, -16, 5, 'rgba(255,255,255,.3)', 'b') + L('hv-bolt', '<path d="M120 104 100 142h20l-10 32 30-44h-20l12-26z" fill="#FFD34D"/>') + drops(4, 70, 122, '#9FC9EE') + cl(34, -6, 6.6, '#C3CBD8');
    return `<div class="hv-scene" aria-hidden="true">${b}</div>`;
  }

  // Sıcaklığa göre çubuk rengi
  const TC = [[-15, [130, 120, 255]], [0, [110, 190, 255]], [10, [110, 220, 200]], [18, [160, 225, 110]], [25, [255, 205, 70]], [32, [255, 140, 60]], [40, [240, 80, 70]]];
  function tcol(c) {
    if (c <= TC[0][0]) return `rgb(${TC[0][1]})`;
    for (let i = 1; i < TC.length; i++) if (c <= TC[i][0]) { const [a, ca] = TC[i - 1], [b, cb] = TC[i], f = (c - a) / (b - a); return `rgb(${ca.map((v, j) => Math.round(v + (cb[j] - v) * f)).join(',')})`; }
    return `rgb(${TC[TC.length - 1][1]})`;
  }

  window.HamaApps = window.HamaApps || {};
  window.HamaApps.hava = function (host, UI) {
    if (!styled) { const s = document.createElement('style'); s.textContent = CSS; document.head.appendChild(s); styled = true; }
    const t = UI.t, esc = UI.esc, en = UI.lang === 'en', loc = en ? 'en-US' : 'tr-TR';
    let S;
    try { S = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { S = {}; }
    if (!Array.isArray(S.cities)) S.cities = [];
    S.unit = S.unit === 'f' ? 'f' : 'c';
    const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { } };
    const h12 = () => { try { return !!(UI.shell && UI.shell.get('h12')); } catch { return false; } };
    const cur = () => S.cities[Math.min(Math.max(S.cur | 0, 0), S.cities.length - 1)];
    let busy = false, err = '', finding = false;

    host.innerHTML = `<div class="hv"><div class="hv-bgs"></div><div class="hv-top"><div class="hv-chips"></div>
      <div class="hv-seg" role="group" aria-label="${esc(t('Birim'))}"><button data-u="c">°C</button><button data-u="f">°F</button></div>
      <button class="hv-ib" data-act="ref" title="${esc(t('Yenile'))}">${IC.ref}</button><button class="hv-ib" data-act="add" title="${esc(t('Şehir ekle'))}">${IC.plus}</button></div>
      <div class="hv-body"></div></div>`;
    const root = host.querySelector('.hv'), bgs = root.querySelector('.hv-bgs'), body = root.querySelector('.hv-body');

    function setBg(k, day) {
      const g = BG[k], key = k + day;
      if (bgs.dataset.k === key) return; bgs.dataset.k = key;
      const d = document.createElement('div'); d.className = 'hv-bg'; d.style.opacity = '0';
      d.style.background = `linear-gradient(180deg,${day ? g[0] : g[2]} 0%,${day ? g[1] : g[3]} 100%)`;
      bgs.appendChild(d); void d.offsetWidth; d.style.opacity = '1';
      const old = [...bgs.children].slice(0, -1);
      setTimeout(() => old.forEach((o) => o.remove()), document.body.classList.contains('noanim') ? 0 : 750);
    }

    const T = (v) => Math.round(v) + '°';
    const hm = (s) => { const h = +s.slice(11, 13), m = s.slice(14, 16); if (!h12()) return `${String(h).padStart(2, '0')}:${m}`; return `${h % 12 || 12}:${m} ${h < 12 ? 'AM' : 'PM'}`; };
    const hr = (s) => { const h = +s.slice(11, 13); return h12() ? `${h % 12 || 12} ${h < 12 ? 'AM' : 'PM'}` : String(h).padStart(2, '0'); };
    const wd = (s) => new Date(s + 'T12:00').toLocaleDateString(loc, { weekday: 'short' });
    const DIRS = en ? ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] : ['K', 'KD', 'D', 'GD', 'G', 'GB', 'B', 'KB'];
    const uvName = (u) => t(u < 3 ? 'Düşük' : u < 6 ? 'Orta' : u < 8 ? 'Yüksek' : u < 11 ? 'Çok yüksek' : 'Aşırı');
    const cname = (c) => esc(c.name);
    const csub = (c) => esc([c.admin, c.country].filter(Boolean).join(', '));

    function chips() {
      const box = root.querySelector('.hv-chips'), i0 = S.cur | 0;
      box.innerHTML = S.cities.map((c, i) => `<button class="hv-chip notr${i === i0 ? ' on' : ''}${S.cities.length < 2 ? ' solo' : ''}" data-ci="${i}" title="${csub(c)}">${cname(c)}<span class="x" data-rm="${i}" title="${esc(t('Kaldır'))}">${IC.x}</span></button>`).join('');
      const on = box.querySelector('.on'); if (on) on.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      root.querySelectorAll('[data-u]').forEach((b) => b.classList.toggle('on', b.dataset.u === S.unit));
    }

    function render(anim) {
      chips();
      const c = cur();
      UI.setTitle && UI.setTitle(c ? c.name : '');
      if (!c) {
        setBg('part', 1);
        body.innerHTML = `<div class="hv-empty">${scene(2, 1)}<b>${esc(t('Bir şehir ekle'))}</b><p>${esc(t('Hava durumunu görmek istediğin şehri ara.'))}</p><button data-act="add">${esc(t('Şehir ekle'))}</button></div>`;
        return;
      }
      const d = c.data && c.data.unit === S.unit ? c.data : null;
      if (!d) {
        setBg('part', 1);
        body.innerHTML = err ? `<div class="hv-empty">${scene(3, 1)}<b>${esc(t('Hava durumu alınamadı'))}</b><p>${esc(t(err))}</p><button data-act="ref">${esc(t('Tekrar dene'))}</button></div>`
          : `<div class="hv-empty">${scene(2, 1)}<p>${esc(t('Yükleniyor…'))}</p></div>`;
        return;
      }
      const C = d.current, H = d.hourly, D = d.daily, day = !!C.is_day, k = kind(C.weather_code);
      setBg(k, day);
      // Saatlik: şimdiki saatten itibaren 24 saat
      let i0 = H.time.findIndex((x) => x.slice(0, 13) === C.time.slice(0, 13)); if (i0 < 0) i0 = 0;
      const hours = [];
      for (let i = i0; i < Math.min(i0 + 25, H.time.length); i++) {
        const p = H.precipitation_probability ? H.precipitation_probability[i] : 0;
        hours.push(`<div class="hv-h"><span class="t">${i === i0 ? esc(t('Şimdi')) : hr(H.time[i])}</span>${icon(H.weather_code[i], H.is_day[i])}<span class="v">${T(i === i0 ? C.temperature_2m : H.temperature_2m[i])}</span><span class="p">${p >= 20 ? p + '%' : ''}</span></div>`);
      }
      // Günlük
      const lo = Math.min(...D.temperature_2m_min), hi = Math.max(...D.temperature_2m_max), span = Math.max(1, hi - lo);
      const toC = (v) => S.unit === 'f' ? (v - 32) * 5 / 9 : v;
      const days = D.time.map((dt, i) => {
        const a = D.temperature_2m_min[i], b = D.temperature_2m_max[i], l = (a - lo) / span * 100, w = Math.max(4, (b - a) / span * 100), p = D.precipitation_probability_max ? D.precipitation_probability_max[i] : 0;
        const dot = i === 0 ? `<b style="left:${((C.temperature_2m - lo) / span * 100).toFixed(1)}%"></b>` : '';
        return `<div class="hv-day"><span class="n">${i === 0 ? esc(t('Bugün')) : esc(wd(dt))}</span>${icon(D.weather_code[i], 1)}<span class="p">${p >= 20 ? p + '%' : ''}</span><span class="lo">${T(a)}</span><span class="hv-bar"><i style="left:${l.toFixed(1)}%;width:${w.toFixed(1)}%;background:linear-gradient(90deg,${tcol(toC(a))},${tcol(toC(b))})"></i>${dot}</span><span class="hi">${T(b)}</span></div>`;
      }).join('');
      const ws = Math.round(C.wind_speed_10m), wdir = C.wind_direction_10m, wu = S.unit === 'f' ? 'mph' : t('km/sa');
      const uv = D.uv_index_max ? D.uv_index_max[0] || 0 : 0;
      const feels = C.apparent_temperature, diff = Math.round(feels - C.temperature_2m);
      const upd = new Date(d.at).toLocaleTimeString(loc, { hour: '2-digit', minute: '2-digit', hour12: h12() });
      const tile = (ic, title, v, s, extra) => `<div class="hv-d"><h5>${ic}${esc(t(title))}</h5><div class="v">${v}</div>${s ? `<div class="s">${s}</div>` : ''}${extra || ''}</div>`;
      body.innerHTML = `<div class="hv-main"><div class="hv-hero${anim ? ' hv-in' : ''}"><div class="hv-now">
          <div class="hv-city notr">${cname(c)}${c.country ? `<small>${esc(c.country)}</small>` : ''}</div>
          <div class="hv-temp notr">${T(C.temperature_2m)}</div>
          <div class="hv-cond">${esc(t(COND[C.weather_code] || 'Bulutlu'))}</div>
          <div class="hv-hl notr">${esc(t('En yüksek'))} ${T(D.temperature_2m_max[0])} · ${esc(t('En düşük'))} ${T(D.temperature_2m_min[0])}</div></div>
          ${scene(C.weather_code, day)}</div>
        ${err ? `<div class="hv-err"><span>${esc(t('Güncellenemedi, son bilinen veriler gösteriliyor.'))}</span><button data-act="ref">${esc(t('Tekrar dene'))}</button></div>` : ''}
        <div class="hv-card"><h4>${IC.clock}${esc(t('Saatlik tahmin'))}</h4><div class="hv-hours notr">${hours.join('')}</div></div>
        <div class="hv-cols"><div class="hv-card"><h4>${IC.cal}${esc(t(D.time.length + ' günlük tahmin'))}</h4>${days}</div>
          <div class="hv-det">
            ${tile(IC.therm, 'Hissedilen', T(feels), esc(t(diff <= -2 ? 'Olduğundan daha soğuk' : diff >= 2 ? 'Olduğundan daha sıcak' : 'Gerçek sıcaklığa yakın')))}
            ${tile(IC.drop, 'Nem', `<span class="notr">${Math.round(C.relative_humidity_2m)}%</span>`, `${esc(t('Çiy noktası'))} <span class="notr">${T(dew(C.temperature_2m, C.relative_humidity_2m))}</span>`)}
            ${tile(IC.wind, 'Rüzgar', `<span class="notr">${ws} ${esc(wu)}</span>${IC.arrow.replace('class="ar"', `class="ar" style="transform:rotate(${(wdir + 180) % 360}deg)"`)}`, `<span class="notr">${DIRS[Math.round(wdir / 45) % 8]}</span> ${esc(t('yönünden'))}`)}
            ${tile(IC.uv, 'UV endeksi', `<span class="notr">${Math.round(uv)}</span>`, esc(uvName(uv)), `<div class="hv-uv"><b style="left:${Math.min(100, uv / 11 * 100).toFixed(0)}%"></b></div>`)}
            ${tile(IC.rise, 'Gün doğumu', `<span class="notr">${hm(D.sunrise[0])}</span>`, `${esc(t('Gün batımı'))} <span class="notr">${hm(D.sunset[0])}</span>`)}
            ${tile(IC.gauge, 'Basınç', `<span class="notr">${Math.round(C.pressure_msl)}</span>`, 'hPa')}
          </div></div>
        <div class="hv-foot">${esc(t('Güncellendi'))} <span class="notr">${upd}</span> · Open-Meteo</div></div>`;
    }
    // Çiy noktası (Magnus formülü); birim °F ise önce °C'ye çevir
    function dew(tmp, rh) {
      const c = S.unit === 'f' ? (tmp - 32) * 5 / 9 : tmp, a = 17.62, b = 243.12, g = Math.log(Math.max(rh, 1) / 100) + a * c / (b + c), dc = b * g / (a - g);
      return S.unit === 'f' ? dc * 9 / 5 + 32 : dc;
    }

    async function getJSON(u) {
      const ac = new AbortController(), tm = setTimeout(() => ac.abort(), 12000);
      try { const r = await fetch(u, { signal: ac.signal }); if (!r.ok) throw new Error('http'); return await r.json(); } finally { clearTimeout(tm); }
    }
    async function load(force) {
      const c = cur(); if (!c || busy) return;
      if (!force && c.data && c.data.unit === S.unit && Date.now() - c.data.at < 15 * 60e3) { render(); return; }
      busy = true; root.querySelector('[data-act="ref"]').classList.add('spin');
      if (!c.data || c.data.unit !== S.unit) { err = ''; render(); }
      try {
        const f = S.unit === 'f';
        const j = await getJSON(`https://api.open-meteo.com/v1/forecast?latitude=${c.lat}&longitude=${c.lon}`
          + '&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,is_day,wind_speed_10m,wind_direction_10m,pressure_msl'
          + '&hourly=temperature_2m,weather_code,precipitation_probability,is_day'
          + '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset,uv_index_max'
          + `&timezone=auto&forecast_days=10${f ? '&temperature_unit=fahrenheit&wind_speed_unit=mph' : ''}`);
        if (!j.current || !j.hourly || !j.daily) throw new Error('data');
        c.data = { unit: S.unit, at: Date.now(), current: j.current, hourly: j.hourly, daily: j.daily };
        err = ''; save();
      } catch { err = navigator.onLine === false ? 'İnternet bağlantısı yok.' : 'Sunucuya ulaşılamadı. Biraz sonra tekrar dene.'; }
      busy = false; const rb = root.querySelector('[data-act="ref"]'); if (rb) rb.classList.remove('spin');
      if (cur() === c) render();
    }

    // Şehir arama
    let qT = 0, found = [], sel = 0;
    function openFind() {
      if (finding) { closeFind(); return; }
      finding = true;
      const f = document.createElement('div'); f.className = 'hv-find';
      f.innerHTML = `<input placeholder="${esc(t('Şehir ara'))}" aria-label="${esc(t('Şehir ara'))}" spellcheck="false"><div class="hv-res"></div>`;
      root.appendChild(f);
      const inp = f.querySelector('input'); inp.focus();
      inp.addEventListener('input', () => { clearTimeout(qT); qT = setTimeout(() => search(inp.value), 280); });
      inp.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') { e.stopPropagation(); closeFind(); }
        else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (found.length) { sel = (sel + (e.key === 'ArrowDown' ? 1 : found.length - 1)) % found.length; drawRes(); } }
        else if (e.key === 'Enter') { e.preventDefault(); if (found[sel]) pick(found[sel]); else { clearTimeout(qT); search(inp.value, true); } }
      });
    }
    function closeFind() { finding = false; const f = root.querySelector('.hv-find'); if (f) f.remove(); found = []; }
    function drawRes(msg) {
      const r = root.querySelector('.hv-res'); if (!r) return;
      r.innerHTML = msg ? `<p>${esc(t(msg))}</p>` : found.map((c, i) => `<button class="notr${i === sel ? ' on' : ''}" data-fi="${i}">${cname(c)}<small>${csub(c)}</small></button>`).join('');
    }
    async function search(q, enter) {
      q = q.trim(); if (q.length < 2) { found = []; drawRes(); return; }
      try {
        const j = await getJSON(`https://geocoding-api.open-meteo.com/v1/search?count=8&language=${en ? 'en' : 'tr'}&name=${encodeURIComponent(q)}`);
        const inp = root.querySelector('.hv-find input'); if (!inp || inp.value.trim() !== q) return;
        found = (j.results || []).map((r) => ({ name: r.name, admin: r.admin1 || '', country: r.country || '', lat: +r.latitude.toFixed(4), lon: +r.longitude.toFixed(4) })); sel = 0;
        drawRes(found.length ? '' : 'Şehir bulunamadı');
        if (enter && found.length) pick(found[0]);
      } catch { drawRes('Arama yapılamadı. İnternet bağlantını kontrol et.'); }
    }
    function pick(c) {
      closeFind();
      let i = S.cities.findIndex((x) => Math.abs(x.lat - c.lat) < 0.02 && Math.abs(x.lon - c.lon) < 0.02);
      if (i < 0) { S.cities.push(c); i = S.cities.length - 1; }
      S.cur = i; err = ''; save(); render(true); load();
    }

    root.addEventListener('click', (e) => {
      const rm = e.target.closest('[data-rm]');
      if (rm) {
        e.stopPropagation(); const i = +rm.dataset.rm; S.cities.splice(i, 1);
        if ((S.cur | 0) >= i && S.cur > 0) S.cur--; err = ''; save(); render(true); load(); return;
      }
      const ch = e.target.closest('[data-ci]');
      if (ch) { const i = +ch.dataset.ci; if (i !== (S.cur | 0)) { S.cur = i; err = ''; save(); render(true); load(); } return; }
      const fi = e.target.closest('[data-fi]'); if (fi) { pick(found[+fi.dataset.fi]); return; }
      const u = e.target.closest('[data-u]');
      if (u) { if (u.dataset.u !== S.unit) { S.unit = u.dataset.u; save(); render(); load(); } return; }
      const a = e.target.closest('[data-act]');
      if (a) { if (a.dataset.act === 'add') openFind(); else load(true); return; }
      if (finding && !e.target.closest('.hv-find')) closeFind();
    });

    // Saatlik şerit: fare tekerleği yana kaydırsın
    root.addEventListener('wheel', (e) => {
      const h = e.target.closest('.hv-hours'); if (!h || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      const max = h.scrollWidth - h.clientWidth; if (max <= 0) return;
      if ((e.deltaY > 0 && h.scrollLeft < max) || (e.deltaY < 0 && h.scrollLeft > 0)) { e.preventDefault(); h.scrollLeft += e.deltaY; }
    }, { passive: false });

    // İlk şehir: masaüstündeki hava durumu bileşeninin şehri, yoksa saat diliminden tahmin
    async function firstCity() {
      try {
        const w = (UI.shell && UI.shell.get('widgets') || []).find((x) => x && x.t === 'wx' && x.city && x.lat != null);
        if (w) { S.cities.push({ name: w.city, admin: '', country: '', lat: w.lat, lon: w.lon }); S.cur = 0; save(); return true; }
      } catch { }
      try {
        const z = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
        const q = z.includes('/') ? z.split('/').pop().replace(/_/g, ' ') : '';
        if (!q) return false;
        const j = await getJSON(`https://geocoding-api.open-meteo.com/v1/search?count=1&language=${en ? 'en' : 'tr'}&name=${encodeURIComponent(q)}`);
        const r = j.results && j.results[0]; if (!r || S.cities.length) return false;
        S.cities.push({ name: r.name, admin: r.admin1 || '', country: r.country || '', lat: +r.latitude.toFixed(4), lon: +r.longitude.toFixed(4) }); S.cur = 0; save(); return true;
      } catch { return false; }
    }

    render(true);
    (async () => { if (!S.cities.length && await firstCity()) render(true); load(); })();
    // Açıkken veri 15 dakikadan eskiyse tazele; pencere kapanınca dur
    const iv = setInterval(() => { if (!host.isConnected) { clearInterval(iv); return; } load(); }, 5 * 60e3);
  };
})();
