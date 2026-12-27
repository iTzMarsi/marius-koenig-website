// Lageplan in 3D: Ablauf der fünf Kapitel, Zeichenschleife, Figuren, Block «Ausbau», Test-Haken.
// Aufbau der Module: hall.js (Daten prüfen) → booths.js (Standmodelle) → plan.js, motive.js (Zeichnungen) →
// scene.js (3D) → sim.js (Figuren) → camera.js (Kamera) → ui.js (Oberfläche), bericht.js (Tagesbericht).
// three.js wird erst geholt, wenn der Plan schon auf dem Bildschirm liegt. Fehlt WebGL 2, bleibt ein Bild mit Hinweis.
//
// Die Bühne hat auf der Seite zwei Plätze: oben die Karte (Kapitel 1 bis 5), weiter unten der Block «Ausbau» (intern Kapitel 6).
// Sie zieht dorthin um, wo gerade gelesen wird. So läuft nur ein Modell, und die simulierten Besucherströme bleiben klar vom Angebot getrennt.

import { buildModel } from './hall.js';
import { buildNav, createSim, createDay, navReady, routeToBooth, ST, DENS_Q, JAM_LIMIT } from './sim.js';
import { paperLayout, drawPlan } from './plan.js';
import { entpackStart, startZeit } from './start.js';
import { berichtSeiten } from './bericht.js';
import { createUI } from './ui.js';
import { clamp, lerp, ramp, smooth, easeInOut, hashString, fmtDec } from './util.js';

const AUSBAU = 6, LETZTES = 5;                     // Kapitelnummern: 1 Plan, 2 Aufbau, 3 Stand finden, 4 Infos am Stand, 5 Dein Stand, 6 Ausbau
const DUR = [0, 0.9, 6.5, 13, 10.5, 0, 0];         // Dauer der Kapitel in Sekunden. Kapitel 1 ist nur ein kurzer Blick auf den Plan, sein Text bleibt in Kapitel 2 stehen
const SWEEP = [0.02, 0.58], RAST = 0.6;            // Kapitel 2: in dieser Spanne fährt die Linie, bis zu diesem Anteil der Halle
const ZEIGE = 0.12, WALK = 0.36, DA = 0.94;        // Kapitel 3: Standkarte auf, Weg ablaufen, angekommen
const DAY_PLAY_SEC = 12;                           // so lange dauert «Tag abspielen»
const FEIN = 24;                                   // im Gang: feine Figuren im Umkreis von so vielen Metern
const BEISPIELE = ['A-010', 'C-052', 'D-040'];     // Kapitel 4 zeigt diese Stände der Reihe nach, sonst die drei grössten

const canvas = document.getElementById('scene');
const TEST = location.hash === '#test';
const mqReduced = window.matchMedia('(prefers-reduced-motion: reduce)');
const klein = () => window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 760;

const S = {
  model: null, nav: null, day: null, sim: null, scene: null, rig: null, worker: null, start: null, mobil: klein(),
  ort: 'karte', merk: null, frueh: false,
  chapter: 1, p: 0, hold: 0, playing: false, halt: false, free: false, snap: true, spin: 0, time: 0,
  line: -20, linie: 0, lineUser: null, walkOn: false, vonHand: false, reihe: 0, beispiele: [0], showStand: 0, route: null, pfad: null, deinName: '', dein: -1,
  layers: { trail: false, heat: false }, amt: { trail: 0, heat: 0, jam: 0 },
  mode: 'lauf', clockT: 0, dayPlaying: false, scrubIdle: 0, proFigur: 1, frac: 1, wantSeek: null,
  selected: -1, hovered: -1, karteAn: false, zones: [], turn: { id: '', v: false }, inAisle: false, fade: 1, wechsel: 1,
  reduced: mqReduced.matches, inView: true, hidden: false, lost: false, dirty: 4, insetsDirty: true, tagsDirty: true,
  dprScale: 1, spar: false, sparWahl: null, frameAcc: 0, frameN: 0, fast: 0, lastMs: 0, uiTick: 0, heatTick: 0
};
let renderer = null, ui = null, M3 = null, heatDisp = null, jamDisp = null;

ui = createUI({
  goto: (c) => { setPlaying(false); go(c); },
  next: () => { setPlaying(false); go(S.chapter + 1); },
  prev: () => { setPlaying(false); go(S.chapter - 1); },
  play: () => {
    if (S.playing) { setPlaying(false); S.halt = true; return; }
    S.halt = false;
    if (S.reduced) { go(S.chapter === LETZTES ? 1 : S.chapter + 1); return; }
    if (S.chapter === LETZTES) go(1); else if (S.chapter === 3) S.walkOn = true;
    if (S.chapter === 2 && S.lineUser !== null) S.p = 1;
    S.vonHand = false; setPlaying(true);
  },
  suchen: () => { setPlaying(false); if (S.free) setFree(false); if (S.chapter !== 3 || S.walkOn) go(3); ui.sucheAuf(); },
  free: (an) => setFree(an),
  // Block «Ausbau»: Wer etwas bedient, holt zuerst das Modell dorthin
  layer: (name, an) => { umziehen('ausbau'); S.layers[name] = an; S.halt = false; ui.setLayers(S.layers, S.proFigur); S.insetsDirty = true; touch(); },
  time: (h) => { umziehen('ausbau'); scrubTo((h - S.model.day.open) * 3600); },
  dayPlay: () => { umziehen('ausbau'); S.halt = false; if (S.dayPlaying) { S.dayPlaying = false; seek(S.clockT); } else startDayPlay(); },
  bericht: (an) => ui.zeigeBericht(an && S.day?.done ? seiten() : null),
  platz: (ort) => umziehen(ort),
  select: (i) => { S.vonHand = true; waehle(i); },
  suche: () => { setPlaying(false); S.vonHand = true; },
  find: (i) => { setPlaying(false); S.halt = false; if (S.chapter !== 3 && !S.free) go(3); S.walkOn = false; S.vonHand = true; if (!S.free) S.p = Math.min(S.p, 0.1); waehle(i); if (S.chapter === 3) S.p = 0.1; touch(); },
  walk: () => {
    setPlaying(false); S.halt = false; const i = S.selected; if (i < 0 || !S.scene) return;
    if (S.free) setFree(false);
    if (S.chapter === 3 && S.walkOn) { S.walkOn = false; S.p = 0.3; S.fade = 0; }
    else { if (S.chapter !== 3) go(3); if (S.selected !== i) waehle(i); S.vonHand = true; S.walkOn = true; S.p = S.reduced ? 1 : WALK; }
    touch();
  },
  pick: (x, y) => {
    if (S.model && S.chapter <= 2 && S.scene && S.line < S.model.size.w * 0.5) { const i = pickAt(x, y); if (i >= 0) { setPlaying(false); go(4); S.vonHand = true; waehle(i); } return; }     // Tipp auf den Plan: Halle fertig, Karte auf
    if (!canPick()) return; const i = pickAt(x, y);
    if (i >= 0) { setPlaying(false); S.vonHand = true; if (S.chapter === 3 && !S.free) S.p = 0.1; waehle(i); } else if (S.chapter !== 3 || S.free) { S.vonHand = true; waehle(-1); }
  },
  hover: (x, y) => { const i = x >= 0 && canPick() ? pickAt(x, y) : -1; if (i !== S.hovered) { S.hovered = i; S.scene?.hover(i >= 0 && i !== S.selected ? S.model.booths[i] : null); ui.setPickable(i >= 0); touch(); } },
  linie: (was, x, y) => ziehLinie(was, x, y),
  // Eigener Name: Schild, Standkarte, Suche und Bericht zeigen ihn, die Angaben zeigen, was dort stehen würde
  name: (t) => {
    S.deinName = t.trim().slice(0, 28); if (S.dein < 0 || !S.scene) return; const b = S.model.booths[S.dein];
    b.vorher ??= { name: b.name, info: b.info, heute: b.heute };
    Object.assign(b, S.deinName ? { name: S.deinName, info: ['Hier stehen deine Angaben', 'Ich übernehme sie aus deiner Standliste'], heute: 'Dein Programm für heute' } : b.vorher);
    berichtHtml = null; S.scene.setStandName(S.dein, S.deinName); touch();
  },
  spar: (an) => { S.sparWahl = an ? 'sparen' : 'voll'; setSpar(an); if (!an) { S.dprScale = 1; resize(); } },
  escape: () => { if (S.free) setFree(false); else if (S.chapter === 3 && S.walkOn) { S.walkOn = false; S.p = 0.3; setPlaying(false); } else if (S.selected >= 0 && S.chapter !== 3) { S.vonHand = true; waehle(-1); } },
  key: (k) => {
    if (S.free) {
      const n = { ArrowLeft: [-0.12, 0, 1], ArrowRight: [0.12, 0, 1], ArrowUp: [0, 0.07, 1], ArrowDown: [0, -0.07, 1], '+': [0, 0, 0.87], '=': [0, 0, 0.87], '-': [0, 0, 1.15] }[k];
      if (n) { S.rig.nudge(...n); touch(); } return !!n;
    }
    if (S.ort !== 'karte') return false;
    if (k === 'ArrowRight') { setPlaying(false); go(S.chapter + 1); return true; }
    if (k === 'ArrowLeft') { setPlaying(false); go(S.chapter - 1); return true; }
    return false;
  }
});

