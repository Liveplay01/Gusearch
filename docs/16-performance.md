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
2. **Keine Obergrenze für wache Tabs.** Nur die Leerlaufzeit legt Tabs schlafen (Entscheidung 14.12.2026); `tabs.max_awake` und die 3-Minuten-Regel unter Speicherdruck sind entfallen.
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

## Runde 2 (2026-12-11): Hebel gesucht, gemessen, übernommen

Messaufbau: Ryzen 3 5300U, 5,8 GB RAM, `electron .` mit frischem Profil, Prozessbaum per `Win32_Process`, privater Speicher (`PrivateMemorySize64`) als Hauptzahl, weil das Working Set stark schwankt.

**Leerlauf ist schon am Boden.** Nacktes Electron mit einem leeren Fenster: 4 Prozesse, 147 MB privat. Gusearch mit leerem Tab: 4 Prozesse, 171–175 MB privat. Die Shell kostet also nur rund 28 MB über dem, was jede Electron-App mindestens braucht. JS-Heap des Hauptprozesses: 13 MB, die Blocker-Engine (115.000 Netzwerkregeln, 31.000 Kosmetikregeln) rund 7 MB. Der Rest ist native Electron-Basis.

**Chromium-Schalter bringen im Leerlauf nichts.** Gemessen und verworfen (alle im Rauschen, ±3 MB): `--disable-features=MediaRouter,Translate,OptimizationHints,…`, `--disable-background-networking --disable-component-update --disable-sync …`, `--js-flags=--max-lazy`, `--disable-gpu-shader-disk-cache`. Wer sie anpreist, hat nicht gemessen. Der Speicher hängt an den Tabs, nicht an der Shell.

### Übernommen

| Änderung | Messung | Wo |
|---|---|---|
| **Tabs derselben Website teilen einen Renderer** (`--process-per-site`, `tabs.share_site_process = true`) | 6 Tabs einer Website: 7 → 2 Renderer, Renderer-Speicher 300 → 187 MB, gesamt 631 → 553 MB privat (2 Läufe je Variante, ±5 MB). Rund 14 MB je weiterem Tab derselben Website. Andere Websites bleiben getrennte Prozesse. Preis: Ein Absturz trifft alle Tabs dieser Website; abschaltbar. | `main.ts`, `config.ts`, `defaults/config.toml`, e2e `share.test.mjs` |
| **Hintergrund-Tabs werden einmal beschnitten** *(inzwischen nur unter Speicherdruck, siehe Runde 7)*: Nach 60 s im Hintergrund bekommt der Renderer einmal `Memory.simulatePressureNotification` (critical). Blink und V8 werfen Caches weg, Müll wird gesammelt. Die Seite bleibt am Leben. | 6 künstliche Seiten mit viel Müll: 645 → 280 MB privat. 6 echte Seiten (Wikipedia, HN, GitHub, MDN, python.org, nodejs.org): 552 → 478 MB, also rund 12 MB je Tab. Der Wert hängt von der Seite ab. Bilder werden beim Zurückwechseln neu dekodiert. | `core/tabs.ts` (`needsTrim`), `main/tabs.ts` (`trim`, im Minutentakt von `sleepIdle`) |
| **Speicherdruck** *(der Druck-Zweig ist inzwischen wieder entfernt, siehe Runde 7)*: Weniger als 1 GB oder 12 % RAM frei → Tabs schlafen nach 3 statt 10 Minuten, höchstens 5 bleiben wach (nur wenn die Einstellung nicht 0 ist, "nie schlafen" und "unbegrenzt" bleiben deine Wahl). | Logik per Unit-Test belegt (`pressure.test.ts`); der Effekt auf einem vollen Rechner ist nicht gemessen. Auf diesem Rechner mit 5,8 GB liegt der freie Speicher im Alltag oft nahe der Grenze. | `core/tabs.ts`, `main.ts` (`memoryPressure`) |
| **Mauszeiger-Abfrage seltener**: `hide_controls` (Standard an) fragte alle 100 ms die Zeigerposition ab, immer. Jetzt 100 ms nur in der Nähe der Fensterkante, sonst 400 ms. | Etwa 70 % weniger Aufwachvorgänge des Hauptprozesses im Alltag; Verhalten an der Kante unverändert. CPU-Anteil war schon klein, nicht einzeln gemessen. | `main.ts` (`trackNear`) |
| **Tor-Paket 75 → 36 MB**: `pluggable_transports` (Brücken, 34 MB), `tor-gencert` und Doku bleiben aus der App. Das eingebaute VPN nutzt keine Brücken. | `dist/tor` 75 → 36 MB. VPN-e2e (verbindet wirklich über Tor) läuft weiter. | `build.mjs` |
| **Installer: maximale Kompression** (`build.compression = maximum`). | Installer nicht neu gebaut, Gewinn nicht gemessen. | `package.json` |

