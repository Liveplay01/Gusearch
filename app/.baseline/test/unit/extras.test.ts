import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cleanUrl } from '../../src/core/cleanlink.ts'
import { expandKeyword, validateKeyword } from '../../src/core/keywords.ts'
import { resolveInput } from '../../src/core/address.ts'
import { popupAllowed, GESTURE_MS } from '../../src/core/popups.ts'
import { mailUrl, validMailTemplate } from '../../src/core/mail.ts'
import { proxyConfig, validProxy } from '../../src/core/proxy.ts'
import { duskOn, toggleDusk } from '../../src/core/dusk.ts'
import { bookmarksToHtml, historyToJson } from '../../src/core/exporter.ts'
import { parseBookmarks } from '../../src/core/importer.ts'
import { parseAccel, toElectronAccel } from '../../src/core/keys.ts'
import { loadConfig } from '../../src/core/config.ts'
import { rulesFor } from '../../src/core/sites.ts'
import { findCommands } from '../../src/core/commands.ts'

test('clean links: tracking parameters go, everything else stays byte for byte', () => {
  assert.equal(cleanUrl('https://example.com/a?utm_source=x&id=7&fbclid=abc#top'), 'https://example.com/a?id=7#top')
  assert.equal(cleanUrl('https://example.com/a?utm_medium=m&gclid=g'), 'https://example.com/a')
  assert.equal(cleanUrl('https://example.com/a?UTM_Campaign=x&q=a%20b'), 'https://example.com/a?q=a%20b')
  const same = 'https://example.com/a?id=7&ref=home#x'
  assert.equal(cleanUrl(same), same) // nothing to remove: the very same string, so callers can compare with ===
  assert.equal(cleanUrl('https://example.com/'), 'https://example.com/')
  assert.equal(cleanUrl('mailto:a@b.c?utm_source=x'), 'mailto:a@b.c?utm_source=x')
  assert.equal(cleanUrl('https://example.com/?'), 'https://example.com/?')
})

test('keywords: the first word picks the site, the rest is the query', () => {
  const kws = [{ key: 'yt', url: 'https://www.youtube.com/results?search_query=%s' }]
  assert.equal(expandKeyword('yt cats & dogs', kws), 'https://www.youtube.com/results?search_query=cats%20%26%20dogs')
  assert.equal(expandKeyword('YT cats', kws), 'https://www.youtube.com/results?search_query=cats')
  assert.equal(expandKeyword('yt', kws), null) // a keyword alone is not a search
  assert.equal(expandKeyword('wiki cats', kws), null)
  assert.equal(resolveInput('yt cats', 'https://duckduckgo.com/?q=%s', true, kws)?.url, 'https://www.youtube.com/results?search_query=cats')
  assert.equal(resolveInput('yt cats', 'https://duckduckgo.com/?q=%s', true, [])?.url, 'https://duckduckgo.com/?q=yt%20cats')
  assert.ok(validateKeyword({ key: 'gh', url: 'https://github.com/search?q=%s' }).keyword)
  for (const bad of [{ key: 'a b', url: 'https://x.example/%s' }, { key: 'x', url: 'http://x.example/%s' }, { key: 'x', url: 'https://x.example/' }, { key: 'x', url: 'https://x.example/%s', extra: 1 }, 'x', null]) {
    assert.ok(validateKeyword(bad).error, JSON.stringify(bad))
  }
})

test('pop-ups: only within five seconds of a click, never without one', () => {
  assert.equal(popupAllowed(0, 1000), false)
  assert.equal(popupAllowed(1000, 1000 + GESTURE_MS), true)
  assert.equal(popupAllowed(1000, 1001 + GESTURE_MS), false)
  assert.equal(popupAllowed(5000, 4000), false) // a clock that went backwards
})

test('mail: mailto becomes a webmail address; %s is not confused with %subject', () => {
  const tpl = 'https://mail.example.org/compose?to=%s&su=%subject&b=%body'
  assert.equal(mailUrl('mailto:a@b.de?subject=Hallo%20Welt&body=Hi', tpl), 'https://mail.example.org/compose?to=a%40b.de&su=Hallo%20Welt&b=Hi')
  assert.equal(mailUrl('mailto:a@b.de', 'https://mail.example.org/?to=%s'), 'https://mail.example.org/?to=a%40b.de')
  assert.equal(mailUrl('mailto:a@b.de', ''), null) // no webmail chosen: the system's mail app takes it
  assert.equal(mailUrl('https://example.com', tpl), null)
  assert.equal(validMailTemplate(''), true)
  assert.equal(validMailTemplate('http://insecure.example/%s'), false)
  assert.equal(validMailTemplate('https://no-placeholder.example/'), false)
})

