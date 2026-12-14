// Error page, tab order, Ctrl+digit, library, start page.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { launch, until } from './harness.mjs'

let h
before(async () => { h = await launch({ port: 9347, pages: { '/a': '<title>Seite A</title><h1>A</h1>', '/b': '<title>Seite B</title><h1>B</h1>', '/c': '<title>Seite C</title><h1>C</h1>' } }) })
after(() => h?.close())

const titles = async () => (await h.tabs()).map((t) => t.title)

test('a failed load shows a friendly error panel, a good load clears it', async () => {
  await h.go('http://127.0.0.1:59999/nope')
  await until(() => h.ui.evaluate(() => !document.getElementById('fail').hidden), 'error panel')
  assert.equal(await h.ui.evaluate(() => document.getElementById('fail-title').textContent), 'Verbindung abgelehnt')
  await h.go(`${h.origin}/a`)
  await until(() => h.ui.evaluate(() => document.getElementById('fail').hidden), 'error panel gone')
})

test('tabs can be reordered and Ctrl+digit picks by position', async () => {
  await h.press('Ctrl+T'); await h.go(`${h.origin}/b`)
  await h.press('Ctrl+T'); await h.go(`${h.origin}/c`)
  await until(async () => (await titles()).join() === 'Seite A,Seite B,Seite C', 'three tabs')
  const ids = await h.ui.evaluate(() => [...document.querySelectorAll('.tab:not([data-closing])')].map((e) => Number(e.dataset.id)))
  assert.equal(await h.ui.evaluate(() => document.querySelector('.tab').draggable), true)
  await h.ui.evaluate(([c, a]) => window.gus.invoke('tab:move', c, a), [ids[2], ids[0]]) // C in front of A
  await until(async () => (await titles()).join() === 'Seite C,Seite A,Seite B', 'reordered')
  await h.press('Ctrl+2')
  await until(async () => (await h.tabs())[1].selected, 'Ctrl+2 selects the second tab')
  await h.press('Ctrl+9')
  await until(async () => (await h.tabs())[2].selected, 'Ctrl+9 selects the last tab')
})

test('library lists, filters and removes bookmarks; start page shows them', async () => {
  await h.ui.click('#btn-star')
  await until(() => h.ui.evaluate(() => document.getElementById('btn-star').getAttribute('aria-pressed') === 'true'), 'bookmarked')
  await h.ui.click('#btn-settings')
  await h.ui.click('[data-page-go="daten"]')
  await until(() => h.ui.evaluate(() => document.querySelectorAll('#lib-list .lib-row').length === 1), 'one bookmark listed')
  await h.ui.fill('#lib-q', 'zzz')
  await until(() => h.ui.evaluate(() => document.querySelectorAll('#lib-list .lib-row').length === 0), 'filter hides it')
  await h.ui.fill('#lib-q', '')
  await h.ui.click('#btn-settings') // back to browse
  await h.press('Ctrl+T')
  await until(() => h.ui.evaluate(() => document.querySelectorAll('#start-chips .chip').length === 1), 'chip on start page')
  await h.ui.keyboard.press('Escape') // a new tab opens the command bar
  await until(async () => (await h.screen()) === 'browse', 'bar closed')
  await h.ui.click('#btn-settings')
  await h.ui.click('[data-page-go="daten"]')
  await h.ui.click('#lib-list .lib-row .lib-x')
  await until(() => h.ui.evaluate(() => document.querySelectorAll('#lib-list .lib-row').length === 0), 'removed')
})

test('Gesammelt is a visible, searchable view of saved notes', async () => {
  await h.ui.evaluate(() => window.gus.invoke('notes:put', { id: 'nresearch', url: 'https://research.example/plan', text: 'Wichtiger Forschungsbegriff' }))
  await h.ui.evaluate(() => window.gus.invoke('screen:set', 'settings'))
  await h.ui.click('[data-page-go="daten"]')
  await h.ui.click('#lib-kind [data-v="collected"]')
  await until(() => h.ui.evaluate(() => document.querySelector('#lib-list .lib-open b')?.textContent.includes('research.example') === true), 'saved note appears in Gesammelt')
  assert.match(await h.ui.locator('#lib-list').innerText(), /Seitennotiz/)
  await h.ui.fill('#lib-q', 'Forschungsbegriff')
  await until(() => h.ui.evaluate(() => document.querySelectorAll('#lib-list .lib-row').length === 1), 'collection search finds note text')
  await h.ui.fill('#lib-q', 'does-not-match')
  await until(() => h.ui.evaluate(() => document.querySelectorAll('#lib-list .lib-row').length === 0), 'collection search filters unrelated text')
})


test('closing a tab is silent and Ctrl+Shift+T brings it back', async () => {
  await h.ui.evaluate(() => window.gus.invoke('screen:set', 'browse'))
  await h.go(`${h.origin}/a`)
  await until(async () => (await titles()).includes('Seite A'), 'A open')
  const before = (await titles()).length
  await h.press('Ctrl+W')
  await until(async () => (await titles()).length === before - 1, 'closed')
  assert.equal(await h.ui.evaluate(() => document.getElementById('toast').hidden || !/Geschlossen/.test(document.getElementById('toast-text').textContent)), true)
  await h.press('Ctrl+Shift+T')
  await until(async () => (await titles()).length === before, 'tab is back')
})

test('palette copies the address with feedback; Escape leaves settings', async () => {
  await h.go(`${h.origin}/b`)
  await until(async () => (await h.tabs()).find((t) => t.selected)?.title === 'Seite B', 'B open in the active tab')
  await h.press('Ctrl+L')
  await h.ui.fill('#cmd-input', '>adresse kop')
  await until(() => h.ui.evaluate(() => { const r = [...document.querySelectorAll('.cmd-row .t')]; return r.length >= 1 && /^Adresse kopieren$/.test(r[0].textContent.trim()) }), 'listed first')
  await h.ui.keyboard.press('Enter')
  await until(() => h.ui.evaluate(() => document.getElementById('toast-text').textContent === 'Adresse kopiert'), 'copied toast')
  await h.ui.evaluate(() => window.gus.invoke('screen:set', 'settings'))
  await until(async () => (await h.screen()) === 'settings', 'settings')
  await h.ui.keyboard.press('Escape')
  await until(async () => (await h.screen()) === 'browse', 'Escape leaves settings')
})

test('no console errors', () => assert.deepEqual(h.errors, []))
