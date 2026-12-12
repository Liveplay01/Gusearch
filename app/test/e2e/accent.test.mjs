// Custom accent: colour wheel in settings, hex field, derived colours, saved to config.toml.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { launch, until } from './harness.mjs'

let h
before(async () => { h = await launch({ port: 9353 }); await h.ui.click('#btn-settings'); await until(async () => (await h.screen()) === 'settings', 'settings open'); await h.ui.click('[data-page-go="aussehen"]') })
after(() => h?.close())

const css = (name) => h.ui.evaluate((n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim().toUpperCase(), name)
const saved = () => h.ui.evaluate(() => window.gus.invoke('config:state').then((c) => c.config.appearance.accent))

test('the wheel opens, a hex value becomes the accent and is saved', async () => {
  assert.equal(await h.ui.evaluate(() => document.getElementById('accent-pop').hidden), true)
  await h.ui.click('#accent-custom')
  assert.equal(await h.ui.evaluate(() => document.getElementById('accent-pop').hidden), false)
  await h.ui.fill('#accent-hex', '#12AB34')
  await h.ui.press('#accent-hex', 'Tab') // blur fires change
  await until(async () => (await saved()).toUpperCase() === '#12AB34', 'saved in config')
  assert.equal(await css('--accent'), '#12AB34')
  assert.equal(await h.ui.evaluate(() => document.documentElement.dataset.accent), 'custom')
  assert.equal(await h.ui.evaluate(() => document.getElementById('accent-custom').getAttribute('aria-pressed')), 'true')
  assert.match(readFileSync(join(h.profile, 'config.toml'), 'utf8'), /accent = "#12AB34"/i)
})

test('clicking the ring changes the hue, the square changes saturation', async () => {
  const ring = await h.ui.locator('#wheel').boundingBox()
  await h.ui.locator('#wheel-ring').click({ position: { x: ring.width * 0.91, y: ring.height / 2 } }) // right edge of the band = hue 90
  await until(async () => (await saved()).toUpperCase() !== '#12AB34', 'hue changed')
  const hue = await h.ui.evaluate(() => Number(document.getElementById('wheel-ring').getAttribute('aria-valuenow')))
  assert.ok(Math.abs(hue - 90) < 6, `hue ${hue}`)
  await h.ui.locator('#wheel-sv').click({ position: { x: 5, y: 91 } }) // bottom left = near black (the corner pixels are rounded off)
  await until(async () => /^#0[0-9A-F]0[0-9A-F]0[0-9A-F]$/i.test(await saved()), 'near black')
})

test('a preset swatch replaces the custom colour and clears the inline values', async () => {
  await h.ui.click('.swatch[data-v="blue"]:visible')
  await until(async () => (await saved()) === 'blue', 'preset saved')
  assert.equal(await h.ui.evaluate(() => document.documentElement.style.getPropertyValue('--accent')), '')
  assert.equal(await h.ui.evaluate(() => document.documentElement.dataset.accent), 'blue')
})

test('Escape closes the wheel; no console errors', async () => {
  await h.ui.focus('#wheel-ring')
  await h.ui.keyboard.press('Escape')
  assert.equal(await h.ui.evaluate(() => document.getElementById('accent-pop').hidden), true)
  assert.deepEqual(h.errors, [])
})
