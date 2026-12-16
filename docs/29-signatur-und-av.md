# Signatur, SmartScreen und Virenscanner

Diese Seite erklärt, warum Windows den Installer und den Deinstaller anmeckert, was dagegen hilft und was nur Geld kostet.

## Drei Prüfungen, die oft verwechselt werden

| Prüfung | Bewertet | Folge |
|---|---|---|
| **SmartScreen** (beim Download) | Reputation von Datei-Hash und Signaturzertifikat | „Windows hat den PC geschützt" |
| **Defender / Fremd-AV** (beim Schreiben und Start) | Verhalten und Code-Muster: Packer, Self-Extract, Temp-Drop, Registry | `Trojan:Win32/Wacatac.B!ml`, `Win32:Evo-gen`, `Riskware` |
| **Smart App Control** (Windows 11, nur frische Installationen) | Signatur und Reputation | Blockiert unsignierte Programme ganz |

Eine Signatur beeinflusst alle drei, aber sie ist nicht die Ursache. Bei einer unsignierten Datei hängt die Reputation am **Hash**: Jede neue Version startet wieder bei null. Deshalb schlägt es bei jedem Release erneut an, obwohl die Datei genauso harmlos ist wie vorher.

Andere unsignierte Programme lösen nichts aus, weil sie selten alles gleichzeitig tun: sich selbst nach `%TEMP%` entpacken, ein zweites Setup starten und Browser-Einträge schreiben.

## Was in diesem Projekt geändert wurde

| Änderung | Datei | Warum |
|---|---|---|
| Kein Wrapper mehr um das Setup. Ein NSIS-Installer, fertig. | `app/scripts/build-installer.cjs` | Ein Download, der sich entpackt und eine andere EXE startet, ist das klassische Dropper-Muster. Außerdem war der Wrapper doppelt so groß wie nötig. |
| `packElevateHelper: false` | `app/package.json` | `elevate.exe` ist ein fremder, unsignierter UAC-Helfer. Ein reiner Benutzer-Installer braucht ihn nicht. |
| Browser-Einträge nur bei einer Neuinstallation | `app/build/installer.nsh` | `StartMenuInternet` und URL-Handler zu schreiben ist genau das, was ein Browser-Hijacker tut. Ein stilles Update hat daran nichts zu ändern. |
| Installationsordner bekommt immer einen eigenen `Gusearch`-Unterordner | von electron-builder erledigt (`instFilesPre`) | Der Deinstaller löscht den ganzen Ordner. Ohne Unterordner könnte er ein fremdes Verzeichnis mitnehmen. |

Der Deinstaller bleibt, wie er ist. `electron-builder` baut ihn beim Release vorab und signiert ihn mit (`packager.signIf` in `app-builder-lib/out/targets/nsis/NsisTarget.js`). Sobald ein Zertifikat konfiguriert ist, ist auch `Uninstall Gusearch.exe` signiert. Ohne Zertifikat ist er unsigniert wie alles andere – das ist der Grund für die Meldung, nicht das NSIS-Format. Ihn durch eigenen Code zu ersetzen wäre mehr Risiko als Nutzen.

Ein signiertes Setup allein genügt übrigens nicht: Windows bewertet `Gusearch.exe` (Starter) und `GusearchApp.exe` (Anwendung) nach der Installation erneut. Deshalb prüft der Release-Workflow mit `npm run verify:signature` alle drei und bricht ab, wenn einem davon die Signatur fehlt.

`compression` bleibt bewusst auf `maximum`: Ein NSIS-Installer ist immer gepackt, die Stufe ändert am Verhalten nichts, kostet aber rund ein Fünftel der Downloadgröße.

## Falschmeldungen melden

Zuerst den genauen Namen aus dem Defender-Verlauf notieren: **Windows-Sicherheit → Viren- und Bedrohungsschutz → Schutzverlauf**. Der Dateiname sagt, welcher Teil anschlägt (`Gusearch-Setup.exe` = Installer, `Uninstall Gusearch.exe` = Deinstaller, `GusearchApp.exe` = Anwendung).

Dann melden, jeweils mit Download-URL, SHA-256 aus den Release-Notizen und dem Hinweis, dass es ein Electron-Installer ist:

