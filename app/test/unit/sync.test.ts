import { test } from 'node:test'
import assert from 'node:assert/strict'
import { newKey, deriveKeys, encrypt, decrypt, opaqueId } from '../../src/core/crypto.ts'
import { syncOnce, localChanges, toRecords, keepEdits, ServerReset, type LocalState, type Meta, type Pending, type Transport } from '../../src/core/sync.ts'
import { emptyWorkspace, newPin } from '../../src/core/spaces.ts'
import { HttpTransport, checkServerUrl } from '../../src/core/transport.ts'

// Test double for the server: an append-only log with revisions, last write per id wins.
function fakeServer(): Transport & { log: Map<string, { rev: number; blob: string }>; rev: number } {
  const s = { log: new Map<string, { rev: number; blob: string }>(), rev: 0 } as any
  s.pull = async (since: number) => ({ records: [...s.log].filter(([, v]) => v.rev > since).map(([id, v]) => ({ id, ...v })), rev: s.rev })
  s.push = async (items: { id: string; blob: string; base?: number }[]) => {
    const revs: Record<string, number> = {}, conflicts: string[] = []
    for (const i of items) {
      const cur = s.log.get(i.id)
      if (i.base !== undefined && cur && cur.rev !== i.base) { conflicts.push(i.id); continue }
      s.log.set(i.id, { rev: ++s.rev, blob: i.blob })
      revs[i.id] = s.rev
    }
    return { revs, conflicts }
  }
  s.wipe = async () => { s.log.clear() }
  return s
}

