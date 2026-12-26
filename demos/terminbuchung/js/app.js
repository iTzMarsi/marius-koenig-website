// app.js
// Hält den Zustand der Demo in einer Variable (z), verbindet Kundenseite und Salonseite, wechselt zwischen
// den Beispielbetrieben und stellt den Test-Haken window.__demo bereit.

import { BETRIEBE, BETRIEB, WORTE, TEAM, STANDARD, TELEFON, waehleBetrieb, beispielname } from './daten.js';
import * as L from './logik.js';
import { starteKundin } from './kundin.js';
import { starteSalon } from './salon.js';

const breit = window.matchMedia('(min-width: 980px)');
const ruhig = window.matchMedia('(prefers-reduced-motion: reduce)');
const el = (id) => document.getElementById(id);
const warte = (ms) => new Promise((fertig) => setTimeout(fertig, ms));
const kopfhoehe = () => document.querySelector('.mkr-top').offsetHeight;      // die Kopfzeile haftet oben

const z = {};                 // der ganze Zustand der Demo
let festeZeit = null;         // nur für Tests: __demo.now('2027-01-12T10:30')
let meldungUhr = 0;
let blitzUhr = 0;

const jetztDatum = () => (festeZeit ? new Date(festeZeit) : new Date());

function neuerZustand() {
  const seite = z.seite || 'kundin';
  for (const k of Object.keys(z)) delete z[k];
  Object.assign(z, L.startzustand(jetztDatum()));
  z.seite = seite;
  z.kundin = {
    schritt: 1, richtung: 'vor',
    leistung: null, wunsch: null, tag: null, zeit: null,
    name: beispielname(L.leistung(STANDARD), 'Muster'), telefon: TELEFON, angabe: BETRIEB.angabe?.beispiel || '',
    gebucht: null, bekannt: null, frage: false, selbstVerschoben: false, selbstAbgesagt: false,
    hinweis: null, fehler: null,
  };
  z.salon = {
    ansicht: 'tag', tag: L.ersterKalendertag(z),
    gewaehlt: null, blatt: null, blattNeu: false, wahl: null, eintrag: null, frage: false, notiz: null,
    ferienWer: TEAM[TEAM.length - 1].id,
    meldung: null, blitz: null, fliegt: null, neu: 0,
  };
}

/* ---------- Verbindung zwischen den beiden Seiten ---------- */

