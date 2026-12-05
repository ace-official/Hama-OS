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
      ${tb('new', I.ofNew, 'Yeni (Ctrl+N)')}${tb('open', I.ofOpen, 'Aç (Ctrl+O)')}${tb('save', I.ofSave, 'Kaydet (Ctrl+S)')}${tb('saveas', I.ofSaveAs, 'Farklı kaydet')}${tb('pdf', I.ofPdf, 'PDF olarak dışa aktar')}${tb('print', I.ofPrint, 'Yazdır (Ctrl+P)')}<span class="osep"></span>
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
    // Yazdır: sayfa boyutu ve yönü yazdır penceresinden gelir
    function print() {
      const t = path ? base(path).replace(/\.[^.]+$/, '') : UI.t('Adsız belge');
      UI.print(t, (o) => ({ html: pageHtml(t, sanitize(page.innerHTML), `@page{size:${o.paper} ${o.landscape ? 'landscape' : 'portrait'};margin:20mm}`), cssPage: true }));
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
      save: () => save(false), saveas: () => save(true), pdf, print, image: insertImage, table: insertTable, link: insertLink, hr: () => exec('insertHorizontalRule'),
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
      const m = { s: () => save(e.shiftKey), o: CMD.open, n: CMD.new, p: print, y: () => exec('redo') }[k];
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

  // ======================= TABLO =======================
  const XS_TR = {
    toolbar: { undo: 'Geri al', redo: 'Yinele', print: 'Yazdır', paintformat: 'Biçim boyacısı', clearformat: 'Biçimi temizle', format: 'Sayı biçimi', fontName: 'Yazı tipi', fontSize: 'Yazı boyutu', fontBold: 'Kalın', fontItalic: 'İtalik', underline: 'Altı çizili', strike: 'Üstü çizili', color: 'Yazı rengi', bgcolor: 'Dolgu rengi', border: 'Kenarlıklar', merge: 'Hücreleri birleştir', align: 'Yatay hizalama', valign: 'Dikey hizalama', textwrap: 'Metni kaydır', freeze: 'Bölmeleri dondur', autofilter: 'Filtre', formula: 'İşlevler', more: 'Daha fazla' },
    contextmenu: { copy: 'Kopyala', cut: 'Kes', paste: 'Yapıştır', pasteValue: 'Sadece değerleri yapıştır', pasteFormat: 'Sadece biçimi yapıştır', hide: 'Gizle', insertRow: 'Satır ekle', insertColumn: 'Sütun ekle', deleteSheet: 'Sil', deleteRow: 'Satırı sil', deleteColumn: 'Sütunu sil', deleteCell: 'Hücreyi sil', deleteCellText: 'Hücre metnini sil', validation: 'Veri doğrulama', cellprintable: 'Dışa aktarmayı aç', cellnonprintable: 'Dışa aktarmayı kapat', celleditable: 'Düzenlemeyi aç', cellnoneditable: 'Düzenlemeyi kapat' },
    print: { size: 'Kağıt boyutu', orientation: 'Sayfa yönü', orientations: ['Yatay', 'Dikey'] },
    format: { normal: 'Normal', text: 'Düz metin', number: 'Sayı', percent: 'Yüzde', rmb: 'RMB', usd: 'Dolar', eur: 'Avro', date: 'Tarih', time: 'Saat', datetime: 'Tarih ve saat', duration: 'Süre' },
    formula: { sum: 'Toplam', average: 'Ortalama', max: 'En büyük', min: 'En küçük', _if: 'EĞER', and: 'VE', or: 'YADA', concat: 'Birleştir' },
    validation: { required: 'boş bırakılamaz', notMatch: 'doğrulama kuralına uymuyor', between: '{} ile {} arasında', notBetween: '{} ile {} arasında değil', notIn: 'listede yok', equal: '{} değerine eşit', notEqual: '{} değerine eşit değil', lessThan: '{} değerinden küçük', lessThanEqual: '{} değerinden küçük ya da eşit', greaterThan: '{} değerinden büyük', greaterThanEqual: '{} değerinden büyük ya da eşit' },
    error: { pasteForMergedCell: 'Birleştirilmiş hücrelerde yapılamaz' },
    calendar: { weeks: ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'], months: ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'] },
    button: { next: 'İleri', cancel: 'Vazgeç', remove: 'Kaldır', save: 'Kaydet', ok: 'Tamam' },
    sort: { desc: 'Z → A sırala', asc: 'A → Z sırala' }, filter: { empty: 'boş' },
    dataValidation: { mode: 'Kapsam', range: 'Hücre aralığı', criteria: 'Ölçüt', modeType: { cell: 'Hücre', column: 'Sütun', row: 'Satır' }, type: { list: 'Liste', number: 'Sayı', date: 'Tarih', phone: 'Telefon', email: 'E-posta' },
      operator: { be: 'arasında', nbe: 'arasında değil', lt: 'küçük', lte: 'küçük ya da eşit', gt: 'büyük', gte: 'büyük ya da eşit', eq: 'eşit', neq: 'eşit değil' } },
  };
  // SheetJS çalışma kitabı -> x-spreadsheet verisi
  function wbToXs(wb) {
    const X = window.XLSX;
    return wb.SheetNames.map((name) => {
      const ws = wb.Sheets[name], d = { name, rows: {}, cols: {}, merges: [] };
      let maxR = 0, maxC = 0;
      if (ws['!ref']) {
        const R = X.utils.decode_range(ws['!ref']);
        for (let r = R.s.r; r <= R.e.r; r++) for (let c = R.s.c; c <= R.e.c; c++) {
          const cell = ws[X.utils.encode_cell({ r, c })]; if (!cell) continue;
          let text;
          if (cell.f) text = '=' + cell.f;
          else if (cell.t === 'n' && (!cell.z || cell.z === 'General')) text = String(cell.v);
          else if (cell.t === 'b') text = cell.v ? 'TRUE' : 'FALSE';
          else text = cell.w !== undefined ? cell.w : String(cell.v ?? '');
          if (text === '') continue;
          (d.rows[r] = d.rows[r] || { cells: {} }).cells[c] = { text };
          maxR = Math.max(maxR, r); maxC = Math.max(maxC, c);
        }
      }
      for (const m of ws['!merges'] || []) {
        d.merges.push(X.utils.encode_range(m));
        const row = (d.rows[m.s.r] = d.rows[m.s.r] || { cells: {} });
        row.cells[m.s.c] = { ...(row.cells[m.s.c] || {}), merge: [m.e.r - m.s.r, m.e.c - m.s.c] };
      }
      (ws['!cols'] || []).forEach((c, i) => { if (c && (c.wpx || c.wch)) d.cols[i] = { width: Math.round(c.wpx || c.wch * 7 + 5) }; });
      d.rows.len = Math.max(100, maxR + 30); d.cols.len = Math.max(26, maxC + 6);
      return d;
    });
  }
  // x-spreadsheet verisi -> SheetJS çalışma kitabı (formüller korunur; Excel/LibreOffice açılışta hesaplar)
  function xsToWb(data) {
    const X = window.XLSX, wb = X.utils.book_new(), used = new Set();
    for (const sd of data) {
      const ws = {}; let maxR = 0, maxC = 0, any = false;
      for (const [r, row] of Object.entries(sd.rows || {})) {
        if (r === 'len' || !row || !row.cells) continue;
        for (const [c, cell] of Object.entries(row.cells)) {
          const t = cell && cell.text; if (t === undefined || t === null || t === '') continue;
          const a = X.utils.encode_cell({ r: +r, c: +c }), s = String(t);
          if (s.startsWith('=') && s.length > 1) {
            // Hesaplanmış değer de yazılır: yeniden hesaplamayan önizleyiciler de sonucu gösterir
            const v = window.HAMA_FORMULA ? window.HAMA_FORMULA(s, (cc, rr) => { const cl = ((sd.rows || {})[rr] || {}).cells; return (cl && cl[cc] && cl[cc].text) || ''; }) : '';
            const num = v !== '' && !/^#/.test(v) && Number.isFinite(Number(v));
            ws[a] = num ? { t: 'n', f: s.slice(1), v: Number(v) } : /^#/.test(v) ? { t: 'e', f: s.slice(1), v: 0x0F } : { t: 's', f: s.slice(1), v };
          }
          else if (/^-?\d+([.,]\d+)?$/.test(s.trim())) ws[a] = { t: 'n', v: parseFloat(s.trim().replace(',', '.')) };
          else if (/^(TRUE|FALSE)$/i.test(s)) ws[a] = { t: 'b', v: /^true$/i.test(s) };
          else ws[a] = { t: 's', v: s };
          maxR = Math.max(maxR, +r); maxC = Math.max(maxC, +c); any = true;
        }
      }
      ws['!ref'] = X.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: any ? maxR : 0, c: any ? maxC : 0 } });
      if (sd.merges && sd.merges.length) ws['!merges'] = sd.merges.map((m) => X.utils.decode_range(m));
      const cols = []; for (const [i, c] of Object.entries(sd.cols || {})) if (i !== 'len' && c && c.width) cols[+i] = { wpx: c.width };
      if (cols.length) ws['!cols'] = cols;
      let nm = String(sd.name || 'Sayfa').slice(0, 31).replace(/[\\/?*[\]:]/g, '') || 'Sayfa', k = 2; while (used.has(nm)) nm = `${nm.slice(0, 28)} ${k++}`; used.add(nm);
      X.utils.book_append_sheet(wb, ws, nm);
    }
    return wb;
  }
  // Formül motoru: hot-formula-parser (formula.js, 300'den fazla Excel işlevi). x-spreadsheet hücre
  // hesaplaması bu işleve yönlendirildi (lib/xspreadsheet.js yaması). get(sütun, satır) hücrenin ham metnini verir.
  // hot-formula-parser'da olmayan sık kullanılan işlevler
  const flat = (a) => (Array.isArray(a) ? a.flat(2) : [a]);
  const nums = (a) => flat(a).filter((x) => typeof x === 'number');
  const rows = (a) => (Array.isArray(a) ? (Array.isArray(a[0]) ? a : [a]) : [[a]]);
  const same = (a, b) => (typeof a === 'string' && typeof b === 'string' ? a.toLocaleLowerCase('tr') === b.toLocaleLowerCase('tr') : a == b); // eslint-disable-line eqeqeq
  const lookup = (v, list, exact) => {
    if (exact) return list.findIndex((x) => same(x, v));
    let k = -1; list.forEach((x, i) => { if (x !== null && x <= v) k = i; }); return k;
  };
  const EXTRA_FN = {
    VLOOKUP: ([v, t, col, approx = true]) => { const R = rows(t), i = lookup(v, R.map((r) => r[0]), approx === false || approx === 0); if (i < 0) return '#N/A'; return R[i][col - 1] ?? '#REF!'; },
    HLOOKUP: ([v, t, row, approx = true]) => { const R = rows(t), i = lookup(v, R[0], approx === false || approx === 0); if (i < 0) return '#N/A'; return (R[row - 1] || [])[i] ?? '#REF!'; },
    INDEX: ([t, r, c = 1]) => { const R = rows(t); if (R.length === 1 && c === 1 && r > 1) return R[0][r - 1] ?? '#REF!'; return (R[r - 1] || [])[c - 1] ?? '#REF!'; },
    XLOOKUP: ([v, a, b, nf = '#N/A']) => { const i = flat(a).findIndex((x) => same(x, v)); return i < 0 ? nf : flat(b)[i] ?? '#N/A'; },
    STDEV: (p) => { const n = nums(p); if (n.length < 2) return '#DIV/0!'; const m = n.reduce((a, b) => a + b, 0) / n.length; return Math.sqrt(n.reduce((a, b) => a + (b - m) ** 2, 0) / (n.length - 1)); },
    RANK: ([v, t, ord = 0]) => { const n = nums(t); if (!n.includes(v)) return '#N/A'; return 1 + n.filter((x) => (ord ? x < v : x > v)).length; },
    TEXT: ([v, f]) => {
      f = String(f || ''); const n = Number(v); if (!Number.isFinite(n)) return String(v);
      const pct = f.includes('%'), dec = (f.split('.')[1] || '').replace(/[^0#]/g, '').length, x = pct ? n * 100 : n;
      let s = x.toFixed(dec); if (f.includes(',')) { const [i, d] = s.split('.'); s = i.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (d ? '.' + d : ''); }
      return s + (pct ? '%' : '');
    },
  };
  function formulaEngine() {
    const P = window.formulaParser; let getter = null; const visiting = new Set();
    const value = (c, r) => {
      const t = getter(c, r); if (t === '' || t === null || t === undefined) return null;
      const s = String(t);
      if (s[0] === '=') {
        const k = c + ':' + r; if (visiting.has(k) || visiting.size > 200) return '#REF!';
        visiting.add(k); const v = run(s.slice(1)); visiting.delete(k); return v.error || v.result;
      }
      if (/^-?\d+(\.\d+)?(e-?\d+)?$/i.test(s.trim())) return Number(s);
      if (/^(TRUE|FALSE)$/i.test(s)) return /^true$/i.test(s);
      return s;
    };
    // Her hesaplama ayrı ayrıştırıcıyla: iç içe (başka formüllere başvuran) hesaplamalar birbirini bozmasın
    const run = (f) => {
      const p = new P.Parser();
      for (const [n, fn] of Object.entries(EXTRA_FN)) p.setFunction(n, fn);
      p.on('callCellValue', (cc, done) => done(value(cc.column.index, cc.row.index)));
      p.on('callRangeValue', (a, b, done) => { const out = []; for (let r = a.row.index; r <= b.row.index; r++) { const row = []; for (let c = a.column.index; c <= b.column.index; c++) row.push(value(c, r)); out.push(row); } done(out); });
      try { return p.parse(f); } catch { return { error: '#ERROR!' }; }
    };
    return (text, get) => {
      if (!text || text[0] !== '=') return text;
      getter = get; visiting.clear();
      const r = run(text.slice(1)); if (r.error) return r.error;
      const v = r.result;
      if (v === null || v === undefined) return '';
      if (typeof v === 'number') return Number.isFinite(v) ? String(Math.round(v * 1e10) / 1e10) : '#NUM!';
      if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE';
      if (Array.isArray(v)) return String(v.flat()[0] ?? '');
      return String(v);
    };
  }
  function sheetHtml(title, data, o) {
    const X = window.XLSX, parts = [];
    for (const sd of data || []) {
      const rows = sd.rows || {}, styles = sd.styles || [], cols = sd.cols || {};
      let maxR = -1, maxC = -1;
      for (const [r, row] of Object.entries(rows)) { if (r === 'len' || !row || !row.cells) continue;
        for (const [c, cell] of Object.entries(row.cells)) if (cell && cell.text !== undefined && cell.text !== null && cell.text !== '') { maxR = Math.max(maxR, +r); maxC = Math.max(maxC, +c); } }
      if (maxR < 0) continue;
      const span = {}, skip = new Set();
      for (const m of sd.merges || []) { try { const d = X.utils.decode_range(m); span[`${d.s.r}:${d.s.c}`] = [d.e.r - d.s.r + 1, d.e.c - d.s.c + 1];
        for (let r = d.s.r; r <= d.e.r; r++) for (let c = d.s.c; c <= d.e.c; c++) if (r !== d.s.r || c !== d.s.c) skip.add(`${r}:${c}`); } catch { /* */ } }
      const val = (r, c) => { const cl = (rows[r] || {}).cells; const t = cl && cl[c] && cl[c].text; if (t === undefined || t === null) return '';
        const s = String(t); return s.startsWith('=') && s.length > 1 && window.HAMA_FORMULA ? window.HAMA_FORMULA(s, (cc, rr) => { const q = (rows[rr] || {}).cells; return (q && q[cc] && q[cc].text) || ''; }) : s; };
      let h = '<table><colgroup>';
      for (let c = 0; c <= maxC; c++) h += `<col style="width:${Math.round(((cols[c] && cols[c].width) || 100) * 0.75)}pt">`;
      h += '</colgroup>';
      for (let r = 0; r <= maxR; r++) {
        h += '<tr>';
        for (let c = 0; c <= maxC; c++) {
          if (skip.has(`${r}:${c}`)) continue;
          const cl = ((rows[r] || {}).cells || {})[c] || {}, st = styles[cl.style] || {}, v = String(val(r, c)), sp = span[`${r}:${c}`];
          const num = v !== '' && /^-?\d+([.,]\d+)?$/.test(v.trim());
          const css = [st.font && st.font.bold ? 'font-weight:bold' : '', st.font && st.font.italic ? 'font-style:italic' : '', st.underline ? 'text-decoration:underline' : '', st.strike ? 'text-decoration:line-through' : '',
            st.color ? `color:${st.color}` : '', st.bgcolor ? `background:${st.bgcolor}` : '', `text-align:${st.align || (num ? 'right' : 'left')}`, st.textwrap ? 'white-space:normal' : ''].filter(Boolean).join(';');
          h += `<td${sp ? ` rowspan="${sp[0]}" colspan="${sp[1]}"` : ''} style="${esc(css)}">${esc(v)}</td>`;
        }
        h += '</tr>';
      }
      parts.push(`${(data.length > 1) ? `<h3>${esc(sd.name || '')}</h3>` : ''}${h}</table>`);
    }
    return pageHtml(title, parts.join('<div style="break-after:page"></div>') || '<p></p>',
      `@page{size:${o.paper} ${o.landscape ? 'landscape' : 'portrait'};margin:12mm}body{font-size:9.5pt}table{width:auto;table-layout:fixed;border-collapse:collapse}td{border:1px solid #bbb;padding:2px 5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}h3{font-size:11pt;margin:0 0 6px}`);
  }
  async function sheets(el, UI, file) {
    const I = UI.I;
    await Promise.all([loadLib('xlsx.full.min.js'), loadLib('xspreadsheet.js'), loadLib('formula-parser.min.js')]); loadCss('xspreadsheet.css');
    if (!window.HAMA_FORMULA) window.HAMA_FORMULA = formulaEngine();
    const tb = (k, ic, t) => `<button class="ob" data-c="${k}" title="${t}" aria-label="${t}">${ic}</button>`;
    el.innerHTML = `<div class="office"><div class="otool">${tb('new', I.ofNew, 'Yeni (Ctrl+N)')}${tb('open', I.ofOpen, 'Aç (Ctrl+O)')}${tb('save', I.ofSave, 'Kaydet (Ctrl+S)')}${tb('saveas', I.ofSaveAs, 'Farklı kaydet')}${tb('print', I.ofPrint, 'Yazdır (Ctrl+P)')}
      <span class="ohelp">Formüller = ile başlar, örnek: =SUM(A1:A5)</span></div><div class="xsbox notr"></div><div class="ostatus"><span class="ofile notr"></span><span class="odirty"></span></div></div>`;
    const box = el.querySelector('.xsbox'), fileEl = el.querySelector('.ofile'), dirtyEl = el.querySelector('.odirty');
    let path = null, dirty = false, xs = null, ready = false;
    const lang = UI.lang === 'en' ? 'en' : 'tr';
    window.x_spreadsheet.locale('tr', XS_TR);
    const setTitle = () => { fileEl.textContent = path ? base(path) : UI.t('Adsız tablo'); dirtyEl.textContent = dirty ? UI.t('Kaydedilmedi') : ''; UI.setTitle(path ? base(path) : UI.t('Adsız tablo')); };
    const mark = (d) => { dirty = d; setTitle(); };
    // Tablo bir kez oluşturulur; yeni/açılan dosyalar loadData ile yüklenir (kütüphane pencere olaylarına bağlanıyor,
    // her seferinde yeniden oluşturulursa eski örnekler olaylara cevap verip hata veriyordu)
    const empty = () => [{ name: lang === 'en' ? 'Sheet1' : 'Sayfa1', rows: { len: 100 } }];
    const make = (data) => {
      if (xs) { xs.loadData(data || empty()); return; }
      window.x_spreadsheet.locale(lang);
      xs = window.x_spreadsheet(box, { mode: 'edit', showToolbar: true, showGrid: true, showContextmenu: true, showBottomBar: true,
        view: { height: () => box.clientHeight, width: () => box.clientWidth }, row: { len: 100, height: 25 }, col: { len: 26, width: 100, indexWidth: 50, minWidth: 50 },
        style: { font: { name: 'Liberation Sans', size: 10 } } });
      xs.loadData(data || empty());
      xs.change(() => { if (!dirty) mark(true); });
      // Araç çubuğu genişliği kütüphanenin ölçümünden sonra yeniden hesaplansın
      for (const ms of [60, 300]) setTimeout(() => { ready = true; window.dispatchEvent(new Event('resize')); }, ms);
    };
    // Pencere boyutu değişince tablo yeniden çizilsin
    new ResizeObserver(() => { if (xs && ready) window.dispatchEvent(new Event('resize')); }).observe(box);
    async function load(p) {
      const e = ext(p);
      if (!['xlsx', 'xlsm', 'xls', 'ods', 'csv'].includes(e)) { UI.errBox(UI.t('Bu biçim açılamıyor'), UI.t('Tablo; .xlsx, .xls, .ods ve .csv dosyalarını açar.')); return; }
      try {
        const buf = await UI.H.fsRead(p, 'binary'); if (!buf) throw new Error('read');
        const wb = e === 'csv' ? window.XLSX.read(new TextDecoder().decode(buf), { type: 'string', raw: true }) : window.XLSX.read(buf, { type: 'array', cellFormula: true, cellNF: true, sheetStubs: true });
        make(wbToXs(wb)); path = ['xlsx', 'ods', 'csv'].includes(e) ? p : null; mark(false);
      } catch { UI.errBox(UI.t('Tablo açılamadı'), UI.t('Dosya bozuk olabilir ya da okunamadı.')); }
    }
    async function save(as) {
      let p = path, fmt = path ? ext(path) : 'xlsx';
      if (as || !p) {
        const r = await UI.pickSave({ name: path ? base(path).replace(/\.[^.]+$/, '') : UI.t('Adsız tablo'), dir: path ? path.replace(/\/[^/]+$/, '') : null, kind: 'documents',
          formats: [['xlsx', 'Excel çalışma kitabı (.xlsx)'], ['ods', 'OpenDocument tablosu (.ods)'], ['csv', 'Virgülle ayrılmış (.csv, ilk sayfa)']] });
        if (!r) return false; p = r.path; fmt = r.format;
      }
      let data;
      try { data = new Uint8Array(window.XLSX.write(xsToWb(xs.getData()), { bookType: fmt, type: 'array' })); }
      catch { UI.errBox(UI.t('Tablo kaydedilemedi'), UI.t('Tablo dönüştürülürken bir sorun oldu.')); return false; }
      if (!await UI.H.fsWrite(p, data)) { UI.errBox(UI.t('Tablo kaydedilemedi'), UI.t('Bu klasöre yazılamıyor ya da dosya çok büyük.')); return false; }
      path = p; mark(false); UI.hint(UI.t('Kaydedildi')); return true;
    }
    const CMD = {
      new: async () => { if (dirty && !(await UI.confirm(UI.t('Kaydedilmemiş değişiklikler var'), UI.t('Yeni tabloya geçilsin mi? Değişiklikler kaybolur.')))) return; make(); path = null; mark(false); },
      open: async () => { if (dirty && !(await UI.confirm(UI.t('Kaydedilmemiş değişiklikler var'), UI.t('Başka tablo açılsın mı? Değişiklikler kaybolur.')))) return; const ps = await UI.pickFiles({ accept: '.xlsx,.xls,.ods,.csv' }, UI.t('Tablo')); if (ps && ps[0]) load(ps[0]); },
      save: () => save(false), saveas: () => save(true), print,
    };
    // Yazdır: dolu hücreler tablo olarak (formüllerin sonucuyla), her sayfa yeni kağıtta
    function print() {
      const t = path ? base(path).replace(/\.[^.]+$/, '') : UI.t('Adsız tablo');
      UI.print(t, (o) => ({ html: sheetHtml(t, xs.getData(), o), cssPage: true }));
    }
    el.querySelector('.otool').addEventListener('click', (e) => { const b = e.target.closest('[data-c]'); if (b && CMD[b.dataset.c]) CMD[b.dataset.c](); });
    el.addEventListener('keydown', (e) => {
      if (!(e.ctrlKey || e.metaKey)) return; const k = e.key.toLowerCase();
      const m = { s: () => save(e.shiftKey), o: CMD.open, n: CMD.new, p: print }[k];
      if (m) { e.preventDefault(); e.stopPropagation(); m(); }
    }, true);
    UI.beforeClose(async () => !dirty || UI.confirm(UI.t('Kaydedilmemiş değişiklikler var'), UI.t('Tablo kaydedilmeden kapatılsın mı?')));
    make(); setTitle();
    if (file) await load(file);
  }

  // ======================= SUNUM =======================
  // Model: { w:960, h:540, theme, slides:[{ bg, items:[{ id, t:'text'|'img'|'rect'|'ellipse', x,y,w,h, html, fs, color, align, fill, src, b,i,u }] }] }
  // Koordinatlar slayt pikseli (96 px = 1 inç). PowerPoint 16:9 = 10 x 5,625 inç = 960 x 540.
  const THEMES = { acik: { n: 'Açık', bg: '#FFFFFF', fg: '#1F1A2B' }, koyu: { n: 'Koyu', bg: '#1E1A28', fg: '#F2EEF8' }, mor: { n: 'Mor', bg: '#4F3869', fg: '#FFFFFF' }, kum: { n: 'Kum', bg: '#F6EFE3', fg: '#3B2F23' }, deniz: { n: 'Deniz', bg: '#123B4A', fg: '#EAF6F8' } };
  let sid = 0; const nid = () => 'i' + (++sid) + Date.now().toString(36);
  const clone = (o) => JSON.parse(JSON.stringify(o));
  let LNG = 'tr';
  const DEF = { tr: ['Sunum başlığı', 'Alt başlık', 'Başlık', 'Birinci madde', 'İkinci madde', 'Metin'], en: ['Presentation title', 'Subtitle', 'Title', 'First point', 'Second point', 'Text'] };
  const layoutSlide = (kind, d) => {
    const W = d.w, H = d.h, T = DEF[LNG] || DEF.tr;
    if (kind === 'title') return { items: [
      { id: nid(), t: 'text', x: 80, y: H * 0.32, w: W - 160, h: 110, html: T[0], fs: 56, align: 'center', b: 1 },
      { id: nid(), t: 'text', x: 80, y: H * 0.32 + 120, w: W - 160, h: 60, html: T[1], fs: 28, align: 'center' }] };
    if (kind === 'content') return { items: [
      { id: nid(), t: 'text', x: 60, y: 36, w: W - 120, h: 80, html: T[2], fs: 40, b: 1 },
      { id: nid(), t: 'text', x: 60, y: 130, w: W - 120, h: H - 180, html: `<ul><li>${T[3]}</li><li>${T[4]}</li></ul>`, fs: 26 }] };
    return { items: [] };
  };
  // Bir slaydı HTML olarak çiz (düzenleyici, küçük resim, sunum ve PDF aynı çizimi kullanır)
  // Slayt verisi dosyadan gelir (pptx, kayıtlı sunum): HTML'e yazılmadan önce her değer denetlenir
  const cssv = (v, def) => (typeof v === 'string' && v && v.length < 300 && !/["'<>;\\{}]|url\s*\(|expression|@import|javascript:/i.test(v) ? v : def);
  const numv = (v, def) => (Number.isFinite(+v) ? Math.round(+v * 100) / 100 : def);
  const IMG_SRC = /^data:image\/(png|jpe?g|gif|webp|bmp);base64,[A-Za-z0-9+/=]+$/;
  const htmlCache = new Map();
  const safeHtml = (h) => {
    h = String(h || ''); if (!h) return '';
    let v = htmlCache.get(h); if (v === undefined) { v = sanitize(h); if (htmlCache.size > 500) htmlCache.clear(); htmlCache.set(h, v); }
    return v;
  };
  function slideHtml(sl, d, opt = {}) {
    const th = THEMES[d.theme] || THEMES.acik;
    return (sl.items || []).map((it) => {
      const box = `left:${numv(it.x, 0)}px;top:${numv(it.y, 0)}px;width:${numv(it.w, 100)}px;height:${numv(it.h, 100)}px`;
      const sel = opt.sel === it.id ? ' sel' : '';
      const id = esc(it.id);
      if (it.t === 'img') return `<div class="sit${sel}" data-id="${id}" style="${box}"><img src="${IMG_SRC.test(String(it.src || '')) ? it.src : ''}" alt="" draggable="false">${sel ? '<span class="rh"></span>' : ''}</div>`;
      if (it.t === 'rect' || it.t === 'ellipse') return `<div class="sit${sel}" data-id="${id}" style="${box}"><div class="shp" style="background:${cssv(it.fill, '#5A4672')};${it.t === 'ellipse' ? 'border-radius:50%' : ''}"></div>${sel ? '<span class="rh"></span>' : ''}</div>`;
      const al = ['left', 'center', 'right', 'justify'].includes(it.align) ? it.align : 'left';
      const st = `font-size:${numv(it.fs, 24)}px;color:${cssv(it.color, th.fg)};text-align:${al};${it.b ? 'font-weight:700;' : ''}${it.i ? 'font-style:italic;' : ''}${it.u ? 'text-decoration:underline;' : ''}${cssv(it.fill, '') ? `background:${cssv(it.fill, '')};` : ''}`;
      return `<div class="sit${sel}" data-id="${id}" style="${box}"><div class="stx" style="${st}">${safeHtml(it.html)}</div>${sel ? '<span class="rh"></span>' : ''}</div>`;
    }).join('');
  }
  const slideBg = (sl, d) => cssv(sl.bg, '') || (THEMES[d.theme] || THEMES.acik).bg;

  // ---- PPTX dışa aktarma (PptxGenJS)
  async function deckToPptx(d) {
    await loadLib('pptxgen.bundle.js');
    const P = new window.PptxGenJS(), IN = 96, th = THEMES[d.theme] || THEMES.acik;
    P.defineLayout({ name: 'HAMA', width: d.w / IN, height: d.h / IN }); P.layout = 'HAMA';
    const hex = (c) => (toHex(c) || '000000');
    const runsOf = (it) => {
      const out = [], div = document.createElement('div'); div.innerHTML = it.html || '';
      const base = { fontSize: Math.round((it.fs || 24) * 0.75), color: hex(it.color || th.fg), bold: !!it.b, italic: !!it.i, underline: it.u ? { style: 'sng' } : undefined, fontFace: 'Arial' };
      const walk = (n, f, para) => {
        for (const c of n.childNodes) {
          if (c.nodeType === 3) { if (c.textContent) out.push({ text: c.textContent, options: { ...f, ...para } }); continue; }
          if (c.nodeType !== 1) continue;
          const t = c.tagName, s = c.style, g = { ...f };
          if (t === 'BR') { out.push({ text: '', options: { ...f, breakLine: true } }); continue; }
          if (['B', 'STRONG'].includes(t) || s.fontWeight === 'bold' || +s.fontWeight >= 600) g.bold = true;
          if (['I', 'EM'].includes(t) || s.fontStyle === 'italic') g.italic = true;
          if (t === 'U' || /underline/.test(s.textDecoration || '')) g.underline = { style: 'sng' };
          if (toHex(s.color)) g.color = toHex(s.color);
          if (s.fontSize && /px$/.test(s.fontSize)) g.fontSize = Math.round(parseFloat(s.fontSize) * 0.75);
          if (['DIV', 'P', 'LI', 'H1', 'H2', 'H3'].includes(t)) {
            const start = out.length; walk(c, g, t === 'LI' ? { bullet: true } : {});
            if (out.length === start) out.push({ text: '', options: { ...g } });
            const al = { center: 'center', right: 'right', justify: 'justify' }[s.textAlign]; if (al) for (let k = start; k < out.length; k++) out[k].options.align = al;
            out[out.length - 1].options.breakLine = true; continue;
          }
          if (t === 'UL' || t === 'OL') { walk(c, g, para); continue; }
          walk(c, g, para);
        }
      };
      walk(div, base, {});
      if (out.length) delete out[out.length - 1].options.breakLine;
      return out.length ? out : [{ text: '', options: base }];
    };
    for (const sl of d.slides) {
      const s = P.addSlide(); s.background = { color: hex(slideBg(sl, d)) };
      for (const it of sl.items) {
        const pos = { x: it.x / IN, y: it.y / IN, w: it.w / IN, h: it.h / IN };
        if (it.t === 'img' && /^data:image\//.test(it.src)) s.addImage({ data: it.src.slice(5), ...pos });
        else if (it.t === 'rect' || it.t === 'ellipse') s.addShape(it.t === 'rect' ? P.ShapeType.rect : P.ShapeType.ellipse, { ...pos, fill: { color: hex(it.fill || '#5A4672') }, line: { color: hex(it.fill || '#5A4672') } });
        else if (it.t === 'text') s.addText(runsOf(it), { ...pos, valign: 'top', align: it.align || 'left', margin: 4, fill: it.fill ? { color: hex(it.fill) } : undefined, fit: 'none' });
      }
    }
    return new Uint8Array(await P.write({ outputType: 'uint8array' }));
  }

  // ---- PPTX içe aktarma (temel): metin, konum, resim, şekil ve arka plan renkleri, tema renkleri, gruplar, tablolar
  async function pptxToDeck(u8) {
    await loadLib('xlsx.full.min.js');
    const Z = window.XLSX.CFB.read(u8, { type: 'array' });
    const file = (p) => { const i = Z.FullPaths.findIndex((x) => x === 'Root Entry/' + p || x.endsWith('/' + p) && x.replace(/^Root Entry\//, '') === p); return i >= 0 ? Z.FileIndex[i].content : null; };
    const xml = (p) => { const c = file(p); return c ? new DOMParser().parseFromString(new TextDecoder().decode(c), 'application/xml') : null; };
    const q = (n, tag) => (n ? n.getElementsByTagNameNS('*', tag) : []);
    const q1 = (n, tag) => q(n, tag)[0] || null;
    const kid = (n, tag) => (n ? [...n.children].find((c) => c.localName === tag) || null : null);
    const kids = (n, tag) => (n ? [...n.children].filter((c) => c.localName === tag) : []);
    const rels = (p) => { const d = xml(p.replace(/([^/]+)$/, '_rels/$1.rels')); const m = {}; for (const r of q(d, 'Relationship')) m[r.getAttribute('Id')] = r.getAttribute('Target'); return m; };
    const resolve = (from, target) => { const parts = from.split('/').slice(0, -1); for (const s of target.split('/')) { if (s === '..') parts.pop(); else if (s !== '.') parts.push(s); } return parts.join('/'); };
    const pres = xml('ppt/presentation.xml'); if (!pres) throw new Error('pptx');
    const sz = q1(pres, 'sldSz'), CX = +(sz && sz.getAttribute('cx')) || 9144000, CY = +(sz && sz.getAttribute('cy')) || 5143500;
    const W = 960, H = Math.round(960 * CY / CX), K = W / CX; // EMU -> slayt pikseli
    const prel = rels('ppt/presentation.xml');
    // Tema renkleri
    const scheme = {};
    const themeTarget = Object.values(prel).find((t) => /theme/.test(t));
    const thx = themeTarget ? xml(resolve('ppt/presentation.xml', themeTarget)) : null;
    const cs = q1(thx, 'clrScheme');
    if (cs) for (const c of cs.children) { const v = q1(c, 'srgbClr') || q1(c, 'sysClr'); if (v) { const h = v.getAttribute('val') === 'windowText' ? '000000' : v.getAttribute('val') === 'window' ? 'FFFFFF' : (v.getAttribute('lastClr') || v.getAttribute('val') || ''); if (/^[0-9a-f]{6}$/i.test(h)) scheme[c.localName] = '#' + h; } }
    const ALIAS = { tx1: 'dk1', bg1: 'lt1', tx2: 'dk2', bg2: 'lt2' };
    const colorOf = (n) => {
      if (!n) return null;
      const s = kid(n, 'srgbClr'); if (s) { const v = s.getAttribute('val') || ''; return /^[0-9a-f]{6}$/i.test(v) ? '#' + v : null; }
      const k = kid(n, 'schemeClr'); if (k) { const v = k.getAttribute('val'); return scheme[ALIAS[v] || v] || null; }
      return null;
    };
    const solid = (n) => colorOf(kid(n, 'solidFill'));
    const xf = (sp) => { const x = q1(kid(sp, 'spPr') || kid(sp, 'grpSpPr') || kid(sp, 'xfrm') ? (kid(sp, 'spPr') || kid(sp, 'grpSpPr')) : sp, 'xfrm') || q1(sp, 'xfrm'); if (!x) return null; const o = kid(x, 'off'), e = kid(x, 'ext'); if (!o || !e) return null; return { x: +o.getAttribute('x'), y: +o.getAttribute('y'), w: +e.getAttribute('cx'), h: +e.getAttribute('cy'), x2: x }; };
    const phOf = (sp) => { const ph = q1(kid(sp, 'nvSpPr') || kid(sp, 'nvPicPr') || sp, 'ph'); return ph ? { type: ph.getAttribute('type') || 'body', idx: ph.getAttribute('idx') } : null; };
    const findPh = (doc, ph) => {
      if (!doc) return null; const all = q(doc, 'sp');
      const m = [...all].find((sp) => { const p = phOf(sp); return p && ph.idx && p.idx === ph.idx; }) || [...all].find((sp) => { const p = phOf(sp); return p && p.type === ph.type; })
        || (ph.type === 'ctrTitle' ? [...all].find((sp) => (phOf(sp) || {}).type === 'title') : ph.type === 'subTitle' || ph.type === 'obj' ? [...all].find((sp) => (phOf(sp) || {}).type === 'body') : null);
      return m || null;
    };
    const media = (from, rid, map) => {
      const t = map[rid]; if (!t) return null; const p = resolve(from, t), c = file(p); if (!c) return null;
      const e = ext(p).replace('jpg', 'jpeg'); if (!['png', 'jpeg', 'gif', 'bmp', 'webp'].includes(e)) return null;
      let b = ''; const u = c instanceof Uint8Array ? c : new Uint8Array(c); for (let i = 0; i < u.length; i += 0x8000) b += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
      return `data:image/${e};base64,${btoa(b)}`;
    };
    const bgOf = (doc) => { const bg = q1(doc, 'bg'); if (!bg) return null; return solid(q1(bg, 'bgPr')) || colorOf(q1(bg, 'bgRef')); };
    const order = [...q(pres, 'sldId')].map((n) => n.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id') || n.getAttribute('r:id'));
    const deck = { w: W, h: H, theme: 'acik', slides: [] };
    for (const rid of order) {
      const sp = prel[rid] && resolve('ppt/presentation.xml', prel[rid]); const doc = sp && xml(sp); if (!doc) continue;
      const srel = rels(sp); const layP = Object.values(srel).find((t) => /slideLayout/.test(t)); const layPath = layP && resolve(sp, layP); const lay = layPath && xml(layPath);
      const lrel = layPath ? rels(layPath) : {}; const masP = Object.values(lrel).find((t) => /slideMaster/.test(t)); const mas = masP && xml(resolve(layPath, masP));
      const slide = { bg: bgOf(doc) || bgOf(lay) || bgOf(mas) || '#FFFFFF', items: [] };
      const textOf = (txBody, isTitle, isBody, defSz) => {
        let html = '', inList = false, first = null;
        for (const p of kids(txBody, 'p')) {
          const pPr = kid(p, 'pPr'); const al = pPr && { ctr: 'center', r: 'right', just: 'justify' }[pPr.getAttribute('algn')];
          const bullet = pPr ? (!!kid(pPr, 'buChar') || !!kid(pPr, 'buAutoNum')) && !kid(pPr, 'buNone') : (isBody && !isTitle);
          let inner = '';
          for (const r of p.children) {
            if (r.localName === 'br') { inner += '<br>'; continue; }
            if (r.localName !== 'r' && r.localName !== 'fld') continue;
            const t = kid(r, 't'); if (!t) continue; const rp = kid(r, 'rPr'); let txt = esc(t.textContent); const st = [];
            if (rp) {
              if (rp.getAttribute('b') === '1') st.push('font-weight:700'); if (rp.getAttribute('i') === '1') st.push('font-style:italic');
              if (rp.getAttribute('u') && rp.getAttribute('u') !== 'none') st.push('text-decoration:underline');
              const c = solid(rp); if (c) st.push(`color:${c}`);
              if (rp.getAttribute('sz')) { const px = Math.round(+rp.getAttribute('sz') / 100 / 0.75 * (W / 960) * (960 / (CX / 9525))); if (first === null) first = px; st.push(`font-size:${px}px`); }
            }
            inner += st.length ? `<span style="${st.join(';')}">${txt}</span>` : txt;
          }
          if (bullet && inner) { if (!inList) { html += '<ul>'; inList = true; } html += `<li${al ? ` style="text-align:${al}"` : ''}>${inner}</li>`; }
          else { if (inList) { html += '</ul>'; inList = false; } html += `<div${al ? ` style="text-align:${al}"` : ''}>${inner || '<br>'}</div>`; }
        }
        if (inList) html += '</ul>';
        return { html, fs: first || defSz };
      };
      const walk = (parent, tf) => {
        for (const n of parent.children) {
          const ln = n.localName;
          if (ln === 'grpSp') {
            const g = q1(kid(n, 'grpSpPr'), 'xfrm'); if (!g) { walk(n, tf); continue; }
            const o = kid(g, 'off'), e = kid(g, 'ext'), co = kid(g, 'chOff'), ce = kid(g, 'chExt');
            const sx = ce && +ce.getAttribute('cx') ? +e.getAttribute('cx') / +ce.getAttribute('cx') : 1, sy = ce && +ce.getAttribute('cy') ? +e.getAttribute('cy') / +ce.getAttribute('cy') : 1;
            const ox = +o.getAttribute('x'), oy = +o.getAttribute('y'), cx0 = co ? +co.getAttribute('x') : 0, cy0 = co ? +co.getAttribute('y') : 0;
            walk(n, (r) => tf({ x: ox + (r.x - cx0) * sx, y: oy + (r.y - cy0) * sy, w: r.w * sx, h: r.h * sy })); continue;
          }
          if (ln !== 'sp' && ln !== 'pic' && ln !== 'graphicFrame') continue;
          let r = xf(n); const ph = phOf(n);
          if (!r && ph) { const lp = findPh(lay, ph), mp = findPh(mas, ph); r = (lp && xf(lp)) || (mp && xf(mp)); }
          if (!r) continue; r = tf(r);
          const box = { x: Math.round(r.x * K), y: Math.round(r.y * K), w: Math.max(4, Math.round(r.w * K)), h: Math.max(4, Math.round(r.h * K)) };
          if (ln === 'pic') { const bl = q1(n, 'blip'); const src = bl && media(sp, bl.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'embed') || bl.getAttribute('r:embed'), srel); if (src) slide.items.push({ id: nid(), t: 'img', ...box, src }); continue; }
          if (ln === 'graphicFrame') {
            const tbl = q1(n, 'tbl'); if (!tbl) continue;
            const rowsH = [...q(tbl, 'tr')].map((tr) => `<tr>${[...kids(tr, 'tc')].map((tc) => `<td>${[...q(tc, 't')].map((t) => esc(t.textContent)).join(' ')}</td>`).join('')}</tr>`).join('');
            slide.items.push({ id: nid(), t: 'text', ...box, html: `<table>${rowsH}</table>`, fs: 16 }); continue;
          }
          const spPr = kid(n, 'spPr'), geom = q1(spPr, 'prstGeom'), fill = solid(spPr), tx = kid(n, 'txBody');
          const isTitle = ph && /title/i.test(ph.type), isBody = ph && /body|obj|subTitle/.test(ph.type);
          const t = tx ? textOf(tx, isTitle, isBody && ph.type !== 'subTitle', Math.round((isTitle ? 44 : isBody ? 28 : 18) / 0.75)) : null;
          const hasText = t && t.html.replace(/<[^>]+>|<br>/g, '').trim();
          if (hasText) slide.items.push({ id: nid(), t: 'text', ...box, html: t.html, fs: t.fs, fill: fill || undefined, b: isTitle ? 1 : undefined });
          else if (fill && geom) slide.items.push({ id: nid(), t: geom.getAttribute('prst') === 'ellipse' ? 'ellipse' : 'rect', ...box, fill });
        }
      };
      const tree = q1(q1(doc, 'cSld'), 'spTree'); if (tree) walk(tree, (r) => r);
      deck.slides.push(slide);
    }
    if (!deck.slides.length) throw new Error('boş');
    return deck;
  }

  async function slides(el, UI, file) {
    const I = UI.I; LNG = UI.lang === 'en' ? 'en' : 'tr';
    const tb = (k, ic, t) => `<button class="ob" data-c="${k}" title="${t}" aria-label="${t}">${ic}</button>`;
    el.innerHTML = `<div class="office"><div class="otool">
      ${tb('new', I.ofNew, 'Yeni (Ctrl+N)')}${tb('open', I.ofOpen, 'Aç (Ctrl+O)')}${tb('save', I.ofSave, 'Kaydet (Ctrl+S)')}${tb('saveas', I.ofSaveAs, 'Farklı kaydet')}${tb('pdf', I.ofPdf, 'PDF olarak dışa aktar')}${tb('print', I.ofPrint, 'Yazdır (Ctrl+P)')}<span class="osep"></span>
      ${tb('undo', I.ofUndo, 'Geri al (Ctrl+Z)')}${tb('redo', I.ofRedo, 'Yinele (Ctrl+Y)')}<span class="osep"></span>
      ${tb('addtext', I.ofText, 'Metin kutusu')}${tb('addimg', I.ofImg, 'Resim ekle')}${tb('addrect', I.ofRect, 'Dikdörtgen')}${tb('addell', I.ofEll, 'Elips')}<span class="osep"></span>
      ${tb('bold', I.ofB, 'Kalın')}${tb('italic', I.ofI, 'İtalik')}${tb('underline', I.ofU, 'Altı çizili')}${tb('smaller', I.ofSmaller, 'Yazıyı küçült')}${tb('bigger', I.ofBigger, 'Yazıyı büyüt')}
      <label class="ob oc" title="Renk (yazı ya da şekil)">${I.ofColor}<input type="color" data-k="color" value="#c0392b"></label>
      ${tb('left', I.ofAL, 'Sola hizala')}${tb('center', I.ofAC, 'Ortala')}${tb('right', I.ofAR, 'Sağa hizala')}${tb('list', I.ofUL, 'Madde işaretli liste')}<span class="osep"></span>
      ${tb('front', I.ofFront, 'Öne getir')}${tb('back', I.ofBack, 'Arkaya gönder')}${tb('del', I.ofDel, 'Sil (Delete)')}<span class="osep"></span>
      <select class="osel" data-s="theme" title="Tema" aria-label="Tema">${Object.entries(THEMES).map(([k, t]) => `<option value="${k}">${t.n}</option>`).join('')}</select>
      <label class="ob oc" title="Slayt arka planı">${I.ofBg}<input type="color" data-k="bg" value="#ffffff"></label>
      <button class="sbtn" data-c="present" title="Sun (F5)" style="margin-left:auto">${I.ofPlay}<span>Sun</span></button></div>
      <div class="sbody"><div class="sthumbs"></div><div class="swork" tabindex="-1"><div class="sfit"><div class="sstage notr"></div></div></div></div>
      <div class="ostatus"><span class="ofile notr"></span><span class="odirty"></span><span class="owords"></span></div></div>`;
    const thumbs = el.querySelector('.sthumbs'), work = el.querySelector('.swork'), fit = el.querySelector('.sfit'), stage = el.querySelector('.sstage');
    const fileEl = el.querySelector('.ofile'), dirtyEl = el.querySelector('.odirty'), info = el.querySelector('.owords');
    let deck, cur = 0, sel = null, editing = null, path = null, dirty = false, hist = [], hi = -1, scale = 1;
    const S = () => deck.slides[cur];
    const item = (id) => S().items.find((x) => x.id === id);
    const setTitle = () => { fileEl.textContent = path ? base(path) : UI.t('Adsız sunum'); dirtyEl.textContent = dirty ? UI.t('Kaydedilmedi') : ''; UI.setTitle(path ? base(path) : UI.t('Adsız sunum')); info.textContent = UI.t(`Slayt ${cur + 1} / ${deck.slides.length}`); };
    const commit = (keepClean) => { hist = hist.slice(0, hi + 1); hist.push(JSON.stringify({ deck, cur })); if (hist.length > 60) hist.shift(); hi = hist.length - 1; if (!keepClean) { dirty = true; } setTitle(); drawThumbs(); };
    const restore = (j) => { const o = JSON.parse(hist[j]); deck = o.deck; cur = Math.min(o.cur, deck.slides.length - 1); sel = null; editing = null; dirty = true; draw(); drawThumbs(); setTitle(); };
    function layoutStage() {
      const pw = work.clientWidth - 40, ph = work.clientHeight - 40; if (pw <= 0 || ph <= 0) return;
      scale = Math.min(pw / deck.w, ph / deck.h); stage.style.width = deck.w + 'px'; stage.style.height = deck.h + 'px'; stage.style.transform = `scale(${scale})`;
      fit.style.width = deck.w * scale + 'px'; fit.style.height = deck.h * scale + 'px';
    }
    function draw() { stage.style.background = slideBg(S(), deck); stage.innerHTML = slideHtml(S(), deck, { sel }); if (editing) { const n = stage.querySelector(`[data-id="${editing}"] .stx`); if (n) { n.contentEditable = 'true'; } } setTitle(); }
    // Seçimi yeniden çizmeden güncelle (yeniden çizim çift tıklamayı bozuyordu)
    function markSel() {
      stage.querySelectorAll('.sit.sel').forEach((x) => { x.classList.remove('sel'); const h = x.querySelector('.rh'); if (h) h.remove(); });
      const n = sel && stage.querySelector(`[data-id="${sel}"]`); if (n) { n.classList.add('sel'); const h = document.createElement('span'); h.className = 'rh'; n.appendChild(h); }
    }
    function drawThumbs() {
      thumbs.innerHTML = deck.slides.map((sl, i) => `<button class="sth ${i === cur ? 'on' : ''}" data-i="${i}" aria-label="Slayt ${i + 1}"><span class="sn">${i + 1}</span><span class="smini notr" style="width:${deck.w * 0.17}px;height:${deck.h * 0.17}px"><span class="sstage" style="width:${deck.w}px;height:${deck.h}px;transform:scale(.17);background:${slideBg(sl, deck)}">${slideHtml(sl, deck)}</span></span></button>`).join('')
        + `<div class="sadd"><button class="sbtn ghost" data-add="content">+ Slayt</button><button class="sbtn ghost" data-add="title">+ Başlık</button><button class="sbtn ghost" data-add="blank">+ Boş</button></div>`;
    }
    const go = (i) => { saveEdit(); cur = Math.max(0, Math.min(deck.slides.length - 1, i)); sel = null; draw(); drawThumbs(); };
    function saveEdit() {
      if (!editing) return; const n = stage.querySelector(`[data-id="${editing}"] .stx`); const it = item(editing);
      if (n && it) { const h = sanitize(n.innerHTML); if (h !== it.html) { it.html = h; commit(); } }
      editing = null;
    }
    const fresh = (d) => { deck = d; cur = 0; sel = null; editing = null; hist = []; hi = -1; commit(true); dirty = false; setTitle(); layoutStage(); draw(); drawThumbs(); };
    const newDeck = () => { const d = { w: 960, h: 540, theme: 'acik', slides: [] }; d.slides.push(layoutSlide('title', d)); return d; };
    // Etkileşim: seç, taşı, boyutlandır, çift tıkla metni düzenle
    let drag = null;
    stage.addEventListener('pointerdown', (e) => {
      const rh = e.target.closest('.rh'), n = e.target.closest('.sit');
      if (editing && n && n.dataset.id === editing && !rh) return; // düzenlenen metnin içinde imleç
      saveEdit();
      if (!n) { work.focus({ preventScroll: true }); if (sel) { sel = null; markSel(); } return; }
      e.preventDefault(); work.focus({ preventScroll: true }); sel = n.dataset.id; const it = item(sel); markSel();
      drag = { mode: rh ? 'size' : 'move', sx: e.clientX, sy: e.clientY, o: { x: it.x, y: it.y, w: it.w, h: it.h }, moved: false };
      stage.setPointerCapture(e.pointerId);
    });
    stage.addEventListener('pointermove', (e) => {
      if (!drag) return; const it = item(sel); if (!it) return; const dx = (e.clientX - drag.sx) / scale, dy = (e.clientY - drag.sy) / scale;
      if (Math.abs(dx) + Math.abs(dy) > 1) drag.moved = true;
      if (drag.mode === 'move') { it.x = Math.round(drag.o.x + dx); it.y = Math.round(drag.o.y + dy); } else { it.w = Math.max(16, Math.round(drag.o.w + dx)); it.h = Math.max(16, Math.round(drag.o.h + dy)); }
      const node = stage.querySelector(`[data-id="${sel}"]`); if (node) Object.assign(node.style, { left: it.x + 'px', top: it.y + 'px', width: it.w + 'px', height: it.h + 'px' });
    });
    stage.addEventListener('pointerup', () => { if (drag && drag.moved) commit(); drag = null; });
    stage.addEventListener('dblclick', (e) => {
      // Sürükleme için işaretçi yakalandığından olay slayt alanına gelebilir: o zaman seçili öğe düzenlenir
      const n = e.target.closest('.sit'); const it = item(n ? n.dataset.id : sel); if (!it || it.t !== 'text') return;
      editing = it.id; sel = it.id; draw(); const tx = stage.querySelector(`[data-id="${it.id}"] .stx`); tx.focus();
      const r = document.createRange(); r.selectNodeContents(tx); r.collapse(false); const s = window.getSelection(); s.removeAllRanges(); s.addRange(r);
    });
    stage.addEventListener('paste', (e) => { const h = e.clipboardData && e.clipboardData.getData('text/html'); if (h && editing) { e.preventDefault(); document.execCommand('insertHTML', false, sanitize(h)); } });
    const add = (it) => { saveEdit(); it.id = nid(); S().items.push(it); sel = it.id; commit(); draw(); };
    async function addImage() {
      const ps = await UI.pickFiles({ accept: 'image/*' }, UI.t('Sunum')); if (!ps || !ps[0]) return;
      const src = await UI.H.fsRead(ps[0], 'image'); if (!src) { UI.errBox(UI.t('Resim eklenemedi'), UI.t('Resim çok büyük ya da okunamadı.')); return; }
      const im = new Image(); im.onload = () => { const k = Math.min(1, (deck.w * 0.6) / im.width, (deck.h * 0.6) / im.height); const w = Math.round(im.width * k), h = Math.round(im.height * k); add({ t: 'img', x: Math.round((deck.w - w) / 2), y: Math.round((deck.h - h) / 2), w, h, src }); }; im.src = src;
    }
    const withSel = (fn) => { const it = sel && item(sel); if (!it) return; fn(it); commit(); draw(); };
    const fmt = (cmd, prop) => { if (editing) { document.execCommand(cmd); return; } withSel((it) => { if (it.t === 'text') it[prop] = it[prop] ? undefined : 1; }); };
    const CMD = {
      new: async () => { if (dirty && !(await UI.confirm(UI.t('Kaydedilmemiş değişiklikler var'), UI.t('Yeni sunuma geçilsin mi? Değişiklikler kaybolur.')))) return; path = null; fresh(newDeck()); },
      open: async () => { if (dirty && !(await UI.confirm(UI.t('Kaydedilmemiş değişiklikler var'), UI.t('Başka sunum açılsın mı? Değişiklikler kaybolur.')))) return; const ps = await UI.pickFiles({ accept: '.pptx' }, UI.t('Sunum')); if (ps && ps[0]) load(ps[0]); },
      save: () => save(false), saveas: () => save(true), pdf, print,
      undo: () => { saveEdit(); if (hi > 0) restore(--hi); }, redo: () => { if (hi < hist.length - 1) restore(++hi); },
      addtext: () => add({ t: 'text', x: deck.w / 2 - 200, y: deck.h / 2 - 40, w: 400, h: 80, html: (DEF[LNG] || DEF.tr)[5], fs: 28 }),
      addimg: addImage, addrect: () => add({ t: 'rect', x: deck.w / 2 - 120, y: deck.h / 2 - 70, w: 240, h: 140, fill: '#5A4672' }),
      addell: () => add({ t: 'ellipse', x: deck.w / 2 - 90, y: deck.h / 2 - 90, w: 180, h: 180, fill: '#2E7D5B' }),
      bold: () => fmt('bold', 'b'), italic: () => fmt('italic', 'i'), underline: () => fmt('underline', 'u'),
      bigger: () => withSel((it) => { if (it.t === 'text') it.fs = Math.min(160, Math.round((it.fs || 24) * 1.15)); }),
      smaller: () => withSel((it) => { if (it.t === 'text') it.fs = Math.max(8, Math.round((it.fs || 24) / 1.15)); }),
      left: () => withSel((it) => { it.align = 'left'; }), center: () => withSel((it) => { it.align = 'center'; }), right: () => withSel((it) => { it.align = 'right'; }),
      list: () => { if (editing) document.execCommand('insertUnorderedList'); else withSel((it) => { if (it.t === 'text' && !/<li/.test(it.html)) it.html = `<ul>${(it.html || '').split(/<br\s*\/?>|<\/div>|<\/p>/).map((x) => x.replace(/<[^>]+>/g, '').trim()).filter(Boolean).map((x) => `<li>${x}</li>`).join('')}</ul>`; }); },
      front: () => withSel((it) => { const a = S().items; a.push(a.splice(a.indexOf(it), 1)[0]); }), back: () => withSel((it) => { const a = S().items; a.unshift(a.splice(a.indexOf(it), 1)[0]); }),
      del: () => { if (!sel) return; S().items = S().items.filter((x) => x.id !== sel); sel = null; editing = null; commit(); draw(); },
      present: () => present(cur),
    };
    el.querySelector('.otool').addEventListener('mousedown', (e) => { if (e.target.closest('.ob:not(.oc)')) e.preventDefault(); });
    el.querySelector('.otool').addEventListener('click', (e) => { const b = e.target.closest('[data-c]'); if (b && CMD[b.dataset.c]) CMD[b.dataset.c](); });
    el.querySelector('.otool').addEventListener('change', (e) => {
      const t = e.target;
      if (t.dataset.s === 'theme') { deck.theme = t.value; deck.slides.forEach((s) => { delete s.bg; }); commit(); draw(); }
      if (t.dataset.k === 'bg') { S().bg = t.value; commit(); draw(); }
      if (t.dataset.k === 'color') { if (editing) document.execCommand('foreColor', false, t.value); else withSel((it) => { if (it.t === 'text') it.color = t.value; else if (it.t !== 'img') it.fill = t.value; }); }
    });
    thumbs.addEventListener('click', (e) => {
      const a = e.target.closest('[data-add]');
      if (a) { saveEdit(); deck.slides.splice(cur + 1, 0, layoutSlide(a.dataset.add, deck)); cur++; sel = null; commit(); draw(); return; }
      const b = e.target.closest('[data-i]'); if (b) go(+b.dataset.i);
    });
    thumbs.addEventListener('contextmenu', (e) => {
      const b = e.target.closest('[data-i]'); if (!b) return; e.preventDefault(); const i = +b.dataset.i; go(i);
      UI.ctxMenu(e.clientX, e.clientY, [
        [UI.t('Çoğalt'), () => { const c = clone(deck.slides[i]); c.items.forEach((x) => { x.id = nid(); }); deck.slides.splice(i + 1, 0, c); cur = i + 1; commit(); draw(); }],
        [UI.t('Yukarı taşı'), () => { if (i > 0) { deck.slides.splice(i - 1, 0, deck.slides.splice(i, 1)[0]); cur = i - 1; commit(); draw(); } }],
        [UI.t('Aşağı taşı'), () => { if (i < deck.slides.length - 1) { deck.slides.splice(i + 1, 0, deck.slides.splice(i, 1)[0]); cur = i + 1; commit(); draw(); } }],
        [UI.t('Sil'), () => { if (deck.slides.length > 1) { deck.slides.splice(i, 1); cur = Math.min(i, deck.slides.length - 1); commit(); draw(); } }],
      ]);
    });
    el.addEventListener('keydown', (e) => {
      const k = e.key;
      if ((e.ctrlKey || e.metaKey) && !e.altKey) {
        const m = { s: () => save(e.shiftKey), o: CMD.open, n: CMD.new, p: print, z: CMD.undo, y: CMD.redo, d: () => { if (sel && !editing) { const it = clone(item(sel)); it.x += 20; it.y += 20; add(it); } } }[k.toLowerCase()];
        if (m && !(editing && 'zy'.includes(k.toLowerCase()))) { e.preventDefault(); e.stopPropagation(); m(); }
        return;
      }
      if (k === 'F5') { e.preventDefault(); e.stopPropagation(); present(e.shiftKey ? cur : 0); return; }
      if (editing) { if (k === 'Escape') { saveEdit(); draw(); } return; }
      if (sel && (k === 'Delete' || k === 'Backspace')) { e.preventDefault(); CMD.del(); return; }
      if (sel && k.startsWith('Arrow')) { e.preventDefault(); const st = e.shiftKey ? 10 : 2; withSel((it) => { if (k === 'ArrowLeft') it.x -= st; if (k === 'ArrowRight') it.x += st; if (k === 'ArrowUp') it.y -= st; if (k === 'ArrowDown') it.y += st; }); return; }
      if (k === 'PageDown') { e.preventDefault(); go(cur + 1); } if (k === 'PageUp') { e.preventDefault(); go(cur - 1); }
    });
    // Sunum modu: tam ekran, ← → Boşluk ile ilerle, Esc ile çık
    function present(start) {
      saveEdit(); let i = start;
      const ov = document.createElement('div'); ov.className = 'spres notr'; ov.tabIndex = 0; document.body.appendChild(ov);
      const show = () => { const k = Math.min(innerWidth / deck.w, innerHeight / deck.h); ov.innerHTML = `<div class="sstage" style="width:${deck.w}px;height:${deck.h}px;transform:translate(-50%,-50%) scale(${k});background:${slideBg(deck.slides[i], deck)}">${slideHtml(deck.slides[i], deck)}</div><span class="spn">${i + 1} / ${deck.slides.length}</span>`; };
      const end = () => { ov.remove(); document.removeEventListener('keydown', key, true); removeEventListener('resize', show); go(i); };
      const key = (e) => { e.preventDefault(); e.stopPropagation();
        if (['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter'].includes(e.key)) { if (i < deck.slides.length - 1) { i++; show(); } else end(); }
        else if (['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace'].includes(e.key)) { if (i > 0) { i--; show(); } }
        else if (e.key === 'Escape') end(); else if (e.key === 'Home') { i = 0; show(); } else if (e.key === 'End') { i = deck.slides.length - 1; show(); } };
      document.addEventListener('keydown', key, true); addEventListener('resize', show);
      ov.addEventListener('click', () => { if (i < deck.slides.length - 1) { i++; show(); } else end(); });
      ov.addEventListener('contextmenu', (e) => { e.preventDefault(); if (i > 0) { i--; show(); } });
      show(); ov.focus();
    }
    async function load(p) {
      if (ext(p) !== 'pptx') { UI.errBox(UI.t('Bu biçim açılamıyor'), UI.t('Sunum, PowerPoint (.pptx) dosyalarını açar.')); return; }
      try { const buf = await UI.H.fsRead(p, 'binary'); if (!buf) throw new Error('read'); fresh(await pptxToDeck(new Uint8Array(buf))); path = p; setTitle(); }
      catch { UI.errBox(UI.t('Sunum açılamadı'), UI.t('Dosya bozuk olabilir ya da okunamadı.')); }
    }
    async function save(as) {
      saveEdit(); let p = path;
      if (as || !p) { const r = await UI.pickSave({ name: path ? base(path).replace(/\.[^.]+$/, '') : UI.t('Adsız sunum'), dir: path ? path.replace(/\/[^/]+$/, '') : null, kind: 'documents', formats: [['pptx', 'PowerPoint sunusu (.pptx)']] }); if (!r) return false; p = r.path; }
      let data; try { data = await deckToPptx(deck); } catch { UI.errBox(UI.t('Sunum kaydedilemedi'), UI.t('Sunum dönüştürülürken bir sorun oldu.')); return false; }
      if (!await UI.H.fsWrite(p, data)) { UI.errBox(UI.t('Sunum kaydedilemedi'), UI.t('Bu klasöre yazılamıyor ya da dosya çok büyük.')); return false; }
      path = p; dirty = false; setTitle(); UI.hint(UI.t('Kaydedildi')); return true;
    }
    async function pdf() {
      saveEdit();
      const r = await UI.pickSave({ name: path ? base(path).replace(/\.[^.]+$/, '') : UI.t('Adsız sunum'), kind: 'documents', formats: [['pdf', 'PDF (.pdf)']] }); if (!r) return;
      if (await UI.H.htmlToPdf(deckHtml(), r.path)) UI.hint(UI.t('PDF kaydedildi')); else UI.errBox(UI.t('PDF oluşturulamadı'), UI.t('Tekrar dene.'));
    }
    function print() { saveEdit(); UI.print(path ? base(path).replace(/\.[^.]+$/, '') : UI.t('Adsız sunum'), () => ({ html: deckHtml(), cssPage: true }), { fixed: true }); }
    function deckHtml() {
      const pages = deck.slides.map((sl) => `<div class="pg" style="background:${slideBg(sl, deck)}">${slideHtml(sl, deck)}</div>`).join('');
      const html = `<!doctype html><html><head><meta charset="utf-8"><style>@page{size:${deck.w}px ${deck.h}px;margin:0}body{margin:0;font-family:"Liberation Sans",Arial,sans-serif}
        .pg{position:relative;width:${deck.w}px;height:${deck.h}px;overflow:hidden;page-break-after:always;break-after:page}.sit{position:absolute}.sit img,.shp{width:100%;height:100%;display:block}.sit img{object-fit:contain}
        .stx{width:100%;height:100%;overflow:hidden;line-height:1.25;padding:4px;box-sizing:border-box;word-wrap:break-word}.stx ul{margin:0;padding-left:1.2em}.stx table{border-collapse:collapse;width:100%}.stx td{border:1px solid #999;padding:2px 4px}</style></head><body>${pages}</body></html>`;
      return html;
    }
    new ResizeObserver(layoutStage).observe(work);
    UI.beforeClose(async () => { saveEdit(); return !dirty || UI.confirm(UI.t('Kaydedilmemiş değişiklikler var'), UI.t('Sunum kaydedilmeden kapatılsın mı?')); });
    fresh(newDeck());
    if (file) await load(file);
  }

  window.HamaOffice = { docs, sheets, slides, deckToPptx, pptxToDeck, formulaEngine, sanitize, loadLib, loadCss, htmlToDocx, pageHtml, wbToXs, xsToWb, _esc: esc };
})();
