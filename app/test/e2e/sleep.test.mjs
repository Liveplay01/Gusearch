// Sleeping tabs: clock skewed by 30 minutes, so the 20-minute default applies at once to every inactive tab.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { launch, until, wait } from './harness.mjs'

let h
before(async () => { h = await launch({ port: 9334, env: { GUS_TEST_SKEW_MIN: '30' }, pages: { '/a': '<title>Seite A</title>', '/b': '<title>Seite B</title>' } }) })
after(() => h?.close())

test('inactive tabs fall asleep, the active one stays awake, a sleeping tab wakes on click and keeps its title', async () => {
  await h.go(`${h.origin}/a`)
  await until(async () => (await h.tabs())[0]?.title === 'Seite A', 'title A')
  await h.newTab()
  await h.go(`${h.origin}/b`)
  await until(async () => (await h.tabs())[1]?.title === 'Seite B', 'title B')
  await until(async () => (await h.tabs())[0].state === 'sleeping', 'first tab asleep')
  const t = await h.tabs()
  assert.equal(t[0].title, 'Seite A')
  assert.equal(t[1].state, '')
  assert.equal(h.page(`${h.origin}/a`), undefined, 'no renderer page for the sleeping tab')
  await h.ui.locator('.tab').first().click()
  await until(() => h.page(`${h.origin}/a`), 'page A awake again')
  await until(async () => (await h.tabs())[1].state === 'sleeping', 'second tab now asleep')
})

test('a pointer that rests on a sleeping tab loads nothing; the press loads its page before the click', async () => {
  await until(async () => (await h.tabs())[1].state === 'sleeping', 'second tab asleep')
  assert.equal(h.page(`${h.origin}/b`), undefined, 'asleep: no renderer page')
  const loads = () => h.hits.filter((u) => u === '/b').length
  const before = loads()
  await h.ui.locator('.tab').nth(1).hover()
  await wait(400) // longer than the 120 ms after which the connection is opened
  assert.equal(h.page(`${h.origin}/b`), undefined, 'resting on it costs no renderer')
  assert.equal(loads(), before, 'and loads nothing')
  await h.ui.locator('.tab').nth(1).dispatchEvent('pointerdown', { button: 0 }) // the press alone, no click
  // Asked of the server, not of the renderer: the test clock puts the warmed tab back to sleep within 500 ms, too soon to count on seeing its page.
  await until(() => loads() > before, 'page B loads with the press', 3000)
  assert.equal((await h.tabs())[1].selected, false, 'warmed in the background, not selected')
})
