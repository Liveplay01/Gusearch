import { test } from 'node:test'
import assert from 'node:assert/strict'
import { findCommands, ALL_COMMANDS } from '../../src/core/commands.ts'
import { validSelector, cssFor, addHidden, resetHidden } from '../../src/core/hide.ts'
import { decide, remember, forget, originOf } from '../../src/core/permissions.ts'

test('palette: every shortcut action is a command; search matches all words', () => {
  assert.ok(ALL_COMMANDS.some((c) => c.id === 'new_tab' && c.action === 'new_tab'))
  assert.ok(findCommands('lesemodus').some((c) => c.id === 'reader'))
  assert.deepEqual(findCommands('verlauf löschen').map((c) => c.id), ['clear_history', 'history_hour', 'history_today', 'history_site'])
  assert.equal(findCommands('zzzz').length, 0)
})

test('hide: only plain selectors reach the stylesheet', () => {
  assert.equal(validSelector('div.ad-banner > a:nth-of-type(2)'), true)
  assert.equal(validSelector('#cookie[data-x="1"]'), true)
  for (const bad of ['a { color: red }', 'a; b', '', 'x'.repeat(301), 'a /* c */', 'a\\9', 5]) assert.equal(validSelector(bad), false, String(bad))
  assert.equal(cssFor(['.a', 'bad{}', '#b']), '.a { display: none !important; }\n#b { display: none !important; }')
})

test('hide: rules per host, no duplicates, reset', () => {
  let r = addHidden({}, 'a.example', '.x')
  r = addHidden(r, 'a.example', '.x')
  r = addHidden(r, 'a.example', 'bad{')
  assert.deepEqual(r, { 'a.example': ['.x'] })
  assert.deepEqual(resetHidden(r, 'a.example'), {})
})

test('permissions: ask once, remember per origin, insecure and unknown never ask', () => {
  const o = originOf('https://meet.example/room')!
  assert.equal(decide('media', o, {}), 'ask')
  const mem = remember({}, o, 'media', 'allow')
  assert.equal(decide('media', o, mem), 'allow')
  assert.equal(decide('geolocation', o, mem), 'ask')
  assert.equal(decide('media', originOf('http://insecure.example/'), mem), 'deny')
  assert.equal(decide('usb', o, mem), 'deny')
  assert.equal(decide('fullscreen', null, {}), 'allow')
  assert.deepEqual(forget(mem, o, 'media'), {})
  assert.equal(originOf('http://localhost:3000/x'), 'http://localhost:3000')
})

import { friendlyError } from '../../src/core/errors.ts'
import { nextActiveAfterClose } from '../../src/core/tabs.ts'
import { History } from '../../src/core/history.ts'
test('errors: known codes get a title and a way out, unknown ones still show something', () => {
  assert.equal(friendlyError('net::ERR_NAME_NOT_RESOLVED').title, 'Adresse nicht gefunden')
  assert.match(friendlyError('net::ERR_CERT_AUTHORITY_INVALID').hint, /ungültig/)
  assert.equal(friendlyError('net::ERR_WEIRD').hint, 'ERR_WEIRD')
})
test('history remove', () => {
  const h = new History()
  h.add('https://a/', 'A', 1)
  h.remove('https://a/')
  assert.equal(h.all().length, 0)
})
