// Bilder für die Bildschirme und Plakate im Modell, alle hier gezeichnet: Landschaften für die erfundenen Spielestudios,
// Bühnenprogramm, Menükarten, Hallenplan. Alles landet in einem einzigen grossen Bild (Atlas) für die Grafikkarte.
// Gezeichnet wird in festen Einheiten: ein grosses Feld ist 1024 x 512, ein kleines 512 x 256.
// Neues Motiv: Funktion in ZEICHNE ergänzen und in den Hallendaten beim Stand als «motif» eintragen.

import { mulberry32, hexToRgb, mixRgb, rgbCss, clamp } from './util.js';

const FONT = 'Nunito, system-ui, sans-serif';
const W = 1024, H = 512;

// Farbe, mit der ein Motiv in die Umgebung leuchtet (Lichthof und Boden davor)
export const LEUCHTFARBE = {
  laterne: [1.0, 0.56, 0.34], fuchs: [1.0, 0.55, 0.3], wolke: [0.45, 0.6, 1.0], mond: [0.62, 0.66, 1.0], stern: [0.42, 0.6, 1.0],
  tiefsee: [0.25, 0.72, 0.95], glut: [1.0, 0.5, 0.25], nebel: [0.55, 0.88, 0.86], polar: [0.35, 0.95, 0.8], wolf: [0.66, 0.5, 1.0],
  zinnober: [1.0, 0.42, 0.45], buehne: [1.0, 0.5, 0.45], turnier: [0.55, 0.65, 1.0], programm: [0.7, 0.6, 1.0], spiel: [0.6, 0.75, 1.0],
  plakat: [0.9, 0.85, 0.9], karte: [0.8, 0.85, 1.0], karte1: [1.0, 0.82, 0.55], karte2: [1.0, 0.82, 0.55], karte3: [1.0, 0.82, 0.55],
  karte4: [1.0, 0.82, 0.55]
};
// Blickpunkt je Motiv (0..1 in der Breite): dort sitzt das Wichtigste, hochkante Bildschirme schneiden dort aus
const BLICK = { laterne: 0.46, fuchs: 0.5, wolke: 0.62, mond: 0.6, stern: 0.4, tiefsee: 0.42, glut: 0.5, nebel: 0.62, polar: 0.5, wolf: 0.4, zinnober: 0.44, buehne: 0.5, turnier: 0.5, programm: 0.3 };
// Aufteilung eines Felds in mehrere Bilder: [Spalten, Zeilen]
const TEILE = { spiel: [4, 2], plakat: [8, 1], karte1: [2, 1], karte2: [2, 1], karte3: [2, 1], karte4: [2, 1] };
const KLEIN = new Set(['karte', 'karte1', 'karte2', 'karte3', 'karte4']);

// ------------------------------------------------------------------ Hilfen

const css = (c, a) => rgbCss(typeof c === 'string' ? hexToRgb(c) : c, a);
function verlauf(g, x0, y0, x1, y1, stufen) { const v = g.createLinearGradient(x0, y0, x1, y1); for (const [t, f] of stufen) v.addColorStop(t, f); return v; }
function himmel(g, stufen, w = W, h = H) { g.fillStyle = verlauf(g, 0, 0, 0, h, stufen); g.fillRect(0, 0, w, h); }
function schein(g, x, y, r, c, a = 1, kern = 0.2) {
  const v = g.createRadialGradient(x, y, 0, x, y, r);
  v.addColorStop(0, css(c, a)); v.addColorStop(kern, css(c, a * 0.55)); v.addColorStop(0.55, css(c, a * 0.16)); v.addColorStop(1, css(c, 0));
  const alt = g.globalCompositeOperation; g.globalCompositeOperation = 'lighter'; g.fillStyle = v; g.fillRect(x - r, y - r, 2 * r, 2 * r); g.globalCompositeOperation = alt;
}
function huegel(g, y, hoehe, seed, farbe, fein = 1, w = W, unten = H) {
  const r = mulberry32(seed), p = [r() * 7, r() * 7, r() * 7, r() * 7];
  g.beginPath(); g.moveTo(0, unten);
  for (let x = 0; x <= w; x += 4) g.lineTo(x, y - hoehe * (0.55 * Math.sin(x * 0.0061 * fein + p[0]) + 0.3 * Math.sin(x * 0.0137 * fein + p[1]) + 0.15 * Math.sin(x * 0.041 * fein + p[2]) + 0.05 * Math.sin(x * 0.11 * fein + p[3])));
  g.lineTo(w, unten); g.closePath(); g.fillStyle = farbe; g.fill();
}
function berge(g, y, hoehe, seed, farbe, schnee, schritt = 70) {
  const r = mulberry32(seed), pts = [];
  for (let x = -schritt; x <= W + schritt; x += schritt * (0.6 + r() * 0.7)) pts.push([x, y - hoehe * (0.35 + 0.65 * r())], [x + schritt * 0.42, y - hoehe * 0.12 * r()]);
  g.beginPath(); g.moveTo(-10, H); g.lineTo(-10, y); for (const [x, yy] of pts) g.lineTo(x, yy); g.lineTo(W + 10, H); g.closePath(); g.fillStyle = farbe; g.fill();
  if (schnee) for (let i = 0; i < pts.length; i += 2) {
    const [x, yy] = pts[i], q = Math.min(46, (y - yy) * 0.45);
    g.beginPath(); g.moveTo(x, yy); g.lineTo(x + q * 0.55, yy + q); g.lineTo(x + q * 0.2, yy + q * 0.72); g.lineTo(x - q * 0.05, yy + q * 1.05); g.lineTo(x - q * 0.3, yy + q * 0.7); g.lineTo(x - q * 0.7, yy + q); g.closePath(); g.fillStyle = schnee; g.fill();
  }
}
function tannen(g, y, n, seed, farbe, gross = 60, w = W) {
  const r = mulberry32(seed); g.fillStyle = farbe;
  for (let i = 0; i < n; i++) {
    const x = r() * w, h = gross * (0.6 + r() * 0.7), b = h * 0.32, yy = y + r() * 14;
    for (let k = 0; k < 3; k++) { const t = k / 3; g.beginPath(); g.moveTo(x, yy - h + h * t * 0.62); g.lineTo(x + b * (0.55 + 0.45 * t), yy - h * (0.52 - 0.36 * t) + 2); g.lineTo(x - b * (0.55 + 0.45 * t), yy - h * (0.52 - 0.36 * t) + 2); g.closePath(); g.fill(); }
    g.fillRect(x - 2, yy - h * 0.2, 4, h * 0.3);
  }
}
function sterne(g, n, seed, bis = 300, w = W) {
  const r = mulberry32(seed);
  for (let i = 0; i < n; i++) { const s = 0.6 + r() * r() * 2.4; g.fillStyle = `rgba(255,${240 + r() * 15 | 0},${225 + r() * 30 | 0},${0.25 + r() * 0.75})`; g.fillRect(r() * w, r() * bis, s, s); }
}
function textZeile(g, s, x, y, px, farbe, gewicht = 900, ausr = 'center') { g.font = `${gewicht} ${px}px ${FONT}`; g.textAlign = ausr; g.textBaseline = 'alphabetic'; g.fillStyle = farbe; g.fillText(s, x, y); }
function polygon(g, pts, farbe) { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fillStyle = farbe; g.fill(); }

