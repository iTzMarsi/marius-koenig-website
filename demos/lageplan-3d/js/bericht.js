// Tagesbericht als druckfertige A4-Seiten, aus denselben Zahlen wie das Modell: Kennzahlen, Dichte auf dem Plan,
// Tagesverlauf, meistbesuchte Stände, Engpässe, danach die ganze Standliste. Alles simuliert, so steht es auf jeder Seite.

import { fmtInt, fmtDec, fmtClock } from './util.js';
import { JAM_LIMIT, DENS_Q } from './sim.js';

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const ZEILEN = 44;                         // Stände je Seite in der Standliste

export function berichtDaten(model, day) {
  const S = day.samples, uhr = (t) => fmtClock(model.day.open + t / 3600), n = model.booths.length;
  const staende = model.booths.map((b, i) => ({ id: b.id, name: b.name, area: b.area, besucher: Math.round(day.boothTotal[i]), dwell: Math.round(day.boothDwell[i]), spitze: uhr(S[day.boothPeakK[i]].t), max: Math.round(S[day.boothPeakK[i]].occB[i]), plaetze: b.capacity }));
  // Engpässe: gleicher Ort in aufeinanderfolgenden Fenstern gehört zusammen
  const jams = [];
  for (let k = 1; k < S.length; k++) for (const z of S[k].zones) {
    const alt = jams.find((j) => j.ort === z.near && S[k - 1].t <= j.bis + 1);
    if (alt) { alt.bis = S[k].t; alt.peak = Math.max(alt.peak, z.peak); } else jams.push({ ort: z.near, von: S[k - 1].t, bis: S[k].t, peak: z.peak });
  }
  jams.sort((a, b) => (b.bis - b.von) * b.peak - (a.bis - a.von) * a.peak);
  const letzte = S[S.length - 1];
  return { staende, jams, uhr, eintritte: Math.round(letzte.entries), spitze: Math.round(day.peakInHall), spitzeUm: uhr(S[day.peakK].t), dwell: Math.round(letzte.meanDwellMin), bleiben: Math.round(letzte.meanStayMin), summe: staende.reduce((s, b) => s + b.besucher, 0), n };
}

