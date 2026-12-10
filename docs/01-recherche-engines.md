# 01 – Engine- und Basis-Optionen

Frage: Worauf bauen wir? Kriterien aus deinen Zielen: leicht, wenig Hintergrundlast, schnell, 100 % anpassbar, sicher, privat, Open Source, **allein wartbar**, mehrere Geräte.

Legende: **[Quelle]** belegt, **[Eigenwissen]** nicht geprüft, **[Annahme]** Spike muss prüfen.

## Überblick

| Option | Engine | Gewicht | Wartung | Anpassbarkeit | Plattformen | Urteil |
|---|---|---|---|---|---|---|
| A. Firefox-Fork (wie Zen) | Gecko | schwer | sehr hoch | hoch, aber an Firefox-Interna gekoppelt | alle | nein |
| B. Chromium-Fork (wie Helium) | Blink | schwer | sehr hoch | hoch | alle | nein |
| C. Native Shell + WebKit (wie Search) | WebKit | sehr leicht | niedrig | mittel (pro Plattform neu) | nur macOS sauber | nur als Referenz |
| D. Web-UI-Shell + System-WebView (Tauri/wry) | WebView2 / WKWebView / WebKitGTK | leicht | mittel | sehr hoch | Win/Mac/Linux | **Favorit** |
| E. Electron `WebContentsView` | Chromium (mitgeliefert) | mittel bis schwer | mittel | sehr hoch | Win/Mac/Linux | **Fallback** |
| F. CEF (Chromium Embedded) | Chromium | mittel bis schwer | hoch (C++) | hoch | Win/Mac/Linux | nein, E ist einfacher |
| G. Servo einbetten | Servo | leicht | hoch (Rust, Engine unfertig) | hoch | Win/Mac/Linux | beobachten |
| H. Ladybird | LibWeb | – | – | – | – | nein, Alpha |

## A. Firefox-Fork (Zen-Weg)

- Zen ist ein Firefox-Fork [Quelle: github.com/zen-browser/desktop]. Eigener Code liegt in `src/zen/`, gepatchte Firefox-Teile in `src/browser/`, Einstellungen als YAML in `prefs/`.
- Build: ~30 GB freier Platz, Git, Python 3, Node 21+, sccache, Rust/Cargo; unter Windows zusätzlich MozillaBuild, 7-Zip, Visual Studio mit C++ [Quelle: docs.zen-browser.app/contribute/desktop/building]. Die Doku sagt wörtlich: Support bei fehlgeschlagenem Build gibt es nicht.
- Takt: Zen-Releases folgen Firefox im ~4-Wochen-Rhythmus (1.23b → Firefox 157, 1.24b → 159, 1.25b → 161, 1.26b → 162, Okt–Dez 2026), dazwischen etwa wöchentliche Patch-Releases mit Mozilla-Sicherheitsmeldungen [Quelle: zen-browser.app/release-notes].
- Team: ~13 Personen in der Kernliste, ~7.300 Commits, eigener Updater-Server, Signing-Pipeline, Flatpak [Quelle].
- Werkzeug "Surfer" (baut Firefox-Forks) ist laut eigener README ein Prototyp; sein Vorgänger Gluon wurde vom Autor aufgegeben [Quelle]. Das ist ein Warnsignal für die ganze Kategorie.
- Alternative ohne Fork: Firefox per `userChrome.css`/Policies anpassen. Aber: Selektoren brechen bei Firefox-Updates (Beispiele: Tab-Höhen unter Firefox 125, Sidebery-Styles pro Firefox-Version) [Quelle: Mozilla-Support/Gists].
- Gewicht: Firefox hat ein eigenes Multi-Prozess-Modell und trägt die komplette Firefox-Oberfläche mit. Das ist das, was du an Zen als "überladen" empfindest; ein Fork hat diese Basis immer.

**Urteil:** Wir würden Mozillas Zeitplan alle vier Wochen hinterherbauen, um am Ende weniger Funktionen zu haben als Zen. Passt nicht zu "alleine pflegbar" und "leicht".

## B. Chromium-Fork (Helium-/ungoogled-Weg)

- Kette bei Helium: Chromium-Stable → ungoogled-chromium-Patches → Helium-Patches; Helium zog am 2. Dezember 2026 auf Chromium 158.0.8127.107 [Quelle: Helium-Doku/Greptile-Wissensbasis, Sekundärquelle].
- Es gibt keine belastbare Zahl für Personalaufwand [Quelle: Suche ohne Treffer]. Branchenbild: ~30 Chromium-Browser teilen sich die Last, Google und Linux Foundation starteten 2025 dafür eine Förderinitiative [Quelle: Sekundärquelle].
- Build-Größe und -Dauer von Chromium (Hunderte GB, Stunden) [Eigenwissen, prüfen].
- Chromium hat die beste Web-Kompatibilität und Extension-Unterstützung, aber auch den größten Footprint.

**Urteil:** Gleiche Wartungsfalle wie A, nur mit größerem Build. Nur sinnvoll, wenn ein Team dahintersteht.

## C. Native Shell + WebKit (Search-Weg)

