// logik.js
// Die Buchungslogik ohne jede Anzeige: Kalenderrechnung, freie Zeiten, buchen, verschieben, absagen,
// Erinnerung. Alle Funktionen sind «rein»: Sie bekommen den Zustand z und ändern nur, was ihr Name sagt.
// Ein Tag ist immer der Abstand in Tagen zu heute (0 = heute, 1 = morgen, -1 = gestern).
//
// Zustand z:
//   heute       Date, heute um 00:00 Uhr
//   jetzt       Minuten seit Mitternacht
//   termine     [{ id, person, tag, start, dauer, leistung, name, telefon, angabe?, quelle, seit? }]
//               seit: { tag, min }, wann der Termin auf diese Zeit gesetzt wurde. Fehlt bei den
//               Startdaten, die stehen schon länger im Kalender.
//   ferien      { salon: [tag, …], livia: [tag, …], … }, «salon» ist der ganze Betrieb
//   erinnerung  true, solange die Erinnerung am Vortag eingeschaltet ist
//   pausen      [{ von, bis }], wann sie ausgeschaltet war, je { tag, min }. bis: null, solange sie es noch ist

import {
  WORTE, TEAM, LEISTUNGEN, OEFFNUNG, SONDERZEITEN, STANDARD, FEIERTAGE_FEST, RASTER, VORLAUF, TAGE_VORAUS, ERINNERUNG_UM,
  erzeugeStarttermine, angabeFuer,
} from './daten.js';

/* ---------- Datum und Text ---------- */

export const WOCHENTAGE = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
export const WOCHENTAGE_KURZ = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
export const MONATE = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
export const MONATE_KURZ = ['Jan.', 'Feb.', 'März', 'April', 'Mai', 'Juni', 'Juli', 'Aug.', 'Sept.', 'Okt.', 'Nov.', 'Dez.'];

export function datum(z, tag) {
  const d = z.heute;
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + tag);
}

export function uhr(min) {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0');
}

// Kurzform für schmale Spalten: «45 Min.», «90 Min.», «3 Std.»
export function dauerKurz(min) {
  return min > 90 && min % 60 === 0 ? min / 60 + ' Std.' : min + ' Min.';
}

export function preisZahl(franken) {
  return String(franken).replace(/\B(?=(\d{3})+(?!\d))/g, "'");
}

export function preisText(franken) {
  return franken ? 'CHF\u00a0' + preisZahl(franken) : 'gratis';
}

// «Do 24.12.»
export function tagKurz(z, tag) {
  const d = datum(z, tag);
  return WOCHENTAGE_KURZ[d.getDay()] + ' ' + d.getDate() + '.' + (d.getMonth() + 1) + '.';
}

// «Donnerstag, 24. Dezember»
export function tagLang(z, tag) {
  const d = datum(z, tag);
  return WOCHENTAGE[d.getDay()] + ', ' + d.getDate() + '. ' + MONATE[d.getMonth()];
}

export function leistung(id) {
  return LEISTUNGEN.find((l) => l.id === id) || null;
}

export function person(id) {
  return TEAM.find((p) => p.id === id) || null;
}

/* ---------- Feiertage ---------- */

// Ostersonntag im gregorianischen Kalender, gerechnet nach Meeus, Jones und Butcher.
function ostern(jahr) {
  const a = jahr % 19;
  const b = Math.floor(jahr / 100);
  const c = jahr % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const monat = Math.floor((h + l - 7 * m + 114) / 31);
  const tag = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(jahr, monat - 1, tag);
}

export function feiertag(d) {
  const fest = FEIERTAGE_FEST[(d.getMonth() + 1) + '-' + d.getDate()];
  if (fest) return fest;
  const o = ostern(d.getFullYear());
  const beweglich = [[-2, 'Karfreitag'], [1, 'Ostermontag'], [39, 'Auffahrt'], [50, 'Pfingstmontag']];
  for (const [plus, name] of beweglich) {
    const x = new Date(o.getFullYear(), o.getMonth(), o.getDate() + plus);
    if (x.getMonth() === d.getMonth() && x.getDate() === d.getDate()) return name;
  }
  return null;
}

/* ---------- Wann ist offen, wer arbeitet ---------- */

export const gross = (text) => text[0].toUpperCase() + text.slice(1);

