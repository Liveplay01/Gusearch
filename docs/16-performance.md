# 16 – Performance: was gemessen, was geändert, was bewusst nicht (Stand 2026-12-11)

Gemessen auf dem Entwicklungsrechner mit Electron 45 (Chromium 156). Die Rechnerlast schwankte durch parallele Arbeit, deshalb liegt das Rauschen bei etwa ±100 MB und ±1 s. Kleine Unterschiede sind nicht belegt.

## Ausgangslage

| Zustand | Prozesse | Working Set | Leerlauf-CPU (10 s) |
|---|---|---|---|
| 1 leerer Tab | 5 (Browser, GPU, Renderer, Netzwerkdienst, Proxy-Auflösung) | 354–427 MB | – |
| 3 statische Tabs | 8 | 546–749 MB | 0,1–0,3 s |

Die Shell tut im Leerlauf fast nichts. Der Speicher hängt an den Renderern der Tabs. Der größte Hebel bleibt das Schlafenlegen (Dokument 07: 9 von 10 Tabs schlafend sparen rund 1000 MB).

## Geändert

1. **Autoplay wie in Chrome.** Electron erlaubt standardmäßig Ton ohne Klick (gemessen: `AudioContext` läuft, `Audio.play()` gelingt). Tabs verwenden jetzt `autoplayPolicy: 'document-user-activation-required'`. Hintergrund-Tabs spielen dadurch keinen Ton mehr von selbst; stummes Autoplay bleibt erlaubt. Getestet in `test/e2e/perf.test.mjs`.
2. **Obergrenze für wache Tabs** (`tabs.max_awake`, Standard 8, 0 = unbegrenzt). Beim Aufwecken eines Tabs schläft der am längsten ungenutzte Tab ein, wenn mehr als die Obergrenze einen Renderer haben. Aktiver Tab, geteilte Ansicht, Ton, Laden und "Nie schlafen legen" sind ausgenommen. Reine Logik in `core/tabs.ts`, Unit-Test in `core.test.ts`, e2e in `perf.test.mjs`. Auch in den Einstellungen unter Tabs einstellbar.
3. **Schlafen nach 10 statt 20 Minuten** (nur für neue Profile; bestehende `config.toml` behalten ihren Wert).
4. **Kein rekursives Dateiüberwachen des Profils mehr.** Vorher weckte jeder Schreibzugriff von Chromium (Cache, Cookies, Local Storage) den Hauptprozess. Jetzt werden nur das Profil-Hauptverzeichnis, `themes/` und `blocks/` beobachtet.
5. **Titeländerung ohne Kopie des Verlaufs.** `onTitle` kopierte bei jeder Titeländerung die gesamte Verlaufsliste (`all().find`). Jetzt ein Map-Zugriff (`History.get`).

## Gemessen und bewusst nicht übernommen

| Schalter | Wirkung | Grund dagegen |
|---|---|---|
| `--in-process-gpu` | 1 Prozess weniger, Leerlauf ca. 60–100 MB weniger (2 Läufe, im Rauschen) | Der GPU-Prozess ist sandboxed. In-Process heißt: ein GPU-Absturz oder -Fund trifft den ganzen Browser. Passt nicht zu "kleine Angriffsfläche". |
| `--enable-features=NetworkServiceInProcess2` | 1 Prozess weniger | Verliert Absturz- und Rechtetrennung des Netzwerkdienstes. |
| `--no-proxy-server` | Proxy-Auflösungsprozess entfällt | Bricht Systemproxy und PAC-Skripte (Schule, Firma). |
| `--enable-low-end-device-mode` | Kein Gewinn, Leerlauf eher höher (527 MB) | Verschlechtert Rendering ohne Speicherersparnis. |

Hintergrund-Tabs sind in der echten App korrekt `hidden` und rendern nicht (geprüft ohne Playwright mit nacktem Electron: `setVisible(false)` und verdeckte Ansicht liefern `visibilityState = hidden`, `requestAnimationFrame` steht). Ein früherer Messwert "visible" war ein Artefakt der Playwright-Anbindung.

## Vergleich mit Chrome 158 (2026-12-11, Ryzen 3 5300U, 5,8 GB RAM)

