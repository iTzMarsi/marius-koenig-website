// garage.js
// Dieselbe Buchung für eine erfundene Garage. Unterschiede zum Salon: Die Kundschaft wählt niemanden aus,
// sie gibt dafür das Kontrollschild an, und beim Klimaservice läuft die Anlage eine Weile allein.
// Erklärungen zu den einzelnen Feldern stehen in coiffeur.js.

export default {
  id: 'garage',
  reiter: 'Garage',
  name: 'Garage Musterwil',
  marke: 'Garage Musterwil',
  zusatz: '',
  farbe: '#F4C534',

  worte: {
    betrieb: 'Garage', der: 'die Garage', des: 'der Garage', erfunden: 'Erfundene Garage', ganz: 'Ganze Garage',
    kunde: 'Kunde', die: 'der Kunde', kunden: 'Kunden',
    was: 'Was braucht Ihr Auto?',
    warten: 'läuft allein', wartezeit: 'Anlage läuft allein',
    schraffur: 'Klimaservice läuft allein. In dieser Zeit hat etwas Kurzes Platz.',
  },

  personWaehlen: false,
  vorname: 'Martin',
  angabe: { frage: 'Kontrollschild', beispiel: 'TG 000 000', fehlt: 'Bitte geben Sie das Kontrollschild an.' },

  kalender: [420, 1080],                 // 07:00 bis 18:00

  oeffnung: {
    0: null,
    1: [450, 1050],                      // 07:30 bis 17:30, über Mittag zu
    2: [450, 1050],
    3: [450, 1050],
    4: [450, 1050],
    5: [450, 1050],
    6: [480, 720],                       // Samstag 08:00 bis 12:00
  },

  sonderzeiten: {
    '12-24': { bis: 720, name: 'Heiligabend' },
    '12-31': { bis: 720, name: 'Silvester' },
  },

  team: [
    {
      id: 'sandro', name: 'Sandro', rolle: 'Inhaber', anrede: 'bei Sandro',
      zeiten: {
        1: [450, 1050, 720, 795],
        2: [450, 1050, 720, 795],
        3: [450, 1050, 720, 795],
        4: [450, 1050, 720, 795],
        5: [450, 990, 720, 795],
      },
    },
    {
      id: 'nadja', name: 'Nadja', rolle: 'Automechanikerin', anrede: 'bei Nadja',
      zeiten: {
        1: [450, 1050, 720, 795],
        2: [450, 1050, 720, 795],
        4: [450, 1050, 720, 795],
        5: [450, 1050, 720, 795],
        6: [480, 720],
      },
    },
    {
      id: 'beni', name: 'Beni', rolle: 'Reifen und Räder', anrede: 'bei Beni',
      zeiten: {
        1: [480, 1050, 720, 795],
        2: [480, 1050, 720, 795],
        3: [480, 1050, 720, 795],
        4: [480, 1050, 720, 795],
        5: [480, 1050, 720, 795],
        6: [480, 720],
      },
    },
  ],

  gruppen: ['Räder', 'Service', 'Kontrolle'],

  leistungen: [
    { id: 'raeder',   gruppe: 'Räder',     name: 'Räder wechseln',            kurz: 'Räder',        dauer: 30, preis: 58,  gewicht: 9, frauen: 0.45 },
    { id: 'lagern',   gruppe: 'Räder',     name: 'Räder wechseln, einlagern', kurz: 'Räder, Lager', dauer: 45, preis: 118, gewicht: 5, frauen: 0.45 },
    { id: 'reifen',   gruppe: 'Räder',     name: 'Reifen montieren',          kurz: 'Neue Reifen',  dauer: 60, preis: 120, gewicht: 3, frauen: 0.45, zusatz: 'nur Arbeit' },
    { id: 'oel',      gruppe: 'Service',   name: 'Ölwechsel mit Filter',      kurz: 'Ölwechsel',    dauer: 45, preis: 145, wer: ['sandro', 'nadja'], gewicht: 3, frauen: 0.45 },
    { id: 'service',  gruppe: 'Service',   name: 'Kleiner Service',           kurz: 'Service',      dauer: 90, preis: 290, wer: ['sandro', 'nadja'], gewicht: 4, frauen: 0.45 },
    { id: 'klima',    gruppe: 'Service',   name: 'Klimaservice',              kurz: 'Klimaservice', dauer: 90, preis: 165, wer: ['sandro', 'nadja'], gewicht: 2, frauen: 0.45, einwirken: [30, 60], danach: 'prüfen' },
    { id: 'mfk',      gruppe: 'Kontrolle', name: 'Vorkontrolle für die MFK',  kurz: 'Vorkontrolle', dauer: 60, preis: 120, wer: ['sandro', 'nadja'], gewicht: 2, frauen: 0.45 },
    { id: 'check',    gruppe: 'Kontrolle', name: 'Feriencheck',               kurz: 'Feriencheck',  dauer: 30, preis: 49,  gewicht: 2, frauen: 0.45 },
  ],
};