// ------------------------------------------------------------------ Motive

const ZEICHNE = {
  // Weg mit Laternen durch ein Tal in der Dämmerung
  laterne(g) {
    himmel(g, [[0, '#1B1238'], [0.38, '#5A2650'], [0.62, '#D4623F'], [0.7, '#F6A65A']]);
    sterne(g, 90, 3, 170); schein(g, 690, 330, 330, '#FFC07A', 0.8);
    huegel(g, 330, 60, 11, '#7A3350'); huegel(g, 366, 52, 23, '#4E2246'); tannen(g, 380, 26, 5, '#38183C', 70); huegel(g, 410, 34, 37, '#2A1233');
    g.beginPath(); g.moveTo(330, 512); g.bezierCurveTo(430, 440, 700, 430, 560, 392); g.bezierCurveTo(500, 372, 620, 356, 668, 340); g.lineTo(676, 342); g.bezierCurveTo(650, 360, 560, 372, 640, 394); g.bezierCurveTo(800, 440, 640, 460, 610, 512); g.closePath();
    g.fillStyle = verlauf(g, 0, 340, 0, 512, [[0, '#E79057'], [1, '#6B3346']]); g.fill();
    for (const [x, y, s] of [[300, 470, 1.7], [690, 470, 1.6], [430, 412, 1.05], [742, 420, 1.0], [520, 380, 0.62], [668, 372, 0.58], [600, 352, 0.36], [664, 344, 0.3]]) {
      g.fillStyle = '#1E0E28'; g.fillRect(x - 2.4 * s, y - 86 * s, 4.8 * s, 88 * s); g.fillRect(x - 2 * s, y - 86 * s, 26 * s, 4 * s);
      polygon(g, [[x + 14 * s, y - 80 * s], [x + 30 * s, y - 80 * s], [x + 33 * s, y - 54 * s], [x + 11 * s, y - 54 * s]], '#FFE2A0'); g.fillStyle = '#1E0E28'; g.fillRect(x + 9 * s, y - 84 * s, 26 * s, 5 * s); g.fillRect(x + 9 * s, y - 55 * s, 26 * s, 4 * s);
      schein(g, x + 22 * s, y - 67 * s, 92 * s, '#FFB255', 0.85, 0.12); schein(g, x + 22 * s, y + 2 * s, 60 * s, '#FF9A40', 0.35);
    }
    // Wanderer mit Umhang
    polygon(g, [[470, 452], [482, 398], [498, 398], [514, 452]], '#170A20'); g.beginPath(); g.arc(490, 390, 11, 0, 7); g.fillStyle = '#170A20'; g.fill(); g.fillRect(511, 408, 3, 34); g.fillRect(498, 412, 16, 4); schein(g, 512, 446, 60, '#FFC870', 1, 0.15);
  },
  // Fuchskopf aus Kupferflächen
  fuchs(g) {
    himmel(g, [[0, '#0E1C26'], [1, '#1B2E36']]);
    g.save(); g.translate(512, 270);
    for (let i = 0; i < 28; i++) { g.rotate(Math.PI * 2 / 28); g.fillStyle = i % 2 ? 'rgba(242,116,75,.13)' : 'rgba(255,190,140,.05)'; g.beginPath(); g.moveTo(0, 0); g.lineTo(-70, -760); g.lineTo(70, -760); g.closePath(); g.fill(); }
    g.restore(); schein(g, 512, 260, 420, '#F2744B', 0.55);
    const P = (l, f) => { polygon(g, l.map(([x, y]) => [512 + x, 262 + y]), f); polygon(g, l.map(([x, y]) => [512 - x, 262 + y]), f[0] === '#' ? css(mixRgb(hexToRgb(f), [0, 0, 0], 0.13)) : f); };
    P([[36, -92], [168, -214], [196, -46]], '#E8683C'); P([[74, -100], [152, -176], [164, -72]], '#3A1C1A');
    P([[0, -104], [36, -92], [196, -46], [120, 10], [0, -10]], '#F58A54'); P([[196, -46], [214, 40], [120, 10]], '#C9502C'); P([[120, 10], [214, 40], [96, 128]], '#FFE9D2'); P([[0, -10], [120, 10], [96, 128], [30, 168], [0, 60]], '#F9A06B');
    P([[0, 60], [30, 168], [0, 196]], '#FFF3E4'); P([[96, 128], [30, 168], [0, 196], [40, 190]], '#F3D7BC'); P([[52, 4], [104, 18], [84, 36], [58, 26]], '#1A0E12'); P([[70, 14], [84, 18], [78, 27]], '#FFD37A');
    polygon(g, [[490, 424], [534, 424], [512, 452]], '#1A0E12'); schein(g, 588, 280, 46, '#FFD37A', 0.6); schein(g, 436, 280, 46, '#FFD37A', 0.6);
  },
  // Gewitter über den Dächern
  wolke(g) {
    himmel(g, [[0, '#0B1436'], [0.6, '#24407E'], [0.85, '#4E77BC']]);
    const r = mulberry32(8); schein(g, 640, 150, 460, '#7FB2FF', 0.5);
    const wolken = (y, n, gr, f) => { g.fillStyle = f; for (let i = 0; i < n; i++) { g.beginPath(); g.arc(r() * 1100 - 40, y + (r() - 0.5) * 46, gr * (0.55 + r() * 0.65), 0, 7); g.fill(); } };
    wolken(70, 30, 86, '#31539B'); wolken(108, 26, 72, '#4570BE'); wolken(142, 22, 56, '#6E99DE'); wolken(168, 20, 36, '#A9C6F4');
    g.strokeStyle = 'rgba(190,215,255,.34)'; g.lineWidth = 2; for (let i = 0; i < 190; i++) { const x = r() * 1100, y = 170 + r() * 300; g.beginPath(); g.moveTo(x, y); g.lineTo(x - 12, y + 42); g.stroke(); }
    polygon(g, [[664, 168], [606, 292], [648, 288], [600, 404], [706, 262], [660, 268], [706, 168]], '#FFF6D6'); schein(g, 650, 290, 260, '#BFD8FF', 0.75, 0.1);
    let x = -10; while (x < W) { const b = 40 + r() * 62, h = 60 + r() * 92, y = 512 - h; g.fillStyle = '#0C1330'; g.fillRect(x, y, b, h); if (r() < 0.6) polygon(g, [[x - 4, y], [x + b / 2, y - 26 - r() * 20], [x + b + 4, y]], '#0C1330'); else g.fillRect(x + b * 0.6, y - 24, 9, 26); g.fillStyle = 'rgba(255,212,130,.92)'; for (let a = x + 8; a < x + b - 10; a += 16) for (let q = y + 12; q < 500; q += 20) if (r() < 0.42) g.fillRect(a, q, 7, 9); x += b + 2; }
  },
  // Kalb vor einem riesigen Mond
  mond(g) {
    himmel(g, [[0, '#0D0F33'], [0.7, '#2B2F78'], [1, '#4A4EA6']]); sterne(g, 210, 21, 420);
    schein(g, 620, 238, 420, '#C8CCFF', 0.65); g.beginPath(); g.arc(620, 238, 186, 0, 7); g.fillStyle = verlauf(g, 480, 80, 760, 400, [[0, '#FFFDF0'], [1, '#C9CBEF']]); g.fill();
    g.fillStyle = 'rgba(150,152,205,.34)'; for (const [x, y, q] of [[560, 170, 34], [690, 160, 22], [664, 250, 44], [548, 270, 26], [720, 292, 20], [606, 336, 30], [596, 218, 12]]) { g.beginPath(); g.arc(x, y, q, 0, 7); g.fill(); }
    huegel(g, 432, 34, 44, '#12133F'); huegel(g, 466, 22, 71, '#0A0B2A');
    g.save(); g.translate(566, 402); g.scale(1.25, 1.25); g.fillStyle = '#0A0B2A';
    g.beginPath(); g.ellipse(0, -44, 50, 25, 0, 0, 7); g.fill(); for (const q of [-38, -26, 26, 38]) g.fillRect(q - 5, -36, 9, 48); g.beginPath(); g.ellipse(58, -72, 22, 16, 0.5, 0, 7); g.fill(); g.fillRect(34, -72, 22, 30);
    g.lineWidth = 5; g.strokeStyle = '#0A0B2A'; g.lineCap = 'round'; g.beginPath(); g.moveTo(52, -88); g.quadraticCurveTo(48, -104, 58, -108); g.moveTo(66, -88); g.quadraticCurveTo(76, -102, 70, -110); g.moveTo(-48, -52); g.quadraticCurveTo(-68, -44, -60, -18); g.stroke(); g.restore();
  },
  // Meteore über einem Planeten
  stern(g) {
    himmel(g, [[0, '#050816'], [0.55, '#0E1D4E'], [1, '#1C3F92']]); sterne(g, 420, 77, 420); schein(g, 250, 120, 300, '#5B7BFF', 0.28); schein(g, 830, 220, 300, '#8E5BFF', 0.22);
    g.save(); g.beginPath(); g.arc(470, 1180, 860, 0, 7); g.fillStyle = verlauf(g, 0, 320, 0, 512, [[0, '#7DB6FF'], [0.1, '#2F63CF'], [1, '#0A1C55']]); g.fill(); g.clip(); g.fillStyle = 'rgba(255,255,255,.12)'; for (let i = 0; i < 9; i++) g.fillRect(-20, 340 + i * 21, 1100, 5 + i); g.restore(); schein(g, 470, 330, 430, '#7DB6FF', 0.5, 0.05);
    const r = mulberry32(19); g.lineCap = 'round';
    for (let i = 0; i < 17; i++) { const x = 90 + r() * 900, y = 20 + r() * 260, l = 80 + r() * 210, d = 2 + r() * 5, ex = x - l * 0.82, ey = y + l * 0.5; g.strokeStyle = verlauf(g, x, y, ex, ey, [[0, 'rgba(255,190,110,0)'], [0.75, 'rgba(255,190,110,.65)'], [1, '#FFF3D2']]); g.lineWidth = d; g.beginPath(); g.moveTo(x, y); g.lineTo(ex, ey); g.stroke(); schein(g, ex, ey, 14 + d * 6, '#FFD48A', 0.95, 0.18); }
    polygon(g, [[372, 262], [470, 236], [420, 262], [470, 288]], '#EAF1FF'); polygon(g, [[372, 262], [440, 257], [440, 267]], '#7A92C8'); schein(g, 474, 262, 50, '#7DB6FF', 0.9);
  },
  // Quallen im Lichtschacht
  tiefsee(g) {
    himmel(g, [[0, '#1E8FC4'], [0.35, '#0D4E86'], [1, '#04142F']]); const r = mulberry32(31);
    g.save(); g.globalCompositeOperation = 'lighter'; for (let i = 0; i < 9; i++) { const x = 60 + i * 118 + r() * 40; g.fillStyle = verlauf(g, 0, 0, 0, 430, [[0, 'rgba(150,230,255,.20)'], [1, 'rgba(150,230,255,0)']]); polygon(g, [[x, 0], [x + 46, 0], [x + 150 + r() * 60, 460], [x - 40 + r() * 40, 460]], g.fillStyle); } g.restore();
    const qualle = (x, y, s, f) => { schein(g, x, y, 170 * s, f, 0.75, 0.16); g.fillStyle = css(mixRgb(hexToRgb(f), [1, 1, 1], 0.45), 0.86); g.beginPath(); g.moveTo(x - 62 * s, y + 10 * s); g.bezierCurveTo(x - 62 * s, y - 72 * s, x + 62 * s, y - 72 * s, x + 62 * s, y + 10 * s); for (let k = 5; k >= 0; k--) g.quadraticCurveTo(x + (k * 20.7 - 51.5) * s, y + 24 * s, x + (k * 20.7 - 62) * s, y + 10 * s); g.fill(); g.lineCap = 'round'; for (let k = 0; k < 7; k++) { const a = x + (k - 3) * 15 * s; g.strokeStyle = css(mixRgb(hexToRgb(f), [1, 1, 1], 0.3), 0.6); g.lineWidth = (k % 2 ? 3 : 6) * s; g.beginPath(); g.moveTo(a, y + 12 * s); g.bezierCurveTo(a + 22 * s, y + 70 * s, a - 26 * s, y + 110 * s, a + 10 * s, y + (150 + 30 * (k % 3)) * s); g.stroke(); } };
    qualle(430, 214, 1.25, '#4FE3E6'); qualle(706, 156, 0.72, '#B08CFF'); qualle(214, 150, 0.56, '#FF9AC2'); qualle(880, 292, 0.5, '#4FE3E6');
    g.fillStyle = 'rgba(210,245,255,.5)'; for (let i = 0; i < 80; i++) { g.beginPath(); g.arc(r() * W, r() * 460, 1 + r() * 4, 0, 7); g.fill(); }
    huegel(g, 474, 30, 3, '#031027', 2.4); g.strokeStyle = '#031027'; g.lineWidth = 9; g.lineCap = 'round'; for (let i = 0; i < 26; i++) { const x = r() * W, h = 34 + r() * 74; g.beginPath(); g.moveTo(x, 500); g.quadraticCurveTo(x + 16, 480 - h * 0.5, x + (r() - 0.5) * 30, 486 - h); g.stroke(); }
  },
  // Glut im Nest
  glut(g) {
    himmel(g, [[0, '#0B0F28'], [0.6, '#1B1B3E'], [1, '#2A1424']]); schein(g, 512, 300, 520, '#FF6A2A', 0.6); const r = mulberry32(52); g.lineCap = 'round';
    const zweige = (n, hinten) => { for (let i = 0; i < n; i++) { const a = hinten ? Math.PI + r() * Math.PI : r() * Math.PI, x = 512 + Math.cos(a) * (150 + r() * 60), y = 336 + Math.sin(a) * (hinten ? 26 : 74) + (hinten ? -8 : 20); g.strokeStyle = r() < 0.4 ? '#6B2C22' : r() < 0.6 ? '#2B1420' : '#4A1E22'; g.lineWidth = 5 + r() * 8; const d = (r() - 0.5) * 60; g.beginPath(); g.moveTo(x - 120, y + d * 0.3 - 8); g.quadraticCurveTo(x, y + 46 + d, x + 120, y - d * 0.3 - 10); g.stroke(); } };
    zweige(24, true); g.beginPath(); g.ellipse(512, 272, 92, 116, 0, 0, 7); const v = g.createRadialGradient(492, 236, 8, 512, 276, 128); v.addColorStop(0, '#FFF8DC'); v.addColorStop(0.35, '#FFC65C'); v.addColorStop(0.75, '#FF6A2A'); v.addColorStop(1, '#8E2414'); g.fillStyle = v; g.fill();
    g.strokeStyle = '#7A1D12'; g.lineWidth = 4; g.beginPath(); g.moveTo(452, 214); g.lineTo(486, 250); g.lineTo(474, 292); g.lineTo(516, 322); g.moveTo(486, 250); g.lineTo(536, 232); g.lineTo(568, 262); g.moveTo(536, 232); g.lineTo(544, 188); g.stroke(); zweige(40, false); schein(g, 512, 280, 300, '#FFA040', 0.65, 0.1);
    for (let i = 0; i < 120; i++) { const x = 512 + (r() - 0.5) * 560 * (0.3 + r()), y = 300 - r() * 290, s = 1 + r() * 3; g.fillStyle = `rgba(255,${150 + r() * 90 | 0},80,${0.35 + r() * 0.6})`; g.fillRect(x, y, s, s * (1 + r() * 2)); }
  },
  // Leuchtturm im Nebel
  nebel(g) {
    himmel(g, [[0, '#0E2A3A'], [0.55, '#2C6370'], [0.8, '#7FB4B2']]); const r = mulberry32(61);
    berge(g, 330, 120, 9, '#23525F', null, 120); huegel(g, 360, 40, 12, '#1A4450');
    g.save(); g.globalCompositeOperation = 'lighter'; polygon(g, [[648, 132], [-60, 20], [-60, 214]], verlauf(g, 648, 0, -60, 0, [[0, 'rgba(255,244,200,.75)'], [1, 'rgba(255,244,200,0)']])); polygon(g, [[648, 132], [1100, 60], [1100, 226]], verlauf(g, 648, 0, 1100, 0, [[0, 'rgba(255,244,200,.62)'], [1, 'rgba(255,244,200,.05)']])); g.restore();
    polygon(g, [[430, 512], [520, 404], [596, 372], [708, 366], [800, 416], [870, 512]], '#0C2A34'); polygon(g, [[608, 374], [624, 158], [672, 158], [690, 374]], '#EAF2EC'); polygon(g, [[612, 318], [616, 262], [680, 262], [684, 318]], '#C8463C'); polygon(g, [[619, 220], [622, 184], [675, 184], [677, 220]], '#C8463C'); g.fillStyle = '#0C2A34'; g.fillRect(612, 150, 72, 9); g.fillRect(620, 106, 56, 7); polygon(g, [[616, 108], [648, 78], [680, 108]], '#C8463C'); g.fillStyle = '#FFF6CF'; g.fillRect(626, 113, 44, 37); schein(g, 648, 132, 190, '#FFF0B8', 1, 0.1);
    for (let i = 0; i < 7; i++) { const y = 340 + i * 26; g.fillStyle = verlauf(g, 0, y - 34, 0, y + 34, [[0, 'rgba(200,232,228,0)'], [0.5, `rgba(200,232,228,${0.13 + i * 0.035})`], [1, 'rgba(200,232,228,0)']]); g.beginPath(); g.ellipse(200 + r() * 640, y, 520 + r() * 200, 34, 0, 0, 7); g.fill(); }
    g.strokeStyle = 'rgba(240,250,245,.75)'; g.lineWidth = 3; for (const [x, y, s] of [[300, 150, 1], [350, 128, 0.7], [260, 118, 0.6]]) { g.beginPath(); g.moveTo(x - 16 * s, y); g.quadraticCurveTo(x - 7 * s, y - 11 * s, x, y); g.quadraticCurveTo(x + 7 * s, y - 11 * s, x + 16 * s, y); g.stroke(); }
  },
  // Polarlicht über Eisbergen
  polar(g) {
    himmel(g, [[0, '#04122A'], [0.6, '#0A3A4E'], [1, '#0F5C66']]); sterne(g, 260, 90, 300);
    g.save(); g.globalCompositeOperation = 'lighter';
    for (const [y0, amp, f, f2, h, s] of [[214, 46, '#3BF2B0', '#2A8CFF', 190, 1], [168, 34, '#4FE3E6', '#A06BFF', 150, 5], [250, 28, '#8CFFB8', '#2EC9C2', 120, 9]]) for (let x = -10; x < W + 10; x += 5) { const y = y0 + amp * Math.sin(x * 0.0072 + s) + amp * 0.5 * Math.sin(x * 0.019 + s * 2), hh = h * (0.55 + 0.45 * Math.sin(x * 0.027 + s * 3) * Math.sin(x * 0.011)), a = 0.16 + 0.12 * Math.sin(x * 0.05 + s); g.fillStyle = verlauf(g, 0, y - hh, 0, y + 14, [[0, css(f2, 0)], [0.5, css(f2, a * 0.8)], [0.9, css(f, a * 2.0)], [1, css(f, 0)]]); g.fillRect(x, y - hh, 6, hh + 14); }
    g.restore(); berge(g, 402, 172, 14, '#0B3446', '#CFF6EE', 150); berge(g, 424, 96, 40, '#062331', '#7FD6CF', 96);
    g.fillStyle = verlauf(g, 0, 420, 0, 512, [[0, '#1C7F86'], [1, '#04202E']]); g.fillRect(0, 422, W, 90); g.fillStyle = 'rgba(190,255,235,.35)'; const r = mulberry32(3); for (let i = 0; i < 70; i++) g.fillRect(r() * W, 426 + r() * 80, 20 + r() * 80, 2);
    polygon(g, [[470, 424], [506, 372], [548, 424]], '#FF9B52'); polygon(g, [[506, 372], [522, 424], [498, 424]], '#5A2414'); schein(g, 508, 408, 120, '#FFB060', 0.8, 0.14);
  },
  // Wolf auf dem Felsen
  wolf(g) {
    himmel(g, [[0, '#120A30'], [0.6, '#3A2270'], [1, '#7A4AB8']]); sterne(g, 300, 41, 420);
    g.save(); g.translate(560, 170); g.rotate(-0.42); for (let i = 0; i < 9; i++) schein(g, (i - 4) * 130, (i % 2) * 22, 150, i % 2 ? '#C9A6FF' : '#FFB8E0', 0.2); g.restore();
    berge(g, 420, 130, 77, '#2A1858', null, 130); tannen(g, 452, 46, 13, '#1A0E3C', 92); polygon(g, [[210, 512], [300, 392], [372, 360], [486, 352], [540, 400], [640, 512]], '#0C0622');
    g.save(); g.translate(408, 354); g.scale(1.28, 1.28); polygon(g, [[-58, 0], [-54, -34], [-60, -58], [-40, -74], [4, -80], [20, -100], [26, -128], [46, -164], [50, -150], [58, -148], [56, -132], [50, -112], [42, -92], [38, -64], [34, -40], [36, 0], [24, 0], [22, -34], [0, -40], [-22, -38], [-34, -22], [-36, 0], [-48, 0], [-46, -20]], '#0C0622'); polygon(g, [[-58, -56], [-84, -42], [-92, -14], [-80, -22], [-66, -40]], '#0C0622'); g.restore(); schein(g, 470, 150, 170, '#E9D4FF', 0.45);
  },
  // Karawane in der roten Ebene
  zinnober(g) {
    himmel(g, [[0, '#3A1150'], [0.45, '#B22F6A'], [0.72, '#FF7A4E'], [0.8, '#FFC27A']]); schein(g, 440, 300, 420, '#FFD08A', 0.7); g.beginPath(); g.arc(440, 292, 112, 0, 7); g.fillStyle = verlauf(g, 0, 180, 0, 410, [[0, '#FFF0C4'], [1, '#FF8A52']]); g.fill();
    const tafel = (x, y, b, h, f) => polygon(g, [[x, y], [x + b * 0.1, y - h], [x + b * 0.34, y - h * 1.03], [x + b * 0.42, y - h * 0.84], [x + b * 0.72, y - h * 0.88], [x + b * 0.86, y - h * 0.4], [x + b, y]], f);
    tafel(-60, 412, 330, 170, '#A82C5C'); tafel(640, 412, 420, 214, '#9A2658'); huegel(g, 412, 12, 5, '#8E2454'); tafel(150, 452, 220, 92, '#6A1A4A'); tafel(820, 460, 300, 150, '#5C1646'); huegel(g, 452, 16, 9, '#561443'); huegel(g, 482, 12, 15, '#360B32');
    g.fillStyle = '#360B32'; for (let i = 0; i < 6; i++) { const x = 392 + i * 46, y = 454 - Math.sin(i * 0.9) * 5; g.beginPath(); g.ellipse(x, y - 24, 15, 8, 0, 0, 7); g.fill(); g.beginPath(); g.ellipse(x - 2, y - 33, 6, 6, 0, 0, 7); g.fill(); for (const q of [-10, -4, 6, 11]) g.fillRect(x + q, y - 22, 2.6, 24); g.fillRect(x + 12, y - 42, 3, 20); g.fillRect(x + 12, y - 43, 9, 5); }
  },
  // Schriftbild der Hauptbühne
  buehne(g, o) {
    himmel(g, [[0, '#240B2E'], [1, '#7A1F3A']]); g.save(); g.translate(512, 560); for (let i = 0; i < 22; i++) { const a = -Math.PI + (i + 0.5) * Math.PI / 22; g.fillStyle = i % 2 ? 'rgba(255,120,95,.42)' : 'rgba(255,190,110,.16)'; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a - 0.06) * 900, Math.sin(a - 0.06) * 900); g.lineTo(Math.cos(a + 0.06) * 900, Math.sin(a + 0.06) * 900); g.closePath(); g.fill(); } g.restore();
    schein(g, 512, 470, 520, '#FF8A5C', 0.7); const [a, b] = (o.messe || 'Spielfeld 2026').split(/\s+(?=\d)/);
    g.save(); g.shadowColor = 'rgba(60,0,20,.6)'; g.shadowBlur = 20; textZeile(g, a, 512, 286, a.length > 10 ? 128 : 176, '#FFF6E6'); g.restore(); if (b) textZeile(g, b, 512, 372, 78, '#FFC36B'); textZeile(g, 'Hauptbühne', 512, 176 - 62, 34, 'rgba(255,240,220,.85)', 800);
  },
  // Anzeigetafel eines Turniers
  turnier(g) {
    himmel(g, [[0, '#0B0F2E'], [1, '#232A66']]); polygon(g, [[0, 0], [470, 0], [390, 512], [0, 512]], '#8E2A3E'); polygon(g, [[554, 0], [1024, 0], [1024, 512], [634, 512]], '#23479E'); schein(g, 230, 260, 320, '#FF7A66', 0.5); schein(g, 800, 260, 320, '#6FA8FF', 0.5);
    textZeile(g, 'Team Nord', 214, 206, 58, '#FFF6E6'); textZeile(g, 'Team Süd', 812, 206, 58, '#FFF6E6'); textZeile(g, '2', 214, 372, 168, '#FFF6E6'); textZeile(g, '1', 812, 372, 168, '#FFF6E6'); textZeile(g, 'Final', 512, 240, 56, '#FFC36B'); textZeile(g, '18:42', 512, 314, 66, '#FFF6E6'); g.fillStyle = 'rgba(255,255,255,.4)'; g.fillRect(452, 340, 120, 6);
  },
  // Programm der kleinen Bühne
  programm(g) {
    himmel(g, [[0, '#1C1240'], [1, '#3B2478']]); schein(g, 900, 80, 420, '#A47CFF', 0.5); textZeile(g, 'Heute auf der kleinen Bühne', 80, 122, 50, '#FFF6E6', 900, 'left');
    [['10:30', 'Figuren von Hand bemalen'], ['12:00', 'Wie ein Brettspiel entsteht'], ['14:00', 'Musik für Spiele'], ['16:00', 'Fragerunde mit vier Studios'], ['17:30', 'Kostümwettbewerb']].forEach(([z, t], i) => { const y = 192 + i * 58; if (i === 3) { g.fillStyle = 'rgba(255,195,107,.2)'; g.fillRect(60, y - 42, 880, 56); } textZeile(g, z, 80, y, 40, '#FFC36B', 900, 'left'); textZeile(g, t, 226, y, 40, '#F1E9FF', 700, 'left'); });
  },
  // Acht Spielszenen für die Bildschirme der Spielinseln
  spiel(g) {
    const r = mulberry32(7), feld = (i, f) => { g.save(); g.translate((i % 4) * 256, Math.floor(i / 4) * 256); g.beginPath(); g.rect(0, 0, 256, 256); g.clip(); f(); g.fillStyle = 'rgba(255,255,255,.85)'; g.fillRect(12, 54, 64, 7); g.fillStyle = '#FF6F61'; g.fillRect(12, 54, 20 + r() * 40, 7); g.beginPath(); g.arc(230, 72, 15, 0, 7); g.fillStyle = 'rgba(10,14,40,.6)'; g.fill(); g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 2; g.stroke(); g.restore(); };
    const hi = (a, b) => himmel(g, [[0, a], [1, b]], 256, 256);
    feld(0, () => { hi('#79C8FF', '#D9F3FF'); huegel(g, 150, 26, 3, '#78C27A', 3, 256, 256); huegel(g, 186, 14, 8, '#4C9A58', 3, 256, 256); g.fillStyle = '#8A5A34'; for (const [x, y, b] of [[30, 150, 60], [120, 120, 50], [190, 146, 50]]) { g.fillRect(x, y, b, 12); g.fillStyle = '#5DB35A'; g.fillRect(x, y - 5, b, 6); g.fillStyle = '#8A5A34'; } g.fillStyle = '#E8443C'; g.fillRect(134, 92, 16, 22); g.fillStyle = '#FFD75A'; for (const x of [44, 62, 206]) { g.beginPath(); g.arc(x, 132, 6, 0, 7); g.fill(); } });
    feld(1, () => { hi('#FF8F66', '#5A2B72'); polygon(g, [[108, 126], [148, 126], [270, 256], [-14, 256]], '#2E2A3E'); g.fillStyle = '#FFE8B0'; for (const [y, b, h] of [[140, 3, 12], [164, 6, 18], [198, 10, 28]]) g.fillRect(128 - b / 2, y, b, h); polygon(g, [[96, 206], [160, 206], [172, 236], [84, 236]], '#E23A4E'); g.fillStyle = '#141626'; g.fillRect(86, 230, 20, 12); g.fillRect(150, 230, 20, 12); g.fillRect(104, 210, 48, 11); huegel(g, 126, 12, 4, '#6B2F6E', 4, 256, 130); });
    feld(2, () => { hi('#263B2A', '#18261D'); for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const a = 128 + (x - y) * 20, q = 76 + (x + y) * 10; polygon(g, [[a, q], [a + 20, q + 10], [a, q + 20], [a - 20, q + 10]], ['#4F7F4A', '#5C9156', '#41703F', '#A08A52'][Math.floor(r() * 3.3)]); if (r() < 0.2) { polygon(g, [[a - 8, q + 10], [a, q - 12], [a + 8, q + 10]], '#B9473A'); g.fillStyle = '#E9DDBE'; g.fillRect(a - 7, q + 8, 14, 7); } } });
    feld(3, () => { hi('#150F33', '#41277A'); for (let i = 0; i < 40; i++) { g.fillStyle = ['#FF6F9F', '#6FE3FF', '#FFD75A', '#8CFF9A'][i % 4]; const x = 40 + (i % 8) * 24, y = 82 + Math.floor(i / 8) * 24; if (r() < 0.8) g.fillRect(x, y, 20, 20); } });
    feld(4, () => { hi('#0A1024', '#1B2B5A'); sterne(g, 60, 4, 256, 256); polygon(g, [[128, 150], [104, 206], [128, 194], [152, 206]], '#DDE8FF'); schein(g, 128, 208, 40, '#6FB0FF', 1); g.fillStyle = '#FFB05A'; for (const [x, y] of [[70, 96], [110, 82], [150, 90], [190, 104]]) polygon(g, [[x, y], [x + 18, y], [x + 9, y + 16]], '#FF7B5C'); g.fillStyle = '#FFF2B0'; g.fillRect(126, 100, 4, 34); });
    feld(5, () => { hi('#BFE3D0', '#6FA98C'); g.fillStyle = '#4A8468'; for (let i = 0; i < 9; i++) { g.beginPath(); g.arc(r() * 256, 120 + r() * 120, 14 + r() * 18, 0, 7); g.fill(); } g.fillStyle = '#F6E9C8'; g.fillRect(92, 128, 70, 46); polygon(g, [[82, 130], [127, 96], [172, 130]], '#C8573E'); g.fillStyle = '#6A4630'; g.fillRect(120, 148, 16, 26); });
    feld(6, () => { hi('#2A0E16', '#7A1F22'); schein(g, 190, 140, 120, '#FF8A3A', 0.9); polygon(g, [[150, 200], [168, 110], [204, 92], [232, 128], [226, 200]], '#1C0A10'); g.fillStyle = '#FFD75A'; g.fillRect(180, 124, 8, 5); g.fillRect(202, 124, 8, 5); polygon(g, [[52, 200], [58, 150], [76, 150], [82, 200]], '#D8DDEB'); g.fillStyle = '#E8ECF6'; g.fillRect(80, 132, 4, 44); });
    feld(7, () => { hi('#0E2A3A', '#1C5A66'); g.strokeStyle = 'rgba(120,240,230,.5)'; g.lineWidth = 2; for (let i = 0; i < 7; i++) { g.beginPath(); g.moveTo(0, 90 + i * 26); g.lineTo(256, 90 + i * 26); g.moveTo(20 + i * 36, 80); g.lineTo(20 + i * 36, 256); g.stroke(); } for (const [x, y, f] of [[74, 142, '#FF6F61'], [146, 194, '#FFD75A'], [182, 116, '#6FE3FF']]) { g.beginPath(); g.arc(x, y, 11, 0, 7); g.fillStyle = f; g.fill(); schein(g, x, y, 34, f, 0.8); } });
  },
  // Acht hohe Plakate für Kleinstände und Stelen
  plakat(g) {
    const P = (i, f) => { g.save(); g.translate(i * 128, 0); g.beginPath(); g.rect(0, 0, 128, 512); g.clip(); f(); g.restore(); };
    const hi = (a, b) => himmel(g, [[0, a], [1, b]], 128, 512), kreis = (x, y, q, f) => { g.beginPath(); g.arc(x, y, q, 0, 7); g.fillStyle = f; g.fill(); };
    P(0, () => { hi('#2C5FA8', '#12264E'); polygon(g, [[64, 150], [116, 236], [64, 214], [12, 236]], '#F7F3E8'); polygon(g, [[64, 214], [116, 236], [80, 300]], '#D9D2BE'); polygon(g, [[64, 214], [12, 236], [48, 300]], '#BDB59F'); polygon(g, [[48, 300], [80, 300], [64, 360]], '#F7F3E8'); });
    P(1, () => { hi('#F0A45C', '#7B3B6E'); g.fillStyle = '#2A1B3F'; for (let i = 0; i < 4; i++) { g.fillRect(8 + i * 30, 236 - (i % 2) * 40, 24, 300); for (let k = 0; k < 3; k++) g.fillRect(8 + i * 30 + k * 9, 226 - (i % 2) * 40, 6, 12); } kreis(90, 150, 24, '#FFE6B0'); });
    P(2, () => { hi('#103A3C', '#061718'); for (let i = 0; i < 9; i++) schein(g, 14 + (i * 47) % 104, 170 + (i * 71) % 190, 34, '#8CFFB8', 0.9, 0.12); g.strokeStyle = '#04100F'; g.lineWidth = 6; for (let i = 0; i < 8; i++) { g.beginPath(); g.moveTo(i * 18, 512); g.quadraticCurveTo(i * 18 + 14, 420, i * 18 - 6 + i * 2, 330 + (i % 3) * 24); g.stroke(); } });
    P(3, () => { hi('#E9DCC6', '#B9A98C'); for (const [y, b, f] of [[346, 50, '#6F7788'], [312, 40, '#9AA3B3'], [284, 30, '#C96F4F'], [260, 22, '#58606F'], [242, 14, '#E2B765']]) { g.fillStyle = f; g.beginPath(); g.ellipse(64, y, b, 18, 0, 0, 7); g.fill(); } });
    P(4, () => { hi('#3A3358', '#17142B'); polygon(g, [[24, 270], [70, 216], [108, 240], [92, 262], [112, 300], [70, 286], [40, 330], [48, 288]], '#0A0A16'); g.fillStyle = '#F3E8CF'; g.fillRect(70, 296, 34, 24); g.strokeStyle = '#B3403A'; g.lineWidth = 3; g.beginPath(); g.moveTo(70, 296); g.lineTo(87, 310); g.lineTo(104, 296); g.stroke(); kreis(78, 238, 3.5, '#FFD37A'); });
    P(5, () => { hi('#0F3B2E', '#04140F'); for (const x of [18, 54, 92, 118]) { g.fillStyle = '#07261C'; g.fillRect(x - 6, 120, 12, 400); } for (const [x, y, q] of [[36, 330, 40], [78, 290, 54], [108, 356, 34]]) { schein(g, x, y, q * 1.6, '#D6FF8C', 0.9, 0.1); kreis(x, y, 6, '#F6FFD8'); } });
    P(6, () => { hi('#7FB9B4', '#2C6A70'); polygon(g, [[20, 300], [76, 232], [112, 246], [80, 262], [70, 312]], '#1E8FA8'); polygon(g, [[40, 296], [70, 262], [74, 300]], '#F08A3C'); polygon(g, [[108, 244], [128, 240], [110, 252]], '#22313A'); kreis(96, 246, 3.5, '#0E1A20'); });
    P(7, () => { hi('#FF7A66', '#7C2458'); g.save(); g.translate(64, 262); for (let i = 0; i < 8; i++) { g.rotate(Math.PI / 4); g.fillStyle = i % 2 ? '#FFE0A8' : '#FFB26B'; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 50, -0.39, 0.39); g.closePath(); g.fill(); } g.restore(); kreis(64, 262, 14, '#7C2458'); g.fillStyle = '#FFF2DE'; g.fillRect(60, 312, 8, 40); });
  },
  karte1: (g) => menue(g, ['Vom Grill', ['Burger mit Pommes', 'Bratwurst mit Bürli', 'Pouletspiess', 'Gemüsespiess']], ['Dazu', ['Pommes', 'Cola und Citro', 'Wasser', 'Eistee']]),
  karte2: (g) => menue(g, ['Nudeln', ['Rahm und Pilze', 'Tomate, Basilikum', 'Erdnuss, scharf', 'Kinderportion']], ['Getränke', ['Wasser', 'Eistee', 'Süssmost', 'Bier']]),
  karte3: (g) => menue(g, ['Kaffee', ['Espresso', 'Kaffee crème', 'Cappuccino', 'Heisse Schoggi']], ['Dazu', ['Gipfeli', 'Nussgipfel', 'Rüeblitorte', 'Sandwich']]),
  karte4: (g) => menue(g, ['Waffeln', ['Zucker und Zimt', 'Beeren und Rahm', 'Schoggi', 'Apfelmus']], ['Getränke', ['Punsch', 'Heisse Schoggi', 'Tee', 'Wasser']]),
  // Hallenplan für die Infopunkte: aus den Daten gezeichnet
  karte(g, o) {
    g.fillStyle = '#F1E8D3'; g.fillRect(0, 0, 512, 256); const m = o.model; if (!m) return; const s = Math.min(330 / m.size.w, 216 / m.size.d), x0 = 26, z0 = (256 - m.size.d * s) / 2;
    g.fillStyle = '#FFFDF6'; g.fillRect(x0, z0, m.size.w * s, m.size.d * s); for (const b of m.booths) for (const r of b.rects) { g.fillStyle = b.color; g.fillRect(x0 + r.x * s, z0 + r.z * s, r.w * s, r.d * s); } g.strokeStyle = '#27304A'; g.lineWidth = 3; g.strokeRect(x0, z0, m.size.w * s, m.size.d * s);
    const x = x0 + m.size.w * s + 20; textZeile(g, m.title, x, 72, 28, '#27304A', 900, 'left'); textZeile(g, 'Stand suchen', x, 108, 18, '#4F566B', 700, 'left'); g.fillStyle = '#FF9A3D'; g.beginPath(); g.arc(x + 14, 146, 12, 0, 7); g.fill(); textZeile(g, 'Du bist hier', x + 34, 152, 18, '#27304A', 800, 'left');
  }
};

