// Pflanzen aus vielen kleinen Blattbüscheln (Karten mit Blattmaske). Alles, was zusammengehört, wird zu einer
// Geometrie verschmolzen: Hunderte Büschel, ein Zeichenaufruf. Die Lichtnormalen zeigen aus der Pflanze heraus,
// darum wirkt eine Krone rund und nicht wie ein Haufen Karten.

import * as THREE from 'three';
import { zufall, blattBogen, BOGEN } from './texturen.js';

export function erstellePflanzen(textur) {
  const { farbe, maske } = blattBogen();
  const bild = textur(farbe), umriss = textur(maske, [1, 1], false);
  for (const t of [bild, umriss]) t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  const stoff = new THREE.MeshStandardMaterial({
    map: bild, alphaMap: umriss, alphaTest: 0.4, alphaToCoverage: true, side: THREE.DoubleSide, vertexColors: true, roughness: 0.78, metalness: 0
  });
  // Rückseiten nicht umdrehen: Die Normale gehört zur Pflanze, nicht zur einzelnen Karte
  stoff.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>',
      THREE.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', ''));
  };

  function sammler() {
    const pos = [], nor = [], uv = [], col = [], idx = [];
    const n = new THREE.Vector3(), t = new THREE.Vector3(), b = new THREE.Vector3(), hilf = new THREE.Vector3(), c = new THREE.Color();
    // Karte an Ort (x, y, z). richtung: wohin sie schaut, licht: Normale für die Beleuchtung
    function karte(x, y, z, richtung, licht, breite, hoehe, feld, farbe3, dreh, vonUnten = false) {
      n.copy(richtung).normalize();
      hilf.set(0, 1, 0);
      if (Math.abs(n.y) > 0.94) hilf.set(1, 0, 0);
      t.crossVectors(hilf, n).normalize();
      b.crossVectors(n, t);
      const cs = Math.cos(dreh), sn = Math.sin(dreh);
      const start = pos.length / 3, u0 = (feld % BOGEN.spalten) / BOGEN.spalten, v0 = 1 - (Math.floor(feld / BOGEN.spalten) + 1) / BOGEN.zeilen;
      for (const [i, j] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
        const p = (i - 0.5) * breite, q = (vonUnten ? j : j - 0.5) * hoehe;
        const a = p * cs - q * sn, d = p * sn + q * cs;
        pos.push(x + t.x * a + b.x * d, y + t.y * a + b.y * d, z + t.z * a + b.z * d);
        nor.push(licht.x, licht.y, licht.z);
        uv.push(u0 + (0.01 + i * 0.98) / BOGEN.spalten, v0 + (0.01 + j * 0.98) / BOGEN.zeilen);
        col.push(farbe3.r, farbe3.g, farbe3.b);
      }
      idx.push(start, start + 1, start + 2, start, start + 2, start + 3);
    }

    // Körper aus Ellipsen [x, y, z, rx, ry, rz] mit Büscheln besetzen: aussen dicht, innen dunkler
    function koerper(teile, ort, { dichte = 1, groesse = 0.5, felder = BOGEN.laub, farben, seed = 1, masstab = 1, dreh = 0 }) {
      const rnd = zufall(seed), cs = Math.cos(dreh), sn = Math.sin(dreh);
      const unten = new THREE.Color(farben[0]), oben = new THREE.Color(farben[1]);
      let yMin = Infinity, yMax = -Infinity;
      for (const e of teile) { yMin = Math.min(yMin, e[1] - e[4]); yMax = Math.max(yMax, e[1] + e[4]); }
      const r = new THREE.Vector3(), licht = new THREE.Vector3(), weg = new THREE.Vector3();
      teile.forEach((e, nr) => {
        const flaeche = 12.6 * Math.pow((Math.pow(e[3] * e[4], 1.6) + Math.pow(e[3] * e[5], 1.6) + Math.pow(e[4] * e[5], 1.6)) / 3, 1 / 1.6);
        const anzahl = Math.max(8, Math.round((flaeche / (groesse * groesse)) * 1.15 * dichte));
        for (let i = 0; i < anzahl; i++) {
          // Punkte gleichmässig auf der Kugel (goldener Winkel), dann etwas verschoben
          const y = 1 - (2 * (i + 0.5)) / anzahl, s = Math.sqrt(1 - y * y), phi = i * 2.39996 + nr * 1.3;
          r.set(Math.cos(phi) * s, y, Math.sin(phi) * s);
          if (r.y < -0.75 && rnd() < 0.5) continue; // Unterseite lichter
          const tiefe = 0.72 + rnd() * 0.34;
          let x = e[0] + r.x * e[3] * tiefe, z = e[2] + r.z * e[5] * tiefe;
          const yy = e[1] + r.y * e[4] * tiefe;
          // steckt die Karte tief in einem Nachbarkörper, sieht man sie nicht
          let innen = false;
          for (let k = 0; k < teile.length && !innen; k++) {
            if (k === nr) continue;
            const o = teile[k];
            innen = Math.hypot((x - o[0]) / o[3], (yy - o[1]) / o[4], (z - o[2]) / o[5]) < 0.62;
          }
          if (innen) continue;
          licht.set(r.x / e[3], r.y / e[4], r.z / e[5]).normalize();
          licht.y += 0.25;
          licht.normalize();
          weg.set(licht.x + (rnd() - 0.5) * 1.3, licht.y + (rnd() - 0.5) * 1.3, licht.z + (rnd() - 0.5) * 1.3);
          const hoch = (yy - yMin) / (yMax - yMin), hell = Math.min(1, Math.max(0, hoch * 0.62 + (tiefe - 0.72) * 0.9 + licht.y * 0.2 + (rnd() - 0.5) * 0.3));
          c.lerpColors(unten, oben, hell);
          const g = groesse * (0.78 + rnd() * 0.5) * masstab;
          const lx = licht.x * cs + licht.z * sn, lz = -licht.x * sn + licht.z * cs;
          licht.x = lx; licht.z = lz;
          const wx = weg.x * cs + weg.z * sn, wz = -weg.x * sn + weg.z * cs;
          weg.x = wx; weg.z = wz;
          [x, z] = [x * cs + z * sn, -x * sn + z * cs];
          karte(ort[0] + x * masstab, ort[1] + yy * masstab, ort[2] + z * masstab, weg, licht, g, g, felder[Math.floor(rnd() * felder.length)], c, rnd() * Math.PI * 2);
        }
      });
    }

    // Hecke: Büschel auf Seiten und Oberkante eines Quaders
    function hecke(x0, x1, z0, z1, hoehe, { groesse = 0.34, dichte = 1, farben, seed = 1, seiten }) {
      const rnd = zufall(seed), unten = new THREE.Color(farben[0]), oben = new THREE.Color(farben[1]);
      const licht = new THREE.Vector3(), weg = new THREE.Vector3();
      const feld = (n, lage) => {
        const l = lage.laenge, anzahl = Math.round((l * lage.hoch) / (groesse * groesse) * 1.25 * dichte);
        for (let i = 0; i < anzahl; i++) {
          const a = rnd() * l, h = rnd() * lage.hoch;
          const p = lage.punkt(a, h);
          licht.set(n[0], n[1] + 0.3, n[2]).normalize();
          weg.set(n[0] + (rnd() - 0.5) * 1.1, n[1] + (rnd() - 0.5) * 1.1, n[2] + (rnd() - 0.5) * 1.1);
          const hell = Math.min(1, Math.max(0, (p[1] / hoehe) * 0.62 + 0.12 + n[1] * 0.2 + (rnd() - 0.5) * 0.45));
          c.lerpColors(unten, oben, hell);
          const g = groesse * (0.8 + rnd() * 0.5);
          karte(p[0] + (rnd() - 0.5) * 0.1, p[1] - 0.04, p[2] + (rnd() - 0.5) * 0.1, weg, licht, g, g, BOGEN.klein[Math.floor(rnd() * 2)], c, rnd() * 6.3);
        }
      };
      if (seiten.includes('+x')) feld([1, 0, 0], { laenge: z1 - z0, hoch: hoehe, punkt: (a, h) => [x1, h, z0 + a] });
      if (seiten.includes('-x')) feld([-1, 0, 0], { laenge: z1 - z0, hoch: hoehe, punkt: (a, h) => [x0, h, z0 + a] });
      if (seiten.includes('-z')) feld([0, 0, -1], { laenge: x1 - x0, hoch: hoehe, punkt: (a, h) => [x0 + a, h, z0] });
      if (seiten.includes('+z')) feld([0, 0, 1], { laenge: x1 - x0, hoch: hoehe, punkt: (a, h) => [x0 + a, h, z1] });
      if (x1 - x0 > z1 - z0) feld([0, 1, 0], { laenge: x1 - x0, hoch: z1 - z0, punkt: (a, h) => [x0 + a, hoehe, z0 + h] });
      else feld([0, 1, 0], { laenge: z1 - z0, hoch: x1 - x0, punkt: (a, h) => [x0 + h, hoehe, z0 + a] });
    }

    // Grasbüschel, senkrecht, mit der Normale des Rasens: Sie verschmelzen mit der Fläche
    function gras(x, y, z, breite, hoehe, rnd, farbe3) {
      const a = rnd() * Math.PI, licht = new THREE.Vector3(0, 1, 0);
      karte(x, y, z, hilf.set(Math.cos(a), 0, Math.sin(a)).clone(), licht, breite, hoehe, BOGEN.gras[Math.floor(rnd() * 2)], farbe3, 0, true);
    }

    function fertig(wirft = true) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      g.setIndex(idx);
      const m = new THREE.Mesh(g, stoff);
      m.castShadow = wirft;
      m.receiveShadow = true;
      return m;
    }
    return { karte, koerper, hecke, gras, fertig, get anzahl() { return pos.length / 12; } };
  }
  return { stoff, sammler };
}