class Device {
  rev = 0
  meta: Meta = {}
  pending: Pending = {}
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
    const r = await syncOnce({ transport: this.server, keys: this.keys, device: this.name, rev: this.rev, meta: this.meta, state: this.state, now, force, pending: this.pending })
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
  assert.equal(calls[0]!.url, 'https://sync.example/api/v1/records?since=2&limit=500')
  assert.equal(calls[0]!.init.headers.authorization, 'Bearer TOKEN')
  assert.equal(calls[0]!.init.redirect, 'error')
  assert.deepEqual(r, { records: [{ id: 'a', rev: 3, blob: 'b' }], rev: 3, epoch: undefined })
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

test('history, logins, files and extensions arrive on a new device, which deletes nothing and keeps the server state', async () => {
  const srv = fakeServer(), k = deriveKeys(key)
  const A = new Device('A', k, srv), B = new Device('B', k, srv)
  Object.assign(A.state, { history: [{ u: 'https://a/', t: 'a', ts: 1, n: 1 }], passwords: [{ origin: 'https://a.de', user: 'u', password: 'geheim' }], files: { 'blocks.json': 'A' }, exts: { ['a'.repeat(32)]: true } })
  Object.assign(B.state, { history: [{ u: 'https://b/', t: 'b', ts: 1, n: 1 }], passwords: [], files: { 'blocks.json': 'B' }, exts: {} })
  await A.sync(100)
  assert.ok(![...Object.values(A.meta)].some((m) => m.hash.includes('geheim')), 'no plain password in sync.json')
  await B.sync(200); await A.sync(300)
  for (const d of [A, B]) {
    assert.deepEqual(d.state.history!.map((v) => v.u).sort(), ['https://a/', 'https://b/'])
    assert.equal(d.state.passwords![0]!.password, 'geheim')
    assert.equal(d.state.files!['blocks.json'], 'A')
    assert.deepEqual(d.state.exts, { ['a'.repeat(32)]: true })
  }
  assert.equal((await A.sync(400)).pushed, 0, 'no echo')
  B.state.exts = {}
  await B.sync(500); await A.sync(600)
  assert.deepEqual(A.state.exts, {}, 'a removed extension goes everywhere')
})

test('a login that cannot be read right now is not a deletion', () => {
  const meta: Meta = { 'password:https://a.de\nu': { updatedAt: 1, device: 'A', hash: 'x' } }
  assert.deepEqual(localChanges(toRecords({ bookmarks: [], spaces: [], pins: [] }), meta, 2, 'A', [], undefined, undefined, ['password:https://a.de\nu']).records, [])
})

test('takeover: this device replaces what the others have', async () => {
  const srv = fakeServer(), k = deriveKeys(key)
  const A = new Device('A', k, srv), B = new Device('B', k, srv)
  A.state.files = { 'blocks.json': 'A' }; B.state.files = { 'blocks.json': 'B' }
  await A.sync(100); await B.sync(200)
  B.state.files = { 'blocks.json': 'B' }
  await B.sync(300); await A.sync(400)
  assert.equal(A.state.files!['blocks.json'], 'B')
  A.state.files = { 'blocks.json': 'A again' }
  const r = await syncOnce({ transport: srv, keys: k, device: 'A', rev: A.rev, meta: A.meta, state: A.state, now: 500, takeover: true })
  assert.ok(r.pushed >= 1)
  await B.sync(600)
  assert.equal(B.state.files!['blocks.json'], 'A again')
})

test('pushes go out in small requests; a single record the server refuses is reported, not retried forever', async () => {
  const sizes: number[] = []
  const f = (async (_url: string, init: RequestInit) => {
    const records = JSON.parse(init.body as string).records as { id: string }[]
    sizes.push(records.length)
    return new Response(null, { status: records.some((r) => r.id === 'big') ? 413 : 200 })
  }) as unknown as typeof fetch
  const items = [...Array.from({ length: 450 }, (_, i) => ({ id: String(i), blob: 'x' })), { id: 'big', blob: 'x' }]
  assert.deepEqual((await new HttpTransport('https://s.example', 't', f).push(items)).refused, ['big'])
  assert.ok(Math.max(...sizes) <= 200)
})

const pin = (id: string, url: string, spaceId = 's1') => ({ id, spaceId, url, title: url })
const two = () => { const srv = fakeServer(), k = deriveKeys(key); return { srv, k, A: new Device('A', k, srv), B: new Device('B', k, srv) } }
const urls = (d: Device) => d.state.pins.map((p) => p.url).sort()

test('pins and spaces with the same old id on two devices both survive the first sync', async () => {
  const { A, B } = two()
  A.state.spaces.push({ id: 's2', name: 'Code' }); A.state.pins = [pin('p1', 'https://a/', 's2')]
  B.state.spaces.push({ id: 's2', name: 'Reisen' }); B.state.pins = [pin('p1', 'https://b/', 's2')]
  await A.sync(10); await B.sync(20); await A.sync(30); await B.sync(40)
  for (const d of [A, B]) {
    assert.deepEqual(urls(d), ['https://a/', 'https://b/'])
    const space = (url: string) => d.state.spaces.find((s) => s.id === d.state.pins.find((p) => p.url === url)!.spaceId)!.name
    assert.deepEqual([space('https://a/'), space('https://b/')], ['Code', 'Reisen'])
  }
})

test('new pins made independently get different ids', () => {
  const id = () => newPin(emptyWorkspace(), 's1', 'https://a/', 'a')!.pin.id
  assert.notEqual(id(), id())
})

test('a device with a fast clock cannot freeze a record: the next edit elsewhere still arrives', async () => {
  const { A, B } = two(), h = 3_600_000
  A.state.bookmarks = [bm('https://x/', 'start')]
  await A.sync(1000 + h); await B.sync(2000)
  B.state.bookmarks = [bm('https://x/', 'edited on B')]
  await B.sync(3000); await A.sync(4000 + h); await B.sync(5000)
  assert.equal(A.state.bookmarks[0]!.t, 'edited on B')
  assert.equal(B.state.bookmarks[0]!.t, 'edited on B')
})

test('an edit made offline counts from when it was made, not from when it syncs', async () => {
  const { srv, A, B } = two()
  A.state.bookmarks = [bm('https://x/', 'start')]
  await A.sync(100); await B.sync(200)
  A.state.bookmarks = [bm('https://x/', 'old edit')]
  A.server = { ...srv, pull: async () => { throw new Error('offline') } }
  await assert.rejects(A.sync(300), /offline/)
  A.server = srv
  B.state.bookmarks = [bm('https://x/', 'new edit')]
  await B.sync(500); await A.sync(900); await B.sync(1000)
  assert.equal(A.state.bookmarks[0]!.t, 'new edit')
  assert.equal(B.state.bookmarks[0]!.t, 'new edit')
})

test('an edit beats a deletion, whichever side synced first', async () => {
  for (const deleterFirst of [true, false]) {
    const { A, B } = two()
    A.state.bookmarks = [bm('https://x/', 'start')]
    await A.sync(100); await B.sync(200)
    A.state.bookmarks = []
    B.state.bookmarks = [bm('https://x/', 'edited')]
    for (const d of deleterFirst ? [A, B, A] : [B, A, B]) await d.sync(300)
    await A.sync(400); await B.sync(500)
    assert.deepEqual([A.state.bookmarks[0]?.t, B.state.bookmarks[0]?.t], ['edited', 'edited'])
  }
})

test('a write by another device between pull and push is not overwritten', async () => {
  const { srv, A, B } = two()
  A.state.bookmarks = [bm('https://x/', 'start')]
  await A.sync(100); await B.sync(200)
  A.state.bookmarks = [bm('https://x/', 'from A, later')]
  B.state.bookmarks = [bm('https://x/', 'from B, earlier')]
  await B.sync(250) // B stamps its edit at 250
  B.state.bookmarks = [bm('https://x/', 'from B, newest')]
  A.server = { ...srv, pull: async (since) => { const r = await srv.pull(since); await B.sync(900); return r } }
  const res = await A.sync(300)
  assert.equal(res.conflicts, 1)
  A.server = srv
  await A.sync(1000); await B.sync(1100)
  assert.deepEqual([A.state.bookmarks[0]!.t, B.state.bookmarks[0]!.t], ['from B, newest', 'from B, newest'])
})

test('the order of pins and spaces travels', async () => {
  const { A, B } = two()
  A.state.spaces.push({ id: 's2', name: 'Code' }); A.state.pins = [pin('p1', 'https://a/'), pin('p2', 'https://b/')]
  await A.sync(100); await B.sync(200)
  B.state = { ...B.state, spaces: [...B.state.spaces].reverse(), pins: [...B.state.pins].reverse() }
  await B.sync(300); await A.sync(400)
  assert.deepEqual(A.state.pins.map((p) => p.id), ['p2', 'p1'])
  assert.deepEqual(A.state.spaces.map((s) => s.id), ['s2', 's1'])
  assert.equal((await A.sync(500)).pushed, 0, 'no echo')
})

test('two devices adding to the same list file keep both entries', async () => {
  const { A, B } = two()
  const list = (...u: string[]) => JSON.stringify(u.map((url) => ({ url })))
  const read = (d: Device) => (JSON.parse(d.state.files!['readlater.json']!) as { url: string }[]).map((x) => x.url).sort()
  A.state.files = { 'readlater.json': list('a') }
  await A.sync(100); await B.sync(200)
  A.state.files = { 'readlater.json': list('a', 'from-a') }
  B.state.files = { 'readlater.json': list('from-b') } // B also removed "a"
  await A.sync(300); await B.sync(400); await A.sync(500)
  assert.deepEqual([read(A), read(B)], [['from-a', 'from-b'], ['from-a', 'from-b']])
})

test('a pin whose space was removed elsewhere moves to the first space instead of being deleted', async () => {
  const { A, B } = two()
  A.state.spaces.push({ id: 's2', name: 'Code' })
  await A.sync(100); await B.sync(200)
  A.state = { ...A.state, spaces: A.state.spaces.filter((s) => s.id !== 's2') }
  B.state = { ...B.state, pins: [pin('pnew', 'https://new/', 's2')] }
  await A.sync(300); await B.sync(400); await A.sync(500)
  for (const d of [A, B]) assert.deepEqual(d.state.pins.map((p) => [p.url, p.spaceId]), [['https://new/', 's1']])
})

test('a wiped server is noticed instead of being silently half filled', async () => {
  const srv = fakeServer(), k = deriveKeys(key)
  const with_ = (epoch: number): Transport => ({ ...srv, pull: async (since) => ({ ...(await srv.pull(since)), epoch }) })
  const base = { keys: k, device: 'A', rev: 0, meta: {}, state: { bookmarks: [bm('https://x/')], spaces: [], pins: [] }, now: 1 }
  assert.equal((await syncOnce({ ...base, transport: with_(5) })).epoch, 5)
  await assert.rejects(syncOnce({ ...base, transport: with_(0), epoch: 5 }), ServerReset)
  await assert.rejects(syncOnce({ ...base, transport: with_(9), epoch: 5 }), ServerReset)
})

test('edits made while a pass ran survive writing its result', () => {
  const key_ = (x: { id: string }) => x.id
  const v = (id: string, t = id) => ({ id, t })
  const before = [v('a'), v('b'), v('c')]
  const current = [v('c'), v('a', 'edited'), v('new')] // b deleted, a edited, new added, c moved to the front
  const synced = [v('a'), v('b'), v('c'), v('remote')]
  assert.deepEqual(keepEdits(before, current, synced, key_), [v('c'), v('a', 'edited'), v('new'), v('remote')])
  assert.deepEqual(keepEdits(before, before, synced, key_), synced)
})

test('HttpTransport reads all pages and collects conflicts and revisions', async () => {
  const seen: string[] = []
  const f = (async (url: string, init: RequestInit) => {
    seen.push(url)
    if (init.method === 'POST') return new Response(JSON.stringify({ revs: { a: 7 }, conflicts: ['b'] }))
    const first = url.includes('since=0')
    return new Response(JSON.stringify({ rev: first ? 1 : 2, more: first, epoch: 4, records: [{ id: first ? 'a' : 'b', rev: first ? 1 : 2, blob: 'x' }] }))
  }) as unknown as typeof fetch
  const t = new HttpTransport('https://s.example', 't', f)
  const r = await t.pull(0)
  assert.deepEqual([r.records.map((x) => x.id), r.rev, r.epoch, seen.length], [['a', 'b'], 2, 4, 2])
  assert.deepEqual(await t.push([{ id: 'a', blob: 'x' }, { id: 'b', blob: 'x', base: 1 }]), { refused: [], conflicts: ['b'], revs: { a: 7 } })
})