- Search: Swift 6, SwiftUI, AppKit, `WKWebView`, keine Dependencies, ~42k Zeilen, MIT-Lizenz [Quelle: github.com/driceroland/Search].
- Search selbst sagt zu Windows/Linux: nicht geplant, "built on the Mac's WebKit and AppKit; nothing to carry over" [Quelle: Search ROADMAP.md].
- WebKit außerhalb von Apple: WebKitGTK/WPE (Linux, von Igalia gepflegt) sind brauchbar. Der Windows-Port (WinCairo) ist ein Entwicklungs-/Testport; WebRTC und MediaStream sind dort nicht aktiviert, Grafikbeschleunigung unvollständig, die Arbeit läuft über einen NLnet-Zuschuss [Quelle: iangrunert.pages.dev Nov 2025, trac.webkit.org].
- Widersprüchliche Meldungen zu Orion (WebKit-Browser) und Windows/Linux, nur Schlagzeilen gelesen [Quelle, ungeklärt].

**Urteil:** Auf macOS ideal, auf Windows (dein Rechner) nicht nutzbar. Search bleibt Design- und Verhaltensvorbild.

## D. Web-UI-Shell + System-WebView (Tauri 2 / wry) – Favorit

Idee: Rust-Kern (minimal) verwaltet Fenster und eine WebView pro Tab. Die Oberfläche (Sidebar, Command-Bar, Settings) ist eine eigene WebView mit unserem HTML/CSS/TS. Seiten laufen in System-WebViews.

Pro:
- Installer klein (keine mitgelieferte Engine) [Annahme, im Spike messen].
- Engine-Sicherheitsupdates liefert das System. WebView2 wechselt ab Version 152 (24.08.2026) auf einen 2-Wochen-Takt [Quelle: Microsoft WebView2-Release-Notes].
- Oberfläche = Webtechnik → Themes, User-CSS, Layout-Umbau ohne Rebuild möglich. Das ist der stärkste Hebel für "ALLES anpassbar".
- Das Designsystem von gustaff.dev (CSS-Variablen) lässt sich direkt übernehmen.