### Getestet und verworfen

- **Shell-Renderer früher starten** (`loadFile` vor dem Blocker): Start bis UI geladen unverändert (765–815 ms gegen 690–800 ms). Der Renderer-Start ist der Engpass, nicht der Hauptprozess.
- **Hintergrund-Tabs einfrieren** (`Page.setWebLifecycleState frozen`): würde Benachrichtigungen von Webmail und Chat stoppen. Chrome nimmt dafür Ausnahmen (WebSocket, WebRTC, Locks), die wir nicht sehen können. Schlafen nach 10 Minuten und das Beschneiden bleiben die sicheren Hebel.

### Ehrliche Einordnung

Gusearch benutzt dieselbe Engine wie Chrome. Eine Seite braucht hier nicht weniger Speicher als dort, ein Vorsprung ist nur durch Richtlinien möglich: weniger Prozesse (Prozess je Website), Tabs früh schlafen legen, Hintergrund beschneiden, keine eigenen Dienste im Hintergrund. Das ist umgesetzt. Mit Search (42 MB, nativ auf WebKit) kann eine Electron-App im Leerlauf nicht mithalten, das Minimum ist die Electron-Basis von 147 MB.

Noch offen: Messung gegen Chrome/Edge mit der neuen Fassung (10 echte Tabs), Installergröße nach Neubau, `dxcompiler.dll` (25 MB, nur für WebGPU) und `geoip6` (17 MB, nur für Ausstiegsländer über IPv6) als weitere Kandidaten zum Weglassen.

### Verlaufssuche im Adressfeld (2026-12-11)

`History.search` bildete pro Eintrag und Tastendruck neu die Kleinschreibung und die gefalteten Texte (ä→ae, é→e). Bei 20.000 Einträgen (die Obergrenze) kostete das 130–230 ms je Tastendruck, auf einem Rechner unter Last. Jetzt wird je Eintrag einmal ein vorbereiteter Text angelegt (`core/fold.ts`: `prepare`, `prepareQuery`, `foldAllPrepared`), die gefalteten Fassungen erst bei Bedarf. Dasselbe Datenset, gleiche Last: Treffer ohne Ergebnis 137 → 25 ms, 3 Wörter 232 → 38 ms, mit Umlauten 126 → 50 ms. Ergebnis identisch zu `foldAll` (Unit-Test `foldprepared.test.ts`, inklusive Titeländerung nach der ersten Suche).

### Teststand nach Runde 2

Unit 276/276. E2E 126/128. Rot sind `a space can carry its own accent colour` und `accent from page follows theme-color` (`appearance.test.mjs`): ein neu angelegter Raum wird geöffnet und übernimmt die Farbe des anderen Raums. Mit `GUS_SEPARATE_PROCESSES=1` (Prozess-Teilen aus) identisch rot, also nicht von dieser Runde verursacht, sondern vom bereits vorhandenen, nicht committeten Stand in `spaces.ts`.

## Runde 3 (2026-12-11): Größe, GPU-Speicher, Vergleich mit Chrome

### Größe

| | vorher | nachher |
|---|---|---|
| Installer | 132,0 MB | 113,7 MB (−18,3 MB, −14 %) |
| Installiert (`win-unpacked`) | 399 MB | 321 MB |

Weggelassen: `dxcompiler.dll` (25 MB, übersetzt nur WebGPU-Shader; ohne sie ist WebGPU nicht verfügbar, WebGL, Video und 2D sind unberührt), `geoip6` (17 MB, nur für Ausstiegsländer über IPv6; ohne die Datei lässt `torrc` die Zeile weg), dazu die Tor-Kürzungen aus Runde 2. `LICENSES.chromium.html` bleibt, die Lizenzangabe gehört zur Auslieferung. Umsetzung: `build/afterpack.cjs` und der Tor-Filter in `build.mjs`. Gepackte App startet (4 Prozesse, 173 MB privat im Leerlauf, wie im Entwicklungsmodus). Der Installer ist gebaut, aber nicht durchinstalliert.

### GPU-Prozess: der größte Unterschied zu Chrome

