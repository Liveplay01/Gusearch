# Gusearch – Feature-Plan: was noch fehlt und was verbessert werden soll

**Basis:** Analyse von `app/`, `docs/`, `README.md`, `PRODUCT.md`, `CHANGELOG.md` sowie Recherche in Reddit-Browser-Communities (r/browsers, r/ArcBrowser, Nov–Dez 2026).

**Status quo:** Gusearch ist ein Alpha-Browser für Windows auf Electron (`WebContentsView`), Chromium-Engine. Bereits gebaut: Spaces, vertikale Tabs, Split View, Pins, Tab-Gruppen, schlafende Tabs, Blocker (Brave-Engine), Chrome-Erweiterungen (MV3), Keine Telemetrie, kein Konto, Customization-Layer (61 Bausteine, eigenes CSS, Themes, Layout-Editor), Command-Bar, Notizen, Lesemodus, Hide Element, PiP, Import (Chrome/Firefox/Zen/Arc/Edge/Brave/Vivaldi), lokale REST+MCP-API, Tor-VPN, Startseite mit Widgets, Looks/Themes, Mausgesten, Keyword-Suche, Link-Hints, Fokus-Timer, Bildschirmzeit, Snoozed Tabs, Adress-Umschreiber, Download-Sortierung, Volltextsuche in Gesammelt, Installer (NSIS, unsigniert), Update-Hinweis.

**Was Reddit-Nutzer sich wünschen (wiederkehrend):** Arc-Ersatz-Features (Peek/Little Arc, Spaces mit Profilen pro Space, Auto-Archive), No-AI, keine Telemetrie, uBlock Origin MV2, leicht/schnell auf alter Hardware, Chrome-Erweiterungen (Bitwarden), DRM/Widevine für Netflix/Spotify, Windows Hello/Passkeys, Sync über Geräte, Import aus Arc, collapsible Adressleiste, Tab-Hover-Vorschau, PDF mit Dark-Thema, Touch-Support, Responsive-Ansicht, zweiter Fenster-Modus.

---

## 1. Schnelle Gewinne (geringer Aufwand, hohe Sichtbarkeit)

| # | Feature | Beschreibung | Aufwand | meist UI? | Priorität | Begründung |
|---|---------|-------------|---------|-----------|-----------|------------|
| 1.1 | **Collapsible Adressleiste / Top-Bar** | Adressleiste einklappbar, um vertikalen Platz zu gewinnen (wie Zen). Schalter in Einstellungen + Baustein. | gering | ja | hoch | Reddit-Wunsch (Zen-Nutzer schätzen das), passt zu "ruhig/minimal" |
| 1.2 | **Tab-Hover-Vorschau (alle Layouts)** | Tab-Vorschaukarte derzeit nur Seitenleiste links/rechts. Auch für Top-/Compact-Layout anbieten, ohne die Seite zu verdecken. | gering | ja | hoch | Reddit-Wunsch ("hover preview for tab change"), schon teilweise gebaut |
| 1.3 | **PDF-Viewer mit Dark-Thema** | PDFs werden bereits abgedunkelt (Changelog 0.1.6+). Vollständiger Dark-Modus für PDF-Chrome und nahtloser Wechsel mit App-Theme. | gering | ja | mittel | Reddit-Wunsch (Firefox-PDF mit Light/Dark), geringer Aufwand |
| 1.4 | **Look-Wechsler mit Vorschau** | 5 Looks existieren (Ruhig, Nacht, Glas, Papier, Dicht), aber kein Wechsler mit Live-Vorschau beim Überfahren. | gering | ja | mittel | Reddit-Wunsch (Anpassung soll einfach starten), docs/09 listet als offen |
| 1.5 | **Suchfeld in Einstellungen** | 11 Seiten, 60 Zeilen, 22 Schalter – ohne Suche. Suchfeld oben, filtert alle Einstellungszeilen. | gering | ja | hoch | docs/20 (B1), Zen-Problem in klein, hoher UX-Gewinn |
| 1.6 | **Responsive-Ansicht als Befehl** | Bereits im Changelog erwähnt ("Responsive Ansicht für Handy/Tablet-Breite"). Prüfen ob vollständig gebaut, ggf. vervollständigen. | gering | ja | mittel | Reddit-Wunsch, schon angekündigt |
| 1.7 | **Leere Zustände mit Marken-Stimme** | Keine Downloads, keine Lesezeichen, leerer Verlauf – Texte in der PRODUCT.md-Stimme (kurz, direkt, selbstironisch). | gering | ja | hoch | docs/20 (C2), PRODUCT.md verlangt es, Oberfläche liefert es nicht |
| 1.8 | **Startseite mit Inhalt für neue Profile** | Tageszeit-Gruß, zuletzt besuchte Seiten, Pins, Beweis-Zeile ("Heute X Tracker gestoppt · Y Tabs schlafen · Z GB gespart"). | gering | ja | hoch | docs/20 (C1), macht unsichtbaren Wert sichtbar, Daten sind schon da (`core/stats.ts`) |

