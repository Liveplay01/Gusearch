# 25 – Farb- und Sprachregeln

Eine Farbe oder ein Wort bedeutet überall dasselbe. Wer etwas Neues baut, schlägt hier nach und erfindet keine eigene Bedeutung. Fehlt ein Fall, wird er zuerst hier ergänzt, dann gebaut.

Die Farbwerte stehen in `app/src/ui/tokens.css`, ihre Bedeutung steht hier.

## Farbrollen

| Signal | Bedeutung | Beispiele |
|---|---|---|
| **Akzent, bewegt** (Balken, Streifen, Puls) | **Laden.** Alles, was gerade läuft und noch nicht fertig ist: Seite laden, Download, Update laden, VPN laden und verbinden | Ladebalken unter der Leiste, Download-Balken im Toast, Update-Balken, VPN-Knopf pulsiert beim Verbinden |
| **Akzent, dauerhaft** | **An / aktiv.** Eine Funktion läuft oder ist eingeschaltet | Schalter an, VPN verbunden, Werbeblocker an, Stern gesetzt, Tab spielt Ton, Tab ist privat oder geteilt, Tab ist wach (Punkt am angepinnten Tab), Space ist isoliert |
| **Tinte** (`--text` auf `--surface`/`--soft`) | **Ausgewählt / aktuell.** Welches von mehreren Dingen gilt gerade. Kein Zustand, sondern eine Position | aktiver Tab, Segment, Chip, Farbfeld, aktiver Space, offene Einstellungsseite, Schritt im Assistenten |
| **Gedämpft** (`--text-subtle`, `--text-muted`) | **Aus / ruhend / Nebensache** | VPN aus, schlafender Tab, leere Seite, Hinweistexte, Speicherangabe im Tab-Vorschaufenster |
| **`--success`** (Grün) | **Geprüft und gut.** Ein Ergebnis, kein laufender Vorgang | Verbindung sicher |
| **`--destructive`** (Rot) | **Fehler oder Gefahr.** Etwas ist schiefgegangen oder nicht rückgängig zu machen | unsichere Verbindung, VPN-Fehler, Fehlertext, „Wirklich löschen?“, Schließen-Knopf beim Überfahren |
| **Akzent als Identität** | **Wer oder wo du bist.** Die Farbe selbst ist der Inhalt, kein Zustand | Logo, Space- und Profilfarbe, Seitenleistentönung, Farbfelder |

### Folgeregeln

1. **Bewegung gehört dem Laden.** Bewegt sich etwas in Akzent, lädt es. Ein ruhender Akzent bedeutet nie „lädt“, ein laufender nie „an“.
2. **Eine Laden-Farbe.** Kein zweiter Ton für Warten, Verbinden oder Installieren (der frühere Bernstein `--busy` ist entfernt). Laden mit bekanntem Fortschritt ist ein Balken, ohne bekannten Fortschritt ein laufender Streifen oder Puls.
3. **Download ist Laden.** Download, Update und VPN-Download benutzen dieselbe Balkenfarbe und dasselbe Bauteil (`.prog-bar`, Toast: `.toast-bar`) wie das Laden einer Seite.
4. **An ist Akzent, auch beim Schalter.** Ein „Schalter“ ist ein runder Knopf mit dem Symbol der Funktion (`ui/switches.ts`). Ist er an, ist er mit Akzent gefüllt, so wie das VPN-Symbol, wenn es verbunden ist. Aus ist grau (`--soft`). Daneben steht immer „an“ oder „aus“.
5. **Auswahl ist Tinte.** Segmente, Chips, Farbfelder, Tabs, Spaces: Auswahl bleibt schwarz/weiß. Ein Segment ist kein Schalter und wird nie orange.
6. **Akzent nie als Schmuck.** Ein dauerhafter Akzent ohne Zustandsbedeutung (außer Identität) ist ein Fehler. Zahlen, Zwischenüberschriften, Rahmen und Hover bleiben neutral. Ausnahme Notizen: der **Doppelstrich** (zwei dünne Akzentlinien, `.ff`, auf der Seite die doppelte Unterstreichung) ist Identität und heißt „stammt von einer Webseite“. Er steht nur an zitierten Stellen. Ausnahme Bibliothek: dort zeigt ein Akzent-Rahmen „wird benutzt“ (statt eines Schalters), immer zusammen mit einem Wort für den Ort und `aria-pressed`.
7. **Rot nur für Fehler und Gefahr.** Nie für „aus“, nie für Hervorhebung.
8. **Keine Farbe allein.** Jeder Zustand hat zusätzlich Form, Text oder `aria-*`/`data-state` (Zustand, Fortschritt, Beschriftung). Der Akzent ist wählbar und darf kein Pflichtsignal sein.
9. **Keine festen Farbwerte.** Nur Tokens aus `tokens.css`. Erlaubt sind nur Vorschau-Farben (Farbfelder, Farbrad) und Texte auf Hintergrundbildern.
10. **Weniger Bewegung.** Jede laufende Animation hat einen `prefers-reduced-motion`- und einen Schnellmodus-Ersatz: ein stehender Balken statt eines laufenden (siehe `[data-fast] .loadbar`).

## Sprache

Die Oberfläche kann in Deutsch oder Englisch angezeigt werden. Die Auswahl steht in den Einstellungen unter **Sprache** und wird im Profil gespeichert; neue UI-Texte kommen in `app/src/ui/i18n.ts` dazu. Webseiten bleiben unverändert, solange „Seiten automatisch übersetzen“ nicht eingeschaltet ist. Wenn es an ist, werden Seiten mit anderer oder fehlender `lang`-Angabe an Google Translate geschickt. Die Option ist standardmäßig aus; die Seitenadresse wird dabei an Google übermittelt. „Seite übersetzen“ bleibt zusätzlich als manueller Befehl verfügbar.

