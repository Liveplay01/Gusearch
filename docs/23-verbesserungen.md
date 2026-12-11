# 23 – Dreißig Verbesserungen (2026-12-11)

Gefunden beim Lesen des Codes und der Docs, nicht aus einer Wunschliste. Jeder Punkt hat einen Unit-Test (`app/test/unit/ausbau2.test.ts`, 33 Tests); einige laufen zusätzlich in der echten App (`app/test/e2e/ausbau.test.mjs`). Stand der Läufe: Typprüfung sauber, 260 Unit-Tests grün, E2E 116 von 118 grün. Die zwei roten (Space-Akzentfarbe, Akzent aus der Seite) schlagen schon auf dem Stand davor fehl (siehe [docs/22](22-ausbau.md)).

## Adressleiste

| # | Was neu ist | Wo |
|---|---|---|
| 1 | Windows-Pfade (`C:\x\a.html`, `\\server\share\a.pdf`) öffnen die Datei. Vorher: Websuche nach dem Pfad | `core/address.ts` `fileUrlFromPath` |
| 2 | Domains mit Umlauten (`münchen.de`) sind Adressen. „Dr.Müller“ bleibt eine Suche (die Endung muss ASCII sein) | `address.ts` |
| 3 | `:3000` öffnet `localhost:3000` | `address.ts` |
| 4 | Ein eingefügter Link in `<…>`, Anführungszeichen oder Klammern wird bereinigt (nur wenn ein Schema darin steht) | `address.ts` |
| 5 | `Strg+Enter`: ein Wort wird zu `www.wort.com` | `address.ts` `completeDomain`, `ui/ui.ts` |

## Rechner

| # | Was neu ist | Wo |
|---|---|---|
| 6 | `150 + 20%` ergibt 180 wie am Taschenrechner (vorher 150,2) | `core/calc.ts` |
| 7 | Zahlen durchgehend deutsch (`1.234,5`), zwölf gültige Stellen, damit `0,1 + 0,2` als `0,3` erscheint; sehr große und kleine Werte als `1e20`. Vorher stand bei ganzen Zahlen ein Tausenderpunkt, bei Kommazahlen ein Dezimalpunkt | `calc.ts` `fmtNum` |
| 8 | Mehr Einheiten: Volumen (ml, l, tsp, tbsp, cup, gal …), Zeit, Geschwindigkeit (km/h, mph, kn), Fläche (m², ha, ac), t, mg, yd, KiB/MiB/GiB; Schreibweisen wie `pfund`, `zoll`, `std`, `qm` | `calc.ts` |
| 9 | Farben: `#RRGGBBAA`, `rgba()`, `hsl()`; ein Hex-Wert zeigt auch sein HSL | `calc.ts` |
| 10 | Datum: `kw` (Kalenderwoche nach ISO 8601), `kw 1.1.2027`, `tage bis 24.12.`, `tage seit …`, `in 30 tagen`, `vor 2 wochen`, `heute + 1 monat`, `wochentag 24.12.2026`. Monatsrechnung endet am Monatsende (31.1. + 1 Monat = 28.2.) | `core/datecalc.ts` |
| 11 | Mehr Funktionen (`log2`, `exp`, `cbrt`, `asin`, `acos`, `atan`, `fact`) und Namen mit Ziffern | `calc.ts` |
| 12 | Etwa 50 Städte und Zeitzonen-Kürzel mehr (Hongkong, Lissabon, PST, MEZ …) | `calc.ts` |

## Links und Fehlerseite

| # | Was neu ist | Wo |
|---|---|---|
| 13 | Mehr Tracking-Parameter (gbraid, _ga, pk_*, spm, igsh, mibextid …). Parameter, die nur auf einer Website Tracking sind (`si` bei YouTube und Spotify, `tag` bei Amazon), fallen nur dort weg | `core/cleanlink.ts` |
| 14 | Umleiter-Links (Google `/url?q=`, Facebook `l.php`, YouTube `/redirect`, Reddit, LinkedIn …) führen direkt zum Ziel; nur `http(s)`-Ziele zählen | `cleanlink.ts` `unwrapRedirect` |
| 15 | Neun weitere Fehler in verständlichem Deutsch: zu viele Weiterleitungen, Proxy/VPN, ungültige Adresse, Datei fehlt, gesperrter Port, von der Seite nicht erlaubt, HTTP/2, unlesbare Antwort. **Verhalten geändert:** Port 1 und andere gesperrte Ports zeigen jetzt „Port gesperrt“ statt „Seite nicht erreichbar“ | `core/errors.ts` |

## Suche und Befehle

