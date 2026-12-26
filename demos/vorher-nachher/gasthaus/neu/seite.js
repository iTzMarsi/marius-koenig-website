/* Gasthaus zum Hochstamm · neue Seite
   - «Jetzt geöffnet»: aus der Tabelle #zeiten und der Uhrzeit in der Schweiz berechnet
     (data-offen und data-kueche je Wochentag, data-zu für Feiertage und Betriebsferien)
   - Mittagsmenü oben: nimmt das nächste Mittagsmenü aus der Liste #woche, geschlossene Tage werden übersprungen
   - Reservation in drei Schritten (sendet nichts). Wählbar sind nur Zeiten, zu denen die Küche am gewählten Tag offen ist.
   - Saalplan mit drei Bestuhlungen
   - Menü am Handy. Im Vergleichsrahmen (html.eingebettet) rollt nur der Rahmen, nie die Seite darum herum
   Inhalte ändert man im HTML (Tabelle und Menüliste), nicht hier. */
(function () {
  'use strict';

  var TAGE = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
  var TAGE_KURZ = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
  var MONATE = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
  var MITTAG_ENDE = 13 * 60 + 30;
  var VORLAUF = 30;      // Minuten: So früh vorher muss eine Reservation für heute eingehen
  var KUECHE_REST = 30;  // Minuten: Der letzte Tisch wird so lange vor Küchenschluss vergeben
  var TAGE_ZUR_WAHL = 5; // So viele offene Tage stehen als Knopf da. Weiter weg geht es über das Datumsfeld.
  var VORAUS = 184;      // Tage: So weit im Voraus nimmt die Seite Reservationen an (rund sechs Monate)

  function $(sel, wurzel) { return (wurzel || document).querySelector(sel); }
  function $$(sel, wurzel) { return Array.prototype.slice.call((wurzel || document).querySelectorAll(sel)); }
  function neu(name, klasse, text) {
    var el = document.createElement(name);
    if (klasse) el.className = klasse;
    if (text) el.textContent = text;
    return el;
  }

  /* ---------- Menü am Handy ---------- */
  var kopf = $('#kopf'), menueKnopf = $('#menue-knopf'), nav = $('#kopf-nav');
  function menueOffen() { return menueKnopf.getAttribute('aria-expanded') === 'true'; }
  function setzeMenue(offen) {
    nav.classList.toggle('ist-offen', offen);
    menueKnopf.setAttribute('aria-expanded', String(offen));
  }
  if (menueKnopf && nav) {
    menueKnopf.hidden = false;
    menueKnopf.addEventListener('click', function () { setzeMenue(!menueOffen()); });
    nav.addEventListener('click', function (e) { if (e.target.closest('a')) setzeMenue(false); });
    document.addEventListener('click', function (e) { if (menueOffen() && !e.target.closest('.kopf')) setzeMenue(false); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && menueOffen()) { setzeMenue(false); menueKnopf.focus(); }
    });
  }

  /* ---------- Im Vergleichsrahmen: Sprunglinks rollen nur den Rahmen, nicht die Seite darum herum ---------- */
  var eingebettet = document.documentElement.classList.contains('eingebettet');
  var wenigBewegung = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  function rolleZu(ziel) {
    var y = ziel.getBoundingClientRect().top + window.pageYOffset - (kopf ? kopf.offsetHeight : 0) - 20;
    window.scrollTo({ top: Math.max(0, y), behavior: wenigBewegung ? 'auto' : 'smooth' });
  }
  // Fokus setzen, ohne dass der Browser selbst rollt (er würde im Vergleichsrahmen auch die äussere Seite verschieben).
  // Ist `sichtbar` nicht ganz im Bild, rollt die Seite zu `ziel`.
  function setzeFokus(el, sichtbar, ziel) {
    try { el.focus({ preventScroll: true }); } catch (e) { el.focus(); }
    sichtbar = sichtbar || el;
    var r = sichtbar.getBoundingClientRect();
    if (r.top < (kopf ? kopf.offsetHeight : 0) || r.bottom > window.innerHeight) rolleZu(ziel || sichtbar);
  }
  document.addEventListener('click', function (e) {
    if (!eingebettet || !e.target.closest) return;
    var link = e.target.closest('a[href^="#"]');
    var ziel = link && document.getElementById(link.getAttribute('href').slice(1));
    if (!ziel) return;
    e.preventDefault();
    rolleZu(ziel);
    if (ziel.hasAttribute('tabindex')) { try { ziel.focus({ preventScroll: true }); } catch (err) { /* ohne Fokus geht es auch */ } }
  });

  /* ---------- Zeit: Wanduhr in der Schweiz, als Datum mit UTC-Feldern ---------- */
  var zeitVorgabe = null; // nur für Tests: window.__seite.setzeZeit('2026-12-25T12:00')

  function jetzt() {
    if (zeitVorgabe) return new Date(zeitVorgabe.getTime());
    var d = new Date();
    try {
      var teile = {};
      new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Europe/Zurich', year: 'numeric', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
      }).formatToParts(d).forEach(function (t) { teile[t.type] = t.value; });
      return new Date(Date.UTC(+teile.year, +teile.month - 1, +teile.day, +teile.hour % 24, +teile.minute));
    } catch (e) {
      return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes()));
    }
  }
  function plusTage(d, n) { var k = new Date(d.getTime()); k.setUTCDate(k.getUTCDate() + n); return k; }
  function minuten(text) { var t = text.split(/[:.]/); return +t[0] * 60 + +t[1]; }
  function uhr(m) { return Math.floor(m / 60) + '.' + ('0' + (m % 60)).slice(-2); }
  function zwei(n) { return ('0' + n).slice(-2); }
  function datumKurz(d) { return d.getUTCDate() + '.' + (d.getUTCMonth() + 1) + '.'; }
  function datumLang(d) { return TAGE[d.getUTCDay()] + ', ' + d.getUTCDate() + '. ' + MONATE[d.getUTCMonth()]; }
  function tagesZahl(d) { return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()); }
  function montagVon(d) { return plusTage(d, -((d.getUTCDay() + 6) % 7)); }

  /* ---------- Öffnungszeiten und geschlossene Tage aus der Tabelle lesen ---------- */
  var plan = {}, gesperrt = [];
  $$('#zeiten tbody tr').forEach(function (tr) {
    var offen = tr.getAttribute('data-offen');
    var kueche = tr.getAttribute('data-kueche');
    plan[+tr.getAttribute('data-tag')] = {
      zeile: tr,
      offen: offen ? offen.split('-').map(minuten) : null,
      kueche: kueche ? kueche.split(',').map(function (k) { return k.split('-').map(minuten); }) : []
    };
  });

  // data-zu="12-25,karfreitag,2027-03-26,02-01/02-16": Monat-Tag gilt jedes Jahr, mit Jahr nur an diesem Datum, mit
  // Schrägstrich ein Zeitraum (Betriebsferien, auch über den Jahreswechsel). Die beweglichen Feiertage rechnet ostern() aus.
  var BEWEGLICH = { karfreitag: -2, ostermontag: 1, auffahrt: 39, pfingstmontag: 50 }; // Tage ab Ostersonntag
  function ostern(jahr) { // Ostersonntag im gregorianischen Kalender
    var a = jahr % 19, b = Math.floor(jahr / 100), c = jahr % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25),
        g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4,
        l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), n = h + l - 7 * m + 114;
    return Date.UTC(jahr, Math.floor(n / 31) - 1, n % 31 + 1);
  }
  (($('#zeiten') && $('#zeiten').getAttribute('data-zu')) || '').split(',').forEach(function (eintrag) {
    var teile = eintrag.trim().split('/');
    if (teile[0]) gesperrt.push({ von: teile[0], bis: teile[1] || teile[0], ferien: teile.length > 1 });
  });
  function istZu(d) { // false, 'feiertag' oder 'ferien' (Ferien gehen vor)
    var voll = d.getUTCFullYear() + '-' + zwei(d.getUTCMonth() + 1) + '-' + zwei(d.getUTCDate()), kurz = voll.slice(5);
    var treffer = gesperrt.filter(function (g) {
      if (g.von in BEWEGLICH) return tagesZahl(d) === ostern(d.getUTCFullYear()) + BEWEGLICH[g.von] * 86400000;
      var tag = g.von.length > 5 ? voll : kurz;
      return g.von <= g.bis ? tag >= g.von && tag <= g.bis : tag >= g.von || tag <= g.bis;
    });
    if (!treffer.length) return false;
    return treffer.some(function (g) { return g.ferien; }) ? 'ferien' : 'feiertag';
  }
  function tagAm(d) { // die Zeiten dieses Tages, null am Ruhetag und an geschlossenen Tagen
    var p = plan[d.getUTCDay()];
    return p && p.offen && !istZu(d) ? p : null;
  }
  function naechsteOeffnung(d) { // «Wir öffnen morgen um 9.00 Uhr», geschlossene Tage werden übersprungen
    for (var i = 1; i <= 90; i++) {
      var t = plusTage(d, i), p = tagAm(t);
      if (!p) continue;
      var wann = i === 1 ? 'morgen' : 'am ' + TAGE[t.getUTCDay()];
      if (i > 6) wann += ', ' + t.getUTCDate() + '.\u00a0' + MONATE[t.getUTCMonth()] + ','; // weiter weg: mit Datum
      return 'Wir öffnen ' + wann + ' um ' + uhr(p.offen[0]) + ' Uhr';
    }
    return '';
  }

  function zeigeStatus() {
    var d = jetzt(), tag = d.getUTCDay(), m = d.getUTCHours() * 60 + d.getUTCMinutes();
    var sperre = istZu(d), heute = tagAm(d);
    var zustand, haupt, neben;

    if (heute && m >= heute.offen[0] && m < heute.offen[1]) {
      zustand = 'offen';
      haupt = 'Jetzt geöffnet bis ' + uhr(heute.offen[1]) + ' Uhr';
      var laufend = heute.kueche.filter(function (k) { return m >= k[0] && m < k[1]; })[0];
      var spaeter = heute.kueche.filter(function (k) { return m < k[0]; })[0];
      neben = laufend ? 'Warme Küche bis ' + uhr(laufend[1]) + ' Uhr'
        : spaeter ? 'Warme Küche ' + (spaeter === heute.kueche[0] ? 'ab ' : 'wieder ab ') + uhr(spaeter[0]) + ' Uhr'
        : 'Die Küche ist für heute geschlossen';
    } else {
      zustand = 'zu';
      haupt = sperre === 'ferien' ? 'Betriebsferien' : sperre ? 'Heute geschlossen' : heute ? 'Jetzt geschlossen' : 'Heute Ruhetag';
      neben = heute && m < heute.offen[0] ? 'Wir öffnen heute um ' + uhr(heute.offen[0]) + ' Uhr' : naechsteOeffnung(d);
    }
    $('#status').setAttribute('data-zustand', zustand);
    $('#status-haupt').textContent = haupt;
    $('#status-neben').textContent = neben;

    // Heutige Zeile in der Tabelle der Öffnungszeiten
    Object.keys(plan).forEach(function (k) {
      var zeile = plan[k].zeile, istHeute = +k === tag;
      var marke = $('.heute-marke', zeile);
      zeile.classList.toggle('ist-heute', istHeute);
      zeile.classList.toggle('ist-zu', istHeute && !!sperre);
      if (marke) marke.remove();
      if (istHeute) $('th', zeile).appendChild(neu('span', 'heute-marke', sperre ? ' heute geschlossen' : ' heute'));
    });
  }

  /* ---------- Mittagsmenü: das nächste oben, darunter die Woche ---------- */
  function naechsterMittag() {
    var d = jetzt(), m = d.getUTCHours() * 60 + d.getUTCMinutes();
    for (var i = 0; i <= 90; i++) {
      var datum = plusTage(d, i), li = $('#woche .tag[data-tag="' + datum.getUTCDay() + '"]');
      if (!li || istZu(datum) || (i === 0 && m >= MITTAG_ENDE)) continue;
      return { abstand: i, li: li, datum: datum };
    }
    return null;
  }

  function zeigeMenue() {
    var d = jetzt();
    var n = naechsterMittag();
    if (!n) return;

    // Oben: zwei Zeilen mit dem nächsten Mittagsmenü
    $('#tk-wann').textContent = n.abstand === 0 ? 'Heute Mittag' : n.abstand === 1 ? 'Morgen Mittag' : 'Nächstes Mittagsmenü';
    $('#tk-datum').textContent = datumLang(n.datum);
    var inhalt = $('#tk-inhalt');
    inhalt.textContent = '';
    var liste = neu('ul', 'tk-liste');
    $$('.gerichte li', n.li).forEach(function (g) {
      var li = neu('li');
      var name = neu('span', 'tk-name', $('.g-name', g).firstChild.textContent.trim());
      if (g.classList.contains('vegi')) { name.appendChild(document.createTextNode(' ')); name.appendChild(neu('i', '', 'vegetarisch')); }
      li.appendChild(name);
      li.appendChild(neu('span', 'tk-preis', 'CHF ' + $('.g-preis', g).textContent));
      liste.appendChild(li);
    });
    inhalt.appendChild(liste);
    inhalt.appendChild(neu('p', 'tk-dazu', 'Dazu ' + $('.tag-suppe', n.li).textContent + ' oder grüner Salat.'));

    // Wochenliste: Daten der Woche, in der das nächste Menü liegt (Montag bis Sonntag)
    var montag = montagVon(n.datum);
    var heuteTag = tagesZahl(d);
    var erster = null, letzter = null;
    $$('#woche .tag').forEach(function (li) {
      var datum = plusTage(montag, (+li.getAttribute('data-tag') + 6) % 7);
      var tagZeit = tagesZahl(datum), zu = !!istZu(datum);
      if (!erster) erster = datum;
      letzter = datum;
      li.classList.toggle('ist-heute', tagZeit === heuteTag);
      li.classList.toggle('vorbei', tagZeit < heuteTag);
      li.classList.toggle('ist-zu', zu); // an geschlossenen Tagen steht kein Menü
      $('[data-datum]', li).textContent = (tagZeit === heuteTag ? 'heute, ' : '') + datumKurz(datum) + (zu ? ', geschlossen' : '');
    });
    var von = erster.getUTCDate() + '.' + (erster.getUTCMonth() !== letzter.getUTCMonth() ? ' ' + MONATE[erster.getUTCMonth()] : '');
    $('#wm-woche').textContent = von + ' bis ' + letzter.getUTCDate() + '. ' + MONATE[letzter.getUTCMonth()];
    var wochen = Math.round((tagesZahl(montag) - tagesZahl(montagVon(d))) / 604800000);
    $('#wm-wann').textContent = wochen === 0 ? 'dieser Woche' : wochen === 1 ? 'der nächsten Woche' : 'nach den Betriebsferien';
  }

  /* ---------- Reservation in drei Schritten ---------- */
  var res = $('#res');
  var personen = 2, schritt = 1;

  function kuecheOffen(p, t) { return p.kueche.some(function (k) { return t >= k[0] && t <= k[1] - KUECHE_REST; }); }
  // Ist die Zeit t (Minuten) an diesem Datum buchbar? Die Küche muss offen sein, heute zählt der Vorlauf.
  function buchbar(datum, t) {
    var d = jetzt(), p = tagAm(datum);
    if (!p) return false;
    if (tagesZahl(datum) === tagesZahl(d) && t < d.getUTCHours() * 60 + d.getUTCMinutes() + VORLAUF) return false;
    return kuecheOffen(p, t);
  }
  function zeitFelder() { return $$('input[name="zeit"]', res); }

  var tageGebaut = null; // Kalendertag, an dem die Auswahl der Tage aufgebaut wurde

  function tagKnopf(wert, text, klein) {
    var label = neu('label', 'chip chip-tag'), input = neu('input'), span = neu('span', '', text + ' ');
    input.type = 'radio'; input.name = 'tag'; input.value = wert;
    span.appendChild(neu('small', '', klein));
    label.appendChild(input); label.appendChild(span);
    $('#res-tage').appendChild(label);
    return input;
  }
  function baueTage() {
    // Die Auswahl bleibt, wenn die Seite über Mitternacht offen war: Samstag bleibt Samstag, auch wenn «Heute» weitergerückt ist
    var d = jetzt(), vorher = $('input[name="tag"]:checked', res);
    var warSpaeter = !!vorher && vorher.value === 'spaeter', warTag = vorher && vorher.getAttribute('data-tag');
    tageGebaut = tagesZahl(d);
    $('#res-tage').textContent = '';
    var gefunden = 0;
    for (var i = 0; i < 90 && gefunden < TAGE_ZUR_WAHL; i++) {
      var datum = plusTage(d, i);
      if (!zeitFelder().some(function (z) { return buchbar(datum, minuten(z.value)); })) continue;
      var input = tagKnopf(datumLang(datum), i === 0 ? 'Heute' : i === 1 ? 'Morgen' : TAGE_KURZ[datum.getUTCDay()], datumKurz(datum));
      input.setAttribute('data-tag', tagesZahl(datum));
      gefunden++;
    }
    // Der letzte Knopf öffnet das Datumsfeld
    var spaeter = tagKnopf('spaeter', 'Später', 'Datum');
    spaeter.setAttribute('aria-label', 'Später, Datum wählen');
    var feld = $('#res-datum');
    feld.min = d.toISOString().slice(0, 10);
    feld.max = plusTage(d, VORAUS).toISOString().slice(0, 10);
    var wieder = warSpaeter ? spaeter : warTag ? $('#res-tage input[data-tag="' + warTag + '"]') : null;
    (wieder || $('#res-tage input')).checked = true;
    if (warTag && !wieder) zeitFelder().forEach(function (z) { z.checked = false; }); // der gewählte Tag ist vorbei: Zeit neu wählen
    pruefeZeiten();
  }

  function spaeterGewaehlt() { return !!$('input[name="tag"][value="spaeter"]:checked', res); }
  function gewaehlterTag() { // Datum aus den Knöpfen oder aus dem Datumsfeld, null solange keines da ist
    if (spaeterGewaehlt()) {
      var t = $('#res-datum').value.match(/^(\d{4})-(\d\d)-(\d\d)$/);
      return t && +t[1] >= 2000 ? new Date(Date.UTC(+t[1], +t[2] - 1, +t[3])) : null; // beim Tippen der Jahrzahl kommen kurz Jahre wie 0202
    }
    var knopf = $('input[name="tag"]:checked', res);
    return knopf ? new Date(+knopf.getAttribute('data-tag')) : null;
  }
  // Was gegen das Datum aus dem Datumsfeld spricht. Leer: nichts.
  function datumProblem(datum) {
    if (!datum) return 'Bitte wählen Sie ein Datum.';
    var heute = tagesZahl(jetzt()), am = 'Am ' + datumLang(datum) + ', ';
    if (tagesZahl(datum) < heute) return 'Dieses Datum ist schon vorbei.';
    if (tagesZahl(datum) > heute + VORAUS * 86400000) return 'Hier reservieren Sie bis sechs Monate im Voraus. Für später rufen Sie uns bitte an.';
    if (istZu(datum)) return am + (istZu(datum) === 'ferien' ? 'haben wir Betriebsferien.' : 'haben wir geschlossen.');
    if (!tagAm(datum)) return am + 'haben wir Ruhetag.';
    return '';
  }
  function zeigeDatumFehler(text) {
    if (text) $('#res-f-datum').textContent = text;
    return fehler($('#res-datum'), 'res-f-datum', !!text);
  }

  // Zeiten sperren, die am gewählten Tag nicht gehen, und sagen warum
  function pruefeZeiten() {
    var datum = gewaehlterTag(), spaeter = spaeterGewaehlt(), hinweis = $('#res-zeit-hinweis');
    $('#res-spaeter').hidden = !spaeter;
    var problem = spaeter && datum ? datumProblem(datum) : '';
    if (datum || !spaeter) zeigeDatumFehler(problem); // ohne Datum bleibt die Meldung aus «Weiter» stehen
    if (!datum || problem) { // erst das Datum, dann die Zeit
      zeitFelder().forEach(function (z) { z.disabled = true; z.checked = false; });
      hinweis.textContent = 'Bitte zuerst ein Datum wählen, an dem wir offen haben.';
      return;
    }
    var p = plan[datum.getUTCDay()], gesperrtHeute = false, gesperrtKueche = false;
    zeitFelder().forEach(function (z) {
      var t = minuten(z.value), geht = buchbar(datum, t);
      z.disabled = !geht;
      if (geht) return;
      z.checked = false;
      if (kuecheOffen(p, t)) gesperrtHeute = true; else gesperrtKueche = true;
    });
    var saetze = [];
    if (gesperrtKueche && p.kueche.length) {
      saetze.push('Am ' + TAGE[datum.getUTCDay()] + ' ist die Küche bis ' + uhr(p.kueche[p.kueche.length - 1][1]) + ' Uhr offen.');
    }
    if (gesperrtHeute) saetze.push('Für heute nehmen wir Reservationen bis ' + VORLAUF + ' Minuten vorher an. Kurzfristiger bitte anrufen.');
    hinweis.textContent = saetze.join(' ');
  }

  function zeigePersonen() {
    $('#res-personen').textContent = personen;
    $('#res-minus').disabled = personen <= 1;
    $('#res-plus').disabled = personen >= 12;
    $('#res-pers-hinweis').textContent = personen >= 12 ? 'Mehr als zwölf? Bitte rufen Sie an.' : '';
  }

  function geheZu(nr, fokus) {
    schritt = nr;
    $$('.res-schritt', res).forEach(function (f) { f.hidden = +f.getAttribute('data-schritt') !== nr; });
    $$('#res-fortschritt li').forEach(function (li) {
      var f = +li.getAttribute('data-f');
      li.classList.toggle('erledigt', f < nr);
      if (f === nr) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current');
    });
    $('#res-fortschritt').hidden = false;
    $('#res-fertig').hidden = true;
    if (nr === 3) zeigeZusammenfassung();
    if (fokus) {
      var legende = $('.res-schritt[data-schritt="' + nr + '"] legend', res);
      if (legende) setzeFokus(legende, legende, res);
    }
  }

  function fehler(feld, id, zeigen) {
    var p = document.getElementById(id);
    p.hidden = !zeigen;
    if (feld) { if (zeigen) feld.setAttribute('aria-invalid', 'true'); else feld.removeAttribute('aria-invalid'); }
    return zeigen;
  }

  function pruefe(nr) {
    if (nr === 1) {
      if (spaeterGewaehlt() && zeigeDatumFehler(datumProblem(gewaehlterTag()))) { setzeFokus($('#res-datum'), $('#res-spaeter')); return false; }
      var zeit = $('input[name="zeit"]:checked', res);
      if (fehler(null, 'res-f-zeit', !zeit || zeit.disabled)) {
        var erste = $('input[name="zeit"]:not(:disabled)', res);
        if (erste) setzeFokus(erste, erste.closest('.feld'));
        return false;
      }
      return true;
    }
    if (nr === 2) {
      var name = $('#res-name'), tel = $('#res-tel');
      var nameFehlt = fehler(name, 'res-f-name', name.value.trim().length < 2);
      var telFehlt = fehler(tel, 'res-f-tel', tel.value.replace(/\D/g, '').length < 9);
      if (nameFehlt) setzeFokus(name, name.closest('.feld')); else if (telFehlt) setzeFokus(tel, tel.closest('.feld'));
      return !nameFehlt && !telFehlt;
    }
    return true;
  }

  function werte() {
    var tag = gewaehlterTag(), zeit = $('input[name="zeit"]:checked', res);
    return {
      tag: tag ? datumLang(tag) : '', zeit: zeit ? zeit.value : '', personen: personen,
      name: $('#res-name').value.trim(), tel: $('#res-tel').value.trim(), bem: $('#res-bem').value.trim()
    };
  }

  function zeigeZusammenfassung() {
    var w = werte(), dl = $('#res-zusammen');
    dl.textContent = '';
    [['Tag', w.tag], ['Zeit', w.zeit + ' Uhr'], ['Personen', String(w.personen)], ['Name', w.name], ['Telefon', w.tel], ['Bemerkung', w.bem]]
      .forEach(function (paar) {
        if (!paar[1]) return;
        dl.appendChild(neu('dt', '', paar[0]));
        dl.appendChild(neu('dd', '', paar[1]));
      });
  }

  // So käme die Anfrage im Gasthaus an: eine E-Mail, bei der schon der Betreff alles Wichtige sagt
  function zeigeMail(w) {
    var d = jetzt(), tag = gewaehlterTag(), kasten = $('#res-mail');
    var leute = w.personen === 1 ? '1\u00a0Person' : w.personen + '\u00a0Personen';
    kasten.textContent = '';
    var kopfzeilen = neu('dl', 'mail-kopf'), inhalt = neu('dl', 'mail-inhalt');
    function zeile(liste, name, text) { liste.appendChild(neu('dt', '', name)); liste.appendChild(neu('dd', '', text)); }
    zeile(kopfzeilen, 'Von', 'Website ' + $('.marke').textContent.replace(/\s+/g, ' ').trim());
    zeile(kopfzeilen, 'An', 'hallo@beispiel.ch');
    zeile(kopfzeilen, 'Eingang', d.getUTCDate() + '. ' + MONATE[d.getUTCMonth()] + ' ' + d.getUTCFullYear() + ', ' + uhr(d.getUTCHours() * 60 + d.getUTCMinutes()) + '\u00a0Uhr');
    kasten.appendChild(kopfzeilen);
    kasten.appendChild(neu('p', 'mail-betreff', 'Reservation ' + TAGE_KURZ[tag.getUTCDay()] + ' ' + datumKurz(tag) + ', ' + w.zeit + '\u00a0Uhr, ' + leute + ', ' + w.name));
    zeile(inhalt, 'Tag', w.tag);
    zeile(inhalt, 'Zeit', w.zeit + ' Uhr');
    zeile(inhalt, 'Personen', String(w.personen));
    zeile(inhalt, 'Name', w.name);
    zeile(inhalt, 'Telefon', w.tel);
    if (w.bem) zeile(inhalt, 'Bemerkung', w.bem);
    kasten.appendChild(inhalt);
    kasten.appendChild(neu('p', 'mail-schluss', 'Bitte anrufen und den Tisch bestätigen.'));
  }

  if (res) {
    baueTage();
    zeigePersonen();
    $('#res-tage').addEventListener('change', pruefeZeiten);
    $('#res-datum').addEventListener('change', pruefeZeiten);
    $('#res-minus').addEventListener('click', function () { if (personen > 1) personen--; zeigePersonen(); });
    $('#res-plus').addEventListener('click', function () { if (personen < 12) personen++; zeigePersonen(); });
    zeitFelder().forEach(function (r) { r.addEventListener('change', function () { fehler(null, 'res-f-zeit', false); }); });
    $$('[data-weiter]', res).forEach(function (k) {
      k.addEventListener('click', function () { if (pruefe(schritt)) geheZu(schritt + 1, true); });
    });
    $$('[data-zurueck]', res).forEach(function (k) {
      k.addEventListener('click', function () { geheZu(schritt - 1, true); });
    });
    // Enter in einem Textfeld soll zum nächsten Schritt führen, nicht absenden
    res.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && e.target.tagName === 'INPUT' && e.target.type !== 'radio' && schritt < 3) {
        e.preventDefault();
        if (pruefe(schritt)) geheZu(schritt + 1, true);
      }
    });
    function absenden(e) {
      e.preventDefault(); // Demo: Es wird nichts gesendet.
      if (schritt !== 3) return;
      // Die Seite war lange offen und die gewählte Zeit ist inzwischen vorbei: zurück zu Schritt 1
      if (!pruefe(1)) { geheZu(1, false); pruefe(1); return; }
      var w = werte();
      $('#res-fertig-name').textContent = w.name;
      // geschützte Leerzeichen, damit «27. Dezember» und «18.30 Uhr» nicht umbrechen
      $('#res-fertig-text').textContent = 'Ihr Tisch für ' + (w.personen === 1 ? 'eine Person' : w.personen + ' Personen') +
        ' am ' + w.tag.replace('. ', '.\u00a0') + ' um ' + w.zeit + '\u00a0Uhr ist angefragt. Wir rufen Sie an und bestätigen ihn.';
      zeigeMail(w);
      $$('.res-schritt', res).forEach(function (f) { f.hidden = true; });
      $('#res-fortschritt').hidden = true;
      $('#res-fertig').hidden = false;
      setzeFokus($('#res-fertig'), $('#res-fertig'), res);
    }
    res.addEventListener('submit', absenden);
    // Der Klick genügt, auch Enter löst ihn aus: So geht es auch in einem Rahmen, der Formulare sperrt (Sandbox ohne allow-forms)
    $('button[type="submit"]', res).addEventListener('click', absenden);
    $('#res-neu').addEventListener('click', function () {
      res.reset(); personen = 2; zeigePersonen(); baueTage(); geheZu(1, true);
    });
  }

  /* ---------- Saalplan ---------- */
  var SVG = 'http://www.w3.org/2000/svg';
  var SAAL = {
    bankett: { titel: 'Bestuhlung Bankett mit 80 Plätzen', legende: 'Bankett: vier Tafeln mit je 20 Plätzen.' },
    versammlung: { titel: 'Bestuhlung Versammlung mit 120 Stühlen', legende: 'Versammlung: zwölf Reihen mit je zehn Stühlen, Blick zur Bühne.' },
    apero: { titel: 'Aufstellung Apéro mit 14 Stehtischen', legende: 'Apéro: vierzehn Stehtische, Platz für bis zu 150 Gäste.' }
  };
  function form(name, attribute, klasse) {
    var el = document.createElementNS(SVG, name);
    Object.keys(attribute).forEach(function (k) { el.setAttribute(k, attribute[k]); });
    el.setAttribute('class', klasse);
    return el;
  }
  function zeichneSaal(art) {
    var g = $('#saal-moebel');
    if (!g || !SAAL[art]) return;
    g.textContent = '';
    var i, j;
    if (art === 'bankett') {
      [84, 142, 200, 258].forEach(function (y) {
        g.appendChild(form('rect', { x: 104, y: y - 8, width: 300, height: 16 }, 'sp-tisch'));
        for (i = 0; i < 10; i++) {
          g.appendChild(form('circle', { cx: 119 + i * 30, cy: y - 14.5, r: 4 }, 'sp-stuhl'));
          g.appendChild(form('circle', { cx: 119 + i * 30, cy: y + 14.5, r: 4 }, 'sp-stuhl'));
        }
      });
    } else if (art === 'versammlung') {
      var reihenY = [62, 86, 110, 134, 158, 196, 220, 244, 268, 292];
      for (i = 0; i < 12; i++) for (j = 0; j < 10; j++) {
        g.appendChild(form('rect', { x: 107 + i * 26, y: reihenY[j] - 5, width: 10, height: 10 }, 'sp-stuhl'));
      }
    } else {
      [[130, 70], [210, 100], [300, 66], [150, 150], [240, 170], [330, 140], [120, 230], [200, 250], [290, 236], [370, 210], [420, 110], [440, 180], [360, 270], [260, 290]]
        .forEach(function (p) { g.appendChild(form('circle', { cx: p[0], cy: p[1], r: 10 }, 'sp-tisch')); });
    }
    $('#saal-plan-titel').textContent = 'Plan des Saals, ' + SAAL[art].titel;
    $('#saal-legende').textContent = SAAL[art].legende;
    $$('[data-saal]').forEach(function (k) { k.setAttribute('aria-pressed', String(k.getAttribute('data-saal') === art)); });
  }
  $$('[data-saal]').forEach(function (k) {
    k.addEventListener('click', function () { zeichneSaal(k.getAttribute('data-saal')); });
  });

  /* ---------- Kopf: Haarlinie, sobald die Seite unter ihm durchläuft ---------- */
  function kopfLinie() { kopf.classList.toggle('ist-unterwegs', kopf.getBoundingClientRect().top <= 0 && window.scrollY > 4); }
  if (kopf) {
    window.addEventListener('scroll', kopfLinie, { passive: true });
    kopfLinie();
  }

  /* ---------- Start ---------- */
  // Reservation frisch halten: Nach Mitternacht die Tage neu aufbauen, sonst nur vergangene Zeiten sperren
  function frischeReservation() {
    if (!res) return;
    if (tagesZahl(jetzt()) !== tageGebaut) baueTage(); else pruefeZeiten();
  }
  function alles() { zeigeStatus(); zeigeMenue(); frischeReservation(); }
  alles();
  zeichneSaal('bankett');
  setInterval(function () { if (!document.hidden) alles(); }, 60000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) alles(); });

  // Haken für Tests: Uhrzeit vorgeben, z. B. __seite.setzeZeit('2026-12-23T12:05') (Schweizer Zeit)
  window.__seite = {
    setzeZeit: function (text) {
      if (!text) { zeitVorgabe = null; } else {
        var t = text.match(/(\d+)-(\d+)-(\d+)T(\d+):(\d+)/);
        zeitVorgabe = new Date(Date.UTC(+t[1], +t[2] - 1, +t[3], +t[4], +t[5]));
      }
      alles(); baueTage();
    },
    // Uhr vorstellen, ohne die Reservation zurückzusetzen: so, wie es die Minutenuhr der Seite tut
    tick: function (text) {
      var t = text.match(/(\d+)-(\d+)-(\d+)T(\d+):(\d+)/);
      zeitVorgabe = new Date(Date.UTC(+t[1], +t[2] - 1, +t[3], +t[4], +t[5]));
      alles();
    },
    // Für die Vorführung im Vergleich: Tag, Zeit und Personen wählen sich nacheinander
    spiele: function () {
      function abends() { return zeitFelder().filter(function (z) { return !z.disabled && minuten(z.value) >= 18 * 60; }); }
      var tage = $$('#res-tage input[data-tag]');
      [function () { (tage[2] || tage[0]).click(); },
        function () { var z = abends(); (z[2] || z[0] || $('input[name="zeit"]:not(:disabled)', res)).click(); },
        function () { $('#res-plus').click(); }, function () { $('#res-plus').click(); }
      ].forEach(function (tun, i) { setTimeout(tun, 350 + i * 480); });
    },
    geheZu: function (nr) { geheZu(nr, false); },
    saal: zeichneSaal
  };
})();
