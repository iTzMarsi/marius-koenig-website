// ansichten.js
// Baut aus dem berechneten Modell das HTML der einzelnen Stücke: E-Mail, Angaben-Karte,
// Kalkulation, Offert-Dokument, Kalender, Vorschläge, Prüfliste und Antwort-Entwurf.
// Jede Funktion gibt einen HTML-Text zurück. Hier wird nichts gerechnet.

import { BEISPIELE, BETRIEB, FELDER, POSTFACH_REST, MWST_SATZ, KALENDER_WOCHEN } from './daten.js';
import { betrag, datumLang, kalenderwoche, arbeitstage, arbeitstageDativ, fuelle, MONATE, GRENZEN } from './rechnen.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ---------- kleine Bausteine ----------

export const ZEICHEN = {
  haken: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8.5l3.2 3.2L13 4.8" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  brief: '<svg viewBox="0 0 20 16" aria-hidden="true"><rect x="1.2" y="1.2" width="17.6" height="13.6" rx="2.6" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M2.4 3.4L10 9l7.6-5.6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  klammer: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10.6 4.2L5.4 9.4a1.7 1.7 0 0 0 2.4 2.4l5-5a3 3 0 0 0-4.3-4.3L3.3 7.7a4.4 4.4 0 0 0 6.2 6.2l3.8-3.8" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  schloss: '<svg viewBox="0 0 20 22" aria-hidden="true"><rect x="2.5" y="9.5" width="15" height="10.5" rx="2.8" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M6 9.5V6.6a4 4 0 0 1 8 0v2.9" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
  telefon: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4.2 1.8h2l1 3-1.5 1.1a8 8 0 0 0 4.4 4.4L11.2 8.8l3 1v2a2 2 0 0 1-2.2 2A11 11 0 0 1 2.2 4a2 2 0 0 1 2-2.2z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>',
  lupe: '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="6.8" cy="6.8" r="4.8" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M10.5 10.5l3.8 3.8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  frage: '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.6" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M6.2 6.3a1.9 1.9 0 1 1 2.7 1.8c-.6.3-.9.7-.9 1.3" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><circle cx="8" cy="11.6" r=".95" fill="currentColor"/></svg>',
};

// Das Zeichen des erfundenen Betriebs: zwei Farbmuster, Kalk und Kreide.
export function marke() {
  return '<svg class="marke" viewBox="0 0 44 44" aria-hidden="true">'
    + '<rect x="2" y="9" width="24" height="31" rx="3.5" fill="#14505a"/>'
    + '<rect x="16" y="4" width="24" height="31" rx="3.5" fill="#f6f1e4" stroke="#14505a" stroke-width="2"/>'
    + '<rect x="20.5" y="26.5" width="15" height="2.6" rx="1.3" fill="#14505a" opacity=".55"/>'
    + '</svg>';
}

function klebeband(text, zusatz = '') {
  return `<span class="band ${zusatz}">${esc(text)}</span>`;
}

// Heisst das Dokument «Offerte» oder «Richtofferte»?
const artVon = (b) => (b.richt ? 'Richtofferte' : 'Offerte');

// Zahlenfeld mit Minus und Plus. «ort» macht die id eindeutig (das Feld gibt es an zwei Stationen).
// Ein Textfeld, damit «13,50» und «1'200» gehen. In der Zeile darunter meldet app.js, wenn eine Zahl nicht möglich ist.
export function zahlenfeld(feld, ort, wert) {
  const name = feld === 'flaeche' ? 'Fläche' : 'Ansatz';
  const einheit = feld === 'flaeche' ? 'm²' : 'CHF pro m²';
  const anzeige = feld === 'flaeche' ? String(wert) : wert.toFixed(2);
  return `<div class="zahl" data-zahl="${feld}">`
    + `<button type="button" class="zahl-knopf" data-schritt="-1" aria-label="${name} verkleinern"><span aria-hidden="true">−</span></button>`
    + `<span class="zahl-feld"><input type="text" id="ein-${feld}-${ort}" data-eingabe="${feld}" inputmode="decimal" autocomplete="off" `
    + `value="${anzeige}" aria-describedby="ein-${feld}-${ort}-e ein-${feld}-${ort}-g">`
    + `<span class="zahl-einheit" id="ein-${feld}-${ort}-e">${einheit}</span></span>`
    + `<button type="button" class="zahl-knopf" data-schritt="1" aria-label="${name} vergrössern"><span aria-hidden="true">+</span></button>`
    + '</div>'
    + `<p class="zahl-grenze" id="ein-${feld}-${ort}-g" data-grenze="${feld}" hidden></p>`;
}
// «Möglich sind 10 bis 900 m². Gerechnet wird weiter mit 240 m².»
export function grenzeText(feld, wert) {
  const g = GRENZEN[feld];
  return feld === 'flaeche'
    ? `Möglich sind ${g.min} bis ${g.max} m². Gerechnet wird weiter mit ${wert} m².`
    : `Möglich sind CHF ${g.min} bis ${g.max} pro m². Gerechnet wird weiter mit CHF ${betrag(wert)}.`;
}

// ---------- Auftakt: Anfrage und Ergebnis nebeneinander, mit Fäden verbunden ----------

