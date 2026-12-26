// ausgaben.js
// Die vier Ausgaben des erfundenen Betriebs: Website, Aushang A4 (Tag oder Woche), Bildschirm im
// Lokal und Beitrag für soziale Medien. Jede Funktion baut aus dem Zustand ein Stück HTML.
// Alle Masse in den Ausgaben hängen an der Breite ihres Rahmens (CSS-Einheit cqw), darum
// lässt sich dasselbe HTML klein in der Leiste, im Raster, im Vollbild, am Fernseher und auf Papier zeigen.

import { WOCHENTAGE, WOCHENTAGE_KURZ } from './daten.js';
import {
  zustand, haus, artVon, tag, gangVon, gefuellt, istLeer, faden, wochentag, tagWort, titelVon, wiederOffen,
  wochentagVon, kalenderwoche, datumLang, datumKurz, wochenSpanne, uhrzeit, preisText, kennzWorte, herkunftText,
} from './zustand.js';

export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const marke = () => `<svg class="marke" viewBox="0 0 48 48" aria-hidden="true"><use href="#${haus().marke}"/></svg>`;

/* ---------- Schrift messen ---------- */

let stift = null;
const breiten = new Map();
/** Breite eines Textes in Geviert (em). schrift ist eine CSS-Angabe mit 100px. */
function breiteEm(text, schrift) {
  const k = `${schrift}|${text}`;
  if (!breiten.has(k)) {
    if (breiten.size > 800) breiten.clear();
    stift = stift || document.createElement('canvas').getContext('2d');
    stift.font = schrift;
    breiten.set(k, stift.measureText(text).width / 100 || 0.01);
  }
  return breiten.get(k);
}
/** Nach dem Laden der Schriften neu messen. */
export function vergissBreiten() { breiten.clear(); }

const grosseSchrift = () => `400 100px ${haus().schrift.gross}`;

/** Schriftgrad in --u für ein grosses Wort: so gross wie erlaubt, aber nie breiter als der Platz. */
function wortGrad(wort, hoechstens, frei) {
  const grad = Math.min(hoechstens * haus().schrift.faktor, frei / breiteEm(wort, grosseSchrift()));
  return `font-size:calc(var(--u) * ${grad.toFixed(2)})`;
}

/** Die Stücke, zwischen denen ein Name umbrechen darf: Wörter, und nach einem Bindestrich. Ohne Rückblick
    im Suchmuster: Den kennt Safari erst ab iOS 16.4, vorher bliebe die ganze Demo leer. */
const wortStuecke = (text) => text.trim().replace(/(\S-)(?=\S)/g, '$1 ').split(/\s+/).filter(Boolean);
const stueckBreite = (w) => breiteEm(w, haus().schrift.name) + haus().schrift.lauf * w.length;

/** Schriftgrad für einen Namen, der auf höchstens so viele Zeilen passen soll. Kein Wort wird
    getrennt: Ist das längste zu breit, wird die Schrift kleiner («Kalbsgeschnetzeltes»). */
function satzGrad(text, { hoechstens, mindestens, breite, zeilen }) {
  const b = wortStuecke(text).map(stueckBreite);
  const leer = stueckBreite(' ');
  const platz = breite * 0.985;                  // Reserve für Rundungen im Browser
  const zaehle = (grad) => {
    let n = 1, x = 0;
    b.forEach((w) => { const mit = x ? x + leer + w : w; if (x && mit * grad > platz) { n += 1; x = w; } else x = mit; });
    return n;
  };
  let grad = Math.min(hoechstens, platz / Math.max(...b));
  while (grad > mindestens && zaehle(grad) > zeilen) grad -= 0.1;
  return Math.max(grad, mindestens);
}

/** Schriftgrad für einen Namen in der grossen Schrift, der ein Feld füllen soll: so gross, dass er in Breite
    und Höhe passt, ohne dass ein Wort getrennt wird. zeile ist der Zeilenabstand im CSS. */
function feldGrad(text, { breite, hoehe, zeile, hoechstens }) {
  const laengstes = Math.max(...wortStuecke(text).map((w) => breiteEm(w, grosseSchrift())), 0.01);
  let grad = Math.min(hoechstens, (breite * 0.98) / laengstes);
  while (grad > 1.2 && feldZeilen(text, grad, breite) * grad * zeile > hoehe) grad -= 0.1;
  return grad;
}
/** Auf wie viele Zeilen ein Name in der grossen Schrift bei diesem Grad bricht. */
function feldZeilen(text, grad, breite) {
  const schrift = grosseSchrift();
  const leer = breiteEm('n n', schrift) - 2 * breiteEm('n', schrift);
  let n = 1, x = 0;
  wortStuecke(text).forEach((wort) => {
    const w = breiteEm(wort, schrift);
    const mit = x ? x + leer + w : w;
    if (x && mit * grad > breite * 0.98) { n += 1; x = w; } else x = mit;
  });
  return n;
}