Beim Vergleich mit 10 echten Tabs fiel auf: Der GPU-Prozess von Gusearch hatte 246 MB privat, der von Chrome 49 MB. Ursache war nicht der Seiteninhalt allein: ausgeblendete Tabs blieben als unsichtbare Unteransichten im Fenster und hielten GPU-Speicher. Jetzt werden nicht sichtbare Tabs aus dem Fenster genommen (`syncVisibility` in `main/tabs.ts`), nicht nur unsichtbar gestellt. Messung mit 8 lokalen Seiten (Text und Bild): GPU privat 312 → 255 MB, Zuwachs je Tab von rund 20 auf rund 12 MB.

Gemessen und nicht übernommen:

| Schalter | GPU privat bei 8 Tabs | Grund dagegen |
|---|---|---|
| `--disable-gpu-rasterization` | 312 → 170 MB | Rastert auf der CPU: Scrollen schwerer Seiten ruckelt eher, besonders auf der schwachen Grafik dieses Rechners. Der Speicher wandert zum Teil in die Renderer. Nicht auf Ruckeln gemessen, deshalb nicht übernommen. |
| `--force-gpu-mem-available-mb=128/256` | −45 MB | Im Rauschen und schlechter als das Herausnehmen aus dem Fenster. |
| `--disable-features=CalculateNativeWinOcclusion` | kein Effekt | – |
| Beschneiden der Seiten-Renderer (Runde 2) | kein Effekt auf den GPU-Prozess | Wirkt nur im Renderer. |

Ein Speicherdruck-Signal auf Browser-Ebene (über den DevTools-Port) senkte den GPU-Prozess um weitere 74 MB. Aus Electron heraus gibt es dafür keinen Weg ohne offenen Debug-Port, deshalb nicht umgesetzt.

### Vergleich mit Chrome 158 (10 echte Tabs, 25–30 s Wartezeit, 2 Läufe)

Seiten: Wikipedia, Hacker News, GitHub, MDN, example.com, example.org, iana.org, python.org, nodejs.org, electronjs.org. Edge ließ sich nicht messen: auf diesem Rechner (Education-Windows) ist `msedge.exe` nicht installiert, nur WebView2.

| | Chrome 158 | Gusearch |
|---|---|---|
| Prozesse | 20 | 9 |
| Working Set | 1351–1361 MB | 1211–1228 MB (−10 %) |
| Privat | 667–712 MB | 711–713 MB (gleichauf) |
| Tabs wach | 10 | 5 (5 schlafen, siehe unten) |

Wichtig für die Einordnung: Auf diesem Rechner (5,8 GB, im Test rund 1 GB frei) greift die neue Speicherdruck-Regel, daher bleiben nur 5 Tabs wach und 5 schlafen. Chrome hält alle 10 geladen und liegt trotzdem beim privaten Speicher gleichauf. Gusearch zahlt für die 5 schlafenden Tabs nichts, braucht aber mehr in Browser- (100 gegen 59 MB) und GPU-Prozess (190 gegen 49 MB); mit allen 10 geladen läge es nach dieser Rechnung über Chrome (Annahme, nicht gemessen). Fazit ohne Schönfärberei: **beim Speicher kein Vorsprung gegenüber Chrome**, klar weniger Prozesse, Working Set etwas kleiner. Wer den Speicher unter Chrome drücken will, stellt `tabs.max_awake` niedriger (aber: Tabs laden beim Zurückkehren neu).

Nicht gemessen: Scroll-Flüssigkeit, Tab-Wechsel gegen Chrome, Akkulaufzeit.

## Runde 4 (2026-12-11): Verbindungen vorab, Scroll-Messung

### Verbindung vorab öffnen (`privacy.preconnect`, Standard an)

Wenn die Adressleiste beim Tippen eine Seite als obersten Treffer zeigt (`go`, `history`, `bookmark`, nur https, mindestens 3 Zeichen, nicht bei `>`, `+`, `!`, `%`, `?`), öffnet der Browser die Verbindung (DNS, TCP, TLS) schon, bevor du Enter drückst. Dasselbe gilt für einen schlafenden Tab, auf dem der Zeiger 120 ms ruht, und für einen Link, auf den du zeigst (mit der Sitzung des Tabs). Pro Ursprung höchstens einmal je Minute. Nie in privaten Tabs, nie mit VPN.

Messung (nackte Electron-App, frische Sitzung je Lauf, Zeit bis zum ersten Byte der Seite, 6 Websites): ohne 196–573 ms, mit vorab geöffneter Verbindung 33–399 ms. Gewinn 80–400 ms, im Mittel rund 170 ms; am wenigsten bei electronjs.org (123 ms), am meisten bei Hacker News (407 ms). Die Gesamtladezeit sinkt um dieselbe Größenordnung. Preis: Die Website sieht einen Verbindungsaufbau, bevor du die Adresse bestätigst (Chrome macht dasselbe). Abschaltbar in `config.toml`. Code: `core/preconnect.ts` (Unit-Test `preconnect.test.ts`), `main.ts` (`warmUp`, `preconnectOrigin`), `ui.ts` (Zeiger auf schlafendem Tab, Kanal `tab:hint`).