// Welche Stelle links zu welcher Stelle auf dem Blatt gehört, in der Reihenfolge, in der sie erscheinen.
//   feld   Farbe wie an Station 2 (preis und plan sind die Unterlagen des Betriebs, nicht die E-Mail)
//   von    die wievielte markierte Stelle der E-Mail (ab 0) oder die Karte darunter
//   nach   Stelle auf dem Blatt, teil: der Teil des Blatts, der damit erscheint (data-a in dokument())
// Gilt für die Anfrage «fassade». Ändert sich deren Text in daten.js, hier die Nummern prüfen.
export const FAEDEN = [
  { feld: 'kontakt', von: 8, nach: '.bl-kunde', teil: 2 },
  { feld: 'objekt', von: 1, nach: '.bl-betreff', teil: 3 },
  { feld: 'arbeit', von: 2, nach: 'tbody tr:nth-child(1) .c-text', teil: 4 },
  { feld: 'flaeche', von: 3, nach: 'tbody tr:nth-child(1) .c-menge' },
  { feld: 'arbeit', von: 4, nach: 'tbody tr:nth-child(2) .c-text' },
  { feld: 'preis', karte: true, nach: 'tbody tr:nth-child(1) .c-ansatz', teil: 5 },
  { feld: 'termin', von: 6, nach: '.ba-schritte li:last-child', teil: 6 },
  { feld: 'plan', karte: true, nach: '.ba-schritte li:last-child', teil: 7 },
];

export function auftaktBild(b, m) {
  const knopf = (was, text) => `<button type="button" class="ab-auf" data-oeffne="${was}">${ZEICHEN.lupe}<span>${text}</span></button>`;
  const f = m.fenster[0];
  const karte = (feld, was, wert) => `<p class="ab-karte an t-${feld}" data-f="${feld}"><span>${was}</span><strong>${wert}</strong></p>`;
  return '<svg class="ab-faeden" aria-hidden="true">' + FAEDEN.map((x) => `<g class="fd t-${x.feld} an" data-f="${x.feld}"><path pathLength="1"/><rect class="fd-a"/><rect class="fd-b"/></g>`).join('') + '</svg>'
    + '<div class="ab-links">'
    + '<div class="ab-mail" data-oeffne="mail">'
    + `<p class="ab-kopf"><strong>${esc(b.mail.von)}</strong><span>${esc(b.mail.zeit)}</span></p><p class="ab-betreff">${esc(b.mail.betreff)}</p>`
    + `<div class="ab-text">${mailText(b, m, true)}</div>${knopf('mail', 'E-Mail gross ansehen')}</div>`
    + '<div class="ab-karten">'
    + karte('preis', 'Preisliste', `CHF ${betrag(m.ansatz)} pro m²`)
    + (f ? karte('plan', 'Kalender', `frei ab ${f.von_d.getDate()}. ${MONATE[f.von_d.getMonth()]}`) : '')
    + '</div></div>'
    + `<div class="ab-blatt" data-oeffne="blatt">${klebeband('Beispiel', 'band--auftakt')}${mini(b, m, { band: false, teile: true })}${knopf('blatt', `${artVon(b)} gross ansehen`)}</div>`;
}

// ---------- Station 1: Postfach und E-Mail ----------

export function postfach(b) {
  const rest = POSTFACH_REST.map((r) => (
    '<li class="pf-zeile pf-alt">'
    + `<span class="pf-von">${esc(r.von)}</span><span class="pf-zeit">${esc(r.zeit)}</span>`
    + `<span class="pf-betreff">${esc(r.betreff)}</span>`
    + '<span class="pf-urteil pf-nein">Keine Anfrage, bleibt liegen</span></li>'
  )).join('');
  return '<div class="postfach">'
    + `<p class="pf-kopf"><span class="pf-icon">${ZEICHEN.brief}</span><span>Posteingang</span><span class="pf-adr">${esc(BETRIEB.mail)}</span></p>`
    + '<ul class="pf-liste">'
    + '<li class="pf-zeile pf-neu" data-a="1">'
    + `<span class="pf-von"><span class="pf-punkt" aria-hidden="true"></span>${esc(b.mail.von)}</span><span class="pf-zeit">${esc(b.mail.zeit)}</span>`
    + `<span class="pf-betreff">${esc(b.mail.betreff)}</span>`
    + `<span class="pf-urteil pf-ja" data-a="3">${ZEICHEN.haken}Als Offertanfrage erkannt</span></li>`
    + rest
    + '</ul>'
    + '<p class="pf-notiz">Andere E-Mails fasst die Automation nicht an.</p>'
    + '</div>';
}

function mailText(b, m, markiert) {
  return b.mail.text.map((absatz) => {
    let t = esc(fuelle(absatz, m.texte)).replace(/\n/g, '<br>');
    t = t.replace(/\[\[(\w+)\|(.+?)\]\]/g, (_, feld, stelle) => (
      markiert ? `<mark class="m m-${feld} an" data-f="${feld}">${stelle}</mark>` : stelle
    ));
    return `<p>${t}</p>`;
  }).join('');
}

export function mail(b, m, { markiert = false } = {}) {
  return `<article class="mail${markiert ? ' mail--markiert' : ''}" data-a="2">`
    + '<header class="mail-kopf">'
    + `<span class="avatar" aria-hidden="true">${esc(b.mail.initialen)}</span>`
    + `<p class="mail-wer"><strong>${esc(b.mail.von)}</strong><span>${esc(b.mail.adresse)}</span></p>`
    + `<p class="mail-zeit">${esc(b.mail.zeit)}</p>`
    + `<p class="mail-betreff">${esc(b.mail.betreff)}</p>`
    + '</header>'
    + `<div class="mail-text">${mailText(b, m, markiert)}</div>`
    + '</article>';
}

// ---------- Station 2: Angaben-Karte ----------

