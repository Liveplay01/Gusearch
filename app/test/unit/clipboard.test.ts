import { test } from 'node:test'
import assert from 'node:assert/strict'
import { copyToClipboard } from '../../src/core/clipboard.ts'

test('copyToClipboard distinguishes a completed write from a rejected one', async () => {
  assert.equal(await copyToClipboard(async () => {}), true)
  assert.equal(await copyToClipboard(async () => false), false)
  assert.equal(await copyToClipboard(async () => { throw new Error('clipboard unavailable') }), false)
})
