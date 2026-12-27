// Besucher-Simulation: Laufraster, Distanzfelder je Ziel, Besucher als flache Arrays.
// Dieselbe Logik rechnet den ganzen Tag im Schnelldurchlauf vor (Tagesverlauf) und bewegt
// die sichtbaren Besucher. Fester Zufalls-Seed: Jeder Aufruf sieht gleich aus.
// Kein DOM, kein three.js. Zeiten in Sekunden seit Türöffnung.

import { mulberry32, clamp } from './util.js';

export const ST = { FREE: 0, WALK: 1, ENTER: 2, DWELL: 3, EXIT: 4, TOGATE: 5, QUEUE: 6, LOOK: 7 };

const WINDOW_SEC = 900;            // 15 Minuten
const FRUEH = [10, 20, 30, 60, 180, 420];      // zusätzliche Stützstellen nach der Türöffnung: da kommen in einer Minute über 1000 Leute
export const TRAIL_SCALE = 2;      // Laufwege: Bildpunkte pro Meter
const TRAIL_HALF = 26;             // Personensekunden pro m² und Viertelstunde, bei denen der Weg halb hell ist
export const DENS_Q = 60;          // Dichte als Byte: Wert / 60 = Personen pro m²
export const JAM_LIMIT = 0.8;      // ab so vielen Personen pro m² im Gang gilt ein Engpass (Beispielwert)

// ---------------------------------------------------------------- Laufraster

class MinHeap {
  constructor(cap) { this.k = new Float32Array(cap); this.v = new Int32Array(cap); this.n = 0; }
  push(key, val) {
    let i = this.n++;
    const k = this.k, v = this.v;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (k[p] <= key) break;
      k[i] = k[p]; v[i] = v[p]; i = p;
    }
    k[i] = key; v[i] = val;
  }
  pop() {
    const k = this.k, v = this.v;
    const top = v[0];
    this.topKey = k[0];
    const n = --this.n;
    if (n > 0) {
      const key = k[n], val = v[n];
      let i = 0;
      for (;;) {
        let c = 2 * i + 1;
        if (c >= n) break;
        if (c + 1 < n && k[c + 1] < k[c]) c++;
        if (k[c] >= key) break;
        k[i] = k[c]; v[i] = v[c]; i = c;
      }
      k[i] = key; v[i] = val;
    }
    return top;
  }
}

export function buildNav(model) {
  const { grid, booths, gates, size } = model;
  const { cs, W, D, owner } = grid;
  const N = W * D;
  const nB = booths.length, nG = gates.length;

  // Abstand zur nächsten Wand oder zum nächsten Stand (in Zellen, höchstens 4)
  const clear = new Uint8Array(N);
  let frontier = [];
  for (let j = 0; j < D; j++) for (let i = 0; i < W; i++) {
    const c = j * W + i;
    if (owner[c] !== 0) continue;
    const edge = i === 0 || j === 0 || i === W - 1 || j === D - 1 ||
      owner[c - 1] !== 0 || owner[c + 1] !== 0 || owner[c - W] !== 0 || owner[c + W] !== 0;
    if (edge) { clear[c] = 1; frontier.push(c); }
  }
  for (let level = 2; level <= 4 && frontier.length; level++) {
    const next = [];
    for (const c of frontier) {
      const i = c % W, j = (c / W) | 0;
      if (i > 0 && owner[c - 1] === 0 && clear[c - 1] === 0) { clear[c - 1] = level; next.push(c - 1); }
      if (i < W - 1 && owner[c + 1] === 0 && clear[c + 1] === 0) { clear[c + 1] = level; next.push(c + 1); }
      if (j > 0 && owner[c - W] === 0 && clear[c - W] === 0) { clear[c - W] = level; next.push(c - W); }
      if (j < D - 1 && owner[c + W] === 0 && clear[c + W] === 0) { clear[c + W] = level; next.push(c + W); }
    }
    frontier = next;
  }
  // Gangmitte ist günstiger als der Rand: so laufen die Leute nicht an den Standkanten entlang
  const cost = new Float32Array(N);
  for (let c = 0; c < N; c++) cost[c] = owner[c] !== 0 ? 0 : 1 + 1.1 / (clear[c] || 4);

  // Zugangszellen je Stand: freie Zellen direkt an der Standkante
  const access = booths.map(() => []);
  const reach = grid.reach;
  for (let j = 0; j < D; j++) for (let i = 0; i < W; i++) {
    const c = j * W + i;
    if (owner[c] !== 0 || (reach && !reach[c])) continue;      // eingeschlossene Restflächen zählen nicht als Zugang
    const seen = [];
    const check = (o) => { if (o !== 0 && !seen.includes(o)) { seen.push(o); access[o - 1].push(c); } };
    if (i > 0) check(owner[c - 1]);
    if (i < W - 1) check(owner[c + 1]);
    if (j > 0) check(owner[c - W]);
    if (j < D - 1) check(owner[c + W]);
  }

  // Torzellen: erste freie Reihe hinter der Wand
  const gateCells = gates.map((g) => {
    const cells = [];
    const steps = Math.max(1, Math.round(g.w / (cs / 2)));
    for (let k = 0; k <= steps; k++) {
      const s = -g.w / 2 + cs * 0.25 + (g.w - cs * 0.5) * (k / steps);
      const px = clamp(g.cx + g.tx * s + g.nx * cs * 0.5, 0.01, size.w - 0.01);
      const pz = clamp(g.cz + g.tz * s + g.nz * cs * 0.5, 0.01, size.d - 0.01);
      const c = Math.min(D - 1, Math.floor(pz / cs)) * W + Math.min(W - 1, Math.floor(px / cs));
      if (owner[c] === 0 && !cells.includes(c)) cells.push(c);
    }
    if (!cells.length) {
      // Tor verbaut: nächste freie Zelle suchen
      let best = -1, bd = 1e9;
      for (let c = 0; c < N; c++) if (owner[c] === 0) {
        const dx = (c % W + 0.5) * cs - g.cx, dz = (((c / W) | 0) + 0.5) * cs - g.cz;
        const dd = dx * dx + dz * dz;
        if (dd < bd) { bd = dd; best = c; }
      }
      if (best >= 0) cells.push(best);
    }
    return cells;
  });

  const nav = {
    cs, W, D, N, owner, cost, clear, access, gateCells, nB, nG, size,
    fields: new Array(nB + nG).fill(null),
    heap: new MinHeap(N * 8 + 16),
    fieldsDone: 0,
    blurR: Math.max(1, Math.round(2 / cs)),        // Glättung der Dichtekarte
    jamR: Math.max(1, Math.round(1.2 / cs))        // engere Glättung für die Engpass-Suche
  };
  // Anteil freier Fläche im Umkreis: damit Gänge neben Ständen beim Glätten nicht verdünnt werden
  const free = new Float32Array(N);
  for (let c = 0; c < N; c++) free[c] = owner[c] === 0 ? 1 : 0;
  nav.freeBlur = new Float32Array(N);
  blurField(nav, free, nav.freeBlur, new Float32Array(N), nav.jamR);
  return nav;
}

