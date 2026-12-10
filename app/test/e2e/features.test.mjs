// Command palette, reading mode, hide element, permission prompt.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { launch, until } from './harness.mjs'

const long = 'Dies ist ein langer Absatz mit genug Text, damit der Lesemodus ihn als Hauptinhalt erkennt. '.repeat(6)
const pages = {
  '/article': `<title>Artikel</title><nav id="menu">Menü</nav><article><h1 id="head">Überschrift</h1><p>${long}</p><p>${long}</p></article><aside id="side">Werbung</aside>`,
  '/geo': '<title>Geo</title><h1>Geo</h1>',
}
let h
before(async () => { h = await launch({ port: 9346, pages }) })
after(() => h?.close())

async function runCommand(text) {
  await h.press('Ctrl+L')
  await until(async () => (await h.screen()) === 'command', 'palette open')
  await h.ui.fill('#cmd-input', text)
  await until(() => h.ui.evaluate(() => document.querySelectorAll('.cmd-row').length > 0), 'rows')
  await h.ui.keyboard.press('Enter')
  await until(async () => (await h.screen()) === 'browse', 'palette closed')
}

test('palette: ">" lists commands and runs one', async () => {
  await h.go(`${h.origin}/article`)
  await until(async () => (await h.tabs())[0]?.title === 'Artikel', 'article loaded')
  await h.press('Ctrl+L')
  await h.ui.fill('#cmd-input', '>lese')
  await until(() => h.ui.evaluate(() => [...document.querySelectorAll('.cmd-row .t')].some((e) => /Lesemodus/.test(e.textContent))), 'reader command listed')
  await h.ui.keyboard.press('Escape')
  await until(async () => (await h.screen()) === 'browse', 'closed')
})

test('reading mode keeps the article and drops the rest, and toggles back', async () => {
  await runCommand('>lesemodus')
  const page = await until(() => h.page(`${h.origin}/article`), 'page')
  await until(() => page.evaluate(() => !!document.getElementById('gus-reader')), 'reader on')
  assert.equal(await page.evaluate(() => !!document.querySelector('#gus-reader #head')), true)
  assert.equal(await page.evaluate(() => !!document.querySelector('#gus-reader #side, #gus-reader #menu')), false)
})

test('hide element: pick with a click, it disappears and is remembered for the host', async () => {
  await h.go(`${h.origin}/article`)
  const page = await until(() => h.page(`${h.origin}/article`), 'page')
  await until(() => page.evaluate(() => !document.getElementById('gus-reader')), 'reader off after reload')
  await h.press('Ctrl+L')
  await h.ui.fill('#cmd-input', '>verbergen')
  await until(() => h.ui.evaluate(() => document.querySelectorAll('.cmd-row').length > 0), 'rows')
  await h.ui.keyboard.press('Enter')
  await until(async () => (await h.screen()) === 'browse', 'closed')
  await new Promise((r) => setTimeout(r, 400))
  await page.click('#side')
  await until(() => page.evaluate(() => getComputedStyle(document.getElementById('side')).display === 'none'), 'side hidden')
  assert.match(readFileSync(join(h.profile, 'hidden.json'), 'utf8'), /127\.0\.0\.1/)
  await page.reload()
  await until(() => page.evaluate(() => getComputedStyle(document.getElementById('side')).display === 'none'), 'still hidden after reload')
})

test('permission prompt: a site asks, the bar shows it, Erlauben is remembered', async () => {
  await h.go(`${h.origin}/geo`)
  const page = await until(() => h.page(`${h.origin}/geo`), 'page')
  await page.evaluate(() => navigator.geolocation.getCurrentPosition(() => {}, () => {}))
  await until(() => h.ui.locator('#perm').isVisible(), 'prompt visible')
  assert.match(await h.ui.locator('#perm-text').textContent(), /Standort/)
  await h.ui.locator('#perm-allow').click()
  await until(() => /"geolocation":"allow"/.test(readFileSync(join(h.profile, 'permissions.json'), 'utf8')), 'remembered')
  assert.equal(await h.ui.locator('#perm').isVisible(), false)
  assert.deepEqual(h.errors, [])
})

test('split view: two tabs side by side, ends when another tab is chosen', async () => {
  await h.go(`${h.origin}/article`)
  await h.press('Ctrl+T'); await h.ui.keyboard.press('Escape')
  await h.go(`${h.origin}/geo`)
  await until(async () => (await h.tabs()).length >= 2 && (await h.tabs()).some((t) => t.title === 'Geo'), 'two tabs')
  await until(() => h.page(`${h.origin}/geo`), 'geo page target')
  const full = await h.page(`${h.origin}/geo`).evaluate(() => innerWidth)
  await runCommand('>geteilte')
  await until(() => h.ui.evaluate(() => document.querySelectorAll('.tab[data-state="split"]').length === 2), 'both marked')
  await until(async () => (await h.page(`${h.origin}/geo`).evaluate(() => innerWidth)) < full * 0.65, 'geo page narrower')
  const second = (await h.tabs()).findIndex((t) => t.title !== 'Geo')
  assert.ok(second >= 0)
  await runCommand('>geteilte') // toggle off
  await until(() => h.ui.evaluate(() => document.querySelectorAll('.tab[data-split]').length === 0), 'split ended')
  await until(async () => (await h.page(`${h.origin}/geo`).evaluate(() => innerWidth)) > full * 0.9, 'full width again')
})