const kaputt = (e) => { console.error(e); ui.setBusy(false); ui.noWebGL('Die 3D-Karte liess sich hier nicht aufbauen. Das Bild zeigt, wie sie aussieht. Weiter unten steht, was sie kann.'); };
boot().catch(kaputt);

async function boot() {
  // Schrift für die Zeichnungen abwarten (höchstens kurz)
  try { await Promise.race([Promise.all(['600', '700', '800', '900'].map((w) => document.fonts.load(`${w} 20px Nunito`))), new Promise((r) => setTimeout(r, 1500))]); } catch (e) { /* ohne Webschrift geht es auch */ }
  const raw = (await import('../data/hall.js')).default;
  // 1. Der Plan liegt sofort da, noch ohne 3D
  const model = buildModel(raw); model.paper = paperLayout(model); S.model = model;
  const planCanvas = drawPlan(model, model.paper, clamp(Math.round(innerWidth * Math.min(devicePixelRatio || 1, 2) * 1.7), 1280, S.mobil ? 1792 : 2816));
  ui.setModel(model); ui.setPlanbild(planCanvas); legePlan(model);
  await new Promise((r) => (TEST ? setTimeout(r, 0) : requestAnimationFrame(() => setTimeout(r, 0))));
  // 2. three.js und die Szene
  const probe = document.createElement('canvas').getContext('webgl2');
  if (!probe) { ui.noWebGL('Dieser Browser kann hier kein 3D anzeigen. Das Bild zeigt die Karte, weiter unten steht, was sie kann.'); return; }
  probe.getExtension('WEBGL_lose_context')?.loseContext();
  const [scene, camera] = await Promise.all([import('./scene.js'), import('./camera.js')]);
  M3 = { ...scene, ...camera }; renderer = M3.createRenderer(canvas);
  await baueHalle(raw, planCanvas);

  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); S.lost = true; setTimeout(() => { if (S.lost) ui.noWebGL('Die Grafikkarte hat die Karte unterbrochen. Lade die Seite neu, dann läuft sie wieder.'); }, 6000); });
  canvas.addEventListener('webglcontextrestored', () => { S.lost = false; ui.mitWebGL(); S.snap = true; S.scene.schattenNeu(); touch(); });
  new ResizeObserver(() => { resize(); if (!TEST) zeichne(); touch(); }).observe(ui.stage);
  new IntersectionObserver((es) => { S.inView = es[es.length - 1].isIntersecting; }, { threshold: 0.02 }).observe(ui.stage);
  document.addEventListener('visibilitychange', () => { S.hidden = document.hidden; S.lastMs = 0; });
  mqReduced.addEventListener?.('change', () => { S.reduced = mqReduced.matches; if (S.reduced) { setPlaying(false); go(S.chapter, true); } touch(); });
  beobachtePlaetze(); installHook();
  if (!TEST) { if (!S.reduced && S.ort === 'karte' && !S.frueh) { S.p = 0; setPlaying(true); } requestAnimationFrame(frame); }
}

// Plan ohne 3D an dieselbe Stelle legen, an der ihn gleich die Kamera zeigt
function legePlan(model) {
  const i = ui.insets(), r = ui.stage.getBoundingClientRect(), L = model.paper, quer = r.width < r.height && model.size.w > model.size.d * 1.15;
  if (quer) { ui.setPlanbild(null); return; }                // hochkant liegt der Plan gedreht: da übernimmt gleich das Modell
  const fw = (r.width - i.left - i.right) / 1.03, fh = (r.height - i.top - i.bottom) / 1.03, s = Math.min(fw / L.w, fh / L.d) / 1.06, w = L.w * s, h = L.d * s;
  ui.legePlanbild((i.left + r.width - i.right) / 2 - w / 2, (i.top + r.height - i.bottom) / 2 - h / 2, w, h);
}

// ------------------------------------------------------------------ Halle aufbauen