const NB8 = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2]];

// Distanzfeld für ein Ziel (Index < nB: Stand, sonst Tor)
export function computeField(nav, t) {
  const out = distanzfeld(nav, t < nav.nB ? nav.access[t] : nav.gateCells[t - nav.nB]);
  nav.fields[t] = out;
  nav.fieldsDone++;
  return out;
}
function distanzfeld(nav, sources) {
  const { W, D, N, owner, cost, cs, heap } = nav;
  const out = new Float32Array(N).fill(Infinity);
  heap.n = 0;
  for (const s of sources) { out[s] = 0; heap.push(0, s); }
  while (heap.n > 0) {
    const c = heap.pop();
    const key = heap.topKey;
    if (key > out[c]) continue;
    const i = c % W, j = (c / W) | 0;
    for (let q = 0; q < 8; q++) {
      const di = NB8[q][0], dj = NB8[q][1];
      const ni = i + di, nj = j + dj;
      if (ni < 0 || nj < 0 || ni >= W || nj >= D) continue;
      const nc = nj * W + ni;
      if (owner[nc] !== 0) continue;
      if (q >= 4 && (owner[c + di] !== 0 || owner[c + dj * W] !== 0)) continue;   // nicht um Ecken schneiden
      // auf Float32 runden: sonst gilt derselbe Wert nach dem Speichern als «kleiner» und wird endlos neu verteilt
      const nk = Math.fround(key + NB8[q][2] * 0.5 * (cost[c] + cost[nc]) * cs);
      if (nk < out[nc]) { out[nc] = nk; heap.push(nk, nc); }
    }
  }
  return out;
}

export function navReady(nav) { return nav.fieldsDone >= nav.nB + nav.nG; }

// Standfinder: kürzester Weg vom nächstgelegenen Tor zur Vorderseite eines Stands, als geglättete Linie
export function routeToBooth(nav, model, bi) {
  const { W, D, cs, owner } = nav, B = model.booths[bi], R = B.rects[0];
  // nur Zugänge an der Front, sonst alle
  const vorne = nav.access[bi].filter((c) => {
    const x = (c % W + 0.5) * cs, z = (((c / W) | 0) + 0.5) * cs;
    return B.front === 'S' ? z > R.z + R.d && x > R.x && x < R.x + R.w : B.front === 'N' ? z < R.z && x > R.x && x < R.x + R.w : B.front === 'E' ? x > R.x + R.w && z > R.z && z < R.z + R.d : x < R.x && z > R.z && z < R.z + R.d;
  });
  const field = distanzfeld(nav, vorne.length ? vorne : nav.access[bi]);
  let best = null;
  model.gates.forEach((g, gi) => {
    for (const c of nav.gateCells[gi]) { const f = field[c]; if (f !== Infinity && (!best || f < best.f)) best = { f, c, gate: g }; }
  });
  if (!best) return null;
  const pts = [[best.gate.cx, best.gate.cz]];
  let c = best.c, guard = 0;
  while (guard++ < W * D) {
    const i = c % W, j = (c / W) | 0;
    pts.push([(i + 0.5) * cs, (j + 0.5) * cs]);
    if (field[c] < 0.01) break;
    let nb = -1, nf = field[c];
    for (let q = 0; q < 8; q++) {
      const di = NB8[q][0], dj = NB8[q][1], ni = i + di, nj = j + dj;
      if (ni < 0 || nj < 0 || ni >= W || nj >= D) continue;
      const nc = nj * W + ni;
      if (owner[nc] !== 0) continue;
      if (q >= 4 && (owner[c + di] !== 0 || owner[c + dj * W] !== 0)) continue;
      if (field[nc] < nf) { nf = field[nc]; nb = nc; }
    }
    if (nb < 0) break;
    c = nb;
  }
  // letzter Schritt in den Stand hinein (nächstes Rechteck)
  const last = pts[pts.length - 1];
  let end = null, bd = 1e9;
  for (const r of model.booths[bi].rects) {
    const m = Math.min(1.2, r.w / 2, r.d / 2);
    const ex = clamp(last[0], r.x + m, r.x + r.w - m), ez = clamp(last[1], r.z + m, r.z + r.d - m);
    const d = Math.hypot(ex - last[0], ez - last[1]);
    if (d < bd) { bd = d; end = [ex, ez]; }
  }
  if (end) pts.push(end);
  // glätten, Anfang und Ende bleiben
  for (let pass = 0; pass < 4; pass++) {
    for (let i = 1; i < pts.length - 1; i++) {
      pts[i] = [(pts[i - 1][0] + 2 * pts[i][0] + pts[i + 1][0]) / 4, (pts[i - 1][1] + 2 * pts[i][1] + pts[i + 1][1]) / 4];
    }
  }
  let length = 0;
  for (let i = 1; i < pts.length; i++) length += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  return { points: pts, length, gate: best.gate.id };
}

// ---------------------------------------------------------------- Tagesprofil

// Zustrom: Stärke nach der Kurve aus den Daten, linear dazwischen
function curveAt(day, hour) {
  const c = day.curve;
  if (hour <= c[0][0]) return c[0][1];
  for (let i = 1; i < c.length; i++) {
    if (hour <= c[i][0]) {
      const t = (hour - c[i - 1][0]) / Math.max(1e-6, c[i][0] - c[i - 1][0]);
      return c[i - 1][1] + (c[i][1] - c[i - 1][1]) * t;
    }
  }
  return c[c.length - 1][1];
}

function curveIntegralHours(day) {
  let sum = 0;
  const n = 400, span = day.close - day.open;
  for (let i = 0; i < n; i++) sum += curveAt(day, day.open + (i + 0.5) / n * span);
  return sum / n * span;
}

const gauss = (x, mu, sigma) => Math.exp(-0.5 * ((x - mu) / sigma) ** 2);

