# 22 – Ausbau (2026-12-11): 36 Punkte aus der Ideensammlung

Quelle der Liste: Gespräch vom 2026-12-11 (Code, `docs/17`, `docs/20`, kurze Websuche zu Zen, Vivaldi, Arc, Dia, Opera Neon). Jeder Punkt hat hier einen ehrlichen Stand: **gebaut und getestet**, **gebaut, nicht in der echten App geprüft**, **gab es schon**, **nicht gebaut** (mit Grund).

Alle neuen reinen Module haben Unit-Tests (`test/unit/`). Die Fenster-Ebene (Overlay, Tabs, Tastenkürzel) prüft `test/e2e/ausbau.test.mjs`. Stand der letzten Läufe: 227 Unit-Tests grün; E2E 113 von 116 grün. Die drei roten sind zwei Tests in `appearance.test.mjs` (Space-Akzentfarbe, Akzent aus der Seite), die auch auf dem unveränderten Stand vom letzten Commit fehlschlagen, und ein Link-Hints-Test, der einmal im Gesamtlauf zu früh tippte und danach gehärtet wurde (danach 3 von 3 Läufen grün). Der Aufräum-Test hat einen echten Fehler gefunden: war der vordere Tab die jüngere Kopie, wurde nichts als doppelt erkannt. Native Rechtsklick-Menüs lassen sich mit Playwright nicht öffnen: ihr Inhalt ist deshalb als reine Funktion (`core/contextmenu.ts`) getestet, das Zusammenbauen der Einträge nicht.

## A. Deine Beobachtungen

| # | Stand | Wo |
|---|---|---|
| 1 Seitenmenü | **gebaut, Auswahl getestet.** Link, Bild, Medium, Auswahl, Eingabefeld, Rechtschreibung und Rahmen bekommen eigene Einträge zuerst. Die allgemeinen Einträge (Zurück, Neu laden, Lesezeichen, Drucken, Mehr) wandern dann in ein Untermenü „Seite“. Neu: Auswahl „= 14 kopieren“ bei Rechenaufgaben, „E-Mail schreiben“, „Adresse in neuem Tab öffnen“, privat suchen; Medien: Geschwindigkeit, Wiederholen; Eingabefeld: als reinen Text einfügen; Passwortfelder zeigen keine Suche | `core/contextmenu.ts`, `main/tabs.ts` `contextMenu` |
| 2 Tab- und Pin-Menü | **gebaut.** Schlafender Tab: „Aufwecken“ vorn. Tab mit Ton: „Stumm“ vorn. Pin: „Zurück zur Pin-Seite“, „Pin auf diese Seite setzen“, „Öffnen“, „Adresse kopieren“. Nicht anwendbare Einträge fehlen statt grau zu sein. Neu: „Zur Leseliste und schließen“ | `main/main.ts` `menu:tab`, `menu:pin`, `core/spaces.ts` `setPinUrl` |
| 3 Adressleiste | **gebaut.** Rechtsklick: Einfügen und öffnen, in neuem Tab, Adresse ohne Tracking kopieren, Markdown-Link, QR, Website-Info | `menu:address` |
| 4 UI kleiner | **gebaut.** Standard `ui_scale` 90 (vorher 100), Leisten 36 px statt 40, Tabs 30 statt 32, Felder 28 statt 30, Seitenleiste 196 statt 216. Die Looks „Ruhig“, „Nacht“, „Glas“, „Papier“ setzen jetzt 90, „Dicht“ 85. **Deine bestehende `config.toml` ist auf `ui_scale = 90` gestellt**; die anderen Werte gelten nur für neue Profile (dein `sidebar_width` bleibt) | `defaults/config.toml`, `ui/shell.css` |
| 5 Seite größer | **gebaut.** Rand um die Seite 2 px statt 4. Erststart-Fenster: 90 % des Bildschirms (mindestens 1280×800, höchstens 1760×1100). Dein gespeichertes Fenster bleibt, wie es ist. **Fokus-Modus** `Strg+Umschalt+F`: nur die Seite, alle Leisten und die Seitenleiste weg. Ohne Fensterknöpfe: schließen mit `Strg+W` oder `Alt+F4` | `main/main.ts` `defaultSize`, `focus_mode` |

