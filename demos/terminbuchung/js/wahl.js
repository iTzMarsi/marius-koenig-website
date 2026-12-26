// wahl.js
// Tages- und Zeitwahl. Dieselben zwei Bausteine braucht es auf der Kundenseite (buchen, verschieben)
// und im Kalender des Salons (Termin verschieben, Ferien eintragen). Hier entsteht nur das HTML,
// die Klicks verarbeitet die jeweilige Seite über data-akt.

import { TAGE_VORAUS } from './daten.js';
import * as L from './logik.js';

export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// 14 Tage in zwei Zeilen, ab dem Tag «ab».
//   akt, fk  data-akt der Knöpfe und Vorsilbe für den Fokus
//   name     Beschriftung der Gruppe für Screenreader
//   knopf(tag) liefert { status, gewaehlt, gesperrt, sagt }
//     status: 'frei' (fett) oder anderes (durchgestrichen), sagt: Zusatz für Screenreader
export function tageswahl(z, { ab, akt, fk, name, knopf }) {
  const tage = Array.from({ length: TAGE_VORAUS }, (_, i) => ab + i);
  const kopf = tage.slice(0, 7).map((tag) => `<span>${L.WOCHENTAGE_KURZ[L.datum(z, tag).getDay()]}</span>`).join('');
  const angaben = tage.map((tag) => ({ tag, ...knopf(tag) }));
  // Mit der Tabulatortaste erreicht man einen Tag, mit den Pfeiltasten die anderen (siehe pfeiltasten).
  const halt = (angaben.find((a) => a.gewaehlt) || angaben.find((a) => !a.gesperrt) || angaben[0]).tag;
  const knoepfe = angaben.map(({ tag, status, gewaehlt, gesperrt, sagt }, i) => {
    const d = L.datum(z, tag);
    const klein = tag === 0 ? 'heute' : i === 0 || d.getDate() === 1 ? L.MONATE_KURZ[d.getMonth()] : '';
    return `<button type="button" class="tagknopf ist-${status} ${gewaehlt ? 'ist-gewaehlt' : ''}" data-akt="${akt}" data-tag="${tag}" data-fk="${fk}-${tag}" tabindex="${tag === halt ? 0 : -1}" aria-pressed="${Boolean(gewaehlt)}" aria-label="${esc(L.tagLang(z, tag) + (tag === 0 ? ', heute' : '') + (sagt ? ', ' + sagt : ''))}" ${gesperrt ? 'disabled' : ''}><span class="tk-zahl">${d.getDate()}</span><span class="tk-klein">${klein}</span></button>`;
  }).join('');
  return `
    <div class="tage" role="group" aria-label="${esc(name)}">
      <div class="tage-kopf" aria-hidden="true">${kopf}</div>
      <div class="tage-raster">${knoepfe}</div>
    </div>`;
}

// Freie Zeiten als Raster: eine Zeile je Stunde, vier feste Spalten für die Viertelstunden.
// Was nicht frei ist, bleibt eine graue Lücke.
export function zeitenraster(frei, { gewaehlt, akt, fk }) {
  const stunden = [...new Set(frei.map((f) => Math.floor(f.zeit / 60)))];
  const feld = (zeit) => (frei.some((f) => f.zeit === zeit)
    ? `<button type="button" class="zeit ${gewaehlt === zeit ? 'ist-gewaehlt' : ''}" data-akt="${akt}" data-zeit="${zeit}" data-fk="${fk}-${zeit}" ${gewaehlt === zeit ? 'aria-pressed="true"' : ''} aria-label="${L.uhr(zeit)} Uhr">${L.uhr(zeit)}</button>`
    : '<span class="zeit-leer"></span>');
  return `<div class="zeiten" role="group" aria-label="Freie Zeiten">${stunden.map((h) => [0, 15, 30, 45].map((m) => feld(h * 60 + m)).join('')).join('')}</div>`;
}

// Pfeiltasten in der Tageswahl: links und rechts einen Tag, hoch und runter eine Woche.
export function pfeiltasten(wurzel) {
  wurzel.addEventListener('keydown', (e) => {
    const um = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
    const von = um && e.target.closest('.tagknopf');
    if (!von) return;
    e.preventDefault();
    const alle = [...von.closest('.tage-raster').querySelectorAll('.tagknopf')];
    let i = alle.indexOf(von) + um;
    while (alle[i] && alle[i].disabled) i += um;
    if (!alle[i]) return;
    alle.forEach((k) => { k.tabIndex = -1; });
    alle[i].tabIndex = 0;
    alle[i].focus();
  });
}