Edge ist auf diesem Rechner nicht installiert, ein Vergleich mit Edge fehlt. Aufbau: gleiche lokale Seiten (3000 DOM-Knoten, ca. 12 MB Skript-Heap, je eigener Host), frisches Profil je Lauf, Zeit gemessen durch ein Beacon der Seite (keine Debug-Anbindung), Läufe abwechselnd, Gusearch als privater Snapshot von `dist/`. Der Rechner war nicht still (parallele Arbeit, Virenscanner), die Streuung ist groß.

| Messung | Chrome | Gusearch | Aussage |
|---|---|---|---|
| Start bis Seite geladen, 10 Läufe | Median 2616 ms, min 1737 | Median 1797 ms, min 1742 | Median ca. 30 % schneller, Bestwert gleich |
| Start, 3 Läufe (späterer Lauf) | Median 1770 ms | Median 2074 ms | im Rauschen, kein Vorsprung belegt |
| Prozesse, 10 Tabs | 22–46 | 13–14 | ca. halb so viele |
| Working Set, 10 Tabs | 1219–1549 MB | 1035–1813 MB (Obergrenze 8: Median 1148) | Obergrenze hilft, sonst gleichauf |
| Privates Working Set, 10 Tabs | 323–652 MB | 348–601 MB | Chrome beschneidet Hintergrund-Renderer, Zahl nicht vergleichbar |
| Leerlauf-CPU, 10 Tabs (Anteil eines Kerns) | 7–12 % | 4–17 % | gleichauf, fast alles Seiten-Renderer |

Fazit: Wir sind nicht "wesentlich" schneller als Chrome. Beim Start liegen wir im Median vorn, aber nicht in jeder Messreihe; bei der Prozesszahl klar; beim Speicher nur mit der Obergrenze für wache Tabs. Die Seiten selbst laufen auf derselben Engine (Chromium 156 gegen 158), dort gibt es keinen Unterschied zu erwarten. Nicht gemessen: Tab-Wechsel, Scrollen, Eingabe im Adressfeld.

Was den Start gebracht hat: Die Blocker-Engine wird beim Listen-Download einmal gebaut (`npm run lists` erzeugt `lists/engine.bin`, 6 MB) und beim Start nur noch deserialisiert (22 ms statt mehreren Sekunden Parsen im Hauptprozess). Sie lädt jetzt vor dem ersten Tab. Damit entfällt auch die frühere Lücke, dass die ersten Anfragen des wiederhergestellten Tabs ungefiltert liefen. Baseline-Median war 3531 ms, jetzt 1797 ms.

Wo die Zeit bleibt (Median, Millisekunden seit Prozessstart): Electron bis `main-eval` 240, `ready` 320, Fenster mit Blocker und Erweiterungen fertig 620, UI geladen 1190, Seite geladen 1290. Rund 700 ms davon sind das Starten der Renderer-Prozesse, das auch eine nackte Electron-App braucht. Die Zeitmarken stehen in `main.ts` (`T(...)`) und schreiben nur, wenn `GUS_TRACE` auf eine Datei zeigt.

Getestet und verworfen: Minifizieren des Hauptbündels (höchstens 10 ms, im Rauschen) und `module.enableCompileCache()` (kein Gewinn, `main-eval` eher später).

Beobachtung am Rande: Electron beendet sich sofort (Exit -1, ohne Meldung), wenn zwei oder mehr `http`-URLs auf der Kommandozeile stehen, auch eine nackte Electron-App. Links vom Betriebssystem kommen einzeln, deshalb ist das im Alltag selten.

## Offen / Ideen mit Messbedarf

- **Hintergrund-Renderer beschneiden:** Chrome verkleinert unter Windows das Working Set von Hintergrund-Tabs. Das macht Chromes Speicherwerte kleiner, als es der echte Verbrauch ist. Ob wir das auch können, ist offen.
- **Vorschläge pro Tastendruck:** `History.search` bildet pro Eintrag `toLowerCase()`-Texte neu. Bei sehr großem Verlauf (50.000+) die Kleinschreibung einmal zwischenspeichern.
- **Installer:** Sprachdateien außer `de` und `en-US` weglassen (49 MB, Dokument 07).
- **Erweiterungen:** Jede Erweiterung bringt eigene Hintergrundprozesse. Standard bleibt: nur auf Klick installieren.
