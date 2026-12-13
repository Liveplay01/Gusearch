import test from 'node:test'
import assert from 'node:assert/strict'
import { signInUa } from '../../src/core/signin.ts'

const ENGINE = 'Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 gusearch/1.0.0 Chrome/150.0.0.0 Electron/45.0.0 Safari/537.36'

test('Google sign-in gets the undisguised engine user agent', () => {
  assert.equal(signInUa('https://accounts.google.com/v3/signin/identifier', ENGINE), ENGINE)
})

test('every other address keeps the normal user agent', () => {
  for (const url of ['https://www.google.com/', 'https://accounts.google.com.evil.example/', 'http://accounts.google.com/', 'https://example.com/?u=https://accounts.google.com/']) {
    assert.equal(signInUa(url, ENGINE), null, url)
  }
})
