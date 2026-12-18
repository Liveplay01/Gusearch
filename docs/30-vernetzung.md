# 30 – Vernetzung: was verbunden ist, was fehlt (2026-12-18)

Frage: Arbeiten die Funktionen zusammen wie PDF-Reader und Notizen, und wo lohnt sich eine neue Verbindung? Grundlage sind der Code und eine Web-Recherche. Die Vorschläge 1 bis 7 sind seit dem 2026-12-18 gebaut; die Tabellen „Lücken“ und „Vorschläge“ zeigen den Stand davor.

## Der Grundgedanke

Eine Notiz hängt heute an einer Seite und optional an einer **Textstelle**. Dieselbe Randnotiz kann an zwei weiteren Dingen hängen:

| Anker | Wofür | Stand |
|---|---|---|
| Textstelle | Webseite, PDF | vorhanden |
| **Bereich** (Rechteck) | Bild, Screenshot, gescanntes PDF | fehlt |
| **Zeitpunkt** | Video, Audio | fehlt |

Damit braucht es keine zweite Notiz-Funktion. Spalte, Suche, „Gesammelt“ und Export bleiben dieselben.

## Schon verbunden

| Von | Zu |
|---|---|
| Webseite, PDF | Markierung und Randnotiz |
| Notizen | Adressleiste (Anzahl), Befehlsleiste, Widget „Markierungen“, Export |
| Seite | Foto in die Notiz (aus dem Seitenpanel) |
| Zusammenfassen | Seitennotiz |
| Befehlsleiste | Tabs, Verlauf, Lesezeichen, Pins, Leseliste, Zurückgestelltes, Downloads |
| Handy | Tabs, Pins, Leseliste, Lesezeichen |
| Fokus-Timer | gesperrte Websites |

## Lücken im Code

| Lücke | Folge |
|---|---|
| Bilder öffnen sich nackt im Tab | kein Bearbeiten, keine Notiz |
| Befehl „Bildschirmfoto“ geht nur in Downloads und Zwischenablage | kein Weg zur Notiz, die Herkunft geht verloren |
| Rechtsklick auf ein Bild hat kein „Zur Notiz“ | Bild muss kopiert und eingefügt werden |
| Downloads speichern nur Name, Pfad, Zeit | die Herkunftsseite ist unbekannt |
| Notizen hängen an Adresse oder Dateipfad | **PDF mit Notizen herunterladen, verschieben oder umbenennen: die Notizen erscheinen dort nicht** |
| Aufgaben-Widget und Kästchen in Notizen sind getrennt | zwei Aufgabenlisten |
| Kalender-Widget zeigt nur Zahlen | Countdown, Zurückgestelltes und Aufgaben fehlen darin |
| Verlauf und Leseliste zeigen keine Notizen | man sieht nicht, wo man schon etwas geschrieben hat |
| REST und MCP kennen keine Notizen | eigene Skripte kommen nicht an sie heran |

## Bild-Editor: Gibt es das schon?

| Browser | Stand laut Recherche |
|---|---|
| Edge | hatte einen Bild-Editor, 2025 mit Version 137 entfernt |
| Opera | Schnappschuss-Editor mit Pfeil, Unschärfe, Markieren, Stift, Text |
| Vivaldi | Aufnahme ohne Zeichenwerkzeuge (Forum und Drittanleitungen, nicht offiziell bestätigt) |
| Firefox | PDF-Viewer mit Text, Zeichnen, Markieren, Bildern, Signatur; kein Editor für Bild-Dateien gefunden |
| Chrome | nur über Erweiterungen |

Editoren gibt es also. Einen Browser, der **Notizen an Bildstellen** hängt, habe ich in den Suchen nicht gefunden. Das wäre der eigene Teil.

## Vorschläge in empfohlener Reihenfolge

### 1. Bild-Ansicht mit Editor und Randnotizen (groß)

Technisch wie der PDF-Reader: eigene Ansicht in einer isolierten Welt, die Adresse bleibt die des Bildes. Aufbau wie dort: Notizbuch, Bild, Randnotizen.

- Werkzeuge: Zuschneiden, Pfeil, Rechteck, Stift, Text, Schwärzen. Knopf „Original“.
- Gespeichert wird immer als Kopie oder in die Zwischenablage. Das Original bleibt unverändert.
- Schwärzen als **deckende Fläche**, nicht als Unschärfe: verwischter oder verpixelter Text lässt sich teilweise zurückrechnen.
- Einstiege: Bild im Tab, Rechtsklick „Bild bearbeiten“, Meldung nach dem Bildschirmfoto, fertiger Download, Bild in einer Notiz.
- Eigener Canvas-Code statt Bibliothek. `filerobot-image-editor` braucht React 19 und steht auf einer Beta, `tui-image-editor` hängt an `fabric` 4.
- Offen: Ob der Canvas Bilder von der Festplatte exportieren darf, ist ungeprüft. Sonst liefert der Hauptprozess die Bytes.

