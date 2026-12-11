import { test } from 'node:test'
import assert from 'node:assert/strict'
import { forgetOrigin, remember, type Remembered } from '../../src/core/permissions.ts'

test('forgetOrigin removes every decision for exactly one site', () => {
  let mem: Remembered = {}
  mem = remember(mem, 'https://maps.example', 'geolocation', 'allow')
  mem = remember(mem, 'https://maps.example', 'notifications', 'deny')
  mem = remember(mem, 'https://chat.example', 'notifications', 'allow')
  assert.deepEqual(forgetOrigin(mem, 'https://maps.example'), {
    'https://chat.example': { notifications: 'allow' },
  })
})
