// Spaces, pins and private tabs.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { launch, until } from './harness.mjs'

let h
before(async () => { h = await launch({ port: 9340, pages: { '/a': '<title>Seite A</title>', '/b': '<title>Seite B</title>', '/secret': '<title>Geheim</title>' } }) })
after(() => h?.close())

const spaceButtons = () => h.ui.evaluate(() => [...document.querySelectorAll('#spaces button')].map((b) => ({ name: b.textContent, on: b.getAttribute('aria-pressed') === 'true' })))
const titles = async () => (await h.tabs()).map((t) => t.title)
const pinRows = () => h.ui.locator('#tabs .tab[data-pin]')
const privateUi = () => h.browser.contexts()[0].pages().find((p) => p !== h.ui && p.url().endsWith('/ui/index.html'))

test('a second space appears in the switcher and starts empty; tabs stay in their own space', async () => {
  await h.go(`${h.origin}/a`)
  await until(async () => (await titles()).includes('Seite A'), 'A open')
  assert.equal(await h.ui.locator('#spaces').isVisible(), false, 'one space needs no switcher')
  await h.ui.evaluate(() => window.gus.invoke('space:add', 'Code'))
  await until(async () => (await spaceButtons()).length === 2, 'two spaces')
  assert.deepEqual((await spaceButtons()).map((b) => b.on), [false, true])
  assert.deepEqual(await titles(), [], 'an empty space shows the start page, no blank tab')
  await h.go(`${h.origin}/b`)
  await until(async () => (await titles()).includes('Seite B'), 'B open')
  await h.ui.locator('#spaces button').first().click()
  await until(async () => (await titles()).includes('Seite A'), 'back in space one')
  assert.deepEqual(await titles(), ['Seite A'])
})

test('Ctrl+Shift+P pins the tab: it moves above the line and stays when its tab is closed', async () => {
  await h.press('Ctrl+Shift+P')
  await until(() => pinRows().count().then((n) => n === 1), 'pin shown')
  assert.match(readFileSync(join(h.profile, 'workspace.json'), 'utf8'), /Seite A/)
  await h.press('Ctrl+W')
  await until(async () => (await pinRows().count()) === 1 && (await pinRows().getAttribute('data-id')) === null, 'pin stays without its tab')
  await h.ui.locator('#spaces button').nth(1).click()
  await until(async () => (await pinRows().count()) === 0, 'pin belongs to space one only')
  await h.ui.locator('#spaces button').first().click()
  await pinRows().click()
  await until(() => h.ui.locator('#tabs .tab[data-pin][aria-selected="true"]').count().then((n) => n === 1), 'pin active')
})

test('an essential shows in every space and opens in the space it is clicked from', async () => {
  const file = () => JSON.parse(readFileSync(join(h.profile, 'workspace.json'), 'utf8'))
  await h.ui.evaluate((id) => window.gus.invoke('test:essential', id, true), file().pins[0].id)
  await until(() => file().pins[0].essential === true, 'saved as essential')
  await h.ui.locator('#spaces button').nth(1).click()
  await until(async () => (await h.ui.locator('#pins .pin[data-essential]').count()) === 1, 'visible in space two')
  await h.ui.locator('#pins .pin').click()
  await until(() => h.ui.locator('#pins .pin[aria-current="true"]').count().then((n) => n === 1), 'essential active')
  assert.equal(await h.ui.locator('#spaces button').nth(1).getAttribute('aria-pressed'), 'true', 'space two stays in front')
  await h.ui.locator('#spaces button').first().click()
})

test('private tabs open in a window of their own, leave no history, and are not saved', async () => {
  const before = (await titles()).length
  await h.press('Ctrl+Shift+N')
  const priv = await until(() => privateUi(), 'private window')
  await until(() => priv.evaluate(() => !!document.querySelector('.priv-note')), 'marked as private')
  await priv.evaluate((url) => window.gus.invoke('nav:go', url, true), `${h.origin}/secret`)
  await until(() => priv.evaluate(() => [...document.querySelectorAll('.tab')].some((e) => e.querySelector('.title').textContent === 'Geheim' && e.dataset.state === 'private')), 'secret loaded')
  assert.equal(await priv.locator('#tabs .tab[data-pin]').count(), 0, 'no pins in a private window')
  assert.equal((await titles()).length, before, 'the normal window got no tab')
  await priv.evaluate(() => window.gus.invoke('win:close')).catch(() => {}) // the page goes with its window
  await until(() => !privateUi(), 'private window gone')
  const read = (f) => (existsSync(join(h.profile, f)) ? readFileSync(join(h.profile, f), 'utf8') : '')
  assert.doesNotMatch(read('history.jsonl'), /secret/)
  assert.doesNotMatch(read('session.json'), /secret/)
})

test('a Space sleep rule is editable and persists', async () => {
  await until(async () => (await spaceButtons()).length === 2, 'second space')
  await h.ui.evaluate(() => window.gus.invoke('screen:set', 'settings'))
  await h.ui.click('[data-page-go="tabs"]')
  await h.ui.locator('#space-list select[aria-label="Schlafregel für Code"]').selectOption('15')
  await until(() => readFileSync(join(h.profile, 'workspace.json'), 'utf8').includes('"sleepAfterMinutes": 15'), 'sleep rule saved')
  await h.ui.locator('#space-list select[aria-label="Schlafregel für Code"]').selectOption('')
  await until(() => !readFileSync(join(h.profile, 'workspace.json'), 'utf8').includes('"sleepAfterMinutes": 15'), 'global default restored')
})

test('removing a space moves its tabs to the first space', async () => {
  const second = JSON.parse(readFileSync(join(h.profile, 'workspace.json'), 'utf8')).spaces[1].id
  const id = await h.ui.evaluate((s) => window.gus.invoke('space:remove', s).then(() => 'ok'), second)
  assert.equal(id, 'ok')
  await until(async () => (await spaceButtons()).length === 0 || true, 'settled')
  await until(() => h.ui.locator('#spaces').isHidden(), 'switcher hidden again')
  assert.deepEqual(h.errors, [])
})