// Der Betrieb an einem Tag. Offen: { offen, von, bis, hinweis }. Geschlossen: { offen, grund, titel, satz, text, kurz }.
// grund: 'sonntag' | 'ruhetag' | 'feiertag' | 'ferien'. titel und satz stehen im Kalender auf zwei Zeilen,
// text ist beides in einem Satz.
export function salonTag(z, tag) {
  const d = datum(z, tag);
  const wt = d.getDay();
  const zu = (grund, titel, satz, text, kurz) => ({ offen: false, grund, titel, satz, text, kurz });
  const name = feiertag(d);
  const der = WORTE.haus;
  if (name) return zu('feiertag', name, `${gross(der)} ist geschlossen.`, `${name}, ${der} ist geschlossen.`, 'Feiertag');
  if (z.ferien && z.ferien.salon.includes(tag)) {
    return zu('ferien', 'Betriebsferien', `${gross(der)} ist an diesem Tag geschlossen.`, `Betriebsferien, ${der} ist an diesem Tag geschlossen.`, 'Ferien');
  }
  const zeit = OEFFNUNG[wt];
  if (!zeit) {
    return wt === 0 || wt === 6          // am Wochenende zu ist normal, unter der Woche ist es ein Ruhetag
      ? zu('sonntag', WOCHENTAGE[wt], `${gross(der)} ist geschlossen.`, `Am ${WOCHENTAGE[wt]} ist ${der} geschlossen.`, 'zu')
      : zu('ruhetag', 'Ruhetag', `${WOCHENTAGE[wt]}s ist ${der} geschlossen.`, `${WOCHENTAGE[wt]} ist Ruhetag.`, 'Ruhetag');
  }
  const sonder = SONDERZEITEN[(d.getMonth() + 1) + '-' + d.getDate()];
  if (sonder) {
    const bis = Math.min(zeit[1], sonder.bis);
    return { offen: true, von: zeit[0], bis, hinweis: sonder.name + ', offen bis ' + uhr(bis) + ' Uhr' };
  }
  return { offen: true, von: zeit[0], bis: zeit[1] };
}

// Eine Person an einem Tag: { arbeitet, von, bis, pause: [von, bis] | null, grund, text }
// grund: 'salon' (Betrieb zu) | 'frei' (arbeitet an dem Wochentag nicht) | 'ferien'
export function personTag(z, personId, tag) {
  const p = person(personId);
  const s = salonTag(z, tag);
  if (!s.offen) return { arbeitet: false, grund: 'salon', text: s.text, kurz: s.kurz };
  if (z.ferien && (z.ferien[personId] || []).includes(tag)) {
    return { arbeitet: false, grund: 'ferien', text: p.name + ' hat an diesem Tag Ferien.', kurz: 'Ferien' };
  }
  const zeit = p.zeiten[datum(z, tag).getDay()];
  if (!zeit) return { arbeitet: false, grund: 'frei', text: p.name + ' arbeitet an diesem Wochentag nicht.', kurz: 'frei' };
  const von = Math.max(zeit[0], s.von);
  const bis = Math.min(zeit[1], s.bis);
  if (bis - von < RASTER) return { arbeitet: false, grund: 'frei', text: p.name + ' arbeitet an diesem Tag nicht.', kurz: 'frei' };
  let pause = null;
  if (zeit[2] < bis && zeit[3] > von) pause = [Math.max(zeit[2], von), Math.min(zeit[3], bis)];
  return { arbeitet: true, von, bis, pause };
}

export function termineAm(z, tag, personId) {
  return z.termine
    .filter((t) => t.tag === tag && (!personId || t.person === personId))
    .sort((a, b) => a.start - b.start || a.dauer - b.dauer);
}

// Die Zeiten, in denen die Person wirklich beschäftigt ist: [[von, bis], …].
// Meist ist das der ganze Termin. Beim Färben bleibt die Einwirkzeit dazwischen frei, bei Terminen vor Ort
// kommt davor und danach die Fahrt dazu.
export function arbeitszeiten(leistungId, start, dauer) {
  const l = leistung(leistungId);
  if (!l) return [[start, start + dauer]];
  const von = start - l.fahrt;
  const bis = start + dauer + l.fahrt;
  if (!l.einwirken) return [[von, bis]];
  const [a, b] = l.einwirken;
  return [[von, start + a], [start + b, bis]];
}

