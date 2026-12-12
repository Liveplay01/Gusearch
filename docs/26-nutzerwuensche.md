# 26 – Was Nutzer von Browsern erwarten, und was Gusearch daraus macht (2026-12-12)

Auslöser: eine Recherche zu Kritik und Wünschen an Browsern (Zwangs-KI, Manifest V3, Telemetrie, „Arc-Trauma“, DRM-Frust). Die Zahlen daraus (Marktanteile, Widevine-Preis von 5.000 US-Dollar pro Jahr aus Reddit, Pollfish-Umfrage von Opera) sind unbestätigt oder von Wettbewerbern bezahlt und hier nicht als Fakt übernommen.

## Schon vorher erfüllt

Nativer Blocker, keine Telemetrie, kein Account, KI aus, isolierte Spaces, vertikale und horizontale Tabs, schlafende Tabs, Import aus Chrome, Firefox und Arc, offener Export (HTML, JSON), GPC, Standardbrowser-Prüfung, Auto-Update, Bild-in-Bild, Lesemodus. Wöchentlicher Dependabot-Lauf für Electron (`.github/dependabot.yml`) und CI mit `npm run check` gab es ebenfalls schon.

## Neu

| # | Wunsch | Umsetzung | Test | Ehrlicher Stand |
|---|---|---|---|---|
| 1 | Blocker pro Website ausschalten | Website-Info-Fenster: Schalter gilt nur für diese Website (und Subdomains), lädt neu. Liste in `blockeroff.json`. `main/blocker.ts` umgeht Netzwerk-, CSP- und Elementfilter für diese Seiten | Unit: `core/exempt.ts`. E2E: `bessern.test.mjs` (Seite blockiert, Ausnahme gespeichert, 0 Zähler, wieder blockiert) | In der echten App geprüft |
| 2 | Anti-Fingerprinting, aber nur wenn gewollt | `privacy.fingerprint_shield`, standardmäßig aus. Canvas-Rauschen (pro Website gleich, zwischen Websites verschieden, pro Start neu), Audio-Rauschen, GPU-Name, 4 Kerne, 8 GB | Unit: `preload/shieldpage.ts` im vm-Kontext. E2E: Canvas verändert, 4 Kerne, nach Ausschalten wieder unverändert | Wirkt nach Neuladen. Nicht gegen echte Fingerprint-Seiten gemessen. Schriften, Bildschirm, Zeitzone, Sprachen bleiben echt |
| 3 | Windows-„Reset Trap“ | `checkDefaultReset` merkt sich, ob Gusearch Standard war, und meldet einmal, wenn nicht mehr. Prüfung 8 s nach Start und bei Fensterfokus, höchstens alle 30 Minuten, nur im installierten Windows-Build | Unit: `resetTrap` | Das Melden selbst nur im installierten Build möglich, nicht getestet |
| 4 | DRM ehrlich erklären | Besucht jemand Netflix, Spotify, Disney+ u. a. ohne Widevine, erscheint einmal pro Dienst ein Hinweis statt eines schwarzen Bildes | Unit: `core/drm.ts` | Hinweis ja, **DRM selbst nein** |
| 5 | DRM wählbar machen | `node scripts/widevine.mjs on` schreibt den neuesten castlabs-Build derselben Electron-Hauptversion in `package.json`, `off` stellt zurück. Danach `npm install` | Skript-Aufruf geprüft, `on` nicht ausgeführt | Siehe unten |

## Bewusst nicht gemacht

- **Widevine seit 2026-12-12 eingeschaltet** (castlabs-Build, Netflix braucht noch die EVS-Signatur: `pip install castlabs-evs`, `python -m castlabs_evs.account signup`, `python -m castlabs_evs.vmp sign-pkg node_modules/electron/dist` für `npm start`; Installer signiert `build/aftersign.cjs` selbst, CI noch nicht). Vorherige Abwägung: Der castlabs-Build liegt bei 45.5.0, stock Electron bei 45.7.0: zwei Patch-Versionen ohne Sicherheitsfixes. Netflix braucht außerdem eine VMP-Signatur der installierten App (kostenloses castlabs-EVS-Konto, nur du kannst es anlegen). Ob `electron-updater` und `electron-builder` mit dem castlabs-Build laufen, ist ungetestet. Das ist deine Entscheidung; `widevine.mjs on` setzt sie um.
- **Signatur:** braucht die Azure-Secrets, siehe `docs/21-veroeffentlichung.md`. SmartScreen warnt bis dahin.
- **Patch-Takt:** nichts nachzubauen, Dependabot und CI waren da.

## Test-Stand (2026-12-12)

- `npm run check`: Typecheck ohne Fehler, 315 Unit-Tests grün.
- Die neuen E2E-Tests (`bessern.test.mjs`) und `blocker.test.mjs` laufen grün.
- **Harness repariert:** `defaults/config.toml` enthält `vpn = true`, deshalb griff `GUS_NO_VPN` nie, das VPN verband beim Start und **jeder** E2E-Test brach mit „VPN is not off at test start“ ab. `test/e2e/harness.mjs` schreibt jetzt die Standard-Konfig mit `vpn = false` ins Testprofil.
- Volle E2E-Suite: 142 von 154 grün. Acht Fehlschläge gibt es auch ohne diese Änderungen (Accent je Space, Accent aus `theme-color`, Schalter-Wörter, Tab-Tastatur, Tab-Übersicht, Ladefehlerseite, QR-Kopie, „Ink trägt die Oberfläche“). Der Sync-Test „disconnecting keeps local data“ schlägt zusätzlich je nach Zeitablauf fehl, weil `src/ui/index.html` Zeile 362 und 363 Inline-`style`-Attribute (`style="--r: 6px"`) enthält, die die Content-Security-Policy blockiert. Diese Zeilen stammen nicht aus dieser Arbeit.
