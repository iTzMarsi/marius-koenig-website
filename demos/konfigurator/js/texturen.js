// Prozedurale Texturen auf 2D-Canvas. Es werden keine Bilddateien geladen.
// Dieselbe Funktion zeichnet das Holz für die 3D-Ansicht und für die Musterstreifen in den Optionen.

export function zufall(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Farben und Charakter der vier Hölzer. ring: Abstand der Jahrringe in Millimetern
export const HOLZARTEN = {
  fichte: { grund: '#DDC79D', dunkel: '#AD8B58', hell: '#EBDCBB', aeste: 5, kontrast: 0.62, ring: 6.4, faser: 0.8, poren: false, nr: 1 },
  douglasie: { grund: '#C99B78', dunkel: '#8E5638', hell: '#DDBB9A', aeste: 2, kontrast: 0.95, ring: 7.2, faser: 0.9, poren: false, nr: 2 },
  laerche: { grund: '#BF956A', dunkel: '#815434', hell: '#D5B48E', aeste: 3, kontrast: 0.9, ring: 5.2, faser: 1, poren: false, nr: 3 },
  eiche: { grund: '#A98A66', dunkel: '#6B543A', hell: '#C2A785', aeste: 0, kontrast: 0.55, ring: 4.6, faser: 1.2, poren: true, nr: 4 }
};

// Lasur: Farbe und wie stark sie das Holz überdeckt
export const LASUREN = {
  farblos: { farbe: '#EFDCBC', deckung: 0 },
  honig: { farbe: '#CF9240', deckung: 0.46 },
  nussbaum: { farbe: '#61402B', deckung: 0.66 },
  silbergrau: { farbe: '#A5A39B', deckung: 0.72 },
  anthrazit: { farbe: '#3B3D3F', deckung: 0.82 }
};

function neu(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d', { willReadFrequently: true })];
}
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const stufe = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// Weiches Rauschen auf einem Gitter, in beide Richtungen kachelbar. Werte 0 bis 1.
function gitterRauschen(nx, ny, rnd) {
  const g = new Float32Array(nx * ny);
  for (let i = 0; i < g.length; i++) g[i] = rnd();
  return (x, y) => { // x, y in Gitterschritten
    const x0 = Math.floor(x), y0 = Math.floor(y);
    let fx = x - x0, fy = y - y0;
    fx = fx * fx * (3 - 2 * fx);
    fy = fy * fy * (3 - 2 * fy);
    const xa = ((x0 % nx) + nx) % nx, xb = (xa + 1) % nx, ya = (((y0 % ny) + ny) % ny) * nx, yb = (((y0 + 1) % ny + ny) % ny) * nx;
    const a = g[ya + xa] + (g[ya + xb] - g[ya + xa]) * fx, b = g[yb + xa] + (g[yb + xb] - g[yb + xa]) * fx;
    return a + (b - a) * fy;
  };
}

function rauschen(g, w, h, staerke, rnd) {
  const bild = g.getImageData(0, 0, w, h);
  const d = bild.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (rnd() - 0.5) * staerke;
    d[i] += n;
    d[i + 1] += n;
    d[i + 2] += n;
  }
  g.putImageData(bild, 0, 0);
}

function lasieren(g, w, h, lasur) {
  const L = LASUREN[lasur] || LASUREN.farblos;
  if (L.deckung === 0) {
    // farblos: Holz wird nur etwas satter, wie frisch geölt
    g.globalCompositeOperation = 'multiply';
    g.globalAlpha = 0.4;
    g.fillStyle = L.farbe;
    g.fillRect(0, 0, w, h);
  } else {
    g.globalAlpha = L.deckung;
    g.fillStyle = L.farbe;
    g.fillRect(0, 0, w, h);
  }
  g.globalCompositeOperation = 'source-over';
  g.globalAlpha = 1;
}

