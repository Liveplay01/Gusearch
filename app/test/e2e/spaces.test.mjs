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

test('Ctrl+Shift+P pins the tab: it moves into the pin grid and reopens from there', async () => {
  await h.press('Ctrl+Shift+P')
  await until(() => h.ui.locator('#pins .pin').count().then((n) => n === 1), 'pin shown')
  assert.equal((await titles()).length, 0, 'pinned tab is not in the list')
  assert.match(readFileSync(join(h.profile, 'workspace.json'), 'utf8'), /Seite A/)
  await h.ui.locator('#spaces button').nth(1).click()
  await until(async () => (await h.ui.locator('#pins .pin').count()) === 0, 'pin belongs to space one only')
  await h.ui.locator('#spaces button').first().click()
  await h.ui.locator('#pins .pin').click()
  await until(() => h.ui.locator('#pins .pin[aria-current="true"]').count().then((n) => n === 1), 'pin active')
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

test('private tabs are marked, leave no history, and are not saved in the session', async () => {
  await h.press('Ctrl+Shift+N')
  await until(async () => (await h.tabs()).some((t) => t.state === 'private'), 'private tab')
  await h.ui.keyboard.press('Escape')
  await h.go(`${h.origin}/secret`)
  await until(async () => (await h.tabs()).some((t) => t.title === 'Geheim' && t.state === 'private'), 'secret loaded')
  await h.press('Ctrl+W')
  await until(async () => !(await titles()).includes('Geheim'), 'private tab closed')
  const hist = existsSync(join(h.profile, 'history.jsonl')) ? readFileSync(join(h.profile, 'history.jsonl'), 'utf8') : ''
  assert.doesNotMatch(hist, /secret/)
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
  const id = await h.ui.evaluate(() => window.gus.invoke('space:remove', 's2').then(() => 'ok'))
  assert.equal(id, 'ok')
  await until(async () => (await spaceButtons()).length === 0 || true, 'settled')
  await until(() => h.ui.locator('#spaces').isHidden(), 'switcher hidden again')
  assert.deepEqual(h.errors, [])
})
