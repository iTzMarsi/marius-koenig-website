// eingabe.js
// Die App im Handyrahmen: Wochenleiste, Felder für die vier Gerichte, Vorlagen, geschlossene Tage,
// Wochenansicht und die Meldungen. Beim Tippen wird nur der Zustand geändert, die Felder selbst
// werden nicht neu gebaut. So bleibt der Cursor, wo er ist, und nichts verschiebt sich unter dem Finger.

import { KENNZEICHEN, GRUENDE, WOCHENTAGE, WOCHENTAGE_KURZ, feiertag } from './daten.js';
import * as Z from './zustand.js';
import { esc } from './ausgaben.js';

const $ = (id) => document.getElementById(id);
const pfeil = (runter) => `<svg viewBox="0 0 12 12" aria-hidden="true"><path d="${runter ? 'M2 4l4 4 4-4' : 'M2 8l4-4 4 4'}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

let app;
// null | 'vorlage' (steht in der Vorlagenzeile) | 'vorgefuehrt' | 'veroeffentlicht' | 'fehlt' (am Fuss)
let meldung = { art: null, text: '', punkt: null };

/* ---------- Wochenleiste und Stand ---------- */

function leisteHtml() {
  return Z.zustand.tage.map((t, i) => {
    const fehlt = Z.fehlt(t);
    const heute = i === Z.zustand.heute;
    const gewaehlt = i === Z.zustand.gewaehlt && Z.zustand.modus === 'tag';
    const stand = t.geschlossen ? 'zu' : fehlt ? 'fehlt' : heute ? 'heute' : '<i class="wtag-strich"></i>';
    const ansage = [`${WOCHENTAGE[i]}, ${Z.datumLang(t.datum)}`, heute && 'heute', t.geschlossen && `geschlossen, ${esc(t.grund)}`, fehlt && 'Menü fehlt noch'].filter(Boolean).join(', ');
    return `
      <button type="button" class="wtag${fehlt ? ' ist-leer' : ''}${t.geschlossen ? ' ist-zu' : ''}" data-tag="${i}" data-fokus="tag:${i}"
              aria-pressed="${gewaehlt}" aria-label="${ansage}" style="--faden:${Z.faden(i).tief}">
        <span class="wtag-kurz">${WOCHENTAGE_KURZ[i]}</span>
        <span class="wtag-datum">${t.datum.getDate()}.</span>
        <span class="wtag-stand">${stand}</span>
      </button>`;
  }).join('');
}

/** Ein Satz über dem Knopf «Veröffentlichen»: was als Nächstes fehlt, und der Weg dorthin. */
function standHtml() {
  const hier = Z.zustand.gewaehlt;
  const imTag = Z.zustand.modus === 'tag';
  const zeile = (text, knopf, daten, mild = false) =>
    `<span class="${mild ? 'stand-gut' : 'stand-luecke'}">${text}</span>${knopf ? `<button type="button" class="strich-knopf" ${daten} data-fokus="stand">${knopf}</button>` : ''}`;

  // 1. Am offenen Tag fehlt etwas Wichtiges
  const punkt = imTag ? Z.offenePunkte(hier).find((p) => p.was !== 'tag') : null;
  if (punkt) return zeile(punkt.text, 'Eintragen', `data-ziel="${punkt.id}:${punkt.feld}"`);
  // 2. Ganze Tage fehlen
  const l = Z.luecken();
  if (l.length) {
    const namen = l.map((i) => WOCHENTAGE[i]);
    const satz = namen.length === 1 ? `${namen[0]} fehlt noch.`
      : `${namen.slice(0, -1).join(', ')} und ${namen[namen.length - 1]} fehlen noch.`;
    return l[0] === hier && imTag ? zeile(satz) : zeile(satz, `${WOCHENTAGE[l[0]]} eintragen`, `data-tag="${l[0]}"`);
  }
  // 3. An einem anderen Tag fehlt etwas Wichtiges
  const k = Z.zustand.tage.findIndex((t, i) => Z.offenePunkte(i).length);
  if (k >= 0) return zeile(`${WOCHENTAGE[k]}: ${Z.offenePunkte(k)[0].text}`, 'Ansehen', `data-tag="${k}"`);
  // 4. Ein Gang ist leer: kein Fehler, nur ein Hinweis
  const leer = imTag ? Z.leereGaenge(hier)[0] : null;
  if (leer) return zeile(`${Z.titelVon(leer)} fehlt noch.`, 'Eintragen', `data-ziel="${leer.id}:name"`, true);
  return zeile('Die Woche ist vollständig.', '', '', true);
}

/* ---------- Ein Tag ---------- */

/** Die Zeile unter dem Feld: was an Beilage, Herkunft und Kennzeichen schon gesetzt ist. */
function kurzfassung(g) {
  const teile = [g.zusatz.trim(), Z.herkunftText(g), ...Z.kennzWorte(g)].filter(Boolean).map(esc);
  if (Z.brauchtHerkunft(g)) teile.unshift('<em>Herkunft fehlt</em>');
  return teile.length ? teile.join(', ') : (Z.artVon(g.id).herkunft ? 'Beilage, Herkunft und mehr' : 'Beilage und Kennzeichen');
}
const preisPlatzhalter = (g) => (g.dabei ? 'inbegriffen' : '0.00');
const preisWort = (g) => (g.dabei ? 'Preis' : 'CHF');

function gerichtHtml(g, pos, alle) {
  const a = Z.artVon(g.id);
  const h = Z.haus();
  const offen = Z.zustand.offen.includes(g.id);
  const zeichen = KENNZEICHEN.filter((k) => !(k.id === 'vegetarisch' && a.ohneFleisch));
  return `
    <li class="gericht${g.aus ? ' ist-aus' : ''}${Z.hatName(g) ? '' : ' ist-leer'}" data-id="${g.id}">
      <div class="gericht-zeile">
        <label class="feld feld--name">
          <span class="feld-wort">${a.titel}</span>
          <textarea rows="1" data-feld="name" data-fokus="${g.id}:name"
                    placeholder="${a.beispiel}" autocomplete="off" autocapitalize="sentences" spellcheck="false"
                    enterkeyhint="next" maxlength="70" aria-describedby="vorschlag-hilfe">${esc(g.name)}</textarea>
        </label>
        <label class="feld feld--preis">
          <span class="feld-wort">${preisWort(g)}</span>
          <input type="text" inputmode="decimal" data-feld="preis" data-fokus="${g.id}:preis" value="${esc(g.preis)}"
                 placeholder="${preisPlatzhalter(g)}" autocomplete="off" enterkeyhint="next" maxlength="9"
                 aria-label="${a.titel}: Preis in Franken${a.dabei ? ', leer heisst inbegriffen' : ''}">
        </label>
      </div>
      <div class="gericht-unten">
        <button type="button" class="mehr" data-mehr data-fokus="${g.id}:mehr" aria-expanded="${offen}" aria-controls="mehr-${g.id}">
          <span class="mehr-text">${kurzfassung(g)}</span>${pfeil(true)}
        </button>
        <label class="stempel stempel--aus">
          <input type="checkbox" role="switch" data-feld="aus" data-fokus="${g.id}:aus" ${g.aus ? 'checked' : ''}
                 aria-label="${a.titel} ausverkauft">
          <span aria-hidden="true">ausverkauft</span>
        </label>
        <div class="vorschlaege" data-vorschlaege role="group" aria-label="Vorschläge aus dem Küchenbuch" hidden></div>
      </div>
      <div class="gericht-mehr" id="mehr-${g.id}" ${offen ? '' : 'hidden'}>
        <label class="feld">
          <span class="feld-wort">${h.zusatzWort}</span>
          <input type="text" data-feld="zusatz" data-fokus="${g.id}:zusatz" value="${esc(g.zusatz)}"
                 placeholder="${h.zusatzBeispiel}" autocomplete="off" spellcheck="false" enterkeyhint="done" maxlength="70">
        </label>
        ${a.herkunft ? `
        <label class="feld">
          <span class="feld-wort">Herkunft von Fleisch oder Fisch</span>
          <input type="text" data-feld="herkunft" data-fokus="${g.id}:herkunft" value="${esc(g.herkunft)}"
                 placeholder="${h.herkunftBeispiel}" autocomplete="off" spellcheck="false" enterkeyhint="done" maxlength="50">
        </label>` : ''}
        <fieldset class="kennz">
          <legend class="sr">Kennzeichen</legend>
          ${zeichen.map((k) => `
            <label class="kreuz">
              <input type="checkbox" data-kennz="${k.id}" data-fokus="${g.id}:k:${k.id}" ${g.kennz.includes(k.id) ? 'checked' : ''}>
              <span>${k.text}</span>
            </label>`).join('')}
        </fieldset>
        ${a.dabei ? `
        <label class="kreuz kreuz--dabei">
          <input type="checkbox" data-dabei data-fokus="${g.id}:dabei" ${g.dabei ? 'checked' : ''}>
          <span>${a.dabei}</span>
        </label>` : ''}
        <div class="reihenfolge" role="group" aria-label="Reihenfolge">
          <button type="button" class="strich-knopf" data-zug="-1" data-fokus="${g.id}:hoch" ${pos === 0 ? 'disabled' : ''}
                  aria-label="${a.titel} eine Stelle nach oben">${pfeil(false)}nach oben</button>
          <button type="button" class="strich-knopf" data-zug="1" data-fokus="${g.id}:runter" ${pos === alle.length - 1 ? 'disabled' : ''}
                  aria-label="${a.titel} eine Stelle nach unten">${pfeil(true)}nach unten</button>
        </div>
      </div>
    </li>`;
}

/** Vorlagen. Nach dem Einsetzen steht vorn der Weg zurück, die anderen Vorlagen bleiben daneben. */
function vorlagenHtml() {
  const leer = Z.istLeer(Z.tag());
  const vorn = meldung.art === 'vorlage'
    ? `<span class="vorlagen-meldung">${esc(meldung.text)}</span>
      <button type="button" class="strich-knopf" data-rueckgaengig data-fokus="rueckgaengig">Rückgängig</button>`
    : '<span class="vorlagen-wort">Vorlage</span>';
  return `${vorn}
    ${Z.vorlagen().map((v) => `<button type="button" class="strich-knopf" data-vorlage="${v.id}" data-fokus="vorlage:${v.id}">${v.text}</button>`).join('')}
    <button type="button" class="strich-knopf strich-knopf--leise" data-vorlage="leer" data-fokus="vorlage:leer" ${leer ? 'hidden' : ''}>Tag leeren</button>`;
}

function geschlossenHtml(t, i) {
  const fest = feiertag(t.datum);
  const spaeterOffen = Z.zustand.tage.some((x, k) => k > i && !x.geschlossen);
  return `
    <div class="zu">
      <label class="feld">
        <span class="feld-wort">Grund, steht auf allen vier Stücken</span>
        <input type="text" data-grund data-fokus="grund" value="${esc(t.grund)}" placeholder="z. B. Betriebsferien"
               autocomplete="off" spellcheck="false" enterkeyhint="done" maxlength="40">
      </label>
      <div class="zu-wahl" role="group" aria-label="Grund wählen">
        ${GRUENDE.map((g) => `<button type="button" class="strich-knopf" data-grundwahl="${g}" data-fokus="grund:${g}">${g}</button>`).join('')}
      </div>
      ${spaeterOffen ? '<p class="zu-hinweis"><button type="button" class="strich-knopf" data-bisfreitag data-fokus="bisfreitag">Bis Freitag schliessen</button></p>' : ''}
      ${fest && t.grund === fest ? `<p class="zu-hinweis">${fest} ist vorgemerkt. Habt ihr trotzdem offen, tipp auf den Stempel.</p>` : ''}
    </div>`;
}

function tagHtml() {
  const t = Z.tag();
  const i = Z.zustand.gewaehlt;
  return `
    <div class="tagkopf">
      <h3><span class="tagkopf-wt">${WOCHENTAGE[i]}</span> <span class="tagkopf-datum">${Z.datumLang(t.datum)}<span class="tagkopf-leer" ${Z.fehlt(t) ? '' : 'hidden'}>, noch leer</span></span></h3>
      <label class="stempel">
        <input type="checkbox" role="switch" data-geschlossen data-fokus="geschlossen" ${t.geschlossen ? 'checked' : ''}
               aria-label="${WOCHENTAGE[i]} geschlossen">
        <span aria-hidden="true">geschlossen</span>
      </label>
    </div>
    ${t.geschlossen ? geschlossenHtml(t, i) : `
    <div class="vorlagen" id="vorlagen" role="group" aria-label="Vorlage einsetzen">${vorlagenHtml()}</div>
    <ol class="gerichte">${t.gaenge.map(gerichtHtml).join('')}</ol>`}`;
}

/* ---------- Die Woche auf einen Blick ---------- */

function wocheHtml() {
  return `<ol class="wliste">${Z.zustand.tage.map((t, i) => {
    const heute = i === Z.zustand.heute;
    const gerichte = Z.gefuellt(t).map((g) => {
      const name = g.aus ? `<s>${esc(g.name)}</s>` : esc(g.name);
      return `<span>${Z.artVon(g.id).haupt ? `<b>${name}</b>` : name}</span>`;
    }).join('');
    const inhalt = t.geschlossen ? `<span class="wzeile-zu"><b>Geschlossen</b><span>${esc(t.grund)}</span></span>`
      : Z.fehlt(t) ? '<span class="wzeile-fehlt">fehlt noch <u>Eintragen</u></span>'
        : `<span class="wzeile-gerichte">${gerichte}</span>`;
    const ansage = t.geschlossen ? ': geschlossen, bearbeiten' : Z.fehlt(t) ? ': fehlt noch, jetzt eintragen' : ': bearbeiten';
    return `
      <li>
        <button type="button" class="wzeile" data-tag="${i}" data-fokus="woche:${i}" style="--faden:${Z.faden(i).tief}"
                aria-label="${WOCHENTAGE[i]}, ${Z.datumLang(t.datum)}${ansage}">
          <span class="wzeile-tag"><strong>${WOCHENTAGE_KURZ[i]}</strong><span>${Z.datumKurz(t.datum)}</span>${heute ? '<em>heute</em>' : ''}</span>
          ${inhalt}
        </button>
      </li>`;
  }).join('')}</ol>
  <p class="wliste-blatt"><button type="button" class="strich-knopf" data-wochenblatt data-fokus="wochenblatt">Als Wochenblatt ansehen und drucken</button></p>`;
}

/* ---------- Meldungen ---------- */

function fussMeldungHtml() {
  if (meldung.art === 'veroeffentlicht') {
    return `<p><b>Demo: Es wurde nichts veröffentlicht.</b> Die Stempel zeigen, was im echten Einsatz auf diesen Tipp passiert.</p>
      <button type="button" class="strich-knopf" data-stempel-weg data-fokus="stempel-weg">Stempel wegnehmen</button>`;
  }
  if (meldung.art === 'fehlt') {
    const { punkt } = meldung;
    return `<p><b>${punkt.text}</b></p>
      <button type="button" class="strich-knopf" data-ziel="${punkt.id}:${punkt.feld}" data-fokus="fehlt">Eintragen</button>
      <button type="button" class="strich-knopf strich-knopf--leise" data-trotzdem data-fokus="trotzdem">Trotzdem veröffentlichen</button>`;
  }
  if (meldung.art === 'vorgefuehrt') {
    return `<p>${esc(meldung.text)}</p>
      <button type="button" class="strich-knopf" data-rueckgaengig data-fokus="rueckgaengig">Rückgängig</button>`;
  }
  return '';
}

function zeichneMeldung() {
  const html = fussMeldungHtml();
  $('meldung').innerHTML = html;
  $('meldung').hidden = !html;
  $('wochenstand').hidden = !!html;
  // Vorgelesen wird aus einem Bereich, der immer da ist: Neu eingesetzte Meldungen überhören viele Programme.
  const satz = meldung.art === 'vorlage' ? meldung.text : [...$('meldung').querySelectorAll('p')].map((x) => x.textContent).join(' ');
  if ($('ansage').textContent !== satz) $('ansage').textContent = satz;
  const zeile = $('vorlagen');
  if (zeile) { zeile.innerHTML = vorlagenHtml(); zeile.scrollLeft = 0; }
}

export function zeigeMeldung(art, text = '', punkt = null) {
  if (art === null && meldung.art === null) return;
  meldung = { art, text, punkt };
  zeichneMeldung();
}

/* ---------- Zeichnen ---------- */

function merkeFokus() {
  const el = document.activeElement;
  return el && app.contains(el) ? el.dataset.fokus || null : null;
}
function setzeFokus(schluessel, rollen = false) {
  if (!schluessel) return;
  const el = app.querySelector(`[data-fokus="${CSS.escape(schluessel)}"]`);
  if (el && !el.disabled) el.focus({ preventScroll: !rollen });
}

/** Das Namensfeld wächst mit: Lange Gerichte laufen auf eine zweite Zeile statt aus dem Feld. */
export function passeFeldAn(feld) {
  if (!feld || feld.tagName !== 'TEXTAREA') return;
  feld.style.height = 'auto';
  feld.style.height = `${feld.scrollHeight}px`;
}
export function passeFelderAn() { app.querySelectorAll('textarea[data-feld]').forEach(passeFeldAn); }

/** Wochenleiste, Stand und die kleinen Wörter im Tag: ändern sich auch beim Tippen. */
function zeichneLeiste() {
  const fokus = merkeFokus();
  $('wochenleiste').innerHTML = leisteHtml();
  $('wochenstand').innerHTML = standHtml();
  const leer = app.querySelector('.tagkopf-leer');
  if (leer) leer.hidden = !Z.fehlt(Z.tag());
  const leeren = app.querySelector('[data-vorlage="leer"]');
  if (leeren) leeren.hidden = Z.istLeer(Z.tag());
  if (fokus && (fokus.startsWith('tag:') || fokus === 'stand')) setzeFokus(fokus);
}

/** Baut die Felder neu. Nur bei Tageswechsel, Vorlage, Reihenfolge, Betrieb und Zurücksetzen. */
export function zeichneEingabe() {
  const fokus = merkeFokus();
  const h = Z.haus();
  const tagModus = Z.zustand.modus === 'tag';
  app.dataset.haus = h.id;
  app.style.setProperty('--faden', Z.faden().tief);
  $('app-marke').setAttribute('href', `#${h.marke}`);
  $('app-titel').textContent = h.worte.titel;
  $('app-betrieb').textContent = `${h.betrieb.kurz}, ${h.betrieb.ort}`;
  $('wochenleiste').hidden = !tagModus;     // in der Wochenansicht steht die Woche schon als Liste da
  $('app-tag').hidden = !tagModus;
  $('app-woche').hidden = tagModus;
  $('app-tag').innerHTML = tagModus ? tagHtml() : '';
  $('app-woche').innerHTML = tagModus ? '' : wocheHtml();
  zeichneLeiste();
  app.querySelectorAll('[data-modus]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.modus === Z.zustand.modus)));
  zeichneMeldung();
  passeFelderAn();
  setzeFokus(fokus);
}