test('proxy: only a host and port with a known scheme; empty means the system', () => {
  for (const ok of ['', 'socks5://127.0.0.1:9050', 'http://proxy.example:8080', 'HTTPS://p.example:443']) assert.equal(validProxy(ok), true, ok)
  for (const bad of ['127.0.0.1:9050', 'ftp://p.example:21', 'socks5://p.example', 'http://p.example:8080/path', 'http://user:pw@p.example:80']) assert.equal(validProxy(bad), false, bad)
  assert.deepEqual(proxyConfig(''), { mode: 'system' })
  assert.deepEqual(proxyConfig('socks5://127.0.0.1:9050'), { mode: 'fixed_servers', proxyRules: 'socks5://127.0.0.1:9050' })
})

test('dusk: toggles per host and covers subdomains', () => {
  let r = toggleDusk([], 'Example.com')
  assert.deepEqual(r, { hosts: ['example.com'], on: true })
  assert.equal(duskOn(r.hosts, 'docs.example.com'), true)
  assert.equal(duskOn(r.hosts, 'other.org'), false)
  r = toggleDusk(r.hosts, 'docs.example.com')
  assert.deepEqual(r, { hosts: [], on: false })
})

test('export: bookmarks survive a round trip through our own importer, with awkward characters', () => {
  const list = [{ u: 'https://example.com/?a=1&b=2', t: 'Tom & "Jerry" <b>', ts: 1_700_000_000_000 }, { u: 'https://example.org/', t: '', ts: 1 }]
  const back = parseBookmarks(bookmarksToHtml(list), 0)
  assert.deepEqual(back.map((b) => [b.u, b.t]), [['https://example.com/?a=1&b=2', 'Tom & "Jerry" <b>'], ['https://example.org/', 'https://example.org/']])
  const rows = JSON.parse(historyToJson([{ u: 'https://a.example/', t: 'A', ts: 1_000_000, n: 2 }, { u: 'https://b.example/', t: 'B', ts: 2_000_000, n: 1 }])) as { url: string; visits: number; lastVisit: string }[]
  assert.deepEqual(rows.map((r) => r.url), ['https://b.example/', 'https://a.example/']) // newest first
  assert.equal(rows[1]!.visits, 2)
  assert.match(rows[0]!.lastVisit, /^1970-01-01T00:33:20/)
})

test('launcher key: our accelerator syntax becomes Electron\'s', () => {
  assert.equal(toElectronAccel(parseAccel('Ctrl+Alt+Space')!), 'Ctrl+Alt+Space')
  assert.equal(toElectronAccel(parseAccel('Ctrl+Alt+ArrowLeft')!), 'Ctrl+Alt+Left')
  assert.equal(toElectronAccel(parseAccel('ctrl+shift+k')!), 'Ctrl+Shift+K')
  assert.equal(toElectronAccel(parseAccel('F9')!), 'F9')
})

test('config: new keys have safe defaults, bad values fall back one by one', () => {
  const d = loadConfig('').config
  assert.deepEqual([d.privacy.clean_links, d.privacy.block_popups, d.privacy.proxy, d.search.mail, d.tabs.close_after_hours, d.window.launcher_key, d.keywords], [true, true, '', '', 0, '', []])
  const r = loadConfig(`
[privacy]
proxy = "not a proxy"
clean_links = false
[search]
mail = "http://insecure.example/%s"
[window]
launcher_key = "Ctrl+Alt+Space"
[tabs]
close_after_hours = 48
[[keywords]]
key = "yt"
url = "https://www.youtube.com/results?search_query=%s"
[[keywords]]
key = "bad key"
url = "https://x.example/%s"
[[sites]]
match = "example.com"
dark = true
`)
  assert.equal(r.config.privacy.proxy, '')
  assert.equal(r.config.privacy.clean_links, false)
  assert.equal(r.config.search.mail, '')
  assert.equal(r.config.window.launcher_key, 'Ctrl+Alt+Space')
  assert.equal(r.config.tabs.close_after_hours, 48)
  assert.deepEqual(r.config.keywords.map((k) => k.key), ['yt'])
  assert.equal(r.issues.filter((i) => i.level === 'error').length, 3) // proxy, mail, one keyword
  assert.equal(rulesFor('https://docs.example.com/x', r.config.sites).dark, true)
  assert.equal(rulesFor('https://other.org/', r.config.sites).dark, false)
  assert.ok(loadConfig('[window]\nlauncher_key = "Ctrl+"\n').issues.some((i) => i.message.startsWith('window.launcher_key')))
})

test('palette: the new commands are findable', () => {
  for (const [q, id] of [['dunkle', 'dusk'], ['bild', 'screenshot'], ['pdf', 'save_pdf'], ['lesezeichen exportieren', 'export_bookmarks'], ['verlauf exportieren', 'export_history'], ['daten dieser', 'clear_site']] as const) {
    assert.ok(findCommands(q).some((c) => c.id === id), q)
  }
})