/** Platz auf Blatt und Bildschirm in --u: ganze Zeile, Abstand, Schriftgrade [gross, klein] für den Preis. */
const PLATZ = {
  a4: { zeile: 82.8, abstand: 3,   preis: [7.2, 5.3], stempel: 23 },
  tv: { zeile: 61.8, abstand: 2.4, preis: [4.6, 3.5], stempel: 15 },
};
/** Grösster Schriftgrad in --u, bei dem das längste Wort noch ganz neben den Preis passt. */
function namenGrenze(g, ort, preis) {
  const p = PLATZ[ort], k = artVon(g.id).haupt ? 0 : 1;
  const rechts = g.aus ? p.stempel : preis ? breiteEm(preis, grosseSchrift()) * p.preis[k] * haus().schrift.preisFaktor : p.stempel * 0.6;
  const laengstes = Math.max(...wortStuecke(g.name).map(stueckBreite), 0.01);
  return (0.97 * (p.zeile - p.abstand - rechts)) / laengstes;
}

/* ---------- Bausteine ---------- */

/** Beilage hinter dem Namen: «… mit Rösti», «…, dazu Apfelmus», und kein zweites «mit» ohne Komma. */
function mitZusatz(g) {
  const name = g.name.trim(), z = g.zusatz.trim();
  if (!z) return name;
  const ohneKomma = /^(mit|an|auf|in|im|vom|aus|und)\s/i.test(z) && !(/^mit\s/i.test(z) && /\smit\s/i.test(name));
  return name + (ohneKomma ? ' ' : ', ') + z;
}
const kleinesWort = (g) => [herkunftText(g), ...kennzWorte(g)].filter(Boolean).map(esc).join(', ');

/** Wann es weitergeht, wenn ein Tag geschlossen ist. */
function wiederSatz(i = zustand.gewaehlt) {
  const d = wiederOffen(i);
  return d ? `Ab ${wochentagVon(d)}, ${datumLang(d)}, sind wir wieder für Sie da.` : 'Wir freuen uns auf Ihren nächsten Besuch.';
}

/** Ein Gericht, wie es auf Aushang und Bildschirm steht. */
function gangHtml(g, ort) {
  const preis = preisText(g.preis);
  const klein = kleinesWort(g);
  const rechts = g.aus
    ? `<p class="gang-stempel" data-k="${ort}-${g.id}-aus">ausverkauft</p>`
    : g.dabei ? '<p class="gang-dabei">inbegriffen</p>'
      : (preis ? `<p class="gang-preis" data-k="${ort}-${g.id}-preis">${preis}</p>` : '');
  return `
    <li class="gang gang--${g.id}${artVon(g.id).haupt ? ' gang--haupt' : ''}${g.aus ? ' ist-aus' : ''}" style="--wmax:${namenGrenze(g, ort, preis).toFixed(2)}">
      <p class="gang-art">${titelVon(g)}</p>
      <div class="gang-zeile">
        <p class="gang-name" data-k="${ort}-${g.id}-name">${esc(g.name.trim())}</p>
        ${rechts}
      </div>
      ${g.zusatz.trim() ? `<p class="gang-zusatz" data-k="${ort}-${g.id}-zusatz">${esc(g.zusatz.trim())}</p>` : ''}
      ${klein ? `<p class="gang-kennz" data-k="${ort}-${g.id}-kennz">${klein}</p>` : ''}
    </li>`;
}

/* ---------- 1 Website ---------- */

