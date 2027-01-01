# Persönliche Website von Marius König

Statische Seite ohne Framework und ohne Build-Schritt. Alles, was der Browser braucht, liegt in diesem Ordner.

## Aufbau

| Pfad | Inhalt |
|---|---|
| `index.html` | Die ganze Seite: HTML, CSS und JavaScript in einer Datei |
| `fonts/` | Schriften als WOFF2, alle unter SIL Open Font License |
| `img/` | Logos, App-Screenshots und Handy-Bilder der Projekte |
| `404.html` | Seite für falsche Adressen |
| `.nojekyll` | Sagt GitHub Pages, dass nichts umgewandelt werden soll |
| `CNAME` | Die eigene Domain für GitHub Pages (eine Zeile: `marius-koenig.ch`) |

## Wie die Seite funktioniert

- **Ein Design («Welt») mit Tag und Nacht:** `data-skin="welt"` am `<html>`. Der Knopf «Nacht» im Einstieg setzt zusätzlich `data-night` (gemerkt in `localStorage` unter `mk.night`): Die Seite wechselt auf dunkle Farben, die Stadt dunkelt ab und schaltet ihre Lichter ein. Die fünf früheren Designs (Raster, Dossier, Bauplan, Konsole, Plakat) stehen noch als CSS in der Datei, sind aber nicht mehr wählbar (`SKINS` im Skript).
- **Deutsch und Englisch:** Jeder Text steht doppelt da, mit `lang="de"` und `lang="en"`. Sichtbar ist nur die gewählte Sprache.
- **Projekt-Bühne:** Jedes Projekt ist ein `<section class="pp">`. In der Übersicht ist es durch ein Vieleck beschnitten (Shard). Die Funktion `layoutStage()` im Skript rechnet die Form um Text und Motiv herum. Beim Klick wächst das Vieleck auf Vollbild, Logo und Handys fliegen an ihren Platz.
- **Übergabe an die Projekt-Website:** Die Links auf party-up.ch und sortup.ch zeigen zuerst den ersten Bildschirm der Zielseite (gleiche Masse und Schriften), dann wird weitergeleitet. Ändert sich das Layout dort, müssen die Blöcke `.pu-*` und `.su-*` nachgezogen werden.
- **Adressen:** `#partyup`, `#sortup`, `#homelab`, `#mariusos`, `#mypocketfactory` und `#exponential-power` öffnen das jeweilige Projekt direkt.
- **Verweise zwischen Projekten:** Ein Link mit `data-goto="<id>"` springt direkt in ein Projekt, auch aus einem anderen Projekt oder aus der Skill-Tabelle (`jump` im Skript). Die Zurück-Taste geht Projekt für Projekt zurück, «Übersicht» führt in einem Schritt an die Stelle, von der man kam. Mit `data-pick="<maschine>"` zeigt das Homelab gleich die passende Maschine. Am Ende jeder Projektseite steht der Block «Verwandte Projekte» (`.pxl`): `data-kind="link"` für eine technische Verbindung, `data-kind="tech"` für gleiche Technik. Dort steht nur, was es wirklich gibt.

## Ein Projekt ändern oder ergänzen

1. In `index.html` den Block `<section class="pp pp-…">` des Projekts suchen. Oben steht der Inhalt der Fläche (`.s-info`), darunter der Kopf der Projektseite (`.h-layer`) und der Inhalt (`.pp-body`).
2. Für ein neues Projekt einen Block kopieren, `id` und `data-p` anpassen und den Namen im Skript in die Liste `PROJECTS` eintragen. Die Bühne verteilt die Flächen selbst.

## Veröffentlichen mit GitHub Pages

1. Diesen Ordner als Inhalt eines öffentlichen Repos pushen (Dateien liegen im Wurzelverzeichnis).
2. Im Repo unter Settings, Pages als Quelle den Branch `main` und den Ordner `/ (root)` wählen.
3. Bei «Custom domain» die Domain eintragen. GitHub legt die Datei `CNAME` an, falls sie fehlt.
4. Beim Domain-Anbieter die DNS-Einträge setzen (Stand Dezember 2026, laut GitHub-Dokumentation):
   - A-Einträge für die Hauptdomain: `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153`
   - AAAA-Einträge (optional, IPv6): `2606:50c0:8000::153`, `2606:50c0:8001::153`, `2606:50c0:8002::153`, `2606:50c0:8003::153`
   - CNAME für `www` auf `<github-name>.github.io`
