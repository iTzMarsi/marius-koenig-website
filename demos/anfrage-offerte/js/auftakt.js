// auftakt.js
// Das Bild im Auftakt: E-Mail und Richtofferte ganz, mit farbigen Fäden dazwischen. Dazu das Haus mit den
// Bürofenstern am Zeit-Rechner und die kleinen Szenen weiter unten, die sich zeichnen, sobald man sie sieht.
// Ohne Bewegung (prefers-reduced-motion) steht alles sofort fertig da.

import { auftaktBild, FAEDEN } from './ansichten.js';

const $ = (s, w = document) => w.querySelector(s);
const $$ = (s, w = document) => Array.from(w.querySelectorAll(s));
const ruhig = window.matchMedia('(prefers-reduced-motion: reduce)');
const bild = $('#auftakt-bild');
const zwischen = (x, min, max) => Math.min(max, Math.max(min, x));

let paare = [];        // je Faden: { feld, von (Element), nach (Element), g (Gruppe im SVG), teil }
let timer = [];
let wache = null;      // beobachtet die Grösse von E-Mail und Blatt

export function zeichneAuftaktBild(b, m) {
  timer.forEach(clearTimeout); timer = [];
  bild.innerHTML = auftaktBild(b, m);
  const marken = $$('.ab-text .m', bild), gruppen = $$('.fd', bild);
  paare = FAEDEN.map((f, i) => {
    const von = f.karte ? $(`.ab-karte[data-f="${f.feld}"]`, bild) : marken[f.von];
    const nach = markiere($(`.ab-blatt ${f.nach}`, bild), f.feld);
    if (!von || !nach) { gruppen[i].remove(); return null; }
    return { ...f, von, nach, g: gruppen[i] };
  }).filter(Boolean);
  // Stellen ohne eigenen Faden (zum Beispiel die Telefonnummer) leuchten mit dem Rest ihrer Farbe auf.
  richteAus();
}

// Die Stelle auf dem Blatt bekommt denselben Leuchtstift wie die Stelle in der E-Mail.
function markiere(el, feld) {
  if (!el) return null;
  if (el.querySelector(':scope > mark')) return el.querySelector(':scope > mark'); // zwei Fäden, eine Stelle
  const mark = document.createElement('mark');
  mark.className = `m m-${feld} an`;
  mark.dataset.f = feld;
  const bis = Array.from(el.childNodes).find((n) => n.nodeType === 1 && /^(BR|SPAN)$/.test(n.tagName) && !n.dataset.w && !n.classList.contains('c-mal'));
  const teile = Array.from(el.childNodes);
  const ende = bis ? teile.indexOf(bis) : teile.length;
  const los = teile.slice(0, ende).filter((n) => !(n.nodeType === 1 && n.classList.contains('c-mal')));
  el.insertBefore(mark, los[0]);
  los.forEach((n) => mark.append(n));
  return mark;
}

// ---------- Grösse und Fäden ----------

export function richteAus() {
  if (!bild.firstElementChild || !bild.clientWidth) return;
  const w = document.documentElement.clientWidth, h = document.documentElement.clientHeight;
  const reihe = w >= 600;                      // E-Mail und Blatt nebeneinander, sonst untereinander
  const links = $('.ab-links', bild);
  let s;
  if (reihe) {
    const luecke = w >= 1180 ? 92 : zwischen(bild.clientWidth * 0.1, 48, 130);
    const frei = bild.clientWidth - links.offsetWidth - luecke;
    // Hoch genug, dass das ganze Blatt mit Kopfzeile ins Fenster passt, aber nie kleiner als die E-Mail daneben.
    s = Math.min(frei / 794, zwischen((h - 64 - 92) / 1123, (links.offsetHeight - 8) / 1123, 0.56));
  } else {
    s = zwischen(bild.clientWidth * 0.68, 180, 300) / 794;
  }
  bild.style.setProperty('--s', s.toFixed(4));
  zieheFaeden(reihe);
  // Ändert sich danach noch etwas an der Grösse (Schrift lädt nach, Übergang läuft aus), ziehen die Fäden mit.
  wache?.disconnect();
  if ('ResizeObserver' in window) { wache = new ResizeObserver(() => zieheFaeden(reihe)); [bild, $('.ab-mail', bild), $('.ab-blatt .mini', bild)].forEach((e) => wache.observe(e)); }
}

