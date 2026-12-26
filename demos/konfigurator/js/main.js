// Bedienung des Konfigurators: Auswahl, Richtpreis, Stückliste, Anfrage, Werkblatt.
// Die 3D-Ansicht liegt in szene.js und wird getrennt geladen. Fällt sie aus, läuft der Rest weiter.

import { GRENZEN, REGELN, konstruktion, stueckliste } from './konstruktion.js';
import { PREISLISTE, NAMEN, richtpreis, chf } from './preisliste.js';
import { holzCanvas } from './texturen.js';
import { erstelleBeschriftung, maleMasse, maleNummern, reinerText } from './beschriftung.js';
import { fuelleBlaetter, legeBilder } from './blatt.js';

const TEST = location.hash === '#test';               // Testmodus: Es wird nur auf Befehl gezeichnet
const RUHIG = matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];

// Auswahl beim Start
const zustand = {
  breite: 4.0, tiefe: 3.0, hoehe: 2.4,
  holz: 'laerche', lasur: 'farblos',
  dach: 'lamellen', montage: 'wand',
  seitenwand: false, led: true, pflanzdraht: false,
  zeit: 'tag', masse: true
};
const ERLAUBT = {
  holz: Object.keys(NAMEN.holz), lasur: Object.keys(NAMEN.lasur), dach: Object.keys(NAMEN.dach),
  montage: Object.keys(NAMEN.montage), zeit: ['tag', 'abend']
};
const MASSE = ['breite', 'tiefe', 'hoehe'];
const SCHALTER = ['seitenwand', 'led', 'pflanzdraht', 'masse'];

let szene = null;
let rechnung = null;
let bau = null;
let liste = [];              // Stückliste mit Nummern
let beschriftung = null;     // Schilder und Nummern über dem 3D-Bild
let gewaehlt = null;         // in der Ansicht «Teile» hervorgehobene Bauteile

const meter = (x, stellen = 2) => `${x.toFixed(stellen)}\u00A0m`;
const runde = (x) => Math.round(x * 10) / 10;
const begrenze = (name, x) => Math.min(GRENZEN[name].max, Math.max(GRENZEN[name].min, runde(x)));
const cm = (x) => String(Math.round(x * 1000) / 10);
const mwstText = () => `${(PREISLISTE.mwstSatz * 100).toFixed(1)} %`;
const schreibe = (el, text) => { if (el.textContent !== text) el.textContent = text; }; // unveränderter Text wird nicht nochmals vorgelesen

function bereinige(patch) {
  const p = {};
  for (const [k, v] of Object.entries(patch || {})) {
    if (MASSE.includes(k)) { const x = Number(v); if (Number.isFinite(x)) p[k] = begrenze(k, x); }
    else if (SCHALTER.includes(k)) p[k] = !!v;
    else if (ERLAUBT[k] && ERLAUBT[k].includes(v)) p[k] = v;
  }
  return p;
}

// ---------- Anzeige ----------
function zeigeAuswahl() {
  for (const name of MASSE) {
    const g = GRENZEN[name], x = zustand[name];
    const regler = $(`#${name}-regler`), zahl = $(`#${name}-zahl`);
    regler.value = x;
    regler.style.setProperty('--p', `${((x - g.min) / (g.max - g.min)) * 100}%`);
    regler.setAttribute('aria-valuetext', `${x.toFixed(1)} Meter`);
    if (document.activeElement !== zahl) zahl.value = x.toFixed(1);
    const [minus, plus] = $$(`[data-mass="${name}"] .zahl button`);
    minus.disabled = x <= g.min + 1e-9;
    plus.disabled = x >= g.max - 1e-9;
  }
  for (const name of ['holz', 'lasur', 'dach', 'montage']) {
    for (const r of $$(`input[name="${name}"]`)) r.checked = r.value === zustand[name];
  }
  for (const name of ['seitenwand', 'led', 'pflanzdraht']) $(`input[name="${name}"]`).checked = zustand[name];
  $('#masse').setAttribute('aria-pressed', String(zustand.masse && !(szene && szene.zerlegt)));
  for (const b of $$('[data-zeit]')) b.setAttribute('aria-pressed', String(b.dataset.zeit === zustand.zeit));
  // Abend ohne LED: Knopf anbieten, der das LED-Band dazunimmt
  const tipp = zustand.zeit === 'abend' && !zustand.led;
  $('#tipp').hidden = !tipp;
  $('#hinweis').hidden = tipp;
}

