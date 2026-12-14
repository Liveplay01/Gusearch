import { test } from 'node:test'
import assert from 'node:assert/strict'
import { allowedIn, partById, ZONES } from '../../src/core/layout.ts'

test('the strip on top of the sidebar is a zone; small buttons fit, the address bar does not', () => {
  assert.ok(ZONES.includes('sidetop'))
  assert.equal(allowedIn('ui-back', 'sidetop'), true)
  assert.equal(allowedIn('ui-address', 'sidetop'), false)
})

test('extensions belong in any bar but never on the start page; the menu button is a part', () => {
  for (const z of ['topbar', 'bottombar', 'sidebar', 'sidetop']) assert.equal(allowedIn('ext-abcdefgh', z), true, z)
  assert.equal(allowedIn('ext-abcdefgh', 'start'), false)
  assert.equal(partById('ui-menu')?.el, 'btn-menu')
  assert.equal(partById('ui-extensions'), undefined, 'one list for all extensions is gone')
})