Nicht per e2e-Test belegt: Ein Test bräuchte einen https-Server mit Zertifikat. Geprüft ist, dass Tippen und Zeigen keine Fehler erzeugen.

### Verworfen, mit Messung

Seite mit 1500 Karten (Verläufe, Schatten), Scrollen per `requestAnimationFrame`, Bildabstand je Frame in Millisekunden:

| Schalter | Bildrate beim Scrollen | GPU-Speicher | Ergebnis |
|---|---|---|---|
| Standard | 60 Hz (p50 16,7 ms, 0 Frames über 20 ms) | 125 MB (1 Tab) | – |
| `--disable-gpu-rasterization` | 30 Hz bei schnellem Scrollen (p50 33 ms, 84 von 154 Frames über 20 ms) | −85 MB bei 8 Tabs | halbiert die Flüssigkeit, verworfen |
| `--disable-gpu-compositing` | 30 Hz auch beim ruhigen Scrollen (p50 33 ms, 62 von 83 Frames über 20 ms) | 125 → 48 MB, gesamt −79 MB | verworfen |
| `--disable-direct-composition`, `--disable-features=Vulkan,SkiaGraphite`, `--use-angle=d3d11on12` | kein Gewinn oder mehr Speicher | 134 / 139 / 224 MB | verworfen |

Der Speicher des GPU-Prozesses ist der Preis für die 60 Hz auf dieser Grafik. Ein Seitenfenster allein (trivialer Inhalt) hebt ihn von 96 auf 164 MB; Chrome liegt dort bei rund 50 MB, aus dem Unterschied lässt sich mit den Mitteln von Electron nichts mehr gewinnen, ohne die Flüssigkeit zu opfern.

### Wo noch etwas liegt

- Speicherdruck-Signal auf Browser-Ebene (−74 MB GPU) braucht einen offenen Debug-Port; ein eigener Weg aus Electron fehlt.
- **Netzwerkfilter-Abgleich im Worker (2026-12-13):** gemessen und wieder entfernt, siehe Runde 5.

## Runde 5 (2026-12-13): messbar gegen Chrome

`npm run bench` startet Chrome und Gusearch mit frischem Profil auf denselben lokalen Seiten (`scripts/bench.mjs`). Einzelne Teile: `npm run bench -- start`, `load`, `ads`, `back`, `cpu`; `OFF=blocker` schaltet eine Einstellung im Wegwerf-Profil ab.

Gemessen mit der **gepackten** App (`GUS_EXE=<pfad>`), Ryzen 3 5300U, 5,8 GB RAM. Der Rechner war nebenbei belastet, Einzelwerte streuen stark.

| Messung (Median) | Chrome 158 | Gusearch |
|---|---|---|
| Erster Start, neues Profil | 1204 ms | 1288 ms |
| Normaler Start | 1045 ms | 1182 ms |
| Privater Speicher, 1 Tab (mehrere Läufe) | 258–358 MB | 250–298 MB |
| 10 Tabs, Standardeinstellung (5 wach) | 851 MB | 494 MB |
| 10 Tabs, alle wach (`ALLAWAKE=1`) | 860 MB | 796 MB |
| Seite mit 340 Dateien | 1197 ms | 1048 ms |
| Seite mit Werbung (200 ms je Werbeserver-Antwort) | 276 ms | 101 ms |
| JavaScript und DOM | 1064 ms | 1111 ms |
| Zurück aus dem Cache (bfcache) | ja | nein |

Echte Websites (`npm run bench -- web`, 3 bis 6 Runden) schwanken von Lauf zu Lauf um Sekunden: bild.de, chip.de, theverge.com, Wikipedia und spiegel.de gleich oder schneller, wetter.com 0,2–0,4 s langsamer (auch ohne Blocker).

Geändert:

