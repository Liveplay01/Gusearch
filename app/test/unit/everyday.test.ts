import { test } from 'node:test'
import assert from 'node:assert/strict'
import { urlsFromArgv } from '../../src/core/launch.ts'
import { classifyScheme, schemeName } from '../../src/core/protocols.ts'
import { archiveUrl, incrementUrl, isThirdParty, parentUrl, rootUrl, siteOf, textFragmentUrl, wrapUrl } from '../../src/core/urltools.ts'
import { addRead, parseReadLater, removeRead } from '../../src/core/readlater.ts'
import { History, Bookmarks } from '../../src/core/history.ts'
import { suggest } from '../../src/core/suggest.ts'
import { loadConfig } from '../../src/core/config.ts'
import { ALL_COMMANDS } from '../../src/core/commands.ts'
import { ACTIONS, ALIASES } from '../../src/core/actions.ts'
import { resolveInput } from '../../src/core/address.ts'

test('argv: web links and absolute document paths open, flags and relative paths do not', () => {
  const got = urlsFromArgv(['--flag', 'https://a.org/x', 'C:\\docs\\a.html', 'notes.txt', 'rel\\b.pdf', 'C:\\docs\\x.exe'], () => true)
  assert.equal(got.length, 2)
  assert.equal(got[0], 'https://a.org/x')
  assert.ok(got[1]!.startsWith('file:///C:/docs/a.html'))
  assert.deepEqual(urlsFromArgv(['C:\\gone.html'], () => false), [])
})

test('protocols: web, internal, ask, blocked', () => {
  assert.equal(classifyScheme('https://a.org'), 'web')
  assert.equal(classifyScheme('about:blank'), 'internal')
  assert.equal(classifyScheme('zoommtg://x'), 'ask')
  assert.equal(classifyScheme('javascript:alert(1)'), 'blocked')
  assert.equal(classifyScheme('ms-msdt:/id'), 'blocked')
  assert.equal(classifyScheme('no scheme'), 'blocked')
  assert.equal(schemeName('Steam://run/1'), 'steam')
})

test('urltools: parent, root, increment, fragment, wrappers', () => {
  assert.equal(parentUrl('https://a.org/x/y/z?q=1#h'), 'https://a.org/x/y/')
  assert.equal(parentUrl('https://a.org/x/y/'), 'https://a.org/x/')
  assert.equal(parentUrl('https://a.org/x'), 'https://a.org/')
  assert.equal(parentUrl('https://a.org/'), null)
  assert.equal(rootUrl('https://a.org/x?y'), 'https://a.org/')
  assert.equal(incrementUrl('https://a.org/page/7', 1), 'https://a.org/page/8')
  assert.equal(incrementUrl('https://a.org/img009.jpg', 1), 'https://a.org/img010.jpg')
  assert.equal(incrementUrl('https://a.org/p/0', -1), null)
  assert.equal(incrementUrl('https://a.org/?page=3', 1), 'https://a.org/?page=4')
  assert.equal(incrementUrl('https://a.org/about', 1), null)
  assert.equal(textFragmentUrl('https://a.org/x#old', 'hello  world-x'), 'https://a.org/x#:~:text=hello%20world%2Dx')
  assert.match(textFragmentUrl('https://a.org/', Array.from({ length: 20 }, (_, i) => 'w' + i).join(' '))!, /text=w0%20w1%20w2%20w3,w16%20w17%20w18%20w19$/)
  assert.equal(wrapUrl('https://t.example/?u=%s', 'https://a.org/?x=1'), 'https://t.example/?u=https%3A%2F%2Fa.org%2F%3Fx%3D1')
  assert.equal(archiveUrl('https://a.org/'), 'https://web.archive.org/web/https://a.org/')
  assert.equal(archiveUrl('about:blank'), null)
})

