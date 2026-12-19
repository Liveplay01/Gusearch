// New shell behaviour: no tab at first, settings pages, engine presets, sidebar resize, tooltips, quick move, glass, local API.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { launch, until, wait } from './harness.mjs'

let h
before(async () => { h = await launch({ port: 9360, pages: { '/a': '<title>Seite A</title><h1>Hallo</h1>' } }) })
after(() => h?.close())
const cfgText = () => readFileSync(join(h.profile, 'config.toml'), 'utf8')
const set = (s, k, v) => h.ui.evaluate(([a, b, c]) => window.gus.invoke('config:set', a, b, c), [s, k, v])

test('a fresh profile starts in English', async () => {
  const fresh = await launch({ port: 9493, config: null })
  try {
    await until(() => fresh.ui.evaluate(() => document.documentElement.lang === 'en'), 'English interface')
    assert.match(readFileSync(join(fresh.profile, 'config.toml'), 'utf8'), /^language = "en"/m)
  } finally {
    await fresh.close()
  }
})

test('"New tab" only highlights: the start page shows, no tab is made until something is opened', async () => {
  const n = (await h.tabs()).length
  await h.press('Ctrl+T')
  await until(async () => (await h.screen()) === 'command', 'address bar open')
  await h.ui.keyboard.press('Escape')
  assert.equal((await h.tabs()).length, n)
  assert.equal(await h.ui.evaluate(() => document.querySelector('.new-tab').hasAttribute('data-active')), true)
  assert.equal(await h.ui.evaluate(() => getComputedStyle(document.getElementById('start')).display !== 'none'), true, 'start page visible')
  assert.equal((await h.tabs()).some((t) => t.selected), false, 'no tab is selected')
  await h.go(`${h.origin}/a`)
  await until(async () => (await h.tabs()).some((t) => t.title === 'Seite A' && t.selected), 'tab made on navigation')
})

test('settings show one page at a time', async () => {
  await h.ui.click('#btn-settings')
  await until(async () => (await h.screen()) === 'settings', 'settings')
  const visible = () => h.ui.evaluate(() => [...document.querySelectorAll('#s-main > section')].filter((s) => s.offsetParent).map((s) => s.id))
  assert.deepEqual(await visible(), ['s-suche', 's-start', 's-language'])
  await h.ui.click('[data-page-go="tabs"]')
  assert.deepEqual(await visible(), ['s-tabs', 's-sleep', 's-spaces'])
  await h.ui.click('[data-page-go="erweiterungen"]')
  assert.deepEqual(await visible(), ['s-erweiterungen', 's-api'])
  assert.equal(await h.ui.locator('[data-page-go="erweiterungen"]').getAttribute('aria-current'), 'page')
})

test('settings are a tab: switching away keeps it, coming back shows it, the gear closes it', async () => {
  const own = async () => (await h.tabs()).find((t) => t.title === 'Einstellungen')
  assert.equal((await own())?.selected, true)
  await h.ui.locator('.tab', { hasText: 'Seite A' }).click()
  await until(async () => (await h.screen()) === 'browse', 'page')
  assert.ok(await own(), 'settings tab stays in the list')
  await h.ui.locator('.tab', { hasText: 'Einstellungen' }).click()
  await until(async () => (await h.screen()) === 'settings', 'settings again')
  await h.ui.click('#btn-settings')
  await until(async () => (await h.screen()) === 'browse', 'closed')
  assert.equal(await own(), undefined)
  await h.ui.click('#btn-settings')
  await until(async () => (await h.screen()) === 'settings', 'reopened')
})

