// Unloading pins, naming and styling folders, essentials that fill their row, the notebook's menu, no stale note underneath.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { launch, until } from './harness.mjs'

let h
before(async () => { h = await launch({ port: 9481, env: { GUS_TEST_NOTEPAGE: '1' }, pages: { '/a': '<title>Seite A</title>', '/b': '<title>Seite B</title>' } }) })
after(() => h?.close())

const ws = () => JSON.parse(readFileSync(join(h.profile, 'workspace.json'), 'utf8'))
const row = (title) => h.ui.locator('#tabs .tab', { hasText: title })
const id = async (title) => Number(await row(title).getAttribute('data-id'))
const move = (item, to) => h.ui.evaluate(([i, t]) => window.gus.invoke('item:move', i, t), [item, to])
const shot = (name) => (process.env.GUS_SHOT_DIR ? h.ui.screenshot({ path: join(process.env.GUS_SHOT_DIR, name), scale: 'css' }) : null)

test('a new folder is named in place, gets a symbol and a colour, and opens its icon', async () => {
  await h.go(`${h.origin}/a`)
  await until(() => row('Seite A').count(), 'A open')
  await h.newTab()
  await h.go(`${h.origin}/b`)
  await until(() => row('Seite B').count(), 'B open')
  await move({ kind: 'tab', id: await id('Seite A') }, { zone: 'pinned', folder: ['Ordner'] })
  await until(async () => (await h.ui.locator('.tab-group[data-folder]').count()) === 1, 'folder')
  assert.equal(await h.ui.locator('.tab-group[data-folder] .gchev').count(), 0, 'no chevron')
  // what the context menu sends
  await h.ui.evaluate(() => window.gus.invoke('test:send', 'folder-rename', { path: ['Ordner'] })).catch(() => {})
  await h.ui.locator('.tab-group[data-folder]').click({ button: 'right' })
  await h.ui.locator('.ctx-item', { hasText: 'Umbenennen' }).click()
  await until(() => h.ui.evaluate(() => document.activeElement?.classList.contains('tab-rename-input')), 'name field has focus')
  await h.ui.click('.folder-look [aria-label="Symbol star"]')
  await h.ui.click('.folder-look [aria-label="Farbe blue"]')
  await until(() => ws().pins[0].looks?.[0]?.color === 'blue' && ws().pins[0].looks[0].icon === 'star', 'look saved')
  await shot('folder-edit.png')
  assert.ok(await h.ui.evaluate(() => document.activeElement?.classList.contains('tab-rename-input')), 'caret stays in the name')
  await h.ui.keyboard.press('Control+a')
  await h.ui.keyboard.type('Arbeit')
  await h.ui.keyboard.press('Enter')
  await until(() => ws().pins[0].folder[0] === 'Arbeit', 'renamed')
  assert.equal(await h.ui.locator('.folder-look').count(), 0)
  assert.equal(ws().pins[0].looks[0].icon, 'star')
  const base = () => h.ui.locator('.tab-group[data-folder] .gfold use').first().getAttribute('href')
  const before_ = await base()
  await h.ui.click('.tab-group[data-folder]')
  await until(async () => (await base()) !== before_, 'the folder icon opens or closes')
})

test('a pinned tab is unloaded first and removed second', async () => {
  const pin = h.ui.locator('#tabs .tab[data-pin]:not([data-closing])')
  if (!(await pin.count())) await h.ui.click('.tab-group[data-folder]')
  await pin.click()
  await until(async () => (await pin.getAttribute('data-loaded')) !== null, 'loaded')
  await pin.hover()
  assert.equal(await pin.locator('.close').getAttribute('data-icon'), 'i-minus')
  await pin.locator('.close').click()
  await until(async () => (await pin.getAttribute('data-loaded')) === null, 'unloaded')
  assert.equal(ws().pins.length, 1, 'still pinned')
  await pin.hover()
  assert.equal(await pin.locator('.close').getAttribute('data-icon'), 'i-x')
  await pin.locator('.close').click()
  await until(() => ws().pins.length === 0, 'removed')
  assert.equal(await row('Seite A').count(), 0, 'and its tab is closed')
})