5. Warten, bis das Zertifikat ausgestellt ist, dann «Enforce HTTPS» einschalten.

Quelle: https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/managing-a-custom-domain-for-your-github-pages-site

## Suchmaschinen und Link-Vorschau

- Titel, Beschreibung, `canonical`, Open-Graph-Angaben und die strukturierten Daten (JSON-LD: WebSite, ProfilePage, Person) stehen im `<head>` von `index.html`.
- `img/og.png` (1200 × 630) ist das Bild für Link-Vorschauen. Wer es ändert, sollte den Dateinamen behalten oder die Adresse in `og:image` anpassen.
- `robots.txt` und `sitemap.xml` liegen im Hauptverzeichnis. In der Sitemap steht nur die Startseite, weil die Projektseiten über `#name` auf derselben Adresse liegen. Nach grösseren Änderungen `lastmod` nachziehen.
- `CNAME` enthält die Domain für GitHub Pages und muss im Repo bleiben.

## MyPocketFactory

- `img/mpf-atlas.webp` enthält die Maschinen und Items für die gezeichnete Fabrik, `img/mpf-icons.webp` die Icons im Text. Beide sind aus den Icons des Spiels erzeugt (192 px, aus den 3D-Modellen gerendert).
- Die Fabrik ist in `index.html` im Skript unter «MyPocketFactory» beschrieben: `MPF.tiles` (was auf welchem Feld steht) und `MPF.flows` (welche Ware wohin läuft, mit Takt und Preis aus den Rezepten des Spiels).

## Homelab und MariusOS

- **Homelab** ist eine Tour in neun Kapiteln. Jedes Kapitel ist ein Block `.lb-step` mit Angaben zur Kamera (`data-cam`: welcher Ausschnitt des Bodens) und zu den hervorgehobenen Maschinen (`data-hl`). Die Kamera fährt zum Ausschnitt des Kapitels und bleibt dort stehen, bis weitergescrollt wird. Für schmale Bildschirme kann ein Kapitel einen eigenen Ausschnitt haben (`data-cam-n`). Der Blickwinkel ist in der ganzen Tour derselbe (`LABV` im Skript): Der Raum bleibt auf seiner Fläche liegen, die Kamera wechselt nur Ort und Nähe. Eigene Blickwinkel je Kapitel gibt es bewusst nicht mehr, sie liessen den ganzen Raum beim Wechsel drehen und kippen. Mausrad und Pfeiltasten springen von Kapitel zu Kapitel (`chapterSnap` im Skript). Auf dem Handy führt ein Wisch genau ein Kapitel weiter oder zurück, egal wie kräftig: Die Tour übernimmt die Geste, die Seite folgt dem Finger bis höchstens zum nächsten Rastpunkt und fährt beim Loslassen hin. Hinter der Tour scrollt die Seite normal. Maschinen und Kabel stehen im Skript unter `LAB`. Die Modelle der Maschinen stehen unter `LABM`: Jedes besteht aus wenigen Körpern (Quader, Keil, Zylinder) mit Aufdrucken und wird ohne Bilddateien gezeichnet. Der Lageplan unten rechts und das Ausweichen der Etiketten und Textblöcke stecken in derselben Zeichenfunktion.
- **MariusOS** ist ein nachgebauter Bildschirm mit erfundenen Daten (`#mo-os`). Die sechs Kapitel schalten über `data-ch`: Start, Handy, Auftrag, Autopilot, Agenten, Themes. Im Skript unter «MariusOS-Demo» stehen die Modulleiste (was im echten System läuft und was hier nachgebaut ist), das Handy mit Bubble (Eingabe geht zum Operator, die Meldung kommt zurück) und der Entwicklungsauftrag, dessen erste Fassung der Prüfer ablehnt (mit Journal und Autopilot-Schalter). Nichts davon spricht mit einem echten System.

