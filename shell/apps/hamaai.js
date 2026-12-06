/* Hama OS AI Plugin: bilgisayarda çalışan yapay zeka ile sohbet.
   Motor ve model runtime/ai.js'te; bu pencere kurulumu gösterir ve sohbeti yürütür. */
(function () {
  'use strict';
  const CSS = `
.hai{display:flex;flex-direction:column;height:100%;background:var(--w-bg);color:var(--w-fg);font-size:14.5px}
.hai-top{display:flex;align-items:center;gap:10px;padding:12px 18px;border-bottom:1px solid var(--w-line);background:var(--w-bar);flex:none}
.hai-top .lg{width:30px;height:30px;flex:none}.hai-top .lg svg{width:100%;height:100%}
.hai-top b{font-size:15px;font-weight:600;display:block}.hai-top small{display:block;font-size:12px;opacity:.65}
.hai-top .sp{flex:1}
.hai-body{flex:1;overflow:auto;padding:18px 22px}
.hai-msgs{display:flex;flex-direction:column;gap:14px;max-width:720px;margin:0 auto}
.hai-m{max-width:88%;line-height:1.5;word-wrap:break-word;user-select:text}
.hai-m.u{align-self:flex-end;background:var(--btn);color:#fff;padding:9px 14px;border-radius:18px 18px 6px 18px;white-space:pre-wrap}
.hai-m.a{align-self:flex-start;padding:2px 2px}
.hai-m.a pre{background:var(--w-card);border:1px solid var(--w-line);border-radius:8px;padding:10px 12px;overflow:auto;font-size:13px;white-space:pre}
.hai-m.a code{font-family:"Ubuntu Mono",monospace;font-size:.95em}
.hai-m.a :not(pre)>code{background:var(--w-card);padding:1px 5px;border-radius:4px}
.hai-m.a p{margin:0 0 8px}.hai-m.a p:last-child{margin:0}
.hai-m.a ul,.hai-m.a ol{margin:2px 0 8px;padding-left:22px}
.hai-m.err{color:#d9534f}
.hai-acts{display:flex;gap:4px;margin-top:4px;opacity:0;transition:opacity .15s}
.hai-m.a:hover .hai-acts{opacity:1}
.hai-acts button{font-size:12px;padding:3px 8px;border-radius:6px;opacity:.75}.hai-acts button:hover{background:var(--w-card);opacity:1}
.hai-dots{display:inline-flex;gap:4px;align-items:center;height:20px}
.hai-dots i{width:7px;height:7px;border-radius:50%;background:currentColor;opacity:.35;animation:haiD 1.1s infinite}
.hai-dots i:nth-child(2){animation-delay:.18s}.hai-dots i:nth-child(3){animation-delay:.36s}
@keyframes haiD{0%,80%,100%{opacity:.25}40%{opacity:.9}}
.hai-wait{font-size:12.5px;opacity:.6;margin-left:8px}
.hai-empty{max-width:520px;margin:40px auto 0;text-align:center}
.hai-empty .lg{width:56px;height:56px;margin:0 auto 12px}.hai-empty .lg svg{width:100%;height:100%}
.hai-empty h2{font-size:21px;font-weight:400;margin:0 0 6px}
.hai-empty p{opacity:.65;font-size:13.5px;margin:0 0 18px;line-height:1.45}
.hai-sug{display:grid;grid-template-columns:1fr 1fr;gap:8px;text-align:left}
.hai-sug button{padding:11px 13px;border-radius:12px;border:1px solid var(--w-line);background:var(--w-card);font-size:13.5px;line-height:1.35;color:inherit}
.hai-sug button:hover{border-color:var(--btn)}
.hai-in{flex:none;padding:12px 18px 16px;border-top:1px solid var(--w-line)}
.hai-box{display:flex;align-items:flex-end;gap:8px;max-width:720px;margin:0 auto;background:var(--w-card);border:1px solid var(--w-line);border-radius:20px;padding:6px 6px 6px 14px}
.hai-box:focus-within{border-color:var(--btn)}
.hai-box textarea{flex:1;resize:none;border:0;outline:0;background:none;color:inherit;font:inherit;line-height:1.45;max-height:160px;padding:6px 0;min-height:22px}
.hai-send{width:34px;height:34px;border-radius:50%;background:var(--btn);color:#fff;display:grid;place-items:center;flex:none}
.hai-send svg{width:16px;height:16px}.hai-send:disabled{opacity:.4}
.hai-note{max-width:720px;margin:6px auto 0;font-size:11.5px;opacity:.5;text-align:center}
.hai-setup{max-width:460px;margin:50px auto 0;text-align:center}
.hai-setup .lg{width:60px;height:60px;margin:0 auto 14px}.hai-setup .lg svg{width:100%;height:100%}
.hai-setup h2{font-size:20px;font-weight:400;margin:0 0 6px}
.hai-setup p{opacity:.7;font-size:13.5px;line-height:1.45;margin:0 0 16px}
.hai-bar{height:8px;border-radius:4px;background:var(--w-card);overflow:hidden;border:1px solid var(--w-line)}
.hai-bar i{display:block;height:100%;width:0;background:var(--btn);transition:width .3s}
.hai-bar.ind i{width:30%;animation:haiI 1.4s ease-in-out infinite}
@keyframes haiI{0%{transform:translateX(-100%)}100%{transform:translateX(340%)}}
.hai-st{display:flex;justify-content:space-between;font-size:12.5px;opacity:.7;margin:8px 0 18px}
.hai-steps{text-align:left;font-size:13px;margin:0 auto 18px;display:inline-block;line-height:1.9}
.hai-steps span{opacity:.5}.hai-steps .on{opacity:1;font-weight:500}.hai-steps .ok{opacity:.8}
`;
  const SEND = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M3.4 20.4 21 12 3.4 3.6 3.4 10l12.6 2-12.6 2z"/></svg>';
  const STOP = '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>';
  const KEY = 'hama:ai-chat';

  window.HamaApps = window.HamaApps || {};
  window.HamaApps.hamaai = function (host, UI, file) {
    const { H, esc } = UI, t = (x) => UI.t(x), AI = UI.ai, en = UI.lang === 'en';
    if (!document.getElementById('hai-css')) { const s = document.createElement('style'); s.id = 'hai-css'; s.textContent = CSS; document.head.appendChild(s); }
    const LOGO = (UI.I && UI.I.hamaai) || '';
    host.innerHTML = `<div class="hai"><div class="hai-top"><span class="lg"></span><div><b class="notr">Hama OS AI Plugin</b><small class="hai-sub"></small></div><span class="sp"></span><button class="sbtn ghost hai-new" hidden>${t('Yeni sohbet')}</button></div>
      <div class="hai-body"></div><div class="hai-in" hidden><div class="hai-box"><textarea rows="1" placeholder="${esc(t('Bir şey sor…'))}" aria-label="${esc(t('Mesaj'))}"></textarea><button class="hai-send" aria-label="${esc(t('Gönder'))}">${SEND}</button></div><div class="hai-note">${t('Her şey bu bilgisayarda çalışır. Yapay zeka hata yapabilir, önemli bilgileri kontrol et.')}</div></div></div>`;
    const $ = (s) => host.querySelector(s);
    const body = $('.hai-body'), inp = $('.hai-in'), ta = $('textarea'), send = $('.hai-send'), sub = $('.hai-sub'), btnNew = $('.hai-new');
    $('.hai-top .lg').innerHTML = LOGO;
    let msgs = []; try { const o = JSON.parse(localStorage.getItem(KEY) || '[]'); if (Array.isArray(o)) msgs = o.slice(-40); } catch {}
    let job = null, stat = null, pending = file && file.ask ? String(file.ask) : '', closed = false, waitT = null;
    const saveMsgs = () => { try { localStorage.setItem(KEY, JSON.stringify(msgs.slice(-40))); } catch {} };

    // Küçük ve güvenli markdown: önce kaçış, sonra kod, kalın, listeler
    function md(src) {
      const parts = String(src).split(/```[a-zA-Z0-9_-]*\n?/);
      return parts.map((p, i) => {
        if (i % 2) return `<pre><code>${esc(p.replace(/\n$/, ''))}</code></pre>`;
        const lines = esc(p).split('\n'); let html = '', list = null;
        const inline = (s) => s.replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1<i>$2</i>');
        const close = () => { if (list) { html += `</${list}>`; list = null; } };
        for (const l of lines) {
          let m;
          if ((m = l.match(/^\s*[-*•]\s+(.*)/))) { if (list !== 'ul') { close(); html += '<ul>'; list = 'ul'; } html += `<li>${inline(m[1])}</li>`; continue; }
          if ((m = l.match(/^\s*\d+[.)]\s+(.*)/))) { if (list !== 'ol') { close(); html += '<ol>'; list = 'ol'; } html += `<li>${inline(m[1])}</li>`; continue; }
          close();
          if ((m = l.match(/^#{1,6}\s+(.*)/))) { html += `<p><b>${inline(m[1])}</b></p>`; continue; }
          if (l.trim()) html += `<p>${inline(l)}</p>`;
        }
        close(); return html;
      }).join('');
    }
    const fmtGB = (n) => (n / 1024 ** 3).toFixed(n >= 10 * 1024 ** 3 ? 0 : 1).replace('.', en ? '.' : ',') + ' GB';
    const fmtMB = (n) => n >= 1024 ** 3 ? fmtGB(n) : Math.round(n / 1024 ** 2) + ' MB';

    function drawIncompatible(s) {
      inp.hidden = true; btnNew.hidden = true; sub.textContent = '';
      body.innerHTML = `<div class="hai-setup"><div class="lg">${$('.hai-top .lg').innerHTML}</div><h2>${t('Bu bilgisayar uyumlu değil')}</h2><p>${t('Hama OS AI Plugin en az 8 GB RAM ister.')} ${t('Bu bilgisayarın belleği:')} <span class="notr">${fmtGB(s.ram)}</span>.<br>${t('Pencere birazdan kapanacak.')}</p></div>`;
      setTimeout(() => { if (!closed) { closed = true; off(); UI.close(); } }, 5000);
    }
    const ERR = { space: 'Diskte yeterli yer yok. En az 3,5 GB boş alan gerekiyor.', checksum: 'İndirilen dosya bozuk çıktı. Tekrar dene.', model: 'Model indirilemedi. İnternet bağlantını kontrol edip tekrar dene.', engine: 'Yapay zeka motoru açılamadı. Tekrar dene.', cancel: 'İndirme durduruldu. Kaldığı yerden sürdürebilirsin.' };
    function drawSetup(s) {
      inp.hidden = true; btnNew.hidden = true; sub.textContent = t('Kuruluyor');
      const j = s.job || { phase: 'check', got: 0, total: 0 }, err = j.error;
      const ph = j.phase, pct = j.total ? Math.min(100, (j.got / j.total) * 100) : 0;
      const mp = ph === 'model' || ph === 'mverify', st = (k) => (k === 'engine' ? (mp ? 'ok' : 'on') : (mp ? 'on' : ''));
      const step = (k, n) => `<div class="${st(k)}"><span class="notr">${st(k) === 'ok' ? '✓' : '•'}</span> ${t(n)}</div>`;
      body.innerHTML = `<div class="hai-setup"><div class="lg">${$('.hai-top .lg').innerHTML}</div><h2>${t(err ? (err === 'cancel' ? 'Kurulum durdu' : 'Kurulum tamamlanamadı') : 'Hama OS AI Plugin kuruluyor')}</h2>
        <p>${err ? t(ERR[err] || 'Bir sorun çıktı. İnternet bağlantını kontrol edip tekrar dene.') : t('İlk kurulumda yaklaşık 2,5 GB indirilir. İndirme arka planda sürer, pencereyi kapatabilirsin.')}</p>
        ${err ? '' : `<div class="hai-steps">${step('engine', 'Yapay zeka motoru')}${step('model', 'Dil modeli')}</div>
        <div class="hai-bar${j.total ? '' : ' ind'}"><i style="width:${pct.toFixed(1)}%"></i></div>
        <div class="hai-st"><span>${t(ph === 'verify' || ph === 'mverify' ? 'Doğrulanıyor…' : ph === 'model' ? 'Dil modeli indiriliyor' : ph === 'engine' ? 'Motor indiriliyor' : 'Hazırlanıyor…')}</span><span class="notr">${j.total ? `${fmtMB(j.got)} / ${fmtMB(j.total)}` : j.got ? fmtMB(j.got) : ''}${j.rate && (ph === 'model' || ph === 'engine') ? ` · ${(j.rate / 1024 ** 2).toFixed(1)} MB/s` : ''}</span></div>`}
        ${err ? `<button class="sbtn" data-retry>${t(err === 'cancel' ? 'Sürdür' : 'Tekrar dene')}</button>` : `<button class="sbtn ghost" data-cancel>${t('Durdur')}</button>`}</div>`;
    }
    function drawChat() {
      inp.hidden = false; btnNew.hidden = !msgs.length; sub.textContent = stat && stat.model ? `${stat.model} · ${t('bu bilgisayarda')}` : '';
      if (!msgs.length) {
        const S = ['Bana kısa bir doğum günü mesajı yaz', 'Bu cümleyi İngilizceye çevir: Yarın sabah toplantımız var.', 'Akşam yemeği için 20 dakikalık bir tarif öner', 'Python ile bir listeyi nasıl sıralarım?'];
        body.innerHTML = `<div class="hai-empty"><div class="lg">${$('.hai-top .lg').innerHTML}</div><h2>${t('Ne sormak istersin?')}</h2><p>${t('Soruların hiçbir yere gönderilmez; her şey bu bilgisayarda çalışır.')}</p><div class="hai-sug">${S.map((x) => `<button data-sug="${esc(t(x))}">${esc(t(x))}</button>`).join('')}</div></div>`;
        return;
      }
      body.innerHTML = `<div class="hai-msgs">${msgs.map((m, i) => m.role === 'user' ? `<div class="hai-m u notr">${esc(m.content)}</div>` : `<div class="hai-m a notr${m.err ? ' err' : ''}" data-i="${i}"><div class="tx">${m.err ? esc(m.content) : md(m.content)}</div>${m.err ? '' : `<div class="hai-acts"><button data-copy="${i}">${t('Kopyala')}</button></div>`}</div>`).join('')}</div>`;
      body.scrollTop = body.scrollHeight;
    }
    function draw() {
      if (!stat) { body.innerHTML = ''; return; }
      if (!stat.ok) return drawIncompatible(stat);
      if (!stat.installed) return drawSetup(stat);
      drawChat();
      if (pending) { const q = pending; pending = ''; ask(q); }
    }
    const setBusy = (b) => { send.innerHTML = b ? STOP : SEND; send.setAttribute('aria-label', t(b ? 'Durdur' : 'Gönder')); send.classList.toggle('stop', b); };
    async function ask(q) {
      q = String(q || '').trim(); if (!q || !stat || !stat.installed) return;
      if (job) { job.stop(); return; }
      msgs.push({ role: 'user', content: q }); saveMsgs(); drawChat();
      const list = $('.hai-msgs'); const el = document.createElement('div'); el.className = 'hai-m a notr';
      el.innerHTML = `<div class="tx"><span class="hai-dots"><i></i><i></i><i></i></span><span class="hai-wait"></span></div>`; list.appendChild(el); body.scrollTop = body.scrollHeight;
      const tx = el.querySelector('.tx'); let got = false;
      clearTimeout(waitT); waitT = setTimeout(() => { const w = el.querySelector('.hai-wait'); if (w && !got) w.textContent = t('Model açılıyor, ilk cevap biraz sürer…'); }, 1500);
      setBusy(true); btnNew.hidden = false;
      const hist = msgs.filter((m) => !m.err).slice(-16).map((m) => ({ role: m.role, content: m.content }));
      job = AI.ask([AI.sys(), ...hist], {
        max: 1200,
        onLoading: () => { const w = el.querySelector('.hai-wait'); if (w) w.textContent = t('Model açılıyor, ilk cevap biraz sürer…'); },
        onText: (txt) => { got = true; tx.innerHTML = md(txt); const near = body.scrollHeight - body.scrollTop - body.clientHeight < 120; if (near) body.scrollTop = body.scrollHeight; },
      });
      const r = await job.done; job = null; clearTimeout(waitT); setBusy(false);
      if (closed) return;
      if (r.ok || (r.aborted && r.text)) msgs.push({ role: 'assistant', content: r.text || '…' });
      else if (!r.aborted) msgs.push({ role: 'assistant', err: 1, content: r.error === 'loop' ? t('Model düzgün bir cevap üretemedi. Hama OS AI Plugin\'i Mağaza\'dan kaldırıp yeniden yüklemeyi dene.') : r.error === 'broken' ? t('Model dosyası bozuk inmiş. Yeniden indiriliyor, bitince tekrar sor.') : t('Cevap alınamadı.') + (r.error ? ` (${r.error})` : '') });
      saveMsgs(); drawChat(); ta.focus();
    }
    const grow = () => { ta.style.height = 'auto'; ta.style.height = Math.min(160, ta.scrollHeight) + 'px'; };
    ta.addEventListener('input', grow);
    ta.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); if (job) return; const q = ta.value; ta.value = ''; grow(); ask(q); } });
    send.addEventListener('click', () => { if (job) { job.stop(); return; } const q = ta.value; ta.value = ''; grow(); ask(q); });
    btnNew.addEventListener('click', () => { if (job) job.stop(); msgs = []; saveMsgs(); drawChat(); ta.focus(); });
    body.addEventListener('click', async (e) => {
      const sg = e.target.closest('[data-sug]'); if (sg) { ask(sg.dataset.sug); return; }
      const cp = e.target.closest('[data-copy]'); if (cp) { const m = msgs[+cp.dataset.copy]; if (m) { navigator.clipboard.writeText(m.content).catch(() => {}); UI.hint('Kopyalandı'); } return; }
      if (e.target.closest('[data-cancel]')) { await AI.call('cancel'); return; }
      if (e.target.closest('[data-retry]')) { stat = await AI.call('install'); draw(); }
    });
    const off = AI.on((ev) => {
      if (!host.isConnected) { closed = true; off(); return; }
      if (closed || !ev) return;
      if (ev.t === 'progress' || ev.t === 'error') { stat = ev; if (!stat.installed) drawSetup(stat); }
      else if (ev.t === 'done') { stat = ev; UI.hint('Hama OS AI Plugin hazır'); draw(); ta.focus(); }
    });
    UI.beforeClose(() => { closed = true; off(); if (job) job.stop(); return true; });
    UI.api({ open: (f) => { if (f && f.ask) { if (stat && stat.installed && !job) ask(f.ask); else pending = String(f.ask); } } });

    (async () => {
      stat = await AI.call('status').catch(() => null);
      if (!stat) { body.innerHTML = `<div class="hai-setup"><h2>${t('Hama OS AI Plugin, Hama OS kurulu bir bilgisayarda çalışır.')}</h2></div>`; return; }
      if (stat.ok && !stat.installed && !stat.installing && !(stat.job && stat.job.error)) stat = await AI.call('install');
      draw();
      if (stat.installed) { AI.call('warm'); ta.focus(); }
    })();
  };
})();