const ctx = {
  z,
  kopfhoehe,

  // Die Zeit, die die Kundin gerade ausgewählt, aber noch nicht gebucht hat. Der Kalender zeigt sie gestrichelt.
  reservierung() {
    const k = z.kundin;
    if (k.zeit === null || k.tag === null) return null;
    const t = k.schritt === 6 ? z.termine.find((x) => x.id === k.gebucht) : null;
    if (k.schritt !== 4 && !t) return null;
    const leistung = t ? t.leistung : k.leistung;
    const wunsch = t && k.wunsch !== 'egal' ? t.person : k.wunsch;
    const frei = L.freieZeiten(z, leistung, wunsch, k.tag, { ohne: t?.id }).find((f) => f.zeit === k.zeit);
    if (!frei) return null;
    const person = t && frei.personen.includes(t.person) ? t.person : L.waehlePerson(z, frei.personen, k.tag);
    return { person, tag: k.tag, start: k.zeit, leistung };
  },

  // Die Kundin ist einen Schritt weiter: Stehen beide Seiten nebeneinander, zeigt der Kalender ihren Tag.
  nachKundenwechsel() {
    const k = z.kundin;
    el('buehne').dataset.schritt = k.schritt;
    if ((k.schritt === 4 || (k.schritt === 6 && k.zeit !== null)) && breit.matches) {
      z.salon.ansicht = 'tag';
      z.salon.tag = k.tag;
      z.salon.blatt = null;
    }
    salon.zeichne();
  },

  // Die Kundin hat gebucht oder selbst verschoben. abflug: Lage des Zettels im Handy (siehe messe).
  nachBuchung(t, abflug = null, art = 'gebucht') {
    const s = z.salon;
    s.ansicht = 'tag';
    s.tag = t.tag;
    s.blatt = null;
    t.neu = true;
    const wann = `${L.tagKurz(z, t.tag)} um ${L.uhr(t.start)} Uhr ${L.person(t.person).anrede}`;
    const text = art === 'verschoben' ? `${t.name} hat online verschoben: neu ${wann}` : `Neu gebucht: ${t.name}, ${wann}`;
    const landen = () => {
      s.fliegt = null;
      s.blitz = t.id;
      if (!breit.matches && z.seite === 'kundin') s.neu += 1;
      ctx.melde(text, 'neu', 7000);
      zeigeMarken();
      planeBlitzEnde();
      salon.zeichne();
    };
    s.fliegt = abflug && !ruhig.matches ? t.id : null;
    salon.zeichne();
    if (breit.matches) {
      // Der neue Termin liegt ausserhalb des Bildes: gerade so weit rollen, dass man ihn sieht.
      const ziel = terminImKalender(t.id);
      const r = ziel && ziel.getBoundingClientRect();
      if (r && (r.bottom > window.innerHeight - 70 || r.top < kopfhoehe() + 76)) ziel.scrollIntoView({ block: 'nearest', behavior: ruhig.matches ? 'auto' : 'smooth' });
    }
    if (s.fliegt) fliege(abflug, t).then(() => { if (s.fliegt === t.id) landen(); });
    else landen();
  },

  nachKundenabsage(t) {
    ctx.melde(`${t.name} hat online abgesagt: ${L.tagKurz(z, t.tag)} um ${L.uhr(t.start)} Uhr. Die Zeit ist wieder frei.`, 'ok', 7000);
    salon.zeichne();
  },

  // Im Kalender hat sich etwas geändert, das die Kundin betrifft (freie Zeiten, Ferien, Erinnerung, ihr Termin).
  nachSalonwechsel() {
    const k = z.kundin;
    if ([2, 3, 5, 6].includes(k.schritt)) kundin.zeichne();
    zeigeMarken();
  },

  melde(text, art = 'ok', dauer = 5000) {
    z.salon.meldung = { text, art, neu: true };
    ctx.sage(text);
    clearTimeout(meldungUhr);
    meldungUhr = setTimeout(() => { z.salon.meldung = null; salon.zeichneSpaeter(); }, dauer);
  },

  sage(text) {
    const ansage = el('ansage');
    ansage.textContent = '';
    requestAnimationFrame(() => { ansage.textContent = text; });
  },

  // Lage und Inhalt eines Elements festhalten, bevor neu gezeichnet wird. Von hier fliegt der Zettel los.
  messe(quelle) {
    if (!quelle) return null;
    const r = quelle.getBoundingClientRect();
    return { links: r.left, oben: r.top, breite: r.width, hoehe: r.height, html: quelle.innerHTML };
  },

  zeigeSeite(name, { zumNeuen = false } = {}) {
    z.seite = name;
    el('flaeche').dataset.seite = name;
    el('tab-kundin').setAttribute('aria-pressed', String(name === 'kundin'));
    el('tab-salon').setAttribute('aria-pressed', String(name === 'salon'));
    if (name === 'salon') {
      z.salon.neu = 0;
      zeigeMarken();
      salon.zeichne();
      if (z.salon.blitz) planeBlitzEnde();
      const neuer = zumNeuen && z.kundin.gebucht ? terminImKalender(z.kundin.gebucht) : null;
      if (neuer) neuer.scrollIntoView({ block: 'center', behavior: ruhig.matches ? 'auto' : 'smooth' });
      else holeNachOben(el('kalender'), false);
    } else {
      kundin.zeichne();
      zeigeMarken();
      holeNachOben(document.querySelector('.handy'), false);
    }
  },

  // Aus der Vorschau der Erinnerung: Die Kundin tippt in der SMS auf den Link und landet bei ihrem Termin.
  zeigeMeinenTermin() {
    if (!breit.matches) ctx.zeigeSeite('kundin');
    kundin.geheZu(5);
  },

  // Nach einem Schritt der Kundin: Die Buchungsseite soll ganz im Bild sein.
  zeigeHandyOben() {
    const handy = document.querySelector('.handy');
    if (!breit.matches) { holeNachOben(handy, z.kundin.schritt > 1); return; }
    // Neben dem Kalender nur rollen, wenn das Handy unten aus dem Fenster ragt, und nur so weit wie nötig.
    if (z.kundin.schritt === 5) return;
    const r = handy.getBoundingClientRect();
    const fehlt = r.bottom + 12 - window.innerHeight;
    const luft = r.top - kopfhoehe() - 10;
    if (fehlt > 0 && luft > 0) rolle(Math.min(fehlt, luft));
  },
};

