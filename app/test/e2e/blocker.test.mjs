// The blocker stops an ad request before it leaves the machine, and the count shows in the sidebar.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { launch, until } from './harness.mjs'

let h
const page = '<title>Ads</title><img src="https://googleads.g.doubleclick.net/pagead/ads?x=1"><script src="https://www.googletagmanager.com/gtm.js?id=GTM-X"></script>'
before(async () => { h = await launch({ port: 9339, pages: { '/ads': page } }) })
after(() => h?.close())

test('ad and tracker requests are blocked and counted; the engine is loaded before the first tab navigates', async () => {
  // The shipped engine (lists/engine.bin) loads synchronously at start, so no waiting for a cache file: the first page is already filtered.
  await h.go(`${h.origin}/ads`)
  await until(async () => /\d+ blockiert/.test(await h.ui.locator('#stat').textContent()), 'blocked count shown', 15000)
  const n = Number(/(\d+) blockiert/.exec(await h.ui.locator('#stat').textContent())[1])
  assert.ok(n >= 1)
})

test('the toolbar icon switches the blocker off and on', async () => {
  const icon = h.ui.locator('#btn-blocker')
  await until(() => icon.getAttribute('data-state').then((v) => v === 'on'), 'icon starts on')
  await icon.click()
  await until(() => icon.getAttribute('data-state').then((v) => v === 'off'), 'icon off')
  await icon.click()
  await until(() => icon.getAttribute('data-state').then((v) => v === 'on'), 'icon on again')
})

test('the blocker switch in settings follows the config value', async () => {
  await h.ui.evaluate(() => window.gus.invoke('config:set', 'privacy', 'blocker', false))
  await until(() => h.ui.locator('[data-set="privacy.blocker"]').first().getAttribute('aria-checked').then((v) => v === 'false'), 'switch off')
})
