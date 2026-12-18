/* Telefon: bilgisayardaki SIM ile mesajlar, arama ve mobil veri (runtime/modem.js, ModemManager).
   Uygulama yalnızca modem varken başlatıcıda görünür. Gelen SMS ve arama bildirimleri kabukta. */
(function () {
  'use strict';
  const CSS = `
.ph{height:100%;width:100%;min-width:0;display:flex;flex-direction:column;background:var(--w-bg);color:var(--w-fg);font-size:14px;overflow:hidden;container-type:inline-size}
.ph-tabs{display:flex;justify-content:center;gap:4px;padding:12px 12px 8px;flex:none}
.ph-tab{height:36px;padding:0 16px;border-radius:18px;border:0;background:none;color:inherit;font:inherit;font-size:13.5px;cursor:pointer;opacity:.78}
.ph-tab:hover{background:var(--w-field);opacity:1}.ph-tab.on{background:var(--fill);color:var(--fill-fg);opacity:1}
.ph-page{flex:1;min-height:0;display:flex;flex-direction:column}
.ph-scroll{flex:1;min-height:0;overflow:auto;padding:6px 22px 22px;scrollbar-width:thin}
.ph-head{display:flex;align-items:center;justify-content:space-between;gap:10px;margin:4px 0 12px}
.ph-head h2{margin:0;font-size:20px;font-weight:500}
.ph-btn{height:34px;padding:0 16px;border-radius:17px;border:0;background:var(--fill);color:var(--fill-fg);font:inherit;font-size:13.5px;cursor:pointer;flex:none}
.ph-btn.gh{background:var(--w-field);color:inherit}.ph-btn.red{background:#D9534F;color:#fff}.ph-btn.green{background:#2E9D5B;color:#fff}
.ph-btn:disabled{opacity:.5;cursor:default}
.ph-list{display:flex;flex-direction:column;gap:6px}
.ph-th{display:flex;align-items:center;gap:12px;padding:12px 14px;border-radius:14px;background:var(--w-card);cursor:pointer;border:0;color:inherit;font:inherit;text-align:left;width:100%}
.ph-th:hover{background:var(--w-field)}
.ph-av{width:38px;height:38px;border-radius:50%;display:grid;place-items:center;background:var(--fill);color:var(--fill-fg);flex:none;font-weight:500}
.ph-av svg{width:18px;height:18px}
.ph-th .tx{flex:1;min-width:0}.ph-th b{display:block;font-weight:500}
.ph-th small{display:block;opacity:.68;font-size:12.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:2px}
.ph-th time{font-size:12px;opacity:.6;flex:none}
.ph-empty{padding:18px 16px;border-radius:14px;border:1px dashed var(--w-line);opacity:.75;font-size:13.5px;line-height:1.5}
.ph-conv{flex:1;min-height:0;display:flex;flex-direction:column}
.ph-ch{display:flex;align-items:center;gap:10px;padding:4px 16px 10px;flex:none}
.ph-ch b{flex:1;font-weight:500;font-size:16px}
.ph-ib{width:36px;height:36px;border-radius:10px;border:0;background:none;color:inherit;display:grid;place-items:center;cursor:pointer;flex:none}
.ph-ib:hover{background:var(--w-field)}.ph-ib svg{width:19px;height:19px}
.ph-msgs{flex:1;min-height:0;overflow:auto;padding:6px 18px 12px;display:flex;flex-direction:column;gap:6px;scrollbar-width:thin}
.ph-m{max-width:78%;padding:9px 13px;border-radius:16px;background:var(--w-card);white-space:pre-wrap;word-break:break-word;line-height:1.4;align-self:flex-start;position:relative}
.ph-m.out{align-self:flex-end;background:var(--fill);color:var(--fill-fg)}
.ph-m small{display:block;font-size:11px;opacity:.65;margin-top:3px}
.ph-m.fail{outline:1.5px solid #D9534F}
.ph-day{align-self:center;font-size:12px;opacity:.6;margin:8px 0 2px}
.ph-comp{display:flex;gap:8px;padding:10px 16px 16px;flex:none;align-items:flex-end}
.ph-comp textarea{flex:1;min-height:40px;max-height:140px;resize:none;border-radius:20px;border:0;background:var(--w-field);color:inherit;font:inherit;padding:10px 14px;outline:none}
.ph-comp .ph-btn{height:40px;border-radius:20px}
.ph-to{display:flex;gap:8px;align-items:center;padding:0 16px 8px;flex:none}
.ph-to input,.ph-in{flex:1;height:38px;border-radius:10px;border:0;background:var(--w-field);color:inherit;font:inherit;padding:0 12px;outline:none;min-width:0}
.ph-dial{display:flex;flex-direction:column;align-items:center;gap:14px;padding:8px 22px 22px}
.ph-num{font-size:30px;font-weight:400;min-height:42px;text-align:center;letter-spacing:.04em;width:100%;border:0;background:none;color:inherit;font-family:inherit;outline:none}
.ph-keys{display:grid;grid-template-columns:repeat(3,72px);gap:12px}
.ph-key{width:72px;height:72px;border-radius:50%;border:0;background:var(--w-card);color:inherit;font:inherit;font-size:24px;cursor:pointer;display:flex;flex-direction:column;align-items:center;justify-content:center;line-height:1}
.ph-key small{font-size:10px;opacity:.6;letter-spacing:.1em;margin-top:3px;min-height:10px}
.ph-key:hover{background:var(--w-field)}
.ph-call{width:64px;height:64px;border-radius:50%;border:0;display:grid;place-items:center;cursor:pointer;color:#fff}
.ph-call svg{width:28px;height:28px}.ph-call.go{background:#2E9D5B}.ph-call.end{background:#D9534F}
.ph-note{font-size:12.5px;opacity:.68;text-align:center;max-width:360px;line-height:1.45}
.ph-live{display:flex;flex-direction:column;align-items:center;gap:10px;padding:26px 22px}
.ph-live b{font-size:24px;font-weight:400}.ph-live span{opacity:.7}
.ph-card{border-radius:14px;background:var(--w-card);overflow:hidden;margin-bottom:16px}
.ph-row{display:flex;align-items:center;gap:12px;padding:12px 16px}.ph-row+.ph-row{border-top:1px solid var(--w-line)}
.ph-row .tx{flex:1;min-width:0}.ph-row small{display:block;opacity:.66;font-size:12.5px;margin-top:2px}
.ph-row .v{opacity:.8;text-align:right}
.ph-sig{display:inline-flex;align-items:flex-end;gap:2px;height:14px;vertical-align:-2px;margin-right:6px}
.ph-sig i{width:4px;border-radius:1px;background:currentColor;opacity:.25}.ph-sig i.on{opacity:1}
.ph-err{color:#D9534F;font-size:12.5px;margin-top:6px}
@container (max-width:460px){.ph-scroll{padding:6px 14px 16px}.ph-keys{grid-template-columns:repeat(3,62px);gap:10px}.ph-key{width:62px;height:62px}}`;

  window.HamaApps = window.HamaApps || {};
  window.HamaApps.phone = function (host, UI) {
    if (!document.getElementById('ph-css')) { const s = document.createElement('style'); s.id = 'ph-css'; s.textContent = CSS; document.head.appendChild(s); }
    const H = UI.H, t = UI.t, esc = UI.esc, LOC = UI.lang === 'en' ? 'en-GB' : 'tr-TR';
    const ic = {
      call: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25c1.1.37 2.3.57 3.6.57a1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.57a1 1 0 0 1-.25 1z"/></svg>',
      end: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 9c-1.6 0-3.15.25-4.6.72v3.1a1 1 0 0 1-.56.9 11.5 11.5 0 0 0-2.66 1.85 1 1 0 0 1-1.41 0L.29 13.08a1 1 0 0 1 0-1.41A16.9 16.9 0 0 1 12 7c4.57 0 8.71 1.8 11.71 4.67a1 1 0 0 1 0 1.41l-2.48 2.48a1 1 0 0 1-1.41 0 11.3 11.3 0 0 0-2.67-1.85 1 1 0 0 1-.56-.9v-3.1A15 15 0 0 0 12 9z"/></svg>',
      back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>',
      trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/></svg>',
      user: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm0 2c-3.3 0-8 1.7-8 5v1h16v-1c0-3.3-4.7-5-8-5z"/></svg>',
    };
    const ERR = {
      number: 'Telefon numarası geçersiz.', text: 'Mesaj boş ya da çok uzun.', failed: 'İşlem modem tarafından reddedildi.',
      locked: 'Önce SIM kartın kilidini aç.', novoice: 'Bu modem sesli aramayı desteklemiyor.', nomodem: 'Modem bulunamadı.',
      connect: 'Mobil veriye bağlanılamadı. APN ayarını kontrol et.', apn: 'APN geçersiz.', pin: 'PIN yanlış.', bad: 'Geçersiz istek.',
    };
    const fail = (r) => { if (r && r.error) UI.errBox(t('Telefon'), t(ERR[r.error] || ERR.failed)); return !(r && r.error); };

    let S = null, sms = [], calls = [], tab = 'msg', thread = null, newTo = false, dialNum = '', pinErr = '';
    const draft = {};
    const root = document.createElement('div'); root.className = 'ph';
    host.innerHTML = ''; host.appendChild(root);
    if (!H || !H.modem) { root.innerHTML = `<div class="ph-scroll"><div class="ph-empty">${esc(t('Telefon yalnızca Hama OS üzerinde çalışır.'))}</div></div>`; return; }

    const norm = (n) => String(n || '').replace(/[\s().-]/g, '');
    const fmtTime = (ms) => {
      if (!ms) return '';
      const d = new Date(ms), now = new Date();
      return d.toDateString() === now.toDateString() ? d.toLocaleTimeString(LOC, { hour: '2-digit', minute: '2-digit' }) : d.toLocaleDateString(LOC, { day: 'numeric', month: 'short' });
    };
    const bars = (q) => { const n = q >= 75 ? 4 : q >= 50 ? 3 : q >= 25 ? 2 : q > 0 ? 1 : 0; return `<span class="ph-sig">${[1, 2, 3, 4].map((i) => `<i class="${i <= n ? 'on' : ''}" style="height:${i * 25}%"></i>`).join('')}</span>`; };
    const threads = () => {
      const m = new Map();
      for (const x of sms) { const k = norm(x.number); if (!m.has(k)) m.set(k, []); m.get(k).push(x); }
      return [...m.entries()].map(([num, list]) => { list.sort((a, b) => a.time - b.time); return { num, list, last: list[list.length - 1] }; })
        .sort((a, b) => b.last.time - a.last.time);
    };
    const live = () => calls.find((c) => /^(active|dialing|ringing-out|ringing-in|held)$/.test(c.state));

    function render() {
      if (!S || !S.present) {
        root.innerHTML = `<div class="ph-scroll"><div class="ph-head"><h2>${esc(t('Telefon'))}</h2></div><div class="ph-empty">${esc(t('Bu bilgisayarda mobil modem bulunamadı. SIM kart yuvası olan bilgisayarlarda modem takılıysa burada görünür.'))}</div></div>`;
        return;
      }
      const tabs = [['msg', t('Mesajlar')], ...(S.voice ? [['call', t('Ara')]] : []), ['net', t('Mobil ağ')]];
      if (!tabs.some((x) => x[0] === tab)) tab = 'msg';
      const lockTab = S.lock ? 'net' : tab;
      root.innerHTML = `<div class="ph-tabs">${tabs.map(([k, l]) => `<button class="ph-tab${k === lockTab ? ' on' : ''}" data-tab="${k}">${esc(l)}</button>`).join('')}</div><div class="ph-page"></div>`;
      const page = root.querySelector('.ph-page');
      if (lockTab === 'net') return renderNet(page);
      if (tab === 'call') return renderCall(page);
      renderMsg(page);
    }

    function renderMsg(page) {
      if (thread || newTo) {
        const list = thread ? (threads().find((x) => x.num === thread) || { list: [] }).list : [];
        let day = '';
        const msgs = list.map((m) => {
          const d = m.time ? new Date(m.time).toLocaleDateString(LOC, { day: 'numeric', month: 'long' }) : '';
          const dh = d && d !== day ? `<div class="ph-day">${esc(d)}</div>` : ''; if (d) day = d;
          const st = m.out ? (m.state === 'sending' ? t('Gönderiliyor…') : m.state === 'sent' ? '' : m.state === 'unknown' ? t('Gönderilemedi') : '') : '';
          return `${dh}<div class="ph-m${m.out ? ' out' : ''}${m.out && /unknown|failed/.test(m.state) ? ' fail' : ''}">${esc(m.text)}<small>${esc([m.time ? new Date(m.time).toLocaleTimeString(LOC, { hour: '2-digit', minute: '2-digit' }) : '', st].filter(Boolean).join(' · '))}</small></div>`;
        }).join('');
        page.innerHTML = `<div class="ph-conv">
          <div class="ph-ch"><button class="ph-ib" data-a="back" aria-label="${esc(t('Geri'))}">${ic.back}</button><b class="notr">${esc(thread || t('Yeni mesaj'))}</b>
            ${thread && S.voice ? `<button class="ph-ib" data-a="callnum" title="${esc(t('Ara'))}">${ic.call}</button>` : ''}
            ${thread ? `<button class="ph-ib" data-a="delthread" title="${esc(t('Konuşmayı sil'))}">${ic.trash}</button>` : ''}</div>
          ${newTo ? `<div class="ph-to"><input class="notr" data-to placeholder="${esc(t('Telefon numarası'))}" inputmode="tel" value="${esc(draft._to || '')}"></div>` : ''}
          <div class="ph-msgs">${msgs || (newTo ? '' : `<div class="ph-empty">${esc(t('Mesaj yok'))}</div>`)}</div>
          <div class="ph-comp"><textarea data-text rows="1" placeholder="${esc(t('Mesaj yaz'))}">${esc(draft[thread || '_new'] || '')}</textarea><button class="ph-btn" data-a="send">${esc(t('Gönder'))}</button></div></div>`;
        const box = page.querySelector('.ph-msgs'); box.scrollTop = box.scrollHeight;
        const f = page.querySelector(newTo ? '[data-to]' : '[data-text]'); if (f) setTimeout(() => f.focus(), 30);
        return;
      }
      const th = threads();
      page.innerHTML = `<div class="ph-scroll"><div class="ph-head"><h2>${esc(t('Mesajlar'))}</h2><button class="ph-btn" data-a="new">${esc(t('Yeni mesaj'))}</button></div>
        <div class="ph-list">${th.length ? th.map((x) => `<button class="ph-th" data-th="${esc(x.num)}"><span class="ph-av">${ic.user}</span><span class="tx"><b class="notr">${esc(x.num)}</b><small>${esc((x.last.out ? t('Sen') + ': ' : '') + x.last.text)}</small></span><time>${esc(fmtTime(x.last.time))}</time></button>`).join('')
        : `<div class="ph-empty">${esc(t('Henüz mesaj yok.'))}</div>`}</div></div>`;
    }

    function renderCall(page) {
      const c = live();
      if (c) {
        const stx = { active: t('Görüşmede'), dialing: t('Aranıyor…'), 'ringing-out': t('Çalıyor…'), 'ringing-in': t('Gelen arama'), held: t('Beklemede') }[c.state] || c.state;
        page.innerHTML = `<div class="ph-scroll"><div class="ph-live"><span class="ph-av" style="width:72px;height:72px">${ic.user}</span><b class="notr">${esc(c.number || t('Bilinmeyen numara'))}</b><span>${esc(stx)}</span>
          ${c.state === 'active' ? `<div class="ph-keys" style="margin-top:8px">${'123456789*0#'.split('').map((k) => `<button class="ph-key" data-dtmf="${k}">${k}</button>`).join('')}</div>` : ''}
          <div style="display:flex;gap:28px;margin-top:12px">
            ${c.state === 'ringing-in' ? `<button class="ph-call go" data-a="accept" data-id="${esc(c.id)}" aria-label="${esc(t('Cevapla'))}">${ic.call}</button>` : ''}
            <button class="ph-call end" data-a="hangup" data-id="${esc(c.id)}" aria-label="${esc(t('Kapat'))}">${ic.end}</button></div>
          <p class="ph-note">${esc(t('Ses bu bilgisayarın hoparlöründen ve mikrofonundan ancak modem buna bağlıysa gelir; birçok dizüstü modeminde bu bağlantı yoktur.'))}</p></div></div>`;
        return;
      }
      const L = { 2: 'ABC', 3: 'DEF', 4: 'GHI', 5: 'JKL', 6: 'MNO', 7: 'PQRS', 8: 'TUV', 9: 'WXYZ', 0: '+' };
      page.innerHTML = `<div class="ph-scroll"><div class="ph-dial">
        <input class="ph-num notr" data-num inputmode="tel" value="${esc(dialNum)}" placeholder="${esc(t('Numara'))}" aria-label="${esc(t('Numara'))}">
        <div class="ph-keys">${'123456789*0#'.split('').map((k) => `<button class="ph-key" data-k="${k}">${k}<small>${L[k] || ''}</small></button>`).join('')}</div>
        <button class="ph-call go" data-a="dial" aria-label="${esc(t('Ara'))}">${ic.call}</button>
        <p class="ph-note">${esc(t('Arama SIM kartın hattından yapılır. Ses ancak modem bilgisayarın ses donanımına bağlıysa gelir; birçok dizüstü modeminde bu bağlantı yoktur.'))}</p></div></div>`;
    }

    function renderNet(page) {
      const techs = { lte: '4G', '5gnr': '5G', umts: '3G', hspa: '3G', 'hspa-plus': '3G+', hsdpa: '3G', hsupa: '3G', gsm: '2G', edge: '2G', gprs: '2G' };
      const tech = S.tech.map((x) => techs[x] || x.toUpperCase()).filter((v, i, a) => a.indexOf(v) === i).join('/');
      const failed = S.failed === 'sim-missing' ? t('SIM kart takılı değil') : S.failed ? t('Modem hata verdi') : '';
      const d = S.data;
      page.innerHTML = `<div class="ph-scroll">
        ${S.lock ? `<div class="ph-card"><div class="ph-row"><span class="tx">${esc(S.lock === 'sim-puk' ? t('SIM kart PUK ile kilitli') : t('SIM kart kilitli'))}<small>${esc(S.lock === 'sim-pin' ? `${t('PIN kodunu gir')}${S.retries['sim-pin'] != null ? ` (${t('kalan deneme')}: ${S.retries['sim-pin']})` : ''}` : t('Bu kilidi operatörünün verdiği kodla açman gerekir. Hama OS şimdilik yalnızca PIN girişini destekliyor.'))}</small>
          ${S.lock === 'sim-pin' ? `<div style="display:flex;gap:8px;margin-top:10px"><input class="ph-in notr" data-pin type="password" inputmode="numeric" maxlength="8" placeholder="PIN" style="max-width:160px"><button class="ph-btn" data-a="unlock">${esc(t('Kilidi aç'))}</button></div>${pinErr ? `<div class="ph-err">${esc(pinErr)}</div>` : ''}` : ''}</span></div></div>` : ''}
        <div class="ph-card">
          <div class="ph-row"><span class="tx">${esc(t('Operatör'))}${failed ? `<small>${esc(failed)}</small>` : ''}</span><span class="v notr">${S.operator ? bars(S.signal) + esc(S.operator) : esc(t('Bağlı değil'))}${tech ? ' · ' + esc(tech) : ''}</span></div>
          ${S.numbers.length ? `<div class="ph-row"><span class="tx">${esc(t('Numaram'))}</span><span class="v notr">${esc(S.numbers.join(', '))}</span></div>` : ''}
          <div class="ph-row"><span class="tx">${esc(t('Modem'))}</span><span class="v notr">${esc(S.model || '-')}</span></div>
        </div>
        <div class="ph-card">
          <div class="ph-row"><span class="tx">${esc(t('Mobil veri'))}<small>${esc(d.connected ? t('Bağlı') : d.connecting ? t('Bağlanıyor…') : !d.radio ? t('Uçak modu açık') : t('Kapalı'))}</small></span>
            <button class="sw" data-a="data" aria-pressed="${d.connected || d.connecting}" aria-label="${esc(t('Aç/kapat'))}" ${S.lock || !d.radio ? 'disabled' : ''}></button></div>
          <div class="ph-row"><span class="tx">APN<small>${esc(t('Boş bırakırsan operatöre göre kendiliğinden bulunur.'))}</small>
            <div style="display:flex;gap:8px;margin-top:10px"><input class="ph-in notr" data-apn placeholder="internet" maxlength="62" style="max-width:220px" value="${esc(draft._apn || '')}"><button class="ph-btn gh" data-a="apn">${esc(t('Kaydet'))}</button></div></span></div>
        </div></div>`;
    }

    async function load() {
      try { S = await H.modem('status'); } catch { S = null; }
      if (S && S.present && !S.lock) {
        const r = await H.modem('sms').catch(() => null); if (r && r.list) sms = r.list;
        if (S.voice) { const c = await H.modem('calls').catch(() => null); if (c && c.list) calls = c.list; }
      }
      render();
    }

    async function send() {
      const ta = root.querySelector('[data-text]'); const text = ta ? ta.value.trim() : '';
      const to = thread || norm((root.querySelector('[data-to]') || {}).value);
      if (!to) { UI.hint(t('Telefon numarası yaz')); return; }
      if (!text) return;
      const b = root.querySelector('[data-a="send"]'); if (b) b.disabled = true;
      const r = await H.modem('smsSend', { number: to, text });
      if (b) b.disabled = false;
      if (!fail(r)) return;
      draft[thread || '_new'] = ''; draft._to = '';
      newTo = false; thread = norm(to);
      await load();
    }

    root.addEventListener('input', (e) => {
      if (e.target.matches('[data-text]')) { draft[thread || '_new'] = e.target.value; e.target.style.height = 'auto'; e.target.style.height = Math.min(140, e.target.scrollHeight) + 'px'; }
      if (e.target.matches('[data-to]')) draft._to = e.target.value;
      if (e.target.matches('[data-num]')) dialNum = e.target.value.replace(/[^0-9+*#]/g, '');
      if (e.target.matches('[data-apn]')) draft._apn = e.target.value;
    });
    root.addEventListener('keydown', (e) => {
      if (e.target.matches('[data-text]') && e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); }
      if (e.target.matches('[data-pin]') && e.key === 'Enter') root.querySelector('[data-a="unlock"]').click();
      if (e.target.matches('[data-num]') && e.key === 'Enter') root.querySelector('[data-a="dial"]').click();
    });
    root.addEventListener('click', async (e) => {
      const tb = e.target.closest('[data-tab]'); if (tb) { tab = tb.dataset.tab; render(); return; }
      const th = e.target.closest('[data-th]'); if (th) { thread = th.dataset.th; render(); return; }
      const k = e.target.closest('[data-k]');
      if (k) { dialNum = (dialNum + k.dataset.k).slice(0, 20); const i = root.querySelector('[data-num]'); if (i) i.value = dialNum; return; }
      const dt = e.target.closest('[data-dtmf]');
      if (dt) { const c = live(); if (c) H.modem('dtmf', { id: c.id, key: dt.dataset.dtmf }); return; }
      const b = e.target.closest('[data-a]'); if (!b) return;
      const a = b.dataset.a;
      if (a === 'new') { newTo = true; thread = null; render(); }
      else if (a === 'back') { thread = null; newTo = false; render(); }
      else if (a === 'send') send();
      else if (a === 'callnum') { dialNum = thread; tab = 'call'; thread = null; render(); }
      else if (a === 'delthread') {
        if (!(await UI.confirm(t('Konuşma silinsin mi?'), t('Bu numarayla olan tüm mesajlar SIM karttan ve modemden silinir.'), t('Sil')))) return;
        const list = (threads().find((x) => x.num === thread) || { list: [] }).list;
        for (const m of list) await H.modem('smsDelete', { id: m.id });
        thread = null; load();
      } else if (a === 'dial') {
        const n = norm(dialNum); if (!n) return;
        if (fail(await H.modem('dial', { number: n }))) load();
      } else if (a === 'accept') { fail(await H.modem('accept', { id: b.dataset.id })); load(); }
      else if (a === 'hangup') { fail(await H.modem('hangup', { id: b.dataset.id })); load(); }
      else if (a === 'unlock') {
        const pin = (root.querySelector('[data-pin]') || {}).value || '';
        b.disabled = true;
        const r = await H.modem('unlock', { pin });
        pinErr = r && r.error ? (r.error === 'bad' ? t('PIN 4-8 rakam olmalı.') : t('PIN yanlış.')) : '';
        load();
      } else if (a === 'data') {
        const on = b.getAttribute('aria-pressed') !== 'true';
        b.setAttribute('aria-pressed', String(on)); b.disabled = true;
        const r = await H.modem('data', { on, apn: draft._apn || '' });
        fail(r); load();
      } else if (a === 'apn') {
        if (fail(await H.modem('apn', { apn: draft._apn || '' }))) UI.hint(t('Kaydedildi'));
      }
    });

    UI.api({
      modem(ev) {
        if (ev.type === 'status') { S = ev.status; render(); }
        else if (ev.type === 'smsList') { sms = ev.list; if (tab === 'msg') render(); }
        else if (ev.type === 'calls') { calls = ev.list; if (tab === 'call') render(); }
        else if (ev.type === 'ring') { calls = [...calls.filter((c) => c.id !== ev.call.id), ev.call]; tab = 'call'; render(); }
      },
      open(o) { if (o && o.thread) { tab = 'msg'; thread = norm(o.thread); newTo = false; render(); } if (o && o.tab) { tab = o.tab; render(); } },
    });
    load();
  };
})();