/** Nach dem Tippen: nur das Nötige nachführen, ohne das Feld anzufassen, in dem getippt wird. */
export function fuehreNach(id) {
  const li = app.querySelector(`.gericht[data-id="${id}"]`);
  const g = Z.gangVon(Z.tag(), id);
  if (!li || !g) return;
  li.classList.toggle('ist-aus', g.aus);
  li.classList.toggle('ist-leer', !Z.hatName(g));
  li.querySelector('.mehr-text').innerHTML = kurzfassung(g);
  li.querySelector('[data-feld="preis"]').placeholder = preisPlatzhalter(g);
  li.querySelector('.feld--preis .feld-wort').textContent = preisWort(g);
  li.querySelectorAll('[data-kennz]').forEach((k) => { k.checked = g.kennz.includes(k.dataset.kennz); });
  const dabei = li.querySelector('[data-dabei]');
  if (dabei) dabei.checked = g.dabei;
  ['name', 'preis', 'zusatz', 'herkunft'].forEach((feld) => {
    const el = li.querySelector(`[data-feld="${feld}"]`);
    if (el && el !== document.activeElement && el.value !== g[feld]) { el.value = g[feld]; passeFeldAn(el); }
  });
}

/* ---------- Vorschläge aus dem Küchenbuch ----------
   Sie liegen über der Zeile unter dem Feld und verschieben nichts. Früher schoben sie den Rest nach
   unten: Beim nächsten Klick klappten sie zu, der Inhalt rutschte, und der Klick traf daneben. */

