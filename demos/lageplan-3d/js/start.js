// Momentaufnahme der Figuren als kleiner Text: So ist die Halle schon im ersten Bild belebt, während der ganze
// Messetag noch im Hintergrund simuliert wird. Gepackt wird vorab, entpackt im Browser. Ändern sich die Hallendaten,
// passt die Prüfsumme nicht mehr: Dann wartet die Seite auf die Vorberechnung, bis die Momentaufnahme neu gepackt ist.

const FELDER16 = ['x', 'z', 'sx', 'sz', 'ax', 'az', 'timer', 'tdw', 'tin'], FAKTOR = { x: 100, z: 100, sx: 100, sz: 100, ax: 100, az: 100, timer: 10, tdw: 10, tin: 1 };
const b64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 8192) s += String.fromCharCode(...u8.subarray(i, i + 8192)); return btoa(s); };
const un64 = (s) => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };

// vollste Zeit, zu der es zugleich mindestens einen Engpass gibt
export function startZeit(day) {
  const { samples, peakK, peakInHall } = day;
  let best = peakK, bv = -1;
  samples.forEach((s, k) => { if (s.zones.length && s.inHall >= peakInHall * 0.88 && s.inHall > bv) { bv = s.inHall; best = k; } });
  return best;
}

export function packStart(s, day) {
  const q = s.snap, n = q.n, u16 = new Uint16Array(n * 9), u8 = new Uint8Array(n * 9);
  FELDER16.forEach((f, k) => { for (let i = 0; i < n; i++) u16[k * n + i] = Math.max(0, Math.min(65535, Math.round(q[f][i] * FAKTOR[f]))); });
  for (let i = 0; i < n; i++) { u8[i] = q.state[i]; u8[n + i] = q.target[i]; u8[2 * n + i] = q.visits[i]; u8[3 * n + i] = q.gate[i]; u8[4 * n + i] = Math.round((q.speed[i] - 0.78) / 0.42 * 255); u8[5 * n + i] = Math.min(255, Math.round(q.stopD[i] * 30)); u8[6 * n + i] = q.intent[i]; u8[7 * n + i] = Math.round((((q.dir[i] / 6.2832) % 1) + 1) % 1 * 255); }
  const w = new Uint8Array(Math.ceil(s.wege.length / 2)); for (let i = 0; i < s.wege.length; i++) w[i >> 1] |= (s.wege[i] >> 4) << ((i & 1) * 4);
  return { t: s.t, n, a: b64(new Uint8Array(u16.buffer)), b: b64(u8), w: b64(w), TW: day.TW, TD: day.TD };
}

export function entpackStart(d) {
  const n = d.n, u16 = new Uint16Array(un64(d.a).buffer), u8 = un64(d.b), snap = { n, t: d.t };
  FELDER16.forEach((f, k) => { snap[f] = Float32Array.from(u16.subarray(k * n, (k + 1) * n), (v) => v / FAKTOR[f]); });
  const teil = (k) => u8.subarray(k * n, (k + 1) * n);
  Object.assign(snap, { state: teil(0), target: teil(1), visits: teil(2), gate: teil(3), speed: Float32Array.from(teil(4), (v) => 0.78 + v / 255 * 0.42), stopD: Float32Array.from(teil(5), (v) => v / 30), intent: teil(6), dir: Float32Array.from(teil(7), (v) => v / 255 * 6.2832) });
  const w = un64(d.w), wege = new Uint8Array(d.TW * d.TD); for (let i = 0; i < wege.length; i++) wege[i] = ((w[i >> 1] >> ((i & 1) * 4)) & 15) * 17;
  return { t: d.t, snap, wege };
}
