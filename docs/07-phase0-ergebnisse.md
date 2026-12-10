# 07 – Phase 0: Ergebnisse (Stand 2026-12-10)

Code (alles Wegwerf-Prototypen, nicht fürs Produkt):
- `spikes/s1-electron/` Electron-Shell, Erweiterungen, Blocker-Test
- `spikes/s2-tauri/` Tauri-2-Vergleich mit WebView2
- `spikes/s5-mockups/` statische Oberflächen-Mockups (Hell/Dunkel, vier Ansichten)
- `spikes/measure-browser.ps1` Messung von Chrome und Zen

Gemessen auf deinem Windows-11-Rechner. Electron 45.7.0 (Chromium 156), Tauri 2 mit dem installierten WebView2-Runtime, `electron-chrome-extensions` 4.10.0 (MIT), `electron-chrome-web-store` 0.13.0, `@ghostery/adblocker-electron` 2.20.3 (MPL-2.0).

## Status

| Spike | Status | Ergebnis |
|---|---|---|
| S1 Electron-Shell | **bestanden** | Tab pro `WebContentsView`, Command-Bar-Overlay liegt sauber über der Seite (Screenshot), Tastenkürzel aus der Seite zur UI weitergereicht |
| S2 Tauri/WebView2 | **gemessen, nicht gewählt** | Läuft; spart 17–25 % Speicher gegenüber Electron, Exe 3,3 MB; aber keine Erweiterungs-UI (siehe unten) |
| S3 Messung | **erledigt (je 1 Lauf)** | Tabelle unten, Vorbehalte beachten |
| S4 Blocker | **bestanden** | Engine-nahes Blocken via `webRequest` mit Ghostery-Listen funktioniert |
| S5 Mockups | **erledigt** | Vier Ansichten, Hell/Dunkel, Einstellungen mit Live-`config.toml` |
| S6 Sleep | **bestanden** | Schlafender Tab gibt den Renderer-Prozess frei |
| S7 Bitwarden | **bestanden bis zum Tresor-Login** | Installation, Manifest V3, Icon, Popup mit Login-Seite sichtbar. **Nicht getestet:** Login, Autofill (brauchen deine Zugangsdaten, die ich nicht anfasse) |

## Speicher (MB)

Gleiches Szenario überall: 1 leerer Tab; 10 Seiten (Wikipedia, Hacker News, GitHub, MDN, example.com/.org, IANA, python.org, nodejs.org, electronjs.org); bei Electron/Tauri zusätzlich 9 von 10 Tabs schlafend.

| | Prozesse | Working Set | Privat |
|---|---|---|---|
| **Electron**, 1 leerer Tab | 6 | 475 | 223 |
| Electron, 10 Tabs wach | 15 | 1748 | 918 |
| Electron, 10 Tabs, 9 schlafen | 6 | 708 | 445 |
| **Tauri/WebView2**, 1 leerer Tab | 8 | 394 | 183 (commit) |
| Tauri, 10 Tabs wach | 17 | 1320 | 731 (commit) |
| Tauri, 10 Tabs, 9 schlafen | 8 | 561 | 339 (commit) |
| Chrome, 1 leerer Tab | 11 | 571 | 350 (commit) |
| Chrome, 10 Seiten | 17 | 1288 | 697 (commit) |
| Zen, 1 leerer Tab | 14 | 1367 | 1138 (commit) |
| Zen, 10 Seiten | 31 | 2790 | 2390 (commit) |

**Vorbehalte:** Je ein Lauf (bei Tauri zwei, Werte ±1 %). Electron "privat" kommt aus `app.getAppMetrics()`, die anderen aus `PrivateMemorySize64` (Commit, höher). **Working Set ist der einzig halbwegs vergleichbare Wert**, zählt aber geteilte Seiten mehrfach. Wartezeiten unterschiedlich (Electron 15 s, Tauri 20 s, Chrome 45 s, Zen 50 s). Chrome mit leerem Profil ohne Erweiterungen; Zen mit frischem Profil (deine laufende Sitzung zählt nicht).

**Lesart:**
1. Im Leerlauf ist unsere Electron-Shell leichter als Chrome (475 vs. 571) und weit leichter als Zen (1367). Search wirbt mit 42 MB (nativer Prozess, ohne Seite): **das erreichen wir nicht.**
2. Mit 10 geladenen Tabs ist Electron **nicht besser** als Chrome (1748 vs. 1288). Der Gewinn kommt vom Schlafen (~1000 MB bei 9 schlafenden).
3. Tauri/WebView2 spart gegenüber Electron rund 80 MB im Leerlauf, ~430 MB mit 10 Tabs, ~150 MB mit schlafenden Tabs. Es liegt gleichauf mit Chrome. Hauptgrund für den Vorsprung gegenüber Electron ist nicht eine leichtere Engine (beide Chromium), sondern weniger Shell-Overhead.
4. **Größe:** Tauri-Exe 3,3 MB (+ systemweites WebView2). Electron entpackt 358 MB (`electron.exe` allein 250 MB, Sprachdateien 49 MB); gepackter Installer wäre kleiner, Zahl nicht gemessen.

