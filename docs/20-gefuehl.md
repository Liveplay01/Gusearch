# 20 – Gefühl: warum der Browser sich noch nicht lohnt, und was daran zu ändern ist

Stand: 2026-12-11. Auslöser: Der Browser fühlt sich nicht gern und nicht leicht benutzbar an. Grundlage: Websuche (Quellen unten, überwiegend Blogs und Vergleichsartikel, teils von Anbietern, daher Richtung statt Beweis) und ein Lauf der echten App mit Screenshots (Start, Seite, Befehlsleiste, Einstellungen).

## 1. Befund aus der App

Die Shell ist sauber und ruhig, aber sie hat keinen Charakter und sie zeigt ihren Wert nicht.

| Beobachtung | Beleg |
|---|---|
| Die Startseite eines frischen Profils ist leer: grauer Titel „Gusearch“, ein Suchfeld, sonst nichts. Schnellzugriffe kommen aus den Lesezeichen und sind bei neuem Profil leer. | Screenshot Start; `start.links = "bookmarks"` |
| Es gibt keinen Erststart. Kein Willkommen, keine Auswahl von Suchmaschine/Farbe/Layout, kein Import. | Suche nach welcome/onboard/erststart in `src/` ohne Treffer |
| Import ist nur der Befehl „Lesezeichen importieren …“ mit Dateiauswahl (Bookmarks-JSON oder HTML). Kein Import von Verlauf, offenen Tabs, Sitzung aus Zen/Chrome. | `main.ts:662`, `core/importer.ts` |
| Einstellungen: 11 Seiten, 60 Zeilen, 22 Schalter. Keine Suche in den Einstellungen. PRODUCT.md nennt „Zen ist überladen“ als Ausgangsproblem. | `ui/index.html` |
| Der Wert des Produkts (leicht, privat, schlafende Tabs) ist unsichtbar. Es gibt Zahlen (blockierte Tracker, schlafende Tabs, gesparter Speicher), aber nur ein kleines `stat` unten in der Seitenleiste. | `#stat`, `docs/16` |
| Die Stimme aus PRODUCT.md („kurz, direkt, selbstironisch in leeren Zuständen“) kommt in der Oberfläche nicht vor. | Screenshots |
| Es gibt keinen Installer, kein Auto-Update, DRM-Video (Netflix, Spotify) bleibt schwarz, Windows Hello ungeprüft. Das sind Gründe, den Browser nicht als einzigen zu nutzen. | `docs/17` |

## 2. Was Produkte abhebt (Recherche)

