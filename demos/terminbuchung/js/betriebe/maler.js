// maler.js
// Dieselbe Buchung für einen erfundenen Malerbetrieb: Wer zu den Leuten nach Hause fährt, braucht davor und
// danach Zeit für den Weg. Diese Zeit blockt der Kalender selbst (fahrt), die Kundschaft sieht sie nicht.
// Erklärungen zu den übrigen Feldern stehen in coiffeur.js.

export default {
  id: 'maler',
  reiter: 'Maler',
  name: 'Maler Musterwil',
  marke: 'Maler Musterwil',
  zusatz: '',
  farbe: '#8CC6EA',

  worte: {
    betrieb: 'Maler', der: 'der Maler', des: 'des Malers', haus: 'das Geschäft', erfunden: 'Erfundener Malerbetrieb', ganz: 'Ganzer Betrieb',
    kunde: 'Kundin', die: 'die Kundin', kunden: 'Kundschaft',
    was: 'Worum geht es?',
    warten: '', wartezeit: '',
    schraffur: 'Fahrt zur Kundschaft und zurück. Der Kalender hält sie selbst frei.',
  },

  personWaehlen: false,
  vorname: 'Maria',
  // Nur bei Terminen vor Ort gefragt. beispiele: für die Startdaten, erfundene Adressen in Musterwil.
  angabe: {
    frage: 'Adresse', beispiel: 'Dorfstrasse 1, Musterwil', fehlt: 'Bitte geben Sie die Adresse an, damit wir Sie finden.',
    beispiele: ['Dorfstrasse 14', 'Seeblick 3', 'Im Winkel 8', 'Bahnhofstrasse 22', 'Rebweg 5', 'Kirchgasse 11', 'Lindenhof 2', 'Obere Wiese 17', 'Mühleweg 6', 'Schulstrasse 9'],
    nurVorOrt: true,
  },

  kalender: [420, 1080],                 // 07:00 bis 18:00

  oeffnung: {
    0: null,
    1: [450, 1050],                      // 07:30 bis 17:30
    2: [450, 1050],
    3: [450, 1050],
    4: [450, 1050],
    5: [450, 990],                       // Freitag bis 16:30
    6: null,
  },

  sonderzeiten: {
    '12-24': { bis: 720, name: 'Heiligabend' },
    '12-31': { bis: 720, name: 'Silvester' },
  },

  team: [
    {
      id: 'ruth', name: 'Ruth', rolle: 'Inhaberin', anrede: 'bei Ruth',
      zeiten: {
        1: [450, 1050, 720, 780],
        2: [450, 1050, 720, 780],
        3: [450, 1050, 720, 780],
        4: [450, 1050, 720, 780],
        5: [450, 990, 720, 780],
      },
    },
    {
      id: 'davide', name: 'Davide', rolle: 'Projektleiter', anrede: 'bei Davide',
      zeiten: {
        1: [450, 1050, 720, 780],
        2: [450, 1050, 720, 780],
        3: [450, 1050, 720, 780],
        4: [450, 1050, 720, 780],
        5: [450, 990, 720, 780],
      },
    },
    {
      id: 'sina', name: 'Sina', rolle: 'Farbberatung', anrede: 'bei Sina',
      zeiten: {
        1: [510, 1020, 750, 810],
        2: [510, 1020, 750, 810],
        4: [510, 1020, 750, 810],
        5: [510, 990, 750, 810],
      },
    },
  ],

  gruppen: ['Bei Ihnen', 'Im Geschäft'],

  // fahrt: Minuten für den Weg, je vor und nach dem Termin. preis 0: gratis.
  leistungen: [
    { id: 'offerte',  gruppe: 'Bei Ihnen',   name: 'Besichtigung für Offerte', kurz: 'Besichtigung', dauer: 45, preis: 0,  wer: ['ruth', 'davide'], gewicht: 9, frauen: 0.5, fahrt: 15 },
    { id: 'schaden',  gruppe: 'Bei Ihnen',   name: 'Schaden ansehen',          kurz: 'Schaden',      dauer: 30, preis: 0,  wer: ['ruth', 'davide'], gewicht: 4, frauen: 0.5, fahrt: 15 },
    { id: 'beratung', gruppe: 'Bei Ihnen',   name: 'Farbberatung vor Ort',     kurz: 'Farbberatung', dauer: 60, preis: 90, wer: ['ruth', 'sina'],   gewicht: 5, frauen: 0.6, fahrt: 15 },
    { id: 'muster',   gruppe: 'Im Geschäft', name: 'Farbmuster ansehen',       kurz: 'Farbmuster',   dauer: 30, preis: 0,  wer: ['ruth', 'sina'],   gewicht: 4, frauen: 0.6 },
    { id: 'besprech', gruppe: 'Im Geschäft', name: 'Offerte besprechen',       kurz: 'Besprechung',  dauer: 30, preis: 0,  gewicht: 4, frauen: 0.5 },
  ],
};
