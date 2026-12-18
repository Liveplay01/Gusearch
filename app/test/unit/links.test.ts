import { test } from 'node:test'
import assert from 'node:assert/strict'
import { collected } from '../../src/core/collected.ts'
import { Bookmarks, History } from '../../src/core/history.ts'
import { suggest } from '../../src/core/suggest.ts'
import type { TabInfo } from '../../src/shared/types.ts'

const base = { tabs: [] as TabInfo[], history: new History(), bookmarks: new Bookmarks(), engine: 'https://s.example/?q=%s', httpsUpgrade: true, now: 1 }

test('a kept note of a page is found with its id, a note of its own opens as before', () => {
  const rows = collected({ notes: [{ id: 'n1', text: 'Segel', url: 'https://a.example/', ts: 1, updated: 1 }, { id: 'n2', text: 'Segel frei', ts: 1, updated: 1 }] }, [])
  const hits = suggest('segel', { ...base, collected: rows }).filter((r) => r.kind === 'note')
  assert.deepEqual(hits.map((r) => r.noteId).sort(), ['n1', undefined])
})

test('a pinned page is found while it is closed, an open one only as its tab', () => {
  const pins = [{ id: 'p1', url: 'https://hafen.example/', title: 'Hafen' }]
  assert.equal(suggest('hafen', { ...base, pins }).find((r) => r.pinId)?.pinId, 'p1')
  const open = [{ id: 7, url: 'https://hafen.example/', title: 'Hafen', pinId: 'p1' } as TabInfo]
  assert.equal(suggest('hafen', { ...base, pins, tabs: open }).some((r) => r.pinId), false)
})
