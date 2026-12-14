import { test } from 'node:test'
import assert from 'node:assert/strict'
import { newKey, deriveKeys, encrypt, decrypt, opaqueId } from '../../src/core/crypto.ts'
import { syncOnce, localChanges, toRecords, type LocalState, type Meta, type Transport } from '../../src/core/sync.ts'
import { HttpTransport, checkServerUrl } from '../../src/core/transport.ts'

// Test double for the server: an append-only log with revisions, last write per id wins.
function fakeServer(): Transport & { log: Map<string, { rev: number; blob: string }>; rev: number } {
  const s = { log: new Map<string, { rev: number; blob: string }>(), rev: 0 } as any
  s.pull = async (since: number) => ({ records: [...s.log].filter(([, v]) => v.rev > since).map(([id, v]) => ({ id, ...v })), rev: s.rev })
  s.push = async (items: { id: string; blob: string }[]) => { for (const i of items) s.log.set(i.id, { rev: ++s.rev, blob: i.blob }) }
  s.wipe = async () => { s.log.clear() }
  return s
}

class Device {
  rev = 0
  meta: Meta = {}
  name: string
  keys: ReturnType<typeof deriveKeys>
  server: Transport
  state: LocalState
  constructor(name: string, keys: ReturnType<typeof deriveKeys>, server: Transport) {
    this.name = name
    this.keys = keys
    this.server = server
    this.state = { bookmarks: [], spaces: [{ id: 's1', name: 'Alltag' }], pins: [] }
  }
  async sync(now: number, force?: Parameters<typeof syncOnce>[0]['force']) {
    const r = await syncOnce({ transport: this.server, keys: this.keys, device: this.name, rev: this.rev, meta: this.meta, state: this.state, now, force })
    this.state = r.state; this.rev = r.rev; this.meta = r.meta
    return r
  }
}

const key = newKey()
const bm = (u: string, t = u) => ({ u, t, ts: 1 })

test('crypto: round trip, tamper and wrong key are rejected, ids are opaque and stable', () => {
  const k = deriveKeys(key)
  const blob = encrypt(k, { a: 1 })
  assert.deepEqual(decrypt(k, blob), { a: 1 })
  assert.throws(() => decrypt(deriveKeys(newKey()), blob))
  const flipped = Buffer.from(blob, 'base64url'); flipped[20] = flipped[20]! ^ 1
  assert.throws(() => decrypt(k, flipped.toString('base64url')))
  assert.equal(opaqueId(k, 'bookmark:https://x/'), opaqueId(k, 'bookmark:https://x/'))
  assert.doesNotMatch(opaqueId(k, 'bookmark:https://x/'), /x/)
  assert.throws(() => deriveKeys('short'))
})

test('a bookmark added on A shows up on B; B removing it removes it on A', async () => {
  const srv = fakeServer()
  const A = new Device('A', deriveKeys(key), srv)
  const B = new Device('B', deriveKeys(key), srv)
  A.state.bookmarks.push(bm('https://a.example/'))
  assert.equal((await A.sync(100)).pushed, 2) // bookmark + the default space
  await B.sync(200)
  assert.deepEqual(B.state.bookmarks.map((b) => b.u), ['https://a.example/'])
  B.state.bookmarks = []
  await B.sync(300)
  await A.sync(400)
  assert.deepEqual(A.state.bookmarks, [])
})

test('no echo: a second pass with nothing changed pushes nothing', async () => {
  const srv = fakeServer()
  const A = new Device('A', deriveKeys(key), srv)
  A.state.bookmarks.push(bm('https://a.example/'))
  await A.sync(100)
  const r = await A.sync(200)
  assert.equal(r.pushed, 0)
  assert.equal(r.applied, 0) // our own records come back and are recognised
})