// Längsholz: Maserung läuft waagrecht. Kachelbar in beide Richtungen. 1024 × 256 Pixel decken 1.6 × 0.32 m.
// Gerechnet wie ein Brett aus dem Stamm: Jahrringe sind Kreise um das Mark, das Brett schneidet sie an.
// Weil das Mark nie genau parallel zum Brett läuft, entstehen von selbst die typischen Bögen (Fladerung).
const rohHolz = new Map();
function rohesHolz(art) {
  if (rohHolz.has(art)) return rohHolz.get(art);
  const w = 1024, h = 256, A = HOLZARTEN[art];
  const rnd = zufall(4100 + A.nr * 77);
  const [c, g] = neu(w, h);
  const bild = g.createImageData(w, h), d = bild.data;
  const G = rgb(A.grund), D = rgb(A.dunkel), H = rgb(A.hell);
  const TAU = Math.PI * 2;
  const faser = gitterRauschen(24, 256, rnd), fein = gitterRauschen(96, 256, rnd), wolke = gitterRauschen(8, 5, rnd), abstand = gitterRauschen(64, 1, rnd);
  const ph = Array.from({ length: 5 }, () => rnd() * TAU);
  // Äste: Ort, Radius (mm)
  const aeste = Array.from({ length: A.aeste }, () => ({ x: rnd() * w, y: h * (0.12 + rnd() * 0.76), r: 5 + rnd() * 6 }));
  for (let x = 0; x < w; x++) {
    const s = (x / w) * TAU;
    // Abstand des Bretts vom Mark und seitliche Lage des Marks, beides wandert langsam (in mm)
    const tief = 30 + 21 * Math.sin(s + ph[0]) + 9 * Math.sin(2 * s + ph[1]);
    const seite = 9 * Math.sin(s + ph[2]) + 4 * Math.sin(3 * s + ph[3]);
    for (let y = 0; y < h; y++) {
      const ymm = (y - h / 2) * 1.25;
      // am Rand der Kachel läuft das Muster gespiegelt weiter: keine Naht
      let quer = Math.abs(ymm) - 0;
      quer = ymm < 0 ? quer + seite * (1 - quer / 160) : quer - seite * (1 - quer / 160);
      let r = Math.sqrt(quer * quer + tief * tief);
      let ast = 0;
      for (const a of aeste) {
        let dx = Math.abs(x - a.x); if (dx > w / 2) dx = w - dx;
        dx *= 1.56;
        const dy = (y - a.y) * 1.25, q = Math.hypot(dx * 0.62, dy);
        if (q < a.r * 6) {
          r += 9 * Math.exp(-(q * q) / (a.r * a.r * 5)) * Math.sign(quer); // Ringe weichen dem Ast aus
          ast = Math.max(ast, 1 - stufe(a.r * 0.62, a.r * 1.12, Math.hypot(dx * 0.8, dy)));
        }
      }
      r += 2.6 * (abstand(r * 0.09, 0) - 0.5) * 2 + 1.1 * (wolke(x / 128, y / 51.2) - 0.5);
      const p = r / A.ring - Math.floor(r / A.ring);
      // Frühholz hell, zum Spätholz hin dunkler, dann harte Kante
      const spaet = stufe(0.35, 0.93, p) * (1 - stufe(0.95, 1, p));
      const f = faser(x / 42.67, y) * 0.6 + fein(x / 10.67, y) * 0.4 - 0.5;
      let t = spaet * 0.62 * A.kontrast + f * 0.34 * A.faser + (wolke(x / 128 + 3, y / 51.2) - 0.5) * 0.3;
      if (A.poren) t += fein(x / 10.67 + 40, y * 1) > 0.72 ? 0.2 : 0;
      const i = (y * w + x) * 4;
      for (let k = 0; k < 3; k++) {
        let v = t >= 0 ? G[k] + (D[k] - G[k]) * Math.min(1, t) : G[k] + (H[k] - G[k]) * Math.min(1, -t * 2.2);
        if (ast > 0) v += (D[k] * 0.62 - v) * ast * 0.86;
        d[i + k] = v;
      }
      d[i + 3] = 255;
    }
  }
  g.putImageData(bild, 0, 0);
  rohHolz.set(art, c);
  return c;
}

// Ausschnitt aus dem Holz in der gewünschten Grösse. skala: wie viele Texturpixel auf einen Bildpixel gehen.
export function holzCanvas(art, lasur, w = 1024, h = 256, skala = 1) {
  const [c, g] = neu(w, h);
  const roh = rohesHolz(art);
  if (w === roh.width && h === roh.height && skala === 1) g.drawImage(roh, 0, 0);
  else {
    // Kachel so oft wiederholen, bis der Ausschnitt voll ist
    const bw = roh.width / skala, bh = roh.height / skala;
    for (let x = 0; x < w; x += bw) for (let y = -bh * 0.3; y < h; y += bh) g.drawImage(roh, x, y, bw + 0.5, bh + 0.5);
  }
  lasieren(g, w, h, lasur);
  return c;
}

