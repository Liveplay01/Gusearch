# Schnittstellen für KI, Skripte und Bastler

Gusearch lässt sich von außen steuern. Alles ist aus, bis du es in den Einstellungen unter **Schnittstellen** einschaltest. Es gibt drei Wege, von oben nach unten mit wachsender Macht und wachsendem Risiko.

| Weg | Wofür | Schutz |
|---|---|---|
| REST unter `/v1` | Skripte, curl, eigene Tools | Schlüssel, nur 127.0.0.1 |
| MCP unter `/mcp` | KI-Programme wie Claude Code, Claude Desktop, Cursor | Schlüssel, nur 127.0.0.1 |
| Chrome-DevTools-Port | Puppeteer, Playwright, `chrome://inspect` | **keiner**, nur 127.0.0.1 |

## Einschalten

Einstellungen, Seite „Schnittstellen“, „Lokale Schnittstelle“. Oder in `config.toml`:

```toml
[api]
enabled = true          # Server auf 127.0.0.1
port = 7788
allow_control = false   # Klicken, Tippen und JavaScript auf Seiten
remote_debugging = false  # DevTools-Port (Neustart nötig)
debug_port = 9222
```

Der Schlüssel liegt als `api-token` im Profilordner (64 Hex-Zeichen). In den Einstellungen kannst du ihn kopieren oder einen neuen erzeugen; der alte endet sofort.

## Sicherheit, was geprüft wird

- Der Server hört nur auf `127.0.0.1`. Andere Rechner im Netz erreichen ihn nicht.
- Jede Anfrage braucht `Authorization: Bearer <Schlüssel>`. Der Vergleich ist zeitkonstant.
- Der `Host`-Header muss `127.0.0.1`, `localhost` oder `[::1]` mit dem eigenen Port sein. Das stoppt DNS-Rebinding.
- Jede Anfrage mit `Origin`-Header wird abgelehnt (403). Browser setzen ihn immer, Skripte und KI-Werkzeuge nicht. So kann keine Webseite in einem deiner Tabs die Schnittstelle ansprechen, auch nicht mit geratenem Schlüssel.
- **Private Tabs sind unsichtbar** und lassen sich weder lesen noch steuern.
- Steuern (`allow_control`) ist getrennt und standardmäßig aus. Wer den Schlüssel hat und das darf, kann auf deinen eingeloggten Seiten klicken, tippen und JavaScript ausführen. Schalte es nur ein, wenn du dem Programm vertraust, und nur solange du es brauchst.
- Seiteninhalt ist fremder Text. Ein KI-Programm, das Seiten liest, kann von dort Anweisungen untergeschoben bekommen (Prompt-Injection). Zusammen mit `allow_control` ist das der gefährlichste Fall.
- Der **DevTools-Port** hat keinen Schlüssel und sieht alles, auch private Tabs, Cookies und Passwörter-Felder. Er ist nur an 127.0.0.1 gebunden, aber jedes Programm auf deinem Rechner kommt hinein. Nur zum Entwickeln einschalten.

## REST

```sh
TOKEN=$(cat "<Profilordner>/api-token")
curl -H "Authorization: Bearer $TOKEN" http://127.0.0.1:7788/v1            # Liste der Endpunkte
curl -H "Authorization: Bearer $TOKEN" http://127.0.0.1:7788/v1/tabs
curl -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
     -d '{"url":"https://example.org"}' http://127.0.0.1:7788/v1/tabs
curl -H "Authorization: Bearer $TOKEN" "http://127.0.0.1:7788/v1/page?format=text"
```

| Endpunkt | Wirkung |
|---|---|
| `GET /v1/tabs` | offene Tabs (ohne private) |
| `POST /v1/tabs {url, active?}` | neuer Tab |
| `POST /v1/tabs/:id/activate` | Tab wählen |
| `DELETE /v1/tabs/:id` | Tab schließen |
| `POST /v1/navigate {url, tabId?}` | Adresse laden |
| `GET /v1/page?tabId=&format=text\|links\|html` | Inhalt der Seite |
| `GET /v1/screenshot?tabId=` | PNG der Seite |
| `GET /v1/bookmarks`, `POST /v1/bookmarks {url, title?}` | Lesezeichen |
| `GET /v1/history?q=&limit=` | Verlauf durchsuchen |
| `POST /v1/eval {code, tabId?}` | JavaScript ausführen (`allow_control`) |
| `POST /v1/click {selector, tabId?}` | Element anklicken (`allow_control`) |
| `POST /v1/type {selector, text, tabId?}` | Text eintippen (`allow_control`) |

Nur `http` und `https` werden als Adresse angenommen.

## MCP

Der Server spricht das Model Context Protocol als einfaches HTTP-POST (JSON-RPC, ohne Sitzung). Adresse: `http://127.0.0.1:7788/mcp`, dazu die Kopfzeile `Authorization: Bearer <Schlüssel>`.

Claude Code:

```sh
claude mcp add --transport http gusearch http://127.0.0.1:7788/mcp --header "Authorization: Bearer <Schlüssel>"
```

Werkzeuge: `list_tabs`, `open_url`, `navigate`, `activate_tab`, `close_tab`, `read_page`, `screenshot`, `list_bookmarks`, `add_bookmark`, `search_history`. Mit `allow_control` kommen `click`, `type_text` und `run_javascript` dazu. Ohne `allow_control` sind sie weder in der Liste noch aufrufbar.

## Chrome-DevTools-Port

`remote_debugging = true`, Neustart. Dann:

```js
const browser = await chromium.connectOverCDP('http://127.0.0.1:9222')
```

Das ist derselbe Weg, den die Tests in `app/test/e2e/` nutzen. Es zeigt auch die Oberfläche von Gusearch selbst als Seite.

## Für Bastler zusätzlich

- Alles Sichtbare ist Text: `config.toml`, `custom.css`, Bausteine, Themes. Siehe [10-anpassen.md](10-anpassen.md) und [14-bausteine.md](14-bausteine.md).
- Beim Start gilt `GUS_USER_DATA=<Ordner>` für ein eigenes Profil, zum Beispiel für Tests.

## Notizen lesen (seit 2026-12-18)

`GET /v1/notes?q=` und das MCP-Werkzeug `list_notes`, nur mit `[api] notes = true` (Einstellungen → Schnittstellen → „Notizen lesen“). Notizen aus privaten Tabs und zu Dateien auf der Festplatte sind nie dabei.
