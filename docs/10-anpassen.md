# Alles ändern – Handbuch

Gusearch hat vier Ebenen. Jede wirkt beim Speichern sofort, ohne Neustart. Der Profilordner liegt unter `%APPDATA%\Gusearch` (Einstellungen > Anpassen > „Öffnen").

## 1. Einstellungen-Oberfläche

Schreibt nur in `config.toml`. Kommentare in der Datei bleiben stehen, weil nur die eine Zeile ersetzt wird.

## 2. `config.toml`

Die einzige Quelle der Wahrheit. Fehlt ein Wert, gilt der Standard. Ein falscher Wert fällt nur für diesen Schlüssel auf den Standard zurück und wird mit Zeilennummer angezeigt. Ein Syntaxfehler lässt die letzte funktionierende Konfiguration aktiv.

```toml
[appearance]
theme = "system"      # light | dark | system
accent = "orange"     # orange | blue | green | violet | rose | eigene Farbe wie "#2F6FE4" (Farbrad in den Einstellungen)
icon = "accent"       # accent (folgt der Akzentfarbe) | white | black: Programm-Icon
tab_radius = "round"  # pill | round | square
layout = "left"       # left | right | compact
theme_css = ""        # Datei in themes/ ohne .css
fast_mode = false     # true = keine Animationen, Schatten und Effekte (siehe docs/15-bewegung.md)

[tabs]
sleep_after_minutes = 10
max_awake = 8
restore_session = true

[privacy]
https_upgrade = true
blocker = true

[keys]
new_tab = "Ctrl+Alt+N"   # alle Aktionen: Einstellungen > Tastenkürzel

[[sites]]
match = "example.com"    # Domain und Subdomains
zoom_percent = 125
css = "body { max-width: 70ch; margin: auto; }"
```

## 3. `custom.css` und Themes

`custom.css` (Einstellungen > Anpassen > „Bearbeiten") wird über die Oberfläche gelegt. Ein Theme ist eine Datei `themes/<name>.css`; sie wird vor `custom.css` geladen. Die Regeln der Oberfläche liegen in einer CSS-Ebene (`@layer base`): deine Regeln gewinnen bei gleicher Spezifität, ohne `!important`.

Alle Farben, Abstände, Radien und Zeiten sind Variablen in `:root`. Zum Beispiel:

```css
:root {
  --accent: #2F6FE4;
  --radius-md: 8px;
  --dur-fast: 0ms;          /* keine Animationen */
}
[data-theme='dark'] { --chrome: #000; }
.side-top { display: none; }
```

Stabile Anker, auf die du dich verlassen kannst: `[data-hook="sidebar"]`, `[data-hook="topbar"]`, `[data-hook="window"]`, `[data-screen="browse|command|settings"]`, `[data-layout="left|right|compact"]`, `[data-theme]`, `[data-accent]`, `.tab[data-state="sleeping|audio|private"]`. Andere Klassennamen können sich ändern.

## 4. Layout: alles verschieben, ein- und ausblenden

Wie bei Zen: Die Oberfläche besteht aus Elementen, die du frei anordnen kannst. Start: Einstellungen > Bausteine > „Öffnen“, Rechtsklick auf eine Leiste oder `Strg L`, dann `>` „Layout“.

- **Zonen:** Leiste oben, Leiste unten (gibt es nur, wenn etwas darin liegt), Seitenleiste, Startseite. Gestrichelte Flächen zeigen, wohin etwas passt.
- **Elemente** (Kategorie „Oberfläche“): Adressleiste, Zurück, Vor, Neu laden, Lesezeichen-Stern, Erweiterungen, Seitenleiste-Knopf, Spaces, Pins, Tabs, Status, Einstellungen-Knopf. Zum Beispiel die Adressleiste in die untere Leiste ziehen: Die Seite rückt hoch, die Vorschläge öffnen sich nach oben.
- **Ausblenden:** Kreuz am Element, Schalter in der Bibliothek, oder das Element auf das Bibliotheks-Fenster ziehen. Die Adressleiste lässt sich verschieben, aber nicht ausblenden. Tabs, Spaces und Pins bleiben in der Seitenleiste, der Seitenleiste-Knopf in einer Leiste.
- **Bibliothek:** Öffnet sich im Layout-Modus als eigenes Fenster, das du beliebig verschieben kannst. Jede Zeile zeigt ihr Icon, einen Schalter und lässt sich in eine Zone ziehen. Hier legst du auch neue Bausteine an.
- **Zurücksetzen** im Layout-Modus stellt die Standardanordnung her. Gespeichert wird in `blocks.json`: `enabled` (Bausteine), `hidden` (ausgeblendete Elemente), `placement` (Zone und Reihenfolge je Element).
- Stabile Anker für eigenes CSS: `[data-hook="blocks-topbar|blocks-bottombar|blocks-sidebar|blocks-start|bottombar"]`, jedes Element trägt `data-zone`.

## 5. Nicht erreichbar (noch)

Skripte pro Seite, eigene Befehle und eine Mod-API gibt es noch nicht (Phase 3, offen).
