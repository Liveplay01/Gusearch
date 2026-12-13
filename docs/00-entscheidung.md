# 00 – Ursprüngliche Recherche und Architekturentscheidung

Stand der Entscheidung vor dem Bau. Sie erklärt, warum Gusearch so aufgebaut ist, und beschreibt nicht den heutigen Funktionsumfang.

1. **Search ist nicht portierbar.** Es ist ~42.000 Zeilen Swift/SwiftUI auf `WKWebView`. Das Search-Roadmap-Dokument sagt selbst zu Windows/Linux: "nothing to carry over". Wir können Search als Vorbild für Verhalten und Design nehmen, nicht als Codebasis.
2. **Einen Engine-Fork (Firefox/Chromium) zu pflegen ist das Gegenteil von "wenig Aufwand".** Zen, die Referenz, braucht ein Kernteam von ~13 Leuten, 30 GB Build-Platz und folgt Firefox im ~4-Wochen-Takt. Ein Fork widerspricht dem Ziel "leicht" (Firefox-Prozessmodell) und dem Ziel "ich pflege das allein".
3. **Eigene Shell statt Fork.** Die Browser-Oberfläche (Tabs, Adressfeld, Spaces, Einstellungen) ist unser Code in Web-Technologie; weil sie selbst HTML/CSS ist, ist "100 % anpassbar" fast geschenkt.
4. **Entscheidung (nur Windows, Chrome-Add-ons gewünscht): Electron `WebContentsView` als Hauptweg.** Grund: Chrome-Erweiterungen brauchen Browser-UI (Popups, Toolbar-Icons). Bei WebView2/Tauri müssten wir die komplett selbst bauen, bei Electron gibt es `electron-chrome-extensions`. Der Shell-Code ist TypeScript, kein Rust nötig.
5. **Kosten und Risiken von Electron:** mehr Speicher und größerer Installer als Tauri/Search; wir müssen Electron regelmäßig aktualisieren (Sicherheit); Electrons Erweiterungs-Support ist teilweise (`chrome.tabs` eingeschränkt, `storage.sync` fehlt); `electron-chrome-extensions` ist in der aktuellen Version 4.10.0 **MIT-lizenziert** (LICENSE.md im installierten Paket geprüft; ältere Quellen, die GPL-3.0 nannten, sind überholt).
6. **Phase 0 ist durch (Details in [07](07-phase0-ergebnisse.md)):** Electron-Shell, Command-Bar-Overlay, schlafende Tabs, Blocker und Bitwarden (bis zum Login) laufen. Tauri/WebView2 spart 80–430 MB, hat aber keine Erweiterungs-UI. **Speicher: leichter als Chrome im Leerlauf, mit 10 geladenen Tabs gleich schlecht; der Gewinn kommt nur von schlafenden Tabs.** Search-Niveau (42 MB) ist mit Electron nicht erreichbar. Mockups liegen in `spikes/s5-mockups/`.

## Wie verlässlich ist die Recherche?

Jede Aussage in den Recherche-Dateien ist markiert: **[Quelle]** = in einer gelesenen Seite belegt, **[Eigenwissen]** = nicht in dieser Recherche geprüft, **[Annahme]** = Hypothese, die ein Spike prüfen muss. Zahlen aus Search/Zen sind Selbstangaben der Projekte, keine unabhängigen Messungen.
