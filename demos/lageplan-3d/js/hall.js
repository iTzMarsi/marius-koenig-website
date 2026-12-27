// Macht aus den Rohdaten (data/*.js) ein geprüftes Modell: Stände, Tore, Laufraster, Ausrichtung.
// Ohne DOM und ohne three.js, damit Simulation und Tests es direkt nutzen können.
// Die Engine nimmt nichts an, was nicht in der Datei steht: Grösse, Anzahl Stände und Tore sind frei.
//
// Zusätze zum Grundformat, alle freiwillig:
//   booths[].partOf: 'ID'         zweites Rechteck eines L-förmigen Stands; zählt zum Stand mit dieser ID
//   booths[].motif, .setup        Bild am Stand (siehe motive.js) und Einrichtung ('tische', 'baeume', 'automaten')
//   exits: [{ side, pos, w }]     Notausgänge für Plan und Wände (die Simulation nutzt sie nicht)
//   booths[].info, .heute         Zeilen für die Standkarte: was es gibt, was heute läuft
//   event: { name, date }, plan: { nr, index, date }   Angaben für Schriftfeld und Tagesbericht
//   Felder, die die Engine nicht kennt, werden übergangen.

import { clamp, hashString } from './util.js';
import { buildBooth } from './booths.js';

const KIND_COLORS = {
  publisher: '#5B8CFF', indie: '#7ACB6B', stage: '#E86FA6', food: '#F5B544',
  merch: '#F2705C', lounge: '#8CC98A', service: '#C9B99A'
};
export const KINDS = Object.keys(KIND_COLORS);
export const KIND_LABEL = { publisher: 'Aussteller', indie: 'Kleinstand', stage: 'Bühne', food: 'Verpflegung', merch: 'Verkauf', lounge: 'Aufenthalt', service: 'Service' };

// Leere Felder (null, '') gelten als «nicht angegeben» und nehmen die Vorgabe, nicht die Null. Wichtig bei Listen aus einer Tabelle.
const num = (v, d) => (v !== null && v !== '' && Number.isFinite(+v) ? +v : d);
const text = (v) => (typeof v === 'string' ? v : v === undefined || v === null ? '' : String(v));

