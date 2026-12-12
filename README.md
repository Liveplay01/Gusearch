# Gusearch

Ein schlanker, anpassbarer Desktop-Browser auf Electron-Basis. Die Browser-Shell und ihre Einstellungen liegen in `app/`; Gusearch verwendet `WebContentsView` für Webseiten und unterstützt Chrome-Erweiterungen teilweise.

Stand: Dezember 2026. **Produktcode ist vorhanden und wird aktiv weiterentwickelt.** Der aktuelle Quellstand ist maßgeblich; die folgenden Recherche-Notizen beschreiben die ursprüngliche Architekturentscheidung.

## Aktueller Produktstand

- Tabs, Tab-Gruppen, Spaces, Pins, Space-spezifische Schlafzeiten und gespeicherte Sitzungen. Sitzungen sind wiederöffnbare Listen von Webseiten; beim Start kann zusätzlich die zuletzt offene Tabsitzung wiederhergestellt werden.
- Lesezeichen, Verlauf, Downloads, Seitennotizen, Markierungen und Leseliste. „Gesammelt“ bündelt Notizen, Markierungen und Leseliste in einer durchsuchbaren Ablage.
- Import von Lesezeichen und Arc-Sidebar-Daten. Arc-Spaces und Pins werden übernommen; offene Arc-Tabs werden als Lesezeichen gespeichert, nicht geöffnet.
- Lokaler Werbe- und Trackerblocker mit Zählern und häufig blockierten Anfrage-Hosts. Die angezeigten Hosts enthalten keine genaue Filterregel. Im Website-Info-Fenster lässt sich der Blocker für eine einzelne Website ausschalten (Netzwerk- und Elementfilter, Seite lädt neu); der Schalter in den Einstellungen gilt für alle.
- Fingerabdruck-Schutz (Opt-in, `privacy.fingerprint_shield`): verfälscht Canvas-, Audio- und GPU-Merkmale pro Website und meldet gleiche Hardware. Kein Ersatz für den Tor Browser; kann Spiele und Seiten mit Bot-Schutz stören.
- Hinweis, wenn Windows den Standardbrowser zurücksetzt, und ein Hinweis, wenn eine Streaming-Seite DRM (Widevine) braucht, das diese Version nicht enthält.
- Website-Regeln für Zoom und CSS sowie das hostbezogene Ausblenden von Seitenelementen. Das Ausblenden lässt sich zurücksetzen. Beliebige JavaScript-Mods und eine Mod-Sandbox gibt es nicht.
- Anpassbare Oberfläche, Tastenkürzel, Profile, Erweiterungen und optionale Sync-Client-Funktionen. Sync benötigt einen eigenen Server; ein Server oder Docker-Setup ist nicht Teil dieses Repositorys.
- Handy ohne eigene App: „Handy verbinden“ (Befehlsleiste oder Menü „Mehr“) zeigt einen QR-Code. Die Handy-Kamera öffnet eine kleine Seite mit offenen Tabs, Pins, Leseliste und Lesezeichen und kann Links an den PC senden. Kein Konto, kein Server im Internet. Grenzen: nur im selben WLAN bei laufendem Gusearch, unverschlüsselt (nur im eigenen Netz nutzen), Ende nach 15 Minuten ohne Zugriff. Private Tabs, Verlauf und Passwörter werden nicht gezeigt.
- Gesten, eigene CSS-/TOML-Anpassungen und KI-Zusammenfassungen sind Zusatzfunktionen, keine Voraussetzung für normales Browsen. KI-Zusammenfassungen sind standardmäßig aus und werden nur ausdrücklich gestartet.

Windows ist die primär unterstützte Plattform. Andere Systeme sind nicht gleichwertig validiert. Erweiterungs-APIs sind teilweise; insbesondere sind nicht alle Chrome-Funktionen verfügbar.

## Ursprüngliche Recherche und Architekturentscheidung

1. **Search ist nicht portierbar.** Es ist ~42.000 Zeilen Swift/SwiftUI auf `WKWebView`. Das Search-Roadmap-Dokument sagt selbst zu Windows/Linux: "nothing to carry over". Wir können Search als Vorbild für Verhalten und Design nehmen, nicht als Codebasis.
2. **Einen Engine-Fork (Firefox/Chromium) zu pflegen ist das Gegenteil von "wenig Aufwand".** Zen, die Referenz, braucht ein Kernteam von ~13 Leuten, 30 GB Build-Platz und folgt Firefox im ~4-Wochen-Takt. Ein Fork widerspricht dem Ziel "leicht" (Firefox-Prozessmodell) und dem Ziel "ich pflege das allein".
3. **Eigene Shell statt Fork.** Die Browser-Oberfläche (Tabs, Adressfeld, Spaces, Einstellungen) ist unser Code in Web-Technologie; weil sie selbst HTML/CSS ist, ist "100 % anpassbar" fast geschenkt.
4. **Entscheidung nach deinen Antworten (nur Windows, Chrome-Add-ons gewünscht): Electron `WebContentsView` als Hauptweg.** Grund: Chrome-Erweiterungen brauchen Browser-UI (Popups, Toolbar-Icons). Bei WebView2/Tauri müssten wir die komplett selbst bauen, bei Electron gibt es `electron-chrome-extensions`. Der Shell-Code ist TypeScript, kein Rust nötig.
5. **Kosten und Risiken von Electron:** mehr Speicher und größerer Installer als Tauri/Search; wir müssen Electron regelmäßig aktualisieren (Sicherheit); Electrons Erweiterungs-Support ist teilweise (`chrome.tabs` eingeschränkt, `storage.sync` fehlt); `electron-chrome-extensions` ist in der aktuellen Version 4.10.0 **MIT-lizenziert** (LICENSE.md im installierten Paket geprüft; ältere Quellen, die GPL-3.0 nannten, sind überholt). Lizenz des Projekts bleibt damit frei wählbar.
6. **Phase 0 ist durch (Details in [docs/07](docs/07-phase0-ergebnisse.md)):** Electron-Shell, Command-Bar-Overlay, schlafende Tabs, Blocker und Bitwarden (bis zum Login) laufen. Tauri/WebView2 spart 80–430 MB, hat aber keine Erweiterungs-UI. **Speicher: leichter als Chrome im Leerlauf, mit 10 geladenen Tabs gleich schlecht; der Gewinn kommt nur von schlafenden Tabs.** Search-Niveau (42 MB) ist mit Electron nicht erreichbar. Mockups liegen in `spikes/s5-mockups/`.

