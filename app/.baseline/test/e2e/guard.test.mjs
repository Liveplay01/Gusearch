// Things the engine does not do for us: login dialog, GPC header, asking before another app starts.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { launch, until } from './harness.mjs'

const seen = []
const server = createServer((req, res) => {
  seen.push({ url: req.url, gpc: req.headers['sec-gpc'], cookie: req.headers.cookie })
  if (req.url === '/secret') {
    if (req.headers.authorization === 'Basic ' + Buffer.from('leo:pw').toString('base64')) return res.writeHead(200, { 'content-type': 'text/html' }).end('<title>Drin</title>ok')
    return res.writeHead(401, { 'WWW-Authenticate': 'Basic realm="Test"', 'content-type': 'text/html' }).end('<title>Nein</title>no')
  }
  if (req.url === '/ext') return res.writeHead(200, { 'content-type': 'text/html' }).end('<title>Ext</title><button id="b" onclick="location.href=\'foo-bar://open?x=1\'">go</button>')
  res.writeHead(200, { 'content-type': 'text/html' }).end('<title>Plain</title>x')
})
let h
let base
before(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  base = `127.0.0.1:${server.address().port}`
  h = await launch({ port: 9390 })
})
after(async () => { await h?.close().catch(() => {}); server.close() })

test('every request carries Sec-GPC: 1', async () => {
  await h.go(`${base}/plain`)
  await until(() => seen.some((s) => s.url === '/plain'), 'request seen')
  assert.equal(seen.find((s) => s.url === '/plain').gpc, '1')
})

test('a 401 opens the login dialog and the answer logs in', async () => {
  await h.go(`${base}/secret`)
  const dlg = await until(() => h.browser.contexts()[0].pages().find((p) => p.url().startsWith('data:text/html')), 'login dialog')
  await dlg.fill('#u', 'leo')
  await dlg.fill('#p', 'pw')
  await dlg.evaluate(() => document.querySelector('form').requestSubmit()) // a click on a modal window's button is not reliable over CDP
  await until(async () => (await h.tabs()).some((t) => t.title === 'Drin'), 'logged in')
})

test('a link to another app asks instead of failing or launching', async () => {
  await h.go(`${base}/ext`)
  const page = await until(() => h.page(`${base}/ext`), 'ext page')
  await page.click('#b', { noWaitAfter: true, timeout: 5000 }).catch(() => {}) // the click starts a navigation that never commits
  const asked = await until(() => h.ui.evaluate(() => window.gus.invoke('test:external')), 'external asked')
  assert.equal(asked, 'foo-bar://open?x=1')
  assert.equal((await h.tabs()).some((t) => /nicht erreichbar|Fehler/i.test(t.title)), false)
})
