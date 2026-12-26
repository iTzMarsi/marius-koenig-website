// zustand.js
// Der Zustand der Demo (Betrieb, Woche, gewählter Tag, Ansichten) und alle kleinen Helfer für
// Datum, Preis, Herkunft und Kennzeichen. Keine Zugriffe auf die Seite: Das machen eingabe.js,
// ausgaben.js und app.js.

import { HAEUSER, WOCHENTAGE, MONATE, KENNZEICHEN, feiertag } from './daten.js';

/* ---------- Bausteine ---------- */

function gaengeAus(haus, menue) {
  return Object.keys(haus.arten).map((id, i) => {
    const [name = '', zusatz = '', preis = '', kennz = [], herkunft = ''] = menue ? menue[i] : [];
    return { id, name, zusatz, preis, kennz: [...kennz], herkunft, dabei: !!haus.arten[id].dabei && preis === '', aus: false };
  });
}
const kopie = (x) => JSON.parse(JSON.stringify(x));

/** Baut den Startzustand für ein Datum.
    Gewählt ist der erste offene Tag ab heute, nach Betriebsschluss ab morgen. Die Lücke ist der nächste
    offene danach («Freitag fehlt noch»). Gibt es keinen mehr, bleibt am gewählten Tag das Dessert leer:
    So ist immer etwas zu tippen. Am Wochenende, und wenn nichts Offenes mehr kommt, zeigt die Demo die
    kommende Woche. */
export function neuerZustand(jetzt = new Date(), hausId = 'spule') {
  const haus = HAEUSER[hausId] || HAEUSER.spule;
  const wt = (jetzt.getDay() + 6) % 7;          // 0 = Montag … 6 = Sonntag
  const baueWoche = (plus) => haus.menues.diese.map((menue, i) => {
    const datum = new Date(jetzt.getFullYear(), jetzt.getMonth(), jetzt.getDate() - wt + plus + i);
    const grund = feiertag(datum);
    return { datum, geschlossen: grund !== '', grund, gaenge: gaengeAus(haus, grund ? null : menue) };
  });
  const offeneAb = (tage, ab) => tage.map((t, i) => i).filter((i) => i >= ab && !tage[i].geschlossen);

  const [stunde, minute] = haus.betrieb.bis.split('.').map(Number);
  const vorbei = jetzt.getHours() * 60 + jetzt.getMinutes() >= stunde * 60 + minute;
  let heute = wt > 4 ? -1 : wt;
  let tage = baueWoche(wt > 4 ? 7 : 0);
  let offen = offeneAb(tage, heute < 0 ? 0 : heute + (vorbei ? 1 : 0));
  if (!offen.length) { heute = -1; tage = baueWoche(7); offen = offeneAb(tage, 0); }

  const [gewaehlt = 0, luecke] = offen;
  if (luecke !== undefined) tage[luecke].gaenge = gaengeAus(haus, null);
  else {
    const g = tage[gewaehlt].gaenge.find((x) => x.id === haus.nachtrag);
    Object.assign(g, gaengeAus(haus, null).find((x) => x.id === haus.nachtrag));
  }
  return {
    haus,
    tage,
    heute,
    gewaehlt,
    naechsteWoche: heute < 0,
    ansicht: 'alle',        // alle | website | aushang | bildschirm | beitrag
    blatt: 'tag',           // tag | woche: was auf dem Aushang steht
    modus: 'tag',           // tag | woche: Ansicht in der App
    offen: [],              // aufgeklappte Gerichte in der App
    gesendet: false,        // «Veröffentlichen» gedrückt und seither nichts geändert: Stempel bei den Stücken
    stand: jetzt,           // wann zuletzt veröffentlicht wurde, steht unten auf der Website
  };
}

/** Die Uhr ist über Mitternacht gelaufen. «Heute» rückt nach, was getippt ist, bleibt. Gibt false zurück,
    wenn die gezeigte Woche vorbei ist: Dann braucht es einen neuen Startzustand. */
