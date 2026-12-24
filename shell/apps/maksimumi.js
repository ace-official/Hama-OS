/* Maksimumi: 3D model görüntüleyici. glTF/GLB, OBJ(+MTL), STL, PLY, FBX, 3MF, DAE.
   Dosyalar Hama'nın dosya köprüsünden okunur; aynı klasördeki dokular ve .bin parçaları
   blob adreslerine çevrilerek yükleyicilere verilir. */
(function () {
  'use strict';
  const CSS = `
body.tablet .mx-ib{height:44px;min-width:44px}body.tablet .mx-tabs button{padding:11px 4px;font-size:13.5px}body.tablet .mx-views button{width:44px;height:40px}body.tablet .mx-anim button{width:44px;height:44px}
.mxv{display:grid;grid-template-rows:auto 1fr;height:100%;background:var(--w-bg);color:var(--w-fg);font-size:13.5px;outline:none}
.mx-top{display:flex;align-items:center;gap:4px;padding:8px 12px;background:var(--w-bar);border-bottom:1px solid var(--w-line);flex-wrap:wrap}
.mx-top .sp{flex:1}.mx-top .sep{width:1px;height:22px;background:var(--w-line);margin:0 5px}
.mx-ib{height:34px;min-width:34px;padding:0 8px;border-radius:8px;display:inline-flex;align-items:center;justify-content:center;gap:6px;color:var(--w-fg)}
.mx-ib:hover:not(:disabled){background:var(--w-field)}.mx-ib:disabled{opacity:.35;cursor:default}.mx-ib svg{width:18px;height:18px;flex:none}
.mx-ib.on{background:var(--btn);color:var(--btn-fg)}
.mx-body{display:grid;grid-template-columns:1fr 290px;min-height:0}
.mx-body.nopanel{grid-template-columns:1fr 0}
.mx-stage{position:relative;overflow:hidden;min-width:0;background:#1b1826}
.mx-stage canvas{position:absolute;inset:0;width:100%;height:100%;display:block;outline:none}
.mx-empty{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;text-align:center;padding:30px;color:#f1eef8}
.mx-empty .big{width:64px;height:64px;display:grid;place-items:center;opacity:.45}
.mx-empty .big svg{width:56px;height:56px}.mx-empty b{font-size:19px;font-weight:500}.mx-empty p{margin:0;opacity:.75;max-width:420px;line-height:1.5}.mx-empty .row{display:flex;gap:10px}
.mx-empty .sbtn.ghost{color:#f1eef8;border-color:rgba(255,255,255,.3)}
.mx-msg{position:absolute;left:50%;top:16px;transform:translateX(-50%);background:rgba(20,16,32,.82);color:#fff;padding:8px 16px;border-radius:var(--r);font-size:12.5px;backdrop-filter:blur(8px);display:flex;gap:10px;align-items:center}
.mx-msg i{display:block;width:120px;height:4px;border-radius:2px;background:rgba(255,255,255,.2);overflow:hidden}.mx-msg i b{display:block;height:100%;background:#fff;width:0;transition:width .2s}
.mx-views{position:absolute;right:12px;top:12px;display:flex;flex-direction:column;gap:4px;background:rgba(20,16,32,.6);backdrop-filter:blur(8px);padding:5px;border-radius:10px}
.mx-views button{width:34px;height:30px;border-radius:7px;color:#fff;font-size:11.5px;font-weight:500}.mx-views button:hover{background:rgba(255,255,255,.15)}
.mx-anim{position:absolute;left:12px;right:12px;bottom:12px;display:flex;align-items:center;gap:10px;background:rgba(20,16,32,.72);backdrop-filter:blur(8px);color:#fff;padding:7px 12px;border-radius:10px}
.mx-anim button{width:32px;height:32px;border-radius:8px;display:grid;place-items:center;color:#fff}.mx-anim button:hover{background:rgba(255,255,255,.15)}.mx-anim button svg{width:18px;height:18px}
.mx-anim input[type=range]{flex:1}.mx-anim select{background:rgba(255,255,255,.12);color:#fff;border:0;border-radius:7px;padding:5px 8px;max-width:170px}
.mx-anim select option{color:#000}.mx-anim span{font-variant-numeric:tabular-nums;font-size:12px;opacity:.85;min-width:74px;text-align:right}
.mx-meas{position:absolute;pointer-events:none;background:#FFD60A;color:#1b1826;font-weight:500;font-size:12px;padding:3px 8px;border-radius:10px;transform:translate(-50%,-140%);white-space:nowrap}
.mx-tip{position:absolute;left:12px;top:12px;background:rgba(20,16,32,.72);color:#fff;padding:7px 12px;border-radius:10px;font-size:12.5px;max-width:60%}
.mx-panel{border-left:1px solid var(--w-line);background:var(--w-card);display:flex;flex-direction:column;min-height:0;overflow:hidden}
.mx-tabs{display:flex;gap:2px;padding:8px 10px;border-bottom:1px solid var(--w-line)}
.mx-tabs button{flex:1;padding:7px 4px;border-radius:7px;font-size:12.5px;opacity:.75}.mx-tabs button.on{background:var(--w-field);opacity:1;font-weight:500}
.mx-pb{flex:1;overflow:auto;padding:8px 14px 16px}
.mx-pb h4{margin:14px 0 6px;font-size:13px;font-weight:500;opacity:.7}
.mx-kv{display:grid;grid-template-columns:auto 1fr;gap:6px 12px;font-size:13px}.mx-kv dt{opacity:.65}.mx-kv dd{margin:0;text-align:right;font-variant-numeric:tabular-nums;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.mx-seg{display:flex;gap:4px;flex-wrap:wrap}.mx-seg button{padding:6px 10px;border-radius:8px;background:var(--w-bg);font-size:12.5px}.mx-seg button.on{background:var(--btn);color:var(--btn-fg)}
.mx-sl{display:grid;grid-template-columns:1fr 46px;gap:2px 8px;align-items:center;margin:8px 0}.mx-sl output{text-align:right;font-size:12px;opacity:.75}.mx-sl input{grid-column:1/3;width:100%}
.mx-chk{display:flex;align-items:center;gap:8px;margin:7px 0}
.mx-parts{display:flex;flex-direction:column;gap:2px;margin-top:6px}
.mx-parts>div{display:grid;grid-template-columns:22px 1fr auto;gap:6px;align-items:center;padding:5px 6px;border-radius:7px;cursor:pointer;font-size:12.5px}
.mx-parts>div:hover{background:var(--w-field)}.mx-parts>div.on{background:color-mix(in srgb,var(--btn) 18%,transparent)}.mx-parts>div.off{opacity:.45}
.mx-parts .dot{width:14px;height:14px;border-radius:4px;border:1px solid rgba(0,0,0,.15)}
.mx-parts .nm{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.mx-parts small{opacity:.55;font-variant-numeric:tabular-nums}
.mx-search{width:100%;margin:4px 0 6px}
`;
  const SV = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
  const IC = {
    open: SV('<path d="M4 7a2 2 0 0 1 2-2h4l2 2h6a2 2 0 0 1 2 2v1"/><path d="M4 7v10a2 2 0 0 0 2 2h11l3-8H8l-3 8"/>'),
    cube: SV('<path d="m12 2 9 5v10l-9 5-9-5V7z"/><path d="m3 7 9 5 9-5M12 12v10"/>'),
    fit: SV('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>'),
    rotate: SV('<path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/>'),
    grid: SV('<path d="M3 3h18v18H3zM3 9h18M3 15h18M9 3v18M15 3v18"/>'),
    wire: SV('<path d="m12 2 9 5v10l-9 5-9-5V7z"/><path d="m3 7 18 10M21 7 3 17M12 2v20"/>'),
    cut: SV('<path d="M3 12h18"/><path d="M6 5h12v4H6zM6 15h12v4H6z" opacity=".5"/>'),
    ruler: SV('<path d="m3 17 14-14 4 4L7 21z"/><path d="m7 13 2 2M10 10l2 2M13 7l2 2"/>'),
    camera: SV('<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>'),
    panel: SV('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M15 4v16"/>'),
    play: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 4.5v15l13-7.5z"/></svg>',
    pause: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M6 4h4v16H6zM14 4h4v16h-4z"/></svg>',
    eye: SV('<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'),
    eyeoff: SV('<path d="M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3 3.9M6.6 6.6A17 17 0 0 0 2 12s3.5 7 10 7a9.7 9.7 0 0 0 4.4-1"/>'),
  };
  const EXT = ['glb', 'gltf', 'obj', 'stl', 'ply', 'fbx', '3mf', 'dae'];
  const FMT = { glb: 'glTF (ikili)', gltf: 'glTF', obj: 'Wavefront OBJ', stl: 'STL', ply: 'PLY', fbx: 'FBX', '3mf': '3MF', dae: 'Collada' };
  const MIME = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', bmp: 'image/bmp', tga: 'image/x-tga', ktx2: 'image/ktx2', bin: 'application/octet-stream' };
  const BG = { dark: ['#1b1826', '#2a2540'], light: ['#eef0f5', '#d9dce6'], studio: ['#3a3d45', '#15161a'], black: ['#000000', '#000000'], white: ['#ffffff', '#ffffff'] };
  let styled = false;
  const fmtN = (n) => (n >= 1e6 ? (n / 1e6).toFixed(n >= 1e7 ? 0 : 1) + ' M' : n >= 1e4 ? (n / 1e3).toFixed(0) + ' B' : String(n));
  const fmtSize = (b) => (b > 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB');
  const fmtLen = (v) => { const a = Math.abs(v); return a >= 100 ? v.toFixed(0) : a >= 10 ? v.toFixed(1) : a >= 1 ? v.toFixed(2) : v.toFixed(3); };
  const ab = (u8) => u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength);

  window.HamaApps = window.HamaApps || {};
  window.HamaApps.maksimumi = function (host, UI, file) {
    if (!styled) { const s = document.createElement('style'); s.textContent = CSS; document.head.appendChild(s); styled = true; }
    const { H, t, esc } = UI;
    const X = window.HAMA3D;
    host.innerHTML = `<div class="mxv" tabindex="0">
      <div class="mx-top">
        <button class="mx-ib" data-a="open" title="${t('Model aç')} (Ctrl+O)">${IC.open}<span>${t('Aç')}</span></button>
        <button class="mx-ib" data-a="sample" title="${t('Örnek sahne')}">${IC.cube}<span>${t('Örnek')}</span></button>
        <span class="sep"></span>
        <button class="mx-ib" data-a="fit" title="${t('Modele odaklan')} (F)" aria-label="${t('Modele odaklan')}">${IC.fit}</button>
        <button class="mx-ib" data-a="spin" title="${t('Otomatik döndür')} (R)" aria-label="${t('Otomatik döndür')}">${IC.rotate}</button>
        <button class="mx-ib" data-a="grid" title="${t('Zemin ızgarası')} (G)" aria-label="${t('Zemin ızgarası')}">${IC.grid}</button>
        <button class="mx-ib" data-a="wire" title="${t('Tel kafes')} (W)" aria-label="${t('Tel kafes')}">${IC.wire}</button>
        <button class="mx-ib" data-a="section" title="${t('Kesit')} (K)" aria-label="${t('Kesit')}">${IC.cut}</button>
        <button class="mx-ib" data-a="measure" title="${t('Ölç')} (M)" aria-label="${t('Ölç')}">${IC.ruler}</button>
        <span class="sp"></span>
        <button class="mx-ib" data-a="shot" title="${t('Görüntüyü kaydet')}">${IC.camera}<span>${t('Görüntü al')}</span></button>
        <button class="mx-ib on" data-a="panel" title="${t('Yan panel')}" aria-label="${t('Yan panel')}">${IC.panel}</button>
      </div>
      <div class="mx-body"><div class="mx-stage">
        <div class="mx-empty"><span class="big">${IC.cube}</span><b>${t('Bir 3D model aç')}</b><p>${t('glTF, GLB, OBJ, STL, PLY, FBX, 3MF ve DAE dosyalarını açar. Döndür, yakınlaştır, kesit al, ölç.')}</p><div class="row"><button class="sbtn" data-a="open">${t('Model aç')}</button><button class="sbtn ghost" data-a="sample">${t('Örnek sahneyi göster')}</button></div></div>
        <div class="mx-views" hidden>${[['front', 'Ön'], ['back', 'Arka'], ['left', 'Sol'], ['right', 'Sağ'], ['top', 'Üst'], ['iso', '3B']].map(([k, n]) => `<button data-v="${k}" title="${t(n)}">${t(n)}</button>`).join('')}</div>
        <div class="mx-anim" hidden><button data-a="play" aria-label="${t('Oynat')}">${IC.play}</button><select data-clip aria-label="${t('Animasyon')}"></select><input type="range" min="0" max="1000" value="0" data-time aria-label="${t('Zaman')}"><span class="notr" data-tl>0:00</span><select data-speed aria-label="${t('Hız')}"><option value="0.25">0.25×</option><option value="0.5">0.5×</option><option value="1" selected>1×</option><option value="2">2×</option></select></div>
        <div class="mx-msg" hidden><span></span><i><b></b></i></div>
      </div><aside class="mx-panel"><div class="mx-tabs">${[['info', 'Bilgi'], ['view', 'Görünüm'], ['parts', 'Parçalar']].map(([k, n]) => `<button data-tab="${k}">${t(n)}</button>`).join('')}</div><div class="mx-pb"></div></aside></div></div>`;
    const root = host.querySelector('.mxv'), stage = host.querySelector('.mx-stage'), body = host.querySelector('.mx-body'), pb = host.querySelector('.mx-pb');
    const empty = host.querySelector('.mx-empty'), msgEl = host.querySelector('.mx-msg'), viewsEl = host.querySelector('.mx-views'), animEl = host.querySelector('.mx-anim');
    const msg = (m, p) => { msgEl.hidden = !m; msgEl.querySelector('span').textContent = m || ''; const i = msgEl.querySelector('i'); i.style.display = p == null ? 'none' : ''; if (p != null) i.firstChild.style.width = Math.round(p * 100) + '%'; };
    const btn = (a) => host.querySelector(`[data-a="${a}"]`);
    // Kaydırıcıların dolu kısmı (sistem teması --v değişkenini kullanır)
    const fillR = (r) => { const mn = +r.min || 0, mx = r.max === '' ? 100 : +r.max; r.style.setProperty('--v', ((+r.value - mn) / ((mx - mn) || 1)) * 100 + '%'); };
    const fillAll = () => host.querySelectorAll('input[type=range]').forEach(fillR);
    host.addEventListener('input', (e) => { if (e.target.type === 'range') fillR(e.target); }, true);
    new MutationObserver(fillAll).observe(host, { childList: true, subtree: true });

    if (!X || !X.THREE) { empty.querySelector('p').textContent = t('3D kütüphanesi yüklenemedi.'); return; }
    const T = X.THREE;
    let renderer;
    try { renderer = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: false, powerPreference: 'high-performance' }); }
    catch (e) { empty.querySelector('b').textContent = t('3D görüntüleme başlatılamadı'); empty.querySelector('p').textContent = t('Ekran kartı sürücüsü WebGL desteklemiyor olabilir.'); empty.querySelector('.row').hidden = true; return; }
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.outputColorSpace = T.SRGBColorSpace; renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 1;
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap; renderer.localClippingEnabled = true;
    stage.prepend(renderer.domElement); renderer.domElement.tabIndex = -1;

    const scene = new T.Scene();
    const pmrem = new T.PMREMGenerator(renderer); const envTex = pmrem.fromScene(new X.RoomEnvironment(), 0.04).texture; scene.environment = envTex;
    const camera = new T.PerspectiveCamera(45, 1, 0.01, 1000); camera.position.set(3, 2, 4);
    const controls = new X.OrbitControls(camera, renderer.domElement); controls.enableDamping = true; controls.dampingFactor = 0.08; controls.screenSpacePanning = true; controls.autoRotateSpeed = 1.6;
    const hemi = new T.HemisphereLight(0xffffff, 0x444455, 0.35); scene.add(hemi);
    const sun = new T.DirectionalLight(0xffffff, 1.6); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02; scene.add(sun, sun.target);
    const ground = new T.Mesh(new T.PlaneGeometry(1, 1), new T.ShadowMaterial({ opacity: 0.28 })); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
    let grid = null, bgTex = null;
    const clipPlane = new T.Plane(new T.Vector3(0, -1, 0), 0);

    // ---------- Durum ----------
    let model = null, info = null, mixer = null, clips = [], action = null, playing = false, name = '';
    let opt = { spin: false, grid: true, wire: false, mode: 'normal', bg: 'dark', light: 'studio', exposure: 1, shadow: true, up: 'y', section: false, axis: 'y', cut: 1, flip: false };
    let tab = 'info', size = 1, center = new T.Vector3(), bbox = new T.Box3(), selected = null, selHelper = null, measuring = false, measPts = [], measObj = null;
    const origMats = new Map();
    let need = true; const req = () => { need = true; };
    controls.addEventListener('change', req);

    function setBg() {
      const [a, b] = BG[opt.bg] || BG.dark;
      if (bgTex) bgTex.dispose();
      const c = document.createElement('canvas'); c.width = 2; c.height = 256; const x = c.getContext('2d'); const g = x.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, a); g.addColorStop(1, b); x.fillStyle = g; x.fillRect(0, 0, 2, 256);
      bgTex = new T.CanvasTexture(c); bgTex.colorSpace = T.SRGBColorSpace; scene.background = bgTex; stage.style.background = b;
      const light = opt.bg === 'light' || opt.bg === 'white'; ground.material.opacity = light ? 0.22 : 0.4;
      if (grid) { grid.material.opacity = light ? 0.35 : 0.22; }
      empty.style.color = light ? '#1b1826' : '#f1eef8'; req();
    }
    function setLight() {
      const L = { studio: [1, 1.6, 0xffffff, 0.35], day: [0.8, 2.6, 0xfff1dc, 0.5], soft: [1.3, 0.6, 0xffffff, 0.6], night: [0.25, 0.9, 0x9fb5ff, 0.15] }[opt.light];
      scene.environmentIntensity = L[0]; sun.intensity = L[1]; sun.color.setHex(L[2]); hemi.intensity = L[3]; renderer.toneMappingExposure = opt.exposure; req();
    }
    function setGrid() {
      if (grid) { scene.remove(grid); grid.geometry.dispose(); grid.material.dispose(); grid = null; }
      if (!opt.grid || !model) { req(); return; }
      const cell = Math.pow(10, Math.round(Math.log10(size / 5))); const div = Math.max(4, Math.min(60, Math.ceil((size * 3) / cell / 2) * 2));
      grid = new T.GridHelper(div * cell, div, 0x8888aa, 0x8888aa); grid.material.transparent = true; grid.material.depthWrite = false;
      grid.position.set(center.x, bbox.min.y - size * 0.0005, center.z); scene.add(grid); setBg();
    }

    // ---------- Dosya okuma ----------
    const dirOf = (p) => p.slice(0, p.lastIndexOf('/'));
    // Aynı klasördeki (ve textures/ alt klasöründeki) dokular ve .bin dosyaları -> blob adresleri
    async function siblingMap(p, need) {
      const map = new Map(), urls = []; const dir = dirOf(p); let total = 0;
      const add = async (rel, full) => {
        const ext = rel.split('.').pop().toLowerCase(); if (!MIME[ext]) return;
        const data = await H.fsRead(full, 'binary').catch(() => null); if (!data) return; total += data.byteLength; if (total > 300e6) return;
        const u = URL.createObjectURL(new Blob([data], { type: MIME[ext] })); urls.push(u); map.set(rel.toLowerCase(), u); if (!map.has(rel.split('/').pop().toLowerCase())) map.set(rel.split('/').pop().toLowerCase(), u);
      };
      if (!need) return { map, urls };
      const ls = await H.fsList(dir).catch(() => null); if (!ls || !ls.items) return { map, urls };
      const wanted = (n) => !need.size || need.has(n.toLowerCase()) || need.has('*');
      for (const it of ls.items.slice(0, 400)) {
        if (!it.dir && wanted(it.name)) await add(it.name, dir + '/' + it.name);
        if (it.dir && /^(textures?|tex|maps|images?)$/i.test(it.name)) { const sub = await H.fsList(dir + '/' + it.name).catch(() => null); for (const s of (sub && sub.items) || []) if (!s.dir && wanted(s.name)) await add(it.name + '/' + s.name, dir + '/' + it.name + '/' + s.name); }
      }
      return { map, urls };
    }
    function managerFor(map) {
      const m = new T.LoadingManager();
      m.setURLModifier((u) => {
        if (/^(data|blob):/.test(u)) return u;
        let k = u; try { k = decodeURIComponent(u); } catch { /* */ }
        k = k.replace(/\\/g, '/').replace(/^\.\//, '').toLowerCase();
        return map.get(k) || map.get(k.split('/').pop()) || u;
      });
      return m;
    }
    function texNames(text, re) { const s = new Set(); let m; while ((m = re.exec(text))) { const n = m[1].trim().replace(/\\/g, '/'); s.add(n.toLowerCase()); s.add(n.split('/').pop().toLowerCase()); } return s; }

    async function load(p) {
      const ext = p.split('.').pop().toLowerCase();
      if (!EXT.includes(ext)) { UI.errBox(t('Bu dosya açılamıyor'), t('Desteklenen biçimler: glTF, GLB, OBJ, STL, PLY, FBX, 3MF, DAE.')); return; }
      opt.up = ext === 'stl' || ext === '3mf' ? 'z' : 'y';
      msg(t('Model okunuyor…'), 0.1);
      const textual = ext === 'gltf' || ext === 'obj' || ext === 'dae';
      let raw = await H.fsRead(p, 'binary').catch(() => null);
      if (!raw) { msg(''); UI.errBox(t('Model açılamadı'), t('Dosya okunamadı ya da çok büyük (en fazla 100 MB).')); return; }
      const bytes = raw.byteLength; const text = textual ? new TextDecoder().decode(raw) : null;
      let sib = { map: new Map(), urls: [] };
      try {
        msg(t('Dokular aranıyor…'), 0.3);
        if (ext === 'gltf') { const j = JSON.parse(text); const need = new Set(); [...(j.buffers || []), ...(j.images || [])].forEach((b) => { if (b.uri && !/^data:/.test(b.uri)) { let u = b.uri; try { u = decodeURIComponent(u); } catch { /* */ } need.add(u.toLowerCase()); need.add(u.split('/').pop().toLowerCase()); } }); if (need.size) sib = await siblingMap(p, need); }
        else if (ext === 'obj') { const mtl = [...text.matchAll(/^mtllib\s+(.+)$/gm)].map((m) => m[1].trim()); if (mtl.length) sib = await siblingMap(p, new Set(['*'])); }
        else if (ext === 'fbx' || ext === 'dae') sib = await siblingMap(p, new Set(['*']));
        msg(t('Model hazırlanıyor…'), 0.6); await new Promise((r) => setTimeout(r, 20));
        const mgr = managerFor(sib.map); let obj = null, anims = [];
        if (ext === 'glb' || ext === 'gltf') {
          const g = await new Promise((res, rej) => new X.GLTFLoader(mgr).parse(ext === 'glb' ? ab(raw) : text, '', res, rej)); obj = g.scene || g.scenes[0]; anims = g.animations || [];
        } else if (ext === 'obj') {
          const loader = new X.OBJLoader(mgr); const mname = (text.match(/^mtllib\s+(.+)$/m) || [])[1];
          if (mname) {
            const mfull = dirOf(p) + '/' + mname.trim().replace(/\\/g, '/'); const mt = await H.fsRead(mfull, 'text').catch(() => null);
            if (mt) { const ml = new X.MTLLoader(mgr); ml.setResourcePath(''); const mc = ml.parse(mt, ''); mc.preload(); loader.setMaterials(mc); }
          }
          obj = loader.parse(text);
        } else if (ext === 'stl' || ext === 'ply') {
          const geo = (ext === 'stl' ? new X.STLLoader() : new X.PLYLoader()).parse(ab(raw)); if (ext === 'stl' || !geo.attributes.normal) geo.computeVertexNormals();
          const vc = !!(geo.attributes.color || geo.hasColors); const mat = new T.MeshStandardMaterial({ color: vc ? 0xffffff : 0xb9bcc8, roughness: 0.5, metalness: 0.1, vertexColors: vc, side: T.DoubleSide });
          if (geo.index === null && geo.attributes.position.count / 3 > 0 && ext === 'ply' && !geo.attributes.normal) geo.computeVertexNormals();
          const mesh = new T.Mesh(geo, mat); mesh.name = p.split('/').pop(); obj = new T.Group(); obj.add(mesh);
        } else if (ext === 'fbx') { obj = new X.FBXLoader(mgr).parse(ab(raw), ''); anims = obj.animations || []; }
        else if (ext === '3mf') { obj = new X.ThreeMFLoader(mgr).parse(ab(raw)); }
        else if (ext === 'dae') { const c = new X.ColladaLoader(mgr).parse(text, ''); obj = c.scene; anims = obj.animations || []; }
        if (!obj) throw new Error('boş');
        setModel(obj, anims, { name: p.split('/').pop(), path: p, ext, bytes, urls: sib.urls });
        msg('');
      } catch (e) {
        sib.urls.forEach((u) => URL.revokeObjectURL(u)); msg('');
        console.warn('maksimumi', e); UI.errBox(t('Model açılamadı'), t('Dosya bozuk olabilir ya da bu biçimin desteklenmeyen bir özelliğini kullanıyor.'));
      }
    }

    // ---------- Sahne ----------
    function disposeModel() {
      if (!model) return;
      if (mixer) { mixer.stopAllAction(); mixer = null; } action = null; clips = []; playing = false;
      clearMeasure(); select(null);
      model.traverse((o) => { if (o.geometry) o.geometry.dispose(); const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : []; ms.forEach((m) => { for (const k in m) if (m[k] && m[k].isTexture) m[k].dispose(); m.dispose(); }); });
      origMats.forEach((m) => (Array.isArray(m) ? m : [m]).forEach((x) => x.dispose && x.dispose())); origMats.clear();
      (model.userData.urls || []).forEach((u) => URL.revokeObjectURL(u));
      scene.remove(pivot); pivot.remove(model); model = null;
    }
    const pivot = new T.Group(); // yukarı ekseni düzeltmek için
    function setModel(obj, anims, meta) {
      disposeModel(); model = obj; model.userData.urls = meta.urls || []; name = meta.name;
      model.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; const ms = Array.isArray(o.material) ? o.material : [o.material]; ms.forEach((m) => { if (m && m.map) m.map.anisotropy = renderer.capabilities.getMaxAnisotropy(); }); } });
      pivot.rotation.set(opt.up === 'z' ? -Math.PI / 2 : 0, 0, 0); pivot.add(model); scene.add(pivot);
      // istatistik
      let verts = 0, tris = 0, meshes = 0; const mats = new Set(), texs = new Set();
      model.traverse((o) => {
        if (!o.isMesh && !o.isPoints && !o.isLine) return; meshes++; const g = o.geometry; if (!g) return;
        const c = g.attributes.position ? g.attributes.position.count : 0; verts += c; if (o.isMesh) tris += g.index ? g.index.count / 3 : c / 3;
        (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => { if (!m) return; mats.add(m); for (const k in m) if (m[k] && m[k].isTexture) texs.add(m[k]); });
      });
      info = { ...meta, verts, tris: Math.round(tris), meshes, mats: mats.size, texs: texs.size, anims: anims.length };
      clips = anims; if (anims.length) { mixer = new T.AnimationMixer(model); pickClip(0); }
      animEl.hidden = !anims.length; animEl.querySelector('[data-clip]').innerHTML = anims.map((a, i) => `<option value="${i}">${esc(a.name || t('Animasyon') + ' ' + (i + 1))}</option>`).join('');
      empty.hidden = true; viewsEl.hidden = false; UI.setTitle(name);
      opt.mode = 'normal'; opt.wire = false; opt.section = false; applyMode(); applySection();
      measure(); frame(true); drawPanel(); syncBtns();
      if (anims.length) { playing = true; syncPlay(); }
    }
    function measure() {
      pivot.updateMatrixWorld(true); bbox.setFromObject(model, true); if (bbox.isEmpty()) bbox.set(new T.Vector3(-1, -1, -1), new T.Vector3(1, 1, 1));
      bbox.getCenter(center); const s = new T.Vector3(); bbox.getSize(s); size = Math.max(s.x, s.y, s.z) || 1;
      ground.scale.set(size * 12, size * 12, 1); ground.position.set(center.x, bbox.min.y, center.z);
      sun.position.set(center.x + size * 1.2, center.y + size * 2.2, center.z + size * 1.4); sun.target.position.copy(center);
      const sc = sun.shadow.camera, r = size * 1.3; sc.left = -r; sc.right = r; sc.top = r; sc.bottom = -r; sc.near = size * 0.05; sc.far = size * 6; sc.updateProjectionMatrix();
      camera.near = size / 500; camera.far = size * 200; camera.updateProjectionMatrix(); controls.maxDistance = size * 40;
      setGrid(); applySection();
    }
    let flight = null;
    function flyTo(pos, target, instant) {
      if (instant) { camera.position.copy(pos); controls.target.copy(target); controls.update(); req(); return; }
      flight = { p0: camera.position.clone(), t0: controls.target.clone(), p1: pos, t1: target, s: performance.now() };
    }
    function frame(instant) {
      const fov = (camera.fov * Math.PI) / 180, sphere = bbox.getBoundingSphere(new T.Sphere()); const r = sphere.radius || 1;
      const d = (r / Math.sin(fov / 2)) * (camera.aspect < 1 ? 1 / Math.max(0.45, camera.aspect) : 1) * 1.05;
      const dir = new T.Vector3(1, 0.65, 1.25).normalize(); flyTo(sphere.center.clone().add(dir.multiplyScalar(d)), sphere.center.clone(), instant);
    }
    function view(k) {
      if (!model) return; const sphere = bbox.getBoundingSphere(new T.Sphere()), d = (sphere.radius / Math.sin((camera.fov * Math.PI) / 360)) * 1.05;
      const v = { front: [0, 0, 1], back: [0, 0, -1], left: [-1, 0, 0], right: [1, 0, 0], top: [0, 1, 0.0001], iso: [1, 0.65, 1.25] }[k];
      flyTo(sphere.center.clone().add(new T.Vector3(...v).normalize().multiplyScalar(d)), sphere.center.clone());
    }

    // ---------- Görünüm biçimleri ----------
    const clayMat = new T.MeshStandardMaterial({ color: 0xc9c4bd, roughness: 0.7, metalness: 0 });
    const xrayMat = new T.MeshStandardMaterial({ color: 0x7fb6ff, roughness: 0.3, metalness: 0, transparent: true, opacity: 0.28, depthWrite: false, side: T.DoubleSide });
    const normalMat = new T.MeshNormalMaterial();
    function applyMode() {
      if (!model) return;
      model.traverse((o) => {
        if (!o.isMesh) return;
        if (!origMats.has(o)) origMats.set(o, o.material);
        const orig = origMats.get(o);
        const m = opt.mode === 'clay' ? clayMat : opt.mode === 'xray' ? xrayMat : opt.mode === 'normals' ? normalMat : orig;
        o.material = m; o.castShadow = opt.mode !== 'xray' && opt.shadow;
        (Array.isArray(o.material) ? o.material : [o.material]).forEach((x) => { x.wireframe = opt.wire; x.clippingPlanes = opt.section ? [clipPlane] : null; x.clipShadows = true; x.needsUpdate = true; });
      });
      // Orijinal malzemelerin tel kafesi de güncellensin
      origMats.forEach((m) => (Array.isArray(m) ? m : [m]).forEach((x) => { x.wireframe = opt.wire; x.clippingPlanes = opt.section ? [clipPlane] : null; x.needsUpdate = true; }));
      [clayMat, xrayMat, normalMat].forEach((x) => { x.wireframe = opt.wire; x.clippingPlanes = opt.section ? [clipPlane] : null; x.needsUpdate = true; });
      ground.visible = opt.shadow && opt.mode !== 'xray'; sun.castShadow = opt.shadow; req();
    }
    function applySection() {
      const ax = { x: 'x', y: 'y', z: 'z' }[opt.axis]; const n = new T.Vector3(); n[ax] = opt.flip ? 1 : -1;
      const lo = bbox.min[ax], hi = bbox.max[ax]; const pos = lo + (hi - lo) * opt.cut;
      clipPlane.normal.copy(n); clipPlane.constant = opt.flip ? -pos : pos; req();
    }

    // ---------- Animasyon ----------
    function pickClip(i) { if (!mixer) return; if (action) action.stop(); action = mixer.clipAction(clips[i]); action.reset().play(); action.paused = !playing; req(); }
    function syncPlay() { animEl.querySelector('[data-a="play"]').innerHTML = playing ? IC.pause : IC.play; if (action) action.paused = !playing; }
    const tfmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

    // ---------- Seçim ve ölçme ----------
    const ray = new T.Raycaster(), ndc = new T.Vector2();
    function pick(e) {
      if (!model) return null; const r = renderer.domElement.getBoundingClientRect(); ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, camera); const hits = ray.intersectObject(model, true).filter((h) => h.object.visible && h.object.isMesh && (!opt.section || clipPlane.distanceToPoint(h.point) >= -1e-6));
      return hits[0] || null;
    }
    function select(o) {
      selected = o; if (selHelper) { scene.remove(selHelper); selHelper.geometry.dispose(); selHelper.material.dispose(); selHelper = null; }
      if (o) { selHelper = new T.BoxHelper(o, 0x2f9bf0); selHelper.material.depthTest = false; selHelper.renderOrder = 10; scene.add(selHelper); }
      if (tab === 'parts') pb.querySelectorAll('[data-part]').forEach((d) => d.classList.toggle('on', partList[+d.dataset.part] === o)); req();
    }
    const tipEl = document.createElement('div'); tipEl.className = 'mx-tip'; tipEl.hidden = true; stage.appendChild(tipEl);
    const measLabel = document.createElement('div'); measLabel.className = 'mx-meas'; measLabel.hidden = true; stage.appendChild(measLabel);
    function clearMeasure() { measPts = []; if (measObj) { scene.remove(measObj); measObj.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); measObj = null; } measLabel.hidden = true; req(); }
    function drawMeasure() {
      if (measObj) { scene.remove(measObj); measObj.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); }
      measObj = new T.Group(); const mat = new T.MeshBasicMaterial({ color: 0xffd60a, depthTest: false });
      measPts.forEach((p) => { const s = new T.Mesh(new T.SphereGeometry(size * 0.008, 16, 12), mat.clone()); s.position.copy(p); s.renderOrder = 11; measObj.add(s); });
      if (measPts.length === 2) { const l = new T.Line(new T.BufferGeometry().setFromPoints(measPts), new T.LineBasicMaterial({ color: 0xffd60a, depthTest: false })); l.renderOrder = 11; measObj.add(l); }
      mat.dispose(); scene.add(measObj); req();
    }
    function setMeasuring(on) { measuring = on; if (!on) clearMeasure(); tipEl.hidden = !on; tipEl.textContent = t('Ölçmek için modelde iki noktaya tıkla. Esc: bitir'); renderer.domElement.style.cursor = on ? 'crosshair' : ''; syncBtns(); }
    let down = null;
    renderer.domElement.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY }; root.focus(); if (opt.spin) { controls.autoRotate = false; } });
    renderer.domElement.addEventListener('pointerup', (e) => {
      if (opt.spin) controls.autoRotate = true;
      if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 4 || e.button !== 0) return; down = null;
      const h = pick(e);
      if (measuring) {
        if (!h) return; if (measPts.length === 2) measPts = []; const p = h.point.clone(); measPts.push(p); drawMeasure();
        if (measPts.length === 2) { const d = measPts[0].distanceTo(measPts[1]); measLabel.textContent = `${fmtLen(d)} ${t('birim')}`; measLabel.hidden = false; } else measLabel.hidden = true;
        return;
      }
      select(h ? h.object : null); if (h && tab !== 'parts') { tab = 'parts'; drawPanel(); }
      if (h) { const el = pb.querySelector(`[data-part="${partList.indexOf(h.object)}"]`); if (el) el.scrollIntoView({ block: 'nearest' }); }
    });
    renderer.domElement.addEventListener('dblclick', (e) => { const h = pick(e); if (!h) return; flyTo(camera.position.clone().sub(controls.target).multiplyScalar(0.6).add(h.point), h.point.clone()); });

    // ---------- Panel ----------
    let partList = [], partFilter = '';
    function drawPanel() {
      host.querySelectorAll('.mx-tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === tab));
      if (!model) { pb.innerHTML = `<p style="opacity:.7;line-height:1.5;margin-top:12px">${t('Bir model açtığında bilgileri ve parçaları burada görünür.')}</p>` + (tab === 'view' ? viewHtml() : ''); return; }
      if (tab === 'info') {
        const s = new T.Vector3(); bbox.getSize(s);
        pb.innerHTML = `<h4>${t('Dosya')}</h4><dl class="mx-kv"><dt>${t('Ad')}</dt><dd class="notr" title="${esc(info.name)}">${esc(info.name)}</dd><dt>${t('Biçim')}</dt><dd class="notr">${FMT[info.ext] || info.ext}</dd>${info.bytes ? `<dt>${t('Boyut')}</dt><dd class="notr">${fmtSize(info.bytes)}</dd>` : ''}</dl>
          <h4>${t('Geometri')}</h4><dl class="mx-kv"><dt>${t('Köşe')}</dt><dd class="notr">${fmtN(info.verts)}</dd><dt>${t('Üçgen')}</dt><dd class="notr">${fmtN(info.tris)}</dd><dt>${t('Parça')}</dt><dd class="notr">${info.meshes}</dd><dt>${t('Malzeme')}</dt><dd class="notr">${info.mats}</dd><dt>${t('Doku')}</dt><dd class="notr">${info.texs}</dd><dt>${t('Animasyon')}</dt><dd class="notr">${info.anims}</dd></dl>
          <h4>${t('Ölçüler')}</h4><dl class="mx-kv"><dt>${t('Genişlik')} (X)</dt><dd class="notr">${fmtLen(s.x)}</dd><dt>${t('Yükseklik')} (Y)</dt><dd class="notr">${fmtLen(s.y)}</dd><dt>${t('Derinlik')} (Z)</dt><dd class="notr">${fmtLen(s.z)}</dd></dl>
          <p style="opacity:.6;font-size:12px;line-height:1.5;margin-top:14px">${t('Sol tık: döndür · Sağ tık: kaydır · Tekerlek: yakınlaştır · Çift tık: o noktaya yaklaş')}</p>`;
      } else if (tab === 'view') pb.innerHTML = viewHtml();
      else {
        partList = []; model.traverse((o) => { if (o.isMesh) partList.push(o); });
        const shown = partList.map((o, i) => ({ o, i })).filter(({ o }) => !partFilter || (o.name || '').toLowerCase().includes(partFilter)).slice(0, 400);
        const col = (o) => { const m = origMats.get(o) || o.material; const mm = Array.isArray(m) ? m[0] : m; return mm && mm.color ? '#' + mm.color.getHexString() : '#999'; };
        pb.innerHTML = `${partList.length > 8 ? `<input class="tin mx-search" placeholder="${t('Parça ara')}" value="${esc(partFilter)}" data-search>` : ''}
          <div class="mx-seg" style="margin:4px 0 6px"><button data-a="showAll">${t('Hepsini göster')}</button>${selected ? `<button data-a="isolate">${t('Yalnız bunu göster')}</button><button data-a="focusSel">${t('Odaklan')}</button>` : ''}</div>
          <div class="mx-parts">${shown.map(({ o, i }) => `<div class="${selected === o ? 'on' : ''} ${o.visible ? '' : 'off'}" data-part="${i}"><span class="dot" style="background:${col(o)}"></span><span class="nm notr">${esc(o.name || t('Parça') + ' ' + (i + 1))}</span><button class="mx-ib" style="height:26px;min-width:26px;padding:0" data-vis="${i}" aria-label="${t('Göster / gizle')}">${o.visible ? IC.eye : IC.eyeoff}</button></div>`).join('')}</div>
          ${partList.length > shown.length && !partFilter ? `<p style="opacity:.6;font-size:12px">${t('İlk 400 parça gösteriliyor.')}</p>` : ''}`;
      }
    }
    function viewHtml() {
      const seg = (k, list) => `<div class="mx-seg">${list.map(([v, n]) => `<button class="${opt[k] === v ? 'on' : ''}" data-opt="${k}" data-v="${v}">${t(n)}</button>`).join('')}</div>`;
      return `<h4>${t('Görünüm biçimi')}</h4>${seg('mode', [['normal', 'Malzemeli'], ['clay', 'Kil'], ['xray', 'Röntgen'], ['normals', 'Yüzey yönü']])}
        <label class="mx-chk"><input type="checkbox" data-chk="wire" ${opt.wire ? 'checked' : ''}> ${t('Tel kafes')}</label>
        <h4>${t('Işık')}</h4>${seg('light', [['studio', 'Stüdyo'], ['day', 'Gün ışığı'], ['soft', 'Yumuşak'], ['night', 'Gece']])}
        <label class="mx-sl"><span>${t('Pozlama')}</span><output class="notr">${opt.exposure.toFixed(2)}</output><input type="range" min="0.2" max="2.5" step="0.05" value="${opt.exposure}" data-rng="exposure"></label>
        <label class="mx-chk"><input type="checkbox" data-chk="shadow" ${opt.shadow ? 'checked' : ''}> ${t('Gölgeler')}</label>
        <h4>${t('Arka plan')}</h4>${seg('bg', [['dark', 'Koyu'], ['studio', 'Stüdyo'], ['light', 'Aydınlık'], ['black', 'Siyah'], ['white', 'Beyaz']])}
        <label class="mx-chk"><input type="checkbox" data-chk="grid" ${opt.grid ? 'checked' : ''}> ${t('Zemin ızgarası')}</label>
        <h4>${t('Yukarı ekseni')}</h4>${seg('up', [['y', 'Y yukarı'], ['z', 'Z yukarı']])}
        <h4>${t('Kesit')}</h4><label class="mx-chk"><input type="checkbox" data-chk="section" ${opt.section ? 'checked' : ''}> ${t('Kesit düzlemi')}</label>
        ${opt.section ? `${seg('axis', [['x', 'X'], ['y', 'Y'], ['z', 'Z']])}<label class="mx-sl"><span>${t('Konum')}</span><output class="notr">%${Math.round(opt.cut * 100)}</output><input type="range" min="0" max="1" step="0.005" value="${opt.cut}" data-rng="cut"></label><label class="mx-chk"><input type="checkbox" data-chk="flip" ${opt.flip ? 'checked' : ''}> ${t('Ters yönü kes')}</label>` : ''}`;
    }
    function syncBtns() {
      btn('spin').classList.toggle('on', opt.spin); btn('grid').classList.toggle('on', opt.grid); btn('wire').classList.toggle('on', opt.wire); btn('section').classList.toggle('on', opt.section); btn('measure').classList.toggle('on', measuring);
      ['fit', 'spin', 'wire', 'section', 'measure', 'shot'].forEach((k) => { btn(k).disabled = !model; });
    }
    function setOpt(k, v) {
      opt[k] = v;
      if (k === 'mode' || k === 'wire' || k === 'shadow') applyMode();
      if (k === 'bg') setBg(); if (k === 'light' || k === 'exposure') setLight(); if (k === 'grid') setGrid();
      if (k === 'spin') { controls.autoRotate = v; req(); }
      if (k === 'section') { applyMode(); applySection(); if (v && tab !== 'view') tab = 'view'; }
      if (k === 'axis' || k === 'cut' || k === 'flip') applySection();
      if (k === 'up' && model) { pivot.rotation.set(v === 'z' ? -Math.PI / 2 : 0, 0, 0); measure(); frame(); }
      syncBtns();
    }

    // ---------- Olaylar ----------
    pb.addEventListener('input', (e) => {
      const el = e.target;
      if (el.dataset.rng) { setOpt(el.dataset.rng, +el.value); const o = el.previousElementSibling; if (o) o.textContent = el.dataset.rng === 'cut' ? '%' + Math.round(+el.value * 100) : (+el.value).toFixed(2); }
      if (el.hasAttribute('data-search')) { partFilter = el.value.trim().toLowerCase(); const pos = el.selectionStart; drawPanel(); const s = pb.querySelector('[data-search]'); if (s) { s.focus(); s.setSelectionRange(pos, pos); } }
    });
    pb.addEventListener('change', (e) => { const el = e.target; if (el.dataset.chk) { setOpt(el.dataset.chk, el.checked); if (['section'].includes(el.dataset.chk)) drawPanel(); } });
    host.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) { const row = e.target.closest('[data-part]'); if (row) { const o = partList[+row.dataset.part]; select(o); } return; }
      const d = b.dataset;
      if (d.tab) { tab = d.tab; drawPanel(); return; }
      if (d.opt) { setOpt(d.opt, d.v); drawPanel(); return; }
      if (d.v && b.closest('.mx-views')) { view(d.v); return; }
      if (d.vis !== undefined) { e.stopPropagation(); const o = partList[+d.vis]; o.visible = !o.visible; req(); drawPanel(); return; }
      const row = b.closest('[data-part]'); if (row && !d.a) { select(partList[+row.dataset.part]); return; }
      switch (d.a) {
        case 'open': doOpen(); break; case 'sample': sample(); break; case 'fit': frame(); break;
        case 'spin': setOpt('spin', !opt.spin); break; case 'grid': setOpt('grid', !opt.grid); if (tab === 'view') drawPanel(); break;
        case 'wire': setOpt('wire', !opt.wire); if (tab === 'view') drawPanel(); break;
        case 'section': setOpt('section', !opt.section); drawPanel(); break;
        case 'measure': setMeasuring(!measuring); break; case 'shot': shot(); break;
        case 'panel': body.classList.toggle('nopanel'); b.classList.toggle('on', !body.classList.contains('nopanel')); setTimeout(resize, 10); break;
        case 'play': playing = !playing; syncPlay(); req(); break;
        case 'showAll': partList.forEach((o) => { o.visible = true; }); req(); drawPanel(); break;
        case 'isolate': partList.forEach((o) => { o.visible = o === selected; }); req(); drawPanel(); break;
        case 'focusSel': if (selected) { const bx = new T.Box3().setFromObject(selected), sp = bx.getBoundingSphere(new T.Sphere()); const dir = camera.position.clone().sub(controls.target).normalize(); flyTo(sp.center.clone().add(dir.multiplyScalar((sp.radius || size * 0.1) / Math.sin((camera.fov * Math.PI) / 360) * 1.1)), sp.center.clone()); } break;
      }
    });
    animEl.querySelector('[data-clip]').onchange = (e) => pickClip(+e.target.value);
    animEl.querySelector('[data-speed]').onchange = (e) => { if (mixer) mixer.timeScale = +e.target.value; };
    let scrubbing = false;
    const tRange = animEl.querySelector('[data-time]');
    tRange.addEventListener('input', () => { if (!action) return; scrubbing = true; action.time = (+tRange.value / 1000) * action.getClip().duration; mixer.update(0); req(); });
    tRange.addEventListener('change', () => { scrubbing = false; });
    root.addEventListener('keydown', (e) => {
      if (e.target.closest('input,textarea,select')) return;
      const k = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && k === 'o') { e.preventDefault(); doOpen(); return; }
      if (e.ctrlKey || e.metaKey || e.altKey || !model) return;
      const m = { f: () => frame(), r: () => setOpt('spin', !opt.spin), g: () => setOpt('grid', !opt.grid), w: () => setOpt('wire', !opt.wire), k: () => { setOpt('section', !opt.section); drawPanel(); }, m: () => setMeasuring(!measuring), ' ': () => { if (mixer) { playing = !playing; syncPlay(); } }, '1': () => view('front'), '3': () => view('right'), '7': () => view('top'), '5': () => view('iso'), escape: () => { if (measuring) setMeasuring(false); else select(null); } };
      if (m[k]) { e.preventDefault(); m[k](); }
    });

    async function doOpen() { const ps = await UI.pickFiles({ accept: EXT.map((x) => '.' + x).join(',') }); if (ps && ps[0]) load(ps[0]); }
    async function shot() {
      if (!model) return;
      const D = await H.userDirs(); const d = new Date(); const pad = (n) => String(n).padStart(2, '0');
      const fn = `${(name || 'model').replace(/\.[^.]+$/, '')} ${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}.${pad(d.getMinutes())}.${pad(d.getSeconds())}.png`;
      if (selHelper) selHelper.visible = false; renderer.render(scene, camera);
      const blob = await new Promise((r) => renderer.domElement.toBlob(r, 'image/png')); if (selHelper) selHelper.visible = true; req();
      const ok = blob && (await H.fsWrite(D.pictures + '/' + fn, new Uint8Array(await blob.arrayBuffer())));
      if (ok) UI.hint(`${t('Resimler klasörüne kaydedildi')}: ${fn}`); else UI.errBox(t('Kaydedilemedi'), t('Resimler klasörüne yazılamadı.'));
    }
    // Örnek sahne: farklı malzemeleri gösteren küçük bir kompozisyon
    function sample() {
      const g = new T.Group(); g.name = t('Örnek sahne');
      const add = (geo, mat, x, y, z, n) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.name = n; g.add(m); return m; };
      add(new T.CylinderGeometry(1.6, 1.7, 0.25, 96), new T.MeshStandardMaterial({ color: 0xece7f5, roughness: 0.55 }), 0, 0.125, 0, t('Kaide'));
      add(new T.TorusKnotGeometry(0.42, 0.14, 220, 32), new T.MeshStandardMaterial({ color: 0xd4af37, metalness: 1, roughness: 0.22 }), 0, 1.05, 0, t('Altın düğüm'));
      add(new T.SphereGeometry(0.34, 64, 48), new T.MeshPhysicalMaterial({ color: 0xffffff, transmission: 1, roughness: 0.04, thickness: 0.6, ior: 1.5 }), -1.05, 0.59, 0.35, t('Cam küre'));
      add(new T.BoxGeometry(0.5, 0.5, 0.5, 1, 1, 1), new T.MeshStandardMaterial({ color: 0x5a4ed9, roughness: 0.35 }), 1.0, 0.5, 0.45, t('Mor küp')).rotation.y = 0.6;
      add(new T.IcosahedronGeometry(0.28, 0), new T.MeshStandardMaterial({ color: 0xf2467a, roughness: 0.5, flatShading: true }), 0.35, 0.53, 1.15, t('Pembe taş'));
      add(new T.CapsuleGeometry(0.16, 0.5, 8, 24), new T.MeshPhysicalMaterial({ color: 0x1fb5c9, roughness: 0.15, clearcoat: 1 }), -0.55, 0.58, -1.0, t('Turkuaz kapsül'));
      const ring = add(new T.TorusGeometry(0.42, 0.04, 24, 96), new T.MeshStandardMaterial({ color: 0xb8bcc8, metalness: 1, roughness: 0.3 }), 1.0, 0.55, -0.75, t('Gümüş halka')); ring.rotation.x = Math.PI / 2.4;
      // Küçük bir döndürme animasyonu
      const clip = new T.AnimationClip(t('Dönüş'), 6, [new T.NumberKeyframeTrack(`${g.children[1].uuid}.rotation[y]`, [0, 6], [0, Math.PI * 2])]);
      opt.up = 'y';
      setModel(g, [clip], { name: t('Örnek sahne'), path: '', ext: 'glb', bytes: 0 }); info.ext = 'sample'; FMT.sample = t('Yerleşik örnek'); drawPanel();
    }

    // ---------- Döngü ----------
    function resize() { const r = { width: stage.clientWidth, height: stage.clientHeight }; if (!r.width || !r.height) return; renderer.setSize(r.width, r.height, false); camera.aspect = r.width / r.height; camera.updateProjectionMatrix(); req(); }
    const ro = new ResizeObserver(resize); ro.observe(stage);
    const clock = new T.Clock(); let raf = 0, alive = true;
    const proj = new T.Vector3();
    function loop() {
      if (!alive) return; raf = requestAnimationFrame(loop);
      if (!host.isConnected) { cleanup(); return; }
      const dt = clock.getDelta();
      if (document.hidden) return;
      if (flight) { const k = Math.min(1, (performance.now() - flight.s) / 650), e = 1 - Math.pow(1 - k, 3); camera.position.lerpVectors(flight.p0, flight.p1, e); controls.target.lerpVectors(flight.t0, flight.t1, e); if (k >= 1) flight = null; need = true; }
      if (controls.update()) need = true;
      if (mixer && playing && !scrubbing) { mixer.update(dt); need = true; if (action) { const dur = action.getClip().duration || 1; tRange.value = Math.round(((action.time % dur) / dur) * 1000); animEl.querySelector('[data-tl]').textContent = `${tfmt(action.time % dur)} / ${tfmt(dur)}`; } }
      if (selHelper && need) selHelper.update();
      if (!need) return; need = false;
      renderer.render(scene, camera);
      if (!measLabel.hidden && measPts.length === 2) { proj.copy(measPts[0]).add(measPts[1]).multiplyScalar(0.5).project(camera); const r = renderer.domElement; measLabel.style.left = ((proj.x + 1) / 2) * r.clientWidth + 'px'; measLabel.style.top = ((1 - proj.y) / 2) * r.clientHeight + 'px'; measLabel.style.visibility = proj.z < 1 ? '' : 'hidden'; }
    }
    function cleanup() {
      if (!alive) return; alive = false; cancelAnimationFrame(raf); ro.disconnect();
      try { disposeModel(); } catch { /* */ }
      [clayMat, xrayMat, normalMat, ground.geometry, ground.material].forEach((x) => x.dispose()); if (grid) { grid.geometry.dispose(); grid.material.dispose(); }
      if (bgTex) bgTex.dispose(); envTex.dispose(); pmrem.dispose(); controls.dispose(); renderer.dispose(); renderer.forceContextLoss();
    }
    renderer.domElement.addEventListener('webglcontextlost', (e) => { e.preventDefault(); msg(t('Ekran kartı bağlantısı koptu, yeniden deneniyor…')); });
    renderer.domElement.addEventListener('webglcontextrestored', () => { msg(''); req(); });

    setBg(); setLight(); resize(); drawPanel(); syncBtns(); loop();
    UI.api({ open: (p) => load(p) });
    if (file) load(file);
  };
})();
