# 02 – Referenzen: Search und Zen

Alle Zahlen sind Selbstangaben der Projekte, nicht unabhängig geprüft. Stand der Seiten: 2026-12-10.

## Search (searchbrowser.app / github.com/driceroland/Search)

**Was es ist:** kleiner, schneller, ruhiger Mac-Browser von Office Commun. WebKit, Swift 6, SwiftUI, MIT-Lizenz, ~42.000 Zeilen, keine Abhängigkeiten, 16,2 MB Download (Version 1.0.28), macOS 14+. 4,7k GitHub-Sterne.

**Gemessener Ruhe-Speicher laut Search:** 42 MB (M3 Pro, Median von drei Läufen) gegen Chrome 356, Zen 590, Helium 276, Ardia 261 MB. Achtung: das ist der Zustand ohne geladene Seite. Eine Seite startet einen WebContent-Prozess und kostet zusätzlich.

### Wie Search leicht bleibt (PERF-NOTES.md, Stand 25.11.2026)

- **Lazy Tabs:** Eine `WKWebView` wird erst beim ersten Besuch gebaut. Wiederhergestellte Tabs kosten nichts, bis man sie anklickt. ~110 KB pro zusätzlichem (nicht geladenem) Tab.
- **Prozesse erst bei Bedarf starten:** Im Ruhezustand lief nur der Hauptprozess. Der GPU-Prozess wurde bis zur ersten Tasteneingabe im Adressfeld verzögert, der Netzwerk-Prozess bis zur ersten echten Navigation. Ergebnis: 66 → 40,8 MB, 1 statt 3 Prozesse. Kosten: ~110 ms einmalig beim ersten Laden, versteckt durch Vorwärmen beim ersten Klick/Tastendruck.
- **Fenster-Snapshot abschalten** (`disableSnapshotRestoration`): 16 MB Fixkosten gespart.
- **Sleeping Tabs:** "20 schwere Tabs: 3,4 GB → 0,4 GB bei 19 schlafenden" laut Website. Pro Seite "Keep Awake" als Ausnahme.
- **Werbeblocker im Netzwerk-Stack:** `WKContentRuleList` einmal kompiliert, wird in WebKit durchgesetzt, bevor eine Anfrage rausgeht → keine JS-Laufzeitkosten.
- **Gefundene Fallen:** SwiftUI-Listen mit 400 Zeilen kosteten ~85–90 % der Hauptthread-Zeit; Lösung war "Windowing" (nur sichtbare Zeilen bauen). Übertragbar: **Tab-Liste virtualisieren** (bei uns DOM-Liste, nicht SwiftUI). Außerdem: Speicher in "footprint" messen, nicht in RSS (130 MB statt 271 MB beim gleichen Lauf).
- Offenes Problem bei Search: Hauptprozess wächst über Tage ("find what accumulates"). Wir sollten Langzeit-Speichertests von Anfang an einplanen.

### Funktionen, die wir übernehmen wollen (Verhalten)

Ein Feld für URL und Suche mit lokalem Verlauf und **null Netzwerk bis Return**; Tabs links oder oben (umschaltbar), angepinnte Tabs als Buchstabe/Favicon; Spaces mit Farbe; Split View; Sleeping/Lazy Tabs; Reading Mode; Hide Element pro Seite (am Dokumentstart eingefügt); Floating Video; Peek auf Links; Zoom und eigenes CSS pro Seite; Tab-Wechsler per Befehl (`Cmd+K`); Rückgängig für geschlossene Tabs; **Passwörter nur anbieten, nie automatisch einfügen**; stille Updates (täglich prüfen, signiert, beim nächsten Start tauschen, nie selbst neu starten); eine Datenschutz-Tabelle, die zeigt, wo welche Daten liegen.

### Funktionen, die wir bewusst nicht übernehmen (Anti-Ziele)

Search hat eine lange Wunschliste (~170 Einträge in ROADMAP.md: Tab-Gruppen, Little Windows, Raycast-Erweiterung, Übersetzung ...). Für uns gilt: **erst der Kern, alles andere als Plugin/Mod.** Search lehnt selbst vieles als "not planned" ab (Startseite, Lesezeichen-Sidebar, Anpassungsseite: "Settings stays short"). Das ist bei uns umgekehrt: Wir wollen die tiefe Anpassbarkeit, die Search verweigert.

### Sync bei Search (SYNC.md) – Datenmodell als Vorlage

(Nur das Client-Modell; Search nutzt iCloud/CloudKit, wir bräuchten einen eigenen Transport – Server-Teil nicht von mir.)

