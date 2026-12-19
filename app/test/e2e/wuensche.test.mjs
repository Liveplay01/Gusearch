// Middle click on the empty tab list, the switch for the tab close button, and encrypted DNS.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { launch, until } from './harness.mjs'

let h
before(async () => { h = await launch({ port: 9577 }) })
after(async () => { await h?.close() })

const config = () => readFileSync(join(h.profile, 'config.toml'), 'utf8')
const set = (sel) => h.ui.evaluate((s) => document.querySelector(s).click(), sel)
const closeShown = () => h.ui.evaluate(() => getComputedStyle(document.querySelector('#tabs .tab .close')).display !== 'none')

test('a middle click on the empty part of the tab list does what New tab does', async () => {
  const box = await h.ui.locator('#tabs').boundingBox()
  await h.ui.mouse.click(box.x + box.width / 2, box.y + box.height - 6, { button: 'middle' })
  await until(async () => (await h.screen()) === 'command', 'new tab opened by middle click')
  await h.ui.keyboard.press('Escape')
  await until(async () => (await h.screen()) === 'browse', 'closed again')
})

test('the close button on tabs can be switched off', async () => {
  await h.ui.hover('#tabs .tab')
  assert.equal(await closeShown(), true)
  await set('[data-set="tabs.close_button"]')
  await until(() => /^close_button = false/m.test(config()), 'saved')
  await until(() => h.ui.evaluate(() => document.body.hasAttribute('data-no-tab-close')), 'applied')
  await h.ui.hover('#tabs .tab')
  assert.equal(await closeShown(), false)
})

test('encrypted DNS is saved and applied without an error', async () => {
  await set('[data-set="privacy.secure_dns"] [data-v="quad9"]')
  await until(() => /^secure_dns = "quad9"/m.test(config()), 'saved')
  await until(() => h.ui.evaluate(() => document.querySelector('[data-set="privacy.secure_dns"] [data-v="quad9"]').getAttribute('aria-pressed') === 'true'), 'shown as chosen')
  assert.deepEqual(h.errors, [])
})
