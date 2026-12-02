// Hama Ofis: Belge, Tablo, Sunum. Kabuk (index.html) bu dosyayı ofis uygulaması ilk açıldığında yükler
// ve HamaOffice.docs/sheets/slides(el, UI, file) çağırır. UI: kabuğun verdiği yardımcılar.
'use strict';
(() => {
  const libs = {};
  const loadLib = (src) => libs[src] || (libs[src] = new Promise((ok, no) => {
    const s = document.createElement('script'); s.src = 'lib/' + src; s.onload = ok; s.onerror = () => no(new Error(src)); document.head.appendChild(s);
  }));
  const loadCss = (href) => { if (!document.querySelector(`link[href="lib/${href}"]`)) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'lib/' + href; document.head.appendChild(l); } };
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const base = (p) => String(p || '').split('/').pop();
  const ext = (p) => (String(p).match(/\.([a-z0-9]+)$/i) || [, ''])[1].toLowerCase();

  // ---------- Güvenli HTML: açılan belgeler kabuk sayfasında gösterildiği için betik/olay içeremez ----------
  const OK_TAGS = new Set(['P', 'DIV', 'BR', 'HR', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'B', 'STRONG', 'I', 'EM', 'U', 'S', 'STRIKE', 'DEL', 'SUB', 'SUP', 'SPAN', 'FONT',
    'A', 'UL', 'OL', 'LI', 'BLOCKQUOTE', 'PRE', 'CODE', 'TABLE', 'THEAD', 'TBODY', 'TFOOT', 'TR', 'TD', 'TH', 'IMG', 'MARK']);
  const OK_CSS = ['color', 'background-color', 'font-size', 'font-family', 'font-weight', 'font-style', 'text-decoration', 'text-decoration-line', 'text-align', 'margin-left', 'padding-left', 'width', 'border', 'border-collapse', 'vertical-align'];
  function cleanStyle(st) {
    const out = [];
    for (const decl of String(st || '').split(';')) {
      const i = decl.indexOf(':'); if (i < 0) continue;
      const k = decl.slice(0, i).trim().toLowerCase(), v = decl.slice(i + 1).trim();
      if (OK_CSS.includes(k) && !/url\s*\(|expression|javascript:|@import|[<>]/i.test(v) && v.length < 120) out.push(`${k}:${v}`);
    }
    return out.join(';');
  }
  function sanitize(html) {
    const doc = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html');
    const walk = (node) => {
      for (const c of [...node.childNodes]) {
        if (c.nodeType === 3) continue;
        if (c.nodeType !== 1) { c.remove(); continue; }
        if (!OK_TAGS.has(c.tagName)) {
          if (['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'TEMPLATE', 'SVG', 'MATH', 'NOSCRIPT', 'TITLE', 'HEAD', 'META', 'LINK', 'BASE', 'FORM', 'INPUT', 'BUTTON', 'TEXTAREA', 'SELECT'].includes(c.tagName)) { c.remove(); continue; }
          walk(c); c.replaceWith(...c.childNodes); continue;
        }
        for (const a of [...c.attributes]) {
          const n = a.name.toLowerCase(), v = a.value;
          const keep = (n === 'style') || (n === 'href' && c.tagName === 'A' && /^(https?:|mailto:)/i.test(v)) ||
            (n === 'src' && c.tagName === 'IMG' && /^data:image\/(png|jpe?g|gif|webp|bmp);base64,/i.test(v)) ||
            (['colspan', 'rowspan'].includes(n) && /^\d{1,2}$/.test(v)) || (['width', 'height'].includes(n) && c.tagName === 'IMG' && /^\d{1,4}$/.test(v)) ||
            (n === 'color' && c.tagName === 'FONT' && /^#?[0-9a-z]{3,20}$/i.test(v));
          if (!keep) c.removeAttribute(a.name);
          else if (n === 'style') { const cs = cleanStyle(v); if (cs) c.setAttribute('style', cs); else c.removeAttribute('style'); }
        }
        if (c.tagName === 'A') { c.setAttribute('target', '_blank'); c.setAttribute('rel', 'noopener'); }
        walk(c);
      }
    };
    walk(doc.body);
    return doc.body.innerHTML;
  }

  // ---------- Renk ve birim yardımcıları ----------
  const toHex = (c) => {
    if (!c) return null; c = c.trim();
    let m = c.match(/^#([0-9a-f]{6})$/i); if (m) return m[1].toUpperCase();
    m = c.match(/^#([0-9a-f]{3})$/i); if (m) return m[1].split('').map((x) => x + x).join('').toUpperCase();
    m = c.match(/^rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)$/i);
    if (m) { if (m[4] !== undefined && +m[4] === 0) return null; return [m[1], m[2], m[3]].map((x) => (+x).toString(16).padStart(2, '0')).join('').toUpperCase(); }
    return null;
  };
  const pxToHalfPt = (px) => Math.round(parseFloat(px) * 0.75 * 2);

  // ---------- DOCX dışa aktarma: düzenleyicinin DOM'u -> docx kütüphanesi ----------
  async function htmlToDocx(root) {
    const D = window.docx;
    const blocks = [];
    const numbering = { config: [{ reference: 'hama-ol', levels: [0, 1, 2, 3].map((l) => ({ level: l, format: D.LevelFormat.DECIMAL, text: `%${l + 1}.`, alignment: D.AlignmentType.START, style: { paragraph: { indent: { left: 720 * (l + 1), hanging: 360 } } } })) }] };
    let olCount = 0;
    const align = (el) => {
      const a = (el.style && el.style.textAlign) || '';
      return { center: D.AlignmentType.CENTER, right: D.AlignmentType.RIGHT, justify: D.AlignmentType.JUSTIFIED }[a];
    };
    const dataToBytes = (src) => { const b = atob(src.split(',')[1]); const u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };
    const imgSize = (img) => {
      const w = img.naturalWidth || img.width || 300, h = img.naturalHeight || img.height || 200;
      const want = img.width || w, ratio = Math.min(1, 600 / want);
      return { width: Math.round(want * ratio), height: Math.round((img.height || h * (want / w)) * ratio) };
    };
    // Satır içi öğeler -> TextRun / ImageRun / ExternalHyperlink
    const runs = (node, fmt = {}) => {
      const out = [];
      for (const c of node.childNodes) {
        if (c.nodeType === 3) { const t = c.textContent.replace(/\s+/g, ' '); if (t) out.push(new D.TextRun({ text: t, ...fmt })); continue; }
        if (c.nodeType !== 1) continue;
        const tag = c.tagName, f = { ...fmt }, s = c.style || {};
        if (tag === 'BR') { out.push(new D.TextRun({ text: '', break: 1, ...fmt })); continue; }
        if (tag === 'IMG' && /^data:image\/(png|jpe?g|gif|bmp)/i.test(c.src)) {
          const t = (c.src.match(/^data:image\/(png|jpe?g|gif|bmp)/i)[1].toLowerCase()).replace('jpeg', 'jpg');
          out.push(new D.ImageRun({ type: t, data: dataToBytes(c.src), transformation: imgSize(c) })); continue;
        }
        if (['B', 'STRONG'].includes(tag) || s.fontWeight === 'bold' || +s.fontWeight >= 600) f.bold = true;
        if (['I', 'EM'].includes(tag) || s.fontStyle === 'italic') f.italics = true;
        if (tag === 'U' || /underline/.test(s.textDecoration || s.textDecorationLine || '')) f.underline = {};
        if (['S', 'STRIKE', 'DEL'].includes(tag) || /line-through/.test(s.textDecoration || s.textDecorationLine || '')) f.strike = true;
        if (tag === 'SUP') f.superScript = true;
        if (tag === 'SUB') f.subScript = true;
        const col = toHex(s.color || (tag === 'FONT' && c.getAttribute('color'))); if (col) f.color = col;
        const bg = toHex(s.backgroundColor); if (bg) f.shading = { type: D.ShadingType.CLEAR, fill: bg, color: 'auto' };
        if (tag === 'MARK') f.highlight = 'yellow';
        if (s.fontSize && /px$/.test(s.fontSize)) f.size = pxToHalfPt(s.fontSize);
        if (s.fontFamily) f.font = s.fontFamily.split(',')[0].replace(/["']/g, '').trim();
        if (tag === 'CODE') f.font = 'Liberation Mono';
        if (tag === 'A' && /^(https?:|mailto:)/.test(c.getAttribute('href') || '')) {
          out.push(new D.ExternalHyperlink({ link: c.getAttribute('href'), children: runs(c, { ...f, style: 'Hyperlink' }) })); continue;
        }
        out.push(...runs(c, f));
      }
      return out;
    };
    const para = (el, extra = {}) => new D.Paragraph({ children: runs(el), alignment: align(el), ...extra });
    const HEAD = { H1: D.HeadingLevel.HEADING_1, H2: D.HeadingLevel.HEADING_2, H3: D.HeadingLevel.HEADING_3, H4: D.HeadingLevel.HEADING_4, H5: D.HeadingLevel.HEADING_5, H6: D.HeadingLevel.HEADING_6 };
    const list = (el, lvl, ordered, inst, into) => {
      for (const li of el.children) {
        if (li.tagName !== 'LI') continue;
        const inner = li.cloneNode(true); inner.querySelectorAll('ul,ol').forEach((x) => x.remove());
        into.push(new D.Paragraph({ children: runs(inner), ...(ordered ? { numbering: { reference: 'hama-ol', level: lvl, instance: inst } } : { bullet: { level: lvl } }) }));
        for (const sub of li.children) if (sub.tagName === 'UL' || sub.tagName === 'OL') list(sub, Math.min(lvl + 1, 3), sub.tagName === 'OL', sub.tagName === 'OL' ? ++olCount : 0, into);
      }
    };
    const table = (el) => {
      const rows = [...el.querySelectorAll(':scope > tr, :scope > tbody > tr, :scope > thead > tr, :scope > tfoot > tr')];
      return new D.Table({
        width: { size: 100, type: D.WidthType.PERCENTAGE },
        rows: rows.map((tr) => new D.TableRow({ children: [...tr.children].filter((td) => /^T[DH]$/.test(td.tagName)).map((td) => new D.TableCell({
          columnSpan: +td.getAttribute('colspan') || 1, rowSpan: +td.getAttribute('rowspan') || 1,
          shading: toHex(td.style.backgroundColor) ? { type: D.ShadingType.CLEAR, fill: toHex(td.style.backgroundColor), color: 'auto' } : undefined,
          children: blockList(td, true),
        })) })),
      });
    };
    // Blok öğeler
    function blockList(root, inCell) {
      const out = []; let inline = [];
      const flush = () => { if (inline.length) { const tmp = document.createElement('p'); inline.forEach((n) => tmp.appendChild(n.cloneNode(true))); if (tmp.textContent.trim() || tmp.querySelector('img')) out.push(para(tmp)); inline = []; } };
      for (const c of root.childNodes) {
        if (c.nodeType === 3 || (c.nodeType === 1 && !['P', 'DIV', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'UL', 'OL', 'TABLE', 'BLOCKQUOTE', 'PRE', 'HR'].includes(c.tagName))) { inline.push(c); continue; }
        if (c.nodeType !== 1) continue;
        flush();
        const t = c.tagName;
        if (HEAD[t]) out.push(para(c, { heading: HEAD[t] }));
        else if (t === 'P') out.push(para(c, c.style.marginLeft ? { indent: { left: Math.round(parseFloat(c.style.marginLeft) * 15) } } : {}));
        else if (t === 'DIV') { if (c.querySelector('p,h1,h2,h3,ul,ol,table,div')) out.push(...blockList(c, inCell)); else out.push(para(c)); }
        else if (t === 'UL' || t === 'OL') list(c, 0, t === 'OL', t === 'OL' ? ++olCount : 0, out);
        else if (t === 'TABLE') out.push(table(c));
        else if (t === 'BLOCKQUOTE') out.push(para(c, { indent: { left: 720 }, border: { left: { style: D.BorderStyle.SINGLE, size: 12, color: 'B7C1CB', space: 8 } } }));
        else if (t === 'PRE') for (const line of c.textContent.split('\n')) out.push(new D.Paragraph({ children: [new D.TextRun({ text: line, font: 'Liberation Mono', size: 20 })] }));
        else if (t === 'HR') out.push(new D.Paragraph({ border: { bottom: { style: D.BorderStyle.SINGLE, size: 6, color: 'A4939D', space: 1 } } }));
      }
      flush();
      if (inCell && !out.length) out.push(new D.Paragraph({}));
      return out;
    }
    const children = blockList(root, false);
    const doc = new D.Document({
      creator: 'Hama Ofis', numbering,
      styles: { default: { document: { run: { font: 'Liberation Sans', size: 22 } } } },
      sections: [{ properties: { page: { margin: { top: 1134, bottom: 1134, left: 1134, right: 1134 } } }, children: children.length ? children : [new D.Paragraph({})] }],
    });
    return new Uint8Array(await (await D.Packer.toBlob(doc)).arrayBuffer());
  }

  // Ortak: belge PDF/HTML sayfası
  const pageHtml = (title, body, css = '') => `<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title><style>
    @page{size:A4;margin:20mm}body{font-family:"Liberation Sans",Arial,sans-serif;font-size:11pt;line-height:1.45;color:#111;margin:0}
    h1{font-size:20pt}h2{font-size:16pt}h3{font-size:13pt}table{border-collapse:collapse;width:100%}td,th{border:1px solid #999;padding:4px 6px;vertical-align:top}
    img{max-width:100%}blockquote{margin-left:0;padding-left:12px;border-left:3px solid #ccc;color:#444}pre{font-family:"Liberation Mono",monospace;font-size:10pt;white-space:pre-wrap}${css}</style></head><body>${body}</body></html>`;

  // ======================= BELGE =======================
  const FONTS = [['Liberation Sans', 'Sans (Arial)'], ['Liberation Serif', 'Serif (Times)'], ['Carlito', 'Carlito (Calibri)'], ['Ubuntu', 'Ubuntu'], ['Liberation Mono', 'Mono']];
  const SIZES = [9, 10, 11, 12, 14, 16, 18, 24, 32, 48];
  async function docs(el, UI, file) {
    const I = UI.I;
    const tb = (k, ic, t) => `<button class="ob" data-c="${k}" title="${t}" aria-label="${t}">${ic}</button>`;
    el.innerHTML = `<div class="office"><div class="otool">
      ${tb('new', I.ofNew, 'Yeni (Ctrl+N)')}${tb('open', I.ofOpen, 'Aç (Ctrl+O)')}${tb('save', I.ofSave, 'Kaydet (Ctrl+S)')}${tb('saveas', I.ofSaveAs, 'Farklı kaydet')}${tb('pdf', I.ofPdf, 'PDF olarak dışa aktar')}<span class="osep"></span>
      ${tb('undo', I.ofUndo, 'Geri al (Ctrl+Z)')}${tb('redo', I.ofRedo, 'Yinele (Ctrl+Y)')}<span class="osep"></span>
      <select class="osel" data-s="block" title="Paragraf biçimi" aria-label="Paragraf biçimi"><option value="p">Normal metin</option><option value="h1">Başlık 1</option><option value="h2">Başlık 2</option><option value="h3">Başlık 3</option><option value="blockquote">Alıntı</option><option value="pre">Kod</option></select>
      <select class="osel notr" data-s="font" title="Yazı tipi" aria-label="Yazı tipi">${FONTS.map(([v, n]) => `<option value="${v}">${n}</option>`).join('')}</select>
      <select class="osel" data-s="size" title="Yazı boyutu" aria-label="Yazı boyutu" style="width:64px">${SIZES.map((v) => `<option value="${v}" ${v === 11 ? 'selected' : ''}>${v}</option>`).join('')}</select><span class="osep"></span>
      ${tb('bold', I.ofB, 'Kalın (Ctrl+B)')}${tb('italic', I.ofI, 'İtalik (Ctrl+I)')}${tb('underline', I.ofU, 'Altı çizili (Ctrl+U)')}${tb('strikeThrough', I.ofS, 'Üstü çizili')}
      <label class="ob oc" title="Yazı rengi">${I.ofColor}<input type="color" data-k="foreColor" value="#c0392b"></label><label class="ob oc" title="Vurgu rengi">${I.ofMark}<input type="color" data-k="hiliteColor" value="#fff176"></label><span class="osep"></span>
      ${tb('justifyLeft', I.ofAL, 'Sola hizala')}${tb('justifyCenter', I.ofAC, 'Ortala')}${tb('justifyRight', I.ofAR, 'Sağa hizala')}${tb('justifyFull', I.ofAJ, 'İki yana yasla')}<span class="osep"></span>
      ${tb('insertUnorderedList', I.ofUL, 'Madde işaretli liste')}${tb('insertOrderedList', I.ofOL, 'Numaralı liste')}${tb('outdent', I.ofOut, 'Girintiyi azalt')}${tb('indent', I.ofIn, 'Girintiyi artır')}<span class="osep"></span>
      ${tb('link', I.ofLink, 'Bağlantı ekle')}${tb('image', I.ofImg, 'Resim ekle')}${tb('table', I.ofTable, 'Tablo ekle')}${tb('hr', I.ofHr, 'Yatay çizgi')}${tb('removeFormat', I.ofClear, 'Biçimi temizle')}
    </div><div class="oscroll"><div class="opage" contenteditable="true" spellcheck="true"><p><br></p></div></div>
    <div class="ostatus"><span class="ofile notr"></span><span class="odirty"></span><span class="owords"></span></div></div>`;
    const page = el.querySelector('.opage'), fileEl = el.querySelector('.ofile'), dirtyEl = el.querySelector('.odirty'), wordsEl = el.querySelector('.owords');
    let path = null, dirty = false;
    document.execCommand('styleWithCSS', false, true);
    document.execCommand('defaultParagraphSeparator', false, 'p');
    const setTitle = () => { fileEl.textContent = path ? base(path) : UI.t('Adsız belge'); dirtyEl.textContent = dirty ? UI.t('Kaydedilmedi') : ''; UI.setTitle(path ? base(path) : UI.t('Adsız belge')); };
    const words = () => { const n = (page.innerText.match(/\S+/g) || []).length; wordsEl.textContent = UI.t(`${n} sözcük`); };
    const mark = (d) => { dirty = d; setTitle(); };
    page.addEventListener('input', () => { if (!dirty) mark(true); words(); });
    const focus = () => page.focus();
    const exec = (c, v = null) => { focus(); document.execCommand(c, false, v); mark(true); words(); };
    async function load(p) {
      const e = ext(p);
      try {
        if (e === 'docx') {
          await loadLib('mammoth.browser.min.js');
          const buf = await UI.H.fsRead(p, 'binary'); if (!buf) throw new Error('read');
          const r = await window.mammoth.convertToHtml({ arrayBuffer: buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) },
            { styleMap: ['u => u', 'strike => s', "p[style-name='Title'] => h1:fresh", "p[style-name='Subtitle'] => h2:fresh", "p[style-name='Quote'] => blockquote:fresh"] });
          page.innerHTML = sanitize(r.value) || '<p><br></p>';
        } else if (e === 'html' || e === 'htm') {
          const t = await UI.H.fsRead(p, 'text'); if (t === null) throw new Error('read');
          page.innerHTML = sanitize(new DOMParser().parseFromString(t, 'text/html').body.innerHTML) || '<p><br></p>';
        } else if (e === 'txt' || e === 'md' || e === '') {
          const t = await UI.H.fsRead(p, 'text'); if (t === null) throw new Error('read');
          page.innerHTML = t.split(/\r?\n/).map((l) => `<p>${esc(l) || '<br>'}</p>`).join('');
        } else { UI.errBox(UI.t('Bu biçim açılamıyor'), UI.t('Belge; .docx, .html ve .txt dosyalarını açar.')); return; }
        path = e === 'docx' || e === 'html' || e === 'htm' || e === 'txt' ? p : null; mark(false); words();
      } catch { UI.errBox(UI.t('Belge açılamadı'), UI.t('Dosya bozuk olabilir ya da okunamadı.')); }
    }
    async function save(as) {
      let p = path, fmt = path ? ext(path) : 'docx';
      if (as || !p) {
        const r = await UI.pickSave({ name: (path ? base(path).replace(/\.[^.]+$/, '') : UI.t('Adsız belge')), dir: path ? path.replace(/\/[^/]+$/, '') : null, kind: 'documents',
          formats: [['docx', 'Word belgesi (.docx)'], ['html', 'Web sayfası (.html)'], ['txt', 'Düz metin (.txt)']] });
        if (!r) return false; p = r.path; fmt = r.format;
      }
      let data;
      try {
        if (fmt === 'docx') { await loadLib('docx.umd.js'); data = await htmlToDocx(page); }
        else if (fmt === 'html' || fmt === 'htm') data = pageHtml(base(p), sanitize(page.innerHTML));
        else data = page.innerText;
      } catch { UI.errBox(UI.t('Belge kaydedilemedi'), UI.t('Belge dönüştürülürken bir sorun oldu.')); return false; }
      if (!await UI.H.fsWrite(p, data)) { UI.errBox(UI.t('Belge kaydedilemedi'), UI.t('Bu klasöre yazılamıyor ya da dosya çok büyük.')); return false; }
      path = p; mark(false); UI.hint(UI.t('Kaydedildi'));
      return true;
    }
    async function pdf() {
      const r = await UI.pickSave({ name: (path ? base(path).replace(/\.[^.]+$/, '') : UI.t('Adsız belge')), kind: 'documents', formats: [['pdf', 'PDF (.pdf)']] });
      if (!r) return;
      if (await UI.H.htmlToPdf(pageHtml(base(r.path), sanitize(page.innerHTML)), r.path)) UI.hint(UI.t('PDF kaydedildi')); else UI.errBox(UI.t('PDF oluşturulamadı'), UI.t('Tekrar dene.'));
    }
    async function insertImage() {
      const ps = await UI.pickFiles({ accept: 'image/*' }, UI.t('Belge')); if (!ps || !ps[0]) return;
      const src = await UI.H.fsRead(ps[0], 'image'); if (!src) { UI.errBox(UI.t('Resim eklenemedi'), UI.t('Resim çok büyük ya da okunamadı.')); return; }
      exec('insertHTML', `<img src="${src}" style="width:${Math.min(480, page.clientWidth - 40)}px">`);
    }
    function insertTable() {
      const r = 3, c = 3;
      exec('insertHTML', `<table style="border-collapse:collapse;width:100%">${Array.from({ length: r }, () => `<tr>${Array.from({ length: c }, () => '<td style="border:1px solid #999"><br></td>').join('')}</tr>`).join('')}</table><p><br></p>`);
    }
    function insertLink() {
      const sel = window.getSelection(); const txt = sel && sel.toString();
      UI.ask(UI.t('Bağlantı ekle'), UI.t('Adres'), 'https://', (u) => {
        if (!/^(https?:\/\/|mailto:)/i.test(u)) u = 'https://' + u.replace(/^\/+/, '');
        if (txt) exec('createLink', u); else exec('insertHTML', `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(u)}</a>`);
      });
    }
    const CMD = {
      new: async () => { if (dirty && !(await UI.confirm(UI.t('Kaydedilmemiş değişiklikler var'), UI.t('Yeni belgeye geçilsin mi? Değişiklikler kaybolur.')))) return; page.innerHTML = '<p><br></p>'; path = null; mark(false); words(); focus(); },
      open: async () => { if (dirty && !(await UI.confirm(UI.t('Kaydedilmemiş değişiklikler var'), UI.t('Başka belge açılsın mı? Değişiklikler kaybolur.')))) return; const ps = await UI.pickFiles({ accept: '.docx,.html,.htm,.txt,.md' }, UI.t('Belge')); if (ps && ps[0]) load(ps[0]); },
      save: () => save(false), saveas: () => save(true), pdf, image: insertImage, table: insertTable, link: insertLink, hr: () => exec('insertHorizontalRule'),
    };
    el.querySelector('.otool').addEventListener('mousedown', (e) => { if (e.target.closest('.ob:not(.oc)')) e.preventDefault(); });
    el.querySelector('.otool').addEventListener('click', (e) => {
      const b = e.target.closest('[data-c]'); if (!b) return; const c = b.dataset.c;
      if (CMD[c]) CMD[c](); else exec(c);
    });
    el.querySelector('.otool').addEventListener('change', (e) => {
      const t = e.target;
      if (t.dataset.s === 'block') exec('formatBlock', t.value);
      if (t.dataset.s === 'font') exec('fontName', t.value);
      if (t.dataset.s === 'size') {
        // execCommand fontSize 1-7 ile çalışır: 7 kullanılıp oluşan öğe gerçek boyuta çevrilir
        exec('fontSize', '7');
        page.querySelectorAll('font[size="7"], span[style*="xxx-large"]').forEach((f) => { const s = document.createElement('span'); s.style.fontSize = (+t.value / 0.75).toFixed(1) + 'px'; s.innerHTML = f.innerHTML; f.replaceWith(s); });
      }
      if (t.dataset.k) exec(t.dataset.k, t.value);
    });
    // Seçime göre araç çubuğu durumu
    const syncTools = () => {
      if (!el.isConnected) { document.removeEventListener('selectionchange', syncTools); return; }
      const s = window.getSelection(); if (!s.rangeCount || !page.contains(s.anchorNode)) return;
      for (const c of ['bold', 'italic', 'underline', 'strikeThrough', 'justifyLeft', 'justifyCenter', 'justifyRight', 'justifyFull', 'insertUnorderedList', 'insertOrderedList']) {
        const b = el.querySelector(`[data-c="${c}"]`); if (b) b.classList.toggle('on', document.queryCommandState(c));
      }
      const blk = (document.queryCommandValue('formatBlock') || 'p').toLowerCase(); const bs = el.querySelector('[data-s=block]');
      bs.value = ['h1', 'h2', 'h3', 'blockquote', 'pre'].includes(blk) ? blk : 'p';
    };
    document.addEventListener('selectionchange', syncTools);
    el.addEventListener('keydown', (e) => {
      if (!(e.ctrlKey || e.metaKey)) return; const k = e.key.toLowerCase();
      const m = { s: () => save(e.shiftKey), o: CMD.open, n: CMD.new, p: pdf, y: () => exec('redo') }[k];
      if (m) { e.preventDefault(); e.stopPropagation(); m(); }
    });
    page.addEventListener('paste', (e) => {
      // Yapıştırılan HTML de temizlenir
      const html = e.clipboardData && e.clipboardData.getData('text/html');
      if (html) { e.preventDefault(); exec('insertHTML', sanitize(html)); }
    });
    page.addEventListener('click', (e) => { const a = e.target.closest('a'); if (a && (e.ctrlKey || e.metaKey)) { e.preventDefault(); UI.openUrl(a.href); } });
    UI.beforeClose(async () => !dirty || UI.confirm(UI.t('Kaydedilmemiş değişiklikler var'), UI.t('Belge kaydedilmeden kapatılsın mı?')));
    setTitle(); words();
    if (file) await load(file);
    focus();
  }

  window.HamaOffice = { docs, sanitize, loadLib, loadCss, htmlToDocx, pageHtml, _esc: esc };
})();
