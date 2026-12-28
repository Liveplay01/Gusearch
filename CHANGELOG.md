# Änderungen

Alle Installer liegen auf der [Release-Seite](https://github.com/Liveplay01/Gusearch/releases). Gusearch ist eine Alpha: Verhalten und Einstellungen können sich zwischen zwei Versionen ändern.

## Nächste Version

- **Deine Website auf der Startseite:** Unter Einstellungen → Tabs zeigt „Mit Website“ die normale Startseite und groß darunter eine Website deiner Wahl. Links daraus öffnen sich in voller Größe, Formulare und Anmeldungen laufen in der Karte weiter. Lostippen sucht trotzdem sofort. Private Fenster zeigen sie nicht (`tabs.new_tab = "home"`, `tabs.home`).
- Neu: Verschlüsseltes DNS (Auto, Quad9, Cloudflare, Aus), Schließen-Knopf auf Tabs abschaltbar, Mittelklick auf die leere Tab-Liste öffnet einen Tab.
- Behoben: Ein Link, der nach vorn kommt (auch aus einem anderen Programm), beendet den Vollbildmodus. Das Schließen eines schlafenden Tabs im Hintergrund wechselt nicht mehr dorthin.
- **Nichts bleibt stumm:** Antwortet eine Seite nicht, sagt Gusearch das und lädt den Tab auf Wunsch neu. Beenden mit laufendem Download fragt erst nach, der Fortschritt steht am Taskleisten-Symbol. Gesperrte Knöpfe sehen gesperrt aus, Drucken, PDF und „Wiederherstellen“ zeigen, dass sie arbeiten. Befehlsleiste und Seitensuche stehen sofort, Dialoge schneller, die Seitenleiste springt beim Zurückholen nicht mehr, ihr Griff ist leichter zu treffen.
- **Feinheiten:** Ein Pin, der seine Seite verlassen hat, trägt einen Punkt am Symbol, ein Klick darauf führt zurück. Tabs benennst du per Doppelklick um. Geteilte Ansicht tauschen und aufheben geht im Rechtsklick-Menü der Tabs. Die Download-Liste zeigt das Tempo, die Link-Vorschau gleitet herein, und bei Suchtext heißt es „Einfügen und suchen“. Behoben: Nach dem Umbenennen eines Tabs blieb das Eingabefeld stehen.
- **Vier Handgriffe weniger:** `Strg+Umschalt+C` kopiert die Adresse. Rechtsklick auf einen Link öffnet ihn direkt in der geteilten Ansicht. Ein Wischen mit zwei Fingern über die Seitenleiste wechselt den Space. Spielt eine Seite außer Sicht Ton oder Video, erscheint unten in der Seitenleiste ein kleiner Player mit Pause, Stumm und Sprung zum Tab.
- **Alles hängt zusammen:** Bilder öffnen sich mit einem Editor (Zuschneiden, Pfeil, Rechteck, Stift, Text, Schwärzen). Zuerst steht das Bild groß und allein, „Bearbeiten“ klappt Werkzeuge, Notizbuch und Randnotizen auf. Eine gezogene Stelle wird zur Notiz. Gespeichert wird immer eine Kopie.
- Rechtsklick: „Bild zur Notiz“, „Text aus Bild kopieren“, „Als Aufgabe merken“, „Notiz an dieser Videostelle“. Ein Klick auf die Zeit springt dorthin.
- Notizen folgen heruntergeladenen und umbenannten PDFs und Bildern. Downloads und Bildschirmfotos kennen ihre Herkunftsseite („Herkunft öffnen“). Nach einem Bildschirmfoto führt „Bearbeiten“ in den Editor.
- Das Aufgaben-Widget zeigt die offenen Kästchen aus Notizen, der Kalender markiert Countdown und zurückgestellte Tabs.
- Texterkennung von Windows, lokal: Gescannte PDFs lassen sich markieren, Bilder in Notizen sind durchsuchbar.
- Verlauf und Leseliste zeigen die Zahl der Notizen. Skripte lesen Notizen nur mit `[api] notes = true`.
- **Gemerktes findet sich wieder:** Hat eine Seite Notizen, steht ihre Zahl in der Adressleiste, ein Klick öffnet sie. Ein Treffer unter „Gesammelt“ führt zum offenen Tab (oder öffnet ihn), zur Stelle und zur Notiz. Die Suche findet auch angeheftete Seiten und Essentials, die gerade geschlossen sind.
- Die Suchleiste wächst bei langem Text nach unten, bis zu sechs Zeilen.
- Ein Essential, an dem Claude arbeitet, trägt nur noch den Rahmen, keine Punkte mehr.
- Behoben: Claude for Chrome blieb nach einem Neustart nicht angemeldet.
- Behoben: Randnotizen sprangen beim Schreiben durcheinander, sobald die Spalte voll war. Im Notizbuch bleibt die offene Notiz an ihrem Platz.
- **Feinschliff bei Bedienung und Rückmeldung:** In der Ablage und in den Einstellungen kommst du mit der Tastatur weiter: Pfeiltasten und Entf in Listen, Alt+← (oder die Zurück-Taste der Maus) eine Einstellungsseite zurück, und nach Esc liegt der Fokus wieder dort, wo du herkamst.
- Gelöschtes aus der Ablage lässt sich ein paar Sekunden lang rückgängig machen. Der Verlauf ist nach Tagen gruppiert und zeigt die Uhrzeit. Fertige Downloads wie PDF, Bilder oder Texte öffnest du mit einem Klick auf den Namen.
- Neu laden, Zurück und eine neue Adresse fragen im Gusearch-Design nach, bevor Eingaben auf der Seite verloren gehen. Links und Formulare der Seite selbst zeigen weiter die Windows-Abfrage.
- Behoben: Der Ladebalken beginnt nicht mehr in der runden Ecke der Seite. Außerdem: schmales Filterfeld und falsch sitzende Markierung in der Ablage, verschwindendes Löschen-Symbol in Notizen, „Erneut versuchen“ bei Doppelklick.
- **Eigener PDF-Reader im Notiz-Screen:** ein PDF steht zwischen Notizbuch und Randnotizen. Textstellen markieren und Notizen dazu schreiben geht wie auf Webseiten, auch bei Dateien von der Festplatte. Seite und Zoom werden gemerkt. Drucktasten, Formulare und Zeichnen des bisherigen Viewers liegen hinter „Original“.
- **Bibliothek neu sortiert:** fünf Kategorien nach dem, was ein Teil macht: Knöpfe, Bereiche, Widgets, Links, Aussehen. Statt Schaltern trägt ein benutztes Teil einen Rahmen in der Akzentfarbe und sagt, wo es sitzt. Eigenes legst du mit dem Plus neben der Suche an.
- **Links in neuem Tab schlafen nie:** sie laden sofort und du wechselst direkt hin. Nur mit dem Mausrad (oder Strg+Klick) bleibst du, wo du bist.
- **Runde Ecken nur innen:** abgerundet ist nur noch die Ecke der Seite, die von der Oberfläche umschlossen ist, in jeder Anordnung.
- **Leere Suchleiste:** ohne Text, die Lupe links in der Ecke.

- Seiten, die per Eingabefenster nach etwas fragen (`prompt()`), funktionieren.
- Seiten wie Videokonferenzen oder Karten fragen wieder nach Kamera, Mikrofon und Standort, statt „blockiert“ zu melden.
- Web-Apps können in Dateien speichern. Vorher fragt Gusearch einmal je Website, bis zum Beenden.
- Weniger Speicher im Hintergrund: Ist Gusearch 5 Minuten nicht im Vordergrund, legen sich die Hintergrund-Tabs schlafen. Der offene Tab bleibt wach. Einstellbar unter Tabs → „Im Hintergrund schlafen nach“ (`tabs.background_sleep_minutes`, 0 = aus). Beim Zurückwechseln laden schlafende Tabs neu, nicht abgeschickte Eingaben darin gehen verloren.
- Dunkles Design eine Stufe heller.
- Highlights halten überall Abstand zum Fensterrand: die Leiste ist 40 px hoch.
- Ruhigere Bewegung: nichts hüpft mehr beim Zeigen. Menüs, Seitenleiste, Suchfeld, Tooltips, Tab-Vorschau und Ordner gehen weich statt hart. Die Auswahl in Menüs und Befehlsleiste gleitet.
- Aufgeräumte Leisten: Der Stern sitzt in der Adressleiste, „Vor“ erscheint nur, wenn es etwas gibt, VPN und Werbeblocker nur außerhalb des Normalzustands (sonst im Menü), Spaces sind Punkte neben dem Zahnrad. „Notizen“ und „Neue Notiz“ sind standardmäßig ausgeblendet und über „Layout anpassen“ zurückzuholen. Wer die Leisten selbst angeordnet hat, behält seine Anordnung; „Standard wiederherstellen“ übernimmt die neue.
- Befehlsleiste: Feld und Vorschläge sind eine Karte.
- Claude-Artefakte öffnen sich wieder. Der Schutz vor Fremd-Cookies lässt Dienste desselben Anbieters durch (Claude, ChatGPT, Google, Microsoft, GitHub, Atlassian, Apple). Er ruht auch auf Seiten, für die du den Blocker ausschaltest.
- Bitwarden zeigt wieder Ausfüll-Vorschläge direkt in den Feldern der Seite. Wer sie in Bitwarden abgeschaltet hat, behält das so.
- Elemente verschieben: einfach ziehen (ab 24 Pixeln), ohne Doppelklick.
- Beim Update über den Installer läuft der Deinstaller der alten Version nicht mehr, den Virenscanner gemeldet haben.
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