function zeigeVorschlaege(li) {
  const { id } = li.dataset;
  const kiste = li.querySelector('[data-vorschlaege]');
  const text = li.querySelector('[data-feld="name"]').value.trim().toLowerCase();
  const buch = Z.kuechenbuch(id);
  const treffer = buch.some((d) => d.name.toLowerCase() === text) ? []
    : buch.filter((d) => text === '' || d.name.toLowerCase().includes(text)).slice(0, 5);
  kiste.innerHTML = treffer.map((d) =>
    `<button type="button" class="vorschlag" tabindex="-1" data-vorschlag="${esc(d.name)}">${esc(d.name)}</button>`).join('');
  kiste.hidden = !treffer.length;
  kiste.scrollLeft = 0;
}
function versteckeVorschlaege(li) {
  const kiste = li && li.querySelector('[data-vorschlaege]');
  if (kiste && !kiste.hidden) { kiste.hidden = true; kiste.innerHTML = ''; }
}

function nimmVorschlag(li, name) {
  const { id } = li.dataset;
  const d = Z.kuechenbuch(id).find((x) => x.name === name);
  if (!d) return;
  Object.assign(Z.gangVon(Z.tag(), id), { ...d, kennz: [...d.kennz], aus: false });   // Der Stempel gehörte zum alten Gericht.
  Z.melde('aufbau');
  // Weiter zum nächsten leeren Namen, sonst im Feld bleiben.
  const naechstes = Z.tag().gaenge.find((x) => !Z.hatName(x));
  setzeFokus(naechstes ? `${naechstes.id}:name` : `${id}:name`, true);
}