const terminImKalender = (id) => document.querySelector(`.termin[data-id="${id}"]`);
const rolle = (um) => window.scrollBy({ top: um, behavior: ruhig.matches ? 'auto' : 'smooth' });

// Am Handy: das Element direkt unter die Kopfzeile und den Umschalter holen.
// immer = false: nur, wenn sein Anfang nach oben aus dem Bild gerollt ist.
function holeNachOben(ziel, immer) {
  if (breit.matches) return;
  const frei = kopfhoehe() + el('umschalter').offsetHeight;
  const oben = ziel.getBoundingClientRect().top;
  if (immer ? Math.abs(oben - frei) > 2 : oben < frei - 2) rolle(oben - frei);
}

// Die Marken auf dem Umschalter: wie viele neue Termine der Salon noch nicht gesehen hat
// und ob der Salon den Termin der Kundin geändert hat.
function zeigeMarken() {
  const s = el('tab-salon-neu');
  s.hidden = z.salon.neu === 0;
  s.textContent = z.salon.neu ? z.salon.neu + ' neu' : '';
  const { bekannt, gebucht, selbstAbgesagt } = z.kundin;
  const t = z.termine.find((x) => x.id === gebucht);
  const geaendert = Boolean(bekannt) && !selbstAbgesagt && (!t || kundin.istAnders(bekannt, t));
  el('tab-kundin-neu').hidden = !(geaendert && z.seite === 'salon');
}

// Der Ring um den neuen Termin endet nach gut drei Sekunden. Solange die Salonseite verborgen ist, wartet er.
function planeBlitzEnde() {
  clearTimeout(blitzUhr);
  if (!breit.matches && z.seite !== 'salon') return;
  blitzUhr = setTimeout(() => { z.salon.blitz = null; salon.zeichneSpaeter(); }, 3600);
}

/* ---------- Der Zettel fliegt vom Handy in den Kalender ---------- */

