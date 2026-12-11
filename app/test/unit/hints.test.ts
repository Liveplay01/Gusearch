import test from 'node:test'
import assert from 'node:assert/strict'
import { hintLabels } from '../../src/core/hints.ts'

test('few links: one letter each', () => {
  assert.deepEqual(hintLabels(3), ['a', 's', 'd'])
  assert.equal(hintLabels(0).length, 0)
})
test('many links: distinct labels, never a prefix of another, exactly n', () => {
  for (const n of [26, 27, 100, 120, 300, 676]) {
    const l = hintLabels(n)
    assert.equal(l.length, n, `count ${n}`)
    assert.equal(new Set(l).size, n, `distinct ${n}`)
    for (const a of l) for (const b of l) if (a !== b) assert.ok(!b.startsWith(a), `${a} prefixes ${b}`)
  }
})
test('home row comes first', () => { assert.equal(hintLabels(120)[0], 'a') })
