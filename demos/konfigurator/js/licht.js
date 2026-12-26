// Himmel, Sonne und Umgebungslicht der 3D-Ansicht, stufenlos zwischen Tag (0) und Abend (1).
// Zwei Betriebsarten:
//   live()        während sich etwas bewegt: feste Sonne, dazu ein weicher Himmelsschatten von oben
//   probe(i, n)   für das Feinbild im Stillstand: Sonne und Himmel wandern von Bild zu Bild ein wenig.
//                 Der Mittelwert vieler Bilder ergibt weiche Schatten und natürliche Verdunkelung unter dem Dach.

import * as THREE from 'three';

const F = (hex) => new THREE.Color(hex);
const lerp = (a, b, t) => a + (b - a) * t;
const HIMMEL_HELL = 1.12; // Licht vom ganzen Himmel auf eine freie, waagrechte Fläche (Tag)

// Umkehrung der Binärziffern: verteilt die Proben gleichmässig, auch wenn früh abgebrochen wird
const umgekehrt = (i) => { let r = 0, f = 0.5; while (i > 0) { r += f * (i & 1); i >>= 1; f /= 2; } return r; };

const HIMMEL_GLSL = `
  uniform vec3 obenTag, randTag, obenAbend, randAbend, glut, sonnenrichtung; uniform float nacht, spiegel; varying vec3 r;
  float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float rausch(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(h2(i), h2(i + vec2(1.0, 0.0)), f.x), mix(h2(i + vec2(0.0, 1.0)), h2(i + vec2(1.0, 1.0)), f.x), f.y); }
  float wolken(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * rausch(p); p = p * 2.03 + 17.0; a *= 0.5; } return s; }
  void main(){
    vec3 d = normalize(r);
    float h = clamp(d.y, 0.0, 1.0);
    float t = pow(smoothstep(0.0, 0.85, h), 0.55);
    vec3 tag = mix(randTag, obenTag, t);
    float w = smoothstep(0.42, 0.78, wolken(d.xz / (d.y + 0.16) * vec2(0.9, 1.5) + vec2(3.0, 1.0))) * smoothstep(0.03, 0.25, h);
    tag = mix(tag, vec3(1.0, 0.995, 0.985), w * 0.7);
    tag += vec3(1.0, 0.9, 0.7) * 0.22 * pow(max(dot(d, sonnenrichtung), 0.0), 24.0);
    vec3 abend = mix(randAbend, obenAbend, t);
    abend = mix(abend, glut, exp(-h * 9.0) * 0.9);
    abend = mix(abend, abend * 1.35 + vec3(0.03, 0.01, 0.02), w * 0.6);
    vec3 c = mix(tag, abend, nacht);
    if (spiegel > 0.5) { // nur für Spiegelungen in den Fenstern: Garten statt leerem Horizont
      float az = atan(d.x, d.z);
      float baum = 0.10 + 0.10 * rausch(vec2(az * 2.2 + 9.0, 1.0)) + 0.05 * rausch(vec2(az * 9.0, 4.0));
      vec3 laub = mix(vec3(0.10, 0.16, 0.08), vec3(0.24, 0.33, 0.16), smoothstep(0.0, 0.2, d.y));
      vec3 boden = mix(vec3(0.52, 0.51, 0.48), vec3(0.26, 0.36, 0.16), smoothstep(0.55, 0.3, -d.y));
      c = mix(c, laub * mix(1.0, 0.25, nacht), smoothstep(baum + 0.012, baum - 0.012, d.y));
      if (d.y < 0.0) c = boden * mix(1.0, 0.25, nacht);
    }
    gl_FragColor = vec4(c, 1.0);
    #include <colorspace_fragment>
  }`;