// Nebeneinander: vom Handy in die Spalte der Person. Der Zettel liegt dabei in der Bühne und nicht im
// Fenster; rollt die Seite währenddessen, stimmt das Ziel trotzdem.
// Am Handy: auf den Knopf «Salon», dort zählt danach die Marke «1 neu».
async function fliege(von, t) {
  const ziel = breit.matches ? terminImKalender(t.id) : el('tab-salon');
  if (!ziel) return;
  const buehne = el('buehne');
  const null0 = breit.matches ? buehne.getBoundingClientRect() : { left: 0, top: 0 };
  const nach = ziel.getBoundingClientRect();
  const flug = document.createElement('div');
  flug.className = 'flug' + (breit.matches ? '' : ' flug--fenster');
  flug.setAttribute('aria-hidden', 'true');
  flug.style.left = von.links - null0.left + 'px';
  flug.style.top = von.oben - null0.top + 'px';
  flug.innerHTML = `
    <div class="flug-zettel" style="width:${von.breite}px;height:${von.hoehe}px">
      <div class="flug-vorher zettel ist-gebucht" style="width:${von.breite}px">${von.html}</div>
      <div class="flug-nachher">${L.uhr(t.start)} <b class="name"></b> <span>${L.leistung(t.leistung).kurz}</span></div>
    </div>`;
  flug.querySelector('.name').textContent = t.name;
  buehne.appendChild(flug);
  const zettel = flug.firstElementChild;
  const dauer = breit.matches ? 620 : 480;
  const wie = { duration: dauer, fill: 'forwards' };
  // Zwei Bewegungen übereinander: Seitlich zieht er erst spät an, nach oben oder unten gleich. So entsteht ein Bogen.
  flug.animate([{ transform: 'none' }, { transform: `translateX(${nach.left - von.links}px)` }], { ...wie, easing: 'cubic-bezier(.55, 0, .2, 1)' });
  flug.querySelector('.flug-vorher').animate([{ opacity: 1 }, { opacity: 0, offset: 0.4 }, { opacity: 0 }], wie);
  flug.querySelector('.flug-nachher').animate([{ opacity: 0 }, { opacity: 0, offset: 0.35 }, { opacity: 1, offset: 0.7 }, { opacity: 1 }], wie);
  const bahn = zettel.animate([
    { transform: 'none', width: von.breite + 'px', height: von.hoehe + 'px' },
    { transform: `translateY(${nach.top - von.oben}px)`, width: nach.width + 'px', height: nach.height + 'px' },
  ], { ...wie, easing: 'cubic-bezier(.3, 0, .15, 1)' });
  await Promise.race([bahn.finished.catch(() => {}), warte(dauer + 400)]);
  flug.remove();
}

/* ---------- Zeichnen ---------- */

// Welcher Betrieb zuerst? Die Adresse darf ihn nennen: …/terminbuchung/#garage
const ausAdresse = () => BETRIEBE.find((b) => '#' + b.id === location.hash)?.id;
waehleBetrieb(ausAdresse());

neuerZustand();
const kundin = starteKundin(ctx);
const salon = starteSalon(ctx);

function zeichneAlles() {
  beschrifte();
  el('buehne').dataset.schritt = z.kundin.schritt;
  kundin.zeichne();
  salon.zeichne();
  zeigeMarken();
  zeigeUhr();
}

// Alles auf der Bühne, was von Betrieb zu Betrieb anders heisst: Farbe, Überschriften, Umschalter, Legende.
function beschrifte() {
  const buehne = el('buehne');
  buehne.dataset.betrieb = BETRIEB.id;
  buehne.style.setProperty('--farbe', BETRIEB.farbe);
  const text = {
    'titel-kundin': L.gross(WORTE.die) + ' bucht am Handy', 'titel-betrieb': L.gross(WORTE.der) + ' sieht es im Kalender',
    kundin: WORTE.kunde, betrieb: WORTE.betrieb, schraffur: WORTE.schraffur,
    probe: BETRIEB.personWaehlen
      ? 'Buche eine Zeit und starte gleich eine zweite Buchung bei derselben Person. Die Zeit wird nicht mehr angeboten.'
      : 'Buche dieselbe Zeit mehrmals. Sobald niemand mehr frei ist, fehlt sie in der Auswahl.',
  };
  document.querySelectorAll('[data-wort]').forEach((x) => { x.textContent = text[x.dataset.wort]; });
  document.querySelectorAll('#beispiele button').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.betrieb === BETRIEB.id)));
}

// Die Reiter über der Bühne, einer pro Betrieb
function baueReiter() {
  el('beispiele').innerHTML = BETRIEBE.map((b) => `<button type="button" data-betrieb="${b.id}" style="--farbe:${b.farbe}"></button>`).join('');
  el('beispiele').querySelectorAll('button').forEach((x, i) => { x.textContent = BETRIEBE[i].reiter; });
}

