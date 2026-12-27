// Die 3D-Szene: Papierplan als Boden, Modell, Licht, Besucher, Datenebenen.
//
// Der ganze Aufbau hängt an einem einzigen Wert, der Lichtlinie (uLine, x in Metern). Rechts davon liegt der Plan auf
// Papier, links davon steht die Halle. Dazwischen entsteht sie: zuerst leuchten die Striche auf, dann wachsen die Bauteile
// als weisses Modell, nach rund 20 Metern kommen Material, Licht und Leute dazu. Wer die Linie zieht, baut die Halle.
//
// Eigene, schlanke Shader. Farben werden direkt als Bildschirmwerte gerechnet. createRenderer() einmal pro Seite,
// createScene() einmal pro Halle (dispose() gibt alles wieder frei).

import * as THREE from '../vendor/three.module.min.js';
import { hexToRgb, mixRgb, clamp } from './util.js';
import { paperLayout, drawPlan, drawDetect, drawFloor, drawLight, groundMap, drawBannerAtlas, drawWallSigns, drawTable } from './plan.js';
import { motivAtlas } from './motive.js';
import { menschGeometrie } from './figur.js';

export const HEAT_MAX = 1.6;                // Personen pro m² am oberen Ende der Farbskala
const RISE = 7, MAT0 = 19, MAT1 = 31;       // Meter hinter der Linie: Wachstum eines Bauteils, Beginn und Ende von Material und Licht
export const LINE_END = 46;                 // so weit hinter der Halle ist alles fertig gebaut
const STUFE = [1.0, 2.6, 5.0, 8.0, 10.5];   // Versatz der Bauteile in Metern: Wände, Körper, Details, Traversen, Hängendes
const SUN = new THREE.Vector3(-0.55, 0.78, 0.36).normalize();
const ROLLE = { glatt: 0, platte: 1, holz: 2, gitter: 3, leucht: 4, blatt: 5, wand: 6, reihe: 7, ware: 8, streifen: 9, volant: 10, glas: 11, stoff: 12 };

// Lichtstimmung: dunkle Halle mit farbigem Licht
const LOOK = { ambLo: [0.13, 0.14, 0.235], ambHi: [0.25, 0.27, 0.40], key: [0.17, 0.18, 0.25], dim: [0.19, 0.205, 0.33], glow: 1.12, light: 1.02, nebel: [0.075, 0.085, 0.2] };

export function createRenderer(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
  // Nach einem Verlust der Grafik (App am Handy gewechselt) stellt three.js den Grund auf Schwarz zurück, darum dann nochmals
  const grund = () => renderer.setClearColor(0x14163a, 1);
  grund(); canvas.addEventListener('webglcontextrestored', grund);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  return renderer;
}

// ---------------------------------------------------------------- gemeinsame Shaderteile

const GLSL = /* glsl */`
  uniform float uLine, uTime, uGrey, uGlowK, uLightK, uFog, uSparen;
  uniform vec3 uSun, uAmbLo, uAmbHi, uKey, uFogCol, uKam;
  uniform vec2 uHall;
  uniform mat4 uSchattenMat;
  const float RISE = ${RISE.toFixed(1)}, MAT0 = ${MAT0.toFixed(1)}, MAT1 = ${MAT1.toFixed(1)};
  // Höhe eines Bauteils: 0 vor der Linie, 1 fertig, mit leichtem Überschwingen
  float growAt(vec2 r) { float t = clamp((uLine - r.x - r.y) / RISE, 0.0, 1.0), u = t - 1.0; return 1.0 + 2.1 * u * u * u + 1.1 * u * u; }
  float matAt(float x) { return smoothstep(MAT0, MAT1, uLine - x); }
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  vec3 grau(vec3 c, float k) { return mix(c, vec3(dot(c, vec3(0.30, 0.59, 0.11))) * vec3(0.84, 0.90, 1.06) * k, uGrey); }
  vec3 dunst(vec3 c, vec3 p) { float d = distance(p, uKam); return mix(c, uFogCol, (1.0 - exp(-max(d - 12.0, 0.0) * uFog)) * 0.85); }
`;
const GLSL_SCHATTEN = /* glsl */`
  uniform highp sampler2DShadow tSchatten; uniform float uSchattenPx;
  float sonne(vec3 p, vec3 n) {
    vec3 q = (uSchattenMat * vec4(p + n * 0.1, 1.0)).xyz;
    if (q.x < 0.0 || q.x > 1.0 || q.y < 0.0 || q.y > 1.0 || q.z > 1.0) return 1.0;
    float o = uSchattenPx * 0.9; q.z -= 0.0009;
    return (texture(tSchatten, q + vec3(-o, -o * 0.4, 0.0)) + texture(tSchatten, q + vec3(o * 0.4, -o, 0.0)) + texture(tSchatten, q + vec3(o, o * 0.4, 0.0)) + texture(tSchatten, q + vec3(-o * 0.4, o, 0.0))) * 0.25;
  }
`;

// ---------------------------------------------------------------- Geometrie sammeln

const IKO = (() => { const g = new THREE.IcosahedronGeometry(1, 1), p = g.attributes.position.array, out = []; for (let i = 0; i < p.length; i += 3) { const l = Math.hypot(p[i], p[i + 1], p[i + 2]); out.push([p[i] / l, p[i + 1] / l, p[i + 2] / l]); } g.dispose(); return out; })();
const IKO0 = (() => { const g = new THREE.IcosahedronGeometry(1, 0), p = g.attributes.position.array, out = []; for (let i = 0; i < p.length; i += 3) out.push([p[i], p[i + 1], p[i + 2]]); g.dispose(); return out; })();

class Sammler {
  constructor() { this.pos = []; this.nrm = []; this.col = []; this.fl = []; this.ref = []; this.idx = []; this.n = 0; }
  // Viereck a, b, c, d gegen den Uhrzeigersinn von aussen. a→b ist die Richtung u (su Meter), a→d die Richtung v (sv Meter)
  viereck(a, b, c, d, n, su, sv, rolle, col, ref, tausch = false) {
    const e = [a, b, c, d], uv = tausch ? [[0, 0], [0, su], [sv, su], [sv, 0]] : [[0, 0], [su, 0], [su, sv], [0, sv]], s = tausch ? [sv, su] : [su, sv];
    for (let k = 0; k < 4; k++) {
      this.pos.push(e[k][0], e[k][1], e[k][2]); this.nrm.push(n[0] * 127, n[1] * 127, n[2] * 127, rolle);
      this.col.push(col[0] * 255, col[1] * 255, col[2] * 255, 255); this.fl.push(uv[k][0], uv[k][1], s[0], s[1]); this.ref.push(ref[0], ref[1]);
    }
    const i = this.n; this.idx.push(i, i + 1, i + 2, i, i + 2, i + 3); this.n += 4;
  }
  kiste(x, y, z, w, h, d, rolle, col, ref, nur) {
    const x1 = x + w, y1 = y + h, z1 = z + d, F = (n, ...r) => { if (!nur || nur(n)) this.viereck(...r); };
    const lang = rolle === ROLLE.gitter;
    F([0, 1, 0], ...(w >= d ? [[x, y1, z1], [x1, y1, z1], [x1, y1, z], [x, y1, z], [0, 1, 0], w, d] : [[x1, y1, z1], [x1, y1, z], [x, y1, z], [x, y1, z1], [0, 1, 0], d, w]), rolle, col, ref);
    F([0, 0, 1], [x, y, z1], [x1, y, z1], [x1, y1, z1], [x, y1, z1], [0, 0, 1], w, h, rolle, col, ref, lang && h > w);
    F([0, 0, -1], [x1, y, z], [x, y, z], [x, y1, z], [x1, y1, z], [0, 0, -1], w, h, rolle, col, ref, lang && h > w);
    F([1, 0, 0], [x1, y, z1], [x1, y, z], [x1, y1, z], [x1, y1, z1], [1, 0, 0], d, h, rolle, col, ref, lang && h > d);
    F([-1, 0, 0], [x, y, z], [x, y, z1], [x, y1, z1], [x, y1, z], [-1, 0, 0], d, h, rolle, col, ref, lang && h > d);
    if (y > 0.05) F([0, -1, 0], ...(w >= d ? [[x, y, z], [x1, y, z], [x1, y, z1], [x, y, z1], [0, -1, 0], w, d] : [[x, y, z1], [x, y, z], [x1, y, z], [x1, y, z1], [0, -1, 0], d, w]), rolle, col, ref);
  }
  zylinder(cx, cz, r0, r1, y, h, n, rolle, col, ref) {
    const um = 2 * Math.PI * Math.max(r0, r1);
    for (let k = 0; k < n; k++) {
      const a0 = k / n * 2 * Math.PI, a1 = (k + 1) / n * 2 * Math.PI, s0 = Math.sin(a0), c0 = Math.cos(a0), s1 = Math.sin(a1), c1 = Math.cos(a1);
      const i = this.n, u0 = k / n * um, u1 = (k + 1) / n * um;
      for (const [s, c, r, yy, u, v] of [[s0, c0, r0, y, u0, 0], [s1, c1, r0, y, u1, 0], [s1, c1, r1, y + h, u1, h], [s0, c0, r1, y + h, u0, h]]) {
        this.pos.push(cx + s * r, yy, cz + c * r); this.nrm.push(s * 127, 0, c * 127, rolle); this.col.push(col[0] * 255, col[1] * 255, col[2] * 255, 255); this.fl.push(u, v, 90, h); this.ref.push(ref[0], ref[1]);
      }
      this.idx.push(i, i + 1, i + 2, i, i + 2, i + 3); this.n += 4;
    }
    for (const [yy, ny, r] of [[y + h, 1, r1], ...(y > 0.3 ? [[y, -1, r0]] : [])]) {
      const i = this.n; this.pos.push(cx, yy, cz); this.nrm.push(0, 127 * ny, 0, rolle); this.col.push(col[0] * 255, col[1] * 255, col[2] * 255, 255); this.fl.push(45, 45, 90, 90); this.ref.push(ref[0], ref[1]); this.n++;
      for (let k = 0; k <= n; k++) { const a = k / n * 2 * Math.PI; this.pos.push(cx + Math.sin(a) * r, yy, cz + Math.cos(a) * r); this.nrm.push(0, 127 * ny, 0, rolle); this.col.push(col[0] * 255, col[1] * 255, col[2] * 255, 255); this.fl.push(45 + Math.sin(a) * r, 45 + Math.cos(a) * r, 90, 90); this.ref.push(ref[0], ref[1]); this.n++; }
      for (let k = 0; k < n; k++) if (ny > 0) this.idx.push(i, i + 1 + k, i + 2 + k); else this.idx.push(i, i + 2 + k, i + 1 + k);
    }
  }
  kugel(cx, cy, cz, r, sy, rolle, col, ref, grob) {
    const I = grob ? IKO0 : IKO;
    for (let k = 0; k < I.length; k++) {
      const [x, y, z] = I[k];
      this.pos.push(cx + x * r, cy + y * r * sy, cz + z * r); this.nrm.push(x * 127, y * 127, z * 127, rolle); this.col.push(col[0] * 255, col[1] * 255, col[2] * 255, 255); this.fl.push(1, 1, 90, 90); this.ref.push(ref[0], ref[1]); this.idx.push(this.n++);
    }
  }
  geometrie() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('aN', new THREE.BufferAttribute(new Int8Array(this.nrm), 4, false));
    g.setAttribute('aCol', new THREE.BufferAttribute(new Uint8Array(this.col.map((v) => (v < 0 ? 0 : v > 255 ? 255 : v))), 4, true));
    g.setAttribute('aFl', new THREE.Float32BufferAttribute(this.fl, 4));
    g.setAttribute('aRef', new THREE.Float32BufferAttribute(this.ref, 2));
    g.setIndex(this.n > 65000 ? new THREE.Uint32BufferAttribute(this.idx, 1) : new THREE.Uint16BufferAttribute(this.idx, 1));
    this.pos = this.nrm = this.col = this.fl = this.ref = this.idx = null;
    return g;
  }
}

