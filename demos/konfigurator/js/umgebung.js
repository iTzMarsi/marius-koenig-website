// Feste Umgebung der 3D-Ansicht: Terrasse, Haus mit Wohnraum, Garten, dazu Tisch, Stühle und eine Figur als Massstab.
// Alles aus einfachen Körpern und gerechneten Texturen, keine Modelle und keine Bilddateien.

import * as THREE from 'three';
import { zufall, plattenCanvas, rasenCanvas, kornCanvas, putzCanvas, vorhangCanvas, figurCanvas, holzCanvas, FIGUR, BOGEN } from './texturen.js';
import { erstellePflanzen } from './pflanzen.js';

const TERRASSE = { b: 9.6, t: 7.8 };
const GARTEN = { b: 25, von: -6, bis: 21 }; // Rasen innerhalb der Hecke
const HAUS = { b: 13, h: 6.3, t: 5.2, wand: 0.36 };
const RAUM = { b: 4.2, h: 2.5, t: 3.4 };    // Wohnraum hinter der Terrassentür

// Mehrere Körper zu einer Geometrie verschmelzen (ein Zeichenaufruf statt vieler)
function verschmolzen(liste) {
  const pos = [], nor = [], uv = [], idx = [];
  for (const [geo, m] of liste) {
    const g = geo.index ? geo : geo, start = pos.length / 3;
    if (m) g.applyMatrix4(m);
    const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      pos.push(p.getX(i), p.getY(i), p.getZ(i));
      nor.push(n.getX(i), n.getY(i), n.getZ(i));
      uv.push(u ? u.getX(i) : 0, u ? u.getY(i) : 0);
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) idx.push(g.index.getX(i) + start);
    else for (let i = 0; i < p.count; i++) idx.push(i + start);
    geo.dispose();
  }
  const aus = new THREE.BufferGeometry();
  aus.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  aus.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  aus.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  aus.setIndex(idx);
  return aus;
}
const lage = (x, y, z, rx = 0, ry = 0, rz = 0) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1));
const kasten = (b, h, t, x, y, z, rx, ry, rz) => [new THREE.BoxGeometry(b, h, t), lage(x, y, z, rx, ry, rz)];

