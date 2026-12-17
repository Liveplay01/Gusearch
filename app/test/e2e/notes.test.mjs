// Notes: the note tab, the notebook, notes beside a page, marked passages and screenshots.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { launch, until, wait } from './harness.mjs'

let h
const PAGE = '<title>Artikel</title><body style="font:20px sans-serif;margin:40px"><p id="p">Ein <a href="#">langer Satz</a> mit einem Link mittendrin.</p><p>Zweiter Absatz.</p></body>'
before(async () => { h = await launch({ port: 9391, pages: { '/a': PAGE } }) })
after(() => h?.close())

const stored = () => { try { return JSON.parse(readFileSync(join(h.profile, 'notes.json'), 'utf8')).notes } catch { return [] } }
const value = (sel) => h.ui.evaluate((s) => document.querySelector(s)?.textContent, sel)
const page = () => h.page(`${h.origin}/a`)

test('new note opens a note tab; typing saves and names the tab', async () => {
  await h.ui.evaluate(() => document.getElementById('btn-new-note').click()) // not in the bar by default
  await until(async () => (await h.screen()) === 'notes', 'note screen')
  await until(() => h.ui.evaluate(() => document.activeElement?.id === 'sheet-area'), 'caret in the sheet')
  assert.equal((await h.tabs()).at(-1).title, 'Neue Notiz')
  assert.equal(stored().length, 0, 'an empty sheet is not stored')
  await h.ui.keyboard.type('Einkaufen')
  await until(() => stored()[0]?.text === 'Einkaufen', 'saved')
  await until(async () => (await h.tabs()).at(-1).title === 'Einkaufen', 'tab named after the first line')
  await until(() => h.ui.evaluate(() => document.querySelector('.nb-row b')?.textContent === 'Einkaufen'), 'listed in the notebook')
})

test('[] makes a box, Enter continues, Ctrl+Enter ticks', async () => {
  await h.ui.keyboard.press('Enter')
  await h.ui.keyboard.type('[] Milch')
  await h.ui.keyboard.press('Enter')
  await h.ui.keyboard.type('Brot')
  await h.ui.keyboard.press('Control+Enter')
  await until(() => stored()[0]?.text === 'Einkaufen\n- [ ] Milch\n- [x] Brot', 'checklist saved')
  await h.ui.click('#sheet-area li[data-check="todo"]', { position: { x: 8, y: 8 } })
  await until(() => stored()[0].text.includes('- [x] Milch'), 'ticked by clicking the box')
})

