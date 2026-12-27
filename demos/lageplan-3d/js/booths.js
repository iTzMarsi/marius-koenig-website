// Erzeugt aus den Rechtecken eines Stands die Bauteile des Modells: Wände, Bildschirme, Traversen, Theken, Spielinseln,
// Pflanzen, dazu Lichtquellen und die Stehplätze der Besucher. Alles leitet sich aus Lage, Grösse, Höhe, Art,
// Farbe, Name und der erkannten Front ab. Kein DOM, kein three.js: läuft auch im Worker.
//
// Lokales Raster je Rechteck: u läuft entlang der Front (von links nach rechts, von aussen gesehen),
// v von der Front (0) nach hinten (V). Bauteile (prims): Quader «kiste», Zylinder «zyl», Kugel «kugel», schräge Platte «platte».

import { mulberry32, clamp, hexToRgb, mixRgb } from './util.js';

const FACE_NORMALS = {
  S: { front: [0, 1], back: [0, -1], left: [-1, 0], right: [1, 0] },
  N: { front: [0, -1], back: [0, 1], left: [1, 0], right: [-1, 0] },
  E: { front: [1, 0], back: [-1, 0], left: [0, 1], right: [0, -1] },
  W: { front: [-1, 0], back: [1, 0], left: [0, -1], right: [0, 1] }
};

// Grundfarben der Bauteile (Bildschirmwerte 0..1). Die Standfarbe kommt nur als Akzent dazu.
const C = {
  weiss: [0.93, 0.925, 0.91], hell: [0.72, 0.73, 0.77], grau: [0.36, 0.38, 0.45], matt: [0.13, 0.14, 0.2], schwarz: [0.06, 0.065, 0.1],
  holz: [0.62, 0.45, 0.29], eiche: [0.78, 0.62, 0.44], metall: [0.5, 0.52, 0.6], blatt: [0.2, 0.45, 0.25], blatt2: [0.34, 0.58, 0.29],
  topf: [0.88, 0.86, 0.82], stoff: [0.3, 0.32, 0.4]
};

export function buildBooth(b, size) {
  const rng = mulberry32(b.seed);
  const out = { prims: [], screens: [], banners: [], rings: [], beams: [], pools: [], solids: [], patches: [], staff: [], focus: [], sitzen: false, kante: false };
  b.rects.forEach((r, i) => buildRect(b, r, i === 0, rng, out));

  // ---- Stehplätze: Raster über der freien Fläche aller Rechtecke, in fester Zufallsfolge ----
  // Reicht das grobe Raster nicht für die Kapazität, folgt ein feineres (kleine Stände).
  let spots = [];
  for (const [step, clear] of [[0.85, 0.28], [0.6, 0.14], [0.45, 0.05]]) {
    spots = [];
    for (const r of b.rects) {
      const inset = Math.min(step * 0.65, Math.min(r.w, r.d) * 0.2);
      for (let x = r.x + inset; x <= r.x + r.w - inset + 1e-6; x += step) {
        for (let z = r.z + inset; z <= r.z + r.d - inset + 1e-6; z += step) {
          const px = x + (rng() - 0.5) * step * 0.4, pz = z + (rng() - 0.5) * step * 0.4;
          let ok = true;
          for (const s of out.solids) {
            if (px > s[0] - clear && px < s[2] + clear && pz > s[1] - clear && pz < s[3] + clear) { ok = false; break; }
          }
          if (ok) spots.push(px, pz);
        }
      }
    }
    if (spots.length / 2 >= b.capacity) break;
  }
  if (spots.length === 0) spots.push(b.cx, b.cz);
  const n = spots.length / 2;
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const ax = spots[i * 2], az = spots[i * 2 + 1];
    spots[i * 2] = spots[j * 2]; spots[i * 2 + 1] = spots[j * 2 + 1];
    spots[j * 2] = ax; spots[j * 2 + 1] = az;
  }
  // Blickrichtung je Platz: zum nächsten Bildschirm oder zur nächsten Theke, sonst zur Mitte des Stands
  const dirs = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = spots[i * 2], z = spots[i * 2 + 1];
    let fx = b.cx, fz = b.cz, bd = Infinity;
    for (const f of out.focus) { const d = Math.hypot(f.x - x, f.z - z) * (f.k || 1); if (d < bd) { bd = d; fx = f.x; fz = f.z; } }
    dirs[i] = Math.atan2(fx - x, fz - z) + (rng() - 0.5) * 0.7;
  }

  // Höchster Punkt des Stands (für Etiketten und Auswahlrahmen)
  let top = b.h;
  for (const p of out.prims) top = Math.max(top, p.y + p.h);
  for (const p of out.rings) top = Math.max(top, p.y + p.h);
  const main = out.focus.find((f) => f.main) || { x: b.cx, z: b.cz };

  return {
    prims: out.prims, screens: out.screens, banners: out.banners, rings: out.rings, beams: out.beams, pools: out.pools, patches: out.patches,
    staff: out.staff, spots: new Float32Array(spots), spotDir: dirs, top, sitzen: out.sitzen, kante: out.kante, blick: [main.x, main.z]
  };
}