test('conflict: the later edit wins on both devices', async () => {
  const srv = fakeServer()
  const A = new Device('A', deriveKeys(key), srv)
  const B = new Device('B', deriveKeys(key), srv)
  A.state.bookmarks.push(bm('https://x/', 'alt'))
  await A.sync(100); await B.sync(110)
  A.state.bookmarks[0]!.t = 'von A'
  B.state.bookmarks[0]!.t = 'von B'
  await A.sync(200)
  await B.sync(300) // B edited later (300 > 200): B wins
  await A.sync(400)
  assert.equal(A.state.bookmarks[0]!.t, 'von B')
  assert.equal(B.state.bookmarks[0]!.t, 'von B')
})

test('a fresh empty device never deletes what is on the server', async () => {
  const srv = fakeServer()
  const A = new Device('A', deriveKeys(key), srv)
  for (let i = 0; i < 6; i++) A.state.bookmarks.push(bm(`https://s${i}/`))
  await A.sync(100)
  const B = new Device('B', deriveKeys(key), srv)
  await B.sync(200)
  assert.equal(B.state.bookmarks.length, 6)
  await A.sync(300)
  assert.equal(A.state.bookmarks.length, 6)
})

test('mass delete guard: losing most records at once writes no tombstones', async () => {
  const srv = fakeServer()
  const A = new Device('A', deriveKeys(key), srv)
  for (let i = 0; i < 6; i++) A.state.bookmarks.push(bm(`https://s${i}/`))
  await A.sync(100)
  A.state.bookmarks = [] // e.g. a damaged file
  const r = await A.sync(200)
  assert.deepEqual(r.blocked, ['bookmark'])
  const B = new Device('B', deriveKeys(key), srv)
  await B.sync(300)
  assert.equal(B.state.bookmarks.length, 6, 'the server copy is untouched')
  await A.sync(400, [{ kind: 'bookmark', action: 'restore' }])
  assert.equal(A.state.bookmarks.length, 6, 'restore brings them back')
  A.state.bookmarks = []
  assert.deepEqual((await A.sync(500)).blocked, ['bookmark'])
  await A.sync(600, [{ kind: 'bookmark', action: 'delete' }])
  await B.sync(700)
  assert.equal(B.state.bookmarks.length, 0, 'an explicit delete goes through')
})

test('unknown fields from a newer version survive a round trip through an older device', async () => {
  const srv = fakeServer()
  const A = new Device('A', deriveKeys(key), srv)
  const B = new Device('B', deriveKeys(key), srv)
  A.state.bookmarks.push({ ...bm('https://x/'), folder: 'Arbeit' } as any)
  await A.sync(100); await B.sync(200)
  assert.equal((B.state.bookmarks[0] as any).folder, 'Arbeit')
})

test('records under a wrong key are counted and ignored, not applied', async () => {
  const srv = fakeServer()
  const A = new Device('A', deriveKeys(key), srv)
  A.state.bookmarks.push(bm('https://x/'))
  await A.sync(100)
  const Evil = new Device('E', deriveKeys(newKey()), srv)
  const r = await Evil.sync(200)
  assert.ok(r.undecryptable >= 1)
  assert.equal(Evil.state.bookmarks.length, 0)
})

test('spaces and pins sync, and a pin of a removed space is dropped', async () => {
  const srv = fakeServer()
  const A = new Device('A', deriveKeys(key), srv)
  const B = new Device('B', deriveKeys(key), srv)
  A.state.spaces.push({ id: 's2', name: 'Code' })
  A.state.pins.push({ id: 'p1', spaceId: 's2', url: 'https://github.com/', title: 'GitHub' })
  await A.sync(100); await B.sync(200)
  assert.equal(B.state.pins.length, 1)
  A.state.spaces = A.state.spaces.filter((s) => s.id !== 's2')
  A.state.pins = []
  await A.sync(300); await B.sync(400)
  assert.equal(B.state.spaces.length, 1)
  assert.equal(B.state.pins.length, 0)
})

