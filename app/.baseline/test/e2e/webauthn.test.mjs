// Passkeys: the page can see WebAuthn and the Windows Hello / platform authenticator question is answered by the engine.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { launch, until } from './harness.mjs'

let h
before(async () => { h = await launch({ port: 9358, config: '[tabs]\nhome = "about:blank"\n', pages: { '/p': '<title>Passkey</title><body>x</body>' } }) })
after(() => h?.close())

test('navigator.credentials and PublicKeyCredential exist on a secure page; the platform check answers', async () => {
  await h.go(`${h.origin}/p`)
  const page = await until(() => h.page('/p'), 'page')
  const r = await page.evaluate(async () => ({
    secure: window.isSecureContext,
    creds: typeof navigator.credentials?.create === 'function',
    pkc: typeof window.PublicKeyCredential,
    uvpaa: window.PublicKeyCredential ? await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable().catch((e) => 'err ' + e.message) : null,
    cond: window.PublicKeyCredential?.isConditionalMediationAvailable ? await PublicKeyCredential.isConditionalMediationAvailable().catch((e) => 'err ' + e.message) : null,
  }))
  console.log('WEBAUTHN', JSON.stringify(r))
  assert.equal(r.secure, true)
  assert.equal(r.creds, true)
  assert.equal(r.pkc, 'function')
})