function webTag(t, i) {
  const istHeute = i === zustand.heute;
  const da = gefuellt(t);
  const zeig = da.find((g) => artVon(g.id).haupt) || da[0];
  const zeilen = da.map((g) => {
    const klein = kleinesWort(g);
    const rechts = g.aus ? '<span class="web-aus">ausverkauft</span>'
      : g.dabei ? '<span class="web-dabei">inbegriffen</span>'
        : `<span class="web-preis" data-k="web-${i}-${g.id}-preis">${preisText(g.preis)}</span>`;
    return `
      <li class="web-gang${g === zeig ? ' web-gang--zeig' : ''}${g.aus ? ' ist-aus' : ''}">
        <span class="web-text" data-k="web-${i}-${g.id}">
          <span class="web-name">${esc(g.name.trim())}</span>${g.zusatz.trim() ? ` <span class="web-zusatz">${esc(g.zusatz.trim())}</span>` : ''}${klein ? ` <span class="web-kennz">${klein}</span>` : ''}
        </span>
        ${rechts}
      </li>`;
  }).join('');
  const inhalt = t.geschlossen
    ? `<p class="web-zu" data-k="web-${i}-zu"><span>Geschlossen</span> ${esc(t.grund)}</p>`
    : istLeer(t) ? `<p class="web-folgt">${haus().worte.folgt}</p>` : `<ul class="web-gaenge">${zeilen}</ul>`;
  return `
    <li class="web-tag${istHeute ? ' ist-heute' : ''}${i === zustand.gewaehlt ? ' ist-gewaehlt' : ''}${istLeer(t) && !t.geschlossen ? ' ist-leer' : ''}" style="--faden:${faden(i).tief}">
      <div class="web-tag-kopf">
        <p class="web-wt">${WOCHENTAGE[i]}</p>
        <p class="web-datum">${datumLang(t.datum)}</p>
        ${istHeute ? '<p class="web-heute">Heute</p>' : ''}
      </div>
      ${inhalt}
    </li>`;
}

export function website() {
  const { betrieb: b, worte: w, id } = haus();
  const { stand } = zustand;             // zuletzt veröffentlicht, nicht zuletzt getippt
  return `
    <div class="web-fenster" data-haus="${id}">
      <p class="web-leiste" aria-hidden="true">${b.adresse}</p>
      <div class="web-seite">
        <div class="web-nav">
          <p class="web-haus">${marke()}<span>${b.voll}</span></p>
          <p class="web-links">${w.nav.map((n, i) => `<span${i ? '' : ' class="ist-hier"'}>${n}</span>`).join('')}</p>
          <span class="web-knopf">${w.navKnopf}</span>
        </div>
        <div class="web-kopf">
          <p class="web-titel">${w.titel}</p>
          <p class="web-unter">${zustand.naechsteWoche ? 'Nächste Woche' : 'Diese Woche'}, ${wochenSpanne()}<br>Montag bis Freitag von ${b.von} bis ${b.bis} Uhr</p>
        </div>
        <ol class="web-woche">${zustand.tage.map(webTag).join('')}</ol>
        <p class="web-stand"><b>${w.pflicht}</b><br>${w.fuss.join('. ')}. <span data-k="web-stand">Stand: ${datumLang(stand)}, ${uhrzeit(stand)}&nbsp;Uhr</span></p>
      </div>
    </div>`;
}

/* ---------- 2 Aushang A4 ---------- */

const blattKopf = (rechts) => {
  const { betrieb: b } = haus();
  return `
      <header class="a4-kopf">
        <p class="a4-haus">${marke()}<span><span class="a4-haus-art">${b.art}</span> ${b.name}</span></p>
        <p class="a4-was">${rechts}</p>
      </header>`;
};
const blattFuss = (geschlossen = false) => {
  const { betrieb: b, worte: w } = haus();
  const zeilen = [w.zeiten, `${b.strasse}, ${b.ort}, Telefon ${b.telefon}`];
  if (!geschlossen) zeilen.push(...w.fuss);
  return `
      <footer class="a4-fuss">
        <p class="a4-gruss">${geschlossen ? 'Bis bald!' : w.gruss}</p>
        <p class="a4-angaben">${geschlossen ? '' : `<b>${w.pflicht}</b><br>`}${zeilen.join('<br>')}</p>
      </footer>`;
};

export function aushang() {
  const t = tag();
  const liste = gefuellt(t);
  const h = haus();
  // Je mehr Gerichte, desto kleiner der Wochentag: Zuerst kommt das Essen.
  const grad = t.geschlossen || liste.length < 3 ? 27 : liste.length === 3 ? 23 : 20;
  const mitte = t.geschlossen
    ? `<div class="a4-zu" data-k="a4-zu">
         <p class="a4-zu-wort" style="${wortGrad('Geschlossen', 19, 82)}">Geschlossen</p>
         <p class="a4-zu-grund">${esc(t.grund)}</p>
         <p class="a4-zu-wieder">${wiederSatz()}</p>
       </div>`
    : liste.length
      ? `<ul class="a4-liste">${liste.map((g) => gangHtml(g, 'a4')).join('')}</ul>`
      : `<div class="a4-leer"><p>${h.worte.folgt}</p><p class="a4-leer-klein">Sobald du etwas eintippst, steht es hier.</p></div>`;
  return `
    <div class="a4-blatt" data-haus="${h.id}" style="--faden:${faden().tief}">
      <div class="webkante"></div>
      ${blattKopf(h.worte.titel)}
      <div class="a4-tag">
        <p class="a4-wochentag" style="${wortGrad(wochentag(), grad, 82)}">${wochentag()}</p>
        <p class="a4-datum">${datumLang(t.datum, true)}</p>
      </div>
      ${mitte}
      ${blattFuss(t.geschlossen)}
    </div>`;
}

