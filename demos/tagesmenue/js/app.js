// app.js
// Verdrahtet alles: Eingabe, Ausgaben, Reiter und Wischkarten, die Leiste am Handy, Drucken, Kopieren,
// Bild speichern, Vorführen, Betrieb wechseln, Zurücksetzen, die Uhr und den Test-Haken window.__demo.

import { HAEUSER, WOCHENTAGE } from './daten.js';
import * as Z from './zustand.js';
import { NAMEN, zeichne, zeichneDruckbogen, kannDrucken, beitragText, vergissBreiten, stelleUhren } from './ausgaben.js';
import { starteEingabe, zeichneEingabe, zeigeMeldung, passeFeldAn, passeFelderAn, fuehreNach } from './eingabe.js';
import { nurBildschirm, starteFenster, oeffneSchirm, schliesseSchirm, fuehreSchirmNach, sendeStand } from './lokal.js';
import { speichereBeitrag, malBeitrag } from './bild.js';

const $ = (id) => document.getElementById(id);
const buehne = $('buehne');
const app = $('app');
const karten = $('karten');
const wahl = $('wahl');
const leiste = $('mitlauf');
const kopf = document.querySelector('.mkr-top');      // haftet oben, darunter muss Platz bleiben
const ruhig = matchMedia('(prefers-reduced-motion: reduce)');
const sanft = () => (ruhig.matches ? 'auto' : 'smooth');

/* ---------- Aufbau: drei Stufen ---------- */

const mqRaster = matchMedia('(min-width: 1240px)');
const mqNeben = matchMedia('(min-width: 900px)');
const layout = () => (mqRaster.matches ? 'raster' : mqNeben.matches ? 'einzeln' : 'wischen');

/** Welche Ausgabe gerade gewählt ist. «alle» gibt es nur im Raster. */
function gewaehlt() {
  const a = Z.zustand.ansicht;
  if (layout() === 'raster') return a;
  if (a === 'alle') return layout() === 'einzeln' ? 'aushang' : 'website';
  return a;
}

/* ---------- Ausgaben zeichnen ----------
   Beim Tippen zuerst, was im Bild ist. Der Rest folgt, sobald der Finger kurz ruht. */

const imBild = new Set(['leiste', ...NAMEN]);
if ('IntersectionObserver' in window) {
  const io = new IntersectionObserver((eintraege) => eintraege.forEach((e) => {
    const name = e.target === leiste ? 'leiste' : e.target.dataset.karte;
    if (e.isIntersecting) imBild.add(name); else imBild.delete(name);
  }), { rootMargin: '80px' });
  io.observe(leiste);
  karten.querySelectorAll('.karte').forEach((k) => io.observe(k));
}

let geplant = null;
let rest = null;
function nachZeichnen() {
  const text = beitragText();
  const feld = $('beitrag-text');
  feld.textContent = text || `Noch kein Menü für ${Z.wochentag()}. Sobald du etwas eintippst, steht hier der Text für den Beitrag.`;
  feld.classList.toggle('ist-leer', !text);
  $('kopieren').disabled = !text;
  $('bild-speichern').disabled = !text;
  $('drucken').disabled = !kannDrucken();
  passeKartenhoehe();
}
function zeichneJetzt(art) {
  clearTimeout(rest);
  sendeStand();                                     // das eigene Fenster am zweiten Bildschirm geht mit
  fuehreSchirmNach(false);
  if (art !== 'tippen') { zeichne(NAMEN); nachZeichnen(); return; }
  const mini = imBild.has('leiste') && layout() === 'wischen';
  const zuerst = NAMEN.filter((n) => imBild.has(n) || (mini && n !== 'website'));
  zeichne(zuerst, { blitz: true });
  nachZeichnen();
  const spaeter = NAMEN.filter((n) => !zuerst.includes(n));
  if (spaeter.length) rest = setTimeout(() => { zeichne(spaeter); passeKartenhoehe(); }, 220);
}
/** Höchstens einmal pro Bild. «aufbau» schlägt «tippen»: Nach einem Tageswechsel leuchtet nichts auf. */
function plane(art) {
  if (geplant === null) requestAnimationFrame(() => { if (geplant === null) return; const a = geplant; geplant = null; zeichneJetzt(a); });
  geplant = geplant === null || geplant === 'tippen' ? art : geplant;
}
function zeichneSofort() { geplant = null; zeichneJetzt('aufbau'); }

