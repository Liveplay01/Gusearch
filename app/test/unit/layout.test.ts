import { test } from 'node:test'
import assert from 'node:assert/strict'
import { PARTS, ZONES, allowedIn, isPart, partById } from '../../src/core/layout.ts'
import { SLOTS, placeBlock, validId } from '../../src/core/blocks.ts'

test('layout: part ids are valid and unique, every default zone is allowed', () => {
  assert.equal(new Set(PARTS.map((p) => p.id)).size, PARTS.length)
  assert.equal(new Set(PARTS.map((p) => p.el)).size, PARTS.length)
  for (const p of PARTS) {
    assert.ok(validId(p.id), p.id)
    assert.ok(p.slots.includes(p.slot), `${p.id} default zone`)
    assert.ok(p.icon && p.name, p.id)
  }
})
test('layout: zones are the block slots', () => assert.deepEqual([...ZONES].sort(), [...SLOTS].sort()))
test('layout: the address bar is locked and may sit in every bar, not on the start page', () => {
  assert.equal(partById('ui-address')?.locked, true)
  assert.equal(allowedIn('ui-address', 'bottombar'), true)
  assert.equal(allowedIn('ui-address', 'start'), false)
})
test('layout: tabs stay in the sidebar, the sidebar toggle never goes into it, blocks go anywhere', () => {
  assert.equal(allowedIn('ui-tabs', 'topbar'), false)
  assert.equal(allowedIn('ui-sidebar-toggle', 'sidebar'), false)
  assert.equal(allowedIn('clock', 'bottombar'), true)
  assert.equal(allowedIn('clock', 'nowhere'), false)
  assert.equal(isPart('clock'), false)
})
test('layout: dropping a part into the bottom bar reindexes only that bar', () => {
  const shown = [{ id: 'ui-address', slot: 'topbar' as const }, { id: 'ui-back', slot: 'topbar' as const }, { id: 'clock', slot: 'bottombar' as const }]
  assert.deepEqual(placeBlock(shown, 'ui-address', 'bottombar', 0), { 'ui-address': { slot: 'bottombar', order: 0 }, clock: { slot: 'bottombar', order: 1 } })
})
