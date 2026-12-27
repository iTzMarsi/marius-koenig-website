// Hallendaten der Demo. Alles hier ist erfunden: Messe, Halle, Aussteller, Angaben und Programm.
// Format: Meter, x von 0 bis size.w (West nach Ost), z von 0 bis size.d (Nord nach Süd).
// Stände sind achsparallele Rechtecke, x/z = Ecke Nordwest. Eine andere Datei im selben Format läuft ohne Codeänderung.
// info = zwei bis drei Zeilen Angaben zum Stand, heute = was heute dort läuft (freiwillig). Beides steht in der Standkarte.
// Farben: eine Grundfarbe je Hallenzone (A Koralle, B Blau, C Türkis, D Violett), dazu Gelb für Verpflegung,
// Grün für Aufenthalt, Sand für Service. motif und setup sind freiwillig (Bild am Stand, Einrichtung).

const booths = [
  // Zone A (West)
  { id: 'A-010', name: 'Hauptbühne',              x: 3,   z: 3,  w: 28, d: 19, h: 9,   kind: 'stage',     color: '#FF6F61', motif: 'buehne',   attract: 10,  dwellMin: 22, capacity: 320,
    info: ['Vorführungen, Gespräche und Preisverleihung', '320 Sitzplätze, freie Platzwahl'], heute: '14:00 Neue Spiele auf der grossen Leinwand' },
  { id: 'A-020', name: 'Laternenpfad Games',      x: 3,   z: 26, w: 28, d: 20, h: 7,   kind: 'publisher', color: '#FF9152', motif: 'laterne',  attract: 9,   dwellMin: 14, capacity: 220,
    info: ['Abenteuerspiel auf einem Weg voller Laternen', 'Allein oder zu zweit spielbar', 'Ab 6 Jahren'], heute: '13:30 Das Team zeigt, wie die Figuren entstehen' },
  { id: 'A-030', name: 'Kupferfuchs Interactive', x: 3,   z: 54, w: 28, d: 20, h: 6.5, kind: 'publisher', color: '#F2744B', motif: 'fuchs',    attract: 8,   dwellMin: 13, capacity: 200,
    info: ['Rätselspiel mit einem Fuchs, zum ersten Mal spielbar', 'Nummer ziehen statt anstehen', 'Ab 8 Jahren'], heute: '16:00 Fragen und Antworten mit dem Team' },
  { id: 'A-040', name: 'Turnier-Arena',           x: 12,  z: 78, w: 19, d: 19, h: 7,   kind: 'stage',     color: '#FF6F61', motif: 'turnier',  attract: 7,   dwellMin: 18, capacity: 180,
    info: ['Turniere für Teams zu fünft', '180 Sitzplätze für das Publikum'], heute: '18:30 Final: Team Nord gegen Team Süd' },
  { id: 'A-045', name: 'Sanität',                 x: 3,   z: 78, w: 6,  d: 6,  h: 3,   kind: 'service',   color: '#C9B99A', attract: 0.3, dwellMin: 4,  capacity: 8,
    info: ['Erste Hilfe, besetzt von 09:00 bis 20:00', 'Gleich neben der Turnier-Arena'] },
  { id: 'A-046', name: 'Ruhezone Moos',           x: 3,   z: 87, w: 6,  d: 10, h: 3,   kind: 'lounge',    color: '#8CC98A', attract: 1.5, dwellMin: 9,  capacity: 24,
    info: ['Sofas, Pflanzen und gedämpftes Licht', 'Keine Musik, keine Bildschirme'] },

  // Zone B
  { id: 'B-010', name: 'Studio Wolkenbruch',      x: 39,  z: 3,  w: 12, d: 19, h: 6,   kind: 'publisher', color: '#6FA8FF', motif: 'wolke',    attract: 6,   dwellMin: 11, capacity: 90,
    info: ['Flugspiel mitten durchs Gewitter', 'Eine Runde dauert 10 Minuten'], heute: '11:00 Skizzen und Entwürfe zum Blättern' },
  { id: 'B-020', name: 'Mondkalb Spiele',         x: 54,  z: 3,  w: 12, d: 19, h: 5.5, kind: 'publisher', color: '#8A97FF', motif: 'mond',     attract: 5.5, dwellMin: 10, capacity: 85,
    info: ['Kartenspiele für zwei bis sechs Personen', 'Das Team erklärt die Regeln am Tisch'], heute: '15:00 Offene Spielrunde' },
  { id: 'B-030', name: 'Sternhagel Entertainment', x: 39, z: 26, w: 27, d: 20, h: 8,   kind: 'publisher', color: '#4B8BFF', motif: 'stern',    attract: 13,  dwellMin: 16, capacity: 200,
    info: ['Weltraumspiel, noch vor dem Verkaufsstart', 'Grosse Leinwand mit den besten Runden', 'Ab 12 Jahren'], heute: '15:00 Autogramme am Stand' },
  { id: 'B-040', name: 'Tiefsee Arcade',          x: 39,  z: 54, w: 12, d: 20, h: 6,   kind: 'publisher', color: '#38B2E8', motif: 'tiefsee',  attract: 6.5, dwellMin: 12, capacity: 95,
    info: ['Geschicklichkeitsspiele unter Wasser', 'Die Bestenliste hängt am Stand'], heute: '17:00 Preise für die Tagesbesten' },
  { id: 'B-050', name: 'Glutnest Games',          x: 54,  z: 54, w: 12, d: 20, h: 5.5, kind: 'publisher', color: '#5F86F5', motif: 'glut',     attract: 6,   dwellMin: 11, capacity: 90,
    info: ['Aufbauspiel rund um einen Vulkan', 'Zu zweit am gleichen Bildschirm'] },
  { id: 'B-061', name: 'Papierdrache',            x: 39,  z: 78, w: 6,  d: 8,  h: 3.5, kind: 'indie',     color: '#6FA8FF', attract: 1.6, dwellMin: 7,  capacity: 26,
    info: ['Bastelbogen und Papierfiguren', 'Ein kleines Spiel zum Mitnehmen'], heute: '10:30 Drachen falten für Kinder' },
  { id: 'B-062', name: 'Zwölf Zinnen',            x: 45,  z: 78, w: 6,  d: 8,  h: 3.5, kind: 'indie',     color: '#8A97FF', attract: 1.7, dwellMin: 8,  capacity: 26,
    info: ['Burgenspiel für den Browser', 'Gebaut von einem Dreierteam'] },
  { id: 'B-063', name: 'Funkelmoor',              x: 54,  z: 78, w: 6,  d: 8,  h: 3.5, kind: 'indie',     color: '#38B2E8', attract: 1.9, dwellMin: 8,  capacity: 26,
    info: ['Ruhiges Suchspiel im Moor', 'Kopfhörer liegen bereit'], heute: '14:30 So nimmt man Geräusche auf' },
  { id: 'B-064', name: 'Kieselklang',             x: 60,  z: 78, w: 6,  d: 8,  h: 3.5, kind: 'indie',     color: '#6FA8FF', attract: 1.4, dwellMin: 7,  capacity: 26,
    info: ['Musikspiel mit Steinen als Tasten', 'Für Kinder ab 4 Jahren'] },
  { id: 'B-071', name: 'Rabenpost Studios',       x: 39,  z: 89, w: 6,  d: 8,  h: 3.5, kind: 'indie',     color: '#5F86F5', attract: 1.7, dwellMin: 8,  capacity: 26,
    info: ['Krimi in Briefen, am Bildschirm gelöst', 'Ein Fall dauert 15 Minuten'], heute: '16:30 Auflösung des Tagesfalls' },
  { id: 'B-072', name: 'Lumenwald',               x: 45,  z: 89, w: 6,  d: 8,  h: 3.5, kind: 'indie',     color: '#38B2E8', attract: 1.5, dwellMin: 7,  capacity: 26,
    info: ['Lichtspiel für einen dunklen Raum', 'Eine Person pro Runde'] },
  { id: 'B-073', name: 'Brettspiel-Tische',       x: 54,  z: 89, w: 12, d: 8,  h: 3,   kind: 'lounge',    color: '#8CC98A', setup: 'tische', attract: 3, dwellMin: 15, capacity: 40,
    info: ['Über 60 Spiele zum Ausprobieren', '40 Plätze, Hilfe bei den Regeln'], heute: '13:00 Runde für Einsteiger' },

  // Zone C
  { id: 'C-011', name: 'Eisvogel Digital',        x: 74,  z: 3,  w: 6,  d: 9,  h: 3.5, kind: 'indie',     color: '#3CC8B4', attract: 1.7, dwellMin: 8,  capacity: 26,
    info: ['Naturspiel mit gezeichneten Vögeln', 'Vorabversion, Rückmeldungen erwünscht'] },
  { id: 'C-012', name: 'Halbmond Werkstatt',      x: 80,  z: 3,  w: 6,  d: 9,  h: 3.5, kind: 'indie',     color: '#6AD0A0', attract: 1.6, dwellMin: 7,  capacity: 26,
    info: ['Spielfiguren aus dem 3D-Drucker', 'Bemalen am Stand möglich'], heute: '12:30 So entsteht eine Spielfigur' },
  { id: 'C-013', name: 'Brummkreisel Games',      x: 89,  z: 3,  w: 6,  d: 9,  h: 3.5, kind: 'indie',     color: '#2FB8A6', attract: 2.0, dwellMin: 9,  capacity: 26,
    info: ['Partyspiel für vier Personen', 'Eine Runde dauert 5 Minuten'], heute: '11:30 Kreisel-Wettbewerb' },
  { id: 'C-014', name: 'Quarzlicht',              x: 95,  z: 3,  w: 6,  d: 9,  h: 3.5, kind: 'indie',     color: '#6AD0A0', attract: 1.4, dwellMin: 7,  capacity: 26,
    info: ['Puzzlespiel mit Licht und Spiegeln', 'Zwei Schwierigkeitsstufen'] },
  { id: 'C-021', name: 'Dachsbau Indie',          x: 74,  z: 15, w: 6,  d: 7,  h: 3.5, kind: 'indie',     color: '#2FB8A6', attract: 1.5, dwellMin: 7,  capacity: 26,
    info: ['Grabspiel unter Tag, in Pixeln gezeichnet', 'Ab 6 Jahren'] },
  { id: 'C-022', name: 'Windfang Spiele',         x: 80,  z: 15, w: 6,  d: 7,  h: 3.5, kind: 'indie',     color: '#3CC8B4', attract: 1.7, dwellMin: 8,  capacity: 26,
    info: ['Drachenflug mit Wind aus dem Ventilator', 'Ab 8 Jahren'] },
  { id: 'C-023', name: 'Retro-Ecke',              x: 89,  z: 15, w: 12, d: 7,  h: 3,   kind: 'lounge',    color: '#6AD0A0', setup: 'automaten', attract: 3.5, dwellMin: 12, capacity: 36,
    info: ['Spielautomaten von früher', 'Alle Geräte frei spielbar'], heute: '17:30 Punktejagd am Automaten' },
  { id: 'C-030', name: 'Nebelhorn Interactive',   x: 74,  z: 26, w: 15, d: 20, h: 7,   kind: 'publisher', color: '#3CC8B4', motif: 'nebel',    attract: 7.5, dwellMin: 13, capacity: 130,
    info: ['Schiffsspiel im Nebel, zu zweit am Steuer', 'Ab 10 Jahren'], heute: '14:00 Vortrag: Wie klingt Nebel?' },
  { id: 'C-035', name: 'Fanshop Spielfeld',       x: 92,  z: 26, w: 9,  d: 20, h: 4.5, kind: 'merch',     color: '#2FB8A6', attract: 5,   dwellMin: 7,  capacity: 70,
    info: ['Shirts, Plakate und Figuren zur Messe', 'Zahlung mit Karte oder bar'] },
  { id: 'C-040', name: 'Polarkreis Studios',      x: 74,  z: 54, w: 27, d: 20, h: 7.5, kind: 'publisher', color: '#2EC9C2', motif: 'polar',    attract: 8.5, dwellMin: 15, capacity: 210,
    info: ['Entdeckerspiel im ewigen Eis', 'Allein oder als Seilschaft zu dritt', 'Ab 8 Jahren'], heute: '15:30 Blick hinter die Kulissen' },
  { id: 'C-050', name: 'Info & Garderobe',        x: 74,  z: 89, w: 10, d: 8,  h: 3.2, kind: 'service',   color: '#C9B99A', attract: 1.2, dwellMin: 3,  capacity: 30,
    info: ['Auskunft, Fundbüro und Garderobe', 'Offen von 08:45 bis 20:15', 'Rollstühle zum Ausleihen'] },
  { id: 'C-051', name: 'Fanshop Süd',             x: 74,  z: 78, w: 10, d: 8,  h: 4,   kind: 'merch',     color: '#2FB8A6', attract: 3.5, dwellMin: 6,  capacity: 45,
    info: ['Kleine Auswahl für den Heimweg', 'Nahe beim Tor S1'] },
  { id: 'C-052', name: 'Imbiss Funkenflug',       x: 87,  z: 78, w: 14, d: 8,  h: 3.8, kind: 'food',      color: '#F5B544', motif: 'karte1',   attract: 5,   dwellMin: 9,  capacity: 70,
    info: ['Burger, Bratwurst und Spiesse vom Grill', 'Auch ohne Fleisch', 'Warme Küche von 11:00 bis 19:00'] },
  { id: 'C-053', name: 'Nudelbar Dampfwolke',     x: 87,  z: 89, w: 14, d: 8,  h: 3.8, kind: 'food',      color: '#F5B544', motif: 'karte2',   attract: 4.5, dwellMin: 10, capacity: 60,
    info: ['Nudeln mit drei Saucen, eine davon scharf', 'Kinderportion erhältlich', 'Offen von 11:00 bis 19:00'] },

  // Zone D (Ost)
  { id: 'D-010', name: 'Kaffeebar Bohnenstrom',   x: 109, z: 3,  w: 12, d: 8,  h: 3.6, kind: 'food',      color: '#F5B544', motif: 'karte3',   attract: 4.5, dwellMin: 7,  capacity: 50,
    info: ['Kaffee, Gipfeli, Rüeblitorte und Sandwiches', 'Offen von 09:00 bis 19:30'] },
  { id: 'D-011', name: 'Waffelstand Nord',        x: 125, z: 3,  w: 12, d: 8,  h: 3.6, kind: 'food',      color: '#F5B544', motif: 'karte4',   attract: 3.5, dwellMin: 7,  capacity: 45,
    info: ['Waffeln mit Beeren, Schoggi oder Apfelmus', 'Punsch und heisse Schoggi'], heute: '15:00 Waffeln zum Selberbacken' },
  { id: 'D-012', name: 'Pausenhof',               x: 109, z: 14, w: 28, d: 8,  h: 3,   kind: 'lounge',    color: '#8CC98A', setup: 'baeume', attract: 3, dwellMin: 14, capacity: 110,
    info: ['Sitzplätze unter Bäumen', 'Eigenes Essen ist erlaubt'] },
  { id: 'D-020', name: 'Wolfsmilch Games',        x: 109, z: 26, w: 16, d: 20, h: 6.5, kind: 'publisher', color: '#A47CFF', motif: 'wolf',     attract: 7,   dwellMin: 12, capacity: 140,
    info: ['Waldabenteuer mit einem jungen Wolf', 'Ab 10 Jahren'], heute: '13:00 Zeichnen mit dem Team' },
  { id: 'D-025', name: 'Tastenwerk Hardware',     x: 128, z: 26, w: 9,  d: 9,  h: 4.5, kind: 'merch',     color: '#8C7BFF', attract: 4,   dwellMin: 8,  capacity: 40,
    info: ['Tastaturen zum Ausprobieren und Umbauen', 'Ersatztasten in vielen Farben'], heute: '12:00 Löten für Einsteiger' },
  { id: 'D-026', name: 'Infopunkt Ost',           x: 128, z: 38, w: 9,  d: 8,  h: 3,   kind: 'service',   color: '#C9B99A', attract: 0.8, dwellMin: 3,  capacity: 16,
    info: ['Auskunft und gedruckter Hallenplan', 'Treffpunkt, falls ihr euch verliert'] },
  { id: 'D-030', name: 'Zinnober Games',          x: 109, z: 54, w: 18, d: 20, h: 6,   kind: 'publisher', color: '#D070D8', motif: 'zinnober', attract: 7,   dwellMin: 12, capacity: 150,
    info: ['Strategiespiel in der roten Wüste', 'Eine Partie dauert 20 Minuten'], heute: '16:30 Schaukampf auf der Leinwand' },
  { id: 'D-035', name: 'Lounge Abendrot',         x: 130, z: 54, w: 7,  d: 20, h: 3,   kind: 'lounge',    color: '#8CC98A', attract: 2,   dwellMin: 12, capacity: 40,
    info: ['Sofas und Steckdosen zum Laden', 'Ruhige Ecke beim Tor E1'] },
  { id: 'D-040', name: 'Kleine Bühne',            x: 109, z: 78, w: 16, d: 19, h: 6,   kind: 'stage',     color: '#A47CFF', motif: 'programm', attract: 5,   dwellMin: 15, capacity: 120,
    info: ['Vorträge und Werkstattgespräche', '120 Plätze, ohne Anmeldung'], heute: '16:00 Fragerunde mit vier Studios' },
  { id: 'D-045', name: 'Tauschbörse',             x: 128, z: 78, w: 9,  d: 9,  h: 3.5, kind: 'merch',     color: '#8C7BFF', attract: 3,   dwellMin: 9,  capacity: 36,
    info: ['Spiele und Sammelkarten tauschen', 'Höchstens zehn Stück pro Person'] },
  { id: 'D-046', name: 'Garderobe Süd',           x: 128, z: 90, w: 9,  d: 7,  h: 3,   kind: 'service',   color: '#C9B99A', attract: 0.6, dwellMin: 3,  capacity: 20,
    info: ['Für Jacken, Taschen und Koffer', 'Offen von 08:45 bis 20:15'] }
];

