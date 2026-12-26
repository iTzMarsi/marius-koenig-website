// lokal.js
// Der Bildschirm im Lokal, wie er am Fernseher läuft: drei Seiten, die sich ablösen, im Vollbild über der Demo oder
// im eigenen Fenster (Adresse mit #bildschirm). Das Fenster hört über einen BroadcastChannel mit: Was in der App
// getippt oder gestempelt wird, steht dort im selben Moment. Das bleibt im Browser, es geht nichts ins Netz.
// Aussehen: css/lokal.css. Inhalt der Seiten: tvSeiten() in ausgaben.js.

import * as Z from './zustand.js';
import { tvSeiten, setzeSeite, stelleUhren } from './ausgaben.js';

const $ = (id) => document.getElementById(id);
const ruhig = matchMedia('(prefers-reduced-motion: reduce)');

/** Dieses Fenster zeigt nur den Bildschirm (im <head> gesetzt, damit nichts aufblitzt). */
export const nurBildschirm = document.documentElement.dataset.nur === 'bildschirm';

const huelle = $('lokal');
const schirm = $('lokal-schirm');
let offen = false;
let jetzt = 'menue';          // Kennung der gezeigten Seite
let halt = false;             // angehalten
let wecker = null;            // Zeit bis zur nächsten Seite
let stille = null;            // Zeit, bis die Bedienung verschwindet
let woher = null;             // Knopf, der das Vollbild geöffnet hat: Dort geht es nach dem Beenden weiter
let warVoll = false;
let wachhalter = null;

/* ---------- Seiten ---------- */

const seiteJetzt = (alle) => alle.find((s) => s.id === jetzt) || alle[0];

function zeichneReiter(alle) {
  $('lokal-seiten').innerHTML = alle.map((s) => `<button type="button" data-seite="${s.id}" aria-pressed="${s.id === jetzt}">${s.titel}</button>`).join('');
}

/** Stellt eine Seite auf den Schirm. Mit wechsel fährt das Schiffchen darüber und zieht sie nach. */
function zeige(id, { wechsel = false, blitz = false } = {}) {
  const alle = tvSeiten();
  jetzt = id;
  const s = seiteJetzt(alle);
  jetzt = s.id;
  const fokus = document.activeElement?.dataset?.seite;
  zeichneReiter(alle);
  if (fokus) $('lokal-seiten').querySelector(`[data-seite="${jetzt}"]`).focus();

  const alt = [...schirm.children];
  if (!wechsel && alt.length === 1 && alt[0].dataset.seite === jetzt) {
    setzeSeite(alt[0], s, blitz);                       // dieselbe Seite: an Ort und Stelle nachführen
  } else {
    const neu = document.createElement('div');
    neu.className = 'lokal-seite';
    neu.dataset.seite = jetzt;
    schirm.append(neu);
    setzeSeite(neu, s);
    if (wechsel && !ruhig.matches) {
      const schiff = document.createElement('div');
      schiff.className = 'lokal-schiff';
      schirm.append(schiff);
      neu.classList.add('kommt');
      const fertig = () => { alt.forEach((el) => el.remove()); schiff.remove(); neu.classList.remove('kommt'); };
      neu.addEventListener('animationend', (e) => { if (e.target === neu) fertig(); });
      setTimeout(fertig, 1500);                         // falls das Fenster gerade verdeckt ist
    } else alt.forEach((el) => el.remove());
  }
  stelleWecker();
}

function blaettere(richtung) {
  const alle = tvSeiten();
  const i = alle.indexOf(seiteJetzt(alle));
  zeige(alle[(i + richtung + alle.length) % alle.length].id, { wechsel: true });
}

function stelleWecker() {
  clearTimeout(wecker);
  if (!offen || halt || document.hidden) return;
  wecker = setTimeout(() => blaettere(1), seiteJetzt(tvSeiten()).dauer);
}

/** Etwas hat sich geändert: Das Menü nach vorn holen, dort sieht man es, und kurz aufleuchten lassen. */
export function fuehreSchirmNach(blitz) {
  if (!offen) return;
  zeige(blitz ? 'menue' : jetzt, { blitz });
}

/* ---------- Bedienung, die von selbst verschwindet ---------- */

function ruehre() {
  huelle.classList.remove('ist-still');
  clearTimeout(stille);
  stille = setTimeout(() => huelle.classList.add('ist-still'), 2800);
}

function setzeHalt(an) {
  halt = an;
  $('lokal-halt').setAttribute('aria-pressed', String(an));
  $('lokal-halt').textContent = an ? 'Weiter' : 'Anhalten';
  stelleWecker();
}

/* ---------- Öffnen und beenden ---------- */

const istVoll = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
/** Echtes Vollbild, wo der Browser es erlaubt. Sonst füllt der Schirm einfach das Fenster. */
function versucheVollbild() {
  const los = huelle.requestFullscreen || huelle.webkitRequestFullscreen;
  if (!los) return;
  try { Promise.resolve(los.call(huelle, { navigationUI: 'hide' })).catch(() => {}); } catch (_) { /* gesperrt */ }
}
function verlasseVollbild() {
  const weg = document.exitFullscreen || document.webkitExitFullscreen;
  if (istVoll() && weg) { try { Promise.resolve(weg.call(document)).catch(() => {}); } catch (_) { /* schon weg */ } }
}
/** Ein Schirm an der Wand soll nicht einschlafen. */
async function haltWach() {
  try { wachhalter = await navigator.wakeLock.request('screen'); } catch (_) { wachhalter = null; }
}

