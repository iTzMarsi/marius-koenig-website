// Konstruktionsregeln der Pergola.
// Aus den Angaben des Kunden (Masse, Dach, Montage, Extras) entstehen hier alle Bauteile.
// Die 3D-Ansicht, die Stückliste und der Richtpreis lesen dieselben Werte.
// Alle Längen in Metern.

export const GRENZEN = {
  breite: { min: 2.5, max: 6.0 },
  tiefe: { min: 2.0, max: 4.5 },
  hoehe: { min: 2.2, max: 3.0 },
  schritt: 0.1
};

export const REGELN = {
  mittelpfostenAbBreite: 4.0,   // breiter als 4.0 m: ein Mittelpfosten pro Reihe
  pfostenStarkAbHoehe: 2.6,     // höher als 2.6 m: Pfosten 14/14 statt 12/12 cm
  pfetteHochAbSpannweite: 3.0,  // Spannweite über 3.0 m: Pfette 24 cm hoch statt 20 cm
  // grösster Abstand der Sparren, je nach Dach
  sparrenAbstandMax: { offen: 0.6, lamellen: 0.8, glas: 0.75, stoff: 0.9 },
  // Querschnitt der Sparren, je nach Tiefe
  sparrenQuerschnitt: [
    { bisTiefe: 3.0, b: 0.06, h: 0.14 },
    { bisTiefe: 4.0, b: 0.06, h: 0.16 },
    { bisTiefe: 99, b: 0.08, h: 0.18 }
  ],
  dachneigungGrad: { offen: 0, lamellen: 0, glas: 5, stoff: 0 }, // Glas braucht Gefälle
  ueberstandSeite: 0.2,     // Pfetten stehen seitlich über die Pfosten vor
  ueberstandSparren: 0.3,   // Sparren stehen vorne (und freistehend auch hinten) vor
  pfostenfuss: 0.1,         // Holz steht 10 cm über dem Boden auf einem Stahlfuss
  einkerbung: 0.03,         // Sparren sind 3 cm in die Pfette eingelassen
  kopfband: { schenkel: 0.55, querschnitt: 0.08 },
  wandpfetteBreite: 0.08,
  abstandFreistehend: 1.8,  // Abstand zur Hauswand in der 3D-Ansicht
  dachlamelle: { b: 0.09, h: 0.025, abstand: 0.11 },
  wandlamelle: { b: 0.07, h: 0.02, abstand: 0.09, ab: 0.25 },
  wandstaender: 0.05,       // Ständer 5/5 cm hinter den Wandlamellen, höchstens 1.6 m auseinander
  drahtAbstand: 0.5
};

const reihe = (von, bis, n) =>
  Array.from({ length: n }, (_, i) => (n === 1 ? (von + bis) / 2 : von + ((bis - von) * i) / (n - 1)));

