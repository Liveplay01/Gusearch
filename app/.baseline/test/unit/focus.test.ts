import test from 'node:test'
import assert from 'node:assert/strict'
import { isBlocked, parseHosts, remainingText, validHostList, DEFAULT_BLOCK } from '../../src/core/focus.ts'
import { loadConfig } from '../../src/core/config.ts'

test('parseHosts: schemes, www and paths are stripped, garbage dropped', () => {
  assert.deepEqual(parseHosts('YouTube.com, https://www.reddit.com/r/x, nonsense, x.com'), ['youtube.com', 'reddit.com', 'x.com'])
})
test('isBlocked: host and subdomains, not look-alikes, not other schemes', () => {
  const h = ['youtube.com', 'x.com']
  assert.equal(isBlocked('https://www.youtube.com/watch?v=1', h), true)
  assert.equal(isBlocked('https://m.youtube.com/', h), true)
  assert.equal(isBlocked('https://notyoutube.com/', h), false)
  assert.equal(isBlocked('https://x.com.evil.example/', h), false)
  assert.equal(isBlocked('about:blank', h), false)
  assert.equal(isBlocked('file:///c:/x.html', h), false)
})
test('remainingText: minutes, then seconds', () => {
  assert.equal(remainingText(10 * 60_000, 0), 'noch 10 Min.')
  assert.equal(remainingText(40_000, 0), 'noch 40 s')
  assert.equal(remainingText(0, 5), 'noch 0 s')
})
test('config: [focus] validated, the default list is valid', () => {
  assert.ok(validHostList(DEFAULT_BLOCK))
  assert.equal(loadConfig('[focus]\nminutes = 50\n').config.focus.minutes, 50)
  const bad = loadConfig('[focus]\nblock = "not a host"\nminutes = 1\n')
  assert.equal(bad.config.focus.block, DEFAULT_BLOCK)
  assert.equal(bad.config.focus.minutes, 25)
  assert.equal(bad.issues.length, 2)
})
