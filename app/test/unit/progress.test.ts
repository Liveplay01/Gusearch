import { test } from 'node:test'
import assert from 'node:assert/strict'
import { taskbarProgress } from '../../src/core/progress.ts'

test('taskbar: nothing running, a sum, paused, and an unknown size', () => {
  assert.deepEqual(taskbarProgress([]), { value: -1, mode: 'none' })
  assert.deepEqual(taskbarProgress([{ got: 1, total: 4, paused: false }, { got: 1, total: 4, paused: true }]), { value: 0.25, mode: 'normal' })
  assert.equal(taskbarProgress([{ got: 1, total: 2, paused: true }]).mode, 'paused')
  assert.deepEqual(taskbarProgress([{ got: 9, total: 0, paused: false }]), { value: 0, mode: 'indeterminate' })
})