/* ---------- Reiter, Raster und Wischkarten ---------- */

function zeigeAnsicht() {
  const a = gewaehlt();
  karten.dataset.ansicht = a;
  wahl.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.ansicht === a)));
  passeKartenhoehe();
}

const karteVon = (name) => karten.querySelector(`[data-karte="${name}"]`);

/** Beim Wischen nimmt die Kartenreihe die Höhe der Karte an, die gerade im Bild ist. */
function passeKartenhoehe() {
  if (layout() !== 'wischen') { karten.style.height = ''; return; }
  const karte = karteVon(gewaehlt());
  if (karte) karten.style.height = `${karte.offsetHeight + 44}px`;
}

function waehleAnsicht(name) {
  if (name !== 'alle' && !NAMEN.includes(name)) return;
  Z.zustand.ansicht = name;
  zeigeAnsicht();
  if (layout() !== 'wischen') return;
  const karte = karteVon(gewaehlt());
  karten.scrollTo({ left: karte.offsetLeft - parseFloat(getComputedStyle(karten).paddingLeft), behavior: sanft() });
}

wahl.addEventListener('click', (e) => {
  const b = e.target.closest('button[data-ansicht]');
  if (b) waehleAnsicht(b.dataset.ansicht);
});

// Wischen: Der Reiter folgt der Karte, die am nächsten am linken Rand steht.
let rollBild = null;
karten.addEventListener('scroll', () => {
  if (layout() !== 'wischen' || rollBild) return;
  rollBild = requestAnimationFrame(() => {
    rollBild = null;
    const rand = karten.scrollLeft + parseFloat(getComputedStyle(karten).paddingLeft);
    let naechste = NAMEN[0], abstand = Infinity;
    NAMEN.forEach((n) => {
      const d = Math.abs(karteVon(n).offsetLeft - rand);
      if (d < abstand) { abstand = d; naechste = n; }
    });
    // Ganz rechts angekommen: Die letzte Karte gilt, auch wenn sie nicht am Rand andockt.
    if (karten.scrollLeft + karten.clientWidth >= karten.scrollWidth - 4) naechste = NAMEN[NAMEN.length - 1];
    if (naechste !== Z.zustand.ansicht) { Z.zustand.ansicht = naechste; zeigeAnsicht(); }
  });
}, { passive: true });

[mqRaster, mqNeben].forEach((mq) => mq.addEventListener('change', () => { zeigeAnsicht(); zeichneSofort(); }));
// Dreht jemand das Handy oder zieht das Fenster, brechen die Namen anders um.
addEventListener('resize', () => { passeKartenhoehe(); passeFelderAn(); });

/** Rollt zu den vier Orten und zeigt dort ein bestimmtes Stück. */
function zeigeGross(name) {
  if (layout() !== 'raster') waehleAnsicht(name);
  (layout() === 'wischen' ? $('ausgaben') : karteVon(name)).scrollIntoView({ behavior: sanft(), block: 'start' });
}
leiste.addEventListener('click', (e) => {
  const b = e.target.closest('[data-mini]');
  if (b) zeigeGross(b.dataset.mini);
});

/* ---------- Aushang: ein Tag oder die ganze Woche ---------- */