// Hirnholz (Schnittfläche am Balkenende) mit Jahrringen
export function hirnholzCanvas(art, lasur, n = 128) {
  const A = HOLZARTEN[art];
  const rnd = zufall(500 + A.nr * 31);
  const [c, g] = neu(n, n);
  g.fillStyle = A.grund;
  g.fillRect(0, 0, n, n);
  g.fillStyle = A.dunkel;
  g.globalAlpha = 0.3;
  g.fillRect(0, 0, n, n);
  const cx = n * (0.25 + rnd() * 0.5), cy = n * (1.1 + rnd() * 0.4);
  g.strokeStyle = A.dunkel;
  for (let r = 4; r < n * 2.2; r += 3 + rnd() * 4.5) {
    g.globalAlpha = 0.25 + rnd() * 0.35;
    g.lineWidth = 0.8 + rnd() * 1.6;
    g.beginPath();
    g.arc(cx, cy, r, 0, Math.PI * 2);
    g.stroke();
  }
  // zwei feine Trockenrisse zum Mark hin
  g.globalAlpha = 0.4;
  g.lineWidth = 1;
  for (const a of [-1.35, -1.9]) {
    g.beginPath();
    g.moveTo(cx + Math.cos(a) * n * 0.45, cy + Math.sin(a) * n * 0.45);
    g.lineTo(cx + Math.cos(a) * n * 1.1, cy + Math.sin(a) * n * 1.1);
    g.stroke();
  }
  g.globalAlpha = 1;
  rauschen(g, n, n, 14, rnd);
  lasieren(g, n, n, lasur);
  return c;
}

// Terrassenplatten 60 × 60 cm im Halbverband. Die Kachel deckt 2.4 × 2.4 m, jede Platte hat einen eigenen Ton.
export function plattenCanvas(n = 1024) {
  const rnd = zufall(42);
  const [c, g] = neu(n, n);
  const s = n / 4, fuge = 1.6;
  g.fillStyle = '#7E7A71';
  g.fillRect(0, 0, n, n);
  const platten = [];
  for (let z = 0; z < 4; z++) for (let i = 0; i < 4; i++) {
    const t = 178 + (rnd() - 0.5) * 19, warm = 6 + (rnd() - 0.5) * 6;
    platten.push({ x: i * s + (z % 2) * (s / 2), y: z * s, f: [t + warm, t + warm * 0.4, t - warm * 1.2] });
  }
  for (const p of platten) for (const dx of [0, -n]) {
    g.fillStyle = `rgb(${p.f.map(Math.round)})`;
    g.fillRect(p.x + dx + fuge, p.y + fuge, s - 2 * fuge, s - 2 * fuge);
    g.fillStyle = 'rgba(255,255,255,.16)'; // gebrochene Kante im Licht ...
    g.fillRect(p.x + dx + fuge, p.y + fuge, s - 2 * fuge, 1);
    g.fillRect(p.x + dx + fuge, p.y + fuge, 1, s - 2 * fuge);
    g.fillStyle = 'rgba(40,36,30,.14)'; // ... und im Schatten
    g.fillRect(p.x + dx + fuge, p.y + s - fuge - 1, s - 2 * fuge, 1);
    g.fillRect(p.x + dx + s - fuge - 1, p.y + fuge, 1, s - 2 * fuge);
  }
  // feines Korn und Wolken im Stein, je Platte versetzt
  const bild = g.getImageData(0, 0, n, n), d = bild.data;
  const gross = gitterRauschen(16, 16, rnd), mittel = gitterRauschen(64, 64, rnd), klein = gitterRauschen(256, 256, rnd);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const v = (gross(x / (n / 16), y / (n / 16)) - 0.5) * 15 + (mittel(x / (n / 64), y / (n / 64)) - 0.5) * 11 + (klein(x / (n / 256), y / (n / 256)) - 0.5) * 17 + (rnd() - 0.5) * 9;
    const i = (y * n + x) * 4;
    d[i] += v;
    d[i + 1] += v;
    d[i + 2] += v * 0.94;
  }
  g.putImageData(bild, 0, 0);
  return c;
}

