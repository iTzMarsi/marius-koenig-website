// 3D-Ansicht der Pergola (three.js): Kamera, Masslinien, Zeichnen nach Bedarf, Bilder auf Bestellung.
// Gezeichnet wird nur, wenn sich etwas ändert: keine Dauerschleife. Steht alles still, folgt das Feinbild (feinbild.js).
// Licht: licht.js, Pergola: pergola.js, Haus und Garten: umgebung.js.

import * as THREE from 'three';
import { OrbitControls } from '../vendor/OrbitControls.js';
import { konstruktion, REGELN } from './konstruktion.js';
import { baueLicht } from './licht.js';
import { baueUmgebung } from './umgebung.js';
import { erstellePergola, ZERLEGT_HOEHE } from './pergola.js';
import { erstelleFeinbild } from './feinbild.js';

const lerp = (a, b, t) => a + (b - a) * t;
const weich = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

// Feste Ansichten: Winkel um die Hochachse (az) und von oben (pol), in Radiant
const ANSICHTEN = {
  schraeg: { az: 0.6, pol: 1.29 },
  vorne: { az: 0, pol: 1.44 },
  oben: { az: 0, pol: 0.24 },
  innen: { az: Math.PI + 0.42, pol: 1.6, innen: true }, // unter dem Dach stehen, Blick in den Garten
  teile: { az: 0.62, pol: 1.3, teile: true },           // zerlegt: jede Lage hebt sich ab
  karte: { az: 0.6, pol: 1.32, nah: 0.86 }              // für die kleinen Bilder in den Optionen
};
const BLICKWINKEL = 32;
const BLICKWINKEL_INNEN = 64;
const PROBEN = 48;         // so viele Bilder mittelt das Feinbild auf der Bühne

