// Layout parts: the shell's own controls move between bars, hide and come back; the library is a window of its own.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { launch, until } from './harness.mjs'

let h
before(async () => { h = await launch({ port: 9351 }) })
after(() => h?.close().catch(() => {}))

const lib = () => until(() => h.page('/ui/lib.html'), 'library window')
const parent = (sel) => h.ui.evaluate((s) => document.querySelector(s)?.closest('.zone, .park')?.id || document.querySelector(s)?.closest('.park')?.className || '', sel)
const enterLayout = async () => { await h.ui.evaluate(() => window.gus.invoke('screen:set', 'layout')); await until(async () => (await h.screen()) === 'layout', 'layout mode') }
const leaveLayout = async () => { await h.ui.click('#layout-done'); await until(async () => (await h.screen()) === 'browse', 'browse again') }
const saved = () => JSON.parse(readFileSync(join(h.profile, 'blocks.json'), 'utf8'))
// The drag between two windows is the OS's job; here main relays what was picked up, and the target window gets the drop.
const dropFromLibrary = async (id, zone) => {
  await (await lib()).evaluate((x) => window.gus.invoke('drag:set', x, 'lib'), id)
  await until(() => h.ui.evaluate((z) => document.body.hasAttribute('data-dragging') && !document.getElementById(z).hasAttribute('data-no'), zone), 'drag known in the shell window')
  await h.ui.evaluate((z) => {
    const r = document.getElementById(z).getBoundingClientRect()
    const at = { bubbles: true, cancelable: true, dataTransfer: new DataTransfer(), clientX: r.x + r.width / 2, clientY: r.y + r.height - 4 }
    document.getElementById(z).dispatchEvent(new DragEvent('dragover', at))
    document.getElementById(z).dispatchEvent(new DragEvent('drop', at))
  }, zone)
}

test('default: every part sits where it always did, the bottom bar does not exist', async () => {
  assert.equal(await parent('#site'), 'blocks-topbar')
  assert.equal(await parent('#btn-back'), 'blocks-topbar')
  assert.equal(await parent('#tabs'), 'blocks-sidebar')
  assert.equal(await parent('#btn-settings'), 'blocks-sidebar')
  assert.equal(await h.ui.evaluate(() => getComputedStyle(document.querySelector('.bottombar')).display), 'none')
})

test('default: the quiet shell: star in the address bar, notes off until added', async () => {
  assert.equal(await h.ui.evaluate(() => document.getElementById('btn-star').parentElement.classList.contains('pill-wrap')), true)
  assert.equal(await parent('#btn-notes'), 'park')
  assert.equal(await parent('#btn-new-note'), 'park')
  assert.equal(await h.ui.locator('#btn-fwd').isVisible(), false, 'nothing to go forward to')
  await h.ui.evaluate(() => window.gus.invoke('block:toggle', 'ui-notes', true))
  await until(async () => (await parent('#btn-notes')) === 'blocks-topbar', 'a part that is off by default can be switched on')
  await h.ui.evaluate(() => window.gus.invoke('layout:reset'))
  await until(async () => (await parent('#btn-notes')) === 'park', 'reset hides it again')
})

test('drag the address bar to the bottom: the bar appears, the page shrinks, the choice persists', async () => {
  const before = await h.ui.evaluate(() => document.getElementById('stage').getBoundingClientRect().height)
  await enterLayout()
  await h.ui.locator('#site').dragTo(h.ui.locator('#blocks-bottombar'))
  await until(async () => (await parent('#site')) === 'blocks-bottombar', 'address bar in the bottom bar')
  assert.equal(saved().placement['ui-address'].slot, 'bottombar')
  await leaveLayout()
  const r = await h.ui.evaluate(() => ({ stage: document.getElementById('stage').getBoundingClientRect().toJSON(), pill: document.getElementById('pill').getBoundingClientRect().toJSON() }))
  assert.ok(r.stage.height < before, 'page is shorter')
  assert.ok(r.pill.y >= r.stage.y + r.stage.height - 2, 'pill is below the page')
})

