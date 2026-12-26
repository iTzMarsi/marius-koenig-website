/* Vorher und nachher · Vergleich mit Regler
   Zwei iframes liegen übereinander (alt unten, neu oben). Die neue Seite wird links vom Regler weggeschnitten.
   Über beiden liegt eine Fangfläche, die das Ziehen aufnimmt. «Neue Seite ausprobieren» nimmt sie weg und
   legt die neue Seite über das ganze Fenster. In der Handy-Ansicht an einem grossen Bildschirm stehen die Seiten auf zwei
   Handys nebeneinander.
   Die Bühne kennt von den Seiten nur die Adresse und spricht mit ihnen über Nachrichten (zeig.js in den Seiten).
   Die Vorführung steht in vorfuehrung.js und benutzt die Griffe in window.VN. */
(function () {
  'use strict';

  // start: Stellung des Reglers zu Beginn in der Ansicht «Computer», so dass vom neuen Foto genug zu sehen ist
  var BETRIEBE = {
    gasthaus: { name: 'Gasthaus zum Hochstamm', ordner: 'gasthaus', start: 40 },
    schreinerei: { name: 'Schreinerei Tannbühler', ordner: 'schreinerei', start: 40 },
    physio: { name: 'Physiotherapie Weidenhof', ordner: 'physio', start: 42 }
  };
  var REIHENFOLGE = ['gasthaus', 'schreinerei', 'physio'];
  var START_HANDY = 42;

  // Logische Bildschirmgrössen. Beide Seiten bekommen immer dasselbe Fenster.
  var BUEHNE_MAX = 1280;                        // breiter wird die Bühne nicht: Dann steht die Seite in wahrer Grösse
  var DESKTOP_BREITE = 1280;                    // Laptop-Fenster
  var DESKTOP_HOEHE_MIN = 600, DESKTOP_HOEHE_MAX = 800;
  var HANDY_BREITE = 390, HANDY_HOEHE = 844;    // Handy-Bildschirm
  var ZWEI_HOEHE = 700;                         // so viel Seite zeigen die zwei Handys mindestens (der Rest wären die Leisten des Browsers)
  var ALT_BREITE_HANDY = 980;                   // so breit rechnet ein Handy eine Seite ohne viewport-Angabe

  var HINWEIS = {
    desktop: 'Beide Seiten in einem Fenster von 1280 Pixeln Breite, wie an einem Laptop.',
    desktopKlein: 'Beide Seiten wie an einem Laptop, 1280 Pixel breit. Hier stark verkleinert.',
    handy: 'Beide Seiten auf demselben Handy. Die alte ist nicht dafür gebaut: Das Handy verkleinert sie, bis sie in der Breite passt.',
    zwei: 'Beide Seiten auf dem gleichen Handy, 390 Pixel breit.'
  };

  function $(sel) { return document.querySelector(sel); }
  function $$(sel, von) { return Array.prototype.slice.call((von || document).querySelectorAll(sel)); }

  var geraet = $('#geraet'), schirm = $('#schirm'), platz = $('#geraet-platz');
  var fAlt = $('#f-alt'), fNeu = $('#f-neu');
  var regler = $('#regler'), fang = $('#fang');
  var kProbe = $('#k-probe'), kProbeZurueck = $('#k-probe-zurueck');

  var zustand = { betrieb: 'gasthaus', ansicht: 'handy', p: 50, modus: 'vergleich' };
  var masse = {};
  var wenigBewegung = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  var fensterHoehe = window.innerHeight, platzBreite = 0;
  var gleitBild = 0;      // laufendes Gleiten des Reglers (requestAnimationFrame)
  var pGesetzt = false;   // hat jemand den Regler schon selbst gestellt? Dann fällt der Auftakt weg.
  var ueber = false;      // liegt die Bühne gerade über dem ganzen Fenster?
  var gemerktY = 0;

  /* ---------- Nachrichten an die Seiten ----------
     frage(rahmen, { tu: 'wo', ziel: 'telefon' }) gibt ein Versprechen auf die Antwort. Antwortet die Seite nicht
     (noch nicht geladen), kommt nach kurzer Zeit null: Niemand wartet ewig. */
  var nummer = 0, offeneFragen = {};
  function frage(rahmen, daten) {
    return new Promise(function (gut) {
      var nr = ++nummer;
      daten.vn = 1; daten.nr = nr;
      offeneFragen[nr] = gut;
      try { rahmen.contentWindow.postMessage(daten, '*'); } catch (e) { /* die Zeitgrenze räumt auf */ }
      setTimeout(function () { if (offeneFragen[nr]) { delete offeneFragen[nr]; gut(null); } }, 1200);
    });
  }
  window.addEventListener('message', function (e) {
    var d = e.data;
    if (!d || d.vn !== 1 || (e.source !== fNeu.contentWindow && e.source !== fAlt.contentWindow)) return;
    if (d.sagt === 'antwort' && offeneFragen[d.nr]) { offeneFragen[d.nr](d.wert); delete offeneFragen[d.nr]; }
    else if (d.sagt === 'bereit') { // eine Seite ist (wieder) geladen: ihr sagen, was gerade gilt
      if (e.source === fNeu.contentWindow && zustand.modus === 'probe') frage(fNeu, { tu: 'probe', an: true });
      if (eigenes().length) frage(e.source === fNeu.contentWindow ? fNeu : fAlt, { tu: 'name', name: eigen.name, ort: eigen.ort, farbe: eigen.farbe });
    }
    else if (d.sagt === 'escape') beiEscape();
  });

  /* ---------- Regler ----------
     Der Stand (zustand.p, aria-valuenow) gilt sofort. Beim Gleiten läuft nur das Bild nach: Schnitt, Linie und
     Griff lesen dieselbe Variable --p und bleiben so in jedem Bild beieinander. */
  var gezeigt = 50;
  function zeige(p) {
    gezeigt = p;
    schirm.style.setProperty('--p', p + '%');
    schirm.classList.toggle('am-rand', p < .5 || p > 99.5); // ganz am Rand braucht es keine Trennlinie
  }
  function gleite(ziel, dauer) {
    var von = gezeigt, start = null, lang = dauer > 700;
    function bild(t) {
      if (start === null) start = t;
      var x = Math.min(1, (t - start) / dauer);
      // kurz: weich auslaufend. Lang (Auftakt, Vorführung): weich an und aus.
      var e = lang ? (x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2) : 1 - Math.pow(1 - x, 3);
      zeige(von + (ziel - von) * e);
      gleitBild = x < 1 ? requestAnimationFrame(bild) : 0;
    }
    gleitBild = requestAnimationFrame(bild);
  }
  function setzeP(p, gleiten) {
    p = Math.max(0, Math.min(100, p));
    zustand.p = p;
    if (gleitBild) { cancelAnimationFrame(gleitBild); gleitBild = 0; }
    if (gleiten && !wenigBewegung) gleite(p, gleiten === 'lang' ? 1100 : gleiten === 'mittel' ? 800 : 450); else zeige(p);
    var rund = Math.round(p);
    regler.setAttribute('aria-valuenow', String(rund));
    regler.setAttribute('aria-valuetext',
      rund >= 99 ? 'Nur die alte Seite' : rund <= 1 ? 'Nur die neue Seite' :
      'Alte Seite ' + rund + ' Prozent, neue Seite ' + (100 - rund) + ' Prozent');
    $('#k-vorher').classList.toggle('ist-da', rund >= 99);
    $('#k-nachher').classList.toggle('ist-da', rund <= 1);
  }
  function startP() { return zustand.ansicht === 'desktop' ? BETRIEBE[zustand.betrieb].start : START_HANDY; }
  // Stellung, die jemand selbst gewählt hat: Auftakt und Vorführung treten zurück
  function waehleP(p, gleiten) { pGesetzt = true; if (VN.eingriff) VN.eingriff(); setzeP(p, gleiten); }

  function pAusX(clientX) {
    var r = schirm.getBoundingClientRect();
    return (clientX - r.left) / r.width * 100;
  }

  var zug = null; // { id, startX, startY, aktiv, versatz }
  function zugStart(e, sofort, amGriff) {
    if (e.button || (zug && zug.id !== e.pointerId)) return; // ein zweiter Finger übernimmt nicht
    // Am Griff gepackt, bleibt der Abstand zwischen Finger und Linie erhalten: nichts springt, auch nicht am Rand.
    // Gerechnet wird mit dem, was man sieht (gezeigt), nicht mit dem Ziel eines laufenden Gleitens.
    var r = schirm.getBoundingClientRect();
    var versatz = amGriff ? e.clientX - (r.left + gezeigt / 100 * r.width) : 0;
    zug = { id: e.pointerId, startX: e.clientX, startY: e.clientY, aktiv: sofort, versatz: versatz };
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch (err) { /* ohne Fang geht es auch */ }
    if (sofort) { waehleP(pAusX(e.clientX - versatz)); e.preventDefault(); }
  }
  function zugWeiter(e) {
    if (!zug || e.pointerId !== zug.id) return;
    if (!zug.aktiv) {
      // Finger: erst ziehen, wenn die Bewegung klar waagrecht ist (senkrecht scrollt die Seite)
      var dx = Math.abs(e.clientX - zug.startX), dy = Math.abs(e.clientY - zug.startY);
      if (dx < 6 || dx < dy) return;
      zug.aktiv = true;
    }
    waehleP(pAusX(e.clientX - zug.versatz));
  }
  function zugEnde(e) { if (zug && e.pointerId === zug.id) zug = null; }

  // Fangfläche: Maus zieht sofort, Finger erst bei waagrechter Bewegung. Griff: zieht immer sofort.
  fang.addEventListener('pointerdown', function (e) { zugStart(e, e.pointerType !== 'touch'); });
  regler.addEventListener('pointerdown', function (e) { zugStart(e, true, true); });
  [fang, regler].forEach(function (el) {
    el.addEventListener('pointermove', zugWeiter);
    el.addEventListener('pointerup', zugEnde);
    el.addEventListener('pointercancel', zugEnde);
    el.addEventListener('lostpointercapture', zugEnde);
  });

  regler.addEventListener('keydown', function (e) {
    var schritt = { ArrowLeft: -4, ArrowDown: -4, ArrowRight: 4, ArrowUp: 4, PageDown: -20, PageUp: 20 }[e.key];
    if (schritt !== undefined) { waehleP(zustand.p + schritt); }
    else if (e.key === 'Home') { waehleP(0); }
    else if (e.key === 'End') { waehleP(100); }
    else return;
    e.preventDefault();
  });

  $('#k-vorher').addEventListener('click', function () { waehleP(100, true); });
  $('#k-nachher').addEventListener('click', function () { waehleP(0, true); });

  /* ---------- Grössen ----------
     Computer: beide Seiten 1280 Pixel breit, gleiche Verkleinerung, oben bündig. Die Höhe richtet sich nach
     dem Fenster (600 bis 800 Pixel der Seite), damit der ganze erste Bildschirm im Blick bleibt.
     Handy an einem grossen Bildschirm («zwei»): zwei Handys nebeneinander, so gross, wie sie ins Fenster passen.
     Handy am Handy: volle Breite in wahrer Grösse. */
  function ordne() {
    if (ueber) return; // im ganzen Fenster kommen die Grössen aus dem CSS
    var ansicht = zustand.ansicht;
    geraet.setAttribute('data-ansicht', ansicht);
    platzBreite = platz.clientWidth;
    var frei = Math.floor(platzBreite) - 2; // feine Linie links und rechts
    var art = ansicht === 'desktop' ? 'desktop' : frei >= 560 ? 'zwei' : 'handy';
    // Zuerst die Form der Bühne, dann messen: Davon hängt ab, wo der Schirm beginnt und ob die Vorführung darunter steht
    var breit = frei >= 760;
    geraet.classList.toggle('zwei', art === 'zwei');
    geraet.classList.toggle('breit', breit);
    geraet.classList.toggle('mittel', breit && frei < 1100);
    var oben = schirm.getBoundingClientRect().top + (window.pageYOffset || 0);
    var hoeheFrei = fensterHoehe - oben - 20 - (breit ? 0 : 46);
    var W, H, sNeu, sAlt, neuB, altB, schirmH;

    if (art === 'desktop') {
      W = Math.max(240, Math.min(BUEHNE_MAX, frei));
      sNeu = sAlt = W / DESKTOP_BREITE;
      H = Math.round(Math.max(DESKTOP_HOEHE_MIN * sNeu, Math.min(DESKTOP_HOEHE_MAX * sNeu, hoeheFrei)));
      neuB = altB = DESKTOP_BREITE;
    } else if (art === 'zwei') {
      var luft = 56; // Rand über und unter den Handys, mit Gehäuse
      var s = Math.max(.6, Math.min(1, (hoeheFrei - luft) / ZWEI_HOEHE, (frei - 72) / 2 / HANDY_BREITE));
      W = Math.round(HANDY_BREITE * s);
      H = Math.round(Math.max(ZWEI_HOEHE * s, Math.min(HANDY_HOEHE * s, hoeheFrei - luft)));
      schirmH = H + luft;
      neuB = HANDY_BREITE; sNeu = W / neuB;
      altB = ALT_BREITE_HANDY; sAlt = W / altB;
    } else {
      W = Math.max(240, Math.min(430, frei));
      H = Math.round(Math.max(420, Math.min(W * HANDY_HOEHE / HANDY_BREITE, hoeheFrei)));
      neuB = Math.max(360, W); sNeu = W / neuB;
      altB = ALT_BREITE_HANDY; sAlt = W / altB;
    }
    var neuH = Math.ceil(H / sNeu), altH = Math.ceil(H / sAlt);

    schirm.style.width = W + 'px';
    schirm.style.height = (schirmH || H) + 'px';
    schirm.style.setProperty('--b', W + 'px');
    schirm.style.setProperty('--h', H + 'px');
    fNeu.style.width = neuB + 'px'; fNeu.style.height = neuH + 'px'; fNeu.style.transform = 'scale(' + sNeu + ')';
    fAlt.style.width = altB + 'px'; fAlt.style.height = altH + 'px'; fAlt.style.transform = 'scale(' + sAlt + ')';
    geraet.classList.toggle('schmal', art !== 'zwei' && W < 430);
    geraet.classList.toggle('flach', H < 320);   // kleine Übersicht: kleinerer Griff
    geraet.setAttribute('data-art', art);
    // Auf zwei Handys nebeneinander gibt es nichts umzuschalten: «Vorher» und «Nachher» sind dann nur Beschriftung
    $('#k-vorher').disabled = $('#k-nachher').disabled = art === 'zwei';

    // Griff: am Handy tiefer, wo der Daumen hinkommt. Ragt die Bühne unten aus dem Fenster, rückt er ins Sichtbare.
    var wunsch = H * (art === 'handy' ? .66 : .5);
    var griff = Math.round(Math.min(wunsch, Math.max(H * .25, fensterHoehe - oben - 40)));
    schirm.style.setProperty('--griff-hoehe', griff + 'px');

    $('#ansicht-hinweis').textContent =
      art === 'zwei' ? HINWEIS.zwei : art === 'handy' ? HINWEIS.handy : W < 700 ? HINWEIS.desktopKlein : HINWEIS.desktop;
    $$('.schalter button').forEach(function (k) {
      k.setAttribute('aria-pressed', String(k.getAttribute('data-ansicht') === ansicht));
    });
    masse = { art: art, breite: W, hoehe: H, griff: griff,
              neu: { breite: neuB, hoehe: neuH, massstab: sNeu }, alt: { breite: altB, hoehe: altH, massstab: sAlt } };
    if (VN.geordnet) VN.geordnet();
  }

  function waehleAnsicht(ansicht) {
    if (VN.aus) VN.aus();
    zustand.ansicht = ansicht;
    ordne();
  }
  $$('.schalter button').forEach(function (k) {
    k.addEventListener('click', function () { waehleAnsicht(k.getAttribute('data-ansicht')); });
  });

  // Neu ordnen, wenn sich die Breite ändert. Die Höhe allein zählt erst ab 160 Pixeln:
  // Am Handy ändert sie sich beim Scrollen ständig (Adressleiste), und ein mitwachsender Rahmen soll nichts aufschaukeln.
  var groesseUhr = null;
  function beiGroesse() {
    clearTimeout(groesseUhr);
    groesseUhr = setTimeout(function () {
      if (ueber) return;
      if (platz.clientWidth === platzBreite && Math.abs(window.innerHeight - fensterHoehe) < 160) return;
      fensterHoehe = window.innerHeight;
      ordne();
    }, 120);
  }
  window.addEventListener('resize', beiGroesse);
  if (window.ResizeObserver) new ResizeObserver(beiGroesse).observe(platz);

  /* ---------- Neue Seite ausprobieren ----------
     Die Bühne legt sich über das ganze Fenster, die neue Seite steht darin in wahrer Grösse und ist bedienbar.
     Der Rest der Vergleichsseite ruht so lange (inert) und rollt nicht: Die Bildlaufleiste gehört der neuen Seite.
     Der Rückweg steht in der Leiste, ausserhalb der Seite. */
  function passtInsFenster() {
    // Ist der Rahmen viel höher als der Bildschirm (eingebettet mit mitwachsender Höhe), bleibt die Bühne an ihrem Platz
    var s = window.screen && window.screen.height;
    return !s || window.innerHeight <= s * 1.25;
  }
  function ruhe(an) {
    $$('[data-hinten]').forEach(function (el) { if (an) el.setAttribute('inert', ''); else el.removeAttribute('inert'); });
  }
  function ueberAn() {
    gemerktY = window.pageYOffset || 0;
    platz.style.minHeight = platz.offsetHeight + 'px'; // der Platz in der Seite bleibt frei, nichts springt
    ueber = true;
    document.documentElement.classList.add('ausprobieren');
    geraet.classList.add('ueber');
    geraet.classList.toggle('spalte', zustand.ansicht === 'handy' && window.innerWidth >= 560);
    schirm.style.height = '';
    fNeu.style.width = fNeu.style.height = fNeu.style.transform = '';
    ruhe(true);
  }
  function ueberAus() {
    ueber = false;
    document.documentElement.classList.remove('ausprobieren');
    geraet.classList.remove('ueber', 'spalte');
    platz.style.minHeight = '';
    ruhe(false);
    fensterHoehe = window.innerHeight;
    ordne();
    window.scrollTo(0, gemerktY); // falls ein Sprunglink der neuen Seite die Vergleichsseite dahinter verschoben hat
  }

  // Erstes Laden über src, danach ohne neuen Eintrag im Verlauf: Sonst führt die Zurück-Taste durch jeden angesehenen Betrieb
  function lade(rahmen, adresse) {
    if (!rahmen.getAttribute('src')) { rahmen.src = adresse; return; }
    try { rahmen.contentWindow.location.replace(new URL(adresse, document.baseURI).href); }
    catch (e) { rahmen.src = adresse; }
  }

  function setzeModus(modus) {
    var war = zustand.modus;
    if (modus === war) return;
    if (VN.aus) VN.aus();
    zustand.modus = modus;
    var probe = modus === 'probe';
    if (probe && !pGesetzt) { pGesetzt = true; setzeP(startP()); } // läuft der Auftakt noch, endet er hier
    if (probe && passtInsFenster()) ueberAn();
    geraet.setAttribute('data-modus', modus);
    kProbe.setAttribute('aria-pressed', String(probe));
    kProbe.textContent = probe ? 'Zurück zum Vergleich' : 'Neue Seite ausprobieren';
    $('#probe-hinweis').hidden = !probe;
    $('#ansicht-hinweis').hidden = probe;
    kProbeZurueck.hidden = !probe;
    $('#leiste-probe').hidden = !probe;
    // Im Vergleich sind beide Seiten für Tastatur und Vorleseprogramme stillgelegt (inert), beim Ausprobieren die neue nicht
    if (probe) {
      fNeu.removeAttribute('tabindex'); fNeu.removeAttribute('aria-hidden'); fNeu.removeAttribute('inert');
      frage(fNeu, { tu: 'probe', an: true });
    } else {
      fNeu.setAttribute('tabindex', '-1'); fNeu.setAttribute('aria-hidden', 'true'); fNeu.setAttribute('inert', '');
      if (ueber) ueberAus();
      // Nach dem Ausprobieren ist die neue Seite vielleicht verschoben oder hat ein Fenster offen.
      // Neu laden stellt den Seitenanfang wieder her: Der Vergleich bleibt oben bündig.
      lade(fNeu, BETRIEBE[zustand.betrieb].ordner + '/neu/index.html');
    }
  }

  // Mit der Zurück-Taste (am Handy: Zurück-Geste) will man hinaus aus dem Ausprobieren, nicht hinaus aus der ganzen Seite. Dafür
  // kommt ein Eintrag in den Verlauf: auf der eigenen Seite und im Vorführraum der eigenen Website (Rahmen gleicher Herkunft,
  // oder alles liegt als Datei auf der Platte). In einem fremden Rahmen gehört der Verlauf der Seite aussen.
  function eigenerVerlauf() {
    if (window.top === window || window.location.protocol === 'file:') return true;
    try { return window.parent.location.origin === window.location.origin; } catch (e) { return false; }
  }
  // vorProbe: Schlüssel des Eintrags vor dem Ausprobieren. Damit führt der Knopf «Zurück zum Vergleich» genau dorthin, auch wenn
  // Sprunglinks der neuen Seite inzwischen eigene Einträge angelegt haben. Ohne Navigation API: ein Schritt zurück wie bisher.
  var imVerlauf = false, vorProbe = null;
  function merkeImVerlauf() {
    try {
      if (!eigenerVerlauf()) return;
      vorProbe = window.navigation && window.navigation.currentEntry ? window.navigation.currentEntry.key : null;
      window.history.pushState({ vn: 'probe' }, '');
      imVerlauf = true;
    } catch (e) { imVerlauf = false; }
  }
  window.addEventListener('popstate', function (e) {
    var drin = !!(e.state && e.state.vn === 'probe');
    if (zustand.modus === 'probe' && imVerlauf && !drin) { imVerlauf = false; zurueckZumVergleich(); }
    else if (drin && zustand.modus !== 'probe') { setzeModus('probe'); imVerlauf = true; } // mit «Vorwärts» wieder hinein
  });

  function probiere() {
    setzeModus('probe');
    merkeImVerlauf();
    // Fokus auf den Rückweg in der Leiste: Von dort führt die Tabulatortaste direkt in die neue Seite.
    kProbeZurueck.focus({ preventScroll: true });
  }
  function zurueckZumVergleich() {
    setzeModus('vergleich');
    kProbe.focus({ preventScroll: true });
    if (imVerlauf) { // über den Knopf zurück: den eigenen Eintrag wieder wegnehmen
      imVerlauf = false;
      try {
        if (vorProbe && window.navigation && window.navigation.traverseTo) {
          var weg = window.navigation.traverseTo(vorProbe), still = function () {};
          if (weg && weg.committed) weg.committed.catch(still);
          if (weg && weg.finished) weg.finished.catch(still);
        } else if (window.history.state && window.history.state.vn === 'probe') window.history.back();
      } catch (e) { /* bleibt ein Eintrag stehen, schadet er nicht */ }
    }
  }
  kProbe.addEventListener('click', function () { if (zustand.modus === 'probe') zurueckZumVergleich(); else probiere(); });
  kProbeZurueck.addEventListener('click', zurueckZumVergleich);
  function beiEscape() {
    if (zustand.modus === 'probe') zurueckZumVergleich();
    else if (VN.aus) VN.aus();
  }
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') beiEscape(); });

  /* ---------- Messwerte (aus messwerte.js, geschrieben von _tests/messen.py) ---------- */
  function zelle(tag, text, scope, muster) {
    var el = document.createElement(tag);
    el.textContent = text;
    if (scope) el.setAttribute('scope', scope);
    if (muster) {
      // eine Zeile in genau dieser Schriftgrösse: So sieht man, was die Zahl bedeutet
      var m = document.createElement('span');
      m.className = 'muster'; m.style.fontSize = muster + 'px'; m.textContent = 'Text in dieser Grösse';
      el.appendChild(m);
    }
    return el;
  }
  function px(wert) { return Math.round(wert) + ' Pixel'; }
  function zeigeMesswerte(key) {
    var alle = window.VN_MESSWERTE, m = alle && alle.betriebe && alle.betriebe[key];
    var block = $('#gemessen'), zeilen = $('#gemessen-zeilen');
    zeilen.textContent = '';
    var reihen = [];
    if (m && m.schrift && m.schrift.alt && m.schrift.neu) {
      reihen.push(['Schriftgrösse', px(m.schrift.alt), px(m.schrift.neu), m.schrift.alt, m.schrift.neu]);
    }
    if (m && m.telefon && m.telefon.alt && m.telefon.neu && m.telefon.neu.antippbar) {
      reihen.push(['Telefonnummer',
        m.telefon.alt.antippbar ? 'Antippbar. Die Fläche ist ' + px(m.telefon.alt.hoehe) + ' hoch.'
                                : 'Nicht antippbar. Die Zeile ist ' + px(m.telefon.alt.hoehe) + ' hoch.',
        'Antippbar. Die Fläche ist ' + px(m.telefon.neu.hoehe) + ' hoch.']);
    }
    if (m && m.zeiten && m.zeiten.alt && m.zeiten.neu && m.zeiten.neu.klicks === 0 && m.zeiten.alt.klicks > 0) {
      reihen.push(['Ob gerade offen ist',
        'Nach ' + m.zeiten.alt.klicks + (m.zeiten.alt.klicks === 1 ? ' Klick' : ' Klicks') +
          (m.zeiten.alt.wo ? ', aus den Zeiten auf der Unterseite «' + m.zeiten.alt.wo + '».' : '.'),
        'Auf dem ersten Bildschirm.']);
    }
    reihen.forEach(function (r) {
      var tr = document.createElement('tr');
      tr.appendChild(zelle('th', r[0], 'row'));
      tr.appendChild(zelle('td', r[1], null, r[3])); tr.appendChild(zelle('td', r[2], null, r[4]));
      zeilen.appendChild(tr);
    });
    block.hidden = reihen.length === 0;
    if (reihen.length) {
      var g = alle.geraet || { breite: 390, hoehe: 844 };
      $('#gemessen-wie').textContent = 'So gemessen: beide Demo-Seiten in Chrome geöffnet, auf einem Handy-Bildschirm von ' +
        g.breite + ' × ' + g.hoehe + ' Pixeln' + (alle.stand ? ', am ' + alle.stand : '') +
        '. Angegeben ist, was auf dem Bildschirm ankommt: Das Handy rechnet die alte Seite ' + ALT_BREITE_HANDY +
        ' Pixel breit und verkleinert sie auf ' + g.breite + '. Die Schriftgrösse ist die des Fliesstexts.';
    }
    tabellenRollen();
  }

  // Die Tabellen werden am Handy als Raster gesetzt. Die Rollen halten sie für Vorleseprogramme als Tabelle lesbar.
  function tabellenRollen() {
    $$('.gegen').forEach(function (t) {
      t.setAttribute('role', 'table');
      $$('thead, tbody', t).forEach(function (g) { g.setAttribute('role', 'rowgroup'); });
      $$('tr', t).forEach(function (tr) { tr.setAttribute('role', 'row'); });
      $$('thead th', t).forEach(function (c) { c.setAttribute('role', 'columnheader'); });
      $$('tbody th', t).forEach(function (c) { c.setAttribute('role', 'rowheader'); });
      $$('td', t).forEach(function (c) { c.setAttribute('role', 'cell'); });
    });
  }

  /* ---------- Betrieb wählen ---------- */
  function gibtEs(key) { return REIHENFOLGE.indexOf(key) >= 0; }
  function merke(key) { try { window.sessionStorage.setItem('vn-betrieb', key); } catch (e) { /* nur Bequemlichkeit */ } }
  function gemerkt() {
    try { var k = window.sessionStorage.getItem('vn-betrieb'); return gibtEs(k) ? k : null; } catch (e) { return null; }
  }

  function ladeBetrieb(key, fokus) {
    if (!gibtEs(key)) key = 'gasthaus';
    var b = BETRIEBE[key];
    setzeModus('vergleich');
    if (VN.aus) VN.aus(true);
    zustand.betrieb = key;
    setzeP(startP());
    lade(fAlt, b.ordner + '/alt/index.html');
    lade(fNeu, b.ordner + '/neu/index.html');
    fAlt.title = 'Alte Website im Stil der Jahre um 2011: ' + b.name;
    fNeu.title = 'Neue Website: ' + b.name;
    zeigeName();
    $('#l-neu').href = b.ordner + '/neu/index.html';
    $('#l-alt').href = b.ordner + '/alt/index.html';
    $$('.gegen[data-fuer]').forEach(function (t) { t.hidden = t.getAttribute('data-fuer') !== key; });
    zeigeMesswerte(key);
    $$('.tab').forEach(function (t) {
      var da = t.getAttribute('data-betrieb') === key;
      t.setAttribute('aria-selected', String(da));
      t.tabIndex = da ? 0 : -1;
      if (da) { $('#vergleich').setAttribute('aria-labelledby', t.id); if (fokus) t.focus(); }
    });
    if (VN.neuerBetrieb) VN.neuerBetrieb(key);
  }
  function waehleBetrieb(key, fokus) { pGesetzt = true; merke(key); ladeBetrieb(key, fokus); }

  $$('.tab').forEach(function (t) {
    t.addEventListener('click', function () { waehleBetrieb(t.getAttribute('data-betrieb')); });
    t.addEventListener('keydown', function (e) {
      var i = REIHENFOLGE.indexOf(t.getAttribute('data-betrieb')), n = -1;
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') n = (i + 1) % 3;
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') n = (i + 2) % 3;
      else if (e.key === 'Home') n = 0;
      else if (e.key === 'End') n = 2;
      if (n < 0) return;
      e.preventDefault();
      waehleBetrieb(REIHENFOLGE[n], true);
    });
  });

  function ausAdresse() {
    var key = (location.hash || '').replace('#', '');
    return gibtEs(key) ? key : null;
  }
  window.addEventListener('hashchange', function () { var k = ausAdresse(); if (k) waehleBetrieb(k); });

  /* ---------- Für deinen Betrieb ----------
     Wer Name, Ort und Farbe seines Betriebs angibt, sieht sie auf den Seiten (die Farbe nur auf der neuen).
     Die Bühne schickt die Angaben nur an ihre zwei Rahmen. */
  var eigen = { name: '', ort: '', farbe: '' };
  function eigenes() { return [eigen.name && 'Name', eigen.ort && 'Ort', eigen.farbe && 'Farbe'].filter(Boolean); }
  function zeigeName() {
    var beispiel = BETRIEBE[zustand.betrieb].name;
    $('#betrieb-name').textContent = eigen.name || beispiel;
    $('#legende-beispiel').textContent = eigenes().length ? 'Vorschau für deinen Betrieb. Alles andere gehört zum erfundenen Beispiel «' + beispiel + '».'
      : 'Erfundener Betrieb in «Musterwil»: Namen, Angaben und Preise sind Beispiele.';
    $('#schluss-titel').textContent = 'So etwas für ' + (eigen.name ? '«' + eigen.name + '»' : 'deinen Betrieb') + '?';
    $('#eigen-weg').hidden = !eigenes().length;
    zeigeNotiz();
  }
  function zeigeNotiz(meldung) {
    var da = eigenes(), letztes = da.pop();
    $('#eigen-notiz').textContent = meldung || (!letztes ? 'Bleibt in deinem Browser, es wird nichts gesendet.'
      : (da.length ? da.join(', ') + ' und ' + letztes + ' sind' : (letztes === 'Farbe' ? 'Die ' : 'Der ') + letztes + ' ist') + ' eingesetzt. Alles andere bleibt Beispiel.');
  }
  function setzeEigen(name, ort, farbe) {
    eigen.name = name; eigen.ort = ort; eigen.farbe = farbe;
    zeigeName();
    return Promise.all([fAlt, fNeu].map(function (f) { return frage(f, { tu: 'name', name: name, ort: ort, farbe: farbe }); }));
  }
  $('#eigen').hidden = false;
  $('#zu-eigen').hidden = false;
  $('#zu-eigen a').addEventListener('click', function (e) {
    e.preventDefault();
    $('#eigen').scrollIntoView({ block: 'center', behavior: wenigBewegung ? 'auto' : 'smooth' });
    $('#eigen-name').focus({ preventScroll: true });
  });
  function einsetzen(e) {
    e.preventDefault(); // Es geht nichts hinaus.
    var feld = $('#eigen-name'), name = feld.value.replace(/\s+/g, ' ').trim(), ort = $('#eigen-ort').value.replace(/\s+/g, ' ').trim();
    var farbe = $('#eigen input[name="farbe"]:checked');
    if (name.length < 2 && !farbe) { feld.setAttribute('aria-invalid', 'true'); zeigeNotiz('Bitte gib zuerst den Namen deines Betriebs ein.'); feld.focus(); return; }
    feld.removeAttribute('aria-invalid');
    if (document.activeElement && document.activeElement.type === 'text') document.activeElement.blur(); // am Handy geht die Tastatur zu
    pGesetzt = true;
    if (VN.aus) VN.aus();
    setzeP(100, true); // zuerst die alte Seite mit dem eigenen Namen, dann die neue
    var oben = $('.wahl').getBoundingClientRect().top + window.pageYOffset - $('.mkr-top').offsetHeight - 6;
    window.scrollTo({ top: Math.max(0, oben), behavior: wenigBewegung ? 'auto' : 'smooth' });
    setzeEigen(name.length < 2 ? '' : name, ort, farbe ? farbe.value : '').then(function () {
      setTimeout(function () { if (zustand.p > 99) setzeP(0, 'lang'); }, wenigBewegung ? 0 : 1500);
    });
  }
  // Der Klick genügt, auch Enter löst ihn aus: So geht es auch in einem Rahmen, der Formulare sperrt (Sandbox ohne allow-forms)
  $('#eigen button[type="submit"]').addEventListener('click', einsetzen);
  $('#eigen').addEventListener('submit', einsetzen);
  $('#eigen-name').addEventListener('input', function () { if (this.hasAttribute('aria-invalid')) { this.removeAttribute('aria-invalid'); zeigeNotiz(); } });
  $('#eigen-weg').addEventListener('click', function () {
    $('#eigen').reset();
    setzeEigen('', '', '');
    $('#eigen-name').focus({ preventScroll: true });
  });

  /* ---------- Griffe für die Vorführung (vorfuehrung.js hängt dort eingriff, aus, geordnet und neuerBetrieb ein) ---------- */
  var VN = window.VN = {
    zustand: zustand, fAlt: fAlt, fNeu: fNeu, geraet: geraet, wenigBewegung: wenigBewegung,
    masse: function () { return masse; },
    gezeigt: function () { return gezeigt; },
    frage: frage, setzeP: setzeP, startP: startP, waehleAnsicht: waehleAnsicht,
    ladeNeu: function () { lade(fNeu, BETRIEBE[zustand.betrieb].ordner + '/neu/index.html'); },
    beruehre: function () { pGesetzt = true; } // der Auftakt soll nicht mehr dazwischenkommen
  };

  /* ---------- Start ---------- */
  zustand.ansicht = window.innerWidth >= 900 ? 'desktop' : 'handy';
  ordne();
  // Wer von einer Unterseite zurückkommt, landet wieder beim selben Betrieb
  ladeBetrieb(ausAdresse() || gemerkt() || 'gasthaus');
  // Sobald die Schrift geladen ist, stehen die Zeilen über der Bühne anders: einmal nachmessen
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { ordne(); });

  // Auftakt: zuerst die alte Seite ganz, dann die neue ganz, dann zurück zur Startstellung mit beiden Hälften.
  // Nicht bei reduzierter Bewegung, nicht im verborgenen Tab, und nur solange niemand eingreift.
  (function auftakt() {
    if (wenigBewegung || document.hidden) return;
    setzeP(100);
    var offen = 2, gestartet = false;
    function nach(ms, tun) { setTimeout(function () { if (!pGesetzt) tun(); }, ms); }
    function los() {
      if (gestartet) return;
      gestartet = true;
      nach(700, function () { setzeP(0, 'lang'); });
      nach(700 + 1100 + 1500, function () { setzeP(startP(), 'lang'); });
    }
    [fAlt, fNeu].forEach(function (f) {
      f.addEventListener('load', function einmal() { f.removeEventListener('load', einmal); if (--offen === 0) los(); });
    });
    setTimeout(los, 2600); // lädt eine Seite langsam, wartet der Auftakt nicht ewig
  })();

  // Haken für Tests
  window.__demo = {
    state: function () { return { betrieb: zustand.betrieb, ansicht: zustand.ansicht, p: zustand.p, modus: zustand.modus, beruehrt: pGesetzt }; },
    masse: function () { return JSON.parse(JSON.stringify(masse)); },
    setzeP: function (p, gleiten) { waehleP(p, gleiten); },
    ansicht: function (a) { waehleAnsicht(a); },
    betrieb: function (b) { waehleBetrieb(b); },
    probe: function (an) { if (an) probiere(); else zurueckZumVergleich(); }
  };
})();
