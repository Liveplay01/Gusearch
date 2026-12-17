// First start: a fresh profile shows the welcome card; the look applies at once; finishing it writes the "done" marker and the start page greets.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { launch, until } from './harness.mjs'

let h
before(async () => { h = await launch({ port: 9373, env: { GUS_WELCOME: '1' }, pages: {} }) })
after(() => h?.close())

test('a fresh profile shows the tour, then import and look; a look applies, finishing writes the marker', async () => {
  await until(() => h.ui.evaluate(() => !document.getElementById('welcome').hidden), 'welcome shown')
  assert.equal(await h.ui.evaluate(() => document.querySelectorAll('#w-dots i').length), 7)
  assert.equal(await h.ui.evaluate(() => document.querySelectorAll('#w-roll, #w-original').length), 2)
  // a station answers a touch: the scene switches state and the button says so
  await h.ui.click('[data-step="1"] .t-try')
  const pressed = await h.ui.evaluate(() => document.querySelector('[data-step="1"] .t-try').getAttribute('aria-pressed'))
  const after = await h.ui.evaluate(() => document.querySelector('[data-step="1"] .mini').hasAttribute('data-after'))
  assert.equal(pressed, String(after))
  assert.equal(await h.ui.evaluate(() => document.getElementById('w-skip').textContent), 'Rundgang überspringen')
  assert.equal(await h.ui.evaluate(() => document.querySelectorAll('.w-step[data-tour]').length), 5)
  await h.ui.click('#w-next')
  await until(() => h.ui.evaluate(() => !document.querySelector('[data-step="2"]').hidden), 'station 2')
  await h.ui.click('#w-skip') // the tour can be skipped: straight to the import step
  await until(() => h.ui.evaluate(() => !document.querySelector('[data-step="6"]').hidden), 'import step')
  assert.equal(await h.ui.evaluate(() => document.getElementById('w-skip').textContent), 'Überspringen')
  await h.ui.click('#w-next')
  await until(() => h.ui.evaluate(() => !document.querySelector('[data-step="7"]').hidden), 'look step')
  await h.ui.click('#w-roll') // a random design: the accent is a colour of its own
  await until(() => h.ui.evaluate(() => document.documentElement.dataset.accent === 'custom'), 'rolled accent')
  await h.ui.click('#w-next') // last step: "Los geht's"
  await until(() => h.ui.evaluate(() => document.getElementById('welcome').hidden), 'welcome closed')
  await until(() => existsSync(join(h.profile, 'welcome.done')), 'marker file')
})

test('the start page greets and shows the empty hint', async () => {
  const t = await h.ui.evaluate(() => ({ greet: document.getElementById('start-greet').textContent, hint: document.getElementById('start-hint').hidden }))
  assert.match(t.greet, /Gute|Noch wach/)
  assert.equal(t.hint, false)
})
