import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseAccel, matches, label } from '../../src/core/keys.ts'
import { nextActiveAfterClose, shouldSleep } from '../../src/core/tabs.ts'
import { History, Bookmarks } from '../../src/core/history.ts'
import { suggest } from '../../src/core/suggest.ts'
import type { TabInfo } from '../../src/shared/types.ts'

const ev = (key: string, o: Partial<{ ctrl: boolean; shift: boolean; alt: boolean; meta: boolean }> = {}) => ({ key, ctrl: false, shift: false, alt: false, meta: false, ...o })

test('accelerators parse and match', () => {
  assert.deepEqual(parseAccel('Ctrl+Shift+T'), { key: 't', ctrl: true, shift: true, alt: false })
  assert.equal(matches(parseAccel('Ctrl+T')!, ev('t', { ctrl: true })), true)
  assert.equal(matches(parseAccel('Ctrl+T')!, ev('T', { ctrl: true, shift: true })), false)
  assert.equal(matches(parseAccel('Ctrl+T')!, ev('t', { ctrl: true, meta: true })), false)
  assert.equal(parseAccel('Ctrl+')?.key, undefined)
  assert.equal(parseAccel('Ctrl+A+B'), null)
  assert.equal(parseAccel('Ctrl++')?.key, '+')
  assert.equal(parseAccel('Esc')?.key, 'escape')
  assert.equal(label('Ctrl+Shift+T'), 'Strg Umschalt T')
})

test('closing the active tab selects the neighbour that slides in, or the last', () => {
  assert.equal(nextActiveAfterClose([1, 2, 3, 4], 2, 2), 3)
  assert.equal(nextActiveAfterClose([1, 2, 3, 4], 4, 4), 3)
  assert.equal(nextActiveAfterClose([1, 2, 3], 1, 3), 3)
  assert.equal(nextActiveAfterClose([1], 1, 1), null)
})

test('sleep rules', () => {
  const t = { active: false, audible: false, loading: false, lastActive: 0, awake: true }
  assert.equal(shouldSleep(t, 20 * 60_000, 20), true)
  assert.equal(shouldSleep(t, 19 * 60_000, 20), false)
  assert.equal(shouldSleep(t, 99e9, 0), false)
  assert.equal(shouldSleep({ ...t, audible: true }, 99e9, 20), false)
  assert.equal(shouldSleep({ ...t, active: true }, 99e9, 20), false)
  assert.equal(shouldSleep({ ...t, awake: false }, 99e9, 20), false)
})

test('history counts visits, ignores internal urls, ranks by use and recency', () => {
  const h = new History()
  assert.equal(h.add('about:blank', '', 1), null)
  h.add('https://a.example/', 'Alpha Docs', 1000)
  h.add('https://b.example/', 'Beta Docs', 1000)
  h.add('https://b.example/', '', 2000)
  assert.equal(h.all().find((v) => v.u === 'https://b.example/')!.n, 2)
  assert.equal(h.all().find((v) => v.u === 'https://b.example/')!.t, 'Beta Docs')
  assert.deepEqual(h.search('docs', 5, 3000).map((v) => v.u), ['https://b.example/', 'https://a.example/'])
  assert.deepEqual(h.search('docs alpha', 5, 3000).map((v) => v.u), ['https://a.example/'])
  assert.equal(h.search('zzz', 5, 3000).length, 0)
})

test('bookmarks toggle', () => {
  const b = new Bookmarks()
  assert.equal(b.toggle('https://x/', 'X', 1), true)
  assert.equal(b.has('https://x/'), true)
  assert.equal(b.toggle('https://x/', 'X', 2), false)
  assert.equal(b.all().length, 0)
})

const tab = (id: number, title: string, url: string): TabInfo => ({ id, title, url, sleeping: false, audible: false, loading: false })

test('suggest: first row is what Enter does, duplicates collapse, tabs carry their id', () => {
  const history = new History(); const bookmarks = new Bookmarks()
  history.add('https://docs.example.org/', 'Example Docs', 1)
  bookmarks.toggle('https://docs.example.org/', 'Example Docs', 1)
  const src = { tabs: [tab(7, 'Example Docs', 'https://docs.example.org/')], history, bookmarks, engine: 'https://duckduckgo.com/?q=%s', httpsUpgrade: true, now: 2 }
  const rows = suggest('docs', src)
  assert.equal(rows[0]!.kind, 'search')
  assert.equal(rows.find((r) => r.kind === 'tab')!.tabId, 7)
  assert.equal(rows.filter((r) => r.url === 'https://docs.example.org/').length, 2) // tab + bookmark; the history row is a duplicate and dropped
})