/* ---------- Bedienung ---------- */

function klappe(li, auf) {
  const { id } = li.dataset;
  Z.zustand.offen = auf ? [...new Set([...Z.zustand.offen, id])] : Z.zustand.offen.filter((x) => x !== id);
  li.querySelector('[data-mehr]').setAttribute('aria-expanded', String(auf));
  li.querySelector('.gericht-mehr').hidden = !auf;
}

/** Springt zu einem Feld, zum Beispiel «hauptgang:preis». */
function geheZu(ziel) {
  const [id, feld] = ziel.split(':');
  const li = app.querySelector(`.gericht[data-id="${id}"]`);
  if (!li) return;
  zeigeMeldung(null);
  if (feld === 'herkunft') klappe(li, true);
  li.querySelector(`[data-feld="${feld}"]`).focus();
}

function veroeffentliche() {
  Z.vergissRueckgaengig();
  Z.sende(true);
  zeigeMeldung('veroeffentlicht');
}

function beiEingabe(e) {
  const feld = e.target;
  if (feld.dataset.grund !== undefined) {
    Z.tag().grund = feld.value;
    Z.melde('tippen');
    return;
  }
  const li = feld.closest('.gericht');
  if (!li || !feld.dataset.feld || feld.type === 'checkbox') return;
  Z.vergissRueckgaengig();
  if (feld.tagName === 'TEXTAREA') {
    // Ein Gericht ist eine Zeile: eingefügte Umbrüche werden zu Leerzeichen.
    if (/[\r\n]/.test(feld.value)) feld.value = feld.value.replace(/\s*[\r\n]+\s*/g, ' ');
    passeFeldAn(feld);
  }
  Z.setzeFeld(li.dataset.id, feld.dataset.feld, feld.value);
  fuehreNach(li.dataset.id);
  if (feld.dataset.feld === 'name') zeigeVorschlaege(li);
}

