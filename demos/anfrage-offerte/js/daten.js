// daten.js
// Alle Inhalte der Demo an einem Ort: Betrieb, Stationen, die drei Beispiel-Anfragen,
// Preise und der Beispielkalender. Wer Texte oder Zahlen ändern will, ändert sie hier.
// Alles ist erfunden.

export const BETRIEB = {
  name: 'Kalk & Kreide',
  zusatz: 'Malerei',
  firma: 'Kalk & Kreide Malerei GmbH',
  strasse: 'Werkgasse 7',
  ort: '9999 Musterwil',
  telefon: '071 000 00 00',
  mail: 'hallo@beispiel.ch',
  mwstNr: 'CHE-000.000.000 MWST',
  inhaberin: 'Lea Brunner',
  rolle: 'Inhaberin',
};

export const MWST_SATZ = 8.1;      // Prozent
export const GUELTIG_TAGE = 30;    // so lange gilt eine Offerte
export const KALENDER_WOCHEN = 8;  // so viele Wochen zeigt der Beispielkalender
export const TAG_TOLERANZ = 10;    // Prozent: so viel mehr Fläche schafft das Team, bevor ein weiterer Tag dazukommt

// Die sechs Stationen der Strecke. «satz» steht über der Bühne.
export const STATIONEN = [
  { n: 1, name: 'Eingang',   satz: 'Eine neue E-Mail trifft im Postfach des Betriebs ein. Die Automation erkennt: Das ist eine Offertanfrage.' },
  { n: 2, name: 'Verstehen', satz: 'Sie liest die Anfrage und zieht heraus, was für die Offerte zählt. Was fehlt, merkt sie als Rückfrage vor.' },
  { n: 3, name: 'Rechnen',   satz: 'Aus den Angaben und der Preisliste des Betriebs entstehen die Positionen.' },
  { n: 4, name: 'Offerte',   satz: 'Die Positionen kommen in die Vorlage des Betriebs: Briefkopf, Adresse, MWST, Gültigkeit.' },
  { n: 5, name: 'Termin',    satz: 'Im Kalender sucht sie zwei freie Fenster, die zur Dauer der Arbeit und zum Wunschtermin passen.' },
  { n: 6, name: 'Freigabe',  satz: 'Jetzt prüft ein Mensch. Erst nach der Freigabe entsteht die Antwort, und zwar als Entwurf.' },
];

// Die Felder der Angaben-Karte. Die Farbe verbindet Markierung im Text und Zeile in der Karte.
export const FELDER = {
  objekt:  'Objekt',
  arbeit:  'Arbeiten',
  flaeche: 'Fläche',
  termin:  'Wunschtermin',
  kontakt: 'Kontakt',
};

// Andere E-Mails im Postfach. Sie zeigen: Nur Anfragen werden angefasst.
export const POSTFACH_REST = [
  { von: 'Gewerbeverein Musterwil', betreff: 'Einladung zur Generalversammlung', zeit: 'Gestern' },
  { von: 'Farbenhandel Beispiel AG', betreff: 'Lieferschein 20417', zeit: 'Gestern' },
];

// Schreibweise im E-Mail-Text:
//   [[feld|Textstelle]]  markiert eine erkannte Stelle (feld = objekt, arbeit, flaeche, termin, kontakt)
//   {woche} und {frist}  werden aus dem heutigen Datum berechnet (siehe rechnen.js)
//   {flaeche}            ist die Fläche, mit der gerade gerechnet wird
// Kalender: [Woche, Wochentag, Anzahl Tage, Bezeichnung]. Woche 0 ist die erste gezeigte Woche,
// Wochentag 0 ist Montag. Eine Buchung bleibt innerhalb ihrer Woche.
//
// Drei Felder steuern, was ein Mensch noch anschauen muss:
//   richt       Die Offerte ist eine Richtofferte mit Vorbehalt (null = feste Offerte).
//               kurz steht unter dem Titel, vorbehalt unter dem Total, antwort in der E-Mail.
//   fehlt       Angaben, die in der Anfrage fehlen, mit den Rückfragen dazu (null = nichts fehlt).
//   pruefpunkt  gelber Punkt in der Prüfliste vor der Freigabe (null = keiner).
//
// Auf dem Blatt stehen zusätzlich der Rest des Satzes zur Ausführung (zusatz), was der Preis nicht enthält (nicht),
// was vor Ort nötig ist (bauseits) und bei Richtofferten die nächsten Schritte (schritte).
// Bei einer festen Offerte steht dort stattdessen der Abschnitt «Auftrag erteilen» zum Unterschreiben.

