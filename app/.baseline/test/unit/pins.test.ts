import { test } from 'node:test'
import assert from 'node:assert/strict'
import { importPins, moveFolder, pinTree, placePin, removeFolder, renameFolder } from '../../src/core/pins.ts'
import { emptyWorkspace, parseWorkspace, type Workspace } from '../../src/core/spaces.ts'
import { mergeBookmarks, parseBookmarks } from '../../src/core/importer.ts'

const url = (n: string) => `https://${n}.example/`
const made = (): Workspace => importPins(emptyWorkspace(), 's1', [
  { u: url('a'), t: 'A' }, { u: url('b'), t: 'B', f: ['Arbeit'] }, { u: url('c'), t: 'C', f: ['Arbeit', 'Docs'] }, { u: url('d'), t: 'D' },
]).w
const shape = (w: Workspace) => w.pins.map((p) => [p.title, (p.folder ?? []).join('/'), !!p.essential])
const id = (w: Workspace, title: string) => w.pins.find((p) => p.title === title)!.id

test('imported bookmarks become pins once, folders kept and saved', () => {
  const w = made()
  assert.deepEqual(shape(w), [['A', '', false], ['B', 'Arbeit', false], ['C', 'Arbeit/Docs', false], ['D', '', false]])
  assert.equal(importPins(w, 's1', [{ u: url('b'), t: 'B', f: ['Arbeit'] }]).added, 0)
  assert.deepEqual(parseWorkspace(JSON.parse(JSON.stringify(w))).pins, w.pins)
  assert.deepEqual(pinTree(w.pins).map((n) => ('pin' in n ? n.pin.title : n.name)), ['A', 'Arbeit', 'D'])
})

test('a pin moves into a folder, out again, and to the essentials without its folder', () => {
  let w = made()
  w = placePin(w, id(w, 'D'), { spaceId: 's1', folder: ['Arbeit'], before: id(w, 'B') })!
  assert.deepEqual(shape(w)[1], ['D', 'Arbeit', false])
  w = placePin(w, id(w, 'C'), { essential: true, spaceId: 's1' })!
  assert.deepEqual(shape(w).at(-1), ['C', '', true])
  w = placePin(w, id(w, 'C'), { spaceId: 's1' })!
  assert.deepEqual(shape(w).at(-1), ['C', '', false])
})

test('a folder moves, renames and leaves as a whole, never into itself', () => {
  let w = made()
  assert.equal(moveFolder(w, 's1', ['Arbeit'], ['Arbeit', 'Docs']), w)
  w = moveFolder(w, 's1', ['Arbeit', 'Docs'], [], id(w, 'A'))
  assert.deepEqual(shape(w).slice(0, 2), [['C', 'Docs', false], ['A', '', false]])
  w = renameFolder(w, 's1', ['Arbeit'], 'Docs') // taken: gets a number
  assert.equal(w.pins.find((p) => p.title === 'B')!.folder![0], 'Docs 2')
  assert.deepEqual(removeFolder(w, 's1', ['Docs']).pins.map((p) => p.title), ['A', 'B', 'D'])
})

test('folders are read from both export formats and stay out of the bookmarks', () => {
  const html = '<DL><DT><H3 PERSONAL_TOOLBAR_FOLDER="true">Leiste</H3><DL><DT><H3>Arbeit</H3><DL><DT><A HREF="https://a.example/">A</A></DL><DT><A HREF="https://b.example/">B</A></DL></DL>'
  const json = JSON.stringify({ roots: { bookmark_bar: { type: 'folder', name: 'Leiste', children: [{ type: 'folder', name: 'Arbeit', children: [{ type: 'url', url: 'https://a.example/', name: 'A' }] }] }, other: { type: 'folder', name: 'Other', children: [{ type: 'url', url: 'https://b.example/', name: 'B' }] } } })
  assert.deepEqual(parseBookmarks(html, 1).map((b) => b.f), [['Arbeit'], undefined])
  assert.deepEqual(parseBookmarks(json, 1).map((b) => b.f), [['Arbeit'], ['Weitere Lesezeichen']])
  assert.equal('f' in mergeBookmarks([], parseBookmarks(html, 1)).list[0]!, false)
})