async function baueHalle(raw, planCanvas) {
  ui.setBusy(true); await new Promise((r) => setTimeout(r, 30));
  let start = null; try { start = (await import('../data/start-demo.js')).default; if (start.hash !== hashString(JSON.stringify(raw))) start = null; } catch (e) { /* ohne Momentaufnahme wartet die Seite auf die Vorberechnung */ }
  const model = S.model; S.nav = buildNav(model); S.mobil = klein();
  const rect = ui.stage.getBoundingClientRect();
  S.scene = M3.createScene(renderer, model, { mobile: S.mobil, pixelWidth: rect.width * Math.min(devicePixelRatio || 1, 2), figures: (S.mobil ? 950 : 2600) + model.booths.reduce((s, b) => s + b.staff.length, 0), planCanvas });
  S.rig = M3.createRig(model, canvas); S.start = start && entpackStart(start);
  heatDisp = new Float32Array(S.nav.N); jamDisp = new Float32Array(S.nav.N);
  S.day = createDay(model, S.nav);
  S.showStand = wahlStand(model); S.dein = wahlDein(model); if (S.deinName) S.scene.setStandName(S.dein, S.deinName);
  S.beispiele = BEISPIELE.map((id) => model.booths.findIndex((b) => b.id === id)).filter((i) => i >= 0); if (S.beispiele.length < 3) S.beispiele = [...model.booths].sort((a, b) => b.area - a.area).slice(0, 3).map((b) => b.index);
  ui.setDay(null); ui.showCard(null); ui.setCounters(0, 0, 0);
  ensureSim(); if (S.start) { S.sim.load(S.start.snap, S.frac); S.clockT = S.start.t; wegeZeigen(S.start.wege, S.start.wege, 0); }
  while (TEST && S.scene.motivSchritt());
  const wahl = S.frueh ? S.selected : -1; resize(); go(S.chapter, !S.frueh); if (wahl >= 0) waehle(wahl); S.snap = true; ui.setBusy(false); ui.stage.dataset.bereit = '1'; document.documentElement.dataset.karte = 'bereit';
  startDay(raw); touch();
}
// Stand für die Führung im Standfinder: gross, mit einem Weg von 40 bis 75 m ab Tor
function wahlStand(model) {
  let best = -1, bv = -1;
  model.booths.forEach((b, i) => { if (b.kind !== 'publisher') return; const r = routeToBooth(S.nav, model, i); if (!r) return; const v = b.area * (1 - Math.min(0.9, Math.abs(r.length - 52) / 60)) * (b.h > 5 ? 1.3 : 1); if (v > bv) { bv = v; best = i; } });
  return Math.max(0, best);
}
// Stand für «Dein Stand»: mittelgross, Front nach Süden oder Westen, damit er gut im Bild steht
function wahlDein(model) {
  let best = 0, bv = -1; const u = Math.max(model.size.w, model.size.d);
  model.booths.forEach((b, i) => { if (b.kind !== 'publisher' || i === S.showStand) return; const v = Math.min(b.area, 420) / 100 + (b.front === 'S' ? 5 : b.front === 'W' ? 2.5 : 0) - Math.abs(b.cx - model.size.w / 2) / u * 2; if (v > bv) { bv = v; best = i; } });
  return best;
}

// Tag vorrechnen: am liebsten in einem Worker. Geht das nicht (z. B. in einem abgeschotteten Frame),
// rechnet pump() dasselbe in Häppchen neben der Animation.
function startDay(raw) {
  let fellBack = false, heard = false, guard = 0;
  const fallback = () => { if (fellBack || S.day.done) return; fellBack = true; S.worker?.terminate(); S.worker = null; pump(); };
  try {
    const w = new Worker(new URL('./day-worker.js', import.meta.url), { type: 'module' });
    S.worker = w; guard = setTimeout(() => { if (!heard) fallback(); }, 6000);
    w.onmessage = (e) => {
      if (fellBack) return; heard = true; const m = e.data;
      if (m.type === 'fields') { m.fields.forEach((f, i) => { S.nav.fields[i] = f; }); S.nav.fieldsDone = m.fields.length; touch(); }
      else if (m.type === 'progress') { S.day.progress = m.p; ui.setDayProgress(m.p); }
      else if (m.type === 'done') { clearTimeout(guard); Object.assign(S.day, m.day, { done: true, progress: 1 }); S.dayBy = 'worker'; w.terminate(); S.worker = null; onDayReady(); }
    };
    w.onerror = (ev) => { ev.preventDefault?.(); clearTimeout(guard); fallback(); };
    w.postMessage({ raw });
  } catch (e) { clearTimeout(guard); fallback(); }
}
function pump() {
  const eilig = S.chapter === AUSBAU || TEST, done = S.day.run(eilig ? 16 : 6); ui.setDayProgress(S.day.progress);
  if (done) { S.dayBy = 'seite'; onDayReady(); return; }
  setTimeout(pump, eilig ? 0 : 14);
}
function onDayReady() {
  const { day, model } = S;
  ui.setDay({ xs: day.samples.map((s) => model.day.open + s.t / 3600), ys: day.samples.map((s) => s.inHall), jams: day.samples.map((s) => s.zones.length), max: Math.max(1, day.peakInHall), open: model.day.open, close: model.day.close });
  if (!S.start && S.wantSeek === null && S.sim.n < 30) seek(peakTime());
  if (S.wantSeek !== null) { const t = S.wantSeek; S.wantSeek = null; if (t === 'play') startDayPlay(); else seek(t); }
  ui.setClock(model.day.open + S.clockT / 3600, S.dayPlaying); touch();
}

// ------------------------------------------------------------------ Zwei Plätze für eine Bühne

// Zieht die Bühne um. Am alten Platz bleibt ein Standbild stehen, damit beim Zurückrollen nichts leer ist.
function umziehen(ort) {
  if (ort === S.ort || !S.scene || !ui.platz[ort]) return;
  setPlaying(false); if (S.free) setFree(false);
  zeichne(); ui.standbild(S.ort, canvas);
  if (ort === 'ausbau') S.merk = { chapter: S.chapter, p: S.p, walkOn: S.walkOn, selected: S.selected, lineUser: S.lineUser };
  S.ort = ort; const holte = ui.umziehen(ort);
  if (ort === 'ausbau') go(AUSBAU, true);
  else { const m = S.merk || { chapter: 1, p: 1, walkOn: false, selected: -1, lineUser: null }; go(m.chapter, true); S.vonHand = true; waehle(m.selected); S.p = m.p; S.walkOn = m.walkOn; S.lineUser = m.lineUser; }
  resize(); update(0, true); update(0, true); zeichne(); touch(); if (holte) ui.fokus(ort);
}
// Welcher Platz ist gerade im Bild? Der mit mehr sichtbarer Höhe bekommt die Bühne
function beobachtePlaetze() {
  const hoehe = { karte: 0, ausbau: 0 };
  const io = new IntersectionObserver((es) => {
    for (const e of es) hoehe[e.target.dataset.platz] = e.isIntersecting ? e.intersectionRect.height : 0;
    if (document.documentElement.classList.contains('br-offen')) return;
    if (hoehe.ausbau > hoehe.karte + 60) umziehen('ausbau'); else if (hoehe.karte > hoehe.ausbau + 60) umziehen('karte');
  }, { threshold: [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1] });
  io.observe(ui.platz.karte); io.observe(ui.platz.ausbau);
}

// ------------------------------------------------------------------ Kapitel

function go(c, sofort = false) {
  if (c !== AUSBAU) c = clamp(c, 1, LETZTES);
  if (!S.scene) { S.chapter = c; S.frueh = true; ui.setChapter(c); return; }             // das Modell lädt noch: Kapitel merken, baueHalle() macht dort weiter
  const vorher = S.chapter; if (S.free) setFree(false);
  Object.assign(S, { chapter: c, hold: 0, halt: false, wantSeek: null, p: sofort || S.reduced ? 1 : 0, dayPlaying: false, walkOn: false, vonHand: false, reihe: 0 });
  if (sofort || S.reduced) S.snap = true;
  if (c !== vorher || c === 2) S.lineUser = null;
  // Kapitel 3 und 4 zeigen einen Stand als Beispiel, in den anderen ist beim Betreten keiner gewählt
  if (c === 3) { S.walkOn = !S.reduced && (sofort || S.playing); if (S.reduced) S.p = 0.3; waehle(S.showStand); } else if (c === 4) waehle(S.beispiele[0]); else waehle(-1);
  if (S.mode === 'scrub' && c !== AUSBAU && S.day.done) seek(S.clockT);
  if (c === AUSBAU) seekOrWait();
  ui.setChapter(c); ui.setLayers(S.layers, S.proFigur); S.insetsDirty = true; touch();
}
const peakTime = () => S.day.samples[startZeit(S.day)].t;
function seekOrWait() { if (S.day.done) seek(peakTime()); else S.wantSeek = S.start ? S.start.t : 0; }

