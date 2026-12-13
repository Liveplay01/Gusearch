# Mitmachen

Am meisten hilft in der Alpha eine genaue [Fehlermeldung](https://github.com/Liveplay01/Gusearch/issues/new/choose).

## Entwickeln

Alles passiert im Ordner `app/`. Voraussetzungen: Windows, Node.js 22 oder neuer.

| Befehl | Zweck |
|---|---|
| `npm ci` | Abhängigkeiten installieren |
| `npm run lists` | Filterlisten laden |
| `npm start` | Bauen und starten |
| `npm run check` | Typprüfung und Unit-Tests |
| `npm run test:e2e` | Tests gegen die echte App |
| `npm run installer` | Windows-Installer bauen |

## Aufbau

| Ordner | Inhalt |
|---|---|
| `app/src/core` | Reine Logik ohne Electron, mit Unit-Tests |
| `app/src/main` | Electron-Hauptprozess |
| `app/src/preload` | Brücke zwischen Seiten und App |
| `app/src/ui` | Oberfläche (HTML, CSS, TypeScript) |
| `app/test` | Unit- und End-to-End-Tests |

## Regeln

- Vor einem Pull Request muss `npm run check` ohne Fehler laufen.
- Neue Logik kommt nach `src/core` und bekommt einen Test.
- Farben und Texte folgen den [Farb- und Sprachregeln](docs/25-farb-und-sprachregeln.md).
- Keine Telemetrie.