## Projektgrenzen

- Dieses Repository enthält die Browser-Anwendung und den optionalen Sync-Client, aber keinen Sync-Server oder Docker-Betrieb.
- Die ursprüngliche Engine- und Plattformabwägung folgt weiter unten als Recherche-Hintergrund; sie ist keine Aussage, dass die App noch im Planungsstadium ist.

## Inhalt

| Datei | Inhalt |
|---|---|
| [docs/01-recherche-engines.md](docs/01-recherche-engines.md) | Alle Engine-/Basis-Optionen, Vergleich, Empfehlung |
| [docs/02-recherche-referenzen.md](docs/02-recherche-referenzen.md) | Search und Zen im Detail: was kopieren, was nicht |
| [docs/03-designsprache.md](docs/03-designsprache.md) | Tokens und Muster von gustaff.dev, übertragen auf Browser-UI |
| [docs/04-ziele-und-architektur.md](docs/04-ziele-und-architektur.md) | Ziele mit Messwerten, Anti-Ziele, Architektur, Anpassbarkeit, Sicherheit |
| [docs/05-roadmap.md](docs/05-roadmap.md) | Phasen von Spike bis 1.0 |
| [docs/06-offene-fragen.md](docs/06-offene-fragen.md) | Entscheidungen, die nur du treffen kannst |
| [docs/07-phase0-ergebnisse.md](docs/07-phase0-ergebnisse.md) | Phase 0 Zwischenstand: Spikes, Speichermessung, Bitwarden, Funde |
| [docs/08-phase1-ergebnisse.md](docs/08-phase1-ergebnisse.md) | Phase 1: Kern gebaut (`app/`), Tests, Lücken |
| [docs/09-phase2-3-ergebnisse.md](docs/09-phase2-3-ergebnisse.md) | Phase 2 und 3: Erweiterungen, Blocker, Spaces, Pins, Anpassung. Was fehlt |
| [docs/10-anpassen.md](docs/10-anpassen.md) | Handbuch: alles ändern |
| [docs/11-sync.md](docs/11-sync.md) | Sync-Client, Verschlüsselung, Schnittstelle für einen eigenen Server |
| [docs/12-erweiterungen.md](docs/12-erweiterungen.md) | Erweiterungen: was getestet ist |
| [docs/13-weitere-systeme.md](docs/13-weitere-systeme.md) | macOS und Linux: vorbereitet, ungetestet |
| [docs/14-bausteine.md](docs/14-bausteine.md) | Eigene UI-Bausteine als Textdateien, Bibliothek in den Einstellungen |
| [docs/19-schnittstellen.md](docs/19-schnittstellen.md) | REST, MCP und DevTools-Port für KI und Skripte, mit Sicherheitsregeln |
| [docs/20-gefuehl.md](docs/20-gefuehl.md) | Gefühl und Wert: Befund der App, Recherche zu Produkten die begeistern, Maßnahmenliste |
| [docs/22-ausbau.md](docs/22-ausbau.md) | Ausbau 2026-12-11: 36 Punkte (Menüs, Größe, Fokus, Gesammelt, Aufräumen, Look teilen …) mit ehrlichem Stand je Punkt |
| [docs/23-verbesserungen.md](docs/23-verbesserungen.md) | Dreißig Verbesserungen vom 2026-12-11 (Adressleiste, Rechner, Links, Suche, Daten, Sicherheit), mit Test und ehrlichem Stand je Punkt |
| [docs/quellen.md](docs/quellen.md) | Quellenliste und Lücken der Recherche |

## Wie verlässlich ist das hier?

Jede Aussage ist in den Dateien markiert: **[Quelle]** = in einer gelesenen Seite belegt, **[Eigenwissen]** = aus meinem Wissen, nicht in dieser Recherche geprüft, **[Annahme]** = Hypothese, die der Spike prüfen muss. Zahlen aus Search/Zen sind Selbstangaben der Projekte, keine unabhängigen Messungen.
