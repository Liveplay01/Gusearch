// Sites ask for notifications only while Notification.permission says "default".
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { launch, until } from './harness.mjs'

const pages = { '/': `<title>-</title><button onclick="Notification.requestPermission().then((p) => { document.title = p + ' ' + Notification.permission })">ask</button>` }

test('an undecided site reads "default", and after "Erlauben" "granted"', async () => {
  const h = await launch({ port: 9384, pages })
  try {
    await h.go(`http://${h.origin}/`)
    const page = await until(() => h.page(h.origin), 'page')
    assert.equal(await page.evaluate(() => Notification.permission), 'default')
    assert.equal(await page.evaluate(() => navigator.permissions.query({ name: 'notifications' }).then((s) => s.state)), 'prompt')
    await page.click('button')
    await h.ui.click('#perm-allow')
    await until(async () => (await page.title()) === 'granted granted', 'answer reaches the page')
    assert.equal(await page.evaluate(() => navigator.permissions.query({ name: 'notifications' }).then((s) => s.state)), 'granted')
  } finally { await h.close() }
})