function ensureSim() {
  const { model, day } = S, cap = S.spar ? 520 : S.mobil ? 950 : 2600, w0 = Math.max(1, model.day.visitors / 18000), spitze = (day.done ? day.peakInHall : S.start ? S.start.snap.n : model.day.visitors * 0.13) * 1.08 / w0;
  S.frac = Math.min(1, cap * 0.96 / spitze); S.proFigur = w0 / S.frac;
  S.sim = createSim(model, S.nav, { capacity: cap, weight: S.proFigur, repulse: true, seed: 4711 }); S.sim.load({ n: 0, t: S.clockT }, 1);
  ui.setLayers(S.layers, S.proFigur);
}
// Figuren auf eine Uhrzeit setzen (aus der Vorberechnung). Um 09:00 kommt der Schwall der Türöffnung
function seek(t) {
  const { day } = S; let k = 0; day.samples.forEach((s, i) => { if (Math.abs(s.t - t) < Math.abs(day.samples[k].t - t)) k = i; });
  const smp = day.samples[k]; if (k === 0) S.sim.reset(); else S.sim.load(smp.snap, S.frac);
  S.mode = 'lauf'; S.dayPlaying = false; S.clockT = smp.t; S.scrubIdle = 0; S.wechsel = 0;
  sampleFields(smp.t, 1); S.zones = smp.zones; ui.setClock(S.model.day.open + S.clockT / 3600, false); refreshCard(); touch();
}
const dayLen = () => (S.model.day.close - S.model.day.open) * 3600;
function scrubTo(t) { if (!S.day?.done) return; S.halt = false; S.clockT = clamp(t, 0, dayLen()); S.mode = 'scrub'; S.dayPlaying = false; S.scrubIdle = 0; ui.setClock(S.model.day.open + S.clockT / 3600, false); touch(); }
function startDayPlay() {
  if (!S.day?.done) { S.wantSeek = 'play'; return; }
  if (S.clockT >= dayLen() - 1000 || S.mode !== 'scrub') S.clockT = 0;
  S.mode = 'scrub'; S.dayPlaying = true; S.halt = false; touch();
}
function setPlaying(an) { S.playing = an && !S.reduced; if (S.playing && S.free) setFree(false); ui.setPlaying(S.playing); touch(); }
function setFree(an) {
  if (!S.rig || an === S.free) return; S.free = an; S.halt = false;
  if (an) { setPlaying(false); if (S.chapter === 3 && S.walkOn) S.p = 0.3; S.walkOn = false; S.vonHand = true; if (S.chapter <= 2) S.lineUser = 1; }
  else if (S.chapter !== 3 && S.chapter !== 4) waehle(-1);
  S.rig.setFree(an); ui.setFree(an); ui.setChapter(S.chapter); S.insetsDirty = true; touch();
}
function setSpar(an) { if (an === S.spar || !S.scene) return; S.spar = an; ui.setSpar(an); S.scene.sparen(an); const t = S.clockT; ensureSim(); if (S.day.done) seek(t); else if (S.start) { S.sim.load(S.start.snap, S.frac); S.clockT = S.start.t; } S.insetsDirty = true; touch(); }

// ------------------------------------------------------------------ Lichtlinie ziehen

function linieZiel() {
  const w = S.model.size.w, ende = w + M3.LINE_END, x0 = S.scene.layout.x0;
  if (S.lineUser === null && S.chapter === 1) return x0 - 9; if (S.chapter > 2) return ende;
  if (S.lineUser !== null) return S.lineUser >= 0.995 ? ende : lerp(-3, w, S.lineUser);
  return lerp(x0 - 9, w * RAST, smooth(ramp(S.p, ...SWEEP)));
}
function ziehLinie(was, x, y) {
  if (!S.scene) return; const w = S.model.size.w; setPlaying(false); S.halt = false;
  if (was === 'start') S.lineUser = clamp((S.line + 3) / (w + 3), 0, 1);
  else if (was === 'zu') { const q = S.rig.bodenPunkt(x, y); if (q) S.lineUser = clamp((q[0] + 3) / (w + 3), 0, 1); }
  else if (was === 'schritt') S.lineUser = clamp((S.lineUser ?? clamp((S.line + 3) / (w + 3), 0, 1)) + x, 0, 1);
  touch();
}

// ------------------------------------------------------------------ Stand wählen: Standfinder, Klick und Führung nehmen denselben Weg

function canPick() { return S.scene && S.line > S.model.size.w + 20 && (S.chapter !== LETZTES || S.free) && !S.inAisle; }
function pickAt(x, y) { const b = S.rig.pick(x, y, S.model.booths); return b ? b.index : -1; }
function waehle(i) {
  if (!S.scene) { S.selected = i; return; }
  S.selected = i; const b = i >= 0 ? S.model.booths[i] : null; S.scene.select(b); S.scene.hover(null); S.hovered = -1;
  S.route = b ? routeToBooth(S.nav, S.model, i) : null; S.pfad = S.route ? M3.gangPfad(S.route, b) : null;
  S.scene.setRoute(S.chapter === 3 || S.free ? S.route?.points : null); if (S.inAisle) S.scene.imGang(true);
  if (b && S.free) S.rig.focus(b.cx, 1, b.cz, Math.max(b.w, b.d) * 2.4 + 34);
  S.karteAn = !!b && karteSoll(); refreshCard(); S.insetsDirty = true; touch();
}
// Die Standkarte bleibt zu, solange die Führung noch tippt oder der Weg abgelaufen wird
const karteSoll = () => S.selected >= 0 && !(S.chapter === 3 && !S.free && ((S.playing && S.p < ZEIGE) || (S.walkOn && S.p >= WALK && S.p < DA)));
function refreshCard() {
  const b = S.selected >= 0 && S.karteAn ? S.model.booths[S.selected] : null; if (!b) { ui.showCard(null); ui.setFinder(S.selected >= 0 ? S.model.booths[S.selected] : null, S.walkOn); return; }
  const { day, model } = S, d = { route: S.route, gang: S.inAisle, zahlen: null };
  if (S.chapter === AUSBAU && day.done) {
    const a = sampleAt(S.clockT), pk = day.boothPeakK[b.index];
    d.zahlen = { now: occNow(b.index), total: lerp(a.s0.cumB[b.index], a.s1.cumB[b.index], a.f), peakHour: model.day.open + day.samples[pk].t / 3600,
      spark: { vals: day.samples.map((s) => s.occB[b.index]), xs: day.samples.map((s) => model.day.open + s.t / 3600), open: model.day.open, close: model.day.close, hour: model.day.open + S.clockT / 3600, peakK: pk } };
  }
  ui.showCard(b, d); ui.setFinder(b, S.walkOn);
}

