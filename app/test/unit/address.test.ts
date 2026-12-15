import { test } from 'node:test'
import assert from 'node:assert/strict'
import { resolveInput, displayUrl, DEFAULT_ENGINE } from '../../src/core/address.ts'

const url = (s: string, up = true) => resolveInput(s, DEFAULT_ENGINE, up)

test('empty input resolves to nothing', () => {
  assert.equal(url('   '), null)
})
test('bare domain gets https', () => {
  assert.deepEqual(url('gustaff.dev'), { kind: 'url', url: 'https://gustaff.dev/' })
  assert.equal(url('example.com/a?b=1')?.url, 'https://example.com/a?b=1')
})
test('http is upgraded, except local hosts', () => {
  assert.equal(url('http://example.com')?.url, 'https://example.com/')
  assert.equal(url('http://localhost:3000/x')?.url, 'http://localhost:3000/x')
  assert.equal(url('http://192.168.1.5')?.url, 'http://192.168.1.5/')
  assert.equal(url('http://example.com', false)?.url, 'http://example.com/')
})
test('localhost, ip and host:port are urls over http', () => {
  assert.equal(url('localhost:5173')?.url, 'http://localhost:5173/')
  assert.equal(url('127.0.0.1:8080/x')?.url, 'http://127.0.0.1:8080/x')
  assert.equal(url('10.0.0.2')?.url, 'http://10.0.0.2/')
})
test('words and sentences search', () => {
  assert.equal(url('wetter wuppertal')?.kind, 'search')
  assert.equal(url('wetter')?.url, 'https://duckduckgo.com/?q=wetter')
  assert.equal(url('a b&c')?.url, 'https://duckduckgo.com/?q=a%20b%26c')
})
test('javascript: and data: are never opened, they become searches', () => {
  assert.equal(url('javascript:alert(1)')?.kind, 'search')
  assert.equal(url('data:text/html,<b>x')?.kind, 'search')
})
test('file and about are allowed', () => {
  assert.equal(url('about:blank')?.url, 'about:blank')
  assert.equal(url('file:///C:/x.html')?.kind, 'url')
})
test('custom engine template, fallback when %s missing', () => {
  assert.equal(resolveInput('x y', 'https://s.example/?q=%s')?.url, 'https://s.example/?q=x%20y')
  assert.equal(resolveInput('x', 'https://broken')?.url, 'https://duckduckgo.com/?q=x')
})
test('displayUrl strips scheme and www', () => {
  assert.equal(displayUrl('https://www.example.org/konfiguration?x=1'), 'example.org/konfiguration?x=1')
  assert.equal(displayUrl('https://example.org/'), 'example.org')
  assert.equal(displayUrl('about:blank'), '')
})

import { isLocal } from '../../src/core/address.ts'
test('isLocal: local http is not flagged, public http is', () => {
  assert.equal(isLocal('http://127.0.0.1:3000/'), true)
  assert.equal(isLocal('http://localhost/'), true)
  assert.equal(isLocal('file:///C:/x.html'), true)
  assert.equal(isLocal('http://example.com/'), false)
})

import { completeInline } from '../../src/core/autocomplete.ts'
import { suggest } from '../../src/core/suggest.ts'
import { History, Bookmarks } from '../../src/core/history.ts'

const NOW = Date.now()
const mk = (urls: string[] = []) => {
  const history = new History()
  urls.forEach((u) => history.add(u, '', NOW))
  return { history, bookmarks: new Bookmarks(), now: NOW }
}

test('inline completion: typed prefix grows to a known site', () => {
  assert.equal(completeInline('appl', mk()), 'apple.com')
  assert.equal(completeInline('wiki', mk()), 'wikipedia.org')
  assert.equal(completeInline('www.goo', mk()), 'www.google.com')
  assert.equal(completeInline('https://git', mk()), 'https://github.com')
})
test('inline completion: own history beats the built-in list', () => {
  const src = mk(['https://appleseed.example/a', 'https://appleseed.example/b'])
  assert.equal(completeInline('appl', src), 'appleseed.example')
})
test('inline completion: frequent history completes a full page from one letter', () => {
  const history = new History()
  for (let i = 0; i < 6; i++) history.add('https://netflix.com/browse', '', NOW)
  history.add('https://netflix.com/', '', NOW)
  const bookmarks = new Bookmarks()
  assert.equal(completeInline('n', { history, bookmarks, now: NOW }), 'netflix.com/browse')
  assert.equal(completeInline('netflix.com/bro', { history, bookmarks, now: NOW }), 'netflix.com/browse')
  const row = suggest('n', { tabs: [], history, bookmarks, engine: DEFAULT_ENGINE, httpsUpgrade: true, now: NOW })[0]
  assert.equal(row?.fill, 'netflix.com/browse')
  assert.equal(row?.url, 'https://netflix.com/browse')
  history.remove('https://netflix.com/browse')
  assert.equal(completeInline('n', { history, bookmarks, now: NOW }), null)
})
test('inline completion: one-letter completion requires a personal match', () => {
  assert.equal(completeInline('n', mk()), null)
  const history = new History()
  history.add('https://netflix.com/browse', '', NOW)
  assert.equal(completeInline('n', { history, bookmarks: new Bookmarks(), now: NOW }), null)
})
test('inline completion: explicit address-bar visits rank above incidental visits', () => {
  const history = new History()
  for (let i = 0; i < 3; i++) history.add('https://netflix.com/browse', '', NOW, true)
  for (let i = 0; i < 5; i++) history.add('https://netflix.com/title', '', NOW)
  assert.equal(completeInline('n', { history, bookmarks: new Bookmarks(), now: NOW }), 'netflix.com/browse')
  assert.equal(history.get('https://netflix.com/browse')?.typedCount, 3)
})
test('inline completion: nothing for words, numbers or finished hosts', () => {
  assert.equal(completeInline('apple pie', mk()), null)
  assert.equal(completeInline('192.168', mk()), null)
  assert.equal(completeInline('apple.com', mk()), null)
  assert.equal(completeInline('zzzzqq', mk()), null)
})
test('suggest: the completed address is the first row, Enter opens it', () => {
  const src = { tabs: [], ...mk(), engine: DEFAULT_ENGINE, httpsUpgrade: true }
  const rows = suggest('appl', src)
  assert.equal(rows[0]?.fill, 'apple.com')
  assert.equal(rows[0]?.url, 'https://apple.com/')
  assert.equal(suggest('appl ', src)[0]?.fill, undefined)
})