function zieheFaeden(reihe) {
  const k = bild.getBoundingClientRect();
  const mail = $('.ab-mail', bild).getBoundingClientRect(), blatt = $('.ab-blatt .mini', bild).getBoundingClientRect();
  const mitte = (el) => { const r = el.getClientRects(); const e = r[r.length - 1] || el.getBoundingClientRect(); return e.top + e.height / 2 - k.top; };
  const hoehe = 9, abstand = hoehe + 2;
  // Reiter am Rand dürfen sich nicht überdecken. Liegen mehrere auf einer Höhe, rücken sie nach oben und unten auseinander.
  const ruecke = (punkte, unten) => {
    punkte.sort((a, b) => a.y - b.y);
    for (let lauf = 0; lauf < 40; lauf++) {
      for (let i = 1; i < punkte.length; i++) {
        const fehlt = abstand - (punkte[i].y - punkte[i - 1].y);
        if (fehlt > 0) { punkte[i].y += fehlt / 2; punkte[i - 1].y -= fehlt / 2; }
      }
    }
    punkte.forEach((p) => { p.y = Math.min(p.y, unten); });
  };
  const a = paare.map((p) => ({ p, y: mitte(p.von), x: (p.karte ? p.von.getBoundingClientRect() : mail).right - k.left }));
  const b = paare.map((p) => ({ p, y: mitte(p.nach) }));
  ruecke(a, k.height); ruecke(b, blatt.bottom - k.top - 8);
  const bx = (reihe ? blatt.left : blatt.right) - k.left;
  const rang = new Map(a.map((q, i) => [q.p, i]));
  paare.forEach((p) => {
    const p1 = a.find((q) => q.p === p), p2 = b.find((q) => q.p === p);
    const l = 9;                               // so weit steht der Reiter vor
    const x1 = p1.x + l;
    let d, x2;
    if (reihe) {
      x2 = bx - l;
      const c = (x2 - x1) * 0.55;
      d = `M${x1} ${p1.y}C${x1 + c} ${p1.y} ${x2 - c} ${p2.y} ${x2} ${p2.y}`;
    } else {
      // Am Handy laufen die Fäden rechts am Rand hinunter, der oberste aussen.
      x2 = bx + l;
      const aussen = Math.min(k.width - 2, x1 + 30 - rang.get(p) * 3.4), r = 16;
      d = `M${x1} ${p1.y}H${aussen - r}Q${aussen} ${p1.y} ${aussen} ${p1.y + r}V${p2.y - r}Q${aussen} ${p2.y} ${aussen - r} ${p2.y}H${x2}`;
    }
    $('path', p.g).setAttribute('d', d);
    const reiter = (el, x, y) => { el.setAttribute('x', x); el.setAttribute('y', y - hoehe / 2); el.setAttribute('width', l + 1); el.setAttribute('height', hoehe); el.setAttribute('rx', 2.5); };
    reiter($('.fd-a', p.g), p1.x - 1, p1.y);
    reiter($('.fd-b', p.g), reihe ? x2 : bx - 1, p2.y);
  });
}

// ---------- Auftritt: Stelle markieren, Faden ziehen, Teil des Blatts erscheint ----------

export function spieleAuftakt() {
  if (ruhig.matches) return;
  timer.forEach(clearTimeout); timer = [];
  bild.classList.add('ohne-uebergang');
  $$('.m, .fd, .ab-karte', bild).forEach((e) => e.classList.remove('an'));
  $$('.ab-blatt [data-a]', bild).forEach((e) => { if (e.dataset.a !== '1') e.classList.add('vor'); });
  void bild.offsetWidth;
  bild.classList.remove('ohne-uebergang');
  let t = 550;
  const um = (ms, tun) => timer.push(setTimeout(tun, ms));
  paare.forEach((p) => {
    um(t, () => { p.von.classList.add('an'); });
    um(t + 160, () => p.g.classList.add('an'));
    um(t + 560, () => {
      if (p.teil) $$(`.ab-blatt [data-a="${p.teil}"]`, bild).forEach((e) => e.classList.remove('vor'));
      p.nach.classList.add('an');
    });
    t += 430;
  });
  um(t + 300, alles);
}
function alles() {
  $$('.m, .fd, .ab-karte', bild).forEach((e) => e.classList.add('an'));
  $$('.vor', bild).forEach((e) => e.classList.remove('vor'));
}