// Dieselbe Demo für einen anderen Betrieb: neue Daten, neue Wörter, neue Farbe. Die Buchungslogik bleibt dieselbe.
function zeigeBetrieb(id) {
  if (id === BETRIEB.id) return;
  waehleBetrieb(id);
  setzeZurueck();
  ctx.sage(`Beispiel ${BETRIEB.reiter}: ${BETRIEB.name}`);
}

function zeigeUhr() {
  const text = L.uhr(z.jetzt);
  el('handy-uhr').textContent = text;
  el('nutzen-uhr').textContent = text + ' Uhr';
}

function setzeZurueck() {
  halteAn();
  clearTimeout(meldungUhr);
  clearTimeout(blitzUhr);
  document.querySelectorAll('.flug').forEach((f) => f.remove());
  neuerZustand();
  zeichneAlles();
}

/* ---------- Vorführen: Die Demo bucht selbst einen Termin ---------- */

let vorfuehrung = null;       // der laufende Durchgang, sonst null

function zeigeVorfuehren(laeuft) {
  el('vorfuehren').classList.toggle('laeuft', laeuft);
  el('vorfuehren-text').textContent = laeuft ? 'Anhalten' : 'Buchung vorführen';
}

function halteAn() {
  if (!vorfuehrung) return;
  vorfuehrung.abbruch = true;
  vorfuehrung = null;
  document.querySelectorAll('.tipp-finger').forEach((f) => f.remove());
  zeigeVorfuehren(false);
}

// Wartet, zeigt den «Finger» auf dem Element und klickt es dann an. Liefert false, wenn angehalten wurde.
async function tippe(lauf, finde, pause) {
  await warte(pause);
  if (lauf.abbruch) return false;
  const ziel = finde();
  if (!ziel) return false;
  let r = ziel.getBoundingClientRect();
  if (r.top < kopfhoehe() + 76 || r.bottom > window.innerHeight - 16) {
    ziel.scrollIntoView({ block: 'nearest', behavior: 'auto' });   // nur so weit wie nötig, Abstand siehe scroll-margin in salon.css
    await warte(120);
    r = ziel.getBoundingClientRect();
  }
  const finger = document.createElement('span');
  finger.className = 'tipp-finger';
  finger.style.left = Math.round(r.left + Math.min(r.width / 2, 150)) + 'px';
  finger.style.top = Math.round(r.top + r.height / 2) + 'px';
  document.body.appendChild(finger);
  await warte(ruhig.matches ? 500 : 420);
  setTimeout(() => finger.remove(), 220);
  if (lauf.abbruch) return false;
  ziel.click();
  return true;
}

async function fuehreVor() {
  halteAn();
  const lauf = { abbruch: false };
  vorfuehrung = lauf;
  zeigeVorfuehren(true);
  ctx.sage('Die Demo bucht jetzt selbst einen Termin.');
  if (!breit.matches) ctx.zeigeSeite('kundin');
  Object.assign(z.kundin, { leistung: null, wunsch: null, tag: null, zeit: null, gebucht: null, bekannt: null, hinweis: null, selbstVerschoben: false, selbstAbgesagt: false });
  z.salon.blatt = null;
  kundin.geheZu(1, 'zurueck');
  const app = (wahl) => () => document.querySelector('#app ' + wahl);
  let weiter = await tippe(lauf, app(`[data-akt="leistung"][data-id="${STANDARD}"]`), 800);
  if (BETRIEB.personWaehlen) weiter = weiter && await tippe(lauf, app('[data-akt="person"]:not([disabled])'), 1000);
  // Gebucht wird für einen Tag, an dem es noch eine Erinnerung gibt: So zeigt der Kalender danach auch diese.
  const tag = L.naechsterFreierTag(z, STANDARD, 'egal', L.ersterTagMitErinnerung(z));
  if (weiter && tag !== null && tag !== z.kundin.tag) weiter = await tippe(lauf, app(`.tagknopf[data-tag="${tag}"]`), 1000);
  weiter = weiter && await tippe(lauf, () => {
    const zeiten = [...document.querySelectorAll('#app .zeit')];
    return zeiten.find((k) => Number(k.dataset.zeit) >= 600) || zeiten[zeiten.length - 1] || null;     // am liebsten ab 10 Uhr
  }, 1000);
  weiter = weiter && await tippe(lauf, app('.angaben .haupt'), 1400);
  if (weiter && !breit.matches) {
    await warte(2000);
    if (!lauf.abbruch) ctx.zeigeSeite('salon', { zumNeuen: true });
  }
  if (vorfuehrung === lauf) { vorfuehrung = null; zeigeVorfuehren(false); }
}

