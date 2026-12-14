// The Brave engine in the real app: requests blocked, a scriptlet set before the page's scripts, ad boxes hidden, also in a frame.
// Skipped without `npm run brave`.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { launch, until } from './harness.mjs'

const built = existsSync(new URL('../../dist/brave/engine.bin', import.meta.url))
// uBlock has `0rechner.de##+js(set, doads, true)`; the name is resolved to the fixture server (a site without HSTS, so http stays http).
const page = `<!doctype html><title>start</title><script>window.seen = window.doads</script>
<script src="https://www.googletagmanager.com/gtm.js?id=GTM-X"></script>
<div class="AdSense" id="early">ad</div><p id="text">text</p>
<iframe id="inner" src="/frame"></iframe>
<script>setTimeout(() => document.body.insertAdjacentHTML('beforeend', '<div class="AdSense" id="late">ad</div>'), 300)</script>`
let h
before(async () => {
  if (!built) return
  const config = readFileSync(new URL('../../defaults/config.toml', import.meta.url), 'utf8')
    .replace(/^vpn\s*=\s*true/m, 'vpn = false').replace(/^https_upgrade\s*=\s*true/m, 'https_upgrade = false')
  h = await launch({ port: 9361, config, args: ['--host-resolver-rules=MAP 0rechner.de 127.0.0.1, MAP pcgames.de 127.0.0.1, MAP bluestacksdownloads.com 127.0.0.1'], pages: { '/text': '<div class="innerArticleModule" id="sold">Anzeige: kauf das</div><div class="innerArticleModule" id="story">Ein Test</div>', '/ads': page, '/frame': '<div class="AdSense" id="in-frame">ad</div><p id="keep">text</p>' } })
})
after(() => h?.close())

test('brave engine: network, scriptlet and cosmetic rules', { skip: !built && 'run `npm run brave`' }, async () => {
  await h.go(`http://0rechner.de:${h.origin.split(':')[1]}/ads`)
  const web = await until(() => h.page('0rechner.de'), 'page open', 15000)
  await until(async () => (await h.ui.evaluate(() => window.gus.invoke('site:info'))).blocked >= 1, 'request blocked and counted', 15000)
  assert.equal(await web.evaluate(() => window.seen), true, 'the scriptlet ran before the first page script')
  const shown = (sel) => web.evaluate((s) => getComputedStyle(document.querySelector(s)).display, sel)
  await until(async () => (await shown('#early')) === 'none', 'box hidden')
  await until(async () => (await shown('#late')) === 'none', 'box added later hidden')
  assert.notEqual(await shown('#text'), 'none')
  const inFrame = (sel) => web.frames().find((f) => f.url().endsWith('/frame')).evaluate((s) => getComputedStyle(document.querySelector(s)).display, sel)
  await until(async () => (await inFrame('#in-frame')) === 'none', 'box inside a frame hidden')
  assert.notEqual(await inFrame('#keep'), 'none')
})

const port = () => h.origin.split(':')[1]

test('a rule that reads the text hides only the box that says so', { skip: !built && 'run `npm run brave`' }, async () => {
  await h.go(`http://pcgames.de:${port()}/text`)
  const web = await until(() => h.page('pcgames.de'), 'page open', 15000)
  const shown = (sel) => web.evaluate((s) => getComputedStyle(document.querySelector(s)).display, sel)
  await until(async () => (await shown('#sold')) === 'none', 'ad box hidden')
  assert.notEqual(await shown('#story'), 'none')
})

test('a page on the badware list does not open', { skip: !built && 'run `npm run brave`' }, async () => {
  await h.go(`http://bluestacksdownloads.com:${port()}/ads`)
  await until(async () => (await h.ui.evaluate(() => window.gus.invoke('site:info'))).blocked >= 1, 'page stopped', 15000)
  // The count rises when the request is stopped, the error page is drawn a moment later.
  await until(() => h.ui.evaluate(() => document.body.hasAttribute('data-error')), 'error page shown', 15000)
})

