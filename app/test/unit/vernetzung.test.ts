import { test } from 'node:test'
import assert from 'node:assert/strict'
import { addAnchored, cleanArea, cleanNote, clock, emptyNotes, noteTitle, openTasks, pageNotes, parseNotes, putNote, stampPrint, tickTask } from '../../src/core/notes.ts'

const print = 'a'.repeat(32)

test('an area or a moment alone is a note', () => {
  const a = addAnchored(emptyNotes(), 'https://x.test/a.png', 'Bild', { area: [0.1, 0.2, 0.3, 0.4] }, 1000)!
  const t = addAnchored(a.store, 'https://x.test/v', 'Video', { time: 754.6 }, 2000)!
  assert.equal(parseNotes(JSON.parse(JSON.stringify(t.store))).notes.length, 2)
  assert.equal(noteTitle(t.note), '▶ 12:34')
  assert.equal(noteTitle(a.note), 'Bildstelle')
})

test('areas stay inside the picture, nonsense drops out', () => {
  assert.deepEqual(cleanArea([0.9, 0, 0.5, 2]), [0.9, 0, 1 - 0.9, 1])
  assert.equal(cleanArea([0, 0, 0, 1]), undefined)
  assert.equal(cleanArea([0, 0, 'a', 1]), undefined)
  assert.equal(cleanNote({ id: 'n1', text: 'x', time: -3 })!.time, undefined)
  assert.equal(clock(3754), '1:02:34')
})

test('notes follow a copy of their document by fingerprint', () => {
  let s = putNote(emptyNotes(), { id: 'n1', text: 'hallo', url: 'https://x.test/a.pdf' }, 5).store
  assert.equal(pageNotes(s, 'file:///C:/a.pdf', print).length, 0)
  s = stampPrint(s, 'https://x.test/a.pdf', print)
  assert.equal(s.notes[0]!.updated, 5)
  assert.equal(pageNotes(s, 'file:///C:/Downloads/neu.pdf', print).length, 1)
  assert.equal(pageNotes(s, 'file:///C:/other.pdf', 'b'.repeat(32)).length, 0)
  assert.equal(stampPrint(s, 'https://x.test/a.pdf', 'b'.repeat(32)), s)
})

test('open boxes of notes are tasks and can be ticked', () => {
  const s = putNote(emptyNotes(), { id: 'n1', text: 'Plan\n- [ ] Milch\n- [x] Brot\n- [ ] **Eier**' }, 1).store
  const tasks = openTasks(s)
  assert.deepEqual(tasks.map((t) => t.text), ['Milch', 'Eier'])
  const done = tickTask(s, tasks[1]!, 9)
  assert.match(done.notes[0]!.text, /- \[x\] \*\*Eier\*\*/)
  assert.match(done.notes[0]!.text, /- \[ \] Milch/)
  // the note changed since the list was drawn: the task is found again by its words
  const moved = putNote(s, { id: 'n1', text: `Neu\n${s.notes[0]!.text}` }, 2).store
  assert.match(tickTask(moved, tasks[0]!, 9).notes[0]!.text, /- \[x\] Milch/)
})
