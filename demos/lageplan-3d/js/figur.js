// Baut die Besucherfigur aus wenigen Schnitten: Beine, Rumpf, Arme, Kopf, Haar, Tasche. Grösse 1.74 m, Blick nach +z.
// Zwei Fassungen: grob für die Übersicht (viele hundert auf einmal), fein für den Gang auf Augenhöhe.
// teil je Eckpunkt: [bewegte Gruppe, Farbe]. Gruppe: 0 fest, 1/2 Beine, 3/4 Arme, 5 Tasche. Farbe: 0 Oberteil, 1 Hose,
// 2 Haut, 3 Haar, 4 Schuhe und Tasche. Bewegt wird im Shader (scene.js).

export function menschGeometrie(fein) {
  const pos = [], nrm = [], teil = [];
  const ecke = (p, n, gr, f) => { pos.push(...p); const l = Math.hypot(...n) || 1; nrm.push(n[0] / l, n[1] / l, n[2] / l); teil.push(gr, f); };
  // Schnitte von unten nach oben: [y, Halbbreite x, Halbtiefe z, Versatz x, Versatz z]
  function rumpf(schnitte, seg, gr, farbe, deckel = true) {
    const punkt = (s, k) => { const a = k / seg * Math.PI * 2; return [s[3] + Math.sin(a) * s[1], s[0], (s[4] || 0) + Math.cos(a) * s[2]]; };
    const norm = (s, t, k) => { const a = k / seg * Math.PI * 2, neig = (s[1] - t[1]) / Math.max(0.01, t[0] - s[0]); return [Math.sin(a) / Math.max(s[1], 0.02) * 0.1, neig * 0.8, Math.cos(a) / Math.max(s[2], 0.02) * 0.1]; };
    for (let i = 0; i < schnitte.length - 1; i++) {
      const s = schnitte[i], t = schnitte[i + 1];
      for (let k = 0; k < seg; k++) {
        const a = punkt(s, k), b = punkt(s, k + 1), c = punkt(t, k + 1), d = punkt(t, k), na = norm(s, t, k), nb = norm(s, t, k + 1);
        ecke(a, na, gr, farbe); ecke(b, nb, gr, farbe); ecke(c, nb, gr, farbe); ecke(a, na, gr, farbe); ecke(c, nb, gr, farbe); ecke(d, na, gr, farbe);
      }
    }
    if (deckel) { const t = schnitte[schnitte.length - 1]; for (let k = 0; k < seg; k++) { ecke([t[3], t[0] + 0.005, t[4] || 0], [0, 1, 0], gr, farbe); ecke(punkt(t, k), [0, 1, 0], gr, farbe); ecke(punkt(t, k + 1), [0, 1, 0], gr, farbe); } }
  }
  function kugel(cx, cy, cz, rx, ry, rz, breit, hoch, gr, farbe, von = 0, bis = 1) {
    const P = (i, j) => { const th = Math.PI * (von + (bis - von) * j / hoch), ph = i / breit * Math.PI * 2, n = [Math.sin(th) * Math.sin(ph), Math.cos(th), Math.sin(th) * Math.cos(ph)]; return [[cx + n[0] * rx, cy + n[1] * ry, cz + n[2] * rz], n]; };
    for (let j = 0; j < hoch; j++) for (let i = 0; i < breit; i++) {
      const a = P(i, j), b = P(i, j + 1), c = P(i + 1, j + 1), d = P(i + 1, j);
      if (j > 0 || von > 0) { ecke(...a, gr, farbe); ecke(...b, gr, farbe); ecke(...d, gr, farbe); }
      if (j < hoch - 1 || bis < 1) { ecke(...b, gr, farbe); ecke(...c, gr, farbe); ecke(...d, gr, farbe); }
    }
  }
  if (fein) {
    for (const [s, gr] of [[-1, 1], [1, 2]]) {
      rumpf([[0.09, 0.052, 0.058, 0.095 * s], [0.46, 0.066, 0.072, 0.095 * s], [0.88, 0.092, 0.098, 0.085 * s]], 8, gr, 1, false);
      rumpf([[0.0, 0.052, 0.125, 0.098 * s, 0.045], [0.05, 0.054, 0.122, 0.098 * s, 0.042], [0.1, 0.05, 0.07, 0.096 * s, 0.0]], 8, gr, 4);
      rumpf([[0.82, 0.034, 0.036, 0.262 * s, 0.03], [1.1, 0.044, 0.046, 0.252 * s], [1.38, 0.056, 0.06, 0.216 * s], [1.43, 0.03, 0.036, 0.198 * s]], 7, gr + 2, 0);
      kugel(0.264 * s, 0.79, 0.035, 0.036, 0.055, 0.036, 6, 4, gr + 2, 2);
    }
    rumpf([[0.8, 0.168, 0.112, 0], [0.92, 0.178, 0.118, 0], [1.06, 0.158, 0.106, 0], [1.24, 0.186, 0.12, 0], [1.38, 0.196, 0.108, 0], [1.45, 0.13, 0.078, 0], [1.48, 0.062, 0.058, 0]], 12, 0, 0, false);
    rumpf([[1.45, 0.05, 0.052, 0], [1.53, 0.046, 0.05, 0, 0.006]], 8, 0, 2, false);
    kugel(0, 1.625, 0.012, 0.079, 0.112, 0.094, 12, 8, 0, 2); kugel(0, 1.645, -0.012, 0.089, 0.112, 0.103, 12, 5, 0, 3, 0, 0.56);
    rumpf([[0.72, 0.035, 0.13, 0.3, 0.02], [1.02, 0.04, 0.14, 0.292, 0.02]], 6, 5, 4);
  } else {
    for (const [s, gr] of [[-1, 1], [1, 2]]) rumpf([[0, 0.075, 0.1, 0.095 * s, 0.015], [0.86, 0.095, 0.1, 0.085 * s]], 5, gr, 1, false);
    rumpf([[0.8, 0.185, 0.125, 0], [1.1, 0.19, 0.125, 0], [1.36, 0.25, 0.125, 0], [1.47, 0.09, 0.08, 0]], 7, 0, 0);
    kugel(0, 1.625, 0.01, 0.088, 0.118, 0.1, 6, 4, 0, 2); kugel(0, 1.65, -0.014, 0.1, 0.115, 0.112, 6, 2, 0, 3, 0, 0.52);
    rumpf([[0.72, 0.045, 0.13, 0.29, 0.02], [1.02, 0.05, 0.14, 0.28, 0.02]], 4, 5, 4);
  }
  return { pos, nrm, teil };
}
