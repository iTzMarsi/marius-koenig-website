// app.js
// Zustand, Ablauf und Bedienung der Demo. Die Inhalte stehen in daten.js, gerechnet wird in
// rechnen.js, das HTML der einzelnen Stücke baut ansichten.js.

import { BEISPIELE, STATIONEN, FELDER } from './daten.js';
import { berechne, mittag, ausIso, begrenze, zahlAus, GRENZEN, betrag, fuelle } from './rechnen.js';
import * as A from './ansichten.js';
import { zeichneAuftaktBild, richteAus, spieleAuftakt, verdrahteAuftakt, zeichneHaus, beobachte } from './auftakt.js';

const $ = (s, w = document) => w.querySelector(s);
const $$ = (s, w = document) => Array.from(w.querySelectorAll(s));
const ruhig = window.matchMedia('(prefers-reduced-motion: reduce)');
const breit = window.matchMedia('(min-width: 960px)');

// Wer frühmorgens schaut, soll keine E-Mail aus der Zukunft sehen: Dann ist «Heute, 07:42» von gestern.
{
  const uhr = new Date().getHours() * 60 + new Date().getMinutes();
  BEISPIELE.forEach((b) => {
    const [, std, min] = b.mail.zeit.match(/(\d+):(\d+)/).map(Number);
    if (std * 60 + min > uhr) b.mail.zeit = b.mail.zeit.replace('Heute', 'Gestern');
  });
}

// ---------- Zustand ----------

const z = {
  beispiel: 0,        // 0 bis 2
  station: 1,         // die Station, die gerade gezeigt wird
  erreicht: 1,        // die weiteste Station, die schon gelaufen ist
  spielt: false,      // läuft der Ablauf von selbst?
  frisch: true,       // noch nichts abgespielt
  freigegeben: false,
  verfallen: false,   // war freigegeben, dann hat jemand eine Zahl geändert
  selbst: false,      // der Betrachter hat an dieser Station selbst gescrollt
  eingaben: {},       // vom Betrachter geänderte Zahlen: { flaeche, ansatz }
  heute: mittag(new Date()),
};
let modell = null;
const bsp = () => BEISPIELE[z.beispiel];

// So lange dauert ein Schritt der Animation und so lange bleibt die Station danach stehen (ms).
const TAKT = {
  1: { schritt: 520, lesen: 2400 },
  2: { schritt: 840, lesen: 2200 },
  3: { schritt: 430, lesen: 2600 },
  4: { schritt: 430, lesen: 2600 },
  5: { schritt: 170, lesen: 2600 },
  6: { schritt: 380, lesen: 0 },
};

// Was an jeder Station auf der Bühne liegt: Überschrift und Name des Platzes.
const SEITEN = {
  1: [['Postfach des Betriebs', 'postfach'], ['Die E-Mail', 'mail']],
  2: [['Die E-Mail, gelesen', 'mailMarkiert'], ['Erkannte Angaben', 'angaben']],
  3: [['Grundlagen', 'grundlagen'], ['Kalkulation', 'kalkulation']],
  4: [['Welcher Teil woher kommt', 'notizen'], ['Das Dokument', 'dokument']],
  5: [['Kalender des Betriebs', 'kalender'], ['Terminvorschläge', 'vorschlaege']],
  6: [['Die Offerte', 'blatt'], ['Zur Prüfung', 'pruefen'], ['Antwort an die Kundschaft', 'antwort']],
};

const strecke = $('#strecke');
const steuer = $('#steuer');
const ansage = $('#ansage');
const gross = $('#gross');
const platz = (name) => $(`[data-platz="${name}"]`, strecke);
const stationEl = (n) => $(`.st[data-n="${n}"]`, strecke);
const inhaltEl = (n) => document.getElementById(`st${n}-inhalt`);

// ---------- Gerüst aufbauen ----------

function baueWahl() {
  const feld = $('#wahl');
  BEISPIELE.forEach((b, i) => {
    const label = document.createElement('label');
    label.className = 'wahl-karte';
    label.innerHTML = `<input type="radio" name="anfrage" value="${i}"${i === 0 ? ' checked' : ''}>`
      + '<span class="wk-grund"></span>'
      + `<span class="wk-brief">${A.ZEICHEN.brief}</span>`
      + `<span class="wk-titel"><span class="wk-kurz">${A.esc(b.wahl.titel)}</span><span class="wk-lang">${A.esc(b.wahl.lang)}</span></span>`
      + `<span class="wk-art">${A.esc(b.wahl.art)}</span>`;
    feld.appendChild(label);
  });
  feld.addEventListener('change', (e) => {
    if (e.target.name === 'anfrage') waehle(Number(e.target.value));
  });
}

function baueStrecke() {
  strecke.innerHTML = STATIONEN.map((s) => {
    const seiten = SEITEN[s.n].map(([titel, name]) => {
      if (name === 'antwort') return antwortGeruest(titel);
      return `<div class="seite seite--${name}">`
        + `<h3 class="seite-titel">${titel}</h3>`
        + (name === 'pruefen' ? pruefenGeruest() : `<div data-platz="${name}"></div>`)
        + '</div>';
    }).join('');
    return `<div class="st is-offen" data-n="${s.n}">`
      + '<h2 class="st-titel">'
      + `<button type="button" class="st-kopf" id="st${s.n}-kopf" aria-controls="st${s.n}-inhalt">`
      + `<span class="lampe" aria-hidden="true"><span class="lampe-nr">${s.n}</span><span class="lampe-haken">${A.ZEICHEN.haken}</span></span>`
      + `<span class="st-name"><span class="sr">Station ${s.n}: </span>${s.name}</span>`
      + '<span class="st-stand"></span>'
      + '</button>'
      + (s.n < STATIONEN.length ? '<span class="st-spur" aria-hidden="true"><i></i></span>' : '')
      + '</h2>'
      + (s.n < STATIONEN.length ? '<span class="st-linie" aria-hidden="true"><i></i></span>' : '')
      + `<div class="st-inhalt st-inhalt--${s.n}" id="st${s.n}-inhalt" role="region" aria-labelledby="st${s.n}-kopf">`
      + `<p class="st-satz">${s.satz}</p>`
      + `<div class="buehne buehne--${s.n}">${seiten}</div>`
      + (s.n === 4 ? '<div data-platz="ergebnis"></div>' : '')
      + '</div></div>';
  }).join('');
}

// Breit liegen alle sechs Köpfe in einer Reihe über der Bühne, darum kommt die Bühne auch in der
// Tab-Reihenfolge danach. Am Handy gehört jede Bühne unter ihren Kopf.
function ordneStrecke() {
  const fokus = document.activeElement;
  STATIONEN.forEach((s) => {
    const inhalt = inhaltEl(s.n), ziel = breit.matches ? strecke : stationEl(s.n);
    if (inhalt.parentElement !== ziel) ziel.append(inhalt);
  });
  if (fokus && fokus !== document.activeElement && strecke.contains(fokus)) fokus.focus({ preventScroll: true });
}

function pruefenGeruest() {
  return '<div class="pruefen">'
    + '<div data-platz="pruefliste"></div>'
    + '<div class="freigabe">'
    + '<button type="button" class="knopf knopf--gross" id="freigeben">Freigeben</button>'
    + '<p class="freigabe-text" id="freigabe-text"></p>'
    + '</div>'
    + '<div class="aendern">'
    + '<p class="aendern-titel">Vorher noch eine Zahl ändern?</p>'
    + '<div class="aendern-felder">'
    + '<div class="aendern-feld"><label for="ein-flaeche-6">Fläche</label><div data-platz="feldFlaeche"></div></div>'
    + '<div class="aendern-feld"><label for="ein-ansatz-6">Ansatz der Hauptposition</label><div data-platz="feldAnsatz"></div></div>'
    + '</div></div>'
    + '</div>';
}