// Frühester Beginn für eine neue Buchung an diesem Tag (heute: jetzt plus Vorlauf, aufgerundet).
export function fruehestens(z, tag, vorlauf = VORLAUF) {
  if (tag < 0) return Infinity;
  if (tag > 0) return 0;
  return Math.ceil((z.jetzt + vorlauf) / RASTER) * RASTER;
}

// Die Tage, die Kundinnen zur Auswahl sehen: 14 Tage ab dem ersten Tag, an dem die Leistung nach den
// Öffnungszeiten noch Platz hätte. So beginnt die Auswahl nie mit geschlossenen Tagen.
// Eingetragene Betriebsferien verschieben den Anfang nicht: Der gesperrte Tag soll sichtbar bleiben.
export function buchungsfenster(z, leistungId = null) {
  const ohneFerien = { ...z, ferien: { salon: [] } };
  const l = leistung(leistungId) || { dauer: RASTER, fahrt: 0 };
  let ab = 0;
  for (; ab < 21; ab++) {
    const s = salonTag(ohneFerien, ab);
    if (s.offen && Math.max(s.von + l.fahrt, fruehestens(z, ab)) + l.dauer + l.fahrt <= s.bis) break;
  }
  return { ab, bis: ab + TAGE_VORAUS - 1 };
}

// Prüft, ob eine Person zu dieser Zeit frei ist. Liefert { ok } oder { ok: false, grund, art }.
// art: 'belegt', wenn dort schon jemand gebucht ist (die Kundschaft liest dann nicht, wer).
// was: die ID einer Leistung oder eine Dauer in Minuten.
// ohne: Termin-ID, die beim Prüfen ignoriert wird (der Termin, der gerade verschoben wird).
// vorlauf: 0 für den Salon (darf bis «jetzt» eintragen), VORLAUF für Online-Buchungen.
export function pruefeZeit(z, personId, tag, start, was, { ohne = null, vorlauf = VORLAUF } = {}) {
  const p = person(personId);
  if (!p) return { ok: false, grund: 'Diese Person gibt es nicht.' };
  if (start % RASTER !== 0) return { ok: false, grund: 'Termine beginnen im Viertelstundentakt.' };
  const pt = personTag(z, personId, tag);
  if (!pt.arbeitet) return { ok: false, grund: pt.text };
  if (start < fruehestens(z, tag, vorlauf)) {
    return { ok: false, grund: tag === 0 && start >= z.jetzt ? `Online geht es frühestens ${vorlauf} Minuten im Voraus.` : 'Diese Zeit ist schon vorbei.' };
  }
  const dauer = typeof was === 'number' ? was : leistung(was).dauer;
  const ende = start + dauer;
  // Die Fahrt gehört zur Arbeitszeit: Auch sie muss zwischen Arbeitsbeginn, Pause und Feierabend passen.
  const fahrt = typeof was === 'number' ? 0 : leistung(was).fahrt;
  const mitFahrt = fahrt ? ` Dazu kommen ${fahrt} Minuten Fahrt.` : '';
  if (start - fahrt < pt.von) return { ok: false, grund: p.name + ' beginnt an diesem Tag um ' + uhr(pt.von) + ' Uhr.' + mitFahrt };
  if (ende + fahrt > pt.bis) return { ok: false, grund: p.name + ' arbeitet an diesem Tag bis ' + uhr(pt.bis) + ' Uhr.' + mitFahrt };
  if (pt.pause && start - fahrt < pt.pause[1] && ende + fahrt > pt.pause[0]) {
    return { ok: false, grund: p.name + ' hat von ' + uhr(pt.pause[0]) + ' bis ' + uhr(pt.pause[1]) + ' Uhr Pause.' + mitFahrt };
  }
  // Zwei Termine stören sich, wenn die Person in beiden zur selben Zeit arbeiten müsste.
  // In der Einwirkzeit eines Farbtermins hat deshalb ein kurzer Termin Platz.
  const eigene = typeof was === 'number' ? [[start, ende]] : arbeitszeiten(was, start, dauer);
  for (const t of termineAm(z, tag, personId)) {
    if (t.id === ohne) continue;
    for (const [a, b] of arbeitszeiten(t.leistung, t.start, t.dauer)) {
      if (eigene.some(([von, bis]) => von < b && bis > a)) {
        const faehrt = leistung(t.leistung).fahrt ? ', Fahrt mitgezählt' : '';
        return { ok: false, art: 'belegt', grund: p.name + ' hat von ' + uhr(a) + ' bis ' + uhr(b) + ' Uhr schon einen Termin' + faehrt + '.' + mitFahrt };
      }
    }
  }
  return { ok: true };
}