| # | Was neu ist | Wo |
|---|---|---|
| 16 | Suche ohne Akzent-Zwang: `aufraeumen` und `aufraumen` finden „Aufräumen“, `mueller` findet „Müller“, `strasse` findet „Straße“. Gilt für Befehle, Tabs, Verlauf, Lesezeichen, Downloads, Leseliste und Gesammelt | `core/fold.ts` und alle Suchen |
| 17 | Befehlsliste nach Treffer geordnet: Anfang des Namens vor Wortanfang vor „irgendwo drin“ | `core/commands.ts` |
| 18 | Englische Namen finden Befehle: `tidy`, `dark`, `pomodoro`, `bookmark`, `mute` … | `commands.ts` |
| 19 | Fertige Such-Kürzel: `yt`, `wp`, `wpen`, `gh`, `osm`, `mdn`, `npm`, `dict`. Eigene Kürzel gehen vor; `search.builtin_keywords = false` schaltet sie ab | `core/keywords.ts`, `config.toml` |

## Daten

| # | Was neu ist | Wo |
|---|---|---|
| 20 | Verlauf: `#abschnitt` ist dieselbe Seite (vorher ein Eintrag je Abschnitt). Routen von Ein-Seiten-Apps (`#/…`, `#!/…`) bleiben getrennt. Alte Dateien werden beim Laden zusammengeführt | `core/history.ts` |
| 21 | Verlauf hat eine Obergrenze von 20.000 Seiten. Es gehen die alten, nur einmal besuchten zuerst; oft besuchte bleiben. Vorher wuchs die Liste ohne Grenze und bremste jede Eingabe | `history.ts` |
| 22 | Leseliste: dieselbe Seite mit Tracking, `#abschnitt` oder Schrägstrich ist ein Eintrag; der Titel des ersten Speicherns bleibt | `core/readlater.ts` |
| 23 | Schnellzugriffe der Startseite: derselbe Link zweimal ist einer | `core/start.ts` |
| 24 | Gespeicherte Sitzungen: doppelte Tabs nur einmal; ohne Namen steht der Tag im Namen („Sitzung 11.12. (3 Tabs)“) | `core/snapshots.ts` |
| 25 | Kommandozeile: höchstens 20 Adressen, keine doppelt (ein versehentlicher oder böswilliger Aufruf mit hunderten Links öffnete hunderte Tabs) | `core/launch.ts` |

## Konfiguration und Sicherheit

| # | Was neu ist | Wo |
|---|---|---|
| 26 | Tippfehler in der `config.toml` bekommen einen Vorschlag: „Unbekannter Schlüssel appearance.themme – meintest du „theme“?“ (Schlüssel, Aktionen, Abschnitte) | `core/config.ts` `didYouMean` |
| 27 | **Fehler behoben:** ein Schlüssel mit Sonderzeichen in der `config.toml` (`"a(b" = 1`) warf beim Laden eine Ausnahme, weil er ungeschützt in einen regulären Ausdruck ging. Jetzt eine Warnung | `config.ts` `escapeRe` |
| 28 | **Fehler behoben:** Namen wie `constructor` oder `toString` trafen in Einheiten, Zeitzonen und Befehls-Synonymen auf Eigenschaften von `Object`. Jetzt nur eigene Einträge | `calc.ts`, `commands.ts` |
| 29 | Download-Namen: Windows-Gerätenamen (`con.txt`, `NUL`, `COM1`) bekommen einen Unterstrich, unsichtbare Richtungszeichen (`invoice‮fdp.exe` sähe wie `.pdf` aus) fallen weg, Länge höchstens 150 Zeichen mit erhaltener Endung | `core/filename.ts` |
| 30 | Fenstertitel „Seitentitel – Gusearch“ in Taskleiste und Alt+Tab. Ein privater Tab nennt nur „Gusearch (privat)“ | `core/wintitle.ts`, `main.ts` `pushTabs` |

## Nicht geprüft

- Fenstertitel (30) und `Strg+Enter` (5) laufen nicht in einem E2E-Test: der Titel liegt im Betriebssystem-Fenster, nicht in der Seite; `Strg+Enter` würde eine echte Webadresse laden. Beide sind als reine Funktionen getestet, die Verdrahtung ist nur über Typprüfung und Build abgesichert.
- Die Zeitzonen-Liste (12) und die Umleiter-Liste (14) sind aus dem Gedächtnis; neue Umleiter-Formate der Dienste sind nicht geprüft.
- Die ersten acht fertigen Kürzel (19) wurden nicht gegen die echten Seiten aufgerufen.
