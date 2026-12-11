// View source opens, the hovered link's address shows at the bottom of the page, and Ctrl+U reaches the shell.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { launch, until } from './harness.mjs'

const pages = {
  '/hover': '<title>Hover</title><body style="margin:0"><a id="a" href="/target?x=1" style="display:block;margin:40px;width:200px;height:40px">link</a></body>',
}
let h
before(async () => { h = await launch({ port: 9380, pages }) })
after(() => h?.close())

test('hovering a link shows its address in the page corner', async () => {
  await h.go(`${h.origin}/hover`)
  const page = await until(() => h.page(`${h.origin}/hover`), 'hover page')
  await page.hover('#a')
  const text = await until(() => page.evaluate(() => { const e = document.documentElement.__gusStatus; return e && e.style.display === 'block' ? e.textContent : '' }), 'status bubble')
  assert.ok(text.endsWith('/target?x=1'), text)
  await page.mouse.move(600, 400)
  await until(() => page.evaluate(() => document.documentElement.__gusStatus.style.display === 'none'), 'bubble hidden again')
})

test('Ctrl+U opens the page source in a new tab', async () => {
  const before = (await h.tabs()).length
  await h.press('Ctrl+U')
  await until(async () => (await h.tabs()).length === before + 1, 'second tab') // CDP reports a view-source page under the plain address
  assert.equal((await h.tabs()).at(-1).selected, true)
})
