# 17 – Alltagsfunktionen (Recherche und Umsetzung)

Stand: 2026-12-11. Quellen: Funktionsvergleich Zen, Vivaldi, Arc/Dia, Chrome, Firefox (Websuche, Herstellerseiten und Vergleichsartikel; die Artikel sind teils Werbetexte) und ein Abgleich mit dem Code. Die Lücken unten fehlten vorher.

## Neu gebaut

| Bereich | Funktion | Bedienung |
|---|---|---|
| Sicherheit | Frage vor dem Start fremder Apps (zoommtg:, steam: …), gefährliche Handler (javascript:, ms-msdt: …) nie | automatisch, nur nach Klick auf der Seite |
| Sicherheit | „Seite verlassen?“ bei Seiten mit ungespeicherten Änderungen (vorher blockierte die Navigation stumm) | automatisch |
| Sicherheit | Absturzseite mit Neu laden statt leerem Tab | automatisch |
| Netz | HTTP-Anmeldedialog (Basic Auth, Proxy) | automatisch |
| Netz | Bildschirm und Fenster teilen (Meet, Teams, Discord) per Menü | automatisch |
| Datenschutz | Global Privacy Control (Sec-GPC) | `privacy.send_gpc`, an |
| Datenschutz | Cookies nur an die Seite der Adressleiste | `privacy.block_third_party_cookies`, aus |
| Datenschutz | Cookies beim Beenden löschen | `privacy.clear_on_exit`, aus |
| Datenschutz | Verlauf der letzten Stunde, von heute, einer Website löschen | Befehle `>` |
| Alltag | Adresse unter der Maus (unten links) | automatisch |
| Alltag | Strg+Mausrad zoomt (die Engine überlässt das der App) | Strg+Rad |
| Alltag | Leseliste: Befehl „Zur Leseliste hinzufügen“, Rechtsklick auf Link, Anzeige mit `+ ` in der Adressleiste | `+` |
| Alltag | Speicher pro Tab, Enter legt den Tab schlafen | `%` in der Adressleiste |
| Alltag | Startseite | `tabs.home`, Alt+Home; groß unter der Startseite mit `tabs.new_tab = "home"` |
| Alltag | Download-Ordner und „Speicherort fragen“ | `[downloads]` |
| Alltag | Rechtschreibprüfung mit Vorschlägen und Wörterbuch | `web.spellcheck = "de,en-US"`, aus |
| Alltag | Datei öffnen (Strg+O), Seite komplett speichern (Strg+Umschalt+S), Quelltext (Strg+U) | Kürzel |
| Alltag | Als Standardbrowser festlegen, Dateien und Links von außen öffnen (HTML, PDF, Bilder) | Befehl |
| Alltag | Befehle: eine Ebene höher (Alt+Pfeil hoch), Startseite der Website, Seite +1/−1, alle Tab-Adressen kopieren, Links aus der Zwischenablage öffnen, Seite vorlesen, Seite übersetzen (`search.translate`), Archiv-Version, alle Tabs als Lesezeichen, alle stumm, Fenster im Vordergrund | `>` |
| Kontextmenü | Link privat öffnen, Link zur Leseliste, Link zu markierter Textstelle, Video-Adresse, Medium speichern, Bild-in-Bild | Rechtsklick |
| Alltag | Download pausieren und fortsetzen | Knopf in der Download-Meldung |
| Alltag | Tab-Gruppen: Name, Farbe, ein- und ausklappen, per Ziehen auf die Kopfzeile hinzufügen, Gruppe auflösen, schließen, schlafen legen. Links aus einem Gruppen-Tab öffnen in derselben Gruppe. Bleiben nach dem Neustart erhalten | Rechtsklick auf Tab (Tab-Gruppe) oder Gruppenkopf, Befehl „Tab gruppieren“ |
| Alltag | Update-Hinweis: fragt täglich bei GitHub nach der neuesten Version und meldet sie, installiert nichts von allein | `[update]`, Befehl „Nach Updates suchen“ |
| Kürzel | F5, Strg+F5, F6, Strg+BildAb/Auf, Strg+G, F3, Umschalt+F3, Strg+J, Strg+Umschalt+Entf | fest oder in `[keys]` |