export function baueUmgebung(scene, textur, mAlu) {
  const fest = new THREE.Group();
  scene.add(fest);
  const abends = []; // was mit der Tageszeit wechselt: Funktionen, die n (0 Tag, 1 Abend) bekommen
  const schatten = (m, wirft = true, empfaengt = true) => { m.castShadow = wirft; m.receiveShadow = empfaengt; return m; };
  const stoff = (farbe, mehr = {}) => new THREE.MeshStandardMaterial({ color: farbe, roughness: 0.9, ...mehr });
  const teil = (geoListe, mat, wirft = true, empfaengt = true) => { const m = schatten(new THREE.Mesh(verschmolzen(geoListe), mat), wirft, empfaengt); fest.add(m); return m; };
  const korn = textur(kornCanvas(), [1.4, 1.4], false);
  const pflanzen = erstellePflanzen(textur);

  // ---------- Boden ----------
  const wiese = new THREE.Mesh(new THREE.CircleGeometry(190, 48), stoff(0x718a4e, { roughness: 1 }));
  wiese.rotation.x = -Math.PI / 2;
  wiese.position.y = -0.09;
  fest.add(wiese);
  {
    const tief = GARTEN.bis - GARTEN.von, g = new THREE.PlaneGeometry(GARTEN.b, tief, 40, 44);
    const p = g.attributes.position, farbe = new Float32Array(p.count * 3), rnd = zufall(31);
    const w = Array.from({ length: 6 }, () => [rnd() * 0.9 + 0.2, rnd() * 0.9 + 0.2, rnd() * 6.3]);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i);
      let v = 0;
      for (const [a, b, c] of w) v += Math.sin(x * a + y * b * 0.7 + c) * 0.5;
      const hell = 0.92 + v * 0.035 + (Math.floor((x + 40) / 0.95) % 2 ? 0.028 : -0.028); // leise Mähstreifen
      farbe.set([hell * 1.02, hell, hell * 0.94], i * 3);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(farbe, 3));
    const rasen = new THREE.Mesh(g, stoff(0xffffff, { map: textur(rasenCanvas(), [GARTEN.b / 2.5, tief / 2.5]), roughness: 1, vertexColors: true }));
    rasen.rotation.x = -Math.PI / 2;
    rasen.position.set(0, -0.055, (GARTEN.von + GARTEN.bis) / 2);
    fest.add(schatten(rasen, false));
  }
  const plattenBild = textur(plattenCanvas(), [TERRASSE.b / 2.4, TERRASSE.t / 2.4]);
  const mPlatten = stoff(0xffffff, { map: plattenBild, bumpMap: plattenBild, bumpScale: 0.7, roughness: 0.8 });
  const mStein = stoff(0x8d887e);
  const terrasse = new THREE.Mesh(new THREE.BoxGeometry(TERRASSE.b, 0.12, TERRASSE.t), [mStein, mStein, mPlatten, mStein, mStein, mStein]);
  terrasse.position.set(0, -0.06, TERRASSE.t / 2);
  fest.add(schatten(terrasse, false));

  // ---------- Haus: Wand mit echten Öffnungen ----------
  const putz = textur(putzCanvas(), [1 / 6.5, 1 / 6.5]);
  const mPutz = stoff(0xffffff, { map: putz, bumpMap: korn, bumpScale: 0.35, roughness: 0.95 });
  const mPutzSeite = stoff(0xeee9de, { roughness: 0.95 });
  const mSockel = stoff(0xb9b3a7, { bumpMap: korn, bumpScale: 0.5 });
  const mRahmen = stoff(0x2b2e31, { roughness: 0.45, metalness: 0.4 });
  // Glas: Man sieht hindurch, darüber liegt nur die Spiegelung (Himmel, Hecke, Bäume)
  const mScheibe = new THREE.MeshStandardMaterial({
    color: 0x000000, roughness: 0.04, metalness: 0, transparent: true, blending: THREE.AdditiveBlending,
    envMap: scene.environment, envMapIntensity: 1.25, depthWrite: false
  });
  abends.push((n) => { mScheibe.envMapIntensity = 1.25 - n * 1.05; });
  const vorhang = textur(vorhangCanvas());
  const mVorhang = stoff(0xffffff, { map: vorhang, emissive: 0xffc27a, emissiveMap: vorhang, emissiveIntensity: 0 });
  const mDunkel = stoff(0x23282c);
  abends.push((n) => { mVorhang.emissiveIntensity = n * 0.85; });
  const oeffnungen = [
    { x: 0, y: 0.03, b: 3.2, h: 2.1, teile: 3, tuer: true },          // Terrassentür
    { x: 4.6, y: 0.95, b: 1.3, h: 1.15, teile: 1, licht: true },      // Fenster Erdgeschoss
    { x: -3.1, y: 4.05, b: 1.7, h: 1.3, teile: 2, licht: true },      // Obergeschoss
    { x: 3.1, y: 4.05, b: 1.7, h: 1.3, teile: 2, licht: false }
  ];
  {
    const form = new THREE.Shape();
    form.moveTo(-HAUS.b / 2, 0); form.lineTo(HAUS.b / 2, 0); form.lineTo(HAUS.b / 2, HAUS.h); form.lineTo(-HAUS.b / 2, HAUS.h); form.closePath();
    for (const o of oeffnungen) {
      const l = new THREE.Path();
      l.moveTo(o.x - o.b / 2, o.y); l.lineTo(o.x - o.b / 2, o.y + o.h); l.lineTo(o.x + o.b / 2, o.y + o.h); l.lineTo(o.x + o.b / 2, o.y); l.closePath();
      form.holes.push(l);
    }
    const wand = new THREE.Mesh(new THREE.ExtrudeGeometry(form, { depth: HAUS.wand, bevelEnabled: false }), mPutz);
    wand.position.z = -HAUS.wand;
    fest.add(schatten(wand));
    // Baukörper um den Wohnraum herum
    const zT = HAUS.t - HAUS.wand, zM = -HAUS.wand - zT / 2, sb = (HAUS.b - RAUM.b) / 2;
    teil([
      kasten(sb, HAUS.h, zT, -(RAUM.b + sb) / 2, HAUS.h / 2, zM), kasten(sb, HAUS.h, zT, (RAUM.b + sb) / 2, HAUS.h / 2, zM),
      kasten(RAUM.b, HAUS.h - RAUM.h, zT, 0, (HAUS.h + RAUM.h) / 2, zM), kasten(RAUM.b, RAUM.h, zT - RAUM.t, 0, RAUM.h / 2, -HAUS.t + (zT - RAUM.t) / 2)
    ], mPutzSeite);
    teil([kasten(HAUS.b + 0.9, 0.26, HAUS.t + 1.2, 0, HAUS.h + 0.13, -HAUS.t / 2 + 0.1)], mAlu);
    const rahmen = [], glas = [], bank = [];
    for (const o of oeffnungen) {
      const zR = -0.2, rb = 0.07;
      glas.push(kasten(o.b, o.h, 0.012, o.x, o.y + o.h / 2, zR));
      rahmen.push(kasten(o.b, rb, 0.09, o.x, o.y + o.h - rb / 2, zR), kasten(o.b, rb, 0.09, o.x, o.y + rb / 2, zR));
      for (let i = 0; i <= o.teile; i++) rahmen.push(kasten(rb, o.h, 0.09, o.x - o.b / 2 + rb / 2 + ((o.b - rb) * i) / o.teile, o.y + o.h / 2, zR));
      if (!o.tuer) {
        const v = new THREE.Mesh(new THREE.PlaneGeometry(o.b, o.h), o.licht ? mVorhang : mDunkel);
        v.position.set(o.x, o.y + o.h / 2, -0.335);
        fest.add(v);
        bank.push(kasten(o.b + 0.12, 0.035, 0.2, o.x, o.y - 0.02, -0.05));
      }
    }
    rahmen.push(kasten(0.02, 0.3, 0.05, -0.62, 1.05, -0.13)); // Türgriff
    teil(rahmen, mRahmen);
    teil(glas, mScheibe, false, false).renderOrder = 2;
    teil(bank, stoff(0x9ea2a3, { roughness: 0.6, metalness: 0.3 }));
    // Sockel links und rechts der Terrassentür, Schwelle davor
    const tuer = oeffnungen[0], sl = (HAUS.b - tuer.b) / 2 - 0.02;
    teil([-1, 1].map((s) => kasten(sl, 0.26, 0.02, s * (tuer.b / 2 + 0.02 + sl / 2), 0.13, 0.01)), mSockel);
    teil([kasten(tuer.b + 0.1, 0.03, 0.34, 0, 0.015, -0.16)], mStein);
    // Kiesstreifen an der Fassade neben der Terrasse, Fallrohr an der Hausecke
    const kb = (HAUS.b - TERRASSE.b) / 2;
    teil([-1, 1].map((s) => kasten(kb, 0.06, 0.6, s * (TERRASSE.b / 2 + kb / 2), -0.045, 0.3)), stoff(0xa9a294, { roughness: 1, bumpMap: korn, bumpScale: 1.6 }), false);
    teil([[new THREE.CylinderGeometry(0.045, 0.045, HAUS.h, 12), lage(6.22, HAUS.h / 2, 0.08)], kasten(0.13, 0.03, 0.12, 6.22, 1.9, 0.05), kasten(0.13, 0.03, 0.12, 6.22, 4.6, 0.05)], stoff(0x8f9596, { roughness: 0.45, metalness: 0.6 }));
    // Wandleuchten neben der Tür
    const mLeuchte = new THREE.MeshStandardMaterial({ color: 0xf6efe2, emissive: 0xffd6a0, emissiveIntensity: 0, roughness: 0.6 });
    abends.push((n) => { mLeuchte.emissiveIntensity = n * 3.2; });
    teil([-2.1, 2.1].map((x) => [new THREE.CylinderGeometry(0.045, 0.045, 0.2, 14), lage(x, 1.86, 0.075)]), mAlu);
    teil([-2.1, 2.1].map((x) => [new THREE.CylinderGeometry(0.04, 0.04, 0.012, 14), lage(x, 1.756, 0.075)]), mLeuchte, false, false);
  }

  // ---------- Wohnraum hinter der Terrassentür: gibt der Scheibe Tiefe, am Abend brennt Licht ----------
  {
    const z0 = -HAUS.wand, zE = z0 - RAUM.t, x = RAUM.b / 2;
    const flaeche = (b, h, mat, px, py, pz, rx, ry) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(b, h), mat); m.position.set(px, py, pz); m.rotation.set(rx, ry, 0); m.receiveShadow = true; fest.add(m); };
    const mWand = stoff(0xe6dfd2, { roughness: 1 });
    const parkett = textur(holzCanvas('eiche', 'farblos', 512, 512, 1.6), [1.6, 1.6]);
    flaeche(RAUM.b, RAUM.t, stoff(0xe9dcc6, { map: parkett, roughness: 0.6 }), 0, 0.035, (z0 + zE) / 2, -Math.PI / 2, 0);
    flaeche(RAUM.b, RAUM.t, mWand, 0, RAUM.h, (z0 + zE) / 2, Math.PI / 2, 0);
    flaeche(RAUM.b, RAUM.h, mWand, 0, RAUM.h / 2, zE + 0.01, 0, 0);
    flaeche(RAUM.t, RAUM.h, mWand, -x + 0.01, RAUM.h / 2, (z0 + zE) / 2, 0, Math.PI / 2);
    flaeche(RAUM.t, RAUM.h, mWand, x - 0.01, RAUM.h / 2, (z0 + zE) / 2, 0, -Math.PI / 2);
    // Sofa, Teppich, Bild
    teil([kasten(2.1, 0.24, 0.9, -0.55, 0.28, zE + 0.62), kasten(2.1, 0.46, 0.2, -0.55, 0.6, zE + 0.24), kasten(0.18, 0.36, 0.9, -1.69, 0.48, zE + 0.62), kasten(0.18, 0.36, 0.9, 0.59, 0.48, zE + 0.62)], stoff(0x7d877c, { roughness: 1 }), false);
    teil([kasten(2.4, 0.012, 1.5, -0.5, 0.045, zE + 1.55)], stoff(0xcfc4b0, { roughness: 1 }), false);
    teil([kasten(1.1, 0.74, 0.03, -0.55, 1.58, zE + 0.03)], stoff(0x2c2e2f), false);
    teil([kasten(1.0, 0.64, 0.01, -0.55, 1.58, zE + 0.052)], stoff(0xc78e5a), false);
    // Vorhänge an beiden Seiten der Tür
    const falten = [];
    for (const s of [-1, 1]) for (let i = 0; i < 5; i++) falten.push([new THREE.CylinderGeometry(0.05, 0.055, 2.3, 8), lage(s * (1.5 - i * 0.075), 1.17, z0 - 0.12 - (i % 2) * 0.05)]);
    teil(falten, stoff(0xe2dbcd, { roughness: 1 }), false);
    // Pendelleuchte
    const mSchirm = new THREE.MeshStandardMaterial({ color: 0xf3e6cf, emissive: 0xffc98a, emissiveIntensity: 0, roughness: 0.8, side: THREE.DoubleSide });
    abends.push((n) => { mSchirm.emissiveIntensity = n * 2.4; });
    teil([[new THREE.CylinderGeometry(0.1, 0.27, 0.2, 24, 1, true), lage(1.05, 1.62, z0 - 1.5)], [new THREE.SphereGeometry(0.07, 14, 10), lage(1.05, 1.6, z0 - 1.5)]], mSchirm, false, false);
    teil([[new THREE.CylinderGeometry(0.004, 0.004, 0.8, 5), lage(1.05, 2.1, z0 - 1.5)]], mRahmen, false, false);
    teil([[new THREE.CylinderGeometry(0.5, 0.5, 0.03, 28), lage(1.05, 0.74, z0 - 1.5)], [new THREE.CylinderGeometry(0.035, 0.035, 0.72, 10), lage(1.05, 0.37, z0 - 1.5)], [new THREE.CylinderGeometry(0.24, 0.26, 0.02, 20), lage(1.05, 0.045, z0 - 1.5)]], stoff(0x6f5136, { roughness: 0.6 }), false);
  }
  const raumLicht = new THREE.PointLight(0xffb873, 0, 9, 1.7);
  raumLicht.position.set(0.6, 1.75, -1.7);
  raumLicht.visible = false;
  scene.add(raumLicht);
  abends.push((n) => { raumLicht.visible = n > 0.02; raumLicht.intensity = n * 7; });

  // ---------- Garten ----------
  const GRUEN = {
    baum: ['#47602F', '#B2C672'], strauch: ['#456036', '#A6BE76'], hell: ['#557040', '#C0CE84'], buchs: ['#37542F', '#8DAE62'],
    hecke: ['#456339', '#96B36B'], fern: ['#6B8266', '#B1C292']
  };
  // Hecke: dunkler Kern, darauf Laub
  const mKern = stoff(0x35492b, { roughness: 1 });
  const hx = GARTEN.b / 2, hd = 0.42, hh = 1.85;
  teil([
    kasten(hd * 2, hh, GARTEN.bis - GARTEN.von + 1, -hx, hh / 2 - 0.08, (GARTEN.von + GARTEN.bis) / 2), kasten(hd * 2, hh, GARTEN.bis - GARTEN.von + 1, hx, hh / 2 - 0.08, (GARTEN.von + GARTEN.bis) / 2),
    kasten(GARTEN.b + 1, hh, hd * 2, 0, hh / 2 - 0.08, GARTEN.bis)
  ], mKern);
  const laub = pflanzen.sammler();
  laub.hecke(-hx - hd, -hx + hd, GARTEN.von, GARTEN.bis, hh, { farben: GRUEN.hecke, seed: 3, seiten: '+x', groesse: 0.4 });
  laub.hecke(hx - hd, hx + hd, GARTEN.von, GARTEN.bis, hh, { farben: GRUEN.hecke, seed: 4, seiten: '-x', groesse: 0.4 });
  laub.hecke(-hx, hx, GARTEN.bis - hd, GARTEN.bis + hd, hh, { farben: GRUEN.hecke, seed: 5, seiten: '-z', groesse: 0.42 });

  // Zwei Bäume neben dem Haus. Sie stehen hinter der Fassadenlinie:
  // Vor dem Haus würden sie beim Drehen die Sicht auf die Pergola verdecken.
  const KRONE = [
    [0, 3.75, 0, 1.55, 1.3, 1.5], [1.0, 3.3, 0.3, 1.0, 0.9, 1.0], [-0.9, 3.35, -0.35, 1.05, 0.95, 1.0],
    [0.15, 4.55, -0.2, 0.95, 0.8, 0.95], [-0.3, 3.2, 0.95, 0.9, 0.8, 0.85], [0.5, 3.1, -0.95, 0.85, 0.75, 0.85]
  ];
  const staemme = [];
  for (const [x, z, gr, dreh, seed] of [[-9.3, -1.1, 1.15, 0, 11], [9.9, -1.6, 1.25, 2, 12]]) {
    laub.koerper(KRONE, [x, 0, z], { farben: GRUEN.baum, groesse: 0.44, felder: [0, 1, 4, 5], masstab: gr, dreh, seed });
    staemme.push([new THREE.CylinderGeometry(0.09 * gr, 0.17 * gr, 3.1 * gr, 12), lage(x, 1.5 * gr, z)]);
    for (const [ax, az, l] of [[0.5, 0.2, 1.5], [-0.55, -0.2, 1.4], [0.1, -0.5, 1.3]]) {
      staemme.push([new THREE.CylinderGeometry(0.03 * gr, 0.07 * gr, l * gr, 7), lage(x + ax * gr * 0.55, 2.9 * gr, z + az * gr * 0.55, az * 0.9, 0, -ax * 0.9)]);
    }
  }
  teil(staemme, stoff(0x6d5c4d, { roughness: 1, bumpMap: korn, bumpScale: 1.4 }));

  // Sträucher an der Hauswand und am Terrassenrand
  const STRAUCH = [[0, 0.42, 0, 0.72, 0.48, 0.6], [0.5, 0.34, 0.2, 0.46, 0.36, 0.42], [-0.46, 0.3, -0.14, 0.44, 0.33, 0.42]];
  const KLEIN = [[0, 0.3, 0, 0.46, 0.33, 0.42], [0.3, 0.24, 0.16, 0.3, 0.25, 0.28]];
  const kerne = [];
  [
    [STRAUCH, GRUEN.strauch, -5.75, 1.05, 0.4, 1.1], [KLEIN, GRUEN.hell, -6.5, 2.3, 2, 1.1], [KLEIN, GRUEN.strauch, -5.4, 2.0, 1, 0.8],
    [STRAUCH, GRUEN.hell, 5.85, 1.1, 3.4, 0.85], [KLEIN, GRUEN.strauch, 6.5, 2.25, 5, 0.95],
    [STRAUCH, GRUEN.strauch, -6.4, 8.0, 1.3, 0.95], [KLEIN, GRUEN.hell, -5.5, 8.7, 2.3, 0.9], [STRAUCH, GRUEN.strauch, 6.9, 8.6, 4.2, 1]
  ].forEach(([teile, farben, x, z, dreh, gr], i) => {
    laub.koerper(teile, [x, -0.06, z], { farben, groesse: i % 3 === 1 ? 0.24 : 0.2, felder: i % 3 === 1 ? BOGEN.laub : BOGEN.klein, masstab: gr, dreh, seed: 40 + i });
    for (const e of teile) { const g = new THREE.SphereGeometry(1, 12, 8); g.scale(e[3] * 0.72 * gr, e[4] * 0.74 * gr, e[5] * 0.72 * gr); kerne.push([g, new THREE.Matrix4().makeRotationY(dreh).multiply(lage(e[0] * gr, e[1] * gr, e[2] * gr)).premultiply(lage(x, -0.06, z))]); }
  });
  // Pflanzkübel mit Buchskugel, leicht konisch
  const kuebel = [], erde = [];
  for (const [x, i] of [[-4.3, 0], [4.3, 1]]) {
    const g = new THREE.CylinderGeometry(0.37, 0.31, 0.52, 4, 1).toNonIndexed();
    g.rotateY(Math.PI / 4);
    g.computeVertexNormals();
    kuebel.push([g, lage(x, 0.26, 0.6)]);
    erde.push(kasten(0.44, 0.02, 0.44, x, 0.51, 0.6));
    laub.koerper([[0, 0, 0, 0.34, 0.33, 0.34]], [x, 0.83, 0.6], { farben: GRUEN.buchs, groesse: 0.115, felder: BOGEN.klein, dichte: 1.4, seed: 60 + i });
    const k = new THREE.SphereGeometry(0.29, 14, 10);
    kerne.push([k, lage(x, 0.83, 0.6)]);
  }
  teil(kuebel, stoff(0x46494b, { roughness: 0.75 }));
  teil(erde, stoff(0x33291f, { roughness: 1 }));
  teil(kerne, mKern);

  // Gras am Rand der Terrasse und locker auf dem Rasen davor
  {
    const rnd = zufall(8), c = new THREE.Color(), xT = TERRASSE.b / 2, zT = TERRASSE.t;
    const halm = (x, z, hoch) => {
      c.setHSL(0.215 + rnd() * 0.055, 0.34 + rnd() * 0.12, 0.27 + rnd() * 0.13);
      laub.gras(x, -0.062, z, 0.13 + rnd() * 0.12, hoch, rnd, c);
    };
    for (let z = 0.65; z < zT + 0.05; z += 0.07) for (const s of [-1, 1]) halm(s * (xT + 0.02 + rnd() * 0.06), z + rnd() * 0.05, 0.075 + rnd() * 0.075);
    for (let x = -xT; x < xT; x += 0.07) halm(x + rnd() * 0.05, zT + 0.02 + rnd() * 0.06, 0.075 + rnd() * 0.075);
    for (let i = 0; i < 1500; i++) {
      const a = rnd() * (zT * 2 + xT * 2), weg = 0.08 + rnd() * rnd() * 3.4, hoch = 0.045 + rnd() * 0.05;
      if (a < zT) halm(-xT - weg, Math.max(0.7, a), hoch);
      else if (a < zT * 2) halm(xT + weg, Math.max(0.7, a - zT), hoch);
      else halm(a - zT * 2 - xT, zT + weg, hoch);
    }
  }
  fest.add(laub.fertig(true));

  // Hinter der Hecke: lockere Baumreihe, sie verblasst im Dunst. Ohne Schatten, gröber.
  const weit = pflanzen.sammler();
  [
    [-15, 25.5, 1.5, 1], [-10.5, 28, 1.9, 4], [-5.5, 25, 1.25, 2.2], [-0.5, 30, 2.2, 5.2], [4.6, 25.5, 1.4, 0.7],
    [9.5, 29, 2.0, 3.3], [14.5, 25.5, 1.55, 2.4], [19.5, 28, 1.8, 1.4], [-17.5, 16, 1.7, 3], [-18.5, 8.5, 1.4, 0.4], [-17, 1, 1.8, 5], [17.5, 14, 1.6, 2], [19, 6, 1.9, 4.4]
  ].forEach(([x, z, gr, dreh], i) => weit.koerper(KRONE, [x, -1.6 * gr, z], { farben: GRUEN.fern, groesse: 0.8, dichte: 0.8, felder: BOGEN.klein, masstab: gr, dreh, seed: 80 + i }));
  const fernMesh = weit.fertig(false);
  fernMesh.receiveShadow = false;
  fest.add(fernMesh);

  // Hügelzüge am Horizont
  const huegel = (radius, hoch, seed, tag, abend) => {
    const n = 90, rnd = zufall(seed), w = Array.from({ length: 5 }, (_, i) => [1.3 + i * 1.7 + rnd(), rnd() * 6.3, 1 / (1 + i * 0.8)]);
    const pos = [], idx = [];
    for (let i = 0; i <= n; i++) {
      const a = -2.4 + (4.8 * i) / n;
      let h = 0;
      for (const [f, p, s] of w) h += Math.sin(a * f + p) * s;
      const y = hoch * (0.62 + 0.17 * h);
      pos.push(Math.sin(a) * radius, -1, Math.cos(a) * radius, Math.sin(a) * radius, Math.max(1, y), Math.cos(a) * radius);
      if (i < n) idx.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    const m = new THREE.MeshBasicMaterial({ color: tag, fog: false, side: THREE.DoubleSide }), t = new THREE.Color(tag), ab = new THREE.Color(abend);
    abends.push((z) => m.color.lerpColors(t, ab, z));
    fest.add(new THREE.Mesh(g, m));
  };
  huegel(185, 24, 6, '#B4C6D2', '#5D4E77');
  huegel(150, 13, 2, '#9DB3B4', '#443B63');

  // ---------- Möbel: Tisch und Stühle, wachsen mit der Pergola mit ----------
  const moebel = new THREE.Group();
  scene.add(moebel);
  const mPlatte = stoff(0xe9e5dc, { roughness: 0.55 }), mGestell = stoff(0x2f3234, { roughness: 0.5, metalness: 0.5 });
  const platte = (() => {
    const r = 0.05, b = 0.5, t = 0.45, s = new THREE.Shape();
    s.moveTo(-b + r, -t); s.lineTo(b - r, -t); s.quadraticCurveTo(b, -t, b, -t + r); s.lineTo(b, t - r); s.quadraticCurveTo(b, t, b - r, t);
    s.lineTo(-b + r, t); s.quadraticCurveTo(-b, t, -b, t - r); s.lineTo(-b, -t + r); s.quadraticCurveTo(-b, -t, -b + r, -t);
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.024, bevelEnabled: true, bevelSize: 0.005, bevelThickness: 0.005, bevelSegments: 2, curveSegments: 5 });
    g.rotateX(-Math.PI / 2);
    return schatten(new THREE.Mesh(g, mPlatte));
  })();
  platte.position.y = 0.715;
  const beine = [0, 1, 2, 3].map(() => schatten(new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.715, 0.045), mGestell)));
  // Stuhl: Sitzschale aus einer gebogenen Fläche, vier schlanke Beine
  const schale = (() => {
    const profil = [[0.235, 0.435], [0.21, 0.452], [0.12, 0.447], [0, 0.437], [-0.12, 0.437], [-0.19, 0.458], [-0.232, 0.52], [-0.252, 0.61], [-0.27, 0.71], [-0.285, 0.8], [-0.292, 0.832]];
    const quer = 8, pos = [], uv = [], idx = [];
    profil.forEach(([z, y], i) => {
      const t = i / (profil.length - 1), halb = 0.232 * Math.pow(1 - Math.pow(Math.abs(t * 2 - 1), 7), 0.4) * (i > 5 ? 0.98 : 1);
      for (let j = 0; j <= quer; j++) {
        const q = (j / quer) * 2 - 1, wolb = q * q;
        pos.push(q * Math.max(0.12, halb), y + (i < 5 ? wolb * 0.028 : 0), z + (i >= 5 ? wolb * 0.05 : 0));
        uv.push(j / quer, t);
        if (i && j) { const a = (i - 1) * (quer + 1) + j - 1, b = a + quer + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  })();
  const stuhlBeine = verschmolzen([[-0.19, 0.19, 0.09, -0.09], [0.19, 0.19, 0.09, 0.09], [-0.18, -0.19, -0.12, -0.09], [0.18, -0.19, -0.12, 0.09]].map(([x, z, nz, nx]) =>
    [new THREE.CylinderGeometry(0.011, 0.009, 0.45, 8), lage(x * 1.06, 0.222, z * 1.08, -nz, 0, nx)]));
  const mSchale = stoff(0xb9b7ac, { roughness: 0.75, side: THREE.DoubleSide });
  const stuehle = [0, 1, 2, 3, 4, 5].map((i) => {
    const s = new THREE.Group();
    s.add(schatten(new THREE.Mesh(schale, mSchale)), schatten(new THREE.Mesh(stuhlBeine, mGestell)));
    s.userData.dreh = [0.05, -0.12, 0.09, -0.04, 0.14, -0.07][i]; // nie ganz gerade hingestellt
    return s;
  });
  // Auf dem Tisch: Vase mit Zweigen, Schale
  const deko = new THREE.Group();
  {
    const dreh = (p, mat) => schatten(new THREE.Mesh(new THREE.LatheGeometry(p.map(([r, y]) => new THREE.Vector2(r, y)), 24), mat));
    const vase = dreh([[0, 0], [0.045, 0], [0.062, 0.05], [0.055, 0.12], [0.028, 0.17], [0.032, 0.2], [0.026, 0.2], [0.02, 0.17]], stoff(0x5d6f66, { roughness: 0.35 }));
    const schuessel = dreh([[0, 0], [0.05, 0], [0.12, 0.05], [0.15, 0.085], [0.142, 0.085], [0.11, 0.055], [0.04, 0.012], [0, 0.012]], stoff(0xf1ede4, { roughness: 0.4 }));
    schuessel.position.x = 0.42;
    const z = pflanzen.sammler();
    z.koerper([[0, 0.34, 0, 0.13, 0.12, 0.13], [0.05, 0.42, 0.03, 0.08, 0.08, 0.08]], [0, 0, 0], { farben: GRUEN.hell, groesse: 0.12, seed: 91, dichte: 0.8 });
    deko.add(vase, schuessel, z.fertig(true));
    deko.position.y = 0.744;
  }
  moebel.add(platte, ...beine, ...stuehle, deko);

  // ---------- Figur als Massstab, 1.75 m: flache Silhouette wie im Architekturplan, dreht sich zur Kamera ----------
  const mensch = new THREE.Group();
  const umriss = textur(figurCanvas());
  const figurForm = new THREE.PlaneGeometry(FIGUR.breite, FIGUR.hoehe);
  figurForm.translate(0, FIGUR.hoehe / 2, 0);
  const mFigur = new THREE.MeshBasicMaterial({ color: 0x6b7a78, alphaMap: umriss, alphaTest: 0.5, alphaToCoverage: true, side: THREE.DoubleSide });
  const figur = new THREE.Mesh(figurForm, mFigur);
  const mWurf = new THREE.MeshBasicMaterial({ map: umriss, alphaMap: umriss, alphaTest: 0.5, colorWrite: false, depthWrite: false, side: THREE.DoubleSide });
  const wurf = new THREE.Mesh(figurForm, mWurf); // unsichtbar, steht quer zur Sonne und wirft den Schatten
  wurf.castShadow = true;
  wurf.rotation.y = Math.atan2(6.4, 6.6);
  mensch.add(figur, wurf);
  scene.add(mensch);
  const figurTag = new THREE.Color('#8C9896'), figurAbend = new THREE.Color('#3B3A3C');
  abends.push((n) => mFigur.color.lerpColors(figurTag, figurAbend, n));

  // Möbel und Figur in die Pergola stellen. k: Konstruktion, z0: Abstand zur Hauswand
  function einrichten(k, z0) {
    const L = Math.min(2.3, Math.max(1.15, k.W * 0.43)), mx = k.W * 0.09, mz = z0 + k.D * 0.5;
    platte.scale.x = L;
    platte.position.set(mx, 0.715, mz);
    beine.forEach((b, i) => b.position.set(mx + (i % 2 ? 1 : -1) * (L / 2 - 0.07), 0.3575, mz + (i < 2 ? 1 : -1) * 0.37));
    const proSeite = L > 1.95 ? 3 : L > 1.4 ? 2 : 1, beide = k.D > 2.55;
    stuehle.forEach((s, i) => {
      const hinten = i >= proSeite, j = i % proSeite;
      s.visible = i < proSeite * (beide ? 2 : 1);
      const x = mx + (j - (proSeite - 1) / 2) * (L / proSeite) * 0.94;
      s.position.set(x + s.userData.dreh * 0.25, 0, mz + (hinten ? -1 : 1) * 0.68);
      s.rotation.y = (hinten ? 0 : Math.PI) + s.userData.dreh;
    });
    deko.position.set(mx - L * 0.13, 0.744, mz - 0.04);
    mensch.position.set(-k.W * 0.31, 0, z0 + k.D * 0.74); // im linken Feld, frei von einem Mittelpfosten
  }

  return {
    mensch, moebel, korn, pflanzen, einrichten, bueschel: [laub.anzahl, weit.anzahl],
    zeit(n) { for (const f of abends) f(n); },
    // Figur zur Kamera drehen, vor jedem Bild
    schaue(kamera) { figur.rotation.y = Math.atan2(kamera.position.x - mensch.position.x, kamera.position.z - mensch.position.z); }
  };
}
