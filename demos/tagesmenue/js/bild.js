// bild.js
// Macht aus dem Beitrag eine echte Bilddatei, 1080 × 1080 Pixel, zum Posten. Gesetzt wird das Bild vom Browser: Ein
// unsichtbares Stück in Originalgrösse gibt vor, wo jedes Wort steht, eine Leinwand malt es dort hin. So sieht die
// Datei aus wie die Karte, und es braucht weder Server noch fremde Bibliothek.

import * as Z from './zustand.js';
import { beitragBild } from './ausgaben.js';

const $ = (id) => document.getElementById(id);
const KANTE = 1080;

/* ---------- Bausteine ---------- */

/** Der nächste Kasten, der überstehenden Text abschneidet. */
function schnittKasten(el, grenze) {
  for (let k = el; k && k !== grenze; k = k.parentElement) if (getComputedStyle(k).overflow !== 'visible') return k.getBoundingClientRect();
  return null;
}

/** Malt alle Wörter eines Elements an den Stellen, an die der Browser sie gesetzt hat. */
function malText(stift, wurzel, x0, y0) {
  const gang = document.createTreeWalker(wurzel, NodeFilter.SHOW_TEXT);
  const bereich = document.createRange();
  while (gang.nextNode()) {
    const knoten = gang.currentNode;
    const el = knoten.parentElement;
    if (!knoten.data.trim() || el.closest('svg')) continue;
    const stil = getComputedStyle(el);
    const lauf = parseFloat(stil.letterSpacing) || 0;
    const kasten = schnittKasten(el, wurzel);
    stift.font = `${stil.fontStyle} ${stil.fontWeight} ${stil.fontSize} ${stil.fontFamily}`;
    stift.fillStyle = stil.color;
    const mass = stift.measureText('Hg');
    const auf = mass.fontBoundingBoxAscent ?? parseFloat(stil.fontSize) * 0.8;
    const ab = mass.fontBoundingBoxDescent ?? parseFloat(stil.fontSize) * 0.2;
    const male = (von, bis) => {
      bereich.setStart(knoten, von);
      bereich.setEnd(knoten, bis);
      const r = bereich.getClientRects()[0];
      if (!r || (kasten && (r.top >= kasten.bottom - 2 || r.left >= kasten.right))) return;
      const text = stil.textTransform === 'uppercase' ? knoten.data.slice(von, bis).toUpperCase() : knoten.data.slice(von, bis);
      stift.fillText(text, r.left - x0, r.top - y0 + (r.height - auf - ab) / 2 + auf);
    };
    for (const wort of knoten.data.matchAll(/\S+/g)) {
      // Mit Laufweite sitzt jeder Buchstabe für sich: Leinwände kennen sie noch nicht in jedem Browser.
      if (!lauf) male(wort.index, wort.index + wort[0].length);
      else for (let i = 0; i < wort[0].length; i++) male(wort.index + i, wort.index + i + 1);
    }
  }
}