1. **Reihenfolge: erst funktionieren, dann gefallen.** Aarron Walters Modell aus „Designing for Emotion“ stapelt Bedürfnisse: Funktion, Verlässlichkeit, Benutzbarkeit, danach erst Freude. Freude auf einem Fundament, das bröckelt, wirkt nicht. [IxDF, uxdesign.cc-Besprechung] Folge für uns: Schwarzes Netflix-Bild oder fehlender Installer zerstört mehr, als jede Animation gewinnt.
2. **Geschwindigkeit als Produkt.** Superhuman, Linear, Raycast gewinnen über Reaktionszeit und Tastatur: die Hände bleiben auf den Tasten, man bleibt „im Fluss“. Linear synchronisiert lokal, damit Ansichten ohne Warten öffnen. Zahlen wie 100 ms/50 ms sind nur aus Blogs belegt, nicht aus Primärquellen. [Intercom-Podcast, Linear-Kundenseite, Blake-Crosley-Studie]
3. **Befehlspalette zeigt das Kürzel neben dem Befehl.** So lernt man Tasten beim normalen Benutzen, ohne Anleitung. [Superhuman-Studie]
4. **Eine Meinung statt Fenster.** Arcs Designleiter: andere Browser seien ein Fenster zum Netz, „der Raum drumherum zählt auch“. Arcs Einführungstour („Unboxing“) borgte Tempo-Ideen aus Spieldesign und wurde erst gebaut, als das Produkt fertig war. [Inverse]
5. **Was Nutzer von Arc vermissen:** Little Arc / Peek (kleines schwebendes Fenster für Links), automatisch schließende flüchtige Tabs, Boosts (Seiten anpassen), Easels. Dia ließ Spaces und Seitenleiste weg. Arc ist eingestellt. [PiunikaWeb 2026, TidBITS-Forum, Supasidebar]
6. **Zen:** Gelobt werden Compact Mode, Glance und Mods (Oberfläche verändern). Verwirrend finden Tester Essentials neben normalen Pins, also zwei Konzepte für fast dasselbe. Zen ist Firefox-basiert, Chrome-Web-Store-Erweiterungen laufen dort nicht. [OMG Ubuntu, Neowin, Popcars Blog]
7. **Trägheit schlägt Qualität.** Viele bleiben beim vorinstallierten Browser; ein Viertel der Chrome-Nutzer in einer Umfrage nennt „vorinstalliert“ als Grund. Wer wechselt, will laut derselben (herstellernahen) Umfrage Kontrolle (64 %) und nennt Langsamkeit als Frust. Wer wechselt, muss also sofort etwas spüren und darf nichts verlieren. [Shift-Umfrage über agilebrandguide/ppc.land, Mozilla „Five Walled Gardens“]
8. **Marktlücke:** Arc-artig (senkrechte Tabs, Spaces) plus Chrome-Erweiterungen plus Windows plus ohne KI-Zwang. Dia ist KI-zentriert und ohne Seitenleiste, Zen hat keine Chrome-Erweiterungen, Orion ist Mac-only, Vivaldi gilt als überladen und schwer. Das ist unsere Position, aber wir behaupten sie nirgends sichtbar.

## 3. Vorschläge, nach Wirkung geordnet

### A. Fundament (ohne das hilft nichts anderes)

| # | Maßnahme | Warum |
|---|---|---|
| A1 | Installer (Windows), Standardbrowser-Eintrag, Update, das wirklich installiert | Ohne das ist es ein Projektordner, kein Programm. Punkt 1, 7 |
| A2 | Widevine (castlabs-Electron), Netflix/Spotify prüfen | „Seite geht nicht“ ist der stärkste Gegengrund. Punkt 1 |
| A3 | Erststart-Import aus dem installierten Zen/Chrome/Edge/Firefox: Lesezeichen, Verlauf, offene Tabs, Pins; Passwörter bleiben bei Bitwarden | Wechsel ohne Verlust. Punkt 7 |
| A4 | Reaktionsbudget in den e2e-Tests: Tabwechsel, Befehlsleiste öffnen, Start bis nutzbar, mit festen Grenzen | Geschwindigkeit hält nur, wenn sie gemessen wird. Punkt 2 |
| A5 | Windows Hello / Passkeys auf einem Rechner mit Hello prüfen | Offen aus `docs/17` |

### B. Leichter benutzbar

| # | Maßnahme | Warum |
|---|---|---|
| B1 | Einstellungen: Suchfeld oben, „Wichtig“ (ca. 8 Zeilen) getrennt von „Alles“; Befehlsleiste findet jede Einstellung (`> Akzentfarbe`) | 60 Zeilen sind das Zen-Problem in klein. Punkt 6 |
| B2 | Befehlspalette zeigt Kürzel rechts neben jedem Befehl; Fußzeile wechselt zwischen Hinweisen | Lernen im Gebrauch. Punkt 3 |
| B3 | Erststart in 3 Schritten, überspringbar: Import, Aussehen (hell/dunkel, Akzent, Layout mit Live-Vorschau), „Strg L ist alles“ | Der erste Eindruck bleibt hängen; kurz halten, nicht zeigen, was man später selbst findet. Punkt 4 |
| B4 | Einmalige, kleine Hinweise beim ersten Erleben (erster schlafender Tab, erster blockierter Tracker, erster Space) statt Tour | Erklärt, wenn es relevant ist |
| B5 | Flüchtige Tabs: Link als Peek öffnen, schließt sich selbst, „Als Tab“ behält (Peek existiert schon; Auto-Schließen als Standard prüfen) | Meistvermisst bei Arc. Punkt 5 |
| B6 | Ein Konzept pro Aufgabe: Pins, Gruppen und Spaces erklären sich im Menü mit je einem Satz; nichts doppelt wie bei Essentials | Punkt 6 |