## Warum trotzdem Electron

- **Chrome-Erweiterungen sind Pflicht (Bitwarden).** Bei Electron erledigt `electron-chrome-extensions` die Erweiterungs-UI (Aktions-Icon, Popup, Badge); mit WebView2 müssten wir sie komplett selbst bauen. Das hat der Spike gezeigt: das Bitwarden-Popup lief nach einer kleinen Ausrichtungs-Korrektur (`alignment="bottom right"`).
- **Overlays:** In Electron liegen Command-Bar und Dropdowns einfach über der Seite (UI-View auf Vollfläche stellen). Bei Tauri war das nur über eine zusätzlich erzeugte Overlay-WebView lösbar: **155–170 ms** pro Öffnen plus ein weiterer Prozess (8 → 9). Die Stapelreihenfolge habe ich dort **nicht visuell geprüft** (siehe Fehlschlag unten).
- **Kosten der Wahl:** ~80–430 MB mehr als Tauri, größerer Installer, Pflicht zum Electron-Update.

**Offen für dich:** Falls Gewicht stärker zählt als Bitwarden-im-Browser, wäre Tauri mit Bitwarden als Webseite/Desktop-App und eigener Autofill-Lösung die Alternative. Das ändert den Charakter des Projekts; ich empfehle es nicht.

## Blocker (S4)

`@ghostery/adblocker-electron` mit den fertigen Listen "Ads and Tracking", `webRequest` in der Session, 15 s Wartezeit pro Seite:

| Seite | ohne Blocker (Ladezeit) | mit Blocker (Ladezeit) | blockiert |
|---|---|---|---|
| cnn.com | 1578 ms | 1986 ms | 1 |
| spiegel.de | 1051 ms | 761 ms | 3 |
| theguardian.com | 1485 ms | 557 ms | 12 |

Listen laden dauerte 857 ms (vom Ghostery-Server). Aussage: **Es funktioniert und kostet keinen messbaren Speicher.** Wenige Treffer, weil ein EU-Besuch ohne Zustimmung kaum Werbung lädt. Für Produkt: Listen mitliefern und nur auf Wunsch aktualisieren (Datenschutz), nicht automatisch vom Server laden.

## Erweiterungen (S7)

- Bitwarden 2026.11.0, Manifest V3, Installation aus dem Chrome Web Store mit `electron-chrome-web-store` ohne Probleme.
- Aktions-Icon in unserer UI; Klick öffnet das Popup mit Login-Seite. Ursache des anfänglich "fehlenden" Popups: Es ist ein eigenes Fenster, das rechts vom Icon ausgerichtet werden muss; und mein Screenshot-Test nahm ihm den Fokus (Popup schließt bei Fokusverlust).
- `chrome.storage.sync` läuft als Fallback auf `local`.
- **Nicht geprüft:** Login, Autofill, Hintergrund-Skript im Dauerbetrieb. Für den Test wären deine Zugangsdaten nötig. Ich habe sie nicht verwendet und empfehle, den Test selbst zu machen: Spike starten (`cd spikes/s1-electron && npm start`), "Bitwarden installieren" klicken, Icon öffnen, einloggen, eine Testseite mit Login-Feld.

## Mockups (S5)

`spikes/s5-mockups/index.html` (lokal per `python -m http.server` öffnen). Vier Ansichten, Hell und Dunkel:
- **Browsen:** Spaces als Segmentschalter mit gleitender Markierung, vier angepinnte Seiten, Tab-Liste mit Zuständen (aktiv, läuft Ton, schläft), Seitenkarte mit Adress-Pille.
- **Command-Bar:** 52-px-Pille mit Akzentrand, Vorschläge nach Offene Tabs / Verlauf / Suche, Fußzeile mit Tastenhinweisen und dem Satz "Nichts wird gesendet, bis du Enter drückst."
- **Kompakt:** Rail mit Symbolen und schwebendes Dock für Spaces (invertierte Pille wie auf gustaff.dev).
- **Einstellungen:** Farbschema, 5 Akzentfarben, Tab-Eckenradius (Schieber), Dichte, Seitenleiste links/rechts/kompakt, Tastenkürzel. Rechts eine **live mitlaufende `config.toml`**, die das Versprechen "alles in einer Textdatei" zeigt. Alle Regler wirken wirklich.

Designentscheidungen: Operate-Modus (vertraut statt auffällig), eine Schriftfamilie (Inter, selbst gehostet), Akzent nur für Auswahl und Status, gezeichnete SVG-Icons statt Glyphen, **kein Blur** (die Seite gustaff.dev schreibt "no gradients, no blur" in ihr Stylesheet), Bewegung nur 150–280 ms mit State-Bezug, `prefers-reduced-motion` respektiert, Scrollbars und Auswahlfarbe aus der Palette.

