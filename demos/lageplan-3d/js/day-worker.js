// Rechnet den Messetag in einem eigenen Thread vor, damit die Animation nicht ruckelt.
// Bekommt die Rohdaten der Halle, schickt zuerst die Distanzfelder zurück (für die sichtbaren
// Besucher), dann den Fortschritt und am Ende alle Stützstellen des Tages.
// Wo kein Worker erlaubt ist, rechnet main.js dasselbe in kleinen Häppchen selbst.

import { buildModel } from './hall.js';
import { buildNav, createDay, navReady } from './sim.js';

self.onmessage = (e) => {
  const model = buildModel(e.data.raw);
  const nav = buildNav(model);
  const day = createDay(model, nav);
  let fieldsSent = false, last = 0;
  for (;;) {
    const done = day.run(40);
    if (!fieldsSent && navReady(nav)) {
      fieldsSent = true;
      const copies = nav.fields.map((f) => f.slice());
      self.postMessage({ type: 'fields', fields: copies }, copies.map((f) => f.buffer));
    }
    if (done) break;
    if (day.progress - last > 0.03) { last = day.progress; self.postMessage({ type: 'progress', p: day.progress }); }
  }
  const out = {};
  for (const k of Object.keys(day)) if (typeof day[k] !== 'function') out[k] = day[k];
  self.postMessage({ type: 'done', day: out });
};
