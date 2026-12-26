// daten.js
// Welcher Betrieb gezeigt wird, die Regeln, die für alle gelten, und die Startdaten (Termine), die aus dem
// Kalenderdatum erzeugt werden.
//
// Jeder Betrieb hat eine eigene Datei in js/betriebe/: Name, Wörter, Farbe, Team, Leistungen, Öffnungszeiten.
// Ein neuer Betrieb: eine dieser Dateien kopieren, anpassen und unten bei BETRIEBE eintragen. Sonst ist nichts
// zu ändern, weder im Code noch im CSS. Der erste in der Liste wird zuerst gezeigt.
// Alle Uhrzeiten sind Minuten seit Mitternacht (8:30 Uhr = 510).

import coiffeur from './betriebe/coiffeur.js';
import garage from './betriebe/garage.js';
import maler from './betriebe/maler.js';

export const BETRIEBE = [coiffeur, garage, maler];

export const RASTER = 15;              // Minuten: so fein lassen sich Termine setzen
export const VORLAUF = 30;             // Online-Buchung frühestens in 30 Minuten
export const TAGE_VORAUS = 14;         // so viele Tage sieht die Kundschaft, gezählt ab dem ersten offenen Tag
export const ERINNERUNG_UM = 17 * 60;  // Erinnerung am Vortag um 17:00
export const TELEFON = '079 000 00 00';

/* ---------- Der gezeigte Betrieb ---------- */

// Wer diese Namen importiert, hat nach waehleBetrieb() von selbst die neuen Werte: So arbeiten ES-Module.
export let BETRIEB = null;
export let WORTE = {};
export let TEAM = [];
export let LEISTUNGEN = [];
export let GRUPPEN = [];
export let OEFFNUNG = {};
export let SONDERZEITEN = {};
export let TAG_VON = 0;                // sichtbarer Kalender: Beginn und Ende, volle Stunden
export let TAG_BIS = 0;
export let STANDARD = '';              // die häufigste Leistung: der Vorschlag beim Vorführen und Eintragen

export function waehleBetrieb(id) {
  BETRIEB = BETRIEBE.find((b) => b.id === id) || BETRIEBE[0];
  WORTE = { haus: BETRIEB.worte.der, ...BETRIEB.worte };      // haus: was geschlossen ist
  TEAM = BETRIEB.team;
  LEISTUNGEN = BETRIEB.leistungen.map((l) => ({ fahrt: 0, ...l, wer: l.wer || TEAM.map((p) => p.id) }));
  GRUPPEN = BETRIEB.gruppen;
  OEFFNUNG = BETRIEB.oeffnung;
  SONDERZEITEN = BETRIEB.sonderzeiten;
  TAG_VON = Math.floor(BETRIEB.kalender[0] / 60) * 60;
  TAG_BIS = Math.ceil(BETRIEB.kalender[1] / 60) * 60;
  STANDARD = [...LEISTUNGEN].sort((a, b) => b.gewicht - a.gewicht)[0].id;
}
waehleBetrieb(BETRIEBE[0].id);

// Feste Feiertage (Kanton Thurgau), Schlüssel «Monat-Tag». Die beweglichen rechnet logik.js aus.
export const FEIERTAGE_FEST = {
  '1-1': 'Neujahr',
  '1-2': 'Berchtoldstag',
  '5-1': 'Tag der Arbeit',
  '8-1': 'Bundesfeier',
  '12-25': 'Weihnachten',
  '12-26': 'Stephanstag',
};

// Die zusätzliche Angabe (Kontrollschild, Adresse), falls dieser Betrieb sie für diese Leistung braucht
export const angabeFuer = (l) => (BETRIEB.angabe && !(BETRIEB.angabe.nurVorOrt && !l.fahrt) ? BETRIEB.angabe : null);

/* ---------- Namen ---------- */

// Vorausgefüllte Namen, passend zur Leistung: Den Bart lässt sich ein Mann trimmen, färben lässt sich eine Frau.
export const beispielname = (l, nachname) => (l?.frauen === 0 ? 'Martin' : l?.frauen === 1 ? 'Maria' : BETRIEB.vorname) + ' ' + nachname;

