# Gusearch (Arbeitstitel)

Ein eigener, minimaler Browser: leicht wie [Search](https://searchbrowser.app/), aber nicht nur für macOS, vollständig anpassbar, privat, Open Source. Geräte-Sync läuft über einen eigenen Server des Besitzers.

Stand: 2026-12-10. Status: **Recherche und Plan, noch kein Produktcode.**

## Kurzfassung der Recherche

1. **Search ist nicht portierbar.** Es ist ~42.000 Zeilen Swift/SwiftUI auf `WKWebView`. Das Search-Roadmap-Dokument sagt selbst zu Windows/Linux: "nothing to carry over". Wir können Search als Vorbild für Verhalten und Design nehmen, nicht als Codebasis.
2. **Einen Engine-Fork (Firefox/Chromium) zu pflegen ist das Gegenteil von "wenig Aufwand".** Zen, die Referenz, braucht ein Kernteam von ~13 Leuten, 30 GB Build-Platz und folgt Firefox im ~4-Wochen-Takt. Ein Fork widerspricht dem Ziel "leicht" (Firefox-Prozessmodell) und dem Ziel "ich pflege das allein".
3. **Eigene Shell statt Fork.** Die Browser-Oberfläche (Tabs, Adressfeld, Spaces, Einstellungen) ist unser Code in Web-Technologie; weil sie selbst HTML/CSS ist, ist "100 % anpassbar" fast geschenkt.
4. **Entscheidung nach deinen Antworten (nur Windows, Chrome-Add-ons gewünscht): Electron `WebContentsView` als Hauptweg.** Grund: Chrome-Erweiterungen brauchen Browser-UI (Popups, Toolbar-Icons). Bei WebView2/Tauri müssten wir die komplett selbst bauen, bei Electron gibt es `electron-chrome-extensions`. Der Shell-Code ist TypeScript, kein Rust nötig.
5. **Kosten und Risiken von Electron:** mehr Speicher und größerer Installer als Tauri/Search; wir müssen Electron regelmäßig aktualisieren (Sicherheit); Electrons Erweiterungs-Support ist teilweise (`chrome.tabs` eingeschränkt, `storage.sync` fehlt); `electron-chrome-extensions` ist in der aktuellen Version 4.10.0 **MIT-lizenziert** (LICENSE.md im installierten Paket geprüft; ältere Quellen, die GPL-3.0 nannten, sind überholt). Lizenz des Projekts bleibt damit frei wählbar.
6. **Phase 0 ist durch (Details in [docs/07](docs/07-phase0-ergebnisse.md)):** Electron-Shell, Command-Bar-Overlay, schlafende Tabs, Blocker und Bitwarden (bis zum Login) laufen. Tauri/WebView2 spart 80–430 MB, hat aber keine Erweiterungs-UI. **Speicher: leichter als Chrome im Leerlauf, mit 10 geladenen Tabs gleich schlecht; der Gewinn kommt nur von schlafenden Tabs.** Search-Niveau (42 MB) ist mit Electron nicht erreichbar. Mockups liegen in `spikes/s5-mockups/`.

## Wichtige Abgrenzung (Regel aus deiner CLAUDE.md)

- **Sync-Server / Docker auf deinem Server: ich baue und entwerfe das nicht.** Das ist Backend/Infrastruktur und liegt außerhalb meiner Frontend-Rolle. Im Plan steht nur die Client-Seite (was synchronisiert wird, wie die UI sich verhält) und eine offene Schnittstelle. Server-Teil übernimmst du oder ein anderes Tool.
- **Shell-Code (Electron-Main-Prozess, TypeScript) darfst du mir laut deiner Antwort geben.** Gilt nur für die Shell, nicht für Server/Sync-Backend.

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