/** Die Marke steht als <symbol> in index.html. Als eigenes Bild braucht sie ihre Farben fest eingesetzt. */
async function malMarke(stift, el, x0, y0) {
  const r = el.getBoundingClientRect();
  const stil = getComputedStyle(el);
  const symbol = $(el.querySelector('use').getAttribute('href').slice(1));
  const farbe = (name) => stil.getPropertyValue(name).trim();
  const innen = symbol.innerHTML
    .replace(/var\(--faden,\s*currentColor\)/g, farbe('--faden') || stil.color)
    .replace(/var\(--marke-papier,\s*#fff\)/g, farbe('--marke-papier') || '#fff')
    .replace(/currentColor/g, stil.color);
  const bild = new Image();
  bild.src = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${r.width * 2}" height="${r.height * 2}" viewBox="${symbol.getAttribute('viewBox')}">${innen}</svg>`)}`;
  await bild.decode();
  stift.drawImage(bild, r.left - x0, r.top - y0, r.width, r.height);
}

/** Das Band am Fuss: Webkante der Wirtschaft (dünn, dick, dünn) oder das gedrehte Garn der Bäckerei. */
function malBand(stift, el, x0, y0) {
  const r = el.getBoundingClientRect();
  const u = KANTE / 100;
  const x = r.left - x0, y = r.top - y0;
  const stil = getComputedStyle(el);
  stift.save();
  if (Z.haus().id === 'schnuerli') {
    const garn = stil.borderTopColor, rand = 0.22 * u;
    stift.beginPath(); stift.rect(x, y, r.width, r.height); stift.clip();
    stift.fillStyle = '#fff'; stift.fillRect(x, y, r.width, r.height);
    stift.fillStyle = garn;
    const schritt = (2.3 * u) / Math.cos((32 * Math.PI) / 180), neigung = r.height * Math.tan((32 * Math.PI) / 180);
    for (let sx = x - neigung; sx < x + r.width; sx += schritt) {
      stift.beginPath();
      stift.moveTo(sx, y + r.height); stift.lineTo(sx + schritt / 2, y + r.height);
      stift.lineTo(sx + schritt / 2 + neigung, y); stift.lineTo(sx + neigung, y);
      stift.fill();
    }
    stift.fillRect(x, y, r.width, rand); stift.fillRect(x, y + r.height - rand, r.width, rand);
  } else {
    stift.globalAlpha = parseFloat(stil.opacity) || 1;
    stift.fillStyle = stil.getPropertyValue('--faden').trim() || '#fff';
    const duenn = 0.26 * u, dick = 1.1 * u;
    stift.fillRect(x, y, r.width, duenn);
    stift.fillRect(x, y + (r.height - dick) / 2, r.width, dick);
    stift.fillRect(x, y + r.height - duenn, r.width, duenn);
  }
  stift.restore();
}

/* ---------- Das ganze Bild ---------- */

/** Malt den Beitrag des gewählten Tages und gibt die Leinwand zurück. */
export async function malBeitrag() {
  if (document.fonts?.ready) await document.fonts.ready;
  const rahmen = document.createElement('div');
  rahmen.className = 'post-rahmen';
  rahmen.style.width = `${KANTE}px`;
  rahmen.innerHTML = beitragBild();
  document.querySelector('.mass').append(rahmen);
  try {
    const bild = rahmen.firstElementChild;
    const { left: x0, top: y0 } = bild.getBoundingClientRect();
    const leinwand = document.createElement('canvas');
    leinwand.width = leinwand.height = KANTE;
    const stift = leinwand.getContext('2d');
    stift.textBaseline = 'alphabetic';
    stift.fillStyle = getComputedStyle(bild).backgroundColor;
    stift.fillRect(0, 0, KANTE, KANTE);

    // Der Preis liegt schief: gerade messen, gedreht malen.
    const preis = bild.querySelector('.post-preis');
    if (preis) preis.style.transform = 'none';

    [...bild.children].filter((el) => el !== preis && !el.classList.contains('webkante')).forEach((el) => malText(stift, el, x0, y0));
    const fuss = bild.querySelector('.post-fuss');
    const f = fuss.getBoundingClientRect(), strich = getComputedStyle(fuss);
    stift.fillStyle = strich.borderTopColor;
    stift.fillRect(f.left - x0, f.top - y0, f.width, parseFloat(strich.borderTopWidth));
    await malMarke(stift, bild.querySelector('.marke'), x0, y0);
    malBand(stift, bild.querySelector('.webkante'), x0, y0);

    if (preis) {
      const r = preis.getBoundingClientRect();
      const mx = r.left - x0 + r.width / 2, my = r.top - y0 + r.height / 2;
      stift.save();
      stift.translate(mx, my); stift.rotate((7 * Math.PI) / 180); stift.translate(-mx, -my);
      stift.beginPath(); stift.arc(mx, my, r.width / 2, 0, 2 * Math.PI);
      stift.fillStyle = getComputedStyle(preis).backgroundColor; stift.fill();
      malText(stift, preis, x0, y0);
      stift.restore();
    }
    return leinwand;
  } finally { rahmen.remove(); }
}

/* ---------- Speichern ---------- */

let adresse = null;
function zeigeBildblatt(blob, name) {
  if (adresse) URL.revokeObjectURL(adresse);
  adresse = URL.createObjectURL(blob);
  $('bildblatt-bild').src = adresse;
  $('bildblatt-bild').alt = `Beitrag als Bild, ${name}`;
  const woher = document.activeElement;
  const blatt = $('bildblatt');
  blatt.hidden = false;
  $('bildblatt-zu').focus();
  const zu = () => {
    blatt.hidden = true;
    removeEventListener('keydown', taste, true);
    woher?.focus?.({ preventScroll: true });
  };
  const taste = (e) => {
    if (e.key === 'Escape') zu();
    else if (e.key === 'Tab') { e.preventDefault(); $('bildblatt-zu').focus(); }      // es gibt hier nur diesen einen Knopf
  };
  addEventListener('keydown', taste, true);
  $('bildblatt-zu').onclick = zu;
  blatt.onclick = (e) => { if (e.target === blatt) zu(); };
}

/** Speichert das Bild auf dem Weg, den das Gerät kennt. Gibt den Satz zurück, der danach dasteht. */
export async function speichereBeitrag() {
  const leinwand = await malBeitrag();
  const blob = await new Promise((fertig) => { leinwand.toBlob(fertig, 'image/png'); });
  const name = `${Z.haus().id}-${Z.datumIso(Z.tag().datum)}.png`;
  // Am Handy: das Blatt des Systems, dort steht «Bild sichern» neben den Apps, in die es soll.
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare) {
    const datei = new File([blob], name, { type: 'image/png' });
    if (navigator.canShare({ files: [datei] })) {
      try { await navigator.share({ files: [datei] }); return ''; } catch (e) { if (e.name === 'AbortError') return ''; }
    }
  }
  if (self === top) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 20000);
    return 'Bild gespeichert, 1080 × 1080 Pixel.';
  }
  zeigeBildblatt(blob, name);                 // in einem Rahmen (Artefakt) sind Downloads gesperrt
  return '';
}