## Die Welt (Startseite)

Die Startseite ist eine kleine Stadt. Sie füllt das Fenster, jedes Gebäude ist ein Projekt, in der Werkstatt steht das Angebot. Marius läuft als Figur herum, seine Katze Noxi lässt sich streicheln.

- **Die Seite ist die Welt.** Auf breiten Bildschirmen liegt die Kopfzeile über der Stadt und die Seite scrollt nicht. Was sonst auf einer Startseite steht (Profil, Angebot, weitere Arbeiten, Skills, Kontakt, Fusszeile), liegt im **Blatt** (`#blatt`), das sich über die Stadt legt. Ohne JavaScript stehen diese Abschnitte wie gewohnt unter der Welt.
- **Das Blatt** öffnet sich über die Navigation, über den Steckbrief von Marius und am gelben Briefkasten. Jeder Abschnitt hat seine Adresse (`#profil`, `#angebot`, `#mehr`, `#skills`, `#links`): Ein Direktlink öffnet das Blatt an der Stelle, Zurück, Esc, der Knopf oben rechts oder ein Klick daneben schliesst es. Ein Projektverweis im Blatt öffnet das Projekt, beim Schliessen steht man wieder im Blatt.
- **Was wofür steht:** Nachtclub = PartyUp, Kartenladen = SortUp (davor steht Hortli), Rechenzentrum = Homelab, Kommandozentrale = MariusOS, Spielhalle mit zwei Eingängen = MyPocketFactory und Exponential Power, Casino = Casino-Datenbank, Unfallstelle = Unfälle in New York City (beide am Campus, siehe unten). Die Werkstatt mit dem Sheddach ist das Angebot (kein Projekt: Sie öffnet den Abschnitt `#angebot` im Blatt). Der gelbe Briefkasten führt zum Kontakt. Laternen, Bäume, Teich und die Gäste vor dem Club sind Kulisse.
- **Marius** geht auf den Gassen von Ort zu Ort und tut dort etwas Passendes: tanzt vor dem Club, winkt Hortli, prüft am Rechenzentrum etwas am Handy, spielt am Automaten, überlegt vor dem Tor der Werkstatt. Zeiger oder Tastaturfokus halten ihn an (er winkt), ein Klick öffnet den Steckbrief mit Verweisen ins Blatt.
- **Noxi** streift herum, sitzt, putzt sich, schläft, streckt sich und läuft Marius manchmal nach. Klick oder Tipp streichelt sie und öffnet ihre Karte. Dort streichelt auch der Knopf, ein Tipp auf die Nahaufnahme oder ein Darüberstreichen. Sechs Reaktionen wechseln sich zufällig ab (nie dieselbe zweimal hintereinander), dazu ein paar besondere: aufwecken, Nasenstups, Bauchfalle (dann rennt sie kurz weg), das zehnte Mal. Ab und zu legt sie sich Marius in den Weg. Er wartet, über ihr steht «Streicheln hilft». Streichelt sie niemand, tut er es nach ein paar Sekunden selbst. Der Zähler steht in `localStorage` unter `mk.noxi` und verlässt den Browser nicht.
- **Leben und Licht:** Equalizer am Club, Lüfter auf dem Rechenzentrum, Warnlicht und umlaufender Ring der Kommandozentrale, Rauch über der Fabrik, Lauflicht über die Balken von Exponential Power, Schimmer auf der Karte des Ladens, Ringe im Teich, Wolkenschatten. Nichts davon zeigt echte Werte. Nachts wird das Bild abgedunkelt und die Stadt ein zweites Mal ganz in Schwarz gezeichnet, nur Leuchtendes in Farbe: So verdecken Gebäude das Licht hinter ihnen richtig. Dieses Lichtbild wird addiert, samt weichem Schein. Kommt ein Gerät damit nicht nach (von 90 Bildern in Folge brauchen 40 länger als 25 ms), rechnet es das Lichtbild für den Rest des Besuchs kleiner: Die Lichter werden etwas weicher, die Stadt bleibt scharf (`LIFE.pace`).
- **Auftakt:** Beim Aufruf setzt sich die Stadt einmal zusammen (Platten, dann Gebäude von hinten nach vorn, zuletzt Schilder). Nachts gehen die Lichter erst an, wenn die Gebäude stehen.
- **Nacht ist der Normalfall.** Die Seite startet im Nachtmodus. Der Knopf «Nacht» im Einstieg schaltet auf Tag, die Wahl bleibt im Browser gespeichert (`mk.night`: `0` für Tag, `1` für Nacht).
- **Projekte als Liste:** Der Knopf im Einstieg zeigt statt der Stadt die Flächen von früher (Adresse `#liste`). «Welt» führt zurück.
- **Karte am Rechner:** Ein Klick auf mich oder Noxi hält die Karte offen, bis sie geschlossen wird. Sonst wechselt sie erst, wenn die Maus kurz auf einem Gebäude ruht (`RUHE`, 130 ms), und nicht, solange sich die Maus auf die Karte zubewegt (`zurKarte`). Beides steht im Skript bei `setHover`.
- **Bedienung am Rechner:** Zeiger oder Tastaturfokus zeigt die Karte zum Ort, ein Klick fährt die Kamera ans Gebäude und öffnet die Projektseite. «Übersicht», Esc oder Zurück führen in die Stadt zurück. Das Mausrad zoomt (solange die Seite nicht scrollt, sonst mit Strg), Ziehen verschiebt.
- **Handy und schmale Fenster (unter 720 Pixel Breite):** Einstieg und Stadt füllen zusammen den Bildschirm. Die Stadt steht in zwei Spalten und vier Reihen (vorn die Werkstatt neben einem kleinen Park) und lässt sich drehen: seitlich wischen dreht, zwei Finger zoomen. Bis zum ersten Tipp kreist sie leicht. Ein Tipp wählt aus: Die Kamera holt das Gebäude oder die Figur ins obere Drittel, die Karte legt sich unten über die Stadt, der Knopf darin öffnet. Es zählt, wo der Finger aufsetzt, auch wenn ein Schild daneben liegt. Die Figuren sind dort grösser gezeichnet. Steht eine hinter einem Schild, wird es durchscheinend, und der Tipp gilt der Figur. Die Karte verdeckt höchstens rund zwei Drittel der Stadt, auf kleinen Handys etwas mehr. Passt ihr Inhalt nicht hinein, lässt er sich in der Karte verschieben, die Knopfzeile bleibt unten stehen. Auf niedrigen Bildschirmen (Klasse `is-low`) zeigt der Steckbrief nur Text und Verweise, die Angaben stehen im Blatt. Unter 400 Pixel Breite fällt «Welt» aus der Kopfzeile, damit Profil, Skills und Kontakt ganz zu sehen sind (das Zeichen MK führt an denselben Ort).
- **Tablet:** breite Anordnung ohne Drehen. Zwei Finger zoomen und verschieben, ein Knopf setzt zurück.
- **Schilder:** zeigen nur den Projektnamen. Der Name des Orts («Kartenladen») steht in der Karte und bleibt im Schild für Vorlesehilfen erhalten. Marius, Noxi und der Briefkasten sind für die Tastatur eigene Knöpfe (`.xw-who`).
- **Hortli** bewegt sich in Ruhe leicht. Liegt der Zeiger auf ihm oder winkt Marius ihm, freut er sich und streckt die Holo-Karte hoch. Er gehört zum Ort SortUp.
- **Rückweg nach einem Link:** Wer in einem Projekt einen Link zur echten Website anklickt und zurückkommt, bekommt die Seite neu geladen. Der Verlaufseintrag eines Projekts merkt sich, dass er aus der Stadt heraus angelegt wurde (Feld `b`, im Kern `state.base` und `hooks.under`): «Übersicht» und Zurück führen dann trotzdem in die Stadt.
- **Nichts ist doppelt gepflegt:** Die Kurzbeschreibung in der Karte kommt aus der Fläche des Projekts (`.s-pitch`), die Verbindungen aus «Verwandte Projekte» (`.pxl`). Als Bogen gezeichnet ist nur die technische Verbindung.
- **Ohne Bewegung** (Systemeinstellung «Bewegung reduzieren») stehen Stadt und Figuren still, es gibt keinen Auftakt und keine Kamerafahrt. Alles bleibt bedienbar: Steckbrief, Streicheln, Blatt, Tag und Nacht.
- **Wo es im Code steht:** Styles im Block `<style id="xw-css">`, Markup im Abschnitt `#welt` (Rahmen `#xw`, Karten `#xw-card`) und im Blatt `#blatt`. Im Skript beginnt die Stadt beim Kommentar «Explore my world». Darin liegen die Abschnitte «Das Blatt», «Leben und Licht der Welt» und «Figuren der Welt». Die Gebäude sind Modelle `M.club`, `M.shop`, `M.dc`, `M.cc`, `M.arcA`, `M.arcB` aus denselben Körpern wie die Maschinen im Homelab, der Stadtplan steht in `PL`. Der Blick ist ein Winkel um die Hochachse: `VW` (breit, fest bei 45 Grad) und `VN` (schmal, drehbar). Marius zeichnet `drawM`, Noxi `drawN`, beide in «Figuren der Welt». Ihre Wege liegen auf den Gassen zwischen den Grundstücken (`way`, `go`), kein Weg führt durch einen Körper.
- **Ein Gebäude ergänzen:** ein Modell in `M` anlegen, eine Zeile in `PL` mit der Kennung des Projekts und seinem Grundstück, ein Knopf `.xw-pin` mit `data-xw="<kennung>"` im Markup. Mehr braucht es nicht, sofern das Projekt schon eine Projektseite hat. Was nachts leuchten soll, bekommt am Aufdruck `on: 1` oder eine eigene Leuchtfarbe `em: '#…'`.
- **Die Figur austauschen:** Die Figur von Marius ist gezeichnet, kein Bild. Wer ein eigenes Porträt will, ersetzt die beiden kleinen Zeichenflächen (`.xw-face` im Steckbrief, `.blatt-face` im Blatt) durch ein `<img>`.