export function baueLicht(scene, renderer) {
  const sonnenrichtung = new THREE.Vector3(6.4, 9.6, 6.6).normalize();
  const himmelStoff = (spiegel) => new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false,
    uniforms: {
      obenTag: { value: F('#5E97CF') }, randTag: { value: F('#DDE8EE') },
      obenAbend: { value: F('#1A1F45') }, randAbend: { value: F('#54497F') }, glut: { value: F('#EFA265') },
      sonnenrichtung: { value: sonnenrichtung }, nacht: { value: 0 }, spiegel: { value: spiegel ? 1 : 0 }
    },
    vertexShader: 'varying vec3 r; void main(){ r = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: HIMMEL_GLSL
  });
  const kuppelForm = new THREE.SphereGeometry(200, 32, 16);
  const himmel = new THREE.Mesh(kuppelForm, himmelStoff(false));
  himmel.renderOrder = -1;
  scene.add(himmel);

  // Dunst: Was hinter der Hecke liegt, löst sich im Hellen auf
  const nebelTag = F('#D9E4EA'), nebelAbend = F('#4E456F');
  scene.fog = new THREE.Fog(nebelTag.clone(), 24, 150);

  const hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 1);
  scene.add(hemi);
  const sonne = new THREE.DirectionalLight(0xffffff, 1);
  sonne.castShadow = true;
  sonne.shadow.mapSize.set(2048, 2048);
  Object.assign(sonne.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11, near: 1, far: 60 });
  sonne.shadow.bias = -0.0004;
  sonne.shadow.normalBias = 0.022;
  const kuppel = new THREE.DirectionalLight(0xffffff, 1);
  kuppel.castShadow = true;
  kuppel.shadow.mapSize.set(512, 512);
  Object.assign(kuppel.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10, near: 1, far: 60 });
  kuppel.shadow.bias = -0.001;
  kuppel.shadow.normalBias = 0.05;
  scene.add(sonne, sonne.target, kuppel, kuppel.target);

  // Spiegelungen: Himmel und angedeuteter Garten, einmal gerechnet. Nach einem Verlust der Grafik ruft szene.js das nochmals auf
  function spiegelungen() {
    const pmrem = new THREE.PMREMGenerator(renderer);
    const spiegelSzene = new THREE.Scene(), stoff = himmelStoff(true);
    spiegelSzene.add(new THREE.Mesh(kuppelForm, stoff));
    scene.environment = pmrem.fromScene(spiegelSzene, 0, 1, 400).texture;
    pmrem.dispose(); stoff.dispose();
    return scene.environment;
  }
  spiegelungen();

  const TAG = { sonne: F('#FFF3E2'), sonneStark: 3.75, oben: F('#D6E4F2'), unten: F('#D3C9B6'), umgebung: 0.36, himmel: F('#DCE8F4'), himmelStark: HIMMEL_HELL };
  const ABEND = { sonne: F('#8FA4E0'), sonneStark: 0.2, oben: F('#46518F'), unten: F('#2E2A44'), umgebung: 0.1, himmel: F('#5E68A8'), himmelStark: 0.2 };
  const jetzt = { himmelStark: 1, oben: F('#fff'), unten: F('#fff'), n: 0 };
  const mitte = new THREE.Vector3(), t1 = new THREE.Vector3(), t2 = new THREE.Vector3(), r = new THREE.Vector3();
  t1.set(0, 1, 0).cross(sonnenrichtung).normalize();
  t2.copy(sonnenrichtung).cross(t1).normalize();
  const VON_OBEN = new THREE.Vector3(-0.28, 0.86, 0.44).normalize(); // Ersatz für den ganzen Himmel in Bewegung

  function zeit(n) {
    jetzt.n = n;
    himmel.material.uniforms.nacht.value = n;
    scene.fog.color.lerpColors(nebelTag, nebelAbend, n);
    sonne.color.lerpColors(TAG.sonne, ABEND.sonne, n);
    sonne.intensity = lerp(TAG.sonneStark, ABEND.sonneStark, n);
    kuppel.color.lerpColors(TAG.himmel, ABEND.himmel, n);
    jetzt.himmelStark = lerp(TAG.himmelStark, ABEND.himmelStark, n);
    jetzt.oben.lerpColors(TAG.oben, ABEND.oben, n);
    jetzt.unten.lerpColors(TAG.unten, ABEND.unten, n);
    scene.environmentIntensity = lerp(TAG.umgebung, ABEND.umgebung, n);
    live();
  }
  // Rückstrahlung vom Boden bleibt immer gleich, nur der Anteil von oben wechselt die Rolle
  function grundlicht(vonOben) {
    hemi.color.copy(jetzt.oben).multiplyScalar(vonOben);
    hemi.groundColor.copy(jetzt.unten).multiplyScalar(lerp(0.92, 0.3, jetzt.n));
    hemi.intensity = 1;
  }
  function live() {
    sonne.position.copy(mitte).addScaledVector(sonnenrichtung, 30);
    kuppel.position.copy(mitte).addScaledVector(VON_OBEN, 30);
    kuppel.intensity = jetzt.himmelStark * 0.62;
    grundlicht(0.2 + jetzt.himmelStark * 0.42);
  }
  function probe(i, n) {
    // Sonnenscheibe: kleiner Kreis um die Richtung, gleichmässig gefüllt
    const w = i * 2.39996, rad = Math.sqrt((i + 0.5) / n) * lerp(0.0085, 0.05, jetzt.n);
    r.copy(sonnenrichtung).addScaledVector(t1, Math.cos(w) * rad).addScaledVector(t2, Math.sin(w) * rad).normalize();
    sonne.position.copy(mitte).addScaledVector(r, 30);
    // Himmel: Richtungen gleichmässig über die Halbkugel
    const y = Math.max(0.05, umgekehrt(i + 1) * 0.985 + 0.015), phi = i * 2.39996 * 1.7 + 0.6, s = Math.sqrt(1 - y * y);
    kuppel.position.copy(mitte).addScaledVector(r.set(Math.cos(phi) * s, y, Math.sin(phi) * s), 30);
    kuppel.intensity = 2 * jetzt.himmelStark;
    grundlicht(0.2);
  }
  function ziel(z) {
    mitte.set(0, 0, z);
    sonne.target.position.copy(mitte);
    kuppel.target.position.copy(mitte);
  }
  return {
    zeit, live, probe, ziel, spiegelungen, sonne, kuppel, hemi, himmel, sonnenrichtung,
    // Sparbetrieb: kleinere Schattenkarte
    schattenGroesse(n) {
      sonne.shadow.mapSize.set(n, n);
      if (sonne.shadow.map) { sonne.shadow.map.dispose(); sonne.shadow.map = null; }
    }
  };
}
