/* Terminal: yalnızca "Hama OS Developer" açılışında. Root kabuğu hama-devshell servisinde çalışır, burada çizilir (xterm.js).
   Kısayollar: Ctrl+Shift+T sekme, Ctrl+Shift+W kapat, Ctrl+Shift+C/V kopyala/yapıştır, Ctrl +/-/0 yazı boyutu. */
(function () {
  'use strict';
  const CSS = `
.tm{height:100%;display:flex;flex-direction:column;background:#16131c;color:#e9e5f0}
.tm-tabs{display:flex;align-items:center;gap:2px;height:36px;padding:0 6px;flex:none;background:#1f1b27;overflow-x:auto;scrollbar-width:none}
.tm-tab{display:flex;align-items:center;gap:8px;height:28px;padding:0 6px 0 12px;border:0;border-radius:5px;background:none;color:#b9b2c6;font:inherit;font-size:13px;cursor:pointer;white-space:nowrap;transition:background .14s,color .14s}
.tm-tab:hover{background:#2a2534;color:#e9e5f0}.tm-tab.on{background:#35303f;color:#fff}
.tm-x{width:20px;height:20px;display:grid;place-items:center;border-radius:4px;opacity:.7}.tm-x:hover{background:#ffffff1f;opacity:1}
.tm-x svg{width:12px;height:12px}
.tm-add{width:28px;height:28px;flex:none;border:0;border-radius:5px;background:none;color:#b9b2c6;display:grid;place-items:center;cursor:pointer}.tm-add:hover{background:#2a2534;color:#fff}
.tm-add svg{width:16px;height:16px}
.tm-body{flex:1;min-height:0;position:relative}
.tm-pane{position:absolute;inset:0;padding:10px 4px 6px 12px;visibility:hidden}.tm-pane.on{visibility:visible}
.tm-pane .xterm{height:100%}.tm-pane .xterm-viewport{background:transparent!important}
.tm-pane .xterm-viewport{scrollbar-color:#ffffff2e transparent}
.tm-msg{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;text-align:center;padding:24px;font-size:14px;color:#cfc8db}
.tm-msg button{height:34px;padding:0 18px;border:0;border-radius:6px;background:var(--fill);color:var(--fill-fg);font:inherit;font-size:13.5px;cursor:pointer}`;
  const X = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>';
  const PLUS = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>';
  const THEME = { background: '#16131c', foreground: '#e9e5f0', cursor: '#e9e5f0', cursorAccent: '#16131c', selectionBackground: '#5a5070',
    black: '#2b2633', red: '#ff7b85', green: '#7fd88f', yellow: '#f0c674', blue: '#7fb0ff', magenta: '#d79bff', cyan: '#73d5de', white: '#d8d2e2',
    brightBlack: '#7d748c', brightRed: '#ff9aa2', brightGreen: '#a2e8ae', brightYellow: '#ffdb95', brightBlue: '#a8caff', brightMagenta: '#e6bcff', brightCyan: '#9be7ee', brightWhite: '#ffffff' };
  const load = (src) => new Promise((ok, no) => { if (window.Terminal && window.FitAddon) return ok(); const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = no; document.head.appendChild(s); });

  window.HamaApps = window.HamaApps || {};
  window.HamaApps.terminal = async function (host, UI) {
    const { H, t } = UI;
    host.innerHTML = `<style>${CSS}</style><div class="tm"><div class="tm-tabs"><button class="tm-add" title="${t('Yeni sekme')}" aria-label="${t('Yeni sekme')}">${PLUS}</button></div><div class="tm-body"></div></div>`;
    if (!document.querySelector('link[data-xterm]')) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'lib/xterm.css'; l.dataset.xterm = '1'; document.head.appendChild(l); }
    const bar = host.querySelector('.tm-tabs'), body = host.querySelector('.tm-body'), add = host.querySelector('.tm-add');
    const tabs = []; let cur = null, seq = 0, fs = 14;
    try { fs = Math.min(28, Math.max(9, +localStorage.getItem('hama:term-size') || 14)); } catch { /* */ }

    const message = (text, retry) => { body.querySelector('.tm-msg')?.remove(); const m = document.createElement('div'); m.className = 'tm-msg'; m.innerHTML = `<span>${t(text)}</span>${retry ? `<button>${t('Tekrar dene')}</button>` : ''}`; if (retry) m.querySelector('button').onclick = () => { m.remove(); open(); }; body.appendChild(m); };
    try { await load('lib/xterm.js'); await document.fonts.load('14px "Ubuntu Mono"').catch(() => {}); } catch { message('Terminal dosyaları bulunamadı.'); return; }

    const fit = (T) => { if (!T || !T.pane.offsetWidth) return; try { T.fit.fit(); } catch { /* */ } if (T.id && (T.cols !== T.x.cols || T.rows !== T.x.rows)) { T.cols = T.x.cols; T.rows = T.x.rows; H.termSize(T.id, T.cols, T.rows); } };
    const show = (T) => { cur = T; tabs.forEach((x) => { x.btn.classList.toggle('on', x === T); x.pane.classList.toggle('on', x === T); }); if (T) { fit(T); T.x.focus(); T.btn.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } };
    const drop = (T, kill) => { const i = tabs.indexOf(T); if (i < 0) return; tabs.splice(i, 1); if (kill && T.id) H.termClose(T.id); T.x.dispose(); T.btn.remove(); T.pane.remove();
      if (!tabs.length) { UI.close(); return; } if (cur === T) show(tabs[Math.min(i, tabs.length - 1)]); };
    const zoom = (n) => { fs = Math.min(28, Math.max(9, n)); try { localStorage.setItem('hama:term-size', fs); } catch { /* */ } tabs.forEach((T) => { T.x.options.fontSize = fs; }); fit(cur); };
    const paste = async (T) => { let s = ''; try { s = await navigator.clipboard.readText(); } catch { /* */ } if (s) T.x.paste(s); };
    const copy = (T) => { const s = T.x.getSelection(); if (s) navigator.clipboard.writeText(s).catch(() => {}); return !!s; };

    async function open() {
      let r = await H.termOpen(80, 24).catch(() => null);
      if (r && r.error === 'auth') {
        if (!await UI.auth('Root terminalini açmak için şifreni yaz.', { admin: true })) { if (!tabs.length) message('Terminal şifrenle açılır.', true); return; }
        r = await H.termOpen(80, 24).catch(() => null);
      }
      if (!host.isConnected) { if (r && r.id) H.termClose(r.id); return; }
      if (!r || !r.id) { if (!tabs.length) message('Terminal açılamadı.', true); else UI.hint(t('Terminal açılamadı.')); return; }
      const T = { id: r.id, n: ++seq };
      T.btn = document.createElement('button'); T.btn.className = 'tm-tab'; T.btn.innerHTML = `<span class="notr">root</span><span class="tm-x" role="button" aria-label="${t('Kapat')}">${X}</span>`;
      T.pane = document.createElement('div'); T.pane.className = 'tm-pane';
      bar.insertBefore(T.btn, add); body.appendChild(T.pane); tabs.push(T);
      T.x = new window.Terminal({ fontFamily: '"Ubuntu Mono","Liberation Mono",monospace', fontSize: fs, lineHeight: 1.15, cursorBlink: true, scrollback: 5000, theme: THEME, allowTransparency: false });
      T.fit = new window.FitAddon.FitAddon(); T.x.loadAddon(T.fit); T.x.open(T.pane);
      T.btn.onclick = (e) => { if (e.target.closest('.tm-x')) drop(T, true); else show(T); };
      T.btn.onauxclick = (e) => { if (e.button === 1) drop(T, true); };
      T.x.onData((d) => H.termWrite(T.id, d));
      T.x.onTitleChange((s) => { T.btn.firstChild.textContent = String(s).slice(0, 40) || 'root'; });
      T.x.attachCustomKeyEventHandler((e) => {
        if (e.type !== 'keydown' || !e.ctrlKey || e.altKey) return true;
        const k = e.key.toLowerCase();
        if (e.shiftKey && k === 'c') { e.preventDefault(); copy(T); return false; }
        if (e.shiftKey && k === 'v') { e.preventDefault(); paste(T); return false; }
        if (e.shiftKey && k === 't') { e.preventDefault(); open(); return false; }
        if (e.shiftKey && k === 'w') { e.preventDefault(); drop(T, true); return false; }
        if (k === '+' || k === '=') { e.preventDefault(); zoom(fs + 1); return false; }
        if (k === '-') { e.preventDefault(); zoom(fs - 1); return false; }
        if (k === '0' && !e.shiftKey) { e.preventDefault(); zoom(14); return false; }
        if (e.key === 'Tab' && tabs.length > 1) { e.preventDefault(); show(tabs[(tabs.indexOf(T) + (e.shiftKey ? tabs.length - 1 : 1)) % tabs.length]); return false; }
        return true;
      });
      T.pane.oncontextmenu = (e) => { e.preventDefault(); if (!copy(T)) paste(T); else T.x.clearSelection(); };
      show(T);
      const q = early.get(T.id); if (q) { early.delete(T.id); q.forEach((d) => got(d)); }
    }
    // Kabuğun ilk satırları pencere hazır olmadan gelebilir: o ana kadar bekletilir
    const early = new Map();
    const got = (m) => { const T = tabs.find((x) => x.id === m.id); if (!T) { if (!m.end) { const a = early.get(m.id) || []; a.push(m); early.set(m.id, a); } return; } if (m.end) { T.id = 0; drop(T); } else T.x.write(m.d); };
    const off = H.onTerm(got);
    add.onclick = () => open();
    const ro = new ResizeObserver(() => fit(cur)); ro.observe(body);
    UI.onClose(() => { off(); ro.disconnect(); tabs.forEach((T) => { if (T.id) H.termClose(T.id); }); });
    open();
  };
})();