1. **Start wartet nicht mehr auf Widevine.** `await components.whenReady()` hielt auf einem frischen Profil alles rund 3 s auf.
2. **Blocker ohne Regelzählung.** `getFilters()` packte bei jedem Start alle Regeln aus, nur für eine Zahl, die niemand las: 226 ms und 50 MB.
3. **Blocker-Worker entfernt.** Direkt: 24 µs je Anfrage; über den Worker: 110 µs, dazu rund 27 MB für die zweite Engine.
4. **Erst bei Bedarf:** `electron-updater` (rund 200 ms), Windows-Sprungliste (rund 200 ms, nur gepackt), Erweiterungs-Bibliotheken samt Preload (nur mit installierter Erweiterung), die Baustein-Dateien (nach dem ersten Tab, und nur noch einmal statt zweimal).
5. **CSP-Prüfung nur noch für Dokumente**, nicht für jede Datei.
6. **Bildschirmzeit-Abfrage nur im Vordergrund:** Der 10-Sekunden-Timer läuft nur, solange das Hauptfenster fokussiert und nicht minimiert ist und Bildschirmzeit aktiviert ist. Beim Wechsel in eine andere App oder beim Ausschalten der Funktion wird er beendet; Zählintervall und Verhalten während der Nutzung bleiben unverändert.
7. **Tab-UI vermeidet DOM-Arbeit:** Pin-Elemente werden wiederverwendet und unveränderte Favicons/Zustands-Icons nicht ersetzt. Die Startseite wird bei häufigen Meldungen höchstens einmal pro Sekunde neu geladen (beim Anzeigen sofort); ihre Zähler bleiben aktuell. Die Shell hat keine permanente `requestAnimationFrame`-Schleife; CSS-Animationen für aktive Zustände bleiben unberührt.

Geprüft und verworfen: GPU-Schalter (`--force-gpu-mem-available-mb`, `--disable-direct-composition`, `--num-raster-threads`, alle im Rauschen); Renderer des ersten Tabs vorstarten (spart im Modell rund 90 ms, aber das `about:blank` kann Adresse und Verlauf des Tabs überschreiben).

Der Rest beim Start ist Electron selbst und die Arbeit im Hauptprozess vor dem ersten Tab. Nacktes Electron mit zwei Ansichten lädt in 530 bis 700 ms, Preloads und Netzfilter kosten dabei nichts Messbares.

Offen: **bfcache** schaltet Electron selbst ab (`BackForwardCacheDisabledForDelegate`, auch in nacktem Electron, `--enable-features=BackForwardCache` ändert nichts). Aus der App heraus nicht behebbar.

Rust bringt hier nichts: Seiten rechnen in Blink und V8 (C++), bei uns wie in Chrome, und der einzige eigene heiße Pfad (Blocker) kostet 24 µs je Anfrage.

## Runde 6 (2026-12-15): Tab-Laden, erst messen

Messung mit lokalen Seiten (`test/e2e/harness.mjs`, Zeit im UI bis der Titel der Seite erscheint, Median aus 6 Läufen): neue Seite im leeren Tab 41–48 ms, schlafenden Tab wecken 29 ms. Der Browser selbst ist damit nicht der Engpass; was bei echten Websites bleibt, ist Netz, Verbindungsaufbau und der Renderer-Start.

Als Hebel geprüft und **ohne Wirkung** (60 Frames pro Seite, 8 Läufe je Variante, alle 393–423 ms, im Rauschen):

| Verdacht | Ergebnis |
|---|---|
| `shield.js` fragt in jedem Frame synchron den Hauptprozess (`shield:seed`) | Fingerabdruck-Schutz an/aus: 406 gegen 411 ms |
| Header-Hook `onBeforeSendHeaders` auf jeder Anfrage | ohne den Hook 414 gegen 423 ms |
| Werbeblocker (Brave-Engine) | aus: 393 gegen 423 ms, im Rauschen |
| Vorschaubild beim Verlassen eines Tabs (`takeThumb`) | Aufnahme 10 ms asynchron, Kodieren 3 ms im Hauptprozess |

### Übernommen

**Schlafender Tab lädt vor dem Klick.** Ruht der Zeiger 300 ms auf einem schlafenden Tab oder wird er gedrückt (der Druck kommt rund 80 ms vor dem Klick), baut `TabManager.warm` die Ansicht im Hintergrund auf und lädt die Seite. Der Klick findet sie fertig vor. Nicht in privaten Tabs, nicht unter Speicherdruck (`underPressure`), nur `http(s)`. Die Leerlaufuhr des Tabs beginnt mit dem Laden, er schläft nach der üblichen Zeit wieder ein. Die Verbindung wird weiter schon nach 120 ms vorab geöffnet (`tab:hint`). Preis: Wer mit dem Zeiger lange auf einem schlafenden Tab verweilt, weckt ihn auch ohne Klick; ein gezogener schlafender Tab wird durch den Druck geweckt. Test: `sleep.test.mjs`.

Nicht übernommen: Verbindung vorab für Suchanfragen. Die Suchmaschine würde schon beim Tippen einen Verbindungsaufbau sehen; die Regel „nie bei Suchen“ aus Runde 4 bleibt.

### Gefühl: gemessen (2026-12-15)

