// Two real app instances sync a bookmark through a small in-test server that follows docs/11-sync.md.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { launch, until } from './harness.mjs'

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
  A = await launch({ port: 9343, pages: { '/a': '<title>Merkseite</title>' } })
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

test('disconnecting keeps local data and turns sync off', async () => {
  await B.ui.evaluate(() => window.gus.invoke('sync:disable'))
  assert.equal(await B.ui.evaluate(() => window.gus.invoke('sync:status').then((s) => s.enabled)), false)
  assert.equal(await suggestBookmark(B), true)
  assert.deepEqual(A.errors.concat(B.errors), [])
})