export function angaben(b, m) {
  const zeilen = Object.keys(FELDER).map((feld) => {
    const fehlt = b.fehlt && b.fehlt.feld === feld;
    const wert = fehlt ? 'nicht angegeben' : fuelle(b.angaben[feld], m.texte);
    return `<div class="ka-zeile${fehlt ? ' ka-fehlt' : ''} an" data-feld="${feld}">`
      + `<dt><span class="tupfer t-${feld}" aria-hidden="true"></span>${FELDER[feld]}</dt>`
      + `<dd><span class="ka-wert">${esc(wert)}</span></dd></div>`;
  }).join('');
  let unten = '';
  if (b.fehlt) {
    const fragen = b.fehlt.fragen;
    unten += '<div class="rueckfrage an" data-rueck>'
      + `<p class="rf-titel">${ZEICHEN.frage}${fragen.length === 1 ? 'Rückfrage' : 'Zwei Rückfragen'} vorgemerkt</p>`
      + `<ul class="rf-fragen">${fragen.map((f) => `<li>«${esc(f)}»</li>`).join('')}</ul>`
      + `<p class="rf-annahme">Bis zur Antwort rechnet die Offerte mit ${m.flaeche} m²${m.flaeche === b.flaeche ? `: ${esc(b.fehlt.annahme)}` : ', von Hand angepasst'}.</p>`
      + '</div>';
  }
  if (b.hinweis) {
    unten += `<p class="ka-hinweis an" data-hinweis>${ZEICHEN.telefon}<span>Notiz für die Freigabe: ${esc(b.hinweis)}</span></p>`;
  }
  return '<section class="karte">'
    + `<dl class="ka-liste">${zeilen}</dl>${unten}`
    + '</section>'
    + '<p class="ka-ehrlich">In der Demo ist fest hinterlegt, was erkannt wird. Im echten Einsatz liest hier ein Sprachmodell (KI).</p>';
}

// ---------- Station 3: Grundlagen und Kalkulation ----------

export function grundlagen(b, m) {
  const quelle = b.fehlt ? `In der Anfrage fehlt sie. Richtwert des Betriebs: ${b.flaeche} m².` : `Aus der Anfrage: ${b.angaben.flaeche}.`;
  const liste = m.positionen.map((p) => {
    if (p.haupt) {
      return '<li class="pl-zeile pl-haupt">'
        + `<label class="pl-name" for="ein-ansatz-3">${esc(p.kurz)}</label>`
        + zahlenfeld('ansatz', 3, m.ansatz) + '</li>';
    }
    const preis = p.pauschal ? `CHF ${betrag(p.rappen / 100)} pauschal` : `CHF ${betrag(p.ansatz)} pro m²`;
    return `<li class="pl-zeile"><span class="pl-name">${esc(p.kurz)}</span><span class="pl-punkte" aria-hidden="true"></span><span class="pl-preis">${preis}</span></li>`;
  }).join('');
  return '<div class="grundlagen">'
    + '<div class="gl-flaeche">'
    + '<label class="gl-name" for="ein-flaeche-3">Fläche</label>'
    + zahlenfeld('flaeche', 3, m.flaeche)
    + `<p class="gl-quelle">${esc(quelle)}</p>`
    + '</div>'
    + '<div class="preisliste">'
    + `<p class="pl-kopf"><span>Preisliste des Betriebs</span>${klebeband('Beispielwerte')}</p>`
    + `<ul class="pl-liste">${liste}</ul>`
    + '</div>'
    + '<p class="gl-tipp">Ändere Fläche oder Ansatz. Kalkulation, Offerte und Termine rechnen sofort neu.</p>'
    + '<button type="button" class="textknopf" data-zuruecksetzen hidden>Auf die Werte der Anfrage zurücksetzen</button>'
    + '</div>';
}

export function kalkulation(b, m) {
  const zeilen = m.positionen.map((p, i) => {
    const formel = p.pauschal
      ? 'pauschal'
      : `<span data-w="fl${i}">${p.menge}</span> m² × CHF <span data-w="an${i}">${betrag(p.ansatz)}</span>`;
    return `<li class="zt-pos" data-a="${i + 1}">`
      + `<span class="zt-text">${esc(p.kurz)}</span>`
      + `<span class="zt-formel">${formel}</span>`
      + `<span class="zt-betrag" data-w="p${i}">${betrag(p.rappen / 100)}</span></li>`;
  }).join('');
  const n = m.positionen.length;
  return klebeband('Beispielwerte', 'band--zettel')
    + '<section class="zettel">'
    + '<p class="zt-kopf"><span>Position</span><span>CHF</span></p>'
    + `<ol class="zt-liste">${zeilen}</ol>`
    + `<dl class="zt-summe" data-a="${n + 1}">`
    + `<div><dt>Zwischentotal</dt><dd data-w="netto">${betrag(m.netto)}</dd></div>`
    + `<div><dt>MWST ${MWST_SATZ} %</dt><dd data-w="mwst">${betrag(m.mwst)}</dd></div>`
    + `<div class="zt-total"><dt>Total inkl. MWST</dt><dd data-w="total">${betrag(m.total)}</dd></div>`
    + '</dl>'
    + `<p class="zt-dauer" data-a="${n + 2}">Geschätzte Dauer: <strong data-w="dauer">${arbeitstage(m.dauer)}</strong> zu zweit, bei rund ${b.tagesleistung} m² pro Tag.${m.flaeche > m.dauer * b.tagesleistung ? ' Bis 10 % mehr Fläche kommt kein Tag dazu.' : ''}</p>`
    + '</section>';
}

// ---------- Station 4: Offert-Dokument ----------

