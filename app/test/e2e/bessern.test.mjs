// User wishes from the browser research (docs/26): blocker off for one site, the fingerprint shield.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { launch, until, wait } from './harness.mjs'

const ads = '<title>Ads</title><img src="https://googleads.g.doubleclick.net/pagead/ads?x=1"><script src="https://www.googletagmanager.com/gtm.js?id=GTM-X"></script>'
// A flat grey canvas: any pixel that is not 100 was changed by the shield.
const fp = `<title>FP</title><script>
  const c = document.createElement('canvas'); c.width = c.height = 64
  const x = c.getContext('2d'); x.fillStyle = 'rgb(100,100,100)'; x.fillRect(0, 0, 64, 64)
  const d = x.getImageData(0, 0, 64, 64).data
  let changed = 0; for (let i = 0; i < d.length; i += 4) if (d[i] !== 100 || d[i + 1] !== 100 || d[i + 2] !== 100) changed++
  window.__fp = { changed, cores: navigator.hardwareConcurrency }
</script>`
let h
before(async () => { h = await launch({ env: { GUS_NO_UBO: '1' }, port: 9341, pages: { '/ads': ads, '/fp': fp } }) })
after(() => h?.close())

const info = () => h.ui.evaluate(() => window.gus.invoke('site:info'))

test('site inspector: blocker switch is per website, persists, and blocks again when switched back', async () => {
  await h.go(`${h.origin}/ads`)
  await until(async () => (await info())?.blocked >= 1, 'ads blocked on a normal page', 15000)
  await h.ui.click('#btn-site-info')
  await until(() => h.ui.evaluate(() => !document.getElementById('site-info-overlay').hidden), 'site info open')
  assert.equal(await h.ui.locator('#si-blocker').getAttribute('aria-checked'), 'true')
  await h.ui.click('#si-blocker')
  await until(async () => (await info())?.blockerSiteOff === true, 'site exempt')
  await until(() => { try { return /127\.0\.0\.1/.test(readFileSync(join(h.profile, 'blockeroff.json'), 'utf8')) } catch { return false } }, 'exemption saved')
  assert.equal(await h.ui.locator('#si-blocker').getAttribute('aria-checked'), 'false')
  await wait(2500) // the page reloaded; nothing may be counted any more
  assert.equal((await info()).blocked, 0)
  assert.equal((await info()).blockerOff, false, 'the global switch is untouched')
  await h.ui.click('#si-blocker')
  await until(async () => (await info())?.blockerSiteOff === false, 'site back on')
  await until(async () => (await info())?.blocked >= 1, 'blocked again after switching back', 15000)
})

test('fingerprint shield: switched off it changes nothing, switched on it changes canvas and cores', async () => {
  await h.ui.click('#si-close').catch(() => {})
  await h.ui.evaluate(() => window.gus.invoke('config:set', 'privacy', 'fingerprint_shield', false))
  await wait(300)
  await h.go(`${h.origin}/fp`)
  const off = await until(() => h.page('/fp')?.evaluate(() => window.__fp), 'fingerprint read (shield off)')
  assert.equal(off.changed, 0)
  await h.ui.evaluate(() => window.gus.invoke('config:set', 'privacy', 'fingerprint_shield', true))
  await wait(300)
  await h.go(`${h.origin}/fp?on`)
  const on = await until(() => h.page('/fp?on')?.evaluate(() => window.__fp), 'fingerprint read (shield on)')
  assert.ok(on.changed > 0, 'canvas pixels were perturbed')
  assert.ok(on.changed < 64 * 64 / 4, 'but only a few')
  assert.equal(on.cores, 4)
  await h.ui.evaluate(() => window.gus.invoke('config:set', 'privacy', 'fingerprint_shield', false))
  await wait(300)
  await h.go(`${h.origin}/fp?off`)
  const off2 = await until(() => h.page('/fp?off')?.evaluate(() => window.__fp), 'fingerprint read (shield off again)')
  assert.equal(off2.changed, 0)
})
