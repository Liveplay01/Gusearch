# Änderungen

Alle Installer liegen auf der [Release-Seite](https://github.com/Liveplay01/Gusearch/releases). Gusearch ist eine Alpha: Verhalten und Einstellungen können sich zwischen zwei Versionen ändern.

## Nächste Version

- Suchen fühlt sich schneller an: Öffnest du die Befehlsleiste, steht die Verbindung zur Suchmaschine schon (ohne Suchbegriff, abschaltbar mit `privacy.preconnect`).
- Nach dem Laden einer Seite wartet der Tab-Index auf einen ruhigen Moment, statt den ersten Klick auszubremsen.
- Schlafende Tabs laden schneller: Ruht der Zeiger 300 ms auf einem, oder drückst du ihn, beginnt die Seite schon vor dem Klick zu laden.
- Meldungen und Rückfragen sehen aus wie der Browser statt wie Windows.
- Der Passwort-Manager lässt sich abschalten.
- Die Leiste mit der Adresse hat dieselbe Tönung wie die Seitenleiste.
- Bibliothek: Beim Zeigen auf einen Eintrag erklärt eine animierte Vorschau, was er macht. Elemente sind nach Ort gruppiert.
- Zehn Widgets für die Startseite: Leseliste, Fokus-Timer, Bildschirmzeit, zurückgestellte Tabs, Downloads, Markierungen, Aufgaben, Kalender, Countdown und Wetter (Open-Meteo, erst nach Eingabe eines Ortes).
- Der Werbeblocker ist jetzt die Engine von Brave. uBlock Origin ist nicht mehr dabei; die Schalter und Ausnahmen je Website bleiben.
- Beim Installieren eines Updates zeigt ein Fenster mit Fortschrittsbalken, dass etwas passiert, bis die neue Version startet.
- Ausgeblendete Seitenleiste kommt heraus, solange die Maus am Fensterrand ist.
- Suchkürzel auch mit `@`: `@youtube Katzen`, `@wikipedia Alpen`, `@tabs Rechnung`.
- Seitensuche: Knopf „Aa“ beachtet Groß- und Kleinschreibung.
- Befehle „Responsive Ansicht“ für Handy- und Tablet-Breite.
- Einstellung „Neuer Tab“: wahlweise schwebt die Befehlsleiste über der offenen Seite.
- PDFs werden im dunklen Design abgedunkelt (abschaltbar).
- Absturz behoben: Mit installierten Erweiterungen wuchs der Speicher des Werbeblockers bei jedem Start, bis der Browser hing und abstürzte.
- Claude for Chrome: Die Anmeldung hängt nach „Autorisieren“ nicht mehr im Lade-Kreis, und das Schließen der Seitenleiste bringt den Browser nicht mehr zum Absturz. Die Seitenleiste verbindet sich wieder, statt „Claude in Chrome ist nicht erreichbar“ zu zeigen. Tabs mit Claude haben einen Ring und einen Punkt, der pulsiert, während Claude dort arbeitet. Claude kann Seiten wieder lesen, anklicken, ausfüllen und in neuen Tabs arbeiten, auch während du in einem anderen Tab bist.
- Erweiterungen: In den Einstellungen ein- und ausschalten, Details mit Berechtigungen und Kurzbefehlen, Optionen, Updates suchen oder automatisch. Aus der Leiste nehmen blendet sie nur aus.
- Erweiterungs-Fenster öffnen sichtbar am Knopf, bleiben auf dem Bildschirm und lassen sich oben ziehen. Tastenkürzel (z. B. Strg+Umschalt+L bei Bitwarden), Rechtsklick-Einträge, eigene Fenster und eigene Seiten von Erweiterungen funktionieren.
- Seitenleiste und Erweiterungsleiste rasten beim Ziehen an üblichen Breiten ein; schlafende Tabs haben einen dunkleren Hintergrund.
- Erneutes Starten (Mausrad-Klick auf das Taskleisten-Symbol) öffnet ein zweites Fenster. Gespeicherte Fenster eines fehlenden Monitors erscheinen auf einem vorhandenen.
- Feinschliff bei Klick und Tastatur: Kopieren und wirkungslose Befehle antworten, Downloads lassen sich abbrechen und wiederholen, Rechtsklick auf Zurück zeigt den Verlauf, Strg+Klick öffnet in neuem Tab, Verlauf und Cookies löschen fragt nach. Blockier-Zahlen der Seite stehen nur noch in Website-Info.
- Notizen: Knopf „Neue Notiz“ (`Strg+Umschalt+E`) öffnet einen Note-Tab mit Ordnern, Liste und Suche. Formatierung, Checklisten, Tabellen und Bilder, Notizen an markierten Textstellen, Screenshots und Sync. Alte Notizen und Markierungen werden übernommen.
- Viel schnellerer Start: Das Fenster wartet nicht mehr auf den Netflix-Baustein (Widevine); Update-Dienst, Windows-Sprungliste, Bausteine und Erweiterungs-System laden erst, wenn sie gebraucht werden.
- Der Werbeblocker startet rund 0,2 s schneller, braucht rund 50 MB weniger Speicher und prüft Anfragen wieder direkt.
- Passwörter speichern und ausfüllen, verschlüsselt mit dem Windows-Konto.
- Installer: Eine Datei statt zwei. Der bisherige Wrapper entpackte ein zweites Setup nach `%TEMP%` und war doppelt so groß; jetzt installiert `Gusearch-Setup.exe` direkt. Browsereinträge schreibt nur noch eine Neuinstallation, nicht ein Update.
- Netflix, Spotify und andere DRM-Dienste spielen wieder: Die Widevine-Signatur trug nach dem Umbenennen der Anwendung noch den alten Dateinamen.
- Die Prüfsummen der Installer stehen in den Release-Notizen, damit sich der Download auch ohne Signatur prüfen lässt. Releases enthalten sonst nur, was Installation und Update brauchen.
- Ruhigere Oberfläche: Die Seite reicht bis an den Fensterrand, die Adressleiste wächst beim Öffnen, Meldungen erscheinen auffällig an einem Ort direkt unter der Adressleiste, Erklärungen liegen immer obenauf und die Scrollbalken sind schmal und rund.
- Rechtsklick auf VPN oder Werbeblocker zeigt Status und Schalter. Der laufende Blockier-Zähler in der Seitenleiste entfällt.
- Das Programmsymbol fehlte nach Deinstallieren und Neuinstallieren auf Desktop und Startmenü. Beide Verknüpfungen tragen jetzt das farbige Symbol und behalten es auch nach einem Farbwechsel.
- Einstellungen → Über hat eine Reparatur: Sie prüft Programmdateien, Verknüpfungen, Programmsymbol, Browser-Einträge und `config.toml` und behebt gefundene Probleme einzeln oder auf einmal.

## 0.1.6 – 2026-12-12

- Wartungsversion.

## 0.1.5 – 2026-12-12

- Überarbeitet: Netflix (Widevine), Google-Anmeldung, Login-Popups und Benachrichtigungen.
- Schneller: Die Verbindung entsteht schon beim Zeigen auf einen Link, der Tab-Index ist flotter.
- Der eingebaute Tor-Tunnel ist jetzt standardmäßig aus.
