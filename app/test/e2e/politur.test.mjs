// Interaction polish: library layout, undo and keyboard, back in the settings, focus return, the leave question, tabs on top, loading bar.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { launch, until, wait } from './harness.mjs'

let h
const ev = (fn, arg) => h.ui.evaluate(fn, arg)
const run = (a) => ev((a) => window.gus.invoke('cmd:run', a), a)
const rows = () => ev(() => [...document.querySelectorAll('#lib-list .lib-row')].map((r) => r.querySelector('small').textContent))

before(async () => {
  h = await launch({ port: 9377, pages: {
    '/a': '<title>A</title>a', '/b': '<title>B</title>b', '/c': '<title>C</title>c',
    '/leave': '<title>Leave</title><button onclick="this.textContent=\'x\'">type</button><script>window.born = Date.now(); addEventListener("beforeunload", (e) => e.preventDefault())</script>',
  } })
  for (const p of ['a', 'b', 'c']) await h.go(`${h.origin}/${p}`)
})
after(async () => { await h.close() })

test('library: wide filter, marker on the shown list, filter cleared on switch, days and times', async () => {
  await run('library')
  await until(async () => (await rows()).length === 3, 'history listed')
  const m = await ev(() => {
    const on = document.querySelector('#lib-kind [aria-pressed="true"]'), thumb = document.querySelector('#lib-kind .thumb')
    return { kind: on.dataset.v, x: thumb.style.getPropertyValue('--x'), left: `${on.offsetLeft}px`, filter: document.getElementById('lib-q').offsetWidth, day: document.querySelector('#lib-list .lib-day').textContent }
  })
  assert.equal(m.kind, 'history')
  assert.equal(m.x, m.left, 'the marker sits under the pressed segment')
  assert.ok(m.filter >= 200, `filter is ${m.filter}px wide`)
  assert.equal(m.day, 'Heute')
  assert.match((await rows())[0], /^\d\d:\d\d · /)
  await h.ui.fill('#lib-q', 'nothing-like-this')
  await h.ui.click('#lib-kind [data-v="download"]')
  assert.equal(await ev(() => document.getElementById('lib-q').value), '')
  await h.ui.click('#lib-kind [data-v="history"]')
  await until(async () => (await rows()).length === 3, 'history again')
})

test('library: arrows and Entf, undo brings the row back, leaving makes it final', async () => {
  await h.ui.focus('#lib-list .lib-open')
  const first = await ev(() => document.activeElement.textContent)
  await h.ui.keyboard.press('ArrowDown')
  assert.notEqual(await ev(() => document.activeElement.textContent), first)
  assert.equal(await ev(() => [...document.querySelectorAll('#lib-list button')].filter((b) => b.tabIndex === 0).length), 1, 'one Tab stop')
  await h.ui.keyboard.press('Delete')
  await until(async () => (await rows()).length === 2, 'row gone')
  await until(() => ev(() => document.activeElement.classList.contains('lib-open')), 'focus stays in the list')
  assert.equal(await ev(() => document.getElementById('toast-reveal').textContent), 'Rückgängig')
  await ev(() => document.getElementById('toast-reveal').click())
  await until(async () => (await rows()).length === 3, 'undone')
  await h.ui.click('#lib-list .lib-row .lib-x')
  await until(async () => (await rows()).length === 2, 'gone again')
  await ev(() => window.gus.invoke('screen:set', 'browse'))
  await until(async () => (await ev(() => window.gus.invoke('lib:list', 'history', ''))).length === 2, 'removed for good')
})

test('settings: back walks the pages clicked, then returns to the website', async () => {
  const at = () => ev(() => document.getElementById('settings').dataset.at)
  await h.ui.click('#btn-settings')
  await until(async () => (await h.screen()) === 'settings', 'settings')
  const start = await at()
  await h.ui.click('[data-page-go="datenschutz"]')
  await h.ui.click('[data-page-go="ueber"]')
  await run('back')
  await until(async () => (await at()) === 'datenschutz', 'one page back')
  await run('back')
  await until(async () => (await at()) === start, 'first page')
  await run('back')
  await until(async () => (await h.screen()) === 'browse', 'left the settings')
})

