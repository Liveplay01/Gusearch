# Angepinnte Tabs wie in Zen

## Ziel
Umsteigen von Zen soll sich nahtlos anfühlen: Essentials, angepinnte Tabs, Ordner, Gruppen und Tabs in einer Seitenleiste, frei verschiebbar.

## Verhalten
- Essentials bleiben Kacheln. Angepinnte Tabs sind Zeilen pro Space, mit einklappbaren Ordnern, über den normalen Tabs.
- Verschieben zwischen Essentials, Pins, Gruppen und Tabs per Drag-and-drop und Rechtsklick. Ein Ordner wird bei den Tabs zur Gruppe und umgekehrt.
- Pins und Essentials schlafen nicht automatisch (`tabs.sleep_pinned`, Standard aus). Von Hand geht es immer.
- Lesezeichen-Import legt alle Lesezeichen als Pins im aktuellen Space an, Ordner als Pin-Ordner. Die Lesezeichen selbst bleiben.
- Private Tabs öffnen in einem eigenen Fenster ohne Pins. Es wird nicht gespeichert.
- Alte Tabs kommen beim Start wieder (Standard an, abschaltbar; bestehende Installationen werden einmal umgestellt).

## Ansätze
- **Ordner als Pfad am Pin (`folder: string[]`), gewählt:** Sync und Speichern laufen ohne neuen Datentyp. Leere Ordner gibt es nicht, genau wie bei Tab-Gruppen.
- Eigene Ordner-Objekte: leere Ordner möglich, braucht aber eine neue Sync-Art.

## Grenzen
- Der offene/geschlossene Zustand eines Ordners ist lokal und wird nicht synchronisiert.
- Ein Ordner kann nicht zu Essentials werden.