## B. Verbinden

| # | Stand | Wo |
|---|---|---|
| 6 Volltextsuche | **gab es schon** für offene und schlafende Tabs (`?` in der Adressleiste). **Neu:** sie findet jetzt auch Notizen, Markierungen und die Leseliste, im Normalfall bis zu zwei Treffer unter „Gesammelt“. Verlauf-*Inhalte* werden nicht gespeichert (Datenschutz, Plattenplatz) | `core/suggest.ts`, `core/collected.ts` |
| 7 Gesammelt | **gebaut.** Markierungen, Seitennotizen und Leseliste in einer Liste, nach Datum. Befehl „Gesammelt exportieren“ schreibt Markdown. Eine eigene Ansicht im Fenster gibt es nicht, nur Suche und Export | `core/collected.ts`, Befehl `export_collected` |
| 8 Space bringt Einstellungen | **teilweise, nicht erweitert.** Es gab schon: Farbe pro Space (überschreibt den Akzent) und „isoliert“ (eigene Cookies). VPN, Blocker und Profil pro Space sind nicht gebaut: der Blocker hängt an der Sitzung, das VPN ist ein Proxy für den ganzen Browser | – |
| 9 Gruppen synchronisieren | **anders gelöst.** Tab-Gruppen bestehen aus offenen Tabs, und offene Tabs werden nie synchronisiert, also wäre es sinnlos. Stattdessen synchronisieren jetzt die gespeicherten **Sitzungen** (neue Sync-Art `snapshot`). Die Datensätze sind verschlüsselt wie die anderen, die Massen-Lösch-Sperre gilt auch dafür | `core/sync.ts` |
| 10 Gruppe als Sitzung | **gebaut.** Rechtsklick auf den Gruppenkopf: „Gruppe als Sitzung speichern“, öffnen unter Verlauf > Sitzungen | `group:menu` |
| 11 Schild | **gebaut.** Das Schloss in der Adressleiste zeigt die Zahl der blockierten Anfragen, die Website-Info listet die am häufigsten gestoppten Hosts. Der Schalter „nur hier ausschalten“ war schon da | `main/blocker.ts`, `site-info` |
| 12 Für später | **gebaut.** Tab-Menü „Zur Leseliste und schließen“; die Startseite zeigt die am längsten wartenden Links („seit 3 Tagen“) | `core/shelf.ts` |
| 13 Split als Pin | **gebaut.** Befehl „Geteilte Ansicht als einen Pin speichern“. Ein Klick auf den Pin öffnet beide Seiten nebeneinander. Pins mit zweiter Adresse synchronisieren mit | `core/spaces.ts` `addSplitPin`, `openPin` |
| 14 API: alle Befehle | **gebaut.** `GET /v1/commands`, `POST /v1/command`, `POST /v1/group`, MCP-Werkzeuge `list_commands`, `run_command`, `group_tabs`. Nur mit `allow_control`. **Gesperrt:** alles, was löscht oder das System ändert (Verlauf, Daten, Profil, Standardbrowser, VPN, Import/Export, Zusammenfassen, …) | `core/apicommands.ts` |
| 15 Look pro Space | **gab es schon:** der Akzent folgt der Space-Farbe. Ein ganzer Look pro Space ist nicht gebaut: ein Look schreibt die Konfiguration, das bei jedem Space-Wechsel zu tun wäre unruhig | – |
| 16 Mausgesten | **gebaut.** `[gestures]` in `config.toml`: Striche aus L R U D (bis zu drei) auf eine Aktion oder einen Befehl, leer = aus. Die bisherigen sechs Gesten sind jetzt die Standardwerte | `core/gestures.ts` |
| 17 Such-Kürzel mit Tab | **gebaut.** „yt“ tippen, Tab, dann Suchbegriff. Befehl „Diese Website als Suchkürzel hinzufügen“ liest die OpenSearch-Beschreibung der Seite und schreibt den Eintrag in `config.toml`. **Nicht geprüft** gegen eine echte Seite mit OpenSearch | `core/keywords.ts`, `OPENSEARCH` |
| 18 Downloads suchbar | **gebaut.** Dateiname in der Adressleiste, Enter zeigt die Datei im Ordner (nur Dateien der Download-Liste) | `core/suggest.ts` |

