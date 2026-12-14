// Pinned tabs as in Zen: moving between tabs, pins, folders, groups and essentials, and who may sleep.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { launch, until } from './harness.mjs'

let h
before(async () => { h = await launch({ port: 9372, pages: { '/a': '<title>Seite A</title>', '/b': '<title>Seite B</title>' }, env: { GUS_TEST_SKEW_MIN: '600' } }) })
after(() => h?.close())

const ws = () => JSON.parse(readFileSync(join(h.profile, 'workspace.json'), 'utf8'))
const row = (title) => h.ui.locator('#tabs .tab', { hasText: title })
const move = (item, to) => h.ui.evaluate(([i, t]) => window.gus.invoke('item:move', i, t), [item, to])
const list = () => h.ui.evaluate(() => [...document.querySelectorAll('#tabs > :is(.tab, .tab-group, .pin-line):not([data-closing]):not([hidden])')].map((e) => (e.classList.contains('pin-line') ? '---' : e.classList.contains('tab-group') ? `[${e.querySelector('.gname').textContent}]` : e.querySelector('.title').textContent)))

test('a tab is dragged above the line and becomes a pin, and back', async () => {
  await h.go(`${h.origin}/a`)
  await until(() => row('Seite A').count().then((n) => n === 1), 'A open')
  await h.newTab()
  await h.go(`${h.origin}/b`)
  await until(() => row('Seite B').count().then((n) => n === 1), 'B open')
  // with nothing pinned yet the drop zone appears only while dragging
  const src = await row('Seite A').boundingBox()
  await h.ui.mouse.move(src.x + 20, src.y + src.height / 2)
  await h.ui.mouse.down()
  await h.ui.mouse.move(src.x + 20, src.y - 8, { steps: 6 })
  await until(() => h.ui.locator('.pin-line').isVisible(), 'drop zone')
  const zone = await h.ui.locator('.pin-line').boundingBox()
  await h.ui.mouse.move(zone.x + 20, zone.y + zone.height / 2, { steps: 6 })
  await h.ui.mouse.up()
  await until(async () => (await row('Seite A').getAttribute('data-pin')) !== null, 'pinned by drag')
  assert.deepEqual(await list(), ['Seite A', '---', 'Seite B'])
  await row('Seite A').dragTo(row('Seite B'), { targetPosition: { x: 40, y: 4 } })
  await until(async () => (await row('Seite A').getAttribute('data-pin')) === null, 'unpinned by drag')
  assert.equal(ws().pins.length, 0)
})

test('folders: a group becomes a pin folder, moves to the essentials one by one, and back to a group', async () => {
  const id = async (title) => Number(await row(title).getAttribute('data-id'))
  await move({ kind: 'tab', id: await id('Seite A') }, { zone: 'pinned', folder: ['Arbeit'] })
  await until(() => ws().pins[0]?.folder?.[0] === 'Arbeit', 'pinned into a folder')
  await until(async () => (await list()).includes('[Arbeit]'), 'folder shown')
  await move({ kind: 'folder', path: ['Arbeit'] }, { zone: 'tabs' })
  await until(() => ws().pins.length === 0, 'folder is no pin any more')
  await until(() => h.ui.locator('#tabs .tab-group[data-group] .gname').textContent().then((t) => t === 'Arbeit'), 'it is a group')
  const gid = await h.ui.locator('#tabs .tab-group[data-group]').getAttribute('data-group')
  await move({ kind: 'group', id: gid }, { zone: 'pinned', folder: [] })
  await until(() => ws().pins[0]?.folder?.[0] === 'Arbeit', 'group pinned as folder')
  await move({ kind: 'pin', id: ws().pins[0].id }, { zone: 'essential' })
  await until(() => h.ui.locator('#pins .pin[data-essential]').count().then((n) => n === 1), 'essential tile')
  await move({ kind: 'pin', id: ws().pins[0].id }, { zone: 'pinned', folder: [] })
  await until(() => ws().pins[0].essential === undefined, 'back in the list')
})

test('pinned tabs do not sleep on their own, other tabs do', async () => {
  // the test clock is 10 hours ahead: every unpinned background tab is overdue
  await row('Seite B').click()
  await row('Seite A').click()
  await until(async () => (await row('Seite B').getAttribute('data-state')) === 'sleeping', 'B fell asleep')
  await row('Seite B').click()
  await new Promise((r) => setTimeout(r, 1500)) // three sleep scans
  assert.notEqual(await row('Seite A').getAttribute('data-state'), 'sleeping')
  assert.deepEqual(h.errors, [])
})