## Führung

Ein geführter Rundgang wie in einem Story-Game: Die Figur läuft voraus, Noxi läuft mit, die Kamera folgt, unten steht das Dialogfeld.

- **Start:** Einladung in der Karte unten links beim ersten Besuch, danach über den Steckbrief (Klick auf die Figur), über die Karte «So geht’s» oder direkt mit der Adresse `marius-koenig.ch/#tour`. Dass die Einladung erledigt ist, steht im Browser unter `mk.tour`.
- **Bedienung:** Knöpfe, Pfeiltasten, Wischen im Dialogfeld, Balken antippen (springt zum Halt), Esc oder «Tour beenden». Ein Projekt, das aus der Führung heraus geöffnet wird, führt beim Schliessen an dieselbe Stelle zurück. Die Fähre beendet die Führung.
- **Texte ändern:** In `index.html` nach `const HALTE` suchen. Jeder Halt hat eine oder mehrere Seiten mit `de` und `en`. Eine Seite löschen heisst: ihre Zeile `{ … }` löschen, Leiste und Zähler ziehen nach.
- **Wo es im Code steht:** Styles ab dem Kommentar «Führung» in `<style id="xw-css">`, Markup in `#xw-lad` (Einladung) und `#tr` (Dialogfeld), Ablauf im Abschnitt «Führung» im Skript, die Figuren dazu in `FIG.fuehr`.

