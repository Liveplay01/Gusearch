import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseAccel, matches, label } from '../../src/core/keys.ts'
import { nextActiveAfterClose, overflowToSleep, shouldSleep } from '../../src/core/tabs.ts'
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

test('awake cap sleeps the least recently used idle tabs and never the protected ones', () => {
  const t = (id: number, lastActive: number, keep = false) => ({ id, lastActive, keep })
  assert.deepEqual(overflowToSleep([t(1, 5), t(2, 1), t(3, 9)], 3), [])
  assert.deepEqual(overflowToSleep([t(1, 5), t(2, 1), t(3, 9)], 0), [], '0 = no cap')
  assert.deepEqual(overflowToSleep([t(1, 5), t(2, 1), t(3, 9)], 2), [2])
  assert.deepEqual(overflowToSleep([t(1, 5), t(2, 1), t(3, 9, true)], 1), [2, 1])
  assert.deepEqual(overflowToSleep([t(1, 5, true), t(2, 1, true), t(3, 9, true)], 1), [], 'protected tabs may exceed the cap')
})

test('history.get returns the stored visit without copying the list', () => {
  const h = new History()
  h.add('https://a.test/', 'A', 1)
  assert.equal(h.get('https://a.test/')?.t, 'A')
  assert.equal(h.get('https://b.test/'), undefined)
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

const tab = (id: number, title: string, url: string): TabInfo => ({ id, title, url, sleeping: false, audible: false, loading: false, spaceId: 's1', priv: false })

test('suggest: first row is what Enter does, duplicates collapse, tabs carry their id', () => {
  const history = new History(); const bookmarks = new Bookmarks()
  history.add('https://docs.example.org/', 'Example Docs', 1)
  bookmarks.toggle('https://docs.example.org/', 'Example Docs', 1)
  const src = { tabs: [tab(7, 'Example Docs', 'https://docs.example.org/')], history, bookmarks, engine: 'https://duckduckgo.com/?q=%s', httpsUpgrade: true, now: 2 }
  const rows = suggest('example docs', src)
  assert.equal(rows[0]!.kind, 'search')
  assert.equal(rows.find((r) => r.kind === 'tab')!.tabId, 7)
  assert.equal(rows.filter((r) => r.url === 'https://docs.example.org/').length, 2) // tab + bookmark; the history row is a duplicate and dropped
})

import { parseExtensionId, storeExtension } from '../../src/core/extid.ts'
test('extension id parsing', () => {
  const id = 'nngceckbapebfimnlniiiahkandclblb'
  assert.equal(parseExtensionId(id), id)
  assert.equal(parseExtensionId(`https://chromewebstore.google.com/detail/bitwarden-password-manager/${id}`), id)
  assert.equal(parseExtensionId(`https://chromewebstore.google.com/detail/x/${id}?hl=de`), id)
  assert.equal(parseExtensionId('not an id'), null)
  assert.equal(parseExtensionId(id + 'x'), null)
})

import { rulesFor, validateSite } from '../../src/core/sites.ts'
import { fromEvent } from '../../src/core/keys.ts'
import { loadConfig } from '../../src/core/config.ts'

test('site rules: subdomains match, order decides zoom, css adds up', () => {
  const rules = [{ match: 'example.com', zoom_percent: 120, css: 'a{}' }, { match: '*.docs.example.com', zoom_percent: 90, css: 'b{}' }]
  assert.deepEqual(rulesFor('https://example.com/x', rules), { zoom: 120, css: 'a{}', dark: false })
  assert.deepEqual(rulesFor('https://www.docs.example.com/', rules), { zoom: 90, css: 'a{}\nb{}', dark: false })
  assert.deepEqual(rulesFor('https://notexample.com/', rules), { zoom: undefined, css: '', dark: false })
  assert.deepEqual(rulesFor('about:blank', rules), { zoom: undefined, css: '', dark: false })
})
test('site rule validation', () => {
  assert.ok(validateSite({ match: 'example.com', zoom_percent: 150, js: false, ua: 'mobile' }).rule)
  assert.match(validateSite({ match: 'nodomain' }).error!, /Domain/)
  assert.match(validateSite({ match: 'a.de', zoom_percent: 5 }).error!, /zoom/)
  assert.match(validateSite({ match: 'a.de', bogus: 'x' }).error!, /Unbekannt/)
})
test('config: [[sites]] load, bad entries reported, theme_css name checked', () => {
  const r = loadConfig('[[sites]]\nmatch = "a.de"\nzoom_percent = 110\n[[sites]]\nmatch = "bad"\n[appearance]\ntheme_css = "../x"')
  assert.equal(r.config.sites.length, 1)
  assert.equal(r.issues.filter((i) => i.level === 'error').length, 2)
})
test('shortcut capture builds accelerators and refuses bare letters', () => {
  const e = (key: string, o = {}) => ({ key, ctrlKey: false, shiftKey: false, altKey: false, metaKey: false, ...o })
  assert.equal(fromEvent(e('t', { ctrlKey: true, shiftKey: true })), 'Ctrl+Shift+T')
  assert.equal(fromEvent(e('ArrowLeft', { altKey: true })), 'Alt+ArrowLeft')
  assert.equal(fromEvent(e('F5')), 'F5')
  assert.equal(fromEvent(e('a')), null)
  assert.equal(fromEvent(e('Control', { ctrlKey: true })), null)
  assert.equal(parseAccel(fromEvent(e('t', { ctrlKey: true }))!)?.key, 't')
})
test('site rules accept local addresses', () => {
  assert.ok(validateSite({ match: '127.0.0.1' }).rule)
  assert.ok(validateSite({ match: 'localhost' }).rule)
})
test('a tab marked keep-awake never sleeps', () => {
  const t = { active: false, audible: false, loading: false, lastActive: 0, awake: true, keepAwake: true }
  assert.equal(shouldSleep(t, 99e9, 20), false)
})

test('storeExtension: only a Web Store detail page offers an install', () => {
  const id = 'nngceckbapebfimnlniiiahkandclblb'
  assert.equal(storeExtension(`https://chromewebstore.google.com/detail/bitwarden-password-manage/${id}?hl=de`), id)
  assert.equal(storeExtension(`https://chrome.google.com/webstore/detail/${id}`), id)
  assert.equal(storeExtension('https://chromewebstore.google.com/category/extensions'), null)
  assert.equal(storeExtension(`https://evil.example/detail/x/${id}`), null)
})

test('copied note text keeps its list markers', async () => {
  const { parse, plainText } = await import('../../src/core/richtext.ts')
  assert.equal(plainText(parse('# Liste\n- **a**\n  - b\n1. c\n2. d\n- [x] e')), 'Liste\n• a\n  • b\n1. c\n2. d\n[x] e')
})
