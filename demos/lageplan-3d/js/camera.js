// Kamera: Posen als Kreisbahn um einen Zielpunkt (Richtung, Neigung, Abstand), passend zum Bildschirm
// eingepasst, weiches Nachführen, dazu der Modus «Frei erkunden» mit OrbitControls.

import * as THREE from '../vendor/three.module.min.js';
import { OrbitControls } from '../vendor/OrbitControls.js';
import { clamp, lerp, smooth } from './util.js';

const DEG = Math.PI / 180;

export function createRig(model, canvas) {
  const { size } = model;
  const camera = new THREE.PerspectiveCamera(34, 1, 0.6, 5000);
  const view = { w: 1, h: 1, top: 0, right: 0, bottom: 0, left: 0 };
  const cur = { tx: size.w / 2, ty: 0, tz: size.d / 2, az: 0, el: 80 * DEG, dist: 300, fov: 34, ox: 0, oy: 0 };
  const paper = model.paper;        // { x0, z0, x1, z1 }

  // Nahebene mit dem Abstand mitführen: von weit weg reicht die Tiefengenauigkeit sonst nicht
  const nearFor = (dist) => clamp(dist * 0.02, 0.4, 25);

  function basis(az, el) {
    // Blickrichtung von der Kamera zum Ziel
    const fx = -Math.cos(el) * Math.sin(az), fy = -Math.sin(el), fz = -Math.cos(el) * Math.cos(az);
    // rechts = f x oben
    let rx = -fz, rz = fx;
    const ry = 0;
    const rl = Math.hypot(rx, rz) || 1; rx /= rl; rz /= rl;
    // oben = r x f
    const ux = ry * fz - rz * fy, uy = rz * fx - rx * fz, uz = rx * fy - ry * fx;
    return { fx, fy, fz, rx, ry, rz, ux, uy, uz };
  }

  // Kleinster Abstand, bei dem der Quader in die freie Fläche des Bildschirms passt. Gemessen wird die
  // Ausdehnung im Bild, die Mitte gleicht overview() mit einem Versatz aus: So bleibt kein Rand ungenutzt.
  function fitDist(az, el, fov, box, target, pad = 1) {
    const B = basis(az, el);
    const tanV = Math.tan(fov * DEG / 2), aspect = view.w / view.h;
    const safeW = Math.max(0.2, (view.w - view.left - view.right) / view.w) / pad;
    const safeH = Math.max(0.2, (view.h - view.top - view.bottom) / view.h) / pad;
    const corners = [];
    for (const x of [box.x0, box.x1]) for (const y of [box.y0, box.y1]) for (const z of [box.z0, box.z1]) {
      const dx = x - target[0], dy = y - target[1], dz = z - target[2];
      corners.push([dx * B.rx + dy * B.ry + dz * B.rz, dx * B.ux + dy * B.uy + dz * B.uz, dx * B.fx + dy * B.fy + dz * B.fz]);
    }
    const extent = (dist) => {
      let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
      for (const c of corners) {
        const depth = dist + c[2];
        if (depth <= 1) return null;
        const nx = c[0] / depth / (tanV * aspect), ny = c[1] / depth / tanV;
        x0 = Math.min(x0, nx); x1 = Math.max(x1, nx); y0 = Math.min(y0, ny); y1 = Math.max(y1, ny);
      }
      return { hw: (x1 - x0) / 2, hh: (y1 - y0) / 2, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 };
    };
    let lo = 5, hi = 6000;
    for (let i = 0; i < 40; i++) {
      const mid = (lo + hi) / 2;
      const e = extent(mid);
      if (e && e.hw <= safeW && e.hh <= safeH) hi = mid; else lo = mid;
    }
    return { dist: hi, extent };
  }

  const hallBox = (h) => ({ x0: 0, x1: size.w, y0: 0, y1: h, z0: 0, z1: size.d });
  const paperBox = () => ({ x0: paper.x0, x1: paper.x1, y0: 0, y1: 0, z0: paper.z0, z1: paper.z1 });

  // Pose, die die Halle (oder das Papier) aus einer Richtung ganz zeigt
  function overview(azDeg, elDeg, o = {}) {
    const fov = o.fov ?? 34;
    const az = azDeg * DEG, el = elDeg * DEG;
    const usePaper = o.box === 'paper';
    const box = usePaper ? paperBox() : hallBox(o.height ?? size.h * 0.55);
    const target = usePaper ? [(paper.x0 + paper.x1) / 2, 0, (paper.z0 + paper.z1) / 2] : [size.w / 2, (o.height ?? size.h * 0.55) * 0.3, size.d / 2];
    const fit = fitDist(az, el, fov, box, target, o.pad ?? 1.06);
    const dist = fit.dist * (o.zoom ?? 1), mid = fit.extent(dist) || { cx: 0, cy: 0 };
    return {
      tx: target[0], ty: target[1], tz: target[2], az, el, dist, fov,
      ox: (view.left - view.right) / 2 - mid.cx * view.w / 2, oy: (view.top - view.bottom) / 2 + mid.cy * view.h / 2
    };
  }

  function mix(a, b, t) {
    let da = b.az - a.az;
    while (da > Math.PI) da -= 2 * Math.PI;
    while (da < -Math.PI) da += 2 * Math.PI;
    return {
      tx: lerp(a.tx, b.tx, t), ty: lerp(a.ty, b.ty, t), tz: lerp(a.tz, b.tz, t),
      az: a.az + da * t, el: lerp(a.el, b.el, t),
      dist: Math.exp(lerp(Math.log(a.dist), Math.log(b.dist), t)),
      fov: lerp(a.fov, b.fov, t), ox: lerp(a.ox, b.ox, t), oy: lerp(a.oy, b.oy, t)
    };
  }

  function apply(p) {
    const ce = Math.cos(p.el);
    camera.position.set(p.tx + p.dist * ce * Math.sin(p.az), p.ty + p.dist * Math.sin(p.el), p.tz + p.dist * ce * Math.cos(p.az));
    camera.up.set(0, 1, 0);
    camera.lookAt(p.tx, p.ty, p.tz);
    camera.near = nearFor(p.dist);
    camera.fov = p.fov;
    camera.aspect = view.w / view.h;
    if (Math.abs(p.ox) > 0.5 || Math.abs(p.oy) > 0.5) camera.setViewOffset(view.w, view.h, -p.ox, -p.oy, view.w, view.h);
    else camera.clearViewOffset();
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);
  }

  // weich zur Wunschpose (oder mit snap sofort)
  function follow(des, dt, snap, tau = 0.42) {
    if (snap) Object.assign(cur, des);
    else {
      const k = 1 - Math.exp(-dt / tau);
      const m = mix(cur, des, k);
      Object.assign(cur, m);
    }
    apply(cur);
  }

  // ---------------------------------------------------------- Frei erkunden
  const controls = new OrbitControls(camera, canvas);
  controls.enabled = false;
  controls.enableDamping = true; controls.dampingFactor = 0.09;
  controls.maxPolarAngle = Math.PI / 2 - 0.06;
  controls.minPolarAngle = 0.12;
  controls.zoomSpeed = 0.9; controls.rotateSpeed = 0.6; controls.panSpeed = 0.9;
  controls.screenSpacePanning = false;
  controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
  canvas.style.touchAction = 'pan-y';
  let free = false;
  controls.addEventListener('change', () => {
    // Ziel bleibt in der Halle, Kamera über dem Boden
    const t = controls.target;
    t.x = clamp(t.x, 0, size.w); t.z = clamp(t.z, 0, size.d); t.y = clamp(t.y, 0, size.h * 0.5);
    if (camera.position.y < 1.2) camera.position.y = 1.2;
  });

  function setFree(on) {
    if (on === free) return;
    free = on;
    if (on) {
      camera.clearViewOffset(); camera.updateProjectionMatrix();
      controls.target.set(cur.tx, clamp(cur.ty, 0, size.h * 0.5), cur.tz);
      controls.minDistance = 10;
      controls.maxDistance = overview(0, 45, {}).dist * 1.7;
      controls.enabled = true;
      canvas.style.touchAction = 'none';
      controls.update();
    } else {
      controls.enabled = false;
      canvas.style.touchAction = 'pan-y';
      readBack();
    }
  }
  function readBack() {
    // aktuelle Kamera wieder als Pose lesen, damit die Tour weich übernimmt
    const t = controls.target, p = camera.position;
    const dx = p.x - t.x, dy = p.y - t.y, dz = p.z - t.z;
    const dist = Math.hypot(dx, dy, dz) || 1;
    cur.tx = t.x; cur.ty = t.y; cur.tz = t.z; cur.dist = dist;
    cur.el = Math.asin(clamp(dy / dist, -1, 1)); cur.az = Math.atan2(dx, dz);
    cur.fov = camera.fov; cur.ox = 0; cur.oy = 0;
  }
  // Tastatur im freien Modus
  function nudge(dAz, dEl, zoom) {
    if (!free) return;
    readBack();
    cur.az += dAz; cur.el = clamp(cur.el + dEl, 0.1, Math.PI / 2 - 0.08);
    cur.dist = clamp(cur.dist * zoom, controls.minDistance, controls.maxDistance);
    const ce = Math.cos(cur.el);
    camera.position.set(cur.tx + cur.dist * ce * Math.sin(cur.az), cur.ty + cur.dist * Math.sin(cur.el), cur.tz + cur.dist * ce * Math.cos(cur.az));
    camera.lookAt(cur.tx, cur.ty, cur.tz);
    controls.update();
  }
  function focus(x, y, z, dist) {
    if (!free) return;
    readBack();
    controls.target.set(x, y, z);
    const ce = Math.cos(cur.el);
    const d = clamp(dist, controls.minDistance, controls.maxDistance);
    camera.position.set(x + d * ce * Math.sin(cur.az), y + d * Math.sin(cur.el), z + d * ce * Math.cos(cur.az));
    controls.update();
  }

  // ---------------------------------------------------------- Hilfen für Etiketten und Auswahl
  const v = new THREE.Vector3();
  function project(x, y, z, out) {
    v.set(x, y, z).project(camera);
    out.x = (v.x * 0.5 + 0.5) * view.w;
    out.y = (-v.y * 0.5 + 0.5) * view.h;
    out.z = v.z;
    return out;
  }
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  function pick(px, py, booths) {
    ndc.set(px / view.w * 2 - 1, -(py / view.h) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const o = ray.ray.origin, d = ray.ray.direction;
    let best = null, bt = Infinity;
    for (const b of booths) {
      for (const r of b.rects) {
        // Strahl gegen den Quader des Stands
        let t0 = 0, t1 = Infinity, hit = true;
        const lo = [r.x, 0, r.z], hi = [r.x + r.w, Math.max(1.2, b.top), r.z + r.d];
        const oo = [o.x, o.y, o.z], dd = [d.x, d.y, d.z];
        for (let a = 0; a < 3; a++) {
          if (Math.abs(dd[a]) < 1e-9) { if (oo[a] < lo[a] || oo[a] > hi[a]) { hit = false; break; } }
          else {
            let ta = (lo[a] - oo[a]) / dd[a], tb = (hi[a] - oo[a]) / dd[a];
            if (ta > tb) { const s = ta; ta = tb; tb = s; }
            if (ta > t0) t0 = ta; if (tb < t1) t1 = tb;
            if (t0 > t1) { hit = false; break; }
          }
        }
        if (hit && t0 < bt) { bt = t0; best = b; }
      }
    }
    return best;
  }

  // Punkt auf dem Hallenboden unter einem Bildpunkt (für die Lichtlinie)
  function bodenPunkt(px, py) {
    ndc.set(px / view.w * 2 - 1, -(py / view.h) * 2 + 1); ray.setFromCamera(ndc, camera);
    const o = ray.ray.origin, d = ray.ray.direction; if (d.y > -1e-4) return null;
    const t = -o.y / d.y; return [o.x + d.x * t, o.z + d.z * t];
  }

  return {
    camera, controls, cur, view,
    setView(w, h, insets) { view.w = Math.max(1, w); view.h = Math.max(1, h); Object.assign(view, insets); },
    overview, mix, apply, follow, fitDist, hallBox,
    setFree, nudge, bodenPunkt, focus, readBack, project, pick,
    updateFree() {
      controls.update();
      camera.aspect = view.w / view.h;           // sonst ist die Halle nach dem Drehen des Handys gestaucht
      camera.near = nearFor(camera.position.distanceTo(controls.target)); camera.updateProjectionMatrix();
    },
    dispose() { controls.dispose(); }
  };
}

