// Two real app instances sync a bookmark through a small in-test server that follows docs/11-sync.md.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { launch, until, wait } from './harness.mjs'

// Test double only: stores opaque blobs per bearer token, nothing else.
const stores = new Map()
const seen = []
const server = createServer((req, res) => {
  const token = (req.headers.authorization ?? '').replace('Bearer ', '')
  const st = stores.get(token) ?? stores.set(token, { rev: 0, recs: new Map() }).get(token)
  const url = new URL(req.url, 'http://x')
  seen.push(`${req.method} ${url.pathname}`)
  let body = ''
  req.on('data', (c) => (body += c))
  req.on('end', () => {
    res.setHeader('content-type', 'application/json')
    if (req.method === 'GET') {
      const since = Number(url.searchParams.get('since') ?? 0)
      return res.end(JSON.stringify({ rev: st.rev, records: [...st.recs].filter(([, v]) => v.rev > since).map(([id, v]) => ({ id, ...v })) }))
    }
    if (req.method === 'POST') { for (const r of JSON.parse(body).records) st.recs.set(r.id, { rev: ++st.rev, blob: r.blob }); return res.end('{}') }
    if (req.method === 'DELETE') { st.recs.clear(); return res.end('{}') }
    res.statusCode = 405; res.end()
  })
})
let url, A, B
before(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  url = `http://127.0.0.1:${server.address().port}`
  const pages = { '/a': '<title>Merkseite</title>' }
  A = await launch({ port: 9343, pages })
  A.pages = pages
  B = await launch({ port: 9344 })
})
after(async () => { await A?.close(); await B?.close(); server.close() })

const suggestBookmark = (h) => h.ui.evaluate(() => window.gus.invoke('suggest', 'Merkseite').then((rows) => rows.some((r) => r.kind === 'bookmark')))

test('a bookmark made on device A appears on device B after both connect with the same key', async () => {
  await A.go(`${A.origin}/a`)
  await until(async () => (await A.tabs())[0]?.title === 'Merkseite', 'page loaded')
  await A.press('Ctrl+D')
  await until(() => suggestBookmark(A), 'bookmark saved on A')
  assert.deepEqual(await A.ui.evaluate((u) => window.gus.invoke('sync:enable', 'http://example.com', undefined).then((r) => r.ok), url), false, 'plain http to a remote host is refused')
  assert.equal((await A.ui.evaluate((u) => window.gus.invoke('sync:enable', u), url)).ok, true)
  await until(() => A.ui.evaluate(() => window.gus.invoke('sync:status').then((s) => s.lastSync !== null)), 'A synced')
  const key = await A.ui.evaluate(() => window.gus.invoke('sync:key'))
  assert.match(key, /^[A-Za-z0-9_-]{43}$/)
  await B.ui.evaluate(([u, k]) => window.gus.invoke('sync:enable', u, k), [url, key])
  await until(() => suggestBookmark(B), 'bookmark arrived on B', 20000)
  // the server only ever saw opaque ids and blobs
  const all = JSON.stringify([...stores.values()].map((s) => [...s.recs]))
  assert.doesNotMatch(all, /Merkseite|127\.0\.0\.1:\d+\/a/)
})

test('a device with another key sees only its own, empty store', async () => {
  const C = await launch({ port: 9345 })
  try {
    // same server, new key: the token differs, so it gets an empty store and cannot reach A and B's records
    await C.ui.evaluate((u) => window.gus.invoke('sync:enable', u), url)
    await until(() => C.ui.evaluate(() => window.gus.invoke('sync:status').then((s) => s.lastSync !== null)), 'C synced')
    assert.equal(await suggestBookmark(C), false)
  } finally { await C.close() }
})

test('without pressing anything on A: theme, button placement, CSS, history, a password and widget texts reach B', async () => {
  const read = (h, name) => { try { return readFileSync(join(h.profile, name), 'utf8') } catch { return '' } }
  const form = '<title>Login</title><form action="/a" method="post"><input id="u" type="email" name="email"><input id="p" type="password" name="pass"><button>Los</button></form>'
  A.pages['/login'] = form
  await A.go(`${A.origin}/login`)
  const page = await until(() => A.page('/login'), 'login page')
  await page.fill('#u', 'probe@example.com')
  await page.fill('#p', 'geheim-123')
  await page.press('#p', 'Enter')
  await A.ui.click('.ask .ghost.solid')
  await A.ui.evaluate(() => window.gus.invoke('config:set', 'appearance', 'theme', 'dark'))
  await A.ui.evaluate(() => window.gus.invoke('block:toggle', 'ui-bookmark', false))
  writeFileSync(join(A.profile, 'custom.css'), '/* von A */\n') // edited outside the app: the folder watch must see it
  await A.ui.evaluate(() => { localStorage.setItem('widget:weather', 'Hamburg'); return window.gus.invoke('widgets:store', { 'widget:weather': 'Hamburg' }) })

  await until(async () => {
    await B.ui.evaluate(() => window.gus.invoke('sync:now'))
    return /^theme = "dark"/m.test(read(B, 'config.toml')) && read(B, 'blocks.json').includes('ui-bookmark') && read(B, 'custom.css').includes('von A')
      && read(B, 'passwords.json').includes('probe@example.com') && read(B, 'history.jsonl').includes('/login')
      && await B.ui.evaluate(() => localStorage.getItem('widget:weather')) === 'Hamburg'
  }, 'everything arrived on B', 30000)
  assert.ok(!read(B, 'passwords.json').includes('geheim-123'), 'encrypted again on the second device')
  assert.ok(!read(B, 'sync.json').includes('geheim-123') && !read(A, 'sync.json').includes('geheim-123'))
  assert.doesNotMatch(JSON.stringify([...stores.values()].map((x) => [...x.recs])), /geheim-123|probe@example/)
  await B.ui.click('#btn-settings')
  await B.ui.click('[data-page-go="import"]')
  assert.equal(await B.ui.getAttribute('#sync-groups [data-group="passwords"]', 'aria-checked'), 'true')
  if (process.env.GUS_SHOT) await B.ui.screenshot({ path: process.env.GUS_SHOT, scale: 'css' })
})

test('disconnecting keeps local data and turns sync off', async () => {
  await B.ui.evaluate(() => window.gus.invoke('sync:disable'))
  assert.equal(await B.ui.evaluate(() => window.gus.invoke('sync:status').then((s) => s.enabled)), false)
  assert.equal(await suggestBookmark(B), true)
  assert.deepEqual(A.errors.concat(B.errors), [])
})
