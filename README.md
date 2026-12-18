<div align="center">

<img src="docs/bilder/logo.png" width="96" alt="Gusearch-Logo">

# Gusearch

### Der ruhige Browser für Windows, der dir gehört.

Schutz ab Werk durch die Blocker-Engine von Brave. Eine Oberfläche, die du selbst zusammenbaust.<br>
Notizen direkt an der Seite. Offener Code, keine Telemetrie, kein Konto.

[![Version](https://img.shields.io/github/v/release/Liveplay01/Gusearch?label=Version&color=E8651A)](https://github.com/Liveplay01/Gusearch/releases/latest)
![Status](https://img.shields.io/badge/Status-Alpha-E8651A)
![Plattform](https://img.shields.io/badge/Windows-10%20%7C%2011-555)
[![Lizenz](https://img.shields.io/badge/Lizenz-MPL%202.0-555)](LICENSE)
[![Check](https://github.com/Liveplay01/Gusearch/actions/workflows/check.yml/badge.svg)](https://github.com/Liveplay01/Gusearch/actions/workflows/check.yml)

## [⬇ Für Windows herunterladen](https://github.com/Liveplay01/Gusearch/releases/latest/download/Gusearch-Setup.exe)

[Das macht uns aus](#das-macht-uns-aus) · [Tempo](#tempo-im-vergleich-mit-chrome) · [Funktionen](#alle-funktionen) · [Installieren](#installieren) · [Alpha-Status](#alpha-status) · [Änderungen](CHANGELOG.md) · [Fehler melden](https://github.com/Liveplay01/Gusearch/issues/new/choose)

<br>

<img src="docs/bilder/browser-dark.png" alt="Gusearch mit Seitenleiste, drei Tabs und geöffneter Seite im dunklen Design">

</div>

## In 20 Sekunden

<div align="center">
<img src="docs/bilder/tour.gif" alt="Rundgang: Befehlsleiste, Farben und Layouts wechseln, Notiz schreiben, Oberfläche umbauen">
<br><a href="docs/bilder/tour.mp4">Als Video (MP4)</a>
</div>

## Das macht uns aus

<table>
<tr>
<td width="50%" valign="top">

### 🛡️ Schutz, ohne etwas einzustellen

Vom ersten Start an aktiv:

- Werbe- und Trackerblocker mit der **Engine von Brave**
- Fingerabdruck-Schutz und Sperre für Fremd-Cookies
- Tracking-Anhängsel (`utm_`, `fbclid`, `gclid`) fliegen aus Links
- HTTPS-Upgrade, Popup-Sperre, „Global Privacy Control“
- Optional ein Tor-Tunnel, nur für den Browser

Stört der Blocker eine Website, schaltest du ihn nur dort aus.

</td>
<td width="50%" valign="top">

### 🧩 Bau dir deine Oberfläche

Kein festes Design, sondern ein Baukasten:

- **61 Bausteine** für Seitenleiste, obere Leiste und Startseite: Knöpfe, Links, Uhr, Zähler, Suchfeld, Stile
- [Eigene Bausteine](docs/14-bausteine.md) als kleine Textdatei, ohne Programmieren
- Vier Layouts, Hell und Dunkel, freie Akzentfarbe, Fensterstile wie Mica und Acrylic
- Eigenes CSS für den Browser und für einzelne Websites
- Eigene Tastenkürzel und Mausgesten

</td>
</tr>
<tr>
<td width="50%" valign="top">

### 📝 Notizen, wo du liest

Ein vollwertiger Notizblock im Browser:

- Eigener Note-Tab mit Ordnern und Suche
- Checklisten, Tabellen, Bilder und Screenshots
- Notizen **an markierten Textstellen** einer Webseite
- Seitenpanel, um beim Lesen mitzuschreiben
- Du tippst nie in die Webseite, sie liest nicht mit

</td>
<td width="50%" valign="top">

### 🔓 Volle Freiheit, volle Transparenz

- Der gesamte Code ist offen ([MPL 2.0](LICENSE))
- **Keine Telemetrie, kein Konto**, keine aufgezwungene KI
- Deine Einstellungen stehen lesbar in einer Datei: `config.toml`
- KI-Zusammenfassung und Schnittstellen sind aus, bis du sie einschaltest
- [REST- und MCP-Schnittstelle](docs/19-schnittstellen.md) zum Selbst-Automatisieren

</td>
</tr>
<tr>
<td width="50%" valign="top">

### 🎬 Streaming mit DRM

**Widevine ist eingebaut**, die Technik, die Netflix, Spotify, Disney+ und ähnliche Dienste verlangen. Das fehlt vielen kleinen Browsern.

</td>
<td width="50%" valign="top">

### 🍃 Ruhig und sparsam

Ein Feld, deine Tabs, die Seite. Ungenutzte Tabs schlafen nach 10 Minuten, höchstens 8 bleiben wach. Bei knappem Speicher räumt Gusearch früher auf.

</td>
</tr>
</table>

### So sieht das aus

<table>
<tr>
<td width="50%" valign="top"><img src="docs/bilder/notizen.png" alt="Notizen"><br><p align="center"><b>Notizen</b><br>Überschriften, Checklisten, Tabellen</p></td>
<td width="50%" valign="top"><img src="docs/bilder/notiz-an-der-seite.png" alt="Notiz zur Textstelle"><br><p align="center"><b>Notiz zur Textstelle</b><br>Markieren und daneben mitschreiben</p></td>
</tr>
<tr>
<td width="50%" valign="top"><img src="docs/bilder/baukasten.png" alt="Baukasten"><br><p align="center"><b>Baukasten</b><br>Elemente verschieben, ein- und ausschalten</p></td>
<td width="50%" valign="top"><img src="docs/bilder/website-info.png" alt="Schutz je Website"><br><p align="center"><b>Schutz je Website</b><br>Blocker, JavaScript, Zoom und mehr</p></td>
</tr>
<tr>
<td width="50%" valign="top"><img src="docs/bilder/geteilte-ansicht.png" alt="Geteilte Ansicht"><br><p align="center"><b>Geteilte Ansicht</b><br>Zwei Seiten nebeneinander</p></td>
<td width="50%" valign="top"><img src="docs/bilder/startseite.png" alt="Startseite"><br><p align="center"><b>Startseite</b><br>Mit Hintergrund und Uhr</p></td>
</tr>
<tr>
<td width="50%" valign="top"><img src="docs/bilder/layout-oben.png" alt="Tabs oben"><br><p align="center"><b>Tabs oben</b><br>Wer es klassisch mag</p></td>
<td width="50%" valign="top"><img src="docs/bilder/layout-rechts.png" alt="Tabs rechts"><br><p align="center"><b>Tabs rechts</b><br>Mit kräftig getönter Seitenleiste</p></td>
</tr>
<tr>
<td width="50%" valign="top"><img src="docs/bilder/farbe-violett.png" alt="Violett, hell"><br><p align="center"><b>Violett, hell</b><br>Akzentfarbe frei wählbar</p></td>
<td width="50%" valign="top"><img src="docs/bilder/farbe-rose.png" alt="Rosé, hell"><br><p align="center"><b>Rosé, hell</b><br>Färbt die ganze Oberfläche mit</p></td>
</tr>
</table>

### Inspiriert von Zen und Search

Gusearch orientiert sich an zwei Browsern, die wir sehr mögen: [**Zen**](https://zen-browser.app) (vertikale Tabs, Spaces, Anpassbarkeit) und [**Search**](https://searchbrowser.app) (klein, ruhig, nichts Überflüssiges). Diese Ideen bringen wir zu Windows. Gusearch ist ein eigenständiges Projekt und gehört zu keinem der beiden.

## Tempo im Vergleich mit Chrome

| Messung (Median) | Chrome 158 | Gusearch | Ergebnis |
|---|---|---|---|
| Seite mit Werbung laden | 276 ms | **101 ms** | **2,7× schneller** |
| Seite mit 340 Dateien laden | 1197 ms | **1048 ms** | **12 % schneller** |
| Speicher bei 10 Tabs, Standardeinstellung | 851 MB | **494 MB** | **42 % weniger** |
| JavaScript und DOM | 1064 ms | 1111 ms | etwa gleich |
| Normaler Start | **1045 ms** | 1182 ms | Chrome etwas schneller |

<sub>Gemessen am 13.12.2026 mit der gepackten App auf einem Ryzen 3 5300U mit 5,8 GB RAM, lokale Testseiten, frische Profile. Beim Speicher schlafen in Gusearch 5 der 10 Tabs; sind alle wach, sind es 796 MB gegen 860 MB. Die Seiten selbst laufen auf derselben Engine wie in Chrome, der Vorsprung kommt vom Blocker und vom Umgang mit Tabs. Echte Websites schwanken stark. Nachmessen: <code>npm run bench</code>. Alle Details, auch wo wir nicht vorn liegen: <a href="docs/16-performance.md">docs/16-performance.md</a>.</sub>

## Alle Funktionen

<table>
<tr>
<td width="50%"><img src="docs/bilder/befehlsleiste.png" alt="Befehlsleiste mit offenen Tabs und Verlauf"></td>
<td width="50%"><img src="docs/bilder/einstellungen.png" alt="Einstellungen für Aussehen und Layout"></td>
</tr>
<tr>
<td align="center"><b>Befehlsleiste</b><br>Suchen, Tabs finden, Befehle, Rechnen</td>
<td align="center"><b>Einstellungen</b><br>Alles an einem Ort, durchsuchbar</td>
</tr>
</table>

| | |
|---|---|
| **Ordnung** | Tabs, Tab-Gruppen, Spaces, angepinnte Tabs, geteilte Ansicht, gespeicherte Sitzungen, „Aufräumen“ für alte Tabs |
| **Sammeln** | Lesezeichen, Verlauf, Downloads, Leseliste, Notizen und Markierungen |
| **Suchen** | Kürzel wie `yt katzen` oder `@youtube katzen` und über 13.000 Bangs wie `!w katzen` (laufen über DuckDuckGo) |
| **Konzentrieren** | Lesemodus, Fokus-Timer mit gesperrten Websites, lokale Bildschirmzeit, abgedunkelte PDFs |
| **Erweitern** | Chrome-Erweiterungen (Manifest V3, teilweise unterstützt) |
| **Umziehen** | Lesezeichen und Verlauf aus Chrome, Edge, Brave, Vivaldi, Helium, Firefox und Zen, Passwörter als CSV, Arc-Sidebar |
| **Handy** | QR-Code scannen: offene Tabs und Leseliste im selben WLAN, ohne App und ohne Konto (unverschlüsselt, nur im eigenen Netz nutzen) |

### Die wichtigsten Tastenkürzel

| Kürzel | Aktion |
|---|---|
| `Strg` + `L` | Befehlsleiste (`>` Befehle, `?` Tabs suchen, `=` rechnen) |
| `Strg` + `T` / `W` | Neuer Tab / Tab schließen |
| `Strg` + `Umschalt` + `T` | Geschlossenen Tab zurückholen |
| `Strg` + `Umschalt` + `E` | Neue Notiz |
| `Strg` + `Umschalt` + `C` | Adresse kopieren |
| `Strg` + `B` | Seitenleiste ein und aus |
| `Strg` + `Alt` + `←` / `→` | Space wechseln |
| `Strg` + `,` | Einstellungen |

Die Kürzel lassen sich in den Einstellungen ändern.

## Installieren

1. [**Gusearch-Setup.exe**](https://github.com/Liveplay01/Gusearch/releases/latest/download/Gusearch-Setup.exe) herunterladen.
2. Datei starten. Gusearch wird nur für deinen Benutzer installiert, ohne Administratorrechte.
3. Der Installer ist noch nicht signiert. Zeigt Windows SmartScreen „Der Computer wurde durch Windows geschützt“, wähle **Weitere Informationen → Trotzdem ausführen**. Tu das nur bei einer Datei, die du von der [Release-Seite](https://github.com/Liveplay01/Gusearch/releases) geladen hast. Die SHA-256-Prüfsumme steht in den Release-Notizen.

Updates lädt Gusearch im Hintergrund und startet nicht von allein neu. Abschalten: Einstellungen → Über.

## Alpha-Status

Gusearch ist eine **Alpha**. Rechne mit Fehlern und mit Änderungen zwischen zwei Versionen. Wichtige Daten sollten nicht nur hier liegen.

| Thema | Stand |
|---|---|
| Plattform | Nur Windows ist getestet. [macOS und Linux](docs/13-weitere-systeme.md) sind vorbereitet, aber ungetestet. |
| Chrome-Erweiterungen | Nur teilweise unterstützt, kein Manifest V2. [Getesteter Stand](docs/12-erweiterungen.md) |
| Streaming mit DRM | Widevine ist eingebaut. Einzelne Dienste, vor allem Netflix, können noch streiken. |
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
npm run brave   # Blocker-Engine von Brave bauen (braucht Rust und die C++-Build-Tools, einige Minuten)
npm start
```

Tests, Aufbau des Codes und Regeln für Beiträge stehen in [CONTRIBUTING.md](CONTRIBUTING.md).

## Mehr

- [Dokumentation](docs/README.md): Handbücher, Architektur, Recherche
- [CHANGELOG.md](CHANGELOG.md): was sich geändert hat
- [SECURITY.md](SECURITY.md): Sicherheitslücken melden

Gusearch steht unter der [Mozilla Public License 2.0](LICENSE).

<sub>Die Bildschirmfotos zeigen Seiten von <a href="https://de.wikivoyage.org/">Wikivoyage</a> (CC BY-SA).</sub>