let lasurHolz = '';
function maleMuster() {
  for (const c of $$('canvas[data-holz]')) {
    if (c.dataset.fertig) continue;
    c.getContext('2d').drawImage(holzCanvas(c.dataset.holz, 'farblos', c.width, c.height, 1.1), 0, 0);
    c.dataset.fertig = '1';
  }
  if (lasurHolz !== zustand.holz) {
    lasurHolz = zustand.holz;
    for (const c of $$('canvas[data-lasur]')) {
      c.getContext('2d').drawImage(holzCanvas(zustand.holz, c.dataset.lasur, c.width, c.height, 1.3), 0, 0);
    }
  }
}

function auswahlText() {
  const z = zustand;
  const holz = NAMEN.holz[z.holz] + (z.lasur !== 'farblos' ? `, Lasur ${NAMEN.lasur[z.lasur]}` : '');
  return `${z.breite.toFixed(1)} × ${z.tiefe.toFixed(1)} m, ${holz}, Dach ${NAMEN.dach[z.dach]}, ${NAMEN.montage[z.montage]}`;
}

function eckdaten() {
  const z = zustand;
  const extras = [z.seitenwand && 'Seitenwand mit Lamellen', z.led && 'LED-Band', z.pflanzdraht && 'Pflanzdraht'].filter(Boolean);
  return [
    ['Breite', `${meter(z.breite)} (Aussenmass der Pfosten)`],
    ['Tiefe', `${meter(z.tiefe)} (${z.montage === 'wand' ? 'ab Hauswand' : 'Aussenmass der Pfosten'})`],
    ['Durchgangshöhe', `${meter(z.hoehe)} (unter dem vorderen Querbalken)`],
    ['Holz', NAMEN.holz[z.holz]],
    ['Lasur', NAMEN.lasur[z.lasur]],
    ['Dach', NAMEN.dach[z.dach] + (bau.neigung > 0 ? `, ${REGELN.dachneigungGrad[z.dach]}° Gefälle` : '')],
    ['Montage', NAMEN.montage[z.montage]],
    ['Extras', extras.length ? extras.join(', ') : 'keine']
  ];
}

const neu = (art, text) => { const el = document.createElement(art); if (text) el.textContent = text; return el; };
function fuelleListe(dl, paare) {
  dl.replaceChildren(...paare.flatMap(([a, b]) => [neu('dt', a), neu('dd', b)]));
}
function fuelleStueckliste(tbody) {
  tbody.replaceChildren(...liste.map((t) => {
    const tr = neu('tr');
    for (const text of [String(t.pos), t.einfach ? `${t.name} (${t.einfach})` : t.name, String(t.anzahl), t.querschnitt, t.laenge == null ? '' : meter(t.laenge)]) tr.append(neu('td', text));
    return tr;
  }));
}

function fuellePosten() {
  const tabelle = $('#posten');
  const fokus = document.activeElement && document.activeElement.classList.contains('pos') ? document.activeElement.dataset.teile : null;
  for (const b of $$('tbody', tabelle)) b.remove();
  let gruppe = null;
  for (const p of rechnung.posten) {
    if (!gruppe || gruppe.dataset.name !== p.gruppe) {
      gruppe = neu('tbody');
      gruppe.dataset.name = p.gruppe;
      const tr = neu('tr'), th = neu('th', p.gruppe);
      tr.className = 'gruppe';
      th.colSpan = 3;
      th.scope = 'rowgroup';
      tr.append(th);
      gruppe.append(tr);
      tabelle.insertBefore(gruppe, $('#posten-fuss'));
    }
    const tr = neu('tr'), nr = neu('td'), a = neu('td', p.titel);
    if (p.pos.length) {
      const knopf = neu('button', p.pos.length > 1 ? `${p.pos[0]}–${p.pos[p.pos.length - 1]}` : String(p.pos[0]));
      knopf.type = 'button';
      knopf.className = 'pos';
      knopf.dataset.teile = liste.filter((t) => p.pos.includes(t.pos)).map((t) => t.teil).join(' ');
      knopf.setAttribute('aria-label', `Nummer ${knopf.textContent}, ${reinerText(p.titel)}, im Bild zeigen`);
      nr.append(knopf);
    }
    a.append(neu('small', p.detail));
    tr.append(nr, a, neu('td', chf(p.betrag, 2)));
    gruppe.append(tr);
  }
  if (fokus) { const b = $$('.pos').find((x) => x.dataset.teile === fokus); if (b) b.focus({ preventScroll: true }); }
}

