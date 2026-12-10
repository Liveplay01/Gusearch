// Sleeping tabs: clock skewed by 30 minutes, so the 20-minute default applies at once to every inactive tab.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { launch, until } from './harness.mjs'

let h
before(async () => { h = await launch({ port: 9334, env: { GUS_TEST_SKEW_MIN: '30' }, pages: { '/a': '<title>Seite A</title>', '/b': '<title>Seite B</title>' } }) })
after(() => h?.close())

test('inactive tabs fall asleep, the active one stays awake, a sleeping tab wakes on click and keeps its title', async () => {
  await h.go(`${h.origin}/a`)
  await until(async () => (await h.tabs())[0]?.title === 'Seite A', 'title A')
  await h.press('Ctrl+T')
  await until(async () => (await h.tabs()).length === 2, 'second tab')
  await h.ui.keyboard.press('Escape')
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
