import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parse, parseInline, serialize, serializeInline } from '../../src/core/richtext.ts'

test('every kind of line survives a round trip', () => {
  const md = [
    '# Titel', '## Kapitel', 'Ein **fetter**, *schräger*, ++unterstrichener++ und ~~alter~~ Text mit `code`.', '',
    '- [ ] offen', '- [x] erledigt', '- Punkt', '  - Unterpunkt', '1. eins', '1. zwei', '> Zitat',
    '```', 'const a = 1 * 2', '```', '| a | b |', '| --- | --- |', '| 1 | **2** |', '![](gusimg:n1.png)', '[Seite](https://e.de/x)',
  ].join('\n')
  assert.equal(serialize(parse(md)), md)
})

test('plain text of older notes is left alone', () => {
  for (const s of ['2 * 3 * 4', 'C:\\Users\\leo', 'a_b_c', 'Preis: 5 €\n\nMorgen', 'snake*case']) assert.equal(serialize(parse(s)).replaceAll('\\*', '*'), s)
  assert.deepEqual(parseInline('2 * 3 * 4'), [{ text: '2 * 3 * 4' }])
})

test('typed marker characters stay characters', () => {
  for (const text of ['**nicht fett**', '# keine Überschrift', '- kein Punkt', '> kein Zitat', '1. keine Liste', '| keine Tabelle', 'a ~~b~~ ++c++ `d` [e](f)']) {
    const md = serialize([{ type: 'p', runs: [{ text }] }])
    assert.deepEqual(parse(md), [{ type: 'p', runs: [{ text }] }], md)
  }
})

test('marks: spaces stay outside, neighbours share them', () => {
  assert.equal(serializeInline([{ text: 'a', b: true }, { text: ' b ', b: true, i: true }, { text: 'c' }]), '**a *b*** c')
  assert.equal(serializeInline([{ text: 'x ' }, { text: ' fett ', b: true }, { text: 'y' }]), 'x  **fett** y')
})

test('bare addresses become links without changing the text', () => {
  assert.deepEqual(parseInline('siehe https://e.de/a_b.'), [{ text: 'siehe ' }, { text: 'https://e.de/a_b', href: 'https://e.de/a_b' }, { text: '.' }])
  assert.equal(serialize(parse('siehe https://e.de/a_b.')), 'siehe https://e.de/a_b.')
  assert.deepEqual(parseInline('[x](javascript:alert(1))').some((r) => r.href), false)
})
