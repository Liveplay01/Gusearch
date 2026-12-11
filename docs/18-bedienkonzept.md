# 18 – Bedienkonzept: damit klar ist, was was ist

Anlass: Die Oberfläche war für Fremde nicht selbsterklärend. Manche Icons standen für etwas anderes als üblich (Mond für „schläft“, Schloss für „privat“, Buch für sechs verschiedene Dinge), Knöpfe zeigten nur ein Bild, und Einstellungen nutzten Fachwörter („Container“, „Dusk“, „Schnittstellen“, „aufwerten“).

## Was die Forschung sagt

| Befund | Quelle | Folge hier |
|---|---|---|
| Allgemeingültige Icons sind selten. Ein sichtbares Textlabel gehört daneben, nicht erst beim Hovern. | [NN/g, Icon Usability](https://www.nngroup.com/articles/icon-usability/) | Wo Platz ist, steht Text neben dem Icon (Einstellungsmenü, Seiteninfo, Bausteine). Nur bei den fünf Standardsymbolen (zurück, vor, neu laden, Menü, Stern) bleibt das Icon allein. |
| Mit Label sagten Testpersonen in 88 % der Fälle richtig voraus, was ein Tipp bewirkt, ohne Label in 60 %. | [UserTesting, Icon-Studie](https://www.usertesting.com/blog/user-friendly-ui-icons/) | Siehe oben. Tooltips erscheinen nach 350 ms (vorher 600) und sofort bei Tastaturfokus. |
| Das Hamburger-Symbol wird meist als verstecktes Menü gelesen; Inhalte dahinter werden seltener genutzt. | [NN/g, Hamburger-Menü](https://www.nngroup.com/articles/hamburger-menu-icon-recognizability/) | Der Tab-Bereich nutzt kein Drei-Striche-Symbol mehr (war `tabs`), sondern ein Tab-Bild. Das Drei-Punkte-Menü bleibt (bekannt aus Chrome und Edge), sein Name sagt, was darin liegt. |
| Menschen merken sich die **Position** eines Knopfs, nicht sein Bild. Umsortierte Symbolleisten kosten Zeit. | [CXL, Icon-Tests](https://cxl.com/blog/icon-usability-testing/) | Die Standardreihenfolge bleibt stabil; „Layout anpassen“ ist bewusst ein eigener Modus. |
| Bekannte Metaphern (Pfeile für Navigation, Lupe für Suche) funktionieren, weil man sie ständig sieht. Sie in anderer Bedeutung zu verwenden verwirrt. | [Adobe Design](https://adobe.design/ideas/how-to-design-effective-icons-part-1), [Apple HIG, Icons](https://developer.apple.com/design/human-interface-guidelines/icons) | Regel „ein Bild, eine Bedeutung“ (unten), per Test abgesichert. |
| Einstellungen: nur Wichtiges zuerst, Seltenes dahinter; einfache Wörter statt Fachsprache; Zerstörerisches abgesetzt. | [NN/g, Progressive Disclosure](https://www.nngroup.com/articles/progressive-disclosure/), [Uxcel, Settings](https://app.uxcel.com/courses/mobile-design/mobile-settings-745/split-settings-into-basic-and-advanced-9005) | Einstellungen sind in vier Gruppen sortiert, haben ein Suchfeld und einfache Wörter. |

Grenzen: Die 88/60-Zahlen kommen aus einer einzelnen Studie, nicht aus einer Untersuchung von Browsern. Zum Stern als Lesezeichen gibt es nur Hinweise aus Fehlerberichten (Mozilla), keine Studie. Es wurde nicht mit echten Erstnutzern getestet.

## Regeln

1. **Ein Bild, eine Bedeutung.** Kein Bild trägt zwei Bedeutungen, und keine Bedeutung hat zwei Bilder.

   | Bild | Bedeutet | Nicht mehr verwendet für |
   |---|---|---|
   | `moon` | dunkel (Dusk, Farbschema) | „schläft“, „Verlauf löschen“ |
   | `sleep` (z z) | Tab schläft | |
   | `lock` | Verbindung verschlüsselt | „privat“, „Passwörter“ |
   | `private` (Hut und Brille) | privater Tab | |
   | `key` | Passwörter, Schlüssel | |
   | `go` (Pfeil) | weitergehen, Enter | „Link zu irgendeiner Seite“ (jetzt `globe`) |
   | `book` | Dokumentation, Nachschlagen | Lesemodus (`reader`), Import (`download`), Drucken (`print`) |
   | `spaces` (Ebenen) | Spaces | geteilte Ansicht (`split`) |
   | `reload` | neu laden | „Rückgängig“ (`undo`), „Zoom zurücksetzen“ (`zoom-reset`) |

   `test/unit/icons.test.ts` prüft, dass jedes wählbare Icon im Sprite existiert und dass die alten Verwechslungen nicht zurückkehren.
2. **Text vor Bild, wo Platz ist.** Seitenleiste, Einstellungen, Dialoge und Bausteine zeigen Icon und Wort. Nur die Standardsymbole der Leiste oben stehen allein, und ihr Name sagt, was ein Klick bewirkt (der Stern heißt „Lesezeichen setzen“ oder „Lesezeichen entfernen“, je nach Zustand).
3. **Zustand und Handlung trennen.** Das Schloss neben der Adresse zeigt den Zustand (verschlüsselt oder nicht), die Lupe im Adressfeld sagt „hier tippen“. Früher stand das Schloss doppelt.
4. **Jeder Zustand erklärt sich.** Das Symbol am Tab (schläft, Ton, privat, geteilt) hat einen Hinweistext, der auch sagt, was ein Klick tut. In der Seitenleiste steht „3 schlafen · 5 blockiert“ mit Erklärung beim Hovern.
5. **Eingabefeld statt Sonderzeichen-Wissen.** In der Adressleiste sind `>`, `?` und `=` als anklickbare Hinweise sichtbar. Ein Klick trägt das Zeichen ein.
6. **Einfache Wörter, Fachwort in Klammern oder in der Erklärung.** „Cookies von Fremdseiten blockieren“ statt „Drittanbieter-Cookies“, „Verschlüsselte Verbindung bevorzugen“ statt „http zu https aufwerten“, „Eigene Cookies“ statt „Container“, „Seite abdunkeln“ statt „Dusk“.
7. **Einstellungen: gruppieren, suchen.** Browser, Aussehen und Bedienung, Privatsphäre, Mehr. Das Suchfeld oben links zeigt passende Zeilen aus allen Seiten. „Layout anpassen“ liegt unter Aussehen, nicht unter „Erweitert“, weil es eine Hauptfunktion ist.
8. **Neue Icons.** Erst prüfen, ob es für die Handlung eine übliche Darstellung gibt (Material Symbols, Apple SF Symbols, Lucide als Vergleich). Dann in `index.html` zeichnen (24 × 24, Strich 1,5), in die Tabelle oben eintragen, in `ICONS` (`core/blocks.ts`) aufnehmen.

## Offen

- Kein Test mit echten Erstnutzern. Vorschlag: drei Personen, die den Browser nie gesehen haben, bekommen fünf Aufgaben (Lesezeichen setzen, privat surfen, Tab schlafen legen, Seite in der Seitenleiste verschieben, Dunkelmodus) und werden beobachtet; ohne Hinweise.
- Die neuen Icons sind selbst gezeichnet und nicht gegen eine Icon-Bibliothek abgeglichen. Beim Austausch auf eine Bibliothek (zum Beispiel Lucide, ISC-Lizenz) die Namen in der Tabelle behalten.
- Das native Menü (Drei-Punkte-Menü, Rechtsklick) hat keine Icons. Electron unterstützt sie, aber nicht einheitlich auf allen Systemen.
