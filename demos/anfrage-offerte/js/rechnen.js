// rechnen.js
// Reine Rechenlogik ohne Oberfläche: Datum, Feiertage, Preise, MWST, Dauer, freie Zeitfenster.
// Alles hier ist eine feste Regel. In der Demo steckt kein Sprachmodell.

import { MWST_SATZ, GUELTIG_TAGE, KALENDER_WOCHEN, TAG_TOLERANZ } from './daten.js';

export const MONATE = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
const WT_KURZ = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
const WT_LANG = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];

// ---------- Datum ----------

// Immer 12 Uhr mittags, damit die Zeitumstellung keinen Tag verschiebt.
export function tag(jahr, monat, t) { return new Date(jahr, monat, t, 12); }
export function mittag(d) { return tag(d.getFullYear(), d.getMonth(), d.getDate()); }
export function plusTage(d, n) { return tag(d.getFullYear(), d.getMonth(), d.getDate() + n); }
export function iso(d) {
  const zwei = (x) => String(x).padStart(2, '0');
  return `${d.getFullYear()}-${zwei(d.getMonth() + 1)}-${zwei(d.getDate())}`;
}
export function ausIso(text) {
  const [j, m, t] = text.split('-').map(Number);
  return tag(j, m - 1, t);
}
// Der Montag an diesem Tag oder der nächste danach.
export function montagAb(d) { return plusTage(d, (8 - d.getDay()) % 7); }

// Kalenderwoche nach ISO 8601.
export function kalenderwoche(d) {
  const wt = (d.getDay() + 6) % 7;           // Montag = 0
  const donnerstag = plusTage(d, 3 - wt);    // der Donnerstag der Woche bestimmt das Jahr
  const ersterJan = tag(donnerstag.getFullYear(), 0, 1);
  const tagImJahr = Math.round((donnerstag - ersterJan) / 86400000);
  return 1 + Math.floor(tagImJahr / 7);
}

// Ostersonntag (Gauss, gregorianisch).
function ostern(jahr) {
  const a = jahr % 19, b = Math.floor(jahr / 100), c = jahr % 100;
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const monat = Math.floor((h + l - 7 * m + 114) / 31) - 1;
  const t = ((h + l - 7 * m + 114) % 31) + 1;
  return tag(jahr, monat, t);
}

// Arbeitsfreie Tage, wie sie in der Ostschweiz üblich sind.
const feiertagsCache = new Map();
export function feiertage(jahr) {
  if (feiertagsCache.has(jahr)) return feiertagsCache.get(jahr);
  const o = ostern(jahr);
  const liste = new Map([
    [iso(tag(jahr, 0, 1)), 'Neujahr'],
    [iso(tag(jahr, 0, 2)), 'Berchtoldstag'],
    [iso(plusTage(o, -2)), 'Karfreitag'],
    [iso(plusTage(o, 1)), 'Ostermontag'],
    [iso(plusTage(o, 39)), 'Auffahrt'],
    [iso(plusTage(o, 50)), 'Pfingstmontag'],
    [iso(tag(jahr, 7, 1)), 'Bundesfeier'],
    [iso(tag(jahr, 11, 25)), 'Weihnachten'],
    [iso(tag(jahr, 11, 26)), 'Stephanstag'],
  ]);
  feiertagsCache.set(jahr, liste);
  return liste;
}
export function feiertagAm(d) { return feiertage(d.getFullYear()).get(iso(d)) || null; }

// ---------- Schreibweisen ----------

// 4654.8 wird zu «4'654.80».
export function betrag(n) {
  const rappen = Math.round(n * 100);
  const franken = Math.floor(Math.abs(rappen) / 100);
  const rest = String(Math.abs(rappen) % 100).padStart(2, '0');
  const mitApostroph = String(franken).replace(/\B(?=(\d{3})+(?!\d))/g, "'");
  return `${rappen < 0 ? '-' : ''}${mitApostroph}.${rest}`;
}
export function datumLang(d) { return `${d.getDate()}. ${MONATE[d.getMonth()]} ${d.getFullYear()}`; }
export function datumOhneJahr(d) { return `${d.getDate()}. ${MONATE[d.getMonth()]}`; }
export function wochentag(d, lang = false) { return (lang ? WT_LANG : WT_KURZ)[d.getDay()]; }