// ------------------------------------------------------------------ Simulierte Werte zur aktuellen Uhrzeit

// Stützstellen liegen nach der Türöffnung dichter als 15 Minuten, darum Suche nach der Zeit
function sampleAt(t) { const s = S.day.samples; let k = 0; while (k < s.length - 2 && s[k + 1].t <= t) k++; return { s0: s[k], s1: s[k + 1], f: clamp((t - s[k].t) / Math.max(1, s[k + 1].t - s[k].t), 0, 1) }; }
// Personen an einem Stand. Immer aus der Vorberechnung, nie aus den Figuren hochgerechnet: So sind die Werte
// auf jedem Gerät dieselben und liegen nie über der Kapazität. null = der Tag ist noch nicht gerechnet.
function occNow(i) { if (!S.day.done) return null; const a = sampleAt(S.clockT); return lerp(a.s0.occB[i], a.s1.occB[i], a.f); }
function zonesNow() { if (!S.day.done) return []; const a = sampleAt(S.clockT); return (a.f > 0.5 || a.s0.t === 0 ? a.s1 : a.s0).zones; }

function sampleFields(t, alpha) {
  const a = sampleAt(t), N = S.nav.N, d0 = a.s0.dens, d1 = a.s1.dens, j0 = a.s0.jam, j1 = a.s1.jam, f = a.f, q = 1 / DENS_Q, data = S.scene.heatData;
  const kH = 255 / M3.HEAT_MAX, u = JAM_LIMIT * 0.75, jk = 255 / (JAM_LIMIT * 0.5);
  for (let c = 0; c < N; c++) {
    heatDisp[c] += ((d0[c] + (d1[c] - d0[c]) * f) * q - heatDisp[c]) * alpha; jamDisp[c] += ((j0[c] + (j1[c] - j0[c]) * f) * q - jamDisp[c]) * alpha;
    const h = heatDisp[c] * kH, j = (jamDisp[c] - u) * jk; data[2 * c] = h > 255 ? 255 : h; data[2 * c + 1] = j < 0 ? 0 : j > 255 ? 255 : j;
  }
  S.scene.tHeat.needsUpdate = true; wegeZeigen(a.s0.t === 0 ? a.s1.wege : a.s0.wege, a.s1.wege, f);
}
// Laufwege der letzten 15 Minuten, fertig aus der Vorberechnung (oder aus der Momentaufnahme am Anfang)
function wegeZeigen(w0, w1, f) { const d = S.scene.trailData; for (let c = 0; c < d.length; c++) d[c] = w0[c] + (w1[c] - w0[c]) * f; S.scene.tTrail.needsUpdate = true; }

// ------------------------------------------------------------------ Figuren

let person = 0;
function setz(x, z, dir, gang, h, fuss) { const o = person++ * 4, I = S.scene.inst, L = S.scene.look; I[o] = x; I[o + 1] = z; I[o + 2] = dir; I[o + 3] = gang; L[o] = h; L[o + 1] = Math.floor(h * 4799) % 60; L[o + 2] = 0.93 + 0.13 * ((h * 91.7) % 1); L[o + 3] = fuss; }
function figuren(gang) {
  const { sim, scene, model } = S; person = 0;
  for (const b of model.booths) for (let i = 0; i < b.staff.length; i++) { const q = b.staff[i]; setz(q.x, q.z, q.dir, 0, ((b.seed >>> 3) % 977 / 977 + i * 0.37) % 1, q.y || 0); }
  const cap = scene.FIG_CAP;
  if (S.mode === 'lauf') {
    const { x, z, vx, vz, state, speed, dir, target, sx, sz, ax, az } = sim;
    for (let a = 0; a < sim.n && person < cap; a++) {
      const st = state[a], h = (speed[a] * 7919.17) % 1; let g = 0, r = dir[a], fuss = 0;
      if (st === ST.WALK || st === ST.TOGATE) { const v = vx[a] * vx[a] + vz[a] * vz[a]; if (v > 0.02) { g = 1; r = Math.atan2(vx[a], vz[a]); } } else if (st === ST.ENTER) { g = 1; r = Math.atan2(sx[a] - x[a], sz[a] - z[a]); } else if (st === ST.EXIT) { g = 1; r = Math.atan2(ax[a] - x[a], az[a] - z[a]); } else if (st === ST.DWELL && model.booths[target[a]]?.sitzen) fuss = -0.42;
      setz(x[a], z[a], r, S.halt || S.reduced ? 0.7 * g : g, h, fuss);
    }
  } else if (S.day.done) {
    // Zeitraffer: Standplätze füllen und leeren sich in fester Reihenfolge, in den Gängen steht so viel, wie die Dichte sagt
    const a = sampleAt(S.clockT), f = S.frac / S.day.weight; let anStand = 0;
    model.booths.forEach((b, i) => { const n = Math.min(b.spots.length / 2, Math.round(lerp(a.s0.occB[i], a.s1.occB[i], a.f) * f)); anStand += n; for (let k = 0; k < n && person < cap; k++) setz(b.spots[2 * k], b.spots[2 * k + 1], b.spotDir[k], 0, (k * 0.6180339 + i * 0.137) % 1, b.sitzen ? -0.42 : 0); });
    const soll = Math.max(0, lerp(a.s0.inHall, a.s1.inHall, a.f) * f - anStand), { W, cs, owner } = S.nav, reach = model.grid.reach; let sum = 0; for (let c = 0; c < S.nav.N; c++) if (!owner[c] && reach[c]) sum += heatDisp[c];
    const q = sum > 0 ? soll / sum : 0; for (let c = 0; c < S.nav.N && person < cap; c++) if (!owner[c] && reach[c]) { const u = (Math.sin(c * 12.9898) * 43758.5453) % 1, v = u < 0 ? u + 1 : u; if (heatDisp[c] * q > v) setz((c % W + 0.2 + 0.6 * ((v * 7.3) % 1)) * cs, (((c / W) | 0) + 0.2 + 0.6 * ((v * 31.7) % 1)) * cs, v * 700 % 6.28, 0.6, (v * 53.1) % 1, 0); }
  }
  let nf = 0;
  if (gang) { const k = S.rig.camera.position, I = scene.inst, L = scene.look; for (let i = 0; i < person && nf < scene.FEIN_CAP; i++) if (Math.hypot(I[4 * i] - k.x, I[4 * i + 1] - k.z) < FEIN) { for (let q = 0; q < 4; q++) { scene.feinInst[4 * nf + q] = I[4 * i + q]; scene.feinLook[4 * nf + q] = L[4 * i + q]; } nf++; } }
  scene.setFigures(person, { fade: smooth(S.wechsel), scale: gang ? 1 : clamp(S.rig.cur.dist / 190, 1.0, 1.45), nf, nah: gang ? FEIN : 0 });
}

// ------------------------------------------------------------------ Kamera

