// Start page widgets in the real app: switched on from the library's channel, fed by main, usable, and empty of personal data in a private window.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { WIDGETS } from '../../src/core/widgets.ts'
import { launch, until, wait } from './harness.mjs'

let h
before(async () => {
  h = await launch({ port: 9344, pages: { '/article': '<title>Ein Artikel</title>Text' } })
  await h.go(`http://${h.origin}/article`)
  await until(async () => (await h.tabs()).some((t) => t.title === 'Ein Artikel'), 'article loaded')
  await h.ui.evaluate(() => window.gus.invoke('cmd:run', 'read_later'))
  await h.newTab()
  for (const w of WIDGETS) await h.ui.evaluate((id) => window.gus.invoke('block:toggle', id, true), `widget-${w}`)
  await until(() => h.ui.evaluate((n) => document.querySelectorAll('#blocks-start .widget').length === n, WIDGETS.length), 'widgets on the start page')
})
after(() => h?.close().catch(() => {}))

const widget = (kind) => h.ui.locator(`.widget[data-w="${kind}"]`)

test('the start page scrolls instead of cutting widgets off, and nothing overflows sideways', async () => {
  const r = await h.ui.evaluate(() => {
    const s = document.getElementById('start')
    s.scrollTop = 0
    return { top: s.firstElementChild && s.querySelector('h1').getBoundingClientRect().top - s.getBoundingClientRect().top, wide: s.scrollWidth - s.clientWidth, scrolls: getComputedStyle(s).overflowY }
  })
  assert.ok(r.top >= 0, 'the top is reachable')
  assert.ok(r.wide <= 1)
  assert.equal(r.scrolls, 'auto')
})

test('the reading list shows what was saved and ticking it off removes it', async () => {
  await until(async () => (await widget('readlater').innerText()).includes('Ein Artikel'), 'saved article')
  await widget('readlater').locator('.icon-btn').click()
  await until(async () => (await widget('readlater').innerText()).includes('Noch nichts gemerkt'), 'empty again')
})

test('a task is added, survives a redraw and is deleted', async () => {
  await widget('todo').locator('.field').fill('Milch kaufen')
  await widget('todo').locator('.field').press('Enter')
  await until(async () => (await widget('todo').innerText()).includes('Milch kaufen'), 'task')
  await h.ui.evaluate(() => window.gus.invoke('block:toggle', 'widget-calendar', false))
  await h.ui.evaluate(() => window.gus.invoke('block:toggle', 'widget-calendar', true))
  await until(async () => (await widget('todo').innerText()).includes('Milch kaufen'), 'still there')
  await widget('todo').locator('.icon-btn').click()
  await until(async () => (await widget('todo').innerText()).includes('Noch keine Aufgabe'), 'deleted')
})

test('calendar marks today, countdown counts, weather asks nothing without a place', async () => {
  assert.equal(await widget('calendar').locator('[data-today]').innerText(), String(new Date().getDate()))
  const d = new Date(Date.now() + 3 * 86_400_000)
  const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  await widget('countdown').locator('input[type=text]').fill('Urlaub')
  await widget('countdown').locator('input[type=date]').fill(date)
  await widget('countdown').locator('.solid').click()
  await until(async () => /3\s+Tage bis Urlaub/.test(await widget('countdown').innerText()), 'countdown')
  assert.match(await widget('weather').innerText(), /Open-Meteo erfährt den Ort/)
  assert.deepEqual(h.errors, [])
})

test('a private window gets no personal data', async () => {
  await h.ui.evaluate(() => window.gus.invoke('tab:new-private'))
  const other = await until(() => h.browser.contexts().flatMap((c) => c.pages()).find((p) => p !== h.ui && p.url().endsWith('/ui/index.html')), 'private window')
  await until(() => other.evaluate(() => document.body.hasAttribute('data-priv')), 'marked private')
  const data = await other.evaluate(() => window.gus.invoke('widgets:data'))
  assert.equal(data.private, true)
  assert.deepEqual([data.readlater, data.downloads, data.marks, data.snoozed, data.screentime.top].map((x) => x.length), [0, 0, 0, 0, 0])
  await wait(200)
})
