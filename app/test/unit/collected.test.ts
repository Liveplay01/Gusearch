import test from 'node:test'
import assert from 'node:assert/strict'
import { collected, collectedMarkdown, searchCollected } from '../../src/core/collected.ts'
import { suggest } from '../../src/core/suggest.ts'
import type { NotesStore } from '../../src/core/notes.ts'
import { History, Bookmarks } from '../../src/core/history.ts'

const notes: NotesStore = {
  notes: [
    { id: 'n-a', text: 'Merken: Frist im Mai', url: 'https://example.org/a', ts: 300, updated: 300 },
    { id: 'h1', text: '', quote: 'Der Hund bellt laut', url: 'https://example.org/a', ts: 200, updated: 200 },
    { id: 'h2', text: 'siehe Tierheim', quote: 'Katze', url: 'https://example.org/b', ts: 100, updated: 100 },
  ],
}
const read = [{ u: 'https://news.example/x', t: 'Langer Artikel', ts: 250 }]

test('collected: newest first, notes + highlights + reading list', () => {
  const rows = collected(notes, read)
  assert.deepEqual(rows.map((r) => r.kind), ['note', 'read', 'highlight', 'highlight'])
  assert.equal(rows[0]!.text, 'Merken: Frist im Mai')
})

test('searchCollected: every word must match; empty query finds nothing', () => {
  const rows = collected(notes, read)
  assert.equal(searchCollected(rows, ['hund']).length, 1)
  assert.equal(searchCollected(rows, ['tierheim', 'katze']).length, 1)
  assert.equal(searchCollected(rows, ['hund', 'katze']).length, 0)
  assert.equal(searchCollected(rows, []).length, 0)
})

test('markdown: quotes under the page link, reading list at the end', () => {
  const md = collectedMarkdown(collected(notes, read, (u) => (u.endsWith('/a') ? 'Seite A' : '')))
  assert.match(md, /## \[Seite A\]\(https:\/\/example\.org\/a\)/)
  assert.match(md, /> Der Hund bellt laut/)
  assert.match(md, /## Leseliste\n\n- \[Langer Artikel\]\(https:\/\/news\.example\/x\)/)
})

test('command bar: a kept highlight shows up as a "note" row, in ? mode too', () => {
  const src = { tabs: [], history: new History(), bookmarks: new Bookmarks(), engine: 'https://d.example/?q=%s', httpsUpgrade: true, collected: collected(notes, read), now: 1 }
  assert.ok(suggest('hund', src).some((r) => r.kind === 'note' && r.snippet?.includes('Hund')))
  assert.ok(suggest('? tierheim', src).some((r) => r.kind === 'note'))
})

test('command bar: a finished download is found by name and opens its folder', () => {
  const src = { tabs: [], history: new History(), bookmarks: new Bookmarks(), engine: 'https://d.example/?q=%s', httpsUpgrade: true, downloads: [{ name: 'bericht-2026.pdf', path: 'C:/Users/x/Downloads/bericht-2026.pdf', ts: 1 }], now: 1 }
  const row = suggest('bericht', src).find((r) => r.url.startsWith('dl:'))
  assert.equal(row?.title, 'bericht-2026.pdf')
  assert.equal(row?.kind, 'command')
  assert.ok(suggest('xyz', src).every((r) => !r.url.startsWith('dl:')))
})