// Lange Hallen auf hohen Bildschirmen längs drehen, wenn das Modell dadurch spürbar grösser wird
function shouldTurn(el, o, bias) { const { rig, model } = S; if (model.size.w < model.size.d * 1.15) return false; return rig.overview(-90, el, o).dist * bias < rig.overview(0, el, o).dist; }
// Richtung je Fenstergrösse einmal festlegen: Öffnet sich später eine Karte, dreht die Halle nicht mit
function gedreht() { const v = S.rig.view, id = [v.w, v.h].join('|'); if (S.turn.id !== id) S.turn = { id, v: v.w < v.h * 1.1 && shouldTurn(50, { pad: 1.05 }, 1.05) }; return S.turn.v; }

function desiredPose() {
  const { rig, model } = S, c = S.chapter, p = S.p, turn = gedreht(), az = (a) => (turn ? -90 + (a + 16) * 0.6 : a), schmal = rig.view.w < rig.view.h, k = S.time * 0.05;
  if (c <= 2) {
    const oben = rig.overview(turn ? -90 : 0, 89.3, { box: 'paper', pad: 1.03, fov: 26 });
    if (c === 1) { if (!S.reduced) oben.dist *= lerp(1.06, 1, smooth(p)); return oben; }
    const o = rig.overview(az(-15), schmal ? 52 : 45, { box: 'paper', pad: schmal ? 1.0 : 1.01, fov: 32 }); return S.lineUser !== null || p >= 0.5 ? o : rig.mix(oben, o, smooth(ramp(p, 0, 0.46)));
  }
  if (c === 3) {
    if (S.walkOn && p >= WALK && S.pfad) return M3.gangPose(S.pfad, Math.min(1, (p - WALK) / (DA - WALK)), rig.view, model.size.h);
    return rahmen(rig.overview(az(-12), 58, { pad: 1.04 }), model.booths[S.selected], S.route);
  }
  if (c === 4) { const o = rig.overview(az(14), 50, { pad: 1.03 }); o.az += Math.sin(k) * 0.05; return nahe(o, 0.38, 0.94); }
  if (c === AUSBAU) return nahe(rig.overview(az(-14), 56 - 16 * clamp((rig.view.w / rig.view.h - 1.55) / 0.7, 0, 1), { pad: 1.03 }), 0.56, 0.75);     // flacher, wenn der Platz breit und niedrig ist
  const b = model.booths[S.dein], f = { S: 0, N: 180, E: 90, W: -90 }[b.front], v = rig.view, frei = Math.min(v.w - v.left - v.right, (v.h - v.top - v.bottom) * 1.5);
  return { tx: b.cx, ty: 3.2, tz: b.cz, az: (f - 28) * Math.PI / 180 + Math.sin(k * 1.6) * 0.14, el: 0.36, dist: Math.max(b.w, b.d) * 1.45 * clamp(900 / Math.max(260, frei), 0.95, 2.7), fov: 36, ox: (v.left - v.right) / 2 + (v.w > v.h ? v.w * 0.03 : 0), oy: (v.top - v.bottom) / 2 };
}
// Bild auf Tor, Weg und Stand ziehen
function rahmen(o, b, route) {
  if (!b || !route) return o; let x0 = b.bx0, x1 = b.bx1, z0 = b.bz0, z1 = b.bz1; for (const [x, z] of route.points) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
  const v = S.rig.view, t = [(x0 + x1) / 2, 1, (z0 + z1) / 2], f = S.rig.fitDist(o.az, o.el, o.fov, { x0, x1, y0: 0, y1: b.top + 2, z0, z1 }, t, v.w < v.h ? 1.14 : 1.42), dist = clamp(f.dist, 62, o.dist), m = f.extent(dist) || { cx: 0, cy: 0 };
  o.tx = t[0]; o.ty = t[1]; o.tz = t[2]; o.dist = dist; o.ox = (v.left - v.right) / 2 - m.cx * v.w / 2; o.oy = (v.top - v.bottom) / 2 + m.cy * v.h / 2; return o;
}
// Zum gewählten Stand hinrücken: weit = kleinster Abstand (Anteil der Übersicht), zug = wie stark die Bildmitte zum Stand wandert
function nahe(o, weit, zug) {
  if (S.selected < 0) return o; const b = S.model.booths[S.selected], { w, d } = S.model.size, v = S.rig.view;
  o.tx = lerp(o.tx, b.cx, zug); o.tz = lerp(o.tz, b.cz, zug); o.dist *= clamp(weit - 0.06 + Math.max(b.w, b.d) / Math.max(w, d), weit, 0.9);
  if (zug > 0.9) { o.ox = (v.left - v.right) / 2; o.oy = (v.top - v.bottom) / 2; } return o;
}

// ------------------------------------------------------------------ Grösse und Qualität

function resize() {
  if (!S.scene) return; ui.fitNote();
  const r = ui.stage.getBoundingClientRect(), w = Math.max(200, Math.round(r.width)), h = Math.max(200, Math.round(r.height)), dpr = Math.max(0.6, Math.min(devicePixelRatio || 1, 2) * S.dprScale);
  renderer.setPixelRatio(dpr); renderer.setSize(w, h, false); S.scene.resize(w, h, dpr); S.rig.setView(w, h, ui.insets()); S.insetsDirty = false; ui.fitScale();
}
function touch() { S.dirty = Math.max(S.dirty, 3); S.tagsDirty = true; }
function zeichne() { if (!S.scene || S.lost) return; if (S.free) S.rig.updateFree(); else S.rig.apply(S.rig.cur); S.scene.render(S.rig.camera, { gang: S.inAisle ? 1 : 0, spiegel: S.inAisle && !S.spar ? 1 : 0 }); }

// ------------------------------------------------------------------ Ein Bild

