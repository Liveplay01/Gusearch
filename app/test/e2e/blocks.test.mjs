// Blocks: built-ins toggle, a user's own file appears live, a broken file shows its error.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { launch, until, wait } from './harness.mjs'

let h
const lib = () => until(() => h.page('/ui/lib.html'), 'library window') // its own window, opened with the layout mode
const libRow = async (name) => { const l = await lib(); await l.fill('#block-q', name); return l.locator('#block-list .tile', { hasText: name }) } // a search looks in every category
before(async () => { h = await launch({ port: 9349 }) })
after(() => h?.close())

test('built-in block: off by default, switch puts it in the topbar and persists', async () => {
  assert.equal(await h.ui.evaluate(() => document.querySelectorAll('.block').length), 0)
  await h.ui.evaluate(() => window.gus.invoke('screen:set', 'layout'))
  await until(async () => (await h.screen()) === 'layout', 'layout mode')
  const sw = await libRow('Lesemodus')
  await sw.click()
  await until(() => h.ui.evaluate(() => !!document.querySelector('#blocks-topbar .block[data-block="reader-button"]')), 'block in topbar')
  assert.match(readFileSync(join(h.profile, 'blocks.json'), 'utf8'), /reader-button/)
  await sw.click()
  await until(() => h.ui.evaluate(() => !document.querySelector('.block')), 'block gone')
})

test('user block: new file shows up live with its css, a broken one shows the error', async () => {
  mkdirSync(join(h.profile, 'blocks'), { recursive: true })
  writeFileSync(join(h.profile, 'blocks', 'mein-link.toml'), 'name = "Mein Link"\nslot = "sidebar"\ntype = "link"\nlabel = "Beispiel"\nurl = "https://example.org"\ncss = "[data-block=\\"mein-link\\"] { color: rgb(9, 8, 7); }"\n')
  writeFileSync(join(h.profile, 'blocks', 'kaputt.toml'), 'slot = "nirgendwo"\ntype = "link"\nlabel = "x"\n')
  await until(async () => (await libRow('kaputt')).count().then((n) => n === 1), 'both listed')
  assert.match(await (await libRow('kaputt')).locator('small.bad').textContent(), /slot muss/)
  await (await libRow('Mein Link')).click()
  await until(() => h.ui.evaluate(() => !!document.querySelector('#blocks-sidebar .block[data-block="mein-link"]')), 'user block drawn')
  await until(() => h.ui.evaluate(() => getComputedStyle(document.querySelector('[data-block="mein-link"]')).color === 'rgb(9, 8, 7)'), 'its css applied')
})


test('layout mode: drag a block from the topbar into the sidebar, it stays there', async () => {
  await h.ui.evaluate(() => window.gus.invoke('screen:set', 'layout'))
  await (await libRow('Lesemodus')).click()
  await until(() => h.ui.evaluate(() => !!document.querySelector('#blocks-topbar .block')), 'block in topbar')
  await until(async () => (await h.screen()) === 'layout', 'layout mode')
  assert.equal(await h.ui.evaluate(() => document.getElementById('layout-bar').hidden), false)
  await h.ui.locator('#blocks-topbar .block').dragTo(h.ui.locator('#blocks-sidebar'))
  await wait(400) // the drop is delivered a moment after the mouse is released
  await until(() => h.ui.evaluate(() => !!document.querySelector('#blocks-sidebar .block[data-block="reader-button"]')), 'block moved to the sidebar')
  assert.match(readFileSync(join(h.profile, 'blocks.json'), 'utf8'), /"reader-button":\{"slot":"sidebar"/)
  await h.ui.keyboard.press('Escape')
  await until(async () => (await h.screen()) === 'browse', 'Escape leaves layout mode')
  assert.equal(await h.ui.evaluate(() => !!document.querySelector('#blocks-sidebar .block[data-block="reader-button"]')), true)
  assert.equal(await h.ui.evaluate(() => document.querySelector('.block').draggable), false)
})

test('layout mode: reset puts blocks back where their file says', async () => {
  await h.ui.evaluate(() => window.gus.invoke('screen:set', 'layout'))
  await until(async () => (await h.screen()) === 'layout', 'layout mode')
  await h.ui.click('#layout-reset')
  await until(() => h.ui.evaluate(() => !!document.querySelector('#blocks-topbar .block[data-block="reader-button"]')), 'back in the topbar')
  await h.ui.click('#layout-done')
  await until(async () => (await h.screen()) === 'browse', 'done')
})


test('library: five categories, filterable; live blocks show values; the search block navigates', async () => {
  await h.ui.evaluate(() => window.gus.invoke('screen:set', 'layout'))
  const l = await lib()
  await l.fill('#block-q', '')
  await until(() => l.evaluate(() => document.querySelectorAll('#block-list section').length === 5), 'five categories')
  assert.deepEqual(await l.evaluate(() => [...document.querySelectorAll('#block-list h3')].map((e) => e.textContent)), ['Knöpfe', 'Bereiche', 'Widgets', 'Links', 'Aussehen'])
  await l.locator('#lib-only').click()
  await until(() => l.evaluate(() => [...document.querySelectorAll('#block-list .tile')].every((t) => t.getAttribute('aria-pressed') !== 'false')), 'only what is in use')
  await l.locator('#lib-only').click()
  await l.fill('#block-q', 'e')
  await until(() => l.evaluate(() => document.querySelectorAll('#block-list .tile').length >= 50), 'a search lists everything that matches')
  await l.fill('#block-q', 'uhr')
  await l.locator('#block-list .tile[data-id="clock"]').click()
  await (await lib()).fill('#block-q', '')
  await h.ui.evaluate(() => window.gus.invoke('block:toggle', 'tab-count', true))
  await until(() => h.ui.evaluate(() => /^\d\d:\d\d$/.test(document.querySelector('.block[data-live="clock"] .block-label')?.textContent ?? '')), 'clock shows HH:MM')
  await until(() => h.ui.evaluate(() => /^\d+ Tabs?$/.test(document.querySelector('.block[data-live="tabcount"] .block-label')?.textContent ?? '')), 'tab count')
})

test('no console errors', () => assert.deepEqual(h.errors, []))
