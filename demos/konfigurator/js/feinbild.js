// Feinbild: Steht die Kamera still, werden viele leicht verschobene Bilder zu einem gemittelt.
// Jedes Bild versetzt Kamera, Sonne und Himmel ein wenig (licht.probe). So entstehen glatte Kanten und weiche
// Schatten wie auf einem Foto. Bewegt sich etwas, zeigt die Szene sofort wieder das schnelle Bild.

import * as THREE from 'three';

export function erstelleFeinbild(renderer) {
  const kann = renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float');
  const kamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const form = new THREE.BufferGeometry();
  form.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const flaeche = new THREE.Mesh(form);
  flaeche.frustumCulled = false;
  const buehne = new THREE.Scene();
  buehne.add(flaeche);
  const vs = 'varying vec2 u; void main(){ u = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';
  // Probe in das Mittel einrechnen: neues Mittel = altes Mittel + (Probe − altes Mittel) / Anzahl
  const mittle = new THREE.ShaderMaterial({
    uniforms: { bild: { value: null }, anteil: { value: 1 } }, vertexShader: vs,
    fragmentShader: 'uniform sampler2D bild; uniform float anteil; varying vec2 u; void main(){ gl_FragColor = vec4(min(texture2D(bild, u).rgb, vec3(12.0)), anteil); }',
    transparent: true, depthTest: false, depthWrite: false, toneMapped: false, fog: false
  });
  // Fertiges Bild zeigen: gleiche Tonwerte wie beim direkten Zeichnen, dazu ein Hauch Korn gegen Streifen im Himmel
  const zeige = new THREE.ShaderMaterial({
    uniforms: { bild: { value: null }, grund: { value: null }, anteil: { value: 1 }, toneMappingExposure: { value: 1 } }, vertexShader: vs,
    fragmentShader: `
      uniform sampler2D bild, grund; uniform float anteil; varying vec2 u;
      #include <tonemapping_pars_fragment>
      void main(){
        vec3 c = mix(texture2D(grund, u).rgb, texture2D(bild, u).rgb, anteil);
        c = sRGBTransferOETF(vec4(NeutralToneMapping(c), 1.0)).rgb;
        c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
        gl_FragColor = vec4(c, 1.0);
      }`,
    depthTest: false, depthWrite: false, toneMapped: false, fog: false
  });

  const zielbild = (w, h, art = THREE.HalfFloatType) => new THREE.WebGLRenderTarget(w, h, {
    type: art, format: THREE.RGBAFormat, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter,
    depthBuffer: art === THREE.HalfFloatType, stencilBuffer: false, generateMipmaps: false
  });
  const male = (stoff, ziel) => {
    flaeche.material = stoff;
    const alt = renderer.autoClear;
    renderer.autoClear = false;
    renderer.setRenderTarget(ziel);
    renderer.render(buehne, kamera);
    renderer.autoClear = alt;
  };

  // Ein Stapel: ein Mittel in einer bestimmten Grösse, für die Bühne oder für ein einzelnes Bild
  function stapel() {
    let probe = null, summe = null, grund = null, w = 0, h = 0, n = 0;
    return {
      get anzahl() { return n; },
      beginne(breite, hoehe) {
        if (!probe || w !== breite || h !== hoehe) {
          for (const z of [probe, summe, grund]) if (z) z.dispose();
          w = breite; h = hoehe;
          probe = zielbild(w, h);
          summe = zielbild(w, h);
          summe.depthBuffer = false;
          grund = null;
        }
        n = 0;
      },
      // zeichneSzene(ziel): zeichnet die Szene in das übergebene Bild
      dazu(zeichneSzene) {
        zeichneSzene(probe);
        n += 1;
        mittle.uniforms.bild.value = probe.texture;
        mittle.uniforms.anteil.value = 1 / n;
        male(mittle, summe);
        renderer.setRenderTarget(null);
      },
      // Das schnelle Bild als Grund merken: Das Feinbild blendet darüber ein, statt umzuspringen
      merkeGrund(zeichneSzene) {
        if (!grund) grund = zielbild(w, h);
        zeichneSzene(grund);
        renderer.setRenderTarget(null);
      },
      zeige(ziel = null, anteil = 1) {
        zeige.uniforms.bild.value = summe.texture;
        zeige.uniforms.grund.value = (grund || summe).texture;
        zeige.uniforms.anteil.value = grund ? anteil : 1;
        male(zeige, ziel);
      },
      // Fertiges Bild in ein 2D-Canvas übertragen
      inCanvas(canvas, malDrueber) {
        const fertig = zielbild(w, h, THREE.UnsignedByteType);
        this.zeige(fertig, 1);
        if (malDrueber) malDrueber(fertig);
        const roh = new Uint8Array(w * h * 4);
        renderer.readRenderTargetPixels(fertig, 0, 0, w, h, roh);
        renderer.setRenderTarget(null);
        fertig.dispose();
        const g = canvas.getContext('2d'), bild = g.createImageData(w, h), zeile = w * 4;
        for (let y = 0; y < h; y++) bild.data.set(roh.subarray((h - 1 - y) * zeile, (h - y) * zeile), y * zeile);
        for (let i = 3; i < bild.data.length; i += 4) bild.data[i] = 255;
        if (canvas.width === w && canvas.height === h) g.putImageData(bild, 0, 0);
        else {
          const c = document.createElement('canvas');
          c.width = w; c.height = h;
          c.getContext('2d').putImageData(bild, 0, 0);
          g.imageSmoothingQuality = 'high';
          g.drawImage(c, 0, 0, canvas.width, canvas.height);
        }
      },
      weg() { for (const z of [probe, summe, grund]) if (z) z.dispose(); probe = summe = grund = null; w = h = n = 0; }
    };
  }
  return { kann, stapel };
}