const WB_SPALTE = 16.4;   // Breite der Spalte mit dem Wochentag in --u

/** Die ganze Woche auf einem Blatt. Der Streifen trägt die Farben der fünf Tage. */
export function wochenblatt() {
  const h = haus();
  const streifen = h.faeden.map((f, i) => `${f.tief} ${i * 20}% ${(i + 1) * 20}%`).join(', ');
  // Alle fünf Wochentage gleich gross. --wt-max hält den längsten in seiner Spalte, auch wenn --skala eine
  // kurze Woche grösser setzt: Sonst stösst «Donnerstag» in der breiten Schrift der Bäckerei ans Gericht.
  const grenze = WB_SPALTE / Math.max(...WOCHENTAGE.map((w) => breiteEm(w, grosseSchrift())));
  const tage = zustand.tage.map((t, i) => {
    const zeilen = gefuellt(t).map((g) => {
      const klein = kleinesWort(g);
      const rechts = g.aus ? '<span class="wb-aus">ausverkauft</span>'
        : g.dabei ? '<span class="wb-dabei">inbegriffen</span>' : `<span class="wb-preis">${preisText(g.preis)}</span>`;
      return `
        <li class="wb-gang${artVon(g.id).haupt ? ' wb-gang--haupt' : ''}${g.aus ? ' ist-aus' : ''}">
          <span class="wb-text" data-k="wb-${i}-${g.id}"><b>${esc(g.name.trim())}</b>${g.zusatz.trim() ? ` ${esc(g.zusatz.trim())}` : ''}${klein ? ` <i>${klein}</i>` : ''}</span>
          ${rechts}
        </li>`;
    }).join('');
    const inhalt = t.geschlossen ? `<p class="wb-zu"><span>Geschlossen</span> ${esc(t.grund)}</p>`
      : zeilen ? `<ul class="wb-gaenge">${zeilen}</ul>` : `<p class="wb-folgt">${h.worte.folgt}</p>`;
    return `
      <li class="wb-tag" style="--faden:${faden(i).tief}">
        <div class="wb-kopf"><p class="wb-wt">${WOCHENTAGE[i]}</p><p class="wb-datum">${datumLang(t.datum)}</p></div>
        ${inhalt}
      </li>`;
  }).join('');
  return `
    <div class="a4-blatt a4-blatt--woche" data-haus="${h.id}" style="--faden:${h.faeden[0].tief};--streifen:linear-gradient(90deg, ${streifen})">
      <div class="webkante"></div>
      ${blattKopf(`Woche ${kalenderwoche()}`)}
      <div class="a4-tag">
        <p class="a4-wochentag" style="${wortGrad(h.worte.titel, 15, 56)}">${h.worte.titel}</p>
        <p class="a4-datum">${wochenSpanne(true)}</p>
      </div>
      <ol class="wb-woche" style="--wb-spalte:${WB_SPALTE};--wt:${(5.4 * h.schrift.faktor).toFixed(2)};--wt-max:${grenze.toFixed(2)}">${tage}</ol>
      ${blattFuss()}
    </div>`;
}

/* ---------- 3 Bildschirm im Lokal ----------
   In der Karte steht die erste Seite, das Menü. Im Vollbild und im eigenen Fenster (lokal.js) lösen sich drei
   Seiten ab: das Menü, ein Gericht über den ganzen Schirm und die Woche. */

const uhr = () => `<p class="tv-uhr">${uhrzeit(new Date())}</p>`;

export function bildschirm() {
  const t = tag();
  const h = haus();
  const liste = gefuellt(t);
  const wort = tagWort();
  const mitte = t.geschlossen
    ? `<div class="tv-zu" data-k="tv-zu">
         <p class="tv-zu-wort" style="${wortGrad('Geschlossen', 13, 60)}">Geschlossen</p>
         <p class="tv-zu-grund">${esc(t.grund)}</p>
         <p class="tv-zu-wieder">${wiederSatz()}</p>
       </div>`
    : liste.length
      ? `<ul class="tv-liste">${liste.map((g) => gangHtml(g, 'tv')).join('')}</ul>`
      : `<div class="tv-leer"><p>${h.worte.folgt}</p></div>`;
  return `
    <div class="tv-bild" data-haus="${h.id}" style="--faden:${faden().hell}">
      <div class="tv-links">
        <p class="tv-haus">${marke()}<span>${h.betrieb.voll}</span></p>
        <div class="tv-tag">
          <p class="tv-wort" style="${wortGrad(wort, 14.4, 24.4)}">${wort}</p>
          <p class="tv-datum">${wochentag()}, ${datumLang(t.datum)}</p>
        </div>
        <div class="tv-unten">
          <div class="webkante"></div>
          <p class="tv-gruss">${t.geschlossen ? 'Bis bald!' : h.worte.gruss}</p>
        </div>
      </div>
      <div class="tv-rechts">
        <div class="tv-kopf">
          <p class="tv-was">${h.worte.titel}</p>
          <p class="tv-zeit">${h.betrieb.von} bis ${h.betrieb.bis} Uhr</p>
          ${uhr()}
        </div>
        ${mitte}
      </div>
    </div>`;
}

