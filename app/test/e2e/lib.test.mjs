// The library: pointing at a row explains it, without covering the row; no description is cut off.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { launch, until, wait } from './harness.mjs'

let h, lib
before(async () => {
  h = await launch({ port: 9343 })
  await h.ui.evaluate(() => window.gus.invoke('screen:set', 'layout'))
  lib = await until(() => h.page('/ui/lib.html'), 'library window')
  await lib.waitForSelector('[data-chip]')
})
after(() => h?.close().catch(() => {}))

const card = () => lib.locator('#peek')

test('pointing at a tile opens a card that leaves the tile free, Escape closes only the card', async () => {
  const row = lib.locator('[data-chip="ui-back"]')
  await row.hover()
  await until(() => card().isVisible(), 'card')
  assert.match(await card().innerText(), /zurück/i)
  const r = await row.boundingBox(), c = await card().boundingBox()
  assert.ok(c.y >= r.y + r.height || c.y + c.height <= r.y, 'card must not cover its row')
  await lib.keyboard.press('Escape')
  await until(async () => !(await card().isVisible()), 'card closed')
  await wait(300)
  assert.equal(await h.screen(), 'layout', 'the library stays open')
})

test('every entry sits in one of five categories, what is in use says where, and no name is cut off', async () => {
  assert.deepEqual(await lib.locator('#block-list h3').allInnerTexts(), ['Knöpfe', 'Bereiche', 'Widgets', 'Links', 'Aussehen'])
  const back = lib.locator('[data-chip="ui-back"]')
  assert.equal(await back.getAttribute('aria-pressed'), 'true')
  assert.equal(await back.locator('.lib-where').innerText(), 'oben')
  assert.equal(await lib.locator('[data-chip="ui-address"] .lib-where').innerText(), 'fest · oben')
  assert.deepEqual(await lib.evaluate(() => [...document.querySelectorAll('.libwin .lib-name')].filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent)), [])
})

test('the last row of the list gets its card above', async () => {
  const last = lib.locator('[data-chip]').last()
  await last.scrollIntoViewIfNeeded()
  await wait(200)
  await lib.mouse.move(0, 0)
  await last.hover()
  await until(() => card().isVisible(), 'card')
  const r = await last.boundingBox(), c = await card().boundingBox()
  assert.ok(c.y + c.height <= r.y + 1 && c.y >= 0)
  assert.deepEqual(h.errors, [])
})

test('plus and filter sit beside the search; Escape closes the new-entry field, not the library', async () => {
  await lib.locator('#lib-plus').click()
  await until(() => lib.locator('#block-new').isVisible(), 'name field')
  await lib.keyboard.press('Escape')
  await until(async () => !(await lib.locator('#block-new').isVisible()), 'field closed')
  await wait(300)
  assert.equal(await h.screen(), 'layout', 'the library stays open')
  await lib.locator('#lib-only').click()
  await until(async () => (await lib.locator('#lib-only').getAttribute('aria-pressed')) === 'true', 'filter on')
  assert.equal(await lib.locator('#block-list .tile[aria-pressed="false"]').count(), 0)
})
