import test from 'node:test'
import assert from 'node:assert/strict'
import { planTidy, tidyText, tidyTotal, type TidyTab } from '../../src/core/tidy.ts'

const H = 3_600_000
const tab = (id: number, url: string, o: Partial<TidyTab> = {}): TidyTab => ({ id, url, pinned: false, active: false, keepAwake: false, audible: false, lastActive: 100 * H, grouped: false, ...o })
const NOW = 100 * H

test('duplicates: the first copy stays, the later ones go; a #fragment is the same page', () => {
  const p = planTidy([tab(1, 'https://a.example/x'), tab(2, 'https://a.example/x#top'), tab(3, 'https://b.example/')], NOW, 0)
  assert.deepEqual(p.duplicates, [2])
})
test('the tab in front and pins are never touched', () => {
  const p = planTidy([tab(2, 'https://a.example/', { active: true }), tab(3, 'https://a.example/', { pinned: true }), tab(4, 'about:blank', { active: true })], NOW, 0)
  assert.deepEqual(p, { duplicates: [], blanks: [], stale: [] })
})
test('when the tab in front is the later copy, the older copy goes', () => {
  const p = planTidy([tab(1, 'https://a.example/'), tab(2, 'https://a.example/', { active: true })], NOW, 0)
  assert.deepEqual(p.duplicates, [1])
})
test('blank tabs go, except the one in front', () => {
  assert.deepEqual(planTidy([tab(1, 'about:blank'), tab(2, 'about:blank', { active: true })], NOW, 0).blanks, [1])
})
test('stale: only old, quiet, ungrouped web tabs; 0 hours switches it off', () => {
  const old = 100 * H - 80 * H
  const tabs = [tab(1, 'https://old.example/', { lastActive: old }), tab(2, 'https://old2.example/', { lastActive: old, keepAwake: true }), tab(3, 'https://old3.example/', { lastActive: old, audible: true }), tab(4, 'https://old4.example/', { lastActive: old, grouped: true }), tab(5, 'https://fresh.example/')]
  assert.deepEqual(planTidy(tabs, NOW, 72).stale, [1])
  assert.deepEqual(planTidy(tabs, NOW, 0).stale, [])
})
test('a duplicate is not listed twice as stale', () => {
  const old = 20 * H
  const p = planTidy([tab(1, 'https://a.example/', { lastActive: old }), tab(2, 'https://a.example/', { lastActive: old })], NOW, 72)
  assert.deepEqual(p.duplicates, [2])
  assert.deepEqual(p.stale, [1])
})
test('text and total', () => {
  assert.equal(tidyText({ duplicates: [], blanks: [], stale: [] }), 'Nichts zum Aufräumen')
  assert.match(tidyText({ duplicates: [1, 2], blanks: [3], stale: [] }), /2 doppelt, 1 leer/)
  assert.equal(tidyTotal({ duplicates: [1], blanks: [2], stale: [3, 4] }), 4)
})
