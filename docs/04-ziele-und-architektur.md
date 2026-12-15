# 04 – Ziele, Anti-Ziele, Architektur

## Ziele (aus deiner Liste) mit Messlatte

Die Zahlen sind **Zielwerte [Annahme]**, nicht belegte Fakten. Phase 0 misst, ob sie realistisch sind.

| Ziel | Was das konkret heißt | Messlatte |
|---|---|---|
| Leicht | Wenig Speicher, wo es zählt | **Angepasst nach Phase 0 (Electron, siehe Doku 07):** Leerlauf (1 Tab) unter Chrome (gemessen: 475 vs. 571 MB Working Set); 10 Tabs mit schlafenden unter 800 MB Working Set (gemessen: 708 MB bei 9 schlafend). Ursprüngliches Ziel "Shell < 60 MB, Installer < 25 MB" ist mit Electron nicht erreichbar |
| Wenig im Hintergrund | Nichts läuft, wenn nichts passiert | 0 % CPU im Leerlauf; schlafende Tabs ohne Prozess; kein Dienst, kein Autostart, kein Telemetrie-Timer |
| Schnell | Start und Interaktion | Kaltstart bis nutzbares Fenster < 500 ms; Tab-Wechsel < 100 ms; Eingabe im Adressfeld ohne Verzögerung |
| Schön | Konsistent, durchdacht | Designsprache aus [Dokument 03](03-designsprache.md); Playwright-Screenshots hell/dunkel, Desktop/schmale Fenster |
| Minimal | Wenig sichtbar | Standardansicht: Tab-Liste + Seite, ein Eingabefeld, sonst nichts |
| Animationen | Bedeutung, nicht Deko | CSS-first, GPU-freundlich (`transform`/`opacity`), `prefers-reduced-motion` respektieren, 150/300/600 ms |
| 100 % anpassbar | Siehe unten | Jede Einstellung in einer Textdatei; jede UI-Fläche per CSS erreichbar; Tastenkürzel frei belegbar |
| Sicher | Wenig Angriffsfläche | Siehe Sicherheitsabschnitt |
| Datenschutz | Nichts verlässt das Gerät ohne Absicht | Keine Anfrage bis Return; keine Telemetrie; Datenschutz-Tabelle in der App |
| Open Source | Lizenz offen | Lizenz offen (Frage 6) |

## Anti-Ziele (wäre ein Fehlschlag, selbst wenn es technisch läuft)

- Wieder "überladen": Funktionen, die nur existieren, weil andere Browser sie haben (Mail-Vorschauen, Spiele, KI-Panels, Shopping).
- Ein eigener Rendering-Engine-Fork, den du allein pflegen müsstest.
- Dauerläufer: Hintergrunddienste, Updater-Prozess, der ständig läuft, Telemetrie.
- Anpassbarkeit, die nur über Rebuild geht.
- Ein Konto bei uns oder einem Dritten als Pflicht.
- Funktionen mit Seitenwirkung für andere Seiten (z. B. Seiten-JS mit Zugriff auf Shell-APIs).

## Architektur (Entwurf, gilt für D; E ist analog)

```
┌─────────────────────────── Prozess: Shell (nativ, klein) ───────────────────────────┐
│ Fensterverwaltung · Tab-Registry · Sleep-Logik · Adressauflösung · Update-Prüfung     │
│ Einstellungs-Datei lesen/schreiben · Speicher (lokal) · strikte IPC-Allowlist         │
└───────────────┬───────────────────────────────────────────────┬──────────────────────┘
                │ IPC (nur benannte Befehle)                     │ erstellt/zerstört bei Bedarf
┌───────────────▼────────────────┐              ┌───────────────▼──────────────────────┐
│ Chrome-WebView (UI, unser Code)│              │ Tab-WebViews (eine pro aktivem Tab)  │
│ HTML/CSS/TS, keine Fremdinhalte│              │ Fremdinhalt, KEIN Zugriff auf IPC    │
│ Tokens → theme.css             │              │ Blocker, Hide-Element, Seiten-CSS    │
└────────────────────────────────┘              └──────────────────────────────────────┘
```

Prinzipien aus Search übernommen:

