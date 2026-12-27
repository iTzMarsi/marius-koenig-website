// Oberfläche: Kapiteltext, Leiste, Suche, Standkarte, Lichtlinie, Etiketten, dazu die Bedienung im Block «Ausbau».
// Dieses Modul kennt nur das DOM. Was ein Klick bewirkt, entscheidet main.js über die Rückrufe in «on».

import { fmtInt, fmtDec, fmtClock, clamp } from './util.js';
import { KIND_LABEL } from './hall.js';
import { JAM_LIMIT } from './sim.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
export const CHAPTERS = [null, 'Plan', 'Aufbau', 'Stand finden', 'Infos am Stand', 'Dein Stand'];
const N = CHAPTERS.length - 1, HEAT_BIS = 1.6;
const falte = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

const EINSTIEG = ['Dein Lageplan als 3D-Karte.', 'Aus deinem Plan baue ich eine Karte, in der Besucher jeden Stand finden. Was zu einem Stand gehört, steht direkt in der Karte. Für Messen, Märkte, Eventlocations, Einkaufszentren und Areale.'];
const TEXTE = [null, EINSTIEG, EINSTIEG,
  ['Jeder findet seinen Stand', 'Name oder Nummer eintippen, und der Weg vom nächsten Tor erscheint.'],
  ['Infos direkt am Stand', 'Tippe auf einen Stand: Wer ist dort, was gibt es, was läuft heute? Die Angaben kommen aus der Standliste.'],
  ['Und so sieht dein Name aus', '']];

