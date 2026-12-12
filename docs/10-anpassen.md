# Alles ändern – Handbuch

Gusearch hat vier Ebenen. Jede wirkt beim Speichern sofort, ohne Neustart. Der Profilordner liegt unter `%APPDATA%\Gusearch` (Einstellungen > Anpassen > „Öffnen").

## 1. Einstellungen-Oberfläche

Schreibt nur in `config.toml`. Kommentare in der Datei bleiben stehen, weil nur die eine Zeile ersetzt wird.

## 2. `config.toml`

Die einzige Quelle der Wahrheit. Fehlt ein Wert, gilt der Standard. Ein falscher Wert fällt nur für diesen Schlüssel auf den Standard zurück und wird mit Zeilennummer angezeigt. Ein Syntaxfehler lässt die letzte funktionierende Konfiguration aktiv.

```toml
[appearance]
theme = "system"      # light | dark | system | schedule (dunkel zwischen dark_from und dark_until)
dark_from = "20:00"   # Beginn des dunklen Themes bei theme = "schedule", über Mitternacht erlaubt
dark_until = "07:00"  # Ende
accent = "orange"     # orange | blue | green | violet | rose | eigene Farbe wie "#2F6FE4" (Farbrad in den Einstellungen)
accent_from_page = false  # true = Akzent folgt der theme-color der Webseite (Grau, Schwarz und Weiß werden ignoriert)
sidebar_tint = "off"  # off | soft | bold: Seitenleiste mit Verlauf aus der Akzentfarbe
icon = "accent"       # accent (folgt der Akzentfarbe) | white | black: Programm-Icon
tab_radius = "round"  # pill | round | square | Zahl 0 bis 24 (Pixel), auch als Regler
layout = "left"       # left | right | compact
theme_css = ""        # Datei in themes/ ohne .css
fast_mode = false     # true = keine Animationen, Schatten und Effekte (siehe docs/15-bewegung.md)
liquid = true         # true = flüssige Bewegung wie auf gustaff.dev (Tropfen, Kreis beim Farbwechsel); im Schnellmodus immer aus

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

Wie bei Zen: Die Oberfläche besteht aus Elementen, die du frei anordnen kannst. Start: Einstellungen > Aussehen und Layout > „Anpassen“, Rechtsklick auf eine Leiste oder `Strg L`, dann `>` „Layout“.

- **Zonen:** Leiste oben, Leiste unten (gibt es nur, wenn etwas darin liegt), Seitenleiste, Startseite. Gestrichelte Flächen zeigen, wohin etwas passt.
- **Elemente** (Kategorie „Oberfläche“): Adressleiste, Zurück, Vor, Neu laden, Lesezeichen-Stern, Erweiterungen, Seitenleiste-Knopf, Spaces, Pins, Tabs, Status, Einstellungen-Knopf. Zum Beispiel die Adressleiste in die untere Leiste ziehen: Die Seite rückt hoch, die Vorschläge öffnen sich nach oben.
- **Ausblenden:** Kreuz am Element, Schalter in der Bibliothek, oder das Element auf das Bibliotheks-Fenster ziehen. Die Adressleiste lässt sich verschieben, aber nicht ausblenden. Tabs, Spaces und Pins bleiben in der Seitenleiste, der Seitenleiste-Knopf in einer Leiste.
- **Bibliothek:** Öffnet sich im Layout-Modus als eigenes Fenster, das du beliebig verschieben kannst. Jede Zeile zeigt ihr Icon, einen Schalter und lässt sich in eine Zone ziehen. Hier legst du auch neue Bausteine an.
- **Zurücksetzen** im Layout-Modus stellt die Standardanordnung her. Gespeichert wird in `blocks.json`: `enabled` (Bausteine), `hidden` (ausgeblendete Elemente), `placement` (Zone und Reihenfolge je Element).
- Stabile Anker für eigenes CSS: `[data-hook="blocks-topbar|blocks-bottombar|blocks-sidebar|blocks-start|bottombar"]`, jedes Element trägt `data-zone`.

### Schnell verschieben

Ein Element **doppelt anklicken und gleich wegziehen** (zweiter Druck gehalten) hebt es an: Nur dieses Element lässt sich greifen, alle Zonen zeigen gestrichelt, wohin es passt, und mit dem Loslassen ist der Modus wieder aus. Kein Layout-Modus, kein Bibliotheks-Fenster. `Esc` oder ein Klick daneben bricht ab. Tabs, Pins, Spaces und die Adressleiste behalten ihr eigenes Doppelklick-Verhalten; sie verschiebst du im Layout-Modus.

- **Seitenleiste oben:** eine eigene Zone über den Tabs, mit Platz für kleine Knöpfe. Sie klappt mit der Seitenleiste ein.
- **Erweiterungen** erscheinen automatisch als eigene Elemente („angepinnt“), je eine Erweiterung ein Element. Anpinnen und Lösen: Einstellungen, „Erweiterungen“, oder der Schalter in der Bibliothek.
- **Drei-Punkte-Menü** rechts in der Leiste (`ui-menu`): neuer Tab, Lesezeichen, Verlauf, Zoom, Drucken, Werkzeuge, Einstellungen. Rechtsklick auf eine Leiste, die Seitenleiste oder die Startseite öffnet ein kurzes Menü für Tab-Leiste, Farbschema, Stil und Höhe.
- **Breite der Seitenleiste:** die Kante zwischen Seitenleiste und Seite ziehen (150 bis 420 px), Doppelklick setzt auf 216 zurück. Gespeichert als `appearance.sidebar_width`.
- **Stil „Glas“** (`appearance.style = "glass"`): durchscheinendes Fenster (Acrylic unter Windows 11, Vibrancy auf macOS), Leisten und Karten mit leichtem Schleier. Der Schnellmodus schaltet die Unschärfe ab.
- **Hinweise** zu Knöpfen erscheinen nach kurzem Verweilen. Mit `appearance.shortcut_hints = false` zeigen sie nur den Namen, ohne Kürzel.

### Startseite

Ohne offenen Tab zeigt Gusearch die Startseite; „Neuer Tab“ ist dann nur hervorgehoben. Erst wenn du etwas öffnest, entsteht ein Tab. Abschnitt `[start]`:

```toml
[start]
background = "dawn"     # none | dawn | ocean | forest | dusk | graphite | image
search = true           # Suchfeld
links = "bookmarks"     # bookmarks | custom | off  (custom: Liste in den Einstellungen)
clock = false
```

Ein eigenes Bild wählst du in den Einstellungen („Startseite“); es wird auf höchstens 2200 px verkleinert und bleibt im Profilordner (`start-bg.jpg`). Eigene Widgets sind Bausteine in der Zone „Startseite“, zum Beispiel der Notizzettel (Typ `note`). Die Notizen bleiben auf diesem Gerät.

### Schnittstellen

Lokaler REST- und MCP-Server für KI-Programme und Skripte: [19-schnittstellen.md](19-schnittstellen.md).

### VPN (Tor)

Eingebautes Gratis-VPN: Einstellungen → Datenschutz → „VPN (Tor)“, mit `Strg+L`, dann `>` „VPN“, oder über den Baustein „VPN-Knopf“. Aus ist der Standard, und Ausschalten beendet Tor sofort.

- Der Browser leitet seinen gesamten Verkehr (Seiten, Erweiterungen, Update-Prüfung) über einen lokalen Tor-Client (`socks5://127.0.0.1:<Port>`). Es gibt kein Konto und keinen Server von uns. **Nur dieser Browser** läuft durch den Tunnel, nicht der Rechner.
- Langsamer als eine normale Verbindung. Mit `vpn_country` (z. B. `"de"`) liegt der Ausgang fest in einem Land, das ist noch langsamer als „Automatisch“.
- Solange das VPN an ist, ersetzt es `privacy.proxy`. Fällt Tor aus oder fehlt es, laden Seiten gar nicht, statt am Tunnel vorbeizugehen. WebRTC-UDP ist gesperrt, damit keine echte Adresse durchsickert (Videoanrufe im Browser gehen dann nicht).
- Der Tor-Client gehört nicht ins Repository: `npm run tor` lädt das Tor Expert Bundle (Version und SHA-256 in `scripts/fetch-tor.mjs` festgelegt) nach `vendor/tor`, `npm run build` kopiert es nach `dist/tor`. Ohne diesen Schritt meldet der Schalter „Tor fehlt“.
- Kein Ersatz für den Tor Browser: Tor-übliche Gleichförmigkeit gibt es hier nicht. Der Fingerabdruck-Schutz (`privacy.fingerprint_shield`, aus) verfälscht nur Canvas, Audio und GPU-Namen und meldet 4 Kerne und 8 GB; Schriften, Bildschirm und Zeitzone bleiben echt. Wer Anonymität braucht, nimmt den Tor Browser.

## 5. Nicht erreichbar (noch)

Skripte pro Seite, eigene Befehle und eine Mod-API gibt es noch nicht (Phase 3, offen).