// Erfundene Kundschaft für die Startdaten: Vorname, dazu ein Anfangsbuchstabe. Keine echten Personen.
export const FRAUEN = [
  'Anna', 'Andrea', 'Arbnora', 'Brigitte', 'Carla', 'Claudia', 'Daniela', 'Dragana', 'Elena', 'Esther',
  'Franziska', 'Gina', 'Greta', 'Heidi', 'Ines', 'Jasmin', 'Karin', 'Ladina', 'Lea', 'Mara',
  'Milena', 'Monika', 'Nadia', 'Nina', 'Olivia', 'Paula', 'Petra', 'Priska', 'Rahel', 'Regula',
  'Sibel', 'Silvia', 'Sonja', 'Tanja', 'Theres', 'Ursina', 'Vera', 'Wanda', 'Yara', 'Zoe',
];
export const MAENNER = [
  'Arben', 'Beat', 'Bruno', 'Christian', 'Daniel', 'Dario', 'Emre', 'Erwin', 'Fabio', 'Flurin',
  'Gian', 'Hans', 'Ivo', 'Jan', 'Kurt', 'Levin', 'Luca', 'Marco', 'Martin', 'Milan',
  'Nico', 'Noah', 'Otto', 'Pascal', 'Peter', 'Reto', 'Roland', 'Simon', 'Stefan', 'Thomas',
  'Timo', 'Urs', 'Valentin', 'Walter',
];
// Für Leistungen mit «kinder: true»: Vornamen, wie Kinder heute heissen
export const MAEDCHEN = ['Alina', 'Elin', 'Emma', 'Julia', 'Lena', 'Lia', 'Lina', 'Malea', 'Mia', 'Nora', 'Sofia', 'Lou'];
export const BUBEN = ['Ben', 'Elias', 'Finn', 'Gabriel', 'Julian', 'Leo', 'Liam', 'Linus', 'Livio', 'Matteo', 'Nino', 'Tim'];
const ANFANGSBUCHSTABEN = 'ABCDEFGHIKLMNOPRSTUVWZ';

/* ---------- Startdaten ---------- */

