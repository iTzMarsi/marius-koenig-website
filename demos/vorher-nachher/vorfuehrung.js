/* Vorher und nachher · Vorführung
   Zeigt auf beiden Seiten, wo eine Angabe steht und wie man hinkommt:
     1. Die alte Seite deckt alles zu. Ein Zeiger geht den Weg, den ein Gast gehen muss: am Computer klicken, am Handy zoomen,
        antippen, nochmals zoomen. Ein Licht fällt auf die gesuchte Stelle, ein Satz sagt, was man sieht.
     2. Der Regler deckt die neue Seite auf. Dort liegt das Licht schon richtig. Beim vierten Schritt füllt sich das Formular.
     3. Stehen beide Stellen nebeneinander, bleibt der Regler dazwischen: links vorher, rechts nachher.
   «Vorführen» spielt alle vier Schritte ab. Wer den Regler anfasst, hält alles an, die Lichter bleiben stehen.
   Die Wege sind echt: Die Bühne fragt die Seiten, wo Menüpunkt und Angabe liegen (zeig.js), und klickt dort wirklich hin.

   Für einen neuen Betrieb: in den zwei Seiten data-zeig="…" setzen und hier einen Eintrag schreiben. */
(function () {
  'use strict';
  var VN = window.VN;
  function $(sel) { return document.querySelector(sel); }
  function $$(sel) { return Array.prototype.slice.call(document.querySelectorAll(sel)); }

  /* name: [am Computer, am Handy] · ziel: data-zeig in beiden Seiten · seite: Unterseite der alten Seite, auf der es steht
     vorher: [am Computer, am Handy] · nachher: ebenso, oder ein Satz für beide · spiel: Die neue Seite führt ihr Formular vor */
  var SCHRITTE = {
    gasthaus: [
      { name: ['Telefon', 'Telefon'], ziel: 'telefon',
        vorher: ['Klein im Seitenkopf, zum Abtippen.', 'Zuerst zoomen, dann abtippen.'],
        nachher: ['Bleibt oben stehen, auch beim Scrollen.', 'Ein Tipp, und das Handy wählt.'] },
      { name: ['Öffnungszeiten', 'Zeiten'], ziel: 'zeiten', seite: 'kontakt',
        vorher: ['Erst nach einem Klick auf «Kontakt».', 'Zoomen, «Kontakt» treffen, nochmals zoomen.'],
        nachher: 'Zuoberst steht, ob gerade offen ist, auch an Feiertagen.' },
      { name: ['Mittagsmenü', 'Menü'], ziel: 'menue', seite: 'mittagsmenu',
        vorher: ['Als PDF zum Herunterladen, Stand November 2015.', 'Als PDF, Stand November 2015.'],
        nachher: 'Das nächste Menü steht da, mit Preis.' },
      { name: ['Reservation', 'Reservation'], ziel: 'reservation',
        vorher: ['Nur per Telefon.', 'Nur per Telefon.'],
        nachher: 'Direkt auf der Seite, in drei Schritten.', spiel: true }
    ],
    schreinerei: [
      { name: ['Telefon', 'Telefon'], ziel: 'telefon',
        vorher: ['In der Fusszeile, neben der Faxnummer.', 'Ganz unten, neben der Faxnummer.'],
        nachher: ['Bleibt oben stehen, auch beim Scrollen.', 'Ein Tipp, und das Handy wählt.'] },
      { name: ['Werkstattzeiten', 'Zeiten'], ziel: 'zeiten', seite: 'kontakt',
        vorher: ['Nach einem Klick auf «Kontakt», mitten im Text.', 'Zoomen, «Kontakt» treffen, im Text suchen.'],
        nachher: 'Zuoberst steht, ob die Werkstatt gerade offen ist.' },
      { name: ['Arbeiten', 'Arbeiten'], ziel: 'arbeiten', seite: 'referenzen',
        vorher: ['«Referenzen»: drei kleine Bilder ohne Angaben.', '«Referenzen»: drei kleine Bilder ohne Angaben.'],
        nachher: 'Grosse Fotos, je mit Holzart, Ort und Jahr.', kante: 'unten' },
      { name: ['Offerte', 'Offerte'], ziel: 'offerte',
        vorher: ['Per Telefon oder Fax.', 'Per Telefon oder Fax.'],
        nachher: 'Anfrage mit Holz und Massen, die Zeichnung wächst mit.', spiel: true }
    ],
    physio: [
      { name: ['Telefon', 'Telefon'], ziel: 'telefon',
        vorher: ['Klein im Seitenkopf, zum Abtippen.', 'Zuerst zoomen, dann abtippen.'],
        nachher: ['Bleibt oben stehen, auch beim Scrollen.', 'Ein Tipp, und das Handy wählt.'] },
      { name: ['Öffnungszeiten', 'Zeiten'], ziel: 'zeiten', seite: 'kontakt',
        vorher: ['Erst nach einem Klick auf «Kontakt».', 'Zoomen, «Kontakt» treffen, nochmals zoomen.'],
        nachher: 'Zuoberst steht, ob gerade offen ist, auch in den Ferien.' },
      { name: ['Angebot', 'Angebot'], ziel: 'angebot', seite: 'angebot',
        vorher: ['Eine Liste mit Abkürzungen: MTT, MLD, KPE, PNF.', 'Eine Liste mit Abkürzungen: MTT, MLD, KPE, PNF.'],
        nachher: 'In Alltagssprache: «Rücken und Nacken».' },
      { name: ['Termin', 'Termin'], ziel: 'termin', seite: 'anmeldung',
        vorher: ['Als PDF: ausdrucken, ausfüllen, faxen.', 'Als PDF: ausdrucken, ausfüllen, faxen.'],
        nachher: 'Im Wochenplan ankreuzen, Name und Telefon, fertig.', spiel: true }
    ]
  };

  // Zeiten in Millisekunden
  var ZEIT = { fahrt: 620, tipp: 260, zoom: 720, uebersicht: 300, vorher: 1450, nachher: 1700, spiel: 2600, schluss: 1300 };
  var LUFT = 7; // so viel Rand lässt das Licht um die Stelle

  var el = {
    alt: { rahmen: VN.fAlt, licht: $('#licht-alt'), satz: $('#satz-alt'), rand: $('.rand-alt') },
    neu: { rahmen: VN.fNeu, licht: $('#licht-neu'), satz: $('#satz-neu'), rand: $('.rand-neu') }
  };
  ['alt', 'neu'].forEach(function (a) { el[a].randText = el[a].rand.textContent; });
  var zeiger = $('#zeiger'), zwei = $('#zeiger-zwei'), kFilm = $('#k-film');
  var lauf = 0;         // Nummer des laufenden Ablaufs. Wer eingreift, zählt hoch, und alles Ältere hört auf.
  var aktiv = -1;       // gewählter Schritt
  var film = false;     // läuft «Vorführen»?
  var gespielt = false; // hat die neue Seite ihr Formular vorgeführt? Dann wird sie danach neu geladen.
  var lage = { x: 0, y: 0, s: 1 }; // Ausschnitt der alten Seite: am Handy wird hineingezoomt
  var ABBRUCH = {};

  function schritte() { return SCHRITTE[VN.zustand.betrieb]; }
  function amHandy() { return VN.masse().art !== 'desktop'; }
  function text(eintrag) { return typeof eintrag === 'string' ? eintrag : eintrag[amHandy() ? 1 : 0]; }
  function warte(ms, ich) {
    return new Promise(function (gut, schlecht) { setTimeout(function () { if (ich === lauf) gut(); else schlecht(ABBRUCH); }, ms); });
  }
  function pruef(ich) { if (ich !== lauf) throw ABBRUCH; }

  /* ---------- Licht, Satz, Ausschnitt ---------- */
  function uebersicht() { return { x: 0, y: 0, s: VN.masse().alt.massstab }; }
  function setzeLage(l) {
    lage = l;
    el.alt.rahmen.style.transform = 'translate(' + l.x + 'px,' + l.y + 'px) scale(' + l.s + ')';
    if (el.alt.ort) stelleLicht('alt');
  }
  // Ort in der Seite → Rechteck auf der Bühne, höchstens so gross wie die sichtbare Seite ohne ihren festen Kopf
  function rechteck(art) {
    var m = VN.masse(), o = el[art].ort, l = art === 'alt' ? lage : { x: 0, y: 0, s: m.neu.massstab };
    var kopf = (o.kopf || 0) * l.s;
    var x0 = Math.max(4, l.x + o.x * l.s - LUFT), y0 = Math.max(kopf + 4, l.y + o.y * l.s - LUFT);
    var x1 = Math.min(m.breite - 4, l.x + (o.x + o.b) * l.s + LUFT), y1 = Math.min(m.hoehe - 4, l.y + (o.y + o.h) * l.s + LUFT);
    return { x: x0, y: y0, b: Math.max(8, x1 - x0), h: Math.max(8, y1 - y0) };
  }
  function stelleLicht(art) {
    var r = rechteck(art), s = el[art].licht.style;
    s.left = r.x + 'px'; s.top = r.y + 'px'; s.width = r.b + 'px'; s.height = r.h + 'px';
  }
  function lichtAn(art, ort, satz) {
    el[art].ort = ort;
    if (ort) { stelleLicht(art); el[art].licht.classList.add('an'); }
    el[art].satz.textContent = satz;
    // Der Satz steht unten. Liegt dort das Licht, steht er oben oder, wenn auch das nicht geht, auf der anderen Seite.
    var m = VN.masse(), r = ort && rechteck(art), hoch = el[art].satz.offsetHeight + 20;
    var unten = !!r && r.y + r.h > m.hoehe - hoch - 6, oben = unten && r.y > hoch;
    el[art].satz.classList.toggle('oben', oben);
    el[art].satz.classList.toggle('links', unten && !oben && art === 'neu' && r.x > m.breite * .45 && dazwischen() === null);
    el[art].satz.classList.add('an');
    el[art].rand.textContent = satz; // zwei Handys: derselbe Satz, gross daneben
    el[art].rand.classList.remove('wartet'); el[art].rand.classList.add('sagt');
    weiche();
  }
  // Liegt der Griff auf dem Licht oder auf dem Satz, rückt er in der Höhe ein Stück weg
  function weiche() {
    var schirm = $('#schirm'), m = VN.masse();
    if (m.art === 'zwei') return;
    var belegt = [];
    ['alt', 'neu'].forEach(function (a) {
      if (!el[a].ort) return;
      var r = rechteck(a), s = el[a].satz;
      belegt.push([r.y, r.y + r.h], [s.offsetTop, s.offsetTop + s.offsetHeight]);
    });
    var halb = $('#regler').offsetHeight / 2 + 1, wahl = [m.griff, m.hoehe * .5, m.hoehe * .72, m.hoehe * .3, m.hoehe * .85, m.hoehe * .16, halb + 1];
    var frei = wahl.filter(function (y) { return belegt.every(function (b) { return y + halb <= b[0] || y - halb >= b[1]; }); })[0];
    schirm.classList.add('weicht');
    schirm.style.setProperty('--griff-hoehe', Math.round(frei === undefined ? m.griff : frei) + 'px');
  }
  function lichterAus() {
    ['alt', 'neu'].forEach(function (a) {
      el[a].licht.classList.remove('an'); el[a].satz.classList.remove('an'); el[a].ort = null;
      el[a].rand.classList.remove('sagt', 'wartet');
      if (aktiv < 0) el[a].rand.textContent = el[a].randText; else el[a].rand.classList.add('wartet');
    });
    zeiger.classList.remove('an', 'tippt'); zwei.classList.remove('an');
    $('#schirm').style.setProperty('--griff-hoehe', VN.masse().griff + 'px');
  }

  // Fährt den Ausschnitt der alten Seite. jeBild(e) läuft mit (für die zwei Finger), e geht von 0 bis 1.
  function fahre(ziel, dauer, ich, jeBild) {
    var von = lage, start = null;
    return new Promise(function (gut, schlecht) {
      function bild(t) {
        if (ich !== lauf) { schlecht(ABBRUCH); return; }
        if (start === null) start = t;
        var x = Math.min(1, (t - start) / dauer), e = x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
        setzeLage({ x: von.x + (ziel.x - von.x) * e, y: von.y + (ziel.y - von.y) * e, s: von.s + (ziel.s - von.s) * e });
        if (jeBild) jeBild(e);
        if (x < 1) requestAnimationFrame(bild); else gut();
      }
      requestAnimationFrame(bild);
    });
  }
  // Ausschnitt, in dem die Stelle lesbar in der Mitte steht
  function nahe(ort) {
    var m = VN.masse(), fit = m.alt.massstab, s = Math.max(fit * 1.5, Math.min(1.4, m.breite * .84 / (ort.b + 24)));
    var x = m.breite / 2 - (ort.x + ort.b / 2) * s, y = m.hoehe * .4 - (ort.y + ort.h / 2) * s;
    return { x: Math.min(0, Math.max(m.breite - m.alt.breite * s, x)), y: Math.min(0, Math.max(m.hoehe - m.alt.hoehe * s, y)), s: s };
  }

  /* ---------- Zeiger ---------- */
  function mitte(ort, l) { return { x: l.x + (ort.x + ort.b / 2) * l.s, y: l.y + (ort.y + ort.h / 2) * l.s }; }
  function setzeZeiger(z, x, y) { z.style.transform = 'translate(' + x + 'px,' + y + 'px)'; }
  async function klicke(ort, ich) { // am Computer: hinfahren, klicken
    var m = VN.masse(), p = mitte(ort, lage);
    zeiger.classList.remove('finger');
    zeiger.style.transition = '';
    setzeZeiger(zeiger, m.breite * .5, m.hoehe * .72);
    zeiger.classList.add('an');
    await warte(140, ich);
    zeiger.style.transition = 'opacity .18s ease, transform ' + ZEIT.fahrt + 'ms cubic-bezier(.45, 0, .2, 1)';
    setzeZeiger(zeiger, p.x, p.y);
    await warte(ZEIT.fahrt + 60, ich);
    await tippe(ich);
  }
  async function tippe(ich) {
    zeiger.classList.remove('tippt'); void zeiger.offsetWidth; zeiger.classList.add('tippt');
    await warte(ZEIT.tipp, ich);
  }
  async function zoome(ort, ich) { // am Handy: zwei Finger ziehen die Seite auf
    var ziel = nahe(ort), von = mitte(ort, lage), nach = mitte(ort, ziel);
    zeiger.classList.add('finger'); zwei.classList.add('finger');
    zeiger.style.transition = zwei.style.transition = 'opacity .18s ease';
    function finger(e) {
      var x = von.x + (nach.x - von.x) * e, y = von.y + (nach.y - von.y) * e, a = 15 + 52 * e;
      setzeZeiger(zeiger, x + a, y - a * .8); setzeZeiger(zwei, x - a, y + a * .8);
    }
    finger(0);
    zeiger.classList.add('an'); zwei.classList.add('an');
    await warte(180, ich);
    await fahre(ziel, ZEIT.zoom, ich, finger);
    zeiger.classList.remove('an'); zwei.classList.remove('an');
    await warte(160, ich);
  }

  /* ---------- Ein Schritt ---------- */
  // Passt eine Stellung, in der beide Lichter zu sehen sind? Nur am Computer, wenn sie nebeneinander liegen.
  function dazwischen() {
    if (VN.masse().art !== 'desktop' || !el.alt.ort || !el.neu.ort) return null;
    var a = rechteck('alt'), n = rechteck('neu'), luft = n.x - (a.x + a.b);
    return luft > 36 ? (a.x + a.b + luft / 2) / VN.masse().breite * 100 : null;
  }

  async function zeigeAlt(s, ich) {
    var handy = amHandy();
    if (s.seite) {
      var weg = await VN.frage(VN.fAlt, { tu: 'link', seite: s.seite });
      pruef(ich);
      if (weg) {
        if (handy) {
          await zoome(weg, ich);
          var p = mitte(weg, lage);
          setzeZeiger(zeiger, p.x, p.y); zeiger.classList.add('an');
          await warte(200, ich);
          await tippe(ich);
        } else await klicke(weg, ich);
      }
      await VN.frage(VN.fAlt, { tu: 'gehe', seite: s.seite });
      pruef(ich);
      if (handy) { // Eine neue Seite öffnet das Handy wieder klein: Der Gast muss nochmals zoomen
        zeiger.classList.remove('an');
        await fahre(uebersicht(), ZEIT.uebersicht, ich);
        await warte(120, ich);
      } else await warte(160, ich);
    }
    var ort = await VN.frage(VN.fAlt, { tu: 'zeige', ziel: s.ziel, weich: !handy });
    pruef(ich);
    if (ort && ort.rollt && !handy) await warte(480, ich);
    if (handy && ort) await zoome(ort, ich);
    zeiger.classList.remove('an');
    lichtAn('alt', ort, text(s.vorher));
  }
  async function zeigeNeu(s, ich, weich) {
    var ort = await VN.frage(VN.fNeu, { tu: 'zeige', ziel: s.ziel, kante: s.kante, weich: weich });
    pruef(ich);
    if (weich) await warte(ort && ort.rollt ? 520 : 0, ich);
    lichtAn('neu', ort, text(s.nachher));
  }
  function spiele(s) {
    if (!s.spiel) return 0;
    gespielt = true;
    VN.frage(VN.fNeu, { tu: 'spiele', ziel: s.ziel });
    return ZEIT.spiel;
  }

  async function fuehreVor(i, ich) {
    var s = schritte()[i], nebeneinander = VN.masse().art === 'zwei';
    aktiv = i;
    zeigeKnoepfe();
    $('#fuehrung-ansage').textContent = s.name[0] + '. Vorher: ' + text(s.vorher) + ' Nachher: ' + text(s.nachher);
    lichterAus();

    if (VN.wenigBewegung) { // ohne Fahrten: gleich beide Stellen beleuchten
      await stelleBeide(s, ich);
      return;
    }
    if (nebeneinander) { // zwei Handys: Rechts steht die Antwort schon da, während links noch gezoomt wird
      await Promise.all([VN.frage(VN.fAlt, { tu: 'anfang' }), fahre(uebersicht(), lage.s > uebersicht().s ? ZEIT.uebersicht : 1, ich)]);
      pruef(ich);
      await Promise.all([
        zeigeAlt(s, ich),
        warte(350, ich).then(function () { return zeigeNeu(s, ich, true); }).then(function () { return warte(500 + spiele(s), ich); })
      ]);
      await warte(ZEIT.vorher, ich);
      return;
    }
    if (VN.gezeigt() < 99) { VN.setzeP(100, true); await warte(500, ich); }
    await Promise.all([VN.frage(VN.fAlt, { tu: 'anfang' }), fahre(uebersicht(), lage.s > uebersicht().s ? ZEIT.uebersicht : 1, ich)]);
    pruef(ich);
    await zeigeAlt(s, ich);
    await Promise.all([warte(ZEIT.vorher, ich), zeigeNeu(s, ich)]); // die neue Seite stellt sich ein, solange sie verdeckt ist
    VN.setzeP(0, 'lang');
    await warte(1150, ich);
    await warte(spiele(s) || ZEIT.nachher, ich);
    var p = dazwischen();
    if (p !== null) { VN.setzeP(p, 'mittel'); await warte(850 + (film ? ZEIT.schluss : 0), ich); }
  }
  async function stelleBeide(s, ich) {
    await VN.frage(VN.fAlt, { tu: 'gehe', seite: s.seite || 'home' });
    var antwort = await Promise.all([VN.frage(VN.fAlt, { tu: 'zeige', ziel: s.ziel }), VN.frage(VN.fNeu, { tu: 'zeige', ziel: s.ziel, kante: s.kante })]);
    pruef(ich);
    setzeLage(amHandy() && antwort[0] ? nahe(antwort[0]) : uebersicht());
    lichtAn('alt', antwort[0], text(s.vorher));
    lichtAn('neu', antwort[1], text(s.nachher));
    var p = dazwischen();
    if (VN.masse().art !== 'zwei') VN.setzeP(p === null ? 0 : p);
  }

  function fange(fehler) { if (fehler !== ABBRUCH) throw fehler; } // abgebrochen ist kein Fehler

  function starteSchritt(i) {
    if (aktiv === i && !film) { aus(); return; } // nochmals auf denselben Knopf: aus
    VN.beruehre();
    film = false;
    fuehreVor(i, ++lauf).catch(fange);
  }
  async function spieleAlles() {
    VN.beruehre();
    film = true;
    var ich = ++lauf;
    for (var i = 0; i < schritte().length; i++) {
      await fuehreVor(i, ich);
      await warte(VN.wenigBewegung ? 3200 : 250, ich);
    }
    // Schluss: die neue Seite ganz, dann zurück zum Vergleich
    aktiv = -1; zeigeKnoepfe();
    lichterAus();
    if (VN.masse().art !== 'zwei' && !VN.wenigBewegung) { VN.setzeP(0, true); await warte(700 + ZEIT.schluss, ich); }
    aus();
  }

  /* ---------- Knöpfe ---------- */
  function zeigeKnoepfe() {
    $$('.schritt').forEach(function (k) { k.setAttribute('aria-pressed', String(+k.getAttribute('data-schritt') === aktiv)); });
    kFilm.setAttribute('aria-pressed', String(film));
    $('#k-film-wort').textContent = film ? 'Anhalten' : 'Vorführen';
  }
  $$('.schritt').forEach(function (k) {
    k.addEventListener('click', function () { starteSchritt(+k.getAttribute('data-schritt')); });
  });
  kFilm.addEventListener('click', function () { if (film) eingriff(); else spieleAlles().catch(fange); });

  // «zeigen» in der Tabelle: zur Bühne rollen und dort vorführen (nicht «Zurück zum Beispiel», das nur gleich aussieht)
  $$('.zeig[data-schritt], .zeig[data-zu]').forEach(function (k) {
    k.addEventListener('click', function () {
      var oben = $('.wahl').getBoundingClientRect().top + window.pageYOffset - ($('.mkr-top') ? $('.mkr-top').offsetHeight : 0) - 6;
      var weit = Math.abs(window.pageYOffset - oben) > 40;
      window.scrollTo({ top: Math.max(0, oben), behavior: VN.wenigBewegung ? 'auto' : 'smooth' });
      if (k.getAttribute('data-zu')) { VN.beruehre(); VN.waehleAnsicht(k.getAttribute('data-zu')); return; }
      var i = +k.getAttribute('data-schritt'), ich = ++lauf;
      film = false; aktiv = -1;
      warte(weit && !VN.wenigBewegung ? 600 : 0, ich).then(function () { return fuehreVor(i, ich); }).catch(fange);
      $('.schritt[data-schritt="' + i + '"]').focus({ preventScroll: true });
    });
  });

  /* ---------- Schluss und Eingriffe von aussen ---------- */
  // Jemand fasst den Regler an: anhalten, die Lichter bleiben. So lässt sich zwischen beiden Stellen hin- und herziehen.
  function eingriff() {
    lauf++;
    film = false;
    zeiger.classList.remove('an'); zwei.classList.remove('an');
    zeigeKnoepfe();
  }
  // Zurück zum ruhigen Vergleich. still: ohne Fahrt (Betrieb wechselt, Grösse ändert sich)
  function aus(still) {
    if (aktiv < 0 && !film) return;
    var ich = ++lauf;
    $('#schirm').classList.remove('weicht');
    film = false; aktiv = -1;
    lichterAus();
    zeigeKnoepfe();
    $('#fuehrung-ansage').textContent = '';
    VN.frage(VN.fAlt, { tu: 'anfang' });
    if (gespielt && still !== true) VN.ladeNeu(); else VN.frage(VN.fNeu, { tu: 'anfang' });
    gespielt = false;
    if (still === true || VN.wenigBewegung) setzeLage(uebersicht());
    else fahre(uebersicht(), ZEIT.uebersicht, ich).catch(fange);
    if (VN.masse().art !== 'zwei') VN.setzeP(VN.startP(), still !== true);
  }

  VN.eingriff = eingriff;
  VN.aus = aus;
  VN.geordnet = function () { // neue Grössen: Der Ausschnitt gilt nicht mehr
    lage = uebersicht();
    if (aktiv >= 0) aus(true);
  };
  VN.neuerBetrieb = function () {
    lage = uebersicht();
    $$('.schritt').forEach(function (k, i) {
      var n = schritte()[i].name;
      k.textContent = '';
      ['lang', 'kurz'].forEach(function (klasse, j) {
        var s = document.createElement('span');
        s.className = klasse; s.textContent = n[j];
        if (j) s.setAttribute('aria-hidden', 'true');
        k.appendChild(s);
      });
    });
    zeigeKnoepfe();
  };
  VN.neuerBetrieb();

  // Haken für Tests: Schritt vorführen, Zustand lesen, Zeiten stauchen
  window.__demo.vor = {
    schritt: function (i) { aktiv = -1; starteSchritt(i); },
    film: function () { return spieleAlles().catch(fange); },
    aus: aus, eingriff: eingriff, zeit: ZEIT,
    stand: function () {
      return { aktiv: aktiv, film: film, lage: lage, p: VN.gezeigt(),
               alt: el.alt.ort && rechteck('alt'), neu: el.neu.ort && rechteck('neu'), saetze: [el.alt.satz.textContent, el.neu.satz.textContent] };
    }
  };
})();
