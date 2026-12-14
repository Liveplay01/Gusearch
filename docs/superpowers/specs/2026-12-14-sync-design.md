# Sync ohne stillen Datenverlust

**Ziel:** Kein Gerät verliert Änderungen, ohne dass der Nutzer es so wollte. Alle Geräte landen auf demselben Stand.
**Nicht-Ziel:** Echtzeit-Push, offene Tabs, CRDT, neue Abhängigkeiten.

## Wege
- A: nur der Client. Gleichzeitiges Schreiben bleibt riskant.
- B (gewählt): Client plus kleine Protokoll-Erweiterung im Server `Gusearch-Sync`.
- C: CRDT-Bibliothek. Zu viel für diese Datenmenge.

## Protokoll (in beide Richtungen kompatibel, Deploy-Reihenfolge egal)
- `GET ?since&limit`: seitenweise, `more: true` solange noch etwas folgt. Ohne `limit` alles wie bisher.
- `GET` liefert `epoch` (Entstehungszeit des Kontos, 0 ohne Konto). Ändert er sich, wurde der Server geleert.
- `POST`: je Datensatz optional `base` (zuletzt bekannte Revision). Passt sie nicht, wird nicht geschrieben: `conflicts`. Antwort nennt `revs`.

## Client
- Neue Spaces und Pins bekommen Zufalls-IDs. Gleiche alte ID beim ersten Verbinden: beide bleiben.
- Zeitstempel = Zeit der Änderung (beim ersten Bemerken gemerkt, auch offline), immer höher als die Version, auf der sie aufbaut.
- Konflikt: spätere Änderung gewinnt. Bearbeiten schlägt Löschen. Notizen behalten beide Texte. JSON-Profildateien werden pro Eintrag zusammengeführt.
- Reihenfolge von Spaces und Pins ist ein eigener Datensatz.
- Änderungen während eines Durchlaufs bleiben erhalten.
- Pin ohne Space wandert in den ersten Space, statt überall gelöscht zu werden.
- Nach „Server leeren“ pausiert jedes Gerät, bis man „Jetzt abgleichen“ drückt.

## Bleibt offen
- Zwei Geräte mit stark falscher Uhr: bei gleichzeitigen Änderungen gewinnt die schnellere Uhr. Auseinanderlaufen können sie nicht mehr.
- Beenden innerhalb von 3 s nach einer Änderung: sie zählt erst ab dem nächsten Start.