const TIPP = (s, t) => s.slice(0, Math.round(s.length * clamp(t, 0, 1)));
function update(dt, forceSnap) {
  const { scene, rig, model } = S, snap = forceSnap || S.snap, laeuft = !S.halt && !S.reduced && dt > 0; let c = S.chapter;

  // Kapitel läuft
  if (!S.halt && !S.free && S.p < 1 && DUR[c] > 0) { const bis = c === 3 && !S.walkOn ? WALK - 0.02 : 1; if (S.p < bis) S.p = Math.min(bis, S.p + dt / DUR[c]); }
  if (S.playing && !S.free) { if (S.p >= 1 && c < LETZTES) { S.hold += dt; if (S.hold > (c === 3 ? 0.9 : 0.1)) { go(c + 1); c = S.chapter; } } else if (c >= LETZTES) setPlaying(false); }
  if (c === 4 && S.playing && !S.vonHand) { const r = Math.min(S.beispiele.length - 1, Math.floor(S.p * S.beispiele.length)); if (r !== S.reihe) { S.reihe = r; waehle(S.beispiele[r]); } }
  if (laeuft) S.time += dt;

  // Lichtlinie: folgt dem Finger rasch, im Ablauf genau
  const ziel = linieZiel(), genau = c === 2 && S.lineUser === null && S.line <= ziel + 1;
  if (snap || genau) S.line = ziel; else { const d = ziel - S.line, v = (c === 2 && S.lineUser !== null && S.lineUser < 0.995 ? 500 : 170) * dt; S.line += clamp(d * (1 - Math.exp(-dt / 0.07)), -v, v); if (Math.abs(ziel - S.line) < 0.05) S.line = ziel; }
  const w = model.size.w, sicht = c === 2 || (S.line > -2 && S.line < w + 4) ? smooth(ramp(S.line, scene.layout.x0 - 4, scene.layout.x0 + 3)) * (1 - smooth(ramp(S.line, w + 1, w + 9))) : 0;
  S.linie = sicht; scene.U.uTime.value = S.time;
  if (c === 2) { const x = S.line; ui.setCounters(model.booths.filter((b) => b.cx < x).length, model.gates.filter((g) => g.cx < x + 0.5).length, model.area * clamp(x / w, 0, 1)); }

  // Figuren: Sie beleben das Bild, alles daran ist simuliert
  const lauf = S.mode === 'lauf', gangSoll = c === 3 && S.walkOn && S.p >= WALK && !S.free;
  if (lauf && laeuft && navReady(S.nav)) {
    const tempo = gangSoll ? 1 : c === 3 || c === 4 ? 3 : c === AUSBAU ? 10 : c === LETZTES ? 2.5 : 5;
    let ds = Math.min(dt * tempo, 6); if (S.sim.t + ds > dayLen()) { if (S.day.done) seek(peakTime()); ds = 0; } const n = Math.max(1, Math.ceil(ds / 0.6)); for (let i = 0; i < n && ds > 0; i++) S.sim.step(ds / n); S.clockT = S.sim.t;
  } else if (!lauf) {
    if (S.dayPlaying && !S.halt) { S.clockT += dt * dayLen() / DAY_PLAY_SEC; if (S.clockT >= dayLen()) { S.clockT = dayLen(); S.dayPlaying = false; } }
    else if (!S.dayPlaying) { S.scrubIdle += dt; if (S.scrubIdle > 0.6 || snap) seek(S.clockT); }
  }
  S.wechsel = snap ? 1 : Math.min(1, S.wechsel + dt / 0.35);

  // Laufwege und Dichte gibt es nur im Block «Ausbau», und dort erst auf Knopfdruck
  const daten = c === AUSBAU, ka = snap ? 1 : 1 - Math.exp(-dt / 0.3);
  const want = { trail: daten && S.layers.trail ? 1 : 0, heat: daten && S.layers.heat && S.day.done ? 1 : 0, jam: daten && S.day.done && (S.layers.heat || S.layers.trail) ? 1 : 0 };
  for (const q in want) { S.amt[q] += (want[q] - S.amt[q]) * ka; if (Math.abs(want[q] - S.amt[q]) < 0.004) S.amt[q] = want[q]; }
  scene.set({ line: S.line, linie: S.linie }); scene.setLayers({ ...S.amt, grey: Math.max(S.amt.heat, S.amt.trail * 0.75) });
  S.heatTick += dt; if (S.day.done && (S.heatTick > 0.14 || snap || !lauf)) { sampleFields(S.clockT, snap ? 1 : lauf ? 1 - Math.exp(-S.heatTick / 0.5) : 0.4); S.zones = zonesNow(); S.heatTick = 0; }

  // Standkarte: auf und zu im Ablauf
  const soll = karteSoll(); if (soll !== S.karteAn) { S.karteAn = soll; refreshCard(); S.insetsDirty = true; S.tagsDirty = true; }

  // Kamera: zwischen Übersicht und Gang wird geschnitten, mit weicher Blende
  if (S.insetsDirty) { rig.setView(rig.view.w, rig.view.h, ui.insets()); S.insetsDirty = false; }
  const cut = gangSoll !== S.inAisle; if (cut) { S.inAisle = gangSoll; ui.setDriving(gangSoll); scene.imGang(gangSoll); refreshCard(); S.insetsDirty = true; }
  if (S.free) { rig.updateFree(); rig.readBack(); } else rig.follow(desiredPose(), dt, snap || cut, gangSoll ? 0.1 : c === 2 && S.p < 0.5 ? 0.12 : 0.28);
  if (cut && !snap) S.fade = 0; else S.fade = snap ? 1 : Math.min(1, S.fade + dt / 0.3);
  ui.setFade(Math.min(smooth(S.fade), c === 3 && S.walkOn && !snap && S.p < WALK ? 1 - ramp(S.p, WALK - 0.02, WALK - 0.002) : 1));
  if (c === 3 && S.route) {
    scene.routeBis(S.p < 0.26 && !S.free ? S.route.length * easeInOut(ramp(S.p, 0.1, 0.24)) + 0.5 : 1e6);
    if (S.playing && S.p < 0.14) ui.tippe(TIPP(model.booths[S.selected].name, S.p / 0.09));
  }
  figuren(gangSoll);

  // Oberfläche: Zahlen fünfmal pro Sekunde, Etiketten jedes Bild
  S.uiTick += dt; const tick = S.uiTick > 0.2 || snap || S.tagsDirty; if (tick) { S.uiTick = 0; S.tagsDirty = false; if (c === AUSBAU) updateNumbers(); buildTags(gangSoll); } placeTags(tick);
  if (c !== AUSBAU) ui.setProgress(c, S.p);
  if (c === 2) { const x = clamp(S.line, -3, w), L = scene.layout, a = rig.project(x, 0, model.size.d + L.unit * 0.012, { }), b = rig.project(x, 0, 0, {}); ui.setLinie(clamp(a.x, 34, rig.view.w - 34), clamp(a.y, 60, rig.view.h - 60), clamp((x + 3) / (w + 3), 0, 1), Math.abs(b.x - a.x) > Math.abs(b.y - a.y)); }
  S.snap = false;
}

function updateNumbers() {
  const { model, day } = S; ui.setClock(model.day.open + S.clockT / 3600, S.dayPlaying);
  const k = { ready: day.done, now: null, jams: S.zones.length, jamNear: S.zones[0]?.near || '' };
  if (day.done) { const a = sampleAt(S.clockT); k.now = lerp(a.s0.inHall, a.s1.inHall, a.f); }
  ui.setZahlen(k); if (S.selected >= 0) refreshCard();
}

