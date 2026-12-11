# 16 – Vergleich mit Search (driceroland/Search)

Stand: 2026-12-11. Quelle für Search: README, CHANGELOG (bis 1.0.28), ROADMAP, SYNC, SECURITY, PERF-NOTES und die Kopfkommentare der Quelldateien. Den Code von Search habe ich nicht Zeile für Zeile geprüft, einen Build habe ich nicht versucht. Aussagen über Search sind Selbstangaben des Projekts.

## Grundunterschied

| | Search | Gusearch |
|---|---|---|
| Plattform | nur macOS (Swift, SwiftUI, WKWebView) | Windows (Electron, Chromium), macOS/Linux vorbereitet |
| Umfang | etwa 330 Quelldateien in `Sources/Search`, dazu ein DevTools-Plugin mit über 100 Dateien | einige tausend Zeilen TypeScript, dazu die Zusatzmodule dieses Stands |
| Größe | etwa 14 MB, WebKit vom System | Electron, deutlich größer (siehe Doku 07) |
| Erweiterungen | Chrome-Erweiterungen über `WKWebExtension` plus eine große Shim-Schicht für fehlende APIs | Chrome-Erweiterungen über `electron-chrome-extensions` (Bitwarden läuft bis zum Login) |
| Anpassung | bewusst kurze Einstellungen | `config.toml`, eigenes CSS, Themes, Bausteine, Kürzel-Editor, Regeln pro Website |
| Sync | iCloud (CloudKit), Ende-zu-Ende verschlüsselt | eigener Server, Client fertig, Server nicht Teil dieses Projekts |
| Passwörter | eigener Tresor in der macOS-Keychain, Passkeys | bewusst nicht: Bitwarden als Erweiterung |
| KI | lokales Modell und eigene Schlüssel (noch nicht ausgeliefert) | bewusst nicht (Anti-Ziel in Doku 04) |

## Was beide haben

Tabs links oder oben, Pins, Spaces, private Tabs, schlafende Tabs, geteilte Ansicht, Elemente verbergen, Lesemodus, Video schwebend, Adressfeld mit Verlauf und Lesezeichen, Werbeblocker vor dem Seitenaufbau, Berechtigungsabfragen pro Website, Lesezeichen-Import, Tastenkürzel, Hell und Dunkel, Chrome-Erweiterungen, Sync von Lesezeichen, Spaces und Pins, keine Telemetrie.

## Was Gusearch jetzt zusätzlich von Search hat (dieser Stand)

| Funktion | Wo | Bedienung |
|---|---|---|
| Kürzel vor der Suche („yt Katzen“) | `core/keywords.ts` | `[[keywords]]` in `config.toml` |
| Tracking-Parameter entfernen (utm_*, fbclid, gclid …) | `core/cleanlink.ts` | Einstellungen > Datenschutz, `privacy.clean_links`, standardmäßig an |
| Ungefragte Pop-ups blockieren | `core/popups.ts` | `privacy.block_popups`, standardmäßig an. Ein Fenster nur innerhalb von 5 Sekunden nach Klick oder Taste, ein Fenster pro Klick, ein Seitenwechsel setzt die Frist zurück |
| Vorschau eines Links über der Seite (Peek) | `main/tabs.ts` | Rechtsklick auf Link > „Link als Vorschau öffnen“. Esc schließt, Strg+Enter behält als Tab |
| Dunkle Seite erzwingen (Dusk) | `core/dusk.ts` | Befehl „Dunkle Seite erzwingen“ oder `[[sites]] dark = true` |
| Webmail für mailto:-Links | `core/mail.ts` | `search.mail` |
| Proxy für alles | `core/proxy.ts` | `privacy.proxy` (http, https, socks4, socks5) |
| Globales Schnellstart-Kürzel | `main/main.ts` | `window.launcher_key`, standardmäßig aus |
| Inaktive Tabs von selbst schließen | `main/tabs.ts` | `tabs.close_after_hours`, standardmäßig aus. Gepinnte, wach gehaltene, aktive und Tabs mit Ton bleiben. Strg+Umschalt+T holt sie zurück |
| Daten einer Website löschen und neu laden | `main/main.ts` | Befehl „Daten dieser Website löschen und neu laden“ |
| Seite als Bild oder PDF speichern | `main/main.ts` | Befehle „Seite als Bild speichern“, „Seite als PDF speichern“ |
| Lesezeichen und Verlauf exportieren | `core/exporter.ts` | Befehle „Lesezeichen exportieren“, „Verlauf exportieren“ |
| Downloads-Liste | `main/downloads.ts` | Einstellungen > Bibliothek > Downloads |

