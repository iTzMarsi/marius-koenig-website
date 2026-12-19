# Persönliche Website von Marius König

Statische Seite ohne Framework und ohne Build-Schritt. Alles, was der Browser braucht, liegt in diesem Ordner.

## Aufbau

| Pfad | Inhalt |
|---|---|
| `index.html` | Die ganze Seite: HTML, CSS und JavaScript in einer Datei |
| `fonts/` | Schriften als WOFF2, alle unter SIL Open Font License |
| `img/` | Logos, App-Screenshots und Handy-Bilder der Projekte |
| `cv/` | Lebenslauf, Deutsch und Englisch: je ein PDF und zwei Seitenbilder für die Ansicht `#cv` |
| `404.html` | Seite für falsche Adressen |
| `.nojekyll` | Sagt GitHub Pages, dass nichts umgewandelt werden soll |
| `CNAME` | Die eigene Domain für GitHub Pages (eine Zeile: `marius-koenig.ch`) |

## Wie die Seite funktioniert

- **Fünf Designs** (Raster, Dossier, Bauplan, Konsole, Plakat) teilen sich dasselbe HTML. Das Attribut `data-skin` am `<html>` wählt eines aus. Der Umschalter unten ist zum Aussuchen gedacht. Wer sich entschieden hat, setzt den Wert fest und löscht den Block `.dock`.
- **Deutsch und Englisch:** Jeder Text steht doppelt da, mit `lang="de"` und `lang="en"`. Sichtbar ist nur die gewählte Sprache.
- **Projekt-Bühne:** Jedes Projekt ist ein `<section class="pp">`. In der Übersicht ist es durch ein Vieleck beschnitten (Shard). Die Funktion `layoutStage()` im Skript rechnet die Form um Text und Motiv herum. Beim Klick wächst das Vieleck auf Vollbild, Logo und Handys fliegen an ihren Platz.
- **Übergabe an die Projekt-Website:** Die Links auf party-up.ch und sortup.ch zeigen zuerst den ersten Bildschirm der Zielseite (gleiche Masse und Schriften), dann wird weitergeleitet. Ändert sich das Layout dort, müssen die Blöcke `.pu-*` und `.su-*` nachgezogen werden.
- **Adressen:** `#partyup`, `#sortup`, `#homelab`, `#mariusos`, `#mypocketfactory` und `#exponential-power` öffnen das jeweilige Projekt direkt.
- **Lebenslauf:** `#cv` zeigt meinen Lebenslauf so, wie er im PDF steht: beide Seiten als Bild, in der gewählten Sprache (Block `<section id="cv">` am Ende von `index.html`). Die Ansicht ist vom gewählten Design unabhängig und hat keine Animation. Die Bilder laden erst beim Öffnen.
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

## Lebenslauf

- In `cv/` liegen meine eigenen Lebensläufe: `Marius_Koenig_CV_DE.pdf` und `Marius_Koenig_CV_EN.pdf`, je zwei Seiten.
- Die Ansicht `#cv` zeigt genau diese Seiten, als Bilder: `Marius_Koenig_CV_DE-1.webp`, `-2.webp` und dasselbe mit `EN`. Der Knopf «PDF» lädt die Datei der gewählten Sprache. Eine eigene Kurzfassung gibt es nicht mehr.
- **Drucken:** Der Knopf «Drucken» druckt das PDF selbst, in der gewählten Sprache, ohne dass man es erst herunterladen muss. Das geht, wo der Browser PDFs selbst anzeigt (Chrome, Edge und Firefox am Rechner): Die Datei lädt unsichtbar und wird von dort gedruckt. Überall sonst, vor allem auf Handys und in Safari, druckt die Ansicht ihre zwei Seitenbilder randlos auf A4. Beide Knöpfe stehen oben in der Leiste und nochmals unter den Seiten.
- Es ist die öffentliche Fassung: Statt der Handynummer steht «Telefon auf Anfrage» (englisch «Phone on request»). Sonst ist alles unverändert, auch das Foto. Die Fassung mit Nummer geht nur mit einer Bewerbung raus und gehört nicht in dieses Repository.
- **Neue Fassung einspielen:** den Lebenslauf ohne Nummer als PDF exportieren und die beiden PDFs unter demselben Namen ersetzen. Dazu jede Seite als Bild mit 1800 Pixeln Breite speichern (WebP, verlustfrei) und die vier Bilder unter denselben Namen ersetzen. Die Ansicht rechnet mit zwei Seiten im Format A4. Kommt eine dritte dazu, braucht es im Block `#cv` ein weiteres `<figure class="lv-page">` je Sprache.
- Die Seiten sind Bilder, Text lässt sich darin nicht markieren. Der Hinweis darunter verweist deshalb aufs PDF, und jedes Bild trägt eine Beschreibung für Vorlesehilfen.
- `robots.txt` schliesst den Ordner `cv/` für Suchmaschinen aus, also PDFs und Seitenbilder. Wer den Link hat, kann die Dateien trotzdem laden.

## Suchmaschinen und Link-Vorschau

