# 27 – Notizen

Ein Blatt zum Losschreiben. Weniger, aber besser: kein Titelfeld, kein Speichern-Knopf, keine Tags, keine Farbwahl. Gestalt seit 17.12.2026: **Randnotiz**, die Herkunft ordnet, nicht der Ordner.

## Was eine Notiz ist

Formatierter Text, optional in einem Ordner und optional zu einer Seite und einer Textstelle. Bilder und Screenshots stehen im Text. Die erste Zeile ist ihr Name.

| Ansicht | Zweck | Öffnen |
|---|---|---|
| Note-Tab | Gedanken aufschreiben. Liste nach Website mit Suche, Ordner als Filter, Blatt mit Herkunftskarte, Formatleiste als Pille unten | Knopf „Neue Notiz“, `Strg+Umschalt+E` |
| Seitenpanel | Randnotizen: jede Notiz steht auf der Höhe ihrer Stelle und läuft beim Scrollen mit; Seitennotizen unten | Notiz-Knopf oben, `Strg+Umschalt+M` |
| Auf der Seite | Markierte Textstelle. Klick auf die Markierung öffnet ihre Notiz | Text markieren, Rechtsklick |

## Schreiben

- Titel, Überschrift, Zitat, Code; fett, kursiv, unterstrichen, durchgestrichen; Links.
- Checklisten, Aufzählungen, nummerierte Listen, Tabellen, Bilder.
- Am Zeilenanfang: `# `, `## `, `> `, `- `, `1. `, `[] `.
- Kästchen: Klick oder `Strg+Enter` hakt ab. `Tab` rückt Listen ein und springt in Tabellen weiter.

Gespeichert wird Markdown (`app/src/core/richtext.ts`). Der Editor ist eigener Code auf `contenteditable`, ohne neue Abhängigkeit (`app/src/ui/editor.ts`).

## PDFs

Ein PDF öffnet sich im Notiz-Screen: links das Notizbuch, in der Mitte das Dokument, rechts seine Randnotizen. Markieren, Notiz zur Stelle, Ordner, Kopieren und Export gehen wie auf einer Webseite. Seite und Zoom werden je Datei gemerkt, Links im PDF funktionieren, die Seitensuche auch.

- Die Ansicht ist PDF.js (`app/src/pdfview/`). Main setzt sie in einer isolierten Welt in den Tab des PDFs, **die Adresse bleibt die des PDFs**. Darum greifen Markierungen, Verlauf und Lesezeichen ohne Sonderfall.
- Die Leiste hat nur Seite, Zoom und „Original“. „Original“ lädt den Chromium-Viewer: Drucktasten, Formulare, Zeichnen.
- PDFs von der Festplatte haben Notizen, sie werden nie synchronisiert.
- Markierungen liegen in den Notizen, nicht in der PDF-Datei.
- Grenzen: keine CMaps und Standardschriften gebündelt (manche CJK-PDFs brauchen sie), Passwort-PDFs bleiben im Chromium-Viewer. Unter 1150 px Fensterbreite wird das Notizbuch ausgeblendet.

## Bilder und Videos

Ein Bild öffnet sich groß und allein. „Bearbeiten“ klappt den Editor auf und legt Notizbuch und Randnotizen daneben (`app/src/imgview/`); Esc klappt alles wieder ein. „Stelle“ zieht ein Rechteck auf, daran hängt eine Notiz. Rechtsklick auf ein Video legt eine Notiz zum Zeitpunkt an. Details und Grenzen: `30-vernetzung.md`.

## Ordnen

Die Liste gruppiert nach Website, „Ohne Seite“ zuletzt. Ordner sitzen im Filterknopf neben der Suche. Ein Ordner besteht, solange eine Notiz darin liegt. Löschen fragt einmal nach und ist dann endgültig.

## Regeln

- Von der Seite kommen für die Randnotizen nur Zahlen (Positionen der Markierungen), auf 500 begrenzt.
- **Tippen nur in der Browser-Oberfläche, nie in der Webseite.** Sonst könnte die Seite Tastenanschläge mitlesen. Auf der Seite liegt nur die Markierung; der Text der Notiz kommt nie in die Seite.
- **Sync überschreibt nichts.** Ändern zwei Geräte dieselbe Notiz, bleiben beide Fassungen. Die alte Datei `annotations.json` wird nur gelesen, nie überschrieben.
- **Privat bleibt lokal.** Notizen aus privaten Tabs werden nie synchronisiert.
- Bilder und Screenshots bleiben auf diesem Gerät.
- Eingefügtes wird als reiner Text oder neu kodiertes Bild übernommen.
- Der Notizblock-Baustein der Startseite ist unabhängig davon und bleibt wie er ist.

## Abweichung von PRODUCT.md

„Unwesentliches ist Mod oder Einstellung“: Notizen sind ab jetzt Kernfunktion (Entscheidung 13.12.2026).

## Wege, die verworfen wurden

- Frei verschiebbare Post-its auf der Seite: verrutschen bei anderer Fenstergröße, verdecken Inhalt, und die Seite kann mitlesen.
- Nur das Panel ausbauen: kein Ort zum Sammeln.
- Tags, Anpinnen, Papierkorb: gestrichen, damit es bei den typischen Werkzeugen bleibt.