export function konstruktion(c) {
  const R = REGELN;
  const W = c.breite, D = c.tiefe, H = c.hoehe;
  const frei = c.montage === 'frei';

  // Pfosten
  const p = H > R.pfostenStarkAbHoehe + 1e-6 ? 0.14 : 0.12;
  const nReihe = W > R.mittelpfostenAbBreite + 1e-6 ? 3 : 2;
  const pfostenX = reihe(-W / 2 + p / 2, W / 2 - p / 2, nReihe);
  const spannweite = (W - p) / (nReihe - 1); // lichte Weite, die eine Pfette überbrückt

  // Pfetten (liegen auf den Pfosten, tragen die Sparren)
  const bh = spannweite > R.pfetteHochAbSpannweite + 1e-6 ? 0.24 : 0.2;
  const bw = p;
  const pfetteLaenge = W + 2 * R.ueberstandSeite;

  // Achsen der beiden Auflager
  const zVorne = D - p / 2;
  const zHinten = frei ? p / 2 : R.wandpfetteBreite / 2;
  const lauf = zVorne - zHinten;

  // Dachneigung
  const neigung = (R.dachneigungGrad[c.dach] * Math.PI) / 180;
  const steigung = Math.tan(neigung) * lauf;

  // Sparren
  const sq = R.sparrenQuerschnitt.find((r) => D <= r.bisTiefe + 1e-6);
  const nSparren = Math.ceil((W - p) / R.sparrenAbstandMax[c.dach] - 1e-6) + 1;
  const sparrenX = reihe(-W / 2 + p / 2, W / 2 - p / 2, nSparren);
  const hintenExtra = frei ? p / 2 + R.ueberstandSparren : R.wandpfetteBreite / 2 - 0.005;
  const vorneExtra = p / 2 + R.ueberstandSparren;
  const sparrenLaenge = (lauf + hintenExtra + vorneExtra) / Math.cos(neigung);

  const reihen = [{ name: 'vorne', z: zVorne, yUnten: H, laenge: H - R.pfostenfuss }];
  if (frei) reihen.push({ name: 'hinten', z: zHinten, yUnten: H + steigung, laenge: H + steigung - R.pfostenfuss });

  // Kopfbänder (schräge Streben, steifen das Gestell aus)
  const kb = R.kopfband;
  const kopfbaender = [];
  for (const r of reihen) {
    pfostenX.forEach((x, i) => {
      if (i < nReihe - 1) kopfbaender.push({ ebene: 'x', x, z: r.z, richtung: 1, yOben: r.yUnten, schenkel: kb.schenkel });
      if (i > 0) kopfbaender.push({ ebene: 'x', x, z: r.z, richtung: -1, yOben: r.yUnten, schenkel: kb.schenkel });
    });
  }
  if (frei) {
    const t = Math.tan(neigung);
    for (const r of reihen) {
      const richtung = r.name === 'vorne' ? -1 : 1;
      const grund = kb.schenkel + bh - R.einkerbung;
      const schenkel = r.name === 'vorne' ? grund / (1 - t) : grund / (1 + t);
      for (const x of [pfostenX[0], pfostenX[nReihe - 1]]) {
        kopfbaender.push({ ebene: 'z', x, z: r.z, richtung, yOben: r.yUnten - kb.schenkel + schenkel, schenkel });
      }
    }
  }

  // Gleich lange Kopfbänder sind dasselbe Bauteil. Längs: unter der Pfette. Quer: vom Pfosten zum äussersten
  // Sparren (nur freistehend, unter dem geneigten Glasdach in zwei Längen).
  const kopfbandSorten = [];
  for (const b of kopfbaender) {
    const laenge = Math.round(b.schenkel * Math.SQRT2 * 100) / 100;
    let sorte = kopfbandSorten.find((s) => s.ebene === b.ebene && s.laenge === laenge);
    if (!sorte) {
      sorte = { ebene: b.ebene, laenge, anzahl: 0, teil: b.ebene === 'x' ? 'kopfband' : `kopfband-quer-${kopfbandSorten.length}` };
      kopfbandSorten.push(sorte);
    }
    sorte.anzahl += 1;
    b.teil = sorte.teil;
  }

  // Dachfläche (für Lamellen, Glas, Stoff)
  const dachBreite = W - p + sq.b + 0.1;
  const dachFlaeche = dachBreite * sparrenLaenge;

  // Seitenwand links, Pflanzdraht rechts: Feld zwischen Wand (oder hinterem Pfosten) und vorderem Pfosten
  const feldVon = frei ? p : 0;
  const feldBis = D - p;
  const feldLaenge = feldBis - feldVon;
  const wl = R.wandlamelle;
  const zwischen = Math.max(0, Math.ceil(feldLaenge / 1.6) - 1);
  const staenderZ = Array.from({ length: zwischen }, (_, i) => feldVon + ((i + 1) * feldLaenge) / (zwischen + 1));
  if (!frei) staenderZ.unshift(0.03); // an der Hauswand hält ein eigener Ständer, freistehend der hintere Pfosten
  const seitenwand = {
    von: feldVon, bis: feldBis, laenge: feldLaenge,
    n: Math.floor((H - 0.12 - wl.ab) / wl.abstand) + 1,
    flaeche: feldLaenge * (H - wl.ab),
    staenderZ, staenderLaenge: H - 0.2
  };

  const dl = R.dachlamelle;
  const dachlamellen = { n: Math.floor((sparrenLaenge - 0.16) / dl.abstand) + 1, laenge: dachBreite };

  const ledLaenge = W - 0.1;
  const led = { streifen: 2, laenge: ledLaenge, meter: 2 * ledLaenge };

  const nDraht = Math.max(2, Math.round(feldLaenge / R.drahtAbstand));
  const drahtHoehe = H + bh - R.einkerbung - 0.05;
  const quer = [0.6, 1.2, 1.8, 2.4].filter((y) => y < H - 0.1);
  const draht = {
    n: nDraht, hoehe: drahtHoehe, quer,
    z: reihe(feldVon + 0.3, feldBis - 0.3, nDraht),
    meter: nDraht * drahtHoehe + quer.length * feldLaenge
  };

  return {
    W, D, H, frei,
    p, nReihe, pfostenX, reihen,
    bw, bh, pfetteLaenge, zVorne, zHinten,
    neigung, steigung,
    sparren: { n: nSparren, b: sq.b, h: sq.h, laenge: sparrenLaenge, x: sparrenX, hintenExtra, abstand: (W - p) / (nSparren - 1) },
    kopfbaender, kopfbandSorten, dachBreite, dachFlaeche, seitenwand, dachlamellen, led, draht,
    nPfosten: nReihe * reihen.length
  };
}

