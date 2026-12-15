# 28 – Wie Programme und Browser schneller werden (Recherche, Stand 2026-12-15)

Auftrag: „der schnellste und optimierteste Browser" werden. Dieses Dokument sammelt, **wie** andere Programme und Browser schneller werden, prüft jeden Hebel an unserem eigenen gemessenen Profil und sagt, was daraus folgt. Es ist keine Wunschliste, sondern eine Rangfolge mit Zahlen, Risiken und Abgrenzung.

Regel bleibt wie in [Dokument 16](16-performance.md): Änderungen ohne messbaren Gewinn werden zurückgenommen. Und: nichts davon darf Bedienung, Funktionen oder DRM kosten.

## 1. Die sieben Stellschrauben

Aus der Recherche (Electron-Performance-Leitfaden, Chromium-Blog zu Tab-Drosselung und Freezing, V8-Code-Caching, Node-Compile-Cache, Speedometer 3) bleiben sieben wiederkehrende Prinzipien. Jedes große Programm, das schnell wirkt, macht vor allem diese sieben Dinge — nicht hundert kleine.

### 1.1 So früh wie möglich ein Pixel

Der Eindruck „schnell" entsteht beim ersten sichtbaren Bild, nicht beim Ende des Ladens. Deshalb optimieren Browser den Weg dorthin: so wenig Arbeit wie möglich vor dem ersten Frame, alles andere danach. Chrome legt zum Beispiel den Browser-Prozess schon beim Überfahren des Taskleisten-Symbols an (Prelaunch), damit der Klick auf eine bereits laufende Maschine trifft.

Der Weg zum ersten Pixel hat bei Electron drei Abschnitte, die **parallel** laufen und von denen der langsamste den Takt vorgibt:

1. Hauptprozess: Electron starten, `main.js` auswerten, Fenster anlegen.
2. Renderer: HTML, CSS, Skript lesen und auswerten, Layout, erster Frame.
3. GPU-Prozess: Grafikkontext anlegen (D3D11/ANGLE auf Windows).

**Wo wir stehen:** Abschnitt 3 ist bei uns der langsamste (siehe 3.2). Das ist der wichtigste Befund dieses Dokuments.

### 1.2 Arbeit klein halten, die niemand sieht

