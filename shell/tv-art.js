/* Tam ekran modun kutu resimleri. Her uygulamanın simgesi değil, küçük bir afişi vardır: Hama 2'nin dört rengiyle,
   sert köşeli, kutuyu tamamen dolduran elle çizilmiş resimler (100 x 100). c: arka planda açılacak renk
   (0 sarı, 1 mavi, 2 yeşil, 3 pembe). Takvim o günü, saat o anki zamanı gösterir. */
(function () {
  'use strict';
  const Y = '#E9B60B', Y2 = '#C99A00', YD = '#412C01', B = '#1976BB', B2 = '#125C94', BD = '#11254A', G = '#2B7C48', G2 = '#3D8B5B', GD = '#0D321B', P = '#E7808D', P2 = '#D05F70', PD = '#3D1323', W = '#fff', K = '#15191D';
  const r = (x, y, w, h, f, o = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${f}"${o}/>`;
  const p = (d, f, o = '') => `<path d="${d}" fill="${f}"${o}/>`;
  const l = (d, c, w, o = '') => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}"${o}/>`;
  const c = (x, y, q, f, o = '') => `<circle cx="${x}" cy="${y}" r="${q}" fill="${f}"${o}/>`;
  const t = (x, y, s, f, z, o = '') => `<text x="${x}" y="${y}" font-size="${s}" fill="${f}" text-anchor="middle" font-family="Ubuntu,sans-serif"${o}>${z}</text>`;
  const rep = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');
  const heart = (x, y, s, f) => p(`M${x} ${y + s * .95}L${x - s} ${y - s * .05}V${y - s * .5}L${x - s * .5} ${y - s}L${x} ${y - s * .5}L${x + s * .5} ${y - s}L${x + s} ${y - s * .5}V${y - s * .05}Z`, f);
  const spade = (x, y, s, f) => p(`M${x} ${y - s}L${x + s * .9} ${y + s * .1}V${y + s * .5}H${x + s * .2}L${x + s * .42} ${y + s}H${x - s * .42}L${x - s * .2} ${y + s * .5}H${x - s * .9}V${y + s * .1}Z`, f);
  const card = (x, y, a, f, n, sym) => `<g transform="translate(${x} ${y}) rotate(${a})">${r(-1.2, -1.2, 46.4, 66.4, GD)}${r(0, 0, 44, 64, W)}${t(8, 14, 13, f, n, ' font-weight="500"')}${sym(22, 36, 14, f)}</g>`;
  const disc = (bg, d, lab) => r(0, 0, 100, 100, bg) + c(60, 62, 50, d) + `<g fill="none" stroke="${bg}" stroke-width=".7" opacity=".55">${c(60, 62, 43, 'none')}${c(60, 62, 36.5, 'none')}${c(60, 62, 30, 'none')}</g>` + c(60, 62, 19, lab) + c(60, 62, 3, d) + l('M14 0V44L34 62', W, 4, ' stroke-linejoin="miter"') + p('M28 60l7-7 8 8-7 7z', W);

  const A = {
    // Gezegenin ufku: ızgaralı küre, üstte küçük güneş
    browser: [1, () => r(0, 0, 100, 100, B) + r(14, 13, 17, 17, Y) + c(66, 78, 56, W) + `<g fill="none" stroke="${B}" stroke-width="3.2"><path d="M66 20V136M8 78H124M16 50H116"/><ellipse cx="66" cy="78" rx="28" ry="57.5"/></g>`],
    // Çekmecedeki dosyalar
    files: [0, () => r(0, 0, 100, 100, Y) + p('M16 26L70 14L82 74L28 86Z', P) + p('M24 20H84V80H24Z', W) + r(32, 30, 30, 4, YD) + r(32, 38, 44, 2.5, Y2) + r(32, 44, 38, 2.5, Y2) + p('M0 46H34L42 56H100V100H0Z', YD) + r(12, 72, 34, 14, Y) + r(17, 77.5, 22, 3, YD)],
    // Basılmış bir fotoğraf
    photos: [2, () => r(0, 0, 100, 100, W) + r(8, 8, 84, 68, P) + c(66, 32, 12, Y) + p('M8 62L34 28L58 62L68 50L92 76H8Z', G) + p('M8 76V68L34 52L62 76Z', GD) + r(8, 84, 30, 3, K, ' opacity=".8"')],
    music: [3, () => disc(P, PD, Y)],
    // Duvar takvimi: bugünün günü
    takvim: [3, (d) => r(0, 0, 100, 100, W) + r(0, 0, 100, 24, P2) + r(20, 0, 6, 12, W) + r(74, 0, 6, 12, W) + t(50, 81, 62, K, d.getDate(), ' font-weight="500" letter-spacing="-2"')],
    // Kare duvar saati, o anki zaman
    saatler: [2, (d) => { const m = d.getMinutes() * 6, h = (d.getHours() % 12) * 30 + m / 12; return r(0, 0, 100, 100, G) + r(14, 14, 72, 72, W) + rep(12, (i) => `<rect x="48.7" y="18" width="2.6" height="${i % 3 ? 4 : 8}" fill="${GD}" transform="rotate(${i * 30} 50 50)"/>`) + `<rect x="47" y="31" width="6" height="23" fill="${GD}" transform="rotate(${h} 50 50)"/><rect x="48" y="21" width="4" height="33" fill="${GD}" transform="rotate(${m} 50 50)"/>` + r(46.5, 46.5, 7, 7, P2, ' transform="rotate(45 50 50)"'); }],
    acetalk: [1, () => r(0, 0, 100, 100, W) + '<image href="assets/acetalk.png" x="17" y="17" width="66" height="66"/>'],
    // Dört tuş
    calc: [2, () => r(0, 0, 50, 50, G) + r(50, 0, 50, 50, W) + r(0, 50, 50, 50, W) + r(50, 50, 50, 50, Y) + r(11, 22, 28, 6, W) + r(22, 11, 6, 28, W) + r(61, 22, 28, 6, G) + `<g transform="rotate(45 25 75)">${r(11, 72, 28, 6, G)}${r(22, 61, 6, 28, G)}</g>` + r(61, 66, 28, 6, YD) + r(61, 78, 28, 6, YD)],
    // Çizgili defter
    notes: [0, () => r(0, 0, 100, 100, Y) + rep(6, (i) => r(0, 24 + i * 14, 100, 1.2, Y2)) + r(22, 0, 1.6, 100, P2) + rep(3, (i) => r(31, 13 + i * 21, 12, 12, W) + r(50, 16 + i * 21, [38, 29, 34][i], 6, YD)) + l('M32 18L37 24L47 9M32 39L37 45L47 30', P2, 3.6, ' stroke-linejoin="miter"') + p('M100 72V100H70Z', W) + p('M70 100V72H100Z', Y2)],
    // Belge: daktilodan çıkan sayfa
    writer: [1, () => r(0, 0, 100, 100, B) + r(20, 12, 60, 88, W) + t(33, 39, 24, K, 'A', ' font-weight="500"') + r(46, 22, 26, 3, K) + r(46, 29, 26, 3, K) + r(46, 36, 18, 3, K) + rep(4, (i) => r(28, 48 + i * 8, i === 3 ? 28 : 44, 3, '#9DB4C8')) + r(0, 80, 100, 20, BD) + r(12, 74, 76, 9, W) + r(12, 74, 9, 9, Y) + r(79, 74, 9, 9, Y)],
    // Tablo
    lcalc: [2, () => r(0, 0, 100, 100, G2) + r(0, 0, 100, 18, W) + r(0, 0, 18, 100, W) + `<g stroke="${GD}" stroke-width="1.2">${l('M18 18V100M46 18V100M74 18V100M0 38H100M0 58H100M0 78H100', GD, 1.2)}</g>` + r(46, 38, 28, 20, W) + r(24, 45, 16, 5, W, ' opacity=".9"') + r(24, 65, 10, 5, W, ' opacity=".9"') + r(80, 45, 12, 5, Y) + r(80, 65, 16, 5, Y) + r(52, 45, 16, 5, G) + r(71, 55, 6, 6, Y)],
    // Sunum perdesi
    impress: [3, () => r(0, 0, 100, 100, P) + r(8, 8, 84, 6, PD) + r(14, 14, 72, 50, W) + r(24, 40, 11, 16, B) + r(39, 30, 11, 26, Y) + r(54, 22, 11, 34, G) + l('M50 64V84M50 82L32 100M50 82L68 100', PD, 4)],
    // Karıştırıcı masasındaki sürgüler
    settings: [1, () => r(0, 0, 100, 100, B) + [[18, 58, Y], [39, 24, P], [60, 44, W], [81, 70, G2]].map(([x, y, f]) => r(x - 1.5, 10, 3, 80, BD) + r(x - 8, y - 6, 16, 12, f) + r(x - 8, y - 1, 16, 2, B)).join('')],
    printers: [1, () => r(0, 0, 100, 100, B) + r(26, 0, 48, 40, W) + r(10, 32, 80, 34, BD) + r(76, 40, 6, 6, Y) + r(22, 58, 56, 42, W) + r(30, 68, 9, 24, Y) + r(41, 68, 9, 24, P) + r(52, 68, 9, 24, B) + r(63, 68, 7, 24, K)],
    // Pazar tezgâhı
    store: [0, () => r(0, 0, 100, 100, YD) + rep(5, (i) => p(`M${i * 20} 0H${i * 20 + 20}V32L${i * 20 + 10} 42L${i * 20} 32Z`, i % 2 ? W : P2)) + r(0, 82, 100, 18, Y) + r(12, 60, 22, 22, B) + r(39, 52, 18, 30, G2) + r(62, 64, 26, 18, P) + r(20, 60, 6, 22, W) + r(46, 52, 4, 30, W)],
    camera: [2, () => r(0, 0, 100, 100, K) + r(0, 0, 100, 20, '#2A3138') + r(74, 6, 16, 8, Y) + c(48, 60, 34, '#2A3138') + c(48, 60, 27, W) + c(48, 60, 23, K) + c(48, 60, 14, B) + c(48, 60, 6, BD) + r(37, 47, 8, 8, W)],
    // Telefon ve bilgisayar yan yana
    hone: [2, () => r(0, 0, 100, 100, G) + r(6, 22, 66, 44, GD) + r(11, 27, 56, 34, W) + r(0, 66, 78, 7, GD) + r(60, 36, 30, 54, GD) + r(64, 42, 22, 40, Y) + r(20, 36, 26, 4, G) + r(20, 45, 18, 4, G) + r(70, 50, 10, 4, YD) + r(70, 58, 10, 4, YD)],
    phone: [2, () => r(0, 0, 100, 100, G) + rep(12, (i) => r(17 + (i % 3) * 25, 12 + Math.floor(i / 3) * 20, 16, 13, i === 4 ? Y : i === 10 ? P : W))],
    hava: [1, () => r(0, 0, 100, 100, '#4F9FDC') + c(72, 28, 19, Y) + p('M10 66V54H22V44H34V36H56V46H68V54H80V66Z', W) + `<g transform="skewX(-14)">${[34, 52, 70, 88].map((x, i) => r(x, 73 + (i % 2) * 5, 3.5, 13, BD)).join('')}</g>`],
    // Kalem ve cetvel
    gear: [0, () => r(0, 0, 100, 100, B) + `<g transform="rotate(-45 50 50)">${r(-10, 24, 120, 22, W)}${rep(18, (i) => r(-6 + i * 6.5, 24, 1.4, i % 2 ? 6 : 10, BD))}</g><g transform="rotate(38 50 50)">${r(2, 46, 70, 16, Y)}${r(2, 51.3, 70, 5.4, Y2)}${p('M72 46L92 54L72 62Z', W)}${p('M85 51.200L92 54L85 56.800Z', K)}${r(-8, 46, 10, 16, P)}</g>`],
    // Renk kartelası
    ohmyshell: [3, () => r(0, 0, 100, 100, W) + [[-34, B], [-17, G], [0, Y], [17, P2]].map(([a, f]) => `<g transform="rotate(${a} 50 104)">${r(35, 10, 30, 94, f)}${r(35, 28, 30, 1.6, W)}${r(35, 46, 30, 1.6, W)}${r(35, 64, 30, 1.6, W)}</g>`).join('') + r(46, 88, 8, 8, K)],
    security: [2, () => r(0, 0, 100, 100, GD) + p('M50 10L84 20V52L50 92L16 52V20Z', G2) + p('M50 10L84 20V52L50 92Z', G) + p('M50 24L72 30V49L50 75L28 49V30Z', W) + p('M50 24L72 30V49L50 75Z', '#D9E6DD')],
    sysmon: [1, () => r(0, 0, 100, 100, BD) + rep(9, (i) => { const h = [22, 34, 28, 52, 44, 70, 58, 40, 62][i]; return r(5 + i * 10.3, 92 - h, 7.3, h, i === 5 ? Y : B); }) + r(0, 92, 100, 1.5, W)],
    terminal: [2, () => r(0, 0, 100, 100, K) + p('M14 26L25 26L46 47L25 68L14 68L35 47Z', W) + r(52, 60, 30, 9, Y)],
    install: [0, () => r(0, 0, 100, 100, Y) + r(30, 34, 40, 66, YD) + r(36, 8, 28, 26, W) + r(42, 15, 6, 8, YD) + r(52, 15, 6, 8, YD) + r(44, 54, 12, 12, Y)],
    // Oyunlar
    chess: [2, () => rep(16, (i) => r((i % 4) * 25, Math.floor(i / 4) * 25, 25, 25, (i + Math.floor(i / 4)) % 2 ? G : '#E8E4D8')) + p('M41 12H50V19H57V12H66V19H73V12H82V32H75L78 66H86V82H37V66H45L48 32H41Z', GD) + r(48, 32, 27, 3, '#E8E4D8', ' opacity=".35"') + c(24, 58, 9, W, ` stroke="${GD}" stroke-width="1.6"`) + p('M16 66H32V70H28L31 84H37V93H11V84H17L20 70H16Z', W, ` stroke="${GD}" stroke-width="1.6"`)],
    sudoku: [1, () => r(0, 0, 100, 100, W) + r(33.3, 33.3, 33.4, 33.4, Y) + l('M33.3 0V100M66.7 0V100M0 33.300H100M0 66.700H100', BD, 2) + [[16.6, 26, 5, K], [83.3, 26, 9, B], [50, 59.5, 3, YD], [16.6, 92.5, 8, B], [50, 92.5, 1, K]].map(([x, y, n, f]) => t(x, y, 27, f, n, n === 3 ? ' font-weight="500"' : '')).join('')],
    solitaire: [3, () => r(0, 0, 100, 100, G2) + card(10, 24, -12, K, 'A', spade) + card(47, 18, 9, '#C8324A', 'Q', heart)],
    mines: [0, () => { const o = ['1', '1', '', '', '2', '1', '', '', '', '', '', '', '', '', '', '']; return r(0, 0, 100, 100, YD) + rep(16, (i) => { const x = (i % 4) * 25, y = Math.floor(i / 4) * 25, op = [0, 1, 4, 5, 8].includes(i); return op ? r(x + .8, y + .8, 23.4, 23.4, '#5B4207') : r(x + .8, y + .8, 23.4, 23.4, Y) + r(x + .8, y + 20.7, 23.4, 3.5, Y2); }) + [[37.5, 18.5, 1], [12.5, 43.5, 1], [37.5, 43.5, 3], [12.5, 68.5, 2]].map(([x, y, n]) => t(x, y, 17, n > 1 ? '#FFD34D' : W, n, ' font-weight="500"')).join('') + [[62, 30], [38, 55]].map(([x, y]) => r(x - 1, y, 2.6, 16, YD) + p(`M${x + 1.6} ${y}L${x + 11} ${y + 4.5}L${x + 1.6} ${y + 9}Z`, '#C8324A')).join(''); }],
    // Hama Gear'ın araçları
    fotografine: [3, () => r(0, 0, 100, 100, K) + r(16, 16, 68, 68, P) + p('M16 84V60L40 40L84 84Z', B) + c(64, 36, 9, Y) + l('M8 28V8H28M72 8H92V28M92 72V92H72M28 92H8V72', W, 4)],
    skizze: [3, () => r(0, 0, 100, 100, W) + l('M-4 74C10 30 26 26 28 50S38 84 52 58 70 30 78 44', P2, 9) + `<g transform="rotate(-52 78 44)">${p('M78 44L90 38V50Z', K)}${r(90, 38, 40, 12, Y)}</g>`],
    maksimumi: [1, () => r(0, 0, 100, 100, BD) + p('M50 12L84 31L50 50L16 31Z', W) + p('M16 31L50 50V90L16 70Z', B) + p('M84 31L50 50V90L84 70Z', Y)],
    schnell: [0, () => r(0, 0, 100, 100, '#E8572A') + p('M36 0H64V46H84L50 80L16 46H36Z', W) + r(14, 87, 72, 6, W)],
    // Müzik bölümü
    video: [3, () => r(0, 0, 100, 100, PD) + r(0, 0, 100, 16, K) + r(0, 84, 100, 16, K) + rep(7, (i) => r(4 + i * 14.4, 4.5, 8, 7, W) + r(4 + i * 14.4, 88.5, 8, 7, W)) + r(14, 24, 72, 52, P2) + p('M42 35V65L68 50Z', W)],
    fav: [3, () => r(0, 0, 100, 100, P2) + heart(50, 52, 32, W)],
    klasor: [3, () => disc(P, PD, W)],
  };
  // Kapağı olmayan albüm ve listeler: renkleri adından seçilen plak
  const D = [[P, PD, Y], [B, BD, W], [Y, YD, P], [G, GD, Y], [BD, B, Y], [PD, P, W]];
  const hash = (s) => { let h = 7; for (const ch of String(s)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; };
  const svg = (x) => `<svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${x}</svg>`;
  window.HamaTvArt = {
    has: (id) => id in A, color: (id) => (A[id] ? A[id][0] : null), get: (id, d) => (A[id] ? svg(A[id][1](d || new Date())) : ''),
    disc: (name) => svg(disc(...D[hash(name) % D.length])), discColor: (name) => [3, 1, 0, 2, 1, 3][hash(name) % D.length], ids: Object.keys(A),
  };
})();
