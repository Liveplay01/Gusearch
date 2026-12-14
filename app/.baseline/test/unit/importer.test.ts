import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseBookmarks, mergeBookmarks } from '../../src/core/importer.ts'

test('chrome json: nested folders, only web urls', () => {
  const j = JSON.stringify({ roots: { bookmark_bar: { children: [{ type: 'url', url: 'https://a.example/', name: 'A' }, { type: 'folder', children: [{ type: 'url', url: 'https://b.example/', name: 'B' }, { type: 'url', url: 'javascript:alert(1)', name: 'x' }] }] }, other: { children: [] } } })
  assert.deepEqual(parseBookmarks(j, 5).map((b) => b.u), ['https://a.example/', 'https://b.example/'])
})
test('netscape html: entities decoded, tags in titles stripped, non-web dropped', () => {
  const h = '<DL><DT><A HREF="https://a.example/?x=1&amp;y=2" ADD_DATE="1">Tom &amp; <b>Jerry</b></A><DT><A HREF="place:sort=8">x</A><DT><a href="http://old.example/">Old</a></DL>'
  const r = parseBookmarks(h, 5)
  assert.deepEqual(r.map((b) => [b.u, b.t]), [['https://a.example/?x=1&y=2', 'Tom & Jerry'], ['http://old.example/', 'Old']])
})
test('merge keeps existing, adds only new, no duplicates inside the import', () => {
  const m = mergeBookmarks([{ u: 'https://a/', t: 'A', ts: 1 }], [{ u: 'https://a/', t: 'x', ts: 2 }, { u: 'https://b/', t: 'B', ts: 2 }, { u: 'https://b/', t: 'B2', ts: 2 }])
  assert.equal(m.added, 1)
  assert.equal(m.list[0]!.t, 'A')
})
test('broken json throws instead of importing nothing silently', () => {
  assert.throws(() => parseBookmarks('{ nope', 1))
})