// Wer kommt für eine Leistung in Frage? wunsch: 'egal' oder die ID einer Person.
export function kandidaten(leistungId, wunsch) {
  const l = leistung(leistungId);
  if (!l) return [];
  if (wunsch && wunsch !== 'egal') return l.wer.includes(wunsch) ? [wunsch] : [];
  return l.wer.slice();
}

// Alle freien Anfangszeiten eines Tages: [{ zeit, personen: [id, …] }]
// salon: true, wenn der Salon selbst einträgt oder verschiebt (kein Vorlauf, nicht auf 14 Tage begrenzt).
// ohne: Termin-ID, die beim Prüfen ignoriert wird.
export function freieZeiten(z, leistungId, wunsch, tag, { salon = false, ohne = null } = {}) {
  const l = leistung(leistungId);
  if (!l || tag < 0) return [];
  if (!salon && tag > buchungsfenster(z, leistungId).bis) return [];
  const s = salonTag(z, tag);
  if (!s.offen) return [];
  const wer = kandidaten(leistungId, wunsch);
  const zeiten = [];
  for (let t = s.von; t + l.dauer <= s.bis; t += RASTER) {
    const frei = wer.filter((id) => pruefeZeit(z, id, tag, t, leistungId, { ohne, vorlauf: salon ? 0 : VORLAUF }).ok);
    if (frei.length) zeiten.push({ zeit: t, personen: frei });
  }
  return zeiten;
}

// Bei «egal» bekommt die Person den Termin, die an dem Tag am wenigsten gebucht ist.
export function waehlePerson(z, personen, tag) {
  let beste = null;
  let wenig = Infinity;
  for (const id of personen) {
    const min = belegteMinuten(z, tag, id);
    if (min < wenig) { wenig = min; beste = id; }
  }
  return beste;
}

// Warum gibt es an diesem Tag keine freie Zeit? Text für die Kundenseite.
export function grundOhneZeit(z, leistungId, wunsch, tag) {
  const s = salonTag(z, tag);
  if (!s.offen) return s.text;
  const wer = kandidaten(leistungId, wunsch);
  const tage = wer.map((id) => personTag(z, id, tag));
  if (tage.every((t) => !t.arbeitet)) {
    if (wer.length === 1) return tage[0].text;
    return 'An diesem Tag ist niemand da, der diese Leistung anbietet.';
  }
  if (tag === 0) return 'Heute ist keine Zeit mehr frei.';
  return 'An diesem Tag ist schon alles belegt.';
}

// Kurzform für die Tagesauswahl: 'frei' | 'voll' | 'zu' | 'ferien'
export function tagStatus(z, leistungId, wunsch, tag, wie = {}) {
  if (freieZeiten(z, leistungId, wunsch, tag, wie).length) return 'frei';
  const s = salonTag(z, tag);
  if (!s.offen) return s.grund === 'ferien' ? 'ferien' : 'zu';
  const wer = kandidaten(leistungId, wunsch);
  const tage = wer.map((id) => personTag(z, id, tag));
  if (tage.every((t) => !t.arbeitet)) return tage.some((t) => t.grund === 'ferien') ? 'ferien' : 'zu';
  return 'voll';
}

export function naechsterFreierTag(z, leistungId, wunsch, ab = 0) {
  const f = buchungsfenster(z, leistungId);
  for (let tag = Math.max(f.ab, ab); tag <= f.bis; tag++) {
    if (freieZeiten(z, leistungId, wunsch, tag).length) return tag;
  }
  return null;
}

export function naechsteFreieZeit(z, leistungId, wunsch) {
  const tag = naechsterFreierTag(z, leistungId, wunsch);
  return tag === null ? null : { tag, zeit: freieZeiten(z, leistungId, wunsch, tag)[0].zeit };
}

/* ---------- Buchen, verschieben, absagen ---------- */

let zaehler = 0;

