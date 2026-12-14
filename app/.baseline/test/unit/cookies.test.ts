import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { parseCookies, toSetDetails } from '../../src/core/cookiefile.ts'
import { detect, readCookies } from '../../src/main/browserimport.ts'
import { apiCommands } from '../../src/core/apicommands.ts'
import { EXTRA_COMMANDS } from '../../src/core/commands.ts'

const NOW = Date.UTC(2026, 11, 12)
const later = NOW / 1000 + 3600

test('reads a JSON export and a cookies.txt', () => {
  const json = JSON.stringify([{ domain: '.example.org', name: 'a', value: '1', path: '/', secure: true, httpOnly: true, sameSite: 'no_restriction', expirationDate: later }, { domain: 7, name: 'broken' }])
  assert.deepEqual(parseCookies(json), [{ domain: '.example.org', name: 'a', value: '1', path: '/', secure: true, httpOnly: true, sameSite: 'no_restriction', expirationDate: later }])
  const txt = `# Netscape HTTP Cookie File\n#HttpOnly_.example.org\tTRUE\t/\tTRUE\t${later}\tsid\tx=y\nexample.org\tFALSE\t/p\tFALSE\t0\ts\t\n`
  assert.deepEqual(parseCookies(txt), [
    { domain: '.example.org', name: 'sid', value: 'x=y', path: '/', secure: true, httpOnly: true, expirationDate: later },
    { domain: 'example.org', name: 's', value: '', path: '/p', secure: false, httpOnly: false },
  ])
  assert.throws(() => parseCookies('hallo'), /Keine Cookies/)
})

test('host cookies carry no domain, expired ones are dropped', () => {
  const base = { name: '__Host-a', value: '1', path: '/', secure: true, httpOnly: false }
  assert.deepEqual(toSetDetails({ ...base, domain: 'example.org' }, NOW), { url: 'https://example.org/', name: '__Host-a', value: '1', path: '/', secure: true, httpOnly: false, sameSite: 'unspecified', expirationDate: NOW / 1000 + 30 * 86_400 })
  assert.equal(toSetDetails({ ...base, domain: '.example.org' }, NOW)?.domain, '.example.org')
  assert.equal(toSetDetails({ ...base, domain: 'example.org', expirationDate: NOW / 1000 - 1 }, NOW), null)
})

test('a logins file carries its cookies, with their space and SameSite as they were', () => {
  const c = { domain: '.example.org', name: 'a', value: '1', path: '/', secure: true, httpOnly: false, sameSite: 'unspecified', expirationDate: later, space: 'Arbeit' }
  assert.deepEqual(parseCookies(JSON.stringify({ gusearch: 'logins', cookies: [c], storage: [] })), [c])
  assert.equal('space' in toSetDetails(parseCookies(JSON.stringify([c]))[0]!, NOW)!, false)
})

test('reads Firefox cookies, old seconds and new milliseconds, without container cookies', () => {
  const dir = mkdtempSync(join(tmpdir(), 'gus-ck-'))
  const db = new DatabaseSync(join(dir, 'cookies.sqlite'))
  db.exec('CREATE TABLE moz_cookies (originAttributes TEXT, host TEXT, name TEXT, value TEXT, path TEXT, expiry INTEGER, isSecure INTEGER, isHttpOnly INTEGER, sameSite INTEGER)')
  const add = db.prepare('INSERT INTO moz_cookies VALUES (?,?,?,?,?,?,?,?,?)')
  add.run('', '.example.org', 'ms', '1', '/', later * 1000, 1, 1, 0)
  add.run('', 'example.org', 's', '2', '/', later, 0, 0, 1)
  add.run('^userContextId=1', 'example.org', 'container', '3', '/', later, 0, 0, 0)
  db.close()
  assert.deepEqual(readCookies({ id: 'firefox', name: 'Firefox', kind: 'firefox', dir }), [
    { domain: '.example.org', name: 'ms', value: '1', path: '/', secure: true, httpOnly: true, sameSite: 'no_restriction', expirationDate: later },
    { domain: 'example.org', name: 's', value: '2', path: '/', secure: false, httpOnly: false, sameSite: 'lax', expirationDate: later },
  ])
})

test('the outside interface can never touch cookies', () => {
  const ids = apiCommands(EXTRA_COMMANDS).map((c) => c.id)
  assert.equal(EXTRA_COMMANDS.filter((c) => c.id.includes('cookie')).length, 4)
  assert.deepEqual(ids.filter((id) => id.includes('cookie')), [])
})

test('of Firefox and Zen, the one used last comes first', () => {
  const appdata = mkdtempSync(join(tmpdir(), 'gus-two-'))
  for (const [path, age] of [[['Mozilla', 'Firefox'], 2023], [['zen'], 2026]] as const) {
    const dir = join(appdata, ...path, 'Profiles', 'x')
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, 'places.sqlite'), '')
    utimesSync(join(dir, 'places.sqlite'), new Date(age, 0), new Date(age, 0))
  }
  assert.deepEqual(detect({ APPDATA: appdata } as NodeJS.ProcessEnv).map((s) => s.id), ['zen', 'firefox'])
})