el('vorfuehren').addEventListener('click', () => { if (vorfuehrung) halteAn(); else fuehreVor(); });
// Sobald jemand selbst etwas antippt, hält die Vorführung an. Blosses Rollen stört sie nicht.
window.addEventListener('click', (e) => { if (vorfuehrung && e.isTrusted && !e.target.closest('#vorfuehren')) halteAn(); }, true);
window.addEventListener('keydown', (e) => { if (vorfuehrung && !e.target.closest('#vorfuehren')) halteAn(); }, true);

/* ---------- Bedienung ausserhalb der beiden Seiten ---------- */

el('zuruecksetzen').addEventListener('click', () => {
  setzeZurueck();
  ctx.melde('Die Demo steht wieder am Anfang.', 'ok', 3500);
  salon.zeichne();
});
el('tab-kundin').addEventListener('click', () => ctx.zeigeSeite('kundin'));
el('tab-salon').addEventListener('click', () => ctx.zeigeSeite('salon', { zumNeuen: z.salon.blitz !== null }));
breit.addEventListener('change', () => { z.salon.neu = 0; zeichneAlles(); });

// Der Wechsel des Betriebs: Reiter über der Bühne, Verweise in der Tabelle unten, Adresse mit #garage
document.addEventListener('click', (e) => {
  const knopf = e.target.closest('button[data-betrieb]');
  if (!knopf) return;
  zeigeBetrieb(knopf.dataset.betrieb);
  if (knopf.closest('#beispiele')) return;
  // aus der Tabelle: hinauf zur Bühne, der Fokus steht dann auf dem Reiter
  el('beispiele').scrollIntoView({ block: 'start', behavior: ruhig.matches ? 'auto' : 'smooth' });
  el('beispiele').querySelector('[aria-pressed="true"]').focus({ preventScroll: true });
});
window.addEventListener('hashchange', () => { if (ausAdresse()) zeigeBetrieb(ausAdresse()); });

// Kurz nach Mitternacht: Alle Tage rücken um eins näher, dazu kommt der neue letzte Tag des Kalenders.
// So verliert niemand eine angefangene Buchung, auch nicht um 23:59 Uhr.
function neuerTag(d) {
  const bisher = L.bereich(z.heute).bis - 1;
  const rueckt = (o) => { if (o && Number.isInteger(o.tag)) o.tag -= 1; };
  for (const t of z.termine) { rueckt(t); rueckt(t.seit); }
  for (const p of z.pausen) { rueckt(p.von); rueckt(p.bis); }
  for (const wer of Object.keys(z.ferien)) z.ferien[wer] = z.ferien[wer].map((tag) => tag - 1);
  for (const o of [z.kundin, z.kundin.bekannt, z.salon, z.salon.wahl, z.salon.eintrag]) rueckt(o);
  const neu = L.startzustand(d);
  z.heute = neu.heute;
  z.jetzt = neu.jetzt;
  z.termine.push(...neu.termine.filter((t) => t.tag > bisher).map((t) => ({ ...t, id: 'n' + t.id + '-' + d.getDate() })));
  z.salon.tag = Math.max(L.bereich(z.heute).von, z.salon.tag);
}