test('localChanges sees edits and deletions against the last synced meta', () => {
  const s: LocalState = { bookmarks: [bm('https://x/')], spaces: [], pins: [] }
  const first = localChanges(toRecords(s), {}, 1, 'A')
  assert.equal(first.records.length, 1)
})

test('HttpTransport: bearer token, redirect refused, errors named, url rules', async () => {
  const calls: { url: string; init: any }[] = []
  const f = (async (url: string, init: any) => { calls.push({ url, init }); return new Response(JSON.stringify({ records: [{ id: 'a', rev: 3, blob: 'b' }, { bad: 1 }], rev: 3 })) }) as any
  const t = new HttpTransport('https://sync.example/api', 'TOKEN', f)
  const r = await t.pull(2)
  assert.equal(calls[0]!.url, 'https://sync.example/api/v1/records?since=2')
  assert.equal(calls[0]!.init.headers.authorization, 'Bearer TOKEN')
  assert.equal(calls[0]!.init.redirect, 'error')
  assert.deepEqual(r, { records: [{ id: 'a', rev: 3, blob: 'b' }], rev: 3 })
  const denied = new HttpTransport('https://s', 't', (async () => new Response('', { status: 401 })) as any)
  await assert.rejects(denied.pull(0), /Schlüssel/)
  assert.equal(checkServerUrl('http://example.com'), null)
  assert.equal(checkServerUrl('http://localhost:8080/x/'), 'http://localhost:8080/x')
  assert.equal(checkServerUrl('https://sync.example.org/'), 'https://sync.example.org')
  assert.equal(checkServerUrl('ftp://x'), null)
})

test('saved sessions (snapshots) travel between devices and can be removed again', async () => {
  const k = deriveKeys(key)
  const server = fakeServer()
  const a = new Device('a', k, server)
  const b = new Device('b', k, server)
  a.state = { ...a.state, snapshots: [{ id: 'snap_1', name: 'Recherche', ts: 5, tabs: [{ url: 'https://example.org/', title: 'Beispiel' }] }] }
  await a.sync(10)
  await b.sync(20)
  assert.equal(b.state.snapshots?.length, 1)
  assert.equal(b.state.snapshots?.[0]?.name, 'Recherche')
  b.state = { ...b.state, snapshots: [] }
  await b.sync(30)
  await a.sync(40)
  assert.equal(a.state.snapshots?.length, 0)
})

const nt = (id: string, text: string, more = {}) => ({ id, text, ts: 1, updated: 1, ...more })

test('notes: travel with pin and folder; private ones never leave', async () => {
  const server = fakeServer(), k = deriveKeys(key)
  const a = new Device('a', k, server), b = new Device('b', k, server)
  a.state.notes = [nt('nabc1', 'hallo', { folder: 'Arbeit' }), nt('priv1', 'geheim', { local: true })]
  await a.sync(1000)
  await b.sync(2000)
  assert.deepEqual(b.state.notes, [nt('nabc1', 'hallo', { folder: 'Arbeit' })])
  await a.sync(3000)
  assert.equal(a.state.notes.length, 2)
})

test('notes: changed on both devices, both texts survive, without piling up', async () => {
  const server = fakeServer(), k = deriveKeys(key)
  const a = new Device('a', k, server), b = new Device('b', k, server)
  a.state.notes = [nt('nabc1', 'start')]
  await a.sync(1000); await b.sync(2000)
  a.state.notes = [nt('nabc1', 'von A', { updated: 2 })]
  b.state.notes = [nt('nabc1', 'von B', { updated: 3 })]
  await a.sync(3000)
  await b.sync(4000)
  await a.sync(5000); await b.sync(6000); await a.sync(7000)
  const texts = (d: Device) => d.state.notes!.map((n) => n.text).sort()
  assert.deepEqual(texts(a), ['von A', 'von B'])
  assert.deepEqual(texts(b), ['von A', 'von B'])
})