// Randnotizen neben dem Blatt: welcher Teil woher kommt. app.js setzt jede auf die Höhe ihres
// Teils (data-h = data-a im Blatt) und zieht die Linie dorthin.
export function notizen(b) {
  const punkte = [
    ['Briefkopf', 'aus der Vorlage des Betriebs'],
    ['Adresse, Datum, Nummer', b.kunde.strasse ? 'Adresse aus der Anfrage, Nummer fortlaufend' : 'Postadresse fehlt, wird nachgefragt'],
    ['Betreff und Anrede', b.kunde.anrede.startsWith('Sehr') ? 'so förmlich wie die Anfrage' : 'passend zur Anfrage'],
    ['Positionen', 'aus der Kalkulation'],
    [`Total mit ${MWST_SATZ} % MWST`, 'auf 5 Rappen gerundet'],
    ['Bedingungen', b.richt ? 'mit Vorbehalt, solange nicht gemessen ist' : 'aus der Vorlage des Betriebs'],
    b.richt ? ['Nächste Schritte', 'statt Unterschrift, weil der Preis noch offen ist'] : ['Auftrag erteilen', 'zum Ankreuzen und Unterschreiben'],
  ];
  return '<ol class="notizen">' + punkte.map(([was, woher], i) => (
    `<li class="nz an" data-h="${i + 1}"><span class="nz-was">${esc(was)}</span><span class="nz-woher">${esc(woher)}</span></li>`
  )).join('') + '</ol>'
    + '<svg class="nz-linien" aria-hidden="true">' + punkte.map((_, i) => (
      `<g class="nz-linie an" data-h="${i + 1}"><path pathLength="1"/><circle r="3.5"/></g>`
    )).join('') + '</svg>';
}

// Was unter dem Strich steht, in lesbarer Grösse neben dem verkleinerten Blatt.
export function ergebnis(b, m) {
  return '<div class="ergebnis">'
    + `<p class="eg-zahl" data-a="5"><span class="eg-was">${b.richt ? 'Richtpreis' : 'Total'} inkl. MWST</span>`
    + `<span class="eg-betrag"><span class="eg-chf">CHF</span> <span data-w="egtotal">${betrag(m.total)}</span></span></p>`
    + `<button type="button" class="textknopf textknopf--lupe" data-gross>${ZEICHEN.lupe}<span class="lang">${artVon(b)} gross ansehen</span><span class="kurz">Gross ansehen</span></button>`
    + '</div>';
}

export function blattBand(freigegeben) {
  return klebeband(freigegeben ? 'Freigegeben' : 'Entwurf, wartet auf Freigabe', `band--blatt${freigegeben ? ' band--frei' : ''}`);
}

// Das ganze A4-Blatt, verkleinert. Den Massstab --s rechnet app.js aus dem freien Platz.
// teile: das Blatt baut sich Schritt für Schritt auf (Station 4). stumm: nur Bild, für Screenreader verborgen.
export function mini(b, m, { freigegeben = false, teile = false, stumm = true, band = true, termine = true, art = '' } = {}) {
  return `<div class="mini ${art}" data-gross${stumm ? ' aria-hidden="true"' : ''}>`
    + (band ? blattBand(freigegeben) : '') + dokument(b, m, { freigegeben, teile, termine }) + '</div>';
}

