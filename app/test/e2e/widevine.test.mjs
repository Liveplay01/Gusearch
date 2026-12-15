// Widevine (Netflix, Disney+, Spotify): the engine must hand a page a CDM. Only the castlabs build of Electron can.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { launch, until } from './harness.mjs'

const askForKeys = (page) => page.evaluate(() => navigator.requestMediaKeySystemAccess('com.widevine.alpha', [{ initDataTypes: ['cenc'], videoCapabilities: [{ contentType: 'video/mp4; codecs="avc1.42E01E"', robustness: 'SW_SECURE_DECODE' }] }])
  .then(async (a) => { await a.createMediaKeys(); return a.keySystem }, (e) => String(e)))

test('a page gets a Widevine key system', async () => {
  const h = await launch({ port: 9378, pages: { '/': '<title>drm</title>' } })
  try {
    await h.go(`http://${h.origin}/`)
    const page = await until(() => h.page(h.origin), 'page')
    // The window does not wait for the CDM; on a fresh profile it is still downloading when the first page loads.
    const result = await until(async () => { const r = await askForKeys(page); return r === 'com.widevine.alpha' && r }, 'Widevine', 60000).catch(async () => { await page.reload(); return askForKeys(page) })
    assert.equal(result, 'com.widevine.alpha')
  } finally { await h.close() }
})

// Switching DRM off means not even asking Google for the module: no CDM in the profile, no key system for the page.
test('with DRM switched off the module is never fetched', async () => {
  const h = await launch({ port: 9379, config: '[tabs]\nhome = "about:blank"\n[privacy]\ndrm = false\n', pages: { '/': '<title>drm</title>' } })
  try {
    await h.go(`http://${h.origin}/`)
    const page = await until(() => h.page(h.origin), 'page')
    assert.notEqual(await askForKeys(page), 'com.widevine.alpha', 'no key system without the module')
    await new Promise((r) => setTimeout(r, 4000)) // enough time for a download that must not happen
    assert.equal(existsSync(join(h.profile, 'WidevineCdm')), false, 'no CDM in the profile')
  } finally { await h.close() }
})