- Titel, Beschreibung, `canonical`, Open-Graph-Angaben und die strukturierten Daten (JSON-LD: WebSite, ProfilePage, Person) stehen im `<head>` von `index.html`.
- `img/og.png` (1200 × 630) ist das Bild für Link-Vorschauen. Wer es ändert, sollte den Dateinamen behalten oder die Adresse in `og:image` anpassen.
- `robots.txt` und `sitemap.xml` liegen im Hauptverzeichnis. In der Sitemap steht nur die Startseite, weil die Projektseiten über `#name` auf derselben Adresse liegen. Nach grösseren Änderungen `lastmod` nachziehen.
- `CNAME` enthält die Domain für GitHub Pages und muss im Repo bleiben.

## MyPocketFactory

- `img/mpf-atlas.webp` enthält die Maschinen und Items für die gezeichnete Fabrik, `img/mpf-icons.webp` die Icons im Text. Beide sind aus den Icons des Spiels erzeugt (192 px, aus den 3D-Modellen gerendert).
- Die Fabrik ist in `index.html` im Skript unter «MyPocketFactory» beschrieben: `MPF.tiles` (was auf welchem Feld steht) und `MPF.flows` (welche Ware wohin läuft, mit Takt und Preis aus den Rezepten des Spiels).

## Homelab und MariusOS

- **Homelab** ist eine Tour in neun Kapiteln. Jedes Kapitel ist ein Block `.lb-step` mit Angaben zur Kamera (`data-cam`, `data-view`) und zu den hervorgehobenen Maschinen (`data-hl`). Die Kamera fährt zum Ausschnitt des Kapitels und bleibt dort stehen, bis weitergescrollt wird. Für schmale Bildschirme kann ein Kapitel einen eigenen Ausschnitt haben (`data-cam-n`, `data-view-n`). Mausrad und Pfeiltasten springen von Kapitel zu Kapitel (`chapterSnap` im Skript). Auf dem Handy führt ein Wisch genau ein Kapitel weiter oder zurück, egal wie kräftig: Die Tour übernimmt die Geste, die Seite folgt dem Finger bis höchstens zum nächsten Rastpunkt und fährt beim Loslassen hin. Hinter der Tour scrollt die Seite normal. Maschinen und Kabel stehen im Skript unter `LAB`. Die Modelle der Maschinen stehen unter `LABM`: Jedes besteht aus wenigen Körpern (Quader, Keil, Zylinder) mit Aufdrucken und wird ohne Bilddateien gezeichnet. Der Lageplan unten rechts und das Ausweichen der Etiketten und Textblöcke stecken in derselben Zeichenfunktion.
- **MariusOS** ist ein nachgebauter Bildschirm mit erfundenen Daten (`#mo-os`). Die sechs Kapitel schalten über `data-ch`: Start, Handy, Auftrag, Autopilot, Agenten, Themes. Im Skript unter «MariusOS-Demo» stehen die Modulleiste (was im echten System läuft und was hier nachgebaut ist), das Handy mit Bubble (Eingabe geht zum Operator, die Meldung kommt zurück) und der Entwicklungsauftrag, dessen erste Fassung der Prüfer ablehnt (mit Journal und Autopilot-Schalter). Nichts davon spricht mit einem echten System.

## Explore my world (Testversion)

Eine zweite Ansicht des Abschnitts «Projekte»: dieselben sechs Projekte als kleine Stadt. Sie ist freiwillig, die klassische Ansicht bleibt der Standard.