test('headings, bold, lists and a table are written as Markdown and read back', async () => {
  await h.ui.click('#nb-new')
  await until(async () => (await value('#sheet-area')) === '', 'blank sheet')
  await h.ui.keyboard.type('# Plan')
  await h.ui.keyboard.press('Enter')
  await h.ui.keyboard.press('Control+b')
  await h.ui.keyboard.type('wichtig')
  await h.ui.keyboard.press('Control+b')
  await h.ui.keyboard.press('Enter')
  await h.ui.keyboard.type('- eins')
  await h.ui.keyboard.press('Enter')
  await h.ui.keyboard.type('zwei')
  await h.ui.keyboard.press('Enter')
  await h.ui.keyboard.press('Enter')
  await h.ui.click('[data-tool="table:"]')
  await h.ui.keyboard.type('a')
  await h.ui.keyboard.press('Tab')
  await h.ui.keyboard.type('b')
  const md = () => stored().find((n) => n.text.startsWith('# Plan'))?.text ?? ''
  await until(() => /\| a \| b \|/.test(md()), 'table saved')
  assert.match(md(), /^# Plan\n\*\*wichtig\*\*\n- eins\n- zwei\n/)
  const first = await h.ui.evaluate(() => document.querySelector('.nb-row[aria-current]').dataset.id)
  await h.ui.click('#nb-new')
  await until(async () => (await value('#sheet-area')) === '', 'blank again')
  await h.ui.click(`.nb-row[data-id="${first}"]`)
  await until(() => h.ui.evaluate(() => !!document.querySelector('#sheet-area h1') && !!document.querySelector('#sheet-area b') && document.querySelectorAll('#sheet-area li').length === 2 && document.querySelectorAll('#sheet-area td').length === 4), 'rendered again')
  assert.equal(stored().find((n) => n.id === first).text, md(), 'opening a note changes nothing')
})

test('Ctrl+Z takes back a table, a row and a picture', async () => {
  await h.ui.click('#nb-new')
  await until(async () => (await value('#sheet-area')) === '', 'blank sheet')
  await h.ui.keyboard.type('Vorher')
  await h.ui.keyboard.press('Enter')
  const count = (sel) => h.ui.evaluate((s) => document.querySelectorAll('#sheet-area ' + s).length, sel)
  const text = () => stored().find((n) => n.text.startsWith('Vorher'))?.text
  await h.ui.click('[data-tool="table:"]')
  await h.ui.keyboard.type('x')
  await until(() => text() === 'Vorher\n| x |  |\n| --- | --- |\n|  |  |', 'table saved, nothing nested')
  await h.ui.click('[data-tool="table:row"]')
  assert.equal(await count('tr'), 3)
  await h.ui.keyboard.press('Control+z')
  assert.deepEqual([await count('tr'), await count('table')], [2, 1])
  await h.ui.click('#sheet-area td')
  await h.ui.click('[data-tool="table:delete-column"]')
  assert.equal(await count('td'), 2)
  await h.ui.keyboard.press('Control+z')
  assert.equal(await count('td'), 4)
  assert.ok((await value('#sheet-area')).includes('x'), 'the deleted cells are back with their text')
  await h.ui.keyboard.press('Control+z') // the typed x
  await h.ui.keyboard.press('Control+z') // the table
  assert.equal(await count('table'), 0)
  await until(() => text() === 'Vorher', 'saved without the table')
  await h.ui.setInputFiles('#tool-file', { name: 'a.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64') })
  await until(async () => (await count('img')) === 1, 'picture in')
  await h.ui.keyboard.press('Control+z')
  assert.equal(await count('img'), 0)
  await h.ui.locator('.nb-row', { hasText: 'Plan' }).click()
  await until(async () => (await value('#sheet-area')).startsWith('Plan'), 'back on the plan note')
})

test('folder, then delete: asks once, and is final', async () => {
  const id = await h.ui.evaluate(() => document.querySelector('.nb-row[aria-current]').dataset.id)
  await h.ui.click('#nb-filter')
  await h.ui.click('.nf-add')
  await h.ui.fill('.nf-name', 'Arbeit')
  await h.ui.keyboard.press('Enter')
  await until(() => h.ui.evaluate(() => document.querySelectorAll('.nb-row').length === 0), 'new folder is empty')
  await h.ui.selectOption('#sheet-folder', 'Arbeit')
  await until(() => stored().find((n) => n.id === id).folder === 'Arbeit', 'moved')
  await until(() => h.ui.evaluate(() => document.querySelectorAll('.nb-row').length === 1), 'listed in the folder')
  await h.ui.click('#sheet-delete')
  await wait(200)
  assert.ok(stored().some((n) => n.id === id), 'the first click only asks')
  await h.ui.click('#sheet-delete')
  await until(() => !stored().some((n) => n.id === id), 'gone')
  await until(async () => !(await value('#sheet-area')).startsWith('Plan'), 'the sheet lets go of it')
})

test('a second note, search, and back to the first in the same tab', async () => {
  await h.ui.click('#nb-filter')
  await h.ui.locator('.nf-item', { hasText: 'Alle Notizen' }).click()
  const before = (await h.tabs()).length
  await h.ui.click('#nb-new')
  await until(async () => (await value('#sheet-area')) === '', 'blank sheet')
  await h.ui.keyboard.type('Idee für später')
  await until(() => stored().some((n) => n.text === 'Idee für später'), 'another note')
  await h.ui.fill('#nb-q', 'milch')
  await until(() => h.ui.evaluate(() => document.querySelectorAll('.nb-row').length === 1), 'search')
  const tabs = (await h.tabs()).length
  await h.ui.click('.nb-row')
  await until(async () => (await value('#sheet-area')).startsWith('Einkaufen'), 'first note shown')
  await until(() => h.ui.evaluate(() => document.querySelectorAll('#sheet-area li[data-check="done"]').length === 2), 'ticks kept')
  assert.equal((await h.tabs()).length, tabs, 'the list reuses the tab')
  assert.ok(tabs >= before)
  await h.ui.fill('#nb-q', '')
})