test('the command bar opens where the address bar is, and its suggestions open upwards', async () => {
  await h.press('Ctrl+L')
  await until(async () => (await h.screen()) === 'command', 'command bar')
  assert.equal(await h.ui.evaluate(() => document.querySelector('.cmd').hasAttribute('data-up')), true)
  const { field, win } = await h.ui.evaluate(() => ({ field: document.querySelector('.cmd-field').getBoundingClientRect().toJSON(), win: innerHeight }))
  assert.ok(field.y > win / 2, 'field is in the lower half')
  await h.ui.keyboard.press('Escape')
  await until(async () => (await h.screen()) === 'browse', 'closed')
})

test('the library is its own window with an icon per row; it closes with the layout mode', async () => {
  await enterLayout()
  const l = await lib()
  await until(() => l.evaluate(() => document.querySelectorAll('#block-list .tile').length >= 12), 'tiles listed')
  assert.equal(await l.evaluate(() => [...document.querySelectorAll('#block-list .tile[data-cat="buttons"]')].every((r) => r.querySelector('.lib-ico svg use')?.getAttribute('href')?.startsWith('#i-'))), true, 'every button has an icon')
  assert.equal(await l.evaluate(() => [...document.querySelectorAll('#block-list .tile .lib-ico use')].every((u) => document.querySelector(u.getAttribute('href')))), true, 'every icon exists in the sprite')
  assert.equal(await l.locator('#block-list .tile[data-id="ui-address"]').isDisabled(), true, 'address bar cannot be switched off')
  await l.fill('#block-q', 'Adress')
  await until(() => l.evaluate(() => !!document.querySelector('#block-list section[data-cat="areas"] .tile[data-id="ui-address"]')), 'a search shows the category')
  await l.fill('#block-q', '')
  assert.equal(await h.ui.evaluate(() => !!document.getElementById('layout-lib')), false, 'no panel inside the shell')
})

test('hiding: a click in the library, the cross on the item, or drop on the library; bringing back by drop', async () => {
  const l = await lib()
  await l.locator('#block-list .tile[data-id="ui-back"]').click()
  await until(async () => (await parent('#btn-back')) === 'park', 'back button hidden by the click')
  assert.ok(saved().hidden.includes('ui-back'))
  await dropFromLibrary('ui-back', 'blocks-sidebar')
  await until(async () => (await parent('#btn-back')) === 'blocks-sidebar', 'back button dropped into the sidebar')
  assert.equal(await h.ui.evaluate(() => document.getElementById('btn-back').parentElement.className), 'zone-row')
  assert.equal(saved().hidden.includes('ui-back'), false)
  await h.ui.hover('#btn-fwd')
  await h.ui.click('#layout-x')
  await until(async () => (await parent('#btn-fwd')) === 'park', 'forward hidden by the cross')
  await l.evaluate(() => window.gus.invoke('drag:set', 'ui-reload', 'ui'))
  await l.evaluate(() => { const w = document.getElementById('libwin'); const at = { bubbles: true, cancelable: true, dataTransfer: new DataTransfer() }; w.dispatchEvent(new DragEvent('dragover', at)); w.dispatchEvent(new DragEvent('drop', at)) })
  await until(async () => (await parent('#btn-reload')) === 'park', 'reload hidden by dropping on the library')
  await h.ui.locator('#site').hover()
  assert.equal(await h.ui.evaluate(() => document.getElementById('layout-x').hidden), true, 'the address bar has no cross')
})

test('nothing acts while arranging: a click on a part does not trigger it', async () => {
  await h.ui.evaluate(() => document.getElementById('btn-star').click())
  await h.ui.waitForTimeout(150)
  assert.equal(await h.screen(), 'layout')
})

test('reset restores the default; leaving closes the library window', async () => {
  await h.ui.click('#layout-reset')
  await until(async () => (await parent('#site')) === 'blocks-topbar', 'address bar back on top')
  for (const id of ['#btn-star', '#btn-back', '#btn-fwd', '#btn-reload']) assert.equal(await parent(id), 'blocks-topbar')
  await leaveLayout()
  await until(async () => (await h.ui.evaluate(() => window.gus.invoke('test:lib'))) === false, 'library window hidden')
})

test('no console errors', () => assert.deepEqual(h.errors, []))