// Bucht einen Termin. wunsch: 'egal' oder eine Person. Liefert { ok, termin } oder { ok: false, grund }.
// quelle: 'online' (Kundenseite) oder 'salon' (von Hand eingetragen, zum Beispiel am Telefon).
export function buche(z, { leistung: leistungId, wunsch = 'egal', tag, zeit, name, telefon, angabe = null, quelle = 'online' }) {
  const l = leistung(leistungId);
  if (!l) return { ok: false, grund: 'Diese Leistung gibt es nicht.' };
  const online = quelle === 'online';
  const letzter = online ? buchungsfenster(z, leistungId).bis : bereich(z.heute).bis;
  if (!Number.isInteger(tag) || tag < 0 || tag > letzter) {
    return { ok: false, grund: (online ? 'Online buchen' : 'Eintragen') + ' geht bis ' + tagLang(z, letzter) + '.' };
  }
  const wer = kandidaten(leistungId, wunsch);
  if (!wer.length) return { ok: false, grund: person(wunsch) ? person(wunsch).name + ' bietet diese Leistung nicht an.' : 'Niemand bietet diese Leistung an.' };
  const pruefungen = wer.map((id) => ({ id, p: pruefeZeit(z, id, tag, zeit, leistungId, { vorlauf: online ? VORLAUF : 0 }) }));
  const frei = pruefungen.filter((x) => x.p.ok).map((x) => x.id);
  if (!frei.length) {
    return wer.length === 1 ? pruefungen[0].p : { ok: false, art: 'belegt', grund: 'Zu dieser Zeit ist niemand mehr frei.' };
  }
  do zaehler++; while (z.termine.some((t) => t.id === 'w' + zaehler));
  const termin = {
    id: 'w' + zaehler,
    person: waehlePerson(z, frei, tag),
    tag,
    start: zeit,
    dauer: l.dauer,
    leistung: l.id,
    name: String(name || '').trim().slice(0, 40) || 'Ohne Namen',
    telefon: String(telefon || '').trim().slice(0, 24),
    ...(angabe && angabeFuer(l) ? { angabe: String(angabe).trim().slice(0, 40) } : {}),
    quelle,
    seit: { tag: 0, min: z.jetzt },
    neu: online,
  };
  z.termine.push(termin);
  return { ok: true, termin };
}

// Prüft, ob sich ein Termin verschieben lässt, ohne etwas zu ändern.
// Liefert { ok, nach: { person, tag, start } } oder { ok: false, grund }.
// online: true, wenn die Kundin selbst verschiebt (dann gelten Vorlauf und Buchungsfenster).
export function pruefeVerschieben(z, id, { person: personId, tag, start } = {}, { online = false } = {}) {
  const t = z.termine.find((x) => x.id === id);
  if (!t) return { ok: false, grund: 'Diesen Termin gibt es nicht mehr.' };
  const nach = {
    person: personId ?? t.person,
    tag: tag ?? t.tag,
    start: start ?? t.start,
  };
  const l = leistung(t.leistung);
  if (!l.wer.includes(nach.person)) {
    return { ok: false, grund: person(nach.person).name + ' bietet «' + l.name + '» nicht an.' };
  }
  if (online && nach.tag > buchungsfenster(z, t.leistung).bis) return { ok: false, grund: 'So weit voraus geht es online nicht.' };
  const p = pruefeZeit(z, nach.person, nach.tag, nach.start, t.leistung, { ohne: id, vorlauf: online ? VORLAUF : 0 });
  if (!p.ok) return p;
  return { ok: true, nach };
}

// Verschiebt einen Termin auf eine andere Zeit, einen anderen Tag oder zu einer anderen Person.
export function verschiebe(z, id, ziel, wie = {}) {
  const p = pruefeVerschieben(z, id, ziel, wie);
  if (!p.ok) return p;
  const t = z.termine.find((x) => x.id === id);
  const vorher = { person: t.person, tag: t.tag, start: t.start };
  // Ging die Erinnerung schon mit der alten Zeit raus? Das muss im Blatt des Termins stehen.
  if (erinnerung(z, t).art === 'gesendet') t.alteErinnerung = true;
  Object.assign(t, p.nach);
  t.seit = { tag: 0, min: z.jetzt };
  t.verschoben = true;
  return { ok: true, termin: t, vorher };
}

export function sageAb(z, id) {
  const i = z.termine.findIndex((x) => x.id === id);
  if (i < 0) return { ok: false, grund: 'Diesen Termin gibt es nicht mehr.' };
  const [termin] = z.termine.splice(i, 1);
  return { ok: true, termin };
}

export function istVorbei(z, t) {
  return t.tag < 0 || (t.tag === 0 && t.start + t.dauer <= z.jetzt);
}

