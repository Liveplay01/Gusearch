# 05 – Roadmap

Reihenfolge nach Risiko: erst das Unsichere beweisen, dann bauen. Nichts davon ist begonnen. Aufwände sind bewusst nicht in Stunden geschätzt; Phase 0 liefert die Datenbasis dafür.

## Phase 0 – Spikes und Entscheidung (Wegwerfcode)

Ziel: Option D oder E mit Messwerten wählen. Alles hier ist "throwaway".

| Spike | Frage | Erfolgskriterium |
|---|---|---|
| S1 Electron-Shell (Hauptweg) | `WebContentsView` pro Tab + UI-View, Overlays | Dropdown/Kontextmenü liegt über Seite; Tab-Wechsel < 100 ms |
| S2 Tauri-Shell (nur Vergleich) | Gleicher Aufbau mit WebView2 | Zeigt, wie viel RAM/Größe wir gegenüber S1 sparen würden |
| S7 Erweiterungen | `electron-chrome-extensions` mit uBlock Origin und Bitwarden | Beide installierbar, Popup öffnet, Kernfunktion arbeitet (Bitwarden ist Pflicht, uBlock Origin geprüft/optional) |
| S3 Messung | RAM/CPU/Start/Installergröße | 1 Tab Ruhe, 10 Tabs, 10 Tabs davon 9 schlafend, 24 h Leerlauf; vs Chrome, Zen, Firefox (Search nur falls Mac verfügbar). Speicher als "private working set" bzw. footprint, nicht RSS |
| S4 Blocker | Request-Blocking auf Engine-Ebene | Filterliste greift ohne JS-Injektion |
| S5 Mockups | Designsprache auf Browser-UI | Statische HTML-Mockups, hell/dunkel, mit Playwright geprüft; optional Stitch-Exploration |
| S6 Sleep | Tab freigeben und wiederherstellen | Prozess verschwindet, URL/Scroll bleiben |

**Ausgang (erledigt, 2026-12-10):** Ergebnisse in [07-phase0-ergebnisse.md](07-phase0-ergebnisse.md). Entscheidung: **Electron `WebContentsView`** (wegen Bitwarden/Erweiterungs-UI und Overlays). Offen vor Phase 1: Bitwarden-Login-Test durch dich, Bestätigung der angepassten Zielwerte.

## Phase 1 – Kern ("Quiet") – gebaut, Ergebnisse: [08-phase1-ergebnisse.md](08-phase1-ergebnisse.md)

Ein Fenster, Tab-Liste (links/oben), Command-Bar, Adressauflösung (URL vs. Suche, Suchmaschine einstellbar), Lazy Tabs, lokaler Verlauf, Lesezeichen, Hell/Dunkel mit Tokens, Einstellungsdatei, vollständige Tastatursteuerung, Downloads, Zoom, Suche auf der Seite, HTTPS-Standard, stille signierte Updates. Test-Hook und Playwright-Tests der UI.

## Phase 2 – Alltag – teilweise gebaut, Stand: [09-phase2-3-ergebnisse.md](09-phase2-3-ergebnisse.md)

Spaces (Farbe/Name), Pins, Sleeping Tabs mit "Keep Awake", Split View, Tracker-/Werbeblocker (Standard an), Hide Element, Reading Mode, Floating Video (wenn Engine es erlaubt), Peek/Glance, private Tabs, Import (Zen, Firefox, Chrome, Arc, Brave, Edge).

## Phase 3 – Anpassungsschicht – teilweise gebaut, Handbuch: [10-anpassen.md](10-anpassen.md)

Theme-Format und Theme-Wechsler, User-CSS für die Shell mit stabilen `data-*`-Hooks, Layout-Optionen, Tastenkürzel-Editor, Befehlspalette, Pro-Seiten-Regeln (CSS/Zoom/Berechtigungen/UA), dokumentierte Mod-API, Beispiel-Mods. Doku: "Alles ändern" als Handbuch.

## Phase 4 – Sync-Client – Client gebaut, Schnittstelle: [11-sync.md](11-sync.md)

Datenmodell nach Search-Vorbild, Verschlüsselung auf dem Client, Konfliktregeln, UI (Gerät, Zustand, Fehler, "alles vom Server löschen"). Transport als austauschbare Schnittstelle. **Server-Teil: außerhalb meines Auftrags.**

## Phase 5 – Erweiterungen und weitere Geräte – Stand: [12](12-erweiterungen.md), [13](13-weitere-systeme.md)

Chrome-Erweiterungen sind jetzt Anforderung: Basisunterstützung zieht in Phase 2 vor (Spike S7 entscheidet), Phase 5 vertieft (Store-Installation per Link, Kompatibilitätsliste). Danach: weitere Betriebssysteme (macOS/Linux), Mobil als eigenes Projekt (nicht in diesem Plan enthalten).

## Querschnitt (laufend)

- Sicherheits-Review pro Phase (IPC-Allowlist, CSP, Abhängigkeiten).
- Langzeit-Speichertest (Search meldet Wachstum des Hauptprozesses über Tage).
- Barrierefreiheit: Tastaturbedienung, Fokus, Kontrast (AA), `prefers-reduced-motion`.
- Datenschutz-Tabelle aktuell halten.
- Messwerte pro Release festhalten (RAM, Start, Installergröße), damit Gewicht nicht schleichend wächst.

## Wann ist 1.0?

Du nutzt es mindestens zwei Wochen als einzigen Alltagsbrowser auf deinem Hauptgerät, ohne zurückzuwechseln, und die Messlatten aus Dokument 04 sind erreicht oder bewusst angepasst.