export function createUI(on) {
  const stage = $('stage'), el = {};
  for (const id of ['capStep', 'capTitle', 'capText', 'caption', 'counters', 'cntBooths', 'cntGates', 'cntArea', 'zahlen', 'zUhr', 'zHalle', 'zJam', 'zJamBox', 'layers', 'legend', 'timebar', 'finder', 'finderBox', 'finderList', 'walk', 'dayRange', 'dayTime', 'dayCurve', 'dayScale', 'dayPlay', 'berichtAuf', 'rail', 'railKnopf', 'railName', 'railFill', 'prev', 'next', 'play', 'playText', 'suchen', 'free', 'card', 'cardWalk', 'final', 'freeHint', 'freeDone', 'labels', 'hallNote', 'spar', 'linie', 'planbild', 'standForm', 'standName', 'bericht', 'brSeiten', 'brDruck', 'brZu', 'brHinweis', 'dock', 'holKarte', 'holAusbau', 'ausbau']) el[id] = $(id);
  el.canvas = $('scene');
  const platz = { karte: $('platzKarte'), ausbau: $('platzAusbau') };
  let chapter = 1, sortiert = [], frei = false;

  // ---- Kapitel-Leiste ----
  const railItems = [];
  for (let c = 1; c <= N; c++) {
    const li = document.createElement('li'), b = document.createElement('button');
    b.type = 'button'; b.innerHTML = `<span class="bar"><i></i></span><span class="name">${c} ${CHAPTERS[c]}</span>`; b.setAttribute('aria-label', `${c} ${CHAPTERS[c]}`);
    b.addEventListener('click', () => { leiste(false); on.goto(c); });
    li.appendChild(b); el.rail.appendChild(li); railItems.push({ li, b, fill: b.querySelector('i') });
  }
  const leiste = (auf) => { el.dock.classList.toggle('offen', auf); el.railKnopf.setAttribute('aria-expanded', String(auf)); };
  el.railKnopf.addEventListener('click', () => leiste(!el.dock.classList.contains('offen')));
  document.addEventListener('pointerdown', (e) => { if (!el.dock.contains(e.target)) leiste(false); if (!el.finderBox.contains(e.target)) liste(false); });
  el.prev.addEventListener('click', () => on.prev()); el.next.addEventListener('click', () => on.next());
  el.play.addEventListener('click', () => on.play()); el.suchen.addEventListener('click', () => on.suchen());
  el.free.addEventListener('click', () => on.free(true)); el.freeDone.addEventListener('click', () => on.free(false));
  $('cardClose').addEventListener('click', () => { on.select(-1); if (stage.dataset.ort === 'karte' && !frei) el.play.focus({ preventScroll: true }); });
  el.cardWalk.addEventListener('click', () => on.walk()); el.walk.addEventListener('click', () => on.walk());
  el.spar.addEventListener('click', () => on.spar(el.spar.getAttribute('aria-pressed') !== 'true'));
  // Sprung innerhalb der Seite: ohne Verweis mit #, damit im Verlauf des Browsers kein Eintrag entsteht
  document.querySelectorAll('[data-zu]').forEach((b) => b.addEventListener('click', () => { const z = $(b.dataset.zu), ruhig = matchMedia('(prefers-reduced-motion: reduce)').matches; z.scrollIntoView({ behavior: ruhig ? 'auto' : 'smooth', block: 'start' }); z.querySelector('h2')?.focus({ preventScroll: true }); }));

  // ---- Block «Ausbau» ----
  const chips = {};
  el.layers.querySelectorAll('.chip').forEach((b) => { chips[b.dataset.layer] = b; b.addEventListener('click', () => on.layer(b.dataset.layer, b.getAttribute('aria-pressed') !== 'true')); });
  el.dayRange.addEventListener('input', () => on.time(+el.dayRange.value / 60)); el.dayPlay.addEventListener('click', () => on.dayPlay());
  el.berichtAuf.addEventListener('click', () => on.bericht(true));
  for (const k of ['karte', 'ausbau']) platz[k].querySelector('.platz-hol').addEventListener('click', () => on.platz(k));

  // ---- Standsuche: eigenes Suchfeld mit Trefferliste (Pfeiltasten, Eingabe, Escape) ----
  let treffer = [], aktiv = -1;
  function liste(auf) { el.finderList.hidden = !auf; el.finder.setAttribute('aria-expanded', String(auf)); if (!auf) { aktiv = -1; el.finder.removeAttribute('aria-activedescendant'); } }
  function suchen(text) {
    const q = falte(text.trim());
    treffer = !q ? sortiert.slice(0, 6) : sortiert.map((b) => { const n = falte(b.name), i = falte(b.id); const p = n.startsWith(q) || i.startsWith(q) ? 0 : n.split(/[\s-]+/).some((w) => w.startsWith(q)) ? 1 : n.includes(q) || i.includes(q) || i.replace('-', '').includes(q) ? 2 : falte(b.info.join(' ')).includes(q) ? 3 : 9; return { b, p }; }).filter((x) => x.p < 9).sort((a, b) => a.p - b.p).slice(0, 6).map((x) => x.b);
    aktiv = treffer.length ? 0 : -1; zeigeTreffer();
  }
  function zeigeTreffer() {
    el.finderList.innerHTML = treffer.length ? treffer.map((b, i) => `<li role="option" id="treffer${i}" data-i="${b.index}" aria-selected="${i === aktiv}"><span>${esc(b.name)}</span><small>${esc(b.id)}</small></li>`).join('') : '<li class="leer">Kein Stand mit diesem Namen. Versuch es mit der Nummer, zum Beispiel ' + esc(sortiert[0]?.id || '') + '.</li>';
    if (aktiv >= 0) el.finder.setAttribute('aria-activedescendant', 'treffer' + aktiv); else el.finder.removeAttribute('aria-activedescendant');
  }
  const nimm = (i) => { liste(false); el.finder.blur(); on.find(i); };
  el.finder.addEventListener('focus', () => { on.suche(); el.finder.select(); suchen(''); liste(true); });
  el.finder.addEventListener('input', () => { suchen(el.finder.value); liste(true); });
  el.finder.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (el.finderList.hidden) { suchen(''); liste(true); } else if (treffer.length) { aktiv = (aktiv + (e.key === 'ArrowDown' ? 1 : treffer.length - 1)) % treffer.length; zeigeTreffer(); } }
    else if (e.key === 'Enter' && aktiv >= 0) { e.preventDefault(); nimm(treffer[aktiv].index); }
    else if (e.key === 'Escape') { liste(false); e.stopPropagation(); }
    else if (e.key === 'Tab') liste(false);
  });
  el.finderList.addEventListener('pointerdown', (e) => { const li = e.target.closest('[data-i]'); if (li) { e.preventDefault(); nimm(+li.dataset.i); } });

  // ---- Dein Stand ----
  el.standName.addEventListener('input', () => on.name(el.standName.value));
  el.standForm.addEventListener('submit', (e) => { e.preventDefault(); on.name(el.standName.value); el.standName.blur(); });

  // ---- Tagesbericht ----
  /* Auf dem Handy wird das fertige Blatt nur verkleinert, nie neu umbrochen */
  const brMass = () => document.documentElement.style.setProperty('--br-s', Math.min(1, (el.bericht.clientWidth || innerWidth) > 830 ? 1 : (innerWidth - 20) / 794).toFixed(4));
  addEventListener('resize', () => { if (!el.bericht.hidden) brMass(); });
  let vorher = null;
  el.brZu.addEventListener('click', () => on.bericht(false));
  el.brDruck.addEventListener('click', () => { let gedruckt = false; const merk = () => { gedruckt = true; }; window.addEventListener('beforeprint', merk, { once: true }); try { window.print(); } catch (e) { /* in einem gesperrten Rahmen passiert nichts */ } setTimeout(() => { if (!gedruckt) el.brHinweis.textContent = 'Hier ist das Drucken gesperrt. In einem eigenen Fenster geht es.'; }, 900); });
  el.bericht.addEventListener('keydown', (e) => { if (e.key !== 'Tab') return; e.preventDefault(); (document.activeElement === el.brDruck ? el.brZu : el.brDruck).focus(); });

  // ---- Lichtlinie: ziehen oder mit den Pfeiltasten ----
  let zieht = false;
  el.linie.addEventListener('pointerdown', (e) => { if (e.button) return; zieht = true; el.linie.setPointerCapture(e.pointerId); el.linie.classList.add('zieht', 'kennt'); on.linie('start'); e.preventDefault(); el.linie.focus({ preventScroll: true }); });
  el.linie.addEventListener('pointermove', (e) => { if (!zieht) return; const r = stage.getBoundingClientRect(); on.linie('zu', e.clientX - r.left, e.clientY - r.top); });
  const los = () => { if (!zieht) return; zieht = false; el.linie.classList.remove('zieht'); on.linie('ende'); };
  el.linie.addEventListener('pointerup', los); el.linie.addEventListener('pointercancel', los);
  el.linie.addEventListener('keydown', (e) => { const s = { ArrowRight: 0.02, ArrowUp: 0.02, ArrowLeft: -0.02, ArrowDown: -0.02, PageUp: 0.1, PageDown: -0.1, Home: -9, End: 9 }[e.key]; if (s === undefined) return; e.preventDefault(); e.stopPropagation(); el.linie.classList.add('kennt'); on.linie('schritt', s); });

  // ---- Zeigen auf der Szene ----
  let downX = 0, downY = 0, downT = 0;
  el.canvas.addEventListener('pointerdown', (e) => { downX = e.clientX; downY = e.clientY; downT = performance.now(); });
  el.canvas.addEventListener('pointerup', (e) => {
    if (e.button !== 0 || e.isPrimary === false || Math.hypot(e.clientX - downX, e.clientY - downY) > 7 || performance.now() - downT > 600) return;
    const r = el.canvas.getBoundingClientRect(); on.pick(e.clientX - r.left, e.clientY - r.top);
  });
  el.canvas.addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse') return; const r = el.canvas.getBoundingClientRect(); on.hover(e.clientX - r.left, e.clientY - r.top); });
  el.canvas.addEventListener('pointerleave', () => on.hover(-1, -1));

  // ---- Tastatur ----
  window.addEventListener('keydown', (e) => {
    const t = e.target, tippt = t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA');
    if (e.key === 'Escape') { if (!el.bericht.hidden) on.bericht(false); else if (el.dock.classList.contains('offen')) { leiste(false); el.railKnopf.focus(); } else on.escape(); return; }
    if (tippt || !el.bericht.hidden || e.altKey || e.ctrlKey || e.metaKey) return;
    const r = stage.getBoundingClientRect(); if (r.bottom < 120 || r.top > window.innerHeight - 120) return;      // nur, solange die Bühne im Bild ist
    if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && !(stage.contains(document.activeElement) || stage.matches(':hover'))) return;
    if (on.key(e.key)) e.preventDefault();
  });

  // ---- Etiketten ----
  const tags = [];
  function tagAt(i) { while (tags.length <= i) { const d = document.createElement('div'); d.className = 'tag'; el.labels.appendChild(d); tags.push({ d, text: '', cls: '', w: 0, h: 0, shown: false }); } return tags[i]; }

  // ---- Tageskurve ----
  let curveData = null;
  function drawCurve(clockH) {
    const cv = el.dayCurve, g = cv.getContext('2d'), W = cv.width, H = cv.height;
    g.clearRect(0, 0, W, H); if (!curveData) return;
    const { xs, ys, jams, max, open, close } = curveData, X = (h) => (h - open) / (close - open) * W, Y = (v) => H - 6 - v / max * (H - 16);
    const spur = (bis) => { g.beginPath(); for (let i = 0; i < xs.length; i++) { if (xs[i] > bis) { const t = (bis - xs[i - 1]) / (xs[i] - xs[i - 1]); g.lineTo(X(bis), Y(ys[i - 1] + (ys[i] - ys[i - 1]) * t)); return X(bis); } if (i) g.lineTo(X(xs[i]), Y(ys[i])); else g.moveTo(X(xs[i]), Y(ys[i])); } return W; };
    let e = spur(close); g.lineTo(e, H); g.lineTo(0, H); g.closePath(); g.fillStyle = 'rgba(245,236,221,.10)'; g.fill();
    e = spur(clockH); g.lineTo(e, H); g.lineTo(0, H); g.closePath(); g.fillStyle = 'rgba(255,154,61,.30)'; g.fill();
    g.lineJoin = 'round'; spur(close); g.strokeStyle = 'rgba(245,236,221,.45)'; g.lineWidth = 3; g.stroke(); spur(clockH); g.strokeStyle = '#F5ECDD'; g.lineWidth = 4; g.stroke();
    for (let i = 1; i < xs.length; i++) if (jams[i]) { g.fillStyle = '#EF4B55'; g.fillRect(X(xs[i - 1]) + 1, H - 7, Math.max(3, X(xs[i]) - X(xs[i - 1]) - 2), 7); }
  }
  function drawSpark(d, color) {
    const cv = $('cSpark'), g = cv.getContext('2d'), W = cv.width, H = cv.height; g.clearRect(0, 0, W, H); if (!d) return;
    const { vals, xs, open, close, hour, peakK } = d, max = Math.max(4, ...vals), X = (h) => 6 + (h - open) / (close - open) * (W - 12), Y = (v) => H - 22 - v / max * (H - 56);
    g.beginPath(); g.moveTo(X(open), H - 22); xs.forEach((x, i) => g.lineTo(X(x), Y(vals[i]))); g.lineTo(X(close), H - 22); g.closePath(); g.fillStyle = 'rgba(39,48,74,.10)'; g.fill();
    g.beginPath(); xs.forEach((x, i) => (i ? g.lineTo(X(x), Y(vals[i])) : g.moveTo(X(x), Y(vals[i])))); g.strokeStyle = '#27304A'; g.lineWidth = 4; g.lineJoin = 'round'; g.stroke();
    g.fillStyle = 'rgba(39,48,74,.45)'; g.fillRect(6, H - 22, W - 12, 2); g.fillStyle = '#4F566B'; g.font = '700 19px Nunito, sans-serif'; g.textAlign = 'left'; g.fillText(fmtClock(open), 6, H - 2); g.textAlign = 'right'; g.fillText(fmtClock(close), W - 6, H - 2);
    g.fillStyle = '#E06A00'; g.fillRect(X(hour) - 1.5, 4, 3, H - 26);
    const px = X(xs[peakK]), py = Y(vals[peakK]), dx = px > W * 0.7 ? -14 : px < W * 0.3 ? 14 : 0; g.fillStyle = color; g.beginPath(); g.arc(px, py, 8, 0, 6.3); g.fill(); g.strokeStyle = '#27304A'; g.lineWidth = 3; g.stroke();
    g.fillStyle = '#27304A'; g.font = '800 21px Nunito, sans-serif'; g.textAlign = dx < 0 ? 'right' : dx > 0 ? 'left' : 'center'; g.lineWidth = 6; g.strokeStyle = '#F1E8D3'; g.strokeText(fmtInt(vals[peakK]), px + dx, Math.max(20, py - 16)); g.fillText(fmtInt(vals[peakK]), px + dx, Math.max(20, py - 16));
  }

  const api = {
    el, stage, platz,
    setModel(m) {
      sortiert = [...m.booths].sort((a, b) => b.area - a.area);
      el.dayRange.min = String(Math.round(m.day.open * 60)); el.dayRange.max = String(Math.round(m.day.close * 60)); el.dayScale.innerHTML = '';
      const span = m.day.close - m.day.open;
      for (let h = Math.ceil(m.day.open); h <= m.day.close + 1e-6; h++) { const s = document.createElement('span'); s.style.left = ((h - m.day.open) / span * 100) + '%'; s.textContent = fmtClock(h); el.dayScale.appendChild(s); }
      curveData = null; api.setChapter(chapter);
    },
    // Bühne an den anderen Platz hängen. Gibt zurück, ob der Knopf «… hier zeigen» den Umzug ausgelöst hat
    umziehen(ort) {
      const holte = platz[ort].querySelector('.platz-hol') === document.activeElement; platz[ort].append(stage); stage.dataset.ort = ort; for (const k in platz) platz[k].classList.toggle('leer', k !== ort); liste(false); leiste(false);
      return holte;
    },
    // Der Fokus geht dorthin, wo man weitermacht. Erst nach dem Kapitelwechsel aufrufen: Vorher ist die Leiste noch versteckt
    fokus(ort) { (ort === 'karte' ? el.play : chips.trail).focus({ preventScroll: true }); },
    standbild(ort, quelle) { const c = platz[ort].querySelector('.standbild'); try { c.width = quelle.width; c.height = quelle.height; c.getContext('2d').drawImage(quelle, 0, 0); } catch (e) { /* dann bleibt der Platz dunkel */ } },
    setChapter(c) {
      chapter = c; stage.dataset.chapter = String(c); const karte = c <= N, t = TEXTE[c];
      if (karte) { el.capStep.textContent = `Kapitel ${c} von ${N}`; if (el.capTitle.textContent !== t[0]) el.capTitle.textContent = t[0]; if (el.capText.textContent !== t[1]) el.capText.textContent = t[1]; }
      el.caption.hidden = !karte || c === N || frei; el.counters.hidden = c !== 2; el.zahlen.hidden = karte; el.finderBox.hidden = !(c === 3 || c === 4 || frei);
      el.final.hidden = c !== N || frei; el.dock.hidden = !karte || frei; el.freeHint.hidden = !frei; el.linie.hidden = c !== 2 || frei;
      if (!karte) { api.fitScale(); return; }
      el.prev.disabled = c <= 1; el.next.disabled = c >= N;
      railItems.forEach((r, i) => { r.li.classList.toggle('done', i + 1 < c); r.li.classList.toggle('now', i + 1 === c); if (i + 1 === c) r.b.setAttribute('aria-current', 'step'); else { r.b.removeAttribute('aria-current'); r.fill.style.width = ''; } });
      el.railName.textContent = `${c} ${CHAPTERS[c]}`; el.railKnopf.setAttribute('aria-label', `${c} ${CHAPTERS[c]}, Kapitel wählen`);
    },
    setFree(an) { const war = frei; frei = an; if (an) stage.dataset.free = '1'; else delete stage.dataset.free; api.setChapter(chapter); if (an) el.freeDone.focus({ preventScroll: true }); else if (war) el.free.focus({ preventScroll: true }); },
    fitScale() { const w = el.dayScale.clientWidth, items = el.dayScale.children; if (!w || !items.length) return; const every = Math.max(1, Math.ceil(items.length * 58 / w)); for (let i = 0; i < items.length; i++) items[i].style.display = i % every === 0 ? '' : 'none'; },
    fitNote() { stage.style.setProperty('--note-h', el.hallNote.offsetHeight + 'px'); },
    setFade(v) { const o = v >= 0.999 ? '' : v.toFixed(3); if (el.canvas.style.opacity !== o) el.canvas.style.opacity = o; },
    setDriving(an) { if (an) stage.dataset.driving = '1'; else delete stage.dataset.driving; },
    setProgress(c, p) { const w = (clamp(p, 0, 1) * 100).toFixed(1) + '%', r = railItems[c - 1]; if (r) r.fill.style.width = w; el.railFill.style.width = ((c - 1 + clamp(p, 0, 1)) / N * 100).toFixed(1) + '%'; },
    setPlaying(an) { el.play.classList.toggle('laeuft', an); el.playText.textContent = an ? 'Pause' : 'Abspielen'; el.play.setAttribute('aria-label', an ? 'Pause der Führung' : 'Abspielen der Führung'); },
    setSpar(an) { el.spar.setAttribute('aria-pressed', String(an)); el.spar.textContent = an ? 'Sparbetrieb beenden' : 'Sparbetrieb'; el.spar.title = an ? 'Weniger Figuren und Effekte, damit es flüssig bleibt' : 'Weniger Figuren und Effekte, spart Akku'; },
    setBusy(an) { if (an) stage.dataset.busy = '1'; else delete stage.dataset.busy; },
    setPickable(an) { if (an) stage.dataset.pick = '1'; else delete stage.dataset.pick; },
    noWebGL(text) { stage.classList.add('no-webgl'); document.documentElement.classList.add('kein-3d'); if (text) $('ersatzText').textContent = text; },
    mitWebGL() { stage.classList.remove('no-webgl'); document.documentElement.classList.remove('kein-3d'); },
    setCounters(booths, gates, area) { el.cntBooths.textContent = String(booths); el.cntGates.textContent = String(gates); el.cntArea.textContent = fmtInt(area); },
    // Griff der Lichtlinie auf dem Bildschirm, hoch = Linie liegt waagrecht (Handy)
    setLinie(x, y, anteil, hoch) { el.linie.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`; el.linie.classList.toggle('hoch', hoch); const v = Math.round(anteil * 100); if (el.linie.getAttribute('aria-valuenow') !== String(v)) { el.linie.setAttribute('aria-valuenow', String(v)); el.linie.setAttribute('aria-valuetext', `${v} Prozent der Karte gebaut`); } },
    setPlanbild(canvas) { const c = el.planbild; if (!canvas) { c.classList.add('weg'); return; } c.width = canvas.width; c.height = canvas.height; c.getContext('2d').drawImage(canvas, 0, 0); c.classList.remove('weg'); },
    legePlanbild(x, y, w, h) { Object.assign(el.planbild.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' }); },

    // Ebenen im Block «Ausbau» mit Legende
    setLayers(state, proFigur = 1) {
      for (const k in chips) chips[k].setAttribute('aria-pressed', String(!!state[k]));
      const parts = [];
      if (state.trail) parts.push('<span><i class="way"></i>Laufwege der letzten 15 Minuten</span>');
      if (state.heat) parts.push(`<span>Dichte: wenig<i class="ramp"></i>viel (bis ${fmtDec(HEAT_BIS)} Personen pro m²)</span>`);
      if (state.heat || state.trail) parts.push(`<span><i class="hatch"></i>Engpass: über ${fmtDec(JAM_LIMIT)} Personen pro m² im Gang (Beispielwert)</span>`);
      if (parts.length && proFigur > 1.3) parts.push(`<span>1 Figur steht für rund ${fmtDec(proFigur).replace('.0', '')} Personen</span>`);
      el.legend.innerHTML = parts.join('') || '<span>Schalte Laufwege oder Dichte ein, oder zieh am Zeitregler.</span>';
    },
    setZahlen(k) {
      el.zHalle.textContent = k.now === null ? '…' : fmtInt(k.now);
      el.zJam.textContent = k.ready ? (k.jams ? `${k.jams} ${k.jams === 1 ? 'Engpass' : 'Engpässe'}` : 'keine Engpässe') : '…'; el.zJamBox.classList.toggle('on', k.jams > 0); el.zJamBox.title = k.jams ? (k.jamNear.startsWith('Tor') ? 'am ' : 'bei ') + k.jamNear : '';
    },
    setDay(data) { curveData = data; el.timebar.classList.toggle('busy', !data); el.dayRange.disabled = el.dayPlay.disabled = el.berichtAuf.disabled = !data; el.berichtAuf.textContent = data ? 'Tagesbericht öffnen' : 'Tagesbericht wird gerechnet …'; },
    setClock(hour, playing) {
      el.zUhr.textContent = el.dayTime.textContent = fmtClock(hour); if (document.activeElement !== el.dayRange || playing) el.dayRange.value = String(Math.round(hour * 60));
      el.dayRange.setAttribute('aria-valuetext', fmtClock(hour) + ' Uhr'); el.dayPlay.classList.toggle('on', !!playing); el.dayPlay.setAttribute('aria-label', playing ? 'Tag anhalten' : 'Tag abspielen'); drawCurve(hour);
    },
    setDayProgress(p) {
      if (curveData) return; const cv = el.dayCurve, g = cv.getContext('2d'); g.clearRect(0, 0, cv.width, cv.height); g.fillStyle = 'rgba(245,236,221,.18)'; g.fillRect(0, cv.height - 10, cv.width, 10); g.fillStyle = '#FF9A3D'; g.fillRect(0, cv.height - 10, cv.width * p, 10);
      g.fillStyle = 'rgba(245,236,221,.8)'; g.font = '700 26px Nunito, sans-serif'; g.textBaseline = 'middle'; g.fillText('Der Tag wird simuliert: ' + Math.round(p * 100) + ' %', 30, cv.height / 2 - 8);
    },
    setFinder(b, laeuft) { if (document.activeElement !== el.finder) el.finder.value = b ? b.name : ''; el.walk.hidden = !laeuft || !stage.dataset.driving || !!stage.dataset.karte; },
    tippe(text) { if (document.activeElement !== el.finder) el.finder.value = text; },
    sucheAuf() { el.finder.focus({ preventScroll: true }); },

    // Standkarte: Nummer, Name, Angaben, «Heute am Stand», Weg. Simulierte Werte nur im Block «Ausbau»
    showCard(b, d) {
      if (!b) { el.card.hidden = true; delete stage.dataset.karte; return; }
      el.card.hidden = false; stage.dataset.karte = '1'; el.card.style.setProperty('--stand', b.color);
      if (el.card.dataset.id !== b.id + b.name) {
        el.card.dataset.id = b.id + b.name; $('cNr').textContent = b.id; $('cKind').textContent = KIND_LABEL[b.kind] || 'Stand'; $('cName').textContent = b.name;
        $('cInfo').innerHTML = b.info.map((z) => `<li>${esc(z)}</li>`).join(''); $('cInfo').hidden = !b.info.length;
        const m = /^(\d{1,2}:\d{2})\s+(.*)$/.exec(b.heute); $('cHeute').hidden = !b.heute; $('cHeuteText').innerHTML = m ? `<b>${m[1]}</b> ${esc(m[2])}` : esc(b.heute);
      }
      const ausbau = !!d.zahlen || stage.dataset.ort === 'ausbau'; $('cFuss').hidden = ausbau || !d.route;
      if (d.route) $('cWeg').innerHTML = `<b>${Math.round(d.route.length)} m</b> ab Tor ${esc(d.route.gate)}`; el.cardWalk.textContent = d.gang ? 'Zur Übersicht' : 'Weg ablaufen';
      $('cZahlen').hidden = !d.zahlen;
      if (d.zahlen) { $('cNow').textContent = fmtInt(d.zahlen.now); $('cTotal').textContent = fmtInt(d.zahlen.total); $('cPeak').textContent = fmtClock(d.zahlen.peakHour); drawSpark(d.zahlen.spark, b.color); }
    },
    zeigeBericht(seiten) {
      const an = !!seiten; if (an === !el.bericht.hidden) return; el.bericht.hidden = !an; document.documentElement.classList.toggle('br-offen', an);
      if (an) { brMass(); vorher = document.activeElement; el.brSeiten.innerHTML = seiten.join(''); el.brSeiten.scrollTop = el.bericht.scrollTop = 0; el.brZu.focus({ preventScroll: true }); } else vorher?.focus?.({ preventScroll: true });
    },
    // Etiketten: Liste aus { x, y, html, cls, prio, force, off }. Mit choose wird neu ausgewählt (ohne Überlappung), sonst wandern sie nur mit
    placeTags(list, max, view, choose) {
      if (choose) {
        list.sort((a, b) => b.prio - a.prio); const placed = []; let used = 0;
        for (const it of list) {
          it.slot = -1; if (used >= max || it.off) continue; const t = tagAt(used);
          if (t.text !== it.html) { t.d.innerHTML = it.html; t.text = it.html; t.w = 0; } if (t.cls !== it.cls) { t.d.className = 'tag ' + it.cls; t.cls = it.cls; t.w = 0; } if (!t.w) { t.w = t.d.offsetWidth; t.h = t.d.offsetHeight; }
          const x = it.x - t.w / 2, y = it.y - t.h - 9; if (x < view.left + 2 || y < view.topEcht + 2 || x + t.w > view.w - view.right - 2 || y + t.h > view.h - view.bottomEcht) continue;
          if (!it.force && placed.some((p) => x < p.x + p.w + 6 && x + t.w + 6 > p.x && y < p.y + p.h + 5 && y + t.h + 5 > p.y)) continue;
          placed.push({ x, y, w: t.w, h: t.h }); it.slot = used; t.shown = true; used++;
        }
        for (let i = used; i < tags.length; i++) if (tags[i].shown) { tags[i].d.style.transform = 'translate(-999px,-999px)'; tags[i].shown = false; }
      }
      for (const it of list) { if (it.slot === undefined || it.slot < 0) continue; const t = tags[it.slot]; t.d.style.transform = it.off ? 'translate(-999px,-999px)' : `translate(${Math.round(it.x - t.w / 2)}px, ${Math.round(it.y - t.h - 9)}px)`; }
    },
    // Freie Fläche der Bühne (Pixel, relativ zur Bühne): breite Felder gelten als Band oben oder unten, schmale als Spalte
    insets() {
      const s = stage.getBoundingClientRect(), W = s.width, H = s.height, out = { top: 8 + el.hallNote.offsetHeight, right: 0, bottom: 8, left: 0 }, quer = W > H * 1.1;
      for (const b of [el.caption, el.finderBox, el.zahlen, el.dock, el.freeHint, el.final, el.card]) {
        if (!b || b.hidden || (b === el.finderBox && quer && W < 900 && chapter !== 3 && chapter !== 4)) continue; const r = b.getBoundingClientRect(); if (r.width < 2 || r.height < 2) continue;
        const cx = (r.left + r.right) / 2 - s.left, cy = (r.top + r.bottom) / 2 - s.top;
        if (quer && r.width < W * 0.52 && b !== el.dock && b !== el.freeHint && b !== el.zahlen) { if (cx < W / 2) out.left = Math.max(out.left, r.right - s.left + 10); else out.right = Math.max(out.right, s.right - r.left + 10); }
        else if (cy < H / 2) out.top = Math.max(out.top, r.bottom - s.top + 4); else out.bottom = Math.max(out.bottom, s.bottom - r.top + 4);
      }
      out.topEcht = out.top; out.bottomEcht = out.bottom;
      if (out.left + out.right > W * 0.68) { const k = W * 0.68 / (out.left + out.right); out.left *= k; out.right *= k; } if (out.top + out.bottom > H * 0.72) { const k = H * 0.72 / (out.top + out.bottom); out.top *= k; out.bottom *= k; }
      return out;
    }
  };
  return api;
}
