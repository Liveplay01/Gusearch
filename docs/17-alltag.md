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
| Alltag | Startseite | `tabs.home`, Alt+Home |
| Alltag | Download-Ordner und „Speicherort fragen“ | `[downloads]` |
| Alltag | Rechtschreibprüfung mit Vorschlägen und Wörterbuch | `web.spellcheck = "de,en-US"`, aus |
| Alltag | Datei öffnen (Strg+O), Seite komplett speichern (Strg+Umschalt+S), Quelltext (Strg+U) | Kürzel |
| Alltag | Als Standardbrowser festlegen, Dateien und Links von außen öffnen (HTML, PDF, Bilder) | Befehl |
| Alltag | Befehle: eine Ebene höher (Alt+Pfeil hoch), Startseite der Website, Seite +1/−1, alle Tab-Adressen kopieren, Links aus der Zwischenablage öffnen, Seite vorlesen, Seite übersetzen (`search.translate`), Archiv-Version, alle Tabs als Lesezeichen, alle stumm, Fenster im Vordergrund | `>` |
| Kontextmenü | Link privat öffnen, Link zur Leseliste, Link zu markierter Textstelle, Video-Adresse, Medium speichern, Bild-in-Bild | Rechtsklick |
| Kürzel | F5, Strg+F5, F6, Strg+BildAb/Auf, Strg+G, F3, Umschalt+F3, Strg+J, Strg+Umschalt+Entf | fest oder in `[keys]` |

Außerdem behoben: die Befehlspalette führte nur die ersten 12 Tastenkürzel-Aktionen aus; Pointer Lock (Spiele, 3D) wird erlaubt.

## Nicht geprüft oder offen

- Nur in der echten App getestet: Link-Anzeige und Strg+U (`test/e2e/everyday.test.mjs`). Alles andere hat Unit-Tests der reinen Module (`test/unit/everyday.test.ts`), aber **keinen Lauf in der App**: Anmeldedialog, Bildschirmfreigabe, Fremd-App-Frage, „Seite verlassen?“, Absturzseite, Strg+Mausrad, Rechtschreibung, Download-Optionen, Cookies beim Beenden, Speicherliste.
- Standardbrowser: Windows verlangt die Auswahl in den Einstellungen; ohne Installer gibt es nur den Dialog dort.
- Cookie-Banner-Liste: in `scripts/fetch-lists.mjs` eingetragen, wirkt erst nach `npm run lists`.
- Rechtschreibung lädt beim ersten Einschalten Wörterbücher von Google-Servern.
- Drittanbieter-Cookies: erkennt die Seite ohne Public-Suffix-Liste (letzte zwei Labels, `co.uk` und ähnliche gesondert).
- Nicht gebaut: weiteres Fenster (Strg+N), Tab-Gruppen, Widevine (Netflix, Spotify braucht eine andere Electron-Variante), Regionsscreenshot, Download pausieren, Passkeys, Auto-Update.
