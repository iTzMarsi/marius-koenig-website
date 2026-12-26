// kundin.js
// Die Kundenseite im Handy: vier Schritte bis zur Buchung, danach «Mein Termin» mit Verschieben und Absagen.
// Gezeichnet wird immer der ganze Inhalt aus dem Zustand z.kundin (siehe app.js).
//
//   Schritt 1 Leistung · 2 Person · 3 Tag und Zeit · 4 Angaben · 5 Mein Termin · 6 Mein Termin verschieben
//   Schritt 2 entfällt, wenn der Betrieb die Kundschaft niemanden auswählen lässt (personWaehlen in js/betriebe/).

import { BETRIEB, WORTE, TEAM, LEISTUNGEN, GRUPPEN, beispielname, angabeFuer } from './daten.js';
import * as L from './logik.js';
import { esc, tageswahl, zeitenraster, pfeiltasten } from './wahl.js';

const TITEL = {
  2: 'Bei wem?',
  3: 'Wann passt es Ihnen?',
  4: 'Fast geschafft',
  5: 'Ihr Termin ist gebucht',
  6: 'Auf wann verschieben?',
};

export function starteKundin(ctx) {
  const { z } = ctx;
  const wurzel = document.getElementById('app');
  const meinTermin = () => z.termine.find((t) => t.id === z.kundin.gebucht) || null;
  const schritte = () => (BETRIEB.personWaehlen ? [1, 2, 3, 4] : [1, 3, 4]);
  // «bei Livia» steht nur dort, wo die Kundschaft die Person auch wählt.
  const bei = (personId) => (BETRIEB.personWaehlen && personId && personId !== 'egal' ? ' ' + esc(L.person(personId).anrede) : '');

  /* ---------- Zeichnen ---------- */

  function zeichne({ fokusTitel = false, ruhig = true } = {}) {
    const k = z.kundin;
    const fk = document.activeElement && wurzel.contains(document.activeElement) ? document.activeElement.dataset.fk : null;
    const scroll = wurzel.querySelector('.app-inhalt')?.scrollTop || 0;
    const zurueck = [2, 3, 4, 6].includes(k.schritt);
    const weg = schritte();
    const stand = k.schritt <= 4 ? weg.indexOf(k.schritt) + 1 : weg.length;

    wurzel.innerHTML = `
      <div class="app-kopf">
        ${zurueck ? '<button type="button" class="app-zurueck" data-akt="zurueck" data-fk="zurueck" aria-label="Einen Schritt zurück"><svg viewBox="0 0 16 16" aria-hidden="true"><use href="#z-links"/></svg></button>' : ''}
        <p class="app-marke ${BETRIEB.marke.length > 10 ? 'ist-lang' : ''}"><strong>${esc(BETRIEB.marke)}</strong>${BETRIEB.zusatz ? ` <span>${esc(BETRIEB.zusatz)}</span>` : ''}</p>
        <p class="app-stand">${k.schritt <= 4 ? `Schritt ${stand} von ${weg.length}` : 'Mein Termin'}</p>
      </div>
      <div class="app-weg" aria-hidden="true"><i style="--anteil:${stand / weg.length}"></i></div>
      <div class="app-inhalt">
        <div class="schritt ${ruhig ? 'ruhig' : k.richtung === 'zurueck' ? 'rueckwaerts' : ''}">${inhalt(k)}</div>
      </div>`;

    const flaeche = wurzel.querySelector('.app-inhalt');
    if (fokusTitel) {
      flaeche.scrollTop = 0;
      wurzel.querySelector('.schritt-titel')?.focus({ preventScroll: true });
    } else {
      flaeche.scrollTop = scroll;
      if (fk) wurzel.querySelector(`[data-fk="${fk}"]`)?.focus({ preventScroll: true });
    }
  }

  function inhalt(k) {
    if (k.schritt === 1) return schrittLeistung();
    if (k.schritt === 2) return schrittPerson(k);
    if (k.schritt === 3) return schrittZeit(k);
    if (k.schritt === 4) return schrittAngaben(k);
    if (k.schritt === 6 && meinTermin()) return schrittVerschieben(k, meinTermin());
    return schrittFertig(k);
  }

  const titel = (text) => `<h3 class="schritt-titel" tabindex="-1">${text}</h3>`;

  // Die Preisliste, gegliedert wie das Blatt im Schaufenster eines Salons.
  function schrittLeistung() {
    const zeile = (l) => `
      <li><button type="button" class="preis-zeile" data-akt="leistung" data-id="${l.id}" data-fk="l-${l.id}">
        <span class="preis-name">${esc(l.name)}${l.zusatz ? `<small>${esc(l.zusatz)}</small>` : ''}</span>
        <span class="preis-dauer">${L.dauerKurz(l.dauer)}</span>
        <span class="preis-zahl">${l.preis ? `<span class="sr">CHF </span>${L.preisZahl(l.preis)}` : 'gratis'}</span>
      </button></li>`;
    // Die Preisspalte ist in jeder Zeile gleich breit, so breit wie der längste Preis.
    const breite = Math.max(...LEISTUNGEN.map((l) => (l.preis ? L.preisZahl(l.preis) : 'gratis').length));
    wurzel.style.setProperty('--preisspalte', Math.max(2.2, breite * .56).toFixed(2) + 'em');
    // Foto des Betriebs über der Liste, wenn die Betriebsdatei eines nennt (bild: { datei, breiten, alt }, siehe coiffeur.js).
    const b = BETRIEB.bild;
    const foto = b ? `<figure class="app-bild"><img src="${esc(b.datei)}-${b.breiten[b.breiten.length - 1]}.webp" srcset="${b.breiten.map((w) => `${esc(b.datei)}-${w}.webp ${w}w`).join(', ')}" sizes="(min-width: 980px) 332px, min(100vw, 560px)" width="1120" height="448" alt="${esc(b.alt)}" decoding="sync"></figure>` : '';
    return `
      ${foto}
      ${titel(esc(WORTE.was))}
      <p class="schritt-unter">${esc(WORTE.erfunden)}, alles Beispielwerte.</p>
      ${GRUPPEN.map((g) => `
        <div class="preis-gruppe" role="group" aria-label="${g}">
          <p class="preis-kopf"><strong>${g}</strong>${LEISTUNGEN.some((l) => l.gruppe === g && l.preis) ? '<span aria-hidden="true">CHF</span>' : ''}</p>
          <ul>${LEISTUNGEN.filter((l) => l.gruppe === g).map(zeile).join('')}</ul>
        </div>`).join('')}`;
  }

  function schrittPerson(k) {
    const l = L.leistung(k.leistung);
    const letzter = L.buchungsfenster(z, l.id).bis;
    const zeile = (id, name) => {
      const n = L.naechsteFreieZeit(z, l.id, id);
      const kann = id === 'egal' || l.wer.includes(id);
      const sagt = !kann ? 'bietet diese Leistung nicht an'
        : n ? `frei ab <b>${n.tag === 0 ? 'heute' : n.tag === 1 ? 'morgen' : L.tagKurz(z, n.tag)}, ${L.uhr(n.zeit)}</b>`
        : `bis ${L.tagKurz(z, letzter)} ausgebucht`;
      return `
      <li><button type="button" class="wahl-zeile" data-akt="person" data-id="${id}" data-fk="p-${id}" ${kann && n ? '' : 'disabled'}>
        <strong>${esc(name)}</strong><span>${sagt}</span>
      </button></li>`;
    };
    const jemandFrei = L.naechsteFreieZeit(z, l.id, 'egal') !== null;
    return `
      ${titel(TITEL[2])}
      <p class="schritt-unter"><b>${esc(l.name)}</b>, ${L.dauerKurz(l.dauer)}</p>
      <ul class="wahl-liste">${l.wer.length > 1 ? zeile('egal', 'Egal, bei wem') : ''}${TEAM.map((p) => zeile(p.id, p.name)).join('')}</ul>
      ${jemandFrei ? '' : `<div class="leer"><p>Dafür ist bis ${L.tagLang(z, letzter)} alles ausgebucht.</p>
        <button type="button" class="textknopf" data-akt="zurueck" data-fk="andere">Andere Leistung wählen</button></div>`}`;
  }

  // Warum beginnt die Auswahl nicht mit heute? Weil es heute zu spät ist, weil heute zu ist, oder beides.
  function warumNichtHeute(ab) {
    if (ab === 0) return '';
    const heute = L.salonTag(z, 0);
    const zuBis = ab > 1 ? L.tagKurz(z, ab - 1) : '';
    if (heute.offen && z.jetzt < heute.bis) return `Für heute ist es zu spät${zuBis ? `, danach ist bis ${zuBis} geschlossen` : ''}.`;
    if (zuBis) return `Bis ${zuBis} geschlossen.`;
    return heute.offen ? 'Für heute ist es zu spät.' : heute.text;
  }

  // Die freien Zeiten eines Tages. Wer verschiebt, sieht seine bisherige Zeit nicht als neue Wahl.
  function zeitenAm(tag, l, wunsch, ohne) {
    const alt = ohne ? z.termine.find((x) => x.id === ohne) : null;
    return L.freieZeiten(z, l.id, wunsch, tag, { ohne }).filter((f) => !(alt && alt.tag === tag && alt.start === f.zeit));
  }

  // Tag und Zeit wählen. Gebraucht beim Buchen (Schritt 3) und beim Verschieben (Schritt 6).
  function wannWahl(k, l, wunsch, ohne) {
    const f = L.buchungsfenster(z, l.id);
    const vorher = warumNichtHeute(f.ab);
    const frei = zeitenAm(k.tag, l, wunsch, ohne);
    const sal = L.salonTag(z, k.tag);
    let zeiten;
    if (frei.length) zeiten = zeitenraster(frei, { gewaehlt: k.zeit, akt: 'zeit', fk: 'z' });
    else {
      const naechster = L.naechsterFreierTag(z, l.id, wunsch, 0);
      zeiten = `<div class="leer">
        <p>${esc(L.grundOhneZeit(z, l.id, wunsch, k.tag))}</p>
        ${naechster !== null ? `<button type="button" class="textknopf" data-akt="tag" data-tag="${naechster}" data-fk="naechster">Nächster freier Tag: ${L.tagLang(z, naechster)}</button>` : `<p>Bis ${L.tagLang(z, f.bis)} ist dafür nichts mehr frei.</p>`}
      </div>`;
    }
    return `
      ${vorher ? `<p class="tage-vorher">${esc(vorher)}</p>` : ''}
      ${tageswahl(z, {
        ab: f.ab, akt: 'tag', fk: 'tag', name: 'Tag wählen',
        knopf: (tag) => {
          const n = zeitenAm(tag, l, wunsch, ohne).length;
          const sonst = n ? 'frei' : L.tagStatus(z, l.id, wunsch, tag, { ohne });
          const status = !n && sonst === 'frei' ? 'voll' : sonst;          // frei wäre nur die bisherige Zeit
          return {
            status, gewaehlt: k.tag === tag,
            sagt: status === 'frei' ? (n === 1 ? 'eine freie Zeit' : n + ' freie Zeiten') : status === 'voll' ? 'ausgebucht' : status === 'ferien' ? 'Ferien' : 'geschlossen',
          };
        },
      })}
      <h4 class="zeiten-titel">${L.tagLang(z, k.tag)}</h4>
      ${sal.hinweis ? `<p class="zeiten-hinweis">${esc(sal.hinweis)}</p>` : ''}
      ${zeiten}`;
  }

  function schrittZeit(k) {
    const l = L.leistung(k.leistung);
    return `
      ${titel(TITEL[3])}
      <p class="schritt-unter"><b>${esc(l.name)}</b>${bei(k.wunsch)}, ${L.dauerKurz(l.dauer)}</p>
      ${k.hinweis ? `<p class="hinweis-voll" role="alert">${esc(k.hinweis)}</p>` : ''}
      ${wannWahl(k, l, k.wunsch, null)}`;
  }

  // Der Zettel mit den Angaben zum Termin. Umrandet, solange er nur vorgemerkt ist, schwarz, sobald er gebucht ist.
  function zettel({ tag, start, leistungId, personId, name = null, angabe = null }, gebucht) {
    const l = L.leistung(leistungId);
    return `
      <div class="zettel ${gebucht ? 'ist-gebucht' : ''}">
        <p class="zettel-wann"><strong>${L.tagLang(z, tag)}</strong><span>${L.uhr(start)} bis ${L.uhr(start + l.dauer)} Uhr</span></p>
        <p class="zettel-was"><span>${esc(l.name)}${bei(personId)}</span><b>${L.preisText(l.preis)}</b></p>
        ${name ? `<p class="zettel-wer">Gebucht für ${esc(name)}${angabe ? '<br>' + esc(angabe) : ''}</p>` : ''}
      </div>`;
  }
  const zettelVon = (t) => zettel({ tag: t.tag, start: t.start, leistungId: t.leistung, personId: t.person, name: t.name, angabe: t.angabe }, true);

  function schrittAngaben(k) {
    const a = angabeFuer(L.leistung(k.leistung));
    const falsch = (feld) => (k.fehler === feld ? 'aria-invalid="true" aria-describedby="f-fehler"' : '');
    const fehlertext = { name: 'Bitte geben Sie Ihren Namen an.', telefon: 'Bitte geben Sie eine Telefonnummer an, damit wir Sie erreichen.', angabe: a?.fehlt };
    return `
      ${titel(TITEL[4])}
      ${zettel({ tag: k.tag, start: k.zeit, leistungId: k.leistung, personId: ctx.reservierung()?.person }, false)}
      <form class="angaben" data-form="angaben" novalidate>
        <label for="f-name">Vor- und Nachname</label>
        <input id="f-name" name="name" type="text" autocomplete="off" maxlength="40" value="${esc(k.name)}" data-fk="f-name" ${falsch('name')}>
        <label for="f-tel">Telefon</label>
        <input id="f-tel" name="telefon" type="tel" inputmode="tel" autocomplete="off" maxlength="24" value="${esc(k.telefon)}" data-fk="f-tel" ${falsch('telefon')}>
        ${a ? `<label for="f-angabe">${esc(a.frage)}</label>
        <input id="f-angabe" name="angabe" type="text" autocomplete="off" maxlength="40" value="${esc(k.angabe)}" data-fk="f-angabe" ${falsch('angabe')}>` : ''}
        ${k.fehler ? `<p class="fehler" id="f-fehler" role="alert">${esc(fehlertext[k.fehler])}</p>` : ''}
        <button type="submit" class="haupt" data-fk="buchen">Termin buchen</button>
        <p class="demo-notiz"><b>Demo:</b> Die Angaben sind vorausgefüllt. Es wird nichts gesendet und nichts gespeichert.</p>
      </form>`;
  }

  // Was die Kundin zur Erinnerung erfährt. Kurzfristig gebuchte Termine bekommen keine.
  function erinnerungssatz(t) {
    const e = L.erinnerung(z, t);
    if (e.art === 'geplant') return 'Am Vortag um 17 Uhr erinnern wir Sie per SMS. ';
    if (e.art === 'keine') return `Eine Erinnerung gibt es nicht mehr, der Termin ist schon ${t.tag === 0 ? 'heute' : 'morgen'}. `;
    return '';
  }

  // Hat der Betrieb am Termin etwas geändert, das die Kundschaft betrifft?
  const istAnders = (war, t) => war.tag !== t.tag || war.start !== t.start || (BETRIEB.personWaehlen && war.person !== t.person);

  function schrittFertig(k) {
    const t = meinTermin();
    if (!t) return schrittAbgesagt(k);
    const war = k.bekannt;
    const vomSalon = war && istAnders(war, t);
    const vorbei = L.istVorbei(z, t);
    let unten;
    if (k.frage) {
      unten = `
        <p class="fertig-text">Möchten Sie den Termin wirklich absagen?</p>
        <div class="paar">
          <button type="button" class="zweit" data-akt="absagen-ja" data-fk="k-absagen-ja">Ja, absagen</button>
          <button type="button" class="zweit" data-akt="absagen-nein" data-fk="k-absagen-nein">Termin behalten</button>
        </div>`;
    } else {
      unten = `
        <p class="fertig-text">${vorbei ? 'Dieser Termin ist vorbei.' : erinnerungssatz(t) + 'Kommt etwas dazwischen? Hier können Sie den Termin verschieben oder absagen, auch am Abend und am Wochenende.'}</p>
        ${vorbei ? '' : `<div class="paar">
          <button type="button" class="zweit" data-akt="verschieben" data-fk="verschieben">Verschieben</button>
          <button type="button" class="zweit" data-akt="absagen" data-fk="k-absagen">Absagen</button>
        </div>`}
        ${vomSalon ? '' : '<button type="button" class="haupt nur-umschalt" data-akt="zum-salon" data-fk="zum-salon">Im Kalender ' + WORTE.des + ' ansehen</button>'}
        <p class="demo-notiz"><b>Demo:</b> Nichts wurde gesendet. Der Termin steht jetzt schwarz im Kalender ${WORTE.des}.</p>
        <button type="button" class="textknopf" data-akt="neu" data-fk="neu">Noch einen Termin buchen</button>`;
    }
    return `
      <div class="fertig">
        ${titel(vomSalon ? L.gross(WORTE.der) + ' hat Ihren Termin verschoben' : k.selbstVerschoben ? 'Ihr Termin ist verschoben' : TITEL[5])}
        ${vomSalon ? `<p class="bisher">Bisher: <s>${L.tagKurz(z, war.tag)}, ${L.uhr(war.start)} Uhr${bei(war.person)}</s></p>` : ''}
        ${zettelVon(t)}
        ${vomSalon && !k.frage ? '<button type="button" class="haupt" data-akt="passt" data-fk="passt">Passt mir</button>' : ''}
        ${unten}
      </div>`;
  }

  function schrittAbgesagt(k) {
    const w = k.bekannt;
    return `
      <div class="fertig">
        ${titel(k.selbstAbgesagt ? 'Ihr Termin ist abgesagt' : L.gross(WORTE.der) + ' hat Ihren Termin abgesagt')}
        ${w ? `<p class="bisher"><s>${L.tagLang(z, w.tag)}, ${L.uhr(w.start)} Uhr${bei(w.person)}</s></p>` : ''}
        <p class="fertig-text">${k.selbstAbgesagt ? 'Danke für die Nachricht. Die Zeit ist jetzt wieder für andere frei.' : 'Bitte wählen Sie eine neue Zeit.'}</p>
        <button type="button" class="haupt" data-akt="neu" data-fk="neu">Neuen Termin buchen</button>
      </div>`;
  }

  function schrittVerschieben(k, t) {
    const l = L.leistung(t.leistung);
    return `
      ${titel(TITEL[6])}
      <p class="schritt-unter"><b>${esc(l.name)}</b>${k.wunsch === 'egal' ? '' : bei(t.person)}, bisher ${L.tagKurz(z, t.tag)}, ${L.uhr(t.start)} Uhr</p>
      ${k.hinweis ? `<p class="hinweis-voll" role="alert">${esc(k.hinweis)}</p>` : ''}
      ${wannWahl(k, l, wunschBeimVerschieben(t), t.id)}
      ${k.zeit !== null ? `<button type="button" class="haupt haupt--unten" data-akt="verschieben-ja" data-fk="verschieben-ja">Auf ${L.tagKurz(z, k.tag)}, ${L.uhr(k.zeit)} Uhr verschieben</button>` : ''}`;
  }

  /* ---------- Bedienen ---------- */

  function geheZu(schritt, richtung = 'vor') {
    const k = z.kundin;
    if (schritt === 2 && !BETRIEB.personWaehlen) schritt = richtung === 'vor' ? 3 : 1;
    k.schritt = schritt;
    k.richtung = richtung;
    k.fehler = null;
    k.frage = false;
    ctx.nachKundenwechsel();
    zeichne({ fokusTitel: true, ruhig: false });
    ctx.zeigeHandyOben();
  }

  function waehleLeistung(id) {
    const k = z.kundin;
    if (k.leistung !== id) { k.wunsch = null; k.tag = null; k.zeit = null; }
    k.leistung = id;
    k.hinweis = null;
    // Der vorausgefüllte Name passt zur Leistung, solange niemand einen eigenen eingetippt hat.
    if (LEISTUNGEN.some((l) => beispielname(l, 'Muster') === k.name)) k.name = beispielname(L.leistung(id), 'Muster');
    if (BETRIEB.personWaehlen) geheZu(2); else waehlePerson('egal');
  }

  function waehlePerson(id) {
    const k = z.kundin;
    if (k.wunsch !== id) k.zeit = null;
    k.wunsch = id;
    k.hinweis = null;
    const frei = L.naechsterFreierTag(z, k.leistung, k.wunsch, 0);
    if (k.tag === null || !L.freieZeiten(z, k.leistung, k.wunsch, k.tag).length) k.tag = frei ?? L.buchungsfenster(z, k.leistung).ab;
    geheZu(3);
  }

  function waehleTag(tag) {
    const k = z.kundin;
    k.tag = tag;
    k.zeit = null;
    k.hinweis = null;
    zeichne();
    ctx.nachKundenwechsel();
    wurzel.querySelector(`[data-fk="tag-${tag}"]`)?.focus({ preventScroll: true });
  }

  function waehleZeit(zeit) {
    const k = z.kundin;
    k.zeit = zeit;
    k.hinweis = null;
    if (k.schritt !== 6) { geheZu(4); return; }
    zeichne();
    ctx.nachKundenwechsel();
    wurzel.querySelector('.haupt--unten')?.scrollIntoView({ block: 'nearest' });
  }

  // Was die Kundschaft liest, wenn eine Zeit nicht mehr geht. Wer dort sonst gebucht ist, geht sie nichts an.
  const warumNicht = (r) => (r.art === 'belegt' || !r.grund ? 'Diese Zeit ist inzwischen vergeben.' : r.grund) + ' Bitte wählen Sie eine andere Zeit.';

  function bucheJetzt(form) {
    const k = z.kundin;
    k.name = form.elements.name.value.trim();
    k.telefon = form.elements.telefon.value.trim();
    const mitAngabe = angabeFuer(L.leistung(k.leistung));
    if (mitAngabe) k.angabe = form.elements.angabe.value.trim();
    k.fehler = null;
    if (k.name.length < 2) k.fehler = 'name';
    else if (k.telefon.replace(/\D/g, '').length < 9) k.fehler = 'telefon';
    else if (mitAngabe && k.angabe.length < 3) k.fehler = 'angabe';
    if (k.fehler) {
      zeichne();
      wurzel.querySelector({ name: '#f-name', telefon: '#f-tel', angabe: '#f-angabe' }[k.fehler])?.focus();
      return;
    }
    const abflug = ctx.messe(wurzel.querySelector('.zettel'));
    const r = L.buche(z, { leistung: k.leistung, wunsch: k.wunsch, tag: k.tag, zeit: k.zeit, name: k.name, telefon: k.telefon, angabe: k.angabe });
    if (!r.ok) {
      // Die Zeit geht nicht mehr: inzwischen vergeben, Ferien eingetragen oder zu kurzfristig.
      k.zeit = null;
      k.hinweis = warumNicht(r);
      geheZu(3, 'zurueck');
      return;
    }
    merke(r.termin);
    k.selbstVerschoben = false;
    k.schritt = 5;                       // Der Kalender soll die Vormerkung nicht mehr zeigen
    ctx.nachBuchung(r.termin, abflug);
    geheZu(5);
  }

  // Merkt sich, welche Angaben die Kundin zu ihrem Termin kennt. Weicht der Kalender davon ab,
  // hat der Salon etwas geändert, und das steht dann zuoberst auf ihrer Seite.
  function merke(t) {
    z.kundin.gebucht = t.id;
    z.kundin.bekannt = { person: t.person, tag: t.tag, start: t.start };
  }

  // Wer «Egal, bei wem» gewählt hat, sieht auch beim Verschieben die Zeiten aller. Sonst nur die der Person.
  const wunschBeimVerschieben = (t) => (z.kundin.wunsch === 'egal' ? 'egal' : t.person);

  function beginneVerschieben() {
    const k = z.kundin;
    const t = meinTermin();
    if (!t) return;
    const wunsch = wunschBeimVerschieben(t);
    k.zeit = null;
    k.tag = zeitenAm(t.tag, L.leistung(t.leistung), wunsch, t.id).length ? t.tag : L.naechsterFreierTag(z, t.leistung, wunsch) ?? t.tag;
    geheZu(6);
  }

  function verschiebeJetzt(knopf) {
    const k = z.kundin;
    const t = meinTermin();
    const frei = t && L.freieZeiten(z, t.leistung, wunschBeimVerschieben(t), k.tag, { ohne: t.id }).find((f) => f.zeit === k.zeit);
    const abflug = ctx.messe(knopf);
    // Wer schon bei Livia ist, bleibt bei Livia, solange sie dann Zeit hat.
    const wer = frei && (frei.personen.includes(t.person) ? t.person : L.waehlePerson(z, frei.personen, k.tag));
    const r = frei ? L.verschiebe(z, t.id, { person: wer, tag: k.tag, start: k.zeit }, { online: true }) : { ok: false };
    if (!r.ok) {
      k.zeit = null;
      k.hinweis = warumNicht(r);
      zeichne();
      ctx.nachKundenwechsel();
      return;
    }
    merke(r.termin);
    k.selbstVerschoben = true;
    k.schritt = 5;
    ctx.nachBuchung(r.termin, abflug, 'verschoben');
    geheZu(5);
  }

  function sageAb() {
    const k = z.kundin;
    const r = L.sageAb(z, k.gebucht);
    if (r.ok) {
      k.selbstAbgesagt = true;
      ctx.nachKundenabsage(r.termin);
    }
    k.frage = false;
    zeichne({ fokusTitel: true });
  }

  function neuBeginnen() {
    Object.assign(z.kundin, {
      schritt: 1, leistung: null, wunsch: null, tag: null, zeit: null, hinweis: null, fehler: null, frage: false,
      gebucht: null, bekannt: null, selbstVerschoben: false, selbstAbgesagt: false,
    });
    geheZu(1, 'zurueck');
  }

  wurzel.addEventListener('click', (e) => {
    const el = e.target.closest('[data-akt]');
    if (!el || el.disabled) return;
    const k = z.kundin;
    const akt = el.dataset.akt;
    if (akt === 'leistung') waehleLeistung(el.dataset.id);
    else if (akt === 'person') waehlePerson(el.dataset.id);
    else if (akt === 'tag') waehleTag(Number(el.dataset.tag));
    else if (akt === 'zeit') waehleZeit(Number(el.dataset.zeit));
    else if (akt === 'zurueck') geheZu(k.schritt === 6 ? 5 : Math.max(1, k.schritt - 1), 'zurueck');
    else if (akt === 'neu') neuBeginnen();
    else if (akt === 'zum-salon') ctx.zeigeSeite('salon', { zumNeuen: true });
    else if (akt === 'verschieben') beginneVerschieben();
    else if (akt === 'verschieben-ja') verschiebeJetzt(el);
    else if (akt === 'passt') { merke(meinTermin()); zeichne({ fokusTitel: true }); }
    else if (akt === 'absagen') { k.frage = true; zeichne(); wurzel.querySelector('[data-fk="k-absagen-nein"]')?.focus({ preventScroll: true }); }
    else if (akt === 'absagen-nein') { k.frage = false; zeichne(); wurzel.querySelector('[data-fk="k-absagen"]')?.focus({ preventScroll: true }); }
    else if (akt === 'absagen-ja') sageAb();
  });

  wurzel.addEventListener('submit', (e) => {
    e.preventDefault();                 // Demo: Es wird nichts gesendet.
    bucheJetzt(e.target);
  });

  wurzel.addEventListener('input', (e) => {
    if (e.target.name === 'name') z.kundin.name = e.target.value;
    if (e.target.name === 'telefon') z.kundin.telefon = e.target.value;
    if (e.target.name === 'angabe') z.kundin.angabe = e.target.value;
  });

  pfeiltasten(wurzel);

  return { zeichne, geheZu, merke, istAnders };
}