// Die Uhr läuft mit: Jede halbe Minute wird geprüft, ob eine neue Minute oder ein neuer Tag begonnen hat.
function takt() {
  if (document.hidden) return;
  const d = jetztDatum();
  const heute = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const tage = Math.round((heute - z.heute) / 86400000);
  if (tage === 1) neuerTag(d);
  else if (tage !== 0) {                 // Der Computer hat länger geschlafen: neu beginnen und es sagen
    setzeZurueck();
    ctx.melde('Seit dem letzten Mal sind Tage vergangen. Die Demo beginnt von vorn.');
    salon.zeichne();
    return;
  }
  const jetzt = d.getHours() * 60 + d.getMinutes();
  if (jetzt === z.jetzt && !tage) return;
  z.jetzt = jetzt;
  zeigeUhr();
  if ([2, 3, 5, 6].includes(z.kundin.schritt)) kundin.zeichne();
  salon.zeichneSpaeter();
}
setInterval(takt, 30000);
document.addEventListener('visibilitychange', takt);       // zurück im Reiter: die Uhr stimmt sofort

baueReiter();
zeichneAlles();

/* ---------- Test-Haken ---------- */

const minuten = (wert) => {
  if (typeof wert !== 'string') return wert;
  const [h, m] = wert.split(':').map(Number);
  return h * 60 + (m || 0);
};