function antwortGeruest(titel) {
  return '<div class="seite seite--antwort">'
    + '<div class="seite-zeile">'
    + `<h3 class="seite-titel" id="antwort-titel" tabindex="-1">${titel}</h3>`
    + '<button type="button" class="textknopf" id="zuruecknehmen" aria-label="Freigabe zurücknehmen"><span class="lang">Freigabe zurücknehmen</span><span class="kurz">Zurücknehmen</span></button>'
    + '</div>'
    + '<div data-platz="antwort"></div>'
    + '<div data-platz="naechste"></div>'
    + '</div>';
}

// ---------- Inhalte einsetzen ----------

function rechne() {
  modell = berechne(bsp(), z.eingaben, z.heute, z.beispiel + 1);
  return modell;
}

// Das Bild im Auftakt zeigt immer die chaotische Anfrage und die Richtofferte daraus.
const AUFTAKT = 1;
const auftaktModell = () => berechne(BEISPIELE[AUFTAKT], {}, z.heute, AUFTAKT + 1);
function zeichneAuftakt() { zeichneAuftaktBild(BEISPIELE[AUFTAKT], auftaktModell()); }

// Alles, was nur vom Beispiel abhängt (inklusive der Eingabefelder).
function setzeEin() {
  const b = bsp();
  rechne();
  platz('postfach').innerHTML = A.postfach(b);
  platz('mail').innerHTML = A.mail(b, modell);
  platz('mailMarkiert').innerHTML = A.mail(b, modell, { markiert: true });
  platz('angaben').innerHTML = A.angaben(b, modell);
  platz('grundlagen').innerHTML = A.grundlagen(b, modell);
  platz('feldFlaeche').innerHTML = A.zahlenfeld('flaeche', 6, modell.flaeche);
  platz('feldAnsatz').innerHTML = A.zahlenfeld('ansatz', 6, modell.ansatz);
  zeichneErgebnisse(false);
}

// Alles, was von den Zahlen abhängt. Mit «blinken» leuchten geänderte Werte kurz auf.
function zeichneErgebnisse(blinken) {
  const b = bsp();
  const alt = new Map();
  if (blinken) $$('[data-w]', strecke).forEach((e) => alt.set(schluessel(e), e.textContent));

  const blatt = { freigegeben: z.freigegeben };
  if (b.fehlt) platz('angaben').innerHTML = A.angaben(b, modell); // nennt die angenommene Fläche
  platz('kalkulation').innerHTML = A.kalkulation(b, modell);
  platz('notizen').innerHTML = A.notizen(b);
  zeichneDokument();
  platz('ergebnis').innerHTML = A.ergebnis(b, modell);
  platz('kalender').innerHTML = A.kalender(b, modell);
  platz('vorschlaege').innerHTML = A.vorschlaege(b, modell);
  platz('blatt').innerHTML = A.mini(b, modell, blatt);
  platz('pruefliste').innerHTML = A.pruefliste(b, modell);
  platz('antwort').innerHTML = z.freigegeben ? A.antwort(b, modell) : '';
  platz('naechste').innerHTML = z.freigegeben ? A.naechste(z.beispiel) : '';
  // Fenster im Kalender sind im Ruhezustand sichtbar.
  $$('[data-h]', platz('kalender')).forEach((e) => e.classList.add('an'));

  if (blinken) {
    $$('[data-w]', strecke).forEach((e) => {
      const vorher = alt.get(schluessel(e));
      if (vorher !== undefined && vorher !== e.textContent) e.classList.add('blink');
    });
  }
  const zurueck = $('[data-zuruecksetzen]', strecke);
  if (zurueck) zurueck.hidden = !modell.geaendert;
  zeichneFreigabe();
  zeichneStandzeilen();
  passeBlattAn();
}
// An Station 4 fehlen auf dem Blatt noch die Termine, die sucht erst Station 5. Nach der Freigabe stehen sie auch hier.
const mitTerminen = () => z.station !== 4 || z.freigegeben;
function zeichneDokument() {
  platz('dokument').innerHTML = A.mini(bsp(), modell, { freigegeben: z.freigegeben, teile: true, stumm: false, termine: z.freigegeben });
}
const schluessel = (e) => `${e.closest('[data-platz]')?.dataset.platz}/${e.dataset.w}`;

function zeichneStandzeilen() {
  const zeilen = A.standzeilen(bsp(), modell, z.freigegeben);
  STATIONEN.forEach((s, i) => { $('.st-stand', stationEl(s.n)).textContent = zeilen[i]; });
}

// Vor der Freigabe liegt die Prüfliste neben dem Blatt, danach die Antwort. Das Blatt wird unterschrieben.
function zeichneFreigabe() {
  inhaltEl(6).classList.toggle('ist-frei', z.freigegeben);
  $$('.mini', strecke).forEach((e) => {
    $('.blatt', e).classList.toggle('ist-freigegeben', z.freigegeben);
    const band = $('.band--blatt', e);
    if (band) band.outerHTML = A.blattBand(z.freigegeben);
  });
  $('#freigabe-text').textContent = z.verfallen
    ? 'Zahl geändert. Die Freigabe ist zurückgesetzt, bitte neu freigeben.'
    : 'Erst mit deinem Klick entsteht die Antwort. Gesendet wird nichts.';
  zeichneDruck();
}

// ---------- Drucken: Wer die Seite druckt, bekommt das Blatt (css/druck.css) ----------

// Gross zu sehen ist entweder das Blatt der Demo oder das Beispiel aus dem Auftakt. Gedruckt wird, was man sieht.
let gezeigt = null;
const vonDemo = () => ({ b: bsp(), m: modell, frei: z.freigegeben, termine: mitTerminen() });
const vonAuftakt = () => ({ b: BEISPIELE[AUFTAKT], m: auftaktModell(), frei: false, termine: true, auftakt: true });
const blattName = () => { const { b, m } = gezeigt || vonDemo(); return `${b.richt ? 'Richtofferte' : 'Offerte'}_${m.offertNr}`; };

function zeichneDruck() {
  const druck = $('#druck');
  const { b, m, frei, termine } = gezeigt || vonDemo();
  druck.innerHTML = A.dokument(b, m, { freigegeben: frei, ebene: 1, termine });
  const blatt = $('.blatt', druck);
  if (!frei) blatt.insertAdjacentHTML('afterbegin', '<p class="druck-entwurf" aria-hidden="true">Entwurf</p>');
  blatt.insertAdjacentHTML('beforeend', '<p class="druck-vermerk">Demo von marius-koenig.ch · Betrieb, Personen und Preise sind erfunden</p>');
}

// In einem fremden Rahmen (Vorschau als Claude-Artefakt) ist Drucken gesperrt. Dort gibt es den Knopf nicht.
const imFremdenRahmen = () => { try { return window.self !== window.top && !window.frameElement; } catch { return true; } };

let seitenTitel = '', druckGing = false;
// Der Titel der Seite wird im Druckfenster zum Dateinamen des PDF.
window.addEventListener('beforeprint', () => {
  druckGing = true;
  zeichneDruck();
  if (!seitenTitel) { seitenTitel = document.title; document.title = blattName(); }
});
window.addEventListener('afterprint', () => { if (seitenTitel) { document.title = seitenTitel; seitenTitel = ''; } });

