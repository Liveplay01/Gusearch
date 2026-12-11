import { test } from 'node:test'
import assert from 'node:assert/strict'
import { foldAll, foldAllPrepared, prepare, prepareQuery, words } from '../../src/core/fold.ts'
import { History } from '../../src/core/history.ts'

const texts = ['Aufräumen Tipps https://x.de/a', 'Café Crème https://cafe.fr/', 'Straße in Köln https://strasse.de', 'plain ascii page https://example.com/path', 'Über uns https://ueber.de', 'MIXED Case Title https://Example.org']
const queries = ['aufraeumen', 'aufraumen', 'cafe', 'creme', 'strasse', 'strasse koeln', 'koln', 'uber', 'ueber', 'PLAIN page', 'example', 'zzz', 'mixed case', 'ss', 'ae']

test('foldAllPrepared answers exactly like foldAll', () => {
  for (const t of texts) for (const q of queries) assert.equal(foldAllPrepared(prepare(t), prepareQuery(words(q))), foldAll(t, words(q)), `${t} / ${q}`)
})

test('history search sees a title that changed after the first search', () => {
  const h = new History()
  h.add('https://example.com/a', 'Alt', 1000)
  assert.equal(h.search('neu', 5, 2000).length, 0)
  h.setTitle('https://example.com/a', 'Neu')
  assert.equal(h.search('neu', 5, 2000).length, 1)
  h.add('https://example.com/a', 'Brandneu', 3000)
  assert.equal(h.search('brandneu', 5, 4000).length, 1)
  assert.equal(h.search('alt', 5, 4000).length, 0)
})
