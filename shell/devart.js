/* Aygıt bağlandı kartının resimleri. Aygıtın adından, Bluetooth simgesinden ve üretici numarasından
   biçimi (sapli kulakiçi, yuvarlak kulakiçi, kulaküstü, oyuncu kulaklığı, hoparlör, fare, klavye, oyun kolu...)
   ve rengi tahmin edilir; resimler Hama'nın kendi çizimleri (marka logosu yok). */
(function () {
  'use strict';
  let uid = 0;
  const TONES = {
    white: { a: '#FBFBFA', b: '#E3E4E8', c: '#C3C6CE', d: '#2B2E35', hi: '#FFFFFF' },
    black: { a: '#4A4E57', b: '#2E3138', c: '#1A1C21', d: '#8F95A1', hi: '#6E7380' },
    silver: { a: '#EEF0F3', b: '#C9CED6', c: '#A3AAB5', d: '#3A3E46', hi: '#FFFFFF' },
    blue: { a: '#5B8DEF', b: '#3466C9', c: '#21478F', d: '#DCE7FF', hi: '#8DB0F5' },
    red: { a: '#E85C5C', b: '#C23535', c: '#8C2121', d: '#FFE1E1', hi: '#F28B8B' },
    pink: { a: '#F3A6C2', b: '#DE7BA2', c: '#B45479', d: '#5A2238', hi: '#F9CADB' },
    green: { a: '#6CC59B', b: '#3E9A6F', c: '#276B4B', d: '#E0F5EA', hi: '#9BDDBC' },
    purple: { a: '#A58AE0', b: '#7A5CC0', c: '#553C93', d: '#F0E9FF', hi: '#C3B0EE' },
    yellow: { a: '#F7D35E', b: '#DDAE2E', c: '#A97F12', d: '#4A3A08', hi: '#FBE494' },
  };
  const has = (re, s) => re.test(s);

  // Ad ve simgeden aygıtın biçimi
  function classify(d) {
    const n = `${d.name || ''}`.toLowerCase(), ic = d.icon || '', v = d.vendor || '';
    let kind = '';
    if (d.kind === 'wired') kind = 'wired';
    else if (has(/xbox/, n)) kind = 'padx';
    else if (has(/dualsense|dualshock|wireless controller|playstation|\bps[345]\b/, n) || (v === '054c' && d.kind === 'gamepad')) kind = 'padp';
    else if (has(/xbox|controller|gamepad|joy-?con|8bitdo|joystick|oyun kolu/, n) || d.kind === 'gamepad' || ic === 'input-gaming') kind = 'padx';
    else if (has(/airpods\s*max/, n)) kind = 'phones';
    else if (has(/airpods|earpods|liberty air|life p\d|freebuds (se|4i|5i)|\bpods\b/, n)) kind = 'stem';
    else if (has(/buds|tws|earbud|wf-?1000|wf-c|\bwf-|liberty|earfun|true wireless|elite \d|airdots|haylou|qcy|in-ear|kulak ?içi|beam|flex|nothing ear|\bear ?\(|cmf|powerbeats|fit pro/, n)) kind = 'buds';
    else if (has(/headset|kraken|arctis|hyperx cloud|blackshark|barracuda|virtuoso|\bhs\d{2}|nova pro|g\d{3}.*(headset|kulaklık)/, n)) kind = 'headset';
    else if (has(/headphone|kulaklık|wh-?1000|\bwh-|quietcomfort|\bqc ?\d|bose 700|major|momentum|tune \d{3}|life q|space one|\bhd ?\d{3}|ath-|\bpx\d|studio pro|solo ?\d|max\b/, n) || ic === 'audio-headphones') kind = 'phones';
    else if (has(/speaker|hoparlör|soundlink|\bflip|charge \d|\bclip \d|\bgo ?\d|xtreme|boombox|pulse \d|partybox|emberton|stanmore|acton|willen|motion|wonderboom|megaboom|\bboom|srs-|soundcore \d|homepod|sonos|soundbar/, n) || ic === 'audio-card') kind = 'speaker';
    else if (has(/mouse|\bfare\b|mx master|mx anywhere|mx ergo|pebble|\bm\d{3}\b|\bg\d{3}\b|g pro|viper|deathadder|basilisk|rival|aerox|pulsefire|superlight|trackball|lift/, n) || d.kind === 'mouse' || ic === 'input-mouse') kind = 'mouse';
    else if (has(/keyboard|klavye|keys|mx mechanical|\bk\d{3,4}\b|blackwidow|huntsman|apex|alloy|keychron|nuphy/, n) || d.kind === 'keyboard' || ic === 'input-keyboard') kind = 'keyboard';
    else if (has(/watch|\bband \d|mi band|fitbit|amazfit|gear s\d|akıllı saat/, n)) kind = 'watch';
    else if (has(/wacom|huion|xp-pen|stylus|\bpen\b|kalem|tablet/, n) || d.kind === 'pen' || ic === 'input-tablet') kind = 'pen';
    else if (has(/iphone|galaxy (s|a|z|note|m)\d|pixel \d|redmi|xiaomi|oneplus|huawei|honor|oppo|vivo|realme|telefon|phone/, n) || /^phone/.test(ic)) kind = 'phone';
    else if (d.kind === 'audio') kind = has(/speaker|hoparlör/, n) ? 'speaker' : 'headset';
    else if (d.kind === 'receiver') kind = 'receiver';
    else if (ic === 'audio-headset') kind = 'buds';
    else kind = 'generic';
    // Oyuncu faresi
    const gaming = has(/\bg\d{3}|g pro|viper|deathadder|basilisk|rival|aerox|pulsefire|razer|steelseries|hyperx|roccat|glorious|zowie|gaming|oyun/, n) || ['1532', '1038', '1e7d', '258a'].includes(v);
    let tone = 'black';
    if (has(/silver|gümüş|gri|grey|gray|platinum/, n) || (kind === 'phones' && has(/airpods max/, n))) tone = 'silver';
    else if (has(/white|beyaz|ice|frost|pearl|cream|krem|airpods|earpods|magic/, n) || v === '004c' || v === '05ac') tone = 'white';
    for (const [re, t] of [[/red|kırmızı/, 'red'], [/blue|mavi|navy/, 'blue'], [/pink|pembe|rose/, 'pink'], [/green|yeşil|mint/, 'green'], [/purple|mor\b|lavender|lila/, 'purple'], [/yellow|sarı/, 'yellow']]) if (re.test(n)) { tone = t; break; }
    if (kind === 'stem' && tone === 'black' && !has(/black|siyah/, n)) tone = 'white';
    return { kind, tone, gaming, pro: has(/\bpro\b/, n) };
  }

  const FUN = {
    stem: 'Müzik keyfi başlasın.', buds: 'Müzik keyfi başlasın.', phones: 'Müzik keyfi başlasın.', wired: 'Ses artık kulaklıkta.',
    headset: 'Takımın seni duyuyor.', speaker: 'Sesi aç, gerisini o halleder.', mouse: 'İmleç emrine amade.', keyboard: 'Yazmaya hazır.',
    padx: 'Oyun vakti!', padp: 'Oyun vakti!', phone: 'Telefonun yanı başında.', watch: 'Tik tak, bağlandı.', pen: 'Çizmeye hazır.',
    receiver: 'Alıcı hazır.', generic: 'Kullanıma hazır.',
  };

  // Ortak parçalar: yumuşak gölge ve gradyanlar
  function defs(p, T, extra = '') {
    return `<defs><linearGradient id="${p}g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${T.a}"/><stop offset="1" stop-color="${T.b}"/></linearGradient>
<linearGradient id="${p}h" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${T.hi}" stop-opacity=".9"/><stop offset=".55" stop-color="${T.hi}" stop-opacity="0"/></linearGradient>
<radialGradient id="${p}s" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#000" stop-opacity=".28"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>${extra}</defs>`;
  }
  const shadow = (p, cx = 48, cy = 86, rx = 30, ry = 5) => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="url(#${p}s)"/>`;

  const ART = {
    stem(p, T, o) {
      const bud = (x, flip) => `<g transform="translate(${x} 0)${flip ? ' scale(-1 1)' : ''}">
<path d="M-3 34 L-3 70 a4.5 4.5 0 0 0 9 0 L6 36 z" fill="url(#${p}g)" stroke="${T.c}" stroke-width=".8"/>
<circle cx="1.5" cy="70.5" r="2" fill="${T.c}" opacity=".7"/>
<path d="M-12 26 a13 12 0 0 1 24 -6 a12 12 0 0 1 -5 18 l-6 2 a10 10 0 0 1 -13 -14z" fill="url(#${p}g)" stroke="${T.c}" stroke-width=".8"/>
${o.pro ? `<ellipse cx="-11" cy="27" rx="5" ry="7" fill="${T.b}" stroke="${T.c}" stroke-width=".7"/>` : `<ellipse cx="-8" cy="25" rx="3.2" ry="4.6" fill="${T.d}" opacity=".85"/>`}
<path d="M-6 17 a10 9 0 0 1 12 -2" fill="none" stroke="url(#${p}h)" stroke-width="3" stroke-linecap="round"/>
<rect x="-1.5" y="40" width="2.6" height="24" rx="1.3" fill="#fff" opacity=".55"/></g>`;
      return shadow(p, 48, 84, 30, 4.5) + bud(34, false) + bud(62, true);
    },
    buds(p, T) {
      const bud = (cx, s) => `<g transform="translate(${cx} 34) scale(${s} 1)"><path d="M-6 8 q-6 6 -4 12 l7 -2z" fill="${T.c}"/>
<circle cx="0" cy="0" r="12" fill="url(#${p}g)" stroke="${T.c}" stroke-width=".8"/><circle cx="0" cy="0" r="7.5" fill="${T.b}"/><circle cx="-2" cy="-2" r="4.5" fill="url(#${p}h)"/></g>`;
      return `${shadow(p, 48, 86, 32, 5)}
<path d="M18 40 q0 -22 30 -22 q30 0 30 22 z" fill="${T.c}" opacity=".9"/><path d="M22 39 q2 -16 26 -16 q24 0 26 16 z" fill="${T.b}"/>
<rect x="16" y="42" width="64" height="40" rx="17" fill="url(#${p}g)" stroke="${T.c}" stroke-width=".8"/>
<rect x="16" y="42" width="64" height="5" fill="${T.c}" opacity=".35"/><circle cx="48" cy="64" r="1.8" fill="#46D07B"/>
<path d="M24 74 q24 8 48 0" stroke="url(#${p}h)" stroke-width="3" fill="none" stroke-linecap="round" opacity=".6"/>${bud(34, 1)}${bud(62, -1)}`;
    },
    phones(p, T, o, mic) {
      const cup = (x, flip) => `<g transform="translate(${x} 0)${flip ? ' scale(-1 1)' : ''}"><rect x="-5" y="40" width="5" height="12" rx="2" fill="${T.c}"/>
<rect x="-14" y="46" width="20" height="32" rx="9" fill="url(#${p}g)" stroke="${T.c}" stroke-width=".8"/>
<rect x="1" y="48.5" width="8" height="27" rx="4" fill="${T.d === '#2B2E35' ? '#3A3D44' : T.c}"/>
<rect x="-10" y="50" width="5" height="18" rx="2.5" fill="url(#${p}h)"/>${o.gaming ? `<rect x="-9" y="57" width="10" height="3" rx="1.5" fill="#6EE7F9"/>` : ''}</g>`;
      return `${shadow(p, 48, 86, 34, 5)}<path d="M22 46 V40 a26 26 0 0 1 52 0 V46" fill="none" stroke="${T.c}" stroke-width="8" stroke-linecap="round"/>
<path d="M22 46 V40 a26 26 0 0 1 52 0 V46" fill="none" stroke="url(#${p}g)" stroke-width="5.5" stroke-linecap="round"/>
<path d="M30 22 a22 22 0 0 1 22 -7" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="2" stroke-linecap="round"/>
${mic ? `<path d="M18 70 q-6 10 6 15 l14 1" fill="none" stroke="${T.c}" stroke-width="3" stroke-linecap="round"/><rect x="36" y="82" width="9" height="6" rx="3" fill="${T.c}"/>` : ''}
${cup(22, false)}${cup(74, true)}`;
    },
    headset(p, T, o) { return ART.phones(p, T, { ...o, gaming: true }, true); },
    wired(p, T) {
      return `${shadow(p, 48, 86, 28, 4)}<path d="M30 38 q4 18 16 24 M66 38 q-4 18 -16 24 M48 62 v14" fill="none" stroke="${T.c}" stroke-width="2.2" stroke-linecap="round"/>
<rect x="44" y="60" width="8" height="6" rx="2" fill="${T.b}" stroke="${T.c}" stroke-width=".6"/>
<rect x="44.5" y="74" width="7" height="8" rx="1.5" fill="${T.b}" stroke="${T.c}" stroke-width=".6"/><rect x="46.6" y="81" width="2.8" height="7" rx="1" fill="#C9CED6"/>
<g transform="translate(28 28) rotate(-20)"><ellipse cx="0" cy="0" rx="9" ry="10" fill="url(#${p}g)" stroke="${T.c}" stroke-width=".8"/><ellipse cx="-3" cy="-3" rx="3.5" ry="4" fill="url(#${p}h)"/><path d="M5 6 l4 8" stroke="${T.c}" stroke-width="5" stroke-linecap="round"/></g>
<g transform="translate(68 28) rotate(20)"><ellipse cx="0" cy="0" rx="9" ry="10" fill="url(#${p}g)" stroke="${T.c}" stroke-width=".8"/><ellipse cx="-3" cy="-3" rx="3.5" ry="4" fill="url(#${p}h)"/><path d="M-5 6 l-4 8" stroke="${T.c}" stroke-width="5" stroke-linecap="round"/></g>`;
    },
    speaker(p, T) {
      let dots = '';
      for (let y = 0; y < 5; y++) for (let x = 0; x < 11; x++) dots += `<circle cx="${25 + x * 4.6 + (y % 2) * 2.3}" cy="${39 + y * 4.6}" r="1" fill="${T.c}" opacity=".55"/>`;
      return `${shadow(p, 48, 80, 36, 5)}<rect x="12" y="30" width="72" height="34" rx="17" fill="url(#${p}g)" stroke="${T.c}" stroke-width=".8"/>
${dots}<rect x="12" y="30" width="15" height="34" rx="15" fill="${T.c}" opacity=".55"/><rect x="69" y="30" width="15" height="34" rx="15" fill="${T.c}" opacity=".55"/>
<ellipse cx="19" cy="47" rx="4" ry="11" fill="${T.b}" stroke="${T.c}" stroke-width=".8"/><ellipse cx="77" cy="47" rx="4" ry="11" fill="${T.b}" stroke="${T.c}" stroke-width=".8"/>
<path d="M30 33 h36" stroke="#fff" stroke-opacity=".45" stroke-width="2" stroke-linecap="round"/>
<rect x="38" y="25" width="6" height="5" rx="1.5" fill="${T.c}"/><rect x="46" y="25" width="6" height="5" rx="1.5" fill="${T.c}"/><rect x="54" y="25" width="6" height="5" rx="1.5" fill="${T.c}"/>`;
    },
    mouse(p, T, o) {
      return `${shadow(p, 48, 86, 22, 4.5)}<path d="M48 10 C67 10 72 30 72 50 C72 72 62 84 48 84 C34 84 24 72 24 50 C24 30 29 10 48 10 Z" fill="url(#${p}g)" stroke="${T.c}" stroke-width=".9"/>
<path d="M48 10 V40 M26 40 Q48 44 70 40" fill="none" stroke="${T.c}" stroke-width="1"/>
<rect x="45" y="19" width="6" height="13" rx="3" fill="${T.c}"/><rect x="46.3" y="21" width="3.4" height="4" rx="1.7" fill="${T.d}" opacity=".5"/>
<path d="M33 20 Q38 13 45 12" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="2.5" stroke-linecap="round"/>
${o.gaming ? `<path d="M30 46 q-3 10 0 18" stroke="#6EE7F9" stroke-width="2.5" stroke-linecap="round" fill="none"/><path d="M66 46 q3 10 0 18" stroke="#6EE7F9" stroke-width="2.5" stroke-linecap="round" fill="none"/><circle cx="48" cy="66" r="3.5" fill="#6EE7F9" opacity=".85"/>` : '<path d="M36 72 Q48 79 60 72" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="2" stroke-linecap="round"/>'}`;
    },
    keyboard(p, T) {
      let keys = '';
      const row = (y, n, x0, w) => { for (let i = 0; i < n; i++) keys += `<rect x="${x0 + i * (w + 1.6)}" y="${y}" width="${w}" height="5.4" rx="1.3" fill="${T.b}" stroke="${T.c}" stroke-width=".4"/>`; };
      row(37, 12, 13.5, 4.9); row(44, 11, 16, 5.1); row(51, 10, 18.5, 5.4);
      keys += `<rect x="29" y="58" width="38" height="5.4" rx="1.3" fill="${T.b}" stroke="${T.c}" stroke-width=".4"/><rect x="13.5" y="58" width="13" height="5.4" rx="1.3" fill="${T.b}" stroke="${T.c}" stroke-width=".4"/><rect x="69.5" y="58" width="13" height="5.4" rx="1.3" fill="${T.b}" stroke="${T.c}" stroke-width=".4"/>`;
      return `${shadow(p, 48, 76, 42, 5)}<rect x="9" y="34" width="78" height="36" rx="5" fill="${T.c}"/><rect x="9" y="32" width="78" height="35" rx="5" fill="url(#${p}g)" stroke="${T.c}" stroke-width=".8"/>${keys}`;
    },
    padx(p, T) {
      return `${shadow(p, 48, 84, 34, 5)}<path d="M28 28 h40 c10 0 14 6 17 18 l5 22 c2 9 -7 15 -13 8 l-8 -10 h-42 l-8 10 c-6 7 -15 1 -13 -8 l5 -22 c3 -12 7 -18 17 -18z" fill="url(#${p}g)" stroke="${T.c}" stroke-width=".9"/>
<circle cx="30" cy="42" r="6.5" fill="${T.c}"/><circle cx="30" cy="42" r="4.5" fill="${T.b}"/><circle cx="58" cy="56" r="6.5" fill="${T.c}"/><circle cx="58" cy="56" r="4.5" fill="${T.b}"/>
<path d="M38 53 h4 v-4 h4 v4 h4 v4 h-4 v4 h-4 v-4 h-4z" fill="${T.c}" transform="translate(-4 0)"/>
<circle cx="68" cy="38" r="2.6" fill="#F5C84C"/><circle cx="62.5" cy="43.5" r="2.6" fill="#5B8DEF"/><circle cx="73.5" cy="43.5" r="2.6" fill="#E85C5C"/><circle cx="68" cy="49" r="2.6" fill="#5DBB63"/>
<circle cx="48" cy="38" r="3.2" fill="${T.c}"/><path d="M30 31 h12" stroke="#fff" stroke-opacity=".45" stroke-width="2" stroke-linecap="round"/>`;
    },
    padp(p, T) {
      return `${shadow(p, 48, 84, 36, 5)}<path d="M26 30 h44 c9 0 13 5 16 16 l6 24 c2 9 -8 14 -14 7 l-10 -11 h-40 l-10 11 c-6 7 -16 2 -14 -7 l6 -24 c3 -11 7 -16 16 -16z" fill="url(#${p}g)" stroke="${T.c}" stroke-width=".9"/>
<rect x="36" y="32" width="24" height="15" rx="3" fill="${T.b}" stroke="${T.c}" stroke-width=".7"/><path d="M38 31 h20" stroke="#6EA8FF" stroke-width="1.6" stroke-linecap="round"/>
<circle cx="37" cy="58" r="6" fill="${T.c}"/><circle cx="37" cy="58" r="4" fill="${T.b}"/><circle cx="59" cy="58" r="6" fill="${T.c}"/><circle cx="59" cy="58" r="4" fill="${T.b}"/>
<path d="M18 45 h4 v-4 h4 v4 h4 v4 h-4 v4 h-4 v-4 h-4z" fill="${T.c}"/>
<circle cx="75" cy="40" r="2.4" fill="${T.c}"/><circle cx="70" cy="45" r="2.4" fill="${T.c}"/><circle cx="80" cy="45" r="2.4" fill="${T.c}"/><circle cx="75" cy="50" r="2.4" fill="${T.c}"/>`;
    },
    phone(p, T) {
      return `${shadow(p, 48, 88, 20, 4)}<rect x="30" y="8" width="36" height="76" rx="8" fill="${T.c}"/><rect x="32" y="10" width="32" height="72" rx="6.5" fill="url(#${p}x)"/>
<rect x="44" y="13" width="8" height="2.6" rx="1.3" fill="#111"/><path d="M36 22 l12 -6" stroke="#fff" stroke-opacity=".25" stroke-width="6" stroke-linecap="round"/>`;
    },
    watch(p, T) {
      return `${shadow(p, 48, 88, 18, 4)}<rect x="38" y="6" width="20" height="26" rx="6" fill="${T.c}"/><rect x="38" y="62" width="20" height="26" rx="6" fill="${T.c}"/>
<rect x="30" y="26" width="36" height="42" rx="11" fill="url(#${p}g)" stroke="${T.c}" stroke-width=".9"/><rect x="34" y="30" width="28" height="34" rx="8" fill="#111"/>
<text x="48" y="51" text-anchor="middle" font-size="10" font-family="Ubuntu,sans-serif" fill="#fff">10:09</text><rect x="66" y="38" width="3.5" height="8" rx="1.5" fill="${T.c}"/>`;
    },
    pen(p, T) {
      return `${shadow(p, 48, 84, 38, 5)}<rect x="10" y="28" width="76" height="50" rx="6" fill="${T.c}"/><rect x="10" y="26" width="76" height="50" rx="6" fill="url(#${p}g)" stroke="${T.c}" stroke-width=".8"/>
<rect x="24" y="33" width="56" height="36" rx="2" fill="${T.b}" stroke="${T.c}" stroke-width=".6"/><rect x="14" y="34" width="5" height="6" rx="1.5" fill="${T.c}"/><rect x="14" y="43" width="5" height="6" rx="1.5" fill="${T.c}"/><rect x="14" y="52" width="5" height="6" rx="1.5" fill="${T.c}"/>
<g transform="rotate(38 62 30)"><rect x="58" y="2" width="8" height="50" rx="4" fill="#2B2E35"/><path d="M58 50 l4 10 l4 -10z" fill="#9AA0AA"/><rect x="58" y="22" width="8" height="5" fill="#5B8DEF"/></g>`;
    },
    receiver(p, T) {
      return `${shadow(p, 48, 76, 16, 3.5)}<rect x="42" y="18" width="12" height="16" rx="1" fill="#C9CED6" stroke="#9AA0AA" stroke-width=".7"/><rect x="45" y="22" width="2.5" height="3" fill="#7A808B"/><rect x="48.5" y="22" width="2.5" height="3" fill="#7A808B"/>
<rect x="38" y="33" width="20" height="38" rx="4" fill="url(#${p}g)" stroke="${T.c}" stroke-width=".8"/><circle cx="48" cy="58" r="3" fill="#6EE7F9"/>`;
    },
    generic(p, T) {
      return `${shadow(p, 48, 84, 24, 4.5)}<rect x="22" y="14" width="52" height="64" rx="16" fill="url(#${p}g)" stroke="${T.c}" stroke-width=".9"/>
<path d="M40 36 l16 14 l-8 7 v-28 l8 7 l-16 14" fill="none" stroke="#3F6AD8" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>`;
    },
  };

  function svg(c) {
    const p = 'da' + (++uid) + '_', T = TONES[c.tone] || TONES.black;
    const extra = c.kind === 'phone' ? `<linearGradient id="${p}x" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#6E5AA8"/><stop offset="1" stop-color="#2E6FC4"/></linearGradient>` : '';
    const body = (ART[c.kind] || ART.generic)(p, T, c);
    return `<svg viewBox="0 0 96 96" aria-hidden="true">${defs(p, T, extra)}${body}</svg>`;
  }

  /* Gerçek fotoğraf (internet varsa): Wikipedia'daki ürün sayfasının resmi. Sorguya yalnızca modelin adı gider;
     "Ahmet'in AirPods'u" gibi adlardan kişi adı atılır. Sonuç (bulunamadı da) 30 gün saklanır, resim kayıtta durur. */
  const BRANDS = /^(logitech|sony|samsung|apple|jbl|xiaomi|redmi|microsoft|razer|hp|dell|lenovo|kingston|hyperx|bose|anker|soundcore|huawei|honor|google|beats|sennheiser|steelseries|corsair|asus|acer|msi|philips|marshall|nothing|oneplus|realme|oppo|vivo|baseus|edifier|jabra|plantronics|poly|skullcandy|audio-technica|akg|harman|kardon|ugreen|trust|genius|a4tech|rapoo|keychron|8bitdo|nintendo|sennheiser|tws|ltd|inc|co|usb|bt|le)$/;
  const GENERIC = /^(wireless|bluetooth|headphones?|headset|earbuds?|buds?|controller|gamepad|mouse|keyboard|receiver|optical|usb|gaming|pro|max|mini|plus|lite|true|stereo|speaker|audio|portable|the|and|for|with|kulaklık|fare|klavye|hoparlör|series|edition|new|black|white|blue|red|pink|green|silver|gray|grey)$/;
  function query(name) {
    let n = String(name || '').normalize('NFC');
    n = n.replace(/^\S+['’](s|ın|in|un|ün|nın|nin|nun|nün)\s+/i, '');      // "Ahmet's ...", "Ayşe'nin ..."
    n = n.replace(/['’][a-zçğıöşü]+\b/gi, '');                              // "AirPods'u"
    n = n.replace(/^(le|ble|bt)[-_ ]/i, '').replace(/\([^)]*\)|\[[^\]]*\]/g, ' ');
    n = n.replace(/\b[0-9a-f]{2}([:-][0-9a-f]{2}){2,}\b/gi, ' ').replace(/[^\p{L}\p{N}\- +]/gu, ' ').replace(/\s+/g, ' ').trim();
    return n.slice(0, 60);
  }
  const tokens = (s) => s.toLowerCase().split(/[\s\-+]+/).filter((x) => x.length >= 3);
  const KEY = 'hama:devimg';
  const cacheGet = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch { return {}; } };
  function cachePut(k, v) {
    const c = cacheGet(); c[k] = { v, t: Date.now() };
    const ks = Object.keys(c).sort((a, b) => c[b].t - c[a].t); ks.slice(24).forEach((x) => delete c[x]);
    try { localStorage.setItem(KEY, JSON.stringify(c)); } catch { /* dolu */ }
  }
  const toData = (blob) => new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => ok(''); r.readAsDataURL(blob); });
  async function photo(name, online) {
    const q = query(name), key = q.toLowerCase();
    const want = tokens(q).filter((x) => !BRANDS.test(x) && !GENERIC.test(x));
    if (!q || !want.length) return null;
    const c = cacheGet()[key];
    if (c && Date.now() - c.t < 30 * 864e5) return c.v || null;
    if (!online) return null;
    const ac = new AbortController(), tm = setTimeout(() => ac.abort(), 8000);
    try {
      const u = 'https://en.wikipedia.org/w/api.php?action=query&format=json&origin=*&generator=search&gsrlimit=5&prop=pageimages&piprop=thumbnail&pithumbsize=320&gsrsearch=' + encodeURIComponent(q);
      const j = await (await fetch(u, { signal: ac.signal, credentials: 'omit', referrerPolicy: 'no-referrer' })).json();
      const pages = Object.values((j.query && j.query.pages) || {}).sort((a, b) => a.index - b.index);
      // Sayfa başlığı modelin ayırt edici bir kelimesini içermeli (yalnızca marka eşleşmesi = logo, kabul edilmez); SVG (logo/çizim) değil
      const hit = pages.find((p) => p.thumbnail && !/\.svg\//i.test(p.thumbnail.source) && want.some((w) => tokens(p.title).some((x) => x === w || (w.length >= 5 && (x.startsWith(w) || w.startsWith(x))))));
      let v = null;
      if (hit) {
        const b = await (await fetch(hit.thumbnail.source, { signal: ac.signal, credentials: 'omit', referrerPolicy: 'no-referrer' })).blob();
        if (/^image\//.test(b.type) && b.size < 400000) { const d = await toData(b); if (d) v = { img: d, title: hit.title }; }
      }
      cachePut(key, v);
      return v;
    } catch { return null; } finally { clearTimeout(tm); }
  }

  window.HamaDevArt = { classify, svg, photo, query, fun: (k) => FUN[k] || FUN.generic, kinds: Object.keys(ART), tones: Object.keys(TONES) };
})();