export function rueckeHeute(jetzt) {
  const tagZahl = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const heute = tagZahl(jetzt);
  if (heute > tagZahl(zustand.tage[zustand.tage.length - 1].datum)) return false;
  zustand.heute = zustand.tage.findIndex((t) => tagZahl(t.datum) === heute);
  zustand.naechsteWoche = heute < tagZahl(zustand.tage[0].datum);
  return true;
}

export let zustand = neuerZustand();
export function setzeZustand(neu) { zustand = neu; }

/** Führt fn aus, als wäre ein anderer Zustand da. So zeigt die Seite den zweiten Betrieb,
    ohne den laufenden anzufassen. Nur für Funktionen, die sofort fertig sind. */
export function mitZustand(anderer, fn) {
  const vorher = zustand;
  zustand = anderer;
  try { return fn(); } finally { zustand = vorher; }
}

/* ---------- Abfragen ---------- */

export const haus = () => zustand.haus;
export const artVon = (id) => zustand.haus.arten[id];
export const tag = (i = zustand.gewaehlt) => zustand.tage[i];
export const gangVon = (t, id) => t.gaenge.find((g) => g.id === id);
export const hatName = (g) => g.name.trim() !== '';
export const gefuellt = (t) => t.gaenge.filter(hatName);
export const istLeer = (t) => gefuellt(t).length === 0;
/** Ein Tag fehlt, wenn er offen ist und nichts darin steht. */
export const fehlt = (t) => !t.geschlossen && istLeer(t);
export const luecken = () => zustand.tage.map((t, i) => (fehlt(t) ? i : -1)).filter((i) => i >= 0);
export const faden = (i = zustand.gewaehlt) => zustand.haus.faeden[i];
export const wochentag = (i = zustand.gewaehlt) => WOCHENTAGE[i];
export const titelVon = (g) => artVon(g.id).titel;

/** «Heute», «Morgen» oder der Wochentag. */
export function tagWort(i = zustand.gewaehlt) {
  if (zustand.heute >= 0 && i === zustand.heute) return 'Heute';
  if (zustand.heute >= 0 && i === zustand.heute + 1) return 'Morgen';
  return WOCHENTAGE[i];
}

/* ---------- Datum ---------- */

export const datumLang = (d, mitJahr = false) =>
  `${d.getDate()}. ${MONATE[d.getMonth()]}${mitJahr ? ' ' + d.getFullYear() : ''}`;
export const datumKurz = (d) => `${d.getDate()}.${d.getMonth() + 1}.`;
export const datumIso = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const uhrzeit = (d) => `${String(d.getHours()).padStart(2, '0')}.${String(d.getMinutes()).padStart(2, '0')}`;

/** «21. bis 25. Dezember» oder über den Monatswechsel «28. Dezember bis 1. Januar». */
export function wochenSpanne(mitJahr = false) {
  const a = zustand.tage[0].datum, b = zustand.tage[4].datum;
  return a.getMonth() === b.getMonth()
    ? `${a.getDate()}. bis ${datumLang(b, mitJahr)}`
    : `${datumLang(a, mitJahr && a.getFullYear() !== b.getFullYear())} bis ${datumLang(b, mitJahr)}`;
}

/** Der nächste offene Tag nach Tag i. Bei Betriebsferien, die bis Ende Woche gehen, weiss nur der
    Betrieb, wann er wieder öffnet: Dann null, und der Satz fällt weg. */
export function wiederOffen(i = zustand.gewaehlt) {
  const { tage } = zustand;
  for (let k = i + 1; k < tage.length; k++) if (!tage[k].geschlossen) return tage[k].datum;
  if (/ferien/i.test(tage[i].grund)) return null;
  const d = new Date(tage[4].datum);
  do { d.setDate(d.getDate() + 1); } while (d.getDay() === 0 || d.getDay() === 6 || feiertag(d));
  return d;
}
export const wochentagVon = (d) => WOCHENTAGE[(d.getDay() + 6) % 7];
/** Kalenderwoche nach ISO 8601, wie sie in der Schweiz üblich ist. */
export function kalenderwoche(d = zustand.tage[0].datum) {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  t.setUTCDate(t.getUTCDate() + 4 - (t.getUTCDay() || 7));
  return Math.ceil(((t - Date.UTC(t.getUTCFullYear(), 0, 1)) / 864e5 + 1) / 7);
}