export function buildModel(raw) {
  const size = {
    w: Math.max(10, num(raw?.size?.w, 100)),
    d: Math.max(10, num(raw?.size?.d, 80)),
    h: Math.max(4, num(raw?.size?.h, 12))
  };

  // ---- Stände: Rechtecke einlesen, Teilrechtecke (partOf) dem Hauptstand zuordnen ----
  const booths = [];
  const byId = new Map();
  const pending = [];
  (raw.booths || []).forEach((b, i) => {
    let w = Math.max(1, num(b.w, 6)), d = Math.max(1, num(b.d, 6));
    const x = clamp(num(b.x, 0), 0, size.w - 1), z = clamp(num(b.z, 0), 0, size.d - 1);
    w = Math.min(w, size.w - x); d = Math.min(d, size.d - z);
    const h = clamp(num(b.h, 4), 2.2, Math.max(2.5, size.h - 2));
    const rect = { x, z, w, d, h };
    if (b.partOf !== undefined && b.partOf !== null) { pending.push({ rect, raw: b }); return; }
    const kind = KINDS.includes(b.kind) ? b.kind : 'publisher';
    const booth = {
      index: booths.length,
      id: String(b.id ?? 'S' + (i + 1)),
      name: String(b.name ?? 'Stand ' + (i + 1)),
      x, z, w, d, h, kind,
      color: typeof b.color === 'string' && /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(b.color) ? b.color : KIND_COLORS[kind],
      motif: text(b.motif), setup: text(b.setup),
      info: (Array.isArray(b.info) ? b.info : [b.info]).map(text).filter(Boolean).slice(0, 3), heute: text(b.heute),
      attract: Math.max(0, num(b.attract, 3)),
      dwellMin: Math.max(1, num(b.dwellMin, 8)),
      capacity: Math.max(2, Math.round(num(b.capacity, w * d * 0.4))),
      area: w * d,
      rects: [rect],
      seed: hashString(String(b.id ?? i) + '|' + String(b.name ?? ''))
    };
    booths.push(booth);
    byId.set(booth.id, booth);
  });
  for (const p of pending) {
    const main = byId.get(String(p.raw.partOf));
    if (!main) continue;                       // Teil ohne Hauptstand: weglassen statt raten
    main.rects.push(p.rect);
    main.area += p.rect.w * p.rect.d;
    main.attract += Math.max(0, num(p.raw.attract, 0));
    main.capacity += Math.max(0, Math.round(num(p.raw.capacity, p.rect.w * p.rect.d * 0.4)));
  }
  for (const b of booths) {
    b.cx = b.x + b.w / 2; b.cz = b.z + b.d / 2;                     // Etikett sitzt über dem Hauptrechteck
    b.bx0 = Math.min(...b.rects.map((r) => r.x)); b.bz0 = Math.min(...b.rects.map((r) => r.z));
    b.bx1 = Math.max(...b.rects.map((r) => r.x + r.w)); b.bz1 = Math.max(...b.rects.map((r) => r.z + r.d));
  }

  // ---- Tore ----
  const rawGates = (raw.entrances && raw.entrances.length ? raw.entrances : [{ id: 'T1', side: 'S', pos: size.w / 2, w: 8, share: 1 }]);
  let shareSum = 0;
  const gates = rawGates.map((g, i) => {
    const side = ['N', 'E', 'S', 'W'].includes(g.side) ? g.side : 'S';
    const along = side === 'N' || side === 'S' ? size.w : size.d;
    const gw = clamp(num(g.w, 6), 2, along * 0.8);
    const pos = clamp(num(g.pos, along / 2), gw / 2 + 0.5, along - gw / 2 - 0.5);
    const share = Math.max(0.0001, num(g.share, 1));
    shareSum += share;
    // Mitte des Tors und Richtung in die Halle hinein
    let cx, cz, nx = 0, nz = 0;
    if (side === 'N') { cx = pos; cz = 0; nz = 1; }
    else if (side === 'S') { cx = pos; cz = size.d; nz = -1; }
    else if (side === 'W') { cx = 0; cz = pos; nx = 1; }
    else { cx = size.w; cz = pos; nx = -1; }
    return { index: i, id: String(g.id ?? 'T' + (i + 1)), side, pos, w: gw, share, cx, cz, nx, nz, tx: Math.abs(nz), tz: Math.abs(nx) };
  });
  gates.forEach((g) => { g.share /= shareSum; });
  const exits = (Array.isArray(raw.exits) ? raw.exits : []).filter((e) => ['N', 'E', 'S', 'W'].includes(e?.side)).map((e) => {
    const along = e.side === 'N' || e.side === 'S' ? size.w : size.d;
    const ew = clamp(num(e.w, 2), 0.9, 6);
    return { side: e.side, w: ew, pos: clamp(num(e.pos, along / 2), ew / 2 + 0.3, along - ew / 2 - 0.3) };
  });

  // ---- Tag ----
  const open = num(raw?.day?.open, 9);
  const close = Math.max(open + 1, num(raw?.day?.close, 20));
  const curve = Array.isArray(raw?.day?.curve) && raw.day.curve.length >= 2 ? raw.day.curve.map((p) => [num(p[0], open), Math.max(0, num(p[1], 1))]) : [[open, 0.4], [(open + close) / 2, 1], [close, 0.2]];
  curve.sort((a, b) => a[0] - b[0]);
  const day = { open, close, visitors: Math.max(50, Math.round(num(raw?.day?.visitors, 5000))), curve };

  // ---- Laufraster ----
  const area = size.w * size.d;
  let cs = Math.max(1, Math.sqrt(area / 22000));
  cs = Math.ceil(cs * 4) / 4;
  const W = Math.ceil(size.w / cs), D = Math.ceil(size.d / cs);
  const owner = new Int16Array(W * D);   // 0 = Gang, sonst Standindex + 1
  for (const b of booths) for (const r of b.rects) {
    const i0 = Math.max(0, Math.ceil(r.x / cs - 0.5 - 1e-6)), i1 = Math.min(W - 1, Math.floor((r.x + r.w) / cs - 0.5 - 1e-6));
    const j0 = Math.max(0, Math.ceil(r.z / cs - 0.5 - 1e-6)), j1 = Math.min(D - 1, Math.floor((r.z + r.d) / cs - 0.5 - 1e-6));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) owner[j * W + i] = b.index + 1;
  }
  // Welche Gangzellen sind von einem Tor aus erreichbar? Eingeschlossene Restflächen bleiben aussen vor.
  const reach = new Uint8Array(W * D);
  {
    const stack = [];
    for (const g of gates) {
      const steps = Math.max(1, Math.round(g.w / (cs / 2)));
      for (let k = 0; k <= steps; k++) {
        const s = -g.w / 2 + cs * 0.25 + (g.w - cs * 0.5) * (k / steps);
        const px = clamp(g.cx + g.tx * s + g.nx * cs * 0.5, 0.01, size.w - 0.01), pz = clamp(g.cz + g.tz * s + g.nz * cs * 0.5, 0.01, size.d - 0.01);
        const c = Math.min(D - 1, Math.floor(pz / cs)) * W + Math.min(W - 1, Math.floor(px / cs));
        if (owner[c] === 0 && !reach[c]) { reach[c] = 1; stack.push(c); }
      }
    }
    while (stack.length) {
      const c = stack.pop(), i = c % W, j = (c / W) | 0;
      if (i > 0 && owner[c - 1] === 0 && !reach[c - 1]) { reach[c - 1] = 1; stack.push(c - 1); }
      if (i < W - 1 && owner[c + 1] === 0 && !reach[c + 1]) { reach[c + 1] = 1; stack.push(c + 1); }
      if (j > 0 && owner[c - W] === 0 && !reach[c - W]) { reach[c - W] = 1; stack.push(c - W); }
      if (j < D - 1 && owner[c + W] === 0 && !reach[c + W]) { reach[c + W] = 1; stack.push(c + W); }
    }
  }
  const grid = { cs, W, D, owner, reach };

  // ---- Ausrichtung: Die Front zeigt zum breitesten erreichbaren Gang ----
  for (const b of booths) for (const r of b.rects) r.front = detectFront(r, grid, size);
  for (const b of booths) b.front = b.rects[0].front;

  // ---- Bauteile, Bildschirme, Banner, Stehplätze ----
  for (const b of booths) Object.assign(b, buildBooth(b, size));

  const model = {
    id: String(raw.id ?? 'halle'),
    event: raw.event ? { name: text(raw.event.name), date: text(raw.event.date) } : null,
    plan: raw.plan ? { nr: text(raw.plan.nr), index: text(raw.plan.index), date: text(raw.plan.date) } : null,
    title: String(raw.title ?? 'Halle'),
    subtitle: String(raw.subtitle ?? ''),
    note: String(raw.note ?? ''),
    size, booths, gates, exits, day, grid,
    area,
    boothArea: booths.reduce((s, b) => s + b.area, 0)
  };
  return model;
}