| Fall | Wort | Beispiel |
|---|---|---|
| Etwas läuft | **Lädt** … Für Seiten, Downloads, Updates und VPN gleich. Kein „herunterladen“, kein „holen“, kein „Download läuft“ | „Lädt: datei.zip“, „Lädt … 42 %“, „Tor wird einmalig geladen … 42 %“ |
| Etwas ist fertig | **Geladen** / **Gespeichert** (nur wenn der Nutzer es selbst abgelegt hat) | „Geladen: datei.zip“ |
| Verbindung wird aufgebaut | **Verbindet** … | „Verbindet … 80 %“ |
| Verbindung steht | **Verbunden** | |
| Schalter | **an / aus**, in der Beschriftung als Zustand plus Folge: „Werbeblocker an. Klick schaltet ihn aus“ | |
| Suche läuft | **Suche** … | „Suche …“ |
| Fehler | Was passiert ist, dann was man tun kann. Keine Ausrufezeichen, keine Entschuldigung | „Tor-Download fehlgeschlagen (HTTP 404)“ |
| Prozent | Mit Leerzeichen und nach „…“: `42 %`, nie `42%` | |
| Auslassung | „…“ als ein Zeichen, mit Leerzeichen davor | „Lädt …“ |
| Nomen für die Ablage | **Downloads** bleibt der Name der Liste und des Ordners. Das Verb dazu ist „Laden“ | |
| Seite neu laden | **Neu laden** / **Laden abbrechen** | |

Ton: kurz und direkt. Leere Zustände dürfen witzig sein, Fehler und Sicherheitswarnungen nie (siehe `PRODUCT.md`).

## Bauteile

| Bauteil | Datei | Rolle |
|---|---|---|
| `.loadbar` | `shell.css` | Seite lädt, Streifen läuft, Abschluss mit Sweep |
| `.prog-bar` | `shell.css` | Fortschritt mit bekannter Prozentzahl in Einstellungen (Update, VPN) |
| `.toast-bar` | `shell.css` | Download-Fortschritt im Toast und in der Download-Liste |
| `.dl-ring` | `shell.css` | Ring um den Download-Knopf, füllt sich mit dem Fortschritt |
| `.card-float` | `shell.css`, `ui/cards.ts` | weiße Karte, die in die Seite hängt: Hinweis, Berechtigungsfrage, Download-Liste |
| `.switch[aria-checked]` | `shell.css` | an = Akzent |
| `.vpn-btn[data-state]` | `shell.css` | `on` Akzent, `connecting`/`installing` Akzent pulsiert, `error` rot, sonst gedämpft. Gilt auch für den Werbeblocker |
| `.tab[data-state]` | `shell.css` | `audio`, `private`, `split` Akzent, `sleeping` gedämpft |
| `.pin[data-awake]` | `shell.css` | wacher Tab, Akzentpunkt |

Neue Anzeigen für Laden oder An/Aus nehmen eines dieser Bauteile oder folgen seinem Muster.

## Prüfliste für neue Oberfläche

- [ ] Ist etwas in Akzent, sagt die Tabelle oben, warum (lädt, an/aktiv oder Identität)?
- [ ] Bewegt es sich, lädt es auch wirklich?
- [ ] Wird Laden mit der Balkenfarbe gezeigt, nicht mit einer neuen Farbe?
- [ ] Ist „ausgewählt“ Tinte und „an“ Akzent?
- [ ] Steht der Zustand auch als Text oder `aria-*` da?
- [ ] Gibt es einen Ersatz für `prefers-reduced-motion` und `[data-fast]`?
- [ ] Texte nach der Sprachtabelle: „Lädt“, `42 %`, „…“?

## Stand der Prüfung (2026-12-12)

Geändert:

- Download-Balken im Toast war Tinte, ist jetzt Akzent (Laden).
- Schalter „an“ war Tinte, ist jetzt Akzent (an).
- VPN laden/verbinden war Bernstein (`--busy`), ist jetzt Akzent und pulsiert. Der Bernstein ist entfernt. Beim Laden zeigt die VPN-Zeile in den Einstellungen einen Balken mit Prozent.
- Speicherangabe im Tab-Vorschaufenster war Akzent ohne Zustand, ist jetzt gedämpft.
- `.upd-bar` heißt jetzt `.prog-bar`, weil es nicht nur für Updates gilt.
- `.w-msg.bad` nutzte eine nicht vorhandene Variable `--danger`, jetzt `--destructive`.
- Texte: „Lädt von Google herunter …“ wird „Lädt von Google …“, „Lädt 42%“ wird „Lädt … 42 %“.

Bewusst unverändert:

- Ladebalken der Seite, Update-Balken, Stern, Ton-, Privat- und Geteilt-Symbole, wacher Tab, VPN und Werbeblocker an: folgten der Regel schon.
- Tab-Atmen (`data-loading`): Bewegung ohne Farbe, trägt das Laden im Hintergrund-Tab.
- Profilpunkt, Space-Farbe, Logo, Tönung: Identität.

Offen (liegt außerhalb der Oberfläche, nur Text):

- `main/vpn.ts` meldet „Tor-Download fehlgeschlagen“ und „Tor-Download ist beschädigt“. Nach der Sprachtabelle wäre „Tor laden fehlgeschlagen“ gemeint.
- `main/main.ts` nennt „Zur Download-Seite“. Das ist ein Linkname und bleibt.
