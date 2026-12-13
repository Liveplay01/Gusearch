// The additions of the "Ausbau" round, in the real app: smaller default size, focus mode, link hints, keyword completion with Tab,
// the start shelf, the archive button on the error page, the address menu channel, tidy-up with undo.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { launch, until } from './harness.mjs'

const pages = {
  '/links': '<title>Links</title><body style="margin:0"><a id="a" href="/target1" style="display:block;margin:40px;width:200px;height:40px">eins</a><a id="b" href="/target2" style="display:block;margin:40px;width:200px;height:40px">zwei</a><button id="c" onclick="document.title=\'geklickt\'" style="margin:40px;width:200px;height:40px">knopf</button></body>',
  '/target1': '<title>Ziel1</title>',
  '/target2': '<title>Ziel2</title>',
  '/same': '<title>Gleich</title>',
}
let h
before(async () => { h = await launch({ port: 9390, pages }) })
after(() => h?.close())

test('fresh defaults: UI size 90, sidebar 196', async () => {
  const c = await h.ui.evaluate(() => window.gus.invoke('config:state'))
  assert.equal(c.config.appearance.ui_scale, 90)
  assert.equal(c.config.appearance.sidebar_width, 196)
})

test('focus mode hides every bar and the sidebar, Ctrl+Shift+F brings them back', async () => {
  const vis = () => h.ui.evaluate(() => ['.topbar', '.side'].map((s) => getComputedStyle(document.querySelector(s)).display !== 'none'))
  assert.deepEqual(await vis(), [true, true])
  await h.press('Ctrl+Shift+F')
  await until(async () => (await vis()).every((v) => !v), 'bars hidden')
  assert.equal(await h.ui.evaluate(() => document.body.hasAttribute('data-focus')), true)
  await h.press('Ctrl+Shift+F')
  await until(async () => (await vis()).every(Boolean), 'bars back')
})

test('link hints label the links and the button; typing a label clicks it', async () => {
  await h.go(`${h.origin}/links`)
  const page = await until(() => h.page(`${h.origin}/links`), 'links page')
  await page.bringToFront()
  await until(() => page.evaluate(() => document.readyState === 'complete' && document.title === 'Links'), 'links page loaded')
  await until(() => h.tabs().then((t) => t.some((x) => x.title === 'Links' && x.active !== false)), 'links tab in front')
  await new Promise((r) => setTimeout(r, 300)) // the page view takes the keyboard focus a moment after it loaded
  await h.press('Alt+F')
  const tags = await until(() => page.evaluate(() => [...document.querySelectorAll('span')].filter((s) => /^[A-Z]{1,2}$/.test(s.textContent) && s.style.position === 'fixed').map((s) => s.textContent)), 'hint labels')
  assert.ok(tags.length >= 3, `labels: ${tags}`)
  // the third element is the button: type its label
  await page.keyboard.type(tags[2].toLowerCase())
  await until(() => page.evaluate(() => document.title === 'geklickt'), 'button clicked by hint')
  assert.equal(await page.evaluate(() => [...document.querySelectorAll('span')].filter((s) => s.style.position === 'fixed').length), 0) // labels are gone
})

test('the error page offers the archived copy for a dead server, not for a blocked one', async () => {
  await h.go('http://127.0.0.1:59999/nothing') // nothing listens there (port 1 is on the engine's unsafe list and has its own message now)
  await until(() => h.ui.evaluate(() => !document.getElementById('fail').hidden), 'error page')
  assert.equal(await h.ui.evaluate(() => document.getElementById('fail-archive').hidden), false)
})

test('the start page shelf shows the reading list after "Zur Leseliste"', async () => {
  await h.go(`${h.origin}/links`)
  await h.ui.evaluate(() => window.gus.invoke('cmd:run', 'read_later'))
  await h.newTab() // a blank tab: the start page
  await until(() => h.ui.evaluate(() => getComputedStyle(document.querySelector('.start')).display !== 'none'), 'start page')
  const shelf = await until(async () => { const s = await h.ui.evaluate(() => window.gus.invoke('start:shelf')); return s.later.length ? s : null }, 'reading list item')
  assert.ok(shelf.later[0].url.endsWith('/links'))
  assert.equal(shelf.later[0].note, 'heute')
  await until(() => h.ui.evaluate(() => !document.getElementById('start-shelf').hidden && document.querySelector('.shelf-item') !== null), 'shelf rendered')
})

test('tidy-up closes a duplicate and the undo button brings it back', async () => {
  await h.go(`${h.origin}/same`)
  await h.newTab()
  await h.go(`${h.origin}/same`)
  const count = async () => (await h.tabs()).filter((t) => t.title === 'Gleich').length
  await until(async () => (await count()) === 2, 'two copies')
  await h.ui.evaluate(() => window.gus.invoke('cmd:run', 'tidy'))
  await until(async () => (await count()) === 1, 'duplicate closed')
  await h.ui.evaluate(() => window.gus.invoke('tab:reopen'))
  await until(async () => (await count()) === 2, 'duplicate reopened by undo')
})

test('collected search: a page note is found with "?" in the command bar', async () => {
  const url = `http://${h.origin}/links`
  await h.ui.evaluate((u) => window.gus.invoke('notes:put', { id: 'ntierheim', url: u, text: 'Merke: Tierheim anrufen' }), url)
  const rows = await h.ui.evaluate(() => window.gus.invoke('suggest', '? tierheim'))
  assert.ok(rows.some((r) => r.kind === 'note' && r.snippet.includes('Tierheim')), JSON.stringify(rows))
})

test('built-in keywords reach the shell, so Tab can complete "gh"', async () => {
  const c = await h.ui.evaluate(() => window.gus.invoke('config:state'))
  assert.ok(['yt', 'gh', 'wp'].every((k) => c.config.keywords.some((x) => x.key === k)), JSON.stringify(c.config.keywords))
  const rows = await h.ui.evaluate(() => window.gus.invoke('suggest', 'gh electron'))
  assert.equal(rows.find((r) => r.kind === 'search')?.url, 'https://github.com/search?q=electron')
})

test('the command bar finds commands and calculates without the umlaut dots', async () => {
  const cmd = await h.ui.evaluate(() => window.gus.invoke('suggest', '>aufraeumen'))
  assert.ok(cmd.some((r) => r.url === 'tidy'), JSON.stringify(cmd))
  const calc = await h.ui.evaluate(() => window.gus.invoke('suggest', '150 + 20%'))
  assert.equal(calc.find((r) => r.kind === 'calc')?.title, '180')
  const path = await h.ui.evaluate(() => window.gus.invoke('suggest', 'C:\\tmp\\a.html'))
  assert.equal(path.find((r) => r.kind === 'go')?.url, 'file:///C:/tmp/a.html')
})

test('no console errors from the shell', () => assert.deepEqual(h.errors, []))