### 2. Alles Bildhafte führt zur Notiz (klein)

„Bild zur Notiz“ im Rechtsklick, „Zur Notiz“ und „Bearbeiten“ nach dem Bildschirmfoto, jeweils mit Herkunftsseite.

### 3. Notizen folgen der Datei (mittel)

Downloads merken sich die Herkunftsseite. Notizen bekommen zusätzlich einen Fingerabdruck des Inhalts (PDF.js liefert für PDFs einen). Damit finden sie das heruntergeladene oder umbenannte PDF wieder. Von der Datei führt „Herkunft öffnen“ zurück.

### 4. Aufgaben und Kalender (mittel)

- Das Aufgaben-Widget zeigt auch offene Kästchen aus Notizen. Ein Klick führt zur Notiz.
- Markierter Text: „Als Aufgabe“ im Rechtsklick.
- Der Kalender markiert Tage mit Countdown oder zurückgestellten Tabs, ein Klick zeigt sie.

### 5. Texterkennung (mittel)

Windows bringt eine lokale Texterkennung mit. Auf diesem PC sind `de-DE` und `en-US` vorhanden. Die Erkennung selbst und der Aufruf aus Electron sind nicht getestet.

Nutzen: „Text aus Bild kopieren“, Bilder in Notizen durchsuchbar, Markieren in gescannten PDFs. Nichts verlässt den PC. Die Texterkennung von Chrome ist eine separat geladene Google-Komponente und hier keine gute Grundlage.

### 6. Video-Notizen mit Zeitpunkt (mittel)

Rechtsklick auf ein Video: „Notiz bei 12:34“. Ein Klick in der Randspalte springt dorthin. Erweiterungen für YouTube können das, eingebaut wäre es für jedes Video mit normalem Player. DRM-Dienste und eingebettete Player sind zu prüfen.

### 7. Kleinigkeiten (je klein)

- Notiz-Zeichen in Verlauf und Leseliste.
- Notizen lesend über REST und MCP, standardmäßig aus, private nie.

## Lieber nicht

- **Notizen auf der Handy-Seite:** Die Verbindung ist unverschlüsselt. Jeder im selben WLAN könnte mitlesen.
- **Wetter und Uhr mit anderem verbinden:** kein Nutzen erkennbar.
- **Fokus-Timer an Aufgaben:** möglich, aber wenig Gewinn für das Gewicht.

## Vor dem Bauen beachten

`cleanNote` in `app/src/core/notes.ts` behält nur bekannte Felder. Bearbeitet ein Gerät mit alter Version eine Notiz mit Bereich oder Zeitpunkt, verliert sie beim Sync diesen Anker. Entweder alle Geräte zuerst aktualisieren oder vorher eine Version ausliefern, die unbekannte Felder durchreicht.

## Quellen

Websuche am 2026-12-18. Fremdprodukte habe ich nicht selbst ausprobiert.

- [Edge entfernt Funktionen (Neowin)](https://www.neowin.net/amp/edge-137-is-out-removes-a-lot-of-features-and-adds-picture-in-picture-improvements/)
- [Opera Snapshot](https://www.opera.com/features/snapshot)
- [Vivaldi-Forum: Werkzeuge in Capture Page](https://forum.vivaldi.net/topic/91839/tools-in-capture-page)
- [Firefox: PDFs ansehen und bearbeiten](https://support.mozilla.org/en-US/kb/view-pdf-files-firefox-or-choose-another-viewer)
- [Apple Quick Note in Safari](https://support.apple.com/guide/safari/take-notes-ibrw40158bf7/mac)
- [Video-Notizen für YouTube](https://addons.mozilla.org/firefox/addon/video-notes-for-youtube/)
- [Chrome Screen AI (Drittprojekt)](https://github.com/sergiocorreia/clv-locro)

## Stand nach dem Bau

Test: `app/test/e2e/vernetzung.test.mjs` und `app/test/unit/vernetzung.test.ts`.

Grenzen:

- GIF und SVG behalten die alte Ansicht, ebenso Bilder über 25 MB oder 40 Millionen Pixel.
- Änderungen im Bild-Editor gehen beim Neuladen verloren, wenn sie nicht gespeichert wurden.
- Texterkennung nur unter Windows, je gescanntem PDF höchstens 40 Seiten. Sie läuft im Programm selbst (`@napi-rs/system-ocr`), ohne PowerShell oder Hilfsprogramm. Markiert wird dort zeilenweise.
- Notizen an Bildstellen hängen an der Bild-Ansicht, nicht am Bild auf einer Webseite.
- Fingerabdruck nur für PDFs und Bilder. Ein bearbeitetes Dokument gilt als neues.
- Eine alte Gusearch-Version verliert beim Bearbeiten einer synchronisierten Notiz Bildstelle, Zeitpunkt und Fingerabdruck.
- Die Rechtsklick-Einträge selbst sind native Menüs und nicht automatisch getestet, nur was sie auslösen.
