// E2E: app starts with the flat layout, window opens, and the repair scan reports the installation as intact.
// This exercises applyPending() at start (no-op when nothing is pending) and the repair panel's files check.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { launch } from './harness.mjs'

process.env.GUS_TEST_DISPLAY = 'off'

async function start(port) {
  return launch({ port })
}

test('app starts and opens a window on the flat layout', async () => {
  const h = await start(9421)
  try {
    const screen = await h.screen()
    assert.ok(screen === 'browse' || screen === 'welcome', `unexpected screen: ${screen}`)
    const tabs = await h.tabs()
    assert.ok(tabs.length >= 1, 'at least one tab open')
  } finally { await h.close() }
})

test('repair scan reports installation files as ok', async () => {
  const h = await start(9422)
  try {
    const result = await h.ui.evaluate(() => window.gus.invoke('repair:scan'))
    assert.ok(result.scanned, 'repair scan was executed')
    const filesItem = result.items.find((i) => i.id === 'files')
    assert.ok(filesItem, 'files repair item exists')
    assert.ok(['ok', 'fixed'].includes(filesItem.status), `files status is ${filesItem.status}, message: ${result.message}`)
  } finally { await h.close() }
})
