# Updates

Windows-Updates laufen über `electron-updater` und GitHub Releases (`app/src/main/updater.ts`):

- Die App liest `latest.yml` aus dem neuesten Release und lädt `Gusearch-Update.exe` im Hintergrund, mit Blockmap nur die geänderten Teile.
- Das Setup läuft still beim Beenden oder nach einem Klick auf „Installieren“. Der Pfad zu `Gusearch.exe` bleibt gleich, Verknüpfungen bleiben gültig.
- Die Pipelines (`release.yml`, `nightly.yml`) veröffentlichen dafür Setup, `latest.yml` und Blockmap.

## Versionen 0.1.32 bis 0.1.37

Diese Versionen hatten einen eigenen Updater, der nicht funktioniert (Meldung „Update-Manifest enthält keine vollständige Gusearch-Anwendung“). Sie brauchen einmal `Gusearch-Setup.exe` von Hand. Profil und Einstellungen bleiben erhalten.
