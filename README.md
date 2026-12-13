<div align="center">

<img src="docs/bilder/logo.png" width="96" alt="Gusearch-Logo">

# Gusearch

**Der ruhige Browser für Windows.**<br>
Ein Feld, deine Tabs, die Seite. Alles andere passt du an oder lässt es weg.

[![Version](https://img.shields.io/github/v/release/Liveplay01/Gusearch?label=Version&color=E8651A)](https://github.com/Liveplay01/Gusearch/releases/latest)
![Status](https://img.shields.io/badge/Status-Alpha-E8651A)
![Plattform](https://img.shields.io/badge/Windows-10%20%7C%2011-555)
[![Check](https://github.com/Liveplay01/Gusearch/actions/workflows/check.yml/badge.svg)](https://github.com/Liveplay01/Gusearch/actions/workflows/check.yml)

### [⬇ Für Windows herunterladen](https://github.com/Liveplay01/Gusearch/releases/latest/download/Gusearch-Setup.exe)

[Funktionen](#funktionen) · [Installieren](#installieren) · [Alpha-Status](#alpha-status) · [Änderungen](CHANGELOG.md) · [Fehler melden](https://github.com/Liveplay01/Gusearch/issues/new/choose)

<br>

<img src="docs/bilder/browser-dark.png" alt="Gusearch mit Seitenleiste, drei Tabs und geöffneter Seite im dunklen Design">

</div>

## Warum Gusearch

- **Wenig Oberfläche.** Tabs an der Seite, ein Adressfeld, sonst Platz für die Seite.
- **Privat ab Werk.** Werbe- und Trackerblocker, Bereinigung von Tracking-Links, keine Telemetrie, kein Konto.
- **Schont den Rechner.** Ungenutzte Tabs schlafen nach 10 Minuten.
- **Gehört dir.** Farben, Layout, Kürzel, eigenes CSS. Eine einzige Datei, `config.toml`, hält deine Einstellungen fest.

## Funktionen

<table>
<tr>
<td width="50%"><img src="docs/bilder/befehlsleiste.png" alt="Befehlsleiste mit offenen Tabs und Verlauf"></td>
<td width="50%"><img src="docs/bilder/einstellungen.png" alt="Einstellungen mit Auswahl der Suchmaschine"></td>
</tr>
<tr>
<td align="center"><b>Befehlsleiste</b><br>Suchen, Tabs finden, Befehle, Rechnen</td>
<td align="center"><b>Einstellungen</b><br>Alles an einem Ort, durchsuchbar</td>
</tr>
</table>

| | |
|---|---|
| **Ordnung** | Tabs, Tab-Gruppen, Spaces, angepinnte Tabs, gespeicherte Sitzungen, „Aufräumen“ für alte Tabs |
| **Sammeln** | Lesezeichen, Verlauf, Downloads, Leseliste, Seitennotizen und Markierungen |
| **Datenschutz** | Blocker mit aktuellen Filterlisten (je Website abschaltbar), private Tabs, Fingerabdruck-Schutz und Sperre für Fremd-Cookies ab Werk, optionaler Tor-Tunnel für den Browser |
| **Anpassen** | Hell und Dunkel, Akzentfarbe, vier Layouts, Mausgesten, eigene Kürzel, CSS und [eigene Bausteine](docs/14-bausteine.md) |
| **Umziehen** | Lesezeichen und Verlauf aus Chrome, Edge, Brave, Vivaldi, Helium, Firefox und Zen, Passwörter als CSV, Erweiterungen (Manifest V3), Arc-Sidebar |
| **Suchen** | Kürzel wie `yt katzen` und über 13.000 Bangs wie `!w katzen` (laufen über DuckDuckGo) |
| **Handy** | QR-Code scannen: offene Tabs und Leseliste im selben WLAN, ohne App und ohne Konto (unverschlüsselt, nur im eigenen Netz nutzen) |
| **Für Bastler** | [REST- und MCP-Schnittstelle](docs/19-schnittstellen.md), standardmäßig aus |

### Die wichtigsten Tastenkürzel

| Kürzel | Aktion |
|---|---|
| `Strg` + `L` | Befehlsleiste (`>` Befehle, `?` Tabs suchen, `=` rechnen) |
| `Strg` + `T` / `W` | Neuer Tab / Tab schließen |
| `Strg` + `Umschalt` + `T` | Geschlossenen Tab zurückholen |
| `Strg` + `B` | Seitenleiste ein und aus |
| `Strg` + `Alt` + `←` / `→` | Space wechseln |
| `Strg` + `,` | Einstellungen |

Die Kürzel lassen sich in den Einstellungen ändern.

## Installieren

1. [**Gusearch-Setup.exe**](https://github.com/Liveplay01/Gusearch/releases/latest/download/Gusearch-Setup.exe) herunterladen.
2. Datei starten. Gusearch wird nur für deinen Benutzer installiert, ohne Administratorrechte.
3. Der Installer ist noch nicht signiert. Zeigt Windows SmartScreen „Der Computer wurde durch Windows geschützt“, wähle **Weitere Informationen → Trotzdem ausführen**. Tu das nur bei einer Datei, die du von der [Release-Seite](https://github.com/Liveplay01/Gusearch/releases) geladen hast.

Updates lädt Gusearch im Hintergrund und startet nicht von allein neu. Abschalten: Einstellungen → Über.

## Alpha-Status

Gusearch ist eine **Alpha**. Rechne mit Fehlern und mit Änderungen zwischen zwei Versionen. Wichtige Daten sollten nicht nur hier liegen.

| Thema | Stand |
|---|---|
| Plattform | Nur Windows ist getestet. [macOS und Linux](docs/13-weitere-systeme.md) sind vorbereitet, aber ungetestet. |
| Chrome-Erweiterungen | Nur teilweise unterstützt, kein Manifest V2. [Getesteter Stand](docs/12-erweiterungen.md) |
| Streaming mit DRM | Netflix und ähnliche Dienste laufen noch nicht verlässlich. |
| Google-Anmeldung | Google kann seine Regeln jederzeit ändern und sie damit sperren. |
| Sync | Der Client ist da, ein Server gehört nicht dazu. |
| Passwörter | Speichern und Ausfüllen kommt mit der nächsten Version. |
| Speicherverbrauch | Electron-basiert. Der Gewinn kommt vor allem von schlafenden Tabs. |

## Selbst bauen

Du brauchst Windows, [Node.js](https://nodejs.org/) 22 oder neuer und Git.

```powershell
git clone https://github.com/Liveplay01/Gusearch.git
cd Gusearch/app
npm ci
npm run lists   # Filterlisten für den Blocker laden
npm start
```

Tests, Aufbau des Codes und Regeln für Beiträge stehen in [CONTRIBUTING.md](CONTRIBUTING.md).

## Mehr

- [Dokumentation](docs/README.md): Handbücher, Architektur, Recherche
- [CHANGELOG.md](CHANGELOG.md): was sich geändert hat
- [SECURITY.md](SECURITY.md): Sicherheitslücken melden

Gusearch steht unter der [Mozilla Public License 2.0](LICENSE).

<sub>Die Bildschirmfotos zeigen Seiten von <a href="https://de.wikivoyage.org/">Wikivoyage</a> (CC BY-SA).</sub>