test('a drag says what the tab will become', async () => {
  const tag = () => h.ui.evaluate(() => { const e = document.querySelector('.drag-tag'); return e.hidden ? '' : e.textContent })
  const src = await row('Seite B').boundingBox()
  await h.ui.mouse.move(src.x + 20, src.y + src.height / 2)
  await h.ui.mouse.down()
  await h.ui.mouse.move(src.x + 20, src.y - 8, { steps: 6 })
  await h.ui.mouse.move(src.x + 24, src.y - 12, { steps: 3 })
  for (const [sel, text] of [['.pin-line', 'Wird angepinnt'], ['#pins', 'Wird Essential'], ['.new-tab', 'Wird normaler Tab']]) {
    await until(() => h.ui.locator(sel).isVisible(), sel)
    const box = await h.ui.locator(sel).boundingBox()
    await h.ui.mouse.move(box.x + 20, box.y + box.height / 2, { steps: 6 })
    await h.ui.mouse.move(box.x + 26, box.y + box.height / 2 + 2, { steps: 4 })
    await until(async () => (await tag()) === text, text)
    await shot(`drag-${sel.replace(/\W/g, '')}.png`)
  }
  await h.ui.mouse.up()
  await until(async () => (await tag()) === '', 'label gone')
})

test('essentials share out the whole row and stop at eight', async () => {
  const widths = () => h.ui.evaluate(() => [...document.querySelectorAll('#pins .pin')].map((e) => Math.round(e.getBoundingClientRect().width)))
  const full = () => h.ui.evaluate(() => Math.round(document.getElementById('pins').getBoundingClientRect().width))
  await move({ kind: 'tab', id: await id('Seite B') }, { zone: 'essential' })
  await until(async () => (await widths()).length === 1, 'one essential')
  assert.ok((await full()) - (await widths())[0] <= 2, 'one fills the row')
  for (let i = 2; i <= 9; i++) {
    await h.newTab()
    await h.go(`${h.origin}/a?${i}`)
    await until(async () => (await h.ui.locator('#tabs .tab[aria-selected="true"]:not([data-closing]):not([data-pin])', { hasText: 'Seite A' }).count()) === 1, 'open')
    await move({ kind: 'tab', id: Number(await h.ui.locator('#tabs .tab[aria-selected="true"]:not([data-closing])').getAttribute('data-id')) }, { zone: 'essential' })
    if (i === 2) { await until(async () => (await widths()).length === 2, 'two'); assert.ok((await widths())[0] > (await full()) / 2 - 8, 'two share it') }
  }
  await until(async () => (await widths()).length === 8, 'eight')
  assert.equal(ws().pins.filter((p) => p.essential).length, 8, 'the ninth is refused')
  await shot('essentials.png')
})

test('the note tab has no second copy underneath, and its right-click menu works', async () => {
  await h.ui.evaluate(() => window.gus.invoke('notes:new'))
  const note = await until(() => h.page('notes.gusearch.invalid'), 'note page')
  await until(() => h.ui.evaluate(() => document.getElementById('note-screen').hidden || document.getElementById('note-screen').hasAttribute('data-leaving')), 'shell copy away')
  const area = note.locator('#sheet-area').first()
  await area.click()
  await note.keyboard.type('Milch')
  await area.click({ button: 'right' })
  await until(async () => (await h.ui.locator('.ctx-item', { hasText: 'Alles auswählen' }).count()) === 1, 'menu drawn by the shell')
  await shot('notes-menu.png')
  await h.ui.locator('.ctx-item', { hasText: 'Alles auswählen' }).click()
  await until(() => note.evaluate(() => getSelection().toString().includes('Milch')), 'selected')
  assert.deepEqual(h.errors, [])
})
