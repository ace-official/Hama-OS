/* Hone: aynı ağdaki Hama OS bilgisayarlarıyla eşleş; dosya, pano, metin ve bağlantı gönder.
   Bağlantı ve şifreleme runtime/hone.js'te. Eşleşme penceresi ve gelen bildirimler kabukta (uygulama kapalıyken de). */
(function () {
  'use strict';
  const CSS = `
.hn{height:100%;width:100%;min-width:0;display:flex;flex-direction:column;background:var(--w-bg);color:var(--w-fg);font-size:14px;overflow:auto;container-type:inline-size}
.hn-in{padding:20px 24px 24px;display:flex;flex-direction:column;gap:22px;max-width:760px;width:100%;margin:0 auto;box-sizing:border-box}
.hn-me{display:flex;align-items:center;gap:14px;padding:16px;border-radius:var(--r);background:var(--w-card)}
.hn-me .ic{width:46px;height:46px;border-radius:calc(var(--r) - 1px);display:grid;place-items:center;background:var(--fill);color:var(--fill-fg);flex:none}
.hn-me .ic svg{width:24px;height:24px}
.hn-me .tx{flex:1;min-width:0}.hn-me b{display:block;font-size:17px;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.hn-me small{display:block;opacity:.68;font-size:12.5px;margin-top:2px}
.hn-opts{display:flex;flex-direction:column;border-radius:var(--r);background:var(--w-card);overflow:hidden}
.hn-opt{display:flex;align-items:center;gap:12px;padding:12px 16px}.hn-opt+.hn-opt{border-top:1px solid var(--w-line)}
.hn-opt .tx{flex:1;min-width:0}.hn-opt small{display:block;opacity:.66;font-size:12.5px;margin-top:2px}
.hn h3{margin:0 0 8px;font-size:13px;font-weight:500;opacity:.72;display:flex;align-items:center;gap:8px}
.hn h3 .sp{width:12px;height:12px;border:2px solid currentColor;border-right-color:transparent;border-radius:50%;animation:hnr 1s linear infinite;opacity:.6}
@keyframes hnr{to{transform:rotate(360deg)}}
.hn-list{display:flex;flex-direction:column;gap:8px}
.hn-dev{display:flex;align-items:center;gap:12px;padding:12px 12px 12px 14px;border-radius:var(--r);background:var(--w-card)}
.hn-dev .ic{width:38px;height:38px;border-radius:calc(var(--r) - 2px);display:grid;place-items:center;background:var(--w-field);flex:none}
.hn-dev .ic svg{width:20px;height:20px}
.hn-dev.off .ic,.hn-dev.off .tx{opacity:.55}
.hn-dev .tx{flex:1;min-width:0}.hn-dev b{display:block;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.hn-dev small{display:block;opacity:.66;font-size:12.5px;margin-top:1px}
.hn-acts{display:flex;gap:4px;flex:none}
.hn-ib{width:36px;height:36px;border-radius:calc(var(--r) - 2px);border:0;background:none;color:inherit;display:grid;place-items:center;cursor:pointer}
.hn-ib:hover{background:var(--w-field)}.hn-ib svg{width:19px;height:19px}
.hn-ib:disabled{opacity:.35;cursor:default;background:none}
.hn-btn{height:34px;padding:0 16px;border-radius:calc(var(--r) - 2px);border:0;background:var(--fill);color:var(--fill-fg);font:inherit;font-size:13.5px;cursor:pointer;flex:none}
.hn-btn.gh{background:var(--soft);color:inherit}.hn-btn.gh:hover{background:var(--soft-h)}
.hn-btn:disabled{opacity:.5;cursor:default}
.hn-empty{padding:18px 16px;border-radius:var(--r);background:var(--w-card);opacity:.75;font-size:13.5px;line-height:1.5}
.hn-x{display:flex;align-items:center;gap:12px;padding:10px 12px 10px 14px;border-radius:calc(var(--r) - 1px);background:var(--w-card)}
.hn-x .tx{flex:1;min-width:0}.hn-x b{display:block;font-weight:400;font-size:13.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.hn-x small{display:block;opacity:.66;font-size:12px;margin-top:2px}
.hn-bar{height:4px;border-radius:2px;background:var(--w-field);margin-top:6px;overflow:hidden}.hn-bar i{display:block;height:100%;background:var(--fill);border-radius:2px}
.hn-x.err small{color:#D9534F;opacity:1}
.hn-drop{outline:2px dashed var(--fill);outline-offset:-2px}
@container (max-width:470px){.hn-in{padding:14px}.hn-acts .hn-ib.opt{display:none}}`;

  window.HamaApps = window.HamaApps || {};
  window.HamaApps.hone = function (host, UI) {
    if (!document.getElementById('hn-css')) { const s = document.createElement('style'); s.id = 'hn-css'; s.textContent = CSS; document.head.appendChild(s); }
    const H = UI.H, I = UI.I, t = UI.t, esc = UI.esc;
    const ic = {
      dev: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M4 5h16a1 1 0 0 1 1 1v10h1.5a.5.5 0 0 1 .5.5v.5a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2v-.5a.5.5 0 0 1 .5-.5H3V6a1 1 0 0 1 1-1zm1 2v9h14V7H5z"/></svg>',
      file: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M12 18v-6M9 14l3-3 3 3"/></svg>',
      clip: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="8" y="3" width="8" height="4" rx="1"/><path d="M16 5h2a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h2"/></svg>',
      text: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H8l-4 4V5a2 2 0 0 1 2-2h13a2 2 0 0 1 2 2z"/></svg>',
      more: '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="5" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="12" cy="19" r="2"/></svg>',
      x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>',
    };
    const ERR = {
      offline: 'Cihaza ulaşılamadı. Açık ve aynı ağda olduğundan emin ol.',
      key: 'Bu cihazın kimliği değişmiş. Eşleşmeyi kaldırıp yeniden eşleştir.',
      remoteUnpaired: 'Karşı cihaz seni artık tanımıyor. Yeniden eşleştir.',
      unpaired: 'Önce bu cihazla eşleş.',
      nofile: 'Dosya okunamadı.',
      failed: 'Gönderilemedi.',
      bad: 'Gönderilemedi.',
    };
    let S = { enabled: true, visible: true, me: { name: '' }, nearby: [], peers: [] };
    const xf = new Map(); // xid -> aktarım
    let scanT = 0, pairing = new Set();
    const root = document.createElement('div'); root.className = 'hn';
    host.innerHTML = ''; host.appendChild(root);
    if (!H || !H.hone) {
      root.innerHTML = `<div class="hn-in"><div class="hn-empty">${esc(t('Hone yalnızca Hama OS üzerinde çalışır.'))}</div></div>`;
      return;
    }
    const sw = (k, on) => `<button class="sw" data-sw="${k}" aria-pressed="${!!on}" aria-label="${esc(t('Aç/kapat'))}"></button>`;
    const fmtSize = (n) => n >= 1073741824 ? (n / 1073741824).toFixed(1) + ' GB' : n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : n >= 1024 ? Math.round(n / 1024) + ' KB' : n + ' B';
    const fail = (r) => { if (r && r.error && r.error !== 'cancel') UI.errBox(t('Hone'), t(ERR[r.error] || ERR.failed)); };

    function render() {
      const near = S.nearby, nearIds = new Set(near.map((n) => n.id));
      const away = S.peers.filter((p) => !nearIds.has(p.id));
      const scanning = Date.now() - scanT < 5000;
      const devRow = (d, paired, online) => {
        const busy = pairing.has(d.id);
        const sub = !online ? t('Eşleşmiş, şu an yakında değil') : paired ? t('Eşleşmiş') : t('Eşleşmemiş');
        const acts = paired && !online ? `<button class="hn-ib" data-a="more" title="${esc(t('Diğer'))}">${ic.more}</button>`
          : paired
          ? `<button class="hn-ib" data-a="file" title="${esc(t('Dosya gönder'))}" ${online ? '' : 'disabled'}>${ic.file}</button>
             <button class="hn-ib opt" data-a="clip" title="${esc(t('Panoyu gönder'))}" ${online ? '' : 'disabled'}>${ic.clip}</button>
             <button class="hn-ib opt" data-a="text" title="${esc(t('Metin ya da bağlantı gönder'))}" ${online ? '' : 'disabled'}>${ic.text}</button>
             <button class="hn-ib" data-a="more" title="${esc(t('Diğer'))}">${ic.more}</button>`
          : `<button class="hn-btn" data-a="pair" ${busy ? 'disabled' : ''}>${esc(busy ? t('Bekleniyor…') : t('Eşleştir'))}</button>`;
        return `<div class="hn-dev${online ? '' : ' off'}" data-id="${esc(d.id)}" data-paired="${paired ? 1 : 0}" data-online="${online ? 1 : 0}">
          <span class="ic">${ic.dev}</span><span class="tx"><b class="notr">${esc(d.name)}</b><small>${esc(sub)}</small></span>
          <span class="hn-acts">${acts}</span></div>`;
      };
      const xs = [...xf.values()].reverse().slice(0, 8);
      root.innerHTML = `<div class="hn-in">
        <div class="hn-me"><span class="ic">${I.hone || ic.dev}</span><span class="tx"><small>${esc(t('Bu bilgisayar'))}</small><b class="notr">${esc(S.me.name || '')}</b></span>
          <button class="hn-btn gh" data-a="rename">${esc(t('Adı değiştir'))}</button></div>
        <div class="hn-opts">
          <div class="hn-opt"><span class="tx">${esc(t('Hone'))}<small>${esc(t('Kapalıyken bu bilgisayar ağda dinlemez ve hiçbir şey alamaz.'))}</small></span>${sw('enabled', S.enabled)}</div>
          ${S.enabled ? `<div class="hn-opt"><span class="tx">${esc(t('Diğer cihazlar beni görsün'))}<small>${esc(t('Kapalıyken yalnızca eşleştiğin cihazlara sen gönderebilirsin; yeni cihazlar seni bulamaz.'))}</small></span>${sw('visible', S.visible)}</div>` : ''}
        </div>
        ${S.enabled ? `<div><h3>${esc(t('Yakındaki Hama cihazları'))}${scanning ? '<span class="sp"></span>' : ''}</h3>
          <div class="hn-list">${near.length ? near.map((d) => devRow(d, d.paired, true)).join('') : `<div class="hn-empty">${esc(t('Yakında Hama cihazı yok. Diğer bilgisayarda da Hone açık olmalı ve iki bilgisayar aynı Wi-Fi ağına bağlı olmalı.'))}</div>`}</div></div>` : ''}
        ${away.length ? `<div><h3>${esc(t('Eşleşmiş cihazlar'))}</h3><div class="hn-list">${away.map((d) => devRow(d, true, false)).join('')}</div></div>` : ''}
        ${xs.length ? `<div><h3>${esc(t('Aktarımlar'))}</h3><div class="hn-list">${xs.map((x) => {
          const pct = x.size ? Math.min(100, Math.round(x.got * 100 / x.size)) : 100;
          const who = x.dir === 'in' ? `${t('Gelen')}: ${x.peer}` : `${t('Giden')}: ${x.peer}`;
          const stx = x.state === 'run' ? `${who} · ${fmtSize(x.got)} / ${fmtSize(x.size)}` : x.state === 'done' ? `${who} · ${t('Tamamlandı')}` : `${who} · ${t('Yarıda kaldı')}`;
          return `<div class="hn-x${x.state === 'error' ? ' err' : ''}" data-x="${esc(x.xid)}"><span class="tx"><b class="notr">${esc(x.name)}</b><small>${esc(stx)}</small>${x.state === 'run' ? `<div class="hn-bar"><i style="width:${pct}%"></i></div>` : ''}</span>
            ${x.state === 'run' ? `<button class="hn-ib" data-a="cancel" title="${esc(t('İptal'))}">${ic.x}</button>` : x.state === 'done' && x.path ? `<button class="hn-btn gh" data-a="show">${esc(t('Göster'))}</button>` : ''}</div>`;
        }).join('')}</div></div>` : ''}
      </div>`;
    }

    async function refresh(scan) {
      if (scan) scanT = Date.now();
      try { S = await H.hone(scan ? 'refresh' : 'status'); } catch { /* */ }
      render();
      if (scan) setTimeout(render, 5100);
    }

    async function sendFiles(id, paths) {
      for (const p of paths || []) { const r = await H.hone('file', { id, path: p }); if (r && r.error) { fail(r); break; } }
    }
    async function sendClip(id) {
      let text = '';
      try { text = await navigator.clipboard.readText(); } catch { /* */ }
      if (!text) { UI.hint(t('Pano boş')); return; }
      const r = await H.hone('clip', { id, text });
      if (r && r.ok) UI.hint(t('Pano gönderildi')); else fail(r);
    }
    function sendText(id) {
      UI.ask(t('Metin ya da bağlantı gönder'), t('Metin'), '', async (v) => {
        const isLink = /^https?:\/\/\S+$/i.test(v);
        const r = await H.hone(isLink ? 'link' : 'text', { id, text: v });
        if (r && r.ok) UI.hint(t('Gönderildi')); else fail(r);
      });
    }

    root.addEventListener('click', async (e) => {
      const s = e.target.closest('[data-sw]');
      if (s) {
        const on = s.getAttribute('aria-pressed') !== 'true';
        S = await H.hone(s.dataset.sw === 'enabled' ? 'setEnabled' : 'setVisible', { on });
        render(); if (s.dataset.sw === 'enabled' && on) refresh(true);
        return;
      }
      const b = e.target.closest('[data-a]'); if (!b) return;
      const a = b.dataset.a, row = b.closest('[data-id]'), id = row && row.dataset.id;
      if (a === 'rename') {
        UI.ask(t('Bu bilgisayarın adı'), t('Diğer cihazlar seni bu adla görür'), S.me.name, async (v) => { const r = await H.hone('setName', { name: v }); if (r && r.me) { S = r; render(); } });
      } else if (a === 'pair') {
        pairing.add(id); render();
        const r = await H.hone('pair', { id });
        pairing.delete(id);
        if (r && r.error) fail(r);
        refresh(false);
      } else if (a === 'file') {
        const p = await UI.pickFiles({ multiple: true });
        if (p && p.length) sendFiles(id, p);
      } else if (a === 'clip') sendClip(id);
      else if (a === 'text') sendText(id);
      else if (a === 'more') {
        const online = row.dataset.online === '1';
        const r = b.getBoundingClientRect();
        UI.ctxMenu(r.left, r.bottom + 4, [
          ...(online ? [[t('Panoyu gönder'), () => sendClip(id)], [t('Metin ya da bağlantı gönder'), () => sendText(id)]] : []),
          [t('Eşleşmeyi kaldır'), async () => {
            const name = row.querySelector('b').textContent;
            if (await UI.confirm(t('Eşleşme kaldırılsın mı?'), `${name}: ${t('Bu cihazla yeniden dosya alıp vermek için tekrar eşleşmen gerekir.')}`)) { S = await H.hone('unpair', { id }); render(); }
          }],
        ]);
      } else if (a === 'cancel') {
        H.hone('cancel', { xid: b.closest('[data-x]').dataset.x });
      } else if (a === 'show') {
        const x = xf.get(b.closest('[data-x]').dataset.x); if (x && x.path) UI.openFile(x.path);
      }
    });

    // Bir cihazın üstüne dosya bırakınca gönder (Hama Dosyalar'dan sürüklenen yollar)
    root.addEventListener('dragover', (e) => { const r = e.target.closest('.hn-dev[data-paired="1"][data-online="1"]'); if (!r) return; e.preventDefault(); r.classList.add('hn-drop'); });
    root.addEventListener('dragleave', (e) => { const r = e.target.closest('.hn-dev'); if (r) r.classList.remove('hn-drop'); });
    root.addEventListener('drop', (e) => {
      const r = e.target.closest('.hn-dev[data-paired="1"][data-online="1"]'); if (!r) return;
      e.preventDefault(); r.classList.remove('hn-drop');
      const txt = e.dataTransfer.getData('text/plain') || '';
      const paths = [...(e.dataTransfer.files || [])].map((f) => f.path).filter(Boolean);
      const fromText = txt.split('\n').map((x) => x.trim()).filter((x) => x.startsWith('/'));
      sendFiles(r.dataset.id, paths.length ? paths : fromText);
    });

    UI.api({
      hone(ev) {
        if (ev.type === 'nearby') { S.nearby = ev.list; render(); }
        else if (ev.type === 'pairDone' || ev.type === 'pairFail') refresh(false);
        else if (ev.type === 'xfer') {
          const peer = ev.dir === 'in' ? (ev.from && ev.from.name) : (ev.to && ev.to.name);
          xf.set(ev.xid, { ...(xf.get(ev.xid) || {}), ...ev, peer: peer || '' });
          if (xf.size > 30) xf.delete(xf.keys().next().value);
          render();
        }
      },
    });
    refresh(true);
  };
})();