// ---------- Ansicht «Teile»: Bauteil hervorheben und beschreiben. null: alle zeigen ----------
function waehleTeile(teile) {
  if (!szene) return;
  const neue = teile && teile.length ? teile : null;
  if (neue && !szene.zerlegt) waehleAnsicht('teile');
  gewaehlt = neue;
  szene.hebeHervor(gewaehlt);
  beschriftung.markiere(gewaehlt);
  zeigeTeilInfo();
}
function zeigeTeilInfo() {
  const box = $('#teil-info'), an = !!szene && szene.zerlegt;
  box.hidden = !an;
  $('#buehne').classList.toggle('zerlegt', an);
  for (const b of $$('.pos')) b.setAttribute('aria-pressed', String(!!gewaehlt && b.dataset.teile === gewaehlt.join(' ')));
  if (!an) return;
  if (!gewaehlt) { schreibe(box, 'Tippen Sie ein Teil an: Mass und Preis'); return; }
  const t = liste.filter((x) => gewaehlt.includes(x.teil));
  if (!t.length) { waehleTeile(null); return; } // das Teil gibt es nach der Änderung nicht mehr
  const posten = rechnung.posten.find((p) => p.pos.includes(t[0].pos));
  if (t.length > 1) { schreibe(box, `${posten.pos[0]}–${posten.pos[posten.pos.length - 1]} ${reinerText(posten.titel)}: ${chf(posten.betrag, 2)}`); return; }
  const x = t[0], rest = posten.pos.filter((n) => n !== x.pos);
  schreibe(box, `${x.pos} ${reinerText(x.name)}: ${[`${x.anzahl} Stück`, x.querschnitt, x.laenge == null ? '' : meter(x.laenge)].filter(Boolean).join(', ')}. `
    + chf(posten.betrag, 2) + (rest.length ? ` zusammen mit Nr. ${rest.join(' und ')}` : ''));
}

let ansageTimer = 0;
let letzterPreis = null;
function rechne() {
  bau = konstruktion(zustand);
  rechnung = richtpreis(bau, zustand);
  liste = stueckliste(bau, zustand);
  const total = chf(rechnung.total);

  const pl = $('#pl-total');
  pl.textContent = total;
  if (letzterPreis !== null && letzterPreis !== rechnung.total && !RUHIG) {
    pl.classList.remove('preis-neu');
    void pl.offsetWidth;
    pl.classList.add('preis-neu');
  }
  letzterPreis = rechnung.total;
  $('#pl-auswahl').textContent = auswahlText();
  $('#ab-total').textContent = total;

  fuellePosten();
  $('#p-netto').textContent = chf(rechnung.netto, 2);
  $('#p-satz').textContent = mwstText();
  $('#p-mwst').textContent = chf(rechnung.mwst, 2);
  $('#p-total').textContent = chf(rechnung.total, 2);

  // Was kostet die andere Wahl? Differenz zum jetzigen Richtpreis (wie dieser inklusive MWST).
  for (const el of $$('[data-delta]')) {
    const [name, wert] = el.dataset.delta.split(':');
    const an = wert === undefined ? zustand[name] : zustand[name] === wert;
    const andere = { ...zustand, [name]: wert === undefined ? !zustand[name] : wert };
    const d = richtpreis(konstruktion(andere), andere).total - rechnung.total;
    if (wert === undefined) el.textContent = an ? `${chf(-d)} enthalten` : `+ ${chf(d)}`;
    else el.textContent = an ? 'gewählt' : d === 0 ? 'gleicher Preis' : `${d > 0 ? '+' : '−'} ${chf(d)}`;
  }

  // Was die Masse für die Konstruktion bedeuten
  const s = bau.sparren;
  const pfosten = `${bau.nPfosten} Pfosten ${cm(bau.p)}/${cm(bau.p)} cm`;
  const sparren = `${s.n} Sparren (Dachbalken) ${cm(s.b)}/${cm(s.h)} cm im Abstand von ${Math.round(s.abstand * 100)} cm`;
  let regel;
  if (bau.nReihe === 3) {
    regel = bau.frei
      ? 'Breiter als 4.0 m: In jeder Reihe stützt ein Mittelpfosten den Querbalken.'
      : 'Breiter als 4.0 m: Ein Mittelpfosten stützt den Querbalken.';
  } else {
    regel = `Ab 4.1 m Breite kommt${bau.frei ? ' pro Reihe' : ''} ein Mittelpfosten dazu.`;
  }
  schreibe($('#bau-hinweis'), `Für diese Masse: ${pfosten} und ${sparren}. ${regel}`);

  fuelleListe($('#eckdaten'), eckdaten());
  fuelleStueckliste($('#stueckliste'));
  if (beschriftung) beschriftung.setzeListe(liste);
  zeigeTeilInfo();

  clearTimeout(ansageTimer);
  ansageTimer = setTimeout(() => schreibe($('#ansage'), `Richtpreis ${total}`), 700);
}

