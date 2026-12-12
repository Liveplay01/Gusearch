// End-to-end: the real app, a temp profile, driven over CDP. See harness.mjs.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { launch, until } from './harness.mjs'

const pages = {
  '/a': '<title>Seite A</title><h1>A</h1>',
  '/b': '<title>Seite B</title><h1>B</h1>',
  '/c': '<title>Seite C</title><h1>C</h1>',
  '/find': '<title>Find</title><p>needle one needle two needle three needle four needle five</p>',
}
let h, ui, origin, cfgPath, tabs, screen, press, go
before(async () => {
  h = await launch({ port: 9333, pages })
  ;({ ui, origin, tabs, screen, press, go } = h)
  cfgPath = join(h.profile, 'config.toml')
})
after(() => h?.close())

test('starts with one blank tab, start page, default config written', async () => {
  assert.equal((await tabs()).length, 1)
  assert.equal(await ui.evaluate(() => document.body.hasAttribute('data-blank')), true)
  assert.equal(await ui.locator('.start').isVisible(), true)
  assert.ok(existsSync(cfgPath))
})

test('ctrl+L opens the command bar, Esc closes it', async () => {
  await press('Ctrl+L')
  await until(async () => (await screen()) === 'command', 'open')
  assert.equal(await ui.locator('#overlay').isVisible(), true)
  assert.equal(await ui.evaluate(() => document.activeElement.id), 'cmd-input')
  await ui.keyboard.press('Escape')
  await until(async () => (await screen()) === 'browse', 'closed')
})

test('typed address loads a page, title and address pill follow', async () => {
  await go(`${origin}/a`)
  await until(async () => (await tabs())[0].title === 'Seite A', 'tab title')
  assert.match(await ui.locator('#pill-text').textContent(), new RegExp(`${origin.replace('.', '\\.')}/a`))
  assert.equal(await ui.evaluate(() => document.body.hasAttribute('data-blank')), false)
  const page = h.page(origin)
  assert.ok(page, 'page target exists')
  assert.equal(await page.evaluate(() => typeof window.gus), 'undefined') // pages never see the bridge
})

test('new tab, second page, close picks the neighbour', async () => {
  await press('Ctrl+T')
  await until(async () => (await screen()) === 'command', 'command open for new tab')
  assert.equal((await tabs()).length, 1, 'a new tab is not a real tab until something is opened')
  assert.equal(await ui.evaluate(() => document.querySelector('.new-tab').hasAttribute('data-active')), true, 'only "New tab" is highlighted')
  await ui.fill('#cmd-input', `${origin}/b`)
  await until(() => ui.evaluate(() => document.querySelectorAll('.cmd-row').length > 0), 'rows')
  await ui.keyboard.press('Enter')
  await until(async () => (await tabs())[1]?.title === 'Seite B', 'title B')
  assert.equal(await ui.evaluate(() => document.querySelector('.new-tab').hasAttribute('data-active')), false)
  await go(`${origin}/c`) // navigates tab 2 to C
  await press('Ctrl+T')
  await until(async () => (await screen()) === 'command', 'command open again')
  await ui.fill('#cmd-input', `${origin}/a`)
  await until(() => ui.evaluate(() => document.querySelectorAll('.cmd-row').length > 0), 'rows again')
  await ui.keyboard.press('Enter')
  await until(async () => (await tabs()).length === 3, 'third tab')
  await until(async () => (await screen()) === 'browse', 'back to browse')
  // select the first tab, close it: the neighbour that slides in is the second
  await ui.locator('.tab').first().click()
  await press('Ctrl+W')
  await until(async () => (await tabs()).length === 2, 'closed')
  const t = await tabs()
  assert.equal(t.filter((x) => x.selected).length, 1)
  assert.equal(t[0].selected, true)
  assert.equal(t[0].title, 'Seite C')
})

test('reopen closed tab brings it back', async () => {
  await press('Ctrl+Shift+T')
  await until(async () => (await tabs()).length === 3, 'reopened')
  assert.equal((await tabs()).at(-1).title.length > 0, true)
})

test('find in page counts matches', async () => {
  await go(`${origin}/find`)
  await until(() => tabs().then((t) => t.some((x) => x.title === 'Find')), 'find page')
  await press('Ctrl+F')
  await until(() => ui.locator('#find').isVisible(), 'find bar')
  await ui.fill('#find-input', 'needle')
  await until(async () => /^\d+\/5$/.test(await ui.locator('#find-count').textContent()), 'five matches')
  await ui.keyboard.press('Escape')
  await until(async () => !(await ui.locator('#find').isVisible()), 'find closed')
})

test('settings: accent change writes the file, keeps comments, applies live', async () => {
  await ui.locator('#btn-settings').click()
  await until(async () => (await screen()) === 'settings', 'settings')
  await ui.locator('[data-page-go="aussehen"]').click()
  await ui.locator('[data-set="appearance.accent"] [data-v="blue"]:visible').click()
  await until(() => ui.evaluate(() => document.documentElement.dataset.accent === 'blue'), 'accent applied')
  const text = readFileSync(cfgPath, 'utf8')
  assert.match(text, /accent = "blue"\s+# orange/)
  assert.match(text, /^# Gusearch – Konfiguration/m)
})

test('settings: invalid search engine is refused and the file stays valid', async () => {
  await ui.locator('[data-page-go="allgemein"]').click()
  await ui.locator('#engine-pick button').last().click() // "Eigene …" reveals the address field
  await ui.fill('#engine', 'http://insecure/?q=%s')
  await ui.locator('#engine').dispatchEvent('change')
  await until(() => ui.locator('#engine-msg').textContent().then((t) => /https/.test(t)), 'error shown')
  assert.doesNotMatch(readFileSync(cfgPath, 'utf8'), /insecure/)
})

test('editing the file on disk applies live; a syntax error keeps the last good config and shows the line', async () => {
  const good = readFileSync(cfgPath, 'utf8')
  writeFileSync(cfgPath, good.replace('layout = "left"', 'layout = "right"'))
  await until(() => ui.evaluate(() => document.body.dataset.layout === 'right'), 'layout right')
  writeFileSync(cfgPath, '[appearance\ntheme = "dark"')
  await until(() => ui.locator('#issues').isVisible(), 'issue list')
  assert.match(await ui.locator('#issues').textContent(), /Zeile \d+/)
  assert.equal(await ui.evaluate(() => document.body.dataset.layout), 'right') // last good config stays
  writeFileSync(cfgPath, good)
  await until(() => ui.evaluate(() => document.body.dataset.layout === 'left'), 'restored')
  await press('Ctrl+,')
  await until(async () => (await screen()) === 'browse', 'settings closed')
})

test('the bridge refuses channels outside the allowlist', async () => {
  const r = await ui.evaluate(() => window.gus.invoke('shell:openExternal', 'file:///C:/Windows').then(() => 'allowed', (e) => String(e.message)))
  assert.match(r, /not allowed/)
})

test('visited pages are in the local history file', async () => {
  const hist = await until(() => { const t = readFileSync(join(h.profile, 'history.jsonl'), 'utf8'); return t.includes(`${origin}/a`) && t }, 'history written')
  assert.match(hist, /"t":"Seite A"/)
})

test('no console errors in the UI', () => {
  assert.deepEqual(h.errors, [])
})
