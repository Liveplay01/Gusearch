import test from 'node:test'
import assert from 'node:assert/strict'
import { closedItems, laterItems, waiting } from '../../src/core/shelf.ts'

const DAY = 86_400_000
test('waiting: today, yesterday, n days', () => {
  assert.equal(waiting(1000, 1000 + 5000), 'heute')
  assert.equal(waiting(0, DAY + 1), 'seit gestern')
  assert.equal(waiting(0, 3 * DAY + 1), 'seit 3 Tagen')
})
test('later: longest waiting first, at most n', () => {
  const read = [{ u: 'https://a.example/', t: 'A', ts: 3 * DAY }, { u: 'https://b.example/', t: '', ts: 1 * DAY }, { u: 'https://c.example/', t: 'C', ts: 2 * DAY }]
  const items = laterItems(read, 4 * DAY, 2)
  assert.deepEqual(items.map((i) => i.url), ['https://b.example/', 'https://c.example/'])
  assert.equal(items[0]!.title, 'b.example') // no title: the address stands in
  assert.equal(items[0]!.note, 'seit 3 Tagen')
})
test('closed: skips open pages, duplicates and non-web addresses', () => {
  const closed = [{ url: 'about:blank', title: '' }, { url: 'https://open.example/', title: 'Open' }, { url: 'https://x.example/', title: 'X' }, { url: 'https://x.example/', title: 'X again' }, { url: 'https://y.example/', title: 'Y' }]
  const items = closedItems(closed, new Set(['https://open.example/']))
  assert.deepEqual(items.map((i) => i.url), ['https://x.example/', 'https://y.example/'])
})
