// History in the command bar with a hover cross, hidden controls and snoozed tabs in the real app.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { launch, until, wait } from './harness.mjs'

const pages = { '/a': '<title>Alpha</title>', '/b': '<title>Beta</title>', '/c': '<title>Gamma</title>', '/new': '<title>Neu</title>' }
let h
before(async () => { h = await launch({ port: 9395, pages }) })
after(() => h?.close())

test('opening the command bar on a page shows recent visits (not matches for its address), with a cross that forgets one', async () => {
  for (const p of ['a', 'b', 'c']) { await h.go(`${h.origin}/${p}`); await until(() => h.tabs().then((t) => t.some((x) => x.title === { a: 'Alpha', b: 'Beta', c: 'Gamma' }[p])), `${p} loaded`) }
  await h.press('Ctrl+L')
  await until(() => h.screen().then((s) => s === 'command'), 'command bar open')
  await until(() => h.ui.evaluate(() => document.querySelectorAll('#cmd-list .cmd-row .cmd-x').length >= 2), 'history rows have a cross')
  const titles = () => h.ui.evaluate(() => [...document.querySelectorAll('#cmd-list .cmd-row .cmd-x')].map((x) => x.parentElement.querySelector('.t').textContent))
  assert.ok((await titles()).includes('Beta'))
  await h.ui.locator('#cmd-list .cmd-row', { hasText: 'Beta' }).hover()
  assert.equal(await h.ui.evaluate(() => getComputedStyle(document.querySelector('#cmd-list .cmd-row:hover .cmd-x')).display !== 'none'), true)
  await h.ui.locator('#cmd-list .cmd-row', { hasText: 'Beta' }).locator('.cmd-x').click()
  await until(async () => !(await titles()).includes('Beta'), 'Beta forgotten')
  assert.equal(await h.screen(), 'command') // the click on the cross did not open the page or close the bar
  const rows = await h.ui.evaluate(() => window.gus.invoke('lib:list', 'history', ''))
  assert.equal(rows.some((r) => r.title === 'Beta'), false)
})

test('buttons are hidden until the pointer is near the top edge', async () => {
  await h.ui.keyboard.press('Escape')
  await until(() => h.screen().then((s) => s === 'browse'), 'back in browse')
  const op = () => h.ui.evaluate(() => ['#btn-back', '#wincontrols', '#btn-settings'].map((s) => getComputedStyle(document.querySelector(s)).opacity))
  await h.ui.evaluate(() => window.gus.invoke('config:set', 'appearance', 'hide_controls', false))
  await until(async () => (await op()).every((o) => o === '1'), 'visible by default')
  await h.ui.evaluate(() => window.gus.invoke('config:set', 'appearance', 'hide_controls', true))
  assert.equal(await h.ui.evaluate(() => document.body.hasAttribute('data-hide-controls')), true)
  await until(async () => (await op()).every((o) => o === '0'), 'controls invisible')
  await h.ui.evaluate(() => document.body.setAttribute('data-near', ''))
  await until(async () => (await op()).slice(0, 2).every((o) => o === '1'), 'top controls visible when near')
  await h.ui.evaluate(() => document.body.removeAttribute('data-near'))
  await h.ui.evaluate(() => window.gus.invoke('config:set', 'appearance', 'hide_controls', false))
  await until(async () => (await op()).every((o) => o === '1'), 'setting off shows them')
  await h.ui.evaluate(() => window.gus.invoke('config:set', 'appearance', 'hide_controls', true))
})

test('snooze closes the tab and writes the list; the list shows with "!" and a row brings it back', async () => {
  await h.go(`${h.origin}/new`)
  await until(() => h.tabs().then((t) => t.some((x) => x.title === 'Neu')), 'page loaded')
  const before = (await h.tabs()).length
  await h.ui.evaluate(() => window.gus.invoke('cmd:run', 'snooze_week'))
  await until(() => h.tabs().then((t) => t.length === before - 1), 'tab closed')
  const file = await until(() => { try { const j = JSON.parse(readFileSync(join(h.profile, 'snoozed.json'), 'utf8')); return j.length ? j : null } catch { return null } }, 'snoozed.json')
  assert.match(file[0].url, /\/new$/)
  assert.ok(file[0].due > Date.now())
  const rows = await h.ui.evaluate(() => window.gus.invoke('suggest', '!'))
  assert.equal(rows.length, 1)
  assert.match(rows[0].url, /^snz:/)
  await h.ui.evaluate((id) => window.gus.invoke('cmd:run', id), rows[0].url)
  await until(() => h.tabs().then((t) => t.some((x) => x.title === 'Neu')), 'tab is back')
  assert.equal((await h.ui.evaluate(() => window.gus.invoke('suggest', '!'))).length, 0)
})
