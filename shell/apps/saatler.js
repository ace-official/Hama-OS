/* Saatler: alarm, dünya saati, zamanlayıcı ve kronometre.
   Alarmlar ve zamanlayıcı kabukta çalışır (UI.clock): pencere kapalıyken de çalar. Bu dosya yalnızca ekranı çizer. */
(function () {
  'use strict';
  const CSS = `
.ck{height:100%;display:flex;flex-direction:column;background:var(--w-bg);color:var(--w-fg);font-size:14px;position:relative;overflow:hidden;container-type:inline-size}
.ck-tabs{display:flex;justify-content:center;gap:4px;padding:12px 12px 8px;flex:none}
.ck-tab{display:flex;align-items:center;gap:8px;height:36px;padding:0 16px;border-radius:18px;border:0;background:none;color:inherit;font:inherit;font-size:13.5px;cursor:pointer;opacity:.78}
.ck-tab svg{width:18px;height:18px}.ck-tab:hover{background:var(--w-field);opacity:1}
.ck-tab.on{background:var(--fill);color:var(--fill-fg);opacity:1}
@container (max-width:520px){.ck-tab span{display:none}.ck-tab{padding:0 14px}}
.ck-page{flex:1;min-height:0;overflow:auto;padding:6px 22px 22px;scrollbar-width:thin}
.ck-head{display:flex;align-items:center;justify-content:space-between;gap:10px;margin:4px 0 12px}
.ck-head h2{margin:0;font-size:22px;font-weight:500}.ck-head small{display:block;font-size:12.5px;opacity:.68;margin-top:2px}
.ck-add{width:40px;height:40px;border-radius:50%;border:0;background:var(--fill);color:var(--fill-fg);display:grid;place-items:center;cursor:pointer;flex:none}
.ck-add svg{width:20px;height:20px}
.ck-list{display:flex;flex-direction:column;gap:10px}
.ck-al{display:flex;align-items:center;gap:14px;background:var(--w-card);border:1px solid var(--w-line);border-radius:18px;padding:14px 18px;cursor:pointer;text-align:left;font:inherit;color:inherit;width:100%}
.ck-al:hover{border-color:color-mix(in srgb,var(--fill) 45%,var(--w-line))}
.ck-al .t{font-size:34px;font-weight:300;letter-spacing:-.5px;font-variant-numeric:tabular-nums;line-height:1}
.ck-al .t small{font-size:14px;margin-left:4px;letter-spacing:0}
.ck-al .i{flex:1;min-width:0}.ck-al .i b{display:block;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ck-al .i span{font-size:12.5px;opacity:.7}
.ck-al.off .t,.ck-al.off .i{opacity:.45}
.ck-empty{display:flex;flex-direction:column;align-items:center;text-align:center;padding:24px 16px 8px;gap:6px}
.ck-empty svg{width:150px;height:150px}
.ck-empty p{margin:6px 0 0;font-size:17px;font-weight:500;max-width:340px;line-height:1.35}
.ck-empty small{opacity:.65;margin-bottom:10px}
.ck-sheet{position:absolute;inset:0;background:rgba(10,6,20,.32);display:flex;align-items:center;justify-content:center;z-index:5;padding:16px}
.ck-dlg{width:min(420px,100%);max-height:100%;overflow:auto;background:var(--w-card);border-radius:22px;box-shadow:0 18px 48px rgba(10,6,20,.3);padding:20px 22px}
.ck-dlg h3{margin:0 0 14px;font-size:18px;font-weight:500}
.ck-time{display:flex;align-items:center;justify-content:center;gap:8px;margin:4px 0 16px}
.ck-num{display:flex;flex-direction:column;align-items:center}
.ck-num button{width:64px;height:28px;border:0;border-radius:10px;background:none;color:inherit;cursor:pointer;display:grid;place-items:center;opacity:.7}
.ck-num button:hover{background:var(--w-field);opacity:1}.ck-num button svg{width:18px;height:18px}
.ck-num input{width:84px;height:68px;border:0;border-radius:16px;background:var(--w-field);color:inherit;font:inherit;font-size:44px;font-weight:300;text-align:center;font-variant-numeric:tabular-nums;outline:none}
.ck-num input:focus{box-shadow:inset 0 0 0 2px var(--fill)}
.ck-colon{font-size:40px;font-weight:300;margin-top:-4px}
.ck-days{display:flex;gap:6px;justify-content:center;margin-bottom:14px;flex-wrap:wrap}
.ck-days button{width:40px;height:40px;border-radius:50%;border:0;background:var(--w-field);color:inherit;font:inherit;font-size:12.5px;cursor:pointer}
.ck-days button.on{background:var(--fill);color:var(--fill-fg)}
.ck-row{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:10px 0}
.ck-row>span{opacity:.8}
.ck-row .tin{width:200px}
.ck-in{width:100%;height:40px;border-radius:12px;border:0;background:var(--w-field);color:inherit;font:inherit;padding:0 12px;box-sizing:border-box;outline:none}
.ck-in:focus{box-shadow:inset 0 0 0 2px var(--fill)}
.ck-btns{display:flex;gap:8px;justify-content:flex-end;margin-top:18px}.ck-btns .del{margin-right:auto}
.ck-play{width:34px;height:34px;border-radius:50%;border:0;background:var(--w-field);color:inherit;display:grid;place-items:center;cursor:pointer;flex:none}
.ck-play svg{width:16px;height:16px}
.ck-world{display:grid;grid-template-columns:200px minmax(0,1fr);gap:22px;align-items:start}
@container (max-width:600px){.ck-world{grid-template-columns:1fr}.ck-face{margin:0 auto}}
.ck-face{width:200px;text-align:center}
.ck-face svg{width:200px;height:200px;display:block}
.ck-face b{display:block;font-size:30px;font-weight:300;margin-top:8px;font-variant-numeric:tabular-nums}
.ck-face span{font-size:13px;opacity:.7}
.ck-city{display:flex;align-items:center;gap:12px;background:var(--w-card);border:1px solid var(--w-line);border-radius:16px;padding:12px 10px 12px 16px}
.ck-city .i{flex:1;min-width:0}.ck-city .i b{display:block;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ck-city .i span{font-size:12.5px;opacity:.68}
.ck-city .t{font-size:26px;font-weight:300;font-variant-numeric:tabular-nums}
.ck-city .t small{font-size:13px;margin-left:3px}
.ck-x{width:30px;height:30px;border-radius:50%;border:0;background:none;color:inherit;display:grid;place-items:center;cursor:pointer;opacity:0}
.ck-city:hover .ck-x,.ck-x:focus-visible{opacity:.65}.ck-x:hover{opacity:1;background:var(--w-field)}.ck-x svg{width:14px;height:14px}
.ck-find{position:relative;margin-bottom:10px}
.ck-res{position:absolute;left:0;right:0;top:44px;background:var(--w-card);border:1px solid var(--w-line);border-radius:14px;box-shadow:0 12px 30px rgba(10,6,20,.18);max-height:260px;overflow:auto;z-index:3;padding:4px}
.ck-res button{display:flex;justify-content:space-between;gap:10px;width:100%;border:0;background:none;color:inherit;font:inherit;text-align:left;padding:9px 12px;border-radius:10px;cursor:pointer}
.ck-res button:hover,.ck-res button.on{background:var(--w-field)}.ck-res small{opacity:.6;white-space:nowrap}
.ck-res p{margin:10px 12px;opacity:.65}
.ck-center{display:flex;flex-direction:column;align-items:center;gap:18px;padding-top:8px}
.ck-ring{position:relative;width:250px;height:250px}
.ck-ring svg{width:100%;height:100%;transform:rotate(-90deg)}
.ck-ring .v{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center}
.ck-ring .v b{font-size:46px;font-weight:300;font-variant-numeric:tabular-nums;letter-spacing:-1px}
.ck-ring .v span{font-size:13px;opacity:.68;max-width:180px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ck-pre{display:flex;flex-wrap:wrap;gap:8px;justify-content:center;max-width:420px}
.ck-pre button{height:36px;padding:0 16px;border-radius:18px;border:1px solid var(--w-line);background:var(--w-card);color:inherit;font:inherit;cursor:pointer}
.ck-pre button:hover{border-color:var(--fill)}
.ck-ctl{display:flex;gap:10px;justify-content:center}
.ck-big{min-width:120px;height:44px;border-radius:22px;border:0;font:inherit;font-size:15px;cursor:pointer;background:var(--w-field);color:inherit;padding:0 22px}
.ck-big.go{background:var(--fill);color:var(--fill-fg)}
.ck-big:disabled{opacity:.4;cursor:default}
.ck-sw{font-size:64px;font-weight:200;font-variant-numeric:tabular-nums;letter-spacing:-2px;margin-top:20px}
.ck-sw small{font-size:30px;opacity:.6;letter-spacing:-1px}
.ck-laps{width:min(420px,100%);display:flex;flex-direction:column}
.ck-lap{display:grid;grid-template-columns:70px 1fr auto;gap:10px;padding:10px 6px;border-bottom:1px solid var(--w-line);font-variant-numeric:tabular-nums}
.ck-lap span{opacity:.65}.ck-lap em{font-style:normal;opacity:.6}
.ck-lap.best b{color:#2FA36B}.ck-lap.worst b{color:#E5484D}
`;
  const SVG = (p, a = '') => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"${a}>${p}</svg>`;
  const IC = {
    alarm: SVG('<circle cx="12" cy="13" r="7.5"/><path d="M12 9.5V13l2.5 2M4.5 4.5 2.8 6.2M19.5 4.5l1.7 1.7"/>'),
    globe: SVG('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.6 2.7 3.8 5.7 3.8 9s-1.2 6.3-3.8 9c-2.6-2.7-3.8-5.7-3.8-9S9.4 5.7 12 3z"/>'),
    timer: SVG('<circle cx="12" cy="13.5" r="7.5"/><path d="M12 13.5V9.5M9.5 2.5h5M18.5 6.5l1.5-1.5"/>'),
    sw: SVG('<circle cx="12" cy="13.5" r="7.5"/><path d="M12 13.5l3-3M12 2.5v3M10 2.5h4"/>'),
    plus: SVG('<path d="M12 5v14M5 12h14"/>'), up: SVG('<path d="m6 15 6-6 6 6"/>'), down: SVG('<path d="m6 9 6 6 6-6"/>'),
    x: SVG('<path d="M6 6l12 12M18 6 6 18"/>'), play: SVG('<path d="M8 5.5v13l10-6.5z" fill="currentColor"/>'), stop: SVG('<rect x="7" y="7" width="10" height="10" rx="1.5" fill="currentColor"/>'),
  };
  // Boş alarm listesi: uyuyan çalar saat
  const SLEEPY = `<svg viewBox="0 0 160 160" aria-hidden="true"><ellipse cx="80" cy="142" rx="44" ry="6" fill="currentColor" opacity=".08"/>
<path d="M50 132 l-8 10 M110 132 l8 10" stroke="currentColor" stroke-width="6" stroke-linecap="round" opacity=".55"/>
<circle cx="40" cy="44" r="14" fill="var(--fill)" opacity=".85"/><circle cx="120" cy="44" r="14" fill="var(--fill)" opacity=".85"/>
<circle cx="80" cy="88" r="48" fill="var(--fill)"/><circle cx="80" cy="88" r="40" fill="var(--w-card)"/>
<path d="M62 84 q6 6 12 0 M86 84 q6 6 12 0" stroke="var(--w-fg)" stroke-width="3" fill="none" stroke-linecap="round"/>
<path d="M72 104 q8 5 16 0" stroke="var(--w-fg)" stroke-width="3" fill="none" stroke-linecap="round"/>
<circle cx="62" cy="98" r="4" fill="#F4A6BF" opacity=".7"/><circle cx="98" cy="98" r="4" fill="#F4A6BF" opacity=".7"/>
<text x="118" y="30" font-size="16" font-weight="700" fill="currentColor" opacity=".55" font-family="Ubuntu,sans-serif">z</text>
<text x="130" y="18" font-size="12" font-weight="700" fill="currentColor" opacity=".4" font-family="Ubuntu,sans-serif">z</text>
<text x="140" y="9" font-size="9" font-weight="700" fill="currentColor" opacity=".3" font-family="Ubuntu,sans-serif">z</text></svg>`;

  // Bilinen şehirlerin Türkçe adları (saat dilimi → ad)
  const TRN = {
    'Europe/Istanbul': 'İstanbul', 'Europe/London': 'Londra', 'Europe/Paris': 'Paris', 'Europe/Berlin': 'Berlin', 'Europe/Rome': 'Roma', 'Europe/Madrid': 'Madrid',
    'Europe/Amsterdam': 'Amsterdam', 'Europe/Brussels': 'Brüksel', 'Europe/Vienna': 'Viyana', 'Europe/Zurich': 'Zürih', 'Europe/Athens': 'Atina', 'Europe/Moscow': 'Moskova',
    'Europe/Kyiv': 'Kiev', 'Europe/Kiev': 'Kiev', 'Europe/Warsaw': 'Varşova', 'Europe/Prague': 'Prag', 'Europe/Budapest': 'Budapeşte', 'Europe/Bucharest': 'Bükreş',
    'Europe/Sofia': 'Sofya', 'Europe/Belgrade': 'Belgrad', 'Europe/Stockholm': 'Stockholm', 'Europe/Oslo': 'Oslo', 'Europe/Copenhagen': 'Kopenhag', 'Europe/Helsinki': 'Helsinki',
    'Europe/Lisbon': 'Lizbon', 'Europe/Dublin': 'Dublin', 'Asia/Baku': 'Bakü', 'Asia/Tbilisi': 'Tiflis', 'Asia/Yerevan': 'Erivan', 'Asia/Tehran': 'Tahran',
    'Asia/Dubai': 'Dubai', 'Asia/Riyadh': 'Riyad', 'Asia/Qatar': 'Doha', 'Asia/Baghdad': 'Bağdat', 'Asia/Jerusalem': 'Kudüs', 'Asia/Beirut': 'Beyrut', 'Asia/Damascus': 'Şam',
    'Asia/Tashkent': 'Taşkent', 'Asia/Almaty': 'Almatı', 'Asia/Bishkek': 'Bişkek', 'Asia/Ashgabat': 'Aşkabat', 'Asia/Karachi': 'Karaçi', 'Asia/Kolkata': 'Yeni Delhi',
    'Asia/Shanghai': 'Pekin', 'Asia/Hong_Kong': 'Hong Kong', 'Asia/Tokyo': 'Tokyo', 'Asia/Seoul': 'Seul', 'Asia/Singapore': 'Singapur', 'Asia/Bangkok': 'Bangkok',
    'Asia/Jakarta': 'Cakarta', 'Asia/Manila': 'Manila', 'Australia/Sydney': 'Sidney', 'Australia/Melbourne': 'Melbourne', 'Pacific/Auckland': 'Auckland',
    'Africa/Cairo': 'Kahire', 'Africa/Johannesburg': 'Johannesburg', 'Africa/Lagos': 'Lagos', 'Africa/Nairobi': 'Nairobi', 'Africa/Casablanca': 'Kazablanka',
    'America/New_York': 'New York', 'America/Chicago': 'Chicago', 'America/Denver': 'Denver', 'America/Los_Angeles': 'Los Angeles', 'America/Toronto': 'Toronto',
    'America/Vancouver': 'Vancouver', 'America/Mexico_City': 'Meksiko', 'America/Sao_Paulo': 'São Paulo', 'America/Argentina/Buenos_Aires': 'Buenos Aires',
    'America/Bogota': 'Bogota', 'America/Lima': 'Lima', 'America/Santiago': 'Santiago', 'Pacific/Honolulu': 'Honolulu', 'America/Anchorage': 'Anchorage',
    'Asia/Nicosia': 'Lefkoşa', 'Europe/Nicosia': 'Lefkoşa', 'Asia/Famagusta': 'Gazimağusa',
  };

  window.HamaApps = window.HamaApps || {};
  window.HamaApps.saatler = function (host, UI) {
    if (!document.getElementById('ck-css')) { const s = document.createElement('style'); s.id = 'ck-css'; s.textContent = CSS; document.head.appendChild(s); }
    const t = UI.t, esc = UI.esc, CK = UI.clock, en = UI.lang === 'en', loc = en ? 'en-US' : 'tr-TR';
    const h12 = () => { try { return !!(UI.shell && UI.shell.get('h12')); } catch { return false; } };
    const pad = (n) => String(n).padStart(2, '0');
    const D = () => CK.data();
    let tab = (() => { try { return localStorage.getItem('hama:saatler:tab') || 'alarm'; } catch { return 'alarm'; } })();
    let sheet = null, raf = 0, iv = 0;
    host.innerHTML = `<div class="ck"><nav class="ck-tabs" role="tablist">${[['alarm', 'Alarm', IC.alarm], ['world', 'Dünya saati', IC.globe], ['timer', 'Zamanlayıcı', IC.timer], ['sw', 'Kronometre', IC.sw]]
      .map(([k, n, i]) => `<button class="ck-tab" role="tab" data-tab="${k}" title="${esc(t(n))}">${i}<span>${esc(t(n))}</span></button>`).join('')}</nav><div class="ck-page"></div></div>`;
    const root = host.firstElementChild, page = root.querySelector('.ck-page');

    // Saat yazımı: 24 saat ya da ÖÖ/ÖS
    const hm = (h, m) => {
      if (!h12()) return `${pad(h)}:${pad(m)}`;
      const ap = h < 12 ? (en ? 'AM' : 'ÖÖ') : (en ? 'PM' : 'ÖS'); return `${h % 12 || 12}:${pad(m)}<small>${ap}</small>`;
    };
    const DAYS = en ? ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] : ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'];
    const DAY1 = en ? ['S', 'M', 'T', 'W', 'T', 'F', 'S'] : ['Pz', 'Pt', 'Sa', 'Ça', 'Pe', 'Cu', 'Ct'];
    const ORDER = [1, 2, 3, 4, 5, 6, 0];
    function daysText(a) {
      const d = [...(a.days || [])].sort();
      if (!d.length) { const at = CK.nextAt(a, Date.now()); const tm = new Date(at); const today = new Date(); return t(tm.toDateString() === today.toDateString() ? 'Bugün' : 'Yarın'); }
      if (d.length === 7) return t('Her gün');
      if (d.join() === '1,2,3,4,5') return t('Hafta içi');
      if (d.join() === '0,6') return t('Hafta sonu');
      return ORDER.filter((x) => d.includes(x)).map((x) => DAYS[x]).join(', ');
    }
    const inText = (ms) => {
      const m = Math.max(1, Math.round(ms / 60000)), h = Math.floor(m / 60), mm = m % 60, dd = Math.floor(h / 24);
      if (en) return dd >= 1 ? (h % 24 ? `in ${dd} d ${h % 24} h` : `in ${dd} days`) : h ? `in ${h} h ${mm} min` : `in ${mm} min`;
      return dd >= 1 ? (h % 24 ? `${dd} gün ${h % 24} saat sonra` : `${dd} gün sonra`) : h ? `${h} saat ${mm} dakika sonra` : `${mm} dakika sonra`;
    };

    /* ---------- Alarm ---------- */
    function drawAlarm() {
      const L = D().alarms;
      const next = L.filter((a) => a.on).map((a) => CK.nextAt(a, Date.now())).sort((x, y) => x - y)[0];
      if (!L.length) {
        page.innerHTML = `<div class="ck-empty">${SLEEPY}<p>${esc(t('Hiçbir alarmınız yok, herkes sizi kıskanıyor olmalı.'))}</p><small>${esc(t('Erken kalkman gerekirse buradayım.'))}</small>
          <button class="sbtn" data-act="new">${esc(t('Alarm ekle'))}</button></div>`;
        return;
      }
      page.innerHTML = `<div class="ck-head"><div><h2>${esc(t('Alarmlar'))}</h2><small>${next ? esc(t('Sonraki alarm') + ' ' + inText(next - Date.now())) : esc(t('Hepsi kapalı'))}</small></div>
        <button class="ck-add" data-act="new" title="${esc(t('Alarm ekle'))}" aria-label="${esc(t('Alarm ekle'))}">${IC.plus}</button></div>
        <div class="ck-list">${L.map((a) => `<div class="ck-al${a.on ? '' : ' off'}" data-al="${a.id}" role="button" tabindex="0"><div class="t">${hm(a.h, a.m)}</div>
          <div class="i"><b>${esc(a.label || t('Alarm'))}</b><span>${esc(daysText(a))}</span></div>
          <button class="sw" data-tog="${a.id}" aria-pressed="${!!a.on}" aria-label="${esc(t('Aç/kapat'))}"></button></div>`).join('')}</div>`;
    }
    function editAlarm(a) {
      const isNew = !a;
      const now = new Date(Date.now() + 60 * 60000);
      const e = a ? { ...a, days: [...(a.days || [])] } : { h: now.getHours(), m: 0, days: [], label: '', sound: D().lastSound || 'marimba', snooze: 5 };
      const S = CK.sounds;
      sheet = document.createElement('div'); sheet.className = 'ck-sheet';
      sheet.innerHTML = `<div class="ck-dlg" role="dialog" aria-label="${esc(t(isNew ? 'Yeni alarm' : 'Alarmı düzenle'))}"><h3>${esc(t(isNew ? 'Yeni alarm' : 'Alarmı düzenle'))}</h3>
        <div class="ck-time"><div class="ck-num"><button data-n="h+">${IC.up}</button><input data-in="h" inputmode="numeric" maxlength="2" aria-label="${esc(t('Saat'))}"><button data-n="h-">${IC.down}</button></div>
          <span class="ck-colon">:</span><div class="ck-num"><button data-n="m+">${IC.up}</button><input data-in="m" inputmode="numeric" maxlength="2" aria-label="${esc(t('Dakika'))}"><button data-n="m-">${IC.down}</button></div></div>
        <div class="ck-days">${ORDER.map((x) => `<button data-day="${x}" title="${DAYS[x]}" aria-pressed="false">${DAY1[x]}</button>`).join('')}</div>
        <input class="ck-in" data-in="label" maxlength="40" placeholder="${esc(t('Ad (isteğe bağlı)'))}">
        <div class="ck-row"><span>${esc(t('Ses'))}</span><span style="display:flex;gap:8px;align-items:center"><button class="ck-play" data-act="prev" title="${esc(t('Dinle'))}">${IC.play}</button>
          <select class="tin" data-in="sound">${S.map(([k, n]) => `<option value="${k}">${esc(t(n))}</option>`).join('')}</select></span></div>
        <div class="ck-row"><span>${esc(t('Erteleme'))}</span><select class="tin" data-in="snooze">${[5, 10, 15, 20].map((x) => `<option value="${x}">${x} ${esc(t('dakika'))}</option>`).join('')}</select></div>
        <div class="ck-btns">${isNew ? '' : `<button class="sbtn ghost del" data-act="del">${esc(t('Sil'))}</button>`}<button class="sbtn ghost" data-act="cancel">${esc(t('Vazgeç'))}</button><button class="sbtn" data-act="save">${esc(t('Kaydet'))}</button></div></div>`;
      root.appendChild(sheet);
      const q = (s) => sheet.querySelector(s), ih = q('[data-in=h]'), im = q('[data-in=m]');
      const show = () => {
        ih.value = pad(e.h); im.value = pad(e.m);
        sheet.querySelectorAll('[data-day]').forEach((b) => { const on = e.days.includes(+b.dataset.day); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
      };
      q('[data-in=label]').value = e.label || ''; q('[data-in=sound]').value = e.sound; q('[data-in=snooze]').value = String(e.snooze || 5);
      show(); setTimeout(() => ih.focus(), 30);
      const num = (inp, max) => { const v = parseInt(inp.value, 10); return isFinite(v) ? Math.max(0, Math.min(max, v)) : 0; };
      ih.addEventListener('change', () => { e.h = num(ih, 23); show(); }); im.addEventListener('change', () => { e.m = num(im, 59); show(); });
      [ih, im].forEach((inp) => inp.addEventListener('keydown', (k) => {
        if (k.key === 'ArrowUp' || k.key === 'ArrowDown') { k.preventDefault(); const d = k.key === 'ArrowUp' ? 1 : -1; if (inp === ih) e.h = (e.h + d + 24) % 24; else e.m = (e.m + d + 60) % 60; show(); inp.select(); }
        if (k.key === 'Enter') { inp.dispatchEvent(new Event('change')); save(); }
      }));
      [ih, im].forEach((inp) => inp.addEventListener('focus', () => inp.select()));
      const close = () => { CK.stopPreview(); if (sheet) { sheet.remove(); sheet = null; } };
      const save = () => {
        e.h = num(ih, 23); e.m = num(im, 59); e.label = q('[data-in=label]').value.trim(); e.sound = q('[data-in=sound]').value; e.snooze = +q('[data-in=snooze]').value || 5;
        D().lastSound = e.sound; CK.putAlarm(e); close(); render();
        UI.hint && UI.hint(`${t('Alarm kuruldu')} · ${inText(CK.nextAt(D().alarms.find((x) => x.id === e.id) || e, Date.now()) - Date.now())}`);
      };
      sheet.addEventListener('click', (ev) => {
        if (ev.target === sheet) { close(); return; }
        const n = ev.target.closest('[data-n]');
        if (n) { const k = n.dataset.n; if (k === 'h+') e.h = (e.h + 1) % 24; if (k === 'h-') e.h = (e.h + 23) % 24; if (k === 'm+') e.m = (e.m + 1) % 60; if (k === 'm-') e.m = (e.m + 59) % 60; show(); return; }
        const d = ev.target.closest('[data-day]');
        if (d) { const x = +d.dataset.day; e.days = e.days.includes(x) ? e.days.filter((y) => y !== x) : [...e.days, x]; show(); return; }
        const b = ev.target.closest('[data-act]'); if (!b) return;
        if (b.dataset.act === 'cancel') close();
        else if (b.dataset.act === 'save') save();
        else if (b.dataset.act === 'del') { CK.delAlarm(e.id); close(); render(); }
        else if (b.dataset.act === 'prev') CK.preview(q('[data-in=sound]').value);
      });
      sheet.addEventListener('keydown', (k) => { if (k.key === 'Escape') { k.stopPropagation(); close(); } });
    }

    /* ---------- Dünya saati ---------- */
    let zones = null;
    const zoneName = (z) => (en ? null : TRN[z]) || z.split('/').pop().replace(/_/g, ' ');
    const zoneRegion = (z) => { const p = z.split('/'); return p.length > 1 ? p[0].replace('America', en ? 'Americas' : 'Amerika').replace('Europe', en ? 'Europe' : 'Avrupa').replace('Asia', en ? 'Asia' : 'Asya').replace('Africa', en ? 'Africa' : 'Afrika').replace('Australia', en ? 'Australia' : 'Avustralya').replace('Pacific', en ? 'Pacific' : 'Pasifik').replace('Atlantic', en ? 'Atlantic' : 'Atlas O.').replace('Indian', en ? 'Indian Ocean' : 'Hint O.') : ''; };
    const localZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    const partsIn = (z, d) => {
      const f = new Intl.DateTimeFormat('en-US', { timeZone: z, hour: 'numeric', minute: 'numeric', second: 'numeric', year: 'numeric', month: 'numeric', day: 'numeric', hourCycle: 'h23' });
      const o = {}; f.formatToParts(d).forEach((p) => { o[p.type] = p.value; }); return { h: +o.hour % 24, m: +o.minute, s: +o.second, day: Date.UTC(+o.year, +o.month - 1, +o.day) };
    };
    const offsetMin = (z, d) => { const p = partsIn(z, d), l = partsIn(localZone, d); return Math.round((p.day + (p.h * 60 + p.m) * 60000 - (l.day + (l.h * 60 + l.m) * 60000)) / 60000); };
    function relText(z, d) {
      const off = offsetMin(z, d), p = partsIn(z, d), l = partsIn(localZone, d);
      const day = p.day === l.day ? t('Bugün') : p.day > l.day ? t('Yarın') : t('Dün');
      if (!off) return `${day} · ${t('aynı saat')}`;
      const a = Math.abs(off), hh = Math.floor(a / 60), mm = a % 60, amt = `${hh ? hh + (en ? ' h' : ' sa') : ''}${mm ? ' ' + mm + (en ? ' min' : ' dk') : ''}`.trim();
      return `${day} · ${amt} ${off > 0 ? t('ileri') : t('geri')}`;
    }
    function face() {
      let ticks = '';
      for (let i = 0; i < 60; i++) { const big = i % 5 === 0; ticks += `<line x1="100" y1="${big ? 14 : 16}" x2="100" y2="${big ? 26 : 21}" stroke="currentColor" stroke-width="${big ? 3 : 1.2}" stroke-linecap="round" opacity="${big ? .8 : .35}" transform="rotate(${i * 6} 100 100)"/>`; }
      return `<svg viewBox="0 0 200 200"><circle cx="100" cy="100" r="96" fill="var(--w-card)" stroke="var(--w-line)" stroke-width="2"/>${ticks}
        <line data-hand="h" x1="100" y1="106" x2="100" y2="56" stroke="currentColor" stroke-width="6" stroke-linecap="round"/>
        <line data-hand="m" x1="100" y1="110" x2="100" y2="32" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>
        <line data-hand="s" x1="100" y1="118" x2="100" y2="26" stroke="var(--fill)" stroke-width="2" stroke-linecap="round"/>
        <circle cx="100" cy="100" r="5" fill="var(--fill)"/></svg>`;
    }
    function drawWorld() {
      const C = D().cities;
      page.innerHTML = `<div class="ck-world"><div class="ck-face">${face()}<b data-lt></b><span>${esc(zoneName(localZone))}</span></div>
        <div><div class="ck-find"><input class="ck-in" data-find placeholder="${esc(t('Şehir ekle…'))}" aria-label="${esc(t('Şehir ekle'))}"><div class="ck-res" hidden></div></div>
        <div class="ck-list">${C.length ? C.map((z) => `<div class="ck-city" data-z="${esc(z)}"><div class="i"><b>${esc(zoneName(z))}</b><span data-rel></span></div><div class="t" data-zt></div>
          <button class="ck-x" data-rmz="${esc(z)}" title="${esc(t('Kaldır'))}" aria-label="${esc(t('Kaldır'))}">${IC.x}</button></div>`).join('')
        : `<div class="ck-empty" style="padding-top:30px"><small>${esc(t('Başka şehirlerde saat kaç, buradan bak.'))}</small></div>`}</div></div></div>`;
      tickWorld(true);
    }
    let lastMin = -1;
    function tickWorld(force) {
      const d = new Date(), s = d.getSeconds() + d.getMilliseconds() / 1000, m = d.getMinutes() + s / 60, h = (d.getHours() % 12) + m / 60;
      const set = (k, a) => { const e = page.querySelector(`[data-hand=${k}]`); if (e) e.setAttribute('transform', `rotate(${a.toFixed(2)} 100 100)`); };
      set('h', h * 30); set('m', m * 6); set('s', Math.floor(s) * 6);
      if (!force && d.getMinutes() === lastMin) return;
      lastMin = d.getMinutes();
      const lt = page.querySelector('[data-lt]'); if (lt) lt.innerHTML = hm(d.getHours(), d.getMinutes());
      page.querySelectorAll('[data-z]').forEach((c) => { const z = c.dataset.z, p = partsIn(z, d); c.querySelector('[data-zt]').innerHTML = hm(p.h, p.m); c.querySelector('[data-rel]').textContent = relText(z, d); });
    }
    function findZones(q) {
      if (!zones) { try { zones = Intl.supportedValuesOf('timeZone'); } catch { zones = Object.keys(TRN); } Object.keys(TRN).forEach((z) => { if (!zones.includes(z)) zones.push(z); }); }
      const n = q.toLocaleLowerCase(loc).trim(); if (!n) return [];
      const fold = (s) => s.toLocaleLowerCase(loc).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ı/g, 'i');
      const f = fold(n);
      const have = new Set(D().cities);
      return zones.filter((z) => !have.has(z) && (fold(zoneName(z)).includes(f) || fold(z.replace(/_/g, ' ')).includes(f) || (TRN[z] && fold(TRN[z]).includes(f))))
        .sort((a, b) => (fold(zoneName(a)).startsWith(f) ? 0 : 1) - (fold(zoneName(b)).startsWith(f) ? 0 : 1)).slice(0, 30);
    }
    let found = [], sel = 0;
    function drawFound(box) {
      const d = new Date();
      box.hidden = false;
      box.innerHTML = found.length ? found.map((z, i) => { const p = partsIn(z, d); return `<button data-pick="${i}" class="${i === sel ? 'on' : ''}"><span>${esc(zoneName(z))} <small>${esc(zoneRegion(z))}</small></span><small>${hm(p.h, p.m)}</small></button>`; }).join('')
        : `<p>${esc(t('Bulunamadı'))}</p>`;
    }

    /* ---------- Zamanlayıcı ---------- */
    const fmt = (ms, cs) => {
      const tot = Math.max(0, ms), s = Math.floor(tot / 1000), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, ss = s % 60;
      const base = h ? `${h}:${pad(m)}:${pad(ss)}` : `${pad(m)}:${pad(ss)}`;
      return cs ? `${base}<small>.${pad(Math.floor(tot / 10) % 100)}</small>` : base;
    };
    function drawTimer() {
      const T = D().timer;
      if (!T) {
        page.innerHTML = `<div class="ck-center"><div class="ck-time" style="margin-top:14px">${['h', 'm', 's'].map((k, i) => `${i ? '<span class="ck-colon">:</span>' : ''}<div class="ck-num"><button data-tn="${k}+">${IC.up}</button>
            <input data-tin="${k}" inputmode="numeric" maxlength="2" value="00" aria-label="${esc(t(['Saat', 'Dakika', 'Saniye'][i]))}"><button data-tn="${k}-">${IC.down}</button></div>`).join('')}</div>
          <div class="ck-pre">${[[1, '1 dk'], [3, '3 dk'], [5, '5 dk'], [10, '10 dk'], [15, '15 dk'], [30, '30 dk'], [60, '1 saat']].map(([m, n]) => `<button data-pre="${m}">${esc(t(n))}</button>`).join('')}</div>
          <input class="ck-in" data-tlabel maxlength="40" placeholder="${esc(t('Ad (isteğe bağlı)'))}" style="width:min(300px,100%)">
          <div class="ck-ctl"><button class="ck-big go" data-tact="start" disabled>${esc(t('Başlat'))}</button></div></div>`;
        const last = D().lastTimer || 0;
        if (last) setTin(last);
        return;
      }
      const left = CK.timerLeft();
      const C = 2 * Math.PI * 112;
      page.innerHTML = `<div class="ck-center"><div class="ck-ring"><svg viewBox="0 0 250 250"><circle cx="125" cy="125" r="112" fill="none" stroke="var(--w-field)" stroke-width="10"/>
          <circle data-arc cx="125" cy="125" r="112" fill="none" stroke="var(--fill)" stroke-width="10" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="0"/></svg>
          <div class="v"><b data-tl>${fmt(left)}</b><span>${esc(T.label || fmt(T.dur))}</span></div></div>
        <div class="ck-ctl"><button class="ck-big" data-tact="cancel">${esc(t('İptal'))}</button><button class="ck-big" data-tact="add">+1 ${esc(t('dk'))}</button>
          <button class="ck-big go" data-tact="${T.end ? 'pause' : 'resume'}">${esc(t(T.end ? 'Duraklat' : 'Devam'))}</button></div></div>`;
      tickTimer();
    }
    function tinMs() { const g = (k) => Math.max(0, parseInt((page.querySelector(`[data-tin=${k}]`) || {}).value, 10) || 0); return ((g('h') * 60 + g('m')) * 60 + g('s')) * 1000; }
    function setTin(ms) {
      const s = Math.round(ms / 1000), v = { h: Math.min(99, Math.floor(s / 3600)), m: Math.floor(s / 60) % 60, s: s % 60 };
      ['h', 'm', 's'].forEach((k) => { const i = page.querySelector(`[data-tin=${k}]`); if (i) i.value = pad(v[k]); });
      const b = page.querySelector('[data-tact=start]'); if (b) b.disabled = !tinMs();
    }
    function tickTimer() {
      const T = D().timer; if (!T) return;
      const left = CK.timerLeft(), b = page.querySelector('[data-tl]'), arc = page.querySelector('[data-arc]');
      if (b) { const s = fmt(left + 999); if (b.textContent !== s) b.textContent = s; }
      if (arc) { const C = 2 * Math.PI * 112; arc.setAttribute('stroke-dashoffset', String(C * (1 - left / Math.max(1, T.dur)))); }
    }

    /* ---------- Kronometre ---------- */
    const swNow = () => { const S = D().sw || {}; return (S.acc || 0) + (S.t0 ? Date.now() - S.t0 : 0); };
    function drawSw() {
      const S = D().sw || {}, laps = S.laps || [], run = !!S.t0;
      const splits = laps.map((x, i) => x - (laps[i - 1] || 0));
      const best = splits.length > 1 ? Math.min(...splits) : -1, worst = splits.length > 1 ? Math.max(...splits) : -1;
      page.innerHTML = `<div class="ck-center"><div class="ck-sw" data-swv>${fmt(swNow(), true)}</div>
        <div class="ck-ctl"><button class="ck-big" data-sact="${run ? 'lap' : 'reset'}" ${!run && !swNow() ? 'disabled' : ''}>${esc(t(run ? 'Tur' : 'Sıfırla'))}</button>
          <button class="ck-big go" data-sact="${run ? 'stop' : 'start'}">${esc(t(run ? 'Durdur' : 'Başlat'))}</button></div>
        <div class="ck-laps">${splits.map((x, i) => ({ x, i })).reverse().map(({ x, i }) => `<div class="ck-lap${x === best ? ' best' : x === worst ? ' worst' : ''}"><span>${esc(t('Tur'))} ${i + 1}</span><b>${fmt(x, true)}</b><em>${fmt(laps[i], true)}</em></div>`).join('')}</div></div>`;
    }
    function swAct(a) {
      const S = D().sw = D().sw || { acc: 0, t0: 0, laps: [] };
      if (a === 'start') S.t0 = Date.now();
      else if (a === 'stop') { S.acc = swNow(); S.t0 = 0; }
      else if (a === 'lap') S.laps = [...(S.laps || []), swNow()].slice(-200);
      else if (a === 'reset') D().sw = null;
      CK.save(); drawSw(); loop();
    }

    /* ---------- Çizim, sekmeler, zamanlama ---------- */
    function render() {
      root.querySelectorAll('.ck-tab').forEach((b) => { const on = b.dataset.tab === tab; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
      UI.setTitle && UI.setTitle(t({ alarm: 'Alarm', world: 'Dünya saati', timer: 'Zamanlayıcı', sw: 'Kronometre' }[tab]));
      if (tab === 'alarm') drawAlarm(); else if (tab === 'world') drawWorld(); else if (tab === 'timer') drawTimer(); else drawSw();
      loop();
    }
    // Yalnızca görünen sekme, pencere açıkken ve görünürken güncellenir
    const visible = () => host.isConnected && host.offsetParent !== null && !document.hidden;
    function loop() {
      cancelAnimationFrame(raf); clearInterval(iv); raf = 0; iv = 0;
      if (!host.isConnected) return;
      if (tab === 'sw' && D().sw && D().sw.t0) {
        const f = () => { if (!host.isConnected) return; if (visible()) { const v = page.querySelector('[data-swv]'); if (v) v.innerHTML = fmt(swNow(), true); } raf = requestAnimationFrame(f); };
        raf = requestAnimationFrame(f); return;
      }
      if (tab === 'world') iv = setInterval(() => { if (!host.isConnected) return clearInterval(iv); if (visible()) tickWorld(false); }, 1000);
      else if (tab === 'timer' && D().timer) iv = setInterval(() => { if (!host.isConnected) return clearInterval(iv); if (visible()) tickTimer(); }, 250);
      else if (tab === 'alarm') iv = setInterval(() => { if (!host.isConnected) return clearInterval(iv); if (visible() && !sheet) { const s = page.querySelector('.ck-head small'); if (s) drawAlarm(); } }, 30000);
    }
    const off = CK.on(() => { if (!host.isConnected) { off(); return; } if (!sheet || tab !== 'alarm') render(); });

    root.addEventListener('click', (e) => {
      const tb = e.target.closest('[data-tab]');
      if (tb) { tab = tb.dataset.tab; try { localStorage.setItem('hama:saatler:tab', tab); } catch { } render(); return; }
      if (sheet && sheet.contains(e.target)) return;
      const tg = e.target.closest('[data-tog]');
      if (tg) { e.stopPropagation(); const a = D().alarms.find((x) => x.id === tg.dataset.tog); if (a) { CK.putAlarm({ ...a, on: !a.on }); if (!a.on) UI.hint && UI.hint(`${t('Alarm kuruldu')} · ${inText(CK.nextAt(a, Date.now()) - Date.now())}`); } render(); return; }
      const al = e.target.closest('[data-al]'); if (al) { editAlarm(D().alarms.find((x) => x.id === al.dataset.al)); return; }
      const act = e.target.closest('[data-act]'); if (act && act.dataset.act === 'new') { editAlarm(null); return; }
      const rm = e.target.closest('[data-rmz]'); if (rm) { D().cities = D().cities.filter((z) => z !== rm.dataset.rmz); CK.save(); drawWorld(); return; }
      const pk = e.target.closest('[data-pick]'); if (pk) { addCity(found[+pk.dataset.pick]); return; }
      const tn = e.target.closest('[data-tn]');
      if (tn) { const k = tn.dataset.tn[0], d = tn.dataset.tn[1] === '+' ? 1 : -1, i = page.querySelector(`[data-tin=${k}]`), max = k === 'h' ? 99 : 59; i.value = pad(((parseInt(i.value, 10) || 0) + d + max + 1) % (max + 1)); setTin(tinMs()); return; }
      const pr = e.target.closest('[data-pre]'); if (pr) { setTin(+pr.dataset.pre * 60000); startTimer(); return; }
      const ta = e.target.closest('[data-tact]');
      if (ta) {
        const a = ta.dataset.tact;
        if (a === 'start') startTimer(); else if (a === 'pause') CK.timerPause(); else if (a === 'resume') CK.timerResume(); else if (a === 'cancel') CK.timerCancel(); else if (a === 'add') CK.timerAdd(60000);
        render(); return;
      }
      const sa = e.target.closest('[data-sact]'); if (sa && !sa.disabled) { swAct(sa.dataset.sact); return; }
      if (!e.target.closest('.ck-find')) { const r = page.querySelector('.ck-res'); if (r) r.hidden = true; }
    });
    root.addEventListener('keydown', (e) => {
      const al = e.target.closest && e.target.closest('[data-al]');
      if (al && (e.key === 'Enter' || e.key === ' ') && e.target === al) { e.preventDefault(); editAlarm(D().alarms.find((x) => x.id === al.dataset.al)); }
    });
    root.addEventListener('input', (e) => {
      if (e.target.matches('[data-find]')) { found = findZones(e.target.value); sel = 0; const box = page.querySelector('.ck-res'); if (!e.target.value.trim()) { box.hidden = true; return; } drawFound(box); }
      if (e.target.matches('[data-tin]')) { e.target.value = e.target.value.replace(/\D/g, '').slice(0, 2); const b = page.querySelector('[data-tact=start]'); if (b) b.disabled = !tinMs(); }
    });
    root.addEventListener('keydown', (e) => {
      if (e.target.matches && e.target.matches('[data-find]')) {
        const box = page.querySelector('.ck-res');
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (!found.length) return; sel = (sel + (e.key === 'ArrowDown' ? 1 : -1) + found.length) % found.length; drawFound(box); }
        if (e.key === 'Enter' && found[sel]) { e.preventDefault(); addCity(found[sel]); }
        if (e.key === 'Escape') { box.hidden = true; e.target.value = ''; }
      }
      if (e.target.matches && e.target.matches('[data-tin]') && e.key === 'Enter') startTimer();
    });
    // Kronometre: boşluk tuşu başlat/durdur
    host.addEventListener('keydown', (e) => {
      if (tab !== 'sw' || e.key !== ' ' || /INPUT|SELECT|TEXTAREA|BUTTON/.test(e.target.tagName)) return;
      e.preventDefault(); swAct(D().sw && D().sw.t0 ? 'stop' : 'start');
    });
    function addCity(z) { if (!z) return; D().cities = [...D().cities, z].slice(-24); CK.save(); drawWorld(); const i = page.querySelector('[data-find]'); if (i) i.focus(); }
    function startTimer() {
      const ms = tinMs(); if (!ms) return;
      const lb = page.querySelector('[data-tlabel]');
      D().lastTimer = ms; CK.timerStart(ms, lb ? lb.value.trim() : ''); render();
    }
    if (!host.hasAttribute('tabindex')) host.setAttribute('tabindex', '-1');
    UI.api && UI.api({ tab: (k) => { if (['alarm', 'world', 'timer', 'sw'].includes(k)) { tab = k; render(); } } });
    render();
  };
})();
