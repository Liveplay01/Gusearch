# Sync

Der Client ist gebaut ([app/src/core/sync.ts](../app/src/core/sync.ts), [crypto.ts](../app/src/core/crypto.ts), [transport.ts](../app/src/core/transport.ts)). **Einen Server liefert dieses Projekt nicht.** Dieses Dokument beschreibt, was der Client von einem Server erwartet, damit du (oder jemand anderes) ihn bauen kann.

## Was synchronisiert wird

Jede Gruppe hat unter Einstellungen › Sync einen Schalter, der nur für dieses Gerät gilt.

| Gruppe | Inhalt | Standard |
|---|---|---|
| Lesezeichen, Spaces und Pins, Sitzungen, Notizen | ohne Screenshots | an |
| Aussehen | Theme, Akzent, Stil, Icon, Layout, Dichte, Tab-Form, Sprache | aus |
| Startseite | Hintergrund-Vorlage, Uhr, Regal, Link-Art, Zuletzt besucht | aus |
| Tab-Verhalten | Schlafen, Aufräumen, neuer Tab, Gesten | aus |
| Tastenkürzel | alle Kürzel | aus |
| Suche und Website-Regeln | Suchmaschine, `[[keywords]]`, `[[rewrites]]`, `[[sites]]` | aus |

Die erlaubten Schlüssel stehen als Liste in [syncsettings.ts](../app/src/core/syncsettings.ts). **Nie:** Verlauf, Passwörter, alles aus privaten Tabs, offene Tabs, KI-Schlüssel, API und Debug-Ports, Download-Ordner, Proxy/VPN und die übrigen Datenschutz-Schalter, Zoom, Leistenbreiten, eigene CSS-Themes und Bilder.

Einstellungen laufen als ein Datensatz pro Schlüssel (Listen wie `[[sites]]` als Ganzes). Wird eine Gruppe eingeschaltet, gilt der Stand vom Server, falls dort einer liegt; vorher wird `config.toml` nach `config.before-sync.toml` kopiert. Ausschalten löscht nichts; wieder eingeschaltet, werden beide Seiten zusammengeführt. Wurde eine Notiz auf zwei Geräten geändert, bleiben beide Fassungen als zwei Notizen.

## Schlüssel

Beim Einrichten erzeugt das erste Gerät einen zufälligen 256-Bit-Schlüssel (43 Zeichen). Weitere Geräte tragen diesen Schlüssel ein. Er wird mit dem Windows-Schlüsselspeicher (DPAPI über `safeStorage`) abgelegt und verlässt das Gerät nur, wenn du ihn dir anzeigen lässt. **Geht er verloren, sind die Daten auf dem Server unlesbar. Es gibt keine Wiederherstellung.**

Aus dem Schlüssel werden per HKDF-SHA256 drei unabhängige Werte abgeleitet: ein Inhaltsschlüssel (AES-256-GCM), ein Schlüssel für die Datensatz-IDs (HMAC-SHA256) und ein Anmelde-Token für den Server. Der Server bekommt nur das Token, opake IDs und verschlüsselte Blobs. Er sieht weder URLs noch Titel noch Zeitstempel noch die Art eines Datensatzes.

## Schnittstelle

Alle Aufrufe tragen `Authorization: Bearer <token>`. Der Token identifiziert das „Konto"; jeder Token hat seinen eigenen, getrennten Datenbestand. Weiterleitungen werden vom Client abgelehnt. Adresse: `https://…`, `http://` nur für `localhost` und `127.0.0.1`.

| Aufruf | Zweck |
|---|---|
| `GET /v1/records?since=<rev>` | Liefert alle Datensätze mit Revision größer `rev`: `{"rev": 42, "records": [{"id": "<hex>", "rev": 40, "blob": "<base64url>"}]}` |
| `POST /v1/records` | Body `{"records": [{"id": "<hex>", "blob": "<base64url>"}]}`. Pro `id` gewinnt der letzte Schreiber. Der Server vergibt aufsteigende Revisionen |
| `DELETE /v1/records` | Löscht alles dieses Tokens |

Fehler: `401`/`403` = Schlüssel abgelehnt, alles andere ≥ 400 = Serverfehler. Zeitlimit 15 Sekunden.

## Regeln im Client

- **Erst holen, dann schreiben.** Ein Durchlauf zieht zuerst, führt zusammen, und schickt dann nur, was lokal neu ist.
- **Letzter Stand gewinnt** pro Datensatz. Bei gleichem Zeitstempel gewinnt die höhere Geräte-ID, auf allen Geräten gleich. Eine noch nicht abgeglichene lokale Änderung gilt als „jetzt" gemacht; der genaue Zeitpunkt der Änderung wird nicht mitgeschrieben.
- **Kein Echo.** Eigene Datensätze, die vom Server zurückkommen, werden erkannt und nicht erneut geschickt.
- **Unbekannte Felder bleiben erhalten.** Ein älterer Client reicht Felder einer neueren Version unverändert durch.
- **Kein Massenlöschen.** Verschwinden in einem Durchlauf mindestens vier und mehr als die Hälfte der Einträge einer Art, schreibt der Client keine Löschungen. Die Oberfläche fragt: wiederherstellen oder Löschung übernehmen.
- **Ein neues, leeres Gerät löscht nichts.** Es kennt noch keinen Stand, den es löschen könnte.
- **Manipulierte oder fremde Datensätze** (falscher Schlüssel, geänderter Blob, ID passt nicht zum Inhalt) werden gezählt und ignoriert.

## Nicht gelöst

- Mehrere Konten pro Server, Geräteliste, Widerruf einzelner Geräte: Das ist Sache des Servers.
- Schlüsselwechsel: Der Schlüssel lässt sich nicht ändern, nur neu einrichten (Server leeren, neuen Schlüssel erzeugen).
- Zeitstempel kommen von der Geräteuhr. Geht eine Uhr stark falsch, gewinnt ihr Gerät zu oft oder zu selten.
