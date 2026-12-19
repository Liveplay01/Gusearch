import { test } from 'node:test'
import assert from 'node:assert/strict'
import { urlsFromArgv } from '../../src/core/launch.ts'
import { classifyScheme, schemeName } from '../../src/core/protocols.ts'
import { archiveUrl, incrementUrl, isThirdParty, parentUrl, rootUrl, shouldTranslatePage, siteOf, textFragmentUrl, translatedPageUrl, wrapUrl } from '../../src/core/urltools.ts'
import { addRead, parseReadLater, removeRead } from '../../src/core/readlater.ts'
import { History, Bookmarks } from '../../src/core/history.ts'
import { suggest } from '../../src/core/suggest.ts'
import { readFileSync } from 'node:fs'
import { loadConfig, savedLanguage, withLanguage } from '../../src/core/config.ts'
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
  assert.equal(translatedPageUrl('https://translate.google.com/translate?sl=auto&tl=de&u=%s', 'https://a.org/', 'en'), 'https://translate.google.com/translate?sl=auto&tl=en&u=https%3A%2F%2Fa.org%2F')
  assert.equal(shouldTranslatePage('de-DE', 'en'), true)
  assert.equal(shouldTranslatePage('en-US', 'en'), false)
  assert.equal(shouldTranslatePage('', 'de'), true)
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
  // same owner: claude.ai shows artifacts in a claudeusercontent.com frame
  assert.equal(isThirdParty('https://www.claudeusercontent.com/artifact/x', 'https://claude.ai/artifact/x'), false)
  assert.equal(isThirdParty('https://www.claudeusercontent.com/artifact/x', 'https://evil.com/'), true)
  assert.equal(isThirdParty('https://www.youtube.com/embed/x', 'https://claude.ai/'), true)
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
  assert.deepEqual([d.appearance.language, d.search.auto_translate], ['de', false])
  assert.deepEqual([d.privacy.send_gpc, d.privacy.block_third_party_cookies, d.privacy.clear_on_exit, d.web.spellcheck, d.downloads.dir, d.downloads.ask, d.tabs.home], [true, true, false, '', '', false, ''])
  const r = loadConfig('[web]\nspellcheck = "de, en-US"\n[downloads]\ndir = "D:\\\\Dl"\n[tabs]\nhome = "https://a.org"\n[search]\ntranslate = "https://t.example/?u=%s"')
  assert.equal(r.issues.length, 0)
  assert.equal(r.config.web.spellcheck, 'de, en-US')
  const bad = loadConfig('[web]\nspellcheck = "1234"\n[tabs]\nhome = "javascript:1"\n[search]\ntranslate = "https://t.example/"')
  assert.equal(bad.issues.length, 3)
})

test('config: language and automatic translation settings accept only supported values', () => {
  const valid = loadConfig('[appearance]\nlanguage = "en"\n[search]\nauto_translate = true')
  assert.equal(valid.config.appearance.language, 'en')
  assert.equal(valid.config.search.auto_translate, true)
  assert.deepEqual(valid.issues, [])
  assert.equal(loadConfig('[appearance]\nlanguage = "fr"').issues.length, 1)
  assert.equal(loadConfig('[search]\nauto_translate = "yes"').issues.length, 1)
})

test('config: a new profile starts in English, a chosen language survives a reset', () => {
  const shipped = readFileSync(new URL('../../defaults/config.toml', import.meta.url), 'utf8')
  const fresh = loadConfig(withLanguage(shipped, 'en'))
  assert.deepEqual([fresh.config.appearance.language, fresh.config.ai.language, fresh.issues], ['en', 'en', []])
  assert.equal(withLanguage(shipped, 'de'), shipped)
  assert.equal(savedLanguage(withLanguage(shipped, 'en') + '\nbroken = ['), 'en')
  assert.equal(savedLanguage('[appearance]\nlanguage = "de"\n[ai]\nlanguage = "en"'), 'de')
  assert.equal(savedLanguage('broken = ['), 'de')
})

test('every action is a palette command (the old 12-row limit hid the later ones) and aliases point at real actions', () => {
  for (const a of Object.keys(ACTIONS)) assert.ok(ALL_COMMANDS.some((c) => c.id === a && c.action), a)
  for (const [, a] of ALIASES) assert.ok(a in ACTIONS, a)
  assert.equal(resolveInput('view-source:https://a.org/')?.url, 'view-source:https://a.org/')
})

import { jumpTasks, launchOptions } from '../../src/core/launch.ts'
test('command line: --private, --space=Name, --space Name, --new-tab; unknown switches are ignored', () => {
  assert.deepEqual(launchOptions(['--private']), { priv: true, space: '', newTab: false })
  assert.deepEqual(launchOptions(['--space=Arbeit', '--new-tab']), { priv: false, space: 'Arbeit', newTab: true })
  assert.equal(launchOptions(['--space', 'Schule']).space, 'Schule')
  assert.equal(launchOptions(['--space', '--private']).space, '')
  assert.deepEqual(launchOptions(['--foo', 'https://example.org']), { priv: false, space: '', newTab: false })
})
test('jump list: new tab, private tab, then one entry per space (quotes in a name cannot break the argument)', () => {
  const t = jumpTasks([{ name: 'Alltag' }, { name: 'Sch"ule' }], 'C:/gus.exe')
  assert.equal(t.length, 4)
  assert.equal(t[2]!.arguments, '"--space=Alltag"')
  assert.equal(t[3]!.arguments, '"--space=Schule"')
  assert.ok(t.every((x) => x.program === 'C:/gus.exe'))
})

import { friendlyError, offersArchive } from '../../src/core/errors.ts'
test('error page: an archived copy is offered when the server or page is gone, not for offline or certificate errors', () => {
  assert.equal(offersArchive(friendlyError('net::ERR_CONNECTION_REFUSED').title), true)
  assert.equal(offersArchive(friendlyError('net::ERR_NAME_NOT_RESOLVED').title), true)
  assert.equal(offersArchive(friendlyError('net::ERR_INTERNET_DISCONNECTED').title), false)
  assert.equal(offersArchive(friendlyError('net::ERR_CERT_DATE_INVALID').title), false)
  assert.equal(offersArchive('Fokus: diese Seite ist gerade zu'), false)
})