export const BEISPIELE = [
  {
    id: 'wohnung',
    wahl: { titel: 'Wohnung', lang: 'Wohnung streichen', art: 'sauber geschrieben' },
    mail: {
      von: 'Nadine Imfeld',
      adresse: 'nadine.imfeld@beispiel.ch',
      initialen: 'NI',
      zeit: 'Heute, 07:42',
      betreff: 'Offertanfrage: 3.5-Zimmer-Wohnung streichen',
      text: [
        'Guten Tag',
        'Wir ziehen aus unserer [[objekt|3.5-Zimmer-Wohnung am Lindenweg 12 in Musterwil]] aus und möchten sie vor der Abgabe streichen lassen.',
        'Es geht um [[arbeit|alle Wände und Decken, in Weiss]]. Die Fläche habe ich ausgemessen: [[flaeche|rund 240 m²]]. Die Wohnung ist dann leer.',
        'Am besten passt es uns [[termin|in der Woche vom {woche}]]. Können Sie uns eine Offerte schicken?',
        'Sie erreichen mich unter [[kontakt|079 000 00 00]].',
        'Freundliche Grüsse\n[[kontakt|Nadine Imfeld]]',
      ],
    },
    kunde: { anrede: 'Guten Tag Frau Imfeld', name: 'Nadine Imfeld', strasse: 'Lindenweg 12', ort: '9999 Musterwil', kurz: 'Frau Imfeld' },
    angaben: {
      objekt: '3.5-Zimmer-Wohnung, Lindenweg 12, Musterwil',
      arbeit: 'Wände und Decken streichen, weiss',
      flaeche: '240 m²',
      termin: 'Woche vom {woche}',
      kontakt: 'Nadine Imfeld, 079 000 00 00',
    },
    fehlt: null,
    hinweis: null,
    richt: null,
    pruefpunkt: null,
    flaeche: 240,
    tagesleistung: 80, // m² pro Arbeitstag zu zweit
    betreff: 'Malerarbeiten 3.5-Zimmer-Wohnung, Lindenweg 12',
    ort: 'in Ihrer Wohnung am Lindenweg 12',
    positionen: [
      { haupt: true, art: 'flaeche', ansatz: 13.5, kurz: 'Wände und Decken, zwei Anstriche', text: 'Wände und Decken streichen', detail: 'Zwei Anstriche mit Dispersionsfarbe, weiss' },
      { art: 'pauschal', betrag: 280, kurz: 'Abdecken und Vorarbeiten, Wohnung', text: 'Abdecken und Vorarbeiten', detail: 'Böden abdecken, Löcher spachteln, Kanten abkleben' },
      { art: 'flaeche', ansatz: 2.9, kurz: 'Material innen', text: 'Material', detail: 'Dispersionsfarbe weiss, Spachtelmasse, Abdeckmaterial' },
      { art: 'pauschal', betrag: 90, kurz: 'Anfahrt in Musterwil', text: 'Anfahrt und Baustelleneinrichtung' },
    ],
    zusatz: ', Termin nach Absprache',
    nicht: 'Türen, Fensterrahmen und Heizkörper',
    bauseits: 'leere Räume, Strom und Wasser',
    schritte: null,
    termin: { art: 'woche', vorlaufTage: 21 },
    kalender: [
      [0, 0, 2, 'Dorfweg 4'], [1, 0, 4, 'Schulhaus, Zimmer 3'], [2, 3, 2, 'Kirchweg 9'],
      [3, 0, 2, 'Kirchweg 9'], [4, 2, 1, 'Lager'],
    ],
  },
  {
    id: 'fassade',
    wahl: { titel: 'Fassade', lang: 'Fassade mit Gerüst', art: 'chaotisch getippt' },
    mail: {
      von: 'r.aebischer',
      adresse: 'r.aebischer@beispiel.ch',
      initialen: 'RA',
      zeit: 'Gestern, 22:17',
      betreff: 'fassade',
      text: [
        'hallo zusammen',
        'unser haus ([[objekt|efh, 2 stöckig]]) an der [[objekt|seeblickstr 3 in musterwil]] bräuchte mal wider einen neuen anstrich, die [[arbeit|fasade]] ist auf der wetterseite ziemlich grau geworden.. laut dem alten bauplan sinds [[flaeche|ca 180 qm]]. [[arbeit|gerüst brauchts warscheinlich auch]]??',
        'farbe [[arbeit|wie bisher, so ein helles beige]]. zeitlich sind wir [[termin|flexibel, einfach wenns wetter passt]]',
        'was würde das etwa kosten? [[kontakt|am besten anrufen 079 000 00 00]], mails les ich selten',
        'gruss [[kontakt|roland aebischer]]',
        'Von meinem Handy gesendet',
      ],
    },
    kunde: { anrede: 'Guten Tag Herr Aebischer', name: 'Roland Aebischer', strasse: 'Seeblickstrasse 3', ort: '9999 Musterwil', kurz: 'Herr Aebischer' },
    angaben: {
      objekt: 'Einfamilienhaus, 2 Geschosse, Seeblickstrasse 3, Musterwil',
      arbeit: 'Fassade streichen, mit Gerüst, Farbton wie bisher (helles Beige)',
      flaeche: 'ca. 180 m², aus altem Bauplan',
      termin: 'flexibel, je nach Wetter',
      kontakt: 'Roland Aebischer, 079 000 00 00',
    },
    fehlt: null,
    hinweis: 'Fläche aus altem Bauplan, vor Ort nachmessen. Herr Aebischer liest Mails selten, also anrufen.',
    richt: {
      kurz: 'Verbindlich nach Besichtigung',
      vorbehalt: 'Gerechnet ist mit {flaeche} m². Verbindlich wird der Preis nach der Besichtigung, wenn wir die Fassade ausgemessen und den Untergrund geprüft haben.',
      antwort: 'Verbindlich wird der Preis nach einer Besichtigung: Wir messen die Fassade aus und prüfen den Untergrund. Ich rufe Sie an, damit wir dafür einen Termin abmachen.',
    },
    pruefpunkt: {
      zeichen: 'telefon',
      titel: 'Besichtigung vereinbaren, am besten per Telefon',
      text: 'Die Fläche stammt aus einem alten Bauplan, und Herr Aebischer liest Mails selten.',
    },
    flaeche: 180,
    tagesleistung: 30,
    betreff: 'Fassadenanstrich Einfamilienhaus, Seeblickstrasse 3',
    ort: 'an Ihrem Haus an der Seeblickstrasse 3',
    positionen: [
      { haupt: true, art: 'flaeche', ansatz: 34, kurz: 'Fassade reinigen, grundieren, zwei Anstriche', text: 'Fassade reinigen, grundieren und streichen', detail: 'Zwei Anstriche, Farbton wie bisher (helles Beige)' },
      { art: 'flaeche', ansatz: 19, kurz: 'Fassadengerüst', text: 'Fassadengerüst', detail: 'Stellen, vorhalten und abbauen' },
      { art: 'flaeche', ansatz: 6.5, kurz: 'Material Fassade', text: 'Material', detail: 'Grundierung und Fassadenfarbe' },
      { art: 'pauschal', betrag: 180, kurz: 'Anfahrt und Einrichtung, Fassade', text: 'Anfahrt und Baustelleneinrichtung' },
    ],
    zusatz: ', dazu Auf- und Abbau des Gerüsts (in Position 2 enthalten). Bei Regen oder unter 8 °C verschieben sich die Arbeiten.',
    nicht: 'Fensterläden, Dachuntersicht und grössere Putzschäden',
    bauseits: 'Platz für das Gerüst, Strom und Wasser',
    schritte: ['Wir messen aus und prüfen den Untergrund', 'Sie erhalten die verbindliche Offerte'],
    termin: { art: 'flexibel', vorlaufTage: 21, saison: [3, 9] }, // April bis Oktober (Monate ab 0 gezählt)
    kalender: [
      [0, 0, 5, 'Mühleweg 2, Fassade'], [3, 0, 3, 'Schulhaus'], [3, 4, 1, 'Lager'],
    ],
  },
  {
    id: 'treppenhaus',
    wahl: { titel: 'Treppenhaus', lang: 'Treppenhaus im Mehrfamilienhaus', art: 'Angaben fehlen' },
    mail: {
      von: 'Marco Zumstein',
      adresse: 'm.zumstein@beispiel.ch',
      initialen: 'MZ',
      zeit: 'Heute, 09:05',
      betreff: 'Treppenhaus Bahnhofstrasse 21',
      text: [
        'Sehr geehrte Damen und Herren',
        'Ich verwalte das [[objekt|Mehrfamilienhaus an der Bahnhofstrasse 21 in Musterwil]]. Das [[arbeit|Treppenhaus]] ([[objekt|Erdgeschoss bis 3. Obergeschoss]]) soll neu gestrichen werden: [[arbeit|Wände und Untersichten der Treppenläufe]]. Die Wände sind stark abgegriffen.',
        'Die Arbeiten sollten [[termin|bis Ende {frist}]] abgeschlossen sein. Die Mieterinnen und Mieter informiere ich selbst.',
        'Bitte senden Sie mir eine Offerte.',
        'Freundliche Grüsse\n[[kontakt|Marco Zumstein]]\nTelefon [[kontakt|071 000 00 00]]',
      ],
    },
    kunde: { anrede: 'Sehr geehrter Herr Zumstein', name: 'Marco Zumstein', strasse: null, ort: null, kurz: 'Herr Zumstein' }, // Postadresse steht nicht in der Anfrage
    angaben: {
      objekt: 'Mehrfamilienhaus, 4 Geschosse, Bahnhofstrasse 21, Musterwil',
      arbeit: 'Treppenhaus: Wände und Untersichten streichen',
      flaeche: null,
      termin: 'fertig bis Ende {fristJahr}',
      kontakt: 'Marco Zumstein, 071 000 00 00',
    },
    fehlt: {
      feld: 'flaeche',
      fragen: [
        'Wie gross ist die Fläche im Treppenhaus ungefähr? Gern messen wir auch kurz vor Ort aus.',
        'Auf welche Adresse dürfen wir die Offerte ausstellen, auf Ihre Verwaltung oder auf die Eigentümerschaft?',
      ],
      annahme: '4 Geschosse zu je 45 m² (Richtwert des Betriebs)',
    },
    hinweis: null,
    richt: {
      kurz: 'Verbindlich nach dem Ausmessen',
      vorbehalt: 'Die Fläche von {flaeche} m² ist geschätzt, weil sie in Ihrer Anfrage fehlt. Verbindlich wird der Preis nach dem Ausmessen.',
      antwort: null,
    },
    pruefpunkt: {
      zeichen: 'frage',
      titel: 'Fläche und Postadresse fehlen',
      text: 'Gerechnet ist mit {flaeche} m². Beide Rückfragen stehen im Entwurf.',
    },
    flaeche: 180,
    tagesleistung: 45,
    betreff: 'Treppenhaus Mehrfamilienhaus, Bahnhofstrasse 21',
    ort: 'im Treppenhaus an der Bahnhofstrasse 21',
    positionen: [
      { haupt: true, art: 'flaeche', ansatz: 19.5, kurz: 'Treppenhaus, zwei Anstriche', text: 'Wände und Untersichten streichen', detail: 'Zwei Anstriche mit strapazierfähiger Farbe' },
      { art: 'pauschal', betrag: 360, kurz: 'Rollgerüst Treppenhaus', text: 'Rollgerüst', detail: 'Für Podeste und Treppenauge' },
      { art: 'flaeche', ansatz: 3.8, kurz: 'Material Treppenhaus', text: 'Material', detail: 'Abwaschbare Wandfarbe, Abdeckmaterial' },
      { art: 'pauschal', betrag: 90, kurz: 'Anfahrt in Musterwil', text: 'Anfahrt und Baustelleneinrichtung' },
    ],
    zusatz: ', Termin nach Absprache',
    nicht: 'Türen, Geländer und Handlauf',
    bauseits: 'Podeste ohne Schuhe und Pflanzen, Strom und Wasser',
    schritte: ['Sie nennen uns die Fläche, oder wir messen', 'Sie erhalten die verbindliche Offerte'],
    termin: { art: 'frist', vorlaufTage: 14, fristTage: 60 },
    kalender: [
      [0, 0, 1, 'Lager'], [1, 2, 3, 'Dorfweg 4'], [2, 4, 1, 'Schulung'],
      [3, 0, 5, 'Kirchweg 9'], [5, 1, 2, 'Schulhaus'],
    ],
  },
];