/* ---------- Preis, Herkunft und Kennzeichen ---------- */

/** Macht aus «24,5», «Fr. 24», «CHF 24.-» oder «.50» die Zahl 24.5, 24 oder 0.5. Eine ganze Zahl ab 100
    ist ein vergessener Punkt: «2450» wird 24.50, «750» wird 7.50. Käme dabei weniger heraus, als im
    Betrieb überhaupt etwas kostet, war es wirklich so gemeint: In der Wirtschaft sind «120» die Platte
    für zwei. Leer, «2 x 12.50» oder Unsinn ergibt null. */
export function preisZahl(roh) {
  const text = String(roh ?? '').replace(/['’\s]/g, '');
  if (/\d[x×*]\d/i.test(text)) return null;
  const treffer = text.match(/\d+(?:[.,]\d{1,2})?|^[.,]\d{1,2}/);
  if (!treffer) return null;
  let zahl = parseFloat(treffer[0].replace(',', '.'));
  if (/^\d{3,}$/.test(treffer[0]) && zahl / 100 >= zustand.haus.abPreis) zahl /= 100;
  return zahl > 0 && zahl < 1000 ? zahl : null;
}
/** «27.50» für die Ausgaben. Kein Preis ergibt einen leeren Text. */
export function preisText(roh) {
  const zahl = preisZahl(roh);
  return zahl === null ? '' : zahl.toFixed(2);
}

export const ohneFleisch = (g) =>
  !!artVon(g.id).ohneFleisch || g.kennz.includes('vegetarisch') || g.kennz.includes('vegan');

/** Herkunft, wie sie auf den Stücken steht: «Rind: Schweiz» bleibt, «Schweiz» wird «Herkunft: Schweiz». */
export function herkunftText(g) {
  const h = (g.herkunft || '').trim();
  if (!h || ohneFleisch(g)) return '';
  return /:|(^|\s)aus\s/i.test(h) ? h : `Herkunft: ${h}`;
}
/** Wörter, hinter denen Fleisch oder Fisch steckt. Die Herkunft davon gehört schriftlich auf die Karte. */
const FLEISCH = new RegExp([
  'rind(?:s|er|fl|g|b|\\b)', 'kalb', 'schwein', '\\blamm', 'gitzi', 'poulet', 'huhn', 'hühn', 'güggeli', 'truthahn', 'trute',
  '\\bente', '\\bgans', '\\bgänse', '\\breh', 'hirsch', 'hase(?!l)', 'kaninchen', 'wild(?:schwein|pfeffer|ragout)', '\\bbeef', '\\bpork', '\\bchicken',
  'fleisch(?!los|tomate)', 'hackbraten', 'gehackt?es', 'ghackets', 'geschnetzelt', 'gschnätzlet', 'schnitzel', 'cordon.?bleu', 'entrec[oô]te', 'steak',
  'gulasch', 'ragout', 'voressen', 'burger', 'leberli', 'kutteln', 'bolognese', 'carbonara', 'casimir', 'tonnato', 'speck', 'schinken', 'salami', 'salsiz', 'mostbröckli',
  'wurst', 'würst', 'wienerli', 'cervelat', 'schüblig', 'landjäger',
  'fisch', 'lachs', 'forelle', 'felchen', '\\begli', 'zander', 'hecht', 'saibling', '\\bthon', 'dorsch', 'kabeljau', 'crevette', 'garnele', 'scampi', 'muschel', 'sardelle', 'sardine',
].join('|'), 'i');

/** Fehlt die Herkunft? Beim Hauptgang mahnt die App immer, bei den übrigen Gängen, sobald Fleisch oder
    Fisch im Namen steckt: beim Schinkengipfeli ja, beim Käsegipfeli nein. «vegetarisch» und «vegan»
    beantworten die Frage auch. */
export function brauchtHerkunft(g) {
  const { herkunft } = artVon(g.id);
  if (!herkunft || !hatName(g) || ohneFleisch(g) || (g.herkunft || '').trim()) return false;
  return herkunft === 'pflicht' || FLEISCH.test(`${g.name} ${g.zusatz}`);
}

/** Kennzeichen als Wörter. «vegan» schliesst «vegetarisch» ein. Beim Gang «Vegetarisch» steht das
    Wort schon im Titel. */
export function kennzWorte(g) {
  return KENNZEICHEN
    .filter((k) => g.kennz.includes(k.id))
    .filter((k) => !(k.id === 'vegetarisch' && (g.kennz.includes('vegan') || artVon(g.id).ohneFleisch)))
    .map((k) => k.text);
}

/* ---------- Was an einem Tag noch fehlt ---------- */

/** Liste der offenen Punkte, das Wichtigste zuerst. Leer heisst: Der Tag kann so hinaus. */
export function offenePunkte(i = zustand.gewaehlt) {
  const t = zustand.tage[i];
  if (t.geschlossen) return [];
  if (istLeer(t)) return [{ was: 'tag', id: t.gaenge[0].id, feld: 'name', text: `${WOCHENTAGE[i]} fehlt noch.` }];
  const punkte = [];
  if (!zustand.haus.kern.some((id) => hatName(gangVon(t, id)))) {
    const id = zustand.haus.kern[0];
    punkte.push({ was: 'gang', id, feld: 'name', text: `${artVon(id).titel} fehlt noch.` });
  }
  gefuellt(t).forEach((g) => {
    const a = artVon(g.id);
    if (!g.dabei && preisZahl(g.preis) === null) punkte.push({ was: 'preis', id: g.id, feld: 'preis', text: `Preis ${a.bei} fehlt noch.` });
    if (brauchtHerkunft(g)) punkte.push({ was: 'herkunft', id: g.id, feld: 'herkunft', text: `Herkunft ${a.bei} fehlt noch.` });
  });
  return punkte;
}
/** Leere Gänge an einem sonst fertigen Tag: kein Fehler, nur ein Hinweis. */
export function leereGaenge(i = zustand.gewaehlt) {
  const t = zustand.tage[i];
  return t.geschlossen || istLeer(t) ? [] : t.gaenge.filter((g) => !hatName(g));
}

/* ---------- Ändern ---------- */

const horcher = new Set();
/** fn(art): art ist 'tippen' (nur Text geändert), 'aufbau' (Reihenfolge, Vorlage …),
    'ansicht-tag' (anderer Tag, nichts geändert) oder 'gesendet' (Stempel kommen oder gehen).
    Nur eine Änderung nimmt die Stempel weg, ein Blick auf einen anderen Tag nicht. */
export function beiAenderung(fn) { horcher.add(fn); }
export function melde(art = 'aufbau') {
  if (art === 'tippen' || art === 'aufbau') zustand.gesendet = false;
  horcher.forEach((fn) => fn(art));
}

/** «Veröffentlichen» gedrückt (oder zurückgenommen). Am Menü ändert das nichts. */
export function sende(ja = true) {
  zustand.gesendet = ja;
  if (ja) zustand.stand = new Date();
  horcher.forEach((fn) => fn('gesendet'));
}

export function waehleTag(i) {
  zustand.gewaehlt = Math.max(0, Math.min(4, i | 0));
  zustand.modus = 'tag';
  melde('ansicht-tag');
}

/** Geleert, überschrieben oder etwas ganz anderes eingefügt. Wer nur vorn oder hinten ausbessert, meint dasselbe Gericht. */
function istNeuesGericht(alt, neu) {
  if (alt.length < 3) return false;
  if (neu.length < 2) return true;
  return alt[0] !== neu[0] && alt[alt.length - 1] !== neu[neu.length - 1] && !alt.includes(neu) && !neu.includes(alt);
}

export function setzeFeld(id, feld, wert, art = 'tippen') {
  const g = gangVon(tag(), id);
  if (!g) return;
  // Name geleert oder ganz überschrieben: Das ist ein neues Gericht. Stempel, Beilage, Herkunft und vor
  // allem «vegan» oder «glutenfrei» gehörten zum alten und dürfen nicht am neuen kleben. Der Preis bleibt.
  if (feld === 'name' && istNeuesGericht(g.name.trim(), wert.trim())) {
    Object.assign(g, { zusatz: '', herkunft: '', kennz: [], aus: false });
  }
  g[feld] = wert;
  // Leerer Preis bei der Vorspeise heisst «inbegriffen», ein getippter Preis hebt das auf.
  if (feld === 'preis' && artVon(id).dabei) g.dabei = String(wert).trim() === '';
  // Fleisch und «vegetarisch» schliessen einander aus: Wer eine Herkunft tippt, meint Fleisch oder Fisch.
  if (feld === 'herkunft' && String(wert).trim()) g.kennz = g.kennz.filter((k) => k !== 'vegetarisch' && k !== 'vegan');
  melde(art);
}

export function schalteKennz(id, kennz, an) {
  const g = gangVon(tag(), id);
  if (!g) return;
  g.kennz = g.kennz.filter((k) => k !== kennz);
  if (an) g.kennz.push(kennz);
  if (an && (kennz === 'vegetarisch' || kennz === 'vegan')) g.herkunft = '';
  melde('tippen');
}

/** Öffnet oder schliesst den gewählten Tag. Das Menü bleibt im Hintergrund erhalten. */
export function setzeGeschlossen(zu, grund) {
  const t = tag();
  t.geschlossen = zu;
  if (grund !== undefined) t.grund = grund;
  else if (zu && !t.grund) t.grund = feiertag(t.datum) || 'Ruhetag';
  melde('aufbau');
}
/** Schliesst auch die übrigen Tage der Woche mit demselben Grund (Betriebsferien). */
export function schliesseBisFreitag() {
  const { grund } = tag();
  zustand.tage.forEach((t, i) => { if (i > zustand.gewaehlt) { t.geschlossen = true; t.grund = grund; } });
  melde('aufbau');
}

/** Verschiebt ein Gericht um eine Stelle nach oben (-1) oder unten (+1). */
export function verschiebe(id, richtung) {
  const liste = tag().gaenge;
  const von = liste.findIndex((g) => g.id === id);
  const nach = von + richtung;
  if (von < 0 || nach < 0 || nach >= liste.length) return false;
  [liste[von], liste[nach]] = [liste[nach], liste[von]];
  melde('aufbau');
  return true;
}

export function setzeReihenfolge(ids) {
  const neu = ids.map((id) => gangVon(tag(), id)).filter(Boolean);
  tag().gaenge.forEach((g) => { if (!neu.includes(g)) neu.push(g); });
  tag().gaenge = neu;
  melde('aufbau');
}

/* ---------- Vorlagen ---------- */

let rueckgaengig = null;   // { tag, stand } vor der letzten Vorlage

export function vorlagen(i = zustand.gewaehlt) {
  const liste = [{ id: 'letzte', text: `Wie letzten ${WOCHENTAGE[i]}` }];
  const vortag = zustand.tage[i - 1];
  if (vortag && !vortag.geschlossen && !istLeer(vortag)) liste.push({ id: 'vortag', text: `Wie am ${WOCHENTAGE[i - 1]}` });
  liste.push({ id: 'klassiker', text: zustand.haus.klassikerName });
  return liste;
}

/** Merkt sich den gewählten Tag, damit «Rückgängig» ihn zurückholen kann. */
export function merkeTag() {
  const { gaenge, geschlossen, grund } = tag();
  rueckgaengig = { tag: zustand.gewaehlt, stand: kopie({ gaenge, geschlossen, grund }) };
}

/** Ersetzt das Menü des gewählten Tages. merken = false lässt den letzten Merkstand stehen. */
export function nimmVorlage(welche, merken = true) {
  const i = zustand.gewaehlt;
  const { haus: h } = zustand;
  if (merken) merkeTag();
  if (welche === 'letzte') tag().gaenge = gaengeAus(h, h.menues.letzte[i]);
  else if (welche === 'klassiker') tag().gaenge = gaengeAus(h, h.menues.klassiker);
  else if (welche === 'vorfuehren') tag().gaenge = gaengeAus(h, h.menues.vorfuehren);
  else if (welche === 'vortag' && i > 0) tag().gaenge = kopie(zustand.tage[i - 1].gaenge).map((g) => ({ ...g, aus: false }));
  else if (welche === 'leer') tag().gaenge = gaengeAus(h, null);
  tag().geschlossen = false;
  melde('aufbau');
}

export function nimmZurueck() {
  if (!rueckgaengig) return;
  Object.assign(zustand.tage[rueckgaengig.tag], rueckgaengig.stand);
  zustand.gewaehlt = rueckgaengig.tag;
  rueckgaengig = null;
  melde('aufbau');
}
export function vergissRueckgaengig() { rueckgaengig = null; }

/* ---------- Küchenbuch ---------- */

/** Alle Gerichte, die der Betrieb schon einmal hatte, nach Gang. Was diese Woche schon auf der Karte
    steht, kommt zuletzt: Zweimal dieselbe Suppe schlägt niemand vor. */
export function kuechenbuch(id) {
  const { haus: h, tage } = zustand;
  const pos = Object.keys(h.arten).indexOf(id);
  const { diese, letzte, klassiker, vorfuehren } = h.menues;
  const gesehen = new Map();
  [...letzte, ...diese, klassiker, vorfuehren].forEach((menue) => {
    const [name, zusatz, preis, kennz = [], herkunft = ''] = menue[pos];
    if (!gesehen.has(name)) gesehen.set(name, { name, zusatz, preis, kennz, herkunft, dabei: !!h.arten[id].dabei && preis === '' });
  });
  const dieseWoche = new Set(tage.flatMap((t, i) => (i === zustand.gewaehlt ? [] : t.gaenge.map((g) => g.name.trim()))));
  const alle = [...gesehen.values()];
  return [...alle.filter((d) => !dieseWoche.has(d.name)), ...alle.filter((d) => dieseWoche.has(d.name))];
}

/* ---------- Abbild: für das eigene Fenster des Bildschirms und für den Test-Haken ---------- */

export function abbild() {
  const { heute, gewaehlt, naechsteWoche, ansicht, blatt, modus, gesendet } = zustand;
  return {
    haus: zustand.haus.id, heute, gewaehlt, naechsteWoche, ansicht, blatt, modus, gesendet,
    luecken: luecken(),
    tage: zustand.tage.map((t, i) => ({
      wochentag: WOCHENTAGE[i],
      datum: datumIso(t.datum),
      leer: istLeer(t),
      geschlossen: t.geschlossen,
      grund: t.grund,
      punkte: offenePunkte(i).map((p) => p.text),
      gaenge: t.gaenge.map((g) => ({ ...g, kennz: [...g.kennz] })),
    })),
  };
}

/** Baut aus einem Abbild wieder einen Zustand. So zeigt das Fenster am Fernseher, was hier getippt wird. */
export function ausAbbild(a) {
  const haus = HAEUSER[a.haus] || HAEUSER.spule;
  return {
    ...neuerZustand(new Date(), haus.id),
    heute: a.heute,
    gewaehlt: a.gewaehlt,
    naechsteWoche: a.naechsteWoche,
    tage: a.tage.map((t) => {
      const [jahr, monat, tag_] = t.datum.split('-').map(Number);
      return { datum: new Date(jahr, monat - 1, tag_), geschlossen: t.geschlossen, grund: t.grund, gaenge: t.gaenge };
    }),
  };
}