const P = { x: 0, y: 0, z: 0 }; let tagList = [];
function buildTags(gang) {
  const { model, rig, chapter: c } = S, list = [], small = rig.view.w < 760, esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const cut = (s) => (s.length > 18 ? s.split(' ').reduce((a, w) => ((a + ' ' + w).length > 18 ? a : a + ' ' + w)) : s), short = (s) => (small && model.booths.filter((b) => cut(b.name) === cut(s)).length < 2 ? cut(s) : s), top = (b) => [b.cx, b.top + 0.6, b.cz];
  if (gang || ((c === LETZTES || c <= 2) && !S.free)) { tagList = []; return; }
  const dichte = c === AUSBAU && S.layers.heat && S.day.done;
  for (const b of model.booths) {
    if (b.index === S.selected || b.index === S.hovered) continue; const n = dichte ? occNow(b.index) : 0; if (dichte && n < 1) continue;
    list.push({ at: top(b), html: esc(short(b.name)) + (dichte ? ` <b>${Math.round(n)}</b>` : ''), cls: dichte ? (n >= b.capacity * 0.97 ? 'full' : '') : 'name', prio: dichte ? n : b.area });
  }
  if (c === AUSBAU && S.amt.jam > 0.5) for (const z of S.zones.slice(0, 2)) list.push({ at: [z.x, 2.5, z.z], html: `Engpass <b>${fmtDec(z.peak)}</b> pro m²`, cls: 'jam', prio: 1e6 + z.peak });
  if (S.route && (c === 3 || S.free)) list.push({ at: [S.route.points[0][0], 4.2, S.route.points[0][1]], html: 'Tor ' + esc(S.route.gate), cls: 'tor', prio: 9e6 });
  if (S.hovered >= 0 && S.hovered !== S.selected) list.push({ at: top(model.booths[S.hovered]), html: esc(model.booths[S.hovered].name), cls: '', prio: 5e6, force: true });
  if (S.selected >= 0) { const b = model.booths[S.selected]; list.push({ at: top(b), html: esc(b.name) + (S.route && c === 3 ? ` <b>${Math.round(S.route.length)} m</b>` : ''), cls: 'sel', prio: 1e7, force: true }); }
  tagList = list;
}
function placeTags(choose) {
  const { rig } = S, v = rig.view, eng = v.w < 760; for (const it of tagList) { const q = rig.project(...it.at, P); it.x = q.x; it.y = q.y; it.off = q.z > 1 || q.z < -1; }
  ui.placeTags(tagList, S.chapter === AUSBAU ? (eng ? 4 : 6) : S.free ? (eng ? 7 : 12) : eng ? 5 : 9, v, choose);
}

// ------------------------------------------------------------------ Tagesbericht

let berichtHtml = null;
function seiten() { if (!berichtHtml) berichtHtml = berichtSeiten(S.model, S.nav, S.day, 'Erfundene Messe, simulierte Besucher. Demo von Marius König'); return berichtHtml; }

// ------------------------------------------------------------------ Schleife

function frame(ms) {
  requestAnimationFrame(frame);
  if (!S.scene || S.hidden || S.lost || !S.inView || document.documentElement.classList.contains('br-offen')) { S.lastMs = 0; return; }
  const dt = S.lastMs ? Math.min(0.2, (ms - S.lastMs) / 1000) : 0.016; S.lastMs = ms;
  if (motive && S.time > 0.25) { motive = S.scene.motivSchritt(); }                    // Bildschirmmotive nach und nach zeichnen, solange der Plan liegt
  const bewegt = !S.halt && !S.reduced || S.playing || S.fade < 1 || S.wechsel < 1 || S.free || S.dirty > 0 || S.mode === 'scrub' || (S.p < 1 && DUR[S.chapter] > 0 && !S.halt); if (!bewegt) return;
  if (S.dirty > 0) S.dirty--; const ruhig = poseKey(); if (ruhig) S.dirty = Math.max(S.dirty, 2);
  const t0 = performance.now(); update(dt, false); S.scene.render(S.rig.camera, { gang: S.inAisle ? 1 : 0, spiegel: S.inAisle && !S.spar ? 1 : 0 }); if (!S.planWeg) { S.planWeg = true; setTimeout(() => ui.setPlanbild(null), 500); }
  // Bildzeit beobachten: zuerst sinkt die Auflösung, dann schaltet der Sparbetrieb ein. «Ausschalten» gilt bis zum Neuladen
  S.frameAcc += Math.max(performance.now() - t0, dt * 1000 * 0.999); if (++S.frameN < 50) return;
  const avg = S.frameAcc / S.frameN; S.frameAcc = 0; S.frameN = 0; if (S.sparWahl === 'voll') return;
  if (avg > 36) { S.fast = 0; if (S.dprScale > 0.62) { S.dprScale = Math.max(0.6, S.dprScale * 0.8); resize(); zeichne(); } else if (!S.spar) setSpar(true); }
  else if (avg < 18.5 && S.dprScale < 1) { if (++S.fast >= 6) { S.dprScale = Math.min(1, S.dprScale * 1.15); S.fast = 0; resize(); zeichne(); } } else S.fast = 0;
}
let motive = true, lastPose = '';
function poseKey() { const c = S.rig.cur, key = `${c.tx.toFixed(2)}|${c.tz.toFixed(2)}|${c.az.toFixed(4)}|${c.el.toFixed(4)}|${c.dist.toFixed(2)}|${S.line.toFixed(1)}|${S.amt.heat.toFixed(2)}|${S.amt.trail.toFixed(2)}`, neu = key !== lastPose; lastPose = key; return neu; }

// ------------------------------------------------------------------ Test-Haken: funktioniert auch mit angehaltener Schleife (Adresse mit #test), jedes Bild wird einzeln gerechnet

function installHook() {
  window.__demo = {
    goto(n, p) { setPlaying(false); go(n, true); if (p !== undefined) { S.p = p; if (n === 3) S.walkOn = p >= WALK; } S.karteAn = karteSoll(); refreshCard(); return this.state(); },
    play(an = true) { setPlaying(an); return S.playing; },
    linie(v) { S.lineUser = v; return this.state(); },
    setTime(h) { if (!S.day.done) return 'Tag wird noch berechnet'; seek((h - S.model.day.open) * 3600); return this.state(); },
    layer(name, an) { S.layers[name] = !!an; ui.setLayers(S.layers, S.proFigur); S.insetsDirty = true; return { ...S.layers }; },
    umziehen(ort) { umziehen(ort); return S.ort; },
    free(an) { setFree(!!an); return S.free; }, spar(an) { setSpar(!!an); return S.proFigur; }, name(t) { S.deinName = t; S.scene.setStandName(S.dein, t); },
    select(id) { const b = S.model.booths.find((q) => q.id === id || q.index === id); S.vonHand = true; waehle(b ? b.index : -1); return b?.name; },
    renderOnce() { resize(); S.snap = true; update(0, true); update(0, true); zeichneTest(); ui.setPlanbild(null); return this.state(); },
    tick(dt = 0.033, n = 1) { for (let i = 0; i < n; i++) update(dt, false); zeichneTest(); return this.state(); },
    ortAufBild(id) { const b = S.model.booths.find((q) => q.id === id), q = S.rig.project(b.cx, b.top * 0.5, b.cz, {}), r = canvas.getBoundingClientRect(); return [r.left + q.x, r.top + q.y]; },
    state() { return { ort: S.ort, chapter: S.chapter, p: +S.p.toFixed(3), playing: S.playing, halt: S.halt, free: S.free, line: +S.line.toFixed(1), navReady: navReady(S.nav), dayReady: S.day.done, mode: S.mode, clock: +(S.model.day.open + S.clockT / 3600).toFixed(3), figures: S.sim.n, perFigure: +S.proFigur.toFixed(2), gang: S.inAisle, zones: S.zones.length, turn: S.turn.v, selected: S.selected >= 0 ? S.model.booths[S.selected].id : '', karte: S.karteAn, layers: { ...S.layers }, spar: S.spar, dprScale: S.dprScale, booths: S.model.booths.length, tris: renderer.info.render.triangles, worker: S.dayBy, aspekt: +S.rig.camera.aspect.toFixed(3) }; }
  };
}
function zeichneTest() { S.scene.render(S.rig.camera, { gang: S.inAisle ? 1 : 0, spiegel: S.inAisle && !S.spar ? 1 : 0 }); }