// Zeiger auf einer Farbe: nur dieser Faden bleibt stark.
function hebeHervor(feld) {
  bild.classList.toggle('hat-wahl', !!feld);
  $$('[data-f]', bild).forEach((e) => e.classList.toggle('gemeint', e.dataset.f === feld));
}

// oeffne(was) zeigt «mail» oder «blatt» in der grossen Ansicht.
export function verdrahteAuftakt(oeffne) {
  bild.addEventListener('click', (e) => {
    const ziel = e.target.closest('[data-oeffne]');
    if (ziel) oeffne(ziel.dataset.oeffne, ziel);
  });
  bild.addEventListener('pointerover', (e) => { if (e.pointerType !== 'touch') hebeHervor(e.target.closest('[data-f]')?.dataset.f); });
  bild.addEventListener('pointerleave', () => hebeHervor(null));
  window.addEventListener('resize', richteAus);
  if (document.fonts) document.fonts.ready.then(richteAus);
}

// ---------- Zeit-Rechner: ein Fenster ist ein Stück Büroarbeit, hell heisst, da sitzt noch jemand ----------

const EINHEITEN = [[2, 'einem Abend zu 2 Stunden', 'Abend', 'Abende'], [8, 'einem Arbeitstag zu 8 Stunden', 'Arbeitstag', 'Arbeitstage'], [40, 'einer Arbeitswoche zu 40 Stunden', 'Arbeitswoche', 'Arbeitswochen']];
let hausWar = false;   // hat man das Haus schon gesehen? Vorher brennt überall Licht

export function zeichneHaus(heuteMin, neuMin) {
  const stdHeute = heuteMin * 46 / 60, stdNeu = neuMin * 46 / 60, viel = Math.max(stdHeute, stdNeu);
  const [std, was, eins, mehr] = EINHEITEN.find(([x]) => viel / x <= 96) || EINHEITEN[2];
  const heute = Math.max(1, Math.round(stdHeute / std)), bleibt = Math.max(1, Math.round(stdNeu / std));
  const alle = Math.max(heute, bleibt), wand = $('#haus-fenster');
  const spalten = alle <= 12 ? 4 : alle <= 30 ? 6 : alle <= 60 ? 10 : 12;
  const voll = Math.ceil(alle / spalten) * spalten;
  wand.style.setProperty('--spalten', spalten);
  if (wand.childElementCount !== voll || Number(wand.dataset.alle) !== alle) {
    wand.dataset.alle = alle;
    // Welche Fenster hell bleiben, ist gestreut, aber bei jedem Aufruf gleich.
    const folge = Array.from({ length: alle }, (_, i) => i).sort((a, b) => ((a * 7919 + 13) % 97) - ((b * 7919 + 13) % 97) || a - b);
    const rang = new Map(folge.map((i, r) => [i, r]));
    wand.innerHTML = Array.from({ length: voll }, (_, i) => (i < alle ? `<i data-r="${rang.get(i)}" style="--w:${(rang.get(i) * 1200 / alle).toFixed(0)}ms"></i>` : '<i class="leer"></i>')).join('');
    void wand.offsetWidth;
  }
  $$('i[data-r]', wand).forEach((e) => e.classList.toggle('dunkel', (hausWar || ruhig.matches) && Number(e.dataset.r) >= bleibt));
  const zahl = (n) => `${n} ${n === 1 ? eins : mehr}`;
  $('#haus-text').textContent = `Jedes Fenster entspricht ${was}. `
    + (bleibt < heute ? `Heute sind es ${zahl(heute)} im Jahr, mit Vorbereitung ${bleibt === 1 ? 'bleibt' : 'bleiben'} ${zahl(bleibt)}.` : 'Mit diesen Zahlen geht kein Licht früher aus.');
}

export function beobachte(neuZeichnen) {
  const haus = $('#haus'), szenen = $$('.sz');
  if (!('IntersectionObserver' in window) || ruhig.matches) { hausWar = true; szenen.forEach((e) => e.classList.add('da')); neuZeichnen(); return; }
  const wache = new IntersectionObserver((liste) => liste.forEach((x) => {
    if (!x.isIntersecting) return;
    wache.unobserve(x.target);
    if (x.target === haus) { hausWar = true; setTimeout(neuZeichnen, 350); } else x.target.classList.add('da');
  }), { threshold: 0.45 });
  [haus, ...szenen].forEach((e) => wache.observe(e));
}
