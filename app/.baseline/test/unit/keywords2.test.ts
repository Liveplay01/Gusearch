import test from 'node:test'
import assert from 'node:assert/strict'
import { exactKeyword, suggestKey, templateFromOpenSearch } from '../../src/core/keywords.ts'
import { suggest } from '../../src/core/suggest.ts'
import { History, Bookmarks } from '../../src/core/history.ts'

const kws = [{ key: 'yt', url: 'https://www.youtube.com/results?search_query=%s' }]

test('exactKeyword: the whole input, not a keyword search', () => {
  assert.equal(exactKeyword('yt', kws)?.key, 'yt')
  assert.equal(exactKeyword(' YT ', kws)?.key, 'yt')
  assert.equal(exactKeyword('yt cats', kws), null)
  assert.equal(exactKeyword('', kws), null)
})
test('suggestKey: short, not taken, valid', () => {
  assert.equal(suggestKey('www.youtube.com', []), 'yo')
  assert.equal(suggestKey('www.youtube.com', [{ key: 'yo', url: 'https://x/%s' }]), 'you')
  assert.match(suggestKey('de.wikipedia.org', []), /^[a-z0-9]{2,12}$/)
  assert.equal(suggestKey('...', []), 'suche'.slice(0, 2))
})
test('OpenSearch template: {searchTerms} becomes %s, optional parameters go, http is refused', () => {
  assert.equal(templateFromOpenSearch('https://example.org/s?q={searchTerms}'), 'https://example.org/s?q=%s')
  assert.equal(templateFromOpenSearch('https://example.org/s?q={searchTerms}&page={startPage?}'), 'https://example.org/s?q=%s&page=')
  assert.equal(templateFromOpenSearch('http://example.org/s?q={searchTerms}'), null)
  assert.equal(templateFromOpenSearch('https://example.org/'), null)
})
test('command bar: a keyword alone offers "Tab: hier suchen"', () => {
  const rows = suggest('yt', { tabs: [], history: new History(), bookmarks: new Bookmarks(), engine: 'https://d.example/?q=%s', httpsUpgrade: true, keywords: kws, now: 1 })
  assert.ok(rows.some((r) => r.snippet?.startsWith('Tab: hier suchen')))
})
