import { test } from 'node:test'
import assert from 'node:assert/strict'
import { signInUa, SIGN_IN_UA } from '../../src/core/signin.ts'

test('only the Google sign-in host gets the Firefox identity', () => {
  assert.equal(signInUa('https://accounts.google.com/v3/signin/identifier'), SIGN_IN_UA)
  for (const url of ['https://www.google.com/', 'https://accounts.google.com.evil.test/', 'https://evil.test/?u=https://accounts.google.com/', 'http://accounts.google.com/', 'about:blank', '']) {
    assert.equal(signInUa(url), null, url)
  }
  assert.match(SIGN_IN_UA, /Firefox\/\d+/)
})