Reaktion der Oberfläche, Median: Klick auf einen Tab bis `aria-selected` im UI 9 ms, Tastendruck in der Befehlsleiste bis neue Treffer 6 ms (einschließlich Debug-Anbindung). Die Shell ist nicht der Engpass; was sich langsam anfühlt, ist das Warten auf das Netz.

Übernommen:
- **Verbindung zur Suchmaschine beim Öffnen der Befehlsleiste** (`warmEngine` in `main.ts`). Es geht kein Suchbegriff raus, nur der Verbindungsaufbau (wie Chromes Adressleiste). Gleiche Regeln wie Runde 4: `privacy.preconnect`, nie privat, nie mit VPN, höchstens einmal je Minute. Das ersetzt für diesen Fall die frühere Regel „nie bei Suchen“ (die gilt weiter fürs Tippen). Gewinn gegen Runde 4 geschätzt, nicht einzeln gemessen: 80–400 ms beim ersten Treffer.
- **Tab-Index nach dem Laden im Leerlauf** (`INDEX_TEXT`): `checkVisibility` erzwingt Layout; direkt nach dem Laden kostete das den ersten Klick auf schweren Seiten. Jetzt `requestIdleCallback` (höchstens 3 s Wartezeit).

Bewusst nicht: Hintergrundfarbe der Tab-Ansicht setzen (würde Seiten ohne eigene Farbe dunkel statt weiß zeigen).

## Runde 7 (2026-12-15): Kleinzeug im Hauptprozess

Beim Durchsehen gefunden: zwei Sätze oben stimmen nicht mehr mit dem Code überein. `needsTrim` beschneidet nur noch **unter Speicherdruck**, und den Zweig „unter Druck 3 statt 10 Minuten, höchstens 5 wach“ (`sleepMinutesFor`, `maxAwakeFor`, `tabs.max_awake`) gibt es nicht mehr — `max_awake` steht in `config.ts` unter `RETIRED`. Heißt: Auf einem Rechner ohne Speicherdruck hält kein Mechanismus die Zahl wacher Renderer klein; es schlafen nur Tabs nach ihrer Zeit. Das ist eine Produktentscheidung, keine Messung, deshalb hier nur festgehalten und nicht geändert.

### Übernommen (jeweils klein, alle in `npm test` und in den e2e-Läufen grün)

| Änderung | Messung | Wo |
|---|---|---|
| **Verlauf wird gebündelt geschrieben.** Jeder Besuch und jeder Titelwechsel war ein eigenes `appendFileSync` im Hauptprozess. Jetzt sammeln und einmal je Sekunde schreiben, plus beim Beenden. | `appendFileSync` einer Zeile: **0,565 ms** (500 Aufrufe, Defender an). Geprüft: nach 300 ms noch nichts auf der Platte, nach 1,5 s beide Zeilen da, nach normalem Beenden ist auch der letzte Besuch in der Datei. Preis: ein Absturz kostet höchstens die letzte Sekunde Verlauf. | `main/data.ts` (`appendVisit`, `flushVisits`) |
| **Vorschaubild wird nach dem Tabwechsel kodiert.** Der JPEG-Schritt lief im Hauptprozess genau in dem Moment, in dem der Wechsel passierte. | 3 ms je verlassenem Tab (Runde 6 gemessen) wandern aus diesem Moment heraus, die Aufnahme bleibt asynchron. | `main.ts` (`takeThumb`) |
| **Startseitenbild wird zwischengespeichert.** Es wurde bei jedem `start:get` gelesen und base64-kodiert (bei jedem Anzeigen der Startseite, bei jeder Einstellungsänderung). Jetzt einmal, Schlüssel ist Änderungszeit und Größe der Datei. | 3 MB Bild: Lesen + base64 **3,48 ms**, `stat` 0,037 ms. Geprüft: neues Bild wird sofort erkannt (400 KB statt 1,6 MB im Test). | `main.ts` (`startBackground`) |
| **Favicon-Speicher begrenzt** (400 Hosts, älteste fallen raus). | Vorher unbegrenzt, bis 64 KB je Host. | `main/favicons.ts` |
| **Zeigerabfrage nur im fokussierten Fenster.** Die 120-ms-Abfrage für eine versteckte Seitenleiste holte die Mausposition des ganzen Desktops, auch wenn kein Fenster den Fokus hatte. | Eine Systemabfrage weniger alle 120 ms im Hintergrund. Verhalten an der Kante unverändert. | `main.ts` (`watchHiddenSide`) |

### Getestet und verworfen

