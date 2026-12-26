// daten.js
// Was für jeden Betrieb gilt: Kalenderwörter, Feiertage und Kennzeichen. Die Betriebe selbst
// (Name, Menüs, Preise, Farben, Texte) stehen in haus-spule.js und haus-schnuerli.js.
// Ein neuer Betrieb ist eine neue Datei mit demselben Aufbau, hier eingetragen.

import { SPULE } from './haus-spule.js';
import { SCHNUERLI } from './haus-schnuerli.js';

export const HAEUSER = { spule: SPULE, schnuerli: SCHNUERLI };

export const WOCHENTAGE = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag'];
export const WOCHENTAGE_KURZ = ['Mo', 'Di', 'Mi', 'Do', 'Fr'];
export const MONATE = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August',
  'September', 'Oktober', 'November', 'Dezember'];

export const KENNZEICHEN = [
  { id: 'vegetarisch', text: 'vegetarisch' },
  { id: 'vegan',       text: 'vegan' },
  { id: 'glutenfrei',  text: 'glutenfrei' },
];

/** Gründe zum Antippen, wenn ein Tag geschlossen ist. */
export const GRUENDE = ['Ruhetag', 'Feiertag', 'Betriebsferien'];

/* ---------- Feiertage ---------- */

/** Ostersonntag im gregorianischen Kalender (Verfahren nach Meeus, Jones und Butcher). */
function ostern(jahr) {
  const a = jahr % 19, b = Math.floor(jahr / 100), c = jahr % 100;
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const n = h + l - 7 * m + 114;
  return new Date(jahr, Math.floor(n / 31) - 1, (n % 31) + 1);
}

const FESTE = { '1.1.': 'Neujahr', '1.8.': 'Bundesfeiertag', '25.12.': 'Weihnachten', '26.12.': 'Stephanstag' };
const UM_OSTERN = { '-2': 'Karfreitag', 1: 'Ostermontag', 39: 'Auffahrt', 50: 'Pfingstmontag' };

/** Name des Feiertags oder ''. Nur die Tage, die in den meisten Kantonen gelten. Sie sind in der App
    als «geschlossen» vorgemerkt, der Betrieb kann jeden davon trotzdem öffnen. */
export function feiertag(datum) {
  const fest = FESTE[`${datum.getDate()}.${datum.getMonth() + 1}.`];
  if (fest) return fest;
  const tagZahl = (d) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5;
  return UM_OSTERN[tagZahl(datum) - tagZahl(ostern(datum.getFullYear()))] || '';
}