// Den Weg zum Stand ablaufen: Aus der Linie des Standfinders wird ein ruhiger Kamerapfad. Er beginnt am Tor (oder 36 m vor dem
// Ziel), sinkt auf Augenhöhe und hält kurz vor der Front, mit Blick in den Stand.
export function gangPfad(route, booth) {
  const roh = route.points.slice(0, -1), P = [], S = [0];
  for (let i = 1; i < roh.length; i++) S.push(S[i - 1] + Math.hypot(roh[i][0] - roh[i - 1][0], roh[i][1] - roh[i - 1][1]));
  const len = S[S.length - 1], an = (s) => { s = clamp(s, 0, len); let i = 1; while (i < S.length - 1 && S[i] < s) i++; const t = (s - S[i - 1]) / Math.max(1e-6, S[i] - S[i - 1]); return [lerp(roh[i - 1][0], roh[i][0], t), lerp(roh[i - 1][1], roh[i][1], t)]; };
  for (let s = 0; s <= len; s += 0.5) { let x = 0, z = 0, g = 0; for (let d = -5; d <= 5; d += 1) { const w = Math.exp(-d * d / 9), p = an(s + d); x += p[0] * w; z += p[1] * w; g += w; } P.push([x / g, z / g]); }
  const ende = Math.max(0, P.length - 1 - 7), von = Math.max(0, ende - 72);
  // Blick am Schluss: zum Hauptbildschirm, aber nicht weiter als die Mitte des Stands zur Seite
  return { P, von, ende, len, ziel: [lerp(booth.cx, booth.blick[0], 0.55), lerp(booth.cz, booth.blick[1], 0.55)], hoch: Math.min(3.1, booth.h * 0.45) };
}
export function gangPose(pfad, s, view, hallH) {
  const { P, von, ende } = pfad, hoch = view.w < view.h, u = s < 0.75 ? s * 1.12 : 0.84 + 0.16 * (1 - Math.pow(1 - (s - 0.75) / 0.25, 2.1));
  const f = von + (ende - von) * Math.min(1, u), an = (q) => { q = clamp(q, 0, P.length - 1); const i = Math.min(P.length - 2, Math.floor(q)), t = q - i; return P.length < 2 ? P[0] : [lerp(P[i][0], P[i + 1][0], t), lerp(P[i][1], P[i + 1][1], t)]; };
  const p = an(f), v = an(f + 12), a = an(f - 2);
  let dx = v[0] - a[0], dz = v[1] - a[1]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
  // gegen Ende dreht der Blick zum Stand
  const k = smooth(clamp((s - 0.52) / 0.44, 0, 1)); let zx = pfad.ziel[0] - p[0], zz = pfad.ziel[1] - p[1]; const zl = Math.hypot(zx, zz) || 1; zx /= zl; zz /= zl;
  dx = lerp(dx, zx, k); dz = lerp(dz, zz, k); const m = Math.hypot(dx, dz) || 1; dx /= m; dz /= m;
  const oben = 1 - smooth(clamp(s / 0.34, 0, 1)), auge = lerp(1.78, Math.min(6.5, hallH * 0.48), oben), blick = lerp(lerp(2.0, pfad.hoch, k), 1.4, oben), vor = 13;
  return { tx: p[0] + dx * vor, ty: blick, tz: p[1] + dz * vor, az: Math.atan2(-dx, -dz), el: Math.atan2(auge - blick, vor), dist: Math.hypot(vor, auge - blick), fov: hoch ? 66 : 57, ox: 0, oy: (view.top - view.bottom) / 2 * 0.5 };
}