**UI-Bündel minifizieren.** `ui.js` 391 → 278 KB, `lib.js` 98 → 82 KB. A/B im Wechsel, je 4 Kaltstarts, gleiche Seite: Shell-Laden (Median) **289 ms minifiziert gegen 299 ms unminifiziert**, `ui-loaded` 605 gegen 601 ms. Kein Unterschied außerhalb des Rauschens — der Engpass ist der DOM-Aufbau der Shell und die IPC-Runde, nicht das Parsen. Deshalb nicht übernommen (Stacktraces bleiben lesbar). Die 113 KB weniger Installation sind kein Grund.

**Tab-Oberfläche nur noch einmal je Frame zeichnen.** Ein Seitenaufbau meldet mehrfach (Adresse, Titel, Icon, Spinner, zurück/vor), und jede Meldung baute Spaces, Pins, Tabs, Topbar und Notizen neu. Im Vordergrund funktionierte der Umbau auf `requestAnimationFrame` (mit 40-ms-Rückfall) und alle geprüften e2e-Tests außer einem liefen durch. Der eine zeigte den Preis: In einem Fenster, das nicht im Vordergrund steht, drosselt Chromium rAF und Timer, die Anzeige hing der Meldung bis zu einer Sekunde nach — `sidebar.test.mjs` zählte die Tab-Elemente und lief in eine Zeitüberschreitung. Eine Anzeige, die hinter dem Zustand herläuft, ist genau das, was nicht schlechter werden darf; deshalb zurückgenommen. Wer das noch einmal versucht, muss den Rückfall im Hauptprozess bauen (dort drosselt nichts), nicht im Renderer.

**Nicht angefasst:** `shield:seed` je Frame (in Runde 6 schon gemessen: 406 gegen 411 ms, kein Effekt), Schlafzeit-Standard (Verhaltensänderung: Rückkehr lädt neu), Einstellungen-DOM erst bei Bedarf bauen (mittlerer Aufwand, kleiner Gewinn), Renderer-Deckelung (bricht die Seitentrennung).

## Runde 8 (2026-12-15): Was nach außen geht, was im Hintergrund läuft

Zwei Fragen, beide mit Chromium bzw. Windows gemessen statt aus dem Code geraten: **Welche Dienste schicken etwas wohin?** und **was läuft im Leerlauf mit?**

### Netzwerk (NetLog, 30 s Leerlauf, eine Seite, ein Textfeld)

Vier Ziele, alle erklärt: `update.googleapis.com` + `edgedl.me.gvt1.com` (DRM-Modul), `api.github.com` (Update-Prüfung, nur in der installierten Fassung), `wpad` (Proxy-Automatik von Windows), die gewählte Suchmaschine (nur Verbindungsaufbau für die Adressleiste). Kein Crash-Reporter, keine Variations-, Safe-Browsing- oder Übersetzungs-Abfrage, keine Analytics-Bibliothek. Einzige Google-Verbindung ist der Widevine-Updater; Details und der Schalter stehen in [Dokument 04](04-ziele-und-architektur.md).

**Getestet und verworfen:** die Prüfung per JavaScript abschalten (`components.enabled = false`). Sie lief 9 s später trotzdem und lud 22 MB. Der Prozessschalter `--disable-component-update` stoppt sie zuverlässig, verhindert aber auch die Registrierung des Moduls (gemessen: `NotSupportedError`, kein Netflix). Deshalb nur bei `privacy.drm = false` gesetzt; DRM bleibt Standard an.

### Prozesse und Dienste

| Prüfung | Ergebnis |
|---|---|
| Prozessbaum im Leerlauf (1 Tab) | 5 Prozesse: Browser, GPU, NetworkService, 2 Renderer. Kein `crashpad_handler`, kein Hilfsprogramm, kein Tray-Prozess |
| Kindprozesse | keine (Tor startet nur mit `privacy.vpn`; `reg` nur für die Standardbrowser-Prüfung, höchstens alle 30 Minuten) |
| Lauschende Ports | **keine**. Schnittstelle (`[api] enabled = false`) und Handy-Seite starten nur auf Wunsch; beide binden an `127.0.0.1` bzw. die LAN-Adresse |
| Autostart / Login-Item | nicht vorhanden; `window-all-closed` beendet die App vollständig |
| Fenster | Bibliothek, Vorschau und Peek entstehen erst beim Öffnen |
| Rechtschreibprüfung | Standard aus (`spellcheck = ""`), lädt also keine Wörterbücher |
| Wetter | nur wenn ein Wetter-Block auf der Startseite steht und ein Ort eingetragen ist |
| Filterlisten | alle zwei Tage ein voller Download (`cache: 'no-store'` absichtlich: keine Kopie der Listen im HTTP-Cache). Ein bedingter Abruf würde Traffic sparen, aber 8 Listen alle 48 h sind kein Grund für mehr Code |