const seitenKopf = (rechts) => `
      <div class="ts-kopf">
        <p class="tv-haus">${marke()}<span>${haus().betrieb.voll}</span></p>
        <p class="tv-zeit">${rechts}</p>
        ${uhr()}
      </div>`;

/** Ein Gericht über den ganzen Schirm, in der Farbe des Tages. Der Name ist das Bild. */
function tvGericht(t, g) {
  const h = haus();
  const preis = preisText(g.preis);
  const klein = kleinesWort(g);
  const zweites = h.kern.map((id) => gangVon(t, id)).find((x) => x !== g && x.name.trim() && !x.aus);
  const grad = feldGrad(g.name, { breite: 91.5, hoehe: 23.4, zeile: 0.94, hoechstens: 22 * h.schrift.faktor });
  const auch = zweites && `${titelVon(zweites)}: <b>${esc(zweites.name.trim())}</b> ${preisText(zweites.preis)}`;
  return `
    <div class="tv-seite tv-gericht" data-haus="${h.id}" style="--faden:${faden().tief}">
      ${seitenKopf(`${tagWort()}, ${h.betrieb.von} bis ${h.betrieb.bis} Uhr`)}
      <div class="tg-mitte">
        <p class="tg-art">${titelVon(g)}</p>
        <p class="tg-name" style="font-size:calc(var(--u) * var(--skala) * ${grad.toFixed(2)})" data-k="tg-name">${esc(g.name.trim())}</p>
      </div>
      <div class="tg-fuss">
        <div>
          ${g.zusatz.trim() ? `<p class="tg-zusatz" data-k="tg-zusatz">${esc(g.zusatz.trim())}</p>` : ''}
          <p class="tg-klein">${[klein, auch].filter(Boolean).join('<br>')}</p>
        </div>
        ${preis ? `<p class="tg-preis" data-k="tg-preis"><span>CHF</span>${preis}</p>` : ''}
      </div>
      <div class="webkante"></div>
    </div>`;
}

