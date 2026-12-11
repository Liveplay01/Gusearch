# 15 – Bewegung und Schnellmodus

Die Oberfläche bewegt sich, damit Änderungen verständlich bleiben: Etwas, das erscheint, kommt von irgendwo her; etwas, das verschwindet, geht kurz vor dem Verschwinden noch einmal sichtbar weg. Alles andere bleibt still. Mit dem **Schnellmodus** ist die Oberfläche komplett ruhig.

## Regeln

- Bewegt werden nur `opacity` und die einzelnen Eigenschaften `translate`, `scale` und `rotate`. Die einzige Ausnahme ist die Höhe eines Tabs, der erscheint oder geschlossen wird, damit die Liste nachrückt statt zu springen.
- **Zustandswechsel sind Transitions** (Hover, Schalter, Auswahl). Sie lassen sich mitten in der Bewegung umkehren. **Einmalige Auftritte sind Keyframes** (Panel, Tab, Stern).
- Auftritte laufen mit `--ease-out` oder `--ease-spring` und `--dur-enter` (260 ms). Abgänge sind kürzer (`--dur-exit`, 140 ms) und leiser.
- Druck auf Knöpfe: `scale(.97)`, bei kleinen Controls `.94`. Kein `transition: all`.
- Auf der Startseite und in Einstellungen darf es etwas mehr sein (`--dur-slow`, 420 ms mit leichter Staffelung); in der dichten Tab-Liste nicht.

## Was sich bewegt

| Wo | Was |
|---|---|
| Seitenleiste | Gleitet beim Start und beim Einblenden von der Seite herein |
| Tab-Liste | Neuer Tab wächst ein, geschlossener schrumpft weg, Rest rückt nach; Space-Wechsel blendet die Liste um |
| Space-Umschalter, Einstellungs-Umschalter | Eine Markierung gleitet zum gewählten Eintrag |
| Befehlsleiste | Hintergrund blendet ein, Feld federt von oben herein, beim Schließen kurzer Abgang |
| Einstellungen | Fläche steigt auf, Abschnitte folgen leicht gestaffelt |
| Layout-Leiste, Hinweis (Toast), Berechtigung, Suche auf Seite, Zoom | Kurzer Auftritt; Layout-Leiste und Toast haben auch einen Abgang |
| Startseite | Titel, Feld, Lesezeichen und Bausteine erscheinen nacheinander |
| Fehlerseite | Das Symbol springt leicht ein |
| Zurück/Vor | Das Symbol lehnt sich beim Drücken in die Richtung |
| Neu laden | Dreht sich beim Klick; wechselt beim Laden weich zum Stopp-Symbol |
| Lesezeichen-Stern | Springt kurz auf, wenn die Seite gerade gespeichert wurde (nicht beim Tabwechsel) |
| Schalter, Akzentfarbe | Der Knopf zieht sich beim Drücken in die Länge; der Ring um die gewählte Farbe wächst ein |
| Hell/Dunkel oder Akzent wechseln | Alle Farben blenden für 250 ms über |

Der Seiteninhalt (die Webseite selbst) wird nie animiert: Er ist eine eigene Ansicht über der Oberfläche. Deshalb gibt es auch keinen Abgang beim Schließen der Einstellungen, wenn dahinter eine Seite liegt, und die Seitenleiste ändert ihre Breite nicht animiert, denn das würde die Seite in jedem Bild neu in der Größe ändern.

## Flüssige Bewegung

Die Handschrift von gustaff.dev: Formen strecken sich wie Tropfen und federn in ihre Lage. Standard an, einstellbar direkt unter dem Schnellmodus (`appearance.liquid`, Befehlsleiste „Flüssige Bewegung“). Der Schnellmodus und „Bewegung reduzieren“ des Systems schalten sie immer ab; `html[data-liquid]` gibt es dann nicht.

| Wo | Was |
|---|---|
| Space-Umschalter, Segment-Schalter | Die Markierung besteht aus zwei Pillen, eine eilt voraus, eine folgt. Ein Goo-Filter (`#goo-ui`: Weichzeichnen, Alpha hart schneiden) verschmilzt sie, solange sie sich bewegen (`data-flow`). In Ruhe ist es eine scharfe Pille |
| Hell/Dunkel | Das neue Schema wächst als Kreis aus dem Klick (View Transition, `clip-path`). Zu Hell zieht sich das dunkle zurück. Ohne frischen Klick aus der Fenstermitte |
| Befehlsleiste, Hinweis, Berechtigung, Suche, Zoom | Kommen gestaucht herein und federn auf (`--ease-wobble`) |
| Schalter, Knöpfe | Der Knopf des Schalters zieht sich beim Drücken in die Länge; Knöpfe federn nach dem Loslassen |
| Ladebalken | Streckt sich beim Beschleunigen, statt gleichmäßig zu gleiten |

Kosten: Filter und Kreis laufen nur während der Bewegung, nichts im Leerlauf. Seiteninhalt bleibt unberührt.

## Schnellmodus

Ein: Einstellungen > Aussehen > Schnellmodus, oder Befehlsleiste (`Strg L`, dann `>` „Schnellmodus“), oder in `config.toml`:

```toml
[appearance]
fast_mode = true
```

Der Schnellmodus setzt `data-fast` auf `<html>`. Dann gilt:

- alle Animationen und Transitions sind aus (auch Hover-Übergänge und weiches Scrollen),
- alle Dauern sind 0 ms, Schatten sind aus, schwebende Flächen bekommen nur einen dünnen Rand,
- JavaScript startet keine Bewegung mehr (`motionOn()` in `ui.ts` ist falsch), Elemente verschwinden sofort,
- die Ladeanzeige ist ein ruhiger Streifen statt eines laufenden.

Zustände bleiben erkennbar, nur ohne Übergang. Das Betriebssystem-Signal „Bewegung reduzieren“ (`prefers-reduced-motion`) wirkt für Animationen genauso, dort bleiben nur kurze Farb- und Transparenzübergänge.

## Eigene Animationen

Neue Auftritte nutzen die Tokens aus `tokens.css` (`--dur-*`, `--ease-*`). Wer per `custom.css` eigene Bewegung ergänzt, sollte `[data-fast]` respektieren: Im Schnellmodus sind Animationen mit `!important` abgeschaltet und lassen sich nur durch Ausschalten des Modus zurückholen. Der Baustein „Ohne Bewegung“ bleibt für Leute, die nur Animationen, aber keine Schatten abschalten wollen.