### Timer: gemessen, nicht geändert

Der Hauptprozess hat vier dauerhafte Timer: 15 s (Tabs schlafen legen, Leerlauf-Tabs schließen), 30 s (Erinnerungen wecken, Bildschirmzeit sichern), 10 s (Bildschirmzeit, nur bei fokussiertem Fenster), 24 h (Update-Prüfung). Um zu sehen, ob die Frequenz überhaupt etwas kostet, lief die App einmal normal und einmal im Testmodus mit **500 ms** statt 15/30 s:

| Variante | CPU in 61 s Leerlauf | pro Kern |
|---|---|---|
| normal (15 s / 30 s) | 0,19 s | 0,31 % |
| Testmodus (500 ms, also 30- bis 60-fach so oft) | 0,67 s | 1,11 % |

Ein Tick kostet damit rund **0,02 s pro Minute** — die Timer sind ~9 % des ohnehin kleinen Leerlaufverbrauchs. Sie auf „nur bei Bedarf" umzubauen (Schlafen nur, wenn wache Tabs da sind; Sichern nur bei ungesicherten Daten) würde höchstens 0,02 s/Minute sparen und dafür neue Zustandslogik in den Schlaf-Mechanismus bringen. Nach der Regel oben: nicht übernommen.

**Ebenfalls verworfen:** `usage.json` seltener schreiben (2 × pro Minute, wenige KB, nur bei fokussiertem Fenster), Standardbrowser-Prüfung ohne `reg`-Aufruf (Windows führt die echte Wahl in `UserChoice`; Electron fragt die falsche Stelle), Wörterbuch-Download vorab (Standard ist aus).

## Runde 9 (2026-12-15): Warum das Fenster beim Start leer wirkt

Ausgangspunkt: Das Fenster ist bei **365 ms** sichtbar, der erste fertige Frame kommt bei **1060 ms**. Verdacht: die Shell blockiert den ersten Frame. Zwei Trace-Marken eingebaut (`ready-to-show`, `window-shown`), dann in Kaltstarts nachgemessen — die vollständige Auswertung steht in [Dokument 28](28-performance-hebel.md).

Kurzfassung: Der erste Frame kommt bei ~730 ms, aber der Haupt-Thread arbeitet daran nur ~150 ms (Skript 20, Style 25, Layout 30). Selbst eine Seite mit **nur einer Hintergrundfarbe** braucht hier 520–620 ms, mit `--disable-gpu` nur 176 ms. Ursache ist die Initialisierung des GPU-Prozesses: Chromium meldet `initializationTime ≈ 0,49 s` (RTX 3070 Ti, kalt wie warm). Das Fenster später zu zeigen ändert nichts (gemessen: `show: true` 716–744 ms gegen `show: false` 728–732 ms).

**Verworfen, mit Messung:** Fenster erst bei `ready-to-show` zeigen (verschiebt nur, der Nutzer wartet länger), UI weiter trimmen als Hebel für den ersten Frame (Obergrenze ~50 ms, siehe A4 in Dokument 28), GPU-Compositing abschalten (halbiert die Startzeit, kostet aber Video/Scrollen/DRM-Pfad).

**Nicht geändert:** die beiden Trace-Marken bleiben, sie kosten nichts (`GUS_TRACE` nicht gesetzt = ein `if`). Nächste Schritte mit Messplan: Dokument 28, Abschnitt 6.

## Runde 8 (2026-12-17): Speicher im Hintergrund

Aufbau: `electron .`, frisches Profil, privater Speicher über `app.getAppMetrics()`, 7 Tabs (6 echte Seiten), Fenster minimiert. Ein Lauf je Variante.

| Stand | privat |
|---|---|
| ohne Änderung, minimiert | 603 MB |
| `tabs.background_sleep_minutes = 1`, 100 s minimiert | 309 MB |

**Übernommen:** `background_sleep_minutes` (Standard 5): Hat 5 Minuten lang kein Fenster den Fokus, gilt diese kürzere Schlafzeit. „Nie“ bleibt „Nie“, Ausnahmen (Ton, Laden, angepinnt, wach gehalten, offener Tab) gelten weiter.

**Verworfen:** das Beschneiden auch ohne Speicherdruck. In der Gegenprobe kein Gewinn (der Grafikprozess gibt den Speicher von allein frei).

**Erweiterungen** sind der zweite große Posten (Bitwarden rund +165 MB, Claude rund +80 MB); ihre Service Worker starten nach dem Beenden sofort wieder.