/** Die Woche als fünf Bahnen, jede in der Farbe ihres Tages. Der gezeigte Tag leuchtet, Vergangenes tritt zurück. */
function tvWoche() {
  const h = haus();
  const schrift = grosseSchrift();
  const breite = 16.6;                                      // Platz für Text in einer Bahn, in --u
  const wtGrad = Math.min(4.7 * h.schrift.faktor, breite / Math.max(...WOCHENTAGE.map((w) => breiteEm(w, schrift))));
  // Alle Namen derselben Zeile gleich gross: So wirkt es gesetzt und nicht gewürfelt.
  const auswahl = zustand.tage.map((t) => (t.geschlossen ? [] : h.kern.map((id) => gangVon(t, id)).filter((g) => g.name.trim() && !g.aus)
    .sort((a, b) => !!artVon(b.id).haupt - !!artVon(a.id).haupt).slice(0, h.wocheGerichte)));
  const grad = (k, hoehe, hoechstens) => Math.min(hoechstens * h.schrift.faktor,
    ...auswahl.map((liste) => (liste[k] ? feldGrad(liste[k].name, { breite, hoehe, zeile: 1.04, hoechstens: 99 }) : 99)));
  const grade = [grad(0, 11.5, 3.6)];
  for (let k = 1; k < h.wocheGerichte; k++) grade.push(grad(k, 14 / (h.wocheGerichte - 1), 2.7));
  const klein = Math.min(...grade.slice(1), 99);
  // Jede Zeile bekommt in allen Bahnen gleich viel Platz: So stehen Preise und Linien auf einer Höhe.
  const zeilen = grade.map((g0, k) => Math.max(1, ...auswahl.map((liste) => (liste[k] ? feldZeilen(liste[k].name, k ? klein : g0, breite) : 1))));
  const bahnen = zustand.tage.map((t, i) => {
    const liste = auswahl[i];
    const gewaehlt = i === zustand.gewaehlt;
    const vorbei = zustand.heute >= 0 && i < zustand.heute && !gewaehlt;
    const gerichte = liste.map((g, k) => `
          <li class="tw-gang${k ? '' : ' tw-gang--haupt'}">
            <p class="tw-art">${titelVon(g)}</p>
            <p class="tw-name" style="font-size:calc(var(--u) * var(--skala) * ${(k ? klein : grade[0]).toFixed(2)});min-height:calc(${zeilen[k]} * 1.04em)" data-k="tw-${i}-${g.id}">${esc(g.name.trim())}</p>
            <p class="tw-preis">${preisText(g.preis)}</p>
          </li>`).join('');
    const inhalt = t.geschlossen ? `<p class="tw-zu">Geschlossen</p><p class="tw-grund">${esc(t.grund)}</p>`
      : gerichte ? `<ul class="tw-gaenge">${gerichte}</ul>`
        : `<p class="tw-folgt">${istLeer(t) ? h.worte.folgt : 'Ausverkauft'}</p>`;
    return `
        <li class="tw-bahn${gewaehlt ? ' ist-gewaehlt' : ''}${vorbei ? ' ist-vorbei' : ''}${t.geschlossen ? ' ist-zu' : ''}" style="--faden:${faden(i).tief};--hell:${faden(i).hell}">
          <p class="tw-wt" style="font-size:calc(var(--u) * ${wtGrad.toFixed(2)})">${WOCHENTAGE[i]}</p>
          <p class="tw-datum">${i === zustand.heute ? 'Heute' : datumLang(t.datum)}</p>
          ${inhalt}
        </li>`;
  }).join('');
  return `
    <div class="tv-seite tv-woche" data-haus="${h.id}" style="--faden:${faden().hell}">
      ${seitenKopf(`${zustand.naechsteWoche ? 'Nächste Woche' : 'Diese Woche'}, ${h.betrieb.von} bis ${h.betrieb.bis} Uhr`)}
      <ol class="tw-bahnen">${bahnen}</ol>
    </div>`;
}

/** Die Seiten, die sich am Bildschirm im Lokal ablösen. Ist zu oder noch nichts eingetippt, fehlt das grosse Gericht. */
export function tvSeiten() {
  const t = tag();
  const g = t.geschlossen ? null : bildGericht(t);
  return [
    { id: 'menue', titel: haus().worte.karte, dauer: 8000, html: bildschirm() },
    g && { id: 'gericht', titel: titelVon(g), dauer: 6000, html: tvGericht(t, g) },
    { id: 'woche', titel: 'Woche', dauer: 9000, html: tvWoche() },
  ].filter(Boolean);
}

/* ---------- 4 Beitrag für soziale Medien ---------- */

/** Das Gericht fürs Bild: der Hauptgang. Ist er ausverkauft, das nächste vollwertige Gericht
    (bei der Wirtschaft das vegetarische), erst zuletzt Suppe oder Dessert. */
function bildGericht(t) {
  const da = gefuellt(t).filter((g) => !g.aus);
  return da.find((g) => artVon(g.id).haupt) || da.find((g) => haus().kern.includes(g.id)) || da[0] || null;
}

/** Was im Bild steht: Gericht, geschlossen, ausverkauft oder noch nichts. */
function bildInhalt(t) {
  if (t.geschlossen) return { name: 'Geschlossen', zusatz: t.grund, klein: wiederSatz() };
  const g = bildGericht(t);
  if (g) return { gericht: g, art: titelVon(g), name: g.name.trim(), zusatz: g.zusatz.trim(), preis: preisText(g.preis) };
  if (!istLeer(t)) return { name: 'Ausverkauft', zusatz: 'Danke für Ihren Besuch.' };
  return { name: haus().worte.folgt, leer: true };
}