// Das Blatt selbst. termine: false zeigt es so, wie es an Station 4 aussieht: Die Termine sucht erst Station 5.
export function dokument(b, m, { freigegeben = false, teile = false, ebene = 4, termine = true } = {}) {
  const teil = (k) => (teile ? ` data-a="${k}"` : '');
  const art = artVon(b);
  const zeilen = m.positionen.map((p) => (
    '<tr role="row">'
    + `<td role="cell" class="c-pos">${p.nr}</td>`
    + `<td role="cell" class="c-text">${esc(p.text)}${p.detail ? `<span class="c-detail">${esc(p.detail)}</span>` : ''}</td>`
    + (p.pauschal
      ? '<td role="cell" class="c-menge">pauschal</td><td role="cell" class="c-ansatz"></td>'
      : `<td role="cell" class="c-menge"><span data-w="dm${p.nr}">${p.menge}</span> m²</td><td role="cell" class="c-ansatz"><span class="c-mal" aria-hidden="true">× </span><span data-w="da${p.nr}">${betrag(p.ansatz)}</span></td>`)
    + `<td role="cell" class="c-betrag" data-w="dp${p.nr}">${betrag(p.rappen / 100)}</td>`
    + '</tr>'
  )).join('');
  const adresse = [b.kunde.name, b.kunde.strasse, b.kunde.ort].filter(Boolean).map(esc).join('<br>')
    + (b.kunde.strasse ? '' : '<br><span class="bl-offen">Postadresse folgt</span>');
  const vorbehalt = b.richt ? `<p class="bl-vorbehalt" data-w="dvorb">${esc(fuelle(b.richt.vorbehalt, m.texte))}</p>` : '';
  const zeile = (was, text) => `<div><dt>${was}</dt><dd>${text}</dd></div>`;
  return `<article class="blatt${freigegeben ? ' ist-freigegeben' : ''}">`
    + '<div class="bl-innen">'
    + `<header class="bl-kopf"${teil(1)}>`
    + `<div class="bl-marke">${marke()}<p class="bl-name"><span class="bl-wort">Kalk <span class="bl-und">&amp;</span> Kreide</span><span class="bl-zusatz">Malerei in Musterwil</span></p></div>`
    + `<address class="bl-absender">${esc(BETRIEB.firma)}<br>${esc(BETRIEB.strasse)}, ${esc(BETRIEB.ort)}<br>${esc(BETRIEB.telefon)}<br>${esc(BETRIEB.mail)}</address>`
    + '</header>'
    + `<div class="bl-adressen"${teil(2)}>`
    + `<div class="bl-an"><p class="bl-von">${esc(BETRIEB.firma)}, ${esc(BETRIEB.strasse)}, ${esc(BETRIEB.ort)}</p><address class="bl-kunde">${adresse}</address></div>`
    + '<dl class="bl-meta">'
    + zeile('Datum', datumLang(m.heute)) + zeile('Offerte Nr.', m.offertNr)
    + zeile('Ihre Anfrage', datumLang(m.anfrageVom)) + zeile('Gültig bis', datumLang(m.gueltigBis))
    + '</dl></div>'
    + `<div class="bl-titel"${teil(3)}>`
    + `<p class="bl-art" role="heading" aria-level="${ebene}">${art}</p>`
    + `<p class="bl-betreff">${esc(b.betreff)}</p>`
    + (b.richt ? `<p class="bl-richt">${esc(b.richt.kurz)}</p>` : '')
    + `<p class="bl-anrede">${esc(b.kunde.anrede)}</p>`
    + '<p>Vielen Dank für Ihre Anfrage. Gerne offerieren wir Ihnen die folgenden Arbeiten.</p>'
    + '</div>'
    + `<table class="bl-tabelle" role="table"${teil(4)}>`
    + '<thead role="rowgroup"><tr role="row"><th role="columnheader" class="c-pos">Pos.</th><th role="columnheader" class="c-text">Leistung</th><th role="columnheader" class="c-menge">Menge</th><th role="columnheader" class="c-ansatz">Ansatz</th><th role="columnheader" class="c-betrag">Betrag CHF</th></tr></thead>'
    + `<tbody role="rowgroup">${zeilen}</tbody>`
    + '</table>'
    + `<dl class="bl-summe"${teil(5)}>`
    + `<div><dt>Zwischentotal</dt><dd data-w="dnetto">${betrag(m.netto)}</dd></div>`
    + `<div><dt>MWST ${MWST_SATZ} %</dt><dd data-w="dmwst">${betrag(m.mwst)}</dd></div>`
    + `<div class="bl-total"><dt>${b.richt ? 'Richtpreis' : 'Total'} inkl. MWST</dt><dd><span class="bl-chf">CHF</span> <span data-w="dtotal">${betrag(m.total)}</span></dd></div>`
    + '</dl>'
    + `<div class="bl-schluss"${teil(6)}>`
    + vorbehalt
    + '<dl class="bl-bedingungen">'
    + zeile('Ausführung', `rund <span data-w="ddauer">${arbeitstage(m.dauer)}</span> zu zweit${esc(b.zusatz)}`)
    + zeile('Nicht enthalten', esc(b.nicht))
    + zeile('Vor Ort nötig', esc(b.bauseits))
    + zeile('Zahlung', 'innert 30 Tagen nach Abschluss der Arbeiten, ohne Abzug')
    + '</dl></div>'
    + '<div class="bl-unten">'
    + '<div class="bl-gruesse"><p class="bl-gruss">Freundliche Grüsse</p>'
    + '<div class="bl-zeichnung">'
    + '<svg class="bl-unterschrift" viewBox="0 0 190 56" aria-hidden="true"><path pathLength="1" d="M8 40c6-14 12-30 16-30 3 0 0 22-2 34 5-12 10-19 14-19 4 0-1 12 3 12 5 0 7-11 12-11 4 0 0 10 4 10 6 0 9-27 14-27 4 0-4 29 0 29 5 0 8-13 13-13 4 0 1 11 5 11 5 0 8-9 13-9 5 0 2 9 7 9 8 0 17-8 36-13" fill="none" stroke="#1c3f8f" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>'
    + `<p class="bl-wer">${esc(BETRIEB.inhaberin)}<br>${esc(BETRIEB.rolle)}</p>`
    + '</div></div>'
    + annahme(b, m, termine, teil(7))
    + '</div>'
    + `<footer class="bl-fuss"><span>${esc(BETRIEB.firma)}, ${esc(BETRIEB.mwstNr)}</span><span>${art} ${m.offertNr}, Seite 1 von 1</span></footer>`
    + '</div></article>';
}

// Unten rechts auf dem Blatt. Feste Offerte: Termin ankreuzen und unterschreiben. Richtofferte: Der Preis ist noch
// nicht verbindlich, darum gibt es nichts zu unterschreiben, sondern die nächsten Schritte.
function annahme(b, m, termine, teil) {
  const daten = m.fenster.map((f) => esc(f.lang));
  if (b.schritte) {
    const schritte = b.schritte.map((t) => `<li>${esc(t)}</li>`).join('')
      + `<li>Ausführung${termine && daten.length ? `, vorgesehen ab ${datumLang(m.fenster[0].von_d)}` : ', Termin nach Absprache'}</li>`;
    return `<section class="bl-annahme"${teil}><p class="ba-titel">Nächste Schritte</p><ol class="ba-schritte">${schritte}</ol></section>`;
  }
  const kasten = '<i class="ba-kasten" aria-hidden="true"></i>';
  const wahl = !termine ? '<li class="ba-offen">Die Termine folgen aus dem Kalender.</li>'
    : daten.map((t, i) => `<li>${kasten}<span data-w="bt${i}">${t}</span></li>`).join('') + `<li>${kasten}<span>${daten.length ? 'anderer Termin' : 'Termin'} nach Absprache</span></li>`;
  return `<section class="bl-annahme"${teil}>`
    + '<p class="ba-titel">Auftrag erteilen</p>'
    + `<p>Ich nehme die Offerte <span class="nr">${m.offertNr}</span> über CHF&nbsp;<span data-w="batotal">${betrag(m.total)}</span> an. Passender Termin:</p>`
    + `<ul class="ba-termine">${wahl}</ul>`
    + '<p class="ba-linien"><span>Ort, Datum</span><span>Unterschrift</span></p>'
    + '</section>';
}

// ---------- Station 5: Kalender und Vorschläge ----------

// «Jan.», «Feb.», aber «März», «Mai», «Juni», «Juli» ausgeschrieben.
const monatKurz = (i) => (MONATE[i].length <= 4 ? MONATE[i] : `${MONATE[i].slice(0, 3)}.`);

