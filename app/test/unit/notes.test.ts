import { test } from 'node:test'
import assert from 'node:assert/strict'
import { addQuote, emptyNotes, imagesOf, noteTitle, pageNotes, parseNotes, plainLines, putNote, reconcile, removeNote, setFolder, type Note } from '../../src/core/notes.ts'
import { locate } from '../../src/core/anchor.ts'
import { noteIdOf, noteUrl } from '../../src/core/address.ts'

const note = (id: string, text: string, updated = 1, more: Partial<Note> = {}): Note => ({ id, text, ts: 1, updated, ...more })

test('put: creates, updates, and removes a note that became empty', () => {
  let s = putNote(emptyNotes(), { id: 'nabc1', text: 'Milch' }, 10).store
  assert.equal(s.notes[0]!.ts, 10)
  s = putNote(s, { id: 'nabc1', text: 'Milch und Brot' }, 20).store
  assert.deepEqual([s.notes.length, s.notes[0]!.text, s.notes[0]!.ts, s.notes[0]!.updated], [1, 'Milch und Brot', 10, 20])
  assert.equal(putNote(s, { id: 'nabc1', text: '  ' }, 30).store.notes.length, 0)
  assert.equal(putNote(emptyNotes(), { id: 'nabc2', text: '' }, 1).note, null)
})

test('put: a quote keeps a note without text', () => {
  assert.ok(putNote(emptyNotes(), { id: 'nabc1', text: '', quote: 'Hund' }, 1).note)
})

test('put: text changed elsewhere since it was opened survives as a second note', () => {
  const s = { notes: [note('nabc1', 'vom anderen Gerät', 50)] }
  const r = putNote(s, { id: 'nabc1', text: 'mein Text' }, 60, 'alt')
  assert.deepEqual(r.store.notes.map((n) => n.text).sort(), ['mein Text', 'vom anderen Gerät'])
  assert.equal(putNote(s, { id: 'nabc1', text: 'mein Text' }, 60, 'vom anderen Gerät').store.notes.length, 1)
})

test('quotes: stored per page, the same passage once', () => {
  const a = addQuote(emptyNotes(), 'https://e.de/x#top', 'Seite', { quote: ' Der   Hund ' }, 5)!
  assert.deepEqual([a.note.url, a.note.quote, a.note.text], ['https://e.de/x', 'Der Hund', ''])
  assert.equal(addQuote(a.store, 'https://e.de/x', 'Seite', { quote: 'Der Hund' }, 6)!.note.id, a.note.id)
  assert.equal(addQuote(emptyNotes(), 'about:blank', '', { quote: 'abc' }, 1), null)
  const disk = addQuote(emptyNotes(), 'file:///C:/a%20b.pdf#gus-original', 'a b.pdf', { quote: 'abc' }, 1)!
  assert.deepEqual([disk.note.url, disk.note.local], ['file:///C:/a%20b.pdf', true], 'a local file has notes, and they stay here')
  assert.equal(pageNotes(a.store, 'https://e.de/x').length, 1)
  const long = addQuote(emptyNotes(), 'https://e.de/x', 'Seite', { quote: 'wort '.repeat(300) }, 7)!
  assert.equal(long.note.quote!.length, 1499, 'a few paragraphs are kept whole, or only their start would be marked')
  assert.equal(removeNote(a.store, a.note.id).notes.length, 0)
})

test('parse: the old scratchpad, page notes and highlights become notes', () => {
  const s = parseNotes({ scratchpad: 'schnell', pages: { 'https://e.de/x': { note: 'Seite', highlights: [{ id: 'h1', text: 'Zitat', note: 'dazu', ts: 3 }], updated: 9 } } }, 100)
  assert.deepEqual(s.notes.map((n) => [n.text, n.url ?? '', n.quote ?? '']), [['schnell', '', ''], ['Seite', 'https://e.de/x', ''], ['dazu', 'https://e.de/x', 'Zitat']])
  assert.deepEqual(parseNotes(s, 200), s) // the new shape reads back unchanged
  assert.deepEqual(parseNotes(null, 1), emptyNotes())
  const up = parseNotes({ notes: [{ id: '../x', text: 'a' }, { id: 'nabc1', text: '☐ Milch\n☑ Brot', shot: 'nabc1.png' }] }, 1).notes
  assert.deepEqual(up.map((n) => n.text), ['- [ ] Milch\n- [x] Brot\n\n![](gusimg:nabc1.png)'])
})

test('parse: what a test build had in its recycle bin stays gone', () => {
  assert.deepEqual(parseNotes({ notes: [{ id: 'nabc1', text: 'weg', deleted: 5 }, { id: 'nabc2', text: 'da' }] }, 1).notes.map((n) => n.text), ['da'])
})

test('title and preview: Markdown read as a person would, else the quote', () => {
  assert.equal(noteTitle(note('a', '\n![](gusimg:ab.png)\n## **Einkaufen**\nMilch')), 'Einkaufen')
  assert.equal(noteTitle(note('a', '', 1, { quote: 'Zitat' })), 'Zitat')
  assert.deepEqual(plainLines('- [x] [Link](https://e.de) ++u++\n| a | b |\n| --- | --- |\n1. eins'), ['Link u', 'a  b', 'eins'])
})

test('pictures are read from the text', () => {
  assert.deepEqual(imagesOf('a ![](gusimg:n1.png) ![x](https://e.de/y.png) ![](gusimg:../z.png)'), ['n1.png'])
})

test('folder: set, trimmed, cleared', () => {
  let s = { notes: [note('nabc1', 'a', 1)] }
  s = setFolder(s, 'nabc1', '  Arbeit ', 5)
  assert.deepEqual([s.notes[0]!.folder, s.notes[0]!.updated], ['Arbeit', 5])
  assert.equal(setFolder(s, 'nabc1', '', 6).notes[0]!.folder, undefined)
})

test('reconcile: typing during a sync pass is never overwritten', () => {
  const before = [note('a1aa', 'alt', 1), note('b1bb', 'b', 1)]
  const current = [note('a1aa', 'getippt', 5), note('b1bb', 'b', 1), note('c1cc', 'neu', 6)]
  const synced = [note('a1aa', 'remote', 4), note('b1bb', 'b remote', 4)]
  const out = reconcile(before, current, synced)
  assert.deepEqual(out.map((n) => n.text).sort(), ['b remote', 'getippt', 'neu', 'remote'])
})

test('anchor: found across line breaks, the context picks the right occurrence', () => {
  const full = 'Der Hund bellt.Die Katze sagt: der Hund  schläft.'
  const at = (q: string, p = '', s = '') => { const r = locate(full, q, p, s); return r && full.slice(r[0], r[1]) }
  assert.equal(at('bellt. Die Katze'), 'bellt.Die Katze')
  assert.deepEqual(locate(full, 'Hund', 'sagt: der ', ' schläft'), [35, 39])
  assert.deepEqual(locate(full, 'Hund', 'Der ', ' bellt'), [4, 8])
  assert.equal(at('Maus'), null)
  assert.equal(at('  '), null)
})

test('note tab address', () => {
  assert.equal(noteIdOf(noteUrl('nabc1')), 'nabc1')
  assert.equal(noteIdOf('gusearch://settings'), null)
  assert.equal(noteIdOf('https://note/x'), null)
})
