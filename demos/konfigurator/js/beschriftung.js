// Beschriftung der 3D-Bilder: Schilder an den Masslinien und Nummern an den Bauteilen (Ansicht «Teile»).
// Auf der Bühne sind es HTML-Elemente über dem Bild, in Zusammenfassung, E-Mail und Werkblatt werden sie ins Bild gemalt.
// Beide Wege benutzen dieselbe Anordnung.

const mitte = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });

// Schilder so auf ihre Linie setzen, dass sie sich nicht überdecken.
// Eine Linie, die fast auf einen Punkt schrumpft (Höhe in der Ansicht von oben), bekommt kein Schild.
// sperren: Rechtecke von Bedienknöpfen { x, y, b, h } (Mitte und halbe Grösse)
function ordneSchilder(masse, projiziere, b, h, sperren = []) {
  const belegt = [];
  return masse.map((m) => {
    const p = projiziere(m.a), q = projiziere(m.b);
    if (p.vorn === false || q.vorn === false || Math.hypot(p.x - q.x, p.y - q.y) < 24) return { ...m, zeigen: false };
    let wahl = 0.5, bester = -Infinity;
    for (const t of [0.5, 0.34, 0.66, 0.2, 0.8, 0.08, 0.92]) {
      const o = mitte(p, q, t);
      let frei = 1e9;
      for (const r of belegt) frei = Math.min(frei, Math.max(Math.abs(o.x - r.x) - b, Math.abs(o.y - r.y) - h));
      for (const s of sperren) frei = Math.min(frei, Math.max(Math.abs(o.x - s.x) - s.b - b / 2, Math.abs(o.y - s.y) - s.h - h / 2));
      if (frei > bester) { bester = frei; wahl = t; }
      if (frei >= 0) break;
    }
    const o = mitte(p, q, wahl);
    if (bester < -4) return { ...m, zeigen: false }; // kein freier Platz: lieber weglassen als überdecken
    belegt.push(o);
    return { ...m, ...o, zeigen: true };
  });
}

// Nummern links und rechts in zwei Spalten, mit Linien zu den Bauteilen. feld: { links, rechts, oben, unten } in Pixeln
function ordneNummern(liste, anker, projiziere, feld, abstand) {
  const punkte = liste.filter((t) => anker[t.teil]).map((t) => ({ ...t, ...projiziere(anker[t.teil]) }));
  punkte.sort((a, b) => a.x - b.x);
  const halb = Math.ceil(punkte.length / 2);
  const spalten = [punkte.slice(0, halb), punkte.slice(halb)];
  spalten.forEach((sp, seite) => {
    sp.sort((a, b) => a.y - b.y);
    const eng = Math.min(abstand, (feld.unten - feld.oben) / Math.max(1, sp.length - 1));
    let y = -Infinity;
    for (const p of sp) { p.ny = Math.max(feld.oben, p.y, y + eng); y = p.ny; }
    let rest = feld.unten;
    for (let i = sp.length - 1; i >= 0; i--) { sp[i].ny = Math.min(sp[i].ny, rest); rest = sp[i].ny - eng; }
    for (const p of sp) { p.nx = seite ? feld.rechts : feld.links; p.seite = seite; }
  });
  const alle = spalten.flat();
  alle.eng = Math.min(abstand, ...spalten.map((sp) => (feld.unten - feld.oben) / Math.max(1, sp.length - 1)));
  return alle;
}

export const reinerText = (s) => s.replace(/\u00AD/g, '');