// Rasen von oben: kurze Halme in vielen Tönen. Die Kachel deckt 2.5 × 2.5 m.
export function rasenCanvas(n = 512) {
  const rnd = zufall(9);
  const [c, g] = neu(n, n);
  g.fillStyle = '#6F8A4D';
  g.fillRect(0, 0, n, n);
  const flecken = gitterRauschen(9, 9, rnd);
  for (let i = 0; i < 15000; i++) {
    const x = rnd() * n, y = rnd() * n, f = flecken(x / (n / 9), y / (n / 9));
    const l = 30 + f * 12 + rnd() * 17, sat = 26 + rnd() * 16;
    g.globalAlpha = 0.42;
    g.strokeStyle = `hsl(${80 + rnd() * 22},${sat}%,${l}%)`;
    g.lineWidth = 0.9 + rnd() * 0.7;
    const a = rnd() * Math.PI * 2, len = 3 + rnd() * 6;
    for (const dx of x < 10 ? [0, n] : x > n - 10 ? [0, -n] : [0]) {
      g.beginPath();
      g.moveTo(x + dx, y);
      g.lineTo(x + dx + Math.cos(a) * len, y + Math.sin(a) * len);
      g.stroke();
    }
  }
  g.globalAlpha = 1;
  return c;
}

// Feines Korn für Putz und Stoff (nur als Relief benutzt)
export function kornCanvas(n = 256, staerke = 46) {
  const rnd = zufall(3);
  const [c, g] = neu(n, n);
  g.fillStyle = '#808080';
  g.fillRect(0, 0, n, n);
  rauschen(g, n, n, staerke, rnd);
  return c;
}

// Putz: helle Fläche mit sehr leisen Wolken, unten etwas dunkler vom Spritzwasser. Deckt 6.5 m Höhe.
export function putzCanvas(w = 512, h = 512) {
  const rnd = zufall(23);
  const [c, g] = neu(w, h);
  const bild = g.createImageData(w, h), d = bild.data;
  const a = gitterRauschen(5, 5, rnd), b = gitterRauschen(17, 17, rnd), k = gitterRauschen(128, 128, rnd);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const v = (a(x / (w / 5), y / (h / 5)) - 0.5) * 7 + (b(x / (w / 17), y / (h / 17)) - 0.5) * 5 + (k(x / (w / 128), y / (h / 128)) - 0.5) * 4;
    const unten = stufe(0.9, 1, y / h) * 9;
    const i = (y * w + x) * 4;
    d[i] = 237 + v - unten;
    d[i + 1] = 236 + v - unten;
    d[i + 2] = 231 + v * 0.97 - unten * 1.15;
    d[i + 3] = 255;
  }
  g.putImageData(bild, 0, 0);
  return c;
}