function drucke() {
  druckGing = false;
  try { window.print(); } catch { /* in einer eingebetteten Vorschau gesperrt */ }
  setTimeout(() => {
    if (!druckGing) $('#gross-hinweis').textContent = 'Kein Druckfenster? Dann lässt dieser Browser das Drucken hier nicht zu. Versuch es im Menü des Browsers unter «Drucken».';
  }, 1500);
}

// ---------- Das Blatt in den freien Platz einpassen ----------

const BLATT = { breite: 794, hoehe: 1123 }; // A4 bei 96 Punkten pro Zoll, wie in offerte.css
const zwischen = (x, min, max) => Math.min(max, Math.max(min, x));

// Das ganze Blatt soll zwischen Strecke und Steuerleiste Platz haben, samt Klebeband darüber.
function passeBlattAn() {
  const fenster = document.documentElement.clientHeight; // bleibt am Handy gleich, wenn die Adresszeile verschwindet
  const fest = $('.mkr-top').offsetHeight + steuer.offsetHeight + $('.st-titel', stationEl(1)).offsetHeight;
  let s;
  if (breit.matches) {
    const frei = fenster - fest - 56;                      // Abstände und Klebeband
    s = zwischen(Math.min(frei / BLATT.hoehe, (strecke.clientWidth * 0.48) / BLATT.breite), 0.33, 0.9);
  } else {
    const frei = fenster - fest - 200;                     // darüber der Satz, darunter das Total
    const platzBreite = strecke.clientWidth - 30;
    s = Math.min(platzBreite / BLATT.breite, Math.max(frei / BLATT.hoehe, Math.min(0.33, platzBreite / BLATT.breite)));
  }
  strecke.style.setProperty('--s', s.toFixed(4));
  richteNotizen(s);
}

// Jede Randnotiz auf die Höhe ihres Teils setzen und die Linie zum Blatt ziehen.
function richteNotizen(s) {
  const feld = platz('notizen'), blatt = $('.blatt', platz('dokument'));
  if (!breit.matches || !feld.offsetParent) return;
  const satz = $('.st-satz', inhaltEl(4)).getBoundingClientRect(), kasten = feld.getBoundingClientRect();
  const breite = 56;                                       // Breite der Linien, wie in werkbank.css
  let frei = 0;                                            // unterhalb ist noch Platz
  $$('.nz', feld).forEach((notiz) => {
    const k = notiz.dataset.h, teil = $(`[data-a="${k}"]`, blatt);
    const ziel = (teil.offsetTop + Math.min(teil.offsetHeight, k === '6' ? 120 : 400) / 2) * s;
    const hoch = notiz.offsetHeight;
    // Reicht der Satz links daneben bis hierher, rückt die Notiz darunter und die Linie knickt ab.
    if (satz.right + 16 > notiz.getBoundingClientRect().left) frei = Math.max(frei, satz.bottom - kasten.top + 14);
    const y = Math.max(ziel, frei + hoch / 2);
    frei = y + hoch / 2 + 8;
    notiz.style.top = `${(y - hoch / 2).toFixed(1)}px`;
    const linie = $(`.nz-linie[data-h="${k}"]`, feld);
    $('path', linie).setAttribute('d', `M0 ${y.toFixed(1)}H${breite * 0.3}L${breite * 0.7} ${ziel.toFixed(1)}H${breite}`);
    const punkt = $('circle', linie);
    punkt.setAttribute('cx', breite); punkt.setAttribute('cy', ziel.toFixed(1));
  });
}

// ---------- Das Blatt gross ansehen ----------

// was: «blatt» oder «mail». Die E-Mail gibt es nur zum Beispiel aus dem Auftakt.
function fuelleGross(was) {
  const { b, m, frei, termine, auftakt } = gezeigt;
  const art = b.richt ? 'Richtofferte' : 'Offerte', mail = was === 'mail';
  $('#gross-titel').innerHTML = mail ? 'Die Anfrage' : `${art} <span class="nr">${m.offertNr}</span>`;
  $('#gross-blatt').innerHTML = mail ? A.mail(b, m, { markiert: true }) : A.blattBand(frei) + A.dokument(b, m, { freigegeben: frei, ebene: 2, termine });
  $('#gross-wahl').hidden = !auftakt;
  $$('#gross-wahl button').forEach((k) => k.setAttribute('aria-pressed', k.dataset.zeig === was ? 'true' : 'false'));
  const gesperrt = imFremdenRahmen();
  $('#gross-druck').hidden = gesperrt || mail;
  document.documentElement.classList.toggle('im-rahmen', gesperrt);
  $('#gross-hinweis').textContent = mail ? 'Farbig sind die Stellen, die auf der Offerte landen. Betrieb und Personen sind erfunden.'
    : gesperrt ? 'Eine Seite A4. Drucken oder als PDF sichern geht auf der Website, in dieser Vorschau ist es gesperrt.' : `Gedruckt wird nur das Blatt: eine Seite A4 mit dem Vermerk «Demo».${frei ? '' : ' Vor der Freigabe steht «Entwurf» quer darüber.'}`;
}