## Bewusst nicht übernommen

| Funktion von Search | Grund |
|---|---|
| Eigener Passwort-Tresor, Passkeys, Karten und Adressen | Doku 04: Passwörter nicht selbst bauen. Bitwarden deckt es ab |
| KI-Seitenzusammenfassung und Fragen an die Seite | Anti-Ziel „überladen“, braucht Modell oder Schlüssel |
| Übersetzen auf dem Mac | braucht ein Modell oder einen Dienst, Anfragen würden das Gerät verlassen |
| iCloud-Sync, Handoff, AppleScript | nur macOS |
| Tab-Gruppen | Spaces und Pins decken es ab. Eine dritte Ebene würde die Seitenleiste wieder füllen |
| Little Window für Links aus anderen Apps | Ein zweiter Fenstertyp, Gusearch öffnet solche Links als Tab |
| Userscripts | Erweiterungen (zum Beispiel Tampermonkey) decken es ab, Seiten-JS mit Shell-Zugriff ist ein Anti-Ziel |
| Glass-Fenster, Wandbilder, Themes-Galerie | Optik, über Themes und eigenes CSS erreichbar |
| Agenten-Schnittstelle (MCP) | nicht Teil der Ziele |
| Markdown-Dokument-Tabs, Autoscroll, Text-Ersetzung | Randfunktionen |
| Selbst-Updater | offen, braucht Signierung und Verteilung (Doku 09) |

## Was Gusearch hat, Search nicht

`config.toml` als einzige Quelle der Wahrheit, eigenes CSS und Themes für die gesamte Oberfläche, Bausteine-Bibliothek, Layout-Editor, Kürzel-Editor, Regeln pro Website (Zoom, CSS, dunkel), Windows-Unterstützung und Chrome-Erweiterungen mit echter Oberfläche (Popups, Symbolleiste).

## Grenzen dieses Stands

- **In der echten App getestet:** Entfernen der Tracking-Parameter (getippt und per Klick) und der Pop-up-Blocker (`test/e2e/extras.test.mjs`). Die reinen Module haben Unit-Tests (`test/unit/extras.test.ts`).
- **Nicht in der echten App geprüft:** Peek (nur über das native Kontextmenü erreichbar), Dusk auf echten Seiten, die Webmail-Umleitung für mailto:, der Proxy gegen einen echten Proxy, das globale Kürzel, das Schließen nach Stunden, Bild- und PDF-Export samt Dateidialog der Exporte, die Downloads-Liste. Bitte von Hand ausprobieren.
- Der Pop-up-Blocker erlaubt nach einem Klick ein Fenster, auch wenn der Klick auf einer leeren Stelle war. Er blockiert ungefragte Fenster, aber keine Pop-unders, die ein echter Klick auslöst.
- Dusk kehrt die Seite um und dreht Bilder zurück. Seiten, die schon dunkel sind, werden dadurch hell. Für sie den Befehl wieder ausschalten.
- Die Bereinigung greift auch bei Formular-Zielen: Ein Formular, das per POST an eine Adresse mit `utm_*` sendet, würde als GET geladen. Das ist selten und nur mit Tracking-Parametern in der Ziel-Adresse möglich.
- Die e2e-Dateien melden am Ende `EPERM` beim Löschen des Temp-Profils, die einzelnen Tests laufen durch. Ob das schon vor diesen Änderungen so war, habe ich nicht geprüft.
- Während dieser Arbeit hat eine zweite Sitzung dieselben Dateien verändert (zum Beispiel `ui.ts`, `types.ts`, `index.html`). Zum Zeitpunkt dieses Stands meldet `tsc` Fehler in `ui.ts`, die aus deren unfertigen Änderungen stammen (`splitRatio`, `peekUrl`, `calc`).
