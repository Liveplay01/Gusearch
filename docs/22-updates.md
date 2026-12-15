# Versionierte Updates

Windows-Updates verwenden weiter GitHub Releases als Quelle, installieren aber nicht mehr bei jedem Update das komplette NSIS-Setup:

- `Gusearch.exe` im Installationsordner ist ein stabiler Launcher. Taskleisten- und Startmenü-Verknüpfungen zeigen dauerhaft auf diesen Pfad.
- Die Electron-Anwendung liegt pro Version in einem eigenen Ordner. Der erste Stand wird mit dem NSIS-Setup installiert; spätere Stände liegen unter `%LOCALAPPDATA%\Gusearch\versions`.
- Die Release-Pipeline veröffentlicht `update-manifest.json` und geänderte Nutzdateien als einzelne Release-Artefakte. Unveränderte Dateien verweisen weiter auf das Artefakt ihrer vorherigen Release.
- Der Updater lädt nur Dateien herunter, deren SHA-512-Prüfsumme sich gegenüber der laufenden Version unterscheidet. Unveränderte Dateien werden, wenn möglich, per Hardlink in den neuen Versionsordner übernommen. Erst nach vollständiger Prüfung wird die Version aktiviert; die bisherige Version bleibt unangetastet, falls das Update fehlschlägt.

Für neue stabile Releases muss `app/package.json` vor dem Tag auf dieselbe Versionsnummer gesetzt werden. Sowohl `.github/workflows/release.yml` als auch der automatische Release-Workflow erzeugen Manifest und Nutzdateien vor dem Veröffentlichen. Das bisherige `latest.yml` und Setup bleiben für die Erstinstallation und für bereits installierte ältere Versionen als Migrationspfad erhalten.

Der Umstieg benötigt einmalig das normale Setup: Es installiert den stabilen Launcher und die erste versionierte Anwendung. Danach erfolgen automatische Updates über das Manifest und die GitHub-Release-Dateien, ohne das Setup erneut auszuführen.

Der Windows-Build benötigt Rust/Cargo zum Erstellen des Launchers. Die normale CI-Prüfung führt auch dessen Unit-Tests aus.