test('about page: version, update state and the real default-browser status', async () => {
  await h.ui.click('[data-page-go="ueber"]')
  assert.deepEqual(await h.ui.evaluate(() => [...document.querySelectorAll('#s-main > section')].filter((s) => s.offsetParent).map((s) => s.id)), ['s-ueber', 's-anpassen'])
  assert.match(await h.ui.locator('#about-version').textContent(), /^Version \d+\.\d+\.\d+/)
  const upd = await h.ui.evaluate(() => window.gus.invoke('update:state'))
  assert.equal(upd.current, upd.current.match(/^\d+\.\d+\.\d+/)?.[0])
  const built = !!process.env.GUS_E2E_EXE // the same tests run against a built app
  assert.equal(upd.packaged, built)
  assert.equal(await h.ui.locator('#update-install').isVisible(), false)
  const def = await h.ui.evaluate(() => window.gus.invoke('default:status'))
  assert.equal(def.platform, process.platform)
  assert.equal(def.canSet, built, 'only an installed build can send Windows to its settings')
  assert.match(await h.ui.locator('#default-msg').textContent(), /installierte Version|Standardbrowser|Windows kennt/)
})

test('profiles: creating a second identity writes the registry and keeps the open one', async () => {
  await h.ui.click('[data-page-go="import"]')
  await h.ui.fill('#profile-new', 'Arbeit')
  await h.ui.click('#profile-add')
  await until(() => /"name": "Arbeit"/.test(readFileSync(join(h.profile, 'profiles.json'), 'utf8')), 'profile saved')
  await until(() => h.ui.evaluate(() => document.querySelectorAll('#profile-list .row').length === 2), 'two profile rows')
  assert.equal(await h.ui.locator('#profile-list .row[data-active] input.field').inputValue(), 'Standard')
  assert.equal(await h.ui.locator('#profile-list .row[data-active] button', { hasText: 'Aktiv' }).isDisabled(), true)
  assert.equal(await h.ui.locator('#profile-label').textContent(), await h.ui.locator('#spaces button[aria-pressed="true"]').textContent())
  const labels = await h.ui.locator('#profile-list .row input.field[aria-label]').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')))
  assert.deepEqual(labels, ['Name von Standard', 'Name von Arbeit'])
  const st = await h.ui.evaluate(() => window.gus.invoke('profile:state'))
  assert.equal(st.list.length, 2)
  assert.equal(st.active.id, 'default')
})

test('space switch menu and bar can be hidden and shown again', async () => {
  await h.ui.click('[data-page-go="tabs"]')
  for (const [part, el] of [['ui-profile', 'profile-switch'], ['ui-spaces', 'spaces']]) {
    const sw = h.ui.locator(`.switch[data-part="${part}"]`)
    const parked = () => h.ui.evaluate((id) => !document.querySelector(`#${id}`)?.dataset.zone, el)
    await sw.click()
    await until(parked, `${part} hidden`)
    await until(async () => (await sw.getAttribute('aria-checked')) === 'false', `${part} switch off`)
    await sw.click()
    await until(async () => !(await parked()), `${part} back`)
  }
})

test('search engine is a pick list; "Eigene" reveals the address field', async () => {
  await h.ui.click('[data-page-go="allgemein"]')
  assert.equal(await h.ui.locator('#engine').isVisible(), false)
  await h.ui.locator('#engine-pick [aria-label="Google"]').click()
  await until(() => /engine = "https:\/\/www\.google\.com\/search\?q=%s"/.test(cfgText()), 'google saved')
  await until(() => h.ui.locator('#engine-pick button[aria-pressed="true"]').getAttribute('aria-label').then((t) => t === 'Google'), 'google marked')
  await h.ui.locator('#engine-pick [aria-label="Eigene Adresse"]').click()
  assert.equal(await h.ui.locator('#engine').isVisible(), true)
  await h.ui.locator('#engine-pick [aria-label="DuckDuckGo"]').click()
  await until(() => /duckduckgo/.test(cfgText()), 'back to the default')
})