// Auf welchem Tag öffnet der Kalender? Heute nur, solange noch mindestens sechs Termine bevorstehen,
// sonst der nächste offene Tag. So sieht man nie zuerst einen leeren oder grauen Tag.
export function ersterKalendertag(z) {
  if (z.termine.filter((t) => t.tag === 0 && !istVorbei(z, t)).length >= 6) return 0;
  const letzter = bereich(z.heute).bis;
  for (let tag = 1; tag <= letzter; tag++) if (salonTag(z, tag).offen) return tag;
  return 0;
}

/* ---------- Erinnerung am Vortag ---------- */

// Die Erinnerung geht am Vortag um 17 Uhr raus. Wer erst danach bucht (heute für heute, abends für morgen),
// bekommt keine: Der Termin ist ja gerade erst abgemacht.
// Liefert { art, tag, um }:
//   'aus'       die Erinnerung ist im Kalender ausgeschaltet
//   'geplant'   geht am «tag» um «um» raus
//   'gesendet'  ist rausgegangen
//   'alt'       ging noch vor dem Verschieben raus, also mit der alten Zeit
//   'keine'     zu kurzfristig gebucht oder verschoben
//   'verpasst'  war zu diesem Zeitpunkt ausgeschaltet
export function erinnerung(z, t) {
  const tag = t.tag - 1;
  const um = ERINNERUNG_UM;
  if (z.erinnerung === false) return { art: 'aus', tag, um };
  if (tag > 0 || (tag === 0 && z.jetzt < um)) return { art: 'geplant', tag, um };
  const s = t.seit;
  const vor = (a) => a.tag < tag || (a.tag === tag && a.min < um);
  if (z.pausen.some((p) => vor(p.von) && !(p.bis && vor(p.bis)))) return { art: 'verpasst', tag, um };
  if (!s || s.tag < tag || (s.tag === tag && s.min < um)) return { art: 'gesendet', tag, um };
  return { art: t.alteErinnerung ? 'alt' : 'keine', tag, um };
}

// Ein- und ausschalten. Wann sie aus war, bleibt vermerkt: Sonst hiesse es nach dem Einschalten um 18 Uhr,
// die Erinnerungen von 17 Uhr seien rausgegangen.
export function schalteErinnerung(z) {
  const jetzt = { tag: 0, min: z.jetzt };
  z.erinnerung = !z.erinnerung;
  if (z.erinnerung) z.pausen[z.pausen.length - 1].bis = jetzt;
  else z.pausen.push({ von: jetzt, bis: null });
}

// Der früheste Tag, für den heute noch eine Erinnerung möglich ist: morgen, nach 17 Uhr übermorgen.
export function ersterTagMitErinnerung(z) {
  return z.jetzt < ERINNERUNG_UM ? 1 : 2;
}

/* ---------- Auslastung ---------- */

// Minuten, in denen eine Person an einem Tag wirklich arbeitet (ohne Einwirkzeiten).
export function belegteMinuten(z, tag, personId) {
  let summe = 0;
  for (const t of z.termine) {
    if (t.tag !== tag || t.person !== personId) continue;
    for (const [a, b] of arbeitszeiten(t.leistung, t.start, t.dauer)) summe += b - a;
  }
  return summe;
}

// Belegte und verfügbare Minuten eines Tages. Wer an dem Tag Ferien hat, zählt auf beiden Seiten nicht mit:
// Bleiben bei dieser Person Termine stehen, meldet das der Hinweis über dem Kalender, nicht die Prozentzahl.
export function auslastung(z, tag) {
  let belegt = 0;
  let verfuegbar = 0;
  for (const p of TEAM) {
    const pt = personTag(z, p.id, tag);
    if (!pt.arbeitet) continue;
    belegt += belegteMinuten(z, tag, p.id);
    verfuegbar += pt.bis - pt.von - (pt.pause ? pt.pause[1] - pt.pause[0] : 0);
  }
  return { belegt, verfuegbar, anteil: verfuegbar > 0 ? belegt / verfuegbar : 0, anzahl: termineAm(z, tag).length };
}

/* ---------- Anfangszustand ---------- */

// Der Kalender zeigt vier Wochen: vom Montag dieser Woche bis zum Sonntag in drei Wochen.
// So liegen die 14 buchbaren Tage auch dann darin, wenn sie wegen Feiertagen später beginnen.
export function bereich(heute) {
  const wt = (heute.getDay() + 6) % 7;      // Montag = 0
  return { von: -wt, bis: -wt + 27 };
}