function beiWechsel(e) {
  const feld = e.target;
  if (feld.dataset.geschlossen !== undefined) { Z.vergissRueckgaengig(); Z.setzeGeschlossen(feld.checked); return; }
  const li = feld.closest('.gericht');
  if (!li) return;
  const { id } = li.dataset;
  if (feld.dataset.feld === 'aus') Z.setzeFeld(id, 'aus', feld.checked);
  else if (feld.dataset.kennz) Z.schalteKennz(id, feld.dataset.kennz, feld.checked);
  else if (feld.dataset.dabei !== undefined) {
    const g = Z.gangVon(Z.tag(), id);
    g.dabei = feld.checked;
    if (g.dabei) g.preis = '';
    Z.melde('tippen');
  } else if (feld.dataset.feld === 'preis') {
    // Beim Verlassen sauber schreiben: aus «24,5» wird «24.50», aus «2450» auch.
    const schoen = Z.preisText(feld.value);
    if (schoen && schoen !== feld.value) { feld.value = schoen; Z.setzeFeld(id, 'preis', schoen); }
  }
  fuehreNach(id);
}

function beiKlick(e) {
  const ziel = e.target.closest('button');
  if (!ziel || !app.contains(ziel)) return;
  const d = ziel.dataset;
  const li = ziel.closest('.gericht');

  if (d.tag !== undefined) {
    if (meldung.art !== 'veroeffentlicht') zeigeMeldung(null);
    Z.vergissRueckgaengig();
    Z.waehleTag(Number(d.tag));
    if (Z.fehlt(Z.tag()) && matchMedia('(hover: hover)').matches) setzeFokus(`${Z.tag().gaenge[0].id}:name`);
    else if (document.activeElement === document.body) setzeFokus(`tag:${Z.zustand.gewaehlt}`);
  } else if (d.modus) {
    Z.zustand.modus = d.modus;
    Z.melde('ansicht-tag');
  } else if (d.vorlage) {
    Z.nimmVorlage(d.vorlage);
    zeigeMeldung('vorlage', d.vorlage === 'leer' ? 'Der Tag ist geleert.' : 'Vorlage eingesetzt.');
    setzeFokus('rueckgaengig');
  } else if (d.rueckgaengig !== undefined) {
    zeigeMeldung(null);
    Z.nimmZurueck();
    setzeFokus(`tag:${Z.zustand.gewaehlt}`);
  } else if (d.grundwahl) {
    Z.setzeGeschlossen(true, d.grundwahl);
  } else if (d.bisfreitag !== undefined) {
    Z.schliesseBisFreitag();
    setzeFokus('grund');
  } else if (d.wochenblatt !== undefined) {
    app.dispatchEvent(new CustomEvent('wochenblatt', { bubbles: true }));
  } else if (d.ziel) {
    geheZu(d.ziel);
  } else if (d.stempelWeg !== undefined) {
    zeigeMeldung(null);
    Z.sende(false);
    $('veroeffentlichen').focus({ preventScroll: true });
  } else if (d.trotzdem !== undefined) {
    veroeffentliche();
    setzeFokus('stempel-weg');
  } else if (ziel.id === 'veroeffentlichen') {
    const punkt = Z.offenePunkte()[0];
    if (punkt) { zeigeMeldung('fehlt', '', punkt); setzeFokus('fehlt'); } else veroeffentliche();
  } else if (!li) {
    // nichts weiter
  } else if (d.mehr !== undefined) {
    klappe(li, !Z.zustand.offen.includes(li.dataset.id));
  } else if (d.zug) {
    const { id } = li.dataset;
    const richtung = Number(d.zug);
    if (Z.verschiebe(id, richtung)) {
      // Fokus bleibt beim selben Gericht. Ist der Knopf jetzt gesperrt, geht er zum anderen.
      const knopf = app.querySelector(`[data-fokus="${id}:${richtung < 0 ? 'hoch' : 'runter'}"]`);
      setzeFokus(knopf && !knopf.disabled ? knopf.dataset.fokus : `${id}:${richtung < 0 ? 'runter' : 'hoch'}`);
    }
  } else if (d.vorschlag) {
    nimmVorschlag(li, d.vorschlag);
  }
}

