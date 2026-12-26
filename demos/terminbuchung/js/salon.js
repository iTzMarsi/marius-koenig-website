// salon.js
// Die Salonseite: Kalender mit Tages- und Wochenansicht, Blätter für Termin, neuen Eintrag, Ferien, Erinnerung
// und Tagesplan (auch auf Papier), Verschieben mit der Maus. Gezeichnet wird immer der ganze Kalender aus dem Zustand z.salon
// (siehe app.js). Farbe hat hier genau eine Bedeutung: Die Farbe des Betriebs ist belegt, Schwarz ist neu,
// Grau ist zu oder vorbei.

import {
  BETRIEB, WORTE, TEAM, LEISTUNGEN, STANDARD, TAG_VON, TAG_BIS, RASTER, ERINNERUNG_UM, TELEFON, beispielname, angabeFuer,
} from './daten.js';
import * as L from './logik.js';
import { esc, tageswahl, zeitenraster, pfeiltasten } from './wahl.js';

const zeichen = (name, klasse = '') => `<svg class="${klasse}" viewBox="0 0 16 16" aria-hidden="true"><use href="#z-${name}"/></svg>`;
const prozent = (anteil) => Math.round(anteil * 100) + ' %';
const fest = (text) => esc(text).replace(/ /g, '&nbsp;');     // Telefonnummern nicht umbrechen
const lage = (von, dauer) => `style="--von:${von};--dauer:${dauer}"`;
const mitZahl = (n) => n + (n === 1 ? ' Termin' : ' Termine');