// Wie stark zieht eine Standart zu einer Uhrzeit? (Annahme der Simulation)
export function kindFactor(model, booth, hour, stageRank) {
  const { open, close } = model.day;
  const p = (hour - open) / (close - open);
  switch (booth.kind) {
    case 'stage': {
      // Shows alle 2,5 Stunden, je 40 Minuten, pro Bühne versetzt
      const first = open + 1.5 + stageRank * 0.75;
      const rel = ((hour - first) % 2.5 + 2.5) % 2.5;
      const on = hour >= first - 0.17 && hour < close - 0.75 && (rel < 0.5 || rel > 2.5 - 0.17);
      return on ? 3.0 : 0.3;
    }
    case 'food': return 0.55 + 2.4 * gauss(hour, 12.6, 0.8) + 1.0 * gauss(hour, 17.2, 0.7);
    case 'merch': return 0.7 + 0.9 * p;
    case 'lounge': return 0.6 + 0.9 * gauss(hour, 14.5, 2);
    case 'service': return 1 + 2.2 * gauss(p, 0, 0.07) + 1.6 * gauss(p, 1, 0.08);
    case 'indie': return 0.95 + 0.25 * p;
    default: return 1 - 0.18 * gauss(hour, 12.6, 0.8);
  }
}

// ---------------------------------------------------------------- Simulation