// «Mittwoch, 20. bis Freitag, 22. Januar» oder über die Monatsgrenze «Donnerstag, 28. Januar bis Mittwoch, 3. Februar».
export function spanne(von, bis, lang = false) {
  const a = `${wochentag(von, lang)}, ${von.getDate()}.`;
  const b = `${wochentag(bis, lang)}, ${bis.getDate()}. ${MONATE[bis.getMonth()]}`;
  if (iso(von) === iso(bis)) return b;
  if (von.getMonth() === bis.getMonth()) return `${a} bis ${b}`;
  return `${a} ${MONATE[von.getMonth()]} bis ${b}`;
}
export function arbeitstage(n) { return n === 1 ? '1 Arbeitstag' : `${n} Arbeitstage`; }
// Nach «mit»: «mit 11 Arbeitstagen am Stück».
export function arbeitstageDativ(n) { return n === 1 ? '1 Arbeitstag' : `${n} Arbeitstagen`; }

// ---------- Grenzen für die Eingaben ----------

export const GRENZEN = {
  flaeche: { min: 10, max: 900, schritt: 10 },
  ansatz: { min: 5, max: 120, schritt: 0.5 },
};
// Getippter Text wird zur Zahl: «13,50», «13.50», «1'200» und «240 m²». Sonst null.
export function zahlAus(text) {
  const x = String(text).trim().replace(/(\d)['’\s](?=\d{3})/g, '$1').replace(/\s*(m²|m2|qm|chf|fr\.?)\s*/gi, '').replace(/\.[-–]$/, '').replace(',', '.');
  return /^\d+(\.\d*)?$|^\.\d+$/.test(x) ? Number(x) : null;
}
export function begrenze(feld, wert) {
  const g = GRENZEN[feld];
  if (wert === null || wert === undefined || String(wert).trim() === '') return null;
  let x = Number(wert);
  if (!Number.isFinite(x)) return null;
  x = Math.min(g.max, Math.max(g.min, x));
  return feld === 'flaeche' ? Math.round(x) : Math.round(x * 20) / 20; // Fläche ganze m², Ansatz auf 5 Rappen
}

// ---------- Kalender und Zeitfenster ----------

// Baut den Beispielkalender: KALENDER_WOCHEN Wochen von Montag bis Freitag ab dem Starttag.
function baueKalender(start, buchungen) {
  const tageListe = [];
  for (let w = 0; w < KALENDER_WOCHEN; w++) {
    for (let t = 0; t < 5; t++) {
      const d = plusTage(start, w * 7 + t);
      tageListe.push({ datum: d, iso: iso(d), woche: w, wt: t, feiertag: feiertagAm(d), belegt: null, erster: false, laenge: 0 });
    }
  }
  for (const [w, t, laenge, name] of buchungen) {
    for (let k = 0; k < laenge && t + k < 5; k++) {
      const zelle = tageListe[w * 5 + t + k];
      if (!zelle || zelle.feiertag) continue;
      zelle.belegt = name;
    }
  }
  // Zusammenhängende Buchungen als Balken: erste Zelle kennt die Länge.
  for (let i = 0; i < tageListe.length; i++) {
    const z = tageListe[i];
    if (!z.belegt) continue;
    const vorher = tageListe[i - 1];
    if (vorher && vorher.woche === z.woche && vorher.belegt === z.belegt) continue;
    z.erster = true;
    let n = 1;
    while (tageListe[i + n] && tageListe[i + n].woche === z.woche && tageListe[i + n].belegt === z.belegt) n++;
    z.laenge = n;
  }
  return tageListe;
}

// Sucht bis zu zwei freie Fenster mit «dauer» Arbeitstagen.
// Regeln: Kurze Arbeiten (bis 5 Tage) bleiben in einer Woche. Längere beginnen an einem Montag.
// Feiertage zählen nicht mit. Das zweite Fenster liegt in einer späteren Woche als das erste.
function sucheFenster(tageListe, dauer, spaetestens) {
  const gefunden = [];
  let i = 0;
  while (i < tageListe.length && gefunden.length < 2) {
    const startZelle = tageListe[i];
    const startErlaubt = !startZelle.belegt && !startZelle.feiertag && (dauer <= 5 || startZelle.wt === 0);
    if (startErlaubt) {
      let j = i, gezaehlt = 0, letzter = i, passt = true;
      while (gezaehlt < dauer) {
        const z = tageListe[j];
        if (!z) { passt = false; break; }
        if (z.feiertag) { j++; continue; }
        if (z.belegt) { passt = false; break; }
        gezaehlt++; letzter = j; j++;
      }
      if (passt && dauer <= 5 && tageListe[letzter].woche !== startZelle.woche) passt = false;
      if (passt && spaetestens && tageListe[letzter].datum > spaetestens) passt = false;
      if (passt) {
        gefunden.push({ von: i, bis: letzter });
        i = (tageListe[letzter].woche + 1) * 5; // weiter in der Woche danach
        continue;
      }
    }
    i++;
  }
  return gefunden;
}

// Saisonstart: Anfang des ersten Saisonmonats, aber erst nach den Ostertagen.
function saisonStart(bsp, jahr) {
  const nachOstern = plusTage(ostern(jahr), 2);
  const erster = tag(jahr, bsp.termin.saison[0], 1);
  return montagAb(nachOstern > erster ? nachOstern : erster);
}
const saisonEnde = (bsp, jahr) => tag(jahr, bsp.termin.saison[1] + 1, 0); // letzter Tag des letzten Saisonmonats

// Kalender und freie Fenster nach den Regeln des Betriebs: Vorlauf, Frist der Kundschaft, Saison.
function plane(bsp, heute, dauer, frist) {
  const versuche = (start, spaetestens, verschoben) => {
    const kalender = baueKalender(start, bsp.kalender);
    return { start, verschoben, kalender, fenster: sucheFenster(kalender, dauer, spaetestens) };
  };
  const start = montagAb(plusTage(heute, bsp.termin.vorlaufTage));
  if (!bsp.termin.saison) return versuche(start, frist, false);

  const jahr = start.getFullYear();
  if (start < saisonStart(bsp, jahr)) return versuche(saisonStart(bsp, jahr), saisonEnde(bsp, jahr), true);
  // Reicht der Rest der Saison nicht für zwei Vorschläge, beginnt der Plan mit der nächsten.
  const diesesJahr = versuche(start, saisonEnde(bsp, jahr), false);
  const bisSaisonende = diesesJahr.kalender[diesesJahr.kalender.length - 1].datum <= saisonEnde(bsp, jahr);
  if (diesesJahr.fenster.length === 2 || bisSaisonende) return diesesJahr;
  return versuche(saisonStart(bsp, jahr + 1), saisonEnde(bsp, jahr + 1), true);
}

// ---------- Das ganze Modell ----------

// Rechnet aus einem Beispiel, den Eingaben des Betrachters und dem heutigen Datum alles aus,
// was die Oberfläche zeigt.
export function berechne(bsp, eingaben, heute, laufnummer) {
  const haupt = bsp.positionen.find((p) => p.haupt);
  const flaeche = eingaben.flaeche ?? bsp.flaeche;
  const ansatz = eingaben.ansatz ?? haupt.ansatz;
  const geaendert = flaeche !== bsp.flaeche || ansatz !== haupt.ansatz;

  // Preise in Rappen rechnen, damit keine Rundungsfehler entstehen.
  const positionen = bsp.positionen.map((p, i) => {
    if (p.art === 'flaeche') {
      const a = p.haupt ? ansatz : p.ansatz;
      return { nr: i + 1, text: p.text, detail: p.detail || '', kurz: p.kurz, haupt: !!p.haupt, pauschal: false, menge: flaeche, ansatz: a, rappen: Math.round(flaeche * a * 100) };
    }
    return { nr: i + 1, text: p.text, detail: p.detail || '', kurz: p.kurz, haupt: false, pauschal: true, rappen: Math.round(p.betrag * 100) };
  });
  const nettoRappen = positionen.reduce((s, p) => s + p.rappen, 0);
  const mwstRappen = Math.round((nettoRappen * MWST_SATZ) / 100 / 5) * 5; // auf 5 Rappen gerundet
  const totalRappen = nettoRappen + mwstRappen;

  // Ein paar m² mehr sind noch kein weiterer Tag: erst über der Toleranz wird aufgerundet.
  const amTag = bsp.tagesleistung * (1 + TAG_TOLERANZ / 100);
  const dauer = Math.max(1, Math.ceil(flaeche / amTag - 1e-9));

  // Termine
  let frist = null;
  if (bsp.termin.art === 'frist') {
    const ziel = plusTage(heute, bsp.termin.fristTage);
    frist = tag(ziel.getFullYear(), ziel.getMonth() + 1, 0); // letzter Tag jenes Monats
  }
  const { start, verschoben, kalender, fenster: gefunden } = plane(bsp, heute, dauer, frist);
  const fenster = gefunden.map((f, nr) => {
    const von = kalender[f.von].datum, bis = kalender[f.bis].datum;
    let passt = '';
    if (bsp.termin.art === 'woche' && kalender[f.von].woche === 0) passt = 'in Ihrer Wunschwoche';
    if (bsp.termin.art === 'frist') passt = `vor Ende ${MONATE[frist.getMonth()]}`;
    return { ...f, nr, von_d: von, bis_d: bis, text: spanne(von, bis), lang: spanne(von, bis, true), passt };
  });
  // Gewünschte Woche, aber dort ist nicht genug am Stück frei: Das muss der Mensch sehen und die Antwort sagen.
  const wunschVerpasst = bsp.termin.art === 'woche' && !fenster.some((f) => f.passt);
  // Mehr als fünf Arbeitstage haben in keiner Woche Platz: Dann liegt es an der Dauer und nicht am Kalender.
  const laengerAlsWoche = wunschVerpasst && dauer > 5;

  // Textbausteine, die vom Datum abhängen
  const texte = {
    woche: datumOhneJahr(start),
    frist: frist ? MONATE[frist.getMonth()] : '',
    fristJahr: frist ? `${MONATE[frist.getMonth()]} ${frist.getFullYear()}` : '',
    flaeche: String(flaeche),
  };

  const tagImJahr = Math.round((heute - tag(heute.getFullYear(), 0, 1)) / 86400000) + 1;
  const gueltigBis = plusTage(heute, GUELTIG_TAGE);
  const anfrageVom = plusTage(heute, bsp.mail.zeit.startsWith('Gestern') ? -1 : 0);

  return {
    flaeche, ansatz, geaendert,
    standardFlaeche: bsp.flaeche, standardAnsatz: haupt.ansatz,
    positionen,
    netto: nettoRappen / 100, mwst: mwstRappen / 100, total: totalRappen / 100,
    dauer,
    heute, gueltigBis, anfrageVom,
    offertNr: `${heute.getFullYear()}-${String(tagImJahr * 3 + laufnummer).padStart(4, '0')}`,
    kalender, fenster, wunschVerpasst, laengerAlsWoche, kalenderStart: start, saisonVerschoben: verschoben, frist,
    texte,
  };
}

// Setzt {woche}, {frist}, {fristJahr} und {flaeche} in einen Text ein.
export function fuelle(text, texte) {
  return text.replace(/\{(\w+)\}/g, (_, k) => texte[k] ?? '');
}
