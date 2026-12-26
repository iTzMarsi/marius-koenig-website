// haus-schnuerli.js
// Erfundener Betrieb 2: Bäckerei Schnürli. Alles kommt von der Tortenschachtel: rosa Karton,
// Himbeerrot, Schokolade, und das gestreifte Garn, mit dem sie zugebunden wird.
// Gleicher Aufbau wie haus-spule.js, dort sind die Felder erklärt. Alles ist erfunden.

const V = 'vegetarisch', VG = 'vegan';
const FADEN = { name: 'Himbeer', tief: '#B3204D', hell: '#FF9DB5' };

export const SCHNUERLI = {
  id: 'schnuerli',
  marke: 'schnuerli',
  knopf: 'Als Bäckerei ansehen',

  schrift: { gross: '"Shrikhand", "Cooper Black", serif', faktor: 0.56, preisFaktor: 0.76, name: '400 100px "Shrikhand", "Cooper Black", serif', lauf: 0 },

  betrieb: {
    art: 'Bäckerei',
    name: 'Schnürli',
    voll: 'Bäckerei Schnürli',
    kurz: 'Schnürli',
    strasse: 'Mühleweg 2',
    ort: 'Musterwil',
    telefon: '071 000 00 00',
    adresse: 'beispiel.ch/tagesangebot',
    von: '6.00',
    bis: '18.30',
  },

  worte: {
    titel: 'Tagesangebot',
    karte: 'Angebot',                   // kurz, für die Seitenwahl im Vollbild
    gruss: 'Früsch usem Ofe!',
    nav: ['Tagesangebot', 'Brote', 'Torten'],
    navKnopf: 'Vorbestellen',
    zeiten: 'Offen von 6.00 bis 18.30 Uhr',
    folgt: 'Das Angebot folgt.',
    zu: 'Der Laden bleibt geschlossen.',
    pflicht: 'Auskunft zu Allergenen gibt unser Personal.',
    // Bei offen verkauftem Brot muss auch das Produktionsland schriftlich stehen.
    fuss: ['Unsere Backwaren sind in der Schweiz hergestellt', 'Preise in Franken inkl. MWST'],
    beitragOrt: 'frisch im Schnürli',
    beitragSchluss: 'Offen von 6.00 bis 18.30 Uhr. Vorbestellen: 071 000 00 00',
    beitragZu: 'bleibt die Bäckerei Schnürli geschlossen',
    hashtags: '#tagesangebot #musterwil #schnürli',
  },

  anderswo: {
    titel: 'Eine Bäckerei hat keine Vorspeise.',
    text: 'Darum heissen die Felder dort Brot des Tages, Znüni, Zmittag und Süsses. Getippt wird gleich, Schrift und Farben kommen vom Betrieb. Dasselbe geht für Metzgerei, Kantine und Take-away.',
    knopf: 'Bäckerei ausprobieren',
  },

  faeden: [FADEN, FADEN, FADEN, FADEN, FADEN],

  arten: {
    brot:    { titel: 'Brot des Tages', bei: 'beim Brot des Tages', beispiel: 'z. B. Baumnussbrot', haupt: true, herkunft: true },
    znueni:  { titel: 'Znüni',          bei: 'beim Znüni',          beispiel: 'z. B. Schinkengipfeli', herkunft: true },
    zmittag: { titel: 'Zmittag',        bei: 'beim Zmittag',        beispiel: 'z. B. Quiche mit Lauch', herkunft: true },
    suess:   { titel: 'Süsses',         bei: 'beim Süssen',         beispiel: 'z. B. Nussgipfel' },
  },
  kern: ['brot', 'znueni', 'zmittag', 'suess'],
  wocheGerichte: 3,
  nachtrag: 'suess',
  abPreis: 0.5,
  zusatzWort: 'Zusatz oder Gewicht',
  zusatzBeispiel: 'z. B. 500 g',
  herkunftBeispiel: 'z. B. Schwein: Schweiz',

  menues: {
    diese: [
      [ // Montag
        ['Ruchbrot', '500 g', '4.60', [VG]],
        ['Käsegipfeli', '', '3.90', [V]],
        ['Quiche mit Lauch', 'mit Blattsalat', '11.50', [V]],
        ['Nussgipfel', '', '3.60', [V]],
      ],
      [ // Dienstag
        ['Baumnussbrot', '400 g', '6.50', [VG]],
        ['Schinkengipfeli', '', '4.20', [], 'Schwein: Schweiz'],
        ['Kürbissuppe', 'mit einem Bürli', '9.50', [VG]],
        ['Apfelstreusel', '', '4.50', [V]],
      ],
      [ // Mittwoch
        ['Dinkelbrot', 'mit Sonnenblumenkernen, 500 g', '6.90', [VG]],
        ['Birchermüesli', 'im Glas', '5.80', [V]],
        ['Fleischkäse im Weggli', '', '7.50', [], 'Schwein, Rind: Schweiz'],
        ['Vanillecornet', '', '3.80', [V]],
      ],
      [ // Donnerstag
        ['Kartoffelbrot', '500 g', '5.90', [VG]],
        ['Laugenbretzel mit Butter', '', '4.50', [V]],
        ['Pizzaschnitte mit Gemüse', '', '8.50', [V]],
        ['Berliner mit Himbeeren', '', '3.50', [V]],
      ],
      [ // Freitag
        ['Butterzopf', '500 g', '7.50', [V]],
        ['Speckgipfeli', '', '4.40', [], 'Schwein: Schweiz'],
        ['Sandwich mit Poulet', '', '9.80', [], 'Poulet: Schweiz'],
        ['Linzertörtli', '', '3.90', [V]],
      ],
    ],

    letzte: [
      [ // Montag
        ['Bauernbrot', '500 g', '4.90', [VG]],
        ['Weggli mit Schoggistängel', '', '2.90', [V]],
        ['Tomatensuppe', 'mit einem Bürli', '9.50', [VG]],
        ['Spitzbuebe', '', '2.80', [V]],
      ],
      [ // Dienstag
        ['Roggenbrot', '500 g', '5.40', [VG]],
        ['Käseküchlein', '', '4.20', [V]],
        ['Sandwich mit Schinken', '', '8.90', [], 'Schwein: Schweiz'],
        ['Zimtschnecke', '', '4.20', [V]],
      ],
      [ // Mittwoch
        ['Olivenbrot', '350 g', '5.80', [VG]],
        ['Schinkengipfeli', '', '4.20', [], 'Schwein: Schweiz'],
        ['Gemüsewähe', 'mit Blattsalat', '11.50', [V]],
        ['Mailänderli', '100 g', '4.80', [V]],
      ],
      [ // Donnerstag
        ['Kürbiskernbrot', '500 g', '6.40', [VG]],
        ['Birchermüesli', 'im Glas', '5.80', [V]],
        ['Wienerli im Teig', '', '6.50', [], 'Schwein, Rind: Schweiz'],
        ['Cremeschnitte', '', '5.20', [V]],
      ],
      [ // Freitag
        ['Zopf mit Rosinen', '500 g', '7.90', [V]],
        ['Käsegipfeli', '', '3.90', [V]],
        ['Quiche mit Spinat', 'mit Blattsalat', '11.50', [V]],
        ['Marroni-Törtli', '', '5.50', [V]],
      ],
    ],

    klassiker: [
      ['Ruchbrot', '500 g', '4.60', [VG]],
      ['Schinkengipfeli', '', '4.20', [], 'Schwein: Schweiz'],
      ['Tagessuppe', 'mit einem Bürli', '9.50', []],
      ['Nussgipfel', '', '3.60', [V]],
    ],

    vorfuehren: [
      ['Kürbiskernbrot', '500 g', '6.40', [VG]],
      ['Käseküchlein', '', '4.20', [V]],
      ['Sandwich mit Schinken', '', '8.90', [], 'Schwein: Schweiz'],
      ['Zimtschnecke', '', '4.20', [V]],
    ],
  },
  klassikerName: 'Immer im Sortiment',
};