// ---------- Bilder auf Bestellung ----------
// Karten, Zusammenfassung, E-Mail und Werkblatt zeigen immer die eigene Pergola. Gerechnet wird erst, wenn ein Bild
// in die Nähe des Fensters kommt, und nur, solange die Bühne stillsteht.
const inSicht = new Set();
const bildStand = new WeakMap(); // Canvas -> Auswahl, zu der sein Bild gehört
const bilder = { uebersicht: null, teile: null };
const bilderStand = { uebersicht: '', teile: '' };
let bildTimer = 0;
let gesendet = null; // Auswahl, wie sie gesendet wurde
const schluessel = (z) => ['breite', 'tiefe', 'hoehe', 'holz', 'lasur', 'dach', 'montage', 'seitenwand', 'led', 'pflanzdraht'].map((n) => z[n]).join('|');
const postOffen = () => !$('#postfach').hidden;

// Karte «Dach: Glas» = die eigene Pergola mit Glasdach. Extras stehen allein im Bild, das LED-Band am Abend.
function fotoAuswahl(was) {
  const [name, wert] = was.split(':');
  const z = { ...zustand, zeit: 'tag' };
  if (wert) z[name] = wert;
  else { z.led = z.seitenwand = z.pflanzdraht = false; z[name] = true; if (name === 'led') z.zeit = 'abend'; }
  return z;
}
function bestelleFotos() {
  if (!szene) return;
  for (const c of $$('canvas[data-foto]')) {
    if (!inSicht.has(c)) continue;
    const was = c.dataset.foto, z = fotoAuswahl(was), stand = schluessel(z);
    if (bildStand.get(c) === stand) continue;
    bildStand.set(c, stand);
    szene.bestelle(`foto-${was}`, {
      cfg: z, ansicht: 'karte', breite: c.width, hoehe: c.height, proben: 12, canvas: c,
      drehe: { seitenwand: -1.5, pflanzdraht: 0.5 }[was] || 0, fertig: () => c.classList.add('fertig')
    });
  }
}
function bestelleGross() {
  if (!szene) return;
  const z = { ...(gesendet || zustand), zeit: 'tag' }, stand = schluessel(z);
  const beimPost = postOffen() && (inSicht.has($('#postfach')) || inSicht.has($('#blaetter')));
  if ((inSicht.has($('#anfrage')) || beimPost) && bilderStand.uebersicht !== stand) {
    bilderStand.uebersicht = stand;
    szene.bestelle('uebersicht', {
      cfg: z, breite: 1200, hoehe: 900, proben: 20, masse: true, einrichtung: true, figur: true,
      fertig(c, projiziere, marken) { maleMasse(c, projiziere, marken.masse); bilder.uebersicht = c; verteileBilder(); }
    });
  }
  if (beimPost && bilderStand.teile !== stand) {
    bilderStand.teile = stand;
    const teile = stueckliste(konstruktion(z), z);
    szene.bestelle('teile', {
      cfg: z, ansicht: 'teile', breite: 1488, hoehe: 930, proben: 20,
      fertig(c, projiziere, marken) { maleNummern(c, projiziere, marken.teile, teile); bilder.teile = c; verteileBilder(); }
    });
  }
}
function verteileBilder() {
  if (bilder.uebersicht) for (const c of [$('#blick-bild'), $('#mail-bild')]) { c.getContext('2d').drawImage(bilder.uebersicht, 0, 0, c.width, c.height); c.classList.add('fertig'); }
  $('.mail-bild').hidden = !szene;
  legeBilder($('#blaetter'), bilder);
}
// Nach einer Änderung warten, bis kurz Ruhe ist
function bilderBald(warte = 300) {
  clearTimeout(bildTimer);
  bildTimer = setTimeout(() => {
    bestelleFotos();
    bestelleGross();
    if (postOffen() && (inSicht.has($('#postfach')) || inSicht.has($('#blaetter')))) fuelleMail();
  }, warte);
}

