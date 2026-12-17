// Theme schedule, tab radius, sidebar tint, accent per space, accent from the page's theme-color.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { launch, until } from './harness.mjs'

let h
before(async () => {
  h = await launch({ port: 9355, pages: {
    '/a': '<title>Ohne Farbe</title><h1>A</h1>',
    '/c': '<meta name="theme-color" content="#2F6FE4"><title>Mit Farbe</title><h1>C</h1>',
  } })
})
after(() => h?.close())

const set = (s, k, v) => h.ui.evaluate(([a, b, c]) => window.gus.invoke('config:set', a, b, c), [s, k, v])
const root = (f, ...args) => h.ui.evaluate(f, args.length ? args : undefined)
const accentVar = () => root(() => document.documentElement.style.getPropertyValue('--accent').toUpperCase())

test('schedule theme: dark inside the window, light outside', async () => {
  assert.equal((await set('appearance', 'theme', 'schedule')).ok, true)
  assert.equal((await set('appearance', 'dark_from', '00:00')).ok, true)
  assert.equal((await set('appearance', 'dark_until', '23:59')).ok, true)
  await until(() => root(() => document.documentElement.dataset.theme === 'dark'), 'dark in window')
  assert.equal((await set('appearance', 'dark_from', '08:00')).ok, true)
  assert.equal((await set('appearance', 'dark_until', '08:00')).ok, true) // empty window = never dark
  await until(() => root(() => document.documentElement.dataset.theme === 'light'), 'light outside')
  assert.equal((await set('appearance', 'dark_from', '25:00')).ok, false)
  assert.equal((await set('appearance', 'theme', 'light')).ok, true)
})

test('a square shape reaches pills, boxes and dots, not only the tabs', async () => {
  const radiusOf = (sel) => h.ui.evaluate((s) => getComputedStyle(document.querySelector(s)).borderTopLeftRadius, sel)
  assert.equal((await set('appearance', 'tab_radius', 0)).ok, true)
  await until(async () => (await radiusOf('.pill')) === '0px', 'address bar square')
  assert.equal(await radiusOf('.icon-btn'), '0px', 'buttons')
  assert.equal(await radiusOf('.swatch'), '0px', 'colour dots')
  assert.equal(await radiusOf('.switch'), '0px', 'switches')
  assert.equal((await set('appearance', 'tab_radius', 'round')).ok, true)
  await until(async () => (await radiusOf('.pill')) === '999px', 'original again')
})

test('tab radius takes any pixel value, the slider writes a number', async () => {
  assert.equal((await set('appearance', 'tab_radius', 14)).ok, true)
  await until(() => root(() => document.documentElement.style.getPropertyValue('--radius-tab') === '14px'), '14px')
  assert.equal((await set('appearance', 'tab_radius', 99)).ok, false)
  await h.ui.evaluate(() => { const r = document.getElementById('radius-range'); r.value = '6'; r.dispatchEvent(new Event('input')); r.dispatchEvent(new Event('change')) })
  await until(() => root(() => document.documentElement.style.getPropertyValue('--radius-tab') === '6px'), 'slider 6px')
  assert.equal((await set('appearance', 'tab_radius', 'pill')).ok, true)
  await until(() => root(() => document.documentElement.style.getPropertyValue('--radius-tab') === '999px'), 'pill')
})

test('window glass styles switch their rendered material', async () => {
  for (const style of ['aero', 'mica', 'acrylic']) {
    assert.equal((await set('appearance', 'style', style)).ok, true)
    await until(() => root(([v]) => document.documentElement.dataset.style === v, style), style)
  }
  assert.equal((await set('appearance', 'style', 'glass')).ok, true)
  await until(() => root(() => document.documentElement.dataset.style === 'acrylic'), 'legacy glass alias')
  assert.equal((await set('appearance', 'style', 'solid')).ok, true)
  await until(() => root(() => document.documentElement.dataset.style === 'solid'), 'solid')
})

test('sidebar tint switches the attribute and paints a gradient', async () => {
  assert.equal((await set('appearance', 'sidebar_tint', 'bold')).ok, true)
  await until(() => root(() => document.documentElement.dataset.tint === 'bold'), 'tint attr')
  assert.match(await root(() => getComputedStyle(document.querySelector('.side')).backgroundImage), /gradient/)
  assert.equal((await set('appearance', 'sidebar_tint', 'off')).ok, true)
  await until(() => root(() => getComputedStyle(document.querySelector('.side')).backgroundImage === 'none'), 'tint off')
})

test('a space can carry its own accent colour', async () => {
  await h.ui.evaluate(() => window.gus.invoke('space:add', 'Schule'))
  await until(() => root(() => document.querySelectorAll('#space-list .space-color').length === 2), 'two spaces listed')
  await h.ui.evaluate(() => window.gus.invoke('space:set', 's1')) // adding a space opens it: go back to the first
  const { readFileSync } = await import('node:fs')
  const second = (await until(() => { try { return JSON.parse(readFileSync(`${h.profile}/workspace.json`, 'utf8')).spaces[1] } catch { return null } }, 'second space saved')).id
  await h.ui.evaluate((s) => window.gus.invoke('space:color', s, '#12AB34'), second) // another space: the open one is unaffected
  await until(() => root(() => !!document.querySelector('.space-dot')), 'dot in the switcher')
  assert.equal(await accentVar(), '')
  await h.ui.evaluate(() => window.gus.invoke('space:color', 's1', 'blue')) // the open space: a preset name works too
  await until(async () => (await root(() => document.documentElement.dataset.accent)) === 'blue', 'open space takes its colour')
  await h.ui.evaluate(() => window.gus.invoke('space:color', 's1', '#AB12CD'))
  await until(async () => (await accentVar()) === '#AB12CD', 'hex colour of the open space')
  assert.equal(await root(() => document.documentElement.dataset.accent), 'custom')
  await h.ui.evaluate(() => window.gus.invoke('space:color', 's1', ''))
  await until(async () => (await accentVar()) === '', 'back to the global accent')
  await h.ui.evaluate((s) => window.gus.invoke('space:color', s, ''), second) // adding a space may open it: leave no colour behind
  assert.equal(await root(() => document.documentElement.dataset.accent), 'orange')
})

test('accent from page follows theme-color and falls back without it', async () => {
  assert.equal((await set('appearance', 'accent_from_page', true)).ok, true)
  await h.go(`${h.origin}/c`)
  await until(async () => (await accentVar()) === '#2F6FE4', 'page colour applied')
  await h.go(`${h.origin}/a`)
  await until(async () => (await accentVar()) === '', 'no colour on the next page')
  assert.equal((await set('appearance', 'accent_from_page', false)).ok, true)
})