// An wie vielen der 14 Tage lässt sich eine Leistung online buchen? Zählt höchstens bis «genug».
export function buchbareTage(z, leistungId, wunsch = 'egal', genug = Infinity) {
  const f = buchungsfenster(z, leistungId);
  let n = 0;
  for (let tag = f.ab; tag <= f.bis && n < genug; tag++) if (freieZeiten(z, leistungId, wunsch, tag).length) n++;
  return n;
}

// Macht an einem Tag Platz für eine Leistung: Es weichen die Termine, von denen es am wenigsten braucht.
function raeume(z, leistungId, tag) {
  const l = leistung(leistungId);
  const leer = { ...z, termine: [] };
  let wenigste = null;
  for (const id of l.wer) {
    const pt = personTag(z, id, tag);
    if (!pt.arbeitet) continue;
    const tagesplan = termineAm(z, tag, id);
    for (let start = pt.von; start + l.dauer <= pt.bis; start += RASTER) {
      if (!pruefeZeit(leer, id, tag, start, leistungId).ok) continue;
      const weg = tagesplan.filter((t) => { const f = l.fahrt + leistung(t.leistung).fahrt; return t.start - f < start + l.dauer && t.start + t.dauer + f > start; });
      if (weg.length && (!wenigste || weg.length < wenigste.length)) wenigste = weg;
    }
  }
  if (wenigste) z.termine = z.termine.filter((t) => !wenigste.includes(t));
}

// Sicherheitsnetz für die Startdaten, damit niemand in der Demo in einer Sackgasse landet:
// Jede Leistung lässt sich an mindestens drei der 14 Tage buchen, und für die häufigste (STANDARD) gibt es an
// den ersten zwei offenen Tagen mindestens vier Zeiten zur Wahl (soweit der Tag noch reicht).
function schaffePlatz(z) {
  const f = buchungsfenster(z, STANDARD);
  let offene = 0;
  for (let tag = f.ab; tag <= f.bis && offene < 2; tag++) {
    if (!salonTag(z, tag).offen) continue;
    offene++;
    for (let i = 0; i < 3 && freieZeiten(z, STANDARD, 'egal', tag).length < 4; i++) raeume(z, STANDARD, tag);
  }
  for (const l of LEISTUNGEN) {
    const w = buchungsfenster(z, l.id);
    for (let tag = w.bis; tag >= w.ab && buchbareTage(z, l.id, 'egal', 3) < 3; tag--) {
      if (!freieZeiten(z, l.id, 'egal', tag).length) raeume(z, l.id, tag);
    }
  }
}

// Eine leere Ferienliste für den ganzen Betrieb («salon») und für jede Person im Team
export const leereFerien = () => Object.fromEntries(['salon', ...TEAM.map((p) => p.id)].map((id) => [id, []]));

export function startzustand(jetztDatum = new Date()) {
  const heute = new Date(jetztDatum.getFullYear(), jetztDatum.getMonth(), jetztDatum.getDate());
  const z = {
    heute,
    jetzt: jetztDatum.getHours() * 60 + jetztDatum.getMinutes(),
    termine: [],
    ferien: leereFerien(),
    erinnerung: true,
    pausen: [],
  };
  // Eine Person hat zum Start schon Ferien eingetragen: die letzte im Team, an ihren ersten zwei Arbeitstagen in
  // der zweiten Woche der Auswahl. So sieht man gleich, wie Ferien im Kalender und auf der Kundenseite aussehen.
  const f = buchungsfenster(z);
  const wer = TEAM[TEAM.length - 1].id;
  for (let tag = f.ab + 8; tag <= f.bis && z.ferien[wer].length < 2; tag++) {
    if (personTag(z, wer, tag).arbeitet) z.ferien[wer].push(tag);
  }
  const b = bereich(heute);
  z.termine = erzeugeStarttermine(b.von, b.bis, {
    personTag: (p, tag) => {
      const pt = personTag(z, p.id, tag);
      return pt.arbeitet ? pt : null;
    },
    istOffen: (tag) => salonTag(z, tag).offen,
    tagNummer: (tag) => {
      const d = datum(z, tag);
      return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);
    },
  });
  schaffePlatz(z);
  zaehler = 0;
  return z;
}