Contra / Risiken:
- Multi-Webview in Tauri 2 ist `unstable` (Cargo-Feature), API kann sich ändern, Fokus-Bugs unter Windows wurden zuletzt noch behoben [Quelle: tauri-apps/tauri PR #14484 u. a.]. Version pinnen.
- Ein Entwickler, der einen Tauri-2-Browser baute: Overlays (Autocomplete-Dropdown) können nicht über die Chrome-WebView hinausragen, weil deren DOM auf ihre Fläche begrenzt ist; er hat das Projekt eingestellt [Quelle: Erfahrungsbericht, Einzelfall]. **Das ist das Hauptrisiko und der erste Spike.** Lösungen zu prüfen: Chrome-WebView als Vollfläche mit durchklickbaren Bereichen, oder separate Overlay-Fenster, oder Dropdowns im Content-Bereich.
- WebViews laufen im Hintergrund weiter und brauchen CPU/GPU/Akku, wenn man sie nicht pausiert [Quelle: Tauri-PR-Beschreibung] → wir brauchen eigenes Tab-Sleeping (Search macht das auch).
- Engine pro Betriebssystem verschieden (Chromium/WebKit/WebKit) → Verhaltensunterschiede. Testaufwand steigt mit jedem OS.
- Extensions: WebView2 kann unpacked Extensions laden (`AddBrowserExtension`), aber ohne Browser-UI (kein Popup, kein Badge) und ohne Store-Kompatibilität [Quelle: Microsoft-Doku]. WKWebView hat `WKWebExtension` ab macOS 15.4 [Quelle: Search]. Linux: offen.
- Nutzungsbedingungen von WebView2 für einen Allzweck-Browser [Annahme, vor Start prüfen].

## E. Electron `WebContentsView` – Fallback

- `BrowserView` ist veraltet, `WebContentsView` ist der Nachfolger [Quelle: electronjs.org].
- Es gibt ein Referenzprojekt `electron-browser-shell` und `electron-chrome-extensions` ("Multi-Tab-Browser mit voller Chrome-Extension-API") [Quelle: GitHub/npm].
- Content-Blocking: Pakete wie `@cliqz/adblocker-electron` existieren, aber die gefundenen Beispiele sind alt; Kompatibilität prüfen [Quelle, veraltet].
- Pro: eine Engine, ein Verhalten, reife Overlay-Möglichkeiten (mehrere Views/Fenster), starke Extension-Story.
- Contra: Chromium wird mitgeliefert (Größe, Grund-RAM), wir müssen Electron regelmäßig anheben, sonst gibt es Sicherheitslücken [Eigenwissen: Electron veröffentlicht neue Majors etwa alle 8 Wochen, prüfen]. Keine belastbaren RAM-Zahlen in dieser Recherche gefunden.

## F. CEF

Gleiche Engine wie E, aber C++-Integration und mehr Handarbeit. Kein Vorteil gegenüber Electron für uns.

## G. Servo

- Servo 0.1.0 wurde am 13.04.2026 auf crates.io veröffentlicht, mit Embedding-API (`ServoBuilder`, `WebView`, Pixel-Readback); die Versionsnummer unter 1.0 bleibt, weil die API noch nicht stabil ist [Quelle: maschinengeschriebener Artikel auf pages.dev, nicht verifiziert].
- Der Demo-Browser Verso wurde 2025 archiviert, zu wenig Leute [Quelle: Sekundärquelle].
- Web-Kompatibilität (Web Platform Tests) noch lückenhaft [Quelle, ohne Zahlen].

**Urteil:** Spannend für Rust + Unabhängigkeit, aber für einen Alltagsbrowser (Logins, Video, moderne Webapps) heute zu unfertig. In 6–12 Monaten neu prüfen.

## H. Ladybird

Alpha 2026, laut Rezension keine Sicherheitszusagen; seit Juni 2026 nimmt das Projekt wegen KI-generierter Patches keine öffentlichen PRs mehr an [Quelle: devopen.io, pistack.xyz]. Nicht geeignet.

## Empfehlung und Entscheidungsregel

**Aktualisiert 2026-12-10 nach deinen Antworten: nur Windows, Chrome-Erweiterungen erwünscht, nativer Shell-Code erlaubt.**

Was sich dadurch ändert:
- "Nur Windows" nimmt das stärkste Argument für D weg (eine Shell für drei Systeme) und das stärkste gegen D (Engine-Unterschiede zwischen Systemen). WebView2 ist auf Windows ohnehin Chromium.
- "Chrome-Erweiterungen" verschiebt die Wahl zu **E (Electron)**: WebView2 lädt zwar entpackte Erweiterungen, hat aber keine Browser-UI dafür (kein Popup, kein Badge, keine Toolbar-Icons) – diese UI müssten wir komplett selbst bauen. Bei Electron gibt es mit `electron-chrome-extensions` eine fertige Schicht dafür.

Neue Reihenfolge:

1. **Standardweg: E** (Electron `WebContentsView`, Shell in TypeScript, UI in HTML/CSS). Nebeneffekt: Der "native" Teil ist TypeScript, kein Rust nötig.
2. **Vergleichsspike: D** (Tauri/WebView2) nur noch, um zu messen, wie viel Speicher und Größe wir gegenüber E sparen würden. D gewinnt nur, wenn der Unterschied groß ist **und** die Erweiterungs-UI machbar bleibt.
3. **Wichtig, Erweiterungs-Realität bei E:**
   - Electrons eigene Unterstützung ist teilweise: `chrome.tabs` nur teilweise (`tabs.query` mit url/title/audible/active/muted, `tabs.update` nur url/muted), `chrome.storage` nur `local` in Electron selbst (die Bibliothek `electron-chrome-extensions` ergänzt `sync`/`managed` als Fallback auf `local`); nicht aufgeführte APIs sind "provisional" und können entfallen [Quelle: electronjs.org/docs/latest/api/extensions].
   - `electron-chrome-extensions` ergänzt Browser-Action-Popups, Badges usw., Abdeckung laut Quellen uneinheitlich [Quelle: npm/GitHub, widersprüchlich].
   - **Lizenz (korrigiert 2026-12-10):** Eine frühere Websuche nannte GPL-3.0 bzw. kostenpflichtige Lizenz (traf auf ältere Versionen/Forks zu). Das installierte `electron-chrome-extensions@4.10.0` trägt **MIT** (`LICENSE.md` und `package.json` geprüft). Die Lizenz des Projekts ist damit frei wählbar. Vor einem Release erneut gegen die dann gepinnte Version prüfen.
   - Ob **uBlock Origin** (Manifest V2 vs. V3-Variante) und **Bitwarden** laufen, ist offen → harte Spike-Prüfung S7.
   - Echte volle Chrome-Erweiterungs-Kompatibilität gibt es nur mit einem Chromium-Fork (Option B) – verworfen wegen Wartung.
4. **Spike-Kriterien (Phase 0), E besteht wenn:**
   - Overlays (Adressfeld-Vorschläge, Kontextmenüs) liegen sauber über der Seite.
   - 10 Tabs mit Sleeping: Leerlauf-CPU nahe 0 %.
   - Ruhe-Speicher mit 1 Tab messbar niedriger als Chrome und Zen (Search gibt 42 MB nativ an, Chrome 356, Zen 590; Selbstangaben, wir messen selbst). Erwartung [Annahme]: Electron liegt dabei über Search, aber unter Zen. Wenn nicht, ist das Ziel "leicht" verfehlt und wir müssen nachsteuern (z. B. Sleeping aggressiver, weniger Prozesse).
   - uBlock Origin und Bitwarden laden, funktionieren, Popups öffnen.
   - Werbeblocker auf Netzwerkebene: Electron `webRequest`/Session-API [Eigenwissen, prüfen]; zusätzlich Erweiterung als Alternative.
5. **Fällt E bei den Messlatten durch:** Optionen neu bewerten (D ohne Erweiterungen, oder Chromium-Fork mit Team). Das wäre ein Zielkonflikt zwischen "leicht" und "Chrome-Erweiterungen", den du dann entscheiden musst.