## C. Neu

| # | Stand | Wo |
|---|---|---|
| 19 Strg+N, zweites Fenster | **nicht gebaut.** Die App hat ein Fenster als Programm-Zustand (`win`, `ui`, `tabs` sind Modulvariablen). Ein zweites Fenster ist ein Umbau des Kerns, kein Zusatz. Als Ersatz gibt es die Sprungliste und die Kommandozeile (25) | – |
| 20 Aufräumen | **gebaut, getestet.** Befehl „Aufräumen“: doppelte Tabs, leere Tabs, und Tabs, die länger als `tabs.tidy_after_hours` (72) nicht angesehen wurden (kommen vorher auf die Leseliste). Gepinnte, gruppierte, wache und spielende Tabs bleiben. „Rückgängig“ holt alles auf einmal zurück | `core/tidy.ts` |
| 21 Flüchtige Tabs | **gebaut, aus.** `tabs.pin_links = "peek"`: Links auf andere Websites aus einem Pin öffnen als Vorschau. Standard bleibt `"tab"`: das war als Entscheidung für dich markiert | `core/config.ts` |
| 22 Adressleiste | **Zeitzonen gebaut** („zeit in tokio“, „14:30 berlin in new york“), ca. 55 Städte und Länder. Einheiten gab es schon. **Währungen nicht gebaut:** Kurse brauchen eine Netzanfrage, die Adressleiste sendet vor Enter nichts | `core/calc.ts` |
| 23 Berechtigungen | **gab es schon** (Einstellungen, Seite „Datenschutz“: Liste mit Widerrufen) | – |
| 24 Link-Hints | **gebaut.** `Alt+F`: Buchstaben an allen klickbaren Dingen, Tippen klickt, Esc bricht ab, Umschalt hält Links in einem neuen Tab. Mit einem E2E-Test gegen eine echte Seite | `core/hints.ts`, `linkHintsScript` |
| 25 Sprungliste, Kommandozeile | **gebaut.** `--new-tab`, `--private`, `--space=Name`, plus Adressen. Sprungliste der Taskleiste mit Neuer Tab, Privat und je Space. **Nur im installierten Programm** und nicht in der echten Taskleiste geprüft | `core/launch.ts` |
| 26 Download-Seite | **teilweise.** Die Download-Liste mit Suche gab es (Strg+J). **Fortsetzen nach Neustart nicht gebaut:** braucht die halbfertige Datei und eine Fortsetzen-Anfrage der Engine, das lässt sich ohne Neustart-Test nicht verlässlich bauen | – |
| 27 Startseite | **gebaut.** Regal „Für später“ und „Zuletzt geschlossen“ (`start.shelf`). Notizen stehen nicht dort | `core/shelf.ts` |
| 28 Fokus-Timer | **gebaut.** Befehl „Fokus-Timer“: `focus.minutes` (25) lang sind die Websites aus `focus.block` zu, die Leisten weg. Ein zweiter Aufruf beendet ihn. Gesperrt wird beim Laden der Hauptseite; Unterressourcen (eingebettete Videos) nicht | `core/focus.ts` |
| 29 Tab-Vorschau | **gebaut.** Zeiger 0,7 s auf einem Tab: Bild, Adresse, Speicher. Nur in der Seitenleiste links/rechts (oben, schmal und ausgeblendet gibt es keinen Platz, die Seite würde die Karte verdecken). Bilder liegen nur im Speicher | `ui.ts` `scheduleCard` |
| 30 Fehlerseite | **gebaut.** „Archivierte Version ansehen“ bei nicht erreichbar, abgelehnt, Zeitüberschreitung; nicht bei „kein Internet“ oder Zertifikat | `core/errors.ts` |
| 31 Zusammenfassen | **gebaut, aus, nicht gegen die echte API geprüft.** `[ai] enabled`, eigener Dienst und Schlüssel. Beim Befehl geht der Seitentext (höchstens 24.000 Zeichen) an den Dienst, sonst nie; private Tabs und die Schnittstelle sind ausgenommen. Ergebnis landet in den Seitennotizen. **Der Schlüssel steht im Klartext in `config.toml`** | `core/summarize.ts` |
| 32 Look teilen | **gebaut, getestet.** Befehle „Look exportieren“ und „Look importieren“. Eine fremde Datei darf nur Aussehen enthalten: feste Schlüsselliste, CSS ohne `@import` und `url()` ins Netz, Bausteine durch denselben Prüfer wie eigene. Der Import fragt vorher | `core/lookpack.ts` |

