// coiffeur.js
// Der erfundene Coiffeursalon: alles, was ihn von anderen Betrieben unterscheidet.
// Für einen neuen Betrieb diese Datei kopieren, anpassen und in js/daten.js bei BETRIEBE eintragen.
// Alle Uhrzeiten sind Minuten seit Mitternacht (8:30 Uhr = 510).

export default {
  id: 'coiffeur',                        // auch als Adresse: …/terminbuchung/#coiffeur
  reiter: 'Coiffeur',                    // so heisst das Beispiel über der Bühne
  name: 'Coiffure Wirbel',
  marke: 'Wirbel',                       // der Schriftzug im Handy und im Kalender
  zusatz: 'Coiffure in Musterwil',       // steht im Handy klein neben dem Schriftzug
  farbe: '#F3A6B8',                      // Rosa: Bühne und belegte Zeit. Schwarze Schrift muss darauf gut lesbar sein.
  // Foto über der Preisliste im Handy (freiwillig, fehlt bei Garage und Maler). datei ohne Breite und Endung:
  // bilder/salon-640.webp und bilder/salon-1120.webp, Seitenverhältnis 5:2. Das Bild ist erzeugt, nicht fotografiert.
  bild: { datei: 'bilder/salon', breiten: [640, 1120], alt: 'Blick in den Salon: zwei Plätze mit Spiegeln, hinten das Waschbecken, am Fenster eine Wartebank.' },

  // Wörter, die von Betrieb zu Betrieb anders heissen. Dazu haus, wenn «… ist geschlossen» ein anderes Wort braucht (maler.js).
  worte: {
    betrieb: 'Salon', der: 'der Salon', des: 'des Salons', erfunden: 'Erfundener Salon', ganz: 'Ganzer Salon',
    kunde: 'Kundin', die: 'die Kundin', kunden: 'Kundinnen',
    was: 'Was darf es sein?',
    warten: 'einwirken', wartezeit: 'Einwirkzeit',
    schraffur: 'Farbe wirkt ein. In dieser Zeit hat etwas Kurzes Platz.',
  },

  personWaehlen: true,                   // Wählt die Kundin, zu wem sie geht? Sonst entfällt der Schritt «Bei wem?».
  vorname: 'Maria',                      // für die vorausgefüllten Namen «Maria Muster» und «Maria Beispiel»
  angabe: null,                          // eine zusätzliche Angabe beim Buchen, siehe garage.js

  kalender: [480, 1200],                 // so viel vom Tag zeigt der Kalender: 08:00 bis 20:00

  // Öffnungszeiten je Wochentag (0 = Sonntag … 6 = Samstag). null = geschlossen.
  oeffnung: {
    0: null,
    1: null,                             // Montag ist Ruhetag
    2: [510, 1110],                      // 08:30 bis 18:30
    3: [510, 1110],
    4: [510, 1200],                      // Donnerstag bis 20:00
    5: [510, 1110],
    6: [480, 960],                       // Samstag 08:00 bis 16:00
  },

  // Tage mit kürzerer Öffnung, Schlüssel «Monat-Tag».
  sonderzeiten: {
    '12-24': { bis: 960, name: 'Heiligabend' },
    '12-31': { bis: 960, name: 'Silvester' },
  },

  // Das Team. zeiten: je Wochentag [Beginn, Ende, Pause von, Pause bis]. Fehlt ein Tag, hat die Person frei.
  team: [
    {
      id: 'livia', name: 'Livia', rolle: 'Inhaberin', anrede: 'bei Livia',
      zeiten: {
        2: [510, 1110, 720, 780],
        3: [510, 1110, 720, 780],
        4: [600, 1200, 780, 840],
        5: [510, 1110, 720, 780],
        6: [480, 960, 720, 750],
      },
    },
    {
      id: 'jonas', name: 'Jonas', rolle: 'Coiffeur', anrede: 'bei Jonas',
      zeiten: {
        2: [540, 1110, 750, 810],
        4: [510, 1050, 720, 780],
        5: [540, 1110, 750, 810],
        6: [480, 960, 690, 720],
      },
    },
    {
      id: 'seraina', name: 'Seraina', rolle: 'Coiffeuse', anrede: 'bei Seraina',
      zeiten: {
        2: [600, 1110, 810, 870],
        3: [540, 1110, 780, 840],
        4: [660, 1200, 840, 900],
        5: [510, 1080, 690, 750],
      },
    },
  ],

  // So ist die Preisliste gegliedert.
  gruppen: ['Schnitt', 'Farbe', 'Styling'],

  // Leistungen mit Dauer in Minuten und Preis in Franken (Beispielwerte).
  // wer: wer sie anbietet. Fehlt es, bieten sie alle an. preis: 0 heisst gratis.
  // fahrt: Minuten für den Weg, je vor und nach dem Termin (siehe maler.js).
  // einwirken: [von, bis] in Minuten ab Beginn. In dieser Zeit wartet die Kundin, die Person kann jemand
  // anderen bedienen. danach: was nach dem Einwirken kommt (steht so im Kalender).
  // Nur für die Startdaten: gewicht (wie oft die Leistung vorkommt, die häufigste ist der Vorschlag bei
  // «Buchung vorführen» und «Termin eintragen»), frauen (Anteil Kundinnen, 0 bis 1), kinder (Kindernamen).
  leistungen: [
    { id: 'schnitt',   gruppe: 'Schnitt', name: 'Waschen, Schneiden, Föhnen', kurz: 'Schneiden',     dauer: 60,  preis: 78,  gewicht: 9, frauen: 0.8 },
    { id: 'kurz',      gruppe: 'Schnitt', name: 'Kurzhaarschnitt',            kurz: 'Kurzhaar',      dauer: 30,  preis: 42,  gewicht: 7, frauen: 0.25 },
    { id: 'kind',      gruppe: 'Schnitt', name: 'Kinderschnitt',              kurz: 'Kinderschnitt', dauer: 30,  preis: 28,  gewicht: 3, frauen: 0.5, kinder: true, zusatz: 'bis 12 Jahre' },
    { id: 'bart',      gruppe: 'Schnitt', name: 'Bart trimmen',               kurz: 'Bart',          dauer: 15,  preis: 18,  wer: ['jonas', 'livia'], gewicht: 2, frauen: 0 },
    { id: 'ansatz',    gruppe: 'Farbe',   name: 'Ansatz färben',              kurz: 'Ansatz färben', dauer: 90,  preis: 96,  wer: ['livia', 'seraina'], gewicht: 4, frauen: 1, einwirken: [30, 60], danach: 'auswaschen' },
    { id: 'balayage',  gruppe: 'Farbe',   name: 'Balayage mit Schnitt',       kurz: 'Balayage',      dauer: 180, preis: 240, wer: ['livia', 'seraina'], gewicht: 2, frauen: 1, einwirken: [75, 120], danach: 'schneiden' },
    { id: 'foehnen',   gruppe: 'Styling', name: 'Waschen und Föhnen',         kurz: 'Föhnen',        dauer: 45,  preis: 48,  gewicht: 4, frauen: 1 },
    { id: 'hochsteck', gruppe: 'Styling', name: 'Hochsteckfrisur',            kurz: 'Hochstecken',   dauer: 60,  preis: 110, wer: ['seraina'], gewicht: 1, frauen: 1 },
  ],
};