test('start page: background, clock and custom links', async () => {
  await h.press('Ctrl+T') // leaves the settings tab: no tab is selected, the start page shows
  await until(async () => (await h.screen()) === 'command', 'address bar')
  await h.ui.keyboard.press('Escape')
  await until(async () => (await h.screen()) === 'browse', 'start page')
  await h.ui.click('#btn-settings')
  await until(async () => (await h.screen()) === 'settings', 'back in settings')
  await h.ui.click('[data-page-go="allgemein"]')
  await h.ui.locator('#start-bg button', { hasText: 'Ozean' }).click()
  await set('start', 'clock', true)
  await h.ui.locator('[data-set="start.links"] [data-v="custom"]:visible').click()
  await h.ui.fill('#start-link-name', 'Beispiel')
  await h.ui.fill('#start-link-url', 'example.org')
  await h.ui.click('#start-link-add')
  await h.ui.fill('#start-link-url', 'javascript:alert(1)')
  await h.ui.click('#start-link-add')
  assert.match(await h.ui.locator('#start-link-msg').textContent(), /keine gültige/)
  await h.ui.click('#btn-settings')
  await until(async () => (await h.screen()) === 'browse', 'browse') // the start page is drawn when it is in front
  await until(() => h.ui.evaluate(() => document.getElementById('start').dataset.bg === 'ocean'), 'ocean background')
  // every named background has its own colours (a fallback rule used to win over all of them)
  assert.match(await h.ui.evaluate(() => getComputedStyle(document.getElementById('start')).getPropertyValue('--sa')), / 2[23]0\)/, 'ocean is blue')
  await set('start', 'background', 'forest')
  await until(() => h.ui.evaluate(() => /150/.test(getComputedStyle(document.getElementById('start')).getPropertyValue('--sa'))), 'forest is green')
  await set('start', 'background', 'ocean')
  await until(() => h.ui.evaluate(() => /^\d\d:\d\d$/.test(document.getElementById('start-clock').textContent)), 'clock shows HH:MM')
  await until(() => h.ui.evaluate(() => [...document.querySelectorAll('#start-chips .chip')].some((c) => c.lastElementChild.textContent === 'Beispiel')), 'custom link chip')
  await set('start', 'clock', false)
  await set('start', 'background', 'none')
  await h.go(`${h.origin}/a`)
})

test('sidebar width: dragging the seam saves it, double click resets', async () => {
  await until(async () => (await h.screen()) === 'browse', 'browse')
  const box = await h.ui.locator('#side-resize').boundingBox()
  await h.ui.mouse.move(box.x + 3, box.y + 40)
  await h.ui.mouse.down()
  await h.ui.mouse.move(box.x + 83, box.y + 40, { steps: 4 })
  await h.ui.mouse.up()
  await until(() => /sidebar_width = (2[7-9]\d|3\d\d)/.test(cfgText()), 'wider width written')
  assert.ok((await h.ui.evaluate(() => document.querySelector('.side').getBoundingClientRect().width)) > 255)
  await h.ui.locator('#side-resize').dblclick()
  await until(() => /sidebar_width = 196/.test(cfgText()), 'reset to 196')
})

test('tooltip: appears after a pause with the shortcut; the switch removes the shortcut', async () => {
  const tip = () => h.ui.evaluate(() => { const t = document.getElementById('tip'); return t.hidden ? null : { text: t.textContent, kbd: !!t.querySelector('kbd') } })
  await h.ui.mouse.move(600, 400)
  await wait(600) // a label closed just before makes the next one come at once
  await h.ui.hover('#btn-reload')
  assert.equal(await tip(), null, 'not at once')
  await until(async () => (await tip())?.kbd === true, 'tooltip with shortcut', 3000)
  await set('appearance', 'shortcut_hints', false)
  await h.ui.hover('#btn-sidebar')
  await h.ui.hover('#btn-reload')
  await until(async () => (await tip())?.kbd === false, 'tooltip without shortcut', 3000)
  await set('appearance', 'shortcut_hints', true)
})

test('quick move: a short wobble or a double click moves nothing', async () => {
  const b = await h.ui.locator('#btn-reload').boundingBox()
  await h.ui.mouse.move(b.x + 5, b.y + 5)
  await h.ui.mouse.down()
  await h.ui.mouse.move(b.x + 17, b.y + 5)
  assert.equal(await h.ui.evaluate(() => document.body.hasAttribute('data-moving')), false, '12 px is still a click')
  await h.ui.mouse.up()
  await h.ui.locator('#btn-reload').dblclick()
  assert.equal(await h.ui.evaluate(() => document.body.hasAttribute('data-moving')), false, 'double click')
})