export default {
  id: 'demo',
  title: 'Halle 3',
  subtitle: 'Erfundene Messe «Spielfeld 2026»',
  note: 'Erfundene Halle, erfundene Aussteller',
  // freiwillig: Angaben für Schriftfeld und Tagesbericht
  event: { name: 'Spielfeld 2026', date: 'Samstag, 21. November 2026' },
  plan: { nr: 'H3-01', index: 'C', date: '06.11.2026' },
  size: { w: 140, d: 100, h: 14 },
  // side: N | E | S | W. pos = Mitte des Tors entlang der Wand (Meter), w = Breite, share = Anteil der Eintritte
  entrances: [
    { id: 'N1', side: 'N', pos: 35,  w: 8,  share: 0.35 },
    { id: 'N2', side: 'N', pos: 105, w: 8,  share: 0.25 },
    { id: 'S1', side: 'S', pos: 70,  w: 10, share: 0.30 },
    { id: 'E1', side: 'E', pos: 50,  w: 6,  share: 0.10 }
  ],
  // Notausgänge (freiwillig): stehen im Plan und an der Wand, die Figuren der Simulation nutzen sie nicht
  exits: [
    { side: 'W', pos: 24, w: 2.4 }, { side: 'W', pos: 76, w: 2.4 }, { side: 'N', pos: 70, w: 2.4 },
    { side: 'E', pos: 24, w: 2.4 }, { side: 'E', pos: 76, w: 2.4 }, { side: 'S', pos: 35, w: 2.4 }, { side: 'S', pos: 105, w: 2.4 }
  ],
  booths,
  // curve: [Stunde, relative Stärke des Zustroms], dazwischen linear
  day: { open: 9, close: 20, visitors: 16000, curve: [[9, 0.25], [11, 1], [13, 0.8], [15, 1], [18, 0.5], [20, 0.1]] }
};