function zeigeGross(von, was = 'blatt', quelle = vonDemo()) {
  pausiere();
  gezeigt = quelle;
  fuelleGross(was);
  gross.showModal();
  gross.scrollTop = 0;
  if (was === 'mail') {
    if (!ruhig.matches) $('.mail', gross).animate([{ opacity: 0, transform: 'translateY(18px) scale(.96)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.2, .8, .2, 1)' });
    return;
  }
  // Das Blatt wächst aus der Miniatur heraus. Nur, wenn beide gleich gesetzt sind (am Handy ist die grosse Fassung einspaltig).
  const naheliegend = von ? [von, ...$$('.mini', von), ...$$('.mini', inhaltEl(z.station))] : [];
  const mini = naheliegend.find((e) => e.matches('.mini') && e.offsetWidth);
  const blatt = $('.blatt', gross);
  if (ruhig.matches || !mini || blatt.offsetWidth < 700) return;
  const a = mini.getBoundingClientRect(), e = blatt.getBoundingClientRect();
  blatt.animate([
    { transformOrigin: '0 0', transform: `translate(${a.left - e.left}px, ${a.top - e.top}px) scale(${a.width / e.width})` },
    { transformOrigin: '0 0', transform: 'none' },
  ], { duration: 360, easing: 'cubic-bezier(.2, .8, .2, 1)' });
}

// ---------- Ablauf: Schritte mit Zeitpunkten, die man pausieren und überspringen kann ----------

const ablauf = {
  schritte: [], timer: [], beginn: 0, vergangen: 0, aktiv: false, pausiert: false, amEnde: null,

  starte(schritte, amEnde) {
    this.verwerfe();
    this.schritte = schritte.slice().sort((a, b) => a.t - b.t);
    this.amEnde = amEnde;
    this.vergangen = 0; this.aktiv = true; this.pausiert = false;
    this.plane();
  },
  plane() {
    this.beginn = performance.now();
    this.timer = this.schritte.map((s) => setTimeout(() => {
      this.schritte = this.schritte.filter((x) => x !== s);
      s.tun(false);
      if (!this.schritte.length) this.schliesse();
    }, Math.max(0, s.t - this.vergangen)));
  },
  pause() {
    if (!this.aktiv || this.pausiert) return;
    this.timer.forEach(clearTimeout); this.timer = [];
    this.vergangen += performance.now() - this.beginn;
    this.pausiert = true;
  },
  weiter() {
    if (!this.aktiv || !this.pausiert) return;
    this.pausiert = false;
    this.plane();
  },
  // Alles Restliche sofort ausführen. «still» = ohne den Abschluss zu melden (bei Stationswechsel).
  beende(still = false) {
    if (!this.aktiv) return;
    this.timer.forEach(clearTimeout); this.timer = [];
    const rest = this.schritte; this.schritte = [];
    rest.forEach((s) => s.tun(true));
    $$('.flug').forEach((e) => e.remove());
    this.schliesse(still);
  },
  schliesse(still = false) {
    const amEnde = this.amEnde;
    this.aktiv = false; this.pausiert = false; this.amEnde = null;
    if (!still && amEnde) amEnde();
  },
  verwerfe() {
    this.timer.forEach(clearTimeout);
    this.timer = []; this.schritte = []; this.aktiv = false; this.pausiert = false; this.amEnde = null;
  },
  dauer(schritte) { return schritte.reduce((m, s) => Math.max(m, s.t), 0); },
};

let warteTimer = null;   // Lesepause zwischen zwei Stationen beim Abspielen
let spurAnim = null;     // Farbspur, die während einer Station zur nächsten wächst

function stoppeSpur() { if (spurAnim) { spurAnim.cancel(); spurAnim = null; } }
function starteSpur(n, dauer) {
  stoppeSpur();
  if (ruhig.matches) return; // bei reduzierter Bewegung füllt sich die Spur erst mit der nächsten Station
  const farbe = $(breit.matches ? '.st-spur i' : '.st-linie i', stationEl(n));
  if (!farbe || !farbe.animate) return;
  const achse = breit.matches ? 'scaleX' : 'scaleY';
  spurAnim = farbe.animate([{ transform: `${achse}(0)` }, { transform: `${achse}(1)` }], { duration: dauer, easing: 'linear', fill: 'forwards' });
}

// Vorzustand herstellen, ohne dass der Übergang sichtbar zurückläuft.
function ohneUebergang(wurzel, tun) {
  wurzel.classList.add('ohne-uebergang');
  tun();
  void wurzel.offsetWidth;
  wurzel.classList.remove('ohne-uebergang');
}

// Allgemein: Elemente mit data-a="k" erscheinen bei Schritt k, Elemente mit data-h="k" leuchten dazu auf.
function schritteAllgemein(wurzel, takt, mitfuehren) {
  ohneUebergang(wurzel, () => {
    $$('[data-a]', wurzel).forEach((e) => e.classList.add('vor'));
    $$('[data-h]', wurzel).forEach((e) => e.classList.remove('an'));
  });
  const max = Math.max(0, ...$$('[data-a],[data-h]', wurzel).map((e) => Number(e.dataset.a || e.dataset.h)));
  const s = [];
  for (let k = 1; k <= max; k++) {
    s.push({ t: 200 + (k - 1) * takt, tun: (sofort) => {
      const teile = $$(`[data-a="${k}"]`, wurzel);
      teile.forEach((e) => e.classList.remove('vor'));
      $$(`[data-h="${k}"]`, wurzel).forEach((e) => e.classList.add('an'));
      if (mitfuehren && !sofort) begleite(teile[teile.length - 1]);
    } });
  }
  s.push({ t: 200 + max * takt, tun: () => {} });
  return s;
}

// Station 2: Stelle markieren, Wert fliegt in die Karte, Zeile füllt sich.
function schritteVerstehen(wurzel, takt) {
  const b = bsp();
  ohneUebergang(wurzel, () => {
    $$('.m, .ka-zeile, [data-rueck], [data-hinweis]', wurzel).forEach((e) => e.classList.remove('an'));
  });
  const s = [];
  let t = 400;
  for (const feld of Object.keys(FELDER)) {
    const zeile = $(`.ka-zeile[data-feld="${feld}"]`, wurzel);
    const marken = $$(`.m[data-f="${feld}"]`, wurzel);
    if (b.fehlt && b.fehlt.feld === feld) {
      s.push({ t, tun: () => zeile.classList.add('an') });
      s.push({ t: t + 550, tun: () => $('[data-rueck]', wurzel)?.classList.add('an') });
      t += takt + 250;
      continue;
    }
    s.push({ t, tun: (sofort) => { marken.forEach((e) => e.classList.add('an')); if (!sofort) begleite(zeile, 8); } });
    s.push({ t: t + 360, tun: (sofort) => { if (!sofort && marken[0]) fliege(marken[0], $('.ka-wert', zeile), feld); } });
    s.push({ t: t + 360 + 470, tun: () => zeile.classList.add('an') });
    t += takt;
  }
  s.push({ t, tun: (sofort) => {
    $('[data-hinweis]', wurzel)?.classList.add('an');
    if (!sofort) begleite($('[data-rueck], [data-hinweis]', wurzel));
  } });
  s.push({ t: t + 350, tun: () => {} });
  return s;
}

// Ein Wert fliegt von der markierten Stelle im Text zu seiner Zeile in der Karte.
function fliege(von, nach, feld) {
  const a = von.getClientRects()[0] || von.getBoundingClientRect();
  const b = nach.getBoundingClientRect();
  const chip = document.createElement('span');
  chip.className = `flug t-${feld}`;
  chip.textContent = nach.textContent;
  document.body.appendChild(chip);
  // Am Handy steht die Stelle oft rechts am Rand: Der Zettel startet so, dass er ganz im Bild ist.
  const links = Math.max(8, Math.min(a.left, document.documentElement.clientWidth - chip.offsetWidth - 10));
  chip.style.left = `${links}px`;
  chip.style.top = `${a.top - 3}px`;
  const dx = b.left - links - 8, dy = b.top - a.top + 1;
  const anim = chip.animate([
    { transform: 'translate(0, 0) scale(.92)', opacity: 0 },
    { transform: 'translate(0, 0) scale(1)', opacity: 1, offset: 0.14 },
    { transform: `translate(${dx}px, ${dy}px) scale(1)`, opacity: 1, offset: 0.86 },
    { transform: `translate(${dx}px, ${dy}px) scale(1)`, opacity: 0 },
  ], { duration: 640, easing: 'cubic-bezier(.45, 0, .2, 1)' });
  anim.onfinish = anim.oncancel = () => chip.remove();
}

// Station 5: Der Kalender wird Woche für Woche abgesucht, dann leuchten die Fenster auf.
function schritteTermin(wurzel, takt) {
  ohneUebergang(wurzel, () => $$('[data-h]', wurzel).forEach((e) => e.classList.remove('an')));
  const wochen = $$('.pw[data-woche]', wurzel);
  const s = [];
  const letzteWoche = modell.fenster.length ? modell.kalender[modell.fenster[modell.fenster.length - 1].bis].woche : wochen.length - 1;
  let t = 350;
  wochen.forEach((w, i) => {
    if (i > letzteWoche) return;
    s.push({ t, tun: (sofort) => {
      if (sofort) return;
      w.classList.add('sucht');
      setTimeout(() => w.classList.remove('sucht'), 520);
    } });
    t += takt;
    modell.fenster.forEach((f) => {
      if (modell.kalender[f.bis].woche !== i) return;
      s.push({ t: t + 80, tun: () => $$(`[data-h="${f.nr + 1}"]`, wurzel).forEach((e) => e.classList.add('an')) });
      t += 620;
    });
  });
  s.push({ t: t + 300, tun: (sofort) => {
    $$('[data-h]', wurzel).forEach((e) => e.classList.add('an'));
    if (!sofort) begleite(ergebnisVon(5));
  } });
  return s;
}

function schritteFuer(n) {
  const wurzel = inhaltEl(n);
  const takt = TAKT[n].schritt;
  if (n === 2) return schritteVerstehen(wurzel, takt);
  if (n === 5) return schritteTermin(wurzel, takt);
  return schritteAllgemein(wurzel, takt, n === 3 || n === 4);
}

// ---------- Stationen wechseln ----------

const grenze = (n, min, max) => Math.min(max, Math.max(min, Math.round(Number(n)) || min));

function geheZu(n, { animieren = true, folgen = true, getippt = false } = {}) {
  n = grenze(n, 1, STATIONEN.length);
  clearTimeout(warteTimer);
  ablauf.beende(true);
  stoppeSpur();
  const vorher = breit.matches ? 0 : stationEl(n).getBoundingClientRect().top;
  z.station = n;
  z.erreicht = Math.max(z.erreicht, n);
  z.frisch = false;
  z.selbst = false;
  zeichneStrecke();
  passeBlattAn();
  if (folgen) {
    if (!breit.matches) halteKopf(n, vorher, getippt);
    folge(n);
    if (n === STATIONEN.length) begleite($('#freigeben')); // kleines Handy: Der Knopf soll im Bild sein
  }
  const s = STATIONEN[n - 1];
  ansage.textContent = `Station ${n} von ${STATIONEN.length}, ${s.name}. ${s.satz}`;

  if (animieren && !ruhig.matches) {
    const schritte = schritteFuer(n);
    if (z.spielt && n < STATIONEN.length) starteSpur(n, ablauf.dauer(schritte) + TAKT[n].lesen);
    ablauf.starte(schritte, () => stationFertig(n));
  } else {
    stationFertig(n, ruhig.matches ? 1400 : 0);
  }
  zeichneSteuer();
}
// Vor- und Zurückspringen: Animiert wird nur, was der Betrachter noch nicht gesehen hat.
const springeZu = (n, getippt = false) => { z.spielt = false; geheZu(n, { animieren: n > z.erreicht, getippt }); };

function stationFertig(n, zusatz = 0) {
  if (z.spielt) {
    if (n < STATIONEN.length) {
      clearTimeout(warteTimer);
      const pause = TAKT[n].lesen + zusatz;
      warteTimer = setTimeout(() => geheZu(n + 1), pause);
      // Ohne Animation führt nichts die Seite mit: nach der halben Zeit einmal zum Ergebnis schneiden.
      if (ruhig.matches) setTimeout(() => { if (z.spielt && z.station === n) begleite(ergebnisVon(n)); }, pause * 0.45);
    } else {
      z.spielt = false;
    }
  }
  zeichneSteuer();
}

function zeichneStrecke() {
  STATIONEN.forEach((s) => {
    const el = stationEl(s.n);
    const aktiv = s.n === z.station;
    el.classList.toggle('is-aktiv', aktiv);
    inhaltEl(s.n).classList.toggle('is-aktiv', aktiv);
    el.classList.toggle('is-fertig', !aktiv && s.n <= z.erreicht);
    el.classList.toggle('is-offen', s.n > z.erreicht);
    el.classList.toggle('hat-spur', s.n < z.erreicht);
    const kopf = $('.st-kopf', el);
    if (aktiv) kopf.setAttribute('aria-current', 'step'); else kopf.removeAttribute('aria-current');
  });
  strecke.dataset.station = z.station;
}

function zeichneSteuer() {
  const knopf = $('#spielen');
  knopf.classList.toggle('spielt', z.spielt);
  steuer.classList.toggle('ist-schluss', z.station === STATIONEN.length); // hier ist «Freigeben» der Hauptknopf
  const zeile = $('#steuer-naechste');
  zeile.hidden = !(z.freigegeben && z.station === STATIONEN.length);
  if (!zeile.hidden) zeile.innerHTML = A.naechsteZeile(z.beispiel);
  const [lang, kurz] = z.spielt ? ['Pause', 'Pause']
    : z.frisch ? ['Ablauf starten', 'Start']
      : z.station === STATIONEN.length ? ['Nochmals abspielen', 'Nochmals'] : ['Weiter abspielen', 'Abspielen'];
  $('#spielen-lang').textContent = lang;
  $('#spielen-kurz').textContent = kurz;
  $('#zurueck').setAttribute('aria-disabled', z.station === 1 ? 'true' : 'false');
  $('#weiter').setAttribute('aria-disabled', z.station === STATIONEN.length ? 'true' : 'false');
  $('#stand').textContent = `Station ${z.station} von ${STATIONEN.length}`;
  // Solange eine Station läuft, bleibt ihre Standzeile leer: Das Ergebnis steht erst am Schluss fest.
  STATIONEN.forEach((s) => stationEl(s.n).classList.toggle('is-laufend', ablauf.aktiv && s.n === z.station));
  // Läuft etwas, steht hier «Überspringen». In der Pause steht an derselben Stelle wieder «Direkt zum Ergebnis».
  const pause = ablauf.pausiert && z.station < STATIONEN.length;
  $('#ueberspringen').hidden = !ablauf.aktiv || pause;
  $('#zumschluss').hidden = (ablauf.aktiv && !pause) || z.station === STATIONEN.length;
}

// ---------- Mitscrollen ----------

const kopfHoehe = () => $('.mkr-top').offsetHeight;
let zielY = 0; // wohin zuletzt gescrollt wurde, auch wenn die Fahrt noch läuft

function scrolle(y, sofort = false) {
  zielY = Math.max(0, Math.round(y));
  window.scrollTo({ top: zielY, behavior: sofort || ruhig.matches ? 'auto' : 'smooth' });
}

// Handy: Beim Wechsel klappt die alte Station zu, der Inhalt rutscht um deren Höhe hoch. Ein angetippter
// Kopf bleibt darum zuerst unter dem Finger und fährt dann nach oben. Beim Abspielen startet die neue
// Station gleich unter den erledigten: Man sieht kurz die abgehakte Liste.
function halteKopf(n, vorher, getippt) {
  const oben = kopfHoehe();
  const tiefstens = getippt ? window.innerHeight - steuer.offsetHeight - 60 : oben + (n - 1) * 52;
  const jetzt = stationEl(n).getBoundingClientRect().top;
  scrolle(window.scrollY + jetzt - zwischen(vorher, oben, tiefstens), true);
}

// Die aktive Station in den Blick holen, aber nur wenn sie nicht schon gut sichtbar ist.
function folge(n) {
  let ziel = strecke, oben = kopfHoehe() + 10;
  if (!breit.matches) {
    // Handy: Station 2 so einstellen, dass E-Mail und Karte zusammen sichtbar sind
    // (der Stationskopf bleibt haften). Sonst beginnt das Bild beim Stationskopf.
    const el = stationEl(n);
    if (n === 2) { ziel = $('.buehne', inhaltEl(n)); oben = kopfHoehe() + $('.st-titel', el).offsetHeight + 6; }
    else { ziel = el; oben = kopfHoehe(); }
  }
  const r = ziel.getBoundingClientRect();
  let noetig = Math.abs(r.top - oben) > 4;
  if (breit.matches) {
    // Breit: nur scrollen, wenn die Strecke verdeckt ist oder die Bühne unten nicht ganz ins Bild passt.
    const unten = inhaltEl(n).getBoundingClientRect().bottom;
    noetig = r.top < oben - 4 || (unten > window.innerHeight - steuer.offsetHeight && r.top > oben + 4);
  }
  if (noetig) scrolle(window.scrollY + r.top - oben); else zielY = window.scrollY;
}

// Was gerade erscheint, bleibt über der Steuerleiste im Bild. Es wird nur nach unten nachgeführt
// und nicht mehr, sobald der Betrachter selbst scrollt.
function begleite(el, luft = 14) {
  if (!el || z.selbst || !el.offsetParent) return;
  const r = el.getBoundingClientRect();
  const kante = window.innerHeight - steuer.offsetHeight - luft;
  const oben = kopfHoehe() + (breit.matches ? 0 : $('.st-titel', stationEl(z.station)).offsetHeight) + 6;
  const noetig = r.bottom + window.scrollY - kante;
  const hoechstens = r.top + window.scrollY - oben;
  const y = Math.min(noetig, hoechstens);
  if (y > zielY + 4) scrolle(y);
}

// Das Stück, das am Ende einer Station zu sehen sein soll.
function ergebnisVon(n) {
  const w = inhaltEl(n);
  if (n === 2) return $('[data-rueck], [data-hinweis]', w) || $('.ka-zeile:last-child', w);
  if (n === 3) return $('.zettel', w);
  if (n === 4) return $('.ergebnis', w);
  if (n === 5) return $('.vs-hinweis', w) || $('.vs-liste', w);
  return null;
}

// ---------- Abspielen ----------

let spielStart = 0;
function spiele() {
  if (z.spielt) { pausiere(); return; }
  z.spielt = true;
  z.selbst = false; // wer weiter abspielt, will wieder mitgeführt werden
  spielStart = performance.now();
  if (ablauf.aktiv && ablauf.pausiert) {
    ablauf.weiter();
    folge(z.station);
    if (spurAnim) spurAnim.play();
  } else if (z.frisch) {
    geheZu(1);
  } else if (z.station >= STATIONEN.length) {
    neuStart();
    z.spielt = true;
    geheZu(1);
  } else if (ablauf.aktiv) {
    // Animation läuft schon (Schritt für Schritt gestartet): einfach weiterlaufen lassen.
  } else {
    geheZu(z.station + 1);
  }
  zeichneSteuer();
}

function pausiere() {
  if (!z.spielt) return;
  z.spielt = false;
  clearTimeout(warteTimer);
  ablauf.pause();
  if (spurAnim) spurAnim.pause();
  zeichneSteuer();
}

// Zurück auf Anfang, gleiche Anfrage, Eingaben bleiben.
function neuStart() {
  clearTimeout(warteTimer);
  ablauf.beende(true);
  stoppeSpur();
  z.station = 1; z.erreicht = 1; z.freigegeben = false; z.verfallen = false; z.spielt = false; z.frisch = true;
  zeichneErgebnisse(false);
  zeichneStrecke();
  zeichneSteuer();
}

function waehle(i) {
  clearTimeout(warteTimer);
  ablauf.verwerfe();
  $$('.flug').forEach((e) => e.remove());
  stoppeSpur();
  z.selbst = false;
  z.beispiel = grenze(i, 0, BEISPIELE.length - 1);
  z.station = 1; z.erreicht = 1; z.freigegeben = false; z.verfallen = false; z.spielt = false; z.frisch = true; z.eingaben = {};
  vorher = null;
  const radio = $(`#wahl input[value="${z.beispiel}"]`);
  if (radio) radio.checked = true;
  setzeEin();
  zeichneStrecke();
  zeichneSteuer();
  ansage.textContent = `Anfrage gewählt: ${bsp().wahl.lang}, ${bsp().wahl.art}.`;
}

// ---------- Eingaben: Fläche und Ansatz ----------

const gilt = (feld) => (feld === 'flaeche' ? modell.flaeche : modell.ansatz);
const schreibe = (feld, wert) => (feld === 'flaeche' ? String(wert) : wert.toFixed(2));
const moeglich = (feld, wert) => wert !== null && wert >= GRENZEN[feld].min && wert <= GRENZEN[feld].max;
let vorher = null;       // die Zahl, die galt, bevor im Feld getippt wurde
let ansageTimer = null;

function setzeZahl(feld, wert, quelle) {
  if (wert === gilt(feld)) return; // nichts geändert, nichts neu zeichnen
  const standard = feld === 'flaeche' ? bsp().flaeche : bsp().positionen.find((p) => p.haupt).ansatz;
  if (wert === standard) delete z.eingaben[feld]; else z.eingaben[feld] = wert;
  neuGerechnet();
  // Die anderen Felder mit derselben Zahl nachführen (nicht das, in dem gerade getippt wird). Ein alter Hinweis dort gilt nicht mehr.
  $$(`[data-eingabe="${feld}"]`, strecke).forEach((el) => { if (el !== quelle) { el.value = schreibe(feld, wert); meldeFeld(el, ''); } });
}

// Nach jeder geänderten Zahl: neu rechnen, neu zeichnen, eine Freigabe verfällt.
function neuGerechnet() {
  if (z.spielt) pausiere();
  if (z.freigegeben) z.verfallen = true;
  z.freigegeben = false;
  ablauf.beende(true);
  rechne();
  zeichneErgebnisse(true);
  zeichneSteuer();
  clearTimeout(ansageTimer);
  ansageTimer = setTimeout(() => {
    ansage.textContent = `Neu gerechnet: ${modell.flaeche} m² zu CHF ${betrag(modell.ansatz)}, Total CHF ${betrag(modell.total)}.`;
  }, 700);
}

// Zeile unter dem Feld. Eine Zahl, die nicht möglich ist, wird gemeldet und nie still ersetzt.
function meldeFeld(el, text, falsch = false) {
  if (falsch) el.setAttribute('aria-invalid', 'true'); else el.removeAttribute('aria-invalid');
  const zeile = document.getElementById(`${el.id}-g`);
  if (zeile.textContent === text) return;
  zeile.textContent = text;
  zeile.hidden = !text;
  if (text) { clearTimeout(ansageTimer); ansage.textContent = text; }
}

function gibFrei() {
  if (z.freigegeben) return;
  z.freigegeben = true;
  z.verfallen = false;
  platz('antwort').innerHTML = A.antwort(bsp(), modell);
  platz('naechste').innerHTML = A.naechste(z.beispiel);
  zeichneDokument();
  zeichneFreigabe();
  zeichneStandzeilen();
  zeichneSteuer();
  ansage.textContent = 'Freigegeben. Die Antwort liegt als Entwurf bereit. Demo: Nichts wurde gesendet.';
  // Der Knopf ist jetzt weg. Fokus und Bild gehen zur Überschrift der Antwort. Zuerst messen, dann
  // bewegen: Die Animation verschiebt den Entwurf, sonst landet man daneben.
  const titel = $('#antwort-titel');
  if (!titel.offsetParent) return; // Station 6 ist gerade nicht offen (Test-Haken)
  const oben = titel.getBoundingClientRect().top;
  titel.focus({ preventScroll: true });
  if (breit.matches) folge(6);
  else scrolle(window.scrollY + oben - (kopfHoehe() + $('.st-titel', stationEl(6)).offsetHeight + 12));
  if (!ruhig.matches) $('.entwurf', platz('antwort')).classList.add('kommt');
}

function nimmZurueck() {
  z.freigegeben = false;
  platz('antwort').innerHTML = '';
  platz('naechste').innerHTML = '';
  zeichneDokument();
  zeichneFreigabe();
  zeichneStandzeilen();
  zeichneSteuer();
  folge(6);
  $('#freigeben').focus({ preventScroll: true });
  ansage.textContent = 'Freigabe zurückgenommen. Der Entwurf ist wieder weg.';
}

// ---------- Bedienung ----------

function verdrahte() {
  strecke.addEventListener('click', (e) => {
    const kopf = e.target.closest('.st-kopf');
    if (kopf) { springeZu(Number(kopf.closest('.st').dataset.n), true); return; }

    const klein = e.target.closest('[data-gross]');
    if (klein) { zeigeGross(klein); return; }


    const schritt = e.target.closest('.zahl-knopf');
    if (schritt) {
      const feld = schritt.closest('.zahl').dataset.zahl, el = $('input', schritt.closest('.zahl'));
      const neu = begrenze(feld, gilt(feld) + Number(schritt.dataset.schritt) * GRENZEN[feld].schritt);
      if (neu === gilt(feld)) meldeFeld(el, A.grenzeText(feld, neu)); // am Anschlag
      else { meldeFeld(el, ''); setzeZahl(feld, neu, null); }
      return;
    }
    const sprung = e.target.closest('[data-gehe]');
    if (sprung) { springeZu(Number(sprung.dataset.gehe)); $('.st-kopf', stationEl(z.station)).focus({ preventScroll: true }); return; }

    if (e.target.closest('[data-zuruecksetzen]')) {
      z.eingaben = {};
      neuGerechnet();
      $$('[data-eingabe]', strecke).forEach((el) => { el.value = schreibe(el.dataset.eingabe, gilt(el.dataset.eingabe)); meldeFeld(el, ''); });
      $('.zahl-knopf', platz('grundlagen')).focus({ preventScroll: true }); // nicht ins Feld: Am Handy ginge sonst die Tastatur auf
      return;
    }
    if (e.target.closest('#freigeben')) { gibFrei(); return; }
    if (e.target.closest('#zuruecknehmen')) { nimmZurueck(); }
  });

  // «Andere Anfrage ansehen» steht am Handy unter dem Entwurf, breit in der Steuerleiste.
  $('#werkbank').addEventListener('click', (e) => {
    const knopf = e.target.closest('[data-naechste]');
    if (!knopf) return;
    waehle(Number(knopf.dataset.naechste));
    spiele();
    $('#st1-kopf').focus({ preventScroll: true });
  });

  // Tippen: Jede mögliche Zahl gilt sofort. Steht etwas anderes im Feld, gilt wieder die Zahl von vorher. Beim
  // Verlassen des Feldes ändert sich darum nichts mehr am Blatt, und der erste Klick auf einen Knopf kommt an.
  strecke.addEventListener('focusin', (e) => {
    const el = e.target.closest('[data-eingabe]');
    if (!el) return;
    if (z.spielt) pausiere();
    vorher = gilt(el.dataset.eingabe);
  });
  strecke.addEventListener('input', (e) => {
    const el = e.target.closest('[data-eingabe]');
    if (!el) return;
    const feld = el.dataset.eingabe, zahl = zahlAus(el.value);
    vorher ??= gilt(feld);
    setzeZahl(feld, moeglich(feld, zahl) ? begrenze(feld, zahl) : vorher, el);
    const zuGross = zahl !== null && zahl > GRENZEN[feld].max; // zu klein ist beim Tippen normal: «1» auf dem Weg zu «13.50»
    meldeFeld(el, zuGross ? A.grenzeText(feld, vorher) : '', zuGross);
  });
  strecke.addEventListener('change', (e) => {
    const el = e.target.closest('[data-eingabe]');
    if (!el) return;
    const feld = el.dataset.eingabe, text = el.value.trim(), zahl = zahlAus(text), wert = gilt(feld);
    el.value = schreibe(feld, wert);
    vorher = wert;
    if (text === '') meldeFeld(el, '');
    else if (zahl === null) meldeFeld(el, `«${text.slice(0, 20)}» ist keine Zahl. Gerechnet wird weiter mit ${feld === 'flaeche' ? `${wert} m²` : `CHF ${betrag(wert)}`}.`);
    else if (!moeglich(feld, zahl)) meldeFeld(el, A.grenzeText(feld, wert));
    else if (zahl !== wert) meldeFeld(el, feld === 'flaeche' ? `Auf ganze Quadratmeter gerundet: ${wert} m².` : `Auf 5 Rappen gerundet: CHF ${betrag(wert)}.`);
    else meldeFeld(el, '');
  });
  strecke.addEventListener('keydown', (e) => {
    const el = e.target.closest('[data-eingabe]');
    if (!el) return;
    const feld = el.dataset.eingabe, richtung = { ArrowUp: 1, ArrowDown: -1 }[e.key];
    if (richtung) {
      e.preventDefault();
      const neu = begrenze(feld, gilt(feld) + richtung * (feld === 'flaeche' ? 1 : 0.5));
      if (neu === gilt(feld)) meldeFeld(el, A.grenzeText(feld, neu));
      else { meldeFeld(el, ''); setzeZahl(feld, neu, null); }
    } else if (e.key === 'Escape' && vorher !== null) { // zurück zur Zahl, die beim Hineinklicken dastand
      setzeZahl(feld, vorher, el);
      el.value = schreibe(feld, vorher);
      meldeFeld(el, '');
    }
  });
  strecke.addEventListener('animationend', (e) => {
    if (e.target.classList && e.target.classList.contains('blink')) e.target.classList.remove('blink');
  });

  // Auftakt: ein Klick öffnet E-Mail oder Blatt, der Knopf spielt genau diese Anfrage ab.
  verdrahteAuftakt((was, von) => zeigeGross(von, was, vonAuftakt()));
  $('#auftakt-start').addEventListener('click', () => {
    waehle(AUFTAKT);
    spiele();
    scrolle(window.scrollY + (breit.matches ? strecke : $('#werkbank')).getBoundingClientRect().top - kopfHoehe() - 10);
    $('#spielen').focus({ preventScroll: true });
  });

  // Station 2: Zeiger auf einer Stelle im Text oder einer Zeile der Karte zeigt das Gegenstück.
  const zwei = inhaltEl(2);
  const stelle = (el) => {
    const feld = el && !ablauf.aktiv ? el.dataset.f || el.dataset.feld : null;
    zwei.classList.toggle('zeigt-stelle', !!feld);
    $$('.m, .ka-zeile', zwei).forEach((x) => {
      x.classList.toggle('gemeint', (x.dataset.f || x.dataset.feld) === feld);
      if (x.matches('.ka-zeile.gemeint')) x.style.setProperty('--zf', getComputedStyle($('.tupfer', x)).getPropertyValue('--mf'));
    });
  };
  zwei.addEventListener('pointerover', (e) => stelle(e.target.closest('.m, .ka-zeile')));
  zwei.addEventListener('pointerleave', () => stelle(null));

  const pruefeAnfang = () => document.documentElement.classList.toggle('am-anfang', strecke.getBoundingClientRect().top > window.innerHeight - 170);
  window.addEventListener('scroll', pruefeAnfang, { passive: true });
  window.addEventListener('resize', pruefeAnfang);
  pruefeAnfang();

  $('#spielen').addEventListener('click', spiele);
  $('#weiter').addEventListener('click', () => { if (z.station < STATIONEN.length) springeZu(z.station + 1); });
  $('#zurueck').addEventListener('click', () => { if (z.station > 1) springeZu(z.station - 1); });
  $('#ueberspringen').addEventListener('click', () => {
    const spielte = z.spielt;
    ablauf.beende();
    begleite(ergebnisVon(z.station));
    if (spielte && spurAnim) { spurAnim.currentTime = Math.max(0, spurAnim.effect.getTiming().duration - TAKT[z.station].lesen); }
    zeichneSteuer();
    ($('#ueberspringen').hidden ? $('#spielen') : $('#ueberspringen')).focus({ preventScroll: true });
  });
  $('#zumschluss').addEventListener('click', () => {
    z.spielt = false;
    z.erreicht = STATIONEN.length;
    geheZu(STATIONEN.length, { animieren: false });
    $('#spielen').focus({ preventScroll: true });
  });

  // Wer beim Abspielen selbst scrollt, übernimmt: Der Ablauf pausiert.
  const uebernimm = () => { z.selbst = true; if (z.spielt) pausiere(); };
  window.addEventListener('wheel', (e) => {
    if (performance.now() - spielStart < 700 || Math.abs(e.deltaY) < 4) return; // Nachlauf vom Trackpad
    uebernimm();
  }, { passive: true });
  window.addEventListener('touchmove', uebernimm, { passive: true });
  window.addEventListener('keydown', (e) => {
    if (['PageDown', 'PageUp', 'Home', 'End', 'ArrowDown', 'ArrowUp'].includes(e.key) && !e.target.closest('input, textarea, select')) uebernimm();
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) pausiere(); });
  breit.addEventListener('change', () => { stoppeSpur(); ordneStrecke(); zeichneStrecke(); passeBlattAn(); });
  window.addEventListener('resize', passeBlattAn);
  if (document.fonts) document.fonts.ready.then(passeBlattAn);

  // Grosse Ansicht: Knopf, Escape (macht der Browser) oder ein Klick neben das Blatt schliesst sie.
  $('#gross-zu').addEventListener('click', () => gross.close());
  gross.addEventListener('click', (e) => { if (!e.target.closest('.blatt, .mail, .gross-kopf, .gross-hinweis')) gross.close(); });
  $('#gross-druck').addEventListener('click', drucke);
  gross.addEventListener('close', () => { $('#gross-blatt').innerHTML = ''; gezeigt = null; zeichneDruck(); });
  $('#gross-wahl').addEventListener('click', (e) => { const k = e.target.closest('[data-zeig]'); if (k) { fuelleGross(k.dataset.zeig); gross.scrollTop = 0; } });
}