---

## 2. Mittelgroße Lücken (mittlerer Aufwand, schließt Lücken zu Wettbewerbern)

| # | Feature | Beschreibung | Aufwand | meist UI? | Priorität | Begründung |
|---|---------|-------------|---------|-----------|-----------|------------|
| 2.1 | **Peek / Little Arc** | Schwebendes kleines Fenster für Links (Link hover → Vorschau-Fenster, schließt sich von selbst oder wird zum Tab). Arc-Nutzer vermissen dies am meisten. | mittel | teilweise (Overlay-UI + Main-Prozess-Fenster) | hoch | Reddit-Wunsch (Arc-Transfer, #1 vermisstes Feature), docs/09: "Nicht gebaut" |
| 2.2 | **Zweites Fenster (Ctrl+N)** | App hat ein Fenster als Programm-Zustand. Zweites Fenster erfordert Umbau des Kerns (Tab-Registry, Fensterverwaltung pro Fenster). | mittel | nein (hauptsächlich Main-Prozess + IPC) | hoch | docs/17, docs/22 #19: "Nicht gebaut. Ein zweites Fenster ist ein Umbau des Kerns" |
| 2.3 | **Mod-API / JS-Mods (sandboxiert)** | Kleine JS-Module mit dokumentierter API auf die Shell (Tabs lesen, Befehle registrieren, Panels einhängen), nach Zens Mods. Braucht Sandbox. | mittel | teilweise (API im Main/Core, UI für Mod-Verwaltung) | mittel | docs/09, docs/10: "Nicht gebaut", Reddit-Wunsch (Customization ist Gusearchs Alleinstellungsmerkmal) |
| 2.4 | **Skripte + User-Agent pro Website** | `[[sites]]` hat aktuell nur `match`, `zoom_percent`, `css`. Fehlt: JS pro Seite, User-Agent pro Seite, Berechtigungen pro Seite. | mittel | nein (Core/Main) | mittel | docs/09: "Fehlt: Berechtigungen, User-Agent, Skripte pro Seite" |
| 2.5 | **Profile/Container pro Space** | Spaces haben "isoliert" (eigene Cookies), aber keine vollen Profile (getrennte Anmeldungen, Erweiterungen pro Space). Reddit-Nutzer vermissen das von Arc/Zen. | mittel | teilweise (Core + UI) | mittel | Reddit-Wunsch ("Profiles assigned to Workspaces"), docs/09 #8 |
| 2.6 | **Downloads nach Neustart fortsetzen** | Pausierte Downloads sind nach App-Neustart weg. Braucht halbfertige Datei + Fortsetzen-Anfrage der Engine. | mittel | nein (Main-Prozess) | mittel | docs/22 #26: "Nicht gebaut" |
| 2.7 | **Import: offene Tabs + Sitzung aus Arc/Zen** | Import existiert für Lesezeichen/Verlauf, aber offene Tabs und Sitzungen fehlen. | mittel | teilweise (UI + Main) | mittel | Reddit-Wunsch (Arc-Import ist zentraler Wechsel-Grund), docs/17 #13 |
| 2.8 | **Theme-Dateien importieren/teilen** | Looks existieren, aber kein Import/Export von Theme-Dateien (wie Look-Pakete für Bausteine). | gering | ja | mittel | Passt zu Customization-Layer, geringe Ergänzung |
| 2.9 | **Bausteine teilen / Import aus Verzeichnis** | Bausteine sind lokale TOML-Dateien. Teilen/Import aus einem Verzeichnis fehlt. | gering | teilweise | niedrig | docs/14: "Noch nicht gebaut" |

---

## 3. Größere Baustellen (hoher Aufwand, entscheidend für "einziger Browser")

| # | Feature | Beschreibung | Aufwand | meist UI? | Priorität | Begründung |
|---|---------|-------------|---------|-----------|-----------|------------|
| 3.1 | **DRM / Widevine (Netflix, Spotify)** | Braucht castlabs-Electron (hinter aktuellem Electron) + VMP-Signatur für Netflix. Ohne das bleibt DRM-Video schwarz – stärkster Grund, den Browser nicht als einzigen zu nutzen. | hoch | nein (Build, Main-Prozess, castlabs-Tooling) | **blockierend** | docs/17, docs/21, docs/26: "nicht gebaut", Reddit: DRM-Frust ist zentral |
| 3.2 | **Signierte Updates + Auto-Update** | Aktuell nur Hinweis, keine Installation. Braucht Code-Signing-Zertifikat (Azure/SignPath/Certum), Update-Server, electron-updater. | hoch | teilweise (Update-UI + Main-Prozess + Build-Pipeline) | **blockierend** | docs/21: Signatur fehlt, SmartScreen warnt, Updates nicht wirklich |
| 3.3 | **Windows Hello / Passkeys** | WebAuthn ist in der Engine, aber Windows Hello wurde nicht geprüft (`isUserVerifyingPlatformAuthenticatorAvailable()` false auf Testrechner). Eigenen Passkey-Tresor nicht gebaut. | mittel | teilweise (Preload + Main) | mittel | docs/17: "Nicht geprüft", Reddit-Wunsch (Passkeys) |
| 3.4 | **macOS + Linux Support** | Nur Windows getestet. Titelleiste, Tastenkürzel (Cmd vs Ctrl), Sync-Schlüssel (libsecret), Paketierung vorbereitet aber ungetestet. | hoch | teilweise (UI-Anpassungen pro Plattform + Build) | niedrig (später) | docs/13: "Nicht getestet", mobil ist eigenes Projekt |
| 3.5 | **E2E-Testabdeckung schließen** | 113 von 116 E2E grün, 3 rot (Space-Akzent, Akzent aus Seite, Link-Hints). Screenreader-Durchlauf fehlt. Systemdialoge (Kamera, Bildschirmfreigabe) schwer testbar. | mittel | nein (Test-Infrastruktur) | mittel | docs/22, docs/26: Testlücken bekannt |

---

## 4. Nicht gebaut / bewusst ausgeschlossen (Anti-Ziele dokumentieren)

| # | Bereich | Status | Begründung |
|---|---------|--------|------------|
| 4.1 | **KI-Integration** | Aus, bis bewusst eingeschaltet. Kein KI-Panel, keine Zwangs-KI. | PRODUCT.md Anti-Ziel, Reddit: Nutzer wollen kein KI-Zwang |
| 4.2 | **Eigener Sync-Server** | Client gebaut, Server außerhalb des Auftrags. | docs/04, docs/11: Backend ausgenommen |
| 4.3 | **Eigenes Rendering-Engine-Fork** | Nein, Chromium via Electron. | docs/04 Anti-Ziel |
| 4.4 | **Dauerläufer / Hintergrunddienste** | Kein Telemetrie-Timer, kein dauerhafter Updater-Prozess. | docs/04 Anti-Ziel |
| 4.5 | **Konto bei Gusearch oder Dritter als Pflicht** | Nein. | docs/04 Anti-Ziel |
| 4.6 | **Mobile (iOS/Android)** | Eigenes Projekt, nicht in diesem Plan. | docs/13 |

---

## 5. Empfohlene Umsetzungs-Reihenfolge

**Phase A – Sofort, klein, spürbar (1–2 Sprints):**
1.1 Collapsible Adressleiste → 1.5 Suchfeld in Einstellungen → 1.7 Leere Zustände → 1.8 Startseite mit Inhalt → 1.6 Responsive-Ansicht prüfen → 1.3 PDF Dark-Thema

**Phase B – Mittel (2–4 Sprints):**
2.1 Peek/Little Arc → 2.2 Zweites Fenster → 2.4 Skripte/User-Agent pro Site → 2.5 Profile pro Space → 2.3 Mod-API → 2.6 Downloads nach Neustart → 2.7 Import offene Tabs

**Phase C – Blockierend für "einziger Browser" (abhängig von Entscheidungen):**
3.1 DRM/Widevine → 3.2 Signierte Updates → 3.3 Windows Hello → 3.4 macOS/Linux → 3.5 E2E-Lücken schließen

---

## 6. Offene Entscheidungen (der Nutzer muss entscheiden)

1. **DRM/Widevine:** castlabs-Electron akzeptieren (älterer Electron, keine neuesten Sicherheitsfixes) + Netflix-VMP-Konto anlegen? Oder bei "schwarz bei Netflix" bleiben?
2. **Code-Signing:** Welches Zertifikat (SignPath 0 €, Certum ~49 €/Jahr, Azure ~120 €/Jahr)? Ohne Signatur bleibt SmartScreen-Warnung.
3. **Zweites Fenster:** Wird der Umbau des Kerns in Auftrag gegeben, oder bleibt ein-Fenster-App beabsichtigt?
4. **Profile pro Space:** Vollständige Isolation (eigene Cookies + eigene Erweiterungen + eigene Anmeldungen) oder reicht das aktuelle "isoliert"-Flag?
5. **Mod-API:** Sandbox für JS-Mods bauen, oder bleibt Customization auf CSS/TOML-Bausteine beschränkt?

---

## 7. Bewertung: UI-Arbeit vs. Nicht-UI

- **~60 % der offenen Punkte haben erhebliche UI-Anteile** (1.1–1.8, 2.1 teilweise, 2.3 teilweise, 2.5 teilweise, 2.8, 2.9): Änderungen in `app/src/ui/`, CSS/Tokens, `index.html`, Bausteine, Themes.
- **~30 % sind Main-Prozess/Core-lastig** (2.2, 2.4, 2.6, 3.1, 3.2, 3.3): `app/src/main/`, `app/src/core/`, Electron IPC, Build-Pipeline, castlabs-Tooling.
- **~10 % gemischt** (2.7 Import, 3.4 Plattformen): beide Bereiche.

Für UI-Arbeit gelten die bestehenden Regeln: `tokens.css` für Farben, `data-*`-Hooks für Stabilität, `prefers-reduced-motion` und Schnellmodus respektieren, eine Schriftfamilie (Inter), keine Gradienten/Blur, Bewegung nur `transform`/`opacity`.

---

## 8. Dateien im Repo, die betroffen wären

- `app/src/ui/shell.css`, `app/src/ui/tokens.css`, `app/src/ui/index.html`, `app/src/ui/ui.ts` – Oberfläche
- `app/src/core/tabs.ts`, `app/src/core/spaces.ts`, `app/src/core/sites.ts`, `app/src/core/looks.ts`, `app/src/core/blocks.ts` – Kernlogik
- `app/src/main/main.ts`, `app/src/main/tabs.ts`, `app/src/main/blocker.ts`, `app/src/main/vpn.ts`, `app/src/main/updater.ts` – Main-Prozess
- `app/src/preload/preload.ts` – Brücke UI ↔ Main
- `docs/10-anpassen.md`, `docs/14-bausteine.md`, `docs/25-farb-und-sprachregeln.md` – Dokumentation (nach UI-Änderungen aktualisieren)