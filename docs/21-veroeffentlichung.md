# 21 – Veröffentlichen, Signieren und Updates

Diese Seite beschreibt den Weg von einer Version im Repository zu einer installierten, signierten Fassung, die sich selbst aktualisiert. Signatur und Update-Kanal hängen zusammen: Electron prüft bei einem Update die Signatur des Installers. Ohne eigenes Zertifikat bleibt der Build unsigniert und Windows zeigt beim ersten Start eine SmartScreen-Warnung.

## 1. Version setzen

1. `app/package.json` → `version` erhöhen (zum Beispiel `0.1.0` → `0.1.1`).
2. Änderungen in `CHANGELOG`/Release-Notizen festhalten (optional).
3. `npm run check` ausführen.

Die Version steht später in `app-update.yml`, in `latest.yml`, im Dateinamen und in Einstellungen → Über.

## 2. Installer bauen

```powershell
cd app
npm run installer
```

Ergebnis in `app/release/`:

- `Gusearch-Update.exe` – NSIS-Installer für Updates (Name bleibt in jeder Version gleich)
- `Gusearch-Setup.exe` – dieselbe Datei unter dem festen Namen für den Download-Link
- `latest.yml` – Version, Dateiname und SHA512 für den Updater
- `release-notes.md` – Prüfsummen der Installer für die Release-Seite (`npm run checksums`)
- `win-unpacked/` – entpackte App zum Testen
- `builder-debug.yml` – das tatsächlich erzeugte NSIS-Skript

`npm run installer` signiert automatisch, sobald eine der beiden Umgebungen gesetzt ist:

```powershell
# PFX-Datei (klassisches Zertifikat)
$env:CSC_LINK = "C:\cert\gusearch.pfx"
$env:CSC_KEY_PASSWORD = "..."

# oder ein Base64-kodiertes PFX
$env:CSC_LINK = [Convert]::ToBase64String([IO.File]::ReadAllBytes("C:\cert\gusearch.pfx"))
```

Ohne diese Variablen entsteht ein unsignierter Build. Das ist für lokale Tests in Ordnung, aber nicht für eine Veröffentlichung.

Ist `castlabs-evs` auf dem Rechner installiert, aber nicht angemeldet, bricht der Build beim VMP-Signieren ab. Für lokale Testbauten ohne DRM-Signatur `GUSEARCH_SKIP_VMP=1` setzen (die Warnung im Log sagt dann, dass Netflix in diesem Build nicht spielt).

## 3. Azure Trusted Signing

`build/electron-builder.azure.cjs` ergänzt die normale Konfiguration um `win.azureSignOptions`. Es wird nur über den eigenen Befehl verwendet, damit lokale Builds ohne Azure-Zugang weiter funktionieren.

Einmalig in Azure einrichten:

1. Trusted Signing-Konto und ein Zertifikatsprofil anlegen (Region z. B. `West Europe`).
2. Einen Service Principal (App-Registrierung) erstellen und ihm im Trusted Signing-Konto die Rolle **Trusted Signing Certificate Profile Signer** geben.
3. Werte notieren: Mandant, Client-ID, Client-Secret, Endpoint, Konto-Name, Profil-Name, Publisher-Name aus dem Zertifikat.

Dann bauen:

```powershell
$env:AZURE_TENANT_ID = "..."
$env:AZURE_CLIENT_ID = "..."
$env:AZURE_CLIENT_SECRET = "..."
$env:AZURE_PUBLISHER_NAME = "Gustaff UG (haftungsbeschränkt)"
$env:AZURE_ENDPOINT = "https://weu.codesigning.azure.net/"
$env:AZURE_SIGNING_ACCOUNT = "gusearch-signing"
$env:AZURE_CERT_PROFILE = "gusearch-release"

npm run installer:azure
```

electron-builder schreibt den Publisher in `app-update.yml`. Der Updater akzeptiert später nur Installer mit genau dieser Signatur.

## 4. Signatur prüfen

```powershell
npm run verify:signature
# oder eine bestimmte Datei
powershell -ExecutionPolicy Bypass -File scripts/verify-signature.ps1 "release\Gusearch-Update.exe"
```

Das Skript prüft ohne weitere Angaben alle Dateien, die Windows nach der Installation einzeln bewertet:

