# Sync

Der Client ist gebaut ([app/src/core/sync.ts](../app/src/core/sync.ts), [merge.ts](../app/src/core/merge.ts), [crypto.ts](../app/src/core/crypto.ts), [transport.ts](../app/src/core/transport.ts)). Der Server ist ein eigenes Repository (`Gusearch-Sync`). Dieses Dokument beschreibt, was der Client von ihm erwartet.

## Was synchronisiert wird

Jede Gruppe hat unter Einstellungen › Sync einen Schalter, der nur für dieses Gerät gilt. **Alle sind standardmäßig an.**

| Gruppe | Inhalt |
|---|---|
| Lesezeichen | auch „Später lesen“ |
| Spaces und Pins | mit Reihenfolge |
| Sitzungen, Notizen | Notizen ohne Screenshots, private Notizen nie |
| Verlauf, Passwörter | verschlüsselt wie alles andere |
| Erweiterungen | installiert, an oder aus |
| Aussehen, Startseite, Tab-Verhalten, Tastenkürzel, Suche, Datenschutz | Einstellungen und zugehörige Profildateien |

Die erlaubten Schlüssel und Dateien stehen als Liste in [syncsettings.ts](../app/src/core/syncsettings.ts). **Nie:** alles aus privaten Tabs, offene Tabs, KI-Schlüssel und dessen Adresse, API und Debug-Ports, Download-Ordner, Proxy und VPN.

Einstellungen laufen als ein Datensatz pro Schlüssel (Listen wie `[[sites]]` als Ganzes). Wird eine Gruppe eingeschaltet, gilt der Stand vom Server, falls dort einer liegt; vorher wird `config.toml` nach `config.before-sync.toml` kopiert. Ausschalten löscht nichts; wieder eingeschaltet, werden beide Seiten zusammengeführt.

## Schlüssel

Beim Einrichten erzeugt das erste Gerät einen zufälligen 256-Bit-Schlüssel (43 Zeichen). Weitere Geräte tragen diesen Schlüssel ein. Er wird mit dem Windows-Schlüsselspeicher (DPAPI über `safeStorage`) abgelegt und verlässt das Gerät nur, wenn du ihn dir anzeigen lässt. **Geht er verloren, sind die Daten auf dem Server unlesbar. Es gibt keine Wiederherstellung.**

Aus dem Schlüssel werden per HKDF-SHA256 drei unabhängige Werte abgeleitet: ein Inhaltsschlüssel (AES-256-GCM), ein Schlüssel für die Datensatz-IDs (HMAC-SHA256) und ein Anmelde-Token für den Server. Der Server bekommt nur das Token, opake IDs und verschlüsselte Blobs. Er sieht weder URLs noch Titel noch Zeitstempel noch die Art eines Datensatzes.

## Schnittstelle

Alle Aufrufe tragen `Authorization: Bearer <token>`. Der Token identifiziert das „Konto"; jeder Token hat seinen eigenen, getrennten Datenbestand. Weiterleitungen werden vom Client abgelehnt. Adresse: `https://…`, `http://` nur für `localhost` und `127.0.0.1`.

| Aufruf | Zweck |
|---|---|
| `GET /v1/records?since=<rev>&limit=<n>` | Datensätze mit Revision größer `rev`, aufsteigend: `{"rev": 42, "more": false, "epoch": 1700000000000, "records": [{"id": "<hex>", "rev": 40, "blob": "<base64url>"}]}`. Ohne `limit` alles auf einmal. `rev` ist die letzte gelieferte Revision, `more` heißt: weiterfragen |
| `POST /v1/records` | Body `{"records": [{"id": "<hex>", "blob": "<base64url>", "base": 40}]}`. Antwort: `{"revs": {"<id>": 43}, "conflicts": ["<id>"]}` |
| `DELETE /v1/records` | Löscht alles dieses Tokens |

- **Revisionen** steigen immer, auch nach dem Löschen. Sie werden in der Reihenfolge vergeben, in der sie sichtbar werden, sonst überspringt ein Gerät Änderungen.
- **`base`** ist die Revision, auf der das Gerät aufbaut (`0`: kennt keine). Liegt inzwischen eine andere vor, wird nicht geschrieben (`conflicts`). Fehlt `base`, gewinnt der Schreiber.
- **`epoch`** ist die Entstehungszeit des Kontos, `0` ohne Konto. Ändert sie sich, wurde geleert: Geräte pausieren, bis man „Jetzt abgleichen“ drückt.

Fehler: `401`/`403` = Schlüssel abgelehnt, `413` = zu groß (der Client teilt), alles andere ≥ 400 = Serverfehler. Zeitlimit 15 Sekunden je Anfrage.

## Regeln im Client

- **Erst holen, dann schreiben.** Nichts überschreibt eine Fassung, die das Gerät nicht gesehen hat.
- **Spätere Änderung gewinnt** pro Datensatz. Die Zeit ist die, zu der die Änderung zuerst bemerkt wurde (auch offline), und immer höher als die Fassung, auf der sie aufbaut.
- **Bearbeiten schlägt Löschen.**
- **Nichts geht verloren, wo beides geht:** Eine Notiz, die auf zwei Geräten geändert wurde, wird zu zwei Notizen. JSON-Profildateien werden Eintrag für Eintrag zusammengeführt. Zwei Pins oder Spaces mit derselben alten ID bleiben beide.
- **Während eines Durchlaufs Geändertes bleibt** und geht mit dem nächsten raus.
- **Kein Echo.** Eigene Datensätze werden erkannt und nicht erneut geschickt.
- **Unbekannte Felder bleiben erhalten.**
- **Kein Massenlöschen.** Verschwinden in einem Durchlauf mindestens vier und mehr als die Hälfte der Einträge einer Art, schreibt der Client keine Löschungen. Die Oberfläche fragt: wiederherstellen oder Löschung übernehmen.
- **Ein neues, leeres Gerät löscht nichts.**
- **Manipulierte oder fremde Datensätze** werden gezählt und ignoriert.

## Nicht gelöst

- Mehrere Konten pro Server, Geräteliste, Widerruf einzelner Geräte: Sache des Servers.
- Schlüsselwechsel: nur neu einrichten (Server leeren, neuen Schlüssel erzeugen).
- Geht eine Uhr stark falsch, gewinnt ihr Gerät bei **gleichzeitigen** Änderungen zu oft. Auseinanderlaufen können die Geräte dadurch nicht.
- Wird Gusearch innerhalb von drei Sekunden nach einer Änderung beendet, zählt sie erst ab dem nächsten Start.
- Kein Push vom Server: andere Geräte holen beim Fokussieren und im Intervall.
- Ein Durchlauf rechnet auf dem Hauptprozess: etwa 0,2 s bei 20.000 Verlaufseinträgen.