1. **Ein Tab = ein Objekt; die WebView wird erst beim ersten Besuch gebaut** (Lazy), schlafende Tabs geben sie wieder frei und behalten URL, Titel, Scrollposition.
2. **Nichts starten, bevor es gebraucht wird:** Netzwerk, GPU, Chrome-Fenster-Extras erst bei der ersten Nutzung vorwärmen.
3. **Blocker in der Engine, nicht in JS** (Content-Rule-Liste bzw. Request-Interception).
4. **Tab-Liste virtualisieren,** Zeilen nur für den sichtbaren Bereich bauen.
5. **Farben nur als Paare** (hell/dunkel) in einer Datei.
6. **Test-Hook** (Dev-Schalter, lokaler Socket mit Token) für automatisierte Prüfungen.

### Tech-Entscheidungen (meine Vorschläge, du kannst widersprechen)

| Bereich | Vorschlag | Grund |
|---|---|---|
| Shell | Electron `WebContentsView`, TypeScript (Vergleichsspike: Tauri 2) | Chrome-Erweiterungen gewünscht, nur Windows; siehe Dokument 01 |
| UI | Vanilla TS + CSS-Variablen, kein UI-Framework | Weniger Last, Anpassung per CSS, passt zu "minimal"; Web Components für wiederverwendbare Teile |
| Build der UI | Vite, nur wenn nötig | Kleine Abhängigkeitsliste |
| Speicher lokal | Eine Konfigurationsdatei (TOML/JSON) + SQLite für Verlauf | Textdatei = überprüfbar, syncbar, versionierbar |
| Bewegung | CSS zuerst; GSAP nur, wenn ein Übergang es nötig macht | Leichtgewicht-Regel |
| Tests | Playwright gegen die UI-WebView, Test-Hook für die Shell | Visuelle Tests, Interaktionen |

## "100 % anpassbar" – was das ehrlich bedeutet

Schichten, von leicht nach tief:

1. **Tokens:** Farben, Radien, Abstände, Schrift, Bewegung per `theme.css`/JSON. Hell, dunkel, beliebig viele Themes.
2. **User-CSS auf der Shell:** Weil die Oberfläche selbst eine Webseite ist, kann jede Fläche überschrieben werden. Stabile `data-*`-Attribute als öffentlicher Vertrag.
3. **Layout:** Tab-Leiste links/rechts/oben/versteckt, Compact-Modus, Dock, Pillen oder flach, Dichte.
4. **Verhalten:** Eine Einstellungsdatei (alle Optionen, dokumentiert, mit Defaults). Die Einstellungs-UI ist nur ein Editor dafür.
5. **Tastatur:** Jedes Kürzel frei belegbar, Befehlspalette für alle Aktionen.
6. **Pro Website:** Zoom, CSS, Hide-Element, Berechtigungen, User-Agent, Sleep-Ausnahme, Blocker an/aus.
7. **Skripte/Mods:** Kleine JS-Module mit einer dokumentierten API auf die Shell (Tabs lesen, Befehle registrieren, Panels einhängen), nach dem Vorbild von Zens Mods.

**Grenze:** Rendering, Netzwerk-Stack und JavaScript-Engine gehören der System-WebView bzw. Chromium. Was dort fest ist (z. B. fehlende Erweiterungs-APIs unter WebView2), können wir nicht ändern, ohne zu forken. Das sollte vor dem Wort "ALLES" klar sein.

## Sicherheit und Datenschutz

Ziel: kleine Angriffsfläche, nachvollziehbar, nichts heimlich.

