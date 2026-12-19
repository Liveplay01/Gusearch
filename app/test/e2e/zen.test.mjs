// A link straight into the split view, a sideways swipe over the sidebar, and the mini player for a page that plays out of sight.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { mkdtempSync } from 'node:fs'
import { join } from 'node:path'
import { launch, until, wait } from './harness.mjs'

// A quiet 60 s tone made in the page: loud enough for the engine to count as sound (about -40 dBFS), hardly audible.
const MUSIC = `<title>Musik</title><button onclick="play()">Start</button><script>
function play() {
  const n = 480000, b = new Uint8Array(44 + n), v = new DataView(b.buffer)
  const s = (at, t) => [...t].forEach((c, i) => { b[at + i] = c.charCodeAt(0) })
  s(0, 'RIFF'); v.setUint32(4, 36 + n, true); s(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true)
  v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); s(36, 'data'); v.setUint32(40, n, true)
  for (let i = 0; i < n; i++) b[44 + i] = 128 + (i % 16 < 8 ? 1 : -1)
  const a = document.createElement('audio'); a.src = URL.createObjectURL(new Blob([b], { type: 'audio/wav' })); document.body.append(a); a.play()
}
</script>`

let h
before(async () => {
  h = await launch({ port: 9541, pages: { '/music': MUSIC, '/a': '<title>Seite A</title><a href="/b">weiter</a>', '/b': '<title>Seite B</title>b',
    '/embed': '<title>Eingebettet</title><script>const f = document.createElement("iframe"); f.src = "http://localhost:" + location.port + "/music"; addEventListener("DOMContentLoaded", () => document.body.append(f))</script><body></body>' } })
})
after(async () => { await h?.close() })

test('the mini player appears for a page out of sight, pauses it, resumes it and leads back', async () => {
  await h.go(`http://${h.origin}/music`)
  const page = await until(() => h.page(`${h.origin}/music`), 'music page')
  await page.click('button')
  await wait(500)
  assert.equal(await h.ui.isVisible('#media'), false, 'not while the page is in front')
  await h.newTab()
  await h.ui.waitForSelector('#media:not([hidden])')
  assert.equal(await h.ui.textContent('#media-go'), 'Musik')
  const paused = () => page.evaluate(() => document.querySelector('audio').paused)
  await h.ui.click('#media-toggle')
  await until(paused, 'paused from the sidebar')
  await until(async () => (await h.ui.getAttribute('#media-toggle', 'aria-label')) === 'Abspielen', 'offers to play')
  await h.ui.click('#media-toggle')
  await until(async () => !(await paused()), 'playing again')
  await h.ui.click('#media-go')
  await h.ui.waitForSelector('#media', { state: 'hidden' })
})

test('a link opens directly in the split view', async () => {
  await h.go(`http://${h.origin}/a`)
  const page = await until(() => h.page(`${h.origin}/a`), 'page a')
  await page.click('a', { button: 'right' })
  await h.ui.locator('.ctx-item', { hasText: 'Link in geteilter Ansicht öffnen' }).click()
  await until(async () => (await h.tabs()).filter((t) => t.state === 'split').length === 2, 'both tabs marked as split')
  await until(async () => (await h.tabs()).some((t) => t.title === 'Seite B' && t.state === 'split'), 'the link is one of them') // its title arrives after the split
})

test('a sideways swipe over the sidebar changes the space, one step per swipe', async () => {
  const current = () => h.ui.evaluate(() => document.querySelector('#spaces button[aria-pressed="true"]')?.textContent)
  await h.ui.evaluate(() => window.gus.invoke('space:add', 'Arbeit'))
  await until(async () => (await current()) === 'Arbeit', 'on the new space')
  const box = await h.ui.locator('#side-el').boundingBox()
  await h.ui.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  for (let i = 0; i < 4; i++) await h.ui.mouse.wheel(60, 0) // one long swipe
  await until(async () => (await current()) !== 'Arbeit', 'switched')
  const after = await current()
  await wait(500)
  assert.equal(await current(), after, 'and only once')
})

test('a tab is renamed by double click', async () => {
  await h.go(`http://${h.origin}/b`)
  const row = h.ui.locator('.tab[aria-selected="true"]')
  await row.locator('.title').dblclick()
  const input = h.ui.locator('.tab .tab-rename-input')
  await input.waitFor()
  await wait(400) // the field must survive the two activations of the double click
  assert.equal(await input.count(), 1)
  await input.fill('Mein Name')
  await input.press('Enter')
  await until(async () => (await h.tabs()).some((t) => t.title === 'Mein Name'), 'new name')
})