function setzeBlatt(blatt) {
  Z.zustand.blatt = blatt === 'woche' ? 'woche' : 'tag';
  $('blatt-wahl').querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.blatt === Z.zustand.blatt)));
  zeichne(['aushang']);
  $('drucken').disabled = !kannDrucken();
  $('druck-hinweis').textContent = '';
}
$('blatt-wahl').addEventListener('click', (e) => {
  const b = e.target.closest('[data-blatt]');
  if (b) setzeBlatt(b.dataset.blatt);
});
app.addEventListener('wochenblatt', () => { setzeBlatt('woche'); zeigeGross('aushang'); });

/* ---------- Drucken ---------- */

let druckGesehen = false;
const vorDruck = () => { druckGesehen = true; zeichneDruckbogen(); };
addEventListener('beforeprint', vorDruck);
matchMedia('print').addEventListener('change', (e) => { if (e.matches) vorDruck(); });
$('drucken').addEventListener('click', () => {
  const hinweis = $('druck-hinweis');
  hinweis.textContent = '';
  zeichneDruckbogen();
  druckGesehen = false;
  try { window.print(); } catch (_) { /* in einem gesperrten Rahmen passiert nichts */ }
  setTimeout(() => {
    if (!druckGesehen) hinweis.textContent = 'In dieser Ansicht lässt sich der Druckdialog nicht öffnen. Öffne die Seite in Safari oder Chrome, dann klappt der Druck auf A4.';
  }, 800);
});

/* ---------- Beitrag: Text ganz lesen und kopieren, Bild speichern ---------- */

const beitragStand = (satz) => { $('beitrag-stand').textContent = satz; passeKartenhoehe(); };

$('text-ganz').addEventListener('click', () => {
  waehleAnsicht('beitrag');
  karteVon('beitrag').scrollIntoView({ behavior: sanft(), block: 'nearest' });
  $('beitrag-text').focus({ preventScroll: true });
});

$('kopieren').addEventListener('click', async () => {
  const feld = $('beitrag-text');
  const text = feld.textContent;
  let ok = false;
  try {
    await navigator.clipboard.writeText(text);
    ok = true;
  } catch (_) {
    // Zwischenablage gesperrt: Text markieren und den alten Weg versuchen.
    const bereich = document.createRange();
    bereich.selectNodeContents(feld);
    const auswahl = getSelection();
    auswahl.removeAllRanges();
    auswahl.addRange(bereich);
    try { ok = document.execCommand('copy'); } catch (__) { ok = false; }
  }
  beitragStand(ok ? 'Text kopiert.' : 'Der Text ist markiert. Kopier ihn mit Ctrl+C oder über das Menü.');
});

$('bild-speichern').addEventListener('click', async () => {
  const knopf = $('bild-speichern');
  knopf.setAttribute('aria-busy', 'true');
  try { beitragStand(await speichereBeitrag()); } catch (_) { beitragStand('Das Bild liess sich hier nicht erstellen. Ein Bildschirmfoto der Karte tut es auch.'); }
  knopf.removeAttribute('aria-busy');
});

/* ---------- Bildschirm im Lokal: Vollbild und eigenes Fenster ---------- */

$('lokal-gross').addEventListener('click', () => oeffneSchirm());
// Ein zweites Fenster gibt es nur am Rechner und nur, wenn die Demo nicht selbst in einem Rahmen steckt.
if (self === top && 'BroadcastChannel' in window && matchMedia('(hover: hover) and (pointer: fine)').matches) $('lokal-fenster').hidden = false;
$('lokal-fenster').addEventListener('click', (e) => {
  let fenster = null;
  try { fenster = window.open('#bildschirm', 'tagesmenue-bildschirm', 'popup,width=1120,height=630'); } catch (_) { /* dann als neuer Tab über den Link */ }
  if (fenster) { e.preventDefault(); fenster.focus(); }
  $('lokal-hinweis').textContent = 'Zieh das Fenster auf einen zweiten Bildschirm und tipp hier weiter: Es geht mit.';
});

/* ---------- Vorführen: tippt ein Menü ein, zum Zuschauen ---------- */

let lauf = null;   // { stopp() } solange vorgeführt wird

