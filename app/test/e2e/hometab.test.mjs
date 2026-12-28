// tabs.new_tab = "home": the usual start page stays, the person's website stands below it as a card. Never in private windows.
import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { launch, until, wait } from './harness.mjs'

let h
before(async () => {
  h = await launch({ port: 9517, pages: {
    '/start': '<title>Start</title><body style="margin:0"><input autofocus><a id="a" href="/a" style="display:block;height:60px">weiter</a><form action="/sent"><button id="b">Senden</button></form>',
    '/a': '<title>A</title>', '/sent': '<title>Gesendet</title>', '/other': '<title>Andere</title>',
  } })
})
after(() => h?.close())

const count = async () => (await h.tabs()).length
const starts = () => h.hits.filter((u) => u === '/start').length
const set = (key, value) => h.ui.evaluate(([k, v]) => window.gus.invoke('config:set', 'tabs', k, v), [key, value])
const shown = (sel) => h.ui.isVisible(sel)
const hole = () => h.ui.evaluate(() => document.getElementById('start').style.clipPath !== '')
// Both in screen pixels: the shell has a zoom of its own (appearance.ui_scale).
const inner = (path) => h.page(path).evaluate(() => [innerWidth * devicePixelRatio, innerHeight * devicePixelRatio])
const box = () => h.ui.evaluate(() => { const r = document.getElementById('home-view').getBoundingClientRect(); return [r.width * devicePixelRatio, r.height * devicePixelRatio] })
const near = (a, b) => a.every((v, i) => Math.abs(v - b[i]) <= 3)

test('without an address a new tab opens the search as before', async () => {
  await set('new_tab', 'home')
  const n = await count()
  await h.press('Ctrl+T')
  await until(async () => (await h.screen()) === 'command', 'command bar')
  assert.equal(await count(), n)
  assert.equal(await shown('#home-card'), false)
})

test('the settings field takes the address and refuses nonsense', async () => {
  await h.ui.evaluate(() => window.gus.invoke('screen:set', 'settings'))
  const enter = (v) => h.ui.evaluate((value) => { const f = document.getElementById('tabs-home'); f.value = value; f.dispatchEvent(new Event('change')) }, v)
  const bad = () => h.ui.evaluate(() => document.getElementById('tabs-home').getAttribute('aria-invalid') === 'true')
  await enter('start')
  await until(bad, 'refused')
  await enter(`http://${h.origin}/start`)
  await until(async () => !(await bad()), 'accepted')
  assert.equal(starts(), 0, 'nothing loads while the start page is out of sight')
})

test('Ctrl+T shows the start page with the website below it, without a tab for it', async () => {
  await h.press('Ctrl+T')
  await until(hole, 'website is there')
  const n = await count()
  assert.equal(await h.screen(), 'browse')
  assert.equal(await shown('#start-greet'), true)
  assert.equal(await shown('#home-card'), true)
  const [top, card] = await h.ui.evaluate(() => ['.start-top', '.home-card'].map((s) => { const r = document.querySelector(s).getBoundingClientRect(); return [r.top, r.bottom, r.height] }))
  assert.ok(top[1] <= card[0], 'below the start page')
  assert.ok(card[2] > top[2], 'the larger part')
  await until(async () => near(await inner('/start'), await box()), 'the page fills the card')
  assert.equal(starts(), 1)
  await wait(500) // the page has asked for the focus by now
  assert.equal(await h.ui.evaluate(() => document.activeElement?.id), 'pill')
  await h.ui.keyboard.press('x')
  await until(async () => (await h.screen()) === 'command', 'search opens')
  assert.equal(await h.ui.evaluate(() => document.getElementById('cmd-input').value), 'x')
  await h.ui.evaluate(() => document.querySelector('.new-tab').click())
  await until(async () => (await h.screen()) === 'browse' && await hole(), 'back on the start page by the button')
  assert.equal(starts(), 1, 'kept, not loaded again')
  assert.equal(await count(), n)
})

test('the card follows the size of the start page', async () => {
  const old = await box()
  const clock = (on) => h.ui.evaluate((v) => window.gus.invoke('config:set', 'start', 'clock', v), on)
  await clock(true)
  await until(async () => !near(await box(), old) && near(await inner('/start'), await box()), 'smaller below the clock')
  await clock(false)
  await until(async () => near(await box(), old) && near(await inner('/start'), old), 'and back')
})

test('a form stays in the card, a link opens as a tab', async () => {
  const n = await count()
  await h.page('/start').click('#b')
  await until(() => h.page('/sent'), 'form inside the card')
  assert.equal(await count(), n)
  await set('home', `http://${h.origin}/other`)
  await until(() => h.page('/other'), 'new address replaces the page')
  await set('home', `http://${h.origin}/start`)
  await until(() => h.page('/start') && !h.page('/other'), 'first address again')
  await until(hole, 'live')
  await h.page('/start').hover('#a')
  await wait(200)
  void h.page('/start').click('#a').catch(() => {}) // the card leaves the screen under the click, so its end is never reported
  await until(async () => (await h.tabs()).some((t) => t.title === 'A' && t.selected), 'link as a tab')
  assert.equal(await shown('#start'), false)
})

test('the button opens the website as a tab; a page that fails says so', async () => {
  await h.press('Ctrl+T')
  await until(hole, 'card')
  await h.ui.click('#home-open')
  await until(async () => (await h.tabs()).some((t) => t.title === 'Start' && t.selected), 'as a tab')
  await set('home', 'http://127.0.0.1:9/')
  await h.press('Ctrl+T')
  await until(() => shown('#home-retry'), 'error with a way out')
  assert.equal(await hole(), false)
  assert.notEqual(await h.ui.textContent('#home-note'), '')
  await set('home', `http://${h.origin}/start`)
  await until(hole, 'fine again')
})

test('after a failure the next start page tries again by itself', async () => {
  await set('home', 'http://127.0.0.1:9/')
  await until(() => shown('#home-retry'), 'failed')
  await h.ui.evaluate(() => window.gus.invoke('screen:set', 'settings'))
  await until(() => h.ui.evaluate(() => document.getElementById('start').offsetWidth === 0), 'start page away')
  await h.ui.evaluate(() => { window.phases = []; window.gus.on('home', (s) => window.phases.push(s.phase)) })
  await h.ui.evaluate(() => window.gus.invoke('screen:set', 'browse'))
  await h.press('Ctrl+T')
  await until(() => h.ui.evaluate(() => window.phases[0] === 'loading' && window.phases.includes('error')), 'loaded again')
})

test('a private window keeps the plain start page', async () => {
  const before = starts()
  const shells = () => h.browser.contexts()[0].pages().filter((p) => p.url().endsWith('/ui/index.html'))
  await h.press('Ctrl+Shift+N')
  const priv = await until(() => shells().find((p) => p !== h.ui), 'private window')
  await until(() => priv.evaluate(() => !!document.querySelector('.new-tab') && !!document.body.dataset.screen), 'shell ready')
  assert.equal(await priv.isVisible('#home-card'), false)
  await priv.evaluate(() => document.querySelector('.new-tab').click())
  await until(async () => (await priv.evaluate(() => document.body.dataset.screen)) === 'command', 'command bar')
  await wait(400)
  assert.equal(starts(), before)
  assert.deepEqual(h.errors, [])
})