export function createSim(model, nav, opts = {}) {
  const { booths, gates, day, size } = model;
  const { cs, W, D, N, owner } = nav;
  const nB = booths.length, nG = gates.length;
  const cap = opts.capacity || 2600;
  const weight = opts.weight || 1;               // Besucher pro Figur
  const repulse = !!opts.repulse;
  const dayLen = (day.close - day.open) * 3600;
  let rng = mulberry32(opts.seed || 20270312);

  const x = new Float32Array(cap), z = new Float32Array(cap);
  const vx = new Float32Array(cap), vz = new Float32Array(cap);
  const state = new Uint8Array(cap);
  const target = new Int16Array(cap);
  const timer = new Float32Array(cap), tdw = new Float32Array(cap), qcheck = new Float32Array(cap);
  const sx = new Float32Array(cap), sz = new Float32Array(cap), ax = new Float32Array(cap), az = new Float32Array(cap);
  const visits = new Uint8Array(cap), gate = new Uint8Array(cap);
  const speed = new Float32Array(cap), tin = new Float32Array(cap);
  const vbytes = Math.ceil(nB / 8) || 1;
  const visited = new Uint8Array(cap * vbytes);
  const slow = new Float32Array(cap).fill(1);
  const fbest = new Float32Array(cap).fill(Infinity);   // kleinster Abstand zum Ziel bisher
  const stall = new Float32Array(cap);                  // Sekunden ohne Fortschritt
  const stopD = new Float32Array(cap);            // Abstand zur Standkante, an dem jemand stehen bleibt
  const dir = new Float32Array(cap);               // Blickrichtung, wenn jemand steht
  const spur = opts.trail || null;                 // Laufwege aufsummieren: { data, W, D }
  const intent = new Uint8Array(cap);              // 0 Stand besuchen, 1 nur vom Gang aus zuschauen, 2 kurz schauen, dann hinein

  const occ = new Int32Array(nB), cum = new Float64Array(nB), dwellSum = new Float64Array(nB), dwellCnt = new Float64Array(nB);
  const spotNext = new Int32Array(nB), queueLen = new Int32Array(nB);
  const capAgents = booths.map((b) => Math.max(1, Math.round(b.capacity / weight)));
  const tf = new Float32Array(nB);
  const stageRank = new Int32Array(nB);
  { let r = 0; booths.forEach((b, i) => { if (b.kind === 'stage') stageRank[i] = r++; }); }
  const reachable = booths.map((b, i) => nav.access[i].length > 0);
  const decay = 1 / (0.6 * Math.max(size.w, size.d));
  const backlog = new Float64Array(nG);
  const subLen = repulse ? 0.85 : 1.5;            // Schrittlänge in Zellen: sichtbar fein, beim Vorrechnen gröber

  // Zustrom: ein Schwall zur Türöffnung, danach nach Kurve
  const curveMax = day.curve.reduce((m, p) => Math.max(m, p[1]), 1e-6);
  const burstShare = clamp(0.25 * curveAt(day, day.open) / curveMax, 0, 0.12);
  const streamVisitors = day.visitors * (1 - burstShare);
  const ratePerUnit = streamVisitors / (curveIntegralHours(day) * 3600);       // Besucher pro Sekunde bei Kurvenwert 1
  const GATE_FLOW = 1.2;                                                         // Personen pro Meter Torbreite und Sekunde

  const sim = {
    model, nav, cap, weight, n: 0, t: 0, dayLen,
    x, z, vx, vz, dir, state, target, timer, sx, sz, ax, az, visits, gate, speed,
    occ, cum, dwellSum, dwellCnt, queueLen,
    entries: 0, exits: 0, staySum: 0, stayCnt: 0,
    frac: 1,                       // Anteil der Besucher, der als Figur erscheint
    lastMinute: -1, track: -1,
    estStaySec: 0
  };

  function updateFactors() {
    const hour = day.open + sim.t / 3600;
    for (let i = 0; i < nB; i++) tf[i] = reachable[i] ? booths[i].attract * kindFactor(model, booths[i], hour, stageRank[i]) : 0;
  }

  function cellOf(px, pz) {
    let i = (px / cs) | 0, j = (pz / cs) | 0;
    if (i < 0) i = 0; else if (i >= W) i = W - 1;
    if (j < 0) j = 0; else if (j >= D) j = D - 1;
    return j * W + i;
  }

  function chooseGate(a) {
    if (rng() < 0.55) return gate[a];
    let r = rng(), g = 0;
    for (; g < nG - 1; g++) { r -= gates[g].share; if (r <= 0) break; }
    return g;
  }

  function chooseTarget(a) {
    const c = cellOf(x[a], z[a]);
    let total = 0;
    const base = a * vbytes;
    for (let i = 0; i < nB; i++) {
      let w = tf[i];
      if (w > 0) {
        if (visited[base + (i >> 3)] & (1 << (i & 7))) w = 0;
        else {
          const f = nav.fields[i][c];
          if (f === Infinity) w = 0;
          else {
            w *= Math.exp(-f * decay);
            if (occ[i] >= capAgents[i]) w *= 0.3;
          }
        }
      }
      wts[i] = w; total += w;
    }
    if (total <= 1e-9) return -1;
    let r = rng() * total;
    for (let i = 0; i < nB; i++) { r -= wts[i]; if (r <= 0) return i; }
    return nB - 1;
  }
  const wts = new Float32Array(nB);

  function spawn(g) {
    if (sim.n >= cap) return false;
    const a = sim.n++;
    const G = gates[g];
    const s = (rng() - 0.5) * (G.w - 1.2);
    x[a] = clamp(G.cx + G.tx * s + G.nx * (0.4 + rng() * 0.5), 0.3, size.w - 0.3);
    z[a] = clamp(G.cz + G.tz * s + G.nz * (0.4 + rng() * 0.5), 0.3, size.d - 0.3);
    speed[a] = 0.78 + rng() * 0.42;                 // Messetempo: gemächlich
    vx[a] = G.nx * speed[a]; vz[a] = G.nz * speed[a];
    gate[a] = g; tin[a] = sim.t; slow[a] = 1;
    visits[a] = 2 + Math.floor(rng() * 5);
    visited.fill(0, a * vbytes, (a + 1) * vbytes);
    const b = chooseTarget(a);
    fbest[a] = Infinity; stall[a] = 0;
    if (b < 0) { state[a] = ST.TOGATE; target[a] = g; }
    else headFor(a, b, true);
    sim.entries++;
    return true;
  }

  // Nächstes Ziel: besuchen oder nur vom Gang aus zuschauen
  function headFor(a, b, first) {
    state[a] = ST.WALK; target[a] = b; fbest[a] = Infinity; stall[a] = 0;
    const look = !first && rng() < 0.5;
    intent[a] = look ? 1 : (rng() < 0.4 ? 2 : 0);
    stopD[a] = look ? 0.3 + rng() * 6.5 : rng() * 2.5;
  }

  function remove(a) {
    const l = --sim.n;
    if (a !== l) {
      x[a] = x[l]; z[a] = z[l]; vx[a] = vx[l]; vz[a] = vz[l];
      state[a] = state[l]; target[a] = target[l]; timer[a] = timer[l]; tdw[a] = tdw[l]; qcheck[a] = qcheck[l];
      dir[a] = dir[l]; stopD[a] = stopD[l]; intent[a] = intent[l]; fbest[a] = fbest[l]; stall[a] = stall[l];
      sx[a] = sx[l]; sz[a] = sz[l]; ax[a] = ax[l]; az[a] = az[l];
      visits[a] = visits[l]; gate[a] = gate[l]; speed[a] = speed[l]; tin[a] = tin[l]; slow[a] = slow[l];
      visited.copyWithin(a * vbytes, l * vbytes, (l + 1) * vbytes);
    }
    if (sim.track === a) sim.track = -1; else if (sim.track === l) sim.track = a;
    state[l] = ST.FREE;
  }

  function beginEnter(a, b) {
    occ[b]++; cum[b]++;
    const sp = booths[b].spots, ns = sp.length / 2;
    const k = spotNext[b] % ns; spotNext[b]++;
    const wrap = spotNext[b] > ns ? 0.5 : 0;
    sx[a] = sp[k * 2] + (rng() - 0.5) * wrap; sz[a] = sp[k * 2 + 1] + (rng() - 0.5) * wrap;
    dir[a] = booths[b].spotDir ? booths[b].spotDir[k] : 0;
    ax[a] = x[a]; az[a] = z[a];
    state[a] = ST.ENTER;
  }

  function nextMove(a) {
    const closing = sim.t > dayLen - 1500;
    fbest[a] = Infinity; stall[a] = 0;
    if (visits[a] <= 0 || closing) { state[a] = ST.TOGATE; target[a] = chooseGate(a); return; }
    const b = chooseTarget(a);
    if (b < 0) { state[a] = ST.TOGATE; target[a] = chooseGate(a); }
    else headFor(a, b, false);
  }

  // Richtung des Gefälles im Distanzfeld. Normal: weicher Gradient. Kommt jemand nicht voran (enge
  // Gänge, Sackgassen im Gradienten), gilt der sichere Weg zur tiefsten Nachbarzelle.
  let dirX = 0, dirZ = 0;
  function steer(field, c, px, pz, pure) {
    const f0 = field[c];
    const i = c % W, j = (c / W) | 0;
    // tiefste Nachbarzelle (ohne um Ecken zu schneiden)
    let best = f0, bi = 0, bj = 0;
    for (let q = 0; q < 8; q++) {
      const di = NB8[q][0], dj = NB8[q][1], ni = i + di, nj = j + dj;
      if (ni < 0 || nj < 0 || ni >= W || nj >= D) continue;
      const nc = nj * W + ni;
      if (owner[nc] !== 0) continue;
      if (q >= 4 && (owner[c + di] !== 0 || owner[c + dj * W] !== 0)) continue;
      if (field[nc] < best) { best = field[nc]; bi = di; bj = dj; }
    }
    let nx = 0, nz = 0;
    if (bi !== 0 || bj !== 0) {
      nx = (i + bi + 0.5) * cs - px; nz = (j + bj + 0.5) * cs - pz;
      const nl = Math.hypot(nx, nz) || 1; nx /= nl; nz /= nl;
    }
    if (pure) { dirX = nx; dirZ = nz; return; }
    const P = 2.2 * cs;
    let fl = f0 + P, fr = f0 + P, fu = f0 + P, fd = f0 + P;
    if (i > 0 && owner[c - 1] === 0 && field[c - 1] !== Infinity) fl = field[c - 1];
    if (i < W - 1 && owner[c + 1] === 0 && field[c + 1] !== Infinity) fr = field[c + 1];
    if (j > 0 && owner[c - W] === 0 && field[c - W] !== Infinity) fu = field[c - W];
    if (j < D - 1 && owner[c + W] === 0 && field[c + W] !== Infinity) fd = field[c + W];
    let gx = fl - fr, gz = fu - fd;
    const len = Math.hypot(gx, gz);
    if (len < 1e-3) { dirX = nx; dirZ = nz; return; }
    gx /= len; gz /= len;
    // Gradient und sicherer Weg mischen, solange sie in dieselbe Richtung zeigen
    if (gx * nx + gz * nz > 0.25) {
      gx = gx * 0.6 + nx * 0.4; gz = gz * 0.6 + nz * 0.4;
      const l2 = Math.hypot(gx, gz) || 1;
      dirX = gx / l2; dirZ = gz / l2;
    } else { dirX = nx; dirZ = nz; }
  }

  function walk(a, dt) {
    const toGate = state[a] === ST.TOGATE;
    const field = nav.fields[toGate ? nB + target[a] : target[a]];
    const stopAt = toGate ? 0.01 : 0.01 + stopD[a];
    const sp = speed[a] * slow[a];
    const nsub = Math.max(1, Math.ceil(sp * dt / (subLen * cs)));
    const h = dt / nsub;
    const k = Math.min(1, h * 3.2);
    for (let s = 0; s < nsub; s++) {
      const c = cellOf(x[a], z[a]);
      const f = field[c];
      if (f < stopAt) return true;                  // am Ziel
      if (f === Infinity) return true;              // unerreichbar: wie angekommen behandeln
      if (f < fbest[a] - 0.05) { fbest[a] = f; stall[a] = 0; } else stall[a] += h;
      steer(field, c, x[a], z[a], stall[a] > 10);
      vx[a] += (dirX * sp - vx[a]) * k;
      vz[a] += (dirZ * sp - vz[a]) * k;
      let mx = vx[a] * h, mz = vz[a] * h, nx = 0, nz = 0, free = false;
      // Schritt kürzen, bis das Ziel frei ist (sonst überspringt ein langer Schritt die Reihe vor dem Stand)
      for (let tries = 0; tries < 3; tries++) {
        nx = x[a] + mx; nz = z[a] + mz;
        if (nx < 0.25) nx = 0.25; else if (nx > size.w - 0.25) nx = size.w - 0.25;
        if (nz < 0.25) nz = 0.25; else if (nz > size.d - 0.25) nz = size.d - 0.25;
        if (owner[cellOf(nx, nz)] === 0) { free = true; break; }
        mx *= 0.5; mz *= 0.5;
      }
      if (!free) {
        // an der Kante entlang gleiten
        if (owner[cellOf(nx, z[a])] === 0) { nz = z[a]; vz[a] *= 0.3; }
        else if (owner[cellOf(x[a], nz)] === 0) { nx = x[a]; vx[a] *= 0.3; }
        else { nx = x[a]; nz = z[a]; vx[a] = dirX * sp * 0.5; vz[a] = dirZ * sp * 0.5; }
      }
      if (spur) for (let q = 0; q < 3; q++) {
        const t = (q + 0.5) / 3, i = ((x[a] + (nx - x[a]) * t) * TRAIL_SCALE) | 0, j = ((z[a] + (nz - z[a]) * t) * TRAIL_SCALE) | 0;
        if (i >= 0 && j >= 0 && i < spur.W && j < spur.D) spur.data[j * spur.W + i] += h * weight / 3;
      }
      x[a] = nx; z[a] = nz;
    }
    return false;
  }

  function moveTo(a, tx, tz, dt) {
    const dx = tx - x[a], dz = tz - z[a];
    const dist = Math.hypot(dx, dz), stepLen = speed[a] * 0.9 * dt;
    if (dist <= stepLen || dist < 0.05) { x[a] = tx; z[a] = tz; return true; }
    x[a] += dx / dist * stepLen; z[a] += dz / dist * stepLen;
    return false;
  }

  // Raster für Nachbarn (nur sichtbare Simulation)
  const hs = 1.2, hw = Math.ceil(size.w / hs) + 1, hd = Math.ceil(size.d / hs) + 1;
  const hstart = repulse ? new Int32Array(hw * hd + 1) : null;
  const hitems = repulse ? new Int32Array(cap) : null;
  const hcell = repulse ? new Int32Array(cap) : null;

  function separation() {
    const n = sim.n;
    hstart.fill(0);
    for (let a = 0; a < n; a++) {
      const c = Math.min(hd - 1, (z[a] / hs) | 0) * hw + Math.min(hw - 1, (x[a] / hs) | 0);
      hcell[a] = c; hstart[c + 1]++;
    }
    for (let c = 0; c < hw * hd; c++) hstart[c + 1] += hstart[c];
    const fill = hfill; fill.set(hstart.subarray(0, hw * hd));
    for (let a = 0; a < n; a++) hitems[fill[hcell[a]]++] = a;
    const R = 0.72, R2 = R * R, RN = 1.35 * 1.35;
    for (let a = 0; a < n; a++) {
      const st = state[a];
      if (st !== ST.WALK && st !== ST.TOGATE && st !== ST.QUEUE && st !== ST.LOOK) continue;
      const ci = hcell[a] % hw, cj = (hcell[a] / hw) | 0;
      let px = 0, pz = 0, near = 0;
      for (let dj = -1; dj <= 1; dj++) {
        const j = cj + dj; if (j < 0 || j >= hd) continue;
        for (let di = -1; di <= 1; di++) {
          const i = ci + di; if (i < 0 || i >= hw) continue;
          const c = j * hw + i;
          for (let q = hstart[c]; q < hstart[c + 1]; q++) {
            const o = hitems[q];
            if (o === a) continue;
            const dx = x[a] - x[o], dz = z[a] - z[o];
            const d2 = dx * dx + dz * dz;
            if (d2 < RN) {
              near++;
              if (d2 < R2) {
                const d = Math.sqrt(d2) + 1e-4;
                const push = (R - d) * 0.5 / d;
                px += dx * push; pz += dz * push;
              }
            }
          }
        }
      }
      if (px !== 0 || pz !== 0) {
        const nx = x[a] + px, nz = z[a] + pz;
        if (nx > 0.25 && nz > 0.25 && nx < size.w - 0.25 && nz < size.d - 0.25 && owner[cellOf(nx, nz)] === 0) { x[a] = nx; z[a] = nz; }
      }
      slow[a] = 1 / (1 + 0.16 * Math.max(0, near - 2));
    }
  }
  const hfill = repulse ? new Int32Array(hw * hd) : null;

  sim.step = function (dt) {
    sim.t += dt;
    const minute = Math.floor(sim.t / 60);
    if (minute !== sim.lastMinute) { sim.lastMinute = minute; updateFactors(); }

    // Zustrom
    if (sim.t <= dayLen - 1200) {
      const hour = day.open + sim.t / 3600;
      const arrivals = ratePerUnit * curveAt(day, hour) * dt * sim.frac / weight;
      for (let g = 0; g < nG; g++) {
        backlog[g] += arrivals * gates[g].share;
        const maxOut = GATE_FLOW * gates[g].w * dt / weight * sim.frac + 0.999;
        let out = Math.min(Math.floor(backlog[g]), Math.floor(maxOut));
        while (out-- > 0) { if (!spawn(g)) break; backlog[g] -= 1; }
      }
    }
    const kick = sim.t > dayLen - 840;

    for (let a = 0; a < sim.n; a++) {
      const st = state[a];
      if (st === ST.WALK) {
        if (walk(a, dt)) {
          const b = target[a];
          if (nav.fields[b][cellOf(x[a], z[a])] === Infinity) { nextMove(a); continue; }
          vx[a] = 0; vz[a] = 0; dir[a] = Math.atan2(clamp(x[a], booths[b].bx0 + 1, booths[b].bx1 - 1) - x[a], clamp(z[a], booths[b].bz0 + 1, booths[b].bz1 - 1) - z[a]) + (rng() - 0.5) * 0.6;
          if (intent[a] === 1) { state[a] = ST.LOOK; timer[a] = 45 + rng() * 135; }
          else if (occ[b] >= capAgents[b]) { state[a] = ST.QUEUE; timer[a] = 150 + rng() * 210; qcheck[a] = 2 + rng() * 4; queueLen[b]++; }
          else if (intent[a] === 2) { state[a] = ST.LOOK; timer[a] = 10 + rng() * 35; }
          else beginEnter(a, b);
        }
      } else if (st === ST.LOOK) {
        timer[a] -= dt;
        if (timer[a] <= 0 || kick) {
          const b = target[a];
          if (intent[a] === 2 && !kick) {
            if (occ[b] < capAgents[b]) beginEnter(a, b);
            else { state[a] = ST.QUEUE; timer[a] = 120 + rng() * 180; qcheck[a] = 2 + rng() * 4; queueLen[b]++; }
          } else {
            // nur geschaut: denselben Stand nicht gleich wieder wählen
            visited[a * vbytes + (b >> 3)] |= (1 << (b & 7));
            nextMove(a);
          }
        }
      } else if (st === ST.TOGATE) {
        if (walk(a, dt)) {
          sim.exits++; sim.staySum += sim.t - tin[a]; sim.stayCnt++;
          remove(a); a--;
        }
      } else if (st === ST.ENTER) {
        if (moveTo(a, sx[a], sz[a], dt)) {
          const b = target[a];
          // Verweildauer streut um den Wert aus den Daten
          const u = Math.max(1e-6, rng()), v2 = rng();
          const nrm = Math.sqrt(-2 * Math.log(u)) * Math.cos(6.2831853 * v2);
          const dur = booths[b].dwellMin * 60 * clamp(Math.exp(0.42 * nrm - 0.09), 0.25, 3);
          state[a] = ST.DWELL; timer[a] = dur; tdw[a] = dur;
        }
      } else if (st === ST.DWELL) {
        timer[a] -= dt;
        if (kick && timer[a] > 200) timer[a] = rng() * 200;
        if (timer[a] <= 0) {
          const b = target[a];
          occ[b]--; dwellSum[b] += tdw[a]; dwellCnt[b]++;
          visited[a * vbytes + (b >> 3)] |= (1 << (b & 7));
          if (visits[a] > 0) visits[a]--;
          state[a] = ST.EXIT;
        }
      } else if (st === ST.EXIT) {
        if (moveTo(a, ax[a], az[a], dt)) { vx[a] = 0; vz[a] = 0; nextMove(a); }
      } else if (st === ST.QUEUE) {
        timer[a] -= dt; qcheck[a] -= dt;
        const b = target[a];
        if (qcheck[a] <= 0) {
          qcheck[a] = 3 + rng() * 3;
          if (occ[b] < capAgents[b]) { queueLen[b]--; beginEnter(a, b); continue; }
        }
        if (timer[a] <= 0 || kick) {
          queueLen[b]--;
          visited[a * vbytes + (b >> 3)] |= (1 << (b & 7));
          nextMove(a);
        }
      }
    }
    if (repulse && sim.n > 1) separation();
  };

  sim.reset = function () {
    sim.n = 0; sim.t = 0; sim.entries = 0; sim.exits = 0; sim.staySum = 0; sim.stayCnt = 0;
    sim.lastMinute = -1; sim.track = -1;
    occ.fill(0); cum.fill(0); dwellSum.fill(0); dwellCnt.fill(0); spotNext.fill(0); queueLen.fill(0);
    backlog.fill(0);
    rng = mulberry32(opts.seed || 20270312);
    // Schwall zur Türöffnung
    for (let g = 0; g < nG; g++) backlog[g] = day.visitors * burstShare * gates[g].share / weight * sim.frac;
    updateFactors();
  };

  // Momentaufnahme der aktiven Besucher (für den Zeitregler)
  sim.snapshot = function () {
    const n = sim.n;
    return {
      n, t: sim.t,
      x: x.slice(0, n), z: z.slice(0, n), state: state.slice(0, n), target: target.slice(0, n),
      timer: timer.slice(0, n), tdw: tdw.slice(0, n), sx: sx.slice(0, n), sz: sz.slice(0, n),
      ax: ax.slice(0, n), az: az.slice(0, n), visits: visits.slice(0, n), gate: gate.slice(0, n),
      speed: speed.slice(0, n), tin: tin.slice(0, n), dir: dir.slice(0, n), stopD: stopD.slice(0, n), intent: intent.slice(0, n)
    };
  };

  // Besucher aus einer Momentaufnahme setzen. frac < 1 nimmt nur jeden k-ten.
  sim.load = function (snap, frac = 1) {
    sim.reset();
    backlog.fill(0);
    sim.t = snap.t;
    let acc = 0.5, n = 0;
    for (let i = 0; i < snap.n && n < cap; i++) {
      acc += frac;
      if (acc < 1) continue;
      acc -= 1;
      x[n] = snap.x[i]; z[n] = snap.z[i]; vx[n] = 0; vz[n] = 0;
      state[n] = snap.state[i]; target[n] = snap.target[i]; timer[n] = snap.timer[i]; tdw[n] = snap.tdw[i];
      sx[n] = snap.sx[i]; sz[n] = snap.sz[i]; ax[n] = snap.ax[i]; az[n] = snap.az[i];
      visits[n] = snap.visits[i]; gate[n] = snap.gate[i]; speed[n] = snap.speed[i]; tin[n] = snap.tin[i]; dir[n] = snap.dir ? snap.dir[i] : 0;
      qcheck[n] = 2; slow[n] = 1; stopD[n] = snap.stopD[i]; intent[n] = snap.intent[i]; fbest[n] = Infinity; stall[n] = 0;
      const st = state[n];
      if (st === ST.ENTER || st === ST.DWELL) occ[target[n]]++;
      else if (st === ST.QUEUE) queueLen[target[n]]++;
      n++;
    }
    visited.fill(0, 0, n * vbytes);
    sim.n = n;
    sim.lastMinute = -1;
    updateFactors();
  };

  sim.capAgents = capAgents;

  // Dichte in Personen pro Zelle aufsummieren. walkersOnly: nur wer im Gang unterwegs ist oder wartet.
  sim.splat = function (out, walkersOnly, w) {
    const n = sim.n;
    for (let a = 0; a < n; a++) {
      const st = state[a];
      if (walkersOnly && st !== ST.WALK && st !== ST.TOGATE && st !== ST.QUEUE && st !== ST.LOOK) continue;
      out[cellOf(x[a], z[a])] += w;
    }
  };

  sim.reset();
  return sim;
}