function zeichneVorfuehrknopf() {
  $('vorfuehren-text').textContent = lauf ? 'Überspringen' : 'Vorführen';
  $('vorfuehren').classList.toggle('laeuft', !!lauf);
  $('vorfuehr-fuss').hidden = !(lauf && layout() === 'wischen');
}

/** Holt ein Stück der App dorthin, wo man es sieht: im Handyrahmen oder unter die haftende Leiste. */
function holeInsBild(el, { anfang = false } = {}) {
  const r = el.getBoundingClientRect();
  if (layout() === 'wischen') {
    const oben = kopf.offsetHeight + leiste.offsetHeight;
    if (anfang || r.top < oben || r.bottom > innerHeight - 76) scrollTo({ top: scrollY + r.top - oben, behavior: sanft() });
    return;
  }
  const kasten = $('app-inhalt');
  const k = kasten.getBoundingClientRect();
  const unten = Math.min(k.bottom, innerHeight) - 6;
  if (anfang || r.top < k.top || r.bottom > unten) kasten.scrollTo({ top: kasten.scrollTop + r.top - k.top, behavior: sanft() });
}

/** Am Rechner: Die Seite rückt so weit hoch, dass das Handy samt Schlussmeldung im Fenster steht,
    aber nie so weit, dass der Knopf «Überspringen» verschwindet. */
function rueckeHandyInsFenster() {
  if (layout() === 'wischen') return;
  const verdeckt = app.getBoundingClientRect().bottom + 18 - innerHeight;
  const spielraum = $('vorfuehren').getBoundingClientRect().top - kopf.offsetHeight - 8;
  const weg = Math.min(verdeckt, spielraum);
  if (weg > 4) scrollBy({ top: weg, behavior: sanft() });
}

function tippe(id, feld, wert) {
  const eingabe = app.querySelector(`.gericht[data-id="${id}"] [data-feld="${feld}"]`);
  if (eingabe) { eingabe.value = wert; passeFeldAn(eingabe); }
  Z.setzeFeld(id, feld, wert);
  fuehreNach(id);
}

function fuehreVor() {
  const ziel = Z.luecken()[0] ?? Z.zustand.gewaehlt;
  zeigeMeldung(null);
  Z.zustand.modus = 'tag';
  Z.zustand.gewaehlt = ziel;
  Z.merkeTag();                      // was vorher dastand, holt «Rückgängig» zurück
  Z.nimmVorlage('leer', false);
  rueckeHandyInsFenster();
  const fertigMeldung = () => {
    zeigeMeldung('vorgefuehrt', `Das Menü für ${WOCHENTAGE[ziel]} ist fertig. Jetzt fehlt nur noch der Tipp auf «Veröffentlichen».`);
    if (layout() === 'wischen') $('meldung').scrollIntoView({ behavior: sanft(), block: 'nearest' });
  };

  // Ohne Bewegung: alles auf einmal einsetzen.
  if (ruhig.matches) {
    Z.nimmVorlage('vorfuehren', false);
    holeInsBild(app.querySelector('.tagkopf'), { anfang: true });
    fertigMeldung();
    return;
  }

  // Ein Schritt = ein Tastendruck in einem Feld.
  const schritte = [];
  let mitrollen = true;
  const { haus } = Z.zustand;
  haus.menues.vorfuehren.forEach(([name, zusatz, preis, kennz, herkunft = ''], i) => {
    const id = Object.keys(haus.arten)[i];
    if (i) schritte.push(() => { if (mitrollen) holeInsBild(app.querySelector(`.gericht[data-id="${id}"]`)); });
    for (let n = 1; n <= name.length; n++) schritte.push(() => tippe(id, 'name', name.slice(0, n)));
    schritte.push('pause');
    if (preis) schritte.push(() => tippe(id, 'preis', preis));
    if (zusatz || herkunft || kennz.length) {
      schritte.push(() => {
        Object.assign(Z.gangVon(Z.tag(), id), { zusatz, herkunft, kennz: [...kennz] });
        Z.melde('tippen');
        fuehreNach(id);
      });
    }
  });

  let i = 0, zeit = null, fertig = false;
  const ende = (mitMeldung) => {
    if (fertig) return;
    fertig = true;
    clearTimeout(zeit);
    lauf = null;
    ['click', 'keydown', 'focusin'].forEach((art) => app.removeEventListener(art, uebernimm, true));
    ['wheel', 'touchmove'].forEach((art) => removeEventListener(art, selbstRollen));
    zeichneVorfuehrknopf();
    if (mitMeldung) fertigMeldung();
  };
  const weiter = () => {
    if (i >= schritte.length) { ende(true); return; }
    const schritt = schritte[i++];
    if (schritt === 'pause') { zeit = setTimeout(weiter, 260); return; }
    schritt();
    zeit = setTimeout(weiter, 40);
  };
  // Wer selbst ins Formular greift, übernimmt: Die Vorführung hört auf, das Getippte bleibt.
  const uebernimm = () => ende(false);
  // Wer selbst rollt, behält die Seite dort, wo er sie hingerollt hat.
  const selbstRollen = () => { mitrollen = false; };
  ['click', 'keydown', 'focusin'].forEach((art) => app.addEventListener(art, uebernimm, true));
  ['wheel', 'touchmove'].forEach((art) => addEventListener(art, selbstRollen, { passive: true }));

  lauf = {
    stopp() {           // Überspringen: Rest sofort einsetzen
      Z.nimmVorlage('vorfuehren', false);
      ende(true);
    },
  };
  zeichneVorfuehrknopf();
  holeInsBild(app.querySelector('.tagkopf'), { anfang: true });
  zeit = setTimeout(weiter, 420);
}