test('keyboard focus returns to the button after Esc in the command bar and in its menu', async () => {
  await h.ui.click('#btn-reload')
  await h.ui.keyboard.press('Shift+Tab')
  await h.ui.keyboard.press('Tab')
  assert.equal(await ev(() => document.activeElement.id), 'btn-reload')
  await h.press('Ctrl+L')
  await until(async () => (await h.screen()) === 'command', 'command bar')
  await h.ui.keyboard.press('Escape')
  await until(() => ev(() => document.activeElement.id === 'btn-reload'), 'focus back on reload')
  await h.ui.focus('#btn-menu')
  await h.ui.keyboard.press('Enter')
  await until(() => ev(() => !!document.activeElement.closest('.ctx-layer')), 'menu open with focus')
  await h.ui.keyboard.press('Escape')
  await until(() => ev(() => document.activeElement.id === 'btn-menu'), 'focus back on the menu button')
})

test('a page that objects to being left is asked about in the shell, and a yes repeats the step', async () => {
  await h.go(`${h.origin}/leave`)
  const page = await until(() => h.page('/leave'), 'page')
  await page.click('button') // a page may only object after it was touched
  const born = await page.evaluate(() => window.born)
  await run('reload')
  await until(() => ev(() => !!document.querySelector('dialog.ask[open]')), 'question in the shell')
  await h.ui.click('dialog.ask .ghost:not(.solid)') // Bleiben
  await wait(400)
  assert.equal(await page.evaluate(() => window.born), born, 'stayed')
  await run('reload')
  await until(() => ev(() => !!document.querySelector('dialog.ask[open]')), 'asked again')
  await h.ui.click('dialog.ask .ghost.solid') // Seite verlassen
  await until(async () => (await page.evaluate(() => window.born)) !== born, 'reloaded')
})

test('tabs on top keep their width while they are closed; the loading bar ends before the page corner', async () => {
  await ev(() => window.gus.invoke('config:set', 'appearance', 'layout', 'top'))
  await until(() => ev(() => document.body.dataset.layout === 'top'), 'top layout')
  for (let i = 0; i < 9; i++) await h.newTab()
  await wait(600)
  const width = () => ev(() => [...document.querySelectorAll('#tabs > .tab:not([data-closing])')].map((t) => t.offsetWidth)[0])
  const before = await width()
  await h.ui.hover('#tabs > .tab:nth-child(3)')
  await h.ui.click('#tabs > .tab:nth-child(3) .close')
  await wait(600)
  assert.equal(await width(), before, 'held under the pointer')
  await h.ui.mouse.move(600, 500)
  await until(async () => (await width()) > before, 'let go')
  await ev(() => window.gus.invoke('config:set', 'appearance', 'layout', 'left'))
  await until(() => ev(() => document.body.dataset.layout === 'left'), 'left again')
  await wait(400)
  assert.ok(await ev(() => parseFloat(getComputedStyle(document.getElementById('loadbar')).left) >= 12), 'starts where the edge is straight')
})

test('a finished download opens by its name only when the file is harmless to open', async () => {
  await ev((dir) => window.gus.invoke('config:set', 'downloads', 'dir', dir), `${h.profile.replaceAll('\\', '/')}/dl`)
  await ev(() => window.gus.invoke('config:set', 'downloads', 'ask', false))
  await h.go(`${h.origin}/a`)
  const page = await until(() => h.page('/a'), 'page')
  for (const name of ['notiz.txt', 'setup.exe']) {
    await page.evaluate((name) => { const a = Object.assign(document.createElement('a'), { href: 'data:application/octet-stream,x', download: name }); document.body.append(a); a.click() }, name)
  }
  await until(() => ev(() => document.getElementById('btn-downloads').dataset.state === 'done'), 'downloaded')
  await h.ui.click('#btn-downloads')
  const names = () => ev(() => [...document.querySelectorAll('#dl-list .dl-name')].map((e) => `${e.tagName} ${e.textContent}`).sort())
  await until(async () => (await names()).length === 2, 'both listed')
  assert.deepEqual(await names(), ['BUTTON notiz.txt', 'SPAN setup.exe']) // not clicked: that would start a program on this machine
  assert.deepEqual(h.errors, [])
})