### C. Charakter und Freude

| # | Maßnahme | Warum |
|---|---|---|
| C1 | Startseite mit Inhalt: Tageszeit-Gruß in der Marken-Stimme, zuletzt besuchte Seiten, Pins, und eine Zeile Beweis: „Heute 214 Tracker gestoppt · 6 Tabs schlafen · 1,1 GB gespart“ | Macht den unsichtbaren Wert sichtbar. Daten sind schon da |
| C2 | Leere Zustände mit Stimme (keine Downloads, keine Lesezeichen, Verlauf leer) | PRODUCT.md verlangt es, Oberfläche liefert es nicht |
| C3 | Ein Erkennungsmerkmal wählen, das kein anderer hat, und es zeigen: Textdatei-Bausteine, lokale MCP/REST-Schnittstelle für KI-Agenten, Umbau der ganzen Oberfläche in `config.toml` | Der Browser, den man in Textdateien umbaut. Punkt 4, 8 |
| C4 | Zwei, drei fertige Looks zum Ausprobieren im Erststart und in „Aussehen“ (Vorschau beim Überfahren) | Anpassung beginnt mit Vorlagen, nicht mit 60 Schaltern |

## 4. Reihenfolge

1. **Sofort, klein, spürbar:** B1 (Suche in Einstellungen), B2, C1, C2.
2. **Mittel:** A3, B3, B4, A4.
3. **Blockierend für „einziger Browser“:** A1, A2, A5.
4. **Danach:** B5, C3, C4.

## Quellen

- IxDF, Emotional Response: https://ixdf.org/literature/topics/emotional-response
- Walter-Buchbesprechung: https://uxdesign.cc/designing-for-emotion-a-book-review-9b73d81be97d
- Intercom, Keyboard-first: https://www.intercom.com/blog/podcasts/intercom-on-product-ep05/
- Superhuman Design Study: https://blakecrosley.com/en/guides/design/superhuman
- Linear bei Raycast: https://linear.app/customers/raycast
- Arc Design-Interview (Inverse): https://www.inverse.com/input/design/the-browser-company-arc-design-interview
- Letter to Arc members 2025: https://browsercompany.substack.com/p/letter-to-arc-members-2025
- Arc-Nachfolger 2026 (Supasidebar): https://supasidebar.com/blog/arc-replacement-and-successors-2026
- Why I still use Arc (PiunikaWeb): https://piunikaweb.com/2026/09/03/why-i-still-use-arc-browser/
- Zen-Besprechungen: https://www.omgubuntu.co.uk/2025/08/zen-browser-is-what-mozilla-firefox-should-be , https://popcar.bearblog.dev/thoughts-on-zen-browser/
- Mozilla, Five Walled Gardens: https://research.mozilla.org/files/2022/10/Mozilla-Five-Walled-Gardens.pdf
- Shift-Umfrage (anbieternah): https://ppc.land/smarter-not-in-charge-shift-survey-finds-64-want-a-browser-they-steer/

Lücken: keine unabhängige Nutzerstudie zu Browser-Freude gefunden; Arcs Handwerksdetails (Ton, Bewegung) und die Peak-End-Regel nicht belegt; Zahlen zu Reaktionszeiten nur aus Sekundärquellen.

## Umsetzung (Stand 2026-12-11)