$('vorfuehren').addEventListener('click', () => { if (lauf) lauf.stopp(); else fuehreVor(); });
$('ueberspringen').addEventListener('click', () => { if (lauf) lauf.stopp(); });

/* ---------- Betrieb wechseln und Zurücksetzen ---------- */

let testDatum = null;
const jetzt = () => testDatum || new Date();
/** Der nächste Betrieb der Liste in daten.js. Ein dritter reiht sich von selbst ein. */
const andererBetrieb = () => { const alle = Object.values(HAEUSER); return alle[(alle.indexOf(Z.haus()) + 1) % alle.length]; };

/** Der Abschnitt unter der Demo zeigt den Betrieb, der gerade nicht auf der Bühne steht. */
function zeichneAnderen() {
  const a = andererBetrieb();
  $('anderes').dataset.haus = a.id;
  $('anderes-titel').textContent = a.anderswo.titel;
  $('anderes-text').textContent = a.anderswo.text;
  $('anderes-knopf').textContent = a.anderswo.knopf;
  $('anderes-name').textContent = `${a.betrieb.voll}, erfunden`;
  $('haus-wechsel').textContent = a.knopf;
  Z.mitZustand(Z.neuerZustand(jetzt(), a.id), () => zeichne(['aushang', 'bildschirm', 'beitrag'], { vor: ['a'] }));
}

function setzeZurueck(datum, hausId = Z.haus().id) {
  if (lauf) lauf.stopp();
  if (datum !== undefined) testDatum = datum ? new Date(datum) : null;
  const { ansicht, blatt } = Z.zustand;
  Z.setzeZustand(Z.neuerZustand(jetzt(), hausId));
  Object.assign(Z.zustand, { ansicht, blatt });
  Z.vergissRueckgaengig();
  zeigeMeldung(null);
  buehne.dataset.haus = Z.haus().id;
  zeigeStempel();
  ['druck-hinweis', 'lokal-hinweis', 'beitrag-stand'].forEach((id) => { $(id).textContent = ''; });
  zeichneEingabe();
  zeichneSofort();
  zeichneAnderen();
  zeigeAnsicht();
  zeichneVorfuehrknopf();
}
$('zuruecksetzen').addEventListener('click', () => { setzeBlatt('tag'); setzeZurueck(); });