## Campus-Ecke (Studium)

Der Campus liegt jenseits eines Flusses, getrennt von den eigenen Projekten: breit als vierte Spalte rechts, auf dem Handy als zwei Reihen vorn. Seine Grundstücke sind Rasen statt Sand. Hinüber führt eine Brücke, die Strasse mit gelber Mittellinie läuft über sie weiter zur Unfallstelle. Die Figuren wechseln das Ufer nur über die Brücke (`river` in `srcx/explore.js`, Wegnetz in `srcx/world.js`).

- **Uni-Gebäude («Studium»):** eigener Entwurf mit Portal und Doktorhut, kein Nachbau und kein Logo der Universität. Kein Projekt: Der Ort öffnet den Abschnitt `#profil` im Blatt.
- **Casino («Casino-Datenbank», Adresse `#casino`):** Gruppenprojekt aus dem Kurs Datenbanken. Die Seite steht in `src/24-casino.html`, ihr Skript in `srcx/studium.js`. Alle Ergebnistabellen stammen aus den Testdaten des Projekts (erfundene Namen und Beträge). Der Ablauf «Zwei Kassen» ist nachgestellt und fragt keine Datenbank ab.
- **Unfallstelle («NYC-Unfälle», Adresse `#nyc`):** Gruppenprojekt aus dem Kurs Statistik für Data Science. Die Seite steht in `src/25-nyc.html`, ihr Skript in `srcx/nyc.js`. Die Zahlen für Karte und Kalender schreibt `srcx/make_nyc.py` aus den Auswertungen des Projekts (`srcx/nyc-data/`) nach `srcx/nyc-daten.js`. Quelle der Unfalldaten ist NYC Open Data, die Wetterdaten stammen von Open-Meteo (CC BY 4.0).
- **Nicht auf der Seite:** Namen der Teammitglieder, Unterlagen der Hochschule, Zugangsdaten und Adressen des Servers. Beide Repositorys gehören dem Team und sind nicht verlinkt.
- **Modelle der drei Orte:** `srcx/campus.js` (wird von `srcx/explore.py` in die Stadt eingesetzt). Die Tafel an der Unfallstelle zeigt die echten Mittelwerte pro Wochentag.
- **Anordnung:** Mit dem Campus ist die Stadt grösser. Reicht der Platz neben dem Einstieg nicht (Tablet hochkant, 1024 × 768), steht der Einstieg als Block über der Stadt. `size()` misst dabei immer in dem Zustand, den es gerade prüft. `test/citystable.py` prüft über viele Fenstergrössen, dass die Anordnung nicht hin und her springt.
- **Schilder antippen (Handy):** Der Fokus, der beim Antippen entsteht, zeigt keine Karte. Sonst legt sich die Karte über die Schilder der vordersten Reihen (Campus), das Loslassen trifft die Karte und der Tipp geht verloren. `test/campus.py` tippt dafür auf dem Handy mitten auf die drei Schilder. Die Figuren starten auf dem Handy an der letzten Kreuzung vor der Brücke, weil dort beim Laden kein Schild hinter ihnen verblasst.