// Stückliste: jede Zeile ist ein Bauteil mit Nummer, Anzahl, Querschnitt und Länge.
// Die Nummer (pos) steht überall gleich: in der 3D-Ansicht «Teile», im Richtpreis, in der E-Mail und auf dem Werkblatt.
// teil: fester Schlüssel des Bauteils, damit die 3D-Ansicht weiss, was zu welcher Zeile gehört.
// Zeilen mit «holz: true» sind Konstruktionsholz und werden nach Laufmetern berechnet.
export function stueckliste(k, c) {
  const z = [];
  const T = '\u00AD'; // weiches Trennzeichen: lange Wörter dürfen in schmalen Tabellen umbrechen
  const cm = (m) => String(Math.round(m * 1000) / 10);
  const aufCm = (m) => (m == null ? null : Math.round(m * 100 + 1e-6) / 100); // Zuschnitt auf den Zentimeter
  const dazu = (teil, name, anzahl, mehr = {}) =>
    z.push({ pos: z.length + 1, teil, name, einfach: '', anzahl, querschnitt: '', ...mehr, laenge: aufCm(mehr.laenge) });
  // «einfach» erklärt den Fachbegriff für Bauherren
  const holz = (teil, name, einfach, anzahl, b, h, laenge) =>
    dazu(teil, name, anzahl, { einfach, querschnitt: `${cm(b)}/${cm(h)}\u00A0cm`, laenge, b, h, holz: true });

  for (const r of k.reihen) {
    holz(`pfosten-${r.name}`, k.reihen.length > 1 ? `Pfosten ${r.name}` : 'Pfosten', '', k.nReihe, k.p, k.p, r.laenge);
  }
  holz('pfette-vorne', 'Pfette vorne', `Quer${T}balken vorne`, 1, k.bw, k.bh, k.pfetteLaenge);
  if (k.frei) holz('pfette-hinten', 'Pfette hinten', `Quer${T}balken hinten`, 1, k.bw, k.bh, k.pfetteLaenge);
  else holz('pfette-hinten', `Wand${T}pfette`, `Balken an der Haus${T}wand`, 1, REGELN.wandpfetteBreite, k.bh, k.pfetteLaenge);
  holz('sparren', 'Sparren', 'Dachbalken', k.sparren.n, k.sparren.b, k.sparren.h, k.sparren.laenge);

  const q = REGELN.kopfband.querschnitt;
  for (const s of k.kopfbandSorten) holz(s.teil, s.ebene === 'x' ? 'Kopfband' : 'Kopfband quer', 'schräge Strebe', s.anzahl, q, q, s.laenge);

  dazu('fuss', `Pfosten${T}fuss, feuer${T}verzinkt`, k.nPfosten);

  const bahn = (abzug) => `${Math.round((k.sparren.abstand - abzug) * 100)}\u00A0cm breit`;
  if (c.dach === 'lamellen') {
    const d = REGELN.dachlamelle;
    dazu('lamellen', `Dach${T}lamelle`, k.dachlamellen.n, { querschnitt: `${cm(d.h)}/${cm(d.b)}\u00A0cm`, laenge: k.dachlamellen.laenge });
  }
  if (c.dach === 'glas') {
    dazu('glas', `Sicher${T}heits${T}glas (VSG) 10 mm`, k.sparren.n - 1, { querschnitt: bahn(0), laenge: k.sparren.laenge });
    dazu('deckprofil', `Deck${T}profil Aluminium`, k.sparren.n, { querschnitt: '5\u00A0cm breit', laenge: k.sparren.laenge });
    dazu('abschluss', `Abschluss${T}profil Aluminium`, k.frei ? 1 : 2, { laenge: k.dachBreite });
  }
  if (c.dach === 'stoff') {
    dazu('stoff', `Stoff${T}bahn, wetter${T}fest`, k.sparren.n - 1, { querschnitt: bahn(k.sparren.b + 0.024), laenge: k.sparren.laenge });
  }
  if (c.seitenwand) {
    const w = REGELN.wandlamelle, s = REGELN.wandstaender;
    dazu('wandlamelle', `Wand${T}lamelle`, k.seitenwand.n, { querschnitt: `${cm(w.h)}/${cm(w.b)}\u00A0cm`, laenge: k.seitenwand.laenge });
    dazu('staender', `Ständer Seiten${T}wand`, k.seitenwand.staenderZ.length, { querschnitt: `${cm(s)}/${cm(s)}\u00A0cm`, laenge: k.seitenwand.staenderLaenge });
  }
  if (c.led) {
    dazu('led', `LED-Band warm${T}weiss, dimmbar`, k.led.streifen, { laenge: k.led.laenge });
    dazu('netzteil', 'Netzteil mit Dimmer', 1);
  }
  if (c.pflanzdraht) dazu('seil', `Edel${T}stahl${T}seil 4 mm`, 1, { laenge: k.draht.meter });
  return z;
}