export function erstelleSzene(canvas, { testmodus = false, ruhig = false } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping; // hält Holzfarben und das Weiss der Wand farbtreu
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;           // Schatten nur neu rechnen, wenn sich die Pergola oder das Licht ändert

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(BLICKWINKEL, 1.5, 0.1, 420);
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const textur = (c, wdh = [1, 1], farbe = true) => {
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(wdh[0], wdh[1]);
    if (farbe) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = maxAniso;
    return t;
  };

  const licht = baueLicht(scene, renderer);
  const bau = erstellePergola(textur);
  scene.add(bau.gruppe);
  const umg = baueUmgebung(scene, textur, new THREE.MeshStandardMaterial({ color: 0x3a3e41, roughness: 0.55, metalness: 0.5 }));
  const feinbild = erstelleFeinbild(renderer);

  // Licht des LED-Bands am Abend. Im Feinbild wandern die drei Punkte das Band entlang und wirken wie eine Linie.
  const ledLichter = [0, 1, 2].map(() => {
    const l = new THREE.PointLight(0xffcf9c, 0, 10, 1.7);
    l.visible = false;
    scene.add(l);
    return l;
  });

  // ---------- Masslinien ----------
  const masse = new THREE.Group();
  scene.add(masse);
  const linieTag = new THREE.Color('#1F3D2F'), linieAbend = new THREE.Color('#F5ECDD');
  const mLinie = new THREE.MeshBasicMaterial({ color: linieTag.clone(), fog: false });
  const dims = ['breite', 'tiefe', 'hoehe'].map((name) => {
    const gruppe = new THREE.Group();
    masse.add(gruppe);
    return { name, gruppe, a: new THREE.Vector3(), b: new THREE.Vector3(), text: '' };
  });
  const linienGeo = new THREE.BoxGeometry(1, 1, 1);
  function baueMasse(k, z0) {
    const d = 0.022, yB = 0.014;
    const strich = (dim, x, y, z, lx, ly, lz, rot) => {
      const m = new THREE.Mesh(linienGeo, mLinie);
      m.scale.set(lx, ly, lz);
      m.position.set(x, y, z);
      if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
      dim.gruppe.add(m);
    };
    for (const dim of dims) dim.gruppe.clear();
    const [breite, tiefe, hoehe] = dims;
    // Breite: vorne am Boden
    const zB = z0 + k.D + 0.8;
    strich(breite, 0, yB, zB, k.W, 0.006, d);
    for (const x of [-k.W / 2, k.W / 2]) {
      strich(breite, x, yB, zB - 0.3, d * 0.7, 0.006, 0.8);
      strich(breite, x, yB, zB, d, 0.006, 0.26, [0, Math.PI / 4, 0]);
    }
    breite.a.set(-k.W / 2, 0.02, zB);
    breite.b.set(k.W / 2, 0.02, zB);
    breite.text = `${k.W.toFixed(2)} m`;
    // Tiefe: rechts am Boden
    const xT = k.W / 2 + 0.8;
    strich(tiefe, xT, yB, z0 + k.D / 2, d, 0.006, k.D);
    for (const z of [z0, z0 + k.D]) {
      strich(tiefe, xT - 0.3, yB, z, 0.8, 0.006, d * 0.7);
      strich(tiefe, xT, yB, z, 0.26, 0.006, d, [0, Math.PI / 4, 0]);
    }
    tiefe.a.set(xT, 0.02, z0);
    tiefe.b.set(xT, 0.02, z0 + k.D);
    tiefe.text = `${k.D.toFixed(2)} m`;
    // Höhe: am Pfosten vorne links, bis Unterkante Pfette
    const xH = -k.W / 2 - 0.42, zH = z0 + k.D;
    strich(hoehe, xH, k.H / 2, zH, d, k.H, d);
    for (const y of [0.012, k.H]) {
      strich(hoehe, xH + 0.12, y, zH, 0.5, d * 0.7, d * 0.7);
      strich(hoehe, xH, y, zH, 0.26, d, d, [0, 0, Math.PI / 4]);
    }
    hoehe.a.set(xH, 0, zH);
    hoehe.b.set(xH, k.H, zH);
    hoehe.text = `${k.H.toFixed(2)} m`;
  }

  // ---------- Zustand und Übergänge ----------
  let cfg = null;
  const ist = { W: 4, D: 3, H: 2.4, z0: 0, nacht: 0, teile: 0 };
  const ziel = { ...ist };
  let k = null;              // Konstruktion, die gerade in der Szene steht
  let steht = '';            // wessen Pergola steht: 'buehne' oder der Name eines Bildauftrags
  let neuBauen = true;
  let modus = 'aussen';
  let gewaehlt = null;       // hervorgehobene Bauteile auf der Bühne
  let stehtNacht = -1, stehtLed = null;

  // Stellt die Szene auf einen Zustand s = { cfg, W, D, H, z0, nacht, teile, masse, einrichtung, figur }
  function stelle(s, name) {
    k = konstruktion({ ...s.cfg, breite: s.W, tiefe: s.D, hoehe: s.H });
    bau.setzeHolz(s.cfg.holz, s.cfg.lasur);
    bau.gruppe.position.z = s.z0;
    bau.hebeHervor(name === 'buehne' ? gewaehlt : null);
    bau.baue(k, s.cfg, s.teile);
    baueMasse(k, s.z0);
    masse.visible = s.masse;
    umg.einrichten(k, s.z0);
    umg.moebel.visible = s.einrichtung;
    umg.mensch.visible = s.figur;
    licht.ziel(s.z0 + k.D / 2);
    wendeZeitAn(s.nacht, s.cfg.led);
    steht = name;
    schattenAlt = true;
  }
  function wendeZeitAn(n, led) {
    if (n === stehtNacht && led === stehtLed) { licht.live(); return; }
    stehtNacht = n;
    stehtLed = led;
    licht.zeit(n);
    umg.zeit(n);
    bau.zeit(n, led);
    mLinie.color.lerpColors(linieTag, linieAbend, n);
    const an = !!led && n > 0.02;
    for (const l of ledLichter) { l.visible = an; l.intensity = n * 4.6; }
    schattenAlt = true;
  }
  const buehnenZustand = () => ({
    cfg, W: ist.W, D: ist.D, H: ist.H, z0: ist.z0, nacht: ist.nacht, teile: ist.teile,
    masse: cfg.masse !== false && ist.teile < 0.02, einrichtung: ist.teile < 0.35, figur: modus !== 'innen' && ist.teile < 0.35
  });
  function baue() {
    stelle(buehnenZustand(), 'buehne');
    neuBauen = false;
    if (!fahrt) grenzen();
  }
  // LED-Punkte: i < 0 heisst fest (schnelles Bild), sonst wandern sie mit der Probe
  function stelleLed(i) {
    const halb = k.W / 2 - 0.15;
    ledLichter.forEach((l, j) => {
      const t = i < 0 ? (j - 1) * 0.62 : ((((i * 0.618 + j / 3) % 1) + 1) % 1) * 2 - 1;
      const vorne = i < 0 ? 0.5 : (i + j) % 2;
      l.position.set(t * halb, k.H - 0.02 + k.steigung * (1 - vorne), bau.gruppe.position.z + lerp(k.zHinten + 0.16, k.zVorne - k.bw / 2 - 0.08, vorne));
    });
  }

  // ---------- Kamera ----------
  let breite = 2, hoehe = 2;
  let randOben = 0, randUnten = 0; // Pixel, die oben und unten von Bedienleisten verdeckt sind
  const steuerung = (() => {
    // Mausrad soll die Seite rollen, nicht zoomen. Zoom mit Strg + Rad, zwei Fingern oder den Knöpfen.
    canvas.addEventListener('wheel', (e) => { if (!e.ctrlKey && !e.metaKey) e.stopImmediatePropagation(); }, { capture: true, passive: true });
    const s = new OrbitControls(camera, canvas);
    // Am Handy: senkrecht wischen rollt die Seite, seitlich ziehen dreht die Pergola, zwei Finger zoomen und kippen.
    // OrbitControls setzt selbst «none», darum hier danach überschreiben.
    canvas.style.touchAction = 'pan-y';
    s.touches.TWO = THREE.TOUCH.DOLLY_ROTATE;
    // Sobald zwei Finger aufliegen, gehört die Geste dem Bild, bis alle Finger weg sind. Ohne diese Sperre hält der
    // Browser zwei Finger, die sich nach oben oder unten bewegen, für ein Rollen der Seite und bricht das Zoomen ab.
    let zuZweit = false;
    const halt = (e) => {
      if (e.touches.length > 1) zuZweit = true;
      if (zuZweit && e.cancelable) e.preventDefault();
    };
    const frei = (e) => { if (e.touches.length === 0) zuZweit = false; };
    canvas.addEventListener('touchstart', halt, { passive: false });
    canvas.addEventListener('touchmove', halt, { passive: false });
    canvas.addEventListener('touchend', frei, { passive: true });
    canvas.addEventListener('touchcancel', frei, { passive: true });
    // Safari kennt eigene Zoom-Ereignisse für die ganze Seite: Über dem Bild soll nur das Bild zoomen
    canvas.addEventListener('gesturestart', (e) => e.preventDefault(), { passive: false });
    // Die erste Bewegung des Fingers entscheidet. Ohne diese Sperre käme von einem senkrechten Wisch
    // noch ein Stück Drehung an, bevor der Browser das Rollen übernimmt.
    const finger = new Map();
    const vorher = { capture: true }; // läuft vor den Hörern der Steuerung
    canvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch') finger.set(e.pointerId, { x: e.clientX, y: e.clientY, frei: false });
    }, vorher);
    canvas.addEventListener('pointermove', (e) => {
      const f = finger.get(e.pointerId);
      if (!f || f.frei) return;
      if (finger.size > 1) { for (const g of finger.values()) g.frei = true; return; } // zwei Finger: zoomen
      const dx = Math.abs(e.clientX - f.x), dy = Math.abs(e.clientY - f.y);
      if (dx >= 6 && dx >= dy) f.frei = true;      // seitlich: drehen
      else e.stopImmediatePropagation();           // unentschieden oder senkrecht: nichts drehen
    }, vorher);
    const los = (e) => finger.delete(e.pointerId);
    canvas.addEventListener('pointerup', los, vorher);
    canvas.addEventListener('pointercancel', los, vorher);
    s.enableDamping = !ruhig;
    s.dampingFactor = 0.09;
    s.enablePan = false;
    s.rotateSpeed = 0.75;
    s.zoomSpeed = 0.9;
    return s;
  })();
  let autoPass = true;
  let fahrt = null; // laufender Wechsel der Ansicht
  let ansichtName = 'schraeg';

  // Abstand, bei dem die ganze Pergola ins Bild passt. s: Masse, aspekt: Bildformat, frei: nicht verdeckter Anteil der Höhe
  function passend(s, aspekt, frei = 1) {
    const rad = 0.5 * Math.hypot(s.W + 1.5, s.D + 1.6, s.H + 0.6 + ZERLEGT_HOEHE * 1.05 * s.teile);
    const voll = Math.tan(THREE.MathUtils.degToRad(BLICKWINKEL) / 2);
    const v = Math.atan(voll * frei), h = Math.atan(voll * aspekt);
    return (rad / Math.sin(Math.min(v, h))) * 0.81;
  }
  const freieHoehe = () => Math.max(0.5, 1 - (randOben + randUnten) / Math.max(1, hoehe));
  function passDistanz() {
    if (modus === 'innen') return Math.max(1.2, ist.D - 0.75);
    return passend(ist, camera.aspect, freieHoehe());
  }
  function grenzen() {
    const innen = modus === 'innen';
    const pass = passDistanz();
    steuerung.minPolarAngle = innen ? 1.0 : 0.2;
    steuerung.maxPolarAngle = innen ? 1.9 : 1.53;
    steuerung.minAzimuthAngle = innen ? Math.PI - 1.15 : -1.42;
    steuerung.maxAzimuthAngle = innen ? Math.PI + 1.15 : 1.42;
    // nicht näher als 45 % der Übersicht: nah genug für die Holzverbindungen, ohne in den Tisch zu geraten
    steuerung.minDistance = innen ? 0.8 : pass * 0.45;
    steuerung.maxDistance = innen ? Math.max(1.4, ist.D - 0.2) : Math.max(24, pass * 1.6);
  }
  // Bild so verschieben, dass die Pergola in der freien Fläche zwischen den Leisten sitzt. dx, dy: Bruchteile eines Pixels
  function wendeRandAn(dx = 0, dy = 0) {
    const v = modus === 'innen' ? 0 : (randUnten - randOben) / 2;
    if (Math.abs(v) < 1 && !dx && !dy) camera.clearViewOffset();
    else camera.setViewOffset(breite, hoehe, dx, v + dy, breite, hoehe);
  }
  const mitteAussen = (s, v) => v.set(0, (s.H + 0.3 + ZERLEGT_HOEHE * s.teile) / 2, s.z0 + s.D / 2);
  function blickZiel(v = new THREE.Vector3()) {
    if (modus === 'innen') return v.set(0, 1.72, ist.z0 + ist.D - 0.3);
    return mitteAussen(ist, v);
  }
  const kugel = new THREE.Spherical(), versatz = new THREE.Vector3(), zielV = new THREE.Vector3();
  const kugelLesen = new THREE.Spherical(), versatzLesen = new THREE.Vector3();
  function setzeKamera(az, pol, dist, mitte) {
    kugel.set(dist, pol, az);
    camera.position.setFromSpherical(kugel).add(mitte);
    steuerung.target.copy(mitte);
    camera.lookAt(mitte);
  }
  function leseKamera() {
    versatzLesen.copy(camera.position).sub(steuerung.target);
    kugelLesen.setFromVector3(versatzLesen);
    return { az: kugelLesen.theta, pol: kugelLesen.phi, dist: kugelLesen.radius };
  }

  // versatz: Kamera steht etwas neben der Ansicht (für die Fahrt beim Einstieg)
  function ansicht(name, { sofort = false, dauer = 0.75, versatz: neben = null } = {}) {
    let A = ANSICHTEN[name];
    if (!A || name === 'karte') return false;
    if (neben) A = { ...A, az: A.az + neben.az, pol: A.pol + neben.pol, weit: neben.dist };
    if (A.teile !== !!ziel.teile) dauer = Math.max(dauer, 1.1);
    ansichtName = name;
    const von = { ...leseKamera(), fov: camera.fov, mitte: steuerung.target.clone() };
    const warInnen = modus === 'innen';
    modus = A.innen ? 'innen' : 'aussen';
    if (warInnen !== !!A.innen) neuBauen = true;
    ziel.teile = A.teile ? 1 : 0;
    if (!A.teile && gewaehlt) { gewaehlt = null; neuBauen = true; }
    autoPass = true;
    wendeRandAn();
    // Grenzen während der Fahrt weit öffnen, danach passend setzen
    steuerung.minDistance = 0.5; steuerung.maxDistance = 60; steuerung.minPolarAngle = 0.1; steuerung.maxPolarAngle = 1.9;
    steuerung.minAzimuthAngle = -Infinity; steuerung.maxAzimuthAngle = Infinity;
    fahrt = { von, nach: A, t: 0, dauer };
    if (sofort || ruhig || testmodus) { fahrt.t = 1; ist.teile = ziel.teile; neuBauen = true; }
    plane();
    return true;
  }
  function fahre(dt) {
    if (!fahrt) return false;
    fahrt.t = Math.min(1, fahrt.t + dt / fahrt.dauer);
    const e = weich(fahrt.t), v = fahrt.von, n = fahrt.nach;
    const mitte = zielV.lerpVectors(v.mitte, blickZiel(new THREE.Vector3()), e);
    camera.fov = lerp(v.fov, n.innen ? BLICKWINKEL_INNEN : BLICKWINKEL, e);
    camera.updateProjectionMatrix();
    setzeKamera(lerp(v.az, n.az, e), lerp(v.pol, n.pol, e), lerp(v.dist, passDistanz() * (n.weit || 1), e), mitte);
    if (fahrt.t >= 1) { fahrt = null; grenzen(); return false; }
    return true;
  }
  const beendeFahrt = () => { if (fahrt) { fahrt.t = 1; fahre(0); } };
  // Kamera folgt der Pergola, wenn sich Masse oder Standort ändern
  function folge(anteil) {
    if (fahrt) return false;
    const soll = blickZiel(zielV);
    versatz.copy(soll).sub(steuerung.target);
    let aktiv = false;
    if (versatz.lengthSq() > 1e-6) {
      steuerung.target.add(versatz);
      camera.position.add(versatz);
      aktiv = true;
    }
    if (autoPass) {
      const jetzt = leseKamera();
      const diff = passDistanz() - jetzt.dist;
      if (Math.abs(diff) > 0.02) {
        versatz.copy(camera.position).sub(steuerung.target).setLength(jetzt.dist + diff * anteil);
        camera.position.copy(steuerung.target).add(versatz);
        aktiv = true;
      }
    }
    return aktiv;
  }
  function zoom(faktor) {
    beendeFahrt(); // ein Zoom mitten im Ansichtswechsel soll nicht verloren gehen
    autoPass = false;
    const j = leseKamera();
    const neu = THREE.MathUtils.clamp(j.dist * faktor, steuerung.minDistance, steuerung.maxDistance);
    versatz.copy(camera.position).sub(steuerung.target).setLength(neu);
    camera.position.copy(steuerung.target).add(versatz);
    plane();
  }
  function drehe(dAz, dPol) {
    beendeFahrt();
    const j = leseKamera();
    const pol = THREE.MathUtils.clamp(j.pol + dPol, steuerung.minPolarAngle, steuerung.maxPolarAngle);
    setzeKamera(j.az + dAz, pol, j.dist, steuerung.target.clone()); // die Steuerung begrenzt den Winkel selbst
    beruehrt = true;
    plane();
  }
  // «Gedreht» gilt erst, wenn sich der Blick wirklich geändert hat.
  // Ein senkrechter Wisch am Handy rollt nur die Seite und soll nichts umschalten.
  let beruehrt = false, griff = null, gezogen = false;
  const hoerer = { start: [], gezeichnet: [], spar: [] };
  steuerung.addEventListener('start', () => { beendeFahrt(); griff = leseKamera(); gezogen = false; plane(); });
  steuerung.addEventListener('end', () => { griff = null; });
  steuerung.addEventListener('change', () => {
    plane();
    if (!griff) return;
    const j = leseKamera();
    if (Math.abs(j.az - griff.az) + Math.abs(j.pol - griff.pol) > 0.04 || Math.abs(j.dist - griff.dist) > 0.15) {
      griff = null;
      gezogen = true;
      beruehrt = true;
      for (const f of hoerer.start) f();
    }
  });
  canvas.addEventListener('wheel', (e) => { if (e.ctrlKey || e.metaKey) autoPass = false; }, { passive: true });
  canvas.addEventListener('touchstart', (e) => { if (e.touches.length > 1) autoPass = false; }, { passive: true });

  // Welches Bauteil liegt unter einem Punkt im Bild? (Ansicht «Teile»)
  const strahl = new THREE.Raycaster(), punkt = new THREE.Vector2();
  function teilBei(x, y) {
    const r = canvas.getBoundingClientRect();
    punkt.set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
    camera.updateMatrixWorld();
    strahl.setFromCamera(punkt, camera);
    const treffer = strahl.intersectObject(bau.gruppe, true).find((t) => t.object.userData.teil);
    return treffer ? treffer.object.userData.teil : null;
  }

  // ---------- Zeichnen: schnell in Bewegung, fein im Stillstand ----------
  const dprMax = Math.min(window.devicePixelRatio || 1, 2);
  const STUFEN = [1, 0.75, 0.55];
  let stufe = 0, langsam = 0, schnell = 0, voll = false; // voll: Der Besucher hat die volle Qualität verlangt
  let schmutzig = true, schattenAlt = true, raf = 0, sichtbar = true, laeuft = !testmodus, letzte = 0;
  let letzteDauer = 0, einzelTimer = 0, grob = false;
  const stapel = feinbild.kann ? feinbild.stapel() : null;
  let feinN = 0, feinSoll = PROBEN, feinAus = false, feinZeiten = 0, feinPause = 0, feinVersuche = 0;

  const pixel = (faktor) => Math.max(0.6, dprMax * faktor);
  function aufloesung(faktor) {
    const pr = pixel(faktor);
    if (Math.abs(pr - renderer.getPixelRatio()) > 0.01) {
      renderer.setPixelRatio(pr);
      renderer.setSize(breite, hoehe, false);
    }
  }
  function setzeStufe(neu) {
    if (neu === stufe) return;
    const war = stufe;
    stufe = neu;
    langsam = schnell = 0;
    if ((war === 2) !== (stufe === 2)) {
      licht.schattenGroesse(stufe === 2 ? 1024 : 2048);
      schattenAlt = true;
      for (const f of hoerer.spar) f(stufe === 2);
    }
  }
  // Das schnelle Bild: feste Sonne, ein Durchgang
  function zeichne() {
    if (steht !== 'buehne') baue();
    licht.live();
    stelleLed(-1);
    umg.schaue(camera);
    licht.himmel.position.copy(camera.position);
    if (schattenAlt) { renderer.shadowMap.needsUpdate = true; schattenAlt = false; }
    const t0 = performance.now();
    renderer.setRenderTarget(null);
    renderer.render(scene, camera);
    letzteDauer = performance.now() - t0;
    schmutzig = false;
    feinN = 0;
    for (const f of hoerer.gezeichnet) f();
  }
  // Eine Probe für das Feinbild: alles minim versetzt
  function probe(i, n, kamera, versetze, ziel) {
    licht.probe(i, n);
    stelleLed(i);
    renderer.shadowMap.needsUpdate = true;
    schattenAlt = true;
    versetze(((i * 0.7548776662) % 1) - 0.5, ((i * 0.5698402909) % 1) - 0.5);
    renderer.setRenderTarget(ziel);
    renderer.clear();
    renderer.render(scene, kamera);
  }
  function feinProbe() {
    if (steht !== 'buehne') baue();
    const w = Math.round(breite * renderer.getPixelRatio()), h = Math.round(hoehe * renderer.getPixelRatio());
    umg.schaue(camera);
    licht.himmel.position.copy(camera.position);
    if (feinN === 0) {
      stapel.beginne(w, h);
      licht.live();
      stelleLed(-1);
      renderer.shadowMap.needsUpdate = true;
      stapel.merkeGrund((z) => { renderer.setRenderTarget(z); renderer.clear(); renderer.render(scene, camera); });
    }
    stapel.dazu((z) => probe(feinN, feinSoll, camera, wendeRandAn, z));
    feinN += 1;
    wendeRandAn();
    const t = Math.min(1, Math.max(0, (feinN - 5) / 14));
    if (feinN > 5 || feinN === feinSoll) stapel.zeige(null, t * t * (3 - 2 * t));
  }

  function schritt(dt) {
    let aktiv = false;
    const anteil = ruhig ? 1 : 1 - Math.exp(-dt / 0.085);
    for (const n of ['W', 'D', 'H', 'z0']) {
      const d = ziel[n] - ist[n];
      if (d === 0) continue;
      if (Math.abs(d) < 0.004) ist[n] = ziel[n];
      else { ist[n] += d * anteil; aktiv = true; }
      neuBauen = true;
    }
    if (ist.teile !== ziel.teile) {
      const weg = ruhig ? 1 : dt / 1.0;
      ist.teile = ziel.teile > ist.teile ? Math.min(1, ist.teile + weg) : Math.max(0, ist.teile - weg);
      neuBauen = aktiv = true;
    }
    const dn = ziel.nacht - ist.nacht;
    if (dn !== 0) {
      const a = ruhig ? 1 : 1 - Math.exp(-dt / 0.22);
      if (Math.abs(dn) < 0.01) ist.nacht = ziel.nacht;
      else { ist.nacht += dn * a; aktiv = true; }
      if (steht === 'buehne') wendeZeitAn(ist.nacht, cfg.led); else neuBauen = true;
      schmutzig = true;
    }
    if (neuBauen && cfg) { baue(); schmutzig = true; }
    if (fahre(dt)) aktiv = true;
    if (folge(anteil)) aktiv = true;
    return aktiv;
  }

  function bild(t) {
    raf = -1;
    try {
      const roh = letzte ? t - letzte : 0;
      const dt = letzte ? Math.min(0.25, roh / 1000) : 0.016;
      letzte = t;
      const aktiv = schritt(dt);
      const bewegt = steuerung.update();
      let weiter = aktiv || bewegt;
      if (weiter || schmutzig) {
        if (weiter && !grob) { grob = true; aufloesung(STUFEN[stufe]); }
        zeichne();
        if (weiter) messe(roh);
        else if (grob) { grob = false; aufloesung(1); schmutzig = true; } // Bewegung vorbei: nächstes Bild in voller Schärfe
        feinPause = performance.now() + 120;
        weiter = true;
      } else if (stapel && !feinAus && feinN < feinSoll) {
        // Stillstand: kurz warten, dann verfeinern
        if (performance.now() > feinPause) {
          feinProbe();
          if (feinN === 1) feinZeiten = performance.now();
          // Rechnet das Gerät langsam, genügen weniger Proben. Ist es sehr langsam, bleibt es beim schnellen Bild.
          if (feinN === 7) {
            const je = (performance.now() - feinZeiten) / 6;
            if (je > 260) { feinAus = ++feinVersuche > 1; schmutzig = true; } // ein zweiter Versuch, falls nur das Laden gebremst hat
            else if (je > 70) feinSoll = 20;
          }
        }
        weiter = true;
      } else weiter = arbeite();
      raf = 0;
      if (weiter || schmutzig) raf = requestAnimationFrame(bild);
      else letzte = 0;
    } finally {
      if (raf === -1) raf = 0; // auch nach einem Fehler muss die nächste Änderung wieder zeichnen können
    }
  }
  // Bilder in Bewegung zu langsam: Auflösung senken. Läuft es wieder flüssig, kommt sie zurück.
  function messe(roh) {
    if (voll || !roh || roh > 1000) return;
    if (roh > 48) { langsam += 1; schnell = 0; } else if (roh < 24) { schnell += 1; langsam = Math.max(0, langsam - 1); }
    if (langsam > 10 && stufe < STUFEN.length - 1) { setzeStufe(stufe + 1); aufloesung(STUFEN[stufe]); }
    else if (schnell > 70 && stufe > 0) { setzeStufe(stufe - 1); aufloesung(STUFEN[stufe]); }
  }
  function plane() {
    schmutzig = true;
    if (!laeuft) {
      // Schleife gestoppt (Testmodus): kein Dauerlauf, aber nach jeder Änderung genau ein Bild
      clearTimeout(einzelTimer);
      einzelTimer = setTimeout(() => { if (!laeuft && schmutzig) renderEinmal(); }, 90);
      return;
    }
    wecke();
  }
  function wecke() { if (laeuft && !raf && sichtbar && !document.hidden) raf = requestAnimationFrame(bild); }

  function groesse() {
    const b = Math.max(2, canvas.clientWidth), h = Math.max(2, canvas.clientHeight);
    if (b === breite && h === hoehe) return;
    breite = b; hoehe = h;
    renderer.setPixelRatio(pixel(grob ? STUFEN[stufe] : 1));
    renderer.setSize(b, h, false);
    camera.aspect = b / h;
    camera.updateProjectionMatrix();
    steuerung.rotateSpeed = 0.75 * Math.min(1, Math.max(0.5, h / 700)); // kleine Bühne: weniger Drehung pro Pixel
    wendeRandAn();
    if (!fahrt) grenzen();
    if (laeuft && cfg) { schritt(0.016); if (sichtbar) zeichne(); wecke(); } else plane();
  }
  function rand(oben, unten) {
    if (oben === randOben && unten === randUnten) return;
    randOben = oben; randUnten = unten;
    wendeRandAn();
    if (!fahrt) grenzen();
    plane();
  }

  const beobachter = 'IntersectionObserver' in window
    ? new IntersectionObserver((e) => { sichtbar = e[e.length - 1].isIntersecting || auftraege.size > 0; if (sichtbar) wecke(); }, { threshold: 0.01 })
    : null;
  if (beobachter) beobachter.observe(canvas);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) wecke(); });
  canvas.addEventListener('webglcontextlost', (e) => e.preventDefault());
  // Nach einem Verlust der Grafik (App am Handy gewechselt) sind die Spiegelungen leer: Ohne sie wäre alles dunkler und die
  // Fenster schwarz. Ein halb gerechnetes Bild auf Bestellung fängt von vorn an.
  canvas.addEventListener('webglcontextrestored', () => {
    const alt = scene.environment, neu = licht.spiegelungen();
    scene.traverse((o) => { for (const m of [].concat(o.material || [])) if (m.envMap === alt) m.envMap = neu; });
    laufend = null; schattenAlt = true;
    plane();
  });

  // ---------- Bilder auf Bestellung: Karten in den Optionen, Zusammenfassung, E-Mail, Werkblatt ----------
  // Die Aufträge laufen, wenn die Bühne stillsteht, Probe für Probe. Jede Änderung hat Vorrang.
  // Ein neuer Auftrag mit demselben Namen ersetzt den alten.
  const auftraege = new Map();
  let laufend = null;
  const bildKamera = new THREE.PerspectiveCamera(BLICKWINKEL, 1.5, 0.1, 420);
  const bildStapel = feinbild.kann ? feinbild.stapel() : null;

  // a = { cfg, ansicht, breite, hoehe, proben, masse, einrichtung, figur, hervor, fertig(canvas, projiziere, k) }
  function bestelle(name, a) {
    if (!bildStapel) return false;
    if (laufend && laufend.name === name) laufend = null;
    auftraege.delete(name);
    auftraege.set(name, { name, ansicht: 'schraeg', proben: 20, masse: false, einrichtung: false, figur: false, ...a });
    sichtbar = true;
    wecke();
    return true;
  }
  function beginne(a) {
    const A = ANSICHTEN[a.ansicht], c = a.cfg;
    const s = {
      cfg: c, W: c.breite, D: c.tiefe, H: c.hoehe, z0: c.montage === 'frei' ? REGELN.abstandFreistehend : 0,
      nacht: c.zeit === 'abend' ? 1 : 0, teile: A.teile ? 1 : 0, masse: a.masse, einrichtung: a.einrichtung, figur: a.figur
    };
    stelle(s, a.name);
    const mitte = mitteAussen(s, new THREE.Vector3());
    bildKamera.fov = BLICKWINKEL;
    bildKamera.aspect = a.breite / a.hoehe;
    bildKamera.clearViewOffset();
    bildKamera.position.setFromSpherical(new THREE.Spherical(passend(s, bildKamera.aspect) * (A.nah || 1) * (a.nah || 1), A.pol, A.az + (a.drehe || 0))).add(mitte);
    bildKamera.lookAt(mitte);
    bildKamera.updateProjectionMatrix();
    bildKamera.updateMatrixWorld();
    umg.schaue(bildKamera);
    licht.himmel.position.copy(bildKamera.position);
    bildStapel.beginne(a.breite, a.hoehe);
    a.n = 0;
    laufend = a;
  }
  // Eine Portion Arbeit an den Aufträgen. Gibt zurück, ob noch etwas offen ist.
  function arbeite(portion = 0) {
    if (!laufend || steht !== laufend.name) {
      const naechster = auftraege.values().next().value;
      if (!naechster) { if (beobachter) sichtbar = imBild(); return false; }
      beginne(naechster);
    }
    const a = laufend, viele = portion || (a.breite * a.hoehe < 200000 ? 2 : 1);
    for (let i = 0; i < viele && a.n < a.proben; i++) {
      bildStapel.dazu((z) => probe(a.n, a.proben, bildKamera, (x, y) => bildKamera.setViewOffset(a.breite, a.hoehe, x, y, a.breite, a.hoehe), z));
      a.n += 1;
    }
    if (a.n >= a.proben) {
      bildKamera.clearViewOffset();
      bildKamera.updateMatrixWorld();
      const c = a.canvas || document.createElement('canvas');
      if (!a.canvas) { c.width = a.breite; c.height = a.hoehe; }
      bildStapel.inCanvas(c);
      auftraege.delete(a.name);
      laufend = null;
      const p = new THREE.Vector3();
      if (a.fertig) a.fertig(c, (v) => { p.copy(v).project(bildKamera); return { x: (p.x * 0.5 + 0.5) * c.width, y: (-p.y * 0.5 + 0.5) * c.height }; }, marken());
      return auftraege.size > 0;
    }
    return true;
  }
  const imBild = () => { const r = canvas.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; };
  // Was die Beschriftung braucht: Masslinien und Ankerpunkte der Bauteile, in Weltkoordinaten
  function marken() {
    const z = bau.gruppe.position.z, teile = {};
    for (const [n, v] of Object.entries(bau.anker)) teile[n] = new THREE.Vector3(v.x, v.y, v.z + z);
    return { masse: dims.map((d) => ({ name: d.name, a: d.a.clone(), b: d.b.clone(), text: d.text })), teile };
  }

  // ---------- Schnittstelle ----------
  function setze(c, { sofort = false } = {}) {
    cfg = { ...c };
    ziel.W = c.breite; ziel.D = c.tiefe; ziel.H = c.hoehe;
    ziel.z0 = c.montage === 'frei' ? REGELN.abstandFreistehend : 0;
    ziel.nacht = c.zeit === 'abend' ? 1 : 0;
    if (sofort || ruhig || testmodus) { const { teile } = ist; Object.assign(ist, ziel, { teile: ruhig || testmodus ? ziel.teile : teile }); }
    neuBauen = true;
    plane();
  }
  // Alles auf den Endzustand stellen und genau ein Bild rechnen (auch bei gestoppter Schleife).
  // proben > 0: danach so viele Proben für das Feinbild
  function renderEinmal(proben = 0) {
    Object.assign(ist, ziel);
    if (fahrt) fahrt.t = 1;
    neuBauen = true;
    schritt(1);
    steuerung.update();
    grob = false;
    aufloesung(1);
    zeichne();
    if (proben && stapel) {
      const alt = feinSoll;
      feinSoll = proben;
      for (let i = 0; i < proben; i++) feinProbe();
      stapel.zeige(null, 1);
      feinSoll = alt;
      feinN = PROBEN;
    }
    return Math.round(letzteDauer);
  }
  const schirmPunkt = new THREE.Vector3();

  grenzen();
  return {
    setze, ansicht, renderEinmal, groesse, rand, zoom, drehe, plane, bestelle, marken, teilBei,
    hebeHervor(teile) {
      if (String(teile) === String(gewaehlt)) return;
      gewaehlt = teile;
      if (steht === 'buehne') bau.hebeHervor(teile); // sonst beim nächsten Aufbau der Bühne
      plane();
    },
    // Punkt der Szene in Pixeln der Bühne. vorn: liegt vor der Kamera
    projiziere(v) {
      schirmPunkt.copy(v).project(camera);
      return { x: (schirmPunkt.x * 0.5 + 0.5) * breite, y: (-schirmPunkt.y * 0.5 + 0.5) * hoehe, vorn: schirmPunkt.z > -1 && schirmPunkt.z < 1 };
    },
    get offen() { return auftraege.size; },
    // Alle offenen Aufträge sofort rechnen (Testmodus)
    erledige(proben) { let n = 0; if (proben) for (const a of auftraege.values()) a.proben = proben; while (auftraege.size && n < 200) { arbeite(64); n++; } if (steht !== 'buehne') neuBauen = true; return n; },
    volleQualitaet() { voll = true; feinAus = false; feinVersuche = 0; feinSoll = PROBEN; setzeStufe(0); plane(); },
    intern: { renderer, scene, camera, licht, umg, bau, steuerung },
    bei(name, f) { hoerer[name].push(f); },
    get gezogen() { return gezogen; },
    get zerlegt() { return ziel.teile === 1; },
    get blickVonOben() { return leseKamera().pol < 0.6; },
    get masseSichtbar() { return !!cfg && cfg.masse !== false && ist.teile < 0.02; },
    get uebergang() { return ist.teile; },
    start() { laeuft = true; clearTimeout(einzelTimer); plane(); },
    stopp() { laeuft = false; if (raf > 0) cancelAnimationFrame(raf); raf = 0; },
    zustand() {
      const j = leseKamera();
      return {
        ansicht: ansichtName, modus, laeuft, stufe, pixelRatio: +renderer.getPixelRatio().toFixed(2),
        groesse: [breite, hoehe], letztesBildMs: Math.round(letzteDauer), proben: feinN, feinSoll, feinAus, auftraege: [...auftraege.keys()],
        aufrufe: renderer.info.render.calls, dreiecke: renderer.info.render.triangles,
        kamera: { az: +j.az.toFixed(2), pol: +j.pol.toFixed(2), dist: +j.dist.toFixed(2), min: +steuerung.minDistance.toFixed(2) },
        figur: umg.mensch.visible, beruehrt, zerlegt: +ist.teile.toFixed(2)
      };
    }
  };
}