// Kleiner Zufallsgenerator mit festem Startwert: gleiche Eingabe, gleiche Termine.
function zufall(startwert) {
  let a = startwert >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gewichtet(liste, r) {
  const summe = liste.reduce((s, l) => s + l.gewicht, 0);
  let x = r() * summe;
  for (const l of liste) {
    x -= l.gewicht;
    if (x <= 0) return l;
  }
  return liste[liste.length - 1];
}

function gemischt(liste, r) {
  const a = liste.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Welcher Anteil der Termine eines Tages ist schon gebucht? rang: der wievielte offene Tag ab heute.
// Heute und der nächste offene Tag sind gut gefüllt, danach wird es leerer.
const gebuchtBis = (rang) => (rang <= 1 ? 0.74 : Math.max(0.4, 0.68 - (rang - 2) * 0.04));
const ZULETZT = 0.69;     // Termine ab diesem Wert kommen erst in den letzten zwei Tagen dazu

// Erzeugt die Starttermine für alle Tage von «von» bis «bis» (Abstand in Tagen zu heute).
//   personTag(person, abstand)  Arbeitszeit { von, bis, pause } oder null
//   istOffen(abstand)           hat der Betrieb an dem Tag offen?
//   tagNummer(abstand)          fortlaufende Nummer des Kalendertags: der Startwert für den Zufall
// Jeder Kalendertag hat seinen festen Terminplan. Wie viel davon schon gebucht ist, hängt vom Abstand zu
// heute ab. So stehen morgen am selben Dienstag dieselben Leute und ein paar mehr.
export function erzeugeStarttermine(von, bis, { personTag, istOffen, tagNummer }) {
  const termine = [];
  let nr = 1;
  let rang = 0;                       // wie viele offene Tage liegen zwischen heute und diesem Tag
  for (let abstand = von; abstand <= bis; abstand++) {
    if (abstand > 0 && istOffen(abstand)) rang++;
    const grenze = gebuchtBis(abstand <= 0 ? 0 : rang);
    const n = tagNummer(abstand);
    const rn = zufall(n * 7919 + 17);
    // Jeder Vorname kommt an einem Tag höchstens einmal vor: Niemand sitzt auf zwei Stühlen.
    const namen = { w: gemischt(FRAUEN, rn), m: gemischt(MAENNER, rn), kw: gemischt(MAEDCHEN, rn), km: gemischt(BUBEN, rn) };
    const name = (l, r) => {
      const wahl = r() < l.frauen ? 'w' : 'm';
      const vorname = (l.kinder && namen['k' + wahl].pop()) || namen[wahl].pop() || (wahl === 'w' ? FRAUEN : MAENNER)[Math.floor(r() * 30)];
      return vorname + ' ' + ANFANGSBUCHSTABEN[Math.floor(r() * ANFANGSBUCHSTABEN.length)] + '.';
    };
    // An zwei von drei Tagen bleibt bei jemandem, der auch die Leistungen mit Einwirkzeit anbietet, eine
    // Tageshälfte bis zuletzt frei. Sonst fände eine Balayage (drei Stunden am Stück) kaum je Platz.
    const farbe = TEAM.filter((p) => LEISTUNGEN.some((l) => l.einwirken && l.wer.includes(p.id)) && personTag(p, abstand));
    const freiBei = farbe.length && n % 3 ? farbe[n % farbe.length].id : null;
    TEAM.forEach((person, pIndex) => {
      const tag = personTag(person, abstand);
      if (!tag) return;
      const r = zufall(n * 104729 + pIndex * 7907 + 5);
      const angebot = LEISTUNGEN.filter((l) => l.wer.includes(person.id));
      if (!angebot.length) return;
      const fenster = tag.pause
        ? [[tag.von, tag.pause[0]], [tag.pause[1], tag.bis]]
        : [[tag.von, tag.bis]];
      const freieHaelfte = person.id === freiBei ? Math.floor(r() * fenster.length) : -1;
      fenster.forEach(([fVon, fBis], haelfte) => {
        // Wann wurde dieser Termin gebucht? 0 = als einer der ersten, 1 = als letzter.
        const reihenfolge = () => (haelfte === freieHaelfte ? ZULETZT + r() * 0.07 : r());
        const trageEin = (l, start) => {
          const termin = {
            id: 's' + nr, person: person.id, tag: abstand, start, dauer: l.dauer, leistung: l.id,
            name: name(l, r), telefon: TELEFON, quelle: r() < 0.6 ? 'online' : 'salon',
          };
          const angabe = angabeFuer(l);
          if (angabe) termin.angabe = angabe.beispiele ? angabe.beispiele[Math.floor(r() * angabe.beispiele.length)] : angabe.beispiel;
          if (reihenfolge() < grenze) { termine.push(termin); nr++; }
        };
        // Mit Fahrt braucht ein Termin davor und danach zusätzlich Zeit.
        const braucht = (l) => l.dauer + 2 * l.fahrt;
        let t = fVon;
        while (t < fBis) {
          if (r() < 0.14) { t += RASTER * (1 + Math.floor(r() * 2)); continue; }      // kurze Luft
          let leistung = gewichtet(angebot, r);
          if (t + braucht(leistung) > fBis) {
            // passt nicht mehr vor die Pause oder den Feierabend: etwas Kürzeres nehmen
            const kurze = angebot.filter((l) => t + braucht(l) <= fBis);
            if (!kurze.length) break;
            leistung = gewichtet(kurze, r);
          }
          trageEin(leistung, t + leistung.fahrt);
          if (leistung.einwirken && r() < 0.6) {
            // In der Einwirkzeit kommt oft jemand Kurzes dran.
            const [a, b] = leistung.einwirken;
            const kurze = angebot.filter((l) => l.dauer <= b - a);
            if (kurze.length) trageEin(gewichtet(kurze, r), t + a);
          }
          t += braucht(leistung);
        }
      });
    });
  }
  return termine;
}
