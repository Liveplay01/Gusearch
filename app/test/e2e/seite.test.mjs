// Tabs opened from links (loaded, in front unless middle-clicked, never asleep), the inner-only page corners and the empty address bar.
// The clock is skewed by 30 minutes, so every inactive tab that may sleep does so at once.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { launch, until, wait } from './harness.mjs'

const link = (to, top) => `<a href="${to}" target="_blank" style="position:fixed;left:0;top:${top}px;width:200px;height:100px">${to}</a>`
let h
before(async () => {
  h = await launch({ port: 9521, env: { GUS_TEST_SKEW_MIN: '30' }, pages: { '/a': `<title>Seite A</title>${link('/b', 0)}${link('/c', 120)}`, '/b': '<title>Seite B</title>', '/c': '<title>Seite C</title>', '/d': '<title>Seite D</title>' } })
})
after(() => h?.close())

const tab = async (title) => (await h.tabs()).find((t) => t.title === title)
const row = (title) => h.ui.locator('.tab:not([data-closing])', { hasText: title })
const radius = () => h.ui.evaluate(() => document.body.style.getPropertyValue('--page-radius'))
const R = 'var(--radius-window)', Z = '0px'

// A real click (the popup guard ignores synthetic ones), once the page under it is there.
async function clickPage(x, y, button) {
  const page = await until(() => h.page(`${h.origin}/a`), 'page A')
  await page.waitForLoadState('load')
  await wait(500)
  await h.ui.evaluate(([px, py, b]) => window.gus.invoke('test:page-click', px, py, b), [x, y, button])
}

test('a link that opens a new tab takes you there', async () => {
  await h.go(`${h.origin}/a`)
  await until(() => tab('Seite A'), 'A')
  await clickPage(50, 50, 'left')
  await until(async () => (await tab('Seite B'))?.selected, 'B in front')
})

test('a middle click opens the tab behind, loaded', async () => {
  await row('Seite A').click()
  await clickPage(50, 170, 'middle')
  await until(() => h.page(`${h.origin}/c`), 'C loads without being looked at')
  assert.equal((await tab('Seite A')).selected, true, 'still on A')
  assert.equal((await tab('Seite C')).state, '')
})

test('tabs from links never fall asleep; others still do', async () => {
  await h.newTab()
  await h.go(`${h.origin}/d`)
  await until(() => tab('Seite D'), 'D')
  await row('Seite A').click()
  await until(async () => (await tab('Seite D')).state === 'sleeping', 'the typed tab sleeps')
  assert.equal((await tab('Seite B')).state, '')
  assert.equal((await tab('Seite C')).state, '')
})

test('only the corner inside the frame is round, in every arrangement', async () => {
  assert.equal(await radius(), `${R} ${Z} ${Z} ${Z}`, 'tabs left')
  for (const [layout, want] of [['right', `${Z} ${R} ${Z} ${Z}`], ['top', `${Z} ${Z} ${Z} ${Z}`], ['left', `${R} ${Z} ${Z} ${Z}`]]) {
    await h.ui.evaluate((v) => window.gus.invoke('config:set', 'appearance', 'layout', v), layout)
    await until(async () => (await radius()) === want, `${layout}: ${want}`)
  }
})

test('the empty address bar has no text', async () => {
  await h.newTab()
  await until(() => h.ui.evaluate(() => document.body.hasAttribute('data-blank')), 'blank tab')
  assert.equal(await h.ui.locator('#pill-text').isVisible(), false)
  const inset = await h.ui.evaluate(() => document.getElementById('pill-ico').getBoundingClientRect().x - document.getElementById('pill').getBoundingClientRect().x)
  assert.ok(inset < 20, `the magnifier sits in the left corner: ${inset}`)
  assert.equal(await h.ui.locator('#cmd-input').getAttribute('placeholder'), null)
  assert.deepEqual(h.errors, [])
})