export function beitragBild() {
  const t = tag();
  const i = zustand.gewaehlt;
  const h = haus();
  const s = bildInhalt(t);
  // Unten rechts das zweite vollwertige Gericht, sonst der Satz zum Wiederöffnen.
  const zweites = s.gericht && h.kern.map((id) => gangVon(t, id)).find((g) => g !== s.gericht && g.name.trim() && !g.aus);
  const unten = zweites ? `${titelVon(zweites)}: ${esc(zweites.name.trim())}` : s.klein || '';
  const wort = tagWort();
  const breite = s.preis ? 61 : 86;
  const grad = satzGrad(s.name, { hoechstens: s.gericht || s.leer ? 6.9 : 13, mindestens: 3.6, breite, zeilen: s.gericht || s.leer ? 3 : 1 });
  return `
    <div class="post-bild" data-haus="${h.id}" style="--faden:${faden().tief}">
      <div class="post-kopf">
        <p class="post-was">${h.worte.titel}</p>
        <p class="post-datum">${WOCHENTAGE_KURZ[i]}, ${datumKurz(t.datum)}</p>
      </div>
      <p class="post-tag" style="${wortGrad(wort, 33, 85)}">${wort}</p>
      <div class="post-gericht" style="padding-right:calc(var(--u) * ${86 - breite})">
        ${s.art ? `<p class="post-art">${s.art}</p>` : ''}
        <p class="post-name${s.leer ? ' post-name--leer' : ''}" style="font-size:calc(var(--u) * ${grad.toFixed(2)})" data-k="post-name">${esc(s.name)}</p>
        ${s.zusatz ? `<p class="post-zusatz" data-k="post-zusatz">${esc(s.zusatz)}</p>` : ''}
      </div>
      ${s.preis ? `<p class="post-preis" data-k="post-preis"><span>CHF</span>${s.preis}</p>` : ''}
      <div class="post-fuss">
        <p class="post-haus">${marke()}<span>${h.betrieb.voll}<br>${h.betrieb.ort}</span></p>
        ${unten ? `<p class="post-auch" data-k="post-auch">${unten}</p>` : ''}
      </div>
      <div class="webkante"></div>
    </div>`;
}

/** Der Text zum Beitrag, als reiner Text zum Kopieren. Ausverkauftes steht nicht drin. */
export function beitragText() {
  const t = tag();
  const { worte: w } = haus();
  const wort = tagWort();
  const nah = wort === 'Heute' || wort === 'Morgen';
  const datum = `${wochentag()}, ${datumLang(t.datum)}`;
  if (t.geschlossen) {
    return [`Am ${datum}, ${w.beitragZu}${t.grund.trim() ? ` (${t.grund.trim()})` : ''}. ${wiederSatz()}`, '', w.hashtags].join('\n');
  }
  if (istLeer(t)) return '';
  const da = gefuellt(t).filter((g) => !g.aus);
  if (!da.length) {
    return [`${wort === 'Heute' ? 'Heute ist' : `Für ${wochentag()} ist`} alles ausverkauft. Danke für Ihren Besuch.`, '', w.hashtags].join('\n');
  }
  const anfang = nah ? `${wort} ${w.beitragOrt} (${datum}):` : `Am ${datum}, ${w.beitragOrt}:`;
  const zeilen = da.map((g) => {
    const preis = preisText(g.preis);
    const klein = [herkunftText(g), ...kennzWorte(g)].filter(Boolean).join(', ');
    const kosten = g.dabei ? ', inbegriffen' : preis ? `, CHF\u00a0${preis}` : '';
    return `${titelVon(g)}: ${mitZusatz(g)}${klein ? ` (${klein})` : ''}${kosten}`;
  });
  return [anfang, '', ...zeilen, '', w.beitragSchluss, '', w.hashtags].join('\n');
}

/* ---------- Zeichnen ---------- */

const $ = (id) => document.getElementById(id);

const STUECKE = {
  website,
  aushang: () => (zustand.blatt === 'woche' ? wochenblatt() : aushang()),
  bildschirm,
  beitrag: beitragBild,
};
export const NAMEN = Object.keys(STUECKE);

/** Wie stark die Schrift wachsen darf, wenn wenig auf der Karte steht. */
const HOECHSTENS = { aushang: 1.12, bildschirm: 1.2 };

/** Passt die Schrift einer Liste an ihr Feld an: kleiner bei langen Menüs, etwas grösser bei kurzen.
    Gemessen wird am unsichtbaren Musterstück: Dort dehnen sich die Zeilen nicht, ihre Summe ist
    der Bedarf. */
const letzteSkala = {};
function skalaFuer(name, html) {
  const muster = $(`mass-${name}`);
  if (!muster) return 1;
  // Beim Drucken ist das Musterstück ausgeblendet und hat keine Masse: Dann gilt der letzte Wert.
  if (muster.offsetWidth) letzteSkala[name] = missSkala(name, muster, html);
  return letzteSkala[name] || 1;
}
function missSkala(name, muster, html) {
  muster.innerHTML = html;
  const blatt = muster.firstElementChild;
  const liste = muster.querySelector('.a4-liste, .wb-woche, .tv-liste');
  if (!liste) return 1;
  const platz = liste.clientHeight * 0.985;
  const namen = [...muster.querySelectorAll('.gang-name')];
  const zeilen = () => namen.map((el) => Math.round(el.offsetHeight / parseFloat(getComputedStyle(el).lineHeight)));
  const setze1 = (s) => blatt.style.setProperty('--skala', s.toFixed(3));
  setze1(1);
  const zeilenNormal = zeilen();
  const passt = (s) => {
    setze1(s);
    if ([...liste.children].reduce((summe, li) => summe + li.getBoundingClientRect().height, 0) > platz) return false;
    // Grösser nur, solange deswegen kein Name auf eine weitere Zeile rutscht.
    return s <= 1 || zeilen().every((n, i) => n <= zeilenNormal[i]);
  };
  const { [name]: hoechstens = 1 } = HOECHSTENS;
  if (passt(hoechstens)) return hoechstens;
  // In wenigen Schritten eingrenzen, damit nicht jeder Tastendruck zwanzigmal rechnet.
  let gut = 0.5, schlecht = hoechstens;
  for (let n = 0; n < 5; n++) {
    const mitte = (gut + schlecht) / 2;
    if (passt(mitte)) gut = mitte; else schlecht = mitte;
  }
  return gut;
}