function freeDepth(grid, x0, z0, x1, z1, dx, dz, size) {
  // Mittlere freie, erreichbare Tiefe (in Metern, höchstens 12) vor einer Standkante
  const { cs, W, D, owner, reach } = grid;
  const n = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0) / cs));
  let sum = 0;
  for (let k = 0; k < n; k++) {
    const t = (k + 0.5) / n;
    const px = x0 + (x1 - x0) * t, pz = z0 + (z1 - z0) * t;
    let depth = 0;
    for (let s = 0.5; s <= 12; s += 1) {
      const qx = px + dx * s * cs, qz = pz + dz * s * cs;
      if (qx < 0 || qz < 0 || qx >= size.w || qz >= size.d) break;
      const c = Math.min(D - 1, Math.floor(qz / cs)) * W + Math.min(W - 1, Math.floor(qx / cs));
      if (owner[c] !== 0 || !reach[c]) break;
      depth += cs;
    }
    sum += Math.min(depth, 12);
  }
  return sum / n;
}

function detectFront(r, grid, size) {
  const sides = [
    ['S', freeDepth(grid, r.x, r.z + r.d, r.x + r.w, r.z + r.d, 0, 1, size), r.w],
    ['N', freeDepth(grid, r.x, r.z, r.x + r.w, r.z, 0, -1, size), r.w],
    ['E', freeDepth(grid, r.x + r.w, r.z, r.x + r.w, r.z + r.d, 1, 0, size), r.d],
    ['W', freeDepth(grid, r.x, r.z, r.x, r.z + r.d, -1, 0, size), r.d]
  ];
  // freie Tiefe zählt am meisten, bei Gleichstand die längere Kante
  sides.sort((p, q) => (q[1] * 10 + q[2] * 0.2) - (p[1] * 10 + p[2] * 0.2));
  return sides[0][0];
}