// ---------- Auf der Bühne ----------
// Ab dieser Fensterbreite stehen die Namen neben den Nummern und die Zoom-Knöpfe oben (dieselbe Grenze wie in style.css)
const BREIT = matchMedia('(min-width: 1000px)');
export function erstelleBeschriftung(szene, buehne, { waehle }) {
  const schilder = buehne.querySelector('#schilder'), lage = buehne.querySelector('#nummern');
  const linien = lage.querySelector('svg');
  const els = new Map();
  let liste = [], gewaehlt = null, schluessel = '';

  function setzeListe(neu) {
    liste = neu;
    const key = neu.map((t) => `${t.pos}${t.teil}`).join();
    if (key === schluessel) return;
    schluessel = key;
    const fokus = document.activeElement && lage.contains(document.activeElement) ? document.activeElement.dataset.teil : null;
    lage.querySelectorAll('button').forEach((b) => b.remove());
    linien.replaceChildren();
    for (const t of neu) {
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.teil = t.teil;
      const n = document.createElement('b'), s = document.createElement('span');
      n.textContent = t.pos;
      s.textContent = reinerText(t.name).split(/, | \(| Alu/)[0];
      b.append(n, s);
      b.setAttribute('aria-pressed', 'false');
      b.addEventListener('click', () => waehle(gewaehlt && gewaehlt.length === 1 && gewaehlt[0] === t.teil ? null : [t.teil]));
      lage.append(b);
      const l = document.createElementNS('http://www.w3.org/2000/svg', 'path'), k = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      k.setAttribute('r', '3');
      linien.append(l, k);
      if (fokus === t.teil) b.focus({ preventScroll: true });
    }
  }
  // Wo die Leisten liegen: Dort sitzt kein Schild
  function knoepfe() {
    const b = buehne.getBoundingClientRect();
    return [...buehne.querySelectorAll('.b-leiste > .schalter')].map((x) => {
      const r = x.getBoundingClientRect();
      return { x: (r.left + r.right) / 2 - b.left, y: (r.top + r.bottom) / 2 - b.top, b: r.width / 2, h: r.height / 2 };
    });
  }
  function zeige() {
    const w = buehne.clientWidth, h = buehne.clientHeight, m = szene.marken();
    const masseAn = szene.masseSichtbar;
    schilder.hidden = !masseAn;
    if (masseAn) {
      for (const s of ordneSchilder(m.masse, szene.projiziere, 66, 26, knoepfe())) {
        if (!els.has(s.name)) { const e = document.createElement('span'); schilder.append(e); els.set(s.name, e); }
        const e = els.get(s.name), an = s.zeigen && !(s.name === 'hoehe' && szene.blickVonOben);
        e.style.display = an ? '' : 'none';
        if (!an) continue;
        if (e.textContent !== s.text) e.textContent = s.text;
        e.style.transform = `translate(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px) translate(-50%, -50%)`;
      }
    }
    const an = szene.zerlegt;
    lage.hidden = !an;
    if (!an) return;
    lage.style.opacity = szene.uebergang > 0.6 ? 1 : 0;
    // Nur Nummern, wo die Namen keinen Platz haben: am Handy, am Tablet und auf einer schmalen Bühne neben den Optionen
    const schmal = w < 620 || !BREIT.matches, stil = getComputedStyle(buehne);
    lage.classList.toggle('kurz', schmal);
    const oben = parseFloat(stil.getPropertyValue('--nr-oben')) || 58, unten = (parseFloat(stil.getPropertyValue('--frei-unten')) || 0) + 58;
    const feld = { links: schmal ? 24 : 18, rechts: w - (!schmal ? 18 : BREIT.matches ? 24 : 80), oben: oben + 18, unten: h - unten - 18 };
    const pfade = linien.children;
    const knopf = new Map([...lage.querySelectorAll('button')].map((b, i) => [b.dataset.teil, [b, i]]));
    const alle = ordneNummern(liste, m.teile, szene.projiziere, feld, schmal ? 38 : 46);
    lage.style.setProperty('--nr-g', `${Math.round(Math.max(22, Math.min(36, alle.eng - 2)))}px`); // wenig Platz: kleinere Nummern
    for (const p of alle) {
      const [b, i] = knopf.get(p.teil);
      b.style.transform = `translate(${p.nx.toFixed(1)}px, ${p.ny.toFixed(1)}px) translate(${schmal ? '-50%' : p.seite ? '-100%' : '0'}, -50%)`;
      const breite = schmal ? 16 : b.offsetWidth;
      const x = p.nx + (p.seite ? -breite : breite);
      pfade[i * 2].setAttribute('d', `M${x.toFixed(1)} ${p.ny.toFixed(1)}L${p.x.toFixed(1)} ${p.y.toFixed(1)}`);
      pfade[i * 2 + 1].setAttribute('cx', p.x.toFixed(1));
      pfade[i * 2 + 1].setAttribute('cy', p.y.toFixed(1));
      const an2 = !gewaehlt || gewaehlt.includes(p.teil);
      for (const e of [b, pfade[i * 2], pfade[i * 2 + 1]]) e.classList.toggle('blass', !an2);
      b.setAttribute('aria-pressed', String(!!gewaehlt && gewaehlt.includes(p.teil)));
    }
  }
  return { setzeListe, zeige, markiere(teile) { gewaehlt = teile; if (!lage.hidden) zeige(); } };
}

// ---------- Ins Bild gemalt ----------
export function maleMasse(canvas, projiziere, masse) {
  const g = canvas.getContext('2d'), px = canvas.width / 46;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `800 ${px}px Nunito, system-ui, sans-serif`;
  for (const s of ordneSchilder(masse, projiziere, px * 4.6, px * 1.8)) {
    if (!s.zeigen) continue;
    g.fillStyle = '#fff';
    g.beginPath();
    g.roundRect(s.x - px * 2.2, s.y - px * 0.85, px * 4.4, px * 1.7, px * 0.35);
    g.fill();
    g.fillStyle = '#18241D';
    g.fillText(s.text, s.x, s.y + px * 0.06);
  }
}
export function maleNummern(canvas, projiziere, anker, liste) {
  const g = canvas.getContext('2d'), w = canvas.width, h = canvas.height, r = w / 62;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `800 ${r * 1.15}px Nunito, system-ui, sans-serif`;
  g.lineWidth = w / 900;
  g.strokeStyle = '#18241D';
  const alle = ordneNummern(liste, anker, projiziere, { links: w * 0.06, rechts: w * 0.94, oben: h * 0.08, unten: h * 0.92 }, r * 2.6);
  for (const p of alle) {
    g.beginPath();
    g.moveTo(p.nx, p.ny);
    g.lineTo(p.x, p.y);
    g.stroke();
    g.fillStyle = '#18241D';
    g.beginPath();
    g.arc(p.x, p.y, r * 0.22, 0, 7);
    g.fill();
  }
  for (const p of alle) {
    g.beginPath();
    g.arc(p.nx, p.ny, r, 0, 7);
    g.fillStyle = '#fff';
    g.fill();
    g.stroke();
    g.fillStyle = '#18241D';
    g.fillText(String(p.pos), p.nx, p.ny + r * 0.06);
  }
}
