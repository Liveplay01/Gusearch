import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ENGINES, engineByUrl } from '../../src/core/engines.ts'
import { MAX_START_LINKS, normalizeLinkUrl, parseStartLinks } from '../../src/core/start.ts'
import { loadConfig } from '../../src/core/config.ts'

test('every engine preset is https, has %s once, and a unique id', () => {
  const ids = new Set<string>()
  for (const e of ENGINES) {
    assert.match(e.url, /^https:\/\//, e.id)
    assert.equal(e.url.split('%s').length - 1, 1, e.id)
    assert.ok(!ids.has(e.id), `duplicate ${e.id}`)
    ids.add(e.id)
    assert.equal(loadConfig(`[search]\nengine = "${e.url}"`).config.search.engine, e.url, `${e.id} passes the config check`)
  }
})

test('engineByUrl finds presets and leaves custom engines alone', () => {
  assert.equal(engineByUrl('https://duckduckgo.com/?q=%s')?.name, 'DuckDuckGo')
  assert.equal(engineByUrl('https://my.example/?q=%s'), undefined)
})

test('normalizeLinkUrl adds https, keeps http, refuses other schemes', () => {
  assert.equal(normalizeLinkUrl('example.org/x'), 'https://example.org/x')
  assert.equal(normalizeLinkUrl('http://localhost:3000'), 'http://localhost:3000/')
  for (const bad of ['', '   ', 'javascript:alert(1)', 'file:///c:/x', 'data:text/html,hi', 'chrome://settings']) assert.equal(normalizeLinkUrl(bad), null, bad)
})

test('parseStartLinks drops junk, trims titles, falls back to the host, caps the list', () => {
  const out = parseStartLinks([{ title: '  Mail  ', url: 'mail.example.org' }, { url: 'https://www.example.com/a' }, { title: 'x', url: 'javascript:1' }, 5, null, { title: 'no url' }])
  assert.deepEqual(out, [{ title: 'Mail', url: 'https://mail.example.org/' }, { title: 'example.com', url: 'https://www.example.com/a' }])
  assert.deepEqual(parseStartLinks('nope'), [])
  assert.equal(parseStartLinks(Array.from({ length: 30 }, (_, i) => ({ url: `https://e${i}.org` }))).length, MAX_START_LINKS)
})

test('config: new keys have defaults and are validated', () => {
  const d = loadConfig('').config
  assert.equal(d.appearance.style, 'solid')
  assert.equal(d.appearance.sidebar_width, 216)
  assert.equal(d.appearance.shortcut_hints, true)
  assert.equal(d.start.links, 'bookmarks')
  assert.equal(d.api.enabled, false) // nothing listens unless the user turns it on
  assert.equal(d.api.allow_control, false)
  assert.equal(d.api.remote_debugging, false)
  const bad = loadConfig('[appearance]\nsidebar_width = 9999\nstyle = "wet"\n[api]\nport = 80')
  assert.equal(bad.config.appearance.sidebar_width, 216)
  assert.equal(bad.config.appearance.style, 'solid')
  assert.equal(bad.config.api.port, 7788)
  assert.ok(bad.issues.length >= 3)
})