// ---------------------------------------------------------------- Dichte glätten, Engpässe finden

// Weichzeichner auf dem Laufraster (zweimal Kasten, waagrecht und senkrecht)
export function blurField(nav, src, dst, tmp, radius) {
  const { W, D } = nav;
  const r = Math.max(1, radius | 0);
  const pass = (a, b, horizontal) => {
    const outer = horizontal ? D : W, inner = horizontal ? W : D;
    const stride = horizontal ? 1 : W;
    for (let o = 0; o < outer; o++) {
      const base = horizontal ? o * W : o;
      let sum = 0, cnt = 0;
      for (let k = 0; k <= r && k < inner; k++) { sum += a[base + k * stride]; cnt++; }
      for (let k = 0; k < inner; k++) {
        b[base + k * stride] = sum / cnt;
        const add = k + r + 1, sub = k - r;
        if (add < inner) { sum += a[base + add * stride]; cnt++; }
        if (sub >= 0) { sum -= a[base + sub * stride]; cnt--; }
      }
    }
  };
  pass(src, tmp, true); pass(tmp, dst, false);
  pass(dst, tmp, true); pass(tmp, dst, false);
}

// Dichte nur auf Gangflächen: glätten, auf den freien Anteil beziehen, Stände ausblenden
export function aisleDensity(nav, src, dst, tmp) {
  blurField(nav, src, dst, tmp, nav.jamR);
  const { N, owner, freeBlur } = nav;
  for (let c = 0; c < N; c++) dst[c] = owner[c] !== 0 ? 0 : dst[c] / Math.max(0.3, freeBlur[c]);
}

