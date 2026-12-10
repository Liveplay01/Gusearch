# 06 – Offene Fragen (nur du kannst sie beantworten)

Sortiert nach Einfluss auf die Architektur.

## Beantwortet (2026-12-10)

1. **Nativer Shell-Code:** ja, ich darf den schlanken Shell-Teil schreiben (Server/Docker/Sync-Backend bleiben ausgenommen).
2. **Geräte:** vorerst nur Windows.
3. **Erweiterungen:** Chrome-Add-ons gewünscht → Electron als Hauptweg (siehe Dokument 01). Pflicht-Add-on: **Bitwarden** (du nutzt es). `electron-chrome-extensions` ist MIT, keine Lizenzfolge.

## Noch offen

12. **Weitere Pflicht-Erweiterungen außer Bitwarden?** (uBlock Origin optional, eingebauter Blocker ist der Plan.)
4. **Passwörter:** externer Manager (Bitwarden etc.) oder eingebaut? Ich rate zu extern.
5. **Gewichtung Konsistenz vs. Leichtgewicht:** Wenn D und E gleich gut messen, was zählt mehr: gleiche Engine überall (E) oder kleinerer Installer und Systemupdates (D)?
6. **Lizenz des Projekts:** Du sagtest GPL sei ok. Da die Bibliothek MIT ist, bist du nicht gezwungen. Wahl: GPL-3.0 (Forks müssen offen bleiben), MPL-2.0 (dateiweise) oder MIT (maximal frei). Vorläufig: GPL-3.0, wie von dir akzeptiert; später änderbar, solange du allein Urheber bist.
7. **Name und Logo:** "Gusearch" ist nur Arbeitstitel. Search gehört Office Commun, "Search" und dessen Icon dürfen laut README nicht übernommen werden. Eigener Name und Logo nötig.
8. **Nur für dich oder öffentlich?** Entscheidet über Signierung (Windows-Zertifikat kostet Geld), Updates, Support, Dokumentation.
9. **Was nutzt du an Zen konkret?** Welche 5 Funktionen würdest du vermissen (Spaces, Split View, Glance, Compact Mode ...)? Das wird die Phase-2-Liste.
10. **Was stört dich konkret an Zen?** Welche Funktionen sind "zu viel"? Das schärft die Anti-Ziele.
11. **Sync-Gegenstelle:** Was läuft auf deinem Server oder soll laufen? (Nur damit die Client-Schnittstelle passt; ich baue den Server nicht.)

## Risiken, die ich sehe

- **Overlay-Problem bei Multi-WebView (Tauri):** kann Option D kippen. Erster Spike.
- **WebView2-Bedingungen** für einen Allzweck-Browser sind nicht geprüft.
- **Instabile Tauri-API:** ohne Pinning Bruch bei Updates.
- **Verhaltensunterschiede** zwischen WebView2 und WebKit bei Multi-OS.
- **Eigene Sicherheitsverantwortung:** wer einen Browser verteilt, trägt Update-Pflicht für alles, was er bündelt.
- **Scope-Creep:** Search hat ~170 Wünsche auf der Liste; Zen hat die Funktionsflut, vor der du fliehst.