## D. Qualität und Betrieb

| # | Stand | Wo |
|---|---|---|
| 33 Ungeprüftes testen | **teilweise.** Neuer E2E-Test für die Zusätze dieser Runde. Die Liste aus `docs/17` (Bildschirmfreigabe, „Seite verlassen?“, Absturzseite, Strg+Mausrad, Rechtschreibung, Cookies beim Beenden, Ausschnitt) bleibt offen: dafür braucht es Systemdialoge, Kamera oder einen abgestürzten Prozess | `test/e2e/ausbau.test.mjs` |
| 34 Release | **vorbereitet, nicht ausgeführt.** `.github/workflows/release.yml` baut bei einem Tag `v*` den Installer und hängt ihn ans GitHub-Release; mit den Azure-Secrets wird signiert (die Konfiguration gab es schon). Ohne Konto bleibt er unsigniert. Ich habe die Workflow-Dateien nicht laufen lassen | `.github/workflows/` |
| 35 Sicherheit | **teilweise.** Dependabot (Electron und Werkzeuge getrennt) und ein `check`-Workflow (Typen und Unit-Tests bei jedem Push). Die CSP der Shell war schon streng (`default-src 'none'`) | `.github/` |
| 36 Barrierefreiheit | **teilweise.** Neu: Windows-Hochkontrast (`forced-colors`) mit Rahmen statt Tönung. Es gab schon: Fokusring, `prefers-reduced-motion`, ARIA-Rollen und Beschriftungen. Ein Screenreader-Durchlauf fand nicht statt. Widevine und Windows Hello bleiben wie in `docs/17` | `ui/shell.css` |

## Neue Einstellungen

`start.shelf`, `tabs.pin_links`, `tabs.tidy_after_hours`, `[focus] minutes/block`, `[ai] …`, `[gestures]`, `Space.sleepAfterMinutes`. Neue Tastenkürzel: `Strg+Umschalt+F` (Fokus), `Alt+F` (Link-Hints). Neue Befehle (`Strg+L`, dann `>`): Aufräumen, Fokus-Timer, Zusammenfassen, Look exportieren und importieren, Gesammelt exportieren, Split als Pin, Suchkürzel hinzufügen.

## Nachtrag: Ablage, Wiedereinstieg und sichere Grenzen

- **Gesammelt** ist jetzt zusätzlich als durchsuchbare Ansicht unter Einstellungen > Ablage erreichbar. Sie vereint Seitennotizen, Markierungen und Leseliste; die Adresssuche und der Markdown-Export bleiben verfügbar.
- **Sitzungen** zeigen eine Vorschau der gespeicherten Webseiten und lassen sich direkt aus dem Hauptmenü öffnen. Eine Sitzung speichert nur eine wiederöffnbare Seitenliste für den aktuellen Space, keine Cookies oder Verlaufseinträge.
- **Spaces** können die automatische Schlafzeit ihrer Tabs überschreiben oder den Leerlauf-Timer ausschalten. Der globale RAM-Schutz kann weiterhin Tabs schlafen legen.
- **Arc-Import** fragt vor der Übernahme nach und weist darauf hin, dass offene Arc-Tabs als Lesezeichen gespeichert, aber nicht geöffnet werden.
- **Blocker**: Website-Info erklärt, dass Hosts und Zähler keine konkrete Filterregel identifizieren. Die Regeln hängen an gemeinsam genutzten Browser-Sessions; ein temporärer Website-Bypass ist nicht sicher isolierbar und wird nicht angeboten.
- **Website-Anpassung** bleibt bei hostbezogenem Element-Ausblenden und CSS-Regeln. Element-Ausblenden wirkt direkt auf der Seite und kann über die Website-Info oder „Mehr“ zurückgesetzt werden; beliebige Skript-Mods und eine Sandbox gibt es nicht.
