/* Hama Takvim çekirdeği: tekrarlar, hatırlatma anları, iCalendar (.ics) okuma ve yazma. Arayüz ve depolama yok.
   Etkinlik: { id, t, d:'2026-12-23', e:'2026-12-23', h1:dakika|null (null: tüm gün), h2:dakika, r:{f:'d|w|m|y',n:1,wd:[1..5],u:'tarih'}|null,
   x:['çıkarılan gün'], rem:dakika|null, c:renk no, loc, note, uid } */
(function (root) {
  'use strict';
  const p2 = (n) => String(n).padStart(2, '0');
  const num = (s) => { const [y, m, d] = s.split('-').map(Number); return Math.round(Date.UTC(y, m - 1, d) / 864e5); };
  const str = (n) => { const d = new Date(n * 864e5); return `${d.getUTCFullYear()}-${p2(d.getUTCMonth() + 1)}-${p2(d.getUTCDate())}`; };
  const key = (d) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
  const wday = (n) => (((n + 4) % 7) + 7) % 7; // 0 pazar
  const at = (day, min) => { const [y, m, d] = day.split('-').map(Number); return new Date(y, m - 1, d, 0, min || 0).getTime(); };
  const mdays = (y, m) => new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  // from..to (gün anahtarları, ikisi de dahil) arasında görünen tekrarlar: [{ ev, d, e }]
  function occ(evs, from, to) {
    const A = num(from), B = num(to), out = [];
    for (const ev of evs) {
      const s = num(ev.d), len = Math.max(0, num(ev.e || ev.d) - s), r = ev.r, skip = new Set(ev.x || []);
      const add = (n) => { if (n + len >= A && n <= B && !skip.has(str(n))) out.push({ ev, d: str(n), e: str(n + len) }); };
      if (!r) { add(s); continue; }
      const step = Math.max(1, r.n | 0 || 1), end = Math.min(B, r.u ? num(r.u) : Infinity), lo = A - len;
      if (r.f === 'd') { let n = s; if (lo > s) n = s + Math.ceil((lo - s) / step) * step; for (; n <= end; n += step) add(n); }
      else if (r.f === 'w') {
        const wd = r.wd && r.wd.length ? r.wd : [wday(s)], w0 = s - ((wday(s) + 6) % 7);
        let w = 0; if (lo > w0) w = Math.max(0, Math.floor((lo - w0) / (7 * step)) - 1);
        for (let b = w0 + w * 7 * step; b <= end; b += 7 * step) for (let i = 0; i < 7; i++) { const n = b + i; if (n >= s && n <= end && wd.includes(wday(n))) add(n); }
      } else {
        const [y, m, d] = ev.d.split('-').map(Number), ms = r.f === 'y' ? step * 12 : step, b = new Date(lo * 864e5);
        let k = Math.max(0, Math.floor(((b.getUTCFullYear() - y) * 12 + b.getUTCMonth() - (m - 1)) / ms) - 1);
        // 31'i olmayan ayda ayın son gününe, 29 Şubat'ta 28'ine düşer
        for (; ; k++) { const t = y * 12 + m - 1 + k * ms, Y = Math.floor(t / 12), M = t % 12, n = Math.round(Date.UTC(Y, M, Math.min(d, mdays(Y, M))) / 864e5); if (n > end) break; if (n >= s) add(n); }
      }
    }
    return out.sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0) || ((a.ev.h1 == null ? -1 : a.ev.h1) - (b.ev.h1 == null ? -1 : b.ev.h1)) || a.ev.t.localeCompare(b.ev.t));
  }
  // Tüm gün etkinlikleri sabah 9'a göre hatırlatılır
  const start = (o) => at(o.d, o.ev.h1 == null ? 0 : o.ev.h1);
  const stop = (o) => (o.ev.h1 == null ? at(str(num(o.e) + 1), 0) : at(o.e, o.ev.h2));
  const remAt = (o) => (o.ev.rem == null ? 0 : at(o.d, (o.ev.h1 == null ? 540 : o.ev.h1) - o.ev.rem));
  // (since, now] arasında zamanı gelen hatırlatmalar ve bir sonrakinin anı
  function reminders(evs, since, now) {
    const w = evs.filter((e) => e.rem != null); if (!w.length) return { due: [], next: Infinity };
    const max = Math.ceil(Math.max(...w.map((e) => e.rem)) / 1440) + 1, d0 = new Date(since), d1 = new Date(now);
    const L = occ(w, key(new Date(d0.getFullYear(), d0.getMonth(), d0.getDate() - 1)), str(num(key(d1)) + max + 1)); let next = Infinity; const due = [];
    for (const o of L) { const t = remAt(o); if (t > since && t <= now) due.push(o); else if (t > now && t < next) next = t; }
    return { due, next: Math.min(next, now + 6 * 36e5) };
  }
  // ---------- .ics ----------
  const un = (s) => s.replace(/\\([\\;,nN])/g, (m, c) => (/n/i.test(c) ? '\n' : c));
  const en = (s) => String(s || '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([;,])/g, '\\$1');
  function zoned(y, m, d, H, M, tz) {
    if (!tz) return new Date(y, m, d, H, M);
    try {
      const want = Date.UTC(y, m, d, H, M), f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' });
      let t = want; for (let i = 0; i < 2; i++) { const q = {}; f.formatToParts(new Date(t)).forEach((x) => { q[x.type] = +x.value; }); t += want - Date.UTC(q.year, q.month - 1, q.day, q.hour, q.minute); }
      return new Date(t);
    } catch { return new Date(y, m, d, H, M); }
  }
  function when(v, par) {
    const m = /^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)(\d\d)?(Z)?)?$/.exec(v.trim()); if (!m) return null;
    if (!m[4]) return { day: `${m[1]}-${m[2]}-${m[3]}`, min: null };
    const d = zoned(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], m[7] ? 'UTC' : par.TZID);
    return { day: key(d), min: d.getHours() * 60 + d.getMinutes() };
  }
  const DUR = (v) => { const m = /^([+-])?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:\d+S)?)?$/.exec(v.trim()); return m ? (m[1] === '-' ? -1 : 1) * ((+m[2] || 0) * 10080 + (+m[3] || 0) * 1440 + (+m[4] || 0) * 60 + (+m[5] || 0)) : null; };
  const WD = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
  function parse(text) {
    const L = String(text).replace(/\r\n?/g, '\n').replace(/\n[ \t]/g, '').split('\n'), out = []; let c = null, sub = 0, alarm = false, partial = 0;
    for (const l of L) {
      const k = l.indexOf(':'); if (k < 0) continue;
      // Tırnak içindeki ":" ad kısmına aittir
      const m = /^([A-Za-z-]+)((?:;[A-Za-z-]+=(?:"[^"]*"|[^:;"]*))*):([\s\S]*)$/.exec(l); if (!m) continue;
      const N = m[1].toUpperCase(), par = {}, v = m[3]; m[2].split(';').filter(Boolean).forEach((x) => { const i = x.indexOf('='); par[x.slice(0, i).toUpperCase()] = x.slice(i + 1).replace(/"/g, ''); });
      if (N === 'BEGIN') { if (v === 'VEVENT') { c = { x: [] }; sub = 0; } else if (c) { sub++; alarm = v === 'VALARM'; } continue; }
      if (N === 'END') {
        if (v === 'VEVENT' && c) { const e = finish(c); if (e) { out.push(e.ev); partial += e.partial; } c = null; } else if (c && sub) { sub--; alarm = false; } continue;
      }
      if (!c) continue;
      if (sub) { if (alarm && N === 'TRIGGER' && c.rem === undefined) { const d = DUR(v); if (d != null && d <= 0) c.rem = -d; } continue; }
      if (N === 'SUMMARY') c.t = un(v); else if (N === 'LOCATION') c.loc = un(v); else if (N === 'DESCRIPTION') c.note = un(v); else if (N === 'UID') c.uid = v; else if (N === 'STATUS') c.st = v;
      else if (N === 'DTSTART') c.s = when(v, par); else if (N === 'DTEND') c.f = when(v, par); else if (N === 'DURATION') c.dur = DUR(v); else if (N === 'RRULE') c.rr = v; else if (N === 'RECURRENCE-ID') c.rid = when(v, par);
      else if (N === 'EXDATE') v.split(',').forEach((x) => { const w = when(x, par); if (w) c.x.push(w.day); });
    }
    // Tekrarın tek bir günü değiştirilmişse o gün ana etkinlikten çıkarılır
    for (const e of out) if (e.rid) { const b = out.find((x) => x.uid === e.uid && !x.rid); if (b) (b.x || (b.x = [])).push(e.rid); e.uid += '#' + e.rid; delete e.rid; }
    return { events: out, partial };
  }
  function finish(c) {
    if (!c.s || c.st === 'CANCELLED') return null; let partial = 0;
    const ev = { t: (c.t || '').trim().slice(0, 200), d: c.s.day, e: c.s.day, h1: c.s.min, h2: null, r: null, rem: c.rem === undefined ? null : Math.min(c.rem, 40320), c: 0 };
    if (c.loc) ev.loc = c.loc.slice(0, 300); if (c.note) ev.note = c.note.slice(0, 4000); if (c.uid) ev.uid = c.uid.slice(0, 300); if (c.x.length) ev.x = c.x; if (c.rid) ev.rid = c.rid.day;
    if (ev.h1 == null) { if (c.f) ev.e = str(Math.max(num(ev.d), num(c.f.day) - (c.f.min == null ? 1 : 0))); else if (c.dur) ev.e = str(num(ev.d) + Math.max(0, Math.ceil(c.dur / 1440) - 1)); }
    else { if (c.f && c.f.min != null && (c.f.day > ev.d || (c.f.day === ev.d && c.f.min >= ev.h1))) { ev.e = c.f.day; ev.h2 = c.f.min; } else { const t = ev.h1 + (c.dur > 0 ? c.dur : 0); ev.e = str(num(ev.d) + Math.floor(t / 1440)); ev.h2 = t % 1440; } }
    if (c.rr) {
      const R = {}; c.rr.split(';').forEach((x) => { const [a, b] = x.split('='); if (b) R[a.toUpperCase()] = b.toUpperCase(); });
      const f = { DAILY: 'd', WEEKLY: 'w', MONTHLY: 'm', YEARLY: 'y' }[R.FREQ], by = (R.BYDAY || '').split(',').filter(Boolean);
      const odd = !f || R.BYSETPOS || R.BYWEEKNO || R.BYYEARDAY || (by.length && f !== 'w' && f !== 'd') || /,/.test(R.BYMONTHDAY || '') || (R.BYMONTHDAY && +R.BYMONTHDAY !== +ev.d.slice(8)) || by.some((x) => !WD.includes(x));
      if (odd) partial = 1;
      else {
        ev.r = { f: by.length && f === 'd' ? 'w' : f, n: Math.max(1, +R.INTERVAL || 1) }; if (by.length) ev.r.wd = by.map((x) => WD.indexOf(x));
        if (R.UNTIL) { const u = when(R.UNTIL, {}); if (u) ev.r.u = u.day; }
        else if (+R.COUNT) { const cnt = +R.COUNT, all = occ([{ ...ev, e: ev.d, x: [] }], ev.d, str(num(ev.d) + Math.min(36500, cnt * 366 * ev.r.n))); if (all.length >= cnt) ev.r.u = all[cnt - 1].d; }
      }
    }
    return { ev, partial };
  }
  const fold = (l) => { const out = []; let cur = ''; let n = 0; for (const ch of l) { const b = ch.codePointAt(0) < 128 ? 1 : ch.codePointAt(0) < 2048 ? 2 : ch.codePointAt(0) < 65536 ? 3 : 4; if (n + b > 73) { out.push(cur); cur = ' '; n = 1; } cur += ch; n += b; } out.push(cur); return out.join('\r\n'); };
  function write(evs) {
    const D = (d) => d.replace(/-/g, ''), T = (d, m) => `${D(d)}T${p2(Math.floor(m / 60))}${p2(m % 60)}00`, stamp = new Date().toISOString().replace(/[-:]|\.\d+/g, '');
    const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Hama OS//Takvim//TR', 'CALSCALE:GREGORIAN'];
    for (const e of evs) {
      L.push('BEGIN:VEVENT', `UID:${e.uid || e.id + '@hama'}`, `DTSTAMP:${stamp}`, `SUMMARY:${en(e.t)}`);
      if (e.h1 == null) L.push(`DTSTART;VALUE=DATE:${D(e.d)}`, `DTEND;VALUE=DATE:${D(str(num(e.e || e.d) + 1))}`); else L.push(`DTSTART:${T(e.d, e.h1)}`, `DTEND:${T(e.e || e.d, e.h2)}`);
      if (e.r) L.push(`RRULE:FREQ=${{ d: 'DAILY', w: 'WEEKLY', m: 'MONTHLY', y: 'YEARLY' }[e.r.f]}${e.r.n > 1 ? `;INTERVAL=${e.r.n}` : ''}${e.r.wd && e.r.wd.length ? `;BYDAY=${e.r.wd.map((x) => WD[x]).join(',')}` : ''}${e.r.u ? `;UNTIL=${D(e.r.u)}${e.h1 == null ? '' : 'T235959'}` : ''}`);
      for (const x of e.x || []) L.push(e.h1 == null ? `EXDATE;VALUE=DATE:${D(x)}` : `EXDATE:${T(x, e.h1)}`);
      if (e.loc) L.push(`LOCATION:${en(e.loc)}`); if (e.note) L.push(`DESCRIPTION:${en(e.note)}`);
      if (e.rem != null) L.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${en(e.t)}`, `TRIGGER:-PT${e.rem}M`, 'END:VALARM');
      L.push('END:VEVENT');
    }
    L.push('END:VCALENDAR'); return L.map(fold).join('\r\n') + '\r\n';
  }
  const api = { occ, reminders, start, stop, remAt, parse, write, num, str, key, wday, at };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.HamaCal = api;
})(typeof window !== 'undefined' ? window : globalThis);