function aendere(patch, { sofort = false } = {}) {
  Object.assign(zustand, bereinige(patch));
  zeigeAuswahl();
  maleMuster();
  rechne();
  if (szene) szene.setze(zustand, { sofort });
  bilderBald();
}

// ---------- Eingaben ----------
function verdrahte() {
  for (const name of MASSE) {
    const regler = $(`#${name}-regler`), zahl = $(`#${name}-zahl`), bereich = $(`#${name}-bereich`);
    regler.addEventListener('input', () => { bereich.classList.remove('grenze'); aendere({ [name]: regler.value }); });
    const uebernehme = () => {
      const g = GRENZEN[name];
      let x = parseFloat(zahl.value.replace(',', '.'));
      if (x > 20) x /= 100; // «350» meint Zentimeter
      if (Number.isFinite(x) && begrenze(name, x) !== zustand[name]) aendere({ [name]: x });
      zahl.value = zustand[name].toFixed(1);
      const daneben = x < g.min - 0.049 || x > g.max + 0.049;
      bereich.classList.toggle('grenze', daneben);
      if (daneben) $('#ansage').textContent = `Möglich sind ${g.min.toFixed(1)} bis ${g.max.toFixed(1)} Meter.`;
    };
    zahl.addEventListener('change', uebernehme);
    zahl.addEventListener('focus', () => zahl.select());
    zahl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); uebernehme(); zahl.select(); }
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        e.preventDefault();
        bereich.classList.remove('grenze');
        aendere({ [name]: zustand[name] + (e.key === 'ArrowUp' ? 0.1 : -0.1) });
        zahl.value = zustand[name].toFixed(1);
      }
    });
    for (const b of $$(`[data-mass="${name}"] .zahl button`)) {
      b.addEventListener('click', () => {
        bereich.classList.remove('grenze');
        aendere({ [name]: zustand[name] + Number(b.dataset.schritt) * GRENZEN.schritt });
        zahl.value = zustand[name].toFixed(1);
      });
    }
  }
  for (const r of $$('.optionen input[type="radio"]')) r.addEventListener('change', () => { if (r.checked) aendere({ [r.name]: r.value }); });
  for (const c of $$('.extras input[type="checkbox"]')) c.addEventListener('change', () => aendere({ [c.name]: c.checked }));
  $('#masse').addEventListener('click', () => {
    if (szene && szene.zerlegt) { aendere({ masse: true }); waehleAnsicht('schraeg'); } // Masse gehören zur ganzen Pergola
    else aendere({ masse: !zustand.masse });
  });
  $('#tipp').addEventListener('click', () => { aendere({ led: true }); $('[data-zeit="abend"]').focus(); });
  for (const b of $$('[data-zeit]')) b.addEventListener('click', () => aendere({ zeit: b.dataset.zeit }));
  for (const b of $$('[data-ansicht]')) b.addEventListener('click', () => waehleAnsicht(b.dataset.ansicht));
  for (const b of $$('[data-zoom]')) b.addEventListener('click', () => { if (szene) szene.zoom(Number(b.dataset.zoom)); });
  $('#posten').addEventListener('click', (e) => {
    const b = e.target.closest('.pos');
    if (b) waehleTeile(b.getAttribute('aria-pressed') === 'true' ? null : b.dataset.teile.split(' '));
  });
  $('#spar-aus').addEventListener('click', () => { if (szene) szene.volleQualitaet(); $('#spar').hidden = true; $('#szene').focus({ preventScroll: true }); });

  // 3D-Bild: Tastatur, und in der Ansicht «Teile» ein Bauteil antippen
  $('#szene').addEventListener('keydown', (e) => {
    if (!szene) return;
    const t = { ArrowLeft: [-0.16, 0], ArrowRight: [0.16, 0], ArrowUp: [0, -0.1], ArrowDown: [0, 0.1] }[e.key];
    if (t) { e.preventDefault(); szene.drehe(t[0], t[1]); markiereAnsicht(null); versteckeHinweis(); }
    else if (e.key === '+' || e.key === '=') { e.preventDefault(); szene.zoom(0.85); }
    else if (e.key === '-') { e.preventDefault(); szene.zoom(1.18); }
  });
  let ab = null;
  $('#szene').addEventListener('pointerdown', (e) => { ab = [e.clientX, e.clientY]; });
  $('#szene').addEventListener('click', (e) => {
    if (!szene || !szene.zerlegt || !ab || Math.hypot(e.clientX - ab[0], e.clientY - ab[1]) > 8) return;
    const t = szene.teilBei(e.clientX, e.clientY);
    waehleTeile(!t || (gewaehlt && gewaehlt.length === 1 && gewaehlt[0] === t) ? null : [t]);
  });

  $('#formular').addEventListener('submit', sende);
  $('#formular button[type="submit"]').disabled = false; // erst jetzt fängt das Skript das Senden ab
  $('#formular').addEventListener('input', (e) => {
    const f = e.currentTarget.elements, zusammen = ['telefon', 'email']; // eines von beiden genügt
    for (const n of zusammen.includes(e.target.name) ? zusammen : [e.target.name]) {
      f[n].classList.remove('falsch');
      f[n].removeAttribute('aria-invalid');
      f[n].removeAttribute('aria-describedby');
    }
    $('#form-fehler').hidden = true;
  });
  $('#formular').addEventListener('change', () => { if (postOffen()) fuelleMail(); });
  $('#nochmal').addEventListener('click', () => {
    $('#danke').hidden = true;
    $('#formular').hidden = false;
    gesendet = null; // ab jetzt zeigt die Vorschau wieder die laufende Planung
    fuelleMail();
    bilderBald(0);
    $('#f-name').focus();
  });
  // Rahmen: E-Mail-Vorschau direkt zeigen, ohne das Formular auszufüllen
  $('#zeige-post').addEventListener('click', (e) => { e.preventDefault(); zeigePost(); });
  $('.mail-anhang').addEventListener('click', (e) => { e.preventDefault(); springe($('#werkblatt')); });
  // In einem eingebetteten Rahmen ist Drucken gesperrt: dann kein Knopf, der nichts tut
  if (window.self !== window.top) { $('#drucken').hidden = true; $('#druck-hinweis').hidden = false; }
  $('#drucken').addEventListener('click', () => { try { window.print(); } catch (e) { /* im gesperrten Rahmen passiert nichts */ } });

  // Bilder erst rechnen, wenn sie in die Nähe des Fensters kommen
  const ziele = [...$$('canvas[data-foto]'), $('#anfrage'), $('#postfach'), $('#blaetter')];
  if ('IntersectionObserver' in window) {
    const o = new IntersectionObserver((alle) => {
      for (const x of alle) { if (x.isIntersecting) inSicht.add(x.target); else inSicht.delete(x.target); }
      bilderBald(120);
    }, { rootMargin: '250px 0px' });
    for (const z of ziele) o.observe(z);
  } else for (const z of ziele) inSicht.add(z);
}