| # | Stand | Wo |
|---|---|---|
| A1 Installer | gebaut mit electron-builder (`npm run installer`, NSIS, pro Benutzer, ohne Adminrechte, trägt Gusearch als wählbaren Standardbrowser in die Registry ein). **Ungeprüft:** die Installation selbst und die Auswahl unter „Standard-Apps“. Auto-Update bleibt der Hinweis aus `docs/17`, es gibt noch kein signiertes Release. Keine Code-Signatur: Windows SmartScreen warnt beim ersten Start | `app/build/installer.nsh`, `package.json` (`build`) |
| A2 Widevine | **nicht gebaut.** Braucht den castlabs-Electron (hinter dem aktuellen Electron, also ohne die neuesten Sicherheitsfixes) und für Netflix ein VMP-Konto. Das ist deine Entscheidung, Anleitung steht in `docs/17` | – |
| A3 Import | gebaut: Chrome, Edge, Brave, Vivaldi, Firefox, Zen. Lesezeichen und Verlauf (je 5000 jüngste), schreibgeschützt aus einer Kopie. Offene Tabs und Passwörter nicht (Bitwarden). Der Browser muss geschlossen sein, sonst sperrt er die Datei, dann kommt eine Meldung. Unit-Test mit nachgebauter Firefox-Datenbank, Chrome-History-Tabelle nicht gegen echte Daten geprüft | `src/main/browserimport.ts`, Befehl „Willkommen“ |
| A4 Reaktionsbudget | gebaut: Befehlsleiste öffnen und Tabwechsel unter 250 ms (Median). Gemessen auf diesem Rechner: Befehlsleiste 14–25 ms (erstes Mal 64–89 ms), Tabwechsel 13–23 ms | `test/e2e/budget.test.mjs` |
| A5 Windows Hello | nicht prüfbar auf diesem Rechner (siehe `docs/17`) | – |
| B1 Einstellungen suchen | war schon von der Sitzung „Bedienkonzept“ gebaut (`docs/18-bedienkonzept.md`) | – |
| B2 Kürzel in der Befehlspalette | gebaut: Befehle mit Kürzel zeigen es rechts | `ui.ts` `renderRows` |
| B3 Erststart | gebaut: Karte mit Rundgang (fünf Stationen), Import und Look; auch per Befehl „Intro“, nur bei einem Profil ohne Verlauf und Lesezeichen, Esc überspringt. Wieder öffnen mit Befehl „Willkommen: Import, Look und Tipps“. In Tests erscheint sie nur mit `GUS_WELCOME=1` | `index.html` `#welcome`, `ui/extras.ts`, `test/e2e/welcome.test.mjs` |
| B4 Einmalige Hinweise | gebaut für „erster schlafender Tab“ und „erster gestoppter Tracker“; erscheinen erst nach dem Willkommen, einmal je Profil (`hints.json`) | `main.ts` `hintOnce` |
| B5 Flüchtige Tabs | nicht geändert: Peek gibt es, `tabs.close_after_hours` ist standardmäßig aus. Ob das automatisch an sein soll, ist deine Entscheidung (es schließt Tabs ohne Frage) | – |
| B6 Ein Konzept pro Aufgabe | nicht angefasst | – |
| C1 Startseite | gebaut: Gruß nach Tageszeit, bei leerem Profil zuletzt besuchte Seiten statt Lesezeichen, Satz für leere Startseite, Zeile „Heute 214 Tracker gestoppt · 6 Tabs schlafen“ (Zähler in `stats.json`, nur lokal; Hover zeigt die Summe seit Beginn). Der gesparte Speicher steht dort nicht: Es gibt keinen belastbaren Messwert pro Tab | `ui/extras.ts` `renderStart`, `core/stats.ts` |
| C2 Leere Zustände | vier Texte in der Marken-Stimme neu | `ui.ts` |
| C3 Erkennungsmerkmal | im Willkommen genannt (umbaubar in Textdateien, `config.toml`, KI-Zugang); keine eigene Fläche | – |
| C4 Looks | gebaut: Ruhig, Nacht, Glas, Papier, Dicht; im Willkommen und unter Einstellungen > Aussehen. Jeder Look setzt dieselben Werte, damit nichts vom vorigen übrig bleibt | `core/looks.ts` |