| Vendor | Adresse |
|---|---|
| Microsoft | <https://www.microsoft.com/en-us/wdsi/filesubmission> |
| Malwarebytes | <https://forums.malwarebytes.com/forum/127-malwarebytes-for-windows/> (Unterforum „False Positives") |
| ESET | <https://www.eset.com/int/support/suspend-submission-form/> |
| Avast / AVG | <https://www.avast.com/false-positive-file-form.php> |
| Bitdefender | <https://www.bitdefender.com/consumer/support/answer/29358/> |
| Kaspersky | <https://opentip.kaspersky.com/> |

Microsoft ist am wichtigsten, weil Defender auf dem Großteil der Rechner läuft. Erfahrungswert: Defender reagiert oft in Stunden bis wenigen Tagen, die übrigen Vendor-Datenbanken brauchen ein bis zwei Wochen.

## Signieren: die Optionen 2026

| Route | Kosten | Automatisch in GitHub Actions | Herausgeber im Dialog |
|---|---|---|---|
| SignPath Foundation | 0 € | ja | SignPath Foundation (Aufnahme unsicher, verlangt nachweisbare Reputation) |
| Certum Open Source | ~49 €/Jahr | **nein**, braucht SimplySign Desktop und einen Code aus der Handy-App | „Open Source Developer" + eigener Name |
| Azure Artifact Signing | ~120 €/Jahr | ja | die eigene Organisation (EU zugelassen, Einzelpersonen nur USA/Kanada) |
| Microsoft Store (MSIX) | 0 € | nein, anderer Kanal | Microsoft |

Was eine Signatur leistet: Sie beendet den Kreislauf „jeder Release = neuer Hash = neue Falschmeldung", weil die Reputation am Zertifikat hängt. Sie beendet **nicht** die SmartScreen-Warnung beim ersten Download einer neuen Version – auch signierte Programme müssen Vertrauen aufbauen. EV-Zertifikate bringen seit 2024 keinen Vorsprung mehr.

Die Azure-Konfiguration liegt bereit (`app/build/electron-builder.azure.cjs`); es fehlen nur die Repository-Secrets. Sobald sie da sind, prüft der Release-Workflow die Signatur und bricht bei einem ungültigen Ergebnis ab.

## winget statt Download

`npm run winget` schreibt für jedes Release drei Dateien nach `release/winget/manifests/l/Liveplay01/Gusearch/<Version>/` (Version, Installer, deutsche Beschreibung). Das ist das Format, das [microsoft/winget-pkgs](https://github.com/microsoft/winget-pkgs) verlangt; ein Einzeldatei-Manifest („singleton") wird dort nicht mehr angenommen. Die Dateien hängen bewusst nicht am Release – dort bleiben nur Installer, Update-Daten und Quellcode. Ordner `manifests` in einen Fork kopieren und als Pull Request einreichen, ein Release pro PR.

`winget install Liveplay01.Gusearch` lädt die Datei mit eigener Prüfsumme und ohne Mark-of-the-Web. SmartScreen greift dann gar nicht, und der Kanal gilt zusätzlich als Vertrauenssignal.

## Was nicht hilft

- **Selbst signieren.** Windows behandelt eine selbst ausgestellte Signatur wie keine.
- **UPX oder zusätzliche Packer.** Erhöht die Trefferquote.
- **Datei umbenennen.** Der Hash bleibt gleich.
- **Eine Ausnahme im eigenen Virenscanner.** Versteckt das Problem nur auf dem Entwicklungsrechner.
- **„3 von 70 Engines melden was".** Das ist bei NSIS- und Electron-Installern normal; entscheidend ist, ob Defender dabei ist.

## Prüfliste pro Release

1. `npm run installer` – ein `Gusearch-Setup.exe`, kein Wrapper.
2. `npm run checksums` – die Prüfsummen landen in `release/release-notes.md` und damit in den Release-Notizen.
3. Bei gesetzten Secrets: Signaturstatus prüfen (`npm run verify:signature`).
4. VirusTotal-Scan läuft im Workflow, sobald `VT_API_KEY` gesetzt ist.
5. winget-Manifest bei Bedarf lokal erzeugen (`npm run winget`) und bei winget-pkgs einreichen.
6. Neue Defender-Meldung? Dateiname notieren und bei Microsoft melden.