- Synchronisiert: offene Tabs (pro Gerät, nur vom Gerät selbst geschrieben), Pins pro Space, Lesezeichen, Spaces, Pin-Ordner, Einstellungen.
- **Nie synchronisiert:** Verlauf, Passwörter, Seitendaten, private Tabs.
- Regeln, die sich zu übernehmen lohnen: "Latest wins pro Datensatz" mit Zeitstempel; beim ersten Beitreten zuerst alles holen, dann vereinigen (nie vorher schreiben); **leere Listen nie versehentlich schreiben** (ein Bug mit Datenverlust, Issue #1764); unbekannte Felder durchreichen (Vorwärtskompatibilität); kein Echo (zuletzt gelesenes JSON merken, nur bei Änderung senden); Sync abschalten löscht den eigenen Gerätedatensatz; Ende-zu-Ende-verschlüsselter Payload, nur der Zeitstempel im Klartext.
- Große Lesezeichenbäume werden in Teile von ≤700.000 Bytes geschnitten (Record-Limit ~1 MB bei CloudKit); bei uns nur relevant, wenn unser Transport ähnliche Limits hat.

### Weitere nützliche Ideen

- Testzugang: ein Entwickler-Schalter öffnet einen Socket, über den Skripte die laufende App steuern (isolierte Testwelten, Token). Für uns: ein Test-Hook von Anfang an, passt zu Playwright-basierten Tests.
- Agent-Steuerung nur opt-in, mit sichtbarer Anzeige und Stop-Knopf, begrenzt auf eigene Tabs.
- Abwarten, bevor man baut: Search lehnt Sites-als-Apps, Vim-Modus, Proxy-Erweiterungen u. a. ab.

### Grenzen von Search (für unsere Entscheidung)

Nur macOS 14+, nur ein Fenster, WebKit-Kompatibilitätsgrenzen, Chrome-Erweiterungen über Shims (Bitwarden, NordPass, 1Password machen laut Roadmap noch Probleme), Sync deckt Verlauf/Passwörter nicht ab, "Accounts and sync: no server" – sie bauen bewusst keinen Server.

## Zen (zen-browser.app / github.com/zen-browser)

**Was es ist:** Firefox-Fork, MPL-2.0, 46,2k Sterne, 821 offene Issues, ~7.300 Commits, Beta-Status ("b"-Versionen).

**Funktionen:** Workspaces (heißen in den Release-Notes "Spaces", inkl. Sperren, Routing, Teilen per Link), vertikale Tabs, Split View (in 1.26b überarbeitet), Glance (Link-Vorschau), Compact Mode, Essentials, Boosts, Little Zen (kleines separates Fenster), Library, Live Folders, Integrationen (Google Calendar/Gmail-Vorschau), Developer Mode, eigene Einstellungen, Mods (77 Community-CSS/JS-Themes), Importer für Arc/Dia/Chrome, Sync.

**Warum es sich für dich "überladen" anfühlt:** Die Seite wirbt selbst mit "packed with features". Die Liste oben zeigt Integrationen und Sonderfenster, die nichts mit Surfen zu tun haben. Aus der Doku lässt sich das nur ablesen, nicht belegen (kein Quelltext gegen Gefühl geprüft).

**Performance laut Zen (Release-Notes, konkret aber selbst berichtet):** PDF-Viewer bis 45 % schneller, mehrere Speicherlecks behoben (1.23.2b, 1.23.3b, 1.24b, 1.25b), Tabs in Split/Glance werden bei knappem Speicher entladen (1.24.3b). Keine Gesamtzahlen.

**Was wir von Zen mitnehmen:** das Mod-System als Idee (CSS/JS-Themes, Marktplatz), Spaces mit Routing, Compact Mode, Glance. **Was wir nicht mitnehmen:** die Abhängigkeit von Firefox-Interna, die Integrationen, die Fenstertypen.

**Wartungsaufwand eines Forks:** Wie Zen Patches auf neue Firefox-Versionen rebased, steht nicht in der gelesenen Dokumentation (nur der Befehlsablauf `npm run export`/`import`). Die Indizien (13 Personen, wöchentliche Patch-Releases, eigener Update-Server, Prototyp-Tooling) sprechen für hohen Dauerbetrieb.

## Nicht gelesen / offene Lücken

- Searchs `CHANGELOG.md`, `NOTES.md`, `SECURITY.md` und die `ideas/`-Notizen.
- Zens CONTRIBUTING.md und die Rebase-Skripte.
- Unabhängige Benchmarks für beide Browser (keine gefunden).
