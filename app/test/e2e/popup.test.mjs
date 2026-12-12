// Sign-in and payment popups: window.open must keep window.opener, and window.close() must remove the tab.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { launch, until } from './harness.mjs'

const pages = {
  '/': `<title>opener</title><button id="popup" onclick="window.open('/child','a','width=400,height=500')">popup</button>
<button id="noopener" onclick="window.open('/lonely','b','popup,noopener')">noopener</button>
<script>addEventListener('message', (e) => { document.title = 'got ' + e.data })</script>`,
  '/child': `<title>child</title><button onclick="window.opener.postMessage('token', '*'); window.close()">done</button>`,
  '/lonely': '<title>lonely</title>',
}

test('popups keep their opener', async () => {
  const h = await launch({ port: 9377, pages })
  try {
    await h.go(`http://${h.origin}/`)
    const opener = await until(() => h.page(h.origin), 'opener page')
    await opener.click('#popup')
    const child = await until(() => h.page('/child'), 'popup page')
    await child.click('button')
    await until(async () => (await opener.title()) === 'got token', 'message from the popup')
    await until(async () => (await h.tabs()).length === 1, 'popup tab closed')
    await opener.click('#noopener')
    await until(async () => (await h.tabs()).some((t) => t.title === 'lonely'), 'noopener popup loaded')
    assert.equal((await h.tabs()).length, 2)
  } finally { await h.close() }
})
