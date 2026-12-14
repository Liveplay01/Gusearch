// Password store in the real app: a submit saves (after a question in our own look), a real click fills, a scripted one does not.
import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { launch, until, wait } from './harness.mjs'

const form = `<title>Login</title><form action="/done"><input id="u" type="email" name="email"><input id="p" type="password" name="pass"><button>Los</button></form>`

test('a login is saved encrypted and filled only on a real click', async () => {
  const h = await launch({ port: 9341, pages: { '/login': form, '/done': '<title>Fertig</title>ok', '/again': form } })
  try {
    await h.go(`http://${h.origin}/login`)
    const first = await until(() => h.page('/login'), 'login page')
    await first.fill('#u', 'probe@example.com')
    await first.fill('#p', 'geheim-123')
    await first.press('#p', 'Enter')

    await h.ui.click('.ask .ghost.solid')
    const file = join(h.profile, 'passwords.json')
    const saved = await until(() => existsSync(file) && readFileSync(file, 'utf8'), 'passwords.json')
    assert.ok(!saved.includes('geheim-123'), 'the password must not be stored in plain text')
    assert.equal(JSON.parse(saved).logins[0].user, 'probe@example.com')

    await h.go(`http://${h.origin}/again`)
    const second = await until(() => h.page('/again'), 'second login page')
    await second.waitForSelector('#p')
    await second.evaluate(() => document.getElementById('p').click())
    await wait(500)
    assert.equal(await second.inputValue('#p'), '', 'a scripted click must not fill')

    await second.click('#p')
    await until(async () => (await second.inputValue('#p')) === 'geheim-123', 'filled')
    assert.equal(await second.inputValue('#u'), 'probe@example.com')
  } finally {
    await h.close()
  }
})

test('with the password manager off nothing is asked, saved or filled', async () => {
  const config = readFileSync(new URL('../../defaults/config.toml', import.meta.url), 'utf8').replace(/^passwords = true/m, 'passwords = false')
  const h = await launch({ port: 9342, config, pages: { '/login': form, '/done': '<title>Fertig</title>ok' } })
  try {
    await h.go(`http://${h.origin}/login`)
    const page = await until(() => h.page('/login'), 'login page')
    await page.fill('#u', 'probe@example.com')
    await page.fill('#p', 'geheim-123')
    await page.press('#p', 'Enter')
    await wait(1000)
    assert.equal(await h.ui.locator('.ask').count(), 0, 'no question')
    assert.ok(!existsSync(join(h.profile, 'passwords.json')), 'nothing saved')
  } finally {
    await h.close()
  }
})

// An empty extension carrying Bitwarden's public key, so it gets Bitwarden's id.
const BITWARDEN_KEY = 'MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAmqKbvreshyXRuN2gikeR1idqR6KL0Di89JZcMyD4bjJRZVmQO7aznSGSALIHzSAUGYocUYBNDOP5QAhImxXyQ1qG8+goXs93v9GzrNJETdVuCEhqBggC4/DFabryJZDiKvZ2Jl0DM7MsWdoybZPwrj70V3aJ/nVNOMkf868scNTMliwitCqqjT5baTANsG0DkZWQExD4lSXzSZHH9MEO8q0iZ7RRlNuGRBAkZgNV8FwZRsPKm/rwQ9dy3VpgLcmLp5GiMt+kAEncqKAkuRYnhVXXBsKqIyYTMjHSLkLnpfFySyOPLBdS617i/PGNiP/MT6Xy6z//v5NozUgaAZ4gJQIDAQAB'

test('with Bitwarden installed nothing is asked or saved', async () => {
  const files = { 'extensions/nngceckbapebfimnlniiiahkandclblb/1.0_0/manifest.json': JSON.stringify({ manifest_version: 3, name: 'Bitwarden-Attrappe', version: '1.0', key: BITWARDEN_KEY }) }
  const h = await launch({ port: 9343, files, pages: { '/login': form, '/done': '<title>Fertig</title>ok' } })
  try {
    await h.go(`http://${h.origin}/login`)
    const page = await until(() => h.page('/login'), 'login page')
    await page.fill('#u', 'probe@example.com')
    await page.fill('#p', 'geheim-123')
    await page.press('#p', 'Enter')
    await wait(1000)
    assert.equal(await h.ui.locator('.ask').count(), 0, 'no question')
    assert.ok(!existsSync(join(h.profile, 'passwords.json')), 'nothing saved')
  } finally {
    await h.close()
  }
})
