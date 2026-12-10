# Phase 2 und 3 – Ergebnisse (Teilstand)

Stand: 2026-12-10. Code in [app/](../app/). Prüfen: `npm run check` (Typen + 39 Unit-Tests), `npm run test:e2e` (24 UI-Tests gegen die echte App). Der Blocker braucht einmalig `npm run lists` (lädt EasyList, EasyPrivacy, uBlock-Listen nach `app/lists/`).

## Phase 2 – Alltag

| Punkt | Stand |
|---|---|
| Chrome-Erweiterungen | **Gebaut.** `electron-chrome-extensions` (MIT) und `electron-chrome-web-store`. Installation nur per Klick in den Einstellungen (ID oder Store-Adresse), kein Hintergrund-Update. Bitwarden 2026.11.0 installiert und öffnet sein Popup in der echten App (bis zum Login-Bildschirm). Der Login selbst ist **nicht** getestet. |
| Werbe- und Trackerblocker | **Gebaut.** Ghostery-Engine, Listen liegen lokal (`app/lists/`, nicht im Git). Die geparste Engine wird im Profil zwischengespeichert (`blocker.bin`), damit der Start nicht Sekunden parst. Zähler pro Tab in der Seitenleiste. Schalter in den Einstellungen. Lädt nach dem Fenster, blockiert also erst kurz nach dem Start. |
| Spaces | **Gebaut.** Tabs gehören zu einem Space, Umschalter erscheint ab dem zweiten Space, ein leerer Space kostet keinen Speicher. Anlegen, Umbenennen, Entfernen in den Einstellungen (Tabs und Pins des entfernten Space wandern in den ersten). Tab per Kontextmenü verschieben. |
| Pins | **Gebaut.** Strg Umschalt P. Ein Pin ist ein Eintrag, kein laufender Tab: Beim Start kostet er nichts, erst der Klick öffnet ihn. Pro Space, Rechtsklick entfernt. |
| Private Tabs | **Gebaut.** Strg Umschalt N. Eigene Sitzung nur im Speicher, wird beim Schließen des letzten privaten Tabs geleert. Kein Verlauf, nicht in `session.json`, keine Erweiterungen. Der Blocker gilt auch dort. |
| Schlafende Tabs | Aus Phase 1. Tabs lassen sich per Rechtsklick „Nie schlafen legen". |
| Split View | **Gebaut.** Befehl „Geteilte Ansicht": der aktive Tab und sein Nachbar im selben Space stehen nebeneinander, ein Klick in die andere Hälfte macht sie aktiv, ein anderer Tab beendet die Teilung. Beide Tabs schlafen nicht. |
| Hide Element | **Gebaut.** Befehl „Element … verbergen", dann auf das Element klicken. Gespeichert pro Host in `hidden.json`, die Auswahlregel wird geprüft, bevor sie ins CSS kommt. Zurücksetzen per Befehl. |
| Lesemodus | **Gebaut, einfach.** Befehl „Lesemodus ein/aus": nimmt `article`/`main` oder den textreichsten Block, entfernt Skripte, Formulare und Navigation. Keine Typografie-Einstellungen. |
| Video schwebend | **Befehl vorhanden** (Bild-in-Bild des Browsers), mit einem echten laufenden Video nicht getestet. |
| Lesezeichen-Import | **Gebaut.** Befehl „Lesezeichen importieren …": Chrome-Familie (Datei `Bookmarks`) und HTML-Export (Firefox, Zen, Edge, Brave, Safari). Parser getestet, der Dateidialog nicht automatisch. Verlauf und Passwörter werden nicht importiert. |
| Peek | **Nicht gebaut.** |

## Phase 3 – Anpassung

| Punkt | Stand |
|---|---|
| Eigenes CSS für die Oberfläche | **Gebaut.** `custom.css` im Profilordner, wirkt beim Speichern sofort. Stabile Hooks: `data-hook`, `data-screen`, `data-layout`, `data-state` und alle Variablen aus `tokens.css`. |
| Themes | **Gebaut, einfach.** Eine Datei `themes/<name>.css`, Name in `appearance.theme_css`. Kein Wechsler mit Vorschau. |
| Tastenkürzel-Editor | **Gebaut.** Einstellungen, „Ändern", Kombination drücken. Doppelte Kürzel werden abgelehnt, geschrieben wird nach `[keys]`. |
| Regeln pro Website | **Gebaut für Zoom und CSS.** `[[sites]]` mit `match`, `zoom_percent`, `css`; gilt für die Domain und Subdomains. **Fehlt:** Berechtigungen, User-Agent, Skripte pro Seite. |
| Befehlspalette | **Gebaut.** `>` in der Command-Bar listet alle Tastenkürzel-Aktionen und die Zusatzbefehle. |
| Mod-API, Beispiel-Mods | **Nicht gebaut.** |
| Handbuch | [10-anpassen.md](10-anpassen.md) |

## Funde

- **ESM in einer CJS-Bündelung:** Der Blocker ruft `createRequire(import.meta.url)`. esbuild macht daraus `undefined`, die App stürzte beim Start mit „ERR_INVALID_ARG_VALUE" ab. Der Build definiert `import.meta.url` jetzt selbst. (Das war der Fehlerdialog, den du geschickt hast.)
- **CSP gegen Erweiterungs-UI:** `<browser-action-list>` fügt einen festen Style-Block ein. Er ist über seinen Hash erlaubt; `unsafe-inline` ist weiterhin aus.
- **Erweiterungen und leere Tabs:** Ein leerer Tab hat keinen Renderer, die Erweiterungs-API meldet dort „Unable to get active tab". Auf einer geladenen Seite funktioniert das Popup.
- **`adm-zip`** (aus `electron-chrome-web-store`) hat zwei bekannte Lücken (hoch, mittel). Sie betreffen nur das Entpacken beim Installieren, das du selbst auslöst. Vor einer Veröffentlichung ersetzen oder patchen.
- **Listenlizenz:** EasyList und EasyPrivacy stehen unter CC BY-SA 3.0 / GPLv3. Bei Auslieferung braucht es einen Hinweis in der App.
- **Fenster ziehen** und der **Bitwarden-Login** sind nicht automatisch geprüft. Bitte von Hand testen.
- Pins nehmen den Titel zum Zeitpunkt des Anpinnens. Kommt der Titel später, bleibt der Pin bei der Adresse.

