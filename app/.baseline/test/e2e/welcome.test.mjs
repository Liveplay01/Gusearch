// First start: a fresh profile shows the welcome card; the look applies at once; finishing it writes the "done" marker and the start page greets.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { launch, until } from './harness.mjs'

let h
before(async () => { h = await launch({ port: 9373, env: { GUS_WELCOME: '1' }, pages: {} }) })
after(() => h?.close())

test('a fresh profile shows the welcome card, a look applies, finishing writes the marker', async () => {
  await until(() => h.ui.evaluate(() => !document.getElementById('welcome').hidden), 'welcome shown')
  assert.equal(await h.ui.evaluate(() => document.querySelectorAll('#w-looks button').length), 5)
  await h.ui.click('#w-next') // step 2: no browser picked, so no import runs
  await until(() => h.ui.evaluate(() => !document.querySelector('[data-step="2"]').hidden), 'step 2')
  await h.ui.click('#w-looks button:nth-child(3)') // Glas: violet
  await until(() => h.ui.evaluate(() => document.documentElement.dataset.accent === 'violet'), 'accent violet')
  await h.ui.click('#w-next')
  await h.ui.click('#w-next') // last step: "Los geht's"
  await until(() => h.ui.evaluate(() => document.getElementById('welcome').hidden), 'welcome closed')
  await until(() => existsSync(join(h.profile, 'welcome.done')), 'marker file')
})

test('the start page greets and shows the empty hint', async () => {
  const t = await h.ui.evaluate(() => ({ greet: document.getElementById('start-greet').textContent, hint: document.getElementById('start-hint').hidden }))
  assert.match(t.greet, /Gute|Noch wach/)
  assert.equal(t.hint, false)
})
