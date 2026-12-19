import { test } from 'node:test'
import assert from 'node:assert/strict'
import { throttle } from '../../src/core/throttle.ts'

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

test('throttle: first call at once, a burst costs one more, cancel drops the pending one', async () => {
  let n = 0
  const f = throttle(() => n++, 20)
  f()
  assert.equal(n, 1)
  f(); f(); f()
  assert.equal(n, 1)
  await wait(70)
  assert.equal(n, 2) // the calls during the pause are made up once, not three times
  f()
  assert.equal(n, 3) // quiet again: no delay
  f(); f.cancel()
  await wait(70)
  assert.equal(n, 3)
})
