// Die Pergola selbst: jeder Balken, jede Lamelle, jedes Glas in den Massen aus konstruktion.js.
// Jedes Bauteil kennt seinen Schlüssel (teil). Damit lässt sich die Pergola zerlegt zeigen (Ansicht «Teile»)
// und ein einzelnes Bauteil hervorheben, während der Rest zum hellen Modell wird.

import * as THREE from 'three';
import { REGELN as R } from './konstruktion.js';
import { zufall, holzCanvas, hirnholzCanvas, fleckCanvas } from './texturen.js';

const TEX_L = 1.6;   // eine Holztextur deckt 1.6 m Balkenlänge ...
const TEX_B = 0.32;  // ... und 32 cm Balkenumfang

// Zerlegte Ansicht: so weit rückt jede Lage nach oben (y) oder zur Seite (x), in Metern bei ganz zerlegt
const LAGEN = {
  pfosten: { y: 0.22 }, kopfband: { y: 0.5, seite: 0.2 }, led: { y: 0.5 }, netzteil: { y: 0.5 }, pfette: { y: 0.86 }, sparren: { y: 1.5 },
  decke: { y: 2.05 }, profil: { y: 2.4 }, abschluss: { y: 2.05, vor: 0.3 }, wandlamelle: { x: -0.95, y: 0.22 }, staender: { x: -0.5, y: 0.22 }, seil: { x: 0.7, y: 0.22 }
};
export const ZERLEGT_HOEHE = 2.5; // so viel höher wird das Bild ganz zerlegt

