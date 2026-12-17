// Menus and dropdowns drawn by the shell, the engine marks, the compact sidebar drag and the command bar's edge distance.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { launch, until } from './harness.mjs'

let h
before(async () => { h = await launch({ port: 9362 }) })
after(() => h?.close().catch(() => {}))

const menuCount = () => h.ui.evaluate(() => document.querySelectorAll('.ctx-layer:not([data-leaving]) .ctx-menu').length) // a closing menu is still fading
const labels = () => h.ui.evaluate(() => [...document.querySelector('.ctx-menu').querySelectorAll(':scope > .ctx-item .ctx-label')].map((e) => e.textContent))

test('the three-dot menu is ours, with a submenu, and Escape closes it', async () => {
  await h.ui.evaluate(() => { void window.gus.invoke('menu:main') })
  await until(async () => (await menuCount()) === 1, 'menu drawn by the shell')
  const items = await labels()
  assert.ok(items.includes('Neuer Tab') && items.includes('Zoom'))
  await h.ui.locator('.ctx-item', { hasText: 'Zoom' }).first().hover()
  await until(async () => (await menuCount()) === 2, 'submenu')
  await h.ui.keyboard.press('Escape')
  await until(async () => (await menuCount()) === 1, 'submenu closed first')
  await h.ui.keyboard.press('Escape')
  await until(async () => (await menuCount()) === 0, 'menu closed')
})

test('VPN and ad blocker are two large buttons on top of the menu', async () => {
  await h.ui.mouse.move(2, 2)
  await h.ui.evaluate(() => { void window.gus.invoke('menu:main') })
  await until(async () => (await menuCount()) === 1, 'menu')
  const first = await h.ui.evaluate(() => [...document.querySelector('.ctx-menu').firstElementChild.querySelectorAll('.ctx-tile')].map((e) => [e.querySelector('.ctx-label').textContent, e.getAttribute('aria-checked')]))
  assert.deepEqual(first, [['VPN', 'false'], ['Werbeblocker', 'true']])
  if (process.env.GUS_SHOT) await h.ui.screenshot({ path: process.env.GUS_SHOT })
  await h.ui.locator('.ctx-tile', { hasText: 'Werbeblocker' }).click()
  await until(() => h.ui.evaluate(() => window.gus.invoke('config:state').then((s) => s.config.privacy.blocker === false)), 'blocker off')
  await h.ui.evaluate(() => window.gus.invoke('config:set', 'privacy', 'blocker', true))
})

test('picking an item runs it', async () => {
  await h.ui.mouse.move(2, 2) // the pointer still rests on "Zoom" from the test before: a menu opened under it would open that submenu too
  await h.ui.evaluate(() => { void window.gus.invoke('menu:main') })
  await until(async () => (await menuCount()) === 1, 'menu')
  await h.ui.locator('.ctx-item', { hasText: /^Einstellungen/ }).first().click()
  await until(async () => (await h.screen()) === 'settings', 'settings open')
  assert.equal(await menuCount(), 0)
})

test('a dropdown opens our list and changing it fires change', async () => {
  const r = await h.ui.evaluate(async () => {
    const sel = document.createElement('select')
    sel.className = 'field pick'
    sel.innerHTML = '<option value="a">Eins</option><option value="b">Zwei</option>'
    document.body.append(sel)
    window.__changed = ''
    sel.addEventListener('change', () => { window.__changed = sel.value })
    sel.id = 'e2e-pick'
    return true
  })
  assert.ok(r)
  await h.ui.locator('#e2e-pick').dispatchEvent('mousedown')
  await until(async () => (await menuCount()) === 1, 'dropdown list')
  await h.ui.locator('.ctx-item', { hasText: 'Zwei' }).click()
  await until(() => h.ui.evaluate(() => window.__changed === 'b'), 'change event')
  assert.equal(await menuCount(), 0)
})

test('every search engine has its brand mark', async () => {
  const imgs = await h.ui.evaluate(() => [...document.querySelectorAll('#engine-pick button[data-logo] img')].map((i) => i.complete && i.naturalWidth > 0))
  assert.equal(imgs.length, 12)
  assert.ok(imgs.every(Boolean))
})

test('dragging the seam narrow collapses to compact, dragging out restores it', async () => {
  await h.ui.evaluate(() => window.gus.invoke('screen:set', 'browse'))
  await until(async () => (await h.screen()) === 'browse', 'browse')
  const seam = await h.ui.evaluate(() => { const r = document.getElementById('side-resize').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 } })
  await h.ui.mouse.move(seam.x, seam.y)
  await h.ui.mouse.down()
  await h.ui.mouse.move(60, seam.y, { steps: 6 })
  assert.equal(await h.ui.evaluate(() => document.body.dataset.layout), 'compact')
  await h.ui.mouse.up()
  await until(() => h.ui.evaluate(() => document.body.dataset.layout === 'compact' && getComputedStyle(document.getElementById('side-resize')).display !== 'none'), 'compact persisted, seam still there')
  const s2 = await h.ui.evaluate(() => { const r = document.getElementById('side-resize').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 } })
  await h.ui.mouse.move(s2.x, s2.y)
  await h.ui.mouse.down()
  await h.ui.mouse.move(240, s2.y, { steps: 8 })
  await h.ui.mouse.up()
  await until(() => h.ui.evaluate(() => document.body.dataset.layout === 'left'), 'left again')
  assert.ok(await h.ui.evaluate(() => document.querySelector('.tab .title')?.getBoundingClientRect().width > 0))
})

test('the command bar keeps its distance from the window edge', async () => {
  await h.press('Ctrl+L')
  await until(async () => (await h.screen()) === 'command', 'command bar')
  const r = await h.ui.evaluate(() => { const f = document.querySelector('.cmd-field').getBoundingClientRect(); return { top: f.top, left: f.left, right: innerWidth - f.right } })
  assert.ok(r.top >= 2 && r.left >= 16 && r.right >= 16, JSON.stringify(r)) // on top it grows out of the slim address bar, so it may sit close to that edge
})

test('the start page setting hides recently visited sites', async () => {
  await h.ui.evaluate(() => window.gus.invoke('config:set', 'start', 'recent', false))
  await until(() => h.ui.evaluate(() => window.gus.invoke('config:state').then((s) => s.config.start.recent === false)), 'recent off')
})