- `Gusearch-Setup.exe` und den Installer aus `latest.yml` (dieselbe Datei unter zwei Namen),
- `Gusearch.exe` in `win-unpacked\` (der Starter, auf den die Verknüpfungen zeigen),
- `GusearchApp.exe` in `win-unpacked\versions\<Version>\` (die Anwendung selbst),

und je Datei den Authenticode-Status (`Valid`), Signer und Zeitstempel. Für den Installer kommt die SHA512-Prüfsumme gegen `latest.yml` dazu. Ein signiertes Setup mit unsignierter Anwendung wäre der Fehler, den Smart App Control beim Start blockiert – deshalb der Blick auf alle drei.

Eine gültige Signatur ohne Zeitstempel wird ungültig, sobald das Zertifikat abläuft. Deshalb signiert electron-builder mit Zeitstempel; das Skript zeigt ihn an.

Zusätzlich prüfen:

```powershell
Get-AuthenticodeSignature "release\Gusearch-Update.exe" | Format-List
Get-FileHash "release\Gusearch-Update.exe" -Algorithm SHA512
```

## 5. Veröffentlichen

Ziel ist `Liveplay01/Gusearch` (siehe `build.publish` in `app/package.json`).

```powershell
$env:GH_TOKEN = "ghp_..."   # Token mit repo-Rechten
npx electron-builder --win nsis --publish always
```

Alternativ den Installer und `latest.yml` manuell an ein GitHub-Release hängen. Wichtig:

- Das Release darf **kein Draft** und **kein Pre-Release** sein, sonst findet der Updater es nicht.
- `latest.yml` muss im selben Release liegen wie der Installer.
- Der Dateiname in `latest.yml` muss exakt zum hochgeladenen Installer passen. Der Name ist fest (`build.nsis.artifactName`), damit eine Virenscanner-Ausnahme über Updates hinweg gilt.
- Bei einem neuen Release die alte `latest.yml` nicht zusätzlich hochladen.

### Fester Download-Link

Der Release-Workflow (`.github/workflows/release.yml`, Tag `v*`) hängt zusätzlich `Gusearch-Setup.exe` ohne Versionsnummer an. Dieser Link zeigt immer auf die neueste Version:

`https://github.com/Liveplay01/Gusearch/releases/latest/download/Gusearch-Setup.exe`

Dieselbe Datei erledigt alles: Neuinstallation, Update über eine vorhandene Installation (der Willkommensschritt entfällt) und Deinstallation (Einstellungen → Apps oder Startmenü; das Profil bleibt nach Rückfrage erhalten).

## 6. Wie das Update läuft

`src/main/updater.ts` kapselt `electron-updater`:

- 20 Sekunden nach dem Start und danach täglich eine Prüfung, aber nur in der installierten App und nicht im Testmodus.
- Kein erzwungener Neustart: Die neue Version wird im Hintergrund geladen. Der Toast „Version … ist bereit“ bietet **Neu starten** an; alternativ installiert sie sich beim nächsten normalen Beenden.
- Der Schalter **Im Hintergrund nach Updates suchen** (Einstellungen → Über) entspricht `update.check` in `config.toml`.
- Ein manueller Klick auf **Nach Updates suchen** zeigt auch „aktuell“ oder eine Fehlermeldung.
- In der Entwicklungsumgebung gibt es nichts zu installieren. Dort fragt ein manueller Klick nur die GitHub-Release-Seite ab und verlinkt sie.

Der Updater benötigt `app-update.yml` in den Ressourcen. electron-builder erzeugt sie aus `build.publish`; sie gehört nicht ins Repository.

## 7. Standardbrowser

Der Installer registriert Gusearch unter `HKCU\Software\Clients\StartMenuInternet\Gusearch` und die Protokolle `GusearchURL` (http/https) sowie `GusearchHTML` (HTML-Dateien). Das passiert nur bei einer Neuinstallation: Windows behält die Einträge, ein Update schreibt sie nicht erneut (siehe [Signatur und Virenscanner](29-signatur-und-av.md)). Windows 10/11 erlaubt keiner App, die Auswahl in `UserChoice` selbst zu setzen.

Deshalb zeigt Einstellungen → Über den echten Status:

- gelesen werden `...\UrlAssociations\http\UserChoice` und `https\UserChoice`,
- Standardbrowser ist Gusearch nur, wenn **beide** auf `GusearchURL` zeigen,
- der Knopf öffnet `ms-settings:defaultapps`; dort wird Gusearch einmal ausgewählt.

Manuell prüfen:

```powershell
reg query "HKCU\Software\Microsoft\Windows\CurrentVersion\Explorer\UrlAssociations\http\UserChoice" /v ProgId
reg query "HKCU\Software\Microsoft\Windows\CurrentVersion\Explorer\UrlAssociations\https\UserChoice" /v ProgId
```

## 8. Prüfliste vor dem Release

- [ ] `npm run check` grün
- [ ] `npm run build`
- [ ] Version in `app/package.json` erhöht
- [ ] Installer signiert, `npm run verify:signature` grün
- [ ] Installer auf einem frischen Windows-Benutzer getestet
- [ ] Standardbrowser-Auswahl und Rückgabe an Windows getestet
- [ ] Update von der vorherigen Version getestet (ältere Version installieren, neues Release veröffentlichen, 20 s warten)
- [ ] `latest.yml` und Installer im nicht als Draft markierten Release
- [ ] Alte Profile und Spaces öffnen sich nach dem Update unverändert

