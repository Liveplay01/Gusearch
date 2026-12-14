import { test } from 'node:test'
import assert from 'node:assert/strict'
import { History, Bookmarks } from '../../src/core/history.ts'
import { suggest, EMPTY_HISTORY_ROWS } from '../../src/core/suggest.ts'

const src = (h: History) => ({ tabs: [], history: h, bookmarks: new Bookmarks(), engine: 'https://duckduckgo.com/?q=%s', httpsUpgrade: true, now: 1_000_000 })

test('opening the command bar with nothing typed lists the latest visits, newest first', () => {
  const h = new History()
  for (let i = 0; i < 12; i++) h.add(`https://site${i}.example/`, `Seite ${i}`, 1000 + i)
  const rows = suggest('', src(h)).filter((r) => r.kind === 'history')
  assert.equal(rows.length, EMPTY_HISTORY_ROWS)
  assert.equal(rows[0]!.url, 'https://site11.example/')
})

test('a forgotten visit is gone from the empty bar and from search', () => {
  const h = new History()
  h.add('https://a.example/', 'Alpha', 10)
  h.add('https://b.example/', 'Beta', 20)
  h.remove('https://b.example/')
  assert.deepEqual(suggest('', src(h)).filter((r) => r.kind === 'history').map((r) => r.url), ['https://a.example/'])
  assert.equal(suggest('beta', src(h)).some((r) => r.kind === 'history'), false)
})