// ---------- Zeit-Rechner ----------

function minutenText(min) {
  const std = Math.floor(min / 60), rest = Math.round(min % 60);
  if (std === 0) return `${rest} Min.`;
  if (rest === 0) return `${std} Std.`;
  return `${std} Std. ${rest} Min.`;
}

const RECHNER = ['r-anzahl', 'r-dauer', 'r-pruefen'].map((id) => document.getElementById(id));

function stelleRechner(el, wert, auchFeld = true) {
  el.dataset.gilt = wert;
  if (auchFeld) el.value = String(wert);
  zeichneRechner();
}
const meldeRechner = (text) => { const zeile = $('#rechner-grenze'); zeile.textContent = text; zeile.hidden = !text; };

function verdrahteRechner() {
  const feld = $('#rechner-felder');
  const lies = (el) => { const x = zahlAus(el.value); return x !== null && x >= Number(el.dataset.min) && x <= Number(el.dataset.max) ? Math.round(x) : null; };
  const rueckeUm = (el, richtung) => {
    const neu = Number(el.dataset.gilt) + richtung * Number(el.dataset.schritt);
    meldeRechner('');
    stelleRechner(el, zwischen(neu, Number(el.dataset.min), Number(el.dataset.max)));
  };
  feld.addEventListener('click', (e) => { const knopf = e.target.closest('.rz-knopf'); if (knopf) rueckeUm($('input', knopf.parentElement), Number(knopf.dataset.um)); });
  feld.addEventListener('input', (e) => { const x = lies(e.target); meldeRechner(''); if (x !== null) stelleRechner(e.target, x, false); });
  feld.addEventListener('change', (e) => {
    const el = e.target;
    if (lies(el) === null && el.value.trim()) meldeRechner(`Möglich sind ${el.dataset.min} bis ${el.dataset.max}. Gerechnet wird weiter mit ${el.dataset.gilt}.`);
    el.value = el.dataset.gilt;
  });
  feld.addEventListener('keydown', (e) => {
    const richtung = { ArrowUp: 1, ArrowDown: -1 }[e.key];
    if (richtung && e.target.matches('input')) { e.preventDefault(); rueckeUm(e.target, richtung); }
  });
  RECHNER.forEach((el) => { el.dataset.gilt = el.value; });
}