// ---------- Pflanzen: ein Bogen mit acht Büscheln, je 256 × 256 Pixel ----------
// Oben vier Laubbüschel, unten zwei Büschel mit kleinen Blättern (Buchs, Hecke) und zwei Grasbüschel.
// Zwei Bilder: Farbe (deckend, damit am Blattrand kein heller Saum entsteht) und Maske für die Umrisse.
export const BOGEN = { spalten: 4, zeilen: 2, laub: [0, 1, 2, 3], klein: [4, 5], gras: [6, 7] };
export function blattBogen() {
  const z = 256, w = z * 4, h = z * 2;
  const [farbe, gf] = neu(w, h), [maske, gm] = neu(w, h);
  gf.fillStyle = '#8C9A78';
  gf.fillRect(0, 0, w, h);
  gm.fillStyle = '#000';
  gm.fillRect(0, 0, w, h);
  const blatt = (g, x, y, l, b, a) => {
    g.save();
    g.translate(x, y);
    g.rotate(a);
    g.beginPath();
    g.moveTo(0, 0);
    g.bezierCurveTo(l * 0.24, -b * 0.62, l * 0.68, -b * 0.6, l, 0);
    g.bezierCurveTo(l * 0.68, b * 0.6, l * 0.24, b * 0.62, 0, 0);
    g.closePath();
    g.restore();
  };
  const bueschel = (feld, anzahl, lang, rnd) => {
    const x0 = (feld % 4) * z, y0 = Math.floor(feld / 4) * z;
    for (const g of [gf, gm]) { g.save(); g.beginPath(); g.rect(x0 + 1, y0 + 1, z - 2, z - 2); g.clip(); }
    for (let i = 0; i < anzahl; i++) {
      const tief = i / anzahl; // hinten dunkel, vorne hell
      const l = lang * (0.75 + rnd() * 0.5), b = l * (0.46 + rnd() * 0.16);
      const w1 = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * (z * 0.47 - l) - l * 0.12; // Spitzen bleiben im Feld
      const x = x0 + z / 2 + Math.cos(w1) * r, y = y0 + z / 2 + Math.sin(w1) * r;
      const a = w1 + (rnd() - 0.5) * 1.9;
      const hell = 56 + tief * 32 + rnd() * 10;
      blatt(gf, x, y, l, b, a);
      gf.fillStyle = `hsl(${72 + rnd() * 26},${12 + rnd() * 14}%,${hell}%)`;
      gf.fill();
      gf.save();
      gf.clip();
      gf.translate(x, y);
      gf.rotate(a);
      gf.fillStyle = 'rgba(30,40,20,.17)'; // eine Blatthälfte im Schatten
      gf.fillRect(0, 0, l, b);
      gf.fillStyle = 'rgba(255,255,235,.35)'; // Mittelrippe
      gf.fillRect(l * 0.05, -0.6, l * 0.86, 1.2);
      gf.restore();
      blatt(gm, x, y, l, b, a);
      gm.fillStyle = '#fff';
      gm.fill();
    }
    for (const g of [gf, gm]) g.restore();
  };
  const rnd = zufall(77);
  for (const f of BOGEN.laub) bueschel(f, 74, 54, rnd);
  for (const f of BOGEN.klein) bueschel(f, 190, 28, rnd);
  for (const feld of BOGEN.gras) {
    const x0 = (feld % 4) * z, y0 = z;
    for (let i = 0; i < 46; i++) {
      const x = x0 + z * (0.2 + rnd() * 0.6), hoch = z * (0.45 + rnd() * 0.5), neigung = (rnd() - 0.5) * z * 0.42, b = 3 + rnd() * 3.4;
      const hell = 55 + (i / 46) * 30 + rnd() * 8;
      for (const [g, f] of [[gf, `hsl(${74 + rnd() * 20},${16 + rnd() * 14}%,${hell}%)`], [gm, '#fff']]) {
        g.fillStyle = f;
        g.beginPath();
        g.moveTo(x - b, y0 + z);
        g.quadraticCurveTo(x - b * 0.6 + neigung * 0.2, y0 + z - hoch * 0.6, x + neigung, y0 + z - hoch);
        g.quadraticCurveTo(x + b * 0.6 + neigung * 0.2, y0 + z - hoch * 0.6, x + b, y0 + z);
        g.closePath();
        g.fill();
      }
    }
  }
  return { farbe, maske };
}

