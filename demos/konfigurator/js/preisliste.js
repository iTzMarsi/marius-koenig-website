// Preisliste und Rechenweg für den Richtpreis.
// Alles, was den Preis bestimmt, steht in diesem einen Objekt.
// Beträge in CHF ohne Mehrwertsteuer. Es sind Beispielwerte für die Demo.

import { stueckliste } from './konstruktion.js';

export const PREISLISTE = {
  // Konstruktionsholz pro Kubikmeter, gehobelt und fertig zugeschnitten.
  // Ausgewiesen wird es als Ansatz pro Laufmeter: Querschnitt mal diesen Preis.
  holzProM3: { fichte: 2400, douglasie: 3100, laerche: 3600, eiche: 6800 },
  // Lasur, zwei Anstriche, pro Quadratmeter Holzoberfläche
  lasurProM2: 28,
  // Dach pro Quadratmeter Dachfläche
  dachProM2: { offen: 0, lamellen: 170, glas: 430, stoff: 140 },
  // Extras
  seitenwandProM2: 190,
  led: { proMeter: 55, netzteilUndDimmer: 290 },
  pflanzdraht: { proMeter: 12, befestigung: 140 },
  // Montage
  fundamentProPfosten: 240,      // Punktfundament mit Pfostenfuss
  wandanschlussProMeter: 75,     // Wandpfette verankern und abdichten
  montagePauschale: { wand: 1900, frei: 2300 }, // Lieferung und Aufbau
  // Abschluss
  mwstSatz: 0.081,
  rundenAuf: 10
};

export const NAMEN = {
  holz: { fichte: 'Fichte lasiert', douglasie: 'Douglasie', laerche: 'Lärche', eiche: 'Eiche' },
  lasur: { farblos: 'farblos', honig: 'Honig', nussbaum: 'Nussbaum', silbergrau: 'Silbergrau', anthrazit: 'Anthrazit' },
  dach: { offen: 'offen mit Sparren', lamellen: 'Lamellen', glas: 'Glas', stoff: 'Stoffbahnen' },
  montage: { wand: 'an der Hauswand', frei: 'freistehend' }
};

// Gerechnet wird immer mit der Zahl, die im Text steht: Menge auf eine Stelle gerundet, mal Ansatz.
// So kann jede Zeile nachgerechnet werden, und die Zeilen ergeben zusammen genau die Zwischensumme.
const auf01 = (x) => Math.round(x * 10 + 1e-9) / 10;
const rappen = (x) => Math.round(x * 100 + 1e-6) / 100;
const menge = (x) => auf01(x).toFixed(1);

