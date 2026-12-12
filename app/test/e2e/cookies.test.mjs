// The palette command takes the cookies of a (fake) Firefox profile into the session the pages use.
import { test } from 'node:test'
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { launch, until } from './harness.mjs'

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