function wechsleHaus(id) {
  if (!HAEUSER[id]) return;
  setzeZurueck(undefined, id);
}
$('haus-wechsel').addEventListener('click', () => wechsleHaus(andererBetrieb().id));
$('anderes-knopf').addEventListener('click', () => {
  wechsleHaus(andererBetrieb().id);
  buehne.scrollIntoView({ behavior: sanft(), block: 'start' });
  $('vorfuehren').focus({ preventScroll: true });
});

/* ---------- Die Uhr: Zeit am Bildschirm und Wechsel um Mitternacht ---------- */

let gestern = new Date().toDateString();
function schaueAufDieUhr() {
  stelleUhren();
  if (document.hidden || lauf || testDatum || istTextfeld(document.activeElement) || new Date().toDateString() === gestern) return;
  gestern = new Date().toDateString();
  // «Heute» rückt nach, Getipptes bleibt. Ist die gezeigte Woche vorbei, beginnt die Demo mit der neuen.
  if (Z.rueckeHeute(new Date())) { Z.melde('ansicht-tag'); zeichneAnderen(); } else setzeZurueck();
}
setInterval(schaueAufDieUhr, 5000);
document.addEventListener('visibilitychange', schaueAufDieUhr);

/* ---------- Stempel nach «Veröffentlichen» ---------- */

function zeigeStempel() { buehne.classList.toggle('ist-gesendet', Z.zustand.gesendet); }

/* ---------- Handy: Leiste über der Bildschirmtastatur ---------- */

// Mit offener Tastatur verschiebt sich der sichtbare Ausschnitt innerhalb der Seite. Die Leiste folgt
// ihm, damit man beim Tippen immer sieht, was sich ändert. Beim Zoomen mit zwei Fingern bleibt sie stehen.
if (window.visualViewport) {
  const folge = () => {
    const { offsetTop, scale } = window.visualViewport;
    document.documentElement.style.setProperty('--sicht-oben', scale < 1.05 ? `${Math.max(0, Math.round(offsetTop))}px` : '0px');
  };
  window.visualViewport.addEventListener('scroll', folge);
  window.visualViewport.addEventListener('resize', folge);
}
// Solange getippt wird, macht die Kopfzeile Platz: Die Leiste rückt ganz nach oben.
let tipptZeit = null;
const istTextfeld = (el) => el && app.contains(el) && el.matches('textarea, input[type="text"]');
app.addEventListener('focusin', (e) => {
  clearTimeout(tipptZeit);
  document.body.classList.toggle('tippt', istTextfeld(e.target) && matchMedia('(pointer: coarse)').matches);
});
app.addEventListener('focusout', () => {
  clearTimeout(tipptZeit);
  tipptZeit = setTimeout(() => { if (!istTextfeld(document.activeElement)) document.body.classList.remove('tippt'); }, 120);
});

/* ---------- Start ---------- */

Z.beiAenderung((art) => {
  zeigeStempel();
  if (art === 'gesendet') { if (Z.zustand.gesendet) zeichne(['website'], { blitz: true }); return; }
  $('beitrag-stand').textContent = '';
  plane(art === 'tippen' ? 'tippen' : 'aufbau');
});

if (location.hash === '#baeckerei') Z.setzeZustand(Z.neuerZustand(new Date(), 'schnuerli'));
addEventListener('hashchange', () => { if (location.hash === '#bildschirm' && !nurBildschirm) location.reload(); });

