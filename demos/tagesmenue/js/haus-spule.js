// haus-spule.js
// Erfundener Betrieb 1: Wirtschaft zur Spule. Eine Wirtschaft in einer alten Weberei, jeder
// Wochentag hat seine Fadenfarbe. Alles in dieser Datei ist erfunden, die Preise sind Beispielwerte.
// Wer die Demo auf einen anderen Betrieb umbaut, kopiert diese Datei und trägt sie in daten.js ein.

const V = 'vegetarisch', VG = 'vegan', GF = 'glutenfrei';

export const SPULE = {
  id: 'spule',
  marke: 'spule',                    // Symbol in index.html
  knopf: 'Als Wirtschaft ansehen',   // steht auf dem Umschalter, wenn der andere Betrieb zu sehen ist

  // «gross» für Wochentage, Titel und Preise. «faktor» gleicht aus, dass jede Schrift anders breit läuft
  // (gleicher Wert wie --gk und --gp im CSS).
  schrift: { gross: '"League Gothic", "Arial Narrow", sans-serif', faktor: 1, preisFaktor: 1, name: '800 100px "Besley", Georgia, serif', lauf: -0.018 },

  betrieb: {
    art: 'Wirtschaft',
    name: 'zur Spule',
    voll: 'Wirtschaft zur Spule',
    kurz: 'Zur Spule',
    strasse: 'Webereiweg 4',
    ort: 'Musterwil',
    telefon: '071 000 00 00',
    adresse: 'beispiel.ch/mittagsmenue',
    von: '11.30',
    bis: '14.00',
  },

  worte: {
    titel: 'Mittagsmenü',
    karte: 'Menü',                   // kurz, für die Seitenwahl im Vollbild
    gruss: 'En Guete!',
    nav: ['Mittagsmenü', 'Abendkarte', 'Saal'],
    navKnopf: 'Tisch reservieren',
    zeiten: 'Mittagstisch von 11.30 bis 14.00 Uhr',
    folgt: 'Das Menü folgt.',
    zu: 'Die Wirtschaft bleibt geschlossen.',
    // Fuss von Aushang, Wochenblatt und Website. Die erste Zeile ist der Hinweis nach Art. 5 der
    // Verordnung über die Information zu Lebensmitteln (LIV) und steht darum fett. Auch das
    // Produktionsland des Brotes gehört schriftlich hin.
    pflicht: 'Auskunft zu Allergenen gibt unser Personal.',
    fuss: ['Preise in Franken inkl. MWST. Brot: Schweiz'],
    beitragOrt: 'am Mittagstisch in der Spule',
    beitragSchluss: 'Wir kochen von 11.30 bis 14.00 Uhr. Tisch reservieren: 071 000 00 00',
    beitragZu: 'bleibt die Wirtschaft zur Spule geschlossen',
    hashtags: '#mittagsmenü #musterwil #zurspule',
  },

  // Der Abschnitt unter der Demo, der den jeweils anderen Betrieb zeigt.
  anderswo: {
    titel: 'Zurück an den Mittagstisch.',
    text: 'So sehen dieselben Stücke in der Wirtschaft aus: Vorspeise, Hauptgang, Vegetarisch und Dessert, gesetzt wie ein Plakat aus der Druckerei, jeder Wochentag in seiner Farbe.',
    knopf: 'Wirtschaft ausprobieren',
  },

  // Jeder Wochentag hat seinen Faden. «tief» steht auf weissem Papier und trägt weisse Schrift
  // (mindestens 4.5 zu 1), «hell» leuchtet auf dem dunklen Bildschirm im Lokal.
  faeden: [
    { name: 'Indigo',    tief: '#2B4A9C', hell: '#9DB7FF' },
    { name: 'Krapp',     tief: '#B5302A', hell: '#FF9A8A' },
    { name: 'Moos',      tief: '#2F7248', hell: '#93D9A0' },
    { name: 'Zwetschge', tief: '#70357A', hell: '#DDA6EA' },
    { name: 'Petrol',    tief: '#146E7C', hell: '#79D6E0' },
  ],

  // Die vier Gänge. Die Reihenfolge hier ist die Startreihenfolge in der App.
  //   haupt       gross gesetzt und das Gericht im Beitragsbild
  //   herkunft    Feld «Herkunft» zeigen. Die App mahnt, sobald Fleisch oder Fisch im Namen steht, bei «pflicht» immer
  //   ohneFleisch das Wort «vegetarisch» steht schon im Titel und wird nicht wiederholt
  //   dabei       der Preis darf leer bleiben: Der Gang ist im Menüpreis inbegriffen
  arten: {
    vorspeise: { titel: 'Vorspeise',   bei: 'bei der Vorspeise',        beispiel: 'z. B. Tagessuppe', herkunft: true, dabei: 'Suppe oder Salat ist im Menüpreis inbegriffen' },
    hauptgang: { titel: 'Hauptgang',   bei: 'beim Hauptgang',           beispiel: 'z. B. Rindsschmorbraten', haupt: true, herkunft: 'pflicht' },
    vegi:      { titel: 'Vegetarisch', bei: 'beim vegetarischen Menü',  beispiel: 'z. B. Käseknöpfli', ohneFleisch: true },
    dessert:   { titel: 'Dessert',     bei: 'beim Dessert',             beispiel: 'z. B. Gebrannte Creme' },
  },
  kern: ['hauptgang', 'vegi'],       // eines davon braucht Name und Preis, sonst ist der Tag nicht fertig
  wocheGerichte: 2,                  // so viele davon stehen je Tag auf der Wochenseite am Bildschirm
  nachtrag: 'dessert',               // bleibt am Start leer, wenn es sonst keine Lücke gibt
  abPreis: 3,                        // darunter kostet hier nichts: «120» sind 120 Franken, nicht 1.20
  zusatzWort: 'Beilage oder Zusatz',
  zusatzBeispiel: 'z. B. mit Butterrösti',
  herkunftBeispiel: 'z. B. Rind: Schweiz',

  // Ein Menü = vier Zeilen in der Reihenfolge von «arten».
  // Jede Zeile: [Name, Beilage oder Zusatz, Preis, Kennzeichen, Herkunft]. Preis leer = inbegriffen.
  menues: {
    diese: [
      [ // Montag
        ['Rüeblisuppe mit Ingwer', '', '', [VG, GF]],
        ['Ghackets mit Hörnli', 'mit Apfelmus und Reibkäse', '19.50', [], 'Rind: Schweiz'],
        ['Gemüsecurry mit Kichererbsen', 'mit Basmatireis', '18.50', [VG, GF]],
        ['Gebrannte Creme', '', '6.50', [V, GF]],
      ],
      [ // Dienstag
        ['Nüsslisalat mit Ei', 'an Hausdressing', '', [V, GF]],
        ['Kalbsgeschnetzeltes Zürcher Art', 'mit Butterrösti', '24.50', [], 'Kalb: Schweiz'],
        ['Kürbisrisotto mit Salbei', 'mit gerösteten Kernen', '19.50', [GF]],
        ['Vermicelles mit Meringue', '', '7.50', [V, GF]],
      ],
      [ // Mittwoch
        ['Flädlisuppe', 'mit Gemüsebouillon', '', [V]],
        ['Cordon bleu vom Schwein', 'mit Pommes frites und Saisongemüse', '23.50', [], 'Schwein: Schweiz'],
        ['Älplermagronen', 'mit Apfelmus und Röstzwiebeln', '18.50', []],
        ['Caramelköpfli', '', '6.50', [V, GF]],
      ],
      [ // Donnerstag
        ['Randensuppe mit Meerrettich', '', '', [V, GF]],
        ['Rindsschmorbraten in Rotweinsauce', 'mit Kartoffelstock und Rotkraut', '23.50', [], 'Rind: Schweiz'],
        ['Käseknöpfli mit Röstzwiebeln', 'dazu Apfelmus', '18.50', []],
        ['Bratapfel mit Vanillesauce', '', '7.50', [V, GF]],
      ],
      [ // Freitag
        ['Grüner Salat', 'an Hausdressing', '', [V, GF]],
        ['Zanderfilet gebraten', 'mit Salzkartoffeln und Blattspinat', '24.50', [], 'Zander: Estland'],
        ['Gemüsewähe', 'mit grünem Salat', '17.50', []],
        ['Apfelküchlein mit Vanillesauce', '', '7.50', [V]],
      ],
    ],

    // Für die Vorlage «Wie letzten Dienstag».
    letzte: [
      [ // Montag
        ['Gerstensuppe mit Gemüse', '', '', [V]],
        ['Fleischkäse mit Spiegelei', 'dazu Kartoffelsalat', '18.50', [], 'Schwein, Rind: Schweiz'],
        ['Linseneintopf mit Wurzelgemüse', '', '17.50', [VG, GF]],
        ['Schoggicreme', '', '6.50', [V, GF]],
      ],
      [ // Dienstag
        ['Kürbissuppe mit Kernöl', '', '', [VG, GF]],
        ['Pouletgeschnetzeltes an Currysauce', 'mit Reis und Früchten', '21.50', [], 'Poulet: Schweiz'],
        ['Spinatlasagne', 'mit grünem Salat', '18.50', []],
        ['Zwetschgenkompott mit Zimtglace', '', '7.50', [V, GF]],
      ],
      [ // Mittwoch
        ['Gemüsebouillon mit Kräutern', '', '', [VG]],
        ['Kalbsbratwurst mit Zwiebelsauce', 'dazu Rösti', '19.50', [], 'Kalb, Schwein: Schweiz'],
        ['Gemüsestrudel', 'mit Kräuterquark', '18.50', []],
        ['Fruchtsalat', '', '6.50', [VG, GF]],
      ],
      [ // Donnerstag
        ['Lauchsuppe', '', '', [V]],
        ['Hackbraten', 'mit Kartoffelstock und Rüebli', '20.50', [], 'Rind, Schwein: Schweiz'],
        ['Rösti mit Spiegelei', 'dazu Blattspinat', '17.50', [GF]],
        ['Griessköpfli mit Beerensauce', '', '6.50', [V]],
      ],
      [ // Freitag
        ['Tomatensuppe mit Basilikum', '', '', [VG, GF]],
        ['Egliknusperli mit Tartarsauce', 'dazu Salzkartoffeln', '24.50', [], 'Egli: Schweiz, Zucht'],
        ['Käsewähe', 'mit grünem Salat', '17.50', []],
        ['Schoggikuchen mit Schlagrahm', '', '6.50', [V]],
      ],
    ],

    // Eine feste Vorlage, die an jedem Tag passt.
    klassiker: [
      ['Tagessuppe', '', '', []],
      ['Schnitzel paniert', 'mit Pommes frites und Zitrone', '22.50', [], 'Schwein: Schweiz'],
      ['Älplermagronen', 'mit Apfelmus und Röstzwiebeln', '18.50', []],
      ['Coupe Dänemark', '', '8.50', [V, GF]],
    ],

    // Das Menü, das der Knopf «Vorführen» eintippt.
    vorfuehren: [
      ['Tomatensuppe mit Basilikum', '', '', [VG, GF]],
      ['Egliknusperli mit Tartarsauce', 'dazu Salzkartoffeln', '24.50', [], 'Egli: Schweiz, Zucht'],
      ['Käsewähe', 'mit grünem Salat', '17.50', []],
      ['Schoggikuchen mit Schlagrahm', '', '6.50', [V]],
    ],
  },
  klassikerName: 'Hausklassiker',
};