## Angebot (Werkstatt)

Besucher können über die Seite ein Projekt anfragen. Dazu gehören vier Stellen:

- **Abschnitt `#angebot` im Blatt:** drei Leistungen mit Projekten als Beleg (Websites und Landingpages, Apps für iOS und Android, Automationen und Skripte), ein offenes Feld «Etwas anderes?», der Ablauf in drei Schritten und der Knopf «Projekt anfragen». Quelle: Teil `@angebot` in `srcx/explore.html`, Stil ab «Angebot» in `srcx/explore.css`.
- **Knopf «Projekt anfragen»:** öffnet das E-Mail-Programm mit einer Vorlage (Betreff und Stichworte) an `kontakt@marius-koenig.ch` (deutsch) oder `contact@marius-koenig.ch` (englisch). Die Vorlage steht je Sprache im `href` des Knopfs (URL-kodiert). Daneben «Adresse kopieren». Es gibt kein Formular.
- **Werkstatt in der Stadt:** Modell `M.work`, Zeile `angebot` in `PL` mit `sheet: 'angebot'`. Ein Ort mit `sheet` hat keine Projektseite: Seine Karte nimmt den Text aus `[data-xw-pitch]` und öffnet den genannten Abschnitt im Blatt.
- **Einstieg und Navigation:** Knopf «Projekt anfragen» beim Namen, Eintrag «Angebot» in der Kopfzeile und im Blatt. Auf schmalen Handys zeigt die Kopfzeile Profil, Angebot und Kontakt, unter 344 Pixel nur Angebot und Kontakt.

