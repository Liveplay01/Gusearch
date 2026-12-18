import { test } from 'node:test'
import assert from 'node:assert/strict'
import { awayFromPin } from '../../src/core/pins.ts'
import { formatSpeed } from '../../src/core/openable.ts'

test('a pin counts as left only for another page, not for what redirects and apps change', () => {
  for (const same of ['https://mail.example.com/u/0#inbox', 'https://www.mail.example.com/u/0/']) assert.equal(awayFromPin(same, 'http://mail.example.com/u/0'), false, same)
  assert.equal(awayFromPin('https://mail.example.com/u/1', 'https://mail.example.com/u/0'), true)
  assert.equal(awayFromPin('https://mail.example.com/u/0?q=a', 'https://mail.example.com/u/0'), true)
  assert.equal(awayFromPin('about:blank', 'https://mail.example.com'), false)
})

test('download speed in KB or MB, nothing while unknown', () => {
  assert.equal(formatSpeed(undefined), '')
  assert.equal(formatSpeed(0), '')
  assert.equal(formatSpeed(500), '1 KB/s')
  assert.equal(formatSpeed(850 * 1024), '850 KB/s')
  assert.equal(formatSpeed(2.4 * 1024 ** 2, 'de'), '2,4 MB/s')
})