- **Engine-Updates:** über das System (Option D) oder über unsere Electron-Updates (Option E, Pflichtaufgabe!). Ein Browser, der seine Engine nicht aktuell hält, ist unsicher.
- **Trennung:** Seiten-WebViews bekommen keinen Zugriff auf die IPC der Shell. IPC nur über eine explizite Allowlist von Befehlen; Eingaben validieren. Eigene strikte CSP in der Chrome-WebView, keine Remote-Inhalte dort.
- **Nur HTTPS-Standard:** HTTPS zuerst versuchen, Warnseiten für Zertifikatsfehler ohne einfaches "weiter".
- **Privat standardmäßig:** keine Telemetrie, keine Anfragen bei Eingabe (Vorschläge nur aus lokalem Verlauf, Online-Vorschläge optional), Tracker-Blocker standardmäßig an, Drittanbieter-Cookies eingeschränkt (soweit die Engine es erlaubt), private Tabs mit eigenem Cookie-Speicher.
- **Passwörter:** nicht selbst bauen. Anbieten statt automatisch einfügen; OS-Schlüsselbund oder externer Manager (Bitwarden-Erweiterung später). Eigener Passwortspeicher nur, wenn bewusst entschieden.
- **Updates:** signiert, im Hintergrund geladen, beim nächsten Start angewendet, nie erzwungener Neustart. Kein dauerhaft laufender Updater-Prozess.
- **Lieferkette:** wenige Abhängigkeiten, Lockfiles, Versionen pinnen (besonders das unstable Tauri-Feature), Secret-Scanning im Repo.
- **Datenschutz-Tabelle** (wie bei Search): Was liegt wo, wer kann es lesen.

### Was tatsächlich nach außen geht (gemessen am 2026-12-15)

Chromium führt eine Liste aller Netzwerkversuche. Ein Mitschnitt eines normalen Starts (NetLog, 30 s Leerlauf, eine Seite, ein Textfeld) ergab genau vier Ziele:

| Ziel | Wer | Warum | Jetzt |
|---|---|---|---|
| `update.googleapis.com`, `edgedl.me.gvt1.com` | Google | Der Component Updater lädt das DRM-Modul (Widevine, 22 MB) und fragt mit einer signierten Anfrage nach neueren Versionen | `privacy.drm = false`: **gar nichts** (Prozessschalter `--disable-component-update`, gemessen: kein Paket an Google). Eingeschaltet: der Download, danach nur die Signatur-Abfrage in Abständen — **nicht bei jedem Start** (gemessen: im zweiten Lauf desselben Profils keine Anfrage) |
| `api.github.com` | GitHub | Update-Prüfung des Browsers, 20 s nach dem Start und dann täglich | bleibt (eigener Update-Kanal, abschaltbar über `update.check`) |
| `wpad` (`http://wpad/wpad.dat`) | eigenes Netz | Proxy-Automatik von Windows ("Einstellungen automatisch erkennen"), Klartext-HTTP an den Router | bleibt, weil es eine Systemeinstellung ist: kein Proxy gesetzt, `privacy.proxy` leer |
| Suchmaschine (`duckduckgo.com` in der Standardeinstellung) | gewählte Engine | Nur Verbindungsaufbau aus der Adressleiste (`privacy.preconnect`), keine Suchanfrage | bleibt |

Keine Telemetrie, kein Crash-Reporter, keine Variations-/Safe-Browsing-/Übersetzungs-Abfragen, keine Analytics-Bibliothek im Code. Das ist der Stand, den der Mitschnitt zeigt — nicht der, den man vermuten könnte.

## Sync – nur Client-Seite

**Nicht von mir gebaut/entworfen: Server, Docker, Datenbank, Transport.** Das ist Backend (siehe Abgrenzung im README).

Client-Anforderungen, die ich in der UI-Planung berücksichtige:

- Synchronisiert werden: Einstellungsdatei, Spaces, Pins, Lesezeichen, offene Tabs pro Gerät (nach dem Search-Modell, siehe Dokument 02).
- Nie: Verlauf, Passwörter, Cookies, private Tabs (Standard, einstellbar).
- Ende-zu-Ende-verschlüsselt auf dem Client; der Server speichert nur Chiffretext.
- Konfliktregeln: Latest-wins pro Datensatz, erst holen dann schreiben, leere Listen nie versehentlich überschreiben.
- Austauschformat und Transport sind eine **austauschbare Schnittstelle** (z. B. ein Ordner, WebDAV, ein HTTP-Endpunkt deiner Wahl). Welche Gegenstelle du betreibst, entscheidest du.
- Hinweis ohne Wertung: Firefox' Sync-Protokoll lässt sich laut Mozilla-Doku selbst hosten (Rust-Server `syncstorage-rs` mit Datenbank). Ob das für dich in Frage kommt, ist eine Infrastruktur-Entscheidung außerhalb dieses Plans; für einen eigenen Browser müssten wir dessen Protokoll im Client nachbauen oder ein eigenes Format wählen.
