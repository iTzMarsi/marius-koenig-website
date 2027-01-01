/* Besuche zählen mit Umami Cloud: ohne Cookies, nur auf marius-koenig.ch, nicht in eingebetteten Demos.
   Eingebunden in index.html und in den sechs Demos. Was gezählt wird, steht im README («Besuche zählen»). */
(() => {
  'use strict';
  const ID = 'eb97823a-8876-413d-994d-90a75db64074', AUS = 'umami.disabled'; /* diesen Schlüssel liest Umami selbst */
  const doc = document;
  const lies = () => { try { return !!localStorage.getItem(AUS); } catch (e) { return false; } };

  /* Knopf im Datenschutzhinweis: eigene Besuche aus- und wieder einschalten */
  const knopf = () => doc.querySelectorAll('[data-zaehlen]').forEach(b => {
    const aus = lies();
    b.querySelector('[data-z="an"]').hidden = aus; b.querySelector('[data-z="aus"]').hidden = !aus;
  });
  doc.addEventListener('click', e => {
    if (!e.target.closest || !e.target.closest('[data-zaehlen]')) return;
    try { if (lies()) localStorage.removeItem(AUS); else localStorage.setItem(AUS, '1'); } catch (x) { /* Speicher gesperrt */ }
    knopf();
  });
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', knopf); else knopf();

  if (!/^(www\.)?marius-koenig\.ch$/.test(location.hostname) || window.top !== window) return;

  /* Vor dem Senden: Jeder Bereich zählt pro Aufruf einmal. Die Herkunft (utm_…) geht nur mit dem ersten Aufruf mit,
     alles andere hinter dem Fragezeichen (etwa Klick-Kennungen von LinkedIn und Instagram) gar nicht. */
  const gesehen = new Set(); let erster = true;
  window.mkZaehler = (typ, p) => {
    if (!p || !p.url) return p;
    const u = new URL(p.url, location.href), utm = new URLSearchParams();
    if (erster) u.searchParams.forEach((w, k) => { if (/^utm_/.test(k)) utm.set(k, w); });
    u.search = utm.toString();
    if (/\/demos\//.test(u.pathname)) u.hash = ''; /* Demos zählen als eine Seite: Eingaben, die dort in der Adresse stehen könnten, gehen nicht mit */
    if (!p.name) {
      const ort = u.pathname + u.hash;
      if (gesehen.has(ort)) return null;
      gesehen.add(ort);
      if (erster) { erster = false; setTimeout(adresse); }
    }
    return Object.assign({}, p, { url: u.toString() });
  };
  /* Danach verschwindet die Herkunft aus der Adresszeile. Sonst trägt sie weiter, wer den Link kopiert. */
  const adresse = () => {
    if (!/[?&]utm_/.test(location.search)) return;
    const q = new URLSearchParams(location.search); [...q.keys()].forEach(k => { if (/^utm_/.test(k)) q.delete(k); });
    const s = q.toString();
    try { history.replaceState(history.state, '', location.pathname + (s ? '?' + s : '') + location.hash); } catch (e) { /* Adresse bleibt stehen */ }
  };

  const wartet = []; /* was gemeldet wird, bevor Umami geladen ist, geht gleich danach hinaus */
  const melde = (name, daten) => { try { if (window.umami) window.umami.track(name, daten); else if (wartet.length < 30) wartet.push([name, daten]); } catch (e) { /* Zähler nicht geladen */ } };
  window.mkMelde = melde; /* für die Führung durch die Stadt (index.html, Abschnitt «Führung») */
  const stelle = el => { const demo = /\/demos\/([^/]+)/.exec(location.pathname), s = el.closest('section[id]'); return demo ? 'demo ' + demo[1] : s ? s.id : 'start'; };
  doc.addEventListener('click', e => {
    const el = e.target.closest && e.target.closest('a[href],[data-copy]'); if (!el) return;
    if (el.hasAttribute('data-copy')) return melde('Adresse kopiert', { wo: stelle(el) });
    if (el.protocol === 'mailto:') return melde('E-Mail geklickt', { wo: stelle(el) });
    if (/^https?:$/.test(el.protocol) && el.hostname !== location.hostname) melde('Link nach aussen', { ziel: el.hostname });
  }, true);

  const s = doc.createElement('script');
  s.src = 'https://cloud.umami.is/script.js'; s.async = true;
  s.setAttribute('data-website-id', ID); s.setAttribute('data-before-send', 'mkZaehler');
  s.addEventListener('load', () => wartet.splice(0).forEach(w => melde(w[0], w[1])));
  doc.head.append(s);
})();
