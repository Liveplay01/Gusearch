// Customisation: shortcut editor, user CSS, themes, per-site rules.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { launch, until } from './harness.mjs'

let h
before(async () => { h = await launch({ port: 9342, pages: { '/a': '<title>Seite A</title><h1>Hallo</h1>' } }) })
after(() => h?.close())

test('shortcut editor: pick a new combination, it lands in [keys] and works', async () => {
  await h.press('Ctrl+,')
  await until(async () => (await h.screen()) === 'settings', 'settings')
  await h.ui.click('[data-page-go="tasten"]')
  const row = h.ui.locator('#keys .row', { hasText: 'Neuer Tab' })
  await row.locator('button').click()
  await until(async () => /Taste drücken/.test(await row.locator('kbd').textContent()), 'listening')
  await h.ui.keyboard.press('Control+Alt+n')
  await until(() => /new_tab = "Ctrl\+Alt\+N"/.test(readFileSync(join(h.profile, 'config.toml'), 'utf8')), 'written to file')
  await h.press('Ctrl+,')
  await until(async () => (await h.screen()) === 'browse', 'settings closed')
  await h.press('Ctrl+Alt+N')
  await until(async () => (await h.screen()) === 'command', 'new tab from the new shortcut opens the address bar') // a new tab is only a real tab once something is opened
  await until(() => h.ui.evaluate(() => document.querySelector('.new-tab').hasAttribute('data-active')), 'New tab is highlighted')
  await h.ui.keyboard.press('Escape')
})

test('shortcut editor refuses a combination that another action already uses', async () => {
  await h.press('Ctrl+,')
  await until(async () => (await h.screen()) === 'settings', 'settings')
  await h.ui.click('[data-page-go="tasten"]')
  const row = h.ui.locator('#keys .row', { hasText: 'Tab schließen' })
  await row.locator('button').click()
  await h.ui.keyboard.press('Control+r') // reload
  await until(async () => /gehört zu/.test(await row.locator('kbd').textContent()), 'clash message')
  assert.doesNotMatch(readFileSync(join(h.profile, 'config.toml'), 'utf8'), /close_tab = "Ctrl\+R"/)
})

test('custom.css restyles the shell live and reverts when removed', async () => {
  writeFileSync(join(h.profile, 'custom.css'), '.side-top { display: none; }')
  await until(() => h.ui.evaluate(() => getComputedStyle(document.querySelector('.side-top')).display === 'none'), 'brand hidden')
  writeFileSync(join(h.profile, 'custom.css'), '')
  await until(() => h.ui.evaluate(() => getComputedStyle(document.querySelector('.side-top')).display !== 'none'), 'brand back')
})

test('a theme file loads by name from the setting', async () => {
  mkdirSync(join(h.profile, 'themes'), { recursive: true })
  writeFileSync(join(h.profile, 'themes', 'rot.css'), ':root { --text-secondary: rgb(200, 0, 0); } .side-top { color: rgb(200, 0, 0); }')
  await h.ui.evaluate(() => window.gus.invoke('config:set', 'appearance', 'theme_css', 'rot'))
  await until(() => h.ui.evaluate(() => getComputedStyle(document.querySelector('.side-top')).color === 'rgb(200, 0, 0)'), 'theme applied')
  const bad = await h.ui.evaluate(() => window.gus.invoke('config:set', 'appearance', 'theme_css', '../evil'))
  assert.equal(bad.ok, false)
})

test('per-site rules: zoom and css apply to matching pages only', async () => {
  const p = join(h.profile, 'config.toml')
  writeFileSync(p, readFileSync(p, 'utf8') + '\n[[sites]]\nmatch = "127.0.0.1"\nzoom_percent = 150\ncss = "h1 { color: rgb(1, 2, 3); }"\n')
  await until(() => h.ui.evaluate(() => document.querySelector('#cfg-text').textContent.includes('match = "127.0.0.1"') && document.querySelector('#issues').hidden), 'config reloaded and accepted')
  await h.go(`${h.origin}/a`)
  const page = await until(() => h.page(`${h.origin}/a`), 'page target')
  await until(async () => (await page.evaluate(() => getComputedStyle(document.querySelector('h1')).color)) === 'rgb(1, 2, 3)', 'css applied')
  await until(async () => /150/.test(await h.ui.locator('#zoom').textContent()), 'zoom 150')
  assert.deepEqual(h.errors, [])
})
