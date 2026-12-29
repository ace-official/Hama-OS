/* Notlar: birden çok not, arama, sabitleme.
   Notlar yazarken kendiliğinden saklanır (kabuğun deposu). "Kaydet" notu gerçek bir dosyaya yazar:
   ilk seferde yer ve ad sorar, sonra aynı dosyanın üzerine kaydeder. */
(function () {
  'use strict';
  const CSS = `
.notesapp{height:100%;display:flex;background:var(--w-bg);color:var(--w-fg);font-size:14px;position:relative;overflow:hidden;container-type:inline-size}
.nt-side{width:260px;flex:none;display:flex;flex-direction:column;border-right:1px solid var(--w-line);min-height:0}
.nt-top{display:flex;align-items:center;gap:8px;padding:12px 12px 8px}
.nt-q{flex:1;min-width:0;display:flex;align-items:center;gap:8px;height:36px;padding:0 12px;border-radius:3px;background:var(--w-field)}
.nt-q svg{width:16px;height:16px;opacity:.6;flex:none}
.nt-q input{flex:1;min-width:0;border:0;background:none;color:inherit;font:inherit;font-size:13.5px;outline:none}
.nt-new{width:36px;height:36px;border-radius:3px;border:0;background:var(--fill);color:var(--fill-fg);display:grid;place-items:center;cursor:pointer;flex:none}
.nt-new svg{width:18px;height:18px}
.nt-list{flex:1;min-height:0;overflow:auto;padding:2px 8px 10px}
.nt-sec{font-size:12px;opacity:.6;padding:10px 8px 4px}
.nt-it{display:block;width:100%;text-align:left;border:0;background:none;color:inherit;font:inherit;padding:9px 10px;border-radius:3px;cursor:pointer}
.nt-it:hover{background:var(--w-field)}
.nt-it.on{background:color-mix(in srgb,currentColor 13%,transparent)}
.nt-it b{display:flex;align-items:center;gap:6px;font-weight:500;font-size:13.5px;white-space:nowrap;overflow:hidden}
.nt-it b span{overflow:hidden;text-overflow:ellipsis}
.nt-it b svg{width:13px;height:13px;flex:none;opacity:.6}
.nt-it small{display:block;font-size:12px;opacity:.65;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:2px}
.nt-it small i{font-style:normal;opacity:.85;margin-right:6px}
.nt-nores{padding:24px 10px;text-align:center;font-size:13px;opacity:.55}
.nt-main{flex:1;min-width:0;display:flex;flex-direction:column;min-height:0}
.nt-bar{display:flex;align-items:center;gap:4px;padding:8px 10px 8px 14px;border-bottom:1px solid var(--w-line);min-height:52px}
.nt-st{flex:1;min-width:0;font-size:12.5px;opacity:.6;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.nt-ib{width:36px;height:36px;border-radius:3px;border:0;background:none;color:inherit;display:grid;place-items:center;cursor:pointer;flex:none;opacity:.8}
.nt-ib:hover{background:var(--w-field);opacity:1}.nt-ib svg{width:18px;height:18px}
.nt-ib.on{color:var(--filt,var(--fill));opacity:1}
.nt-ib.nt-back{display:none}
.nt-save{height:34px;padding:0 16px;border-radius:3px;border:0;background:var(--fill);color:var(--fill-fg);font:inherit;font-size:13.5px;cursor:pointer;margin-left:4px;flex:none}
.nt-save.done{background:var(--w-field);color:inherit}
.nt-ed{flex:1;min-height:0;width:100%;border:0;resize:none;background:none;color:inherit;padding:18px 24px;font:var(--nt-fs,15px)/1.65 var(--font);outline:none;display:block}
.nt-ed::placeholder{color:inherit;opacity:.4}
.nt-foot{display:flex;gap:14px;padding:6px 24px 10px;font-size:12px;opacity:.55;flex-wrap:wrap}
.nt-empty{flex:1;display:flex;align-items:center;justify-content:center;text-align:center;padding:0 20px 40px;font-size:15px;opacity:.5}
@container (max-width:600px){
  .nt-side{width:100%;border-right:0}
  .notesapp.nt-open .nt-side{display:none}.notesapp:not(.nt-open) .nt-main{display:none}
  .nt-ib.nt-back{display:grid}.nt-bar{padding-left:6px}
}`;

  const KEY = 'hama:notes2';
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

  function load() {
    let d = null;
    try { d = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { d = null; }
    if (!d || !Array.isArray(d.notes)) {
      d = { v: 1, notes: [], sel: null, fs: 15 };
      // Eski Notlar uygulamasının tek notu ilk not olur
      let old = ''; try { old = localStorage.getItem('hama:notes') || ''; } catch { /* yoksay */ }
      if (old.trim()) { const n = { id: uid(), text: old, created: Date.now(), at: Date.now() }; d.notes.push(n); d.sel = n.id; }
    }
    return d;
  }

  window.HamaApps = window.HamaApps || {};
  window.HamaApps.notes = function (host, UI) {
    if (!document.getElementById('nt-css')) { const s = document.createElement('style'); s.id = 'nt-css'; s.textContent = CSS; document.head.appendChild(s); }
    const { I, esc, H } = UI, t = UI.t, en = UI.lang === 'en';
    const D = load();
    let q = '', saveT = null;

    const store = () => { clearTimeout(saveT); saveT = null; try { localStorage.setItem(KEY, JSON.stringify(D)); return true; } catch { return false; } };
    const later = () => { clearTimeout(saveT); saveT = setTimeout(store, 400); };
    const cur = () => D.notes.find((n) => n.id === D.sel) || null;
    const title = (n) => { const l = (n.text || '').split('\n').find((x) => x.trim()); return l ? l.trim().slice(0, 80) : t('Yeni not'); };
    const snippet = (n) => { const ls = (n.text || '').split('\n').filter((x) => x.trim()); return (ls[1] || '').trim().slice(0, 120); };
    const loc = en ? 'en-GB' : 'tr-TR';
    const day0 = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x.getTime(); };
    const when = (ts) => {
      const today = day0(Date.now()), d = day0(ts);
      if (d === today) return new Date(ts).toLocaleTimeString(loc, { hour: '2-digit', minute: '2-digit' });
      if (d === today - 864e5) return t('Dün');
      if (today - d < 6 * 864e5) return new Date(ts).toLocaleDateString(loc, { weekday: 'long' });
      return new Date(ts).toLocaleDateString(loc, { day: 'numeric', month: 'short', year: d < new Date(new Date().getFullYear(), 0, 1).getTime() ? 'numeric' : undefined });
    };
    const fullWhen = (ts) => new Date(ts).toLocaleString(loc, { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
    const base = (p) => String(p || '').split('/').pop();

    host.innerHTML = `<div class="notesapp">
      <div class="nt-side">
        <div class="nt-top"><label class="nt-q">${I.search}<input type="search" spellcheck="false" placeholder="${esc(t('Notlarda ara'))}"></label>
          <button class="nt-new" title="${esc(t('Yeni not'))} (Ctrl+N)" aria-label="${esc(t('Yeni not'))}">${I.plus}</button></div>
        <div class="nt-list"></div>
      </div>
      <div class="nt-main"></div>
    </div>`;
    const root = host.firstElementChild, list = root.querySelector('.nt-list'), main = root.querySelector('.nt-main'), qIn = root.querySelector('.nt-q input');
    let ed = null;

    function renderList() {
      const ql = q.toLocaleLowerCase(loc);
      const ns = D.notes.filter((n) => !ql || (n.text || '').toLocaleLowerCase(loc).includes(ql))
        .sort((a, b) => (b.pin ? 1 : 0) - (a.pin ? 1 : 0) || b.at - a.at);
      if (!ns.length) { list.innerHTML = `<div class="nt-nores">${esc(q ? t('Eşleşen not yok.') : t('Henüz not yok.'))}</div>`; return; }
      const pins = ns.filter((n) => n.pin), rest = ns.filter((n) => !n.pin);
      const item = (n) => `<button class="nt-it${n.id === D.sel ? ' on' : ''}" data-id="${n.id}"><b>${n.pin ? I.star : ''}<span>${esc(title(n))}</span></b><small><i>${esc(when(n.at))}</i>${esc(snippet(n))}</small></button>`;
      list.innerHTML = (pins.length ? `<div class="nt-sec">${esc(t('Sabitlenmiş'))}</div>${pins.map(item).join('')}${rest.length ? `<div class="nt-sec">${esc(t('Notlar'))}</div>` : ''}` : '') + rest.map(item).join('');
    }

    function counts(n) {
      const s = n.text || '', w = (s.match(/\S+/g) || []).length;
      return `<span>${w} ${esc(t('kelime'))}</span><span>${s.length} ${esc(t('karakter'))}</span><span>${esc(t('Düzenlendi'))}: ${esc(fullWhen(n.at))}</span>`;
    }
    function status(n) {
      if (!n.file) return '';
      if (n.gone) return t('Dosya silinmiş');
      return n.fdirty ? t('Dosyaya kaydedilmedi') : base(n.file);
    }
    function syncBar() {
      const n = cur(); if (!n) return;
      const st = main.querySelector('.nt-st'), sv = main.querySelector('.nt-save'), pin = main.querySelector('[data-a="pin"]');
      if (st) { st.textContent = status(n); st.title = n.file || ''; }
      if (sv) { const done = n.file && !n.fdirty && !n.gone; sv.classList.toggle('done', !!done); sv.textContent = done ? t('Kaydedildi') : t('Kaydet'); }
      if (pin) { pin.classList.toggle('on', !!n.pin); pin.title = n.pin ? t('Sabitlemeyi kaldır') : t('Sabitle'); }
      const f = main.querySelector('.nt-foot'); if (f) f.innerHTML = counts(n);
      UI.setTitle && UI.setTitle(n.text.trim() ? title(n) : '');
    }

    // Kaydedilen dosya sonradan silinmiş ya da taşınmış olabilir (Dosyalar, Hama Security): "Kaydedildi" görünmesin
    async function checkFile() {
      const n = cur(); if (!n || !n.file || !H || !H.fsInfo) return;
      const p = n.file; let i; try { i = await H.fsInfo(p); } catch { return; }
      const gone = !i || !!i.dir;
      if (n.file !== p || gone === !!n.gone) return;
      if (gone) n.gone = true; else delete n.gone;
      store(); if (cur() === n) syncBar();
    }
    function renderMain(focus) {
      const n = cur();
      root.classList.toggle('nt-open', !!n);
      if (!n) {
        ed = null; UI.setTitle && UI.setTitle('');
        main.innerHTML = `<div class="nt-bar"><button class="nt-ib nt-back" data-a="back" title="${esc(t('Notlar'))}">${I.back}</button><span class="nt-st"></span></div>
          <p class="nt-empty">${esc(D.notes.length ? t('Bir not seç ya da yeni not oluştur.') : t('Henüz not yok. Yeni not için + düğmesine bas.'))}</p>`;
        return;
      }
      main.innerHTML = `<div class="nt-bar">
          <button class="nt-ib nt-back" data-a="back" title="${esc(t('Notlar'))}" aria-label="${esc(t('Notlar'))}">${I.back}</button>
          <span class="nt-st"></span>
          <button class="nt-ib" data-a="pin" aria-label="${esc(t('Sabitle'))}">${I.star}</button>
          <button class="nt-ib" data-a="more" title="${esc(t('Daha fazla'))}" aria-label="${esc(t('Daha fazla'))}">${I.more}</button>
          <button class="nt-save" data-a="save" title="${esc(t('Dosya olarak kaydet'))} (Ctrl+S)"></button>
        </div>
        <textarea class="nt-ed" spellcheck="false" placeholder="${esc(t('Not yaz…'))}"></textarea>
        <div class="nt-foot"></div>`;
      ed = main.querySelector('.nt-ed'); ed.value = n.text || '';
      root.style.setProperty('--nt-fs', (D.fs || 15) + 'px');
      ed.addEventListener('input', () => {
        const c = cur(); if (!c) return;
        c.text = ed.value; c.at = Date.now(); if (c.file) c.fdirty = true;
        later(); syncBar(); renderList();
      });
      syncBar(); checkFile();
      if (focus) { ed.focus(); ed.setSelectionRange(ed.value.length, ed.value.length); }
    }

    function select(id, focus) { D.sel = id; store(); renderList(); renderMain(focus); }
    function newNote() {
      const e = cur(); if (e && !e.text.trim() && !e.file) { renderMain(true); return; } // boş not zaten açık
      const n = { id: uid(), text: '', created: Date.now(), at: Date.now() };
      D.notes.push(n); q = ''; qIn.value = ''; select(n.id, true);
    }
    // Boş bırakılan notlar listede birikmesin
    function dropEmpty(except) {
      const before = D.notes.length;
      D.notes = D.notes.filter((n) => n.id === except || n.text.trim() || n.file);
      if (D.notes.length !== before) store();
    }

    async function saveFile(as) {
      const n = cur(); if (!n || !H) return;
      let p = n.file;
      if (as || !p) {
        const nm = title(n).replace(/[\\/:*?"<>|\n\r\t]+/g, ' ').replace(/^\.+/, '').trim().slice(0, 60) || t('Not');
        const r = await UI.pickSave({ kind: 'documents', name: nm + '.txt', formats: [['txt', t('Metin')], ['md', 'Markdown']] });
        if (!r || !r.path) return;
        p = r.path;
      }
      const ok = await H.fsWrite(p, n.text || '').catch(() => false);
      // Dosyanın klasörü de silinmiş: yeni yer sorulur
      if (!ok && n.gone && !as) { saveFile(true); return; }
      if (!ok) { UI.errBox(t('Kaydedilemedi'), t('Dosyaya yazılamadı.')); return; }
      n.file = p; n.fdirty = false; delete n.gone; store(); syncBar();
      UI.hint && UI.hint(`${base(p)} ${t('kaydedildi')}`);
      if (ed) ed.focus();
    }
    async function openFile() {
      if (!H) return;
      const ps = await UI.pickFiles({ accept: '.txt,.md' });
      const p = ps && ps[0]; if (!p) return;
      const txt = await H.fsRead(p, 'text').catch(() => null);
      if (txt === null) { UI.errBox(t('Dosya açılamadı'), t('Dosya okunamadı ya da 2 MB\'tan büyük.')); return; }
      const ex = D.notes.find((n) => n.file === p);
      if (ex) { ex.text = txt; ex.fdirty = false; delete ex.gone; ex.at = Date.now(); select(ex.id, true); return; }
      const n = { id: uid(), text: txt, created: Date.now(), at: Date.now(), file: p };
      D.notes.push(n); select(n.id, true);
    }
    async function del() {
      const n = cur(); if (!n) return;
      if (n.text.trim() && !(await UI.confirm(t('Not silinsin mi?'), `"${title(n)}" ${t('kalıcı olarak silinir.')}${n.file ? ' ' + t('Kaydettiğin dosya silinmez.') : ''}`, t('Sil')))) return;
      D.notes = D.notes.filter((x) => x.id !== n.id);
      const nx = D.notes.slice().sort((a, b) => (b.pin ? 1 : 0) - (a.pin ? 1 : 0) || b.at - a.at)[0];
      D.sel = nx ? nx.id : null; store(); renderList(); renderMain(false);
    }
    function more(btn) {
      const n = cur(); if (!n) return;
      const r = btn.getBoundingClientRect();
      const sz = (v) => () => { D.fs = v; store(); root.style.setProperty('--nt-fs', v + 'px'); };
      UI.ctxMenu(r.left, r.bottom + 4, [
        [t('Farklı kaydet…'), () => saveFile(true)],
        [t('Dosyadan aç…'), openFile],
        [t('Tümünü kopyala'), () => { try { navigator.clipboard.writeText(n.text || ''); UI.hint && UI.hint(t('Kopyalandı')); } catch { /* yoksay */ } }],
        [`${t('Yazı boyutu')}: ${t('Küçük')}${D.fs === 13 ? ' ✓' : ''}`, sz(13)],
        [`${t('Yazı boyutu')}: ${t('Orta')}${(D.fs || 15) === 15 ? ' ✓' : ''}`, sz(15)],
        [`${t('Yazı boyutu')}: ${t('Büyük')}${D.fs === 18 ? ' ✓' : ''}`, sz(18)],
        [t('Notu sil'), del],
      ]);
    }

    root.addEventListener('click', (e) => {
      const it = e.target.closest('.nt-it');
      if (it) { if (it.dataset.id !== D.sel) dropEmpty(it.dataset.id); select(it.dataset.id, true); return; }
      if (e.target.closest('.nt-new')) { newNote(); return; }
      const b = e.target.closest('[data-a]'); if (!b) return;
      const a = b.dataset.a, n = cur();
      if (a === 'back') { dropEmpty(null); D.sel = null; store(); renderList(); renderMain(false); return; }
      if (a === 'pin' && n) { n.pin = !n.pin; store(); renderList(); syncBar(); return; }
      if (a === 'save') { saveFile(false); return; }
      if (a === 'more') { more(b); return; }
    });
    qIn.addEventListener('input', () => { q = qIn.value.trim(); renderList(); });
    qIn.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && qIn.value) { e.preventDefault(); e.stopPropagation(); qIn.value = ''; q = ''; renderList(); }
      if (e.key === 'Enter') { const f = list.querySelector('.nt-it'); if (f) { e.preventDefault(); select(f.dataset.id, true); } }
    });
    host.addEventListener('keydown', (e) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k === 's') { e.preventDefault(); e.stopPropagation(); saveFile(e.shiftKey); }
      else if (k === 'n') { e.preventDefault(); e.stopPropagation(); newNote(); }
      else if (k === 'f') { e.preventDefault(); e.stopPropagation(); qIn.focus(); qIn.select(); }
    });
    if (!host.hasAttribute('tabindex')) host.setAttribute('tabindex', '-1');

    // Kapanırken bekleyen değişiklik hemen yazılır; notlar zaten saklandığı için soru sorulmaz
    UI.beforeClose && UI.beforeClose(async () => { dropEmpty(null); store(); return true; });
    window.addEventListener('beforeunload', store);
    const chk = setInterval(() => { if (!document.hidden) checkFile(); }, 3000);
    window.addEventListener('focus', checkFile);
    UI.onClose && UI.onClose(() => { clearInterval(chk); window.removeEventListener('focus', checkFile); window.removeEventListener('beforeunload', store); });

    if (D.sel && !cur()) D.sel = null;
    if (!D.sel && D.notes.length) D.sel = D.notes.slice().sort((a, b) => (b.pin ? 1 : 0) - (a.pin ? 1 : 0) || b.at - a.at)[0].id;
    renderList(); renderMain(true);
  };
})();
