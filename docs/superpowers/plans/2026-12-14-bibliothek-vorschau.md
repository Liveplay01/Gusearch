# Bibliothek-Vorschau Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Jeder Eintrag der Bibliothek erklärt sich beim Zeigen mit einer animierten Mini-Vorschau, und die Designfehler der Liste sind behoben.

**Architecture:** Reine Zuordnung Eintrag → Szene, Ort und Text in `core/preview.ts`. `ui/preview.ts` baut einen Mini-Browser; alle Bewegung entsteht, indem ein Attribut `data-after` umgeschaltet wird und CSS-Transitions den Rest tun.

**Tech Stack:** TypeScript, CSS. Keine neue Abhängigkeit.

**Spec:** `docs/superpowers/specs/2026-12-14-bibliothek-widgets-design.md` (nur Teil „Bibliothek“; Widgets bekommen einen eigenen Plan, sobald die Pin-Änderungen committet sind).

## Global Constraints
- Vorhandene Tokens; alle Texte Deutsch und Englisch.
- Karte nach 350 ms, bei Tastaturfokus sofort; `Esc`, Wegzeigen, Scrollen schließen; sie verdeckt ihre Zeile nicht.
- `prefers-reduced-motion` oder `data-fast`: Endbild steht still.
- Fremde, uncommittete Änderungen im Arbeitsverzeichnis nicht anfassen; nichts committen.

## Review Focus
- Eigener oder unbekannter Baustein: zeigt seine Beschreibung, kein Absturz.
- Liste wird neu gezeichnet, während die Karte offen ist (Schalter geklickt): Karte verschwindet, kein verwaistes Intervall.
- Zeile ganz unten: Karte klappt nach oben.
- `Esc` bei offener Karte schließt nur die Karte, nicht die Bibliothek.
- Ziehen einer Zeile: Karte verschwindet.

### Task 1: Zuordnung
**Files:** Create `app/src/core/preview.ts`, `app/test/unit/preview.test.ts`
**Produces:** `previewOf(b: PreviewInput): { scene: Scene; at: At; text: string }` mit `PreviewInput = Pick<BlockInfo, 'id' | 'type' | 'command' | 'slot' | 'description'>`; `SCENES`; `PREVIEW_EN: Record<string, string>`.
- [ ] Test: jedes `PARTS`-Element und jede Datei in `defaults/blocks` hat einen eigenen Text (≠ Beschreibung) mit englischem Gegenstück und eine Szene aus `SCENES`; ein unbekannter Baustein bekommt seine Beschreibung.
- [ ] `node --test test/unit/preview.test.ts` schlägt fehl, dann implementieren, dann grün.

### Task 2: Karte, Mini-Browser, Liste
**Files:** Create `app/src/ui/preview.ts`, `app/src/ui/lib.css`, `app/test/e2e/lib.test.mjs`; Modify `ui/lib.ts`, `ui/lib.html`, `ui/i18n.ts` (nur `...PREVIEW_EN`), `build.mjs` (lib.css kopieren)
**Consumes:** Task 1. **Produces:** `mountPreview(list: HTMLElement, lookup: (id: string) => BlockInfo | undefined): { hide(): void }`
- [ ] e2e: Zeigen auf eine Zeile öffnet `.peek`; Karte überlappt die Zeile nicht; `Esc` schließt nur die Karte; keine Beschreibung ist horizontal abgeschnitten.
- [ ] Implementieren: Karte; „Elemente“ nach Ort gruppiert; Zähler rechts; Beschreibung zweizeilig; „Neuer Baustein“ als `<details>`.
- [ ] Bestehende e2e-Tests, die `#block-new` nutzen, klappen vorher auf.
- [ ] `npm run check`, `lib`, `blocks`, `layout` e2e grün; Screenshots hell und dunkel ansehen.
