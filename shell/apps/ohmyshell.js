/* Oh my Shell: Hama'nın görünümünü baştan sona özelleştirir ve tek tıkla varsayılana döndürür.
   Değişiklikler anında masaüstüne uygulanır; ayarlar kabuğun kendi kaydında (hama:v1) durur. */
(function () {
  'use strict';
  const CSS = `
.oms{display:flex;flex-direction:column;height:100%;background:var(--w-bg);color:var(--w-fg);font-size:14px}
.oms-top{display:flex;align-items:center;gap:12px;padding:14px 22px;border-bottom:1px solid var(--w-line);background:var(--w-bar);flex:none}
.oms-top b{font-size:16px;font-weight:600}.oms-top small{display:block;opacity:.7;font-size:12.5px;margin-top:1px}
.oms-top .sp{flex:1}
.oms-body{flex:1;overflow:auto;padding:18px 22px 26px;display:grid;grid-template-columns:repeat(auto-fit,minmax(360px,1fr));gap:14px;align-content:start}
.oms-card{background:var(--w-card);border:1px solid var(--w-line);border-radius:calc(var(--r) * 1.2);padding:16px 18px 10px}
.oms-card h3{margin:0 0 4px;font-size:14.5px;font-weight:600;display:flex;align-items:center;gap:8px}
.oms-card h3 svg{width:18px;height:18px;color:var(--btn)}
.oms-row{display:flex;align-items:center;gap:12px;padding:10px 0;border-top:1px solid color-mix(in srgb,var(--w-line) 70%,transparent);min-height:44px;flex-wrap:wrap}
.oms-card h3+.oms-row{border-top:0}
.oms-row>span:first-child{flex:1;min-width:130px}
.oms-row small{display:block;font-size:12px;opacity:.68;margin-top:1px;line-height:1.3}
.oms-row.off{opacity:.45;pointer-events:none}
.oms-sw{display:flex;gap:7px;flex-wrap:wrap;align-items:center}
.oms-dot{width:26px;height:26px;border-radius:50%;box-shadow:inset 0 0 0 1px rgba(0,0,0,.15);outline:1.5px solid transparent;outline-offset:2px;cursor:pointer;padding:0;position:relative}
.oms-dot.on{outline-color:var(--btn)}
.oms-dot.cus{background:conic-gradient(#E5484D,#F2C46B,#5EC489,#3AA8E0,#7B61E8,#D9467A,#E5484D)}
.oms-dot.cus input{position:absolute;inset:0;opacity:0;cursor:pointer;width:100%;height:100%;border:0;padding:0}
.oms-rng{display:flex;align-items:center;gap:10px;flex:1;min-width:180px;max-width:280px}
.oms-rng output{min-width:44px;text-align:right;font-variant-numeric:tabular-nums;font-size:13px;opacity:.85}
.oms-fonts{display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:8px;width:100%;padding-bottom:6px}
.oms-fonts button{border:1px solid var(--w-line);border-radius:var(--r-s,8px);padding:9px 10px;text-align:left;color:var(--w-fg);background:var(--w-field)}
.oms-fonts button b{display:block;font-size:20px;font-weight:500;line-height:1.1}.oms-fonts button small{font-size:11.5px;opacity:.75}
.oms-jelly{grid-column:1/-1}.oms-jelly.on{border-color:var(--btn);box-shadow:inset 0 0 0 1px var(--btn)}
.oms-jelly.on h3 svg{animation:omsJ 1.6s linear(0,0.039,0.142,0.286,0.453,0.624,0.786,0.93,1.047,1.135,1.194,1.226,1.233,1.222,1.197,1.162,1.123,1.083,1.045,1.013,0.986,0.966,0.953,0.947,0.946,0.949,0.955,0.963,0.973,0.982,0.991,0.998,1.004,1.008,1.011,1.013,1.013,1.012,1.01,1.008,1.006,1.004,1.002,1,0.999,0.998,0.997,0.997,1) infinite}
@keyframes omsJ{0%{scale:1.25 .75}60%,100%{scale:1}}
.oms-fonts button.on{border-color:var(--btn);box-shadow:inset 0 0 0 1px var(--btn);background:color-mix(in srgb,var(--btn) 12%,var(--w-card))}
`;
  let styled = false;
  const SV = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
  const IC = {
    renk: SV('<path d="M12 3a9 9 0 1 0 0 18c1.2 0 1.8-.8 1.8-1.7 0-1.3-1.3-1.6-1.3-2.8 0-1 .8-1.6 1.8-1.6H16a5 5 0 0 0 5-5C21 6.4 17 3 12 3z"/><circle cx="7.5" cy="11" r="1"/><circle cx="10" cy="7" r="1"/><circle cx="15" cy="7.5" r="1"/>'),
    cam: SV('<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8 15l7-7M8 11l3-3M12 16l4-4"/>'),
    pen: SV('<rect x="3.5" y="5" width="17" height="14" rx="2.5"/><path d="M3.5 9h17"/>'),
    raf: SV('<rect x="3" y="15" width="18" height="5" rx="2"/><path d="M7 17.5h.01M11 17.5h.01M15 17.5h.01"/><path d="M6 11V5h12v6"/>'),
    masa: SV('<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8M12 17v4M3 13l5-4 4 3 3-2 6 4"/>'),
    yazi: SV('<path d="M5 19l5.5-14h1L17 19M7.2 13.5h8.6"/><path d="M19 9v10"/>'),
    bas: SV('<rect x="4" y="4" width="6.5" height="6.5" rx="2"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="2"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="2"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="2"/>'),
    jole: SV('<path d="M5 15c0-4.4 3.1-9 7-9s7 4.6 7 9c0 2.2-1.6 3-3.5 3-1.3 0-2.1-.8-3.5-.8s-2.2.8-3.5.8C6.6 18 5 17.2 5 15z"/><path d="M9.5 10.5c.4-1 1.2-1.6 2-1.8"/>'),
    geri: SV('<path d="M4 12a8 8 0 1 0 2.4-5.7"/><path d="M4 4v5h5"/>'),
  };

  window.HamaApps = window.HamaApps || {};
  window.HamaApps.ohmyshell = function (host, UI) {
    if (!styled) { const s = document.createElement('style'); s.textContent = CSS; document.head.appendChild(s); styled = true; }
    const t = UI.t, esc = UI.esc, S = UI.shell;
    if (!S) { host.innerHTML = `<div class="splash"><p>${esc(t('Bu sürümde Oh my Shell çalışmıyor. Hama OS\'u güncelle.'))}</p></div>`; return; }
    const g = (k) => { const v = S.get(k); return v === undefined || v === null ? S.DEF[k] : v; };

    const seg = (key, opts, val) => `<span class="seg">${opts.map(([k, n]) => `<button class="${String(val === undefined ? g(key) : val) === String(k) ? 'on' : ''}" data-k="${key}" data-v="${k}">${esc(t(n))}</button>`).join('')}</span>`;
    const tog = (key) => `<button class="sw" data-tog="${key}" aria-pressed="${!!g(key)}" aria-label="${esc(t('Aç/kapat'))}"></button>`;
    const rng = (key, min, max, step, unit, val) => { const v = val === undefined ? +g(key) : val, pct = ((v - min) / (max - min)) * 100;
      return `<span class="oms-rng"><input type="range" data-r="${key}" data-u="${unit}" min="${min}" max="${max}" step="${step}" value="${v}" style="--v:${pct}%" aria-label="${esc(key)}"><output>${v}${unit}</output></span>`; };
    const row = (label, sub, ctl, off) => `<div class="oms-row${off ? ' off' : ''}"><span>${esc(t(label))}${sub ? `<small>${esc(t(sub))}</small>` : ''}</span>${ctl}</div>`;
    const card = (ic, title, rows) => `<section class="oms-card"><h3>${IC[ic]}${esc(t(title))}</h3>${rows.join('')}</section>`;
    const radNow = () => { const p = S.get('radPx'); return p !== null && p !== undefined && p !== '' ? +p : { keskin: 3, normal: 10, yuvarlak: 18 }[g('radius')] || 10; };

    function html() {
      const acc = g('accent'), accHex = g('accentHex');
      const accents = Object.entries(S.ACC).map(([k, a]) => `<button class="oms-dot${acc === k ? ' on' : ''}" data-acc="${k}" style="background:${a[1]}" title="${esc(t(a[0]))}" aria-label="${esc(t(a[0]))}"></button>`).join('')
        + `<label class="oms-dot cus${acc === 'ozel' ? ' on' : ''}" title="${esc(t('Özel renk'))}"${acc === 'ozel' && accHex ? ` style="background:${accHex}"` : ''}><input type="color" id="omsCol" value="${accHex || '#5A4672'}" aria-label="${esc(t('Özel renk'))}"></label>`;
      const clocks = Object.entries(S.CLK).map(([k, c]) => `<button class="oms-dot${g('clock') === k ? ' on' : ''}" data-clk="${k}" style="background:${c[1]}" title="${esc(t(c[0]))}" aria-label="${esc(t(c[0]))}"></button>`).join('');
      const glass = !!g('glass');
      const fonts = [['ubuntu', 'Ubuntu'], ['ubuntusans', 'Ubuntu Sans'], ['dejavu', 'DejaVu Sans'], ['liberation', 'Liberation Sans'], ['carlito', 'Carlito']]
        .map(([k, n]) => `<button class="${g('font') === k ? 'on' : ''}" data-k="font" data-v="${k}" style="font-family:${S.FONTS[k]},sans-serif"><b>Aa</b><small>${n}</small></button>`).join('');
      return `<div class="oms"><div class="oms-top"><span><b>Oh my Shell</b><small>${esc(t('Her şey anında uygulanır.'))}</small></span><span class="sp"></span>
        <button class="sbtn ghost" id="omsReset"><span style="display:inline-flex;width:16px;height:16px;vertical-align:-3px;margin-right:6px">${IC.geri}</span>${esc(t('Varsayılana döndür'))}</button></div>
        <div class="oms-body">
        <section class="oms-card oms-jelly${g('jelly') ? ' on' : ''}"><h3>${IC.jole}${esc(t('Jöle modu'))}</h3>
          ${row('Her şey yay gibi', 'Pencereler zıplayarak açılır, sürüklerken sallanır, kapanırken ezilir. Menüler, raf ve başlatıcı da esner. Biraz garip, çok akıcı.', tog('jelly'), g('anim') === false)}</section>
        ${card('renk', 'Renkler', [
          row('Tema', '', seg('theme', [['acik', 'Açık'], ['koyu', 'Koyu']])),
          row('Vurgu rengi', 'Butonlar, seçili öğeler ve ikonlar. Gökkuşağı düğmesiyle istediğin rengi seç.', `<span class="oms-sw">${accents}</span>`),
          row('İkonlara vurgu rengi', 'Sistem uygulamalarının ikonları vurgu rengine doğru boyanır', rng('icoTint', 0, 60, 1, '%')),
          row('Kilit ekranı saati', '', `<span class="oms-sw">${clocks}</span>`),
        ])}
        ${card('cam', 'Cam', [
          row('Her şey cam gibi', 'Raf, pencere başlıkları, başlatıcı, hızlı ayarlar ve paneller buzlu cam olur', tog('glass')),
          row('Camın yoğunluğu', 'Düşük değerde arkası daha çok görünür', rng('glassA', 20, 95, 1, '%'), !glass),
          row('Bulanıklık', '', rng('glassBlur', 0, 60, 1, 'px'), !glass),
        ])}
        ${card('pen', 'Pencereler', [
          row('Köşe yuvarlaklığı', 'Pencereler, menüler ve butonlar', rng('radPx', 0, 24, 1, 'px', radNow())),
          row('Gölge', '', seg('winShadow', [['yok', 'Yok'], ['hafif', 'Hafif'], ['normal', 'Normal'], ['guclu', 'Güçlü']])),
          row('Başlık çubuğu', '', seg('wtSlim', [['false', 'Normal'], ['true', 'İnce']], String(!!g('wtSlim')))),
          row('Başlık çubuğu vurgu renginde', '', tog('wtAccent')),
          row('İnce kenarlık', 'Pencerelerin etrafında belirgin bir çizgi', tog('winBorder')),
          row('Animasyonlar', '', tog('anim')),
        ])}
        ${card('raf', 'Raf', [
          row('Konum', '', seg('barPos', [['alt', 'Altta'], ['ust', 'Üstte']])),
          row('Renk', '', seg('barStyle', Object.entries(S.BARS))),
          row('Boyut', '', seg('barSize', [['kucuk', 'Küçük'], ['normal', 'Normal'], ['buyuk', 'Büyük']])),
          row('Uygulamalar', '', seg('barCenter', [['false', 'Solda'], ['true', 'Ortada']], String(!!g('barCenter')))),
          row('Saatin altında tarih', '', tog('barDate')),
        ])}
        ${card('bas', 'Başlatıcı', [
          row('İkon boyutu', '', seg('icoSize', [['kucuk', 'Küçük'], ['normal', 'Normal'], ['buyuk', 'Büyük']])),
          row('Uygulama adları', '', tog('lbl')),
          row('Uygulama ikonları', 'Başlatıcı ve raftaki Hama uygulamaları', seg('icoShape', [['daire', 'Daire'], ['kare', 'Yuvarlak kare']])),
        ])}
        ${card('masa', 'Masaüstü', [
          row('Duvar kağıdını karart', 'Açık renkli resimlerde ikonlar ve yazılar daha iyi okunur', rng('wallDim', 0, 80, 1, '%')),
          row('Duvar kağıdını bulanıklaştır', '', rng('wallBlur', 0, 30, 1, 'px')),
          row('Renk canlılığı', '0 siyah beyaz, 100 olduğu gibi, 200 daha canlı', rng('wallSat', 0, 200, 5, '%')),
        ])}
        ${card('yazi', 'Yazı ve saat', [
          `<div class="oms-row"><span>${esc(t('Yazı tipi'))}<small>${esc(t('Masaüstü, menüler ve Hama uygulamaları'))}</small></span><div class="oms-fonts">${fonts}</div></div>`,
          row('Saat', '', seg('h12', [['false', '24 saat'], ['true', '12 saat']], String(!!g('h12')))),
        ])}
        </div></div>`;
    }

    const sig = () => JSON.stringify(Object.keys(S.DEF).map((k) => S.get(k)));
    let drawn = '';
    function render() {
      const b = host.querySelector('.oms-body'), y = b ? b.scrollTop : 0;
      drawn = sig();
      host.innerHTML = html();
      host.querySelector('.oms-body').scrollTop = y;
    }

    const BOOL = new Set(['wtSlim', 'barCenter', 'h12']);
    host.addEventListener('click', async (e) => {
      const sb = e.target.closest('[data-k]');
      if (sb) { const k = sb.dataset.k; let v = sb.dataset.v; if (BOOL.has(k)) v = v === 'true'; S.set({ [k]: v }); render(); return; }
      const tg = e.target.closest('[data-tog]');
      if (tg) { const k = tg.dataset.tog; S.set({ [k]: !g(k) }); render(); return; }
      const ac = e.target.closest('[data-acc]');
      if (ac) { S.set({ accent: ac.dataset.acc }); render(); return; }
      const ck = e.target.closest('[data-clk]');
      if (ck) { S.set({ clock: ck.dataset.clk }); render(); return; }
      if (e.target.closest('#omsReset')) {
        const ok = await UI.confirm(t('Varsayılana döndürülsün mü?'), t('Renkler, cam, pencereler, raf, başlatıcı, masaüstü ve yazı tipi ilk haline döner. Duvar kağıdın ve uygulamaların değişmez.'), t('Varsayılana döndür'));
        if (ok) { S.reset(); render(); }
      }
    });
    // Kaydırıcılar: sürüklerken anında önizle, bırakınca kaydet
    host.addEventListener('input', (e) => {
      const r = e.target.closest('[data-r]');
      if (r) { const min = +r.min, max = +r.max, v = +r.value; r.style.setProperty('--v', ((v - min) / (max - min)) * 100 + '%'); r.nextElementSibling.textContent = v + r.dataset.u; S.preview({ [r.dataset.r]: v }); return; }
      if (e.target.id === 'omsCol') { const c = e.target.value; e.target.parentElement.style.background = c; S.preview({ accent: 'ozel', accentHex: c }); }
    });
    host.addEventListener('change', (e) => {
      const r = e.target.closest('[data-r]');
      if (r) { S.set({ [r.dataset.r]: +r.value }); return; }
      if (e.target.id === 'omsCol') { S.set({ accent: 'ozel', accentHex: e.target.value }); render(); }
    });
    // Ayarlar uygulamasında bir şey değişirse burası da güncel kalsın
    const win = host.closest('.win');
    if (win) win.addEventListener('pointerenter', () => { if (sig() !== drawn && !host.querySelector('input:focus')) render(); });
    render();
  };
})();