## Nachtrag: Berechtigungen und Favicons

- **Berechtigungen:** Standort, Kamera/Mikrofon, Benachrichtigungen, Zwischenablage lesen, MIDI und Bildschirmaufnahme fragen einmal pro Website, in der Leiste oben (nicht darunter: dort deckt die Seite alles ab). Die Antwort wird gemerkt (Einstellungen > Datenschutz, einzeln zurücksetzbar), in privaten Tabs nicht. Nur der vordere Tab darf fragen; unsichere Adressen und alle anderen Berechtigungen werden ohne Frage abgelehnt. Vollbild und „in die Zwischenablage schreiben" sind automatisch erlaubt.
- **Favicons:** Der Hauptprozess lädt sie einmal pro Host (nur https, nicht aus dem lokalen Netz, höchstens 64 KB, keine Weiterleitung) und legt sie im Profil ab. Private Tabs laden keine. Der Abruf läuft nur gegen echte https-Seiten und ist deshalb **nicht automatisch getestet**.
- Weiter offen: Peek, Mod-API, JS und User-Agent pro Seite, Theme-Wechsler mit Vorschau, Installer und signierte Updates.

## Nachtrag: Oberfläche überarbeitet („weniger, aber besser")

Bewusst von der Designsprache der Website abgewichen, wo die App davon profitiert:

- **Formen:** Pille nur noch für Adressfeld und Umschalter. Tabs, Pins und Vorschlagszeilen sind jetzt abgerundete Rechtecke (Standard `tab_radius = "round"`), das sieht in einer dichten Liste ruhiger aus als lauter Pillen.
- **Seitenleiste:** Kein Markenname mehr oben, dort sitzt nur der Umschalter. Die Statuszeile erscheint nur, wenn etwas zu melden ist (schlafende oder blockierte Elemente). Geteilte Ansicht zeigt ein Symbol statt eines farbigen Balkens.
- **Startseite:** Ein großes Suchfeld und bis zu sechs Lesezeichen, sonst nichts.
- **Laden und Fehler:** Dünner Ladebalken unter der Leiste. Schlägt das Laden fehl, zeigt eine Fehlerseite in Klartext (Adresse nicht gefunden, Verbindung abgelehnt, ungültiges Zertifikat …) mit „Erneut versuchen". Fehlerseiten und Formularelemente sind deutsch.
- **Bedienung:** Tabs per Ziehen sortieren, Strg+1…8 wählt den n-ten Tab, Strg+9 den letzten, Maus-Zurück/Vor, neue Bibliothek in den Einstellungen (Lesezeichen und Verlauf filtern und einzeln entfernen).
- **Fund:** Eingefügtes CSS (`custom.css`, Themes) verlor bei gleicher Spezifität gegen die Datei der Oberfläche, weil es früher in der Kaskade steht. Die Oberfläche liegt jetzt in `@layer base`; eigene Regeln gewinnen. Ein Test deckt das ab (er hatte es nur nicht gemerkt, solange er eine Regel ohne Konflikt benutzte).

## Nachtrag: Bausteine-Bibliothek

UI-Bausteine als deklarative TOML-Dateien (Slots: Seitenleiste, Leiste oben, Startseite; Typen: Link, Befehl, Text, nur CSS). Fünf Bausteine sind eingebaut und abgeschaltet, eigene liegen in `blocks/`, ein Schalter pro Baustein in Einstellungen > Bausteine, „Neuer Baustein" legt eine Vorlage an. Bewusst ohne JavaScript; Mods mit Skripten brauchen erst eine Sandbox. Handbuch: [14-bausteine.md](14-bausteine.md).

## Nachtrag: Interaktions-Feinschliff

Geprüft nach der Checkliste Rückmeldung, Tastatur, Laden, Offline, Fehler, Leerzustände, Kopieren, Drucken, reduzierte Bewegung. Schon gut und unverändert: Ladebalken, Fehlerseite mit „Erneut versuchen", „Keine Treffer" beim Suchen, Leerzustände in der Bibliothek, Fokus-Ring, reduzierte Bewegung (alle Animationen aus), Zurück-Taste der Maus. Neu:

- **Tab geschlossen:** Statt Nachfrage ein Hinweis „Geschlossen: Titel" mit „Rückgängig" (6 Sekunden, Strg+Umschalt+T geht weiterhin).
- **Offline:** Kommt das Netz zurück, lädt ein fehlgeschlagener Tab von selbst neu.
- **Laden im Hintergrund:** Das Symbol eines ladenden Tabs pulsiert leise, damit klar ist, dass er nicht hängt.
- **Adresse kopieren** (Palette und Baustein) mit Rückmeldung „Adresse kopiert". **Drucken** mit Strg+P (Palette und Baustein), das Kürzel ist änderbar.
- **Esc** verlässt die Einstellungen, die Palette meldet „Kein Befehl gefunden".

Nicht geändert, weil es nichts bringt: Konfetti, Haptik, weitere Effekte. Die Ideen-Sammlung für deine Website (Canvas) betrifft nicht den Browser; ich habe sie nicht umgesetzt.