export function starteSalon(ctx) {
  const { z } = ctx;
  const wurzel = document.getElementById('kalender');
  let B = L.bereich(z.heute);   // erster und letzter Tag, den der Kalender zeigt
  let zug = null;               // laufendes Ziehen mit der Maus
  let ebenGezogen = false;

  /* ---------- Zeichnen ---------- */

  function zeichne({ fokus = null } = {}) {
    if (zug && zug.aktiv) return;
    B = L.bereich(z.heute);
    const s = z.salon;
    const aktiv = wurzel.contains(document.activeElement) ? document.activeElement : null;
    const fk = fokus || (aktiv ? aktiv.dataset.fk : null);
    const cursor = aktiv && aktiv.matches('input') ? [aktiv.selectionStart, aktiv.selectionEnd] : null;
    const roll = wurzel.querySelector('.blatt')?.scrollTop || 0;
    // Masse, mit denen das CSS rechnet: erste Stunde, Anzahl Stunden, Anzahl Spalten
    wurzel.style.setProperty('--tag-von', TAG_VON);
    wurzel.style.setProperty('--stunden', (TAG_BIS - TAG_VON) / 60);
    wurzel.style.setProperty('--personen', TEAM.length);
    wurzel.innerHTML = kopf(s) + nav(s) + (s.ansicht === 'tag' ? tagesansicht(s) : wochenansicht(s)) + meldung(s) + blatt(s);
    let ziel = fk && wurzel.querySelector(`[data-fk="${fk}"]`);
    // Am Anfang und am Ende des Kalenders ist ein Pfeil gesperrt: Der Fokus geht dann auf den anderen.
    if (ziel?.disabled) ziel = wurzel.querySelector(fk === 'n-vor' ? '[data-fk="n-zurueck"]' : '[data-fk="n-vor"]');
    if (ziel) {
      ziel.focus({ preventScroll: true });
      if (cursor && !fokus) ziel.setSelectionRange(...cursor);       // mitten im Tippen neu gezeichnet
    }
    legeBlatt(s);
    if (roll && !s.blattNeu) wurzel.querySelector('.blatt')?.scrollTo(0, roll);
    s.blattNeu = false;
    if (s.meldung) s.meldung.neu = false;
  }

  // Für alles, was eine Uhr auslöst: Solange jemand das Formular «Neuer Termin» ausfüllt, bleibt es stehen.
  function zeichneSpaeter() {
    if (z.salon.blatt !== 'neu') zeichne();
  }

  function kopf(s) {
    const reiter = (id, text) => `<button type="button" data-akt="ansicht" data-ansicht="${id}" data-fk="a-${id}" aria-pressed="${s.ansicht === id}">${text}</button>`;
    return `
      <div class="kal-kopf">
        <p class="kal-marke ${BETRIEB.marke.length > 10 ? 'ist-lang' : ''}">${esc(BETRIEB.marke)}</p>
        <div class="reiter" role="group" aria-label="Ansicht">${reiter('tag', 'Tag')}${reiter('woche', 'Woche')}</div>
        <div class="kal-werkzeug">
          <button type="button" class="werkzeug" data-akt="eintragen" data-fk="w-neu" aria-haspopup="dialog">Termin eintragen</button>
          <button type="button" class="werkzeug" data-akt="blatt" data-blatt="ferien" data-fk="w-ferien" aria-haspopup="dialog">Ferien<span class="lang"> eintragen</span></button>
          <button type="button" class="werkzeug" data-akt="blatt" data-blatt="erinnerung" data-fk="w-erinnerung" aria-haspopup="dialog">Erinnerung<span class="lang"> am Vortag</span>: ${z.erinnerung ? 'ein' : 'aus'}</button>
        </div>
      </div>`;
  }

  function wochenStart(tag) {
    return tag - ((L.datum(z, tag).getDay() + 6) % 7);
  }

  function nav(s) {
    const pfeil = (um, sagt, gesperrt) => `<button type="button" class="pfeil" data-akt="blaettern" data-um="${um}" data-fk="${um < 0 ? 'n-zurueck' : 'n-vor'}" aria-label="${sagt}" ${gesperrt ? 'disabled' : ''}>${zeichen(um < 0 ? 'links' : 'rechts')}</button>`;
    const termine = (n) => `<b>${n}</b> ${n === 1 ? 'Termin' : 'Termine'}`;
    if (s.ansicht === 'tag') {
      const sal = L.salonTag(z, s.tag);
      const a = L.auslastung(z, s.tag);
      const zahlen = sal.offen
        ? `${termine(a.anzahl)}, <b>${prozent(a.anteil)}</b> der Arbeitszeit belegt${sal.hinweis ? `<br>${esc(sal.hinweis)}` : ''}`
        : a.anzahl ? `geschlossen, noch ${termine(a.anzahl)} eingetragen` : 'geschlossen';
      return `
        <div class="kal-nav">
          ${pfeil(-1, 'Einen Tag zurück', s.tag <= B.von)}${pfeil(1, 'Einen Tag vor', s.tag >= B.bis)}
          <h3 class="kal-datum">${L.tagLang(z, s.tag)}${s.tag === 0 ? ' <small>heute</small>' : ''}</h3>
          ${s.tag !== 0 ? '<button type="button" class="kal-heute" data-akt="heute" data-fk="n-heute">Heute</button>' : ''}
          <p class="kal-zahlen">${zahlen}</p>
          ${sal.offen || a.anzahl ? '<button type="button" class="kal-heute kal-druck" data-akt="blatt" data-blatt="plan" data-fk="w-plan" aria-haspopup="dialog">Tagesplan</button>' : ''}
        </div>`;
    }
    const von = wochenStart(s.tag);
    const a = L.datum(z, von);
    const b = L.datum(z, von + 6);
    const titel = a.getMonth() === b.getMonth()
      ? `${a.getDate()}. bis ${b.getDate()}. ${L.MONATE[b.getMonth()]}`
      : `${a.getDate()}. ${L.MONATE[a.getMonth()]} bis ${b.getDate()}. ${L.MONATE[b.getMonth()]}`;
    let belegt = 0, verfuegbar = 0, anzahl = 0;
    for (let t = von; t < von + 7; t++) {
      const x = L.auslastung(z, t);
      belegt += x.belegt; verfuegbar += x.verfuegbar; anzahl += x.anzahl;
    }
    const hatHeute = von <= 0 && von + 6 >= 0;
    return `
      <div class="kal-nav">
        ${pfeil(-7, 'Eine Woche zurück', von <= B.von)}${pfeil(7, 'Eine Woche vor', von + 7 > B.bis)}
        <h3 class="kal-datum">${titel}</h3>
        ${hatHeute ? '' : '<button type="button" class="kal-heute" data-akt="heute" data-fk="n-heute">Diese Woche</button>'}
        <p class="kal-zahlen">${termine(anzahl)}, <b>${prozent(verfuegbar ? belegt / verfuegbar : 0)}</b> der Arbeitszeit belegt</p>
      </div>`;
  }

  // Ein Termin im Kalender. Farbtermine bestehen aus zwei Teilen, dazwischen liegt schraffiert die Einwirkzeit:
  // Dort ist die Person frei, ein Klick darauf trägt etwas Kurzes ein.
  function terminKnopf(t, s, alle) {
    const l = L.leistung(t.leistung);
    const vorbei = L.istVorbei(z, t);
    const klassen = ['im-raster', 'termin'];
    if (t.dauer <= 15) klassen.push('termin--15');
    if (vorbei) klassen.push('ist-vorbei');
    else if (t.neu) klassen.push('ist-neu');
    if (s.gewaehlt === t.id && s.blatt === 'termin') klassen.push('ist-gewaehlt');
    if (s.blitz === t.id) klassen.push('hat-ring');
    if (s.fliegt === t.id) klassen.push('fliegt');
    // Liegt der Termin in der Einwirkzeit eines anderen, rückt er etwas ein.
    if (alle.some((o) => o.id !== t.id && L.leistung(o.leistung).einwirken && o.start < t.start && o.start + o.dauer >= t.start + t.dauer)) klassen.push('ist-dazwischen');
    const marke = t.neu ? '<em class="t-marke">neu</em>' : t.quelle === 'online' ? zeichen('handy', 't-marke') : '';
    const text = (zeit, was, mitMarke) => `
      <span class="t-text"><span class="t-name">${zeit ? `<span class="t-zeit">${zeit}</span> ` : ''}<b>${esc(t.name)}</b></span> <span class="t-was">${esc(was)}</span></span>${mitMarke ? marke : ''}`;
    let innen;
    let sagt = `${L.uhr(t.start)} bis ${L.uhr(t.start + t.dauer)} Uhr, ${t.name}, ${l.name}, bei ${L.person(t.person).name}`;
    if (l.einwirken) {
      klassen.push('termin--farbe');
      const [a, b] = l.einwirken;
      const teil = (von, bis, klasse, inhalt) => `<span class="teil ${klasse} ${bis - von <= RASTER ? 'teil--eng' : ''}" style="top:${von / t.dauer * 100}%;height:${(bis - von) / t.dauer * 100}%">${inhalt}</span>`;
      // Das Wort «einwirken» steht nur dort, wo in der Wartezeit nicht schon jemand anderes gebucht ist.
      const besetzt = alle.some((o) => o.id !== t.id && o.start < t.start + b && o.start + o.dauer > t.start + a);
      innen = teil(a, b, 'teil--warten', besetzt ? '' : `<span class="t-warten">${esc(WORTE.warten)}</span>`)
        + teil(0, a, '', text(L.uhr(t.start), l.kurz, true))
        + teil(b, t.dauer, '', text(L.uhr(t.start + b), l.danach, false));
      sagt += `, ${WORTE.wartezeit} ${L.uhr(t.start + a)} bis ${L.uhr(t.start + b)}`;
    } else {
      innen = `<span class="teil">${text(L.uhr(t.start), l.kurz, true)}</span>`;
    }
    if (l.fahrt) {                       // der Weg davor und danach, schraffiert ausserhalb des Termins
      klassen.push('termin--fahrt');
      innen += `<span class="fahrt fahrt--hin" style="--dauer:${l.fahrt}"></span><span class="fahrt fahrt--weg" style="--dauer:${l.fahrt}"></span>`;
      sagt += `, dazu je ${l.fahrt} Minuten Fahrt davor und danach`;
    }
    sagt += t.neu ? ', neu online gebucht' : t.quelle === 'online' ? ', online gebucht' : '';
    return `
      <button type="button" class="${klassen.join(' ')}" ${lage(t.start, t.dauer)} data-akt="termin" data-id="${t.id}" data-fk="t-${t.id}" aria-label="${esc(sagt)}" aria-haspopup="dialog">${innen}</button>`;
  }

  // Vorgemerkt: gestrichelt, bei Terminen vor Ort samt dem Weg davor und danach
  function geist(start, l, klasse, sagt) {
    const weg = l.fahrt ? `<div class="im-raster geist-fahrt" ${lage(start - l.fahrt, l.fahrt)}></div><div class="im-raster geist-fahrt" ${lage(start + l.dauer, l.fahrt)}></div>` : '';
    return `${weg}<div class="im-raster geist ${klasse}" ${lage(start, l.dauer)}><span>${L.uhr(start)} ${sagt}</span></div>`;
  }

  function tagesansicht(s) {
    const tag = s.tag;
    const sal = L.salonTag(z, tag);
    const anzahl = L.termineAm(z, tag).length;
    if (!sal.offen && anzahl === 0) return geschlossenerTag(sal, tag);
    const res = ctx.reservierung();
    const neu = s.blatt === 'neu' && s.eintrag && s.eintrag.start !== null ? s.eintrag : null;
    let personen = '<div></div>';
    let spalten = '';
    for (const p of TEAM) {
      const pt = L.personTag(z, p.id, tag);
      const zeit = pt.arbeitet
        ? `${L.uhr(pt.von)}<span class="lang"> bis </span><span class="kurz">–</span>${L.uhr(pt.bis)}`
        : pt.grund === 'salon' ? 'geschlossen' : pt.grund === 'ferien' ? 'Ferien' : 'hat frei';
      personen += `<div class="tag-person"><strong>${esc(p.name)}</strong> <span>${zeit}</span></div>`;
      let inhalt = '';
      if (!pt.arbeitet) {
        inhalt += `<div class="im-raster zu" ${lage(TAG_VON, TAG_BIS - TAG_VON)}></div>`;
      } else {
        if (pt.von > TAG_VON) inhalt += `<div class="im-raster zu" ${lage(TAG_VON, pt.von - TAG_VON)}></div>`;
        if (pt.bis < TAG_BIS) inhalt += `<div class="im-raster zu" ${lage(pt.bis, TAG_BIS - pt.bis)}></div>`;
        if (pt.pause) inhalt += `<div class="im-raster zu" ${lage(pt.pause[0], pt.pause[1] - pt.pause[0])}><span>Pause</span></div>`;
      }
      const alle = L.termineAm(z, tag, p.id);
      inhalt += alle.map((t) => terminKnopf(t, s, alle)).join('');
      if (res && res.tag === tag && res.person === p.id) inhalt += geist(res.start, L.leistung(res.leistung), '', 'wird gerade gebucht');
      if (neu && neu.tag === tag && neu.person === p.id) inhalt += geist(neu.start, L.leistung(neu.leistung), 'geist--eintrag', 'neuer Eintrag');
      spalten += `<div class="tag-spalte" data-person="${p.id}" role="group" aria-label="Termine von ${esc(p.name)}">${inhalt}</div>`;
    }
    const zeigtJetzt = tag === 0 && z.jetzt >= TAG_VON && z.jetzt <= TAG_BIS;
    let achse = '';
    for (let h = TAG_VON / 60; h <= TAG_BIS / 60; h++) {
      const verdeckt = zeigtJetzt && Math.abs(z.jetzt - h * 60) < 14;       // dort steht die aktuelle Uhrzeit
      achse += `<span style="top:calc(${h - TAG_VON / 60} * var(--std))">${verdeckt ? '' : String(h).padStart(2, '0') + ':00'}</span>`;
    }
    const jetzt = zeigtJetzt ? `<div class="jetzt" style="--von:${z.jetzt}" aria-hidden="true"><span>${L.uhr(z.jetzt)}</span></div>` : '';
    // Betriebsferien nachträglich eingetragen: Die Termine bleiben sichtbar und bedienbar, oben steht ein Hinweis.
    const kommende = L.termineAm(z, tag).filter((t) => !L.istVorbei(z, t)).length;
    const hinweis = sal.offen || !kommende ? ''
      : `<p class="tag-hinweis">${esc(sal.text)} ${kommende === 1 ? 'Es steht noch ein Termin' : 'Es stehen noch ' + kommende + ' Termine'} im Kalender: bitte verschieben oder absagen.</p>`;
    return `
      <div class="tag">
        <div class="tag-personen">${personen}</div>
        ${hinweis}
        <div class="tag-raster">
          <div class="tag-achse" aria-hidden="true">${achse}</div>
          ${spalten}
          ${jetzt}
        </div>
      </div>`;
  }

  // Geschlossener Tag ohne Termine: nur der Grund und der Weg zum nächsten offenen Tag.
  function geschlossenerTag(sal, tag) {
    let naechster = null;
    for (let t = tag + 1; t <= B.bis && naechster === null; t++) if (L.salonTag(z, t).offen) naechster = t;
    return `
      <div class="tag-geschlossen">
        <p><strong>${esc(sal.titel)}</strong><br>${esc(sal.satz)}</p>
        ${naechster !== null ? `<button type="button" class="zweit" data-akt="zu-tag" data-tag="${naechster}" data-fk="naechster-offen">Zum nächsten offenen Tag, ${L.tagKurz(z, naechster)}</button>` : ''}
      </div>`;
  }

  // Die Woche: je Tag eine Bahn pro Person, in derselben Reihenfolge wie die Spalten der Tagesansicht.
  function wochenansicht(s) {
    const von = wochenStart(s.tag);
    const spanne = TAG_BIS - TAG_VON;
    const pz = (min) => (min / spanne * 100).toFixed(2) + '%';
    const block = (a, b, klasse) => `<i class="${klasse}" style="top:${pz(a - TAG_VON)};height:calc(${pz(b - a)} - 1px)"></i>`;
    let tage = '';
    for (let tag = von; tag < von + 7; tag++) {
      const d = L.datum(z, tag);
      const sal = L.salonTag(z, tag);
      const a = L.auslastung(z, tag);
      let bahnen = '';
      for (const p of TEAM) {
        const pt = L.personTag(z, p.id, tag);
        const termine = L.termineAm(z, tag, p.id).map((t) =>
          L.arbeitszeiten(t.leistung, t.start, t.dauer).map(([x, y]) => block(x, y, L.istVorbei(z, t) ? 'vorbei' : t.neu ? 'neu' : '')).join('')).join('');
        let teile = '';
        if (pt.arbeitet) {
          if (pt.von > TAG_VON) teile += block(TAG_VON, pt.von, 'luecke');
          if (pt.bis < TAG_BIS) teile += block(pt.bis, TAG_BIS, 'luecke');
          if (pt.pause) teile += block(pt.pause[0], pt.pause[1], 'luecke');
        }
        bahnen += `<span class="bahn ${pt.arbeitet ? '' : 'ist-frei'}">${teile}${termine}</span>`;
      }
      const sagt = sal.offen
        ? `${L.tagLang(z, tag)}: ${mitZahl(a.anzahl)}, ${prozent(a.anteil)} belegt. Tagesansicht öffnen`
        : `${L.tagLang(z, tag)}: ${sal.text}${a.anzahl ? ' Noch ' + mitZahl(a.anzahl) + ' eingetragen.' : ''} Tagesansicht öffnen`;
      tage += `
        <button type="button" class="wtag ${sal.offen ? '' : 'ist-zu'} ${tag === 0 ? 'ist-heute' : ''}" data-akt="zu-tag" data-tag="${tag}" data-fk="wt-${tag}" aria-label="${esc(sagt)}">
          <span class="wtag-name"><b>${L.WOCHENTAGE_KURZ[d.getDay()]}</b> ${d.getDate()}.${d.getMonth() + 1}.</span>
          <span class="wtag-anteil">${sal.offen ? Math.round(a.anteil * 100) + '<small>%</small>' : `<small>${sal.kurz.length > 6 ? `<span class="lang">${esc(sal.kurz)}</span><span class="kurz">zu</span>` : esc(sal.kurz)}</small>`}</span>
          <span class="wtag-wer" aria-hidden="true">${TEAM.map((p) => `<span>${p.name[0]}</span>`).join('')}</span>
          <span class="wtag-bahnen" aria-hidden="true">${bahnen}</span>
          <span class="wtag-fuss">${sal.offen || a.anzahl ? a.anzahl + '<span class="lang">' + (a.anzahl === 1 ? ' Termin' : ' Termine') + '</span>' : '&nbsp;'}</span>
        </button>`;
    }
    return `
      <div class="woche">
        <div class="woche-raster">${tage}</div>
        <p class="woche-legende">${TEAM.map((p) => `<b>${p.name[0]}</b> ${esc(p.name)}`).join(', ')}. Die Zahl zeigt, wie viel Prozent der Arbeitszeit belegt sind. Ein Klick auf einen Tag öffnet ihn.</p>
      </div>`;
  }

  function meldung(s) {
    const m = s.meldung;
    return `<div class="kal-meldung">${m ? `<p class="meldung ${m.art === 'fehler' ? 'ist-fehler' : ''}" ${m.neu ? '' : 'style="animation:none"'}>${esc(m.text)}</p>` : ''}</div>`;
  }

  /* ---------- Blätter ---------- */

  function blatt(s) {
    if (!s.blatt) return '';
    let innen = '';
    if (s.blatt === 'termin') innen = s.wahl ? blattVerschieben(s) : blattTermin(s);
    else if (s.blatt === 'neu') innen = blattNeu(s);
    else if (s.blatt === 'ferien') innen = blattFerien(s);
    else if (s.blatt === 'erinnerung') innen = blattErinnerung();
    else if (s.blatt === 'plan') innen = blattPlan(s);
    if (!innen) { s.blatt = null; return ''; }
    return `
      <div class="blatt-grund" data-akt="blatt-zu"></div>
      <div class="blatt" role="dialog" aria-modal="true" aria-labelledby="blatt-titel" data-blatt="${s.blatt}" ${s.blattNeu ? '' : 'style="animation:none"'}>${innen}</div>`;
  }

  const blattKopf = (titel) => `
    <div class="blatt-kopf">
      <h3 id="blatt-titel" tabindex="-1" data-fk="blatt-titel">${titel}</h3>
      <button type="button" class="blatt-zu" data-akt="blatt-zu" data-fk="blatt-zu" aria-label="Schliessen">${zeichen('zu')}</button>
    </div>`;

  const notizzeile = (s) => (s.notiz ? `<p class="blatt-notiz ${s.notiz.ok ? 'ist-ok' : 'ist-warnung'}" role="status">${esc(s.notiz.text)}</p>` : '');

  // Das Team als Textreiter. aktiv: wer gewählt ist, kann: wer in Frage kommt.
  const personenwahl = (akt, fk, aktiv, kann, name) => `
    <div class="reiter reiter--personen" role="group" aria-label="${name}">${TEAM.map((p) => `
      <button type="button" data-akt="${akt}" data-person="${p.id}" data-fk="${fk}-${p.id}" aria-pressed="${aktiv === p.id}" ${kann.includes(p.id) ? '' : `disabled title="${esc(p.name)} bietet diese Leistung nicht an"`}>${esc(p.name)}</button>`).join('')}
    </div>`;

  // Steht im Blatt des Termins: was mit der Erinnerung ist.
  function erinnerungText(t) {
    const e = L.erinnerung(z, t);
    const wann = e.tag === 0 ? 'heute' : e.tag === -1 ? 'gestern' : 'am ' + L.tagKurz(z, e.tag);
    if (e.art === 'aus') return 'ausgeschaltet';
    if (e.art === 'geplant') return `geht ${wann} um ${L.uhr(e.um)} Uhr raus`;
    if (e.art === 'gesendet') return `ging ${wann} um ${L.uhr(e.um)} Uhr raus`;
    if (e.art === 'alt') return `ging ${wann} raus, noch mit der alten Zeit`;
    if (e.art === 'verpasst') return `keine, sie war ${wann} um ${L.uhr(e.um)} Uhr ausgeschaltet`;
    return t.verschoben ? 'keine, kurzfristig verschoben' : 'keine, kurzfristig gebucht';
  }

  function blattTermin(s) {
    const t = z.termine.find((x) => x.id === s.gewaehlt);
    if (!t) return '';
    const l = L.leistung(t.leistung);
    let aktionen;
    if (L.istVorbei(z, t)) {
      aktionen = '<p class="blatt-notiz">Dieser Termin ist vorbei und lässt sich nicht mehr ändern.</p>';
    } else if (s.frage) {
      aktionen = `
        <div class="blatt-teil">
          <p class="blatt-notiz ist-warnung">Wirklich absagen? Die Zeit ist dann sofort wieder buchbar.</p>
          <div class="paar">
            <button type="button" class="zweit" data-akt="absagen-ja" data-fk="absagen-ja">Ja, absagen</button>
            <button type="button" class="zweit" data-akt="absagen-nein" data-fk="absagen-nein">Termin behalten</button>
          </div>
        </div>`;
    } else {
      aktionen = `
        <div class="blatt-teil">
          <h4>Verschieben</h4>
          <button type="button" class="zweit" data-akt="wahl" data-fk="s-wahl">Anderer Tag, andere Zeit</button>
          <div class="paar">
            <button type="button" class="zweit" data-akt="schieb" data-min="-15" data-fk="s-frueher">15 Min. früher</button>
            <button type="button" class="zweit" data-akt="schieb" data-min="15" data-fk="s-spaeter">15 Min. später</button>
          </div>
          ${personenwahl('schieb-person', 'sp', t.person, l.wer, 'Person wechseln')}
          ${notizzeile(s)}
        </div>
        <button type="button" class="textknopf" data-akt="absagen" data-fk="absagen">Termin absagen</button>`;
    }
    return `
      ${blattKopf(esc(t.name))}
      <p class="blatt-unter">${esc(l.name)}, ${L.dauerKurz(t.dauer)}, ${L.preisText(l.preis)}</p>
      <dl>
        <div><dt>Wann</dt><dd>${L.tagKurz(z, t.tag)} ${L.uhr(t.start)} bis ${L.uhr(t.start + t.dauer)}</dd></div>
        ${l.fahrt ? `<div><dt>Fahrt</dt><dd>je ${l.fahrt} Min., Abfahrt ${L.uhr(t.start - l.fahrt)}</dd></div>` : ''}
        <div><dt>Bei</dt><dd>${esc(L.person(t.person).name)}</dd></div>
        ${angabeFuer(l) ? `<div><dt>${esc(BETRIEB.angabe.frage)}</dt><dd>${esc(t.angabe || 'keine Angabe')}</dd></div>` : ''}
        <div><dt>Telefon</dt><dd>${fest(t.telefon || 'keine Angabe')}</dd></div>
        <div><dt>Gebucht</dt><dd>${t.quelle === 'online' ? 'online am Handy' : 'von Hand eingetragen'}</dd></div>
        <div><dt>Erinnerung</dt><dd>${erinnerungText(t)}</dd></div>
      </dl>
      ${aktionen}`;
  }

  // Tag und Zeit frei wählen, mit denselben Bausteinen wie auf der Kundenseite.
  function blattVerschieben(s) {
    const t = z.termine.find((x) => x.id === s.gewaehlt);
    if (!t) return '';
    const l = L.leistung(t.leistung);
    const w = s.wahl;
    const f = L.buchungsfenster(z, l.id);
    // Liegt der Termin weiter weg als die 14 Tage der Kundenseite, beginnt die Auswahl eine Woche vor ihm.
    const ab = t.tag > f.bis ? Math.min(t.tag - 7, B.bis - 13) : f.ab;
    const wie = { salon: true, ohne: t.id };
    const frei = L.freieZeiten(z, l.id, w.person, w.tag, wie);
    return `
      ${blattKopf(esc(t.name) + ' verschieben')}
      <p class="blatt-unter">Bisher ${L.tagKurz(z, t.tag)}, ${L.uhr(t.start)} Uhr ${esc(L.person(t.person).anrede)}. Eine Zeit antippen verschiebt den Termin.</p>
      ${personenwahl('wahl-person', 'wp', w.person, l.wer, 'Bei wem')}
      ${tageswahl(z, {
        ab, akt: 'wahl-tag', fk: 'wd', name: 'Neuer Tag',
        knopf: (tag) => {
          const status = L.tagStatus(z, l.id, w.person, tag, wie);
          return { status, gewaehlt: tag === w.tag, sagt: status === 'frei' ? 'freie Zeiten' : status === 'voll' ? 'alles belegt' : 'nicht da' };
        },
      })}
      <h4 class="zeiten-titel">${L.tagLang(z, w.tag)}</h4>
      ${frei.length ? zeitenraster(frei, { gewaehlt: w.tag === t.tag && w.person === t.person ? t.start : null, akt: 'wahl-zeit', fk: 'wz' }) : `<p class="blatt-notiz">${esc(L.grundOhneZeit(z, l.id, w.person, w.tag))}</p>`}
      ${notizzeile(s)}
      <button type="button" class="textknopf" data-akt="wahl-zurueck" data-fk="wahl-zurueck">Zurück zum Termin</button>`;
  }

  // Einen Termin von Hand eintragen, zum Beispiel während jemand anruft.
  function blattNeu(s) {
    const e = s.eintrag;
    if (!e) return '';
    const angebot = LEISTUNGEN.filter((l) => l.wer.includes(e.person));
    const frei = L.freieZeiten(z, e.leistung, e.person, e.tag, { salon: true });
    const feld = (name, titel, inhalt) => `<div class="feld feld--${name}"><label for="n-${name}">${titel}</label>${inhalt}</div>`;
    const auswahl = (name, titel, optionen) => feld(name, titel, `<select id="n-${name}" name="${name}" data-fk="n-${name}">${optionen}</select>`);
    return `
      ${blattKopf('Neuer Termin')}
      <p class="blatt-unter">${L.tagLang(z, e.tag)}</p>
      <form class="eintrag" data-form="neu" novalidate>
        ${auswahl('leistung', 'Leistung', angebot.map((l) => `<option value="${l.id}" ${l.id === e.leistung ? 'selected' : ''}>${esc(l.name)}, ${L.dauerKurz(l.dauer)}</option>`).join(''))}
        ${auswahl('person', 'Bei', TEAM.filter((p) => L.personTag(z, p.id, e.tag).arbeitet).map((p) => `<option value="${p.id}" ${p.id === e.person ? 'selected' : ''}>${esc(p.name)}</option>`).join(''))}
        ${auswahl('start', 'Zeit', frei.length ? frei.map((x) => `<option value="${x.zeit}" ${x.zeit === e.start ? 'selected' : ''}>${L.uhr(x.zeit)}</option>`).join('') : '<option value="">keine frei</option>')}
        ${notizzeile(s)}
        ${feld('name', 'Name', `<input id="n-name" name="name" type="text" autocomplete="off" maxlength="40" value="${esc(e.name)}" data-fk="n-name">`)}
        ${feld('telefon', 'Telefon', `<input id="n-telefon" name="telefon" type="tel" inputmode="tel" autocomplete="off" maxlength="24" value="${esc(e.telefon)}" data-fk="n-telefon">`)}
        ${angabeFuer(L.leistung(e.leistung)) ? feld('angabe', esc(BETRIEB.angabe.frage), `<input id="n-angabe" name="angabe" type="text" autocomplete="off" maxlength="40" value="${esc(e.angabe)}" data-fk="n-angabe">`) : ''}
        <button type="submit" class="haupt" data-fk="n-eintragen" ${e.start === null ? 'disabled' : ''}>Eintragen</button>
        <p class="blatt-notiz">Die Angaben sind Beispiele. Online ist die Zeit danach sofort vergeben.</p>
      </form>`;
  }

  function blattFerien(s) {
    const wer = s.ferienWer;
    const ohneFerien = { ...z, ferien: L.leereFerien() };
    const f = L.buchungsfenster(z);
    const liste = z.ferien[wer];
    const betroffen = z.termine.filter((t) => liste.includes(t.tag) && (wer === 'salon' || t.person === wer) && !L.istVorbei(z, t)).length;
    const name = wer === 'salon' ? L.gross(WORTE.der) : L.person(wer).name;
    const notiz = !liste.length ? 'Tage antippen: Sie sind auf der Kundenseite sofort gesperrt.'
      : liste.length === 1 ? `${name} hat einen Tag Ferien eingetragen. Er ist auf der Kundenseite sofort gesperrt.`
      : `${name} hat ${liste.length} Tage Ferien eingetragen. Sie sind auf der Kundenseite sofort gesperrt.`;
    const warnung = !betroffen ? ''
      : `<p class="blatt-notiz ist-warnung" role="status">${liste.length === 1 ? 'An diesem Tag' : 'An diesen Tagen'} ${betroffen === 1 ? 'steht noch ein Termin' : 'stehen noch ' + betroffen + ' Termine'} im Kalender. Bitte verschieben oder absagen.</p>`;
    return `
      ${blattKopf('Ferien eintragen')}
      <div class="reiter reiter--personen" role="group" aria-label="Ferien für">${[['salon', WORTE.ganz], ...TEAM.map((p) => [p.id, p.name])].map(([id, n]) => `
        <button type="button" data-akt="ferien-wer" data-wer="${id}" data-fk="fw-${id}" aria-pressed="${wer === id}">${esc(n)}</button>`).join('')}
      </div>
      ${tageswahl(z, {
        ab: f.ab, akt: 'ferien-tag', fk: 'f', name: 'Ferientage',
        knopf: (tag) => {
          const an = liste.includes(tag);
          // Sperren lässt sich nur, was ohne Ferien ein Arbeitstag wäre.
          const moeglich = wer === 'salon' ? L.salonTag(ohneFerien, tag).offen : L.personTag(ohneFerien, wer, tag).arbeitet;
          return { status: moeglich || an ? 'frei' : 'zu', gewaehlt: an, gesperrt: !moeglich && !an, sagt: an ? 'Ferien eingetragen' : '' };
        },
      })}
      <p class="blatt-notiz">${notiz}</p>
      ${warnung}`;
  }

  // Für die Vorschau der Erinnerung: zuerst die neuste Online-Buchung, sonst der nächste Termin.
  // Es muss ein Termin sein, für den die Erinnerung noch bevorsteht.
  function vorschauTermin() {
    const kommt = z.termine.filter((t) => L.erinnerung(z, t).art === 'geplant');
    const neue = kommt.filter((t) => t.neu);
    return neue[neue.length - 1] || kommt.sort((a, b) => a.tag - b.tag || a.start - b.start)[0] || null;
  }

  // Der Text der Erinnerung. Er ist so kurz, dass er in eine einzige SMS passt: Anbieter verrechnen je 160 Zeichen.
  const smsText = (t, link) => `Guten Tag ${t.name}, Ihr Termin: morgen ${L.tagKurz(z, t.tag)} um ${L.uhr(t.start)} Uhr${BETRIEB.personWaehlen ? ' ' + L.person(t.person).anrede : ''}. Verschieben oder absagen: ${link}. ${BETRIEB.name}`;
  const smsAnzahl = (text) => (text.length <= 160 ? 1 : Math.ceil(text.length / 153));

  function blattErinnerung() {
    let inhalt = '<p class="blatt-notiz">Ausgeschaltet: Es geht keine Erinnerung raus.</p>';
    if (z.erinnerung) {
      const t = vorschauTermin();
      const ohne = [...z.termine].reverse().find((x) => x.neu && L.erinnerung(z, x).art === 'keine');
      const eigener = t && t.id === z.kundin.gebucht;
      const link = 'beispiel.ch/termin/m4k7';
      inhalt = ohne && !(t && t.neu) ? `<p class="blatt-notiz">${esc(ohne.name)} bekommt keine: Der Termin wurde erst nach ${L.uhr(ERINNERUNG_UM)} Uhr am Vortag gebucht.</p>` : '';
      inhalt += t ? `
        <p class="sms-von">Vorschau: SMS an ${esc(t.name)}, ${L.tagKurz(z, t.tag - 1)} um ${L.uhr(ERINNERUNG_UM)}</p>
        <p class="sms">${esc(smsText(t, link)).replace(link, eigener ? `<button type="button" class="sms-link" data-akt="sms-link" data-fk="sms-link">${link}</button>` : `<u>${link}</u>`)}</p>
        <p class="sms-von">${smsText(t, link).length} Zeichen, ${smsAnzahl(smsText(t, link)) === 1 ? 'passt in eine SMS' : 'braucht ' + smsAnzahl(smsText(t, link)) + ' SMS'}</p>`
        : '<p class="blatt-notiz">Im Kalender steht noch kein Termin, für den eine Erinnerung ansteht.</p>';
      if (eigener) inhalt += `<p class="blatt-notiz">Tippe den Link an: So sieht es ${esc(WORTE.die)}.</p>`;
    }
    return `
      ${blattKopf('Erinnerung am Vortag')}
      <button type="button" class="schalter" role="switch" aria-checked="${z.erinnerung}" data-akt="erinnerung-schalten" data-fk="erinnerung-schalten">
        <span>${esc(WORTE.kunden)} am Vortag erinnern</span><i aria-hidden="true"></i>
      </button>
      ${inhalt}
      <p class="blatt-notiz">Demo: Es wird nichts verschickt. Im echten Betrieb geht die Nachricht als SMS oder E-Mail raus, auch wenn am Vortag geschlossen ist. Den Text bestimmst du.</p>`;
  }

  // Der Tagesplan, wie er im Betrieb an der Wand hängt oder im Auto mitfährt: je Person eine Liste mit Zeit,
  // Name, Leistung, Telefon und, bei Terminen vor Ort, Adresse und Abfahrt.
  function tagesplan(tag) {
    const d = L.datum(z, tag);
    const zeile = (klasse, wann, was, rechts = '') => `<tr class="${klasse}"><td>${wann}</td><td>${was}</td><td>${rechts}</td></tr>`;
    const teile = TEAM.map((p) => {
      const pt = L.personTag(z, p.id, tag);
      const termine = L.termineAm(z, tag, p.id);
      const kopfzeile = `<h5>${esc(p.name)} <span>${pt.arbeitet ? `${L.uhr(pt.von)} bis ${L.uhr(pt.bis)} Uhr, ${mitZahl(termine.length)}` : pt.grund === 'frei' ? 'hat frei' : esc(pt.kurz)}</span></h5>`;
      const zeilen = termine.map((t) => {
        const l = L.leistung(t.leistung);
        const zusatz = [
          t.angabe ? esc(t.angabe) : '',
          l.fahrt ? `Abfahrt ${L.uhr(t.start - l.fahrt)}` : '',
          l.einwirken ? `${esc(WORTE.warten)} ${L.uhr(t.start + l.einwirken[0])} bis ${L.uhr(t.start + l.einwirken[1])}` : '',
        ].filter(Boolean).join(', ');
        return { start: t.start, html: zeile('', `${L.uhr(t.start)} bis ${L.uhr(t.start + t.dauer)}`, `<b>${esc(t.name)}</b> ${esc(l.name)}${zusatz ? `<small>${zusatz}</small>` : ''}`, fest(t.telefon)) };
      });
      if (pt.arbeitet && pt.pause) zeilen.push({ start: pt.pause[0], html: zeile('plan-pause', `${L.uhr(pt.pause[0])} bis ${L.uhr(pt.pause[1])}`, 'Pause') });
      zeilen.sort((a, b) => a.start - b.start);
      return `<section>${kopfzeile}${zeilen.length ? `<table><tbody>${zeilen.map((x) => x.html).join('')}</tbody></table>` : ''}</section>`;
    });
    return `
      <div class="plan">
        <header><strong>${esc(BETRIEB.marke)}</strong><span>Tagesplan</span></header>
        <h4>${L.tagLang(z, tag)} ${d.getFullYear()}</h4>
        ${teile.join('')}
        <footer><span>Stand ${L.tagKurz(z, 0)} ${L.uhr(z.jetzt)} Uhr</span><span>Demo: Betrieb, Namen und Termine sind erfunden</span></footer>
      </div>`;
  }

  // In einem fremden Rahmen (zum Beispiel als Claude-Artefakt) ist das Drucken gesperrt: Dort bleibt es bei der Vorschau.
  const imRahmen = window.self !== window.top;
  const blattPlan = (s) => `
    ${blattKopf('Tagesplan')}
    <div class="plan-rahmen">${tagesplan(s.tag)}</div>
    ${notizzeile(s)}
    ${imRahmen ? '<p class="blatt-notiz">Hier als Vorschau. Auf der eigenen Website kommt der Plan so aus dem Drucker.</p>' : '<button type="button" class="haupt" data-akt="drucken" data-fk="drucken">Drucken</button>'}`;

  // Auf Papier kommt nur der Tagesplan: Kurz vor dem Druck liegt er als einziges Blatt in #druck (siehe salon.css).
  window.addEventListener('beforeprint', () => {
    let tag = z.salon.tag;
    while (tag < B.bis && !L.salonTag(z, tag).offen && !L.termineAm(z, tag).length) tag++;
    document.getElementById('druck').innerHTML = tagesplan(tag);
  });

  function drucke() {
    let dialog = false;
    const kommt = () => { dialog = true; };
    window.addEventListener('beforeprint', kommt, { once: true });
    try { window.print(); } catch { /* in einem fremden Rahmen gesperrt */ }
    window.removeEventListener('beforeprint', kommt);
    if (dialog) return;
    z.salon.notiz = { ok: false, text: 'Hier ist das Drucken gesperrt. Auf der eigenen Website öffnet der Knopf den Druckdialog.' };
    zeichne();
  }

  // Legt das Blatt neben den Termin oder unter den Knopf. Am Handy macht das CSS daraus ein Blatt von unten.
  function legeBlatt(s) {
    const b = wurzel.querySelector('.blatt');
    if (!b) return;
    if (window.innerWidth < 760) { b.style.left = ''; b.style.top = ''; return; }
    const W = wurzel.getBoundingClientRect();
    const bw = b.offsetWidth;
    const bh = b.offsetHeight;
    // Nach links darf das Blatt etwas über den Kalender hinausragen, damit es den gewählten Termin freilässt.
    const ganzLinks = -Math.min(72, Math.max(0, W.left - 8));
    const anker = s.blatt === 'termin' ? wurzel.querySelector(`.termin[data-id="${s.gewaehlt}"]`)
      : s.blatt === 'neu' ? wurzel.querySelector('.geist--eintrag') || wurzel.querySelector('[data-fk="w-neu"]')
      : wurzel.querySelector(`button[data-blatt="${s.blatt}"]`);
    let links = W.width - bw - 12;
    let oben = 60;
    if (anker) {
      const a = anker.getBoundingClientRect();
      if (anker.classList.contains('im-raster')) {
        // rechts daneben, wenn dort Platz ist, sonst links davon, sonst auf der Seite mit mehr Platz
        const rechts = a.right - W.left + 8;
        const linksDavon = a.left - W.left - bw - 8;
        if (rechts + bw <= W.width - 4) links = rechts;
        else if (linksDavon >= ganzLinks) links = linksDavon;
        else links = (a.left + a.right) / 2 - W.left < W.width / 2 ? W.width - bw - 4 : ganzLinks;
        oben = a.top - W.top - 24;
      } else {
        links = a.right - W.left - bw;
        oben = a.bottom - W.top + 8;
      }
    }
    // im sichtbaren Teil des Kalenders halten
    const sichtOben = Math.max(8, ctx.kopfhoehe() + 8 - W.top);
    const sichtUnten = Math.min(W.height - 8, window.innerHeight - W.top - 8);
    oben = Math.max(Math.min(oben, sichtUnten - bh), sichtOben);
    oben = Math.max(8, Math.min(oben, Math.max(8, W.height - bh - 8)));
    links = Math.max(ganzLinks, Math.min(links, W.width - bw - 4));
    b.style.left = Math.round(links) + 'px';
    b.style.top = Math.round(oben) + 'px';
  }

  /* ---------- Bedienen ---------- */

  function schliesseBlatt(fokusZurueck = true) {
    const s = z.salon;
    if (!s.blatt) return;
    const fk = s.blatt === 'termin' ? 't-' + s.gewaehlt : 'w-' + s.blatt;
    Object.assign(s, { blatt: null, frage: false, notiz: null, wahl: null, eintrag: null });
    zeichne({ fokus: fokusZurueck ? fk : null });
  }

  function oeffneBlatt(name, id = null) {
    const s = z.salon;
    Object.assign(s, { blatt: name, blattNeu: true, frage: false, notiz: null, wahl: null });
    s.meldung = null;                    // sonst schaut sie hinter dem Blatt hervor
    if (name !== 'neu') s.eintrag = null;
    if (id) s.gewaehlt = id;
    zeichne({ fokus: 'blatt-titel' });
  }

  function blaettere(um) {
    const s = z.salon;
    if (s.ansicht === 'woche') {
      const von = wochenStart(s.tag) + um;
      if (von < B.von || von > B.bis) return;
    }
    s.tag = Math.max(B.von, Math.min(B.bis, s.tag + um));
    s.blatt = null;
    zeichne();
  }

  function verschiebeUndZeige(id, ziel, erfolg) {
    const s = z.salon;
    const r = L.verschiebe(z, id, ziel);
    if (r.ok) {
      s.tag = r.termin.tag;
      s.notiz = { ok: true, text: `${erfolg(r.termin)} Im Betrieb bekäme ${r.termin.name} jetzt eine SMS mit der Änderung.` };
      ctx.nachSalonwechsel();
    } else {
      s.notiz = { ok: false, text: 'Geht nicht: ' + r.grund };
    }
    ctx.sage(s.notiz.text);
    return r;
  }

  function beginneVerschieben() {
    const s = z.salon;
    const t = z.termine.find((x) => x.id === s.gewaehlt);
    if (!t) return;
    s.notiz = null;
    s.blattNeu = true;
    s.wahl = { person: t.person, tag: t.tag };
    zeichne({ fokus: 'blatt-titel' });
  }

  /* ---------- Von Hand eintragen ---------- */

  // Welche Leistung passt in die angetippte Lücke? Die häufigste zuerst, sonst die längste, die noch Platz hat.
  function passendeLeistung(person, tag, start) {
    const angebot = LEISTUNGEN.filter((l) => l.wer.includes(person) && !l.einwirken && L.pruefeZeit(z, person, tag, start, l.id, { vorlauf: 0 }).ok);
    const wahl = angebot.find((l) => l.id === STANDARD) || angebot.sort((a, b) => b.dauer - a.dauer || b.gewicht - a.gewicht)[0];
    return wahl ? wahl.id : null;
  }

  // Öffnet «Neuer Termin». Mit Angaben: an dieser Stelle im Kalender. Ohne: zur nächsten freien Zeit.
  function trageEin(stelle = null) {
    const s = z.salon;
    let e = null;
    if (stelle) {
      const leistung = passendeLeistung(stelle.person, stelle.tag, stelle.start);
      if (!leistung) {
        const p = L.pruefeZeit(z, stelle.person, stelle.tag, stelle.start, RASTER, { vorlauf: 0 });
        ctx.melde('Geht nicht: ' + (p.ok ? 'Für diese Lücke ist keine Leistung kurz genug.' : p.grund), 'fehler');
        zeichne();
        return;
      }
      e = { ...stelle, leistung };
    } else {
      for (let tag = Math.max(0, s.tag); tag <= B.bis && !e; tag++) {
        const frei = L.freieZeiten(z, STANDARD, 'egal', tag, { salon: true })[0];
        if (frei) e = { person: frei.personen[0], tag, start: frei.zeit, leistung: STANDARD };
      }
      if (!e) {
        ctx.melde('Ab hier ist in diesem Kalender nichts mehr frei.', 'fehler');
        zeichne();
        return;
      }
    }
    s.ansicht = 'tag';
    s.tag = e.tag;
    s.eintrag = { ...e, name: beispielname(L.leistung(e.leistung), 'Beispiel'), telefon: TELEFON, angabe: BETRIEB.angabe?.beispiel || '' };
    oeffneBlatt('neu');
  }

  // Leistung, Person oder Zeit im Formular geändert: Passt es noch? Sonst zur nächsten freien Zeit springen.
  function aendereEintrag(feld, wert) {
    const s = z.salon;
    const e = s.eintrag;
    s.notiz = null;
    if (feld === 'start') e.start = Number(wert);
    else {
      e[feld] = wert;
      if (!L.leistung(e.leistung).wer.includes(e.person)) {
        const angebot = LEISTUNGEN.filter((l) => l.wer.includes(e.person));
        e.leistung = (angebot.find((l) => l.id === STANDARD) || angebot[0]).id;
      }
      // Der vorausgefüllte Name passt zur Leistung, solange niemand einen eigenen eingetippt hat.
      if (LEISTUNGEN.some((l) => beispielname(l, 'Beispiel') === e.name)) e.name = beispielname(L.leistung(e.leistung), 'Beispiel');
      const frei = L.freieZeiten(z, e.leistung, e.person, e.tag, { salon: true }).map((f) => f.zeit);
      if (!frei.includes(e.start)) {
        const vorher = e.start;
        e.start = frei.find((x) => x >= (vorher ?? 0)) ?? frei[frei.length - 1] ?? null;
        s.notiz = e.start === null
          ? { ok: false, text: `${L.person(e.person).name} hat an diesem Tag dafür keine Zeit mehr frei.` }
          : vorher !== null ? { ok: false, text: `Um ${L.uhr(vorher)} geht das nicht. Nächste freie Zeit: ${L.uhr(e.start)}.` } : null;
      }
    }
    zeichne();
  }

  function speichereEintrag() {
    const s = z.salon;
    const e = s.eintrag;
    if (e.name.trim().length < 2) {
      s.notiz = { ok: false, text: 'Bitte einen Namen eintragen.' };
      zeichne({ fokus: 'n-name' });
      return;
    }
    const r = L.buche(z, { leistung: e.leistung, wunsch: e.person, tag: e.tag, zeit: e.start, name: e.name, telefon: e.telefon, angabe: e.angabe, quelle: 'salon' });
    if (!r.ok) {
      s.notiz = { ok: false, text: 'Geht nicht: ' + r.grund };
      zeichne();
      return;
    }
    const t = r.termin;
    Object.assign(s, { blatt: null, eintrag: null, notiz: null, blitz: t.id });
    ctx.melde(`Eingetragen: ${t.name}, ${L.tagKurz(z, t.tag)} um ${L.uhr(t.start)} Uhr ${L.person(t.person).anrede}. Online ist diese Zeit jetzt vergeben.`, 'ok', 6000);
    ctx.nachSalonwechsel();
    zeichne({ fokus: 't-' + t.id });
    setTimeout(() => { if (z.salon.blitz === t.id) { z.salon.blitz = null; zeichneSpaeter(); } }, 3000);
  }

  wurzel.addEventListener('change', (e) => {
    if (e.target.matches('.eintrag select')) aendereEintrag(e.target.name, e.target.value);
  });
  wurzel.addEventListener('input', (e) => {
    if (e.target.matches('.eintrag input') && z.salon.eintrag) z.salon.eintrag[e.target.name] = e.target.value;
  });
  wurzel.addEventListener('submit', (e) => {
    e.preventDefault();
    if (z.salon.eintrag) speichereEintrag();
  });

  // Welche Stelle im Kalender liegt unter dem Zeiger? null über einem Termin oder ausserhalb der Spalten.
  function stelleUnter(e) {
    const spalte = e.target.closest('.tag-spalte');
    if (!spalte || e.target.closest('.termin')) return null;
    const r = spalte.getBoundingClientRect();
    const min = (e.clientY - r.top) / r.height * (TAG_BIS - TAG_VON);
    const start = TAG_VON + Math.max(0, Math.min((TAG_BIS - TAG_VON) / RASTER - 1, Math.floor(min / RASTER))) * RASTER;
    return { spalte, person: spalte.dataset.person, tag: z.salon.tag, start };
  }

  // Mit der Maus: Die freie Viertelstunde unter dem Zeiger zeigt, was ein Klick tut.
  wurzel.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || zug) return;
    const stelle = z.salon.blatt ? null : stelleUnter(e);
    const frei = stelle && L.pruefeZeit(z, stelle.person, stelle.tag, stelle.start, RASTER, { vorlauf: 0 }).ok;
    let hier = wurzel.querySelector('.hier');
    if (!frei) { hier?.remove(); return; }
    if (!hier) { hier = document.createElement('div'); hier.className = 'im-raster hier'; }
    hier.style.setProperty('--von', stelle.start);
    hier.style.setProperty('--dauer', RASTER);
    hier.textContent = L.uhr(stelle.start) + ' eintragen';
    if (hier.parentNode !== stelle.spalte) stelle.spalte.appendChild(hier);
  });
  wurzel.addEventListener('pointerleave', () => wurzel.querySelector('.hier')?.remove());

  /* ---------- Klicks ---------- */

  wurzel.addEventListener('click', (e) => {
    if (ebenGezogen) return;
    const ziel = e.target.closest('[data-akt]');
    if (!ziel) {
      const stelle = stelleUnter(e);
      if (stelle) trageEin({ person: stelle.person, tag: stelle.tag, start: stelle.start });
      return;
    }
    if (ziel.disabled) return;
    const s = z.salon;
    const akt = ziel.dataset.akt;
    const t = s.gewaehlt ? z.termine.find((x) => x.id === s.gewaehlt) : null;

    if (akt === 'ansicht') { s.ansicht = ziel.dataset.ansicht; s.blatt = null; zeichne(); }
    else if (akt === 'blaettern') blaettere(Number(ziel.dataset.um));
    else if (akt === 'heute') { s.tag = 0; s.blatt = null; zeichne({ fokus: 'n-vor' }); }
    else if (akt === 'zu-tag') { s.ansicht = 'tag'; s.tag = Number(ziel.dataset.tag); s.blatt = null; zeichne({ fokus: 'a-tag' }); }
    else if (akt === 'eintragen') { if (s.blatt === 'neu') schliesseBlatt(); else trageEin(); }
    else if (akt === 'termin') {
      if (s.blatt === 'termin' && s.gewaehlt === ziel.dataset.id) schliesseBlatt();
      else oeffneBlatt('termin', ziel.dataset.id);
    }
    else if (akt === 'blatt') {
      if (s.blatt === ziel.dataset.blatt) schliesseBlatt();
      else oeffneBlatt(ziel.dataset.blatt);
    }
    else if (akt === 'blatt-zu') schliesseBlatt();
    else if (akt === 'drucken') drucke();
    else if (akt === 'wahl' && t) beginneVerschieben();
    else if (akt === 'wahl-zurueck') { s.wahl = null; s.notiz = null; zeichne({ fokus: 's-wahl' }); }
    else if (akt === 'wahl-person') { s.wahl.person = ziel.dataset.person; s.notiz = null; zeichne(); }
    else if (akt === 'wahl-tag') { s.wahl.tag = Number(ziel.dataset.tag); s.notiz = null; zeichne(); }
    else if (akt === 'wahl-zeit' && t && s.wahl.person === t.person && s.wahl.tag === t.tag && Number(ziel.dataset.zeit) === t.start) {
      s.wahl = null;                     // die bisherige Zeit angetippt: Es ändert sich nichts
      zeichne({ fokus: 's-wahl' });
    }
    else if (akt === 'wahl-zeit' && t) {
      const r = verschiebeUndZeige(t.id, { person: s.wahl.person, tag: s.wahl.tag, start: Number(ziel.dataset.zeit) }, (n) => `Verschoben auf ${L.tagLang(z, n.tag)}, ${L.uhr(n.start)} Uhr ${L.person(n.person).anrede}.`);
      if (r.ok) { s.wahl = null; zeichne({ fokus: 'blatt-titel' }); zeigeTermin(t.id); legeBlatt(s); } else zeichne();
    }
    else if (akt === 'schieb' && t) {
      verschiebeUndZeige(t.id, { start: t.start + Number(ziel.dataset.min) }, (n) => 'Verschoben auf ' + L.uhr(n.start) + ' Uhr.');
      zeichne();
    }
    else if (akt === 'schieb-person' && t) {
      if (ziel.dataset.person !== t.person) {
        verschiebeUndZeige(t.id, { person: ziel.dataset.person }, (n) => 'Der Termin ist jetzt ' + L.person(n.person).anrede + '.');
      }
      zeichne();
    }
    else if (akt === 'absagen') { s.frage = true; s.notiz = null; zeichne({ fokus: 'absagen-nein' }); }
    else if (akt === 'absagen-nein') { s.frage = false; zeichne({ fokus: 'absagen' }); }
    else if (akt === 'absagen-ja' && t) {
      L.sageAb(z, t.id);
      Object.assign(s, { blatt: null, frage: false, gewaehlt: null });
      ctx.melde('Termin von ' + t.name + ' abgesagt. Die Zeit ist wieder frei.', 'ok');
      ctx.nachSalonwechsel();
      zeichne({ fokus: 'a-tag' });
    }
    else if (akt === 'erinnerung-schalten') {
      L.schalteErinnerung(z);
      ctx.sage('Erinnerung am Vortag ' + (z.erinnerung ? 'eingeschaltet' : 'ausgeschaltet'));
      ctx.nachSalonwechsel();
      zeichne();
    }
    else if (akt === 'sms-link') { schliesseBlatt(false); ctx.zeigeMeinenTermin(); }
    else if (akt === 'ferien-wer') { s.ferienWer = ziel.dataset.wer; zeichne(); }
    else if (akt === 'ferien-tag') {
      const tag = Number(ziel.dataset.tag);
      const liste = z.ferien[s.ferienWer];
      const i = liste.indexOf(tag);
      if (i >= 0) liste.splice(i, 1); else liste.push(tag);
      ctx.sage(L.tagLang(z, tag) + (i >= 0 ? ': Ferien entfernt' : ': Ferien eingetragen'));
      ctx.nachSalonwechsel();
      zeichne();
    }
  });

  // Rollt den Termin ins Bild, falls er ausserhalb liegt.
  function zeigeTermin(id) {
    const knopf = wurzel.querySelector(`.termin[data-id="${id}"]`);
    const r = knopf && knopf.getBoundingClientRect();
    if (r && (r.top < ctx.kopfhoehe() + 76 || r.bottom > window.innerHeight - 20)) knopf.scrollIntoView({ block: 'nearest' });
  }

  // Klick neben das Blatt schliesst es.
  document.addEventListener('pointerdown', (e) => {
    if (!z.salon.blatt) return;
    if (e.target.closest('.blatt, .termin, .blatt-grund, .werkzeug')) return;
    schliesseBlatt(false);
  });

  document.addEventListener('keydown', (e) => {
    if (!z.salon.blatt) return;
    if (e.key === 'Escape') { e.preventDefault(); schliesseBlatt(); return; }
    // Tab bleibt im offenen Blatt: vom letzten Knopf zurück zum ersten und umgekehrt.
    if (e.key !== 'Tab') return;
    const b = wurzel.querySelector('.blatt');
    if (!b || !b.contains(document.activeElement)) return;
    const halt = [...b.querySelectorAll('button, input, select')].filter((x) => !x.disabled && x.tabIndex >= 0);
    if (!halt.length) return;
    const erster = halt[0];
    const letzter = halt[halt.length - 1];
    if (e.shiftKey && (document.activeElement === erster || document.activeElement.id === 'blatt-titel')) { e.preventDefault(); letzter.focus(); }
    else if (!e.shiftKey && document.activeElement === letzter) { e.preventDefault(); erster.focus(); }
  });

  pfeiltasten(wurzel);

  /* ---------- Ziehen mit der Maus ---------- */

  wurzel.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || e.pointerType === 'touch') return;
    const knopf = e.target.closest('.termin');
    if (!knopf) return;
    const t = z.termine.find((x) => x.id === knopf.dataset.id);
    if (!t || L.istVorbei(z, t)) return;
    zug = { id: t.id, el: knopf, x: e.clientX, y: e.clientY, griff: e.clientY - knopf.getBoundingClientRect().top, aktiv: false, ziel: null, probe: null };
  });

  window.addEventListener('pointermove', (e) => {
    if (!zug) return;
    if (!zug.aktiv) {
      if (Math.hypot(e.clientX - zug.x, e.clientY - zug.y) < 6) return;
      if (z.salon.blatt) { z.salon.blatt = null; z.salon.wahl = null; zeichne(); zug.el = wurzel.querySelector(`.termin[data-id="${zug.id}"]`); if (!zug.el) { zug = null; return; } }
      zug.aktiv = true;
      zug.el.classList.add('wird-gezogen');
      zug.ziel = document.createElement('div');
      zug.ziel.className = 'im-raster ziel';
      document.body.style.userSelect = 'none';
    }
    const t = z.termine.find((x) => x.id === zug.id);
    const spalten = [...wurzel.querySelectorAll('.tag-spalte')];
    if (!t || !spalten.length) return;
    let spalte = spalten.find((sp) => { const r = sp.getBoundingClientRect(); return e.clientX >= r.left && e.clientX < r.right; });
    if (!spalte) spalte = e.clientX < spalten[0].getBoundingClientRect().left ? spalten[0] : spalten[spalten.length - 1];
    const r = spalte.getBoundingClientRect();
    const proMinute = r.height / (TAG_BIS - TAG_VON);
    let start = TAG_VON + Math.round((e.clientY - zug.griff - r.top) / proMinute / RASTER) * RASTER;
    start = Math.max(TAG_VON, Math.min(TAG_BIS - t.dauer, start));
    const ziel = { person: spalte.dataset.person, tag: z.salon.tag, start };
    zug.probe = { ziel, r: L.pruefeVerschieben(z, t.id, ziel) };
    zug.ziel.style.setProperty('--von', start);
    zug.ziel.style.setProperty('--dauer', t.dauer);
    zug.ziel.classList.toggle('geht-nicht', !zug.probe.r.ok);
    zug.ziel.textContent = L.uhr(start) + (zug.probe.r.ok ? '' : ' geht nicht');
    if (zug.ziel.parentNode !== spalte) spalte.appendChild(zug.ziel);
  });

  function beendeZug(abbruch) {
    if (!zug) return;
    const war = zug;
    zug = null;
    document.body.style.userSelect = '';
    if (!war.aktiv) return;
    ebenGezogen = true;
    setTimeout(() => { ebenGezogen = false; }, 0);
    if (!abbruch && war.probe) {
      const t = z.termine.find((x) => x.id === war.id);
      const gleich = t && war.probe.ziel.person === t.person && war.probe.ziel.start === t.start;
      if (war.probe.r.ok && !gleich) {
        L.verschiebe(z, war.id, war.probe.ziel);
        ctx.melde(`${t.name}: verschoben auf ${L.uhr(t.start)} Uhr ${L.person(t.person).anrede}.`, 'ok');
        ctx.nachSalonwechsel();
      } else if (!war.probe.r.ok) {
        ctx.melde('Geht nicht: ' + war.probe.r.grund, 'fehler');
      }
    }
    zeichne();
  }
  window.addEventListener('pointerup', () => beendeZug(false));
  window.addEventListener('pointercancel', () => beendeZug(true));
  window.addEventListener('resize', () => { if (z.salon.blatt) legeBlatt(z.salon); });

  return { zeichne, zeichneSpaeter, oeffneBlatt, schliesseBlatt, trageEin, beginneVerschieben };
}