function springe(el) {
  el.focus({ preventScroll: true });
  el.scrollIntoView({ behavior: RUHIG ? 'auto' : 'smooth', block: 'start' });
}
// «Teile» bleibt gedrückt, solange die Pergola zerlegt ist, auch wenn man sie dreht
function markiereAnsicht(name) {
  const aktiv = name || (szene && szene.zerlegt ? 'teile' : null);
  for (const b of $$('[data-ansicht]')) b.setAttribute('aria-pressed', String(b.dataset.ansicht === aktiv));
  $('#masse').setAttribute('aria-pressed', String(zustand.masse && aktiv !== 'teile'));
}
function waehleAnsicht(name, sofort = false) {
  if (!szene || !szene.ansicht(name, { sofort })) return;
  if (name !== 'teile') { gewaehlt = null; beschriftung.markiere(null); }
  markiereAnsicht(name);
  zeigeTeilInfo();
  melde3dRand();
  versteckeHinweis();
}
function versteckeHinweis() { $('#hinweis').classList.add('weg'); }

// ---------- Anfrage ----------
function kontaktAusFormular() {
  const d = Object.fromEntries(new FormData($('#formular')).entries());
  for (const k of Object.keys(d)) d[k] = String(d[k]).trim();
  return d;
}

// E-Mail und Werkblatt zusammenstellen, wie sie beim Betrieb ankämen.
// Nach dem Senden bleibt beides stehen, wie es gesendet wurde, auch wenn oben weiter geplant wird.
let postFest = false;
function fuelleMail() {
  if (gesendet && postFest) return;
  const d = kontaktAusFormular(), z = zustand, jetzt = new Date(), leer = 'nicht angegeben';
  const datum = new Intl.DateTimeFormat('de-CH', { dateStyle: 'long' }).format(jetzt), zeit = new Intl.DateTimeFormat('de-CH', { timeStyle: 'short' }).format(jetzt);
  const groesse = `${z.breite.toFixed(1)} × ${z.tiefe.toFixed(1)} m`, betreff = `Anfrage Pergola ${groesse}, ${NAMEN.holz[z.holz]}`;
  const kontaktListe = [['Name', d.name || leer], ['Telefon', d.telefon || leer], ['E-Mail', d.email || leer], ['Ort', d.ort || leer], ['Bemerkung', d.bemerkung || 'keine']];
  $('#mail-betreff').textContent = `${betreff}, Richtpreis ${chf(rechnung.total)}`;
  $('#mail-antwort').textContent = d.email || leer;
  $('#mail-datum').textContent = `${datum}, ${zeit}`;
  $('#mail-name').textContent = d.name || 'Jemand';
  $('#mail-total').textContent = chf(rechnung.total);
  $('#mail-anhang').textContent = `Werkblatt Pergola ${groesse}`;
  fuelleListe($('#mail-kontakt'), kontaktListe);
  fuelleListe($('#mail-auswahl'), eckdaten());
  fuelleBlaetter($('#blaetter'), {
    k: bau, c: { ...z }, liste, rechnung, mwst: mwstText(), kontakt: d, kontaktListe, datum, betreff, eckdaten: eckdaten(), bilder
  });
  verteileBilder();
  postFest = !!gesendet;
}