Alles, was beim Start gebaut wird, aber erst viel später gebraucht wird, ist verlorene Zeit: Dialoge, Einstellungsseiten, Seiteneffekte von Bibliotheken. Große Anwendungen laden deshalb in Stufen („Lazy Init") und verschieben Nebenarbeit in Leerlaufzeiten (`requestIdleCallback`).

**Wo wir stehen:** 1280 der 1891 DOM-Knoten der Shell gehören zu Seiten, die beim Start niemand sieht. Das ist der einzige echte Kandidat in dieser Kategorie — mit einer gemessenen Obergrenze (siehe 4, A4).

### 1.3 Nicht zweimal rechnen

Programme werden schneller, wenn sie Ergebnisse aufheben: V8 legt kompilierten Bytecode als „Code-Cache" auf die Platte (Chrome tut das für jede besuchte Seite), Node bietet seit 22.8 `module.enableCompileCache()` mit rund 10 % schnellerem Start für CLIs, Windows und die GPU-Treiber halten eigene Shader-Caches.

**Wo wir stehen:** Der Code-Cache für `ui.js` greift bereits (warmes Profil: ~130 ms schneller als kalt, siehe 3.3). Für den Hauptprozess ist der Node-Compile-Cache noch nicht gesetzt (A5).

### 1.4 Im Leerlauf nichts tun

Der zweite Teil von „schnell" ist Ruhe: keine Timer, die im Kreis laufen, keine Animation ohne Ende, kein Polling, wo ein Ereignis reicht. Chromium selbst drosselt Hintergrund-Timer auf etwa einen Lauf pro Minute und friert seit Chrome 133 rechenintensive Hintergrund-Tabs ein — aber nur bei aktivem Energiesparmodus.

**Wo wir stehen:** 0,3 % eines Kerns, 5 Prozesse, keine Ports, keine Kindprozesse, Timer kosten 0,02 s pro Minute. Das Kapitel ist zu (Runde 8 in Dokument 16).

### 1.5 Speicher ist Geschwindigkeit

Ein Tab, der im Speicher steht, kostet Strom und Startzeit beim System. Browser schlafen lassen (Discard) oder einfrieren (Freeze) ist der Standardweg; der Preis ist ein Neuladen beim Zurückkehren.

**Wo wir stehen:** Schlafende Tabs beim Start (nur der aktive Tab bekommt einen Renderer), Schlafen nach Zeit, Verlauf im Speicher begrenzt. Freeze bringt uns nichts, weil Chromium es an den Energiesparmodus koppelt.

### 1.6 Netz: weniger fragen, früher fragen

Weniger Verbindungen sind schneller als schnelle Verbindungen. Danach kommt: die richtige Verbindung früh aufbauen (Preconnect), Antworten wiederverwenden (Cache), Listen selbst mitbringen statt bei jedem Start zu holen.

**Wo wir stehen:** vier Ziele im gesamten Leerlauf, alle erklärt (Dokument 04). Eine Ausnahme bleibt bewusst: Filterlisten werden alle zwei Tage voll geladen.

### 1.7 Messen statt fühlen

Speedometer 3 misst die Reaktionszeit echter Web-Anwendungen (JS, DOM, CSS, Layout, Paint) und ist der Außenmaßstab für „fühlt sich schnell an". Für Startzeit gilt: mehrere Läufe, **Median**, kaltes *und* warmes Profil getrennt, und immer die Gegenprobe „Variante ohne die Änderung".

**Wo wir stehen:** Speedometer 3 haben wir noch nicht laufen lassen (A9). Unsere Startmessungen unten erfüllen die übrigen Regeln.

## 2. Wie gemessen wurde

Alles auf diesem Rechner (i7-11700K, RTX 3070 Ti, Windows 11), App aus `dist/`, Testprofil, Startseite `about:blank`, DRM aus, Update- und Listen-Abruf aus, damit kein Netz die Zahlen verzerrt.

- Startkette im Hauptprozess: die bestehenden `GUS_TRACE`-Marken.
- Erster Frame und Aufteilung: Chromium-eigene Zeitmessung (`performance.getEntriesByType('paint')`) und das CDP-`Performance`-Domain (Skript-, Style-, Layout-Dauer).
- GPU: CDP `SystemInfo.getInfo` (`auxAttributes.initializationTime`) und die gemeldete Renderer-Kennung.
- Gegenproben: Shell ohne `ui.js`, Shell ohne CSS, beides ohne, leere eingefärbte Seite als Sockel, Start mit `--disable-gpu`, Fenster von Anfang an sichtbar.
- Je Variante 2 bis 6 Kaltstarts mit frischem Profil, dazu 3 Starts mit wiederverwendetem Profil.

## 3. Unser gemessenes Profil

### 3.1 Startkette im Hauptprozess (ms ab Prozessstart)

| Marke | Zeit |
|---|---|
| `main-eval` (unser Code beginnt) | 133 |
| `ready` | 195 |
| `data` (Daten geladen) | 208 |
| `blocker` (Werbefilter bereit) | 263 |
| `blocker+ext` (Erweiterungen bereit) | 294 |
| `ui-load-start` | 353 |
| `window-shown` | 365 |
| `ui-loaded` | 757 |
| `ready-to-show` (erster fertiger Frame) | 1060 |

Das Fenster ist also **rund 700 ms vor dem ersten Frame sichtbar** — in der Fensterfarbe des Themes. Das war der Ausgangspunkt der Untersuchung („leeres Fenster beim Start").

### 3.2 Wohin die Zeit bis zum ersten Frame geht

Erster Frame, Renderer-eigene Zeit (ab Navigationsbeginn), Median aus 6 Läufen mit frischem Profil: **~730 ms**. Aufteilung bis dahin laut CDP:

| Posten | Dauer |
|---|---|
| Skript-Ausführung (`ui.js`) | 10–21 ms |
| Style-Berechnung | 19–28 ms |
| Layout | 15–37 ms |
| alle Aufgaben zusammen | 116–181 ms |

Der Haupt-Thread arbeitet also nur **~150 ms** — der Rest ist Warten. Die Gegenprobe zeigt worauf:

| Variante | Erster Frame | Delta zur Shell |
|---|---|---|
| Shell wie ausgeliefert | 716–752 ms | — |
| Shell **ohne `ui.js`** | 564–580 ms | −160 ms |
| Shell **ohne CSS** | 672–680 ms | −55 ms |
| Shell ohne `ui.js` **und** ohne CSS | 628–652 ms | −85 ms |
| **leere eingefärbte Seite** (kein Inhalt, kein Skript, kein CSS) | 520–620 ms | −160 ms |
| Shell mit `--disable-gpu` | **240 ms** | −490 ms |
| leere Seite mit `--disable-gpu` | **176 ms** | −550 ms |

Der Sockel ist der Beweis: Selbst eine Seite, die **nur eine Hintergrundfarbe** hat, braucht 520–620 ms bis zum ersten Pixel. Und mit abgeschalteter GPU fällt dieser Sockel auf 176 ms. Die Ursache steht in der GPU-Auskunft von Chromium:

```
glRenderer: ANGLE (NVIDIA, NVIDIA GeForce RTX 3070 Ti (0x00002482) Direct3D11 vs_5_0 ps_5_0, D3D11-32.0.16.2147)
initializationTime: 0,47–0,50 s   (6 Läufe, kalt und warm gleich)
```

**Die Initialisierung des GPU-Prozesses kostet auf diesem Rechner rund eine halbe Sekunde.** Sie läuft parallel zum Seitenaufbau, und weil der Seitenaufbau ohnehin nur ~150 ms braucht, bestimmt sie den ersten Frame.

### 3.3 Kaltes gegen wiederverwendetes Profil

| Profil | Erster Frame |
|---|---|
| frisch (3 Läufe) | 724 / 732 / 736 ms |
| schon benutzt (2. und 3. Start) | 572 / 600 ms |

Der Unterschied (~130 ms) ist der Code- und Platten-Cache des Profils. Für den Nutzer heißt das: **der zweite Start ist deutlich schneller als der allererste** — und unsere Kaltstart-Zahlen sind der ungünstigste Fall.

### 3.4 Was am Fenster-Zeitpunkt hängt — und was nicht

Die naheliegende Vermutung war: „Das Fenster kommt zu früh, wir sehen 700 ms lang nichts." Die Messung sagt etwas anderes:

- Fenster von Anfang an sichtbar (`show: true` statt `show: false` + `w.show()`): erster Frame 716–744 ms statt 728–732 ms. **Kein Unterschied.**
- Fenster erst bei `ready-to-show` zeigen: der erste Frame bleibt, wo er ist — er kommt nur später beim Nutzer an.

Der leere Moment ist damit kein Zeitpunkt-Problem, sondern ein GPU-Problem. Und er ist kleiner, als er aussieht: sichtbar ab 365 ms, Inhalt ab ~730 ms (kalt) bzw. ~590 ms (warm), also 220–370 ms Fensterfarbe.

### 3.5 Größe der Shell

| Posten | Wert |
|---|---|
| DOM-Knoten gesamt | 1891 |
| davon statisch in `index.html` (ohne `ui.js`) | 1416 |
| davon in Einstellungen und Unterseiten | 1280 |
| `ui.js` | 383 KB (nicht minifiziert) |
| CSS (5 Dateien, davon `shell.css` 126 KB) | 148 KB |
| `index.html` | 83 KB |
| JS-Heap der Shell | 10 MB |

### 3.6 Laufzeit und Netz (aus Runde 8, hier nur als Einordnung)

5 Prozesse, ~233 MB privat, 0,3 % eines Kerns im Leerlauf, GPU-Prozess 120 MB, keine lauschenden Ports, keine Kindprozesse, 4 Netzziele (DRM-Modul, Update-Prüfung, `wpad`, gewählte Suchmaschine). Details und der DRM-Schalter stehen in [Dokument 16](16-performance.md) und [Dokument 04](04-ziele-und-architektur.md).

## 4. Was daraus folgt (Rangfolge)

| # | Hebel | Messung | Erwarteter Gewinn | Risiko | Status |
|---|---|---|---|---|---|
| **A1** | GPU-Initialisierung | 0,49 s von 0,73 s Startzeit; mit `--disable-gpu` nur 0,24 s | Der einzige große Posten | Siehe A2 — Abschalten kostet Video, Scrollen, DRM | **verstanden, nicht angefasst** |
| **A2** | GPU-Weg prüfen (`--disable-gpu-compositing`, Treiber, zweiter Rechner) | 740 → 540 ms mit abgeschaltetem GPU-Compositing | 0,2 s Startzeit | Verlust bei Video, Scrollen, Netflix; widerspricht „DRM bleibt an" | **offen, nur als Messung** |
| **A3** | Fenster später zeigen | `show: true` ändert nichts, `ready-to-show` verschiebt nur | 0 | App wirkt beim Start später „da" | **verworfen (gemessen)** |
| **A4** | Einstellungs-DOM erst bei Bedarf bauen | 1280 von 1891 Knoten; Style+Layout kosten zusammen 34–65 ms | **≤ 50 ms** Startzeit; auf warmen Profilen weniger | Mittlerer Umbau an der Shell; Bruchgefahr bei allen Tests, die Einstellungen prüfen | **offen, aber unattraktiv** (schon in Runde 7 so eingeordnet — die Zahl bestätigt es) |
| **A5** | Node-Compile-Cache für den Hauptprozess | `main-eval` 133 ms; Node nennt ~10 % | **~10–15 ms** | Braucht einen Bootstrap vor dem App-Bündel; Electron 45 hat Node 22 (API vorhanden) | **offen, billig zu prüfen** |
| **A6** | `dist/` bündeln (asar) | 1,2 MB `main.js` + Shell-Dateien lose auf der Platte | klein, ungemessen | Verpackung/Updates müssen mitspielen | **offen, Priorität niedrig** |
| **A7** | UI-Bündel minifizieren | In Runde 7 gemessen: 289 gegen 299 ms Shell-Laden | 0 | Stacktraces werden schlechter | **verworfen (gemessen)** |
| **A8** | Timer seltener laufen lassen | 0,02 s pro Minute | ~0,02 s/min | Neue Zustandslogik im Schlaf-Mechanismus | **verworfen (gemessen)** |
| **A9** | Speedometer 3 als Außenmaß | noch nicht gemessen | Erkenntnis, kein Gewinn | Keins (misst nur) | **offen, empfohlen** |

### Die drei Sätze, auf die es hinausläuft

1. **Der Start ist GPU-gebunden, nicht UI-gebunden.** Jede weitere Arbeit an HTML, CSS oder Bündelgröße kann höchstens ~50–160 ms gewinnen — und nur, wenn wir fast die gesamte Shell-Arbeit aus dem Start herausschieben. Die 160 ms aus „ohne `ui.js`" sind die absolute Obergrenze, nicht der erwartete Gewinn.
2. **Der Leerlauf ist fertig.** 0,3 % eines Kerns, fünf Prozesse, vier Netzziele, keine Dienste. Hier gibt es nichts mehr zu holen, was der Nutzer spüren würde.
3. **Was bleibt, ist die GPU-Frage** — und die ist eine Messfrage am Gerät, keine Codeänderung.

## 5. Was wir bewusst nicht tun

- **Keine Benchmark-Optimierung.** Nichts wird gebaut, damit eine Zahl in Speedometer besser aussieht, wenn der Nutzer es nicht merkt.
- **Keine Funktion für Millisekunden.** Kein späterer Fensteraufbau, keine fehlenden Einstellungsseiten, kein abgeschaltetes GPU-Compositing, wenn es Video, Scrollen oder DRM kostet.
- **DRM bleibt Standard an.** Ein schnellerer Start, der Netflix bricht, ist kein Gewinn.
- **Keine neuen Dienste.** Kein Prelaunch-Dienst, kein Hintergrundprozess, kein Telemetrie-Endpunkt.
- **Keine Zahlen ohne Gegenprobe.** Jede Zahl in diesem Dokument hat eine Variante ohne die Änderung, meist mehrere Läufe.

## 6. Offene Experimente mit Messplan

Jeweils: Hypothese → Messung → Abbruchkriterium.

1. **E1 Node-Compile-Cache (A5).** Hypothese: `main-eval` sinkt um 10–15 ms. Messung: 4 Kaltstarts mit und ohne, Median der `GUS_TRACE`-Marken. Abbruch, wenn der Median-Unterschied unter 10 ms liegt.
2. **E2 GPU-Startzeit einordnen (A1).** Hypothese: 0,49 s sind für diese Maschine typisch (Treiber/ANGLE), nicht unser Fehler. Messung: dieselbe `SystemInfo`-Abfrage mit Chrome 158 und mit einem Minimal-Electron auf demselben Rechner; zusätzlich auf dem Intel-Chip (iGPU statt RTX). Abbruch: keiner — das ist eine Erkenntnisfrage, keine Änderung.
3. **E3 GPU-Compositing (A2).** Hypothese: `--disable-gpu-compositing` halbiert die Startzeit, kostet aber Bildrate beim Scrollen und bei Video. Messung: Startzeit, dann Scroll-Bildraten und ein Netflix-Test mit DRM an. Ergebnis ist vermutlich „nicht übernehmen" — aber dann mit Zahl.
4. **E4 Einstellungs-DOM (A4).** Nur wenn E2 zeigt, dass die GPU-Init auf Nutzerrechnern klein ist. Sonst ist die Obergrenze von 50 ms den Umbau nicht wert.
5. **E5 Außenmaß (A9).** Speedometer 3 in Gusearch und in Chrome, gleicher Rechner, je 3 Läufe, Median; dazu Startzeit und Speicher im gleichen Lauf. Das ist die einzige Zahl, die „schnellster Browser" überhaupt belegbar macht.

## 7. Quellen

- Electron, *Performance* (Best Practices): https://www.electronjs.org/docs/latest/tutorial/performance
- Chromium Blog, *Tab throttling and more performance improvements in Chrome M87* (2020): https://blog.chromium.org/2020/11/tab-throttling-and-more-performance.html
- Chrome for Developers, *Freezing on Energy Saver* (2025): https://developer.chrome.com/blog/freezing-on-energy-saver
- V8, *Code caching for JavaScript developers*: https://v8.dev/blog/code-caching-for-devs
- Node.js, *Modules: `node:module`* (`module.enableCompileCache()`): https://nodejs.org/api/module.html
- BrowserBench, *Speedometer 3*: https://browserbench.org/Speedometer3.0/
