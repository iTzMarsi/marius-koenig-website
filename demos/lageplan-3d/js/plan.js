// Zeichnet aus den Hallendaten alle Flächenbilder auf Canvas: den Hallenplan als technische Zeichnung, die Maske
// «erkannte Flächen», den Hallenboden, die Lichtkarte, die weichen Kontaktschatten, Schilder und Beschriftungen.
// Der Plan braucht kein three.js: main.js zeigt ihn schon, bevor das 3D-Modell geladen ist.

import { fmtInt, hexToRgb, mixRgb, rgbCss, mulberry32 } from './util.js';
import { LEUCHTFARBE } from './motive.js';

const INK = '#27304A';
const INK_SOFT = 'rgba(39,48,74,.55)';
const PAPER = '#F1E8D3';
const FONT = 'Nunito, system-ui, sans-serif';

// Papierbogen in Weltkoordinaten (Meter): Halle plus Rand für Masslinien und Schriftfeld
export function paperLayout(model) {
  const { w, d } = model.size;
  const u = Math.max(w, d);
  const ml = u * 0.095, mr = u * 0.075, mt = u * 0.085, mb = u * 0.165;
  return { x0: -ml, z0: -mt, x1: w + mr, z1: d + mb, w: w + ml + mr, d: d + mt + mb, unit: u };
}

function makeCanvas(wpx, hpx) {
  const c = document.createElement('canvas');
  c.width = Math.max(2, Math.round(wpx)); c.height = Math.max(2, Math.round(hpx));
  return c;
}

// Gemeinsame Kante zweier Rechtecke, falls sie aneinanderstossen
function sharedEdge(p, q) {
  const eps = 0.06;
  for (const [a, b] of [[p, q], [q, p]]) {
    if (Math.abs(a.x + a.w - b.x) < eps) {
      const lo = Math.max(a.z, b.z), hi = Math.min(a.z + a.d, b.z + b.d);
      if (hi - lo > 0.3) return { vertical: true, x: b.x, a: lo, b: hi };
    }
    if (Math.abs(a.z + a.d - b.z) < eps) {
      const lo = Math.max(a.x, b.x), hi = Math.min(a.x + a.w, b.x + b.w);
      if (hi - lo > 0.3) return { vertical: false, z: b.z, a: lo, b: hi };
    }
  }
  return null;
}

function planScale(model) {
  const u = Math.max(model.size.w, model.size.d);
  return u <= 80 ? 200 : u <= 220 ? 500 : 1000;
}

// Gangbreiten für die Masslinien: Lücken zwischen zwei gegenüberliegenden Ständen, gut verteilt über die Halle
export function gangbreiten(model, hoechstens = 9) {
  const alle = [], R = model.booths.flatMap((b) => b.rects);
  for (const p of R) for (const q of R) {
    for (const quer of [false, true]) {
      const [a0, a1, b0, b1, l0, l1, m0, m1] = quer ? [p.z, p.z + p.d, q.z, q.z + q.d, p.x, p.x + p.w, q.x, q.x + q.w] : [p.x, p.x + p.w, q.x, q.x + q.w, p.z, p.z + p.d, q.z, q.z + q.d];
      const w = b0 - a1; if (w < 2.4 || w > 14) continue;
      const lo = Math.max(l0, m0), hi = Math.min(l1, m1); if (hi - lo < 4) continue;
      const mid = lo + (hi - lo) * 0.5;
      // liegt noch etwas dazwischen?
      if (R.some((s) => (quer ? s.x < mid + 0.5 && s.x + s.w > mid - 0.5 && s.z < b0 - 0.1 && s.z + s.d > a1 + 0.1 : s.z < mid + 0.5 && s.z + s.d > mid - 0.5 && s.x < b0 - 0.1 && s.x + s.w > a1 + 0.1))) continue;
      void a0; void b1; alle.push({ quer, von: a1, bis: b0, bei: mid, w, wert: w * 3 + Math.min(hi - lo, 20) });
    }
  }
  alle.sort((a, b) => b.wert - a.wert);
  const wahl = [], ort = (e) => (e.quer ? [e.bei, (e.von + e.bis) / 2] : [(e.von + e.bis) / 2, e.bei]);
  for (const e of alle) { const [x, z] = ort(e); if (wahl.every((f) => { const [a, b] = ort(f); return Math.hypot(a - x, b - z) > Math.max(model.size.w, model.size.d) * 0.17; })) wahl.push(e); if (wahl.length >= hoechstens) break; }
  return wahl;
}

// ------------------------------------------------------------------ Hallenplan

