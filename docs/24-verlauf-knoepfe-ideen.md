# 24 – Verlauf überall löschbar, versteckte Knöpfe, vier neue Eigenheiten (2026-12-11)

## Verlauf in der Befehlsleiste

- **Fehler behoben:** `Strg+L` setzt die Adresse der aktuellen Seite ins Feld. Die Liste zeigte deshalb nur Treffer *für diese Adresse*, nie die letzten Seiten. Jetzt gilt: solange das Feld unberührt ist, zeigt die Liste offene Tabs (5), Lesezeichen (3) und die letzten **8** besuchten Seiten (`EMPTY_HISTORY_ROWS`). Nichts ist vorgewählt, Enter lädt die Adresse im Feld neu, Pfeil nach unten wählt die erste Zeile. Die aktuelle Seite taucht nicht doppelt im Verlauf auf.
- **Kleines × rechts** in jeder Verlaufszeile, sichtbar beim Darüberfahren (oder bei Tastaturfokus). Es löscht nur diesen Besuch, öffnet nichts und lässt die Leiste offen.
- Dasselbe × gibt es in der **Bibliothek** (Verlauf, Lesezeichen, Downloads, Sitzungen; vorher ein Knopf „Entfernen“) und auf der **Startseite** bei den Schnellzugriffen, die aus dem Verlauf kommen.

## Knöpfe verstecken (`appearance.hide_controls`, Standard an)

Fenster-Knöpfe, Zurück, Vor, Neu laden, Notizen, Stern, Menü, Erweiterungs-Knöpfe, Seitenleisten-Knopf und Zahnrad sind unsichtbar (nur `opacity`, das Layout springt nicht, jeder Knopf funktioniert weiter). Sie erscheinen, wenn
- die Maus in den oberen 40 px des Fensters ist (Rückzug erst unter 64 px). Auf Windows kommt über den Ziehbereichen der Leiste kein Hover bei der Seite an, deshalb liest der Hauptprozess alle 100 ms die Mauszeigerposition (`trackNear` in `main.ts`, läuft nur bei eingeschalteter Einstellung) und setzt `data-near` am `body`;
- die Maus über der Seitenleiste ist;
- ein Knopf Tastaturfokus hat (Tab-Taste);
- im Layout-Modus (dort sind alle sichtbar).

Aus: Einstellungen, Aussehen, „Knöpfe verstecken“, oder `hide_controls = false`. Adressfeld, Tabs, Schloss und Suchleiste bleiben immer sichtbar.

## Vier neue Eigenheiten

| Was | Wie | Wo |
|---|---|---|
| **Tab zurückstellen** | Befehle „Tab zurückstellen: in einer Stunde / heute Abend / morgen früh / am Wochenende / nächste Woche“. Der Tab geht jetzt, die Seite kommt zur Zeit als Hintergrund-Tab zurück (auch wenn der Browser zwischendurch zu war) mit einem Hinweis. `!` in der Adressleiste listet alle, Enter holt eine sofort | `core/snooze.ts`, `snoozed.json` |
| **Adress-Umschreiber** | `[[rewrites]] match = "reddit.com", to = "old.reddit.com"`: Adressen, die du eintippst oder anklickst, öffnen die andere Website (Pfad, Suchanfrage, `#Abschnitt` bleiben). Nur ganze Websites, eine Runde, kein Schleifen. **Grenze:** Weiterleitungen des Servers werden nicht umgeschrieben. Der https-Zwang gilt vorher | `core/rewrite.ts`, `tabs.ts` `clean` |
| **Downloads nach Art sortieren** | `downloads.sort = true`: Unterordner Bilder, Dokumente, Archive, Programme, Audio, Video, Sonstiges im Zielordner. Standard aus. Bei `downloads.ask` fragt der Dialog wie bisher | `core/downloadsort.ts`, `main/downloads.ts` |
| **Bildschirmzeit, nur lokal** | Alle 10 s zählt die aktive Seite des fokussierten Fensters 10 s (nicht bei 2 Minuten Leerlauf, nicht in privaten Tabs, nicht bei Websites ohne Verlauf). 30 Tage in `usage.json`, nie synchronisiert, „Verlauf löschen“ löscht sie mit. Eine Zeile auf der Startseite („Heute 2 h 14 min im Browser, davon 41 min github.com“) und der Befehl „Bildschirmzeit anzeigen“. Aus: `privacy.screen_time = false` | `core/usage.ts` |
| **Aus Arc importieren** | Befehl „Aus Arc importieren“ (auch im Lesezeichen-Menü). Liest Arcs `StorableSidebar.json` (Store-Version: automatisch gefunden, sonst Dateiwahl): jeder Arc-Space wird ein Space gleichen Namens (wird angelegt, wenn er fehlt), angeheftete Tabs (auch aus Ordnern) werden Pins, offene Tabs werden Lesezeichen. Vorhandenes bleibt, nichts wird doppelt | `core/arcimport.ts`, `main/arcfile.ts` |
| **Offene Tabs exportieren** | Befehl „Offene Tabs exportieren …“: alle offenen Web-Tabs (ohne private) als Lesezeichen-HTML, das jeder Browser liest | `main/main.ts` (`export_tabs`) |

## Recherche

Websuche am 2026-12-11 (Zen, Vivaldi, Arc, Dia): Alle vier Kerne (Split View, Workspaces, Peek/Glance, Befehlsleiste) hat Gusearch schon. Gefunden wurde nichts, was Nutzer an Arc-Nachfolgern *vermissen* und hier noch fehlte, außer den vier Punkten oben, die zum Leitbild passen (leise, lokal, ohne Konto). „Link zur Textstelle“, „Seite speichern“ gab es schon; ein zuerst gebautes Duplikat wurde wieder entfernt. Die Quellen waren Vergleichsartikel, keine Umfragen: die Auswahl ist ein Urteil, keine Messung.

## Tests

- Unit: `test/unit/ideen.test.ts` (Umschreiber, Sortierung, Zurückstellen, Bildschirmzeit), `test/unit/verlauf.test.ts`.
- E2E: `test/e2e/verlauf.test.mjs` (Verlauf mit ×, Knöpfe unsichtbar und sichtbar, Zurückstellen und Zurückholen). Der Test der Bibliotheks-Liste klickt jetzt `.lib-x`.
- `downloadpause.test.mjs` wartet jetzt auf die ersten Bytes, bevor er pausiert (er setzte vorher stillschweigend voraus, dass der Download schneller ist als der Klick).

## Nicht geprüft

- `trackNear` mit echter Maus: der Test setzt `data-near` von Hand. Ob die 40/64-px-Grenze und das 100-ms-Abfragen sich gut anfühlen, zeigt erst Benutzung.
- Umschreiber und Download-Sortierung laufen nicht in der echten App (nur reine Funktionen und Konfiguration getestet; ein Test mit `http://` scheitert am https-Zwang).
- Bildschirmzeit: der Zähler (`tickUsage`) wurde nicht in der echten App beobachtet.
- Zwei alte E2E-Tests (Space-Akzentfarbe, Akzent aus der Seite) sind weiter rot, wie schon vor dieser Runde.
