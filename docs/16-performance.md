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

## Offen / Ideen mit Messbedarf

- **Startzeit:** `minify` für das Main-Bundle (617 KB auf 358 KB) und `module.enableCompileCache()` in einem kleinen Start-Skript. Nicht belastbar gemessen, weil der Rechner geteilt war. Mit ruhigem Rechner (mindestens 10 Läufe je Variante) nachholen.
- **Blocker-Listen:** Der Blocker lädt nach dem Anzeigen des Fensters. Der zuerst wiederhergestellte Tab startet davor. Das ist eine Lücke beim Datenschutz und ein Ruckler im Hauptprozess. Prüfen, ob das Laden vor dem ersten `loadURL` schnell genug ist.
- **Vorschläge pro Tastendruck:** `History.search` bildet pro Eintrag `toLowerCase()`-Texte neu. Bei sehr großem Verlauf (50.000+) die Kleinschreibung einmal zwischenspeichern.
- **Installer:** Sprachdateien außer `de` und `en-US` weglassen (49 MB, Dokument 07).
- **Erweiterungen:** Jede Erweiterung bringt eigene Hintergrundprozesse. Standard bleibt: nur auf Klick installieren.