function beiTaste(e) {
  const feld = e.target;
  if (feld.dataset && feld.dataset.grund !== undefined && e.key === 'Enter') { feld.blur(); return; }
  const li = feld.closest && feld.closest('.gericht');
  if (!li) return;
  const kiste = li.querySelector('[data-vorschlaege]');

  // In den Vorschlägen: links, rechts, zurück ins Feld
  if (feld.classList.contains('vorschlag')) {
    const alle = [...kiste.querySelectorAll('.vorschlag')];
    const i = alle.indexOf(feld);
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); (alle[i + 1] || alle[0]).focus(); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); (alle[i - 1] || alle[alle.length - 1]).focus(); }
    else if (e.key === 'Escape' || e.key === 'ArrowUp') { e.preventDefault(); li.querySelector('[data-feld="name"]').focus(); }
    return;
  }
  const art = feld.dataset.feld;
  if (art === 'name' && e.key === 'ArrowDown' && !kiste.hidden) {
    e.preventDefault();
    kiste.querySelector('.vorschlag').focus();
    return;
  }
  if (art === 'name' && e.key === 'Escape') { versteckeVorschlaege(li); return; }

  // Enter springt weiter: Name, Preis, nächstes Gericht. So geht es am Handy mit «Weiter».
  // Ist der Gang inbegriffen, gibt es keinen Preis zu tippen.
  if (e.key === 'Enter' && (art === 'name' || art === 'preis')) {
    e.preventDefault();
    const g = Z.gangVon(Z.tag(), li.dataset.id);
    if (art === 'name' && !g.dabei) { li.querySelector('[data-feld="preis"]').focus(); return; }
    const naechstes = li.nextElementSibling;
    if (naechstes) naechstes.querySelector('[data-feld="name"]').focus();
    else $('veroeffentlichen').focus();
  } else if (e.key === 'Enter' && (art === 'zusatz' || art === 'herkunft')) {
    e.preventDefault();
    feld.blur();
  }
}