test('third party: site of a host, request vs page', () => {
  assert.equal(siteOf('www.news.example.com'), 'example.com')
  assert.equal(siteOf('a.b.example.co.uk'), 'example.co.uk')
  assert.equal(siteOf('127.0.0.1'), '127.0.0.1')
  assert.equal(isThirdParty('https://cdn.example.com/a.js', 'https://www.example.com/'), false)
  assert.equal(isThirdParty('https://tracker.net/p', 'https://www.example.com/'), true)
  assert.equal(isThirdParty('https://tracker.net/p', 'chrome-extension://x/'), false)
  assert.equal(isThirdParty('https://tracker.net/p', ''), false)
})

test('reading list: newest first, no duplicates, junk dropped', () => {
  let l = addRead([], 'https://a.org/', 'A', 1)
  l = addRead(l, 'https://b.org/', 'B', 2)
  l = addRead(l, 'https://a.org/', 'A2', 3)
  assert.deepEqual(l.map((x) => x.t), ['A2', 'B'])
  assert.deepEqual(removeRead(l, 'https://a.org/').map((x) => x.u), ['https://b.org/'])
  assert.deepEqual(addRead([], 'javascript:1', 'x', 1), [])
  assert.equal(parseReadLater([{ u: 'https://a.org/', t: 't', ts: 1 }, { u: 'x' }, null]).length, 1)
  assert.deepEqual(parseReadLater('nope'), [])
})

test('history: forget by time and by site', () => {
  const h = new History()
  h.add('https://a.org/1', 'a', 1000)
  h.add('https://www.a.org/2', 'a', 5000)
  h.add('https://sub.a.org/3', 'a', 9000)
  h.add('https://b.org/', 'b', 9000)
  assert.equal(h.removeSince(9000), 2)
  assert.equal(h.removeHost('a.org'), 2)
  assert.equal(h.all().length, 0)
})

test('command bar: "+" lists the reading list, "%" lists tabs by memory', () => {
  const tab = (id: number, title: string, sleeping = false) => ({ id, url: `https://t${id}.org/`, title, sleeping, audible: false, loading: false, spaceId: 's', priv: false })
  const src = {
    tabs: [tab(1, 'Small'), tab(2, 'Big'), tab(3, 'Asleep', true)], history: new History(), bookmarks: new Bookmarks(), engine: 'https://d.example/?q=%s', httpsUpgrade: true, now: 0,
    readLater: [{ u: 'https://r.org/a', t: 'Read me', ts: 1 }], memory: { 1: 80, 2: 400 },
  }
  assert.deepEqual(suggest('+ read', src).map((r) => r.url), ['read:https://r.org/a'])
  const mem = suggest('% ', src)
  assert.equal(mem[0]!.title, 'Big')
  assert.equal(mem[0]!.url, 'sleep:2')
  assert.equal(mem.find((r) => r.title === 'Asleep')!.url, 'memory:3')
})

test('config: new keys have safe defaults and reject bad values', () => {
  const d = loadConfig('').config
  assert.deepEqual([d.privacy.send_gpc, d.privacy.block_third_party_cookies, d.privacy.clear_on_exit, d.web.spellcheck, d.downloads.dir, d.downloads.ask, d.tabs.home], [true, false, false, '', '', false, ''])
  const r = loadConfig('[web]\nspellcheck = "de, en-US"\n[downloads]\ndir = "D:\\\\Dl"\n[tabs]\nhome = "https://a.org"\n[search]\ntranslate = "https://t.example/?u=%s"')
  assert.equal(r.issues.length, 0)
  assert.equal(r.config.web.spellcheck, 'de, en-US')
  const bad = loadConfig('[web]\nspellcheck = "1234"\n[tabs]\nhome = "javascript:1"\n[search]\ntranslate = "https://t.example/"')
  assert.equal(bad.issues.length, 3)
})

test('every action is a palette command (the old 12-row limit hid the later ones) and aliases point at real actions', () => {
  for (const a of Object.keys(ACTIONS)) assert.ok(ALL_COMMANDS.some((c) => c.id === a && c.action), a)
  for (const [, a] of ALIASES) assert.ok(a in ACTIONS, a)
  assert.equal(resolveInput('view-source:https://a.org/')?.url, 'view-source:https://a.org/')
})
