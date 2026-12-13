// The palette command takes the cookies of a (fake) Firefox profile into the session the pages use.
import { test } from 'node:test'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { launch, until } from './harness.mjs'
import { send } from '../../chrome-export/send.js'

test('cookies from Firefox sign the page in', async () => {
  const appdata = mkdtempSync(join(tmpdir(), 'gus-ff-e2e-'))
  const dir = join(appdata, 'Mozilla', 'Firefox', 'Profiles', 'x.default')
  mkdirSync(dir, { recursive: true })
  new DatabaseSync(join(dir, 'places.sqlite')).close()
  const db = new DatabaseSync(join(dir, 'cookies.sqlite'))
  db.exec('CREATE TABLE moz_cookies (originAttributes TEXT, host TEXT, name TEXT, value TEXT, path TEXT, expiry INTEGER, isSecure INTEGER, isHttpOnly INTEGER, sameSite INTEGER)')
  db.prepare('INSERT INTO moz_cookies VALUES (?,?,?,?,?,?,?,?,?)').run('', '127.0.0.1', 'sid', 'abc', '/', (Math.floor(Date.now() / 1000) + 3600) * 1000, 0, 0, 1)
  db.close()
  const h = await launch({ port: 9379, env: { APPDATA: appdata }, pages: { '/': '<title>start</title><script>document.title = "c:" + document.cookie</script>' } })
  try {
    await h.go('>Cookies aus Firefox')
    await until(() => h.ui.evaluate(() => document.body.innerText.includes('1 Cookies aus Firefox importiert')), 'import toast')
    await h.go(`http://${h.origin}/`)
    await until(async () => (await h.tabs()).some((t) => t.title === 'c:sid=abc'), 'cookie reaches the page')
  } finally { await h.close(); rmSync(appdata, { recursive: true, force: true }) }
})

test('the guide for Chrome shows its steps and takes the delivery of the extension', async () => {
  const h = await launch({ port: 9380 })
  try {
    await h.press('Ctrl+L')
    await h.ui.fill('#cmd-input', '>Cookies aus Chrome')
    await until(() => h.ui.evaluate(() => document.querySelectorAll('.cmd-row').length > 0), 'suggestions')
    await h.ui.keyboard.press('Enter')
    await until(() => h.ui.evaluate(() => document.getElementById('cx-msg').textContent.includes('Warte')), 'guide is waiting')
    const dir = join(h.profile, 'umzug', 'Gusearch Umzug')
    const { code } = JSON.parse(readFileSync(join(dir, 'ziel.json'), 'utf8'))
    await send(code, [{ domain: 'example.org', name: 'sid', value: 'abc', path: '/', secure: true, httpOnly: true, sameSite: 'unspecified' }])
    await until(() => h.ui.evaluate(() => document.getElementById('cx-msg').textContent.includes('Fertig: 1 Cookies')), 'done message')
    await until(() => !existsSync(join(dir, 'ziel.json')), 'the key is removed')
  } finally { await h.close() }
})