// Zusammenhängende Gangflächen über dem Grenzwert
export function findJams(nav, model, dens, limit = JAM_LIMIT) {
  const { W, D, N, owner, cs } = nav;
  const seen = new Uint8Array(N);
  const zones = [];
  const stack = [];
  const minCells = Math.max(4, Math.round(12 / (cs * cs)));
  for (let c0 = 0; c0 < N; c0++) {
    if (seen[c0] || owner[c0] !== 0 || dens[c0] < limit) continue;
    let cells = 0, sxm = 0, szm = 0, peak = 0, wsum = 0;
    stack.push(c0); seen[c0] = 1;
    while (stack.length) {
      const c = stack.pop();
      const i = c % W, j = (c / W) | 0;
      const v = dens[c];
      cells++; sxm += (i + 0.5) * cs * v; szm += (j + 0.5) * cs * v; wsum += v; if (v > peak) peak = v;
      if (i > 0 && !seen[c - 1] && owner[c - 1] === 0 && dens[c - 1] >= limit) { seen[c - 1] = 1; stack.push(c - 1); }
      if (i < W - 1 && !seen[c + 1] && owner[c + 1] === 0 && dens[c + 1] >= limit) { seen[c + 1] = 1; stack.push(c + 1); }
      if (j > 0 && !seen[c - W] && owner[c - W] === 0 && dens[c - W] >= limit) { seen[c - W] = 1; stack.push(c - W); }
      if (j < D - 1 && !seen[c + W] && owner[c + W] === 0 && dens[c + W] >= limit) { seen[c + W] = 1; stack.push(c + W); }
    }
    if (cells >= minCells) {
      const zx = sxm / wsum, zz = szm / wsum;
      // nächster Stand oder nächstes Tor als Ortsangabe
      let near = '', bd = 1e9;
      for (const b of model.booths) for (const r of b.rects) {
        const dx = Math.max(r.x - zx, 0, zx - (r.x + r.w)), dz = Math.max(r.z - zz, 0, zz - (r.z + r.d));
        const d = Math.hypot(dx, dz);
        if (d < bd) { bd = d; near = b.name; }
      }
      for (const g of model.gates) {
        const d = Math.hypot(g.cx - zx, g.cz - zz) - g.w * 0.5;
        if (d < bd) { bd = d; near = 'Tor ' + g.id; }
      }
      zones.push({ x: zx, z: zz, cells, area: cells * cs * cs, peak, near });
    }
  }
  zones.sort((a, b) => b.peak * b.area - a.peak * a.area);
  return zones;
}