const vorher = new WeakMap();   // Rahmen -> { Schlüssel: Text } vom letzten Zeichnen, für das Aufleuchten

/** Setzt HTML in einen Rahmen. Mit blitz leuchtet kurz auf, was sich im Text geändert hat, und der Stempel
    «ausverkauft» fällt, wenn er neu ist. */
function setze(rahmen, html, skala, blitz) {
  if (!rahmen) return;
  const alt = vorher.get(rahmen) || {};
  const neu = {};
  rahmen.innerHTML = html;
  rahmen.firstElementChild.style.setProperty('--skala', skala.toFixed(3));
  rahmen.querySelectorAll('[data-k]').forEach((el) => {
    const { k } = el.dataset;
    const text = el.textContent;
    if (blitz && el.classList.contains('gang-stempel')) { if (!(k in alt)) el.classList.add('faellt'); }
    else if (blitz && k in alt && alt[k] !== text) el.classList.add('frisch');
    neu[k] = text;
  });
  vorher.set(rahmen, neu);
}

/** Eine Bildschirmseite in einen Rahmen im Vollbild setzen. Das Menü passt seine Schrift am Musterstück an. Die
    anderen zwei werden in kleinen Schritten enger gesetzt, bis auch lange Namen Platz haben. Gemessen wird ohne
    getBoundingClientRect: Am Handy hochkant liegt der Schirm quer. */
export function setzeSeite(rahmen, seite, blitz = false) {
  if (seite.id === 'menue') { setze(rahmen, seite.html, skalaFuer('bildschirm', seite.html), blitz); return; }
  setze(rahmen, seite.html, 1, blitz);
  const blatt = rahmen.firstElementChild;
  const kaesten = [...blatt.querySelectorAll('.tg-mitte, .tw-bahn')];
  const passt = () => kaesten.every((k) => {
    const letztes = k.lastElementChild;
    return letztes.offsetTop + letztes.offsetHeight - k.firstElementChild.offsetTop <= k.clientHeight - parseFloat(getComputedStyle(k).paddingBlockStart) * 2 + 2;
  });
  for (let s = 0.95; s > 0.5 && !passt(); s -= 0.05) blatt.style.setProperty('--skala', s.toFixed(2));
}

/** Die Uhren am Bildschirm nachstellen, ohne neu zu zeichnen. */
export function stelleUhren() {
  const jetzt = uhrzeit(new Date());
  document.querySelectorAll('.tv-uhr').forEach((el) => { if (el.textContent !== jetzt) el.textContent = jetzt; });
}

/** Zeichnet einzelne Stücke. Jedes geht in alle Rahmen, die auf der Seite dafür stehen:
    x-… in den Karten, m-… in der Leiste am Handy, a-… im Abschnitt «anderer Betrieb». */
export function zeichne(namen, { vor = ['x', 'm'], blitz = false } = {}) {
  namen.forEach((name) => {
    const rahmen = vor.map((v) => $(`${v}-${name}`)).filter(Boolean);
    if (!rahmen.length) return;
    const html = STUECKE[name]();
    const skala = skalaFuer(name, html);
    rahmen.forEach((r) => setze(r, html, skala, blitz));
  });
}

/** Der Bogen für den Drucker entsteht erst, wenn gedruckt wird. */
export function zeichneDruckbogen() {
  const html = STUECKE.aushang();
  setze($('druckbogen'), html, skalaFuer('aushang', html), false);
}
/** An einem leeren Tag gibt es nichts zu drucken. Ein geschlossener Tag gibt ein gutes Plakat. */
export const kannDrucken = () => (zustand.blatt === 'woche'
  ? zustand.tage.some((t) => t.geschlossen || !istLeer(t))
  : tag().geschlossen || !istLeer(tag()));
