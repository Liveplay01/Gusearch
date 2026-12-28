// tabs.new_tab = "home": a new tab opens the home address, typing goes to the address bar, private windows keep the own page
import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { launch, until, wait } from './harness.mjs'

let h
before(async () => {
  h = await launch({ port: 9517, pages: { '/start': '<title>Start</title><input autofocus>', '/a': '<title>A</title>' } })
})
after(() => h?.close())

const count = async () => (await h.tabs()).length
const starts = () => h.hits.filter((u) => u === '/start').length
const set = (key, value) => h.ui.evaluate(([k, v]) => window.gus.invoke('config:set', 'tabs', k, v), [key, value])

test('without an address a new tab stays the own page', async () => {
  await set('new_tab', 'home')
  const n = await count()
  await h.press('Ctrl+T')
  await until(async () => (await h.screen()) === 'command', 'command bar')
  assert.equal(await count(), n)
})

test('the settings field takes the address and refuses nonsense', async () => {
  await h.ui.evaluate(() => window.gus.invoke('screen:set', 'settings'))
  const enter = (v) => h.ui.evaluate((value) => { const f = document.getElementById('tabs-home'); f.value = value; f.dispatchEvent(new Event('change')) }, v)
  const bad = () => h.ui.evaluate(() => document.getElementById('tabs-home').getAttribute('aria-invalid') === 'true')
  await enter('start')
  await until(bad, 'refused')
  await enter(`http://${h.origin}/start`)
  await until(async () => !(await bad()), 'accepted')
})

test('Ctrl+T and the button open the address, typing goes to the address bar', async () => {
  const n = await count()
  await h.press('Ctrl+T')
  await until(async () => (await count()) === n + 1 && starts() === 1, 'home tab by key')
  assert.equal(await h.screen(), 'browse')
  await until(() => h.page('/start'), 'page')
  await wait(500) // the page has loaded and asked for the focus by now
  assert.equal(await h.ui.evaluate(() => document.activeElement?.id), 'pill')
  await h.ui.keyboard.press('x')
  await until(async () => (await h.screen()) === 'command', 'search opens')
  assert.equal(await h.ui.evaluate(() => document.getElementById('cmd-input').value), 'x')
  await h.ui.evaluate(() => document.querySelector('.new-tab').click())
  await until(async () => (await count()) === n + 2 && starts() === 2, 'home tab by button')
})

test('a private window keeps the own page', async () => {
  const before = starts()
  const shells = () => h.browser.contexts()[0].pages().filter((p) => p.url().endsWith('/ui/index.html'))
  await h.press('Ctrl+Shift+N')
  const priv = await until(() => shells().find((p) => p !== h.ui), 'private window')
  await until(() => priv.evaluate(() => !!document.querySelector('.new-tab') && !!document.body.dataset.screen), 'shell ready')
  await priv.evaluate(() => document.querySelector('.new-tab').click())
  await until(async () => (await priv.evaluate(() => document.body.dataset.screen)) === 'command', 'command bar')
  await wait(400)
  assert.equal(starts(), before)
  assert.deepEqual(h.errors, [])
})