export function kalender(b, m) {
  const inFenster = (i) => m.fenster.find((f) => i >= f.von && i <= f.bis && !m.kalender[i].feiertag);
  // Nach zwei Funden sucht die Regel nicht weiter: Am Handy bleiben spätere Wochen weg (CSS).
  const letzteWoche = m.fenster.length === 2 ? m.kalender[m.fenster[1].bis].woche : KALENDER_WOCHEN - 1;
  const mitWunsch = b.termin.art === 'woche';
  let wochen = '';
  for (let w = 0; w < KALENDER_WOCHEN; w++) {
    const montag = m.kalender[w * 5].datum;
    let zellen = '';
    for (let t = 0; t < 5; t++) {
      const i = w * 5 + t;
      const z = m.kalender[i];
      const nr = `<span class="pt-nr">${z.datum.getDate()}.</span>`;
      if (z.feiertag) { zellen += `<span class="pt pt-feier">${nr}<span class="pt-text">${esc(z.feiertag)}</span></span>`; continue; }
      if (z.belegt) {
        if (!z.erster) continue;
        zellen += `<span class="pt pt-belegt${z.laenge === 1 ? ' pt-kurz' : ''}" style="grid-column: span ${z.laenge}">${nr}<span class="pt-text">${esc(z.belegt)}</span></span>`;
        continue;
      }
      const f = inFenster(i);
      if (f) {
        const rand = (i === f.von ? ' pt-anfang' : '') + (i === f.bis ? ' pt-ende' : '');
        zellen += `<span class="pt pt-frei pt-fenster${rand}" data-fenster="${f.nr}" data-h="${f.nr + 1}">${nr}`
          + (i === f.von ? `<span class="pt-marke">${'AB'[f.nr]}</span>` : '') + '</span>';
      } else {
        zellen += `<span class="pt pt-frei">${nr}</span>`;
      }
    }
    wochen += `<li class="pw${mitWunsch && w === 0 ? ' pw-wunsch' : ''}${w > letzteWoche ? ' pw-spaeter' : ''}" data-woche="${w}">`
      + `<span class="pw-kw"><b>KW ${kalenderwoche(montag)}</b><span>${montag.getDate()}. ${monatKurz(montag.getMonth())}</span></span>`
      + zellen + '</li>';
  }
  const lesetext = m.fenster.length
    ? `Freie Fenster: ${m.fenster.map((f) => f.lang).join(' und ')}.`
    : 'Kein passendes freies Fenster.';
  return '<section class="plan">'
    + klebeband('simulierte Daten', 'band--plan')
    + `<p class="sr">Beispielkalender über ${KALENDER_WOCHEN} Wochen ab ${datumLang(m.kalenderStart)}, Montag bis Freitag. ${lesetext}</p>`
    + '<div class="plan-gitter" aria-hidden="true">'
    + '<p class="pw pw-kopf"><span></span><span>Mo</span><span>Di</span><span>Mi</span><span>Do</span><span>Fr</span></p>'
    + `<ol class="plan-wochen">${wochen}</ol>`
    + '</div>'
    + '<p class="plan-legende" aria-hidden="true"><span class="lg lg-belegt">belegt</span><span class="lg lg-frei">frei</span><span class="lg lg-fenster">Vorschlag</span>'
    + (mitWunsch ? '<span class="lg lg-wunsch">Wunschwoche</span>' : '')
    + (m.kalender.some((z) => z.feiertag) ? '<span class="lg lg-feier">Feiertag</span>' : '') + '</p>'
    + '</section>';
}

export function suchregel(b, m) {
  const d = arbeitstage(m.dauer);
  if (b.termin.art === 'woche') return `Gesucht: ${d} am Stück, möglichst in der Wunschwoche ab ${m.texte.woche}.`;
  if (b.termin.art === 'frist') return `Gesucht: ${d} am Stück, fertig vor Ende ${m.texte.frist}.`;
  const saison = 'Regel des Betriebs: Fassaden nur von April bis Oktober.';
  return `Gesucht: ${d} am Stück. ${saison}${m.saisonVerschoben ? ` Der Plan beginnt deshalb im April ${m.kalenderStart.getFullYear()}.` : ''}`;
}

export function vorschlaege(b, m) {
  const liste = m.fenster.map((f) => (
    `<li class="vs an" data-h="${f.nr + 1}"><span class="vs-marke" aria-hidden="true">${'AB'[f.nr]}</span>`
    + `<p><strong data-w="vs${f.nr}">${esc(f.lang)}</strong><span>${arbeitstage(m.dauer)}${f.passt ? `, ${esc(f.passt)}` : ''}</span></p></li>`
  )).join('');
  const zeitraum = b.termin.art === 'frist' ? `Vor Ende ${m.texte.frist}` : `In diesen ${KALENDER_WOCHEN} Wochen`;
  let hinweis = '';
  if (m.fenster.length === 0) {
    hinweis = `<p class="vs-leer">${zeitraum} ist kein Fenster mit ${arbeitstageDativ(m.dauer)} am Stück frei. Die Automation schlägt dann nichts vor und meldet: Termin bitte von Hand festlegen.</p>`;
  } else if (m.fenster.length === 1) {
    hinweis = `<p class="vs-leer">${zeitraum} ist nur ein Fenster mit ${arbeitstageDativ(m.dauer)} am Stück frei.</p>`;
  }
  if (m.wunschVerpasst && m.fenster.length) {
    const grund = m.laengerAlsWoche
      ? `<strong>Länger als die Wunschwoche.</strong> ${arbeitstage(m.dauer)} haben in der Woche ab ${m.texte.woche} nicht Platz.`
      : `<strong>Wunschwoche nicht frei.</strong> In der Woche ab ${m.texte.woche} gibt es keine ${arbeitstage(m.dauer)} am Stück.`;
    hinweis = `<p class="vs-leer vs-wunsch">${grund} Das kommt gelb in die Prüfliste und als Satz in den Antwort-Entwurf.</p>${hinweis}`;
  }
  return '<div class="vorschlaege">'
    + `<p class="vs-regel" data-w="regel">${esc(suchregel(b, m))}</p>`
    + (liste ? `<ol class="vs-liste">${liste}</ol>` : '')
    + (hinweis ? `<div class="vs-hinweis an" data-h="3">${hinweis}</div>` : '')
    + '<p class="vs-notiz">Reserviert wird nichts. Die Vorschläge kommen auf das Blatt und in den Antwort-Entwurf.</p>'
    + '</div>';
}