export function starteEingabe() {
  app = $('app');
  app.addEventListener('input', beiEingabe);
  app.addEventListener('change', beiWechsel);
  app.addEventListener('click', beiKlick);
  app.addEventListener('keydown', beiTaste);

  // Vorschläge zeigen, solange der Fokus im Namensfeld oder in den Vorschlägen liegt.
  app.addEventListener('focusin', (e) => {
    const li = e.target.closest('.gericht');
    app.querySelectorAll('.gericht').forEach((x) => { if (x !== li) versteckeVorschlaege(x); });
    if (li && e.target.dataset.feld === 'name') zeigeVorschlaege(li);
    else if (li && !e.target.classList.contains('vorschlag')) versteckeVorschlaege(li);
  });
  app.addEventListener('focusout', (e) => {
    const li = e.target.closest('.gericht');
    if (!li) return;
    setTimeout(() => { if (!li.contains(document.activeElement)) versteckeVorschlaege(li); }, 220);
  });
  // Ein Tipp auf einen Vorschlag soll dem Feld den Fokus nicht nehmen.
  app.addEventListener('mousedown', (e) => { if (e.target.closest('.vorschlag')) e.preventDefault(); });

  Z.beiAenderung((art) => {
    if (art === 'gesendet') return;
    // Jede Änderung macht die letzte Meldung alt. Ein Blick auf einen anderen Tag ist keine.
    if (art !== 'ansicht-tag' || meldung.art !== 'veroeffentlicht') zeigeMeldung(null);
    if (art === 'tippen') zeichneLeiste();
    else zeichneEingabe();
  });
  zeichneEingabe();
}
