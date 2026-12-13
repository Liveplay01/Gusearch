// Regression: submitting the password on accounts.google.com and being redirected away once crashed the whole browser
// (the user agent was switched in the middle of the redirect). Replayed against a local HTTPS stand-in.
import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { createServer } from 'node:https'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { launch, until } from './harness.mjs'

// A throwaway certificate per run, so no key lives in the repository. Git for Windows ships openssl.
function certificate(dir) {
  const openssl = ['C:/Program Files/Git/usr/bin/openssl.exe'].find(existsSync) ?? 'openssl'
  try {
    execFileSync(openssl, ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1', '-subj', '/CN=accounts.google.com', '-keyout', join(dir, 'k.pem'), '-out', join(dir, 'c.pem')], { stdio: 'ignore', env: { ...process.env, MSYS_NO_PATHCONV: '1' } })
    return { key: readFileSync(join(dir, 'k.pem')), cert: readFileSync(join(dir, 'c.pem')) }
  } catch { return null }
}

test('the redirect after the Google password step does not crash the browser', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'gus-cert-'))
  const tls = certificate(dir)
  if (!tls) return t.skip('openssl not found')
  const seen = []
  const server = createServer(tls, (req, res) => {
    const at = req.headers.host.split(':')[0] + req.url.split('?')[0]
    seen.push([at, /Electron\//.test(req.headers['user-agent'])])
    const to = (location) => res.writeHead(302, { location }).end()
    const html = (body) => res.writeHead(200, { 'content-type': 'text/html' }).end(body)
    if (at === 'accounts.google.com/login') return html('<form method="post" action="/pwd"><input type="email" value="probe@example.com"><input id="p" type="password" name="pw"><button>Next</button></form>')
    if (at === 'accounts.google.com/pwd') return to('https://accounts.youtube.com/set')
    if (at === 'accounts.youtube.com/set') return to('https://www.google.com/done')
    html('<title>done</title>done')
  })
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  const rules = ['accounts.google.com', 'accounts.youtube.com', 'www.google.com'].map((h) => `MAP ${h} 127.0.0.1:${server.address().port}`).join(',')
  let h
  try {
    h = await launch({ port: 9343, args: [`--host-resolver-rules=${rules}`, '--ignore-certificate-errors'] })
    await h.go('https://accounts.google.com/login')
    const page = await until(() => h.page('accounts.google.com'), 'sign-in page')
    assert.match(await page.evaluate(() => navigator.userAgent), /Electron\//)
    await page.fill('#p', 'geheim-123')
    await page.press('#p', 'Enter')
    await until(() => h.page('www.google.com/done'), 'the page after the redirects')
    const engine = Object.fromEntries(seen)
    assert.equal(engine['accounts.google.com/pwd'], true, 'sign-in host gets the engine user agent')
    assert.equal(engine['www.google.com/done'], false, 'every other host gets the normal one')
  } finally {
    await h?.close()
    server.close()
    rmSync(dir, { recursive: true, force: true })
  }
})