window.__demo = {
  // Bucht wie die Kundenseite. Alle Angaben sind freiwillig:
  // { leistung: 'kurz', person: 'livia' | 'egal', tag: 3, zeit: '10:30', name, telefon }
  // (englisch geht auch: service, staff, day, time, phone). Ohne Tag und Zeit: die erste freie Zeit.
  // quelle: 'salon' trägt den Termin von Hand ein, wie nach einem Anruf.
  book(o = {}) {
    const leistung = o.leistung || o.service || STANDARD;
    const wunsch = o.person || o.staff || 'egal';
    const quelle = o.quelle || 'online';
    const wie = { salon: quelle === 'salon' };
    const tag = o.tag ?? o.day ?? L.naechsterFreierTag(z, leistung, wunsch, 0);
    let zeit = minuten(o.zeit ?? o.time);
    if (tag === null) return { ok: false, grund: 'In den nächsten 14 Tagen ist dafür nichts frei.' };
    if (zeit === undefined || zeit === null) zeit = L.freieZeiten(z, leistung, wunsch, tag, wie)[0]?.zeit;
    if (zeit === undefined) return { ok: false, grund: L.grundOhneZeit(z, leistung, wunsch, tag) };
    const r = L.buche(z, { leistung, wunsch, tag, zeit, name: o.name || beispielname(L.leistung(leistung), 'Muster'), telefon: o.telefon || o.phone || TELEFON, angabe: BETRIEB.angabe?.beispiel, quelle });
    if (!r.ok) return r;
    if (quelle === 'online') ctx.nachBuchung(r.termin); else salon.zeichne();
    ctx.nachSalonwechsel();
    return { ok: true, termin: { ...r.termin } };
  },

  // Zeigt im Kalender den Tag mit diesem Abstand zu heute (0 = heute).
  day(abstand = 0) {
    const b = L.bereich(z.heute);
    z.salon.ansicht = 'tag';
    z.salon.tag = Math.max(b.von, Math.min(b.bis, Math.round(abstand)));
    z.salon.blatt = null;
    salon.zeichne();
    return z.salon.tag;
  },

  // 'kundin' | 'salon' (Umschalter am Handy), 'tag' | 'woche' (Kalender),
  // 'neu' | 'ferien' | 'erinnerung' | 'plan' | 'termin:<id>' | 'verschieben:<id>' (Blätter),
  // 'schritt1' … 'schritt6' (Kundenseite).
  view(name = 'tag') {
    if (name === 'kundin' || name === 'salon') ctx.zeigeSeite(name);
    else if (name === 'tag' || name === 'woche') { z.salon.ansicht = name; z.salon.blatt = null; salon.zeichne(); }
    else if (['ferien', 'erinnerung', 'plan'].includes(name)) salon.oeffneBlatt(name);
    else if (name === 'neu') salon.trageEin();
    else if (name.startsWith('termin') || name.startsWith('verschieben')) {
      const [was, wen] = name.split(':');
      const id = wen || L.termineAm(z, z.salon.tag).find((t) => !L.istVorbei(z, t))?.id || L.termineAm(z, z.salon.tag)[0]?.id;
      if (id) {
        z.salon.ansicht = 'tag';
        z.salon.tag = z.termine.find((t) => t.id === id).tag;
        salon.oeffneBlatt('termin', id);
        if (was === 'verschieben') salon.beginneVerschieben();
      }
    }
    else if (/^schritt[1-6]$/.test(name)) {
      // füllt die Schritte davor mit der ersten möglichen Wahl
      const k = z.kundin;
      const n = Number(name.slice(-1));
      if (n >= 2 && !k.leistung) k.leistung = STANDARD;
      if (n >= 3 && !k.wunsch) k.wunsch = 'egal';
      if (n >= 3 && k.tag === null) k.tag = L.naechsterFreierTag(z, k.leistung, k.wunsch, 0) ?? L.buchungsfenster(z, k.leistung).ab;
      if (n >= 4 && n < 6 && k.zeit === null) k.zeit = L.freieZeiten(z, k.leistung, k.wunsch, k.tag)[0]?.zeit ?? null;
      if (n >= 5 && !k.gebucht) {
        const zeit = k.zeit ?? L.freieZeiten(z, k.leistung, k.wunsch, k.tag)[0]?.zeit;
        const r = L.buche(z, { leistung: k.leistung, wunsch: k.wunsch, tag: k.tag, zeit, name: k.name, telefon: k.telefon, angabe: k.angabe });
        if (r.ok) { kundin.merke(r.termin); k.schritt = 5; ctx.nachBuchung(r.termin); }
      }
      if (n === 6) k.zeit = null;
      kundin.geheZu(n);
    }
    return __demo.state();
  },

  reset() { setzeZurueck(); return __demo.state(); },

  // Zeigt einen anderen Betrieb: 'coiffeur' | 'garage'.
  betrieb(id) { zeigeBetrieb(id); return BETRIEB.id; },

  // Startet die Vorführung (wie der Knopf «Buchung vorführen»).
  play() { return fuehreVor(); },

  // Fragt die Logik, ob sich ein Termin verschieben liesse, ohne etwas zu ändern:
  // __demo.kann('s12', { person: 'jonas', tag: 0, zeit: '14:30' }) liefert { ok } oder { ok: false, grund }.
  kann(id, o = {}) {
    const r = L.pruefeVerschieben(z, id, { person: o.person ?? o.staff, tag: o.tag ?? o.day, start: minuten(o.zeit ?? o.time) });
    return r.ok ? { ok: true } : r;
  },

  // Der Zustand als einfache Daten (Kopie).
  state() {
    return JSON.parse(JSON.stringify({
      betrieb: BETRIEB.id, heute: L.tagLang(z, 0), jetzt: L.uhr(z.jetzt),
      seite: z.seite, erinnerung: z.erinnerung, ferien: z.ferien,
      kundin: z.kundin, salon: z.salon,
      anzahlTermine: z.termine.length,
      neueTermine: z.termine.filter((t) => t.neu),
      termine: z.termine,
    }));
  },

  // Nur zum Testen: so tun, als wäre jetzt ein anderer Zeitpunkt. Ohne Angabe: wieder die echte Uhr.
  now(iso) { festeZeit = iso || null; setzeZurueck(); return __demo.state().heute + ', ' + L.uhr(z.jetzt); },

  // Nur zum Testen: Die Uhr läuft bis zu diesem Zeitpunkt weiter, ohne dass die Demo neu beginnt.
  weiter(iso) { festeZeit = iso; takt(); return __demo.state().heute + ', ' + L.uhr(z.jetzt); },
};