function zeichneRechner() {
  const [anzahl, dauer, pruefen] = RECHNER.map((el) => Number(el.dataset.gilt));
  const heute = anzahl * dauer, neu = anzahl * pruefen;
  const groesser = Math.max(heute, neu, 1);
  $('#b-heute').style.width = `${(heute / groesser) * 100}%`;
  $('#b-neu').style.width = `${(neu / groesser) * 100}%`;
  $('#w-heute').textContent = `${minutenText(heute)} pro Woche`;
  $('#w-neu').textContent = `${minutenText(neu)} pro Woche`;
  zeichneHaus(heute, neu);
  const unterschied = heute - neu;
  const satz = $('#rechner-satz');
  if (unterschied > 0) {
    const imJahrMinuten = unterschied * 46, stunden = Math.round(imJahrMinuten / 60);
    const imJahr = imJahrMinuten < 60 ? 'weniger als eine Stunde' : stunden === 1 ? 'rund eine Stunde' : `rund ${betrag(stunden).slice(0, -3)} Stunden`;
    satz.textContent = `Unterschied: ${minutenText(unterschied)} pro Woche. Auf ein Jahr gerechnet ${stunden > 1 ? 'sind' : 'ist'} das ${imJahr}.`;
  } else if (unterschied === 0) {
    satz.textContent = 'Kein Unterschied: Mit diesen Zahlen dauert das Prüfen gleich lang wie das Schreiben.';
  } else {
    satz.textContent = `Mit diesen Zahlen lohnt es sich nicht: Das Prüfen dauert ${minutenText(-unterschied)} pro Woche länger als das Schreiben.`;
  }
}

