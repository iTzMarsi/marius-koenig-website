/* Vorher und nachher · Gegenstück in den sechs Betriebsseiten
   Läuft nur im Vergleichsrahmen (iframe mit name="vn-…"). Allein geöffnet lädt keine Seite diese Datei.

   Die Bühne fragt per Nachricht, wo etwas steht, die Seite antwortet mit dem Ort in ihren eigenen Pixeln. Das geht auch
   dort, wo Bühne und Seite einander nicht lesen dürfen (Sandbox). Die Seite kennt nur diese Befehle:
     link   { seite }        Ort des Menüpunkts, der zur Unterseite führt (alte Seite)
     gehe   { seite }        Unterseite zeigen (alte Seite)
     zeige  { ziel, kante, weich }  nur so weit rollen, dass das Ziel gut zu sehen ist, dann sein Ort
     spiele { ziel }         neue Seite: das Formular ein Stück weit selbst ausfüllen
     anfang                  zurück zum Seitenanfang
     probe  { an }           Ausprobieren: Die Seite zeigt ihre eigene Bildlaufleiste
     name   { name, ort, farbe }  Name, Ort und Farbe für diese Ansicht ersetzen (Feld «Für deinen Betrieb»), leer: zurück zum Original
   Von sich aus meldet die Seite nur zweierlei: «bereit» und die Taste Escape. */
