# Bibliothek überarbeiten und Widgets für die Startseite

## Ziel
Man soll bei jedem Eintrag der Bibliothek sofort sehen, was er macht, ohne ihn erst einzuschalten. Die Startseite soll mit Widgets nützlich werden.

Heutiger Stand: Beschreibungen werden mit „…“ abgeschnitten, die Elemente stehen in einer Reihenfolge, die man nicht nachvollziehen kann, die Zähler der Kategorien hängen mitten in der Zeile, und für die Startseite gibt es kaum Widgets.

**Nicht-Ziele:** kein Widget-System für fremden Code, keine Konten (Kalender, Mail), keine Video- oder GIF-Dateien, keine freie Größenänderung der Widgets.

**Gescheitert wäre es, wenn** die Erklärung nur den Namen wiederholt, die Vorschau beim Überfliegen der Liste nervt oder ein Widget ohne Zutun Daten nach außen schickt.

## Ansätze für die Erklärung
1. **Animierte Mini-Vorschau in HTML/CSS (gewählt).** Folgt Theme und Akzentfarbe, braucht keine Dateien. Sie ist eine Nachbildung, nicht die echte Oberfläche.
2. Videos oder GIFs: realistisch, aber rund 75 Aufnahmen, größerer Installer, nach jeder Designänderung veraltet.
3. Screenshots: kleiner, ohne Bewegung, veralten genauso.

## Bibliothek

### Vorschau-Karte
- Erscheint nach etwa 350 ms Zeigen auf eine Zeile oder sofort bei Tastaturfokus. `Esc`, Wegzeigen oder Scrollen schließt sie. Zwischen zwei Zeilen wechselt sie ohne neue Wartezeit.
- Liegt im Bibliotheksfenster (360 px breit) über oder unter der Zeile und verdeckt die Zeile selbst nie.
- Inhalt: ein nachgebauter Mini-Browser, darunter ein bis zwei Sätze in Alltagssprache, was passiert und wann man das braucht.
- Die Szene zeigt zwei Dinge: **wo** es sitzt (markierte Stelle) und **was** es tut (kurze Schleife).
- Mit „Animationen reduzieren“ oder `fast_mode` steht das Endbild still.

### Szenen
Wenige Vorlagen statt 75 Einzelstücke: Seite öffnen (Verknüpfungen), Befehl ausführen (Knöpfe, mit je eigener Wirkung für die häufigen wie Lesemodus, geteilte Ansicht, Bild-in-Bild), Wert anzeigen (Info), vorher/nachher (Stil, je Stil-Baustein von Hand), Element an seinem Platz (Elemente), Widget in Miniatur (Widgets). Eigene Bausteine und Erweiterungen bekommen Platz plus ihre Beschreibung.

### Design-Fehler
- Beschreibungen brechen auf zwei Zeilen um statt abzuschneiden.
- „Elemente“ werden nach Ort gruppiert (Leiste oben, Seitenleiste) und dort in ihrer sichtbaren Reihenfolge gelistet.
- Kategoriezeilen: Name links, Zähler und Pfeil zusammen rechts.
- „Neuer Baustein“ wird ein Knopf, der das Feld erst beim Drücken aufklappt, damit die Liste mehr Platz hat.
- Neue Kategorie **Widgets**, steht zuerst und ist aufgeklappt.
- Vor der Umsetzung ein Durchgang mit Screenshots (hell, dunkel, alle vier Ansichten, Filter, leer). Was dabei auffällt, kommt mit in den Plan.

## Widgets
Alle sind Bausteine wie die vorhandenen, ab Werk **aus** und per Ziehen sortierbar. Sie leben nur auf der Startseite. Raster mit zwei Spalten, schmal eine.

| Widget | Zeigt und kann | Daten |
|---|---|---|
| Leseliste | letzte 5, Klick öffnet, abhaken | vorhanden |
| Fokus-Timer | Start, Stopp, Restzeit | vorhanden |
| Bildschirmzeit | heute und die 3 häufigsten Seiten | vorhanden; ist `screen_time` aus, sagt das Widget das |
| Zurückgestellt | was wann wiederkommt | vorhanden |
| Downloads | letzte 5, im Ordner zeigen | vorhanden |
| Markierungen | letzte 3 Textstellen, Klick springt hin | vorhanden |
| Aufgaben | hinzufügen, abhaken, löschen | neu, nur auf diesem Gerät (wie Notiz) |
| Monatskalender | aktueller Monat, blättern | keine |
| Countdown | Titel und Datum, Tage bis dahin | neu, nur auf diesem Gerät |
| Wetter | jetzt und 3 Tage für einen eingetippten Ort | Open-Meteo |

Jedes Widget hat einen Leerzustand mit einem Satz, wie es sich füllt. In privaten Fenstern erscheinen nur Kalender und Countdown, damit dort keine persönlichen Daten stehen.

### Wetter
- Erst wenn das Widget eingeschaltet **und** ein Ort eingetippt ist, geht eine Anfrage raus. Kein Standortzugriff.
- Open-Meteo sieht IP-Adresse und Ort. Das steht im Widget beim Eintippen und in der Vorschau-Karte.
- Abruf im Hauptprozess (die Oberfläche darf nichts aus dem Netz laden), Zwischenspeicher 30 Minuten, Antwort wird geprüft. Ohne Netz: letzter Stand mit Uhrzeit.
- Quellenangabe „Wetterdaten: Open-Meteo“ im Widget (CC BY 4.0).
- Die kostenlose Schnittstelle ist nur für nicht-kommerzielle Nutzung. Wird Gusearch kommerziell, braucht das Wetter einen Vertrag oder eine andere Quelle.

## Rahmen
- Vorhandene Tokens, Abstände und Bausteinformat. Keine neue Abhängigkeit.
- Alle Texte Deutsch und Englisch.
- Tastatur und Screenreader: Vorschau über `aria-describedby`, Widgets mit Überschrift.
- Tests: Unit für Kalenderraster, Countdown und das Lesen der Wetterantwort; e2e für Vorschau-Karte und Widgets auf der Startseite.
- **Reihenfolge:** erst Bibliothek mit Vorschau, dann Widgets. Beides ändert `ui.ts`, `main.ts` und `i18n.ts`, die gerade auch für die angepinnten Tabs umgebaut werden. Start erst, wenn das eingecheckt ist.

## Entscheidungen, die ich getroffen habe
Widgets nur auf der Startseite, ab Werk aus, keine persönlichen Daten in privaten Fenstern, Open-Meteo als Wetterquelle, Vorschau als Karte in der Bibliothek statt in einem eigenen Fenster.
