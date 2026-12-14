// Widevine (Netflix, Disney+, Spotify): the engine must hand a page a CDM. Only the castlabs build of Electron can.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { launch, until } from './harness.mjs'

test('a page gets a Widevine key system', async () => {
  const h = await launch({ port: 9378, pages: { '/': '<title>drm</title>' } })
  try {
    await h.go(`http://${h.origin}/`)
    const page = await until(() => h.page(h.origin), 'page')
    // The window does not wait for the CDM; on a fresh profile it is still downloading when the first page loads.
    const ask = () => page.evaluate(() => navigator.requestMediaKeySystemAccess('com.widevine.alpha', [{ initDataTypes: ['cenc'], videoCapabilities: [{ contentType: 'video/mp4; codecs="avc1.42E01E"', robustness: 'SW_SECURE_DECODE' }] }])
      .then(async (a) => { await a.createMediaKeys(); return a.keySystem }, (e) => String(e)))
    const result = await until(async () => { const r = await ask(); return r === 'com.widevine.alpha' && r }, 'Widevine', 60000).catch(async () => { await page.reload(); return ask() })
    assert.equal(result, 'com.widevine.alpha')
  } finally { await h.close() }
})