// ---------- Start ----------

function start() {
  baueWahl();
  baueStrecke();
  ordneStrecke();
  zeichneAuftakt();
  setzeEin();
  zeichneStrecke();
  zeichneSteuer();
  verdrahte();
  verdrahteRechner();
  zeichneRechner();
  document.documentElement.classList.toggle('im-rahmen', imFremdenRahmen());
  document.documentElement.classList.add('bereit');
  window.dispatchEvent(new Event('resize'));
  richteAus();
  spieleAuftakt();
  beobachte(zeichneRechner);
}

// Haken zum Testen und für Bildschirmfotos. Zählt ab 1: pick(1 bis 3), step(1 bis 6).
window.__demo = {
  pick(n) { waehle(grenze(n, 1, BEISPIELE.length) - 1); return this.state(); },
  step(n, opt = {}) {
    z.spielt = false;
    geheZu(n, { animieren: !!opt.animieren, folgen: !!opt.folgen });
    return this.state();
  },
  play() { if (!z.spielt) spiele(); return this.state(); },
  pause() { pausiere(); return this.state(); },
  finish() { ablauf.beende(); return this.state(); },
  gross(auf = true) { if (auf) zeigeGross(null); else gross.close(); return this.state(); },
  approve() { gibFrei(); return this.state(); },
  set(feld, wert) { const w = begrenze(feld, wert); if (w !== null) setzeZahl(feld, w, null); return this.state(); },
  setToday(text) {
    z.heute = ausIso(text);
    const station = z.station, erreicht = z.erreicht;
    zeichneAuftakt();
    setzeEin();
    z.station = station; z.erreicht = erreicht;
    zeichneStrecke();
    passeBlattAn();
    return this.state();
  },
  state() {
    return {
      beispiel: z.beispiel + 1, id: bsp().id, station: z.station, erreicht: z.erreicht,
      spielt: z.spielt, animiert: ablauf.aktiv, pausiert: ablauf.pausiert, freigegeben: z.freigegeben,
      flaeche: modell.flaeche, ansatz: modell.ansatz,
      netto: betrag(modell.netto), mwst: betrag(modell.mwst), total: betrag(modell.total),
      dauer: modell.dauer, offertNr: modell.offertNr,
      fenster: modell.fenster.map((f) => f.text), wunschVerpasst: modell.wunschVerpasst,
      heute: fuelle('{d}', { d: z.heute.toDateString() }),
    };
  },
};

start();