// Rechnet den Richtpreis. k = Ergebnis von konstruktion(c), c = Auswahl des Kunden.
// Jeder Posten nennt die Nummern (pos) der Teile, die er bezahlt: dieselben wie in Stückliste und 3D-Ansicht.
export function richtpreis(k, c) {
  const P = PREISLISTE;
  const posten = [];
  const teile = stueckliste(k, c);
  const pos = (...namen) => teile.filter((t) => namen.includes(t.teil)).map((t) => t.pos);

  // 1. Holz: Laufmeter mal Ansatz pro Laufmeter (Querschnitt mal Preis pro Kubikmeter)
  let oberflaeche = 0;
  for (const t of teile) {
    if (!t.holz) continue;
    const laufmeter = t.anzahl * t.laenge;
    const ansatz = rappen(t.b * t.h * P.holzProM3[c.holz]);
    oberflaeche += laufmeter * 2 * (t.b + t.h);
    posten.push({
      gruppe: 'Holz', pos: [t.pos],
      titel: `${t.name}, ${t.anzahl} × ${t.querschnitt}`,
      detail: `${t.einfach ? t.einfach + ', ' : ''}${menge(laufmeter)}\u00A0m zu ${chf(ansatz, 2)}`,
      betrag: auf01(laufmeter) * ansatz
    });
  }
  posten.push({
    gruppe: 'Holz', pos: [],
    titel: `Lasur ${NAMEN.lasur[c.lasur]}, zwei Anstriche`,
    detail: `${menge(oberflaeche)}\u00A0m² Oberfläche zu ${chf(P.lasurProM2, 2)}`,
    betrag: auf01(oberflaeche) * P.lasurProM2
  });

  // 2. Dach nach Fläche
  if (c.dach !== 'offen') {
    posten.push({
      gruppe: 'Dach', pos: pos('lamellen', 'glas', 'deckprofil', 'abschluss', 'stoff'),
      titel: `Dach: ${NAMEN.dach[c.dach]}${c.dach === 'glas' ? ' mit Profilen' : ''}`,
      detail: `${menge(k.dachFlaeche)}\u00A0m² zu ${chf(P.dachProM2[c.dach], 2)}`,
      betrag: auf01(k.dachFlaeche) * P.dachProM2[c.dach]
    });
  }

  // 3. Extras
  if (c.seitenwand) {
    posten.push({
      gruppe: 'Extras', pos: pos('wandlamelle', 'staender'),
      titel: 'Seitenwand mit Lamellen',
      detail: `${menge(k.seitenwand.flaeche)}\u00A0m² zu ${chf(P.seitenwandProM2, 2)}`,
      betrag: auf01(k.seitenwand.flaeche) * P.seitenwandProM2
    });
  }
  if (c.led) {
    posten.push({
      gruppe: 'Extras', pos: pos('led', 'netzteil'),
      titel: 'LED-Band mit Netzteil und Dimmer',
      detail: `${menge(k.led.meter)}\u00A0m zu ${chf(P.led.proMeter, 2)}, plus ${chf(P.led.netzteilUndDimmer, 2)}`,
      betrag: auf01(k.led.meter) * P.led.proMeter + P.led.netzteilUndDimmer
    });
  }
  if (c.pflanzdraht) {
    posten.push({
      gruppe: 'Extras', pos: pos('seil'),
      titel: 'Pflanzdraht aus Edelstahl',
      detail: `${menge(k.draht.meter)}\u00A0m Seil zu ${chf(P.pflanzdraht.proMeter, 2)}, plus ${chf(P.pflanzdraht.befestigung, 2)}`,
      betrag: auf01(k.draht.meter) * P.pflanzdraht.proMeter + P.pflanzdraht.befestigung
    });
  }

  // 4. Montage
  posten.push({
    gruppe: 'Montage', pos: pos('fuss'),
    titel: `Fundamente mit Pfostenfuss, ${k.nPfosten} Stück`,
    detail: `je ${chf(P.fundamentProPfosten, 2)}`,
    betrag: k.nPfosten * P.fundamentProPfosten
  });
  if (!k.frei) {
    posten.push({
      gruppe: 'Montage', pos: [],
      titel: 'Anschluss an die Hauswand',
      detail: `${menge(k.pfetteLaenge)}\u00A0m zu ${chf(P.wandanschlussProMeter, 2)}`,
      betrag: auf01(k.pfetteLaenge) * P.wandanschlussProMeter
    });
  }
  posten.push({
    gruppe: 'Montage', pos: [],
    titel: 'Lieferung und Aufbau',
    detail: 'Pauschale',
    betrag: P.montagePauschale[c.montage]
  });

  for (const x of posten) x.betrag = rappen(x.betrag);
  const netto = rappen(posten.reduce((s, x) => s + x.betrag, 0));
  const mwst = rappen(netto * P.mwstSatz);
  const total = Math.round((netto + mwst) / P.rundenAuf) * P.rundenAuf;
  return { posten, netto, mwst, total };
}

// chf(12480) = CHF 12'480, chf(598.75, 2) = CHF 598.75
export function chf(betrag, stellen = 0) {
  const [ganz, rest] = Math.abs(betrag).toFixed(stellen).split('.');
  return `CHF\u00A0${ganz.replace(/\B(?=(\d{3})+(?!\d))/g, "'")}${rest ? '.' + rest : ''}`;
}