(function () {
  'use strict';
  var buehne = window.parent, wurzel = document.documentElement, stil = null;
  if (buehne === window) return;

  function sende(daten) { daten.vn = 1; buehne.postMessage(daten, '*'); }
  function sichtbar(el) { return !!el && el.getClientRects().length > 0; }
  function finde(ziel) { // das erste sichtbare Element mit diesem Namen (am Handy ist es oft ein anderes als am Computer)
    var alle = document.querySelectorAll('[data-zeig~="' + ziel + '"]');
    for (var i = 0; i < alle.length; i++) if (sichtbar(alle[i])) return alle[i];
    return null;
  }
  function ort(el) {
    if (!sichtbar(el)) return null;
    var r = el.getBoundingClientRect();
    if (el.tagName !== 'UL') return { x: r.left, y: r.top, b: r.width, h: r.height };
    // Eine Liste ist so breit wie ihre Spalte. Gemeint ist nur der Text, samt den Punkten davor.
    var text = document.createRange();
    text.selectNodeContents(el);
    var t = text.getBoundingClientRect();
    return { x: t.left - 16, y: t.top, b: t.width + 16, h: t.height };
  }
  function sofort(tun) { // ohne weiches Rollen: Während der Vorführung ist die Seite gerade verdeckt
    var alt = wurzel.style.scrollBehavior;
    wurzel.style.scrollBehavior = 'auto';
    tun();
    wurzel.style.scrollBehavior = alt;
  }

  var tu = {
    link: function (d) { return ort(document.querySelector('#nav a[href="#' + d.seite + '"], #menu a[href="#' + d.seite + '"]')); },
    gehe: function (d) {
      // Nicht über den Anker: Ein Sprung im Rahmen würde auch die Seite aussen verschieben und einen Eintrag im Verlauf anlegen.
      // Darum zeigt hier eine Klasse die Unterseite, mit derselben Wirkung wie der Klick auf den Menüpunkt.
      var ziel = document.getElementById(d.seite || 'home'), seiten = document.querySelectorAll('.seite');
      if (!ziel || !seiten.length) return null;
      if (!stil) {
        stil = document.createElement('style');
        stil.textContent = '.zeig-seiten .seite{display:none!important}.zeig-seiten .seite.zeig-da{display:block!important}';
        document.head.appendChild(stil);
      }
      for (var i = 0; i < seiten.length; i++) seiten[i].classList.toggle('zeig-da', seiten[i] === ziel);
      wurzel.classList.toggle('zeig-seiten', ziel.id !== 'home');
      return true;
    },
    zeige: function (d) {
      var el = finde(d.ziel), kopf = document.querySelector('.kopf');
      if (!el) return null;
      var oben = kopf ? kopf.offsetHeight : 0, r = ort(el);
      var y = r.y + window.pageYOffset, platz = window.innerHeight - oben, fest = !!(kopf && kopf.contains(el)), ziel = 0;
      // Schon am Seitenanfang ganz zu sehen (mit Platz für den Satz darunter)? Dann bleibt die Seite dort stehen.
      if (!fest && !(y >= oben && y + r.h <= window.innerHeight - 70)) {
        ziel = r.h > platz - 60
          ? (d.kante === 'unten' ? y + r.h - window.innerHeight + 24 : y - oben - 18)
          : y - oben - (platz - r.h) * .4;
      }
      ziel = Math.max(0, Math.min(ziel, wurzel.scrollHeight - window.innerHeight));
      var weg = ziel - window.pageYOffset;
      if (Math.abs(weg) > 1) {
        if (d.weich) window.scrollTo({ top: ziel, behavior: 'smooth' });
        else sofort(function () { window.scrollTo(0, ziel); });
      }
      return { x: r.x, y: fest ? r.y : y - ziel, b: r.b, h: r.h, kopf: fest ? 0 : oben, rollt: Math.abs(weg) > 1 };
    },
    spiele: function (d) { if (window.__seite && window.__seite.spiele) window.__seite.spiele(d.ziel); return true; },
    anfang: function () {
      if (document.getElementById('home')) tu.gehe({ seite: 'home' });
      sofort(function () { window.scrollTo(0, 0); });
      return true;
    },
    probe: function (d) { wurzel.classList.toggle('ausprobieren', !!d.an); return true; },
    name: function (d) { setzeName(d.name || '', d.ort || ''); setzeFarbe(d.farbe || ''); return true; }
  };

  /* ---------- Name und Ort des Betriebs ersetzen ----------
     Am <html> steht, wie der Betrieb und der Ort im Original heissen. Ersetzt wird in allen Texten der Seite.
     Wo ein ganzer Satz am erfundenen Betrieb hängt, steht der neue Wortlaut im Element: data-statt="{name} in {ort}." */
  var originale = null; // texte: [Knoten, Text], elemente: [Element, Inhalt], merkmale: [Element, Attribut, Text]
  var MERKMALE = ['aria-label', 'alt', 'data-ort'];
  function setzeName(name, ort) {
    var alt = wurzel.getAttribute('data-name'), altOrt = wurzel.getAttribute('data-ort');
    if (!alt) return;
    if (!originale) {
      originale = { texte: [], elemente: [], merkmale: [] };
      var felder = document.querySelectorAll('[data-statt]');
      for (var i = 0; i < felder.length; i++) originale.elemente.push([felder[i], felder[i].innerHTML]);
      var lauf = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      while (lauf.nextNode()) {
        var n = lauf.currentNode, wo = n.parentElement;
        if (!wo || wo.closest('script, style, .demo-hinweis, [data-statt]')) continue;
        if (betrifft(n.nodeValue)) originale.texte.push([n, n.nodeValue]);
      }
      MERKMALE.forEach(function (m) {
        Array.prototype.forEach.call(document.body.querySelectorAll('[' + m + ']'), function (el) {
          if (betrifft(el.getAttribute(m))) originale.merkmale.push([el, m, el.getAttribute(m)]);
        });
      });
    }
    function betrifft(t) { return t.indexOf(altOrt) >= 0 || t.toUpperCase().indexOf(alt.toUpperCase()) >= 0; }
    function neu(t) {
      if (name) t = t.split(alt).join(name).split(alt.toUpperCase()).join(name.toUpperCase());
      if (ort) t = t.replace(/9999[ \u00a0]/g, '').split(altOrt).join(ort); // die erfundene Postleitzahl fällt weg
      return t;
    }
    originale.texte.forEach(function (o) { o[0].nodeValue = neu(o[1]); });
    originale.merkmale.forEach(function (o) { o[0].setAttribute(o[1], neu(o[2])); });
    originale.elemente.forEach(function (o) {
      o[0].classList.toggle('eigen', !!name);
      if (!name) { o[0].innerHTML = o[1]; return; }
      var satz = o[0].getAttribute('data-statt'), wo = ort || altOrt;
      if (name.toLowerCase().indexOf(wo.toLowerCase()) >= 0) satz = satz.replace('{name} in {ort}', '{name}'); // «Gasthaus Sternen Amriswil» steht nicht noch «in Amriswil»
      o[0].textContent = satz.split('{name}').join(name).split('{ort}').join(wo);
    });
    passeMarkeEin();
  }
  // Die Farbe wirkt nur auf den neuen Seiten: In ihrem stil.css steht unter html.farbig, was sie färbt
  function setzeFarbe(farbe) {
    var gut = /^#[0-9a-f]{6}$/i.test(farbe);
    wurzel.classList.toggle('farbig', gut);
    if (gut) wurzel.style.setProperty('--eigen', farbe); else wurzel.style.removeProperty('--eigen');
  }
  // Ein langer Name in der Kopfzeile wird so weit kleiner, bis er auf zwei Zeilen steht (neue Seiten)
  function passeMarkeEin() {
    var m = document.querySelector('.marke-name');
    if (!m) return;
    m.style.fontSize = '';
    if (!m.classList.contains('eigen')) return;
    for (var g = parseFloat(getComputedStyle(m).fontSize); g > 12.5; g -= .5) {
      if (m.offsetHeight < 2.6 * parseFloat(getComputedStyle(m).lineHeight)) break;
      m.style.fontSize = (g - .5) + 'px';
    }
  }
  window.addEventListener('resize', passeMarkeEin);

  window.addEventListener('message', function (e) {
    var d = e.data;
    if (e.source !== buehne || !d || d.vn !== 1 || !tu.hasOwnProperty(d.tu)) return;
    sende({ sagt: 'antwort', nr: d.nr, wert: tu[d.tu](d) });
  });

  // Escape gehört zuerst der Seite (Menü oder Fenster schliessen). Hat sie nichts offen, geht die Taste an die Bühne.
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && !document.querySelector('dialog[open], [aria-expanded="true"]')) sende({ sagt: 'escape' });
  }, true);

  sende({ sagt: 'bereit' });
})();