## 9. Aussehen und Ablauf des Installers

Installer und Deinstaller sind NSIS, sehen aber nicht wie ein Assistent aus: ein weißes Fenster, je Seite ein Bild und ein Knopf. Er bleibt per Benutzer (kein Administrator, keine Frage "alle Benutzer / nur ich").

| Seite | Inhalt |
|---|---|
| Start | Logo, Leitsatz, "Installieren", darunter "Speicherort ändern" (Standard `%LOCALAPPDATA%\Programs\Gusearch`; es wird immer ein eigener Ordner `Gusearch` angehängt) |
| Fortschritt | "Wird installiert" bzw. "Wird aktualisiert" und ein dünner Balken |
| Fertig | "Gusearch starten", Häkchen "Als Standardbrowser wählen" (aus, öffnet `ms-settings:defaultapps`). Schließen heißt: nicht starten |
| Deinstallation | "Entfernen", Häkchen "Auch Profil und Daten löschen" (`%APPDATA%\Gusearch`, Vorgabe aus). Still und bei Updates wird nie gelöscht |

- Sprache fest Deutsch (`nsis.language = 1031`), Herausgeber "Gustaff" (`author` in `package.json`).
- Bilder: `app/scripts/make-installer-art.cjs` rendert HTML mit Inter über Electron nach `app/build/installer-art/` (vier Windows-Skalierungen, nicht in git). `npm run installer` ruft das selbst auf.
- Aussehen: `app/build/installer-ui.nsh`. Ablauf und Registry: `app/build/installer.nsh` (Datei muss UTF-8 mit BOM bleiben, sonst zeigt NSIS die Umlaute falsch).
- Seiten ansehen, ohne etwas zu installieren: `app/test/installer-preview.nsi` mit `makensis` übersetzen (Aufruf steht im Dateikopf).
- Das stabile `Gusearch.exe` ist ein Starter ohne eigenes Symbol. Der Installer legt `Gusearch.ico` im Programmordner ab, kopiert es einmalig nach `%LOCALAPPDATA%\Gusearch\icons\Gusearch.ico` und lässt Desktop- und Startmenü-Verknüpfung darauf zeigen; eine bereits vorhandene Farbe wird nicht überschrieben. Die App schreibt genau diese Datei bei einem Farbwechsel neu, sodass das Symbol nicht wieder verschwinden kann.

### Update-Ablauf in der App

Einstellungen → Über zeigt Status, Fortschrittsbalken beim Laden und die Release-Notizen ("Das ist neu"). "Neu starten und installieren" installiert still (ohne Assistent) und startet Gusearch danach selbst. Wer nichts klickt, bekommt das Update beim nächsten Beenden.

Unter dem Standardbrowser steht die **Reparatur**. Sie prüft beim Öffnen der Seite Programmdateien, Verknüpfungen samt Symbol, die Browser-Einträge und `config.toml`. Jedes gefundene Problem lässt sich einzeln oder mit "Alles beheben" reparieren; die Regeln dafür stehen in `app/src/core/repair.ts`, die Windows-Zugriffe in `app/src/main/repair.ts`.

### Getestet (12.12.2026, Windows 11, unsignierter Build)

Diese Tests galten dem damaligen zweistufigen Installer. Seit dem 16.12.2026 gibt es nur noch einen NSIS-Installer (siehe [Signatur und Virenscanner](29-signatur-und-av.md)); gebaut und geprüft wurde er, aber noch nicht auf einem frischen Benutzer installiert.

- Installation über den Assistenten: alle Seiten, Programm startet, Verknüpfungen, Registry-Einträge für den Standardbrowser, Eintrag in "Installierte Apps" mit Version und Herausgeber.
- Update 0.1.0 → 0.1.1 mit denselben Argumenten wie electron-updater (`--updated /S --force-run`): 32 s, ohne Fenster, Version 0.1.1, Gusearch startet neu, Daten bleiben. Der Download über GitHub wurde dabei nicht geprüft (nur das Einspielen).
- Deinstallation mit "Nein": Programm, Verknüpfungen und Registry weg, Daten bleiben.

### Offen

- Die Antwort "Ja" der Deinstallations-Frage (löscht `%APPDATA%\Gusearch`) ist nicht an echten Daten getestet, um die Entwicklungsprofile nicht zu verlieren. Vor dem Release einmal mit einem Wegwerf-Benutzer prüfen.
- Signatur: braucht die Azure-Secrets (Abschnitt 3). Bis dahin warnt SmartScreen.
- Der automatische Update-Download gegen ein echtes GitHub-Release ist erst mit dem ersten Tag `v0.1.1` prüfbar (Abschnitt 8).
