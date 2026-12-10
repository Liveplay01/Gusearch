# Quellen und Lücken

Recherchestand: 2026-12-10. Gelesen über Seitenabruf bzw. Websuche; Zusammenfassungen durch Unteragenten, Zitate nicht wörtlich verifiziert.

## Direkt gelesen

- Search Website: https://searchbrowser.app/
- Search Repo (README, PERF-NOTES.md, SYNC.md, ROADMAP.md): https://github.com/driceroland/Search
- Zen Website, Org, Desktop-Repo, Doku (Build, Code-Struktur), Release-Notes, Mods, Surfer: https://zen-browser.app/ , https://github.com/zen-browser , https://docs.zen-browser.app
- gustaff.dev: lokale Quelle `d:\Github Projekte\website\public\css\main.css` und `PRODUCT.md` (die Live-Seite lieferte nur Markdown ohne CSS).

## Websuche (Treffer teils Sekundärquellen)

- Engine-Vergleich: https://en.wikipedia.org/wiki/Comparison_of_browser_engines , https://www.pistack.xyz/posts/2026-09-24-ladybird-vs-servo-vs-webkitgtk-browser-engines/ , https://devopen.io/ladybird-browser/ , https://jiaweing.com/blog/2025-the-year-of-browser-forks
- WebView2 Extensions API: https://learn.microsoft.com/en-us/microsoft-edge/webview2/reference/win32/icorewebview2browserextension und Release-Notes https://learn.microsoft.com/en-us/microsoft-edge/webview2/release-notes/
- Tauri Multi-Webview: https://github.com/tauri-apps/tauri/pull/14484 , https://github.com/tauri-apps/tauri/issues/5889 , Erfahrungsbericht https://portfolio-new-cfg.pages.dev/writeups/aero-browser-retro
- Electron: https://electronjs.org/docs/latest/api/web-contents-view , https://github.com/samuelmaddock/electron-browser-shell
- Helium: https://github.com/imputnet/helium , https://mintlify.com/imputnet/helium/reference/chromium-base
- WebKit Windows-Port: https://iangrunert.pages.dev/2025/11/06/webkit-windows-port-update-november-2025.html , https://docs.webkit.org/Ports/WindowsPort.html
- Servo 0.1.0 (maschinengeschriebener Artikel, unbestätigt): https://machineherald-io.pages.dev/article/2026-04/14-servo-reaches-cratesio-with-v010-giving-rust-developers-an-embeddable-browser-engine-with-long-term-support
- Firefox-Sync-Selbsthosting (nur Hinweis): https://mozilla-services.github.io/syncstorage-rs/how-to/how-to-run-with-docker.html
- Firefox `userChrome.css`-Wartungsprobleme: https://support.mozilla.org/en-US/questions/1427529 , Gist https://gist.github.com/TheBv/bb90edebc8edf8db7b67ff63db441794

## Bekannte Lücken (nicht recherchiert oder nicht belegt)

- Keine unabhängigen RAM-/CPU-Benchmarks für Search, Zen, WebView2-/Tauri-/Electron-Browser. Alle Zahlen: Selbstangaben oder Zielwerte.
- Chromium-Fork: Build-Größe, Personalaufwand nur als Eigenwissen.
- Electron: Release-Takt und Grundspeicher nicht belegt.
- WebView2: Lizenz/Nutzungsbedingungen für Allzweck-Browser nicht geprüft; Request-Interception-API für Blocker nicht geprüft.
- WebKitGTK: Content-Filter-API nicht geprüft; Verhalten von Tauri unter Linux nicht geprüft.
- Wie Zen auf neue Firefox-Versionen rebased: nicht dokumentiert in den gelesenen Seiten.
- Orion/Windows: widersprüchliche Schlagzeilen, Artikel nicht gelesen.
- Mobile Engines (Android/iOS): nicht recherchiert.
- Ob der Server-/Sync-Teil: bewusst nicht recherchiert über den obigen Hinweis hinaus (Frontend-Rolle).
