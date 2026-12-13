import test from 'node:test'
import assert from 'node:assert/strict'
import { dropLogin, loginOrigin, loginsFor, neverFor, parseVault, putLogin } from '../../src/core/passwords.ts'

test('logins are kept for https and for this machine only', () => {
  assert.equal(loginOrigin('https://example.com/login?x=1'), 'https://example.com')
  assert.equal(loginOrigin('http://127.0.0.1:8080/'), 'http://127.0.0.1:8080')
  for (const url of ['http://example.com/', 'file:///C:/x.html', 'data:text/html,x', 'not a url']) assert.equal(loginOrigin(url), null, url)
})

test('a login is matched by exact origin, replaced by user and removable', () => {
  let v = parseVault(null)
  v = putLogin(v, { origin: 'https://a.example', user: 'u', secret: '1' })
  v = putLogin(v, { origin: 'https://a.example', user: 'u', secret: '2' })
  assert.deepEqual(loginsFor(v, 'https://a.example').map((l) => l.secret), ['2'])
  assert.deepEqual(loginsFor(v, 'https://a.example.evil.test'), [])
  assert.deepEqual(dropLogin(v, 'https://a.example', 'u').logins, [])
  assert.deepEqual(neverFor(neverFor(v, 'https://b.example'), 'https://b.example').never, ['https://b.example'])
})

test('a broken or foreign file starts an empty vault', () => {
  for (const text of ['nope', 'null', '{"logins":[{"origin":1}],"never":[2]}']) assert.deepEqual(parseVault(text), { logins: [], never: [] }, text)
})