// ---------------------------------------------------------------- Tag vorrechnen

// Rechnet den ganzen Tag in Häppchen vor. run(ms) so oft aufrufen, bis done wahr ist.
export function createDay(model, nav, opts = {}) {
  const { day, booths } = model;
  const nB = booths.length, N = nav.N;
  const dayLen = (day.close - day.open) * 3600;
  const K = Math.ceil(dayLen / WINDOW_SEC);
  const maxAgentsDay = opts.maxAgentsDay || 18000;
  const weight = Math.max(1, day.visitors / maxAgentsDay);
  const DT = 5;

  const dayData = {
    K, weight, done: false, progress: 0, phase: 'fields',
    samples: [],                   // K + 1 Stützstellen (Fenstergrenzen)
    peakInHall: 0, peakK: 0, maxDensity: 0
  };

  let sim = null, fieldIdx = 0, stepCount = 0;
  let accAll = new Float32Array(N), accAllN = 0;
  let acc5 = new Float32Array(N), acc5N = 0;
  let walkPeak = new Float32Array(N);
  const TW = Math.round(model.size.w * TRAIL_SCALE), TD = Math.round(model.size.d * TRAIL_SCALE), spur = { data: new Float32Array(TW * TD), W: TW, D: TD };
  let letzte = 0;                // Zeit der letzten Stützstelle
  const total = Math.ceil(dayLen / DT), stuetz = new Set([...FRUEH.map((s) => s / DT), total]);
  for (let s = WINDOW_SEC / DT; s < total; s += WINDOW_SEC / DT) stuetz.add(s);
  const tmpA = new Float32Array(N), tmpB = new Float32Array(N), tmpC = new Float32Array(N);
  const blurR = nav.blurR;
  const cellArea = nav.cs * nav.cs;

  function pushSample() {
    const k = dayData.samples.length;
    const dens = new Uint8Array(N), jam = new Uint8Array(N);
    let zones = [];
    if (k > 0) {
      // Mittel der Stichproben, geglättet
      if (accAllN > 0) for (let c = 0; c < N; c++) tmpA[c] = accAll[c] / accAllN / cellArea;
      else tmpA.fill(0);
      blurField(nav, tmpA, tmpB, tmpC, blurR);
      for (let c = 0; c < N; c++) { const v = tmpB[c]; if (v > dayData.maxDensity) dayData.maxDensity = v; dens[c] = Math.min(255, Math.round(v * DENS_Q)); }
      for (let c = 0; c < N; c++) jam[c] = Math.min(255, Math.round(walkPeak[c] * DENS_Q));
      zones = findJams(nav, model, walkPeak);
    }
    // Laufwege des Fensters: auf 15 Minuten hochgerechnet, leicht geglättet, als Helligkeit 0..255
    const wege = new Uint8Array(TW * TD), t = Math.min(stepCount * DT, dayLen), auf = WINDOW_SEC / Math.max(DT, t - letzte) * TRAIL_SCALE * TRAIL_SCALE, d = spur.data;
    for (let j = 1; j < TD - 1; j++) for (let i = 1; i < TW - 1; i++) { const c = j * TW + i, v = (d[c] * 4 + (d[c - 1] + d[c + 1] + d[c - TW] + d[c + TW]) * 2 + d[c - TW - 1] + d[c - TW + 1] + d[c + TW - 1] + d[c + TW + 1]) / 16 * auf; wege[c] = v < 1.5 ? 0 : Math.round(255 * v / (v + TRAIL_HALF)); }
    d.fill(0); letzte = t;
    const occB = new Float32Array(nB), cumB = new Float64Array(nB), dwellB = new Float32Array(nB);
    let dsum = 0, dcnt = 0;
    for (let i = 0; i < nB; i++) {
      occB[i] = sim.occ[i] * weight; cumB[i] = sim.cum[i] * weight;
      dwellB[i] = sim.dwellCnt[i] > 0 ? sim.dwellSum[i] / sim.dwellCnt[i] / 60 : booths[i].dwellMin;
      dsum += sim.dwellSum[i]; dcnt += sim.dwellCnt[i];
    }
    const inHall = sim.n * weight;
    if (inHall > dayData.peakInHall) { dayData.peakInHall = inHall; dayData.peakK = k; }
    dayData.samples.push({
      k, t, inHall, entries: sim.entries * weight, exits: sim.exits * weight,
      meanStayMin: sim.stayCnt > 0 ? sim.staySum / sim.stayCnt / 60 : 0,
      meanDwellMin: dcnt > 0 ? dsum / dcnt / 60 : 0,
      occB, cumB, dwellB, dens, jam, wege, zones, snap: sim.snapshot()
    });
    accAll.fill(0); accAllN = 0; walkPeak.fill(0);
  }

  dayData.run = function (budgetMs) {
    const t0 = now();
    if (dayData.done) return true;
    // 1. Distanzfelder
    while (fieldIdx < nav.nB + nav.nG) {
      if (!nav.fields[fieldIdx]) computeField(nav, fieldIdx);
      fieldIdx++;
      dayData.progress = 0.25 * fieldIdx / (nav.nB + nav.nG);
      if (now() - t0 > budgetMs) return false;
    }
    // 2. Tag
    if (!sim) {
      dayData.phase = 'day';
      sim = createSim(model, nav, { capacity: Math.min(60000, Math.ceil(day.visitors / weight * 0.5) + 500), weight, repulse: false, seed: 20270312, trail: spur });
      pushSample();
    }
    while (stepCount < total) {
      sim.step(DT); stepCount++;
      if (stepCount % 2 === 0) { sim.splat(acc5, true, weight / cellArea); acc5N++; }
      if (stepCount % (stepCount <= 84 ? 4 : 30) === 0) { sim.splat(accAll, false, weight); accAllN++; }
      if (stepCount % 12 === 0 && acc5N > 0) {
        // Mittel über 1 Minute, nur Gangflächen, geglättet. Das Maximum je Fenster zählt.
        for (let c = 0; c < N; c++) tmpA[c] = acc5[c] / acc5N;
        aisleDensity(nav, tmpA, tmpB, tmpC);
        for (let c = 0; c < N; c++) if (tmpB[c] > walkPeak[c]) walkPeak[c] = tmpB[c];
        acc5.fill(0); acc5N = 0;
      }
      if (stuetz.has(stepCount)) pushSample();
      if ((stepCount & 7) === 0) {
        dayData.progress = 0.25 + 0.75 * stepCount / total;
        if (now() - t0 > budgetMs) return false;
      }
    }
    // 3. Auswertung
    finish();
    return true;
  };

  function finish() {
    const S = dayData.samples;
    dayData.boothPeakK = new Int32Array(nB);
    dayData.boothTotal = new Float64Array(nB);
    dayData.boothDwell = new Float32Array(nB);
    for (let i = 0; i < nB; i++) {
      let best = 0, bk = 0;
      for (let k = 0; k < S.length; k++) if (S[k].occB[i] > best) { best = S[k].occB[i]; bk = k; }
      dayData.boothPeakK[i] = bk;
      dayData.boothTotal[i] = S[S.length - 1].cumB[i];
      dayData.boothDwell[i] = S[S.length - 1].dwellB[i];
    }
    dayData.entriesTotal = S[S.length - 1].entries;
    dayData.done = true; dayData.progress = 1; dayData.phase = 'done';
    dayData.TW = TW; dayData.TD = TD;
    sim = null; accAll = acc5 = walkPeak = spur.data = null;
  }

  return dayData;
}

const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

// Schätzung, wie viele Besucher zur Spitze gleichzeitig in der Halle sind (bevor der Tag gerechnet ist)
export function estimatePeak(model) {
  const { day, booths } = model;
  let aw = 0, dw = 0;
  for (const b of booths) { aw += b.attract; dw += b.attract * b.dwellMin; }
  const meanDwell = aw > 0 ? dw / aw : 8;
  const stayH = (4 * (meanDwell + 5.5) + 4) / 60;
  const peakRate = day.visitors / curveIntegralHours(day) * day.curve.reduce((m, p) => Math.max(m, p[1]), 0);
  return peakRate * stayH;
}

export { curveAt };