const andere = () => [...document.body.children].filter((el) => el !== huelle && el.tagName !== 'SCRIPT');

export function oeffneSchirm({ voll = true } = {}) {
  if (offen) return;
  offen = true;
  jetzt = 'menue';
  woher = document.activeElement;
  huelle.hidden = false;
  document.documentElement.classList.add('lokal-offen');
  if (!nurBildschirm) andere().forEach((el) => { el.inert = true; });
  setzeHalt(false);
  zeige('menue');
  ruehre();
  $('lokal-ende').focus({ preventScroll: true });
  if (voll) versucheVollbild();
  haltWach();
}

export function schliesseSchirm() {
  if (!offen || nurBildschirm) return;
  offen = false;
  warVoll = false;
  clearTimeout(wecker);
  clearTimeout(stille);
  verlasseVollbild();
  try { wachhalter?.release(); } catch (_) { /* schon weg */ }
  huelle.hidden = true;
  schirm.innerHTML = '';
  document.documentElement.classList.remove('lokal-offen');
  andere().forEach((el) => { el.inert = false; });
  // Zweimal: Beim Verlassen des Vollbilds nimmt der Browser den Fokus nochmals weg.
  const zurueck = () => woher?.focus?.({ preventScroll: true });
  zurueck();
  setTimeout(zurueck, 250);
}

function zeichneEnde() {
  $('lokal-ende').textContent = !nurBildschirm ? 'Beenden' : istVoll() ? 'Vollbild beenden' : 'Vollbild';
}

/* ---------- Zwei Fenster, ein Menü ---------- */

let kanal = null;
try { kanal = new BroadcastChannel('tagesmenue-bildschirm'); } catch (_) { /* älterer Browser oder gesperrter Rahmen */ }

/** Aus der App: den Stand an das Fenster am Fernseher schicken. */
export function sendeStand() {
  if (kanal && !nurBildschirm) kanal.postMessage({ stand: Z.abbild() });
}
if (kanal) {
  kanal.addEventListener('message', ({ data }) => {
    if (!nurBildschirm) { if (data?.hallo) sendeStand(); return; }
    if (!data?.stand) return;
    const vorher = JSON.stringify(Z.abbild().tage[Z.zustand.gewaehlt]);
    const warTag = Z.zustand.gewaehlt;
    try { Z.setzeZustand(Z.ausAbbild(data.stand)); } catch (_) { return; }
    // Nur was sich am gezeigten Tag ändert, leuchtet auf. Ein anderer Tag erscheint einfach.
    const gleicherTag = warTag === Z.zustand.gewaehlt;
    if (!gleicherTag || vorher !== JSON.stringify(Z.abbild().tage[Z.zustand.gewaehlt])) zeige('menue', { blitz: gleicherTag });
  });
}

/* ---------- Verdrahten ---------- */

['pointermove', 'pointerdown', 'keydown', 'focusin'].forEach((art) => huelle.addEventListener(art, ruehre));
// Ein Tipp auf den Schirm blättert, wenn die Bedienung schon da ist. Sonst holt er sie nur.
let warStill = false;
huelle.addEventListener('pointerdown', () => { warStill = huelle.classList.contains('ist-still'); }, true);
schirm.addEventListener('click', () => { if (!warStill) blaettere(1); });

$('lokal-seiten').addEventListener('click', (e) => {
  const b = e.target.closest('[data-seite]');
  if (b && b.dataset.seite !== jetzt) zeige(b.dataset.seite, { wechsel: true });
});
$('lokal-halt').addEventListener('click', () => setzeHalt(!halt));
$('lokal-ende').addEventListener('click', () => {
  if (!nurBildschirm) schliesseSchirm();
  else if (istVoll()) verlasseVollbild();
  else versucheVollbild();
});
addEventListener('keydown', (e) => {
  if (!offen) return;
  if (e.key === 'Escape') { schliesseSchirm(); }
  else if (e.key === 'ArrowRight' || e.key === 'PageDown') { e.preventDefault(); blaettere(1); }
  else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); blaettere(-1); }
  else if (e.key === ' ' && e.target.tagName !== 'BUTTON') { e.preventDefault(); setzeHalt(!halt); }
});
['fullscreenchange', 'webkitfullscreenchange'].forEach((art) => document.addEventListener(art, () => {
  if (istVoll()) warVoll = true;
  else if (warVoll) schliesseSchirm();                  // Esc im Vollbild beendet beides auf einmal
  zeichneEnde();
}));
document.addEventListener('visibilitychange', () => {
  if (!offen) return;
  stelleWecker();
  if (!document.hidden) { stelleUhren(); haltWach(); }
});

/** Eigenes Fenster: Von der Seite ist nur der Schirm da. Er fragt nach dem Stand und läuft auch ohne Antwort. */
export function starteFenster() {
  document.title = 'Bildschirm im Lokal · Demo';
  huelle.setAttribute('role', 'main');
  huelle.removeAttribute('aria-modal');
  oeffneSchirm({ voll: false });
  zeichneEnde();
  if (kanal) kanal.postMessage({ hallo: true });
}
