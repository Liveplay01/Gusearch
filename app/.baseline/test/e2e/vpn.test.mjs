// The built-in VPN: switched on in the config, the switch starts Tor and shows its progress, and switching off stops it again.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { launch, until } from './harness.mjs'

const tor = join(import.meta.dirname, '..', '..', 'dist', 'tor', 'tor', process.platform === 'win32' ? 'tor.exe' : 'tor')
let h
before(async () => { h = await launch({ port: 9395, vpn: true, pages: { '/p': '<title>Hi</title>hello' } }) })
after(() => h?.close())

const cfg = () => h.ui.evaluate(() => window.gus.invoke('config:state'))
const set = (k, v) => h.ui.evaluate(([k, v]) => window.gus.invoke('config:set', 'privacy', k, v), [k, v])

test('VPN switched on in the config is on at start', async () => {
  const c = await cfg()
  assert.equal(c.config.privacy.vpn, true)
  assert.notEqual(c.vpn.phase, 'off')
})

test('bad exit country is refused', async () => {
  assert.equal((await set('vpn_country', '{de}')).ok, false)
})

test('tor connects at start, switch off stops it', { skip: !existsSync(tor) && 'dist/tor missing: run npm run tor and npm run build', timeout: 180000 }, async () => {
  await until(async () => (await h.ui.locator('[data-set="privacy.vpn"]').getAttribute('aria-checked')) === 'true', 'switch on')
  await until(async () => (await cfg()).vpn.phase === 'on', 'tor connected', 150000)
  await until(async () => (await h.ui.locator('#btn-vpn').getAttribute('data-state')) === 'on', 'toolbar icon shows connected')
  await set('vpn', false)
  await until(async () => (await cfg()).vpn.phase === 'off', 'vpn off')
  await until(async () => (await h.ui.locator('[data-set="privacy.vpn"]').getAttribute('aria-checked')) === 'false', 'switch off')
  await h.go(`http://${h.origin}/p`) // the normal connection works again
})