function buildRect(b, r, isMain, rng, out) {
  const f = r.front;
  const horizontal = f === 'N' || f === 'S';
  const U = horizontal ? r.w : r.d;
  const V = horizontal ? r.d : r.w;
  const H = r.h;
  const area = U * V;
  const { prims, screens, banners, rings, beams, pools, solids, patches, staff, focus } = out;

  const c = hexToRgb(b.color);
  const cd = mixRgb(c, [0.03, 0.035, 0.08], 0.62), cm = mixRgb(c, [0.1, 0.11, 0.17], 0.4), cl = mixRgb(c, [1, 1, 1], 0.5), cg = mixRgb(c, [1, 1, 1], 0.22);

  const toWorld = (u, v) => {
    if (f === 'S') return [r.x + u, r.z + r.d - v];
    if (f === 'N') return [r.x + r.w - u, r.z + v];
    if (f === 'E') return [r.x + r.w - v, r.z + r.d - u];
    return [r.x + v, r.z + u];
  };
  const normals = FACE_NORMALS[f];

  // Quader im lokalen Raster. rolle: Material (siehe ROLLE in scene.js). stage: Reihenfolge im Aufbau
  // (0 Wände, 1 Körper, 2 Details, 3 Traversen und Dächer, 4 Hängendes).
  function kiste(u, v, du, dv, y0, h, rolle, col, stage = 1, solid) {
    if (du <= 0.015 || dv <= 0.015 || h <= 0.01) return null;
    const [xa, za] = toWorld(u, v), [xb, zb] = toWorld(u + du, v + dv);
    const p = {
      t: 'kiste', x: Math.min(xa, xb), z: Math.min(za, zb), w: Math.abs(xb - xa), d: Math.abs(zb - za),
      y: y0, h, rolle, c: col, stage, lu: u, lv: v, ldu: du, ldv: dv
    };
    p.ref = p.x + p.w / 2;
    prims.push(p);
    const isSolid = solid === undefined ? (y0 < 1 && h > 0.7 && du * dv > 0.5) : solid;
    if (isSolid) solids.push([p.x, p.z, p.x + p.w, p.z + p.d]);
    return p;
  }
  function zyl(u, v, rad, y0, h, rolle, col, stage = 1, o = {}) {
    const [x, z] = toWorld(u, v);
    prims.push({ t: 'zyl', x: x - rad, z: z - rad, w: 2 * rad, d: 2 * rad, cx: x, cz: z, r: rad, r2: o.r2 ?? rad, n: o.n || (rad > 0.6 ? 18 : 10), y: y0, h, rolle, c: col, stage, ref: x });
    if (o.solid ?? (y0 < 1 && h > 0.7 && rad > 0.3)) solids.push([x - rad, z - rad, x + rad, z + rad]);
  }
  function kugel(u, v, y, rad, col, stage = 2, sy = 1, rolle = 'blatt') {
    const [x, z] = toWorld(u, v);
    prims.push({ t: 'kugel', x: x - rad, z: z - rad, w: 2 * rad, d: 2 * rad, cx: x, cz: z, cy: y, r: rad, sy, y: y - rad * sy, h: 2 * rad * sy, rolle, c: col, stage, ref: x });
  }
  // schräge Platte (Dach, Markise): vorne auf y0, hinten auf y1
  function platte(u, v, du, dv, y0, y1, rolle, col, stage = 3) {
    const a = toWorld(u, v), b2 = toWorld(u + du, v), c2 = toWorld(u + du, v + dv), d2 = toWorld(u, v + dv);
    const xs = [a[0], b2[0], c2[0], d2[0]], zs = [a[1], b2[1], c2[1], d2[1]];
    const x = Math.min(...xs), z = Math.min(...zs);
    prims.push({ t: 'platte', ecken: [[a[0], y0, a[1]], [b2[0], y0, b2[1]], [c2[0], y1, c2[1]], [d2[0], y1, d2[1]]], su: du, sv: Math.hypot(dv, y1 - y0), x, z, w: Math.max(...xs) - x, d: Math.max(...zs) - z, y: Math.min(y0, y1), h: Math.abs(y1 - y0) + 0.02, rolle, c: col, stage, ref: (Math.min(...xs) + Math.max(...xs)) / 2 });
  }
  const blockZone = (u, v, du, dv) => {
    const [xa, za] = toWorld(u, v), [xb, zb] = toWorld(u + du, v + dv);
    solids.push([Math.min(xa, xb), Math.min(za, zb), Math.max(xa, xb), Math.max(za, zb)]);
  };
  const merke = (u, v, o = {}) => { const [x, z] = toWorld(u, v); focus.push({ x, z, ...o }); };

  // Fläche auf einer Seite eines Quaders: Bildschirm oder Schild
  function onFace(p, face, y0, y1, frac = 0.86, maxW = 1e9, shift = 0) {
    if (!p) return null;
    const n = normals[face];
    const along = face === 'front' || face === 'back' ? p.ldu : p.ldv;
    const width = Math.min(along * frac, maxW);
    let uc, vc;
    if (face === 'front') { uc = p.lu + p.ldu / 2 + shift; vc = p.lv; }
    else if (face === 'back') { uc = p.lu + p.ldu / 2 + shift; vc = p.lv + p.ldv; }
    else if (face === 'left') { uc = p.lu; vc = p.lv + p.ldv / 2 + shift; }
    else { uc = p.lu + p.ldu; vc = p.lv + p.ldv / 2 + shift; }
    const [x, z] = toWorld(uc, vc);
    return { x: x + n[0] * 0.035, z: z + n[1] * 0.035, y: (y0 + y1) / 2, w: width, h: y1 - y0, nx: n[0], nz: n[1], stage: p.stage, ref: p.ref };
  }
  const screen = (q, motif, o = {}) => { if (q && q.w > 0.2 && q.h > 0.15) screens.push({ ...q, motif: motif || '', seed: rng(), halo: o.halo ?? (q.w > 1.2), ...o }); };
  const banner = (q) => { if (isMain && q && q.w > 0.6 && q.h > 0.2) banners.push(q); };

  function pool(u, v, rad, strength = 1, col = null) {
    const [x, z] = toWorld(u, v);
    pools.push({ x, z, r: rad, strength, c: col });
  }
  function beam(u, v, y, tu, tv, spread = 2.0) {
    const [x, z] = toWorld(u, v), [tx, tz] = toWorld(tu, tv);
    beams.push({ x, z, y, tx, tz, r: spread, seed: rng() });
  }
  const flaeche = (u, v, du, dv, col, rolle) => {
    const [xa, za] = toWorld(u, v), [xb, zb] = toWorld(u + du, v + dv);
    patches.push({ x: Math.min(xa, xb), z: Math.min(za, zb), w: Math.abs(xb - xa), d: Math.abs(zb - za), c: col, rolle });
  };
  const person = (u, v, tu, tv, look) => { const [x, z] = toWorld(u, v), [tx, tz] = toWorld(tu, tv); staff.push({ x, z, dir: Math.atan2(tx - x, tz - z), look, ref: x }); };

  // ---- Bausteine ----
  // Traverse: Gitterrahmen auf vier Stützen, daran Scheinwerfer
  function traverse(u0, v0, u1, v1, y, posts = true, lampen = true) {
    const t = 0.34;
    const fr = kiste(u0, v0, u1 - u0, t, y - t, t, 'gitter', C.metall, 3, false);
    kiste(u0, v1 - t, u1 - u0, t, y - t, t, 'gitter', C.metall, 3, false);
    const lf = kiste(u0, v0 + t, t, v1 - v0 - 2 * t, y - t, t, 'gitter', C.metall, 3, false);
    const rt = kiste(u1 - t, v0 + t, t, v1 - v0 - 2 * t, y - t, t, 'gitter', C.metall, 3, false);
    if (posts) {
      for (const [pu, pv] of [[u0, v0], [u1 - t, v0], [u0, v1 - t], [u1 - t, v1 - t]]) {
        kiste(pu, pv, t, t, 0.06, y - t - 0.06, 'gitter', C.metall, 3, false);
        kiste(pu - 0.12, pv - 0.12, t + 0.24, t + 0.24, 0, 0.06, 'glatt', C.matt, 3, false);
      }
    }
    if (lampen) {
      const n = Math.max(2, Math.round((u1 - u0) / 3.2));
      for (let i = 0; i < n; i++) {
        const u = u0 + (i + 0.5) * (u1 - u0) / n;
        zyl(u, v0 + t / 2, 0.13, y - t - 0.4, 0.38, 'glatt', C.schwarz, 3, { n: 8, solid: false });
        zyl(u, v0 + t / 2, 0.105, y - t - 0.43, 0.04, 'leucht', [1, 0.95, 0.85], 3, { n: 8, solid: false });
      }
    }
    return { fr, lf, rt };
  }
  // Banner, das unter einem Balken hängt (beidseitig lesbar)
  function haengebanner(balken, face, height, frac = 0.5, maxW = 14) {
    if (!balken) return;
    const y1 = balken.y - 0.04, y0 = y1 - height;
    const along = face === 'front' || face === 'back' ? balken.ldu : balken.ldv;
    const width = Math.min(along * frac, maxW);
    let p;
    if (face === 'front' || face === 'back') p = kiste(balken.lu + (balken.ldu - width) / 2, balken.lv + balken.ldv / 2 - 0.03, width, 0.06, y0, height, 'stoff', cm, 4, false);
    else p = kiste(balken.lu + balken.ldu / 2 - 0.03, balken.lv + (balken.ldv - width) / 2, 0.06, width, y0, height, 'stoff', cm, 4, false);
    const gegen = { front: 'back', back: 'front', left: 'right', right: 'left' }[face];
    banner(onFace(p, face, y0, y1, 1)); banner(onFace(p, gegen, y0, y1, 1));
  }
  function ringbanner(u, v, rad, y, h) {
    const [x, z] = toWorld(u, v);
    rings.push({ x, z, r: rad, y, h, stage: 4, ref: x });
    for (const a of [0.8, 2.4, 3.9, 5.5]) {
      const [px, pz] = [u + Math.cos(a) * rad * 0.97, v + Math.sin(a) * rad * 0.97];
      kiste(px, pz, 0.03, 0.03, y + h, Math.max(0.6, Math.min(2.4, 13.4 - y - h)), 'glatt', C.metall, 4, false);
    }
  }
  // Lichtkante: LED-Profil rund um die Standfläche, die Linie des Plans wird zur Kante des Stands
  function kante(col = cg, w = 0.16, h = 0.07) {
    out.kante = true;
    kiste(0.02, 0.02, U - 0.04, w, 0, h, 'leucht', col, 0, false);
    kiste(0.02, V - w - 0.02, U - 0.04, w, 0, h, 'leucht', col, 0, false);
    kiste(0.02, w, w, V - 2 * w, 0, h, 'leucht', col, 0, false);
    kiste(U - w - 0.02, w, w, V - 2 * w, 0, h, 'leucht', col, 0, false);
  }
  // Infotheke: Körper in Standfarbe, helle Platte, Lichtfuge
  function theke(u, v, len, tief = 0.7, col = cm) {
    kiste(u + 0.04, v + 0.04, len - 0.08, tief - 0.08, 0, 0.98, 'glatt', col, 1, true);
    kiste(u + 0.02, v + 0.02, len - 0.04, tief - 0.04, 0.9, 0.045, 'leucht', cl, 2, false);
    kiste(u, v, len, tief, 0.98, 0.07, 'glatt', C.weiss, 2, false);
    merke(u + len / 2, v + tief / 2);
  }
  function rundtheke(u, v, rad) {
    zyl(u, v, rad, 0, 0.98, 'platte', cm, 1, { n: 24 });
    zyl(u, v, rad + 0.015, 0.03, 0.05, 'leucht', cl, 2, { n: 24, solid: false });
    zyl(u, v, rad + 0.09, 0.98, 0.07, 'glatt', C.weiss, 2, { n: 24, solid: false });
    zyl(u, v, rad * 0.62, 1.05, 0.012, 'glatt', C.matt, 2, { n: 18, solid: false });
    merke(u, v);
    person(u, v, u, v - 3, 'team'); if (rad > 1.2) person(u + rad * 0.35, v + 0.1, u + 3, v - 1, 'team');
  }
  // Spielinsel: Tisch mit Bildschirmen auf beiden Seiten, davor Hocker
  function insel(u, v, n, quer = false, beide = true) {
    const len = n * 1.2 + 0.2, dp = beide ? 1.25 : 0.7;
    const K = quer ? (a, d2, da, dd, ...rest) => kiste(u + d2, v + a, dd, da, ...rest) : (a, d2, da, dd, ...rest) => kiste(u + a, v + d2, da, dd, ...rest);
    K(0.08, 0.08, len - 0.16, dp - 0.16, 0, 0.7, 'glatt', C.matt, 1, true);
    K(0.05, 0.05, len - 0.1, dp - 0.1, 0.02, 0.05, 'leucht', cg, 2, false);
    K(0, 0, len, dp, 0.7, 0.05, 'glatt', C.weiss, 1, false);
    const [fv, fb] = quer ? ['left', 'right'] : ['front', 'back'];
    for (let i = 0; i < n; i++) {
      const m0 = 0.1 + i * 1.2 + 0.17;
      const mon = K(m0, dp / 2 - 0.035, 0.86, 0.07, 0.9, 0.52, 'glatt', C.schwarz, 2, false);
      K(m0 + 0.38, dp / 2 - 0.02, 0.1, 0.04, 0.75, 0.16, 'glatt', C.schwarz, 2, false);
      screen(onFace(mon, fv, 0.93, 1.39, 0.95), 'spiel', { halo: false });
      if (beide) screen(onFace(mon, fb, 0.93, 1.39, 0.95), 'spiel', { halo: false });
      const hocker = (off) => { const a = m0 + 0.43, q = off; if (quer) { zyl(u + q, v + a, 0.17, 0.42, 0.07, 'stoff', cm, 2, { n: 10, solid: false }); zyl(u + q, v + a, 0.035, 0, 0.42, 'glatt', C.metall, 2, { n: 6, solid: false }); } else { zyl(u + a, v + q, 0.17, 0.42, 0.07, 'stoff', cm, 2, { n: 10, solid: false }); zyl(u + a, v + q, 0.035, 0, 0.42, 'glatt', C.metall, 2, { n: 6, solid: false }); } };
      hocker(-0.38); if (beide) hocker(dp + 0.38);
      if (quer) merke(u + dp / 2, v + m0 + 0.43); else merke(u + m0 + 0.43, v + dp / 2);
    }
  }
  // Leuchtstele mit Plakat, beidseitig
  function stele(u, v, motif, quer = false) {
    const p = quer ? kiste(u, v, 0.24, 1.0, 0, 2.35, 'glatt', C.schwarz, 1, true) : kiste(u, v, 1.0, 0.24, 0, 2.35, 'glatt', C.schwarz, 1, true);
    const [a, b2] = quer ? ['left', 'right'] : ['front', 'back'];
    screen(onFace(p, a, 0.18, 2.25, 0.92), motif, { halo: true }); screen(onFace(p, b2, 0.18, 2.25, 0.92), motif, { halo: true });
  }
  function sofa(u, v, len, col = C.stoff, quer = false) {
    const K = quer ? (a, d2, da, dd, ...rest) => kiste(u + d2, v + a, dd, da, ...rest) : (a, d2, da, dd, ...rest) => kiste(u + a, v + d2, da, dd, ...rest);
    K(0, 0, len, 0.82, 0.08, 0.34, 'stoff', col, 1, false);
    K(0, 0.62, len, 0.22, 0.08, 0.72, 'stoff', col, 1, false);
    K(-0.16, 0, 0.18, 0.84, 0.08, 0.52, 'stoff', col, 1, false); K(len - 0.02, 0, 0.18, 0.84, 0.08, 0.52, 'stoff', col, 1, false);
    for (let i = 0; i < Math.round(len / 1.1); i++) K(0.15 + i * 1.05, 0.44, 0.42, 0.18, 0.42, 0.3, 'stoff', i % 2 ? cl : C.weiss, 2, false);
  }
  function pflanze(u, v, s = 1) {
    zyl(u, v, 0.26 * s, 0, 0.5 * s, 'glatt', C.topf, 2, { r2: 0.32 * s, n: 10, solid: s > 0.9 });
    kugel(u, v, 0.95 * s, 0.42 * s, C.blatt, 2, 1.05);
    kugel(u + 0.2 * s, v + 0.12 * s, 1.35 * s, 0.32 * s, C.blatt2, 2, 1.1);
    kugel(u - 0.18 * s, v - 0.1 * s, 1.25 * s, 0.28 * s, C.blatt, 2, 1.1);
  }
  function baum(u, v, s = 1) {
    kiste(u - 0.75 * s, v - 0.75 * s, 1.5 * s, 1.5 * s, 0, 0.55, 'holz', C.eiche, 1, true);
    zyl(u, v, 0.09 * s, 0.5, 1.9 * s, 'holz', C.holz, 2, { n: 7, solid: false });
    kugel(u, v, 2.75 * s, 1.05 * s, C.blatt, 2, 0.9); kugel(u + 0.6 * s, v + 0.3 * s, 2.5 * s, 0.7 * s, C.blatt2, 2, 0.9);
    kugel(u - 0.55 * s, v + 0.25 * s, 2.45 * s, 0.66 * s, C.blatt, 2, 0.9); kugel(u + 0.1 * s, v - 0.6 * s, 2.6 * s, 0.7 * s, C.blatt2, 2, 0.85);
  }
  function rundtisch(u, v, h = 0.74, stuehle = 0, rad = 0.45) {
    zyl(u, v, 0.045, 0, h, 'glatt', C.metall, 2, { n: 6, solid: false }); zyl(u, v, 0.24, 0, 0.03, 'glatt', C.metall, 2, { n: 10, solid: false });
    zyl(u, v, rad, h, 0.045, 'glatt', C.weiss, 2, { n: 16, solid: false });
    for (let i = 0; i < stuehle; i++) { const a = i / stuehle * 6.283 + rng(); zyl(u + Math.cos(a) * (rad + 0.35), v + Math.sin(a) * (rad + 0.35), 0.19, 0.4, 0.06, 'stoff', cm, 2, { n: 8, solid: false }); }
    if (h > 0.9) merke(u, v, { k: 1.6 });
  }
  // Regal mit Ware: Rückwand, Böden, je Boden eine Reihe Ware (die Stücke malt der Shader)
  function regal(u, v, len, h, quer = false, dp = 0.42, holz = false) {
    const K = quer ? (a, d2, da, dd, ...rest) => kiste(u + d2, v + a, dd, da, ...rest) : (a, d2, da, dd, ...rest) => kiste(u + a, v + d2, da, dd, ...rest);
    const mat = holz ? 'holz' : 'glatt', mc = holz ? C.holz : C.matt;
    K(0, dp - 0.05, len, 0.05, 0, h, mat, mc, 0, false);
    K(0, 0, 0.05, dp, 0, h, mat, mc, 0, false); K(len - 0.05, 0, 0.05, dp, 0, h, mat, mc, 0, false);
    const n = Math.max(2, Math.round(h / 0.48));
    for (let i = 0; i < n; i++) {
      const y = 0.08 + i * (h - 0.1) / n;
      K(0.05, 0, len - 0.1, dp - 0.05, y, 0.03, mat, holz ? C.eiche : C.hell, 1, false);
      K(0.08, 0.06, len - 0.16, dp - 0.14, y + 0.03, (h - 0.1) / n * 0.68, 'ware', cm, 2, false);
    }
    solids.push((() => { const [xa, za] = quer ? toWorld(u, v) : toWorld(u, v), [xb, zb] = quer ? toWorld(u + dp, v + len) : toWorld(u + len, v + dp); return [Math.min(xa, xb), Math.min(za, zb), Math.max(xa, xb), Math.max(za, zb)]; })());
  }
  // Lichterkette zwischen zwei Punkten: kleine leuchtende Kugeln, leicht durchhängend
  function lichterkette(u0, v0, u1, v1, y, n) {
    for (let i = 0; i <= n; i++) { const t = i / n, s = 1 - 4 * (t - 0.5) * (t - 0.5); kugel(u0 + (u1 - u0) * t, v0 + (v1 - v0) * t, y - s * 0.35, 0.07, [1, 0.86, 0.55], 4, 1, 'leucht'); }
  }

  const m = Math.min(0.2, Math.min(U, V) * 0.05);      // Abstand zur Standgrenze, damit Nachbarn nicht flimmern
  const big = area >= 300, mid = area >= 120;
  const motif = b.motif;

  if (!isMain && b.kind !== 'lounge') {
    // Anbau eines L-förmigen Stands: Rückwand und Theke, ohne eigenes Schild
    kiste(m, V - m - 0.3, U - 2 * m, 0.3, 0, H * 0.7, 'platte', C.weiss, 0);
    theke(U * 0.2, Math.max(0.8, V * 0.3), U * 0.6);
    pool(U / 2, V / 2, Math.min(U, V) * 0.8, 0.5);
    return;
  }

  if (b.kind === 'stage') {
    const deckV0 = V * 0.64, deckV1 = V - 0.9, dU0 = U * 0.1, dU1 = U * 0.9, dh = 0.95;
    kiste(dU0, deckV0, dU1 - dU0, deckV1 - deckV0, 0, dh, 'platte', C.schwarz, 0);
    kiste(dU0, deckV0 - 0.06, dU1 - dU0, 0.06, dh - 0.12, 0.1, 'leucht', cg, 1, false);
    for (let i = 0; i < 3; i++) kiste(dU1 - 2.6, deckV0 - 0.35 * (i + 1), 1.4, 0.35, 0, dh - 0.3 * (i + 1), 'glatt', C.matt, 1, false);
    const led = kiste(U * 0.2, deckV1 - 0.5, U * 0.6, 0.4, dh, H - dh, 'glatt', C.schwarz, 1);
    screen(onFace(led, 'front', dh + 0.35, H - 0.2, 0.98), motif);
    for (const [u0, s] of [[U * 0.105, 1], [U * 0.805, -1]]) {
      const sl = kiste(u0, deckV1 - 0.7, U * 0.09, 0.3, dh, (H - dh) * 0.82, 'glatt', C.schwarz, 1);
      screen(onFace(sl, 'front', dh + 0.35, dh + (H - dh) * 0.78, 0.9), motif + '2', { seite: s });
    }
    // Lautsprecherzeilen, an der Traverse gehängt
    for (const u of [dU0 + 0.2, dU1 - 1.15]) for (let i = 0; i < 7; i++) kiste(u, deckV0 - 0.3 + i * 0.03, 0.95, 0.6, H - 0.55 - i * 0.36, 0.33, 'glatt', C.schwarz, 3, false);
    // Presenter-Pult und zwei Leute auf der Bühne
    kiste(U * 0.36, deckV0 + 0.9, 0.7, 0.45, dh, 1.05, 'glatt', cm, 2, false);
    const tr = traverse(dU0 - 0.7, deckV0 - 1.3, dU1 + 0.7, V - m, H + 0.9);
    haengebanner(tr.fr, 'front', clamp(H * 0.15, 0.9, 1.4), 0.42, 12);
    // Sitzreihen mit Mittelgang
    const rowsFrom = 3.0, rowsTo = deckV0 - 2.4;
    for (let v = rowsFrom; v < rowsTo; v += 1.15) {
      const half = (U - 2 * 1.5 - 1.8) / 2;
      if (half > 1.5) for (const u0 of [1.5, U - 1.5 - half]) {
        kiste(u0, v, half, 0.42, 0.4, 0.06, 'reihe', C.grau, 2, false);
        kiste(u0, v - 0.05, half, 0.05, 0.46, 0.4, 'reihe', C.grau, 2, false);
      }
    }
    out.sitzen = true;
    // Regiepult hinten in der Mitte
    kiste(U / 2 - 1.5, 0.7, 3.0, 1.5, 0, 0.25, 'glatt', C.matt, 1, true); kiste(U / 2 - 1.2, 1.4, 2.4, 0.6, 0.25, 0.85, 'glatt', C.schwarz, 2, false);
    person(U / 2 - 0.4, 1.0, U / 2, V, 'team'); person(U / 2 + 0.5, 1.0, U / 2, V, 'team');
    merke(U / 2, V - 1, { main: true, k: 0.2 });
    const nB = clamp(Math.round(U / 5), 3, 6);
    for (let i = 0; i < nB; i++) { const u = lerpN(dU0 + 1, dU1 - 1, i, nB); beam(u, deckV0 - 1.1, H + 0.5, u + (rng() - 0.5) * 4, deckV0 + (deckV1 - deckV0) * 0.4, 1.7); }
    pool(U / 2, (deckV0 + deckV1) / 2, U * 0.46, 1.25); pool(U / 2, deckV0 - 2, U * 0.4, 0.7); pool(U / 2, deckV0 * 0.35, U * 0.36, 0.28);
    kante();
  } else if (b.kind === 'food') {
    const kV0 = V * 0.54;
    const back = kiste(m, V - m - 0.25, U - 2 * m, 0.25, 0, H - 0.4, 'platte', C.matt, 0);
    kiste(m, kV0, 0.2, V - kV0 - m, 0, H - 0.4, 'platte', C.matt, 0); kiste(U - m - 0.2, kV0, 0.2, V - kV0 - m, 0, H - 0.4, 'platte', C.matt, 0);
    kiste(m + 0.4, kV0, U - 2 * m - 0.8, 0.75, 0, 1.05, 'holz', C.holz, 1, true); kiste(m + 0.3, kV0 - 0.06, U - 2 * m - 0.6, 0.9, 1.05, 0.06, 'glatt', C.weiss, 2, false);
    kiste(m + 0.4, V - m - 1.05, U * 0.5, 0.7, 0, 0.92, 'glatt', C.metall, 1, false); kiste(U * 0.68, V - m - 0.95, 1.6, 0.65, 0, 2.0, 'glatt', C.hell, 1, false);
    blockZone(m, kV0, U - 2 * m, V - kV0 - m);
    for (let i = 0; i < Math.max(2, Math.round(U / 4)); i++) person(m + 1.2 + i * (U - 3) / Math.max(1, Math.round(U / 4) - 1 || 1) * 0.92, kV0 + 1.15, m + 1.2, 0, 'kueche');
    merke(U * 0.3, kV0); merke(U * 0.7, kV0);
    // Pergola aus Holzlatten: von oben sieht man hinein
    const y = H - 0.25;
    kiste(m, kV0 - 1.1, U - 2 * m, 0.16, y - 0.2, 0.2, 'holz', C.eiche, 3, false); kiste(m, V - m - 0.2, U - 2 * m, 0.16, y - 0.2, 0.2, 'holz', C.eiche, 3, false);
    for (let u = m; u < U - m; u += 0.62) kiste(u, kV0 - 1.25, 0.1, V - kV0 + 1.2 - m, y, 0.12, 'holz', C.eiche, 3, false);
    for (const u of [m, U - m - 0.16]) kiste(u, kV0 - 1.1, 0.16, 0.16, 0, y - 0.2, 'holz', C.eiche, 3, false);
    const schild = kiste(U / 2 - Math.min(U * 0.4, 4.2), kV0 - 1.16, Math.min(U * 0.8, 8.4), 0.08, H - 0.05, 0.85, 'glatt', cm, 4, false);
    banner(onFace(schild, 'front', H - 0.02, H + 0.77, 0.985)); banner(onFace(schild, 'back', H - 0.02, H + 0.77, 0.985));
    const nS = clamp(Math.floor(U / 3.6), 2, 4);
    for (let i = 0; i < nS; i++) screen(onFace(back, 'front', H - 1.75, H - 0.55, 2.1 / (U - 2 * m), 2.1, (i - (nS - 1) / 2) * 2.35), motif || 'karte1', { teil: i });
    for (let u = 1.5; u < U - 1; u += 2.5) for (let v = 1.2; v < kV0 - 2; v += 2.0) rundtisch(u + (rng() - 0.5) * 0.4, v + (rng() - 0.5) * 0.3, 1.08);
    lichterkette(0.4, 0.3, U - 0.4, 0.3, 3.0, Math.round(U / 0.8)); lichterkette(0.4, kV0 - 1.2, U - 0.4, kV0 - 1.2, 3.0, Math.round(U / 0.8));
    for (const u of [0.35, U - 0.35]) zyl(u, 0.3, 0.04, 0, 3.05, 'glatt', C.metall, 2, { n: 6, solid: false });
    pflanze(0.7, 0.8, 1); pflanze(U - 0.7, 0.8, 1);
    flaeche(m, kV0 - 1.2, U - 2 * m, V - kV0 + 1.2 - m, C.eiche, 'holz');
    pool(U / 2, V * 0.68, Math.min(U, V) * 0.85, 1.0, [1, 0.8, 0.5]); pool(U * 0.25, V * 0.22, V * 0.45, 0.55, [1, 0.8, 0.5]); pool(U * 0.75, V * 0.22, V * 0.45, 0.55, [1, 0.8, 0.5]);
  } else if (b.kind === 'merch') {
    const back = kiste(m, V - m - 0.2, U - 2 * m, 0.2, 0, H - 0.2, 'platte', cd, 0);
    banner(onFace(back, 'front', H - 1.35, H - 0.4, 0.7, 7));
    regal(m + 0.2, V - m - 0.65, U - 2 * m - 0.4, 2.3);
    if (V > 5) regal(m, V * 0.3, V * 0.62 - 0.4, 2.0, true);
    const nG = Math.max(1, Math.floor((U - 3) / 2.7));
    for (let i = 0; i < nG; i++) { const u = lerpN(2.2, U - 1.9, i, nG); if (V > U) { regal(1.6, V * 0.24 + i * 2.6, U - 3.0, 1.45); } else { regal(u, V * 0.26, V * 0.42, 1.45, true); } }
    if (V > U) for (let v = V * 0.24 + nG * 2.6; v < V - 3.2; v += 2.6) regal(1.6, v, U - 3.0, 1.45);
    theke(U - 3.0, 0.8, 2.3); person(U - 1.9, 1.75, U - 1.9, 0, 'team');
    stele(0.5, 0.5, 'plakat', true);
    if (Math.min(U, V) >= 8) {
      const s = Math.min(2.0, Math.min(U, V) * 0.22);
      const w = kiste(U / 2 - s / 2, V * 0.45 - s / 2, s, s, H + 0.5, 0.95, 'stoff', cm, 4, false);
      for (const q of ['front', 'back', 'left', 'right']) banner(onFace(w, q, H + 0.52, H + 1.43, 0.98));
      for (const [du, dv] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) kiste(U / 2 + du * s * 0.45, V * 0.45 + dv * s * 0.45, 0.025, 0.025, H + 1.45, 2.2, 'glatt', C.metall, 4, false);
    }
    kante();
    pool(U * 0.35, V * 0.35, Math.min(U, V) * 0.55, 0.85); pool(U * 0.65, V * 0.7, Math.min(U, V) * 0.55, 0.85);
  } else if (b.kind === 'lounge') {
    const pw = Math.min(U - 1.2, 5);
    if (isMain && pw > 1.5) {
      kiste(U / 2 - pw / 2, 0.3, 0.12, 0.12, 0, 2.9, 'holz', C.eiche, 0, false); kiste(U / 2 + pw / 2 - 0.12, 0.3, 0.12, 0.12, 0, 2.9, 'holz', C.eiche, 0, false);
      const sturz = kiste(U / 2 - pw / 2, 0.3, pw, 0.1, 2.3, 0.6, 'glatt', cm, 1, false);
      banner(onFace(sturz, 'front', 2.33, 2.87, 0.98)); banner(onFace(sturz, 'back', 2.33, 2.87, 0.98));
    }
    if (b.setup === 'automaten') {
      // Spielautomaten in zwei Reihen, Rücken an Rücken
      for (const [v, face] of [[V * 0.36, 'front'], [V * 0.36 + 0.85, 'back']]) for (let u = 1.2; u < U - 1.6; u += 1.15) {
        const kasten = kiste(u, v, 0.8, 0.8, 0, 1.75, 'glatt', [cd, C.matt, cm][Math.floor(rng() * 3)], 1, true);
        const kopf = kiste(u, v + (face === 'front' ? 0.1 : 0.05), 0.8, 0.65, 1.75, 0.28, 'leucht', [cl, [1, 0.7, 0.4], [0.6, 0.75, 1]][Math.floor(rng() * 3)], 2, false);
        screen(onFace(kasten, face, 0.95, 1.55, 0.78), 'spiel', { halo: true }); merke(u + 0.4, v + 0.4); void kopf;
      }
      regal(m + 0.2, V - m - 0.6, U - 2 * m - 0.4, 1.9); pflanze(0.7, 0.9); pflanze(U - 0.7, 0.9);
    } else if (b.setup === 'tische') {
      for (let u = 1.7; u < U - 1; u += 2.7) for (let v = 1.9; v < V - 1; v += 2.4) {
        kiste(u - 0.6, v - 0.45, 1.2, 0.9, 0.7, 0.05, 'holz', C.eiche, 2, false); kiste(u - 0.06, v - 0.06, 0.12, 0.12, 0, 0.7, 'glatt', C.metall, 2, false);
        kiste(u - 0.3, v - 0.25, 0.55, 0.45, 0.75, 0.02, 'ware', cm, 2, false);
        for (const [a, d2] of [[-0.35, -0.8], [0.35, -0.8], [-0.35, 0.8], [0.35, 0.8]]) zyl(u + a, v + d2, 0.19, 0.42, 0.05, 'stoff', C.stoff, 2, { n: 8, solid: false });
        merke(u, v);
      }
      out.sitzen = true; regal(m + 0.2, V - m - 0.6, U - 2 * m - 0.4, 1.9, false, 0.42, true);
    } else {
      const baeume = b.setup === 'baeume' || area > 150;
      if (baeume) for (let u = 2.6; u < U - 1.5; u += 5.6) { baum(u, V * 0.52, 0.95); kiste(u - 1.5, V * 0.52 - 1.45, 3.0, 0.4, 0.3, 0.12, 'holz', C.eiche, 1, false); kiste(u - 1.5, V * 0.52 + 1.05, 3.0, 0.4, 0.3, 0.12, 'holz', C.eiche, 1, false); }
      for (let u = baeume ? 5.4 : 1.3; u < U - 1.6; u += baeume ? 5.6 : 3.6) for (let v = 1.8; v < V - 1.6; v += 3.1) {
        sofa(u - 0.9, v, 1.9, [C.stoff, mixRgb(c, C.stoff, 0.45)][Math.floor(rng() * 2)]); rundtisch(u, v - 0.75, 0.42, 0, 0.38);
      }
      if (!baeume) { pflanze(0.6, V - 0.7, 1.15); pflanze(U - 0.6, V - 0.7, 1.15); pflanze(0.6, 0.8); }
    }
    flaeche(m, m, U - 2 * m, V - 2 * m, b.setup === 'automaten' ? cd : [0.42, 0.5, 0.38], 'rasen');
    pool(U * 0.3, V / 2, Math.min(U, V) * 0.7, 0.55, [1, 0.87, 0.66]); pool(U * 0.72, V / 2, Math.min(U, V) * 0.7, 0.55, [1, 0.87, 0.66]);
  } else if (b.kind === 'service') {
    const back = kiste(m, V - m - 0.2, U - 2 * m, 0.2, 0, H, 'platte', C.weiss, 0);
    banner(onFace(back, 'front', H - 0.85, H - 0.12, 0.9, 6.5));
    theke(U * 0.14, Math.max(0.9, V * 0.3), U * 0.72, 0.75, C.eiche);
    for (let i = 0; i < Math.max(1, Math.round(U / 3.5)); i++) person(U * 0.24 + i * U * 0.24, Math.max(0.9, V * 0.3) + 1.2, U * 0.3, 0, 'team');
    if (/garderobe/i.test(b.name)) for (let v = V * 0.52; v < V - 0.9; v += 1.1) { kiste(U * 0.12, v, U * 0.76, 0.05, 1.65, 0.04, 'glatt', C.metall, 1, false); kiste(U * 0.14, v - 0.16, U * 0.72, 0.38, 0.6, 1.03, 'ware', C.stoff, 2, false); }
    else screen(onFace(back, 'front', 0.75, H - 1.05, 0.5, 3.2), 'karte');
    kiste(m, V * 0.45, 0.15, V * 0.55 - m, 0, H * 0.7, 'platte', C.weiss, 0);
    pflanze(U - 0.6, 0.7);
    pool(U / 2, V * 0.45, Math.min(U, V) * 0.75, 0.7, [1, 0.92, 0.8]);
  } else if (b.kind === 'indie' || !mid) {
    const back = kiste(m, V - m - 0.16, U - 2 * m, 0.16, 0, H, 'platte', C.weiss, 0);
    const links = rng() < 0.5;
    const seite = kiste(links ? m : U - m - 0.14, V * 0.38, 0.14, V * 0.62 - m, 0, H, 'platte', C.weiss, 0);
    screen(onFace(back, 'front', 0.55, H - 0.85, 0.5, 3.2, links ? U * 0.18 : -U * 0.18), 'plakat', { halo: true });
    banner(onFace(back, 'front', H - 0.72, H - 0.1, 0.94, 5.4)); void seite;
    kiste(m, V - m - 0.3, U - 2 * m, 0.1, H, 0.07, 'leucht', cg, 2, false);
    const quer = V > U * 1.15;
    if (V > 5) insel(quer ? U * 0.36 : U * 0.3, V * 0.3, 2, quer);
    theke(links ? U - 2.0 : 0.4, 0.7, 1.6, 0.6); person(links ? U - 1.2 : 1.2, 1.7, U / 2, 0, 'team');
    kiste(links ? U - 0.75 : 0.35, V - 1.3, 0.4, 0.4, 0, 1.15, 'glatt', cm, 2, false);
    kante(cg, 0.13, 0.05);
    pool(U / 2, V * 0.62, Math.min(U, V) * 0.62, 0.9); pool(U / 2, V * 0.25, Math.min(U, V) * 0.5, 0.45);
  } else {
    // ---- Aussteller, mittel und gross ----
    kante();
    const variante = big ? hashVariante(b.seed) : 3;
    const hw = H * 0.9;
    if (variante === 1) {
      // Galerie: rechts hinten ein zweites Geschoss mit Geländer und Treppe, links die LED-Wand
      const wand = kiste(U * 0.04, V - m - 0.55, U * 0.5, 0.5, 0, hw, 'glatt', C.schwarz, 0);
      screen(onFace(wand, 'front', 0.5, hw - 0.2, 0.98), motif);
      banner(onFace(wand, 'back', hw - 1.7, hw - 0.5, 0.6, 9));
      const g0 = U * 0.58, gw = U * 0.37, gv = V * 0.4, gd = V * 0.52, gy = 2.9;
      kiste(g0, gv, gw, gd, gy, 0.22, 'glatt', C.weiss, 1, false);
      kiste(g0 + 0.05, gv + 0.05, gw - 0.1, gd - 0.1, gy + 0.22, 0.02, 'holz', C.eiche, 1, false);
      const band = kiste(g0, gv - 0.07, gw, 0.07, gy - 0.35, 0.92, 'glatt', cm, 2, false);
      banner(onFace(band, 'front', gy - 0.32, gy + 0.54, 0.7, 7));
      kiste(g0, gv - 0.08, gw, 0.05, gy - 0.4, 0.05, 'leucht', cg, 2, false);
      for (const [pu, pv] of [[g0 + 0.1, gv + 0.15], [g0 + gw - 0.35, gv + 0.15], [g0 + 0.1, gv + gd - 0.4], [g0 + gw - 0.35, gv + gd - 0.4]]) kiste(pu, pv, 0.25, 0.25, 0, gy, 'glatt', C.weiss, 0, true);
      gelaender(g0, gv + 0.05, gw, 0, gy + 0.24); gelaender(g0 + gw - 0.05, gv, 0, gd, gy + 0.24); gelaender(g0 + 0.02, gv + 1.5, 0, gd - 1.5, gy + 0.24);
      for (let i = 0; i < 10; i++) kiste(g0 - 0.3 * (10 - i), gv + 0.2, 0.32, 1.2, 0.26 + i * 0.29, 0.06, 'holz', C.eiche, 1, false);
      blockZone(g0 - 3, gv + 0.1, 3, 1.4);
      kiste(g0, V - m - 0.35, gw, 0.3, 0, hw, 'platte', cd, 0); kiste(g0 + gw * 0.12, V - m - 0.42, gw * 0.76, 0.06, gy + 0.9, 1.3, 'glatt', cm, 2, false);
      sofaOben(g0 + 1.0, gv + 1.3, gy + 0.24); pflanzeOben(g0 + gw - 0.8, gv + gd - 1.2, gy + 0.24);
      staffOben(g0 + gw * 0.5, gv + 0.9, gy + 0.24, g0 + gw * 0.5, 0);
      const bw2 = kiste(g0 + 0.4, gv + gd * 0.55, gw - 0.8, 0.12, 0, gy, 'platte', C.weiss, 1); screen(onFace(bw2, 'front', 0.7, 2.4, 0.6, 5), motif + '2');
      insel(U * 0.08, V * 0.18, 4); insel(U * 0.08, V * 0.44, 4); insel(U * 0.36, V * 0.18, 3);
      rundtheke(U * 0.8, V * 0.17, 1.35);
      const tr = traverse(0.5, 0.5, U * 0.55, V - 0.4, H + 0.7);
      haengebanner(tr.fr, 'front', clamp(H * 0.17, 0.9, 1.3), 0.6, 9); haengebanner(tr.lf, 'left', 1.0, 0.45, 8);
    } else if (variante === 2) {
      // Arena: breite LED-Wand mit Podest, Sitzstufen, Bogen am Eingang
      const wand = kiste(U * 0.05, V - m - 0.55, U * 0.9, 0.5, 0, hw, 'glatt', C.schwarz, 0);
      screen(onFace(wand, 'front', 1.0, hw - 0.2, 0.985), motif);
      banner(onFace(wand, 'back', hw - 1.8, hw - 0.5, 0.5, 11));
      kiste(U * 0.2, V - 4.4, U * 0.6, 3.6, 0, 0.5, 'platte', C.schwarz, 0, true); kiste(U * 0.2, V - 4.45, U * 0.6, 0.06, 0.38, 0.08, 'leucht', cg, 1, false);
      person(U * 0.42, V - 2.8, U * 0.45, 0, 'buehne'); person(U * 0.52, V - 3.1, U * 0.5, 0, 'buehne');
      for (let i = 0; i < 3; i++) { kiste(U * 0.24, V * 0.42 - i * 1.0, U * 0.52, 0.55, 0, 0.42 + 0.0 * i, 'glatt', i % 2 ? cm : C.grau, 1, false); }
      const pu0 = U * 0.36, pw = U * 0.28;
      kiste(pu0, 0.35, 0.6, 0.6, 0, H * 0.72, 'glatt', cm, 0); kiste(pu0 + pw - 0.6, 0.35, 0.6, 0.6, 0, H * 0.72, 'glatt', cm, 0);
      const bogen = kiste(pu0, 0.35, pw, 0.6, H * 0.72, 1.25, 'glatt', cm, 1, false);
      banner(onFace(bogen, 'front', H * 0.72 + 0.08, H * 0.72 + 1.17, 0.96)); banner(onFace(bogen, 'back', H * 0.72 + 0.08, H * 0.72 + 1.17, 0.96));
      kiste(pu0 + 0.62, 0.33, pw - 1.24, 0.64, H * 0.72 - 0.05, 0.05, 'leucht', cl, 2, false);
      insel(U * 0.05, V * 0.2, 3, true); insel(U * 0.05 + 3.2, V * 0.2, 3, true); insel(U * 0.95 - 1.3, V * 0.2, 3, true); insel(U * 0.95 - 4.5, V * 0.2, 3, true);
      stele(pu0 - 1.8, 0.6, motif + '2'); stele(pu0 + pw + 0.8, 0.6, motif + '2');
      rundtheke(U * 0.84, V * 0.72, 1.1); merke(U / 2, V - 1, { main: true, k: 0.7 });
      const tr = traverse(0.5, 0.5, U - 0.5, V - 0.4, H + 0.7);
      haengebanner(tr.lf, 'left', 1.1, 0.42, 9); haengebanner(tr.rt, 'right', 1.1, 0.42, 9);
    } else {
      // Turm (gross) oder kompakter Stand (mittel): LED-Wand, Medienturm, Spielinseln, Ringbanner
      const wand = kiste(U * 0.05, V - m - 0.55, U * 0.9, 0.5, 0, hw, 'glatt', C.schwarz, 0);
      screen(onFace(wand, 'front', 0.55, hw - 0.2, 0.985), motif);
      banner(onFace(wand, 'back', hw - 1.7, hw - 0.5, 0.55, 10));
      const spiegel = rng() < 0.5;
      const S = (u, du = 0) => (spiegel ? U - u - du : u);
      if (big) {
        const s = clamp(Math.min(U, V) * 0.2, 2.6, 4.2), tu = S(U * 0.2, s), tv = V * 0.34;
        const turm = kiste(tu, tv, s, s, 0, H - 1.0, 'glatt', C.schwarz, 1);
        const krone = kiste(tu - 0.18, tv - 0.18, s + 0.36, s + 0.36, H - 1.0, 1.15, 'glatt', cm, 2, false);
        for (const q of ['front', 'back', 'left', 'right']) { screen(onFace(turm, q, 0.4, H - 1.25, 0.94), motif + '2'); banner(onFace(krone, q, H - 0.92, H + 0.07, 0.97)); }
        kiste(tu - 0.2, tv - 0.2, s + 0.4, s + 0.4, H - 1.06, 0.06, 'leucht', cl, 2, false);
        ringbanner(S(U * 0.66), V * 0.42, clamp(Math.min(U, V) * 0.19, 2.2, 4), H + 0.8, 1.25);
        insel(S(U * 0.5, 5), V * 0.2, 4); insel(S(U * 0.5, 5), V * 0.47, 4); insel(S(U * 0.5 + 6.2, 1.25), V * 0.22, 4, true);
        rundtheke(S(U * 0.1), V * 0.16, 1.3); sofa(S(U * 0.05, 2.2), V * 0.72, 2.2, cd); pflanze(S(U * 0.04 + 0.3), V * 0.62, 1.2); pflanze(S(U * 0.96 - 0.3), V * 0.8, 1.2);
        stele(S(U * 0.33, 1), 0.6, motif + '2'); stele(S(U * 0.92, 1), 0.6, 'plakat');
        const tr = traverse(0.5, 0.5, U - 0.5, V - 0.4, H + 0.7);
        haengebanner(tr.fr, 'front', clamp(H * 0.16, 0.9, 1.3), 0.4, 11); haengebanner(tr.lf, 'left', 1.05, 0.42, 8); haengebanner(tr.rt, 'right', 1.05, 0.42, 8);
      } else {
        insel(S(U * 0.12, 5), V * 0.24, 4); insel(S(U * 0.12, 5), V * 0.54, 4); insel(S(U * 0.55, 1.25), V * 0.2, 3, true);
        rundtheke(S(U * 0.86), V * 0.22, 1.0); stele(S(U * 0.68, 1), 0.5, motif + '2');
        sofa(S(U * 0.76, 1.9), V * 0.62, 1.9, cd); pflanze(S(U * 0.955), V * 0.6, 1.1);
        const tr = traverse(0.4, 0.4, U - 0.4, V - 0.3, H + 0.6);
        haengebanner(tr.fr, 'front', clamp(H * 0.18, 0.85, 1.2), 0.44, 9); haengebanner(tr.lf, 'left', 0.95, 0.5, 6); haengebanner(tr.rt, 'right', 0.95, 0.5, 6);
      }
    }
    merke(U / 2, V - 1, { main: true, k: 1.4 });
    flaeche(m + 0.2, V * 0.72, U - 2 * m - 0.4, V * 0.26 - m, mixRgb(c, [0.05, 0.05, 0.1], 0.55), 'teppich');
    const nB = clamp(Math.round(U / 7), 2, 4);
    for (let i = 0; i < nB; i++) { const u = lerpN(2.5, U - 2.5, i, nB); beam(u, 0.7, H + 0.3, u + (rng() - 0.5) * 3, V * (0.3 + rng() * 0.15), 1.6); }
    pool(U / 2, V * 0.88, U * 0.5, 1.2, mixRgb(c, [1, 1, 1], 0.35)); pool(U * 0.25, V * 0.38, Math.min(U, V) * 0.42, 0.75, [1, 0.94, 0.86]); pool(U * 0.75, V * 0.38, Math.min(U, V) * 0.42, 0.75, [1, 0.94, 0.86]);
  }

  // ---- Hilfen für das Obergeschoss ----
  function gelaender(u, v, du, dv, y) {
    const w = Math.max(du, 0.035), d = Math.max(dv, 0.035);
    kiste(u, v, w, d, y + 0.98, 0.05, 'glatt', C.metall, 2, false);
    kiste(u, v, w, d, y + 0.08, 0.86, 'glas', cl, 2, false);
  }
  function sofaOben(u, v, y) {
    kiste(u, v, 2.0, 0.8, y + 0.05, 0.35, 'stoff', C.stoff, 2, false); kiste(u, v + 0.6, 2.0, 0.2, y + 0.05, 0.7, 'stoff', C.stoff, 2, false);
    zyl(u + 1, v - 0.6, 0.35, y + 0.35, 0.04, 'glatt', C.weiss, 2, { n: 14, solid: false });
  }
  function pflanzeOben(u, v, y) { zyl(u, v, 0.25, y, 0.45, 'glatt', C.topf, 2, { n: 10, solid: false }); kugel(u, v, y + 0.9, 0.42, C.blatt, 2, 1.1); kugel(u + 0.15, v, y + 1.25, 0.3, C.blatt2, 2, 1.1); }
  function staffOben(u, v, y, tu, tv) { const [x, z] = toWorld(u, v), [tx, tz] = toWorld(tu, tv); staff.push({ x, z, y, dir: Math.atan2(tx - x, tz - z), look: 'team', ref: x }); staff.push({ x: x + 0.7, z: z + 0.1, y, dir: Math.atan2(tx - x, tz - z) + 0.9, look: 'gast', ref: x }); }
}

function hashVariante(seed) { return (seed >>> 7) % 3; }
function lerpN(a, b, i, n) { return n <= 1 ? (a + b) / 2 : a + (b - a) * (i / (n - 1)); }