Detektor-Ergebnis (Impeccable): behoben wurde ein echter Kontrastfehler (schlafende Tab-Buchstaben 3,7:1). **Stehen gelassen:** drei "cramped-padding"-Warnungen bei Zeilen fester Höhe mit zentriertem Einzeiler (Fehlalarm, Abstand entsteht durch Höhe), "monotonous-spacing" (4 px, kommt aus deiner Skala), "bounce-easing" für `--ease-spring` (deine Website-Kurve, überschwingt nicht), "overused-font" Inter (Website-Schrift, siehe oben).

Emil-Review (Haiku-Agent, statisch gelesen) eingearbeitet: Command-Bar öffnet ohne Animation (Tastaturaktion, oft benutzt), Fokus kehrt nach Esc zum Auslöser zurück, Schließen des aktiven Tabs wählt den Nachbarn und gibt ihm den Fokus, Press-Feedback (`scale(.97)/.98`) für Tabs, Segmente und Spaces, Dauern aus Tokens statt Literalen, `prefers-reduced-motion` behält Farbwechsel, Hover-Indikator der Tabs nur bei Tastaturfokus auf dem Schließen-Knopf. Per Browser geprüft: Fokus-Rückgabe, Tab-Auswahl nach Schließen, keine Konsolenfehler. **Bewusst nicht übernommen:** `@media (hover: hover)` um alle Hover-Regeln (Desktop mit Maus, Touch-Laptops später) und Crossfade zwischen Status- und Schließen-Symbol.

Noch nicht geprüft: Pfeiltasten in der Tab-Liste, echte Screenreader-Tests, Fenster unter 1000 px, Fokus-Falle in der Command-Bar.

## Sicherheit und Datenschutz – Funde

- **`electron-chrome-web-store` bringt `adm-zip` mit bekannten Schwachstellen** (`npm audit`: 1 hoch, 1 mittel; Symlink-Überschreiben, Dekompressions-Bomben, SUID-Bits). Das Paket entpackt Erweiterungsarchive aus dem Netz. Fürs Produkt: eigene sichere Entpack-Routine oder Fork. Im Spike hingenommen, Spike-Profil liegt getrennt in `%APPDATA%\gusearch-spike-s1`.
- **`autoUpdate` standardmäßig an** (Anfrage alle 5 Stunden an Google). Im Spike abgeschaltet.
- **Ghostery-Listen** kommen vom Ghostery-Server (Datenschutz-Frage fürs Produkt).
- Wenige, junge Abhängigkeiten.

## Fehlschläge und Korrekturen (ehrlich)

- Zwei meiner Screenshot-Versuche haben **deinen Desktop** statt des Spike-Fensters erfasst (Tauri-Test, weil Windows das Fenster nicht nach vorn ließ). Ich habe beide Bilder beim Prüfen selbst gesehen (Inhalt: ein Video-Fenster), sie aber sofort gelöscht, nicht kopiert und nirgends hochgeladen; die Bildschirmaufnahme im Tauri-Skript ist entfernt. Die Electron-Screenshots (S1) erfassen nur die Fensterfläche.
- Meine frühere Aussage "electron-chrome-extensions ist GPL" war falsch (MIT); korrigiert.
- Der erste Rust-Build scheiterte an Dateisperren im Projektordner (vermutlich Virenscanner). Lösung: Build-Ordner außerhalb (`%TEMP%\gus-s2-target`). Für die Entwicklung merken: Build-Ausgaben nicht in `c:\Gusearch` legen oder den Ordner vom Scanner ausnehmen.
- Das Overlay der Tauri-Variante wurde **nicht visuell bestätigt**.

## Folgerungen für Dokument 04

- Ziel "Shell-Prozess unter 60 MB": **verfehlt** mit Electron (≈220 MB privat bei einem Tab). Vorschlag: Zielwert auf "Leerlauf unter Chrome, 10 Tabs mit Schlafen unter 800 MB Working Set" ändern.
- Schlafende Tabs sind der Haupthebel, nicht die Shell. Aggressive Standardwerte (z. B. nach 5–10 Minuten) und gute Sichtbarkeit in der UI (Mockup: Mond-Symbol, Zähler in der Fußzeile).
- Optionale zweite Ebene: **Prozessmodell von Chromium** begrenzen (z. B. `--renderer-process-limit`) [Eigenwissen, nicht geprüft].

## Offene Punkte

1. Bitwarden-Login und Autofill durch dich testen (Anleitung oben).
2. Faire Wiederholung der Messung (Median aus 5 Läufen, gleiche Wartezeit, gleiche Metrik).
3. Taste/Impeccable-Review der Mockups auf Tastatur und schmale Fenster.
4. Entscheidung: Electron festziehen und Phase 1 beginnen (siehe Roadmap).

## Ordnerhinweis

In `c:\Gusearch\Gusearch\` liegt ein verschachtelter Ordner mit `.git`. Nicht angefasst. Bevor wir Git nutzen: klären, ob `c:\Gusearch` selbst das Repo wird.
