# Erweiterungen – Kompatibilität

Installation: Einstellungen > Erweiterungen, ID oder Adresse aus dem Chrome Web Store einfügen. Es gibt keine automatischen Updates und keinen Kontakt zu Google außer beim Installieren. Erweiterungen laufen nicht in privaten Tabs.

| Erweiterung | Stand |
|---|---|
| Bitwarden 2026.11.0 | Installiert, Symbol in der Leiste, Popup öffnet sich auf einer geladenen Seite. **Login und Auto-Ausfüllen nicht getestet.** |

Ist Bitwarden aktiv, fragt Gusearchs eigener Passwort-Speicher nicht nach dem Speichern und füllt nicht aus. Dort Gespeichertes bleibt im Menü „Passwörter“. In Spaces ohne Erweiterungen arbeitet der eigene Speicher weiter. Entsperren per Windows Hello über die Desktop-App geht nicht (Electron kennt kein `nativeMessaging`).

Alles andere ist ungeprüft. Gerade für `electron-chrome-extensions` ist bekannt, dass nur ein Teil der Chrome-APIs vorhanden ist (kein vollständiges `chrome.webRequest`, `chrome.windows` eingeschränkt). Eine Erweiterung, die darauf baut, kann scheitern, ohne dass die Oberfläche es meldet.

Bekannte Grenzen: Auf einem leeren Tab (ohne Seite) meldet die Erweiterungs-API „Unable to get active tab". Manifest V2 wird nicht unterstützt. `adm-zip` in der Installationsbibliothek hat zwei bekannte Lücken (siehe [09](09-phase2-3-ergebnisse.md)).
