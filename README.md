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
| `CNAME` | Die eigene Domain (eine Zeile, zum Beispiel `example.ch`) |

## Wie die Seite funktioniert

- **Fünf Designs** (Raster, Dossier, Bauplan, Konsole, Plakat) teilen sich dasselbe HTML. Das Attribut `data-skin` am `<html>` wählt eines aus. Der Umschalter unten ist zum Aussuchen gedacht. Wer sich entschieden hat, setzt den Wert fest und löscht den Block `.dock`.
- **Deutsch und Englisch:** Jeder Text steht doppelt da, mit `lang="de"` und `lang="en"`. Sichtbar ist nur die gewählte Sprache.
- **Projekt-Bühne:** Jedes Projekt ist ein `<section class="pp">`. In der Übersicht ist es durch ein Vieleck beschnitten (Shard). Die Funktion `layoutStage()` im Skript rechnet die Form um Text und Motiv herum. Beim Klick wächst das Vieleck auf Vollbild, Logo und Handys fliegen an ihren Platz.
- **Übergabe an die Projekt-Website:** Die Links auf party-up.ch und sortup.ch zeigen zuerst den ersten Bildschirm der Zielseite (gleiche Masse und Schriften), dann wird weitergeleitet. Ändert sich das Layout dort, müssen die Blöcke `.pu-*` und `.su-*` nachgezogen werden.
- **Adressen:** `#partyup`, `#sortup`, `#mariusos`, `#homelab`, `#mypocketfactory` und `#exponential-power` öffnen das jeweilige Projekt direkt.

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

## Vor dem Livegang prüfen

- Stimmen LinkedIn- und GitHub-Adresse im Abschnitt «Kontakt und Links»?
- Sind die Angaben zu Digitec Galaxus so in Ordnung für eine öffentliche Seite?
- Sobald die Domain feststeht: in `index.html` im `<head>` `og:url`, `og:image` und `<link rel="canonical">` mit der vollen Adresse ergänzen.

## Suchmaschinen und Link-Vorschau

- Titel, Beschreibung, `canonical`, Open-Graph-Angaben und die strukturierten Daten (JSON-LD: WebSite, ProfilePage, Person) stehen im `<head>` von `index.html`.
- `img/og.png` (1200 × 630) ist das Bild für Link-Vorschauen. Wer es ändert, sollte den Dateinamen behalten oder die Adresse in `og:image` anpassen.
- `robots.txt` und `sitemap.xml` liegen im Hauptverzeichnis. In der Sitemap steht nur die Startseite, weil die Projektseiten über `#name` auf derselben Adresse liegen. Nach grösseren Änderungen `lastmod` nachziehen.
- `CNAME` enthält die Domain für GitHub Pages und muss im Repo bleiben.

## MyPocketFactory

- `img/mpf-atlas.webp` enthält die Maschinen und Items für die gezeichnete Fabrik, `img/mpf-icons.webp` die Icons im Text. Beide sind aus den Icons des Spiels erzeugt (192 px, aus den 3D-Modellen gerendert).
- Die Fabrik ist in `index.html` im Skript unter «MyPocketFactory» beschrieben: `MPF.tiles` (was auf welchem Feld steht) und `MPF.flows` (welche Ware wohin läuft, mit Takt und Preis aus den Rezepten des Spiels).

## Homelab und MariusOS

- **Homelab** ist eine Tour in neun Kapiteln. Jedes Kapitel ist ein Block `.lb-step` mit Angaben zur Kamera (`data-cam`, `data-view`) und zu den hervorgehobenen Maschinen (`data-hl`). Mausrad und Pfeiltasten springen von Kapitel zu Kapitel (`chapterSnap` im Skript). Maschinen und Kabel stehen im Skript unter `LAB`.
- **MariusOS** ist ein nachgebauter Bildschirm mit erfundenen Daten (`#mo-os`). Die sechs Kapitel schalten über `data-ch`. Der Entwicklungsauftrag samt Autopilot-Schalter steht im Skript unter «MariusOS-Demo».

## PartyUp

- **Kennzahlen** stehen in der Liste `.pu-kpi`, jede mit ihrem Stand. Wer eine Zahl ändert, zieht auch den Stand nach.
- **Systemkarte:** Die Bausteine sind Knöpfe (`.pm-n`, Status über `data-s`), ihre Beschreibung steht in `.pm-d`. Verbindungen und Stationen stehen als JSON in `#pu-map-data`. Die Linien rechnet das Skript aus der Lage der Knöpfe.
- **Feed-Demo:** Die erfundenen Events stehen als JSON in `#pu-demo-data`. Die Gewichte im Skript sind für die Demo gewählt und nicht die der App.
- **Release-Verlauf:** Jeder Strich in `.pr` ist eine Version mit ihrer Lage auf der Zeitachse (`--x` in Prozent zwischen November 2023 und Dezember 2026). Für eine neue Version einen Strich ergänzen.