// ---------- Station 6: Prüfen und Antwort ----------

// Zuoberst das Blatt, dann was offen ist (gelb), dann was in Ordnung ist (grün).
export function pruefliste(b, m) {
  let k = 1;
  const punkt = (offen, zeichen, titel, text, knopf = '') => (
    `<li class="pr${offen ? ' pr-offen' : ''}" data-a="${k++}"><span class="pr-haken">${zeichen}</span><p><strong>${titel}</strong><span>${text}</span>${knopf}</p></li>`
  );
  let liste = `<li class="pr pr--blatt" data-a="${k++}">`
    + mini(b, m, { band: false, art: 'mini--klein' })
    + `<p><strong>${artVon(b)} <span class="nr">${m.offertNr}</span> für ${esc(b.kunde.name)}</strong>`
    + `<span>CHF <span data-w="prtotal">${betrag(m.total)}</span> inkl. MWST, gerechnet mit <span data-w="prfl">${m.flaeche}</span> m²</span>`
    + `<button type="button" class="textknopf textknopf--lupe" data-gross>${ZEICHEN.lupe}<span class="lang">${artVon(b)} gross ansehen</span><span class="kurz">Gross ansehen</span></button></p></li>`;

  if (b.pruefpunkt) {
    liste += punkt(true, ZEICHEN[b.pruefpunkt.zeichen], esc(b.pruefpunkt.titel), `<span data-w="prpunkt">${esc(fuelle(b.pruefpunkt.text, m.texte))}</span>`);
  }

  const zumKalender = '<button type="button" class="textknopf" data-gehe="5">Kalender ansehen</button>';
  const daten = m.fenster.map((f) => esc(f.text)).join(' oder ');
  if (!m.fenster.length) {
    liste += punkt(true, ZEICHEN.frage, 'Kein Terminvorschlag', 'Kein freies Fenster gefunden. Bitte von Hand festlegen.', zumKalender);
  } else if (m.wunschVerpasst) {
    liste += punkt(true, ZEICHEN.frage, m.laengerAlsWoche ? 'Länger als die Wunschwoche' : 'Wunschwoche nicht frei', `Gewünscht war die Woche ab ${m.texte.woche}. ${m.fenster.length === 2 ? 'Vorgeschlagen sind' : 'Vorgeschlagen ist'} <span data-w="prterm">${daten}</span>.`, zumKalender);
  } else {
    liste += punkt(false, ZEICHEN.haken, m.fenster.length === 2 ? 'Zwei Terminvorschläge' : 'Ein Terminvorschlag', `<span data-w="prterm">${daten}</span>`, zumKalender);
  }
  return `<ul class="pruefliste">${liste}</ul>`;
}

export function antwort(b, m) {
  const art = artVon(b);
  const vorFrist = b.termin.art === 'frist' ? ` vor Ende ${m.texte.frist}` : '';
  const zwei = m.fenster.length === 2;
  const gilt = `Die ${art} gilt bis ${datumLang(m.gueltigBis).replace(/ /g, '&nbsp;')}.`;
  let termine;
  if (m.fenster.length) {
    const wunsch = m.laengerAlsWoche ? `Die Arbeiten dauern rund ${arbeitstage(m.dauer)} und haben in Ihrer Wunschwoche ab ${m.texte.woche} nicht Platz. `
      : m.wunschVerpasst ? `In Ihrer Wunschwoche ab ${m.texte.woche} haben wir leider keine ${arbeitstage(m.dauer)} am Stück mehr frei. ` : '';
    const angebot = zwei ? `können wir Ihnen ${wunsch ? 'stattdessen ' : ''}zwei Termine${vorFrist} anbieten` : `können wir Ihnen ${wunsch ? 'stattdessen ' : ''}diesen Termin${vorFrist} anbieten`;
    termine = `<p>${wunsch}Für die Ausführung${m.laengerAlsWoche ? '' : `, rund ${arbeitstage(m.dauer)},`} ${angebot}:</p>`
      + '<ul class="ew-termine">' + m.fenster.map((f) => `<li>${esc(f.lang)}${f.passt && !vorFrist ? ` (${esc(f.passt)})` : ''}</li>`).join('') + '</ul>'
      + `<p>${!b.schritte ? `Sind Sie einverstanden? Dann kreuzen Sie auf der Offerte den Termin an und schicken sie unterschrieben zurück.` : zwei ? 'Sagen Sie uns einfach, welcher Termin Ihnen besser passt.' : 'Passt Ihnen das? Sonst suchen wir gemeinsam einen anderen Termin.'} ${gilt}</p>`;
  } else {
    termine = `<p>Den Termin für die Ausführung stimmen wir gern telefonisch mit Ihnen ab. ${gilt}</p>`;
  }
  let fragen = '';
  if (b.fehlt) {
    const [flaeche, ...weitere] = b.fehlt.fragen;
    const alle = [`${flaeche} Vorerst haben wir mit ${m.flaeche} m² gerechnet.`, ...weitere];
    fragen = `<p>${alle.length === 1 ? 'Eine Frage' : 'Zwei Fragen'} haben wir noch, bevor der Preis verbindlich wird:</p>`
      + `<ul class="ew-fragen">${alle.map((f) => `<li>${esc(f)}</li>`).join('')}</ul>`;
  }
  const vorbehalt = b.richt && b.richt.antwort ? `<p>${esc(b.richt.antwort)}</p>` : '';
  const wetter = b.termin.saison ? '<p>Fassaden streichen wir von April bis Oktober, damit die Farbe sauber trocknet.</p>' : '';
  return '<article class="entwurf">'
    + klebeband('Entwurf, nicht gesendet', 'band--entwurf')
    + '<dl class="ew-kopf">'
    + `<div><dt>An</dt><dd>${esc(b.kunde.name)} <span class="ew-adr">&lt;${esc(b.mail.adresse).replace('@', '@<wbr>')}&gt;</span></dd></div>`
    + `<div><dt>Betreff</dt><dd>${art} ${m.offertNr}: ${esc(b.betreff)}</dd></div>`
    + '</dl>'
    + '<div class="ew-text">'
    + `<p>${esc(b.kunde.anrede)}</p>`
    + `<p>Vielen Dank für Ihre Anfrage. Im Anhang finden Sie unsere ${art} für die Malerarbeiten ${esc(b.ort)}: CHF&nbsp;${betrag(m.total)} inkl. MWST.</p>`
    + vorbehalt + fragen + wetter + termine
    + '</div>'
    + '<div class="ew-unten">'
    + `<p class="ew-gruss">Freundliche Grüsse<br>${esc(BETRIEB.inhaberin)}<br>${esc(BETRIEB.firma)}<br>${esc(BETRIEB.telefon)}</p>`
    + `<button type="button" class="ew-anhang" data-gross aria-label="Anhang ${art} ${m.offertNr} gross ansehen">`
    + mini(b, m, { freigegeben: true, band: false, art: 'mini--anhang' })
    + `<span class="ew-datei"><span class="ew-name">${art}_<wbr><span class="nr">${m.offertNr}.pdf</span></span><span class="ew-seite">1 Seite, gross ansehen</span></span></button>`
    + '</div>'
    + '<p class="ew-fuss">Demo: Nichts wurde gesendet. Das Blatt kannst du <button type="button" class="ew-link" data-gross>gross ansehen</button><span class="nur-druck">, drucken oder als PDF sichern</span>. Im echten Einsatz liegt dieser Entwurf im E-Mail-Programm des Betriebs.</p>'
    + '</article>';
}