// ---------------------------------------------------------------- Szene

export function createScene(renderer, model, opts = {}) {
  const { size, booths, gates } = model;
  const mobile = !!opts.mobile;
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const scene = new THREE.Scene();
  const L = paperLayout(model);
  const trash = [];                          // alles, was dispose() freigeben muss
  const keep = (o) => { trash.push(o); return o; };
  const netz = (geo, mat, order = 0) => { const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.renderOrder = order; scene.add(m); return m; };

  function canvasTex(canvas, o = {}) {
    const t = keep(new THREE.CanvasTexture(canvas));
    t.flipY = false; t.colorSpace = THREE.NoColorSpace;
    t.wrapS = t.wrapT = o.repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    t.generateMipmaps = o.mip !== false;
    t.minFilter = o.mip !== false ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
    t.magFilter = THREE.LinearFilter;
    if (o.aniso) t.anisotropy = o.aniso;
    return t;
  }
  function dataTex(data, w, h, format) {
    const t = keep(new THREE.DataTexture(data, w, h, format, THREE.UnsignedByteType));
    t.magFilter = t.minFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true;
    return t;
  }

  const look = LOOK;
  const V3 = (a) => new THREE.Vector3(...a);

  // ---------- Schattenwurf der Sonne: ein Bild aus Sicht der Sonne, nur neu gerechnet, wenn sich der Bau ändert
  const SM = mobile ? 1536 : 2048;
  const schattenRT = keep(new THREE.WebGLRenderTarget(SM, SM, { depthBuffer: true, stencilBuffer: false }));
  schattenRT.texture.minFilter = schattenRT.texture.magFilter = THREE.NearestFilter; schattenRT.texture.generateMipmaps = false;
  schattenRT.depthTexture = keep(new THREE.DepthTexture(SM, SM, THREE.UnsignedIntType));
  schattenRT.depthTexture.compareFunction = THREE.LessEqualCompare;
  schattenRT.depthTexture.minFilter = schattenRT.depthTexture.magFilter = THREE.LinearFilter;
  const sonnenKam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 1000);
  const schattenMat4 = new THREE.Matrix4();
  {
    sonnenKam.position.set(size.w / 2 + SUN.x * 300, SUN.y * 300, size.d / 2 + SUN.z * 300); sonnenKam.lookAt(size.w / 2, 0, size.d / 2); sonnenKam.updateMatrixWorld(true);
    const inv = sonnenKam.matrixWorldInverse, v = new THREE.Vector3(); let a = [1e9, 1e9, 1e9], b = [-1e9, -1e9, -1e9];
    for (const x of [-1, size.w + 9]) for (const y of [0, Math.min(size.h, 11)]) for (const z of [-7, size.d + 1]) { v.set(x, y, z).applyMatrix4(inv); a = [Math.min(a[0], v.x), Math.min(a[1], v.y), Math.min(a[2], v.z)]; b = [Math.max(b[0], v.x), Math.max(b[1], v.y), Math.max(b[2], v.z)]; }
    Object.assign(sonnenKam, { left: a[0], right: b[0], bottom: a[1], top: b[1], near: -b[2] - 2, far: -a[2] + 2 }); sonnenKam.updateProjectionMatrix();
    schattenMat4.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(sonnenKam.projectionMatrix).multiply(sonnenKam.matrixWorldInverse);
  }

  // ---------- Texturen aus den Daten
  const texW = clamp(Math.round((opts.pixelWidth || 1400) * 1.7), 1280, mobile ? 1792 : 2816);
  const tPlan = canvasTex(opts.planCanvas && opts.planCanvas.width >= texW * 0.9 ? opts.planCanvas : drawPlan(model, L, texW), { aniso: maxAniso });
  const tDetect = canvasTex(drawDetect(model, L, Math.round(texW / 2)), {});
  const tFloor = canvasTex(drawFloor(model, clamp(Math.round(size.w * (mobile ? 9 : 14)), 512, mobile ? 1536 : 2400)), { aniso: maxAniso });
  const tLight = canvasTex(drawLight(model, clamp(Math.round(size.w * (mobile ? 5 : 7)), 256, 1100)), { mip: false });
  const gm = groundMap(model, mobile ? 3 : 4);
  const tGrund = dataTex(gm.data, gm.W, gm.D, THREE.RGFormat);
  const motive = motivAtlas(model, mobile ? 512 : 800);
  const tMotiv = canvasTex(motive.canvas, { aniso: maxAniso });

  const U = {
    uLine: { value: L.x0 - 10 }, uTime: { value: 0 }, uGrey: { value: 0 }, uHall: { value: new THREE.Vector2(size.w, size.d) },
    uSun: { value: SUN }, uAmbLo: { value: V3(look.ambLo) }, uAmbHi: { value: V3(look.ambHi) }, uKey: { value: V3(look.key) },
    uGlowK: { value: look.glow }, uLightK: { value: look.light }, uFog: { value: 0 }, uFogCol: { value: V3(look.nebel) }, uKam: { value: new THREE.Vector3() }, uSparen: { value: 0 },
    tLight: { value: tLight }, tSchatten: { value: schattenRT.depthTexture }, uSchattenMat: { value: schattenMat4 }, uSchattenPx: { value: 1 / SM }
  };

  // ---------- Bauteile: Sockel und Tore, Stände (mit Schatten), Wände (ohne), Gitter (beidseitig), Dach (nur von innen)
  const H = size.h, gateH = clamp(H * 0.4, 3.2, 5.6);
  const bau = new Sammler(), gitter = new Sammler(), huelle = new Sammler(), dach = new Sammler();
  const wandC = [0.42, 0.44, 0.55], portalC = [0.15, 0.17, 0.3];
  const sideGates = (side) => [...gates.map((q) => ({ ...q, tor: true })), ...model.exits].filter((q) => q.side === side).sort((a, b) => a.pos - b.pos);
  const signs = [];                           // Schilder an den Wänden: Hallenname, Notausgang
  const NORM = { N: [0, 0, 1], S: [0, 0, -1], W: [1, 0, 0], E: [-1, 0, 0] };
  function wallRun(side) {
    const quer = side === 'N' || side === 'S', len = quer ? size.w : size.d, n = NORM[side];
    // a..b entlang der Wand, t0..t1 quer dazu (negativ = aussen)
    const teil = (a, b, y0, h, t0, t1, rolle, c, stufe, ziel, innen) => {
      if (b - a < 0.02 || h < 0.02) return;
      const [x, z, w, d] = side === 'N' ? [a, t0, b - a, t1 - t0] : side === 'S' ? [a, size.d - t1, b - a, t1 - t0] : side === 'W' ? [t0, a, t1 - t0, b - a] : [size.w - t1, a, t1 - t0, b - a];
      ziel.kiste(x, y0, z, w, h, d, ROLLE[rolle], c, [clamp(x + w / 2, 0, size.w), STUFE[stufe] - 1], innen ? (q) => q[0] === n[0] && q[2] === n[2] && q[1] === 0 : null);
    };
    // Wandfelder von rund 5 m: so stellt sich die Wand Feld um Feld auf
    const feld = (a, b, y0, h, ziel, innen, t0, t1, rolle, c) => { const k = Math.max(1, Math.round((b - a) / 5)); for (let i = 0; i < k; i++) teil(a + (b - a) * i / k, a + (b - a) * (i + 1) / k, y0, h, t0, t1, rolle, c, 0, ziel, innen); };
    let from = 0;
    for (const q of sideGates(side)) {
      const a = q.pos - q.w / 2, b = q.pos + q.w / 2, gh = q.tor ? gateH : 2.3, rahmen = q.tor ? 0.5 : 0.12, pc = q.tor ? portalC : [0.1, 0.42, 0.26];
      feld(from, a, 0, 1.1, bau, false, -0.4, 0, 'glatt', wandC); feld(from, a, 0, H, huelle, true, -0.02, 0, 'wand', wandC);
      teil(a, b, gh, H - gh, -0.02, 0, 'wand', wandC, 0, huelle, true);
      for (const [p0, p1] of [[a - rahmen, a], [b, b + rahmen]]) teil(p0, p1, 0, gh + rahmen, q.tor ? -0.6 : -0.1, q.tor ? 0.12 : 0.06, 'glatt', pc, 0, bau);
      teil(a, b, gh, rahmen + (q.tor ? 0.3 : 0), q.tor ? -0.6 : -0.1, q.tor ? 0.12 : 0.06, 'glatt', pc, 1, bau);
      if (!q.tor) teil(a, b, 0, gh, -0.06, 0.02, 'glatt', [0.5, 0.52, 0.56], 0, bau);
      const mitte = side === 'N' ? [q.pos, 0.1] : side === 'S' ? [q.pos, size.d - 0.1] : side === 'W' ? [0.1, q.pos] : [size.w - 0.1, q.pos];
      if (!q.tor) signs.push({ x: mitte[0], z: mitte[1], y: gh + 0.62, w: 1.5, h: 0.75, nx: n[0], nz: n[2], art: 'aus', ref: mitte[0] });
      from = b;
    }
    feld(from, len, 0, 1.1, bau, false, -0.4, 0, 'glatt', wandC); feld(from, len, 0, H, huelle, true, -0.02, 0, 'wand', wandC);
    // Hallenname gross an die Wand
    const hN = Math.min(3.4, H * 0.24);
    if (len > 40) signs.push({ x: side === 'N' ? size.w * 0.5 : side === 'S' ? size.w * 0.5 : side === 'W' ? 0.09 : size.w - 0.09, z: side === 'N' ? 0.09 : side === 'S' ? size.d - 0.09 : size.d * 0.5, y: H * 0.72, h: hN, w: 0, nx: n[0], nz: n[2], art: 'titel', ref: side === 'E' ? size.w : side === 'W' ? 0 : size.w / 2 });
  }
  ['N', 'E', 'S', 'W'].forEach(wallRun);
  for (const [cx, cz] of [[-0.4, -0.4], [size.w, -0.4], [-0.4, size.d], [size.w, size.d]]) bau.kiste(cx, 0, cz, 0.4, 1.1, 0.4, ROLLE.glatt, wandC, [clamp(cx, 0, size.w), 0]);

  // Dach: Binder, Lichtbänder und Decke, nur sichtbar, wenn die Kamera darunter steht
  {
    const dc = [0.10, 0.11, 0.18], n = Math.max(3, Math.round(size.w / 10));
    dach.viereck([0, H, size.d], [0, H, 0], [size.w, H, 0], [size.w, H, size.d], [0, -1, 0], size.d, size.w, ROLLE.wand, dc, [0, 0]);
    for (let i = 0; i < n; i++) {
      const x = (i + 0.5) * size.w / n; dach.kiste(x - 0.16, H - 1.5, 0, 0.32, 0.32, size.d, ROLLE.gitter, [0.32, 0.34, 0.42], [x, 0]); dach.kiste(x - 0.1, H - 0.5, 0, 0.2, 0.4, size.d, ROLLE.glatt, dc, [x, 0]);
      const m = Math.max(3, Math.round(size.d / 9)); for (let j = 0; j < m; j++) { const z = (j + 0.5) * size.d / m; dach.kiste(x + size.w / n * 0.5 - 0.11, H - 1.25, z - 2.1, 0.22, 0.09, 4.2, ROLLE.leucht, [0.62, 0.72, 1.0], [x, 0]); }
    }
    for (let j = 1; j < 4; j++) dach.kiste(0, H - 1.15, size.d * j / 4 - 0.12, size.w, 0.24, 0.24, ROLLE.glatt, [0.3, 0.32, 0.4], [size.w / 2, 0]);
  }

  for (const b of booths) for (const p of b.prims) {
    const ref = [clamp(p.ref, b.bx0 + 0.6, b.bx1 - 0.6), STUFE[p.stage] ?? 3], ziel = p.rolle === 'gitter' ? gitter : bau, r = ROLLE[p.rolle] ?? 0;
    if (p.t === 'kiste') ziel.kiste(p.x, p.y, p.z, p.w, p.h, p.d, r, p.c, ref);
    else if (p.t === 'zyl') ziel.zylinder(p.cx, p.cz, p.r, p.r2, p.y, p.h, p.n, r, p.c, ref);
    else if (p.t === 'kugel') ziel.kugel(p.cx, p.cy, p.cz, p.r, p.sy, r, p.c, ref, p.r < 0.12);
    else if (p.t === 'platte') {
      const [a, b2, c, d] = p.ecken, e1 = [b2[0] - a[0], b2[1] - a[1], b2[2] - a[2]], e2 = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
      let n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]; const l = Math.hypot(...n) || 1; n = n.map((v) => v / l);
      if (n[1] < 0) { n = n.map((v) => -v); gitter.viereck(b2, a, d, c, n, p.su, p.sv, r, p.c, ref); } else gitter.viereck(a, b2, c, d, n, p.su, p.sv, r, p.c, ref);
    }
  }

  // ---------- Material der Bauteile
  const modellVS = /* glsl */`
    ${GLSL}
    attribute vec4 aN, aCol, aFl; attribute vec2 aRef;
    varying vec3 vN, vW, vCol; varying vec4 vFl; varying float vRolle, vG; varying vec2 vRef;
    void main() {
      float g = growAt(aRef); vG = g;
      vec3 p = position; p.y *= g;
      vec4 wp = modelMatrix * vec4(p, 1.0);
      vW = wp.xyz; vN = aN.xyz / 127.0; vRolle = aN.w; vCol = aCol.rgb; vFl = aFl; vRef = aRef;
      gl_Position = g < 0.004 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * wp;
    }`;
  const modellFS = /* glsl */`
    ${GLSL}${GLSL_SCHATTEN}
    uniform sampler2D tLight;
    varying vec3 vN, vW, vCol; varying vec4 vFl; varying float vRolle, vG; varying vec2 vRef;
    void main() {
      int r = int(vRolle + 0.5);
      vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n;
      vec2 f = vFl.xy, s = vFl.zw;
      float px = max(fwidth(f.x), fwidth(f.y)) + 1e-5;            // Meter pro Bildpunkt
      float nah = 1.0 - smoothstep(0.02, 0.09, px);               // Feinheiten nur aus der Nähe
      float m = matAt(vW.x);
      vec3 a = vCol; float eigen = 0.0, papier = 0.0;

      if (r == 3) {                                               // Traverse: Gurte und Zickzack, dazwischen Luft
        float w = s.y, z = abs(fract(f.x / (2.0 * w)) * 2.0 - 1.0) * w;
        float dicht = max(max(step(f.y, w * 0.15), step(w * 0.85, f.y)), step(abs(f.y - z), w * 0.1));
        if (px < w * 0.3) { if (dicht < 0.5) discard; } else a *= 0.72;
      } else if (r == 7) {                                        // Stuhlreihe: Lücken zwischen den Sitzen
        float q = fract(f.x / 0.56); if (px < 0.2 && q < 0.13) discard; a *= 0.86 + 0.14 * step(0.55, fract(f.x / 1.12));
      } else if (r == 8) {                                        // Ware: kleine Stücke in wechselnden Farben und Höhen
        float zelle = floor(f.x / 0.21), h1 = hash(vec2(zelle, vRef.x * 3.1 + floor(vW.y * 2.0))), h2 = hash(vec2(zelle + 7.0, vRef.x));
        vec3 b = h1 < 0.24 ? vCol : h1 < 0.44 ? vec3(0.92, 0.89, 0.82) : h1 < 0.58 ? vec3(0.86, 0.56, 0.32) : h1 < 0.74 ? vec3(0.26, 0.30, 0.44) : h1 < 0.86 ? vec3(0.40, 0.58, 0.46) : mix(vCol, vec3(1.0), 0.5);
        if (abs(n.y) < 0.5 && px < 0.12 && (f.y > s.y * (0.62 + 0.38 * h2) || fract(f.x / 0.21) < 0.1)) discard;
        a = mix(mix(vCol, vec3(0.6, 0.57, 0.52), 0.5), b, 1.0 - smoothstep(0.08, 0.3, px)); a *= 0.8 + 0.2 * smoothstep(0.0, 0.05, f.y);
      } else if (r == 9 || r == 10) {                             // Markise und Volant mit Bogenkante
        float st = smoothstep(0.5 - px, 0.5 + px, abs(fract(f.x / 0.9) * 2.0 - 1.0));
        a = mix(vCol, vec3(0.96, 0.94, 0.89), mix(st, 0.5, smoothstep(0.2, 0.6, px)));
        if (r == 10 && f.y < 0.1 * abs(cos(f.x * 6.98132)) && px < 0.1) discard;
      } else if (r == 11) {                                       // Geländer: dünne Stäbe
        if (px < 0.05 ? fract(f.x / 0.13) > 0.2 : false) discard; a = vec3(0.62, 0.66, 0.76);
      } else if (r == 1) {                                        // Wandplatten mit Fugen alle 1 m
        float j = min(fract(f.x), 1.0 - fract(f.x)); a *= 1.0 - 0.24 * (1.0 - smoothstep(0.004, 0.012 + px, j)) * nah;
      } else if (r == 2) {                                        // Holz: Bretter und Maserung
        float b = floor(f.y / 0.17), h1 = hash(vec2(b, floor(vRef.x * 5.0))); a *= 0.86 + 0.24 * h1; a *= 1.0 - 0.07 * nah * (0.5 + 0.5 * sin(f.y * 95.0 + sin(f.x * 2.3 + h1 * 30.0) * 2.4)); a *= 1.0 - 0.22 * nah * step(fract(f.y / 0.17), 0.05);
      } else if (r == 5) a *= 0.78 + 0.34 * hash(floor(vW.xz * 7.0) + floor(vW.y * 6.0));
      else if (r == 6) {                                          // Hallenwand: senkrechte Profile
        float j = abs(fract(f.x / 0.5) - 0.5); a *= mix(1.0, 0.9 + 0.14 * smoothstep(0.05, 0.2, j), 1.0 - smoothstep(0.08, 0.25, px));
      } else if (r == 4) eigen = 1.0;

      // Kanten: feine Lichtkante im fertigen Modell, feiner Strich im weissen
      float e = min(min(f.x, s.x - f.x), min(f.y, s.y - f.y));
      float kante = (1.0 - smoothstep(0.0, max(0.016, px * 1.1), e)) * (r == 6 || r == 9 || r == 10 || r == 3 ? 0.0 : 1.0) * clamp(0.035 / px, 0.0, 1.0);

      float hemi = n.y * 0.5 + 0.5, ndl = max(dot(n, uSun), 0.0);
      float sh = ndl > 0.0 ? sonne(vW, n) : 0.0;
      float boden = mix(0.72, 1.0, smoothstep(0.0, 0.7, vW.y));   // Wände werden zum Boden hin dunkler
      if (n.y > 0.5) boden = 1.0;

      // weisses Architekturmodell
      vec3 weiss = vec3(0.985, 0.975, 0.955) * (r == 4 ? 0.93 : r == 3 ? 0.9 : 1.0);
      vec3 tag = weiss * (mix(vec3(0.47, 0.50, 0.62), vec3(0.68, 0.69, 0.73), hemi) + vec3(0.40, 0.375, 0.32) * ndl * sh) * boden * (1.0 - 0.13 * kante);

      // fertige Halle: Licht aus der Lichtkarte vor der jeweiligen Fläche
      vec3 li = texture2D(tLight, clamp((vW.xz + n.xz * 0.9) / uHall, 0.004, 0.996)).rgb * uLightK;
      float hoch = n.y > 0.5 ? mix(1.0, 0.34, smoothstep(1.2, 7.0, vW.y)) : 0.30 + 0.72 * exp(-vW.y * 0.30);
      vec3 nacht = a * (mix(uAmbLo, uAmbHi, hemi) + uKey * ndl * sh + li * hoch) * boden;
      nacht += a * kante * 0.22 * (0.4 + li) + a * eigen * uGlowK;
      if (r == 6) nacht *= mix(1.0, 0.55, smoothstep(3.0, uHall.x * 0.1, vW.y));
      nacht = grau(nacht, eigen > 0.5 ? 0.45 : 1.65);
      vec3 c = mix(tag, nacht, m);
      gl_FragColor = vec4(dunst(c, vW), 1.0);
    }`;
  const modellMat = keep(new THREE.ShaderMaterial({ uniforms: U, vertexShader: modellVS, fragmentShader: modellFS }));
  const gitterMat = keep(new THREE.ShaderMaterial({ uniforms: U, vertexShader: modellVS, fragmentShader: modellFS, side: THREE.DoubleSide }));
  const bauGeo = keep(bau.geometrie()), gitterGeo = keep(gitter.geometrie()), huelleGeo = keep(huelle.geometrie()), dachGeo = keep(dach.geometrie());
  const bauMesh = netz(bauGeo, modellMat), gitterMesh = netz(gitterGeo, gitterMat), huelleMesh = netz(huelleGeo, modellMat), dachMesh = netz(dachGeo, gitterMat);

  // Torflügel (schieben beim Öffnen zur Seite)
  const leaves = [];
  for (const q of gates) for (const s of [-1, 1]) {
    const lb = new Sammler(), half = q.w / 2, w = q.tx ? half : 0.12, d = q.tz ? half : 0.12;
    lb.kiste(-w / 2, 0, -d / 2, w, gateH, d, ROLLE.platte, [0.42, 0.45, 0.56], [q.cx, 0.6]);
    const mesh = netz(keep(lb.geometrie()), modellMat);
    leaves.push({ mesh, q, cx: q.cx + q.tx * s * half / 2 - q.nx * 0.28, cz: q.cz + q.tz * s * half / 2 - q.nz * 0.28, dx: q.tx * s * half * 0.97, dz: q.tz * s * half * 0.97 });
  }

  // Schattenbild: dieselben Bauteile, nur Tiefe
  const schattenSzene = new THREE.Scene();
  const tiefeMat = keep(new THREE.ShaderMaterial({ uniforms: U, side: THREE.DoubleSide, colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1.4, polygonOffsetUnits: 2,
    vertexShader: `${GLSL} attribute vec2 aRef; attribute vec4 aN; void main() { float g = growAt(aRef); vec3 p = position; p.y *= g; gl_Position = g < 0.004 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * modelMatrix * vec4(p, 1.0); }`,
    fragmentShader: 'void main() { gl_FragColor = vec4(1.0); }' }));
  for (const g of [bauGeo, gitterGeo]) { const m = new THREE.Mesh(g, tiefeMat); m.frustumCulled = false; schattenSzene.add(m); }
  let schattenLinie = NaN;
  function schattenRechnen() {
    if (Math.abs(U.uLine.value - schattenLinie) < 0.04) return;
    schattenLinie = U.uLine.value;
    const alt = renderer.getRenderTarget();
    renderer.setRenderTarget(schattenRT); renderer.clear(); renderer.render(schattenSzene, sonnenKam); renderer.setRenderTarget(alt);
  }

  // ---------- Bildschirme, Schilder, Lichthöfe
  const quadBatch = () => ({ pos: [], nrm: [], uv: [], a: [], b: [], ref: [], idx: [], n: 0 });
  function pushQuad(B, q, ref, uvr, a, b2, breiter = 0, vor = 0) {
    const rx = q.nz, rz = -q.nx, hw = q.w / 2 + breiter, hh = q.h / 2 + breiter;         // rechts = oben x Normale
    for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      B.pos.push(q.x + rx * hw * sx + q.nx * vor, Math.max(0.02, q.y + hh * sy), q.z + rz * hw * sx + q.nz * vor);
      B.nrm.push(q.nx, 0, q.nz); B.uv.push(sx < 0 ? uvr.u0 : uvr.u1, sy > 0 ? uvr.v0 : uvr.v1);
      B.a.push(...a); B.b.push(...b2); B.ref.push(ref[0], ref[1]);
    }
    const i = B.n; B.idx.push(i, i + 1, i + 2, i, i + 2, i + 3); B.n += 4;
  }
  function quadGeometry(B) {
    const g = keep(new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.Float32BufferAttribute(B.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(B.nrm, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(B.uv, 2));
    g.setAttribute('aA', new THREE.Float32BufferAttribute(B.a, 4)); g.setAttribute('aB', new THREE.Float32BufferAttribute(B.b, 4)); g.setAttribute('aRef', new THREE.Float32BufferAttribute(B.ref, 2));
    g.setIndex(B.n > 65000 ? new THREE.Uint32BufferAttribute(B.idx, 1) : new THREE.Uint16BufferAttribute(B.idx, 1));
    return g;
  }
  const SB = quadBatch(), BB = quadBatch(), HB = quadBatch(), WB = quadBatch();
  const atlasEntries = booths.map((b) => ({ text: b.name, color: b.color }));
  const gateEntry0 = atlasEntries.length;
  gates.forEach((q) => atlasEntries.push({ text: 'Tor ' + q.id, color: '#3A3F6B'}));
  const atlas = drawBannerAtlas(atlasEntries);
  const tAtlas = canvasTex(atlas.canvas, { aniso: maxAniso });
  booths.forEach((b, bi) => {
    const refOf = (q) => [clamp(q.ref ?? q.x, b.bx0 + 0.6, b.bx1 - 0.6), (STUFE[q.stage] ?? 5) + 0.02];
    for (const q of b.screens) {
      const a = motive.ausschnitt(q), ref = refOf(q);
      pushQuad(SB, q, ref, a, [q.w, q.h, q.seed, q.motif === 'plakat' ? 0.72 : 1], [a.px, a.py, 0, 0]);
      if (q.halo && q.w * q.h > 1.6) pushQuad(HB, q, ref, { u0: -(q.w / 2 + 1.3), u1: q.w / 2 + 1.3, v0: q.h / 2 + 1.3, v1: -(q.h / 2 + 1.3) }, [...a.c, 1], [q.w / 2, q.h / 2, 0, 0], 1.3, 0.12);
    }
    for (const q of b.banners) pushQuad(BB, q, refOf(q), q.w / q.h >= 5.3 ? atlas.rects[bi].wide : atlas.rects[bi].compact, [0, 0, 0, 1], [0, 0, 0, 0]);
    for (const q of b.rings) {
      const n = 40, mal = Math.max(2, Math.round(2 * Math.PI * q.r / (q.h * 7.4))), r = atlas.rects[bi].wide, ref = [clamp(q.ref, b.bx0 + 0.6, b.bx1 - 0.6), STUFE[4]];
      for (let k = 0; k < n; k++) {
        const a0 = k / n * 2 * Math.PI, a1 = (k + 1) / n * 2 * Math.PI, t0 = (k / n * mal) % 1, t1 = t0 + mal / n, i = BB.n;
        for (const [a, y, u, v] of [[a0, q.y, t0, 1], [a1, q.y, t1, 1], [a1, q.y + q.h, t1, 0], [a0, q.y + q.h, t0, 0]]) { BB.pos.push(q.x + Math.sin(a) * q.r, y, q.z + Math.cos(a) * q.r); BB.nrm.push(Math.sin(a), 0, Math.cos(a)); BB.uv.push(r.u0 + (r.u1 - r.u0) * Math.min(1, u), v ? r.v1 : r.v0); BB.a.push(0, 0, 0, 1); BB.b.push(0, 0, 0, 0); BB.ref.push(...ref); }
        BB.idx.push(i, i + 1, i + 2, i, i + 2, i + 3); BB.n += 4;
      }
    }
  });
  gates.forEach((q, gi) => { const bw = Math.min(q.w * 0.72, 6.4), bh = 0.62; for (const s of [1, -1]) pushQuad(BB, { x: q.cx + q.nx * (s > 0 ? 0.16 : -0.64), z: q.cz + q.nz * (s > 0 ? 0.16 : -0.64), y: gateH + 0.42, w: bw, h: bh, nx: q.nx * s, nz: q.nz * s }, [q.cx, STUFE[1] - 1], atlas.rects[gateEntry0 + gi].wide, [0, 0, 0, 1], [0, 0, 0, 0]); });
  const ws = drawWallSigns(model), tWand = canvasTex(ws.canvas, { aniso: maxAniso });
  for (const q of signs) {
    if (q.art === 'aus') pushQuad(WB, q, [q.ref, 1.4], ws.aus, [0, 0, 0, 1.15], [0, 0, 0, 0]);
    else pushQuad(WB, { ...q, w: q.h * ws.titelFormat }, [clamp(q.ref, 0, size.w), 2], ws.titel, [0, 0, 0, 0.55], [0, 0, 0, 0]);
  }

  const quadVS = /* glsl */`
    ${GLSL}
    attribute vec4 aA, aB; attribute vec2 aRef; varying vec2 vUv; varying vec3 vN, vW; varying vec4 vA, vB;
    void main() { float g = growAt(aRef); vec3 p = position; p.y *= g; vW = p; vN = normal; vUv = uv; vA = aA; vB = aB; gl_Position = g < 0.004 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(p, 1.0); }`;
  const weissLicht = /* glsl */`float hemi = vN.y * 0.5 + 0.5, ndl = max(dot(vN, uSun), 0.0); vec3 weiss = vec3(0.985, 0.975, 0.955) * (mix(vec3(0.53, 0.56, 0.66), vec3(0.72, 0.73, 0.76), hemi) + vec3(0.40, 0.375, 0.32) * ndl * (ndl > 0.0 ? sonne(vW, vN) : 0.0));`;
  const screenMat = keep(new THREE.ShaderMaterial({ uniforms: { ...U, tMotiv: { value: tMotiv } }, vertexShader: quadVS, fragmentShader: /* glsl */`
    ${GLSL}${GLSL_SCHATTEN} uniform sampler2D tMotiv; varying vec2 vUv; varying vec3 vN, vW; varying vec4 vA, vB;
    void main() {
      float m = matAt(vW.x); ${weissLicht}
      vec2 uv = vUv + vec2(sin(uTime * 0.13 + vA.z * 40.0) * vB.x, sin(uTime * 0.17 + vA.z * 40.0) * vB.y);
      vec3 c = texture2D(tMotiv, uv).rgb * 1.16 * vA.w;
      c *= 0.965 + 0.035 * sin(uTime * 2.1 + vA.z * 30.0);
      float px = fwidth(vW.y) + 1e-5; c *= mix(1.0, 0.9 + 0.14 * step(0.3, fract(vW.y / 0.03)), 1.0 - smoothstep(0.004, 0.012, px));
      c = grau(c, 0.36);
      gl_FragColor = vec4(dunst(mix(weiss * 0.94, c, m), vW), 1.0);
    }` }));
  const screenMesh = netz(quadGeometry(SB), screenMat);
  const bannerMat = keep(new THREE.ShaderMaterial({ uniforms: { ...U, tAtlas: { value: tAtlas } }, side: THREE.DoubleSide, vertexShader: quadVS, fragmentShader: /* glsl */`
    ${GLSL}${GLSL_SCHATTEN} uniform sampler2D tAtlas, tLight; varying vec2 vUv; varying vec3 vN, vW; varying vec4 vA, vB;
    void main() {
      float m = matAt(vW.x); ${weissLicht}
      vec3 t = texture2D(tAtlas, vUv).rgb; float schrift = smoothstep(0.55, 0.9, min(min(t.r, t.g), t.b));
      weiss *= 1.0 - 0.55 * schrift;
      vec3 c = t * ${'1.18'} + t * texture2D(tLight, vW.xz / uHall).rgb * 0.12;
      if (!gl_FrontFacing) { c = textureLod(tAtlas, vUv, 5.0).rgb * 0.4; weiss *= 0.75; }
      c = grau(c, 0.6);
      gl_FragColor = vec4(dunst(mix(weiss, c, m), vW), 1.0);
    }` }));
  const bannerMesh = netz(quadGeometry(BB), bannerMat);
  const wandMat = keep(new THREE.ShaderMaterial({ uniforms: { ...U, tWand: { value: tWand } }, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, vertexShader: quadVS, fragmentShader: /* glsl */`
    ${GLSL} uniform sampler2D tWand; varying vec2 vUv; varying vec3 vN, vW; varying vec4 vA, vB;
    void main() { vec4 t = texture2D(tWand, vUv); float m = matAt(vW.x); vec3 c = t.a > 0.0 ? t.rgb / max(t.a, 0.01) : t.rgb; gl_FragColor = vec4(dunst(grau(c * vA.w, 0.8), vW), t.a * m * (0.4 + 0.6 * vA.w)); }` }));
  tWand.premultiplyAlpha = true;
  const wandMesh = netz(quadGeometry(WB), wandMat, 1);
  const hofMat = keep(new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: quadVS, fragmentShader: /* glsl */`
    ${GLSL} varying vec2 vUv; varying vec3 vN, vW; varying vec4 vA, vB;
    void main() { vec2 d = max(abs(vUv) - vB.xy, 0.0); float l = length(d), a = l <= 0.0 ? 0.1 : 0.34 * exp(-l * 2.1) * (1.0 - smoothstep(0.7, 1.3, l)); gl_FragColor = vec4(vA.rgb, a * matAt(vW.x) * (1.0 - uGrey) * (1.0 - uSparen)); }` }));
  const hofMesh = HB.n ? netz(quadGeometry(HB), hofMat, 5) : null;

  // ---------- Lichtkegel der Scheinwerfer
  const cone = { pos: [], col: [], info: [], idx: [], n: 0 }, SEG = 14;
  for (const b of booths) {
    const c = mixRgb(hexToRgb(b.color), [1, 1, 1], 0.45);
    for (const q of b.beams) {
      const apex = cone.n; cone.pos.push(q.x, q.y, q.z); cone.col.push(...c); cone.info.push(1, q.seed); cone.n++;
      for (let k = 0; k < SEG; k++) { const a = k / SEG * Math.PI * 2; cone.pos.push(q.tx + Math.cos(a) * q.r, 0.05, q.tz + Math.sin(a) * q.r); cone.col.push(...c); cone.info.push(0, q.seed); cone.n++; }
      for (let k = 0; k < SEG; k++) cone.idx.push(apex, apex + 1 + k, apex + 1 + (k + 1) % SEG);
    }
  }
  let coneMesh = null;
  if (cone.n) {
    const g = keep(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute(cone.pos, 3)); g.setAttribute('aCol', new THREE.Float32BufferAttribute(cone.col, 3)); g.setAttribute('aInfo', new THREE.Float32BufferAttribute(cone.info, 2)); g.setIndex(cone.idx);
    coneMesh = netz(g, keep(new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: `${GLSL} attribute vec3 aCol; attribute vec2 aInfo; varying vec3 vCol; varying float vA; void main() { float puls = 0.7 + 0.3 * sin(uTime * (0.5 + aInfo.y) + aInfo.y * 31.0); vCol = aCol; vA = (1.0 - uGrey) * (1.0 - uSparen) * aInfo.x * puls * matAt(position.x); gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,
      fragmentShader: 'varying vec3 vCol; varying float vA; void main() { gl_FragColor = vec4(vCol, vA * vA * 0.24); }' })), 6);
  }

  // ---------- Boden: Papierplan, Hallenboden, Schatten, Spiegelung und Datenebenen in einem Shader
  const nav = model.grid;
  const heatData = new Uint8Array(nav.W * nav.D * 2), tHeat = dataTex(heatData, nav.W, nav.D, THREE.RGFormat);
  const trailScale = 2, TW = Math.round(size.w * trailScale), TD = Math.round(size.d * trailScale);
  const trailData = new Uint8Array(TW * TD), tTrail = dataTex(trailData, TW, TD, THREE.RedFormat);
  const leer = keep(new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1)); leer.needsUpdate = true;
  const FU = {
    ...U, tPlan: { value: tPlan }, tDetect: { value: tDetect }, tFloor: { value: tFloor }, tGrund: { value: tGrund }, tHeat: { value: tHeat }, tTrail: { value: tTrail }, tRefl: { value: leer },
    uReflMat: { value: new THREE.Matrix4() }, uRefl: { value: 0 }, uDim: { value: V3(look.dim) },
    uPaper: { value: new THREE.Vector4(L.x0, L.z0, 1 / L.w, 1 / L.d) }, uScan: { value: 0 }, uHeat: { value: 0 }, uTrail: { value: 0 }, uJam: { value: 0 }
  };
  const floorMat = keep(new THREE.ShaderMaterial({
    uniforms: FU,
    vertexShader: 'varying vec2 vP; void main() { vec4 wp = modelMatrix * vec4(position, 1.0); vP = wp.xz; gl_Position = projectionMatrix * viewMatrix * wp; }',
    fragmentShader: /* glsl */`
      ${GLSL}${GLSL_SCHATTEN}
      uniform sampler2D tPlan, tDetect, tFloor, tLight, tGrund, tHeat, tTrail, tRefl; uniform mat4 uReflMat;
      uniform vec4 uPaper; uniform vec3 uDim; uniform float uScan, uHeat, uTrail, uJam, uRefl;
      varying vec2 vP;
      vec3 heatRamp(float t) {
        vec3 c0 = vec3(0.50, 0.17, 0.03), c1 = vec3(1.0, 0.52, 0.12), c2 = vec3(1.0, 0.84, 0.42), c3 = vec3(1.0, 0.985, 0.90);
        return t < 0.3 ? mix(c0, c1, t / 0.3) : t < 0.65 ? mix(c1, c2, (t - 0.3) / 0.35) : mix(c2, c3, clamp((t - 0.65) / 0.35, 0.0, 1.0));
      }
      void main() {
        vec2 pu = (vP - uPaper.xy) * uPaper.zw, hu = vP / uHall;
        float inside = step(0.0, hu.x) * step(hu.x, 1.0) * step(0.0, hu.y) * step(hu.y, 1.0);
        vec3 papier = texture2D(tPlan, pu).rgb, col = papier;
        float hinter = uLine - vP.x, rev = smoothstep(0.0, 1.2, hinter), nach = exp(-max(hinter, 0.0) * 0.1) * rev;

        // Hinter der Linie leuchten Striche und Flächen des Plans auf
        vec2 dm = texture2D(tDetect, pu).rg;
        col = mix(col, vec3(1.0, 0.60, 0.24), dm.r * rev * (0.05 + 0.30 * nach) * uScan);
        col = mix(col, vec3(0.90, 0.35, 0.03), dm.g * rev * (0.55 + 0.45 * nach) * uScan);
        float tr = texture2D(tTrail, hu).r;

        float sh = sonne(vec3(vP.x, 0.0, vP.y), vec3(0.0, 1.0, 0.0));
        vec2 gr = texture2D(tGrund, hu).rg;
        float ao = mix(1.0, gr.r, inside * smoothstep(5.0, 15.0, hinter));
        vec3 tag = col * mix(1.0, 0.93, smoothstep(2.0, 12.0, hinter)) * mix(vec3(0.54, 0.57, 0.74), vec3(1.0), sh) * mix(1.0, ao, 0.75);

        float m = matAt(vP.x);
        if (m > 0.0) {
          vec3 li = texture2D(tLight, hu).rgb * uLightK;
          vec3 boden = texture2D(tFloor, hu).rgb;
          vec3 nacht = boden * (uAmbHi * 0.62 + uKey * 0.7 * sh + li * 1.12) * ao;
          if (uRefl > 0.0) {                                      // Spiegelung im geschliffenen Beton
            vec4 q = uReflMat * vec4(vP.x, 0.0, vP.y, 1.0); vec3 blick = normalize(uKam - vec3(vP.x, 0.0, vP.y));
            float fr = 0.05 + 0.75 * pow(1.0 - clamp(blick.y, 0.0, 1.0), 5.0), rauh = 1.4 + 2.2 * (hash(floor(vP * 3.0)) * 0.25 + 0.3);
            vec3 sp = textureLod(tRefl, q.xy / q.w * 0.5 + 0.5, rauh).rgb;
            nacht += sp * fr * uRefl * gr.g * (0.55 + 0.45 * ao);
          }
          vec3 rand = papier * uDim * (0.85 + 0.25 * sh);        // Papier rund um die fertige Halle liegt im Dunkeln
          nacht = grau(mix(rand, nacht, inside), 1.0);

          // Laufwege: Ströme der letzten 15 Minuten
          nacht = mix(nacht, vec3(0.45, 0.80, 1.0) * (0.55 + 0.75 * tr), smoothstep(0.04, 0.8, tr) * 0.92 * uTrail * inside);
          // Dichte
          vec2 hd = texture2D(tHeat, hu).rg;
          nacht = mix(nacht, heatRamp(hd.r), smoothstep(0.035, 0.22, hd.r) * 0.95 * uHeat * inside);
          // Engpässe: rot schraffiert mit heller Kante
          float streifen = step(0.5, fract((vP.x + vP.y) * 0.42 - uTime * 0.7)), jam = hd.g * uJam * inside;
          nacht = mix(nacht, vec3(0.90, 0.17, 0.22), smoothstep(0.42, 0.55, jam) * (0.60 + 0.30 * streifen));
          nacht = mix(nacht, vec3(1.0, 0.90, 0.88), (smoothstep(0.36, 0.48, jam) - smoothstep(0.50, 0.62, jam)) * 0.9);
          col = mix(tag, nacht, m);
        } else col = tag;

        // Lichtlinie
        float band = exp(-abs(hinter) * 1.5) + 0.14 * exp(-abs(hinter) * 0.28);
        col += vec3(1.0, 0.60, 0.20) * band * uScan;
        gl_FragColor = vec4(dunst(col, vec3(vP.x, 0.0, vP.y)), 1.0);
      }`
  }));
  const floorGeo = keep(new THREE.PlaneGeometry(L.w, L.d)); floorGeo.rotateX(-Math.PI / 2);
  const floorMesh = netz(floorGeo, floorMat); floorMesh.position.set(L.x0 + L.w / 2, 0, L.z0 + L.d / 2);

  // Lichtvorhang über der Linie
  const vorhangGeo = keep(new THREE.PlaneGeometry(1, 1)); vorhangGeo.rotateY(Math.PI / 2); vorhangGeo.translate(0, 0.5, 0);
  const vorhangMat = keep(new THREE.ShaderMaterial({ uniforms: { uAn: { value: 0 }, uTime: U.uTime }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec2 vQ; void main() { vQ = vec2(position.z + 0.5, position.y); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform float uAn, uTime; varying vec2 vQ; void main() { float rand = smoothstep(0.0, 0.03, vQ.x) * smoothstep(1.0, 0.97, vQ.x); float a = exp(-vQ.y * 5.0) * 0.5 + 0.05 * (1.0 - vQ.y); a *= 0.92 + 0.08 * sin(vQ.x * 90.0 + uTime * 3.0); gl_FragColor = vec4(1.0, 0.62, 0.24, a * rand * uAn); }' }));
  const vorhang = netz(vorhangGeo, vorhangMat, 7);
  vorhang.scale.set(1, H * 0.9, L.d - L.unit * 0.028); vorhang.visible = false;

  // ---------- Tisch
  const tTable = canvasTex(drawTable(512), { repeat: true, aniso: maxAniso }), tableSize = L.unit * 14;
  const tableMat = keep(new THREE.ShaderMaterial({
    depthWrite: false,       // liegt nur 12 cm unter dem Papier: aus der Ferne sonst schwarze Streifen
    uniforms: { tTable: { value: tTable }, uPaper: FU.uPaper },
    vertexShader: 'varying vec2 vP; varying vec2 vUv; void main() { vec4 wp = modelMatrix * vec4(position, 1.0); vP = wp.xz; vUv = uv; gl_Position = projectionMatrix * viewMatrix * wp; }',
    fragmentShader: /* glsl */`
      uniform sampler2D tTable; uniform vec4 uPaper; varying vec2 vP; varying vec2 vUv;
      void main() {
        vec3 col = texture2D(tTable, vP / 80.0).rgb;
        vec2 pu = (vP - uPaper.xy) * uPaper.zw, dOut = max(max(-pu, pu - 1.0), 0.0) / uPaper.zw;
        col *= 0.45 + 0.55 * smoothstep(0.0, 10.0, length(dOut - vec2(0.9, -0.9)));                      // weicher Schatten um das Papier
        gl_FragColor = vec4(mix(col, vec3(0.106, 0.118, 0.259), smoothstep(0.03, 0.3, length(vUv - 0.5) * 2.0)), 1.0);   // läuft in den Seitengrund aus
      }`
  }));
  const tableGeo = keep(new THREE.PlaneGeometry(tableSize, tableSize)); tableGeo.rotateX(-Math.PI / 2);
  const tableMesh = netz(tableGeo, tableMat, -1); tableMesh.position.set(size.w / 2, -0.12, size.d / 2);

  // ---------- Besucher: grobe Figuren für die Übersicht, feine für den Gang, dazu Kontaktschatten
  const FIG_CAP = opts.figures || 2600, FEIN_CAP = mobile ? 110 : 220;
  const attr = (n) => { const d = new Float32Array(n * 4), a = new THREE.InstancedBufferAttribute(d, 4); a.setUsage(THREE.DynamicDrawUsage); return a; };
  const instA = attr(FIG_CAP), lookA = attr(FIG_CAP), feinInst = attr(FEIN_CAP), feinLook = attr(FEIN_CAP);
  const instGeo = (pos, nrm, teil, a, b) => {
    const g = keep(new THREE.InstancedBufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    if (nrm) g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3)); if (teil) g.setAttribute('aTeil', new THREE.Float32BufferAttribute(teil, 2));
    g.setAttribute('aInst', a); g.setAttribute('aLook', b); g.instanceCount = 0; return g;
  };
  const grob = menschGeometrie(false), fein = menschGeometrie(true);
  const grobGeo = instGeo(grob.pos, grob.nrm, grob.teil, instA, lookA), feinGeo = instGeo(fein.pos, fein.nrm, fein.teil, feinInst, feinLook);
  const kreis = (n, r) => { const p = []; for (let k = 0; k < n; k++) { const a = k / n * 6.2832, b = (k + 1) / n * 6.2832; p.push(0, 0, 0, Math.sin(a) * r, 0, Math.cos(a) * r, Math.sin(b) * r, 0, Math.cos(b) * r); } return p; };
  const schattenGeo = instGeo(kreis(8, 1), null, null, instA, lookA);
  const figU = { ...U, uFigScale: { value: 1.4 }, uFigFade: { value: 1 }, uNah: { value: 0 }, uFein: { value: 0 } };
  const FIG_GEMEIN = /* glsl */`
    ${GLSL}
    attribute vec4 aInst;      // x, z, Blickrichtung, Gang (0 steht, 1 geht)
    attribute vec4 aLook;      // Zufall je Person, Kleidung, Grösse, Höhe der Füsse (sitzt: unter dem Boden)
    uniform float uFigScale, uFigFade, uNah, uFein;
    vec2 ort() { vec2 p = aInst.xy, d = p - uKam.xz; float l = length(d); return uNah > 0.0 ? p + d / max(l, 0.01) * max(0.0, 2.3 - l) * 0.9 : p; }   // der Kamera im Gang ausweichen
`;
  const figMat = (feine) => keep(new THREE.ShaderMaterial({ uniforms: { ...figU, uFein: { value: feine ? 1 : 0 } },
    vertexShader: /* glsl */`
      ${FIG_GEMEIN}
      attribute vec2 aTeil;      // bewegte Gruppe (0 fest, 1/2 Beine, 3/4 Arme, 5 Tasche), Farbe (0 oben, 1 unten, 2 Haut, 3 Haar, 4 Schuh/Tasche)
      uniform sampler2D tLight; varying vec3 vC; varying vec3 vW;
      const vec3 OBEN[12] = vec3[12](vec3(0.20,0.27,0.44), vec3(0.16,0.17,0.23), vec3(0.88,0.86,0.80), vec3(0.62,0.25,0.24), vec3(0.79,0.60,0.28), vec3(0.36,0.45,0.36), vec3(0.52,0.62,0.76), vec3(0.75,0.71,0.64), vec3(0.42,0.32,0.48), vec3(0.80,0.50,0.38), vec3(0.32,0.52,0.56), vec3(0.55,0.56,0.62));
      const vec3 UNTEN[5] = vec3[5](vec3(0.19,0.25,0.39), vec3(0.12,0.12,0.17), vec3(0.42,0.43,0.48), vec3(0.55,0.48,0.38), vec3(0.28,0.30,0.27));
      const vec3 HAUT[5] = vec3[5](vec3(0.93,0.76,0.64), vec3(0.88,0.69,0.55), vec3(0.76,0.55,0.41), vec3(0.55,0.37,0.27), vec3(0.95,0.81,0.71));
      const vec3 HAAR[5] = vec3[5](vec3(0.17,0.12,0.10), vec3(0.32,0.21,0.14), vec3(0.62,0.46,0.28), vec3(0.10,0.10,0.12), vec3(0.55,0.53,0.52));
      void main() {
        vec2 o = ort(); float dKam = distance(o, uKam.xz), h = aLook.x;
        bool weg = uNah > 0.0 && (uFein > 0.5 ? dKam >= uNah : dKam < uNah);
        float da = smoothstep(1.5, 7.0, uLine - o.x) * uFigFade;
        vec3 p = position, n = normal; float t = aTeil.x;
        if (t > 4.5 && h < 0.62) p = vec3(0.0, 1.0, 0.0);                                             // nur gut ein Drittel trägt eine Tasche
        float s = sin(uTime * (6.4 + h * 1.6) + h * 40.0) * aInst.w, w = 0.0, y0 = 0.86;
        if (t > 0.5 && t < 1.5) w = s * 0.42; else if (t > 1.5 && t < 2.5) w = -s * 0.42; else if (t > 2.5 && t < 3.5) { w = -s * 0.36; y0 = 1.38; } else if (t > 3.5 && t < 4.5) { w = s * 0.36; y0 = 1.38; }
        if (w != 0.0) { float cw = cos(w), sw = sin(w), y = p.y - y0, z = p.z; p.y = y0 + y * cw - z * sw; p.z = y * sw + z * cw; n = vec3(n.x, n.y * cw - n.z * sw, n.y * sw + n.z * cw); }
        if (t < 0.5) p.y += abs(s) * 0.02;
        float dreh = aInst.z + (1.0 - aInst.w) * sin(uTime * 0.5 + h * 60.0) * 0.12, cd = cos(dreh), sd = sin(dreh);
        p = vec3(p.x * cd + p.z * sd, p.y, -p.x * sd + p.z * cd); n = vec3(n.x * cd + n.z * sd, n.y, -n.x * sd + n.z * cd);
        p *= aLook.z * uFigScale * da; p.y += aLook.w * uFigScale * da; p.xz += o; vW = p;
        int k = int(aLook.y + 0.5); vec3 c = aTeil.y < 0.5 ? OBEN[k % 12] : aTeil.y < 1.5 ? UNTEN[(k / 12) % 5] : aTeil.y < 2.5 ? HAUT[(k / 3) % 5] : aTeil.y < 3.5 ? HAAR[(k / 5) % 5] : vec3(0.16, 0.15, 0.19);
        float hemi = n.y * 0.5 + 0.5, ndl = max(dot(n, uSun), 0.0);
        vec3 li = texture2D(tLight, clamp(o / uHall, 0.0, 1.0)).rgb * uLightK;
        vec3 nacht = c * (mix(uAmbLo, uAmbHi, hemi) * 1.25 + uKey * ndl + li * (0.5 + 0.55 * hemi)) + c * 0.06;
        vec3 tag = vec3(0.23, 0.27, 0.41) * (0.72 + 0.42 * hemi);
        vC = grau(mix(tag, nacht, matAt(o.x)), 0.62);
        gl_Position = weg || da < 0.02 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: `${GLSL} varying vec3 vC; varying vec3 vW; void main() { gl_FragColor = vec4(dunst(vC, vW), 1.0); }` }));
  const grobMat = figMat(false), feinMat = figMat(true);
  const figMesh = netz(grobGeo, grobMat), feinMesh = netz(feinGeo, feinMat);
  const kontaktMesh = netz(schattenGeo, keep(new THREE.ShaderMaterial({ uniforms: figU, transparent: true, depthWrite: false,
    vertexShader: `${FIG_GEMEIN} varying float vR; varying float vA; void main() { vec2 o = ort(); float da = smoothstep(2.0, 7.0, uLine - o.x) * uFigFade; float r = length(position.xz); vR = r; vA = da * mix(0.5, 0.62, matAt(o.x)) * (aLook.w < -0.1 ? 0.3 : 1.0); vec3 p = position * 0.46 * uFigScale * da; p.xz += o + vec2(0.1, -0.06) * uFigScale; p.y = 0.03 + (aLook.w > 0.5 ? aLook.w : 0.0); gl_Position = da < 0.02 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
    fragmentShader: 'varying float vR; varying float vA; void main() { float a = 1.0 - vR; gl_FragColor = vec4(0.02, 0.025, 0.07, a * a * vA * 1.5); }' })), 2);
  figMesh.visible = feinMesh.visible = kontaktMesh.visible = false;

  // ---------- Auswahl: Lichtband am Boden rund um den Stand, darüber ein feiner Rahmen
  const unitBox = new THREE.BoxGeometry(1, 1, 1), selGeo = keep(new THREE.EdgesGeometry(unitBox)); unitBox.dispose();
  const bandGeo = (() => { const g = keep(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(24), 3)); g.setIndex([0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7]); return g; })();
  const wahl = (farbe, deck, order) => {
    const linien = new THREE.LineSegments(selGeo, keep(new THREE.LineBasicMaterial({ color: farbe, transparent: true, opacity: deck, depthTest: false }))); linien.visible = false; linien.renderOrder = order; scene.add(linien); return linien;
  };
  const selBox = wahl(0xffb067, 0.85, 11), hovBox = wahl(0xfff1dc, 0.55, 10);
  const selBand = netz(bandGeo, keep(new THREE.MeshBasicMaterial({ color: 0xff9a3d, transparent: true, opacity: 0.95, side: THREE.DoubleSide, depthWrite: false })), 4); selBand.visible = false;
  const frameBooth = (box, b) => {
    box.visible = !!b; if (!b) return;
    box.scale.set(b.bx1 - b.bx0 + 0.5, b.top + 0.4, b.bz1 - b.bz0 + 0.5); box.position.set((b.bx0 + b.bx1) / 2, (b.top + 0.4) / 2, (b.bz0 + b.bz1) / 2);
  };
  const frameBand = (b) => {
    selBand.visible = !!b; if (!b) return; const p = bandGeo.attributes.position, a = 0.1, o = 0.75;
    [[b.bx0 - a, b.bz0 - a], [b.bx1 + a, b.bz0 - a], [b.bx1 + a, b.bz1 + a], [b.bx0 - a, b.bz1 + a], [b.bx0 - o, b.bz0 - o], [b.bx1 + o, b.bz0 - o], [b.bx1 + o, b.bz1 + o], [b.bx0 - o, b.bz1 + o]].forEach(([x, z], i) => p.setXYZ(i, x, 0.09, z)); p.needsUpdate = true;
  };

  // ---------- Standfinder: Weg vom Tor zum Stand als laufende Pfeile am Boden
  let routeMesh = null;
  const routeMat = keep(new THREE.ShaderMaterial({ uniforms: { uTime: U.uTime, uBis: { value: 1e6 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: 'attribute vec2 aInfo; varying vec2 vInfo; void main() { vInfo = aInfo; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */`
      uniform float uTime, uBis; varying vec2 vInfo;
      void main() {
        if (vInfo.x > uBis) discard;
        float seite = abs(vInfo.y), pfeil = fract((vInfo.x + seite * 0.55) / 2.2 - uTime * 0.7), rand = smoothstep(1.0, 0.82, seite); // Spitze in der Mitte voraus: vInfo.x wächst vom Tor zum Stand, die Ränder hängen zurück, der Pfeil zeigt zum Stand
        float a = smoothstep(0.0, 0.06, pfeil) * smoothstep(0.56, 0.5, pfeil), spitze = smoothstep(uBis - 1.6, uBis, vInfo.x) * step(uBis, 9e5);
        gl_FragColor = vec4(mix(vec3(1.0, 0.52, 0.12), vec3(1.0, 0.93, 0.78), max(a * 0.55, spitze)), max(max(a, 0.5), spitze) * rand);
      }` }));
  function setRoute(pts) {
    if (routeMesh) { scene.remove(routeMesh); routeMesh.geometry.dispose(); routeMesh = null; }
    routeMat.uniforms.uBis.value = 1e6;
    if (!pts || pts.length < 2) return;
    const n = pts.length, hw = 0.5, pos = new Float32Array(n * 6), info = new Float32Array(n * 4), idx = [];
    let dist = 0;
    for (let i = 0; i < n; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
      let tx = b[0] - a[0], tz = b[1] - a[1]; const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
      if (i > 0) dist += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      pos.set([pts[i][0] - tz * hw, 0.1, pts[i][1] + tx * hw, pts[i][0] + tz * hw, 0.1, pts[i][1] - tx * hw], i * 6); info.set([dist, 1, dist, -1], i * 4);
      if (i < n - 1) idx.push(2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aInfo', new THREE.BufferAttribute(info, 2)); g.setIndex(idx);
    routeMesh = netz(g, routeMat, 4);
  }

  // ---------- Spiegelung: die Szene von unten gesehen, klein und weich, nur im Gang
  let reflRT = null; const reflKam = new THREE.PerspectiveCamera();
  const nichtSpiegeln = [floorMesh, tableMesh, kontaktMesh, vorhang, selBox, hovBox, selBand];
  function spiegeln(camera, w, h) {
    if (FU.uRefl.value <= 0) return;
    const rw = Math.max(64, Math.round(w)), rh = Math.max(64, Math.round(h));
    if (!reflRT) { reflRT = keep(new THREE.WebGLRenderTarget(rw, rh, { depthBuffer: true, generateMipmaps: true })); reflRT.texture.minFilter = THREE.LinearMipmapLinearFilter; reflRT.texture.colorSpace = THREE.NoColorSpace; FU.tRefl.value = reflRT.texture; } else if (reflRT.width !== rw || reflRT.height !== rh) reflRT.setSize(rw, rh);
    const e = camera.matrixWorld.elements, p = camera.position, ziel = new THREE.Vector3(p.x - e[8], -(p.y - e[9]), p.z - e[10]);
    reflKam.position.set(p.x, -p.y, p.z); reflKam.up.set(e[4], -e[5], e[6]); reflKam.lookAt(ziel); reflKam.updateMatrixWorld(true);
    reflKam.projectionMatrix.copy(camera.projectionMatrix); reflKam.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
    FU.uReflMat.value.multiplyMatrices(reflKam.projectionMatrix, reflKam.matrixWorldInverse);
    const sicht = nichtSpiegeln.map((m) => m.visible), rm = routeMesh?.visible; nichtSpiegeln.forEach((m) => { m.visible = false; }); if (routeMesh) routeMesh.visible = false;
    const alt = renderer.getRenderTarget(); renderer.setRenderTarget(reflRT); renderer.clear(); renderer.render(scene, reflKam); renderer.setRenderTarget(alt);
    nichtSpiegeln.forEach((m, i) => { m.visible = sicht[i]; }); if (routeMesh) routeMesh.visible = rm;
  }

  let gewaehlt = null;
  const api = {
    scene, U, FU, layout: L, FIG_CAP, FEIN_CAP, heatData, tHeat, trailData, tTrail, TW, TD, trailScale, gateH, motive,
    inst: instA.array, look: lookA.array, feinInst: feinInst.array, feinLook: feinLook.array, routeMat,

    // Zustand des Aufbaus: line = Ort der Lichtlinie in Metern, linie = wie stark sie leuchtet (0..1)
    set({ line, linie = 0 }) {
      U.uLine.value = line; FU.uScan.value = linie;
      const gebaut = line > -1;
      bauMesh.visible = gitterMesh.visible = huelleMesh.visible = screenMesh.visible = bannerMesh.visible = wandMesh.visible = gebaut;
      if (hofMesh) hofMesh.visible = line > MAT0 && U.uSparen.value < 1; if (coneMesh) coneMesh.visible = line > MAT0 && U.uSparen.value < 1;
      for (const l of leaves) { const auf = clamp((line - l.q.cx - 14) / 8, 0, 1), k = auf * auf * (3 - 2 * auf); l.mesh.visible = gebaut; l.mesh.position.set(l.cx + l.dx * k, 0, l.cz + l.dz * k); }
      vorhang.visible = linie > 0.01; vorhang.position.set(line, 0.02, L.z0 + L.d / 2); vorhangMat.uniforms.uAn.value = linie;
    },
    setLayers(l) {
      FU.uHeat.value = l.heat; U.uGrey.value = l.grey ?? l.heat; FU.uTrail.value = l.trail; FU.uJam.value = l.jam;
    },
    // Figuren hochladen: n Personen in der Übersicht, nf davon zusätzlich fein (nur im Gang, nah = Umkreis in Metern)
    setFigures(n, { fade = 1, scale = 1.4, nf = 0, nah = 0 } = {}) {
      figU.uFigFade.value = fade; figU.uFigScale.value = scale; figU.uNah.value = nah;
      const an = n > 0; figMesh.visible = kontaktMesh.visible = an && fade > 0.01; feinMesh.visible = nah > 0 && nf > 0;
      for (const g of [grobGeo, schattenGeo]) g.instanceCount = n; feinGeo.instanceCount = nf;
      for (const [a, k] of [[instA, n], [lookA, n], [feinInst, nf], [feinLook, nf]]) { a.needsUpdate = true; a.clearUpdateRanges?.(); a.addUpdateRange?.(0, k * 4); }
    },
    select(b) { frameBooth(selBox, b); frameBand(b); gewaehlt = b; },
    imGang(an) { selBox.visible = selBand.visible = !an && !!gewaehlt; },
    hover(b) { frameBooth(hovBox, b); },
    setRoute, routeBis(m) { routeMat.uniforms.uBis.value = m; },
    resize(w, h, dpr) { api.pw = w * dpr; api.ph = h * dpr; },
    sparen(an) { U.uSparen.value = an ? 1 : 0; },
    // Namen an einem Stand ändern (Kapitel «Dein Stand»)
    setStandName(i, text) { atlas.setText(i, text || booths[i].name); tAtlas.needsUpdate = true; },
    schattenNeu() { schattenLinie = NaN; },
    motivSchritt() { const mehr = motive.schritt(); if (!mehr) tMotiv.needsUpdate = true; return mehr; },

    // Ein Bild: Schatten (falls nötig), Spiegelung (im Gang), Szene
    render(camera, { gang = 0, spiegel = 0 } = {}) {
      U.uKam.value.copy(camera.position); U.uFog.value = gang * (0.0085); FU.uRefl.value = spiegel;
      dachMesh.visible = camera.position.y < H - 0.4 && U.uLine.value > size.w * 0.5;
      schattenRechnen();
      spiegeln(camera, api.pw * 0.5, api.ph * 0.5);
      renderer.render(scene, camera);
    },
    dispose() { setRoute(null); for (const o of trash) o.dispose(); trash.length = 0; }
  };
  api.resize(1280, 720, 1);
  return api;
}