Außerdem behoben: die Befehlspalette führte nur die ersten 12 Tastenkürzel-Aktionen aus; Pointer Lock (Spiele, 3D) wird erlaubt.

## Nicht geprüft oder offen

- In der echten App getestet: Link-Anzeige, Strg+U (`everyday.test.mjs`), Sec-GPC, Anmeldedialog und die Frage vor Fremd-App-Links (`guard.test.mjs`; dabei fiel ein Fehler auf: die Klick-Zeit war schon gelöscht, behoben). Alles andere hat Unit-Tests der reinen Module (`test/unit/everyday.test.ts`), aber **keinen Lauf in der App**: Bildschirmfreigabe, „Seite verlassen?“, Absturzseite, Strg+Mausrad, Rechtschreibung, Download-Optionen, Cookies beim Beenden, Speicherliste.
- Standardbrowser: Windows verlangt die Auswahl in den Einstellungen; ohne Installer gibt es nur den Dialog dort.
- Cookie-Banner-Liste (uBlock annoyances-cookies) ist geladen und im Blocker; Wirkung auf echten Seiten nicht geprüft.
- Neu: Befehl „Ausschnitt der Seite als Bild speichern“ (Rechteck ziehen, Esc bricht ab), nicht in der App geprüft.
- Rechtschreibung lädt beim ersten Einschalten Wörterbücher von Google-Servern.
- Drittanbieter-Cookies: erkennt die Seite ohne Public-Suffix-Liste (letzte zwei Labels, `co.uk` und ähnliche gesondert).
- Tab-Gruppen: Test `groups.test.mjs` (Gruppe anlegen, hinzufügen, einklappen, umbenennen, Sitzungsdatei, Herausziehen). Nicht synchronisiert (nur lokal). Gepinnte und private Tabs lassen sich nicht gruppieren. Echtes Ziehen mit der Maus ist nicht geprüft, nur die Kanäle, die das Ziehen nutzt.
- Download pausieren: Test `downloadpause.test.mjs` mit einem langsamen Server (Pause hält den Fortschritt an, Fortsetzen schließt die Datei ab). Nach einem Neustart der App ist ein pausierter Download weg (kein Wiederaufnehmen aus der Vorsitzung).
- Passkeys: Die Engine bringt WebAuthn mit (`navigator.credentials`, Sicherheitsschlüssel, Handy per QR-Code; Test `webauthn.test.mjs`). **Windows Hello wurde nicht geprüft**: auf dem Testrechner meldet `isUserVerifyingPlatformAuthenticatorAvailable()` `false` (Hello vermutlich nicht eingerichtet). Ein eigener Passkey-Tresor oder Sync über Geräte ist nicht gebaut; das übernimmt Windows Hello oder ein Passwortmanager.
- Update-Hinweis statt Auto-Update: Es gibt noch keinen Installer, also nichts, was sich selbst austauschen könnte. Der Hinweis erscheint nur in der gepackten App (nicht im Entwicklungslauf, nicht in Tests). `[update] check = false` schaltet ihn ab. Gegen ein echtes GitHub-Release nicht geprüft (das Projekt hat noch keins; ohne Release meldet der Befehl „Noch keine veröffentlichte Version“).
- **Widevine (Netflix, Spotify): Code vorbereitet, Engine nicht getauscht.** Der Start wartet jetzt auf `components.whenReady()`, wenn die Engine es anbietet; mit dem normalen Electron passiert nichts. Widevine braucht die castlabs-Variante von Electron: in `package.json` `"electron": "https://github.com/castlabs/electron-releases#v45.5.0+wvcus"` statt `^45.7.0`, danach `npm install`. Ohne das bleibt DRM-Video schwarz oder meldet einen Fehler. Offen: Netflix verlangt zusätzlich eine VMP-Signatur der App (kostenloses Konto bei castlabs EVS, `python -m castlabs_evs.vmp sign-pkg`); Spotify läuft meist ohne. castlabs-Stand 45.5.0 liegt hinter Electron 45.7.0 (Sicherheitsfixes). Nicht installiert und nicht getestet.
- Nicht gebaut: weiteres Fenster (Strg+N).
