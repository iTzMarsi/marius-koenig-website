/* Schreinerei Tannbühler · neue Seite
   - «Werkstatt jetzt offen»: aus der Tabelle #zeiten und der Uhrzeit in der Schweiz berechnet
     (data-offen je Wochentag, data-zu für Feiertage und Betriebsferien)
   - Menü am Handy
   - Arbeiten: Filter und Detailansicht. «So etwas anfragen» übergibt Art, Holz und Masse an die Offerte
   - Offertanfrage: Die Zeichnung passt sich an Art und Masse an (sendet nichts)
   - Im Vergleichsrahmen (html.eingebettet) rollt nur der Rahmen, nie die Seite darum herum
   Arbeiten, Öffnungszeiten und geschlossene Tage ändert man im HTML. */
(function () {
  'use strict';

  var TAGE = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
  var MONATE = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
  function $(sel, wurzel) { return (wurzel || document).querySelector(sel); }
  function $$(sel, wurzel) { return Array.prototype.slice.call((wurzel || document).querySelectorAll(sel)); }

  var eingebettet = document.documentElement.classList.contains('eingebettet');
  var wenigBewegung = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  /* ---------- Rollen und Fokus: immer nur im eigenen Fenster ---------- */
  function kopfHoehe() { var kopf = $('.kopf'); return kopf ? kopf.offsetHeight : 0; }
  function rolleZu(ziel) {
    var y = ziel.getBoundingClientRect().top + window.pageYOffset - kopfHoehe() - 20;
    window.scrollTo({ top: Math.max(0, y), behavior: wenigBewegung ? 'auto' : 'smooth' });
  }
  // Fokus setzen, ohne dass der Browser selbst rollt (er würde im Vergleichsrahmen auch die äussere Seite verschieben).
  // ganz = true: Das Ziel soll ganz zu sehen sein. Sonst reicht es, wenn ein Stück davon im Bild ist.
  function setzeFokus(el, ganz, zeigen) {
    try { el.focus({ preventScroll: true }); } catch (e) { el.focus(); }
    var r = el.getBoundingClientRect(), oben = kopfHoehe(), unten = window.innerHeight;
    var fehlt = ganz ? (r.top < oben || r.bottom > unten) : (r.bottom < oben + 40 || r.top > unten - 40);
    if (fehlt) rolleZu(zeigen || el);
  }
  // Im Vergleichsrahmen: Sprunglinks rollen nur den Rahmen. Allein geöffnet bleibt es beim normalen Sprung mit Adresse.
  document.addEventListener('click', function (e) {
    if (!eingebettet || !e.target.closest) return;
    var link = e.target.closest('a[href^="#"]');
    var ziel = link && document.getElementById(link.getAttribute('href').slice(1));
    if (!ziel) return;
    e.preventDefault();
    rolleZu(ziel);
    if (ziel.hasAttribute('tabindex')) { try { ziel.focus({ preventScroll: true }); } catch (err) { /* ohne Fokus geht es auch */ } }
  });

  /* ---------- Menü am Handy ---------- */
  var menueKnopf = $('#menue-knopf'), nav = $('#kopf-nav');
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

  /* ---------- Öffnungszeiten, Feiertage, Betriebsferien ---------- */
  var plan = {}, gesperrt = [];
  $$('#zeiten tbody tr').forEach(function (tr) {
    var offen = tr.getAttribute('data-offen');
    plan[+tr.getAttribute('data-tag')] = {
      zeile: tr,
      zeiten: offen ? offen.split(',').map(function (k) { return k.split('-').map(minuten); }) : []
    };
  });
  // data-zu="12-25,karfreitag,2027-03-26,07-19/08-08": Monat-Tag gilt jedes Jahr, mit Jahr nur an diesem Datum, mit
  // Schrägstrich ein Zeitraum (Betriebsferien, auch über den Jahreswechsel).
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
  function zeitenAm(d) { // an gesperrten Tagen ist nie offen
    return istZu(d) ? [] : (plan[d.getUTCDay()] || { zeiten: [] }).zeiten;
  }
  function wiederOffen(d) { // «wieder offen morgen ab 7.00 Uhr», gesperrte Tage werden übersprungen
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
      zustand = 'zu'; haupt = sperre === 'ferien' ? 'Betriebsferien' : 'Heute geschlossen'; neben = wiederOffen(d);
    } else if (laufend) {
      zustand = 'offen'; haupt = 'Werkstatt jetzt offen'; neben = 'bis ' + uhr(laufend[1]) + ' Uhr';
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
  }

  /* ---------- Arbeiten: Filter ---------- */
  var FILTER = { alle: 'Alle Arbeiten', kueche: 'Küchen', moebel: 'Möbel', ausbau: 'Innenausbau' };
  function filtere(art) {
    if (!FILTER[art]) art = 'alle';
    var alle = $$('#galerie .projekt'), sichtbar = 0;
    $$('.filter-knopf').forEach(function (k) { k.setAttribute('aria-pressed', String(k.getAttribute('data-filter') === art)); });
    alle.forEach(function (li) {
      var da = art === 'alle' || li.getAttribute('data-art') === art;
      li.hidden = !da;
      if (da) sichtbar++;
    });
    var stand = $('#filter-stand');
    if (stand) stand.textContent = FILTER[art] + ': ' + sichtbar + ' von ' + alle.length + ' Arbeiten';
  }
  $$('.filter-knopf').forEach(function (knopf) {
    knopf.addEventListener('click', function () { filtere(knopf.getAttribute('data-filter')); });
  });

  /* ---------- Arbeiten: Detailansicht ---------- */
  var detail = $('#detail'), detailAusloeser = null, aktuell = null;
  function sichtbareArbeiten() { return $$('#galerie .projekt:not([hidden]) .projekt-knopf'); }

  function fuelleDetail(knopf) {
    aktuell = knopf;
    var d = knopf.dataset;
    $('#detail-titel').textContent = d.titel;
    $('#detail-beschrieb').textContent = d.text;
    $('#detail-holz').textContent = d.holz;
    $('#detail-masse').textContent = d.masse;
    $('#detail-zeit').textContent = d.zeit;
    $('#detail-ort').textContent = d.ort;
    $('#detail-jahr').textContent = d.jahr;
    $('#detail-notiz').textContent = d.typ
      ? 'Holz und Masse stehen danach schon im Formular.'
      : 'Küchen und Treppen messen wir bei Ihnen aus. Die Anfrage geht ohne Masse.';

    // Das Bild in voller Grösse, aber nie breiter als das Original
    var bild = $('#detail-bild'), img = document.createElement('img');
    var ordner = 'bilder/' + d.bild + '-';
    img.alt = d.alt;
    img.width = +d.bildBreite;
    img.height = +d.bildHoehe;
    img.sizes = '(min-width: 900px) 66vw, 100vw';
    img.srcset = ordner + d.bildKlein + '.webp ' + d.bildKlein + 'w, ' + ordner + d.bildBreite + '.webp ' + d.bildBreite + 'w';
    img.src = ordner + d.bildBreite + '.webp';
    img.style.setProperty('--original', d.bildBreite + 'px'); // stil.css begrenzt die Breite darauf
    bild.textContent = '';
    bild.appendChild(img);

    var liste = sichtbareArbeiten(), platz = liste.indexOf(knopf);
    $('#detail-zaehler').textContent = 'Arbeit ' + (platz + 1) + ' von ' + liste.length;
    $('#detail-vorher').disabled = $('#detail-weiter').disabled = liste.length < 2;
  }
  function oeffneDetail(knopf) {
    detailAusloeser = knopf;
    fuelleDetail(knopf);
    if (detail.showModal) detail.showModal(); else detail.setAttribute('open', '');
    detail.scrollTop = 0;
    // Der Fokus soll auf «Schliessen» liegen. Kein autofocus im HTML: Im fremden Rahmen meldet Chrome das als Fehler.
    try { $('#detail-schliessen').focus({ preventScroll: true }); } catch (e) { /* der Browser hat schon ein Ziel im Fenster gewählt */ }
  }
  function schliesseDetail() {
    if (detail.close) detail.close(); else detail.removeAttribute('open');
  }
  function blaettere(schritt) {
    var liste = sichtbareArbeiten();
    if (liste.length < 2) return;
    var naechste = liste[(liste.indexOf(aktuell) + schritt + liste.length) % liste.length];
    detailAusloeser = naechste; // Beim Schliessen liegt der Fokus auf der Arbeit, die zuletzt offen war
    fuelleDetail(naechste);
    detail.scrollTop = 0;
    $('#detail-ansage').textContent = $('#detail-zaehler').textContent + ': ' + naechste.dataset.titel; // für Vorleseprogramme
  }

  $$('.projekt-knopf').forEach(function (k) { k.addEventListener('click', function () { oeffneDetail(k); }); });
  if (detail) {
    detail.addEventListener('close', function () { if (detailAusloeser) setzeFokus(detailAusloeser, false); });
    detail.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowRight') { blaettere(1); e.preventDefault(); }
      else if (e.key === 'ArrowLeft') { blaettere(-1); e.preventDefault(); }
    });
    $('#detail-schliessen').addEventListener('click', schliesseDetail);
    $('#detail-vorher').addEventListener('click', function () { blaettere(-1); });
    $('#detail-weiter').addEventListener('click', function () { blaettere(1); });
    $('#detail-offerte').addEventListener('click', function () {
      var arbeit = aktuell;
      detailAusloeser = null; // Der Link führt zur Offerte, der Fokus soll nicht zurück in die Galerie springen
      schliesseDetail();
      if (arbeit) uebernimm(arbeit);
    });
  }

  /* ---------- Offertanfrage mit Zeichnung ---------- */
  var SVG = 'http://www.w3.org/2000/svg';
  // Je Art die Grenzen der drei Masse: [kleinster, grösster, Startwert, Schritt] in cm.
  // namen und folge: wie die Masse heissen und in welcher Reihenfolge sie stehen (ein Tisch hat Länge, Breite, Höhe).
  var UEBLICH = { namen: { B: 'Breite', H: 'Höhe', T: 'Tiefe' }, folge: ['B', 'H', 'T'] };
  var BEREICHE = {
    schrank: { name: 'Schrank', B: [60, 400, 240, 5], H: [180, 260, 230, 5], T: [40, 70, 60, 5] },
    sideboard: { name: 'Sideboard', B: [100, 280, 180, 5], H: [60, 100, 76, 2], T: [35, 60, 45, 5] },
    regal: { name: 'Regal', B: [60, 500, 200, 5], H: [80, 260, 220, 5], T: [20, 45, 32, 1] },
    tisch: { name: 'Tisch', B: [120, 320, 220, 5], H: [70, 80, 75, 1], T: [80, 110, 95, 5],
             namen: { B: 'Länge', T: 'Breite', H: 'Höhe' }, folge: ['B', 'T', 'H'] }
  };
  var HOLZ = { eiche: 'Eiche', esche: 'Esche', nussbaum: 'Nussbaum', weiss: 'Weiss lackiert', offen: 'Holz noch offen' };
  var WIE = { 'Breite': 'breit', 'Höhe': 'hoch', 'Tiefe': 'tief', 'Länge': 'lang' };
  var FELD = { B: '#m-b', H: '#m-h', T: '#m-t' };
  var MAL = '\u00A0×\u00A0'; // Malzeichen mit festen Leerzeichen: Masse brechen nicht um
  var form = $('#offerte-form');
  var w = { typ: 'schrank', holz: 'eiche', B: 240, H: 230, T: 60 };
  var letzteNotiz = '';

  function el(name, attribute, klasse) {
    var e = document.createElementNS(SVG, name);
    Object.keys(attribute).forEach(function (k) { e.setAttribute(k, attribute[k]); });
    if (klasse) e.setAttribute('class', klasse);
    return e;
  }
  function holzSatz() { // «Schrank in Eiche», «Schrank, weiss lackiert»
    return w.holz === 'weiss' ? ', weiss lackiert' : w.holz === 'offen' ? ', Holz noch offen' : ' in ' + HOLZ[w.holz];
  }
  function namen() { return (BEREICHE[w.typ] && BEREICHE[w.typ].namen) || UEBLICH.namen; }
  function folge() { return (BEREICHE[w.typ] && BEREICHE[w.typ].folge) || UEBLICH.folge; }

  function beschrifte() {
    var art = BEREICHE[w.typ];
    $('#o-sf-muster').className = 'muster muster-' + w.holz;
    $('#o-sf-holz').textContent = HOLZ[w.holz];
    $('#o-zeichnung').toggleAttribute('hidden', !art);
    $('#o-plan-leer').hidden = !!art;
    $('#g-masse').hidden = !art;
    $('#o-sf-legende').hidden = !art;
    if (!art) {
      $('#o-zeichnung-titel').textContent = 'Keine Zeichnung: Küche, Treppe oder Umbau';
      $('#o-sf-typ').textContent = 'Küche, Treppe, anderes';
      $('#o-sf-masse').textContent = 'Masse nehmen wir vor Ort';
      return;
    }
    var n = namen(), f = folge();
    // «240 Zentimeter breit, 230 hoch, 60 tief», beim Tisch «240 Zentimeter lang, 95 breit, 76 hoch»
    $('#o-zeichnung-titel').textContent = 'Werkzeichnung: ' + art.name + holzSatz() + ', ' +
      f.map(function (k, i) { return w[k] + (i ? ' ' : ' Zentimeter ') + WIE[n[k]]; }).join(', ');
    $('#o-sf-typ').textContent = art.name;
    $('#o-sf-masse').textContent = f.map(function (k) { return n[k].charAt(0) + ' ' + w[k]; }).join(' × ') + ' cm';
    f.forEach(function (k) { // sichtbarer Wert und der Wert, den ein Vorleseprogramm am Regler ansagt
      $(FELD[k] + '-wert').textContent = w[k] + ' cm';
      $(FELD[k]).setAttribute('aria-valuetext', w[k] + ' Zentimeter');
    });
  }

  function zeichne() {
    var g = $('#o-inhalt');
    if (!g) return;
    g.textContent = '';
    beschrifte();
    if (!BEREICHE[w.typ]) return;

    var B = w.B, H = w.H, T = w.T;
    var boden = 306, links = 62;
    // Die Zeichnung wird mit dem Schirm kleiner oder grösser. Die Schrift soll dabei gleich gross bleiben:
    // k = Einheiten der Zeichnung je Pixel am Schirm.
    var breite = $('#o-zeichnung').getBoundingClientRect().width || 520;
    var k = Math.max(.7, Math.min(1.65, 520 / breite));
    var schrift = 13.5 * k, klein = 12 * k;
    // Massstab (Einheiten je Zentimeter): Ansicht, Seitenansicht und Person müssen nebeneinander ins Blatt passen,
    // und eine Person von 1.75 m oder ein Schrank von 2.60 m in die Höhe.
    var s = Math.min(362 / (B + T + 48), 250 / Math.max(H, 180));
    var x0 = links, x1 = x0 + B * s + 46, xp = x1 + T * s + 34; // Ansicht, Seitenansicht, Person

    function px(n) { return n.toFixed(1); }
    function teil(ursprung, x, y, breit, hoch, klasse) { // x, y (ab Boden), Breite, Höhe in cm
      g.appendChild(el('rect', {
        x: px(ursprung + x * s), y: px(boden - (y + hoch) * s),
        width: px(Math.max(.5, breit * s)), height: px(Math.max(.5, hoch * s))
      }, klasse || 'z-teil'));
    }
    function strich(ursprung, xa, ya, xb, yb, klasse) {
      g.appendChild(el('path', {
        d: 'M' + px(ursprung + xa * s) + ' ' + px(boden - ya * s) + 'L' + px(ursprung + xb * s) + ' ' + px(boden - yb * s)
      }, klasse || 'z-fuge'));
    }

    // Boden und Person als Massstab (1.75 m)
    g.appendChild(el('path', { d: 'M16 ' + boden + 'H504' }, 'z-boden'));
    var mx = xp + 24 * s, kopf = boden - 164 * s;
    g.appendChild(el('circle', { cx: px(mx), cy: px(kopf), r: px(11 * s) }, 'z-person'));
    g.appendChild(el('path', {
      d: 'M' + px(mx - 18 * s) + ' ' + px(boden - 146 * s) + 'H' + px(mx + 18 * s) +
         'L' + px(mx + 13 * s) + ' ' + px(boden - 3 * s) + 'H' + px(mx - 13 * s) + 'Z',
      'stroke-width': px(6 * s)
    }, 'z-person z-person-leib'));
    var pt = el('text', { x: px(mx), y: px(boden - 175 * s - 7), 'text-anchor': 'middle', 'font-size': px(klein) }, 'z-person-text');
    pt.textContent = '1.75 m';
    g.appendChild(pt);

    var i, j, n, fuss;
    if (w.typ === 'schrank') {
      teil(x0, 1.5, 0, B - 3, 8);
      teil(x0, 0, 8, B, H - 8);
      n = Math.max(1, Math.min(8, Math.round(B / 50)));
      for (i = 1; i < n; i++) strich(x0, i * B / n, 8, i * B / n, H);
      for (i = 0; i < n; i++) {
        var gx = (n === 1 || i % 2 === 0) ? (i + 1) * B / n - 4 : i * B / n + 4;
        strich(x0, gx, Math.min(H * .5, 105) - 8, gx, Math.min(H * .5, 105) + 8, 'z-griff');
      }
      teil(x1, 2, 0, T - 2, 8);
      teil(x1, 0, 8, T, H - 8);
    } else if (w.typ === 'sideboard') {
      fuss = 14;
      teil(x0, 6, 0, 4, fuss); teil(x0, B - 10, 0, 4, fuss);
      if (B > 200) teil(x0, B / 2 - 2, 0, 4, fuss);
      teil(x0, 0, fuss, B, H - fuss - 3);
      teil(x0, -2, H - 3, B + 4, 3);
      n = Math.max(2, Math.min(5, Math.round(B / 55)));
      for (i = 1; i < n; i++) strich(x0, i * B / n, fuss, i * B / n, H - 3);
      for (i = 0; i < n; i++) {
        var sx = i % 2 === 0 ? (i + 1) * B / n - 4 : i * B / n + 4;
        if (i === n - 1 && i % 2 === 0) sx = i * B / n + 4;
        strich(x0, sx, (H + fuss) / 2 - 6, sx, (H + fuss) / 2 + 6, 'z-griff');
      }
      teil(x1, 4, 0, 4, fuss); teil(x1, T - 8, 0, 4, fuss);
      teil(x1, 0, fuss, T, H - fuss - 3);
      teil(x1, -1, H - 3, T + 2, 3);
    } else if (w.typ === 'regal') {
      teil(x0, 0, 0, B, H);
      var spalten = Math.max(1, Math.min(6, Math.round(B / 80)));
      var zeilen = Math.max(2, Math.min(7, Math.round(H / 36)));
      var d = 2.5, zb = (B - d) / spalten, zh = (H - d) / zeilen;
      for (i = 0; i < spalten; i++) for (j = 0; j < zeilen; j++) teil(x0, d + i * zb, d + j * zh, zb - d, zh - d, 'z-fach');
      teil(x1, 0, 0, T, H);
    } else {
      teil(x0, 13, H - 12, B - 26, 8);
      teil(x0, 6, 0, 7, H - 4); teil(x0, B - 13, 0, 7, H - 4);
      teil(x0, 0, H - 4, B, 4);
      teil(x1, 13, H - 12, T - 26, 8);
      teil(x1, 6, 0, 7, H - 4); teil(x1, T - 13, 0, 7, H - 4);
      teil(x1, 0, H - 4, T, 4);
    }

    // Masslinien
    function massWaagrecht(xa, xb, text) {
      var y = boden + 24;
      g.appendChild(el('path', {
        d: 'M' + px(xa) + ' ' + y + 'H' + px(xb) + 'M' + px(xa) + ' ' + (y - 7) + 'v14M' + px(xb) + ' ' + (y - 7) + 'v14' +
           'M' + px(xa - 5) + ' ' + (y + 5) + 'l10-10M' + px(xb - 5) + ' ' + (y + 5) + 'l10-10'
      }, 'z-mass'));
      var t = el('text', { x: px((xa + xb) / 2), y: px(y + 9 + schrift * .76), 'text-anchor': 'middle', 'font-size': px(schrift) }, 'z-mass-text');
      t.textContent = text;
      g.appendChild(t);
    }
    massWaagrecht(x0, x0 + B * s, B + ' cm');
    massWaagrecht(x1, x1 + T * s, T + ' cm');
    var xm = x0 - 24, oben = boden - H * s, mitte = (oben + boden) / 2;
    g.appendChild(el('path', {
      d: 'M' + xm + ' ' + px(oben) + 'V' + boden + 'M' + (xm - 7) + ' ' + px(oben) + 'h14M' + (xm - 7) + ' ' + boden + 'h14' +
         'M' + (xm - 5) + ' ' + px(oben + 5) + 'l10-10M' + (xm - 5) + ' ' + (boden + 5) + 'l10-10'
    }, 'z-mass'));
    var th = el('text', { x: xm - 8, y: px(mitte), 'text-anchor': 'middle', 'font-size': px(schrift), transform: 'rotate(-90 ' + (xm - 8) + ' ' + px(mitte) + ')' }, 'z-mass-text');
    th.textContent = H + ' cm';
    g.appendChild(th);
  }

  // Grenzen und Startwerte der Regler für die gewählte Art, dazu Namen und Reihenfolge der drei Masse
  function setzeBereiche() {
    var b = BEREICHE[w.typ];
    if (!b) return;
    var n = namen(), gruppe = $('#g-masse');
    folge().forEach(function (k) {
      var feld = $(FELD[k]), werte = b[k], zeile = $('.regler-zeile[data-mass="' + k + '"]', gruppe);
      feld.min = werte[0]; feld.max = werte[1]; feld.step = werte[3]; feld.value = werte[2];
      w[k] = werte[2];
      $('label', zeile).textContent = n[k];
      gruppe.appendChild(zeile); // in der Reihenfolge der Art, auch für die Tabulatortaste
    });
  }
  function waehle(name, wert) {
    var radio = $('input[name="' + name + '"][value="' + wert + '"]', form);
    if (radio) radio.checked = true;
    return !!radio;
  }
  function zeigeFormular() { // zurück vom Abschluss zum Formular
    $('#offerte-fertig').hidden = true;
    form.classList.remove('gesendet');
  }
  // So käme die Anfrage in der Schreinerei an: eine E-Mail mit Zeichnung, der Betreff sagt schon das Wichtigste
  function zeigeMail(name, kontakt) {
    var d = jetzt(), art = BEREICHE[w.typ], n = namen(), f = folge(), kasten = $('#o-mail'), bem = $('#o-bem').value.trim();
    var masse = art ? f.map(function (k) { return w[k]; }).join(MAL) + '\u00a0cm' : '';
    function neu(tag, klasse, text) { var e = document.createElement(tag); e.className = klasse; if (text) e.textContent = text; return e; }
    function liste(klasse, paare) {
      var dl = neu('dl', klasse);
      paare.forEach(function (p) { if (p[1]) { dl.appendChild(neu('dt', '', p[0])); dl.appendChild(neu('dd', '', p[1])); } });
      return dl;
    }
    kasten.textContent = '';
    kasten.appendChild(liste('mail-kopf', [
      ['Von', 'Website ' + $('.marke-name').textContent.trim()], ['An', 'hallo@beispiel.ch'],
      ['Eingang', d.getUTCDate() + '. ' + MONATE[d.getUTCMonth()] + ' ' + d.getUTCFullYear() + ', ' + uhr(d.getUTCHours() * 60 + d.getUTCMinutes()) + '\u00a0Uhr']
    ]));
    kasten.appendChild(neu('p', 'mail-betreff', 'Anfrage ' + (art ? art.name : 'Küche, Treppe oder Umbau') +
      (w.holz === 'offen' ? '' : ', ' + HOLZ[w.holz].replace(/^W/, 'w')) + (masse ? ', ' + masse : '') + ', ' + name));
    if (art) {
      var bild = $('#o-zeichnung').cloneNode(true);
      bild.removeAttribute('id'); bild.removeAttribute('aria-labelledby');
      bild.setAttribute('aria-label', $('#o-zeichnung-titel').textContent);
      $$('[id]', bild).forEach(function (e) { e.removeAttribute('id'); });
      kasten.appendChild(bild);
    }
    kasten.appendChild(liste('mail-inhalt', [
      ['Was', art ? art.name : 'Küche, Treppe oder Umbau'], ['Holz', w.holz === 'offen' ? 'noch offen' : HOLZ[w.holz]],
      ['Masse', art ? f.map(function (k) { return n[k] + ' ' + w[k] + '\u00a0cm'; }).join(', ') : 'vor Ort nehmen'],
      ['Name', name], ['Kontakt', kontakt], ['Bemerkung', bem]
    ]));
  }

  // «So etwas anfragen»: Art, Holz und Masse der Arbeit ins Formular übernehmen
  function uebernimm(knopf) {
    if (!form) return;
    var d = knopf.dataset, typ = BEREICHE[d.typ] ? d.typ : 'anderes';
    zeigeFormular();
    waehle('typ', typ); w.typ = typ;
    setzeBereiche();
    if (d.wahlHolz && waehle('holz', d.wahlHolz)) w.holz = d.wahlHolz;
    if (typ !== 'anderes') {
      [['B', d.b], ['H', d.h], ['T', d.t]].forEach(function (paar) {
        if (!paar[1]) return;
        var feld = $(FELD[paar[0]]);
        feld.value = paar[1]; // der Regler rundet selbst auf Grenzen und Schritt
        w[paar[0]] = +feld.value;
      });
    }
    var bem = $('#o-bem');
    if (!bem.value.trim() || bem.value === letzteNotiz) {
      letzteNotiz = 'Anfrage zu «' + d.titel + '» (' + d.jahr + ').';
      bem.value = letzteNotiz;
    }
    zeichne();
  }

  function kontaktGueltig(text) {
    var ziffern = text.replace(/\D/g, '').length;
    return /^\S+@\S+\.\S{2,}$/.test(text) || (ziffern >= 9 && /^[\d\s+()\/.\-]+$/.test(text));
  }
  var PRUEFUNGEN = [
    ['#o-name', 'o-f-name', function (text) { return text.length >= 2; }],
    ['#o-kontakt', 'o-f-kontakt', kontaktGueltig]
  ];
  function pruefe(eintrag) { // true, wenn das Feld stimmt
    var feld = $(eintrag[0]), gut = eintrag[2](feld.value.trim());
    document.getElementById(eintrag[1]).hidden = gut;
    if (gut) feld.removeAttribute('aria-invalid'); else feld.setAttribute('aria-invalid', 'true');
    return gut;
  }

  if (form) {
    $$('input[name="typ"]', form).forEach(function (radio) {
      radio.addEventListener('change', function () { w.typ = radio.value; setzeBereiche(); zeichne(); });
    });
    $$('input[name="holz"]', form).forEach(function (radio) {
      radio.addEventListener('change', function () { w.holz = radio.value; zeichne(); });
    });
    Object.keys(FELD).forEach(function (k) {
      $(FELD[k]).addEventListener('input', function (e) { w[k] = +e.target.value; zeichne(); });
    });
    PRUEFUNGEN.forEach(function (eintrag) { // Eine Meldung verschwindet, sobald das Feld stimmt
      $(eintrag[0]).addEventListener('input', function (e) { if (e.target.hasAttribute('aria-invalid')) pruefe(eintrag); });
    });

    function absenden(e) {
      e.preventDefault(); // Demo: Es wird nichts gesendet.
      var falsch = PRUEFUNGEN.filter(function (eintrag) { return !pruefe(eintrag); });
      if (falsch.length) {
        var feld = $(falsch[0][0]);
        setzeFokus(feld, true, feld.closest('.feld'));
        return;
      }
      var name = $('#o-name').value.trim(), kontakt = $('#o-kontakt').value.trim();
      $('#o-fertig-name').textContent = name;
      var satz = $('#o-fertig-text'), n = namen(), f = folge();
      satz.textContent = BEREICHE[w.typ]
        ? 'Angefragt: ' + BEREICHE[w.typ].name + holzSatz() + ', ' + f.map(function (k) { return w[k]; }).join(MAL) + '\u00A0cm (' +
          f.map(function (k) { return n[k]; }).join(MAL) + '). Wir melden uns unter '
        : 'Angefragt: Küche, Treppe oder Umbau' + holzSatz() + '. Für die Masse kommen wir bei Ihnen vorbei. Wir melden uns unter ';
      var adresse = document.createElement('span');
      adresse.className = 'am-stueck';
      adresse.textContent = '«' + kontakt + '»';
      satz.appendChild(adresse);
      satz.appendChild(document.createTextNode('.'));
      zeigeMail(name, kontakt);
      form.classList.add('gesendet'); // Das Formular ruht, bis jemand «Noch etwas anfragen» wählt: Bestätigung und Angaben bleiben beieinander
      $('#offerte-fertig').hidden = false;
      setzeFokus($('#offerte-fertig'), true, form);
    }
    form.addEventListener('submit', absenden);
    // Der Klick genügt, auch Enter löst ihn aus: So geht es auch in einem Rahmen, der Formulare sperrt (Sandbox ohne allow-forms)
    $('button[type="submit"]', form).addEventListener('click', absenden);
    $('#o-neu').addEventListener('click', function () {
      zeigeFormular();
      $('#o-bem').value = '';
      letzteNotiz = '';
      setzeFokus($('input[name="typ"]:checked', form), true, $('.g-typ', form));
    });

    // Wird die Zeichnung breiter oder schmaler, neu zeichnen (wegen der Schriftgrösse)
    if (window.ResizeObserver) {
      var letzteBreite = 0;
      new ResizeObserver(function (eintraege) {
        var neu = Math.round(eintraege[0].contentRect.width);
        if (neu && neu !== letzteBreite) { letzteBreite = neu; zeichne(); }
      }).observe($('#offerte-plan'));
    }

    // Der Browser kann nach «Zurück» alte Eingaben wiederherstellen: Zustand aus dem Formular lesen
    var gewaehlt = $('input[name="typ"]:checked', form), holz = $('input[name="holz"]:checked', form);
    if (gewaehlt) w.typ = gewaehlt.value;
    if (holz) w.holz = holz.value;
    setzeBereiche();
    zeichne();
  }

  /* ---------- Start ---------- */
  zeigeStatus();
  setInterval(function () { if (!document.hidden) zeigeStatus(); }, 60000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) zeigeStatus(); });

  // Haken für Tests
  window.__seite = {
    setzeZeit: function (text) {
      if (!text) zeitVorgabe = null; else {
        var t = text.match(/(\d+)-(\d+)-(\d+)T(\d+):(\d+)/);
        zeitVorgabe = new Date(Date.UTC(+t[1], +t[2] - 1, +t[3], +t[4], +t[5]));
      }
      zeigeStatus();
    },
    setze: function (neu) {
      if (neu.typ && neu.typ !== w.typ) { w.typ = neu.typ; waehle('typ', neu.typ); setzeBereiche(); }
      if (neu.holz) { w.holz = neu.holz; waehle('holz', neu.holz); }
      Object.keys(FELD).forEach(function (k) {
        if (neu[k] === undefined) return;
        w[k] = neu[k];
        $(FELD[k]).value = neu[k];
      });
      zeichne();
    },
    // Für die Vorführung im Vergleich: ein Sideboard in Nussbaum, das in die Breite wächst
    spiele: function () {
      var seite = this;
      seite.setze({ typ: 'sideboard', holz: 'nussbaum', B: 120, H: 76, T: 45 });
      for (var b = 125, i = 0; b <= 240; b += 5, i++) (function (breite) { setTimeout(function () { seite.setze({ B: breite }); }, 500 + i * 70); })(b);
    },
    werte: function () { return JSON.parse(JSON.stringify(w)); },
    filtere: filtere
  };
})();
