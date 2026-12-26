// Werkblatt: drei Seiten A4 zum Ausdrucken, alles aus derselben Konstruktion wie 3D-Bild und Richtpreis.
// Seite 1 Anfrage mit Bild und Richtpreis, Seite 2 Teile mit Nummern, Seite 3 Plan im Massstab.

import { REGELN } from './konstruktion.js';
import { chf } from './preisliste.js';

const e = (s) => String(s).replace(/[&<>"]/g, (z) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[z]));
const m2 = (x) => (Math.round(x * 100 + 1e-6) / 100).toFixed(2); // wie in der Stückliste

function kopf(titel, d, seite) {
  return `<header class="bl-kopf"><svg viewBox="0 0 40 40" aria-hidden="true"><path d="M5 30 20 9l15 21" fill="none" stroke="#1F3D2F" stroke-width="3.4" stroke-linejoin="round" stroke-linecap="round"/><path d="M12.5 30 20 19.5 27.5 30" fill="none" stroke="#C98F55" stroke-width="3.4" stroke-linejoin="round" stroke-linecap="round"/></svg>
    <p><strong>Firstwald Holzbau</strong><br>9999 Musterwil · 071 000 00 00 · hallo@beispiel.ch</p><p class="bl-datum">Musterwil, ${e(d.datum)}</p></header>
    <h4>${titel}</h4>${seite === 1 ? '' : `<p class="bl-unter">${e(d.betreff)} · ${e(d.kontakt.name || 'ohne Namen')}</p>`}`;
}
const fuss = (n) => `<footer class="bl-fuss"><span>Demo: erfundener Betrieb, Beispielwerte. Keine Offerte.</span><span>Seite ${n} von 3</span></footer>`;

// ---------- Plan: Ansicht von vorne, Schnitt von der Seite, Aufsicht ----------
function plan(k, c) {
  const W = k.W, D = k.D, R = REGELN, us = R.ueberstandSeite, s = k.sparren;
  const zA = k.zHinten - s.hintenExtra, zE = k.zVorne + k.p / 2 + R.ueberstandSparren;
  // 1:50, solange beide Ansichten nebeneinander auf das Blatt passen, sonst 1:75
  const massstab = (W + 2 * us + zE - Math.min(0, zA)) * 20 <= 158 ? 50 : 75;
  const f = 1000 / massstab; // Meter in Millimeter auf dem Papier
  const oben = k.H + k.steigung + k.bh - R.einkerbung + s.h + 0.12;
  const z = [];
  const L = (x1, y1, x2, y2, art = 'k') => z.push(`<line class="${art}" x1="${x1.toFixed(2)}" y1="${y1.toFixed(2)}" x2="${x2.toFixed(2)}" y2="${y2.toFixed(2)}"/>`);
  const P = (p, art) => z.push(`<polygon class="${art}" points="${p.map((q) => q.map((v) => v.toFixed(2)).join()).join(' ')}"/>`);
  const Q = (x, y, b, h, art) => P([[x, y], [x + b, y], [x + b, y + h], [x, y + h]], art);
  const T = (x, y, t, art = '', dreh = 0) => z.push(`<text class="${art}" x="${x.toFixed(2)}" y="${y.toFixed(2)}"${dreh ? ` transform="rotate(${dreh} ${x.toFixed(2)} ${y.toFixed(2)})"` : ''}>${t}</text>`);
  // Masskette: punkte in Papier-mm, werte in m
  const kette = (punkte, y, quer, werte) => {
    const G = (a, b, c2, d, art) => (quer ? L(b, a, d, c2, art) : L(a, b, c2, d, art));
    G(punkte[0] - 1.5, y, punkte[punkte.length - 1] + 1.5, y, 'd');
    punkte.forEach((p) => { G(p, y - 1.8, p, y + 1.8, 'd'); G(p - 0.9, quer ? y - 0.9 : y + 0.9, p + 0.9, quer ? y + 0.9 : y - 0.9, 'kk'); });
    for (let i = 0; i < punkte.length - 1; i++) {
      if (werte[i] == null) continue;
      const mitte = (punkte[i] + punkte[i + 1]) / 2, w = m2(werte[i]);
      if (Math.abs(punkte[i + 1] - punkte[i]) < 5.6) continue;
      if (quer) T(y - 1, mitte, w, 'z', -90); else T(mitte, y - 1, w, 'z');
    }
  };
  const xL = 14, y0 = 14 + oben * f, xM = xL + (W / 2 + us) * f; // Boden der Ansichten, Mitte der Vorderansicht
  const X = (x) => xM + x * f, Y = (y) => y0 - y * f;

  // Vorderansicht
  T(xL, 5, 'Ansicht von vorne', 'titel');
  L(X(-W / 2 - us) - 3, y0, X(W / 2 + us) + 3, y0, 'boden');
  for (const x of k.pfostenX) { Q(X(x - k.p / 2), Y(k.H), k.p * f, (k.H - R.pfostenfuss) * f, 'holz'); Q(X(x - 0.025), Y(R.pfostenfuss), 0.05 * f, R.pfostenfuss * f, 'stahl'); }
  const kb = R.kopfband, bq = kb.querschnitt * Math.SQRT2;
  for (const b of k.kopfbaender) {
    if (b.ebene !== 'x' || b.z !== k.zVorne) continue;
    const a = b.x + (b.richtung * k.p) / 2, r = b.richtung, o = b.yOben;
    P([[X(a), Y(o - b.schenkel)], [X(a), Y(o - b.schenkel + bq)], [X(a + r * (b.schenkel - bq)), Y(o)], [X(a + r * b.schenkel), Y(o)]], 'holz');
  }
  Q(X(-W / 2 - us), Y(k.H + k.bh), k.pfetteLaenge * f, k.bh * f, 'holz');
  for (const x of s.x) Q(X(x - s.b / 2), Y(k.H + k.bh - R.einkerbung + s.h), s.b * f, s.h * f, 'holz');
  if (c.dach !== 'offen') Q(X(-k.dachBreite / 2), Y(k.H + k.bh - R.einkerbung + s.h + 0.05), k.dachBreite * f, 0.05 * f, 'dach');
  kette([X(-W / 2), X(W / 2)], y0 + 13, false, [W]);
  const achsen = k.pfostenX.map(X);
  kette(achsen, y0 + 7, false, k.pfostenX.slice(1).map((x, i) => x - k.pfostenX[i]));
  const hTotal = k.H + k.bh - R.einkerbung + s.h;
  kette([Y(k.H), Y(0)].sort((a, b) => a - b), xL - 5, true, [k.H]);

  // Seitenansicht (Schnitt), Haus links
  const xS = X(W / 2 + us) + 14, S = (q) => xS + (q - Math.min(0, zA)) * f;
  T(S(0), 5, 'Ansicht von der Seite', 'titel');
  if (!k.frei) { Q(S(0) - 4, Y(oben + 0.05), 4, (oben + 0.05) * f, 'mauer'); }
  L(S(Math.min(0, zA)) - 4, y0, S(zE) + 3, y0, 'boden');
  for (const r of k.reihen) {
    Q(S(r.z - k.p / 2), Y(r.yUnten), k.p * f, (r.yUnten - R.pfostenfuss) * f, 'holz');
    Q(S(r.z - 0.025), Y(R.pfostenfuss), 0.05 * f, R.pfostenfuss * f, 'stahl');
  }
  const hb = k.frei ? k.bw : R.wandpfetteBreite, dachY = (q) => k.H + k.steigung + k.bh - R.einkerbung - Math.tan(k.neigung) * (q - k.zHinten);
  P([[S(zA), Y(dachY(zA))], [S(zE - 0.12), Y(dachY(zE - 0.12))], [S(zE), Y(dachY(zE) + s.h)], [S(zA), Y(dachY(zA) + s.h)]], 'holz');
  if (c.dach !== 'offen') P([[S(zA), Y(dachY(zA) + s.h)], [S(zE), Y(dachY(zE) + s.h)], [S(zE), Y(dachY(zE) + s.h + 0.05)], [S(zA), Y(dachY(zA) + s.h + 0.05)]], 'dach');
  Q(S(k.zVorne - k.bw / 2), Y(k.H + k.bh), k.bw * f, k.bh * f, 'schnitt');
  Q(S(k.zHinten - hb / 2), Y(k.H + k.steigung + k.bh), hb * f, k.bh * f, 'schnitt');
  kette([S(0), S(D)], y0 + 7, false, [D]);
  kette([Y(hTotal), Y(k.H), Y(0)], S(zE) + 6, true, [hTotal - k.H, k.H]);

  // Aufsicht
  const yA = y0 + 33, A = (q) => yA + (q - Math.min(0, zA)) * f;
  T(xL, yA - 6, 'Von oben: Pfetten und Sparren', 'titel');
  if (!k.frei) Q(X(-W / 2 - us) - 3, A(0) - 4, k.pfetteLaenge * f + 6, 4, 'mauer');
  Q(X(-W / 2 - us), A(k.zVorne - k.bw / 2), k.pfetteLaenge * f, k.bw * f, 'holz');
  Q(X(-W / 2 - us), A(k.zHinten - hb / 2), k.pfetteLaenge * f, hb * f, 'holz');
  for (const x of s.x) Q(X(x - s.b / 2), A(zA), s.b * f, (zE - zA) * f, 'holz');
  for (const r of k.reihen) for (const x of k.pfostenX) Q(X(x - k.p / 2), A(r.z - k.p / 2), k.p * f, k.p * f, 'verdeckt');
  // gleiche Abstände: einmal beschriftet statt in jedem Feld gerundet
  kette(s.x.map(X), A(zE) + 7, false, s.x.slice(1).map(() => null));
  T(xM, A(zE) + 4.6, `${s.n - 1} × ${s.abstand.toFixed(3)} = ${m2(s.abstand * (s.n - 1))}`, 'z');
  kette([X(-W / 2 - us), X(W / 2 + us)], A(zE) + 13, false, [k.pfetteLaenge]);
  kette([A(zA), A(zE)], xL - 5, true, [zE - zA]);

  // Angaben zum Plan
  const xI = xS, zeile = (i, a, b) => { T(xI, yA + i * 5.4, a, 'i'); T(xI + 27, yA + i * 5.4, b, 'w'); };
  zeile(0, 'Massstab', `1:${massstab} auf A4`);
  zeile(1, 'Masse', 'in Metern');
  zeile(2, 'Pfosten', `${Math.round(k.p * 1000) / 10}/${Math.round(k.p * 1000) / 10} cm, ${k.nPfosten} Stück`);
  zeile(3, 'Pfette', `${Math.round(k.bw * 1000) / 10}/${Math.round(k.bh * 1000) / 10} cm`);
  zeile(4, 'Sparren', `${Math.round(s.b * 1000) / 10}/${Math.round(s.h * 1000) / 10} cm, ${s.n} Stück`);
  zeile(5, 'Gefälle', k.neigung ? `${R.dachneigungGrad[c.dach]}°` : 'keines');
  // Massstabsbalken: 1 Meter, abwechselnd gefüllt
  const yB = yA + 40;
  for (let i = 0; i < 4; i++) Q(xI + i * 0.25 * f, yB, 0.25 * f, 1.6, i % 2 ? 'leer' : 'voll');
  T(xI, yB + 5.4, '0', 'z0');
  T(xI + f, yB + 5.4, '1 m', 'z');
  return { svg: `<svg class="bl-plan" viewBox="0 0 198 ${Math.max(A(zE) + 18, yB + 8).toFixed(0)}" role="img" aria-label="Plan der Pergola im Massstab 1 zu ${massstab}: von vorne, von der Seite und von oben">${z.join('')}</svg>`, massstab };
}

// d: { k, c, liste, rechnung, mwst, kontakt, datum, betreff, eckdaten, bilder: { uebersicht, teile } }
export function fuelleBlaetter(ziel, d) {
  const { rechnung: r } = d;
  const paar = ([a, b]) => `<dt>${e(a)}</dt><dd>${e(b)}</dd>`;
  let gruppe = '';
  const posten = r.posten.map((p) => {
    const g = p.gruppe === gruppe ? '' : `<tr class="bl-gruppe"><th colspan="4">${e(p.gruppe)}</th></tr>`;
    gruppe = p.gruppe;
    return `${g}<tr><td>${p.pos.length ? (p.pos.length > 1 ? `${p.pos[0]}–${p.pos[p.pos.length - 1]}` : p.pos[0]) : ''}</td><td>${e(p.titel)}</td><td>${e(p.detail)}</td><td>${chf(p.betrag, 2).slice(4)}</td></tr>`;
  }).join('');
  const teile = d.liste.map((t) => `<tr><td>${t.pos}</td><td>${e(t.name)}${t.einfach ? ` <small>(${e(t.einfach)})</small>` : ''}</td><td>${t.anzahl}</td><td>${e(t.querschnitt)}</td><td>${t.laenge == null ? '' : m2(t.laenge)}</td></tr>`).join('');
  const P = plan(d.k, d.c);
  const voll = r.posten.length > 11; // viele Posten: engere Zeilen und Abstände, damit das Total über der Fusszeile bleibt
  // Eine lange Bemerkung hat vorne neben dem Bild keinen Platz: Dort steht der Anfang, ganz steht sie unten auf Seite 2
  const bem = (d.kontakt.bemerkung || '').trim(), lang = bem.length > (voll ? 84 : 116);
  const anfang = lang ? `${bem.slice(0, voll ? 56 : 88).replace(/\s+\S*$/, '')} … (ganz auf Seite 2)` : bem;
  const kontaktListe = d.kontaktListe.map(([a, b]) => [a, a === 'Bemerkung' && lang ? anfang : b]);
  const seite = (n, name, inhalt) => `<div class="bogen"><article class="blatt${n === 1 && voll ? ' voll' : ''}" aria-label="Seite ${n}: ${name}">${inhalt}${fuss(n)}</article></div>`;
  ziel.innerHTML =
    seite(1, 'Anfrage', `${kopf(e(d.betreff), d, 1)}
      <div class="bl-zwei"><div><h5>Kontakt</h5><dl>${kontaktListe.map(paar).join('')}</dl><h5>Auswahl</h5><dl>${d.eckdaten.map(paar).join('')}</dl></div>
      <canvas data-bild="uebersicht" width="1200" height="900" role="img" aria-label="Die gewählte Pergola mit Massen"></canvas></div>
      <h5>Richtpreis, den der Kunde gesehen hat</h5>
      <table class="bl-tab bl-preis${voll ? ' eng' : ''}"><thead><tr><th>Nr.</th><th>Posten</th><th>Menge und Ansatz</th><th>CHF</th></tr></thead><tbody>${posten}</tbody>
      <tfoot><tr><td></td><td colspan="2">Zwischensumme ohne MWST</td><td>${chf(r.netto, 2).slice(4)}</td></tr><tr><td></td><td colspan="2">MWST ${e(d.mwst)}</td><td>${chf(r.mwst, 2).slice(4)}</td></tr><tr class="bl-summe"><td></td><td colspan="2">Richtpreis inkl. MWST, auf CHF 10 gerundet</td><td>${chf(r.total, 2).slice(4)}</td></tr></tfoot></table>`) +
    seite(2, 'Teile', `${kopf('Teile und Zuschnitt', d, 2)}
      <canvas data-bild="teile"${d.liste.length > 12 ? ' class="klein"' : ''} width="1488" height="930" role="img" aria-label="Pergola in Teile zerlegt, mit den Nummern der Stückliste"></canvas>
      <table class="bl-tab bl-teile${d.liste.length > 12 ? ' eng' : ''}"><thead><tr><th>Nr.</th><th>Bauteil</th><th>Stück</th><th>Querschnitt</th><th>Länge m</th></tr></thead><tbody>${teile}</tbody></table>
      <p class="bl-hinweis">Querschnitte sind Richtwerte aus dem Konfigurator. Die Statik ist nicht gerechnet.</p>${lang ? `<h5>Bemerkung</h5><p class="bl-bemerkung">${e(bem)}</p>` : ''}`) +
    seite(3, 'Plan', `${kopf(`Plan 1:${P.massstab}`, d, 3)}${P.svg}<p class="bl-hinweis">Vor dem Zuschnitt am Bau nachmessen. Die Statik ist nicht gerechnet.</p>`);
  legeBilder(ziel, d.bilder);
}
export function legeBilder(ziel, bilder) {
  for (const c of ziel.querySelectorAll('canvas[data-bild]')) {
    const b = bilder[c.dataset.bild];
    c.classList.toggle('leer', !b);
    if (!b) continue;
    // Bild füllt den Rahmen, die Mitte bleibt stehen
    const f = Math.max(c.width / b.width, c.height / b.height), w = c.width / f, h = c.height / f;
    c.getContext('2d').drawImage(b, (b.width - w) / 2, (b.height - h) / 2, w, h, 0, 0, c.width, c.height);
  }
}
