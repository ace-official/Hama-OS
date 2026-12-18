/* Hologram: canlı 3D duvar kağıtları. Sahneler ve çizim motoru shell/holo.js'te (kabuk da masaüstü için aynısını kullanır).
   Bu pencere: büyük canlı önizleme, sahne seçimi, renk/derinlik/hız ayarları; "Duvar kağıdı yap" seçilen sahneyi masaüstüne koyar.
   Ayarlar (renk, derinlik, hız) masaüstündeki sahneye de hemen uygulanır. */
(function () {
  'use strict';
  const CSS = `
.hg{height:100%;width:100%;min-width:0;display:flex;flex-direction:column;background:var(--w-bg);color:var(--w-fg);font-size:14px;overflow:auto;scrollbar-width:thin;container-type:inline-size}
.hg-in{width:100%;max-width:980px;margin:0 auto;padding:18px 22px 22px;display:flex;flex-direction:column;gap:16px}
.hg-stage{position:relative;border-radius:16px;overflow:hidden;background:#000;aspect-ratio:16/9;max-height:40vh;box-shadow:0 8px 28px rgba(0,0,0,.22)}
.hg-stage canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
.hg-cap{position:absolute;left:14px;bottom:12px;display:flex;align-items:center;gap:8px;color:#fff;font-size:15px;font-weight:500;text-shadow:0 1px 8px rgba(0,0,0,.5);pointer-events:none}
.hg-badge{font-size:12px;font-weight:400;padding:3px 10px;border-radius:12px;background:rgba(255,255,255,.18);backdrop-filter:blur(8px);text-shadow:none}
.hg-err{position:absolute;inset:0;display:grid;place-items:center;color:#fff;opacity:.8;font-size:13.5px;padding:20px;text-align:center}
.hg-scenes{display:grid;grid-template-columns:repeat(4,1fr);gap:10px}
.hg-sc{border:0;padding:0;background:none;color:inherit;font:inherit;cursor:pointer;text-align:left;display:flex;flex-direction:column;gap:6px}
.hg-th{aspect-ratio:16/9;border-radius:11px;overflow:hidden;background:var(--w-card) center/cover no-repeat;outline:2px solid transparent;outline-offset:2px;transition:outline-color .15s,transform .15s}
.hg-sc:hover .hg-th{transform:translateY(-1px)}
.hg-sc.on .hg-th{outline-color:var(--fill)}
.hg-sc span{font-size:13px;padding-left:2px;display:flex;align-items:center;gap:6px}
.hg-sc span i{width:7px;height:7px;border-radius:50%;background:var(--fill);display:none}.hg-sc.live span i{display:inline-block}
.hg-card{border-radius:14px;background:var(--w-card);overflow:hidden}
.hg-row{display:flex;align-items:center;gap:12px;padding:12px 16px;min-height:52px}.hg-row+.hg-row{border-top:1px solid var(--w-line)}
.hg-row .tx{flex:1;min-width:0}.hg-row small{display:block;opacity:.66;font-size:12.5px;margin-top:2px}
.hg-seg{display:inline-flex;background:var(--w-field);border-radius:10px;padding:3px;gap:2px;flex:none}
.hg-seg button{height:30px;padding:0 12px;border-radius:8px;border:0;background:none;color:inherit;font:inherit;font-size:13px;cursor:pointer;opacity:.8}
.hg-seg button.on{background:var(--w-card);opacity:1;box-shadow:0 1px 3px rgba(0,0,0,.12)}
.hg-act{display:flex;gap:10px;align-items:center;flex-wrap:wrap}
.hg-btn{height:38px;padding:0 20px;border-radius:19px;border:0;background:var(--fill);color:var(--fill-fg);font:inherit;font-size:14px;cursor:pointer}
.hg-btn.gh{background:var(--w-field);color:inherit}.hg-btn:disabled{opacity:.55;cursor:default}
.hg-note{font-size:12.5px;opacity:.62;line-height:1.45}
@container (max-width:620px){.hg-scenes{grid-template-columns:repeat(2,1fr)}.hg-in{padding:14px}}`;

  // Sahne küçük resimleri pencereler arasında saklanır (renk ayarı değişince yeniden çizilir)
  const THUMBS = { key: '', urls: {} };

  window.HamaApps = window.HamaApps || {};
  window.HamaApps.hologram = async function (host, UI) {
    if (!document.getElementById('hg-css')) { const s = document.createElement('style'); s.id = 'hg-css'; s.textContent = CSS; document.head.appendChild(s); }
    const t = UI.t, esc = UI.esc, HL = UI.holo;
    const root = document.createElement('div'); root.className = 'hg'; host.innerHTML = ''; host.appendChild(root);
    if (!HL) { root.innerHTML = `<div class="hg-in"><p class="hg-note">${esc(t('Hologram yalnızca Hama OS üzerinde çalışır.'))}</p></div>`; return; }
    try { await UI.lib('lib/three-bundle.js'); await UI.lib('holo.js'); } catch { /* aşağıda gösterilir */ }
    const HH = window.HamaHolo;
    const SPEEDS = [[.5, 'Yavaş'], [1, 'Normal'], [1.7, 'Hızlı']];
    let o = HL.get(), sel = (o.on && o.scene) || o.scene || 'kristal';
    const optsFor = (scene) => ({ scene, acc: o.acc ? HL.acc() : null, motion: o.motion !== false, speed: o.speed || 1, q: 1, fps: 60 });

    root.innerHTML = `<div class="hg-in">
      <div class="hg-stage"><canvas></canvas><div class="hg-cap"><span class="nm notr"></span><span class="hg-badge" hidden>${esc(t('Masaüstünde'))}</span></div></div>
      <div class="hg-scenes" role="listbox" aria-label="${esc(t('Sahneler'))}"></div>
      <div class="hg-act"><button class="hg-btn" data-a="set"></button><button class="hg-btn gh" data-a="off" hidden>${esc(t('Hologram\'ı kapat'))}</button></div>
      <div class="hg-card">
        <div class="hg-row"><div class="tx">${esc(t('Renkler'))}<small>${esc(t('Vurgu rengi seçilirse sahne sistem rengine uyar.'))}</small></div>
          <div class="hg-seg" data-g="acc"><button data-v="0">${esc(t('Sahnenin'))}</button><button data-v="1">${esc(t('Vurgu rengi'))}</button></div></div>
        <div class="hg-row"><div class="tx">${esc(t('Fareyle derinlik'))}<small>${esc(t('Fare hareket edince sahne hafifçe kayar.'))}</small></div>
          <button class="sw" data-a="motion" aria-label="${esc(t('Aç/kapat'))}"></button></div>
        <div class="hg-row"><div class="tx">${esc(t('Hız'))}</div>
          <div class="hg-seg" data-g="speed">${SPEEDS.map(([v, n]) => `<button data-v="${v}">${esc(t(n))}</button>`).join('')}</div></div>
      </div>
      <p class="hg-note">${esc(t('Bir pencere ekranı kaplayınca, ekran kilitliyken ve pil tasarrufunda sahne durur; pil harcamaz.'))}</p>
    </div>`;
    const stage = root.querySelector('.hg-stage'), cv = stage.querySelector('canvas'), list = root.querySelector('.hg-scenes');

    if (!HH) { stage.insertAdjacentHTML('beforeend', `<div class="hg-err">${esc(t('3D kütüphanesi yüklenemedi.'))}</div>`); return; }
    let eng = null;
    try { eng = HH.engine(cv, optsFor(sel)); } catch { stage.insertAdjacentHTML('beforeend', `<div class="hg-err">${esc(t('Bu bilgisayarda 3D çizim başlatılamadı.'))}</div>`); }

    // Küçük resimler: tek bir küçük tuvalde sırayla çizilir
    async function thumbs() {
      const key = o.acc ? 'acc:' + HL.acc() : 'def';
      if (THUMBS.key !== key) {
        THUMBS.key = key; THUMBS.urls = {};
        const c = document.createElement('canvas'); c.width = 384; c.height = 216;
        let te = null; try { te = HH.engine(c, { scene: HH.SCENES[0].id, acc: o.acc ? HL.acc() : null, q: 1, motion: false }); } catch { /* */ }
        if (te) { for (const s of HH.SCENES) { te.set({ scene: s.id }); THUMBS.urls[s.id] = te.still('image/jpeg', .82); await new Promise((r) => setTimeout(r, 0)); } te.dispose(); }
      }
      list.querySelectorAll('.hg-th').forEach((d) => { const u = THUMBS.urls[d.dataset.s]; d.style.backgroundImage = u ? `url("${u}")` : ''; d.style.backgroundColor = (HH.SCENES.find((s) => s.id === d.dataset.s) || {}).bg || ''; });
    }
    function render() {
      o = HL.get();
      const live = o.on ? o.scene : null;
      list.innerHTML = HH.SCENES.map((s) => `<button class="hg-sc ${s.id === sel ? 'on' : ''} ${s.id === live ? 'live' : ''}" data-s="${s.id}" role="option" aria-selected="${s.id === sel}">
        <div class="hg-th" data-s="${s.id}"></div><span><i></i>${esc(t(s.n))}</span></button>`).join('');
      stage.querySelector('.nm').textContent = t((HH.SCENES.find((s) => s.id === sel) || {}).n || '');
      stage.querySelector('.hg-badge').hidden = sel !== live;
      const setB = root.querySelector('[data-a="set"]');
      setB.textContent = sel === live ? t('Masaüstünde') : t('Duvar kağıdı yap'); setB.disabled = sel === live;
      root.querySelector('[data-a="off"]').hidden = !o.on;
      root.querySelector('[data-a="motion"]').setAttribute('aria-pressed', String(o.motion !== false));
      root.querySelectorAll('[data-g="acc"] button').forEach((b) => b.classList.toggle('on', (b.dataset.v === '1') === !!o.acc));
      root.querySelectorAll('[data-g="speed"] button').forEach((b) => b.classList.toggle('on', +b.dataset.v === (o.speed || 1)));
      thumbs();
    }
    const apply = (p) => { HL.set(p); o = HL.get(); if (eng) eng.set(optsFor(sel)); render(); };

    root.addEventListener('click', (e) => {
      const sc = e.target.closest('.hg-sc');
      if (sc) { sel = sc.dataset.s; if (eng) eng.set({ scene: sel }); render(); return; }
      const g = e.target.closest('.hg-seg button');
      if (g) { const k = g.parentElement.dataset.g; apply(k === 'acc' ? { acc: g.dataset.v === '1' } : { speed: +g.dataset.v }); return; }
      const a = e.target.closest('[data-a]'); if (!a) return;
      if (a.dataset.a === 'set') { apply({ on: true, scene: sel }); UI.hint(t('Duvar kağıdı değişti')); }
      else if (a.dataset.a === 'off') { apply({ on: false }); }
      else if (a.dataset.a === 'motion') apply({ motion: o.motion === false });
    });
    stage.addEventListener('pointermove', (e) => { if (!eng) return; const r = stage.getBoundingClientRect(); eng.pointer((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height); });
    stage.addEventListener('pointerleave', () => { if (eng) eng.pointer(.5, .5); });

    // Önizleme yalnızca pencere görünürken oynar
    const win = host.closest('.win');
    const vis = () => !!eng && !document.hidden && !(win && win.classList.contains('min')) && stage.offsetWidth > 0;
    const vt = setInterval(() => { if (!eng) return; const v = vis(); if (v && !eng.playing) eng.play(); else if (!v && eng.playing) eng.pause(); }, 500);
    UI.onClose(() => { clearInterval(vt); if (eng) eng.dispose(); eng = null; });
    UI.api({ refresh: () => { o = HL.get(); if (eng) eng.set(optsFor(sel)); render(); } });
    render(); if (eng) eng.play();
  };
})();
