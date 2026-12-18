// A second start stays without a window, a new note reloads nothing, panels round the page's corners and mark nothing but
// text, and a bad certificate can be let through from the error page.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { createServer } from 'node:https'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { launch, until, wait } from './harness.mjs'

const electron = createRequire(import.meta.url)('electron')
const appDir = new URL('../../', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')

// A throwaway certificate per run, so no key lives in the repository. Git for Windows ships openssl.
function certificate(dir) {
  const openssl = ['C:/Program Files/Git/usr/bin/openssl.exe'].find(existsSync) ?? 'openssl'
  try {
    execFileSync(openssl, ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1', '-subj', '/CN=localhost', '-keyout', join(dir, 'k.pem'), '-out', join(dir, 'c.pem')], { stdio: 'ignore', env: { ...process.env, MSYS_NO_PATHCONV: '1' } })
    return { key: readFileSync(join(dir, 'k.pem')), cert: readFileSync(join(dir, 'c.pem')) }
  } catch { return null }
}

let h, server, dir
before(async () => {
  dir = mkdtempSync(join(tmpdir(), 'gus-cert-'))
  const tls = certificate(dir)
  if (tls) {
    server = createServer(tls, (_req, res) => res.writeHead(200, { 'content-type': 'text/html' }).end('<title>Selbst signiert</title>ok'))
    await new Promise((r) => server.listen(0, '127.0.0.1', r))
  }
  h = await launch({ port: 9533, env: { GUS_TEST_LOCK: '1', GUS_TEST_NOTEPAGE: '1' }, pages: { '/a': '<title>Seite A</title>a', '/b': '<title>Von aussen</title>b' } })
})
after(async () => { await h?.close(); server?.close(); rmSync(dir, { recursive: true, force: true }) })

test('a link from another program: the second start ends at once, the running window opens the tab', async () => {
  const env = { ...process.env, GUS_USER_DATA: h.profile }
  delete env.GUS_TEST_PORT
  const second = spawn(electron, ['.', `http://${h.origin}/b`], { cwd: appDir, env, stdio: 'ignore' })
  const code = await Promise.race([new Promise((r) => second.on('exit', r)), wait(10_000).then(() => 'still running')])
  if (code === 'still running') second.kill()
  assert.equal(code, 0)
  await until(async () => (await h.tabs()).some((t) => t.title === 'Von aussen'), 'tab in the running window')
})

test('the open notes drawer rounds the page towards it, and dragging over it marks only text', async () => {
  await h.go(`http://${h.origin}/a`)
  const corners = () => h.ui.evaluate(() => document.body.style.getPropertyValue('--page-radius'))
  const R = 'var(--radius-window)'
  await until(async () => (await corners()) === `${R} 0px 0px 0px`, 'only the sidebar corner')
  await h.ui.evaluate(() => document.getElementById('btn-notes').click())
  await until(async () => (await corners()) === `${R} ${R} 0px 0px`, 'the corner at the drawer too')
  await until(() => h.ui.evaluate(() => !!document.querySelector('#notes-page')), 'sheet')
  await h.ui.locator('#notes-page').click()
  await h.ui.keyboard.type('Nur das')
  await wait(400)
  const box = await h.ui.locator('#notes-drawer').boundingBox()
  await h.ui.mouse.move(box.x + 8, box.y + 6)
  await h.ui.mouse.down()
  await h.ui.mouse.move(box.x + box.width - 8, box.y + box.height - 10, { steps: 8 })
  await h.ui.mouse.up()
  const marked = await h.ui.evaluate(() => getSelection().toString())
  assert.doesNotMatch(marked, /Seite A|Notizbuch|Screenshot/)
  await h.ui.evaluate(() => document.getElementById('btn-notes').click())
  await until(async () => (await corners()) === `${R} 0px 0px 0px`, 'square again')
})

test('a new note in front of a note tab uses that tab and reloads nothing', async () => {
  await h.ui.evaluate(() => window.gus.invoke('notes:new'))
  const note = await until(() => h.page('notes.gusearch.invalid'), 'note page')
  const area = note.locator('#sheet-area').first()
  await area.click()
  await note.keyboard.type('Erste')
  await until(async () => (await h.tabs()).some((t) => t.title === 'Erste'), 'named')
  await note.evaluate(() => { window.kept = 1 })
  const count = (await h.tabs()).length
  await note.locator('#nb-new').click()
  await until(async () => (await area.textContent()) === '', 'blank sheet')
  assert.equal((await h.tabs()).length, count)
  assert.equal(await note.evaluate(() => window.kept), 1, 'same page, not loaded again')
})

test('a bad certificate: refused, then opened through "Erweitert", never shown as secure', async (t) => {
  if (!server) return t.skip('openssl not found')
  await h.newTab()
  await h.go(`https://127.0.0.1:${server.address().port}/`)
  await until(() => h.ui.locator('#fail-more').isVisible(), 'error page with "Erweitert"')
  await h.ui.locator('#fail-more').click()
  await h.ui.screenshot({ path: process.env.GUS_SHOT ?? join(h.profile, 'cert.png') })
  await h.ui.locator('#fail-always').click()
  await until(async () => (await h.tabs()).some((x) => x.title === 'Selbst signiert'), 'opened')
  await until(() => h.ui.evaluate(() => document.getElementById('pill').dataset.state === 'insecure'), 'marked insecure')
  assert.match(readFileSync(join(h.profile, 'config.toml'), 'utf8'), /cert_exceptions = "127\.0\.0\.1"/)
})