// ---------- Figur als Massstab: ruhige Silhouette, wie sie Architekten in ihre Pläne setzen ----------
// Eine Person von vorne, Gewicht auf einem Bein, eine Hand in der Tasche.
// Gliedmassen sind Linien mit veränderlicher Breite, zusammen ergeben sie den Umriss. Höhe 1.75 m.
export const FIGUR = { hoehe: 1.75, breite: 0.7 };
export function figurCanvas(h = 1024) {
  const w = Math.round((h * FIGUR.breite) / FIGUR.hoehe);
  const [c, g] = neu(w, h);
  const m = h / FIGUR.hoehe; // Pixel pro Meter
  const X = (x) => w / 2 + x * m, Y = (y) => h - y * m;
  g.fillStyle = '#fff';
  // punkte: [x, y, Radius] in Metern, dazwischen weich verbunden
  const glied = (punkte) => {
    const n = 60;
    for (let s = 0; s < punkte.length - 1; s++) {
      const p0 = punkte[Math.max(0, s - 1)], p1 = punkte[s], p2 = punkte[s + 1], p3 = punkte[Math.min(punkte.length - 1, s + 2)];
      for (let i = 0; i <= n; i++) {
        const t = i / n, k = (j) => 0.5 * (2 * p1[j] + (p2[j] - p0[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t * t + (3 * p1[j] - p0[j] - 3 * p2[j] + p3[j]) * t * t * t);
        g.beginPath();
        g.arc(X(k(0)), Y(k(1)), Math.max(0.5, k(2) * m), 0, Math.PI * 2);
        g.fill();
      }
    }
  };
  const form = (punkte) => { // geschlossene, geglättete Fläche
    g.beginPath();
    const n = punkte.length, mitte = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const s = mitte(punkte[n - 1], punkte[0]);
    g.moveTo(X(s[0]), Y(s[1]));
    for (let i = 0; i < n; i++) { const e = mitte(punkte[i], punkte[(i + 1) % n]); g.quadraticCurveTo(X(punkte[i][0]), Y(punkte[i][1]), X(e[0]), Y(e[1])); }
    g.closePath();
    g.fill();
  };
  // Kopf, Hals, Schulterlinie
  form([[-0.026, 1.528], [-0.05, 1.56], [-0.071, 1.62], [-0.074, 1.68], [-0.05, 1.73], [0, 1.748], [0.05, 1.73], [0.074, 1.68], [0.071, 1.62], [0.05, 1.56], [0.026, 1.528]]);
  glied([[0.002, 1.57, 0.044], [0.001, 1.49, 0.046], [0, 1.45, 0.06]]);
  // Rumpf, eine Schulter etwas tiefer
  form([[-0.045, 1.495], [-0.115, 1.468], [-0.184, 1.436], [-0.206, 1.38], [-0.186, 1.23], [-0.158, 1.1], [-0.153, 1.02], [-0.162, 0.92], [-0.166, 0.85], [-0.08, 0.83], [0.09, 0.83], [0.17, 0.85], [0.166, 0.92], [0.156, 1.02], [0.16, 1.1], [0.186, 1.22], [0.206, 1.365], [0.184, 1.42], [0.115, 1.455], [0.045, 1.49]]);
  // ein Arm mit der Hand in der Tasche, der andere hängt locker
  glied([[-0.172, 1.385, 0.05], [-0.214, 1.24, 0.045], [-0.25, 1.1, 0.039], [-0.222, 0.995, 0.034], [-0.16, 0.925, 0.034]]);
  glied([[0.172, 1.37, 0.05], [0.216, 1.23, 0.045], [0.24, 1.09, 0.038], [0.253, 0.96, 0.033], [0.252, 0.86, 0.029], [0.246, 0.785, 0.034], [0.236, 0.72, 0.018]]);
  // Standbein und Spielbein
  glied([[-0.078, 0.88, 0.086], [-0.084, 0.68, 0.073], [-0.088, 0.49, 0.056], [-0.094, 0.34, 0.054], [-0.096, 0.1, 0.039]]);
  glied([[0.082, 0.88, 0.086], [0.112, 0.68, 0.071], [0.128, 0.49, 0.055], [0.142, 0.34, 0.053], [0.158, 0.1, 0.039]]);
  // Schuhe
  form([[-0.142, 0.0], [-0.146, 0.045], [-0.124, 0.1], [-0.066, 0.1], [-0.05, 0.045], [-0.054, 0.0]]);
  form([[0.112, 0.0], [0.112, 0.045], [0.13, 0.1], [0.186, 0.096], [0.238, 0.042], [0.242, 0.0]]);
  return c;
}

// Weicher runder Fleck (weiss mit Deckkraft nach aussen 0): Kontaktschatten unter Pfosten, Kübeln, Figur
export function fleckCanvas(n = 128) {
  const [c, g] = neu(n, n);
  const v = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
  v.addColorStop(0, 'rgba(255,255,255,1)');
  v.addColorStop(0.35, 'rgba(255,255,255,0.62)');
  v.addColorStop(0.7, 'rgba(255,255,255,0.18)');
  v.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = v;
  g.fillRect(0, 0, n, n);
  return c;
}

// Schild für eine Masslinie, z. B. «4.00 m»
export function schildCanvas(text, c) {
  const w = 320, h = 112;
  if (!c) [c] = neu(w, h);
  const g = c.getContext('2d');
  g.clearRect(0, 0, w, h);
  const r = 14, x = 14, y = 18, b = w - 28, hh = h - 36;
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + b, y, x + b, y + hh, r);
  g.arcTo(x + b, y + hh, x, y + hh, r);
  g.arcTo(x, y + hh, x, y, r);
  g.arcTo(x, y, x + b, y, r);
  g.closePath();
  g.fillStyle = 'rgba(255,255,255,0.97)';
  g.fill();
  g.fillStyle = '#18241D';
  g.font = '800 56px Nunito, system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, w / 2, h / 2 + 3);
  return c;
}

// Vorhang hinter den kleinen Fenstern: senkrechte Falten, am Abend von hinten beleuchtet
export function vorhangCanvas() {
  const w = 256, h = 64;
  const [c, g] = neu(w, h);
  for (let x = 0; x < w; x++) {
    const f = 0.5 + 0.5 * Math.sin(x * 0.42 + Math.sin(x * 0.09) * 2.2);
    const offen = x > w * 0.3 && x < w * 0.7; // in der Mitte steht der Vorhang offen
    const v = offen ? 26 : 150 + f * 80;
    g.fillStyle = `rgb(${v},${v * 0.97},${v * 0.9})`;
    g.fillRect(x, 0, 1, h);
  }
  return c;
}