- **Einschalten:** Umschalter «Klassisch | Explore» im Kopf des Abschnitts, Knopf «Explore my world» im Einstieg oder die Adresse `#explore`. Die Zurück-Taste führt wieder zur klassischen Ansicht.
- **Was wofür steht:** Nachtclub = PartyUp, Kartenladen = SortUp (davor steht Hortli), Rechenzentrum = Homelab, Kommandozentrale = MariusOS, Spielhalle mit zwei Eingängen = MyPocketFactory und Exponential Power. Das gestrichelte Grundstück ist frei für ein nächstes Projekt.
- **Schilder:** zeigen nur den Projektnamen. Der Name des Orts («Kartenladen») steht in der Karte über dem Projektnamen und bleibt im Schild für Vorlesehilfen erhalten (unsichtbar, nicht entfernt).
- **Hortli:** bewegt sich in Ruhe leicht (atmet, wippt mit dem Kopf, wedelt, die Karte schimmert). Liegt der Zeiger auf ihm, freut er sich: Er hüpft und streckt die Holo-Karte über den Kopf, bis der Zeiger weggeht. Dasselbe für knapp drei Sekunden, wenn SortUp angetippt wird oder das SortUp-Schild den Tastaturfokus bekommt. Er gehört zum Ort SortUp: Der Zeiger auf ihm zeigt die Karte von SortUp, ein Klick öffnet SortUp.
- **Bedienung:** Zeiger oder Tastaturfokus zeigt die Karte zum Ort, ein Klick fährt die Kamera ans Gebäude und öffnet die bestehende Projektseite. «Übersicht», Esc oder Zurück führen in die Stadt zurück, an dieselbe Stelle. Zoomen mit den Knöpfen oder mit Strg und Mausrad, verschieben durch Ziehen. Auf dem Handy wählt das erste Tippen aus, der Knopf in der Karte öffnet. Dort zählt, wo der Finger aufsetzt: Browser ziehen einen Tipp knapp neben ein Schild sonst auf das Schild, auch wenn der Finger auf einem anderen Gebäude lag.
- **Handy und schmale Fenster (unter 720 Pixel Breite):** Die Stadt steht in zwei Spalten und drei Reihen und lässt sich drehen. Seitlich wischen dreht sie, hoch und runter wischen scrollt die Seite, zwei Finger zoomen und verschieben. Im schmalen Fenster am Rechner dreht Ziehen mit der Maus, Strg und Mausrad zoomen. Bis zum ersten Klick oder Tipp kreist die Stadt leicht hin und her, damit man sieht, dass sie sich drehen lässt. Sobald die Ansicht verstellt ist, erscheint unten rechts ein Knopf, der sie zurücksetzt. Gedreht wird nur so weit, wie die Gebäude ihre gestalteten Seiten zeigen (rund 80 Grad).
- **Tablet:** Dort gilt die breite Anordnung ohne Drehen. Zwei Finger zoomen und verschieben, derselbe Knopf setzt zurück.
- **Rückweg nach einem Link:** Wer in einem Projekt einen Link zur echten Website anklickt und zurückkommt, bekommt die Seite neu geladen. Damit «Übersicht» und die Zurück-Taste dann trotzdem in die Stadt führen und nicht die Schliess-Animation der klassischen Ansicht zeigen, merkt sich der Verlaufseintrag eines Projekts, dass er aus der Stadt heraus angelegt wurde (Feld `b` im Verlaufszustand, im Kern `state.base` und `hooks.under`).
- **Nichts ist doppelt gepflegt:** Die Kurzbeschreibung kommt aus der Fläche des Projekts (`.s-pitch`), die Verbindungen aus «Verwandte Projekte» (`.pxl`). Als Bogen gezeichnet ist nur die technische Verbindung. «Gleiche Technik» steht in der Karte, weil sie kein Datenweg ist.
- **Wo es im Code steht:** Styles im Block `<style id="xw-css">`, Markup im Element `#xw` (Schilder sind echte Knöpfe `.xw-pin`), Skript im Abschnitt «Explore my world». Dort sind die Gebäude Modelle `M.club`, `M.shop`, `M.dc`, `M.cc`, `M.arcA`, `M.arcB` aus denselben Körpern wie die Maschinen im Homelab, der Stadtplan steht in `PL` (Platz im Raster für breite und schmale Bildschirme). Der Blick ist ein Winkel um die Hochachse: `VW` (breit, fest bei 45 Grad) und `VN` (schmal: Grundwinkel `th`, Ausschlag des Kreisens `sway`, Bereich fürs Drehen `lo` bis `hi`, dazu Stauchung `k` und Höhenmassstab `zs`). `setView` rechnet daraus Projektion, Reihenfolge und Schatten, `turn` dreht. Hortli wird im Block `HORT` aus den Teilen des Symbols `#hortli` gezeichnet, das auch die SortUp-Seite benutzt. Ändert sich der Aufbau dieses Symbols, steht er als ruhiges Bild da, bis `HORT` angepasst ist.
- **Ein Gebäude ergänzen:** ein Modell in `M` anlegen, eine Zeile in `PL` mit der Kennung des Projekts und seinem Grundstück, ein Knopf `.xw-pin` mit `data-xw="<kennung>"` im Markup. Mehr braucht es nicht, sofern das Projekt schon eine Projektseite hat.
- **Wieder ausbauen:** die drei Stellen löschen (Style-Block, Element `#xw` samt Umschalter und Knopf im Einstieg, Skript-Abschnitt). Der Rest der Seite hängt nicht davon ab.
- Ohne Bewegung (Systemeinstellung «Bewegung reduzieren») gibt es keine Kamerafahrt und kein Kreisen, die Katze sitzt still, und Hortli steht still. Beim Zeiger hält er die Karte hoch, ohne zu hüpfen. Drehen und Zoomen von Hand gehen weiterhin.

## PartyUp

- **Kennzahlen** stehen in der Liste `.pu-kpi`, jede mit ihrem Stand. Wer eine Zahl ändert, zieht auch den Stand nach.
- **Systemkarte:** Die Bausteine sind Knöpfe (`.pm-n`), ihre Beschreibung steht in `.pm-d`. Verbindungen und Stationen stehen als JSON in `#pu-map-data`. Die Linien rechnet das Skript aus der Lage der Knöpfe.
- **Feed-Demo:** Die erfundenen Events stehen als JSON in `#pu-demo-data`. Die Gewichte im Skript sind für die Demo gewählt und nicht die der App.
- **Release-Verlauf:** Jeder Strich in `.pr` ist eine Version mit ihrer Lage auf der Zeitachse (`--x` in Prozent zwischen November 2023 und Dezember 2026). Für eine neue Version einen Strich ergänzen.
