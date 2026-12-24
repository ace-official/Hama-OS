/* Schnell: torrent ve bağlantı indirici. Motor: aria2 (runtime/torrent.js). */
(function () {
  'use strict';
  const CSS = `
body.tablet .sch-side button{padding:13px 14px}body.tablet .sch-acts button{width:44px;height:44px}body.tablet .sch-dtabs button{padding:11px 16px}
.sch{display:flex;height:100%;background:var(--w-bg);color:var(--w-fg);font-size:14px}
.sch-side{width:196px;flex:none;background:var(--w-side);padding:14px 10px;display:flex;flex-direction:column;gap:2px;border-right:1px solid var(--w-line)}
.sch-side button{display:flex;align-items:center;gap:10px;padding:9px 12px;border-radius:8px;text-align:left;color:var(--w-fg)}
.sch-side button:hover{background:color-mix(in srgb,var(--btn) 12%,transparent)}
.sch-side button.on{background:var(--btn);color:var(--btn-fg)}
.sch-side svg{width:18px;height:18px;flex:none}
.sch-side button b{font-weight:400;flex:1}.sch-side button small{opacity:.75;font-size:12px;min-width:18px;text-align:right}
.sch-side .sp{flex:1}
.sch-speed{padding:12px;border-radius:10px;background:var(--w-card);border:1px solid var(--w-line);display:grid;gap:6px;font-size:13px}
.sch-speed div{display:flex;justify-content:space-between}.sch-speed span{opacity:.7}
.sch-main{flex:1;display:flex;flex-direction:column;min-width:0}
.sch-bar{display:flex;gap:8px;align-items:center;padding:12px 16px;border-bottom:1px solid var(--w-line);background:var(--w-bar)}
.sch-bar .sp{flex:1}
.sch-bar .sbtn{display:flex;align-items:center;gap:7px}.sch-bar svg{width:17px;height:17px}
.sch-list{flex:1;overflow:auto;padding:10px 12px;display:flex;flex-direction:column;gap:8px}
.sch-row{display:grid;grid-template-columns:40px 1fr auto;gap:12px;align-items:center;padding:12px 14px;border-radius:10px;background:var(--w-card);border:1px solid var(--w-line);cursor:default}
.sch-row.sel{border-color:var(--btn);box-shadow:0 0 0 1px var(--btn) inset}
.sch-ic{width:40px;height:40px;border-radius:10px;display:grid;place-items:center;background:color-mix(in srgb,#F26B3A 16%,var(--w-card));color:#E0592A}
.sch-ic svg{width:22px;height:22px}
.sch-row.st-seeding .sch-ic,.sch-row.st-complete .sch-ic{background:color-mix(in srgb,#2B9A66 16%,var(--w-card));color:#2B9A66}
.sch-row.st-error .sch-ic{background:color-mix(in srgb,#D9463A 16%,var(--w-card));color:#D9463A}
.sch-row.st-paused .sch-ic{color:var(--w-ic);background:var(--w-field)}
.sch-mid{min-width:0;display:flex;flex-direction:column;gap:6px}
.sch-name{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-weight:500}
.sch-pb{height:6px;border-radius:3px;background:var(--w-field);overflow:hidden}
.sch-pb i{display:block;height:100%;border-radius:3px;background:#E8743F;transition:width .6s}
.sch-row.st-seeding .sch-pb i,.sch-row.st-complete .sch-pb i{background:#2B9A66}.sch-row.st-paused .sch-pb i{background:color-mix(in srgb,var(--w-fg) 35%,transparent)}
.sch-row.st-error .sch-pb i{background:#D9463A}
.sch-info{font-size:12.5px;opacity:.78;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.sch-acts{display:flex;gap:4px}
.sch-acts button{width:34px;height:34px;border-radius:8px;display:grid;place-items:center;color:var(--w-ic)}
.sch-acts button:hover{background:var(--w-field)}.sch-acts svg{width:18px;height:18px}
.sch-det{border-top:1px solid var(--w-line);background:var(--w-card);max-height:42%;display:flex;flex-direction:column}
.sch-det .sch-dtabs{display:flex;gap:4px;padding:8px 14px 0}
.sch-det .sch-dtabs button{padding:7px 12px;border-radius:8px 8px 0 0;opacity:.7}.sch-det .sch-dtabs button.on{opacity:1;background:var(--w-bg);font-weight:500}
.sch-det .dbody{overflow:auto;padding:10px 16px 14px;background:var(--w-bg);flex:1;font-size:13px}
.sch-det table{width:100%;border-collapse:collapse}.sch-det td,.sch-det th{padding:6px 8px;text-align:left;border-bottom:1px solid var(--w-line)}
.sch-det th{font-weight:500;opacity:.7;font-size:12px}.sch-det td.n{text-align:right;white-space:nowrap}
.sch-det .kv{display:grid;grid-template-columns:150px 1fr;gap:6px 14px}.sch-det .kv span{opacity:.7}.sch-det .kv b{font-weight:400;word-break:break-all;user-select:text}
.sch-empty{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;text-align:center;padding:30px}
.sch-empty .big{width:64px;height:64px;display:grid;place-items:center;opacity:.45}
.sch-empty .big svg{width:44px;height:44px}.sch-empty b{font-size:19px;font-weight:500}.sch-empty p{margin:0;opacity:.75;max-width:420px;line-height:1.5}
.sch-empty .row{display:flex;gap:10px}
.sch-set{position:absolute;inset:0;background:rgba(10,6,20,.35);display:grid;place-items:center;z-index:5}
.sch-set form{width:min(460px,92%);background:var(--w-card);border-radius:var(--r);padding:22px;display:flex;flex-direction:column;gap:14px;box-shadow:var(--shadow);color:var(--w-fg)}
.sch-set h3{margin:0;font-size:18px;font-weight:500}.sch-set label{display:flex;align-items:center;justify-content:space-between;gap:14px}
.sch-set label span{opacity:.85}.sch-set .tin{width:150px}.sch-set select.tin{width:190px}
.sch-set .row{display:flex;justify-content:flex-end;gap:8px;margin-top:4px}
.sch-chk{display:flex;align-items:center;gap:8px}
`;
  const SV = (d, f) => `<svg viewBox="0 0 24 24" ${f ? 'fill="currentColor"' : 'fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"'}>${d}</svg>`;
  const IC = {
    bolt: SV('<path d="M13 2 4.5 13.5H11L10 22l8.5-11.5H12z"/>', 1),
    file: SV('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>'),
    folder: SV('<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>'),
    link: SV('<path d="M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1 1"/><path d="M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1-1"/>'),
    open: SV('<path d="M4 7a2 2 0 0 1 2-2h4l2 2h6a2 2 0 0 1 2 2v1"/><path d="M4 7v10a2 2 0 0 0 2 2h11l3-8H8l-3 8"/>'),
    pause: SV('<rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/>', 1),
    play: SV('<path d="M7 5v14l12-7z"/>', 1),
    x: SV('<path d="M6 6l12 12M18 6 6 18"/>'),
    gear: SV('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'),
    retry: SV('<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/>'),
    all: SV('<path d="M4 6h16M4 12h16M4 18h16"/>'),
    down: SV('<path d="M12 4v12M6 11l6 6 6-6M5 20h14"/>'),
    up: SV('<path d="M12 20V8M6 13l6-6 6 6M5 4h14"/>'),
    check: SV('<path d="M5 12.5 10 17 19 7"/>'),
    stop: SV('<rect x="6" y="6" width="12" height="12" rx="2"/>'),
    warn: SV('<path d="M12 3 2 20h20z"/><path d="M12 10v4M12 17h.01"/>'),
  };
  let styled = false;

  window.HamaApps = window.HamaApps || {};
  window.HamaApps.schnell = function (host, UI, file) {
    if (!styled) { const s = document.createElement('style'); s.textContent = CSS; document.head.appendChild(s); styled = true; }
    const { H, t, esc } = UI;
    const LOC = UI.lang === 'en' ? 'en-US' : 'tr-TR';
    const nf1 = new Intl.NumberFormat(LOC, { maximumFractionDigits: 1 });
    const size = (b) => { if (!b) return '0 B'; const u = ['B', 'KB', 'MB', 'GB', 'TB']; let i = 0; while (b >= 1024 && i < u.length - 1) { b /= 1024; i++; } return nf1.format(b) + ' ' + u[i]; };
    const speed = (b) => size(b) + '/s';
    const eta = (s) => { if (!isFinite(s) || s <= 0) return ''; if (s < 60) return t('1 dk’dan az'); const m = Math.round(s / 60); if (m < 60) return `${m} ${t('dk')}`; const h = Math.floor(m / 60); if (h < 48) return `${h} ${t('sa')} ${m % 60} ${t('dk')}`; return `${Math.round(h / 24)} ${t('gün')}`; };
    let filter = 'all', sel = null, tab = 'files', data = { list: [], stat: { ds: 0, us: 0 } }, state = 'loading', timer = null, setOpen = false;

    host.innerHTML = `<div class="sch">
      <nav class="sch-side" aria-label="${t('Filtre')}"></nav>
      <div class="sch-main">
        <div class="sch-bar">
          <button class="sbtn" data-a="torrent">${IC.file}${t('Torrent aç')}</button>
          <button class="sbtn ghost" data-a="link">${IC.link}${t('Bağlantı ekle')}</button>
          <span class="sp"></span>
          <button class="sbtn ghost" data-a="pauseAll" title="${t('Tümünü duraklat')}">${IC.pause}</button>
          <button class="sbtn ghost" data-a="resumeAll" title="${t('Tümünü sürdür')}">${IC.play}</button>
          <button class="sbtn ghost" data-a="settings" title="${t('Ayarlar')}" aria-label="${t('Ayarlar')}">${IC.gear}</button>
        </div>
        <div class="sch-list" role="list"></div>
        <div class="sch-det" hidden></div>
      </div></div>`;
    host.style.position = 'relative';
    const side = host.querySelector('.sch-side'), listEl = host.querySelector('.sch-list'), det = host.querySelector('.sch-det');
    const FILTERS = [['all', t('Tümü'), IC.all], ['active', t('İndiriliyor'), IC.down], ['seeding', t('Paylaşılıyor'), IC.up], ['complete', t('Tamamlandı'), IC.check], ['paused', t('Durdurulan'), IC.stop], ['error', t('Hatalı'), IC.warn]];
    const inF = (x, f) => f === 'all' || (f === 'active' ? x.status === 'active' || x.status === 'waiting' : f === 'paused' ? x.status === 'paused' || x.status === 'removed' : x.status === f);

    const drawSide = () => {
      side.innerHTML = FILTERS.map(([k, n, ic]) => `<button class="${filter === k ? 'on' : ''}" data-f="${k}">${ic}<b>${n}</b><small>${data.list.filter((x) => inF(x, k)).length || ''}</small></button>`).join('') +
        `<span class="sp"></span><div class="sch-speed"><div><span>↓ ${t('İndirme')}</span><b class="notr">${speed(data.stat.ds)}</b></div><div><span>↑ ${t('Yükleme')}</span><b class="notr">${speed(data.stat.us)}</b></div></div>`;
    };
    const statusText = (x) => {
      const pct = x.total ? Math.floor((x.done / x.total) * 1000) / 10 : 0;
      if (x.status === 'error') return `${t('Hata')}: ${t(x.error)}`;
      if (x.meta) return t('Torrent bilgileri alınıyor…') + (x.peers ? ` · ${x.peers} ${t('eş')}` : '');
      if (x.status === 'seeding') return `${t('Paylaşılıyor')} · ${size(x.total)} · ↑ ${speed(x.us)} · ${t('oran')} ${nf1.format(x.total ? x.up / x.total : 0)} · ${x.peers} ${t('eş')}`;
      if (x.status === 'complete') return `${t('Tamamlandı')} · ${size(x.total)}`;
      if (x.status === 'paused') return `${t('Durduruldu')} · ${nf1.format(pct)}% · ${size(x.done)} / ${size(x.total)}`;
      if (x.status === 'waiting') return `${t('Sırada')} · ${size(x.done)} / ${size(x.total)}`;
      const left = x.ds ? eta((x.total - x.done) / x.ds) : '';
      return `${nf1.format(pct)}% · ${size(x.done)} / ${x.total ? size(x.total) : '?'} · ↓ ${speed(x.ds)}${x.us ? ' · ↑ ' + speed(x.us) : ''}${left ? ' · ' + left + ' ' + t('kaldı') : ''}${x.bt ? ` · ${x.peers} ${t('eş')}` : ''}`;
    };
    const rowHtml = (x) => {
      const pct = x.total ? (x.done / x.total) * 100 : 0;
      const running = x.status === 'active' || x.status === 'waiting' || x.status === 'seeding';
      return `<div class="sch-row st-${x.status} ${sel === x.gid ? 'sel' : ''}" role="listitem" data-g="${x.gid}">
        <span class="sch-ic">${x.files.length > 1 ? IC.folder : IC.bolt}</span>
        <div class="sch-mid"><div class="sch-name notr" title="${esc(x.name)}">${esc(x.name)}</div><div class="sch-pb"><i style="width:${pct.toFixed(2)}%"></i></div><div class="sch-info">${esc(statusText(x))}</div></div>
        <div class="sch-acts">
          ${x.status === 'error' ? `<button data-r="retry" title="${t('Yeniden dene')}" aria-label="${t('Yeniden dene')}">${IC.retry}</button>` : x.status === 'complete' ? '' : running ? `<button data-r="pause" title="${t('Duraklat')}" aria-label="${t('Duraklat')}">${IC.pause}</button>` : `<button data-r="resume" title="${t('Sürdür')}" aria-label="${t('Sürdür')}">${IC.play}</button>`}
          <button data-r="folder" title="${t('Klasörü göster')}" aria-label="${t('Klasörü göster')}">${IC.open}</button>
          <button data-r="remove" title="${t('Kaldır')}" aria-label="${t('Kaldır')}">${IC.x}</button>
        </div></div>`;
    };
    const drawList = () => {
      if (state === 'missing' || state === 'installing') {
        listEl.innerHTML = `<div class="sch-empty"><span class="big">${IC.bolt}</span><b>${t('Torrent motoru kurulu değil')}</b><p>${state === 'installing' ? t('Kuruluyor… Bu birkaç dakika sürebilir, internete bağlı kal.') : t('Schnell indirmeler için aria2 motorunu kullanır. Bir kere kurulur, internet gerekir.')}</p>${state === 'installing' ? '' : `<div class="row"><button class="sbtn" data-a="install">${t('Şimdi kur')}</button></div>`}</div>`;
        return;
      }
      if (state === 'failed') { listEl.innerHTML = `<div class="sch-empty"><span class="big">${IC.warn}</span><b>${t('Torrent motoru başlatılamadı')}</b><p>${t('Bilgisayarı yeniden başlatıp tekrar dene.')}</p><div class="row"><button class="sbtn" data-a="reload">${t('Tekrar dene')}</button></div></div>`; return; }
      const L = data.list.filter((x) => inF(x, filter));
      if (!data.list.length) {
        listEl.innerHTML = `<div class="sch-empty"><span class="big">${IC.bolt}</span><b>${t('Henüz indirme yok')}</b><p>${t('Bir .torrent dosyası aç ya da magnet veya indirme bağlantısı yapıştır (Ctrl+V).')}</p><div class="row"><button class="sbtn" data-a="torrent">${t('Torrent aç')}</button><button class="sbtn ghost" data-a="link">${t('Bağlantı ekle')}</button></div></div>`;
        return;
      }
      listEl.innerHTML = L.length ? L.map(rowHtml).join('') : `<div class="sch-empty"><p>${t('Bu bölümde indirme yok.')}</p></div>`;
    };
    const drawDet = () => {
      const x = data.list.find((y) => y.gid === sel);
      if (!x) { det.hidden = true; return; }
      det.hidden = false;
      let body = '';
      if (tab === 'files') {
        if (!x.files.length || x.meta) body = `<p>${t('Dosya listesi torrent bilgileri gelince görünür.')}</p>`;
        else body = `<table><tr>${x.bt && x.files.length > 1 ? '<th style="width:30px"></th>' : ''}<th>${t('Dosya')}</th><th class="n">${t('Boyut')}</th><th class="n">${t('İlerleme')}</th></tr>${x.files.map((f) => {
          const rel = x.dir && f.path.startsWith(x.dir + '/') ? f.path.slice(x.dir.length + 1) : f.path.split('/').pop();
          return `<tr>${x.bt && x.files.length > 1 ? `<td><input type="checkbox" data-fi="${f.i}" ${f.sel ? 'checked' : ''} ${x.status === 'complete' ? 'disabled' : ''} aria-label="${t('İndir')}"></td>` : ''}<td class="notr">${esc(rel || '…')}</td><td class="n">${size(f.len)}</td><td class="n">${f.len ? Math.floor((f.done / f.len) * 100) : 0}%</td></tr>`;
        }).join('')}</table>`;
      } else {
        const kv = [[t('Kaydedilen yer'), x.dir], [t('Boyut'), size(x.total)], [t('İndirilen'), size(x.done)], [t('Yüklenen'), size(x.up)], ...(x.bt ? [[t('Paylaşım oranı'), nf1.format(x.total ? x.up / x.total : 0)], [t('Eşler'), `${x.peers} (${x.seeds} ${t('tam')})`], ['Info hash', x.hash]] : []), [t('Durum'), statusText(x)]];
        body = `<div class="kv">${kv.map(([k, v]) => `<span>${esc(k)}</span><b class="notr">${esc(String(v))}</b>`).join('')}</div>`;
      }
      det.innerHTML = `<div class="sch-dtabs"><button class="${tab === 'files' ? 'on' : ''}" data-tab="files">${t('Dosyalar')}</button><button class="${tab === 'info' ? 'on' : ''}" data-tab="info">${t('Bilgiler')}</button></div><div class="dbody">${body}</div>`;
    };
    const draw = () => { drawSide(); drawList(); drawDet(); };

    const refresh = async () => {
      if (!host.isConnected) { clearInterval(timer); return; }
      const r = await H.tor('list').catch(() => null);
      if (!r || r.error) { state = r && r.error === 'missing' ? (state === 'installing' ? 'installing' : 'missing') : 'failed'; draw(); return; }
      state = 'ok'; data = r;
      // Odak bir alandaysa (dosya seçim kutusu) ayrıntıyı yeniden çizme
      const keepDet = det.contains(document.activeElement);
      drawSide(); drawList(); if (!keepDet) drawDet();
    };
    const errFor = (r) => ({ uri: t('Bağlantı tanınmadı. magnet:, http(s):// ya da ftp:// ile başlamalı.'), torrent: t('Bu dosya bir torrent dosyası değil.'), read: t('Dosya okunamadı.'), size: t('Torrent dosyası çok büyük.'), path: t('Bu dosyaya erişilemiyor.'), missing: t('Torrent motoru kurulu değil.'), start: t('Torrent motoru başlatılamadı.') })[r && r.error] || t('Eklenemedi.');
    const addUri = async (u) => { const r = await H.tor('addUri', { uri: u }).catch(() => null); if (!r || r.error) { UI.errBox(t('İndirme eklenemedi'), errFor(r)); return; } sel = r.gid; filter = 'all'; UI.hint(t(r.dup ? 'Bu torrent zaten listede' : 'İndirme eklendi')); refresh(); };
    const addFile = async (p) => { const r = await H.tor('addTorrent', { path: p }).catch(() => null); if (!r || r.error) { UI.errBox(t('Torrent eklenemedi'), errFor(r)); return; } sel = r.gid; filter = 'all'; UI.hint(t(r.dup ? 'Bu torrent zaten listede' : 'Torrent eklendi')); refresh(); };

    const settings = async () => {
      if (setOpen) return; setOpen = true;
      const s = await H.tor('settings').catch(() => null) || {};
      const D = await H.userDirs();
      const dirs = [[D.download, t('İndirilenler')], [D.videos, t('Videolar')], [D.music, t('Müzik')], [D.documents, t('Belgeler')], [D.desktop, t('Masaüstü')]].filter((x) => x[0]);
      const cur = s.dir || s.defDir;
      const ov = document.createElement('div'); ov.className = 'sch-set';
      ov.innerHTML = `<form><h3>${t('Schnell ayarları')}</h3>
        <label><span>${t('İndirme klasörü')}</span><select class="tin" name="dir">${dirs.map(([p, n]) => `<option value="${esc(p)}" ${p === cur ? 'selected' : ''}>${esc(n)}</option>`).join('')}${dirs.some((d) => d[0] === cur) ? '' : `<option value="${esc(cur)}" selected class="notr">${esc(cur)}</option>`}</select></label>
        <label><span>${t('İndirme hızı sınırı (KB/s, 0 = sınırsız)')}</span><input class="tin" type="number" min="0" name="down" value="${+s.down || 0}"></label>
        <label><span>${t('Yükleme hızı sınırı (KB/s, 0 = sınırsız)')}</span><input class="tin" type="number" min="0" name="up" value="${+s.up || 0}"></label>
        <label><span>${t('Aynı anda en fazla indirme')}</span><input class="tin" type="number" min="1" max="20" name="max" value="${+s.max || 5}"></label>
        <label class="sch-chk"><input type="checkbox" name="seed" ${s.seed ? 'checked' : ''}><span>${t('İndirme bitince paylaşmaya devam et')}</span></label>
        <label><span>${t('Paylaşım oranı hedefi')}</span><input class="tin" type="number" min="0" step="0.1" name="ratio" value="${s.ratio ?? 1}"></label>
        <label class="sch-chk"><input type="checkbox" name="dht" ${s.dht !== false ? 'checked' : ''}><span>${t('DHT ile eş bul (yeniden başlatınca geçerli)')}</span></label>
        <div class="row"><button type="button" class="sbtn ghost" data-x>${t('Vazgeç')}</button><button class="sbtn">${t('Kaydet')}</button></div></form>`;
      host.appendChild(ov);
      const close = () => { ov.remove(); setOpen = false; };
      ov.querySelector('[data-x]').onclick = close;
      ov.addEventListener('mousedown', (e) => { if (e.target === ov) close(); });
      ov.querySelector('form').onsubmit = async (e) => {
        e.preventDefault(); const f = e.target;
        await H.tor('saveSettings', { dir: f.dir.value, down: +f.down.value, up: +f.up.value, max: +f.max.value, seed: f.seed.checked, ratio: +f.ratio.value, dht: f.dht.checked });
        close(); UI.hint(t('Ayarlar kaydedildi'));
      };
    };

    host.addEventListener('click', async (e) => {
      const tb = e.target.closest('[data-tab]'); if (tb) { tab = tb.dataset.tab; drawDet(); return; }
      const fb = e.target.closest('[data-f]'); if (fb) { filter = fb.dataset.f; draw(); return; }
      const a = e.target.closest('[data-a]');
      if (a) {
        const k = a.dataset.a;
        if (k === 'torrent') { const ps = await UI.pickFiles({ accept: '.torrent', multiple: true }, 'Schnell'); for (const p of ps || []) await addFile(p); }
        if (k === 'link') UI.ask(t('Bağlantı ekle'), t('Magnet ya da indirme bağlantısı'), '', addUri);
        if (k === 'pauseAll' || k === 'resumeAll') { await H.tor(k); refresh(); }
        if (k === 'settings') settings();
        if (k === 'reload') { state = 'loading'; refresh(); }
        if (k === 'install') {
          state = 'installing'; draw();
          if (UI.auth && !(await UI.auth(t('Torrent motorunu (sistem paketi) kurmak için şifreni yaz.'), { admin: true }))) { state = 'missing'; draw(); return; }
          const pr = await H.printingInstall().catch(() => null);
          if (!pr || pr === false || pr.error) { state = 'missing'; draw(); UI.errBox(t('Kurulum başlatılamadı'), t('Bilgisayarı yeniden başlatıp tekrar dene.')); return; }
          const w = setInterval(async () => { const r = await H.tor('available').catch(() => null); if (!host.isConnected) clearInterval(w); if (r && r.available) { clearInterval(w); state = 'ok'; refresh(); } }, 4000);
        }
        return;
      }
      const row = e.target.closest('.sch-row'); if (!row) return;
      const gid = row.dataset.g, x = data.list.find((y) => y.gid === gid);
      const r = e.target.closest('[data-r]');
      if (!r) { sel = sel === gid ? null : gid; listEl.querySelectorAll('.sch-row').forEach((el) => el.classList.toggle('sel', el.dataset.g === sel)); drawDet(); return; }
      const op = r.dataset.r;
      if (op === 'pause' || op === 'resume' || op === 'retry') { const res = await H.tor(op, { gid }); if (op === 'retry' && res && res.gid) sel = res.gid; refresh(); }
      if (op === 'folder' && x) { const one = x.files.length === 1 && x.files[0].path; UI.showFolder(one ? one.replace(/\/[^/]+$/, '') : x.dir); }
      if (op === 'remove' && x) {
        const done = x.status === 'complete' || x.status === 'seeding';
        const v = await UI.choice(t('İndirmeyi kaldır'), `${x.name}`, [['no', t('Vazgeç'), 'ghost'], ['files', t('Dosyalarla sil'), 'ghost'], ['list', done ? t('Listeden kaldır') : t('Durdur ve kaldır'), '']]);
        if (v === 'list' || v === 'files') { await H.tor('remove', { gid, files: v === 'files' }); if (sel === gid) sel = null; refresh(); }
      }
    });
    host.addEventListener('change', async (e) => {
      const c = e.target.closest('[data-fi]'); if (!c) return;
      const x = data.list.find((y) => y.gid === sel); if (!x) return;
      const chosen = [...det.querySelectorAll('[data-fi]')].filter((i) => i.checked).map((i) => i.dataset.fi);
      if (!chosen.length) { c.checked = true; UI.hint(t('En az bir dosya seçili kalmalı')); return; }
      const r = await H.tor('files', { gid: x.gid, select: chosen });
      if (r && r.error) UI.errBox(t('Seçim değiştirilemedi'), t('Bu torrent şu an değiştirilemiyor.'));
    });
    host.addEventListener('dblclick', (e) => {
      const row = e.target.closest('.sch-row'); if (!row || e.target.closest('[data-r]')) return;
      const x = data.list.find((y) => y.gid === row.dataset.g); if (!x) return;
      if ((x.status === 'complete' || x.status === 'seeding') && x.files.length === 1) UI.openFile(x.files[0].path); else UI.showFolder(x.dir);
    });
    host.addEventListener('keydown', (e) => {
      if (e.key === 'Delete' && sel) { const b = listEl.querySelector(`[data-g="${sel}"] [data-r="remove"]`); if (b) b.click(); }
    });
    // Ctrl+V ile magnet/bağlantı yapıştır
    host.addEventListener('paste', (e) => {
      if (e.target.closest('input,textarea,select')) return;
      const s = (e.clipboardData && e.clipboardData.getData('text') || '').trim();
      if (/^(magnet:\?|https?:\/\/|ftp:\/\/)/i.test(s)) { e.preventDefault(); addUri(s); }
    });
    host.tabIndex = -1;

    UI.api({ open: (f) => { if (/^magnet:/i.test(f) || /^(https?|ftp):\/\//i.test(f)) addUri(f); else addFile(f); } });
    draw(); refresh(); timer = setInterval(refresh, 1000);
    if (file) { if (/^magnet:/i.test(file)) addUri(file); else addFile(file); }
  };
})();
