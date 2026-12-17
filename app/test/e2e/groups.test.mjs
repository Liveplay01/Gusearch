// Tab groups: header row, collapse, drag rules via the same channels the UI uses, session file.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { launch, until } from './harness.mjs'

let h
before(async () => { h = await launch({ port: 9356, config: '[tabs]\nhome = "about:blank"\n', pages: { '/a': '<title>Seite A</title>', '/b': '<title>Seite B</title>', '/c': '<title>Seite C</title>', '/d': '<title>Seite D</title>' } }) })
after(() => h?.close())

const rows = () => h.ui.evaluate(() => [...document.querySelectorAll('#tabs > .tab:not([data-closing]), #tabs > .tab-group')].map((e) => e.classList.contains('tab-group')
  ? { group: e.querySelector('.gname').textContent, n: Number(e.querySelector('.gcount').textContent), collapsed: e.dataset.collapsed === 'true' }
  : { tab: e.querySelector('.title').textContent, hidden: e.hidden, group: e.dataset.group ?? '' }))
const idOf = (title) => h.ui.evaluate((t) => Number([...document.querySelectorAll('.tab')].find((e) => e.querySelector('.title').textContent === t).dataset.id), title)
const names = async () => (await rows()).map((r) => r.tab ?? `[${r.group}]`)

test('open four tabs, group the second: a header appears above it', async () => {
  for (const p of ['a', 'b', 'c', 'd']) {
    await h.press('Ctrl+T')
    await h.go(`${h.origin}/${p}`)
  }
  await until(async () => (await h.tabs()).filter((t) => t.title.startsWith('Seite')).length === 4, 'four tabs')
  const b = await idOf('Seite B')
  await h.ui.evaluate((id) => window.gus.invoke('tab:group', id, 'new'), b)
  await until(async () => (await rows()).some((r) => r.group === 'Gruppe' && r.n === 1), 'group header')
  const r = await names()
  assert.deepEqual(r.slice(r.indexOf('[Gruppe]')), ['[Gruppe]', 'Seite B', 'Seite C', 'Seite D'])
  await h.ui.keyboard.press('Escape') // the new group starts in rename mode
})

test('a tab added to the group moves behind its last member', async () => {
  const d = await idOf('Seite D')
  const gid = await h.ui.evaluate(() => document.querySelector('.tab-group').dataset.group)
  await h.ui.evaluate(([id, g]) => window.gus.invoke('tab:group', id, g), [d, gid])
  await until(async () => (await rows()).some((r) => r.n === 2), 'two members')
  const tabs = await rows()
  const head = tabs.findIndex((x) => x.group === 'Gruppe' && x.n === 2)
  assert.deepEqual(tabs.slice(head + 1).map((x) => x.tab), ['Seite B', 'Seite D', 'Seite C'], 'D jumped over C into the run')
  assert.deepEqual(tabs.slice(head + 1).map((x) => !!x.group), [true, true, false], 'C stays outside')
})

test('collapsing hides the members except the selected one; clicking the header again shows them', async () => {
  await h.ui.locator('.tab-group').click()
  await until(async () => (await rows()).find((r) => r.n)?.collapsed === true, 'collapsed')
  const selected = (await h.tabs()).find((t) => t.selected)
  await until(async () => (await rows()).filter((r) => r.tab && r.group).every((r) => r.hidden === (r.tab !== selected?.title)), 'members folded away') // rows fold shut, then hide
  await h.ui.locator('.tab-group').click()
  await until(async () => (await rows()).filter((r) => r.tab && r.group).every((r) => !r.hidden), 'expanded')
})

test('rename by double click; the name survives in session.json with the group id on the tabs', async () => {
  await h.ui.locator('.tab-group').dblclick()
  await h.ui.locator('.tab-group input').fill('Arbeit')
  await h.ui.keyboard.press('Enter')
  await until(async () => (await rows()).some((r) => r.group === 'Arbeit'), 'renamed ' + JSON.stringify(await rows()))
  await until(() => { try { return /Arbeit/.test(readFileSync(join(h.profile, 'session.json'), 'utf8')) } catch { return false } }, 'session saved', 4000)
  const s = JSON.parse(readFileSync(join(h.profile, 'session.json'), 'utf8'))
  assert.equal(s.groups.length, 1)
  assert.equal(s.groups[0].name, 'Arbeit')
  assert.equal(s.tabs.filter((t) => t.groupId === s.groups[0].id).length, 2)
})

test('dropping a tab above the first member leaves the group; the group dissolves when its last tab goes', async () => {
  const b = await idOf('Seite B')
  const a = await idOf('Seite A')
  await h.ui.evaluate(([x, before]) => window.gus.invoke('tab:move', x, before), [b, a])
  await until(async () => !(await rows()).some((r) => r.group && r.tab === 'Seite B'), 'B left the group')
  const d = await idOf('Seite D')
  await h.ui.evaluate((id) => window.gus.invoke('tab:group', id, null), d)
  await until(async () => (await rows()).every((r) => r.tab === undefined || !r.group), 'no tab grouped')
  assert.equal((await rows()).filter((r) => !r.tab).length, 0, 'no header left')
})
