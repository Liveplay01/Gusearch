import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { detect, firefoxToMs, read, webkitToMs } from '../../src/main/browserimport.ts'

test('time conversions land on the right day', () => {
  const ms = Date.UTC(2026, 11, 11, 12)
  assert.equal(webkitToMs((ms + 11_644_473_600_000) * 1000), ms)
  assert.equal(firefoxToMs(ms * 1000), ms)
})

test('detect finds a Firefox-style and a Chrome-style profile in a fake home', () => {
  const root = mkdtempSync(join(tmpdir(), 'gus-bi-'))
  const appdata = join(root, 'roaming')
  const local = join(root, 'local')
  mkdirSync(join(appdata, 'zen', 'Profiles', 'abc.Default'), { recursive: true })
  new DatabaseSync(join(appdata, 'zen', 'Profiles', 'abc.Default', 'places.sqlite')).close()
  mkdirSync(join(local, 'Google', 'Chrome', 'User Data', 'Default'), { recursive: true })
  writeFileSync(join(local, 'Google', 'Chrome', 'User Data', 'Default', 'Bookmarks'), '{}')
  const found = detect({ APPDATA: appdata, LOCALAPPDATA: local } as NodeJS.ProcessEnv)
  assert.deepEqual(found.map((s) => s.id).sort(), ['chrome', 'zen'])
})

test('read pulls bookmarks and history from a Firefox-style database', () => {
  const dir = mkdtempSync(join(tmpdir(), 'gus-ff-'))
  const db = new DatabaseSync(join(dir, 'places.sqlite'))
  db.exec(`CREATE TABLE moz_places (id INTEGER PRIMARY KEY, url TEXT, title TEXT, visit_count INTEGER, last_visit_date INTEGER, hidden INTEGER DEFAULT 0);
    CREATE TABLE moz_bookmarks (id INTEGER PRIMARY KEY, type INTEGER, fk INTEGER, title TEXT);`)
  const now = Date.UTC(2026, 11, 11, 12)
  db.prepare('INSERT INTO moz_places (id,url,title,visit_count,last_visit_date) VALUES (?,?,?,?,?)').run(1, 'https://example.org/a', 'A', 3, now * 1000)
  db.prepare('INSERT INTO moz_places (id,url,title,visit_count,last_visit_date) VALUES (?,?,?,?,?)').run(2, 'place:folder=1', 'intern', 1, now * 1000)
  db.prepare('INSERT INTO moz_bookmarks (id,type,fk,title) VALUES (?,?,?,?)').run(1, 1, 1, 'Meine A')
  db.close()
  const r = read({ id: 'zen', name: 'Zen', kind: 'firefox', dir }, now)
  assert.deepEqual(r.bookmarks.map((b) => [b.u, b.t]), [['https://example.org/a', 'Meine A']])
  assert.deepEqual(r.history.map((v) => [v.u, v.n, v.ts]), [['https://example.org/a', 3, now]])
})

test('read pulls history from a Chrome-style database, whose timestamps exceed the safe integer range', () => {
  const dir = mkdtempSync(join(tmpdir(), 'gus-cr-'))
  const db = new DatabaseSync(join(dir, 'History'))
  db.exec('CREATE TABLE urls (url TEXT, title TEXT, visit_count INTEGER, last_visit_time INTEGER, hidden INTEGER DEFAULT 0)')
  const now = Date.UTC(2026, 11, 11, 12)
  db.prepare('INSERT INTO urls (url,title,visit_count,last_visit_time) VALUES (?,?,?,?)').run('https://example.org/c', 'C', 2, (BigInt(now) + 11_644_473_600_000n) * 1000n + 404n)
  db.close()
  const r = read({ id: 'chrome', name: 'Google Chrome', kind: 'chromium', dir }, now)
  assert.deepEqual(r.history.map((v) => [v.u, v.n, v.ts]), [['https://example.org/c', 2, now]])
})