function zeigePost() {
  $('#postfach').hidden = $('#blaetter').hidden = false;
  inSicht.add($('#postfach'));
  fuelleMail();
  bestelleGross();
  springe($('#postfach'));
}

function sende(e) {
  e.preventDefault(); // Demo: Es wird nichts gesendet
  const f = e.target;
  const d = kontaktAusFormular();
  const fehler = [];
  const markiere = (feld, ok) => {
    const el = f.elements[feld];
    el.classList.toggle('falsch', !ok);
    el.setAttribute('aria-invalid', String(!ok));
    if (ok) el.removeAttribute('aria-describedby'); else el.setAttribute('aria-describedby', 'form-fehler');
  };
  const nameOk = d.name.length > 1;
  const mailDa = d.email !== '', telDa = d.telefon !== '';
  const mailOk = !mailDa || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email);
  const telOk = !telDa || d.telefon.replace(/\D/g, '').length >= 9;
  const erreichbar = mailDa || telDa;
  markiere('name', nameOk);
  markiere('telefon', telOk && erreichbar);
  markiere('email', mailOk && erreichbar);
  if (!nameOk) fehler.push(['name', 'Bitte tragen Sie Ihren Namen ein.']);
  if (!erreichbar) fehler.push(['telefon', 'Bitte geben Sie eine Telefonnummer oder eine E-Mail-Adresse an, damit wir Sie erreichen.']);
  if (!telOk) fehler.push(['telefon', 'Die Telefonnummer ist zu kurz.']);
  if (!mailOk) fehler.push(['email', 'Die E-Mail-Adresse ist unvollständig. Beispiel: name@beispiel.ch']);

  const box = $('#form-fehler');
  if (fehler.length) {
    box.textContent = fehler.map((x) => x[1]).join(' ');
    box.hidden = false;
    f.elements[fehler[0][0]].focus();
    return;
  }
  box.hidden = true;
  $('#danke-name').textContent = d.name;
  gesendet = { ...zustand };
  postFest = false;
  f.hidden = true;
  $('#danke').hidden = false;
  zeigePost();
}

