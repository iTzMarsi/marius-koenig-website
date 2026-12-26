/* Physiotherapie Weidenhof · neue Seite
   1. «Jetzt geöffnet»: aus der Tabelle #zeiten und der Uhrzeit in der Schweiz berechnet
      (data-offen je Wochentag, data-zu für Feiertage und Praxisferien).
   2. Terminanfrage: der Wochenplan zuoberst. Zeitfenster ankreuzen, Name und Telefon, fertig. Die Seite fragt bewusst nichts
      über Beschwerden, Operationen oder Verordnungen. Die Anfrage wird nicht gesendet (Demo).
   3. Menü am Handy. Im Vergleichsrahmen (html.eingebettet) rollt nur der Rahmen, nie die Seite darum herum.
   Öffnungszeiten ändert man im HTML, die Zeitfenster hier unten in FENSTER und GESCHLOSSEN. */
(function () {
  'use strict';

  var TAGE = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
  var MONATE = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
  function $(sel, wurzel) { return (wurzel || document).querySelector(sel); }
  function $$(sel, wurzel) { return Array.prototype.slice.call((wurzel || document).querySelectorAll(sel)); }
  function neu(name, klasse, text) {
    var el = document.createElement(name);
    if (klasse) el.className = klasse;
    if (text) el.textContent = text;
    return el;
  }

  /* ---------- Menü am Handy ---------- */
  var kopf = $('.kopf'), menueKnopf = $('#menue-knopf'), nav = $('#kopf-nav');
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

  /* ---------- Zeit: Wanduhr in der Schweiz ---------- */
  var zeitVorgabe = null;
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
  function minuten(text) { var t = text.split(':'); return +t[0] * 60 + +t[1]; }
  function uhr(m) { return Math.floor(m / 60) + '.' + ('0' + (m % 60)).slice(-2); }
  function zwei(n) { return ('0' + n).slice(-2); }

  /* ---------- Öffnungszeiten, Feiertage, Praxisferien und «jetzt geöffnet» ---------- */
  var plan = {}, gesperrt = [];
  $$('#zeiten tbody tr').forEach(function (tr) {
    var offen = tr.getAttribute('data-offen');
    plan[+tr.getAttribute('data-tag')] = {
      zeile: tr,
      zeiten: offen ? offen.split(',').map(function (k) { return k.split('-').map(minuten); }) : []
    };
  });

  // data-zu="12-25,karfreitag,2027-03-26,12-24/01-03": Monat-Tag gilt jedes Jahr, mit Jahr nur an diesem Datum, mit
  // Schrägstrich ein Zeitraum (Praxisferien, auch über den Jahreswechsel).
  // Die beweglichen Feiertage rechnet ostern() für jedes Jahr aus.
  var BEWEGLICH = { karfreitag: -2, ostermontag: 1, auffahrt: 39, pfingstmontag: 50 }; // Tage ab Ostersonntag
  function ostern(jahr) { // Ostersonntag im gregorianischen Kalender
    var a = jahr % 19, b = Math.floor(jahr / 100), c = jahr % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25),
        g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4,
        l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), n = h + l - 7 * m + 114;
    return Date.UTC(jahr, Math.floor(n / 31) - 1, n % 31 + 1);
  }
  function tagesZahl(d) { return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()); }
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
  function zeitenAm(d) { // an geschlossenen Tagen ist nie offen
    return istZu(d) ? [] : (plan[d.getUTCDay()] || { zeiten: [] }).zeiten;
  }
  function naechsterTag(d) { // der nächste Tag, an dem die Praxis offen ist
    for (var i = 1; i <= 90; i++) {
      var t = new Date(d.getTime() + i * 86400000);
      if (zeitenAm(t).length) return t;
    }
    return null;
  }
  function wiederOffen(d) { // «wieder offen morgen ab 7.30 Uhr», geschlossene Tage werden übersprungen
    for (var i = 1; i <= 90; i++) {
      var t = new Date(d.getTime() + i * 86400000), z = zeitenAm(t);
      if (!z.length) continue;
      var wann = i === 1 ? 'morgen' : 'am ' + TAGE[t.getUTCDay()];
      if (i > 6) wann += ', ' + t.getUTCDate() + '.\u00a0' + MONATE[t.getUTCMonth()] + ','; // weiter weg: mit Datum
      return 'wieder offen ' + wann + ' ab ' + uhr(z[0][0]) + ' Uhr';
    }
    return '';
  }

  function zeigeStatus() {
    var status = $('#status');
    if (!status) return;
    var d = jetzt(), tag = d.getUTCDay(), m = d.getUTCHours() * 60 + d.getUTCMinutes();
    var sperre = istZu(d), heute = zeitenAm(d);
    var laufend = heute.filter(function (k) { return m >= k[0] && m < k[1]; })[0];
    var spaeter = heute.filter(function (k) { return m < k[0]; })[0];
    var zustand, haupt, neben;
    if (sperre) {
      zustand = 'zu'; haupt = sperre === 'ferien' ? 'Praxisferien' : 'Heute geschlossen'; neben = wiederOffen(d);
    } else if (laufend) {
      zustand = 'offen'; haupt = 'Jetzt geöffnet'; neben = 'bis ' + uhr(laufend[1]) + ' Uhr';
    } else if (spaeter && spaeter !== heute[0]) {
      zustand = 'pause'; haupt = 'Mittagspause'; neben = 'wieder da ab ' + uhr(spaeter[0]) + ' Uhr';
    } else if (spaeter) {
      zustand = 'zu'; haupt = 'Jetzt geschlossen'; neben = 'offen heute ab ' + uhr(spaeter[0]) + ' Uhr';
    } else {
      zustand = 'zu'; haupt = 'Jetzt geschlossen'; neben = wiederOffen(d);
    }
    status.setAttribute('data-zustand', zustand);
    $('#status-haupt').textContent = haupt;
    $('#status-neben').textContent = neben;
    Object.keys(plan).forEach(function (k) {
      plan[k].zeile.classList.toggle('ist-heute', +k === tag);
      plan[k].zeile.classList.toggle('ist-zu', +k === tag && !!sperre);
    });
    markiereJetzt(sperre ? -1 : tag, laufend ? m : -1);
  }
  // Im Wochenplan: der heutige Tag unterstrichen, das laufende Zeitfenster mit einem Punkt (derselbe wie bei «Jetzt geöffnet»)
  function markiereJetzt(tag, m) {
    $$('#fenster thead th').forEach(function (th) { th.classList.toggle('heute', +th.getAttribute('data-tag') === tag); });
    $$('#fenster .rf-kachel').forEach(function (k) {
      var da = +k.getAttribute('data-tag') === tag && m >= +k.getAttribute('data-von') && m < +k.getAttribute('data-bis');
      k.classList.toggle('ist-jetzt', da);
    });
  }

  /* ---------- Terminanfrage: Wochenplan ---------- */
  var WOCHE = [['Mo', 'Montag', 1], ['Di', 'Dienstag', 2], ['Mi', 'Mittwoch', 3], ['Do', 'Donnerstag', 4], ['Fr', 'Freitag', 5], ['Sa', 'Samstag', 6]];
  var FENSTER = [ // [Name, Zeit kurz, Zeit ausgeschrieben, von, bis (Minuten)]
    ['Früh', '7.30–9', '7.30 bis 9 Uhr', 450, 540],
    ['Vormittag', '9–12', '9 bis 12 Uhr', 540, 720],
    ['Nachmittag', '13–17', '13 bis 17 Uhr', 780, 1020],
    ['Abend', 'ab 17', 'ab 17 Uhr', 1020, 1200]
  ];
  var GESCHLOSSEN = { 'Sa Nachmittag': 1, 'Sa Abend': 1, 'Fr Abend': 1 };
  // Wo ein Tag vom Zeitfenster abweicht, steht es im Feld: [im Feld nach «bis» oder «ab», ausgeschrieben]
  var ABWEICHUNG = {
    'Sa Früh': ['ab', '8', '8 bis 9 Uhr'],
    'Mo Abend': ['bis', '18.30', '17 bis 18.30 Uhr'], 'Di Abend': ['bis', '20', '17 bis 20 Uhr'],
    'Mi Abend': ['bis', '18.30', '17 bis 18.30 Uhr'], 'Do Abend': ['bis', '20', '17 bis 20 Uhr']
  };
  var HILFE = ''; // der Satz, der dasteht, solange nichts angekreuzt ist (steht im HTML)
  function zeitText(schluessel) { // 'Mo Früh' → '7.30 bis 9 Uhr'
    var f = FENSTER.filter(function (x) { return x[0] === schluessel.slice(3); })[0];
    return ABWEICHUNG[schluessel] ? ABWEICHUNG[schluessel][2] : f ? f[2] : '';
  }

  var form = $('#termin-form'), kasten = $('#fenster');

  function baueWochenplan() { // Tage oben, Tageszeiten links
    var tabelle = neu('table');
    tabelle.appendChild(neu('caption', 'nur-vorlesen', 'Zeitfenster nach Wochentag. Kreuzen Sie an, was Ihnen passt.'));
    var kopf = tabelle.createTHead().insertRow();
    kopf.appendChild(neu('td'));
    WOCHE.forEach(function (tag) {
      var th = neu('th');
      th.scope = 'col'; th.setAttribute('data-tag', tag[2]);
      var kurz = neu('span', '', tag[0]);
      kurz.setAttribute('aria-hidden', 'true');
      th.appendChild(kurz);
      th.appendChild(neu('span', 'nur-vorlesen', tag[1]));
      kopf.appendChild(th);
    });
    var rumpf = tabelle.createTBody();
    FENSTER.forEach(function (f) {
      var zeile = rumpf.insertRow(), th = neu('th', '', f[0]);
      th.scope = 'row';
      th.appendChild(neu('small', '', f[1]));
      zeile.appendChild(th);
      WOCHE.forEach(function (tag) {
        var zelle = zeile.insertCell(), schluessel = tag[0] + ' ' + f[0];
        if (GESCHLOSSEN[schluessel]) {
          zelle.className = 'rf-leer';
          var strich = neu('span', '', '–');
          strich.setAttribute('aria-hidden', 'true');
          zelle.appendChild(strich);
          zelle.appendChild(neu('span', 'nur-vorlesen', 'geschlossen'));
          return;
        }
        var label = neu('label', 'rf-zelle'), input = neu('input'), kachel = neu('span', 'rf-kachel');
        input.type = 'checkbox'; input.name = 'fenster'; input.value = schluessel;
        input.setAttribute('aria-label', tag[1] + ' ' + f[0] + ', ' + zeitText(schluessel));
        kachel.setAttribute('data-tag', tag[2]); kachel.setAttribute('data-von', f[3]); kachel.setAttribute('data-bis', f[4]);
        var anders = ABWEICHUNG[schluessel];
        if (anders) {
          var notiz = neu('span');
          notiz.appendChild(neu('span', 'bis', anders[0] + ' '));
          notiz.appendChild(document.createTextNode(anders[1]));
          kachel.appendChild(notiz);
        }
        label.appendChild(input); label.appendChild(kachel);
        zelle.appendChild(label);
      });
    });
    kasten.textContent = '';
    kasten.appendChild(tabelle);
  }

  function gewaehlt() { // in der Reihenfolge der Woche, nicht des Ankreuzens
    var an = $$('input[name="fenster"]:checked', form).map(function (i) { return i.value; }), folge = [];
    WOCHE.forEach(function (tag) { FENSTER.forEach(function (f) { folge.push(tag[0] + ' ' + f[0]); }); });
    return folge.filter(function (s) { return an.indexOf(s) >= 0; });
  }

  function zeigeZahl() {
    var g = gewaehlt();
    $('#fenster-zahl').textContent = g.length === 0 ? HILFE
      : (g.length === 1 ? '1 Zeitfenster gewählt' : g.length + ' Zeitfenster gewählt') + (g.length < 4 ? ': ' + g.join(', ') + '.' : '.') +
        (g.length === 1 ? ' Je mehr es sind, desto schneller finden wir einen Termin.' : '');
    if (g.length) $('#t-f-fenster').hidden = true;
  }

  function fehler(feld, id, zeigen) {
    document.getElementById(id).hidden = !zeigen;
    if (feld) { if (zeigen) feld.setAttribute('aria-invalid', 'true'); else feld.removeAttribute('aria-invalid'); }
    return zeigen;
  }

  function sende(e) {
    e.preventDefault(); // Demo: Es wird nichts gesendet.
    var g = gewaehlt(), name = $('#t-name'), tel = $('#t-tel');
    var f0 = fehler(null, 't-f-fenster', g.length === 0);
    var f1 = fehler(name, 't-f-name', name.value.trim().length < 2);
    var f2 = fehler(tel, 't-f-tel', tel.value.replace(/\D/g, '').length < 9);
    var meldung = $('#t-f-fenster');
    if (f0) { setzeFokus($('input[name="fenster"]', form), meldung, meldung.closest('.gruppe')); return; }
    if (f1) { setzeFokus(name, name.closest('.feld')); return; }
    if (f2) { setzeFokus(tel, tel.closest('.feld')); return; }

    var wer = name.value.trim(), nummer = tel.value.trim(), d = jetzt(), rueckruf = naechsterTag(d);
    $('#t-fertig-name').textContent = wer;
    var satz = $('#t-fertig-text');
    satz.textContent = 'Wir rufen Sie unter ';
    satz.appendChild(neu('span', 'am-stueck', nummer));
    // «in der Regel am nächsten Arbeitstag» heisst in den Praxisferien etwas anderes als sonst: darum steht der Tag dabei
    satz.appendChild(document.createTextNode(' an, in der Regel am nächsten Arbeitstag' +
      (rueckruf ? ', also am ' + TAGE[rueckruf.getUTCDay()] + ', ' + rueckruf.getUTCDate() + '.\u00a0' + MONATE[rueckruf.getUTCMonth()] : '') +
      ', und schlagen einen Termin in einem Ihrer ' + (g.length === 1 ? 'Zeitfenster' : g.length + ' Zeitfenster') + ' vor.'));
    if (g.length === 1) satz.lastChild.textContent = satz.lastChild.textContent.replace('in einem Ihrer Zeitfenster', 'in Ihrem Zeitfenster');
    zeigeMail(g, wer, nummer, d);
    form.classList.add('gesendet');
    $('#termin-fertig').hidden = false;
    setzeFokus($('#termin-fertig'));
  }

  // So käme die Anfrage am Empfang an: eine E-Mail, die Zeitfenster als kleiner Wochenplan
  function zeigeMail(g, wer, nummer, d) {
    var kasten = $('#t-mail'), erstes = $('#t-erstes').checked;
    function liste(klasse, paare) {
      var dl = neu('dl', klasse);
      paare.forEach(function (p) { dl.appendChild(neu('dt', '', p[0])); dl.appendChild(neu('dd', '', p[1])); });
      return dl;
    }
    kasten.textContent = '';
    kasten.appendChild(liste('mail-kopf', [
      ['Von', 'Website ' + $('.marke-name').textContent.trim()], ['An', 'hallo@beispiel.ch'],
      ['Eingang', d.getUTCDate() + '. ' + MONATE[d.getUTCMonth()] + ' ' + d.getUTCFullYear() + ', ' + uhr(d.getUTCHours() * 60 + d.getUTCMinutes()) + '\u00a0Uhr']
    ]));
    kasten.appendChild(neu('p', 'mail-betreff', 'Terminanfrage ' + wer + (erstes ? ', zum ersten Mal bei uns' : '')));
    var inhalt = neu('div', 'mail-inhalt'), plan = neu('table', 'mail-plan');
    plan.setAttribute('role', 'img');
    plan.setAttribute('aria-label', 'Es passt: ' + g.map(function (s) { return s + ', ' + zeitText(s); }).join('; '));
    var kopf = plan.createTHead().insertRow();
    kopf.appendChild(neu('td'));
    WOCHE.forEach(function (tag) { kopf.appendChild(neu('th', '', tag[0])); });
    var rumpf = plan.createTBody();
    FENSTER.forEach(function (f) {
      var zeile = rumpf.insertRow();
      zeile.appendChild(neu('th', '', f[0]));
      WOCHE.forEach(function (tag) {
        var s = tag[0] + ' ' + f[0];
        zeile.insertCell().className = GESCHLOSSEN[s] ? 'leer' : g.indexOf(s) >= 0 ? 'an' : '';
      });
    });
    inhalt.appendChild(plan);
    inhalt.appendChild(liste('', [['Name', wer], ['Telefon', nummer], ['Es passt', g.join(', ')], ['Erstes Mal', erstes ? 'ja' : 'nein']]));
    kasten.appendChild(inhalt);
  }

  function neueAnfrage() {
    form.reset();
    form.classList.remove('gesendet');
    $('#termin-fertig').hidden = true;
    ['t-f-fenster', 't-f-name', 't-f-tel'].forEach(function (id) { document.getElementById(id).hidden = true; });
    $$('[aria-invalid]', form).forEach(function (el) { el.removeAttribute('aria-invalid'); });
    zeigeZahl();
    var erste = $('input[name="fenster"]', form);
    setzeFokus(erste, erste.closest('.gruppe'));
  }

  if (form && kasten) {
    HILFE = $('#fenster-zahl').textContent;
    baueWochenplan();
    zeigeZahl(); // nach «Zurück» stellt der Browser manchmal alte Kreuze wieder her
    kasten.addEventListener('change', zeigeZahl);
    form.addEventListener('submit', sende);
    // Der Klick genügt, auch Enter löst ihn aus: So geht es auch in einem Rahmen, der Formulare sperrt (Sandbox ohne allow-forms)
    $('button[type="submit"]', form).addEventListener('click', sende);
    // Fehlermeldung verschwindet, sobald das Feld wieder stimmt
    $('#t-name').addEventListener('input', function () { if (this.value.trim().length >= 2) fehler(this, 't-f-name', false); });
    $('#t-tel').addEventListener('input', function () { if (this.value.replace(/\D/g, '').length >= 9) fehler(this, 't-f-tel', false); });
    $('#t-neu').addEventListener('click', neueAnfrage);
  }

  /* ---------- Start ---------- */
  zeigeStatus();
  setInterval(function () { if (!document.hidden) zeigeStatus(); }, 60000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) zeigeStatus(); });

  // Haken für Tests: Uhrzeit vorgeben, z. B. __seite.setzeZeit('2026-12-21T10:00'); ohne Angabe gilt wieder die echte Zeit
  window.__seite = {
    // Für die Vorführung im Vergleich: drei Zeitfenster kreuzen sich nacheinander an
    spiele: function () {
      ['Mo Vormittag', 'Mi Abend', 'Do Abend'].forEach(function (s, i) {
        setTimeout(function () { var k = $('input[value="' + s + '"]', form); if (k && !k.checked) k.click(); }, 400 + i * 520);
      });
    },
    setzeZeit: function (text) {
      if (!text) zeitVorgabe = null; else {
        var t = text.match(/(\d+)-(\d+)-(\d+)T(\d+):(\d+)/);
        zeitVorgabe = new Date(Date.UTC(+t[1], +t[2] - 1, +t[3], +t[4], +t[5]));
      }
      zeigeStatus();
    }
  };
})();