export function drawPlan(model, L, pxWidth) {
  const S = pxWidth / L.w;
  const cv = makeCanvas(L.w * S, L.d * S);
  const g = cv.getContext('2d');
  const { w, d } = model.size;
  const X = (x) => (x - L.x0) * S, Z = (z) => (z - L.z0) * S;
  const u = L.unit;
  const t = (m) => Math.max(1, m * S);                // Strichstärke aus Metern

  g.fillStyle = PAPER; g.fillRect(0, 0, cv.width, cv.height);
  // feine Papierstruktur
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  g.fillStyle = 'rgba(90,70,40,.035)';
  for (let i = 0; i < cv.width * cv.height / 900; i++) g.fillRect(rnd() * cv.width, rnd() * cv.height, 1 + rnd() * 1.5, 1);

  // Blattrahmen
  g.strokeStyle = INK; g.lineWidth = t(0.16);
  const fr = u * 0.014;
  g.strokeRect(X(L.x0 + fr), Z(L.z0 + fr), (L.w - 2 * fr) * S, (L.d - 2 * fr) * S);

  // Raster alle 10 m
  const step = u > 260 ? 20 : 10;
  g.lineWidth = Math.max(0.6, t(0.05));
  for (let x = 0; x <= w + 0.01; x += step) {
    g.strokeStyle = (Math.round(x / step) % 5 === 0) ? 'rgba(63,92,150,.30)' : 'rgba(63,92,150,.15)';
    g.beginPath(); g.moveTo(X(x), Z(0)); g.lineTo(X(x), Z(d)); g.stroke();
  }
  for (let z = 0; z <= d + 0.01; z += step) {
    g.strokeStyle = (Math.round(z / step) % 5 === 0) ? 'rgba(63,92,150,.30)' : 'rgba(63,92,150,.15)';
    g.beginPath(); g.moveTo(X(0), Z(z)); g.lineTo(X(w), Z(z)); g.stroke();
  }
  // Achsbezeichnungen
  g.fillStyle = 'rgba(63,92,150,.85)'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `700 ${Math.max(8, u * 0.013 * S)}px ${FONT}`;
  let col = 0;
  for (let x = step / 2; x < w; x += step, col++) g.fillText(String.fromCharCode(65 + (col % 26)), X(x), Z(-u * 0.052));
  let row = 1;
  for (let z = step / 2; z < d; z += step, row++) g.fillText(String(row), X(w + u * 0.03), Z(z));

  // Stände (ein Stand kann aus mehreren Rechtecken bestehen)
  for (const b of model.booths) {
    for (const r of b.rects) {
      const x = X(r.x), z = Z(r.z), bw = r.w * S, bd = r.d * S;
      g.fillStyle = '#FCFAF3'; g.fillRect(x, z, bw, bd);
      // Schraffur nach Art
      if (b.kind === 'stage' || b.kind === 'food' || b.kind === 'lounge') {
        g.save(); g.beginPath(); g.rect(x, z, bw, bd); g.clip();
        g.strokeStyle = 'rgba(39,48,74,.13)'; g.lineWidth = Math.max(0.6, t(0.05));
        const gap = (b.kind === 'stage' ? 1.2 : 2.0) * S;
        g.beginPath();
        for (let k = -bd; k < bw + bd; k += gap) { g.moveTo(x + k, z + bd); g.lineTo(x + k + bd, z); }
        g.stroke();
        g.restore();
      }
      g.strokeStyle = INK; g.lineWidth = t(0.17);
      g.strokeRect(x, z, bw, bd);
    }
    // Trennlinie zwischen den Teilen eines Stands wieder wegnehmen
    for (let a = 0; a < b.rects.length; a++) for (let c = a + 1; c < b.rects.length; c++) {
      const e = sharedEdge(b.rects[a], b.rects[c]);
      if (!e) continue;
      g.strokeStyle = '#FCFAF3'; g.lineWidth = t(0.17) + 2; g.lineCap = 'butt';
      const pad = 0.2;
      g.beginPath();
      if (e.vertical) { g.moveTo(X(e.x), Z(e.a + pad)); g.lineTo(X(e.x), Z(e.b - pad)); }
      else { g.moveTo(X(e.a + pad), Z(e.z)); g.lineTo(X(e.b - pad), Z(e.z)); }
      g.stroke();
    }
    const x = X(b.x), z = Z(b.z), bw = b.w * S, bd = b.d * S;
    // Front als Doppelstrich
    g.strokeStyle = INK; g.lineWidth = t(0.09);
    const o = Math.min(0.55, Math.min(b.w, b.d) * 0.12) * S;
    g.beginPath();
    if (b.front === 'S') { g.moveTo(x + o, z + bd - o); g.lineTo(x + bw - o, z + bd - o); }
    else if (b.front === 'N') { g.moveTo(x + o, z + o); g.lineTo(x + bw - o, z + o); }
    else if (b.front === 'E') { g.moveTo(x + bw - o, z + o); g.lineTo(x + bw - o, z + bd - o); }
    else { g.moveTo(x + o, z + o); g.lineTo(x + o, z + bd - o); }
    g.stroke();
    // Beschriftung
    const minSide = Math.min(b.w, b.d), maxSide = Math.max(b.w, b.d);
    const vertical = b.d > b.w * 1.25 && b.w < 12;
    const idSize = Math.min(Math.max(minSide * 0.19, 0.6), maxSide * 0.2, u * 0.02) * S;
    g.fillStyle = INK; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.save();
    g.translate(x + bw / 2, z + bd / 2);
    if (vertical) g.rotate(-Math.PI / 2);
    const availW = (vertical ? b.d : b.w) * S * 0.9;
    g.font = `800 ${idSize}px ${FONT}`;
    const big = minSide >= 11;
    g.fillText(b.id, 0, big ? -idSize * 0.75 : 0, availW);
    if (big) {
      // lange Namen kleiner setzen statt stauchen
      let ns = idSize * 0.62;
      g.font = `600 ${ns}px ${FONT}`;
      const nw = g.measureText(b.name).width;
      if (nw > availW) { ns *= availW / nw; g.font = `600 ${ns}px ${FONT}`; }
      g.fillText(b.name, 0, idSize * 0.2);
      g.fillStyle = INK_SOFT;
      g.font = `600 ${idSize * 0.5}px ${FONT}`;
      g.fillText(fmtInt(b.area) + ' m²', 0, idSize * 0.95, availW);
    }
    g.restore();
  }

  // Hallenwand mit Toröffnungen
  g.strokeStyle = INK; g.lineWidth = t(0.5); g.lineCap = 'butt';
  const wall = (x0, z0, x1, z1, side) => {
    const gates = [...model.gates, ...model.exits].filter((q) => q.side === side).sort((a, b) => a.pos - b.pos);
    const len = Math.hypot(x1 - x0, z1 - z0);
    let from = 0;
    const seg = (a, bEnd) => {
      if (bEnd - a < 0.01) return;
      g.beginPath();
      g.moveTo(X(x0 + (x1 - x0) * a / len), Z(z0 + (z1 - z0) * a / len));
      g.lineTo(X(x0 + (x1 - x0) * bEnd / len), Z(z0 + (z1 - z0) * bEnd / len));
      g.stroke();
    };
    for (const q of gates) { seg(from, q.pos - q.w / 2); from = q.pos + q.w / 2; }
    seg(from, len);
  };
  wall(0, 0, w, 0, 'N'); wall(0, d, w, d, 'S'); wall(0, 0, 0, d, 'W'); wall(w, 0, w, d, 'E');
  // Ecken sauber schliessen
  g.fillStyle = INK;
  const cw = 0.25 * S;
  [[0, 0], [w, 0], [0, d], [w, d]].forEach(([x, z]) => g.fillRect(X(x) - cw, Z(z) - cw, 2 * cw, 2 * cw));

  // Tore: Schiebetore, je zwei Flügel aussen vor der Wand, halb offen gezeichnet. Name aussen
  for (const q of model.gates) {
    const half = q.w / 2, o = 0.55;
    g.strokeStyle = INK; g.lineWidth = t(0.16);
    for (const s of [-1, 1]) {
      const a = half * 0.55 * s, b = half * 1.55 * s;
      g.beginPath();
      g.moveTo(X(q.cx + q.tx * a - q.nx * o), Z(q.cz + q.tz * a - q.nz * o));
      g.lineTo(X(q.cx + q.tx * b - q.nx * o), Z(q.cz + q.tz * b - q.nz * o));
      g.stroke();
    }
    // Schwelle gestrichelt
    g.lineWidth = t(0.08); g.setLineDash([t(0.35), t(0.3)]);
    g.beginPath();
    g.moveTo(X(q.cx - q.tx * half), Z(q.cz - q.tz * half)); g.lineTo(X(q.cx + q.tx * half), Z(q.cz + q.tz * half));
    g.stroke(); g.setLineDash([]);
    g.fillStyle = INK; g.font = `800 ${u * 0.016 * S}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    const lx = q.cx - q.nx * u * 0.023, lz = q.cz - q.nz * u * 0.023;
    g.save(); g.translate(X(lx), Z(lz));
    if (q.side === 'W' || q.side === 'E') g.rotate(-Math.PI / 2);
    g.fillText('Tor ' + q.id, 0, 0);
    g.restore();
    // Pfeil in die Halle
    g.fillStyle = INK;
    const ax = q.cx + q.nx * u * 0.012, az = q.cz + q.nz * u * 0.012, s = u * 0.008;
    g.beginPath();
    g.moveTo(X(ax + q.nx * s * 1.6), Z(az + q.nz * s * 1.6));
    g.lineTo(X(ax + q.tx * s), Z(az + q.tz * s));
    g.lineTo(X(ax - q.tx * s), Z(az - q.tz * s));
    g.closePath(); g.fill();
  }

  // Notausgänge: Tür schlägt nach aussen auf, grün wie auf einem Fluchtwegplan
  const GRUEN = '#23804F', wandOrt = (s, pos) => (s === 'N' ? [pos, 0, 0, -1] : s === 'S' ? [pos, d, 0, 1] : s === 'W' ? [0, pos, -1, 0] : [w, pos, 1, 0]);
  for (const q of model.exits) {
    const [cx, cz, nx, nz] = wandOrt(q.side, q.pos), tx = Math.abs(nz), tz = Math.abs(nx), h = q.w / 2;
    const ax = cx - tx * h, az = cz - tz * h;
    g.strokeStyle = GRUEN; g.lineWidth = t(0.22);
    g.beginPath(); g.moveTo(X(ax), Z(az)); g.lineTo(X(ax + nx * q.w), Z(az + nz * q.w)); g.stroke();
    g.lineWidth = t(0.08);
    const a0 = Math.atan2(nz, nx), a1 = Math.atan2(tz, tx); let da = a1 - a0; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI;
    g.beginPath(); g.arc(X(ax), Z(az), q.w * S, a0, a0 + da, da < 0); g.stroke();
    g.fillStyle = GRUEN; g.font = `900 ${u * 0.0105 * S}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    const off2 = q.w + u * 0.009; g.save(); g.translate(X(cx + nx * off2), Z(cz + nz * off2)); if (tz) g.rotate(-Math.PI / 2); g.fillText('NA', 0, 0); g.restore();
    const s = u * 0.006, ix = cx - nx * u * 0.014, iz = cz - nz * u * 0.014;
    g.beginPath(); g.moveTo(X(ix + nx * s * 1.7), Z(iz + nz * s * 1.7)); g.lineTo(X(ix + tx * s), Z(iz + tz * s)); g.lineTo(X(ix - tx * s), Z(iz - tz * s)); g.closePath(); g.fill();
  }

  // Masslinien, zuerst die Gangbreiten
  const dimText = (v) => v.toFixed(2) + ' m';
  g.font = `700 ${Math.max(7, u * 0.0098 * S)}px ${FONT}`; g.textAlign = 'center';
  for (const e of gangbreiten(model)) {
    g.strokeStyle = 'rgba(39,48,74,.75)'; g.fillStyle = INK; g.lineWidth = t(0.06); const k = u * 0.0045;
    const P = (l, s) => (e.quer ? [X(e.bei + s), Z(l)] : [X(l), Z(e.bei + s)]);
    g.beginPath(); g.moveTo(...P(e.von, 0)); g.lineTo(...P(e.bis, 0)); g.stroke(); g.lineWidth = t(0.12);
    for (const l of [e.von, e.bis]) { g.beginPath(); if (e.quer) { g.moveTo(X(e.bei - k), Z(l + k)); g.lineTo(X(e.bei + k), Z(l - k)); } else { g.moveTo(X(l - k), Z(e.bei + k)); g.lineTo(X(l + k), Z(e.bei - k)); } g.stroke(); }
    g.save(); g.translate(...P((e.von + e.bis) / 2, 0)); if (e.quer) g.rotate(-Math.PI / 2); g.textBaseline = 'bottom'; g.fillText(e.w.toFixed(2), 0, -0.18 * S); g.restore();
  }
  g.strokeStyle = INK; g.fillStyle = INK; g.lineWidth = t(0.07);
  const off = u * 0.058, tick = u * 0.008;
  // unten: Breite
  {
    const zz = d + off;
    g.beginPath();
    g.moveTo(X(0), Z(zz)); g.lineTo(X(w), Z(zz));
    g.moveTo(X(0), Z(d + off * 0.25)); g.lineTo(X(0), Z(zz + tick));
    g.moveTo(X(w), Z(d + off * 0.25)); g.lineTo(X(w), Z(zz + tick));
    g.stroke();
    g.lineWidth = t(0.14);
    g.beginPath();
    for (const x of [0, w]) { g.moveTo(X(x - tick), Z(zz + tick)); g.lineTo(X(x + tick), Z(zz - tick)); }
    g.stroke();
    g.font = `700 ${u * 0.0155 * S}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'bottom';
    g.fillText(dimText(w), X(w / 2), Z(zz) - 0.4 * S);
  }
  // links: Tiefe
  {
    const xx = -off;
    g.lineWidth = t(0.07);
    g.beginPath();
    g.moveTo(X(xx), Z(0)); g.lineTo(X(xx), Z(d));
    g.moveTo(X(-off * 0.25), Z(0)); g.lineTo(X(xx - tick), Z(0));
    g.moveTo(X(-off * 0.25), Z(d)); g.lineTo(X(xx - tick), Z(d));
    g.stroke();
    g.lineWidth = t(0.14);
    g.beginPath();
    for (const z of [0, d]) { g.moveTo(X(xx - tick), Z(z + tick)); g.lineTo(X(xx + tick), Z(z - tick)); }
    g.stroke();
    g.save(); g.translate(X(xx) - 0.4 * S, Z(d / 2)); g.rotate(-Math.PI / 2);
    g.font = `700 ${u * 0.0155 * S}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'bottom';
    g.fillText(dimText(d), 0, 0);
    g.restore();
  }

  // Nordpfeil oben rechts
  {
    const cx = X(w + (L.x1 - w) * 0.52), cz = Z(L.z0 * 0.42), r = u * 0.02 * S;
    g.lineWidth = t(0.08); g.strokeStyle = INK;
    g.beginPath(); g.arc(cx, cz, r, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.moveTo(cx, cz - r * 1.25); g.lineTo(cx + r * 0.48, cz + r * 0.62); g.lineTo(cx, cz + r * 0.3); g.closePath(); g.fillStyle = INK; g.fill();
    g.beginPath(); g.moveTo(cx, cz - r * 1.25); g.lineTo(cx - r * 0.48, cz + r * 0.62); g.lineTo(cx, cz + r * 0.3); g.closePath(); g.stroke();
    g.font = `900 ${r * 0.8}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'bottom';
    g.fillText('N', cx, cz - r * 1.35);
  }

  // Massstabsbalken unten links
  const scale = planScale(model);
  {
    const unit = u > 260 ? 20 : 10;
    const x0 = 0, zz = d + u * 0.112, hgt = u * 0.007;
    g.lineWidth = t(0.06); g.strokeStyle = INK;
    for (let k = 0; k < 5; k++) {
      g.fillStyle = k % 2 === 0 ? INK : PAPER;
      g.fillRect(X(x0 + k * unit), Z(zz), unit * S, hgt * S);
      g.strokeRect(X(x0 + k * unit), Z(zz), unit * S, hgt * S);
    }
    g.fillStyle = INK; g.font = `700 ${u * 0.0115 * S}px ${FONT}`; g.textBaseline = 'top'; g.textAlign = 'center';
    for (let k = 0; k <= 5; k++) g.fillText(String(k * unit), X(x0 + k * unit), Z(zz + hgt) + 0.3 * S);
    g.textAlign = 'left';
    g.fillText('Meter', X(x0 + 5 * unit) + 1.6 * S, Z(zz + hgt) + 0.3 * S);
  }

  // Schriftfeld unten rechts
  {
    const bw = Math.min(u * 0.46, w * 0.6), bh = u * 0.073;       // bleibt innerhalb des Blattrahmens
    const x0 = w - bw, z0 = d + u * 0.07;
    g.fillStyle = '#FCFAF3'; g.fillRect(X(x0), Z(z0), bw * S, bh * S);
    g.strokeStyle = INK; g.lineWidth = t(0.16); g.strokeRect(X(x0), Z(z0), bw * S, bh * S);
    g.lineWidth = t(0.07);
    const c1 = x0 + bw * 0.6, c2 = x0 + bw * 0.81;
    g.beginPath();
    g.moveTo(X(c1), Z(z0)); g.lineTo(X(c1), Z(z0 + bh));
    g.moveTo(X(c2), Z(z0)); g.lineTo(X(c2), Z(z0 + bh));
    g.moveTo(X(c1), Z(z0 + bh / 2)); g.lineTo(X(x0 + bw), Z(z0 + bh / 2));
    g.stroke();
    const pad = bw * 0.018, leftW = (c1 - x0 - 2 * pad) * S;
    g.fillStyle = INK; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    g.font = `600 ${bh * 0.135 * S}px ${FONT}`;
    g.fillText('Hallenplan M 1:' + scale + (model.plan ? `, Plan ${model.plan.nr}, Index ${model.plan.index}, ${model.plan.date}` : ''), X(x0 + pad), Z(z0 + bh * 0.2), leftW);
    g.font = `900 ${bh * 0.33 * S}px ${FONT}`;
    g.fillText(model.title, X(x0 + pad), Z(z0 + bh * 0.55), leftW);
    g.font = `600 ${bh * 0.135 * S}px ${FONT}`;
    g.fillText(model.subtitle, X(x0 + pad), Z(z0 + bh * 0.74), leftW);
    if (model.note) { g.fillStyle = INK_SOFT; g.font = `600 ${bh * 0.115 * S}px ${FONT}`; g.fillText(model.note, X(x0 + pad), Z(z0 + bh * 0.91), leftW); }
    const cell = (cx0, cz0, label, value) => {
      g.fillStyle = INK_SOFT; g.font = `600 ${bh * 0.115 * S}px ${FONT}`;
      g.fillText(label, X(cx0 + pad * 0.7), Z(cz0 + bh * 0.17));
      g.fillStyle = INK; g.font = `800 ${bh * 0.2 * S}px ${FONT}`;
      g.fillText(value, X(cx0 + pad * 0.7), Z(cz0 + bh * 0.41), (bw * 0.18) * S);
    };
    cell(c1, z0, 'Fläche', fmtInt(model.area) + ' m²');
    cell(c2, z0, 'Stände', String(model.booths.length));
    cell(c1, z0 + bh / 2, 'Tore', String(model.gates.length));
    cell(c2, z0 + bh / 2, 'Höhe', String(model.size.h) + ' m');
    // Legende links vom Schriftfeld
    const eintraege = [['Bühne', 1.2], ['Verpflegung', 2], ...(model.exits.length ? [['Notausgang', 0]] : [['Aufenthalt', 2]])], fs = u * 0.0108, lz = d + u * 0.1165;
    let lx = u * 0.415; g.font = `700 ${fs * S}px ${FONT}`; g.textAlign = 'left'; g.textBaseline = 'middle';
    if (w > 100) for (let i = 0; i < eintraege.length; i++) {
      const [name, gap] = eintraege[i], zz = lz + (i - 0.4) * fs * 1.75, b0 = fs * 1.6, h0 = fs * 0.95;
      if (gap) { g.fillStyle = '#FCFAF3'; g.fillRect(X(lx), Z(zz - h0 / 2), b0 * S, h0 * S); g.save(); g.beginPath(); g.rect(X(lx), Z(zz - h0 / 2), b0 * S, h0 * S); g.clip(); g.strokeStyle = 'rgba(39,48,74,.4)'; g.lineWidth = t(0.05); g.beginPath(); for (let k = -h0; k < b0 + h0; k += gap * 0.4) { g.moveTo(X(lx + k), Z(zz + h0 / 2)); g.lineTo(X(lx + k + h0), Z(zz - h0 / 2)); } g.stroke(); g.restore(); g.strokeStyle = INK; g.lineWidth = t(0.09); g.strokeRect(X(lx), Z(zz - h0 / 2), b0 * S, h0 * S); }
      else { g.fillStyle = GRUEN; g.font = `900 ${fs * S}px ${FONT}`; g.fillText('NA', X(lx), Z(zz)); g.font = `700 ${fs * S}px ${FONT}`; }
      g.fillStyle = INK; g.fillText(name, X(lx + b0 * 1.35), Z(zz));
    }
  }
  return cv;
}

// ------------------------------------------------------------------ Maske «erkannte Flächen»
// Rot: Standflächen. Grün: Umrisse von Ständen, Wand und Toren. Liegt deckungsgleich auf dem Papier.

export function drawDetect(model, L, pxWidth) {
  const S = pxWidth / L.w;
  const cv = makeCanvas(L.w * S, L.d * S);
  const g = cv.getContext('2d');
  const { w, d } = model.size;
  const X = (x) => (x - L.x0) * S, Z = (z) => (z - L.z0) * S;
  g.fillStyle = '#000'; g.fillRect(0, 0, cv.width, cv.height);
  g.globalCompositeOperation = 'lighter';
  g.fillStyle = '#ff0000';
  for (const b of model.booths) for (const r of b.rects) g.fillRect(X(r.x), Z(r.z), r.w * S, r.d * S);
  g.strokeStyle = '#00ff00'; g.lineWidth = Math.max(1.5, 0.42 * S);
  for (const b of model.booths) for (const r of b.rects) g.strokeRect(X(r.x), Z(r.z), r.w * S, r.d * S);
  g.lineWidth = Math.max(2, 0.7 * S);
  g.strokeRect(X(0), Z(0), w * S, d * S);
  // Tore als kräftige Marken
  g.fillStyle = '#00ff00';
  for (const q of model.gates) {
    const hw = q.w / 2, th = 1.1;
    const x0 = q.cx - q.tx * hw - Math.abs(q.nx) * th, z0 = q.cz - q.tz * hw - Math.abs(q.nz) * th;
    g.fillRect(X(x0), Z(z0), (q.tx * q.w + Math.abs(q.nx) * 2 * th) * S, (q.tz * q.w + Math.abs(q.nz) * 2 * th) * S);
  }
  return cv;
}

// ------------------------------------------------------------------ Boden (nur Hallenfläche)
// Dunkler, geschliffener Beton in den Gängen, Teppich an den Ständen.

export function drawFloor(model, pxWidth) {
  const { w, d } = model.size;
  const S = pxWidth / w;
  const cv = makeCanvas(w * S, d * S);
  const g = cv.getContext('2d');
  g.fillStyle = '#7C8194'; g.fillRect(0, 0, cv.width, cv.height);
  // Wolken im Beton, damit die Fläche nicht tot wirkt
  const rnd = mulberry32(11);
  for (let i = 0; i < 150; i++) {
    const x = rnd() * w * S, z = rnd() * d * S, r = (3 + rnd() * 13) * S;
    const gr = g.createRadialGradient(x, z, 0, x, z, r);
    gr.addColorStop(0, rnd() < 0.5 ? 'rgba(20,24,48,.10)' : 'rgba(255,255,255,.08)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(x - r, z - r, 2 * r, 2 * r);
  }
  g.strokeStyle = 'rgba(18,20,40,.34)'; g.lineWidth = Math.max(1, 0.05 * S);
  g.beginPath();
  for (let x = 5; x < w; x += 5) { g.moveTo(x * S, 0); g.lineTo(x * S, d * S); }
  for (let z = 5; z < d; z += 5) { g.moveTo(0, z * S); g.lineTo(w * S, z * S); }
  g.stroke();
  const dielen = (x, z, bw, bd, c) => {
    g.save(); g.beginPath(); g.rect(x * S, z * S, bw * S, bd * S); g.clip();
    const laengs = bw >= bd, n = Math.ceil((laengs ? bd : bw) / 0.36);
    for (let i = 0; i < n; i++) { const k = 0.86 + rnd() * 0.24; g.fillStyle = rgbCss(c.map((v) => v * k)); if (laengs) g.fillRect(x * S, (z + i * 0.36) * S, bw * S, 0.345 * S); else g.fillRect((x + i * 0.36) * S, z * S, 0.345 * S, bd * S); }
    g.restore();
  };
  for (const b of model.booths) {
    const c = hexToRgb(b.color);
    for (const r of b.rects) {
      g.fillStyle = rgbCss(mixRgb(c, b.kind === 'service' ? [0.5, 0.5, 0.54] : [0.17, 0.18, 0.26], b.kind === 'indie' ? 0.7 : 0.8));
      g.fillRect(r.x * S, r.z * S, r.w * S, r.d * S);
    }
    for (const p of b.patches) {
      if (p.rolle === 'holz') dielen(p.x, p.z, p.w, p.d, p.c);
      else {
        g.fillStyle = rgbCss(p.c); g.fillRect(p.x * S, p.z * S, p.w * S, p.d * S);
        if (p.rolle === 'rasen') for (let i = 0, n = p.w * p.d * 5; i < n; i++) { g.fillStyle = rnd() < 0.5 ? 'rgba(20,50,20,.22)' : 'rgba(190,230,140,.16)'; g.fillRect((p.x + rnd() * p.w) * S, (p.z + rnd() * p.d) * S, 0.16 * S, 0.16 * S); }
      }
    }
    if (!b.kante) for (const r of b.rects) { const o = 0.12; g.strokeStyle = rgbCss(mixRgb(c, [1, 1, 1], 0.3), 0.8); g.lineWidth = 0.16 * S; g.strokeRect((r.x + o) * S, (r.z + o) * S, (r.w - 2 * o) * S, (r.d - 2 * o) * S); }
    // Standnummer an der Front, vom Gang aus lesbar
    const x = b.x * S, z = b.z * S, bw = b.w * S, bd = b.d * S;
    const fs = Math.min(0.85, Math.min(b.w, b.d) * 0.15) * S;
    if (fs < 4) continue;
    g.fillStyle = 'rgba(255,255,255,.78)';
    const off = Math.min(0.85, Math.min(b.w, b.d) * 0.2) * S;
    g.font = `800 ${fs}px ${FONT}`; g.textBaseline = 'middle'; g.textAlign = 'center';
    g.save();
    if (b.front === 'S') g.translate(x + bw * 0.12 + fs, z + bd - off);
    else if (b.front === 'N') { g.translate(x + bw * 0.88 - fs, z + off); g.rotate(Math.PI); }
    else if (b.front === 'E') { g.translate(x + bw - off, z + bd * 0.88 - fs); g.rotate(-Math.PI / 2); }
    else { g.translate(x + off, z + bd * 0.12 + fs); g.rotate(Math.PI / 2); }
    g.fillText(b.id, 0, 0);
    g.restore();
  }
  // Schmutzfangmatten und Pfeile an den Toren
  for (const q of model.gates) {
    g.save(); g.translate(q.cx * S, q.cz * S); g.rotate(Math.atan2(q.nz, q.nx));
    const hw = q.w / 2 * S; g.fillStyle = 'rgba(30,33,54,.92)'; g.fillRect(0.2 * S, -hw, 3 * S, 2 * hw);
    g.strokeStyle = 'rgba(255,255,255,.14)'; g.lineWidth = 1; g.beginPath(); for (let k = 0.5; k < 3.1; k += 0.32) { g.moveTo(k * S, -hw); g.lineTo(k * S, hw); } g.stroke(); g.restore();
  }
  return cv;
}

// ------------------------------------------------------------------ Lichtkarte (nur Hallenfläche)
// Sagt für jede Stelle, wie hell und in welcher Farbe sie beleuchtet ist. Boden, Wände, Möbel und Menschen nutzen dieselbe Karte.

export function drawLight(model, pxWidth) {
  const { w, d } = model.size;
  const S = pxWidth / w;
  const cv = makeCanvas(w * S, d * S);
  const g = cv.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, cv.width, cv.height);
  g.globalCompositeOperation = 'lighter';
  const fleck = (x, z, rx, rz, c, a) => {
    g.save(); g.translate(x * S, z * S); g.scale(rx * S, rz * S);
    const gr = g.createRadialGradient(0, 0, 0, 0, 0, 1);
    gr.addColorStop(0, rgbCss(c, a)); gr.addColorStop(0.35, rgbCss(c, a * 0.62)); gr.addColorStop(0.68, rgbCss(c, a * 0.2)); gr.addColorStop(1, rgbCss(c, 0));
    g.fillStyle = gr; g.fillRect(-1, -1, 2, 2); g.restore();
  };
  // Gangbeleuchtung im Raster
  const { cs, W, D, owner } = model.grid;
  const pitch = Math.max(6, Math.round(Math.max(w, d) / 17));
  const gang = [0.76, 0.82, 1.0];
  for (let z = pitch / 2; z < d; z += pitch) for (let x = pitch / 2; x < w; x += pitch) {
    const i = Math.min(W - 1, Math.floor(x / cs)), j = Math.min(D - 1, Math.floor(z / cs));
    if (owner[j * W + i] === 0) fleck(x, z, pitch * 1.05, pitch * 1.05, gang, 0.3);
  }
  // Stände: das Licht bleibt weitgehend an seinem Stand
  for (const b of model.booths) {
    const c = hexToRgb(b.color), eigen = mixRgb(c, [1, 1, 1], 0.5);
    g.save(); g.beginPath();
    for (const r of b.rects) g.rect((r.x - 0.9) * S, (r.z - 0.9) * S, (r.w + 1.8) * S, (r.d + 1.8) * S);
    g.clip();
    for (const r of b.rects) { g.fillStyle = rgbCss(mixRgb(c, [1, 1, 1], 0.62), 0.13); g.fillRect(r.x * S, r.z * S, r.w * S, r.d * S); }
    for (const p of b.pools) fleck(p.x, p.z, p.r, p.r, p.c || eigen, Math.min(1, (0.62) * p.strength));
    for (const q of b.beams) fleck(q.tx, q.tz, q.r * 1.5, q.r * 1.5, mixRgb(c, [1, 1, 1], 0.6), 0.5);
    g.restore();
    // Bildschirme leuchten auf den Boden davor
    for (const q of b.screens) if (q.halo && q.w > 1.4) {
      const lc = LEUCHTFARBE[(q.motif || '').replace(/2$/, '')] || [0.8, 0.85, 1], tief = Math.min(5.5, 1.4 + q.h * 0.75);
      const rx = q.nx ? tief : q.w * 0.62, rz = q.nx ? q.w * 0.62 : tief;
      g.save(); g.beginPath(); // nur vor dem Bildschirm
      const x0 = q.nx ? (q.nx > 0 ? q.x : q.x - tief) : q.x - rx, z0 = q.nz ? (q.nz > 0 ? q.z : q.z - tief) : q.z - rz; g.rect(x0 * S, z0 * S, (q.nx ? tief : 2 * rx) * S, (q.nz ? tief : 2 * rz) * S); g.clip();
      fleck(q.x, q.z, rx, rz, lc, 0.62); g.restore();
    }
    // Lichtkante rund um den Stand
    if (b.kante) for (const r of b.rects) for (const [lw, a] of [[2.6, 0.1], [1.5, 0.16], [0.7, 0.34]]) { g.strokeStyle = rgbCss(mixRgb(c, [1, 1, 1], 0.2), a); g.lineWidth = lw * S; g.strokeRect(r.x * S, r.z * S, r.w * S, r.d * S); }
  }
  for (const q of model.gates) fleck(q.cx + q.nx * 3.5, q.cz + q.nz * 3.5, q.w * 1.1, q.w * 1.1, [1, 0.86, 0.62], 0.55);
  return cv;
}

// ------------------------------------------------------------------ Kontaktschatten und Glanz
// R: wie offen der Boden ist (dunkel neben Wänden und unter Möbeln). G: wie stark er spiegelt (Beton ja, Teppich nein).

export function groundMap(model, pxPerM) {
  const { w, d } = model.size, W = Math.max(8, Math.round(w * pxPerM)), D = Math.max(8, Math.round(d * pxPerM));
  const h = new Float32Array(W * D), glanz = new Uint8Array(W * D).fill(255);
  const fuelle = (x, z, bw, bd, f) => { const i0 = Math.max(0, Math.round(x * pxPerM)), i1 = Math.min(W, Math.max(i0 + 1, Math.round((x + bw) * pxPerM))), j0 = Math.max(0, Math.round(z * pxPerM)), j1 = Math.min(D, Math.max(j0 + 1, Math.round((z + bd) * pxPerM))); for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) f(j * W + i); };
  for (const b of model.booths) {
    for (const r of b.rects) fuelle(r.x, r.z, r.w, r.d, (c) => { glanz[c] = 26; });
    for (const p of b.patches) if (p.rolle === 'holz') fuelle(p.x, p.z, p.w, p.d, (c) => { glanz[c] = 90; });
    for (const p of b.prims) { if (p.y > 0.9 || p.y + p.h < 0.25 || p.w * p.d < 0.012) continue; const v = Math.min(1, (p.y + p.h) / 1.6) * (p.y > 0.3 ? 0.5 : 1); fuelle(p.x, p.z, p.w, p.d, (c) => { if (v > h[c]) h[c] = v; }); }
  }
  // Wände der Halle
  for (let i = 0; i < W; i++) { h[i] = Math.max(h[i], 0.7); h[(D - 1) * W + i] = Math.max(h[(D - 1) * W + i], 0.7); } for (let j = 0; j < D; j++) { h[j * W] = 0.7; h[j * W + W - 1] = 0.7; }
  const a = weich(h, W, D, Math.max(1, Math.round(0.35 * pxPerM))), b = weich(h, W, D, Math.max(2, Math.round(1.1 * pxPerM)));
  const out = new Uint8Array(W * D * 2);
  for (let c = 0; c < W * D; c++) { out[2 * c] = Math.round(255 * Math.max(0.22, 1 - 0.55 * a[c] - 0.62 * b[c])); out[2 * c + 1] = glanz[c]; }
  return { data: out, W, D };
}
function weich(src, W, D, r) {
  let a = src.slice(), b = new Float32Array(src.length);
  for (let lauf = 0; lauf < 2; lauf++) {
    for (let j = 0; j < D; j++) { let s = 0; for (let i = -r; i <= r; i++) s += a[j * W + Math.min(W - 1, Math.max(0, i))]; for (let i = 0; i < W; i++) { b[j * W + i] = s / (2 * r + 1); s += a[j * W + Math.min(W - 1, i + r + 1)] - a[j * W + Math.max(0, i - r)]; } }
    for (let i = 0; i < W; i++) { let s = 0; for (let j = -r; j <= r; j++) s += b[Math.min(D - 1, Math.max(0, j)) * W + i]; for (let j = 0; j < D; j++) { a[j * W + i] = s / (2 * r + 1); s += b[Math.min(D - 1, j + r + 1) * W + i] - b[Math.max(0, j - r) * W + i]; } }
  }
  return a;
}

// ------------------------------------------------------------------ Schilder: Namen der Stände und Tore

export function drawBannerAtlas(entries) {
  // entries: [{ text, color }]. Je Eintrag zwei Fassungen: breit (8:1) und kompakt (4:1).
  const wideW = 512, compW = 256, cellH = 64, rowW = wideW + compW;
  const cols = Math.max(1, Math.ceil(entries.length * cellH / 3072));
  const rows = Math.ceil(entries.length / cols);
  const cv = makeCanvas(rowW * cols, Math.max(cellH, rows * cellH));
  const g = cv.getContext('2d');
  g.fillStyle = '#222'; g.fillRect(0, 0, cv.width, cv.height);
  const uv = (x, y, w) => ({ u0: (x + 2) / cv.width, v0: (y + 2) / cv.height, u1: (x + w - 2) / cv.width, v1: (y + cellH - 2) / cv.height });
  const paintEntry = (e, i) => {
    const x = (i % cols) * rowW, y = Math.floor(i / cols) * cellH;
    const c = hexToRgb(e.color), tief = mixRgb(c, [0.06, 0.07, 0.14], 0.3);
    const lum = 0.3 * tief[0] + 0.59 * tief[1] + 0.11 * tief[2];
    const ink = lum > 0.6 ? '#1E2238' : '#FFFFFF';
    const paint = (px, w, twoLines) => {
      const v = g.createLinearGradient(0, y, 0, y + cellH); v.addColorStop(0, rgbCss(mixRgb(tief, [1, 1, 1], 0.1))); v.addColorStop(1, rgbCss(mixRgb(tief, [0, 0, 0], 0.14)));
      g.fillStyle = v; g.fillRect(px, y, w, cellH);
      g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle';
      const fit = (text, size, yy) => {
        g.font = `900 ${size}px ${FONT}`;
        const tw = g.measureText(text).width;
        if (tw > w - 34) { size = Math.max(11, size * (w - 34) / tw); g.font = `900 ${size}px ${FONT}`; }
        g.fillText(text, px + w / 2, yy);
      };
      const words = e.text.split(' ');
      g.font = `900 30px ${FONT}`;
      if (twoLines && words.length > 1 && g.measureText(e.text).width > w - 34) {
        // an der Stelle umbrechen, die beide Zeilen am ähnlichsten lang macht
        let best = 1, bd = 1e9;
        for (let k = 1; k < words.length; k++) {
          const a = words.slice(0, k).join(' ').length, b2 = words.slice(k).join(' ').length;
          if (Math.abs(a - b2) < bd) { bd = Math.abs(a - b2); best = k; }
        }
        fit(words.slice(0, best).join(' '), 25, y + cellH * 0.32);
        fit(words.slice(best).join(' '), 25, y + cellH * 0.71);
      } else fit(e.text, twoLines ? 30 : 38, y + cellH / 2 + 2);
    };
    g.save(); g.beginPath(); g.rect(x, y, rowW, cellH); g.clip(); paint(x, wideW, false); paint(x + wideW, compW, true); g.restore();
    return { wide: uv(x, y, wideW), compact: uv(x + wideW, y, compW) };
  };
  const rects = entries.map(paintEntry);
  // text ändern, ohne die ganze Tafel neu zu zeichnen (Kapitel «Dein Stand»)
  return { canvas: cv, rects, setText(i, text) { entries[i] = { ...entries[i], text }; paintEntry(entries[i], i); } };
}

// ------------------------------------------------------------------ Beschriftung der Hallenwände: Hallenname und Notausgang (mit Durchsicht)

export function drawWallSigns(model) {
  const cv = makeCanvas(1024, 512), g = cv.getContext('2d');
  g.fillStyle = 'rgba(255,255,255,.92)'; g.textAlign = 'left'; g.textBaseline = 'middle';
  let px = 190; g.font = `900 ${px}px ${FONT}`; const b = g.measureText(model.title).width; if (b > 980) { px *= 980 / b; g.font = `900 ${px}px ${FONT}`; }
  g.fillText(model.title, 20, 130);
  // Rettungszeichen: laufende Person und Tür
  g.fillStyle = '#12A05C'; g.fillRect(16, 292, 384, 192); g.fillStyle = '#F4FFF9';
  g.fillRect(268, 314, 92, 148); g.fillStyle = '#12A05C'; g.fillRect(282, 328, 64, 134); g.fillStyle = '#F4FFF9';
  g.beginPath(); g.arc(184, 334, 17, 0, 7); g.fill(); g.lineWidth = 21; g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = '#F4FFF9';
  g.beginPath(); g.moveTo(178, 366); g.lineTo(158, 412); g.lineTo(186, 430); g.lineTo(176, 462); g.moveTo(158, 412); g.lineTo(136, 444); g.lineTo(98, 444); g.stroke(); g.lineWidth = 14;
  g.beginPath(); g.moveTo(178, 368); g.lineTo(214, 392); g.lineTo(240, 382); g.moveTo(170, 368); g.lineTo(134, 374); g.lineTo(118, 402); g.stroke();
  const uv = (x, y, w, h) => ({ u0: x / 1024, v0: y / 512, u1: (x + w) / 1024, v1: (y + h) / 512 });
  return { canvas: cv, titel: uv(0, 10, 1024, 240), titelFormat: 1024 / 240, titelBreite: Math.min(1, (Math.min(b, 980) + 40) / 1024), aus: uv(16, 292, 384, 192) };
}

// ------------------------------------------------------------------ Tisch unter dem Plan

export function drawTable(px) {
  // Schneidematte: gleichmässige Fläche mit feinem Raster (kachelbar)
  const cv = makeCanvas(px, px);
  const g = cv.getContext('2d');
  g.fillStyle = '#1D2049'; g.fillRect(0, 0, px, px);
  const n = 16;
  g.lineWidth = 1;
  for (let i = 0; i < n; i++) {
    const p = Math.round(i * px / n) + 0.5;
    g.strokeStyle = i % 8 === 0 ? 'rgba(170,185,255,.16)' : 'rgba(170,185,255,.07)';
    g.beginPath(); g.moveTo(p, 0); g.lineTo(p, px); g.moveTo(0, p); g.lineTo(px, p); g.stroke();
  }
  return cv;
}