export function erstellePergola(textur) {
  const mHolz = new THREE.MeshStandardMaterial({ roughness: 0.72, metalness: 0, bumpScale: 0.9, vertexColors: true });
  const mHirn = new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0, vertexColors: true });
  const mStahl = new THREE.MeshStandardMaterial({ color: 0x84898b, roughness: 0.42, metalness: 0.85 });
  const mAlu = new THREE.MeshStandardMaterial({ color: 0x3a3e41, roughness: 0.5, metalness: 0.6 });
  const mDraht = new THREE.MeshStandardMaterial({ color: 0xc9ced1, roughness: 0.35, metalness: 0.9 });
  const mGlas = new THREE.MeshStandardMaterial({
    color: 0xbfe0df, roughness: 0.03, metalness: 0, transparent: true, opacity: 0.2, envMapIntensity: 3, side: THREE.DoubleSide, depthWrite: false
  });
  const mLed = new THREE.MeshStandardMaterial({ color: 0xfff6e6, emissive: 0xffd3a0, emissiveIntensity: 0, roughness: 0.6 });
  const mBlatt = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7, side: THREE.DoubleSide });
  const mTrieb = new THREE.MeshStandardMaterial({ color: 0x56603c, roughness: 1 });
  const mStoff = new THREE.MeshStandardMaterial({ color: 0xf1ebdd, roughness: 1, side: THREE.DoubleSide });
  // Modell aus Gips: alles, was gerade nicht gemeint ist
  const mGips = new THREE.MeshStandardMaterial({ color: 0xe4e1da, roughness: 1 });
  const mGipsGlas = new THREE.MeshStandardMaterial({ color: 0xe4e1da, roughness: 1, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide });
  const holzMaterialien = [mHolz, mHirn];

  const holzTexturen = new Map();
  let holzSchluessel = '';
  function setzeHolz(art, lasur) {
    const key = `${art}|${lasur}`;
    if (key === holzSchluessel) return;
    holzSchluessel = key;
    if (!holzTexturen.has(key)) holzTexturen.set(key, { laengs: textur(holzCanvas(art, lasur)), hirn: textur(hirnholzCanvas(art, lasur)) });
    const t = holzTexturen.get(key), neu = !mHolz.map;
    mHolz.map = mHolz.bumpMap = t.laengs;
    mHirn.map = t.hirn;
    if (neu) mHolz.needsUpdate = mHirn.needsUpdate = true;
  }

  const schatten = (m, wirft = true, empfaengt = true) => { m.castShadow = wirft; m.receiveShadow = empfaengt; return m; };
  const gruppe = new THREE.Group();
  let anker = {};      // je Bauteil ein Punkt, auf den die Nummer in der Ansicht «Teile» zeigt
  let hervor = null;   // hervorgehobene Bauteile (Liste) oder null

  // Kontaktschatten unter den Pfosten
  const fleckForm = new THREE.PlaneGeometry(1, 1);
  fleckForm.rotateX(-Math.PI / 2);
  fleckForm.userData.bleibt = true;
  const mFleck = new THREE.MeshBasicMaterial({ map: textur(fleckCanvas()), color: 0x1a2130, transparent: true, opacity: 0.4, depthWrite: false });

  // Balken entlang +X mit gefasten Kanten (wie gehobeltes Bauholz).
  // a/b: Schrägschnitt am Anfang/Ende (positiv: oben kürzer, negativ: unten kürzer).
  // Die Textur wird in Metern aufgelegt, damit die Maserung auf jedem Balken gleich fein ist. Jeder Balken bekommt
  // einen anderen Ausschnitt und einen etwas anderen Ton, wie Holz aus verschiedenen Stämmen.
  // Zwei Materialgruppen: 0 = Längsholz, 1 = Hirnholz an den Enden.
  let balkenNr = 0;
  function balkenGeo(L, hoehe, breite, { a = 0, b = 0 } = {}) {
    const hy = hoehe / 2, hz = breite / 2;
    const c = Math.min(0.006, 0.2 * Math.min(hoehe, breite)); // Fase
    const profil = [
      [hy - c, hz], [hy, hz - c], [hy, -hz + c], [hy - c, -hz],
      [-hy + c, -hz], [-hy, -hz + c], [-hy, hz - c], [-hy + c, hz]
    ];
    const ende = (seite, y) => {
      const schnitt = seite > 0 ? b : a;
      const zurueck = schnitt > 0 ? (schnitt * (y + hy)) / hoehe : (-schnitt * (hy - y)) / hoehe;
      return seite * (L / 2 - zurueck);
    };
    const nr = ++balkenNr;
    const u0 = (nr * 0.377) % 1, v0 = (nr * 0.619) % 1;
    const ton = 0.93 + ((nr * 0.7548) % 1) * 0.13, warm = 1 + (((nr * 0.569) % 1) - 0.5) * 0.05;
    const pos = new Float32Array(48 * 3), nor = new Float32Array(48 * 3), uv = new Float32Array(48 * 2), col = new Float32Array(48 * 3);
    const idx = new Uint16Array(84);
    let v = 0, i = 0, umfang = 0;
    const punkt = (x, y, z, s, t) => { pos[v * 3] = x; pos[v * 3 + 1] = y; pos[v * 3 + 2] = z; uv[v * 2] = s; uv[v * 2 + 1] = t; col[v * 3] = ton * warm; col[v * 3 + 1] = ton; col[v * 3 + 2] = ton / warm; return v++; };
    const flaeche = (ecken, aussen) => {
      // Normale aus den ersten drei Ecken, bei Bedarf umdrehen, damit sie nach aussen zeigt
      const [p0, p1, p2] = ecken;
      const ax = pos[p1 * 3] - pos[p0 * 3], ay = pos[p1 * 3 + 1] - pos[p0 * 3 + 1], az = pos[p1 * 3 + 2] - pos[p0 * 3 + 2];
      const bx = pos[p2 * 3] - pos[p0 * 3], by = pos[p2 * 3 + 1] - pos[p0 * 3 + 1], bz = pos[p2 * 3 + 2] - pos[p0 * 3 + 2];
      let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
      const l = Math.hypot(nx, ny, nz) || 1;
      nx /= l; ny /= l; nz /= l;
      const dreh = nx * aussen[0] + ny * aussen[1] + nz * aussen[2] < 0;
      if (dreh) { nx = -nx; ny = -ny; nz = -nz; }
      for (const e of ecken) { nor[e * 3] = nx; nor[e * 3 + 1] = ny; nor[e * 3 + 2] = nz; }
      for (let j = 1; j < ecken.length - 1; j++) {
        idx[i++] = ecken[0];
        idx[i++] = dreh ? ecken[j + 1] : ecken[j];
        idx[i++] = dreh ? ecken[j] : ecken[j + 1];
      }
    };
    // acht Längsflächen (vier Seiten, vier Fasen)
    for (let f = 0; f < 8; f++) {
      const [y1, z1] = profil[f], [y2, z2] = profil[(f + 1) % 8];
      const lang = Math.hypot(y2 - y1, z2 - z1);
      const s1 = umfang / TEX_B + v0, s2 = (umfang + lang) / TEX_B + v0;
      umfang += lang;
      const xa1 = ende(-1, y1), xa2 = ende(-1, y2), xb1 = ende(1, y1), xb2 = ende(1, y2);
      flaeche([
        punkt(xa1, y1, z1, xa1 / TEX_L + u0, s1), punkt(xa2, y2, z2, xa2 / TEX_L + u0, s2),
        punkt(xb2, y2, z2, xb2 / TEX_L + u0, s2), punkt(xb1, y1, z1, xb1 / TEX_L + u0, s1)
      ], [0, (y1 + y2) / 2, (z1 + z2) / 2]);
    }
    const seiten = i;
    // zwei Enden mit Hirnholz
    for (const seite of [-1, 1]) {
      const ecken = profil.map(([y, z]) => punkt(ende(seite, y), y, z, z / breite + 0.5, y / hoehe + 0.5));
      flaeche(ecken, [seite, 0, 0]);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.addGroup(0, seiten, 0);
    g.addGroup(seiten, i - seiten, 1);
    return g;
  }
  const balken = (L, h, b, schnitt) => schatten(new THREE.Mesh(balkenGeo(L, h, b, schnitt), holzMaterialien));

  // Viele gleiche Lamellen: wenige Zeichenaufrufe statt einem pro Lamelle.
  // Drei Ausschnitte der Maserung wechseln sich ab, dazu hat jede Lamelle ihren eigenen Ton.
  const helfer = new THREE.Object3D(), farbe = new THREE.Color();
  function lamellen(n, L, h, b, ziel, setzeLage) {
    const varianten = Math.min(3, n), aus = [];
    for (let v = 0; v < varianten; v++) {
      const im = new THREE.InstancedMesh(balkenGeo(L, h, b), holzMaterialien, Math.ceil((n - v) / varianten));
      let j = 0;
      for (let k = v; k < n; k += varianten) {
        helfer.position.set(0, 0, 0);
        helfer.rotation.set(0, 0, 0);
        setzeLage(helfer, k);
        helfer.updateMatrix();
        im.setMatrixAt(j, helfer.matrix);
        const t = 0.93 + ((k * 0.618) % 1) * 0.12;
        im.setColorAt(j++, farbe.setRGB(t * 1.01, t, t * 0.98));
      }
      ziel.add(schatten(im));
      aus.push(im);
    }
    return aus;
  }

  function stoffGeo(b, l) {
    const wellen = Math.max(2, Math.round(l / 0.55));
    const g = new THREE.PlaneGeometry(b, l, 1, wellen * 10);
    g.rotateX(-Math.PI / 2);
    g.translate(0, 0, l / 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, -0.07 * (0.5 - 0.5 * Math.cos((p.getZ(i) / l) * wellen * Math.PI * 2)));
    g.computeVertexNormals();
    return g;
  }

  // Ein Blatt: spitz zulaufend, an der Mittelrippe leicht gefaltet. Stiel im Ursprung, Spitze bei y = 1.
  const blattGeo = (() => {
    const rand = [[0, 0], [0.22, 0.1], [0.34, 0.34], [0.26, 0.68], [0, 1]]; // rechte Hälfte, x und y
    const mitte = [0, 0.42, 0], p = [];
    for (const s of [1, -1]) {
      for (let j = 0; j < rand.length - 1; j++) {
        const [x1, y1] = rand[j], [x2, y2] = rand[j + 1];
        p.push(...mitte, s * x1, y1, x1 * 0.42, s * x2, y2, x2 * 0.42);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.computeVertexNormals();
    g.userData.bleibt = true;
    return g;
  })();
  const zylinder = (r1, r2, n) => { const g = new THREE.CylinderGeometry(r1, r2, 1, n); g.userData.bleibt = true; return g; };
  const seilGeo = zylinder(0.0035, 0.0035, 6), triebGeo = zylinder(0.005, 0.008, 5), bolzenGeo = zylinder(0.012, 0.012, 10);

  function leere() {
    for (const o of [...gruppe.children]) {
      gruppe.remove(o);
      o.traverse((m) => {
        if (m.geometry && !m.geometry.userData.bleibt) m.geometry.dispose();
        if (m.isInstancedMesh) m.dispose();
      });
    }
  }

  // k: Konstruktion, c: Auswahl, e: zerlegt von 0 (zusammengebaut) bis 1
  function baue(k, c, e = 0) {
    leere();
    balkenNr = 0;
    anker = {};
    const merke = (teil, m) => { m.userData.teil = teil; return m; };
    const zeigt = (teil, x, y, z) => { if (!anker[teil]) anker[teil] = new THREE.Vector3(x, y, z); };
    const dazu = (m, x, y, z, ziel = gruppe) => { m.position.set(x, y, z); ziel.add(m); return m; };
    const kasten = (teil, b, h, t, x, y, z, mat = mStahl, ziel = gruppe) => dazu(merke(teil, schatten(new THREE.Mesh(new THREE.BoxGeometry(b, h, t), mat))), x, y, z, ziel);
    const L = (name, was) => (LAGEN[name][was] || 0) * e;

    // Pfosten auf Stahlfüssen
    const yP = L('pfosten', 'y');
    for (const r of k.reihen) {
      const teil = `pfosten-${r.name}`;
      k.pfostenX.forEach((x, i) => {
        const m = merke(teil, balken(r.laenge, k.p, k.p));
        m.rotation.z = Math.PI / 2;
        dazu(m, x, R.pfostenfuss + r.laenge / 2 + yP, r.z);
        kasten('fuss', k.p + 0.03, 0.01, k.p + 0.03, x, 0.005, r.z);
        kasten('fuss', 0.05, R.pfostenfuss, 0.05, x, R.pfostenfuss / 2, r.z);
        kasten('fuss', k.p - 0.01, 0.01, k.p - 0.01, x, R.pfostenfuss - 0.005, r.z);
        const f = dazu(new THREE.Mesh(fleckForm, mFleck), x, 0.004, r.z);
        f.scale.set(0.42, 1, 0.42);
        f.renderOrder = 1;
        if (i === 0) zeigt(teil, x, 0.55 * k.H + yP, r.z + k.p / 2);
        if (i === k.nReihe - 1 && r.name === 'vorne') zeigt('fuss', x + k.p / 2, 0.05, r.z + k.p / 2);
      });
    }

    // Pfetten
    const yF = L('pfette', 'y');
    dazu(merke('pfette-vorne', balken(k.pfetteLaenge, k.bh, k.bw, { a: -0.07, b: -0.07 })), 0, k.H + k.bh / 2 + yF, k.zVorne);
    zeigt('pfette-vorne', -k.pfetteLaenge * 0.4, k.H + k.bh / 2 + yF, k.zVorne + k.bw / 2);
    const hb = k.frei ? k.bw : R.wandpfetteBreite;
    dazu(merke('pfette-hinten', balken(k.pfetteLaenge, k.bh, hb, k.frei ? { a: -0.07, b: -0.07 } : {})), 0, k.H + k.steigung + k.bh / 2 + yF, k.zHinten);
    zeigt('pfette-hinten', k.pfetteLaenge * 0.485, k.H + k.steigung + k.bh / 2 + yF, k.zHinten + hb / 2);

    // Dach: Jede Lage liegt in einer eigenen Gruppe mit derselben Neigung. So lassen sich die Lagen abheben.
    const lage = (name) => {
      const g = new THREE.Group();
      g.position.set(0, k.H + k.steigung + k.bh - R.einkerbung + L(name, 'y'), k.zHinten);
      g.rotation.x = k.neigung;
      gruppe.add(g);
      g.updateMatrixWorld();
      return g;
    };
    const s = k.sparren, dach = lage('sparren');
    const zA = -s.hintenExtra, zE = zA + s.laenge, zM = zA + s.laenge / 2;
    const imDach = (g, x, y, z) => new THREE.Vector3(x, y, z).applyMatrix4(new THREE.Matrix4().compose(g.position, g.quaternion, g.scale));
    for (const x of s.x) {
      const m = merke('sparren', balken(s.laenge, s.h, s.b, { b: -0.12, a: k.frei ? -0.12 : 0 }));
      m.rotation.y = -Math.PI / 2;
      dazu(m, x, s.h / 2, zM, dach);
    }
    { const p = imDach(dach, s.x[s.n - 1] + s.b / 2, s.h / 2, zE - 0.5); zeigt('sparren', p.x, p.y, p.z); }

    if (c.dach === 'lamellen') {
      const d = R.dachlamelle, decke = lage('decke');
      lamellen(k.dachlamellen.n, k.dachBreite, d.h, d.b, decke, (o, i) => {
        o.rotation.x = -0.5;
        o.position.set(0, s.h + 0.032, zA + 0.08 + i * d.abstand);
      }).forEach((m) => merke('lamellen', m));
      const p = imDach(decke, -k.dachBreite / 2 + 0.25, s.h + 0.04, zE - 0.1);
      zeigt('lamellen', p.x, p.y, p.z);
    }
    if (c.dach === 'glas') {
      const decke = lage('decke'), oben = lage('profil'), rand = lage('abschluss');
      const vor = L('abschluss', 'vor');
      const glas = merke('glas', new THREE.Mesh(new THREE.BoxGeometry(k.dachBreite, 0.01, s.laenge - 0.04), mGlas));
      glas.renderOrder = 3;
      dazu(glas, 0, s.h + 0.012, zM, decke);
      for (const x of s.x) kasten('deckprofil', 0.05, 0.014, s.laenge - 0.02, x, s.h + 0.026, zM, mAlu, oben);
      kasten('abschluss', k.dachBreite + 0.06, 0.06, 0.08, 0, s.h - 0.004, zE + 0.03 + vor, mAlu, rand);
      if (!k.frei) kasten('abschluss', k.dachBreite, 0.07, 0.03, 0, s.h + 0.045, zA + 0.02, mAlu, rand);
      let p = imDach(decke, -k.dachBreite / 2 + 0.35, s.h + 0.02, zE - 0.6); zeigt('glas', p.x, p.y, p.z);
      p = imDach(oben, s.x[Math.max(0, s.n - 2)], s.h + 0.03, zE - 0.9); zeigt('deckprofil', p.x, p.y, p.z);
      p = imDach(rand, k.dachBreite * 0.12, s.h, zE + 0.07 + vor); zeigt('abschluss', p.x, p.y, p.z);
    }
    if (c.dach === 'stoff') {
      const decke = lage('decke');
      const von = zA + (k.frei ? 0.22 : 0.12), l = s.laenge - (k.frei ? 0.5 : 0.36);
      for (let i = 0; i < s.n - 1; i++) {
        const x0 = s.x[i] + s.b / 2 + 0.012, x1 = s.x[i + 1] - s.b / 2 - 0.012;
        dazu(merke('stoff', schatten(new THREE.Mesh(stoffGeo(x1 - x0, l), mStoff))), (x0 + x1) / 2, s.h * 0.7, von, decke);
      }
      const p = imDach(decke, -k.dachBreite / 2 + 0.4, s.h * 0.7, von + l - 0.2);
      zeigt('stoff', p.x, p.y, p.z);
    }

    // Kopfbänder, an jedem Ende mit einer Schraube
    const q = R.kopfband.querschnitt, bolzen = [];
    for (const kb of k.kopfbaender) {
      const m = merke(kb.teil, balken(kb.schenkel * Math.SQRT2, q, q, { a: q, b: q }));
      const d = kb.richtung, weg = d * L('kopfband', 'seite'), hoch = L('kopfband', 'y');
      const flaeche = (kb.ebene === 'x' ? kb.x : kb.z) + (d * k.p) / 2;
      const u = flaeche + (d * kb.schenkel) / 2 - (d * q) / 2 / Math.SQRT2 + weg;
      const y = kb.yOben - kb.schenkel / 2 + q / 2 / Math.SQRT2 + hoch;
      m.rotation.z = (d * Math.PI) / 4;
      const enden = [-1, 1].map((e2) => [u + d * e2 * (kb.schenkel / 2 - 0.12), y + e2 * (kb.schenkel / 2 - 0.12)]);
      if (kb.ebene === 'x') {
        dazu(m, u, y, kb.z);
        for (const [bx, by] of enden) for (const s2 of [-1, 1]) bolzen.push([bx, by, kb.z + s2 * (q / 2 + 0.002), 'x', kb.teil]);
        zeigt(kb.teil, u, y, kb.z + q / 2);
      } else {
        const halter = new THREE.Group();
        halter.rotation.y = -Math.PI / 2;
        halter.position.set(kb.x, 0, 0);
        dazu(m, u, y, 0, halter);
        gruppe.add(halter);
        for (const [bz, by] of enden) for (const s2 of [-1, 1]) bolzen.push([kb.x + s2 * (q / 2 + 0.002), by, bz, 'z', kb.teil]);
        if (kb.x > 0) zeigt(kb.teil, kb.x + q / 2, y, u);
      }
    }
    if (bolzen.length) {
      const im = merke('kopfband', new THREE.InstancedMesh(bolzenGeo, mStahl, bolzen.length));
      bolzen.forEach(([x, y, z, ebene], i) => {
        helfer.position.set(x, y, z);
        helfer.rotation.set(ebene === 'x' ? Math.PI / 2 : 0, 0, ebene === 'x' ? 0 : Math.PI / 2);
        helfer.scale.set(1, 0.008, 1);
        helfer.updateMatrix();
        im.setMatrixAt(i, helfer.matrix);
      });
      helfer.scale.set(1, 1, 1);
      gruppe.add(schatten(im, false));
    }

    // Seitenwand links: schräg gestellte Lamellen auf Ständern
    if (c.seitenwand) {
      const sw = k.seitenwand, wl = R.wandlamelle, ws = R.wandstaender;
      const halterFuer = (name) => {
        const h = new THREE.Group();
        h.rotation.y = -Math.PI / 2;
        h.position.set(-k.W / 2 + k.p / 2 + L(name, 'x'), L(name, 'y'), 0);
        gruppe.add(h);
        return h;
      };
      const hl = halterFuer('wandlamelle'), hs = halterFuer('staender');
      lamellen(sw.n, sw.laenge, wl.b, wl.h, hl, (o, i) => {
        o.rotation.x = 0.4;
        o.position.set((sw.von + sw.bis) / 2, wl.ab + i * wl.abstand, 0);
      }).forEach((m) => merke('wandlamelle', m));
      for (const zs of sw.staenderZ) {
        const m = merke('staender', balken(sw.staenderLaenge, ws, ws));
        m.rotation.z = Math.PI / 2;
        dazu(m, zs, 0.1 + sw.staenderLaenge / 2, -0.045, hs);
      }
      zeigt('wandlamelle', hl.position.x, 0.62 * k.H + hl.position.y, sw.bis - 0.25);
      zeigt('staender', hs.position.x + 0.045, 0.3 * k.H + hs.position.y, sw.staenderZ[sw.staenderZ.length - 1]);
    }

    // LED-Band an der Innenseite der Pfetten, Netzteil an der hinteren
    if (c.led) {
      const yL = L('led', 'y');
      const band = (y, z, vorne) => {
        const r = vorne ? -1 : 1; // Richtung von der Balkenfläche nach innen
        kasten('led', k.led.laenge + 0.02, 0.026, 0.006, 0, y + yL, z + r * 0.003, mAlu).castShadow = false;
        kasten('led', k.led.laenge, 0.016, 0.008, 0, y + yL, z + r * 0.01, mLed).castShadow = false;
      };
      band(k.H + 0.04, k.zVorne - k.bw / 2, true);
      const zi = k.zHinten + hb / 2;
      band(k.H + k.steigung + 0.04, zi, false);
      kasten('netzteil', 0.2, 0.05, 0.035, k.W / 2 - k.p - 0.24, k.H + k.steigung + 0.13 + yL, zi + 0.0175, mAlu);
      zeigt('led', -k.W * 0.4, k.H + 0.04 + yL, k.zVorne - k.bw / 2);
      zeigt('netzteil', k.W / 2 - k.p - 0.24, k.H + k.steigung + 0.13 + yL, zi + 0.035);
    }

    // Pflanzdraht rechts mit junger Kletterpflanze
    if (c.pflanzdraht) {
      const dr = k.draht, x = k.W / 2 - k.p / 2 + L('seil', 'x'), yS = L('seil', 'y');
      const seil = (l, mat = mDraht, geo = seilGeo) => { const m = merke('seil', schatten(new THREE.Mesh(geo, mat))); m.scale.y = l; return m; };
      for (const z of dr.z) dazu(seil(dr.hoehe), x, 0.03 + dr.hoehe / 2 + yS, z);
      for (const y of dr.quer) dazu(seil(k.seitenwand.laenge), x, y + yS, (k.seitenwand.von + k.seitenwand.bis) / 2).rotation.x = Math.PI / 2;
      zeigt('seil', x, 1.2 + yS, dr.z[dr.z.length - 1]);

      const rnd = zufall(5);
      const pflanzen = dr.z.map((z, j) => ({ z, hoch: Math.min(dr.hoehe - 0.3, 0.9 + 1.1 * Math.abs(Math.sin(j * 2.1 + 1))) }));
      const n = pflanzen.reduce((sum, p) => sum + Math.round(p.hoch * 52), 0);
      const blaetter = new THREE.InstancedMesh(blattGeo, mBlatt, n);
      const m4 = new THREE.Matrix4();
      const spitze = new THREE.Vector3(), flaeche = new THREE.Vector3(), quer = new THREE.Vector3(), ort = new THREE.Vector3(), gr = new THREE.Vector3();
      let nr = 0;
      for (const p of pflanzen) {
        const trieb = dazu(schatten(new THREE.Mesh(triebGeo, mTrieb)), x + 0.006, 0.02 + p.hoch / 2 + yS, p.z + 0.005); // Trieb am Seil
        trieb.scale.y = p.hoch;
        const anzahl = Math.round(p.hoch * 52);
        for (let i = 0; i < anzahl; i++) {
          const y = 0.06 + Math.pow(rnd(), 1.15) * p.hoch;
          const phi = rnd() * Math.PI * 2;
          const weg = 0.015 + rnd() * 0.05 + 0.05 * (1 - y / (p.hoch + 0.3));
          ort.set(x + Math.cos(phi) * weg, y + yS, p.z + Math.sin(phi) * weg * 1.6);
          // Blatt hängt nach aussen und unten, die Fläche schaut vom Seil weg
          spitze.set(Math.cos(phi) * 0.75, -0.5 - rnd() * 0.7, Math.sin(phi) * 0.75).normalize();
          flaeche.set(Math.cos(phi) + (rnd() - 0.5) * 0.8, 0.55, Math.sin(phi) + (rnd() - 0.5) * 0.8);
          flaeche.addScaledVector(spitze, -flaeche.dot(spitze)).normalize();
          quer.crossVectors(spitze, flaeche);
          const lang = 0.07 + rnd() * 0.05;
          gr.set(lang * (0.85 + rnd() * 0.35), lang, lang);
          m4.makeBasis(quer, spitze, flaeche).scale(gr).setPosition(ort);
          blaetter.setMatrixAt(nr, m4);
          const jung = y > p.hoch * 0.82;
          blaetter.setColorAt(nr++, farbe.setHSL(0.24 + rnd() * 0.05, 0.36 + rnd() * 0.14, (jung ? 0.33 : 0.2) + rnd() * 0.12));
        }
      }
      gruppe.add(schatten(blaetter));
    }
    faerbe();
  }

  // Alles ausser dem gewählten Bauteil wird zum hellen Modell
  function faerbe() {
    gruppe.traverse((m) => {
      if (!m.isMesh || !m.userData.teil) return;
      if (!m.userData.echt) m.userData.echt = m.material;
      const an = !hervor || hervor.includes(m.userData.teil);
      m.material = an ? m.userData.echt : m.userData.echt === mGlas ? mGipsGlas : mGips;
    });
  }

  return {
    gruppe, baue, setzeHolz, led: mLed,
    get anker() { return anker; },
    hebeHervor(teile) { if (String(teile) === String(hervor)) return false; hervor = teile; faerbe(); return true; },
    zeit(n, led) { mLed.emissiveIntensity = led ? 0.08 + n * 5.5 : 0; mGlas.envMapIntensity = 3 - n * 2.6; mGlas.opacity = 0.2 - n * 0.06; }
  };
}