const andereAnfragen = (jetzt) => BEISPIELE.map((b, i) => ({ b, i })).filter(({ i }) => i !== jetzt);

// Dasselbe in einer Zeile für die Steuerleiste am breiten Bildschirm: Dort ist sie immer im Bild.
export function naechsteZeile(jetzt) {
  return '<span>Andere Anfrage ansehen:</span>' + andereAnfragen(jetzt).map(({ b, i }) => (
    `<button type="button" class="steuer-text" data-naechste="${i}">${esc(b.wahl.titel)}</button>`
  )).join('');
}

// Nach der Freigabe: die anderen zwei Anfragen und der Weg zum eigenen Projekt.
export function naechste(jetzt) {
  const andere = andereAnfragen(jetzt);
  return '<div class="naechste">'
    + '<p class="nx-titel">Andere Anfrage ansehen</p>'
    + '<ul class="nx-liste">' + andere.map(({ b, i }) => (
      `<li><button type="button" class="nx-knopf" data-naechste="${i}"><span class="nx-name">${esc(b.wahl.lang)}</span><span class="nx-art">${esc(b.wahl.art)}</span>`
      + '<svg class="nx-pfeil" viewBox="0 0 16 16" aria-hidden="true"><path d="M4.5 2.6v10.8L13.5 8z" fill="currentColor"/></svg></button></li>'
    )).join('') + '</ul>'
    + '<p class="nx-eigene"><span>Oder so etwas für deine eigenen Anfragen:</span> <a class="knopf" href="mailto:contact@marius-koenig.ch?subject=Anfrage%20%C3%BCber%20marius-koenig.ch%3A%20so%20etwas%20wie%20%C2%ABVon%20der%20Anfrage%20zur%20Offerte%C2%BB&amp;body=Hallo%20Marius%0D%0A%0D%0AIch%20habe%20auf%20deiner%20Angebotsinsel%20die%20Demo%20%C2%ABVon%20der%20Anfrage%20zur%20Offerte%C2%BB%20gesehen%20und%20m%C3%B6chte%20etwas%20%C3%84hnliches%20f%C3%BCr%20meinen%20Betrieb.%0D%0A%0D%0AMein%20Betrieb%3A%0D%0A%0D%0AWas%20ich%20brauche%3A%0D%0A%0D%0ABis%20wann%3A%0D%0A%0D%0ABudget%2C%20falls%20schon%20klar%3A%0D%0A%0D%0AFreundliche%20Gr%C3%BCsse%0D%0A" data-mk-anfrage>Projekt anfragen</a></p>'
    + '</div>';
}

// ---------- Standzeilen unter den Stationen ----------

export function standzeilen(b, m, freigegeben) {
  const erkannt = Object.keys(FELDER).length - (b.fehlt ? 1 : 0);
  const rueck = b.fehlt ? b.fehlt.fragen.length : 0;
  const termin = m.fenster.length === 0 ? 'kein Fenster frei'
    : m.wunschVerpasst ? (m.laengerAlsWoche ? 'länger als die Wunschwoche' : 'Wunschwoche nicht frei')
      : m.fenster.length === 2 ? '2 Vorschläge' : '1 Vorschlag';
  return [
    `E-Mail von ${b.kunde.name}`,
    rueck ? `${erkannt} Angaben, ${rueck} ${rueck === 1 ? 'Rückfrage' : 'Rückfragen'}` : `${erkannt} Angaben erkannt`,
    `CHF ${betrag(m.netto)} ohne MWST`,
    `${artVon(b)} ${m.offertNr}`,
    termin,
    freigegeben ? 'freigegeben, Entwurf liegt bereit' : 'wartet auf Freigabe',
  ];
}

export { esc };
