import { test } from 'node:test'
import assert from 'node:assert/strict'
import { openBridge } from '../../src/main/cookiebridge.ts'
// @ts-ignore the extension ships as plain JavaScript
import { send } from '../../chrome-export/send.js'

test('the extension delivers once, and only with the right code', async () => {
  const got: string[] = []
  const bridge = await openBridge(async (json) => { got.push(json); return 1 })
  const cookies = [{ domain: '.example.org', name: 'sid', value: 'ü', path: '/' }]
  const wrong = bridge.code.replace(/.$/, (c) => (c === '0' ? '1' : '0'))
  await assert.rejects(send(wrong, cookies), /Falscher Code/)
  await assert.rejects(send('1234', cookies), /kein Code/)
  assert.equal(got.length, 0)
  assert.equal(await send(bridge.code, cookies), 1)
  assert.equal(await bridge.done, 1)
  assert.deepEqual(JSON.parse(got[0]!), cookies)
  await assert.rejects(send(bridge.code, cookies))
  assert.equal(got.length, 1)
})

test('the listener closes by itself', async () => {
  const bridge = await openBridge(async () => 0, 20)
  assert.equal(await bridge.done, null)
  await assert.rejects(send(bridge.code, []), /wartet nicht mehr/)
})
