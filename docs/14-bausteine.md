# Bausteine: eigene Oberfläche ohne Programmieren

Ein Baustein ist eine kleine Textdatei, die ein Stück Oberfläche beschreibt: einen Knopf, eine Verknüpfung, einen Text oder nur ein paar CSS-Regeln. Gusearch bringt 61 Bausteine mit (Knöpfe, Verknüpfungen, Info, Stil), eigene legst du im Profilordner unter `blocks/<name>.toml` ab. Alle erscheinen in der Bibliothek (Einstellungen > Aussehen und Layout > Layout anpassen) und lassen sich dort ein- und ausschalten. Gespeichert wird der Schalter in `blocks.json`.

Schnellstart: Layout anpassen > Bibliothek > „Neuer Baustein". Die Vorlage öffnet sich im Editor, Speichern genügt, die Oberfläche folgt sofort.

## Felder

```toml
name = "Mein Link"            # Anzeigename, höchstens 40 Zeichen
description = "Was er tut"    # optional
slot = "sidebar"              # sidebar | topbar | start
type = "link"                 # link | command | text | style | clock | date | tabcount | blocked | greeting | search
label = "Beispiel"            # Beschriftung (bei style nicht nötig)
category = "Meine"            # optional: Gruppe in der Bibliothek
icon = "globe"                # optional, Liste unten
url = "https://example.org"   # nur bei link, nur http und https
command = "reader"            # nur bei command: Aktion oder Befehl aus der Palette
css = """
[data-block="mein-link"] { color: var(--accent-text); }
"""
```

- **icon:** Jedes Bild hat genau eine Bedeutung (siehe `18-bedienkonzept.md`), wähle das, das zur Handlung passt: `plus` neu, `search` suchen, `globe` Link zu einer Website, `book` Dokumentation, `reader` Lesemodus, `note` Notiz, `bookmark` und `star` Lesezeichen, `pin` anpinnen, `copy` kopieren, `download` laden oder importieren, `print` drucken, `trash` löschen, `undo` rückgängig, `eye-off` ausblenden, `private` privat, `lock` sichere Verbindung, `key` Passwörter, `shield` Schutz, `sleep` Ruhe, `moon` dunkel, `sun` Tageszeit, `zoom-in` `zoom-out` `zoom-reset` Zoom, `pip` Bild-in-Bild, `split` geteilte Ansicht, `spaces` Spaces, `layout` Anordnung, `tabs`, `panel` Seitenleiste, `home`, `user`, `folder`, `archive`, `code`, `sliders` Feineinstellung, `keyboard`, `sync`, `gear` Einstellungen, `cmd` Befehl, `go` weiter, `reload` neu laden, `sound`, `more`, `info`, `clock`, `calendar`, `image`, `puzzle`, `qr`.
- **slot:** `sidebar` unter der Tab-Liste, `topbar` neben den Erweiterungen, `start` auf der Startseite.
- **type:** `link` öffnet die Adresse im aktuellen Tab. `command` führt eine Aktion aus, gültig sind alle Namen aus `[keys]` (zum Beispiel `new_tab`, `private_tab`, `toggle_sidebar`) und die Palettenbefehle `reader`, `split`, `pip`, `hide_element`, `reset_hidden`, `import_bookmarks`, `open_config`, `open_profile`, `clear_history`. `text` zeigt nur die Beschriftung. `clock` (Uhrzeit), `date`, `greeting` (Guten Morgen/Tag/Abend), `tabcount` (offene und schlafende Tabs) und `blocked` (vom Blocker abgehaltene Anfragen) zeigen Live-Werte; `search` ist ein Suchfeld, das die Eingabe wie die Adressleiste behandelt. `style` zeichnet nichts und bringt nur CSS mit (zum Beispiel `:root { --tab-h: 30px; }`).
- **Widgets** (`type = "widget"`) sind größere Karten für die Startseite. Die Kennung bestimmt die Art: `widget-readlater`, `widget-focus`, `widget-screentime`, `widget-snoozed`, `widget-downloads`, `widget-marks`, `widget-todo`, `widget-calendar`, `widget-countdown`, `widget-weather`. Das Wetter fragt Open-Meteo erst, wenn ein Ort eingetippt ist (nur für nicht-kommerzielle Nutzung).
- **Dateiname:** wird zur Kennung, erlaubt sind `a–z`, `0–9` und Bindestrich. Das Element trägt `data-block="<kennung>"` für dein CSS.

## Grenzen und Sicherheit

Bausteine enthalten absichtlich keine Skripte und kein HTML: Beschriftungen werden als Text eingesetzt. Das CSS darf höchstens 4000 Zeichen lang sein, kein `@import` und kein `url()` außer `data:` enthalten, damit ein geteilter Baustein nichts aus dem Netz nachladen kann. Ein fehlerhafter Baustein bleibt aus und zeigt den Grund in der Liste. Eingebaute Kennungen lassen sich nicht überschreiben.

Wirkung auf die Kaskade: Die Oberfläche liegt in `@layer base`, Bausteine und `custom.css` gewinnen bei gleicher Spezifität. Reihenfolge: Theme, Bausteine, `custom.css`.

## Noch nicht gebaut

Mods mit eigenem JavaScript (eine Sandbox mit klar begrenzter Schnittstelle wäre nötig, bevor Fremdcode in der Oberfläche läuft), Teilen und Importieren von Bausteinen aus einem Verzeichnis, weitere Slots (Tab-Zeile, Adressleiste), eine Live-Vorschau im Editor.

## Layout-Modus: Bausteine verschieben

Einstellungen > Bausteine > „Layout anpassen" (oder `Strg L`, dann `>` und „Layout"). Die Seite tritt zur Seite, Seitenleiste, Leiste oben und Startseite werden zu gestrichelten Flächen. Bausteine ziehst du in eine Fläche und dort an die gewünschte Stelle. „Fertig" oder `Esc` beendet den Modus, „Zurücksetzen" stellt die Plätze aus den Dateien wieder her. Die Plätze stehen in `blocks.json` unter `placement` und überschreiben `slot` aus der Datei, ohne sie zu ändern. Nur eingeschaltete Bausteine lassen sich verschieben; `style`-Bausteine zeichnen nichts und haben keinen Platz. Eingebaute Teile der Oberfläche (Tab-Liste, Adressfeld, Spaces) sind noch nicht verschiebbar.