**Die Adresse muss funktionieren, bevor die Seite live geht.** Beide Adressen stehen auch im Abschnitt Kontakt und im Profil. Ändert sie sich, an allen Stellen ersetzen (Suche nach `kontakt@` und `contact@`).

**Preise** stehen keine auf der Seite. Für spätere Preisklassen je Leistung eine Zeile `<p class="ag-price">` in das jeweilige `<li class="ag-item">` setzen (Deutsch und Englisch), der Stil dafür ist vorhanden.

## Besuche zählen

`zaehler.js` lädt Umami Cloud (Auswertung auf cloud.umami.is). Gezählt wird nur auf marius-koenig.ch, ohne Cookies, und nicht in den Demos, die der Vorführraum einbettet.

- **Aufrufe:** Jedes Projekt und jeder Abschnitt (`/#partyup`, `/#angebot`, `/#hafen/<demo>`) zählt pro Aufruf der Seite einmal.
- **Klicks:** «E-Mail geklickt», «Adresse kopiert», «Link nach aussen».
- **Führung:** «Führung: Einladung gezeigt», «weggeklickt», «gestartet» (`von`: Einladung, Steckbrief, Karte, Link), «Seite» (jede Seite, die mindestens eine Sekunde stand), «Projekt geöffnet» und am Schluss «beendet» mit `wie` (fertig, Tour beenden, Fähre, Seite geschlossen, Seite verlassen aus Projekt, anderer Bereich), `seite`, `gelesen`, `gesprungen` und `sekunden`.
- **Herkunft:** Links mit `?utm_source=…&utm_medium=…` verteilen. Die Angabe geht nur mit dem ersten Aufruf mit und verschwindet danach aus der Adresszeile. `marius-koenig.ch/hafen` zählt ohne eigene Angabe als `kurzlink-hafen`.
- **Eigene Besuche ausschliessen:** Fusszeile, «Datenschutz», «Meine Besuche nicht zählen» (gilt pro Browser).

Ändert sich, was gezählt wird, muss der Datenschutzhinweis in der Fusszeile nachgezogen werden.

## PartyUp

- **Kennzahlen** stehen in der Liste `.pu-kpi`, jede mit ihrem Stand. Wer eine Zahl ändert, zieht auch den Stand nach.
- **Systemkarte:** Die Bausteine sind Knöpfe (`.pm-n`), ihre Beschreibung steht in `.pm-d`. Verbindungen und Stationen stehen als JSON in `#pu-map-data`. Die Linien rechnet das Skript aus der Lage der Knöpfe.
- **Feed-Demo:** Die erfundenen Events stehen als JSON in `#pu-demo-data`. Die Gewichte im Skript sind für die Demo gewählt und nicht die der App.
- **Release-Verlauf:** Jeder Strich in `.pr` ist eine Version mit ihrer Lage auf der Zeitachse (`--x` in Prozent zwischen November 2023 und Dezember 2026). Für eine neue Version einen Strich ergänzen.

## Hafen und Angebotsinsel

- In der Stadt liegt am Fluss eine Fähre mit dem Schild «Projekte auf Anfrage». Sie fährt zur Angebotsinsel, einer zweiten Szene derselben Welt: sechs Häuser mit je einer Demo zum Ausprobieren und das Hafenbüro («Projekt anfragen»).
- **Adressen:** `#hafen` öffnet die Insel direkt, `#hafen/<demo>` dazu die Demo (`vorher-nachher`, `terminbuchung`, `tagesmenue`, `konfigurator`, `anfrage-offerte`, `lageplan-3d`).

| Pfad | Inhalt |
|---|---|
| `demos/` | Die sechs Demos, je ein eigener Ordner mit `index.html`. Die Insel zeigt sie im Vorführraum |
| `hafen/` | Kurze Adresse fürs Mail an Betriebe (`marius-koenig.ch/hafen`), leitet auf `#hafen` |
| `auftraege/` | Frühere kurze Adressen, leiten auf die Insel oder direkt zu einer Demo |