test('a pin that left its page is marked, and its icon leads back', async () => {
  await h.newTab()
  await h.go(`http://${h.origin}/a?pin`)
  await h.press('Ctrl+Shift+P')
  const pin = h.ui.locator('.tab[data-pin][aria-selected="true"]')
  await pin.waitFor()
  assert.equal(await pin.getAttribute('data-away'), null)
  const page = await until(() => h.page(`${h.origin}/a?pin`), 'page pin')
  await page.click('a')
  await h.ui.locator('.tab[data-pin][data-away]').waitFor()
  await h.ui.locator('.tab[data-pin][data-away] .fav').click()
  await until(async () => (await h.ui.locator('.tab[data-pin][data-away]').count()) === 0, 'back on the pinned page')
})

test('the split is swapped and ended from the tab menu', async () => {
  await h.newTab()
  await h.go(`http://${h.origin}/a?split`)
  const page = await until(() => h.page(`${h.origin}/a?split`), 'page split')
  await page.click('a', { button: 'right' })
  await h.ui.locator('.ctx-item', { hasText: 'Link in geteilter Ansicht öffnen' }).click()
  const split = h.ui.locator('.tab[data-state="split"]')
  await until(async () => (await split.count()) >= 1, 'split')
  for (const label of ['Seiten tauschen', 'Teilung aufheben']) {
    await split.first().click({ button: 'right' })
    await h.ui.locator('.ctx-item', { hasText: label }).click()
    await wait(300)
  }
  assert.equal(await split.count(), 0)
})

test('the link preview ends up in place after rising in', async () => {
  await h.go(`http://${h.origin}/a?peek`)
  const page = await until(() => h.page(`${h.origin}/a?peek`), 'page peek')
  await page.click('a', { button: 'right' })
  await h.ui.locator('.ctx-item', { hasText: 'Link als Vorschau öffnen' }).click()
  await h.ui.waitForSelector('#peek-bar:not([hidden])')
  await h.ui.click('#peek-close')
  await h.ui.waitForSelector('#peek-bar', { state: 'hidden' })
})

test('a click inside the rename field keeps it open', async () => {
  await h.go(`http://${h.origin}/b`)
  await h.ui.locator('.tab[aria-selected="true"] .title').dblclick()
  const input = h.ui.locator('.tab .tab-rename-input')
  await input.waitFor()
  await wait(400)
  await input.click()
  await wait(400)
  assert.equal(await input.count(), 1)
  await input.press('Escape')
  await input.waitFor({ state: 'detached' })
})

test('the player also reaches a player embedded from another site, and leaves when the page does', async () => {
  await h.newTab()
  await h.go(`http://${h.origin}/embed`)
  const page = await until(() => h.page(`${h.origin}/embed`), 'embed page')
  await page.frameLocator('iframe').locator('button').click()
  await wait(500)
  await h.newTab()
  await h.ui.waitForSelector('#media:not([hidden])')
  assert.equal(await h.ui.textContent('#media-go'), 'Eingebettet')
  await h.ui.click('#media-toggle')
  await until(async () => (await h.ui.getAttribute('#media-toggle', 'aria-label')) === 'Abspielen', 'paused in the frame')
  await h.ui.click('#media-toggle')
  await until(async () => (await h.ui.getAttribute('#media-toggle', 'aria-label')) === 'Pause', 'playing in the frame')
  await h.ui.click('#media-go')
  await h.go(`http://${h.origin}/b`)
  await h.newTab()
  await wait(500)
  assert.equal(await h.ui.isVisible('#media'), false)
})

test('the address is copied by its shortcut', async () => {
  await h.go(`http://${h.origin}/b`)
  await h.press('Ctrl+Shift+C')
  await until(async () => (await h.ui.textContent('#toast-text')) === 'Adresse kopiert', 'confirmation')
})

test('the download list shows how fast a download runs', async () => {
  const slow = createServer((_req, res) => {
    res.writeHead(200, { 'content-type': 'application/octet-stream', 'content-disposition': 'attachment; filename="slow.bin"', 'content-length': 64 * 1024 * 80 })
    let n = 0
    const t = setInterval(() => { res.write(Buffer.alloc(64 * 1024, 7)); if (++n === 80) { clearInterval(t); res.end() } }, 150)
    res.on('close', () => clearInterval(t))
  })
  await new Promise((r) => slow.listen(0, '127.0.0.1', r))
  try {
    await h.ui.evaluate((d) => window.gus.invoke('config:set', 'downloads', 'dir', d), mkdtempSync(join(h.profile, 'dl-')))
    await h.go(`127.0.0.1:${slow.address().port}/slow.bin`)
    await h.ui.click('#btn-downloads')
    await until(async () => /Lädt · [\d,.]+ (KB|MB)\/s/.test(await h.ui.textContent('.dl-sub')), 'speed in the list')
    // the card that is seen floats in a view of its own: it has to carry the speed too
    await until(async () => { for (const p of h.browser.contexts()[0].pages()) if (p.url().includes('toast.html') && /(KB|MB)\/s/.test(await p.evaluate(() => document.body.innerText))) return true }, 'speed on the floating card')
  } finally { slow.closeAllConnections(); slow.close() }
})