test('quick move: one pull drags an element into the sidebar, the mode ends with the drop', async () => {
  const b = await h.ui.locator('#btn-reload').boundingBox()
  await h.ui.mouse.move(b.x + 5, b.y + 5)
  await h.ui.mouse.down()
  await h.ui.mouse.move(b.x + 45, b.y + 5)
  await until(() => h.ui.evaluate(() => document.body.hasAttribute('data-moving')), 'moving mode on')
  const to = await h.ui.locator('#blocks-sidebar').boundingBox()
  await h.ui.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 5 })
  await h.ui.mouse.up()
  await until(() => h.ui.evaluate(() => !!document.querySelector('#blocks-sidebar #btn-reload')), 'moved into the sidebar')
  await until(() => h.ui.evaluate(() => !document.body.hasAttribute('data-moving')), 'mode ended')
  assert.equal(await h.ui.evaluate(() => window.gus.invoke('test:lib')), false, 'no library window opened')
  await h.ui.evaluate(() => window.gus.invoke('layout:reset'))
})

test('Escape cancels quick move', async () => {
  await until(() => h.ui.evaluate(() => !document.querySelector('#blocks-sidebar #btn-reload')), 'layout reset')
  const b = await h.ui.locator('#btn-reload').boundingBox()
  await h.ui.mouse.move(b.x + 5, b.y + 5)
  await h.ui.mouse.down()
  await h.ui.mouse.move(b.x + 45, b.y + 5)
  await until(() => h.ui.evaluate(() => document.body.hasAttribute('data-moving')), 'moving')
  await h.ui.keyboard.press('Escape')
  await until(() => h.ui.evaluate(() => !document.body.hasAttribute('data-moving')), 'Escape ends it')
  await h.ui.mouse.up()
})

test('glass style sets the attribute; the menu button exists', async () => {
  await set('appearance', 'style', 'glass')
  await until(() => h.ui.evaluate(() => document.documentElement.dataset.style === 'acrylic'), 'glass alias')
  await set('appearance', 'style', 'solid')
  await until(() => h.ui.evaluate(() => document.documentElement.dataset.style === 'solid'), 'solid')
  assert.equal(await h.ui.locator('#btn-menu').isVisible(), true)
})

test('local API: off by default; with the token it lists tabs, without it or from a web page it refuses', async () => {
  const port = 7791
  await set('api', 'port', port)
  assert.equal(await fetch(`http://127.0.0.1:${port}/v1`).then(() => true, () => false), false, 'nothing listens while it is off')
  await set('api', 'enabled', true)
  await until(() => fetch(`http://127.0.0.1:${port}/v1`).then(() => true, () => false), 'server up')
  const token = readFileSync(join(h.profile, 'api-token'), 'utf8').trim()
  const auth = { authorization: `Bearer ${token}` }
  assert.equal((await fetch(`http://127.0.0.1:${port}/v1/tabs`)).status, 401)
  assert.equal((await fetch(`http://127.0.0.1:${port}/v1/tabs`, { headers: { ...auth, origin: 'https://evil.example' } })).status, 403)
  const ok = await fetch(`http://127.0.0.1:${port}/v1/tabs`, { headers: auth })
  assert.equal(ok.status, 200)
  assert.ok(JSON.stringify(await ok.json()).includes('Seite A'))
  assert.equal((await fetch(`http://127.0.0.1:${port}/v1/eval`, { method: 'POST', headers: { ...auth, 'content-type': 'application/json' }, body: '{"code":"1"}' })).status >= 400, true, 'control is off')
  const mcp = await fetch(`http://127.0.0.1:${port}/mcp`, { method: 'POST', headers: { ...auth, 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }) })
  const names = (await mcp.json()).result.tools.map((t) => t.name)
  assert.ok(names.includes('list_tabs') && !names.includes('run_javascript'))
  await set('api', 'enabled', false)
  await until(() => fetch(`http://127.0.0.1:${port}/v1`).then(() => false, () => true), 'server down again')
})

test('no console errors', async () => {
  await wait(200)
  assert.deepEqual(h.errors, [])
})