function menue(g, a, b) {
  [a, b].forEach(([titel, zeilen], i) => {
    g.save(); g.translate(i * 256, 0); g.fillStyle = '#17120F'; g.fillRect(0, 0, 256, 256); schein(g, 128, 20, 200, '#FFB05A', 0.25);
    textZeile(g, titel, 128, 74, 30, '#FFC36B', 900); zeilen.forEach((t, k) => textZeile(g, t, 128, 114 + k * 32, 21, '#FFF3E0', 700)); g.restore();
  });
}

// ------------------------------------------------------------------ Atlas

// Zeichnet alle Motive, die in der Halle vorkommen. feld = Breite eines grossen Felds in Bildpunkten.
export function motivAtlas(model, feld) {
  const namen = new Set();
  for (const b of model.booths) for (const q of b.screens) { const n = q.motif.replace(/2$/, ''); namen.add(ZEICHNE[q.motif] ? q.motif : ZEICHNE[n] ? n : 'plakat'); }
  const gross = [...namen].filter((n) => !KLEIN.has(n)), klein = [...namen].filter((n) => KLEIN.has(n));
  const felder = gross.length + Math.ceil(klein.length / 4), spalten = Math.min(4, Math.max(1, felder)), zeilen = Math.max(1, Math.ceil(felder / spalten));
  const fw = Math.round(feld), fh = Math.round(feld / 2);
  const canvas = document.createElement('canvas'); canvas.width = fw * spalten; canvas.height = fh * zeilen;
  const g = canvas.getContext('2d'), orte = new Map(), auftraege = [];
  const o = { model, messe: model.event?.name || '' };
  gross.forEach((n, i) => { const x = (i % spalten) * fw, y = Math.floor(i / spalten) * fh; orte.set(n, [x, y, fw, fh]); auftraege.push([n, x, y, fw, fh, W, H]); });
  klein.forEach((n, i) => { const f = gross.length + Math.floor(i / 4), q = i % 4, x = (f % spalten) * fw + (q % 2) * fw / 2, y = Math.floor(f / spalten) * fh + Math.floor(q / 2) * fh / 2; orte.set(n, [x, y, fw / 2, fh / 2]); auftraege.push([n, x, y, fw / 2, fh / 2, 512, 256]); });
  g.fillStyle = '#0B0E24'; g.fillRect(0, 0, canvas.width, canvas.height);
  let naechstes = 0;
  return {
    canvas,
    // ein Motiv zeichnen, solange es noch welche gibt (so ruckelt nichts beim Start)
    schritt() {
      if (naechstes >= auftraege.length) return false;
      const [n, x, y, w, h, ew, eh] = auftraege[naechstes++];
      g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); g.scale(w / ew, h / eh); ZEICHNE[n](g, o); g.restore();
      return naechstes < auftraege.length;
    },
    // Ausschnitt für einen Bildschirm: passt das Motiv formatfüllend ein und sagt, wie weit es schwenken darf
    ausschnitt(q) {
      const eigen = ZEICHNE[q.motif] ? q.motif : null, basis = eigen || (ZEICHNE[q.motif.replace(/2$/, '')] ? q.motif.replace(/2$/, '') : 'plakat');
      let [x, y, w, h] = orte.get(basis) || [0, 0, fw, fh];
      const t = TEILE[basis];
      if (t) { const n = t[0] * t[1], i = (q.teil ?? Math.floor(q.seed * 997)) % n; x += (i % t[0]) * w / t[0]; y += Math.floor(i / t[0]) * h / t[1]; w /= t[0]; h /= t[1]; }
      const soll = q.w / q.h, ist = w / h, rand = 1.5;
      let bw = w - 2 * rand, bh = h - 2 * rand, px = 0, py = 0, cx = x + w / 2, cy = y + h / 2;
      if (soll > ist) { bh = bw / soll; py = Math.max(0, (h - 2 * rand - bh) / 2) * 0.5; } else { const alt = bw; bw = bh * soll; px = Math.max(0, (alt - bw) / 2); if (!t) { const f = BLICK[basis] ?? 0.5; cx = clamp(x + w * f + (q.seite ? q.seite * w * 0.16 : 0), x + rand + bw / 2, x + w - rand - bw / 2); px = Math.min(cx - bw / 2 - x - rand, x + w - rand - cx - bw / 2) * 0.35; } }
      const CW = canvas.width, CH = canvas.height;
      return { u0: (cx - bw / 2) / CW, v0: (cy - bh / 2) / CH, u1: (cx + bw / 2) / CW, v1: (cy + bh / 2) / CH, px: Math.max(0, px) / CW, py: py / CH, c: LEUCHTFARBE[basis] || [0.8, 0.85, 1] };
    }
  };
}
export { ZEICHNE };