if (nurBildschirm) starteFenster();
else {
  buehne.dataset.haus = Z.haus().id;
  starteEingabe();
  zeichneSofort();
  zeichneAnderen();
  zeigeAnsicht();
  zeichneVorfuehrknopf();
}
// Sobald Schriften da sind, noch einmal messen: Erst dann stimmen die Zeilenlängen. Das gilt auch später, wenn
// ein «ć» oder «š» den zweiten Teil einer Schrift nachlädt.
if (document.fonts) {
  const neuMessen = () => {
    vergissBreiten();
    if (nurBildschirm) { fuehreSchirmNach(false); return; }
    zeichneSofort(); zeichneAnderen(); passeFelderAn(); fuehreSchirmNach(false);
  };
  document.fonts.ready.then(() => { neuMessen(); document.fonts.addEventListener?.('loadingdone', neuMessen); });
}

/* ---------- Test-Haken ---------- */

window.__demo = {
  /** set({ hauptgang: { name, zusatz, preis, kennz, herkunft, dabei, aus }, reihenfolge: [...], leeren: true,
      geschlossen: true | false, grund: 'Ruhetag', tag: 2 }) */
  set(obj = {}) {
    if (lauf) lauf.stopp();
    zeigeMeldung(null);
    if (Number.isInteger(obj.tag)) Z.zustand.gewaehlt = Math.max(0, Math.min(4, obj.tag));
    if (obj.leeren) Z.nimmVorlage('leer');
    if (obj.geschlossen !== undefined) Z.setzeGeschlossen(!!obj.geschlossen, obj.grund);
    Object.keys(Z.haus().arten).forEach((id) => {
      if (!obj[id]) return;
      const g = Z.gangVon(Z.tag(), id);
      const neu = obj[id];
      ['name', 'zusatz', 'herkunft'].forEach((f) => { if (neu[f] !== undefined) g[f] = String(neu[f]); });
      if (neu.preis !== undefined) { g.preis = String(neu.preis); if (Z.artVon(id).dabei) g.dabei = g.preis === ''; }
      if (neu.dabei !== undefined) g.dabei = !!neu.dabei;
      if (Array.isArray(neu.kennz)) g.kennz = [...neu.kennz];
      if (neu.aus !== undefined) g.aus = !!neu.aus;
    });
    if (Array.isArray(obj.reihenfolge)) Z.setzeReihenfolge(obj.reihenfolge);
    Z.vergissRueckgaengig();
    Z.zustand.modus = 'tag';
    Z.melde('aufbau');
    zeichneSofort();
    return this.state();
  },
  /** tab('alle' | 'website' | 'aushang' | 'bildschirm' | 'beitrag') */
  tab(name) { waehleAnsicht(name); return gewaehlt(); },
  /** day(0..4): Montag bis Freitag */
  day(n) { if (lauf) lauf.stopp(); zeigeMeldung(null); Z.vergissRueckgaengig(); Z.waehleTag(n); zeichneSofort(); return this.state(); },
  /** reset() oder reset('2026-12-21T12:00:00') für ein anderes «heute» */
  reset(datum) { setzeZurueck(datum === undefined ? null : datum); return this.state(); },
  state() { return { ...Z.abbild(), layout: layout(), sichtbar: gewaehlt(), vorfuehrung: !!lauf }; },
  /** haus('spule' | 'schnuerli') */
  haus(id) { wechsleHaus(id); return Z.haus().id; },
  /** blatt('tag' | 'woche'): was auf dem Aushang steht */
  blatt(b) { setzeBlatt(b); return Z.zustand.blatt; },
  /** modus('tag' | 'woche'): Ansicht in der App */
  modus(m) { Z.zustand.modus = m === 'woche' ? 'woche' : 'tag'; Z.melde('ansicht-tag'); return Z.zustand.modus; },
  /** Druckbogen füllen, wie es der Browser vor dem Drucken auslöst */
  druckbogen() { zeichneDruckbogen(); return true; },
  /** schirm(true | false): Bildschirm im Lokal über das ganze Fenster öffnen oder schliessen */
  schirm(an = true) { if (an) oeffneSchirm({ voll: false }); else schliesseSchirm(); return an; },
  /** Das Beitragsbild als Leinwand, 1080 × 1080 */
  bild: malBeitrag,
};