// ---------- 3D starten ----------
// Der Szene sagen, wie viel vom Bild die Leisten verdecken: Sie rückt die Pergola in die freie Fläche.
const breit = matchMedia('(min-width: 1000px)');
function melde3dRand() {
  if (!szene) return;
  const buehne = $('#buehne'), b = buehne.getBoundingClientRect();
  const tag = $('.b-oben .schalter').getBoundingClientRect(), unten = $('.b-unten').getBoundingClientRect();
  // Streifen der Bühne, den die Preisleiste beim Laden verdeckt (Desktop und Handy quer). Die Bühne klebt beim Rollen. Darum zählt
  // ihr Platz im Raster und nicht, wo sie gerade steht: Sonst gälte sie weiter unten auf der Seite als halb verdeckt.
  const platz = buehne.parentElement.getBoundingClientRect().top + scrollY + (parseFloat(getComputedStyle(buehne).marginTop) || 0);
  const verdeckt = Math.max(0, platz + b.height - (innerHeight - $('#preisleiste').offsetHeight));
  let oben, frei;
  if (breit.matches) {
    // Desktop: alle Leisten liegen oben
    oben = Math.round(Math.max(tag.bottom, unten.bottom) - b.top + 4);
    frei = Math.round(Math.min(verdeckt, b.height * 0.2));
    szene.rand(oben, frei);
  } else {
    // Handy (Ansicht «Teile»: Tag/Abend macht den Nummern Platz): Ansichten unten verdecken einen Streifen. Oben liegt nur links der Schalter Tag/Abend.
    // Ist die Bühne sehr flach (Handy quer), brauchen die Nummern die ganze Höhe.
    const flach = szene.zerlegt && b.height < 340;
    oben = flach || (szene.zerlegt && b.width < 620) ? 8 : Math.round(tag.bottom - b.top + 4);
    frei = Math.round(Math.min(unten.height + 12 + (flach ? 0 : verdeckt), b.height * 0.45));
    szene.rand(10, frei + (szene.zerlegt ? 40 : 0)); // in der Ansicht «Teile» steht darüber noch eine Zeile
  }
  // Dieselben Ränder für die Nummern und die Zeile darunter (Ansicht «Teile»)
  buehne.style.setProperty('--nr-oben', `${oben}px`);
  buehne.style.setProperty('--frei-unten', `${frei}px`);
}

async function starte3d() {
  const canvas = $('#szene');
  try {
    const { erstelleSzene } = await import('./szene.js');
    try { await document.fonts.load('800 26px Nunito'); } catch (e) { /* Schilder nehmen sonst die Systemschrift */ }
    szene = erstelleSzene(canvas, { testmodus: TEST, ruhig: RUHIG });
    beschriftung = erstelleBeschriftung(szene, $('#buehne'), { waehle: waehleTeile });
    beschriftung.setzeListe(liste);
    // Das Standbild zeigt denselben Blick. Es verschwindet erst, wenn das erste 3D-Bild steht.
    szene.bei('gezeichnet', () => { beschriftung.zeige(); canvas.classList.add('bereit'); });
    szene.bei('spar', (an) => { $('#spar').hidden = !an; });
    szene.bei('start', () => { markiereAnsicht(null); versteckeHinweis(); });
    szene.setze(zustand, { sofort: true });
    melde3dRand();
    szene.ansicht('schraeg', { sofort: true });
    szene.groesse();
    const neueGroesse = () => { szene.groesse(); melde3dRand(); };
    if ('ResizeObserver' in window) new ResizeObserver(neueGroesse).observe($('#buehne'));
    addEventListener('resize', neueGroesse);
    $('#hinweis').textContent = matchMedia('(pointer: coarse)').matches ? 'Seitlich ziehen zum Drehen' : 'Zum Drehen ziehen';
    setTimeout(versteckeHinweis, 5000);
    bilderBald(0); // auch für eine Vorschau, die schon offen ist
  } catch (err) {
    console.warn('3D-Ansicht nicht verfügbar:', err && err.message);
    szene = null;
    canvas.hidden = $('#standbild').hidden = true;
    for (const el of $$('.b-leiste')) el.hidden = true;
    $('#kein3d').hidden = false;
    $('#blick-figur').hidden = $('.mail-bild').hidden = true;
  }
}

verdrahte();
aendere({});
const bereit = starte3d();

// Test-Haken: funktioniert auch mit gestoppter Zeichenschleife (Adresse mit #test öffnen)
window.__demo = {
  ready: bereit,
  set(obj) { aendere(obj, { sofort: true }); return this.state(); },
  view(name) { waehleAnsicht(name, true); return name; },
  teil(...teile) { waehleTeile(teile.length ? teile : null); },
  renderOnce(proben) { return szene ? szene.renderEinmal(proben) : null; }, // proben: so viele für das Feinbild
  // Alle bestellten Bilder sofort rechnen. Gibt zurück, wie viele Portionen nötig waren.
  bilder(proben) { clearTimeout(bildTimer); bestelleFotos(); bestelleGross(); if (postOffen()) fuelleMail(); return szene ? szene.erledige(proben) : 0; },
  state() { return { ...zustand, richtpreis: rechnung.total, netto: rechnung.netto, teile: gewaehlt, szene: szene ? szene.zustand() : null }; },
  start() { if (szene) szene.start(); },
  stop() { if (szene) szene.stopp(); },
  get szene() { return szene; }
};
