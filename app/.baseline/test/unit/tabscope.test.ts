import { test } from 'node:test'
import assert from 'node:assert/strict'
import { suggest, duplicateTabIds } from '../../src/core/suggest.ts'
import { History, Bookmarks } from '../../src/core/history.ts'
import type { TabInfo } from '../../src/shared/types.ts'

const tab = (id: number, url: string, extra: Partial<TabInfo> = {}): TabInfo => ({ id, url, title: `T${id}`, sleeping: false, audible: false, loading: false, spaceId: 's', priv: false, ...extra })
const tabs = [
  tab(1, 'https://a.test/x', { audible: true }),
  tab(2, 'https://b.test/', { sleeping: true }),
  tab(3, 'https://a.test/x#frag'),
  tab(4, 'https://c.test/', { sleeping: true, audible: false }),
  tab(5, 'https://B.test'),
]
const run = (q: string) => suggest(q, { tabs, history: new History(), bookmarks: new Bookmarks(), engine: 'https://e.test/?q=%s', httpsUpgrade: true, now: 0 }).map((r) => r.tabId)

test('@laut: only tabs that play sound', () => assert.deepEqual(run('@laut'), [1]))
test('@schlaf: only sleeping tabs, extra words narrow further', () => {
  assert.deepEqual(run('@schlaf'), [2, 4])
  assert.deepEqual(run('@schlaf c.test'), [4])
})
test('@doppelt: same page twice, fragment/slash/case ignored', () => {
  assert.deepEqual(run('@doppelt'), [1, 2, 3, 5])
  assert.deepEqual([...duplicateTabIds(tabs)].sort(), [1, 2, 3, 5])
})
test('internal pages are never duplicates', () => assert.equal(duplicateTabIds([tab(1, 'about:blank'), tab(2, 'about:blank')]).size, 0))
test('no scope word: normal search over all tabs', () => assert.deepEqual(run('@t'), [1, 2, 3, 4, 5]))