test('the drawer keeps a note for the page beside it', async () => {
  await h.go(`${h.origin}/a`)
  await until(() => page(), 'page open')
  await h.ui.evaluate(() => document.getElementById('btn-notes').click()) // not in the bar by default
  await h.ui.fill('#notes-page', 'Zur Seite gemerkt')
  await until(() => stored().some((n) => n.text === 'Zur Seite gemerkt' && n.url.endsWith('/a') && n.title === 'Artikel'), 'page note')
  await h.ui.click('#notes-shot-add')
  const shot = () => stored().map((n) => /gusimg:([^)]+)/.exec(n.text)?.[1]).find(Boolean)
  await until(shot, 'screenshot in the note')
  assert.ok(existsSync(join(h.profile, 'shots', shot())))
  await until(() => h.ui.evaluate(() => document.querySelector('.note-card img')?.src.startsWith('data:image/png')), 'picture shown')
})

test('a passage across a link is marked again after reload; clicking it opens its note', async () => {
  await page().evaluate(() => { const r = document.createRange(); const p = document.getElementById('p'); r.setStart(p.querySelector('a').firstChild, 0); r.setEnd(p.childNodes[2], ' mit einem'.length); getSelection().removeAllRanges(); getSelection().addRange(r) })
  await h.ui.evaluate(() => window.gus.invoke('test:highlight', 'langer Satz mit einem'))
  await until(() => page().evaluate(() => document.querySelectorAll('mark[data-gus-hl]').length === 2), 'marked across the link')
  await page().reload()
  await until(() => page().evaluate(() => document.querySelectorAll('mark[data-gus-hl]').length === 2), 'marked after reload')
  assert.equal(await page().evaluate(() => [...document.querySelectorAll('mark')].map((m) => m.textContent).join('')), 'langer Satz mit einem')
  assert.ok(!(await page().content()).includes('Zur Seite gemerkt'), 'note text never enters the page')
  await h.ui.evaluate(() => document.getElementById('notes-close').click())
  await wait(300)
  const at = await page().evaluate(() => { const r = document.querySelector('mark').getBoundingClientRect(); return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) } })
  await h.ui.evaluate((p) => window.gus.invoke('test:page-click', p.x, p.y), at)
  await until(() => h.ui.evaluate(() => !document.getElementById('notes-drawer').hidden && document.activeElement?.closest('.note-card')?.querySelector('.note-quote:not([hidden])') !== undefined && document.activeElement?.closest('.note-card') !== null), 'note of the passage opened')
})

test('a margin note stands beside its passage', async () => {
  const gap = async () => {
    const markTop = await page().evaluate(() => document.querySelector('mark').getBoundingClientRect().top)
    const cardTop = await h.ui.evaluate(() => document.querySelector('.margin-notes .note-card').getBoundingClientRect().top - document.getElementById('stage').getBoundingClientRect().top)
    const zoom = await h.ui.evaluate(() => devicePixelRatio) / await page().evaluate(() => devicePixelRatio) // the shell is drawn smaller than the page
    return Math.abs((cardTop + 16) * zoom - markTop)
  }
  await page().evaluate(() => { document.body.style.paddingTop = '260px'; document.body.style.paddingBottom = '2000px' })
  await h.ui.evaluate(() => { document.getElementById('notes-close').click() })
  await wait(300)
  await h.ui.evaluate(() => document.getElementById('btn-notes').click())
  await until(async () => await gap() < 3, 'beside the passage')
  await page().evaluate(() => scrollTo(0, 60))
  await until(async () => await gap() < 3, 'follows the scroll')
  await page().evaluate(() => { scrollTo(0, 0); document.body.style.padding = '' })
})

test('deleting from the drawer removes the mark', async () => {
  const card = '.note-card:has(.note-quote:not([hidden]))'
  await h.ui.click(`${card} .note-rm`)
  await h.ui.click(`${card} .note-rm`)
  await until(() => !stored().some((n) => n.quote), 'deleted')
  await until(() => page().evaluate(() => document.querySelectorAll('mark').length === 0), 'unmarked')
})

test('no errors in the shell', () => assert.deepEqual(h.errors, []))
