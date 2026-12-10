# Phase 1 – Ergebnisse (Kern "Quiet")

Stand: 2026-12-10. Code in [app/](../app/). Start: `cd app && npm install && npm start`. Prüfen: `npm run check` (Typen + 28 Unit-Tests), `npm run test:e2e` (13 UI-Tests gegen die echte App).

## Was steht

| Bereich | Stand |
|---|---|
| Fenster | `BaseWindow` mit eigener Titelleiste (native Fensterknöpfe über der Leiste), Größe und Position werden gemerkt |
| Aufbau | Eine UI-`WebContentsView` über das ganze Fenster, die Seiten-Views liegen darüber. Das UI meldet das Rechteck der Seitenfläche (`page:rect`), Main positioniert die Seite dorthin. Layout bleibt damit reines CSS |
| Command-Bar | Strg L / Strg T. Aktion zuerst (öffnen oder suchen), dann offene Tabs, Lesezeichen, Verlauf. Alt+Enter = neuer Tab. Liegt über der Seite, weil das UI dafür kurz nach oben geholt wird |
| Adressauflösung | `core/address.ts`: Domain, host:port, lokale Adressen (http), Suche sonst. `javascript:`/`data:` werden nie geöffnet. http→https nur in der Leiste, lokale Adressen ausgenommen |
| Tabs | Lazy: leere und schlafende Tabs haben keinen Renderer. Schlafen nach N Minuten (Standard 20, 0 = nie), nicht bei Ton oder Laden. Wiederherstellen beim Start: nur der aktive Tab wird geladen. Strg Umschalt T holt geschlossene Tabs zurück |
| Konfiguration | `config.toml` im Profilordner ist die einzige Quelle. Live-Reload, Fehler pro Wert (Rückfall auf Standard), Syntaxfehler behält die letzte gute Konfiguration und zeigt die Zeile. Die Oberfläche schreibt per Zeilen-Patch und lässt Kommentare stehen |
| Tastenkürzel | Alle in `[keys]` änderbar, 16 Aktionen |
| Darüber hinaus | Suche auf der Seite, Zoom (pro Host von Chromium gemerkt), Lesezeichen, lokaler Verlauf (JSONL), Downloads ohne Dialog mit Hinweis in der Seitenleiste, Kontextmenü, Vollbild für Videos, Einzelinstanz |
| Sicherheit | UI: Sandbox, Context Isolation, CSP ohne Inline-Skripte, feste IPC-Allowlist in Preload und Main (Absender wird geprüft). Seiten sehen die Brücke nicht (getestet). Berechtigungen: alles verweigert außer Vollbild und Zwischenablage schreiben. Electron/App-Kennung aus dem User-Agent entfernt |
| Bundle | `ui.js` 20 KB, `main.js` 63 KB (inkl. TOML-Parser) |

## Nicht in Phase 1 (bewusst)

- **Stille signierte Updates:** braucht ein Signaturzertifikat und einen Update-Server. Offen.
- **Favicons:** Platzhalterbuchstaben. Favicons zu laden heißt, pro Seite eine weitere Anfrage aus dem UI zu schicken. Kommt mit einem Cache.
- **Berechtigungs-Dialog** (Kamera, Standort …): alles wird verweigert, bis die Abfrage gebaut ist.
- **Verlauf in SQLite:** JSONL reicht bis einige zehntausend Einträge, danach wechseln.
- **Kontextmenü:** nativ, nicht im Stil der Shell.
- **Mehrsprachigkeit:** Texte stehen deutsch im Code.

## Befunde beim Bauen

- **`matchMedia('(prefers-color-scheme)')` im UI-View folgte Windows nicht**, obwohl `nativeTheme` dunkel war. Main löst „System" deshalb selbst auf und schickt `dark` mit der Konfiguration.
- **CDP-Tasten umgehen `before-input-event`.** Die Tastenkürzel sind darüber nicht testbar. Der Test-Hook (`test:key`, nur mit `GUS_TEST_PORT`) schickt Tasten per `sendInputEvent`, das den echten Pfad nimmt.
- **Fenster ziehen** (`-webkit-app-region: drag` in der UI-View) ist nicht automatisch geprüft. Bitte einmal von Hand testen.
- Der Test-Hook (Debug-Port, `test:key`, Schlaf-Zeitraffer, immer-oben) existiert nur, wenn `GUS_TEST_PORT` gesetzt ist.