function planBild(model, nav, day, breite) {
  const s = breite / model.size.w, cv = document.createElement('canvas'); cv.width = breite; cv.height = Math.round(model.size.d * s); const g = cv.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height);
  // höchste Dichte des Tages je Rasterzelle, weich vergrössert
  const mitte = document.createElement('canvas'); mitte.width = nav.W; mitte.height = nav.D; const im = mitte.getContext('2d').createImageData(nav.W, nav.D);
  const mx = new Float32Array(nav.N); for (const q of day.samples) for (let c = 0; c < nav.N; c++) if (q.dens[c] > mx[c]) mx[c] = q.dens[c];
  for (let c = 0; c < nav.N; c++) { const v = Math.min(1, mx[c] / DENS_Q / 1.6), a = v < 0.06 ? 0 : Math.min(1, v * 1.5); im.data[4 * c] = 255 - v * 60; im.data[4 * c + 1] = 176 - v * 130; im.data[4 * c + 2] = 90 - v * 60; im.data[4 * c + 3] = a * 255; }
  mitte.getContext('2d').putImageData(im, 0, 0); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(mitte, 0, 0, nav.W * nav.cs * s, nav.D * nav.cs * s);
  g.strokeStyle = '#27304A'; g.lineWidth = Math.max(1, breite / 900);
  for (const b of model.booths) { for (const r of b.rects) g.strokeRect(r.x * s, r.z * s, r.w * s, r.d * s); const fs = Math.min(b.w, b.d, 9) * 0.3 * s; if (fs > 6) { g.fillStyle = '#27304A'; g.font = `800 ${Math.min(fs, 17 * breite / 900)}px Nunito, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(b.id, (b.x + b.w / 2) * s, (b.z + b.d / 2) * s, b.w * s * 0.9); } }
  g.lineWidth = Math.max(3, breite / 260); g.strokeRect(0, 0, cv.width, cv.height); g.strokeStyle = '#fff';
  for (const q of model.gates) { g.beginPath(); g.moveTo((q.cx - q.tx * q.w / 2) * s, (q.cz - q.tz * q.w / 2) * s); g.lineTo((q.cx + q.tx * q.w / 2) * s, (q.cz + q.tz * q.w / 2) * s); g.stroke(); }
  return cv.toDataURL('image/png');
}

function verlauf(model, day) {
  const W = 640, H = 120, S = day.samples, max = day.peakInHall, T = (model.day.close - model.day.open) * 3600, X = (t) => (t / T * W).toFixed(1), Y = (v) => (H - v / max * (H - 14)).toFixed(1);
  const p = S.map((s) => `${X(s.t)},${Y(s.inHall)}`).join(' '); let rot = '', std = '';
  for (let k = 1; k < S.length; k++) if (S[k].zones.length) rot += `<rect x="${X(S[k - 1].t)}" y="${H - 5}" width="${Math.max(1.5, (S[k].t - S[k - 1].t) / T * W - 1).toFixed(1)}" height="5" fill="#C22F3B"/>`;
  for (let h = Math.ceil(model.day.open); h <= model.day.close; h += 2) std += `<text x="${X((h - model.day.open) * 3600)}" y="${H + 15}" text-anchor="${h === Math.ceil(model.day.open) ? 'start' : h >= model.day.close ? 'end' : 'middle'}">${fmtClock(h)}</text>`;
  return `<svg viewBox="0 0 ${W} ${H + 20}" class="br-verlauf" role="img" aria-label="Besucher in der Halle über den Tag, höchstens ${fmtInt(max)}"><polygon points="0,${H} ${p} ${W},${H}" fill="#E7E9F0"/><polyline points="${p}" fill="none" stroke="#27304A" stroke-width="2"/>${rot}<line x1="0" x2="${W}" y1="${H}" y2="${H}" stroke="#27304A"/>${std}</svg>`;
}

// Baut alle Seiten als HTML. erfunden = Zeile unter jeder Seite
export function berichtSeiten(model, nav, day, erfunden) {
  const d = berichtDaten(model, day), listen = []; for (let i = 0; i < d.staende.length; i += ZEILEN) listen.push(d.staende.slice(i, i + ZEILEN));
  const seiten = 1 + listen.length, top = [...d.staende].sort((a, b) => b.besucher - a.besucher).slice(0, 8), ev = model.event;
  const kopf = (nr) => `<header class="br-kopf"><div><b>${esc(ev?.name || model.title)}</b><span>${ev ? esc(model.title) + ', ' : ''}${esc(ev?.date || 'Beispieltag')}, ${fmtClock(model.day.open)} bis ${fmtClock(model.day.close)} Uhr</span></div><i>Simulierte Daten</i></header>${nr === 1 ? '<h2>Tagesbericht Besucher</h2>' : '<h2>Alle Stände</h2>'}`;
  const fuss = (nr) => `<footer class="br-fuss"><span>${esc(erfunden)}</span><span>Seite ${nr} von ${seiten}</span></footer>`;
  const zeile = (b) => `<tr><td>${esc(b.id)}</td><td>${esc(b.name)}</td><td>${fmtInt(b.area)}</td><td>${fmtInt(b.besucher)}</td><td>${b.dwell} min</td><td>${b.spitze}</td><td>${fmtInt(b.max)} / ${fmtInt(b.plaetze)}</td></tr>`;
  const kopfzeile = '<thead><tr><th scope="col">Nr.</th><th scope="col">Stand</th><th scope="col">m²</th><th scope="col">Besuche</th><th scope="col">Verweildauer</th><th scope="col">Spitze</th><th scope="col">Personen / Plätze</th></tr></thead>';
  const eins = `<article class="br-seite">${kopf(1)}
    <dl class="br-zahlen"><div><dt>Eintritte</dt><dd>${fmtInt(d.eintritte)}</dd></div><div><dt>Meiste Personen zugleich</dt><dd>${fmtInt(d.spitze)} <small>um ${d.spitzeUm}</small></dd></div><div><dt>Aufenthalt in der Halle</dt><dd>${d.bleiben} min</dd></div><div><dt>Verweildauer am Stand</dt><dd>${d.dwell} min</dd></div></dl>
    <figure class="br-plan"><img src="${planBild(model, nav, day, 1100)}" alt="Hallenplan mit der höchsten Dichte des Tages je Stelle"><figcaption>Höchste Dichte des Tages je Stelle, von Gelb (locker) bis Dunkelrot (ab 1.6 Personen pro m²)</figcaption></figure>
    <h3>Personen in der Halle</h3>${verlauf(model, day)}<p class="br-klein">Rot: Viertelstunden mit Engpass (über ${fmtDec(JAM_LIMIT)} Personen pro m² im Gang, Beispielwert)</p>
    <div class="br-zwei"><section><h3>Die acht meistbesuchten Stände</h3><table><thead><tr><th scope="col">Nr.</th><th scope="col">Stand</th><th scope="col">Besuche</th><th scope="col">Spitze</th></tr></thead><tbody>${top.map((b) => `<tr><td>${esc(b.id)}</td><td>${esc(b.name)}</td><td>${fmtInt(b.besucher)}</td><td>${b.spitze}</td></tr>`).join('')}</tbody></table></section>
    <section><h3>Engpässe</h3>${d.jams.length ? `<table><thead><tr><th scope="col">Zeit</th><th scope="col">bei</th><th scope="col">pro m²</th></tr></thead><tbody>${d.jams.slice(0, 8).map((j) => `<tr><td>${d.uhr(j.von)} bis ${d.uhr(j.bis)}</td><td>${esc(j.ort)}</td><td>${fmtDec(j.peak)}</td></tr>`).join('')}</tbody></table>` : '<p>Keine.</p>'}</section></div>${fuss(1)}</article>`;
  return [eins, ...listen.map((l, i) => `<article class="br-seite">${kopf(i + 2)}<table class="br-liste">${kopfzeile}<tbody>${l.map(zeile).join('')}</tbody>${i === listen.length - 1 ? `<tfoot><tr><td></td><td>Alle ${d.n} Stände</td><td>${fmtInt(d.staende.reduce((s, b) => s + b.area, 0))}</td><td>${fmtInt(d.summe)}</td><td></td><td></td><td></td></tr></tfoot>` : ''}</table>${i === listen.length - 1 ? '<p class="br-klein">Besuche: Wer an vier Ständen war, zählt viermal. Für ein Sicherheitskonzept taugt diese Rechnung nicht, sie beruht auf Annahmen.</p>' : ''}${fuss(i + 2)}</article>`)];
}
