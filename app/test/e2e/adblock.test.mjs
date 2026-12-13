// uBlock Origin filters normal tabs and applies Gusearch's header rules; the two switches of the shield empty it. Needs `npm run ubo`.
import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { createServer } from 'node:http'
import { launch, until, wait } from './harness.mjs'

const skip = !existsSync(new URL('../../dist/ubo/manifest.json', import.meta.url))
const page = `<title>Ads</title><script>
document.title = 'Ads ' + location.search
for (const [n, u] of [['ad', '/prebid.js'], ['ok', '/control.js']]) { const s = document.createElement('script'); s.src = u; s.onload = () => (document.title += ' ' + n + '=in'); s.onerror = () => (document.title += ' ' + n + '=out'); document.head.append(s) }
</script>`
let h, server, origin
const gpc = []
before(async () => {
  if (skip) return
  server = createServer((req, res) => {
    const path = req.url.split('?')[0]
    if (path === '/ads') { gpc.push(req.headers['sec-gpc']); return res.writeHead(200, { 'content-type': 'text/html' }).end(page) }
    res.writeHead(200, { 'content-type': 'application/javascript' }).end('')
  })
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  origin = `127.0.0.1:${server.address().port}`
  h = await launch({ port: 9392 })
})
after(async () => { await h?.close(); server?.close() })

const title = async (q) => {
  await h.go(`${origin}/ads?${q}`)
  return until(async () => (await h.tabs()).map((t) => t.title).find((t) => t.startsWith(`Ads ?${q} `) && /ad=\w+/.test(t) && /ok=\w+/.test(t)), 'page verdict ' + q)
}

test('ads are blocked, GPC is sent, and both switches off let the ad through', { skip, timeout: 90000 }, async () => {
  await wait(6000)
  const on = await title('on')
  assert.match(on, /ad=out/)
  assert.match(on, /ok=in/)
  assert.equal(gpc.at(-1), '1')
  for (const k of ['blocker', 'tracker_blocker']) await h.ui.evaluate((key) => window.gus.invoke('config:set', 'privacy', key, false), k)
  await wait(2500)
  assert.match(await title('off'), /ad=in/)
})
