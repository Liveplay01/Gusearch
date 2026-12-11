import { test } from 'node:test'
import assert from 'node:assert/strict'
import { preconnectTarget, PRECONNECT_EVERY_MS } from '../../src/core/preconnect.ts'
import type { Suggestion } from '../../src/shared/types.ts'

const row = (kind: Suggestion['kind'], url: string): Suggestion => ({ kind, title: 't', url })

test('the top page row is warmed up, once a minute', () => {
  const seen = new Map<string, number>()
  assert.equal(preconnectTarget([row('history', 'https://github.com/a/b')], 'gith', 1000, seen), 'https://github.com')
  assert.equal(preconnectTarget([row('history', 'https://github.com/c')], 'githu', 2000, seen), null, 'same origin again')
  assert.equal(preconnectTarget([row('go', 'https://github.com/')], 'github.com', 1000 + PRECONNECT_EVERY_MS, seen), 'https://github.com', 'after the connection would have closed')
})

test('only https pages from the top row, never searches, commands or short input', () => {
  const s = () => new Map<string, number>()
  assert.equal(preconnectTarget([row('search', 'https://duckduckgo.com/?q=abc')], 'abc', 0, s()), null)
  assert.equal(preconnectTarget([row('command', 'cmd:x')], 'abcd', 0, s()), null)
  assert.equal(preconnectTarget([row('history', 'http://plain.example/')], 'plain', 0, s()), null)
  assert.equal(preconnectTarget([row('history', 'https://a.example/')], 'ab', 0, s()), null, 'two letters mean nothing yet')
  assert.equal(preconnectTarget([row('history', 'https://a.example/')], '>abc', 0, s()), null)
  assert.equal(preconnectTarget([row('tab', 'https://a.example/'), row('history', 'https://b.example/')], 'abc', 0, s()), null, 'only the top row counts')
  assert.equal(preconnectTarget([], 'abc', 0, s()), null)
})
