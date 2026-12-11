# 03 – Designsprache (aus gustaff.dev)

Quelle: `public/css/main.css` des Website-Repos (Tokens direkt gelesen, nicht geraten). Die Browser-Oberfläche soll sich anfühlen wie eine Fortsetzung der Seite: warm, ruhig, runde Pillen, federnde Bewegung, ein einziger Orange-Akzent.

## Token (1:1 übernehmbar als CSS-Variablen der Shell)

### Farbrollen

| Rolle | Light | Dark |
|---|---|---|
| background | `#F6F6F7` | `#0F0D0B` (warmes Schwarz) |
| surface | `#FFFFFF` | `#1C1916` |
| text | `#1D1D1F` | `#EDE8E0` |
| text-secondary | `#424245` | `#C9C1B6` |
| text-muted | `#55555A` | `#A09389` |
| text-subtle | `#66666C` | `#8C8078` |
| accent (primary) | `#E8651A` | `#E8651A` |
| accent-soft | `#F09060` | `#F09060` |
| accent-pale (Fläche) | `#FAEADE` | `#261B14` |
| accent-text (Text/Fokus, AA) | `#A4520E` | `#F09060` |
| accent-hover | `#C2500C` | – |
| success | `#1D7A46` | `#5FC88A` |
| info/cert | `#1D5FB4` | `#7DB2F5` |
| destructive | `#B3261E` | `#FF8A80` |
| border | `rgba(0,0,0,.055)` | `rgba(255,255,255,.065)` |
| line | `rgba(0,0,0,.10)` | `rgba(237,232,224,.12)` |
| soft (Hover/Segmente) | `rgba(128,128,136,.14)` | gleich |

Die Dark-Variante ist **warm** (Braunton im Schwarz, cremeweißer Text), nicht kaltes Grau. Das ist die auffälligste Eigenheit und sollte erhalten bleiben.

### Typografie

- Schrift: **Inter** (selbst gehostet), Fallback `system-ui, -apple-system, 'Segoe UI', Roboto`. Mono: `ui-monospace, 'SF Mono', Menlo, Consolas`.
- Überschriften Gewicht 600, `text-wrap: balance`.
- Für die Browser-Shell zusätzlich nötig (Vorschlag): UI-Grundgröße 13–14 px für Tab-Zeilen, 16 px im Command-Feld, 12 px für Hinweise. Die Richtwerte aus deiner CLAUDE.md (H1 48–64 px usw.) gelten für Seiten, nicht für Browser-Chrome.

### Abstände, Radien, Bewegung, Schatten

- Abstand: 4, 8, 12, 16, 20, 24, 32, 40, 48, 64, 96, 128 (`--space-1 … --space-32`).
- Radien: 8 (klein), 16, 24 (groß), 32 (Karte), 999 (Pille). Tab-Zeilen und Eingabefelder sind **Pillen**.
- Easing: `--ease-out: cubic-bezier(.22,1,.36,1)`, `--ease-spring: cubic-bezier(.32,.72,0,1)`, dazu ein `linear()`-"Wobble" für verspielte Momente.
- Dauer: 150 ms (schnell), 300 ms (Standard), 600 ms (langsam).
- Schatten warm getönt (`rgba(28,20,16,…)`), vier Stufen sm/card/float/xl.
- Touch-/Klickfläche: mindestens 44 px (`--tap`).
- Fokus: 2 px Outline in `text` (Tinte), Offset 3 px.
- **Orange ist selten, keine zweite Grundfarbe.** Wie auf gustaff.dev tragen Schwarz und Weiß (`text`, `chrome`, `soft`) die ganze Oberfläche: Auswahl, Schalter, Fokus, Hover und Primärknöpfe sind Tinte, nicht Akzent. Der Akzent färbt nur Besonderes: Logo, Ladebalken, Lesezeichen-Stern, wacher-Tab-Punkt, Ton/Privat/Geteilt-Symbole, Space-Punkt. Die Akzentfarbe bleibt wählbar, wirkt aber nur dort.

## Muster der Seite, die zum Browser passen

| Muster auf gustaff.dev | Verwendung im Browser |
|---|---|
| Schwebende dunkle **Pille mit Icons** (`.pj-dock`, sticky unten, runde 48-px-Chips) | Space-/Pin-Dock; Alternative zur Seitenleiste im Compact-Modus |
| **Segmentschalter mit gleitender Markierung** (`.intro-switch`, `.intro-mark`, Spring-Übergang) | Tab-Ansicht umschalten (Seite/oben/kompakt), Space-Wechsel |
| **Gleitende Hover-Pille** in der Navigation (`.nav-mark`) | Hover/aktiver Tab in der Tab-Liste: eine Pille wandert, statt dass Zeilen blinken |
| Such-/Eingabepille 52 px hoch, Radius 100, max. 620 px | **Command-Bar** (`Ctrl+L`/`Ctrl+K`) |
| Dunkle Tooltip-Pille | Tooltips, kurze Statusmeldungen |
| `view-transition` mit Spring (Bildzoom) | Tab-/Space-Wechsel, Vollbild-Übergänge |
| Statuspunkt/Badge (Live, Demo, In Arbeit) | Tab-Zustände: schläft, lädt, blockiert N |
| Selbstironischer, direkter Ton | Leere Zustände, Fehlerseiten, Einstellungstexte (siehe unten) |

## Ton und Copy

Aus der Seite: kurz, direkt, selbstironisch, ehrlich ("Schreib mir.", "Entwickler von Apps, die wirklich laufen."). Für den Browser: Einstellungstexte erklären konkret, was passiert, ohne Marketing. Leere Zustände dürfen witzig sein, Fehler und Sicherheitswarnungen nie. Name und Wortspiel "Gusearch" (Gustaff + Search) ist Arbeitstitel; Marke "Search" und dessen Icon gehören Office Commun, siehe Hinweis im Search-README → eigenes Logo nötig, vorhandene Gustaff-Logos in Orange/Schwarz/Weiß sind nutzbar.

## Übersetzung in die Browser-Oberfläche

```
┌──────────────────────────────────────────────────────────────┐
│ ● ● ●                                                        │
│ ┌─────────┐                                                  │
│ │ ◐ Space │   ╭───────────────────────────────────────╮     │
│ │         │   │  Suchen oder Adresse eingeben       ⌘L │     │ <- Pille, nur bei Bedarf
│ │ ▌Tab A  │   ╰───────────────────────────────────────╯     │
│ │  Tab B  │                                                  │
│ │  Tab C  │            [  Seiteninhalt (WebView)  ]          │
│ │  · · ·  │                                                  │
│ │ [+]     │      ╭──────────────────────╮                    │
│ └─────────┘      │ ◉  ◉  ◉  ◉   (Dock)  │ <- optional        │
│                  ╰──────────────────────╯                    │
└──────────────────────────────────────────────────────────────┘
```

Skizze, keine Vorgabe. Echte Entwürfe entstehen in Phase 0 als statische HTML-Mockups mit den Tokens oben, geprüft mit Playwright-Screenshots; optional Stitch zur Exploration (Stitch-Ausgabe ist Referenz, kein Code).

## Anpassbarkeit der Optik

Alle Werte oben sind Variablen. Eine Theme-Datei (`theme.css` oder JSON) überschreibt sie, ohne dass App-Code angefasst wird. Das gustaff.dev-Theme wird das mitgelieferte Standard-Theme.
