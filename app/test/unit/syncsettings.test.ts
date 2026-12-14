import { test } from 'node:test'
import assert from 'node:assert/strict'
import { newKey, deriveKeys } from '../../src/core/crypto.ts'
import { syncOnce, type LocalState, type Meta, type Transport } from '../../src/core/sync.ts'
import { acceptable, applySettings, fileGroup, readSettings, SYNC_GROUPS, type SyncGroup } from '../../src/core/syncsettings.ts'
import { loadConfig } from '../../src/core/config.ts'

function fakeServer(): Transport {
  const log = new Map<string, { rev: number; blob: string }>()
  let rev = 0
  return {
    pull: async (since) => ({ records: [...log].filter(([, v]) => v.rev > since).map(([id, v]) => ({ id, ...v })), rev }),
    push: async (items) => { for (const i of items) log.set(i.id, { rev: ++rev, blob: i.blob }) },
    wipe: async () => { log.clear() },
  }
}

const keys = deriveKeys(newKey())
const ALL: SyncGroup[] = ['bookmarks', 'spaces', 'sessions', 'notes', 'appearance', 'start', 'tabs', 'keys', 'search']

// A device as main.ts drives it: config.toml text plus the workspace, one pass at a time.
class Device {
  rev = 0
  meta: Meta = {}
  state: LocalState = { bookmarks: [], spaces: [{ id: 's1', name: 'Alltag' }], pins: [] }
  name: string
  server: Transport
  text: string
  groups: SyncGroup[]
  constructor(name: string, server: Transport, text = '', groups = ALL) { this.name = name; this.server = server; this.text = text; this.groups = groups }
  async sync(now: number) {
    const before = { ...this.state, settings: readSettings(this.text, this.groups) }
    const r = await syncOnce({ transport: this.server, keys, device: this.name, rev: this.rev, meta: this.meta, state: before, now, groups: this.groups })
    if (r.applied > 0) this.text = applySettings(this.text, before.settings, r.state.settings ?? {})
    this.state = r.state; this.rev = r.rev; this.meta = r.meta
    return r
  }
  get config() { return loadConfig(this.text).config }
}

test('a setting changed on one device arrives on the other; two different changes both survive', async () => {
  const srv = fakeServer()
  const A = new Device('A', srv, '[appearance]\ntheme = "dark" # mine\n')
  const B = new Device('B', srv)
  await A.sync(100); await B.sync(200)
  assert.equal(B.config.appearance.theme, 'dark')
  A.text = A.text.replace('"dark"', '"light"')
  B.text = applySettings(B.text, readSettings(B.text, ALL), { ...readSettings(B.text, ALL), 'appearance.density': 'compact' })
  await A.sync(300); await B.sync(400); await A.sync(500)
  for (const d of [A, B]) assert.deepEqual([d.config.appearance.theme, d.config.appearance.density], ['light', 'compact'])
  assert.match(A.text, /# mine/, 'comments stay')
  assert.equal((await B.sync(600)).pushed, 0, 'no echo')
})

test('joining takes the server state instead of pushing the new device defaults', async () => {
  const srv = fakeServer()
  const A = new Device('A', srv, '[appearance]\naccent = "blue"\n')
  await A.sync(100)
  const B = new Device('B', srv, '[appearance]\naccent = "rose"\n')
  await B.sync(999)
  assert.equal(B.config.appearance.accent, 'blue')
  await A.sync(1100)
  assert.equal(A.config.appearance.accent, 'blue')
})

test('a group that is off is neither sent nor received, and device-only keys never travel', async () => {
  const srv = fakeServer()
  const A = new Device('A', srv, '[appearance]\ntheme = "dark"\nui_scale = 130\n\n[tabs]\nnew_tab = "float"\n\n[ai]\nkey = "secret"\n')
  const B = new Device('B', srv, '', ['bookmarks', 'appearance'])
  await A.sync(100); await B.sync(200)
  assert.equal(B.config.appearance.theme, 'dark')
  assert.equal(B.config.appearance.ui_scale, 130)
  assert.equal(B.config.tabs.new_tab, 'page')
  assert.equal(B.config.ai.key, '')
  assert.ok(!Object.keys(readSettings(A.text, SYNC_GROUPS)).some((k) => /^(ai\.(key|endpoint)|api\.|sync\.|downloads\.dir|privacy\.(proxy|vpn))/.test(k)))
  assert.deepEqual(readSettings(A.text, ['bookmarks']), {})
})

test('content groups that are off are not sent, and switching them off deletes nothing', async () => {
  const srv = fakeServer()
  const A = new Device('A', srv)
  A.state.bookmarks = [1, 2, 3, 4, 5].map((n) => ({ u: `https://${n}/`, t: 't', ts: 1 }))
  await A.sync(100)
  A.groups = ['spaces']
  A.state.bookmarks = []
  const r = await A.sync(200)
  assert.equal(r.pushed, 0)
  assert.deepEqual(r.blocked, [])
  const B = new Device('B', srv)
  await B.sync(300)
  assert.equal(B.state.bookmarks.length, 5)
})

test('site rules, keywords and gestures travel as whole tables; a multi-line css value is not cut apart', async () => {
  const srv = fakeServer()
  const site = "[[sites]]\nmatch = \"example.com\"\ncss = '''\n[data-x] { color: red }\n'''\n"
  const A = new Device('A', srv, `${site}\n[gestures]\nL = "back"\n`)
  const B = new Device('B', srv, '# Kopf\n[[sites]]\nmatch = "old.example.org"\n\n# Suche\n[search]\nmail = ""\n')
  await A.sync(100); await B.sync(200)
  assert.deepEqual(B.config.sites, A.config.sites)
  assert.equal(B.config.gestures.L, A.config.gestures.L)
  assert.match(B.text, /# Kopf[\s\S]*# Suche\n\[search\]/)
  B.text = applySettings(B.text, readSettings(B.text, ALL), { ...readSettings(B.text, ALL), sites: [] })
  await B.sync(300); await A.sync(400)
  assert.deepEqual(A.config.sites, [], 'emptying a list that was synced is a change')
})

test('an empty list is not the first word: it does not wipe the rules of a device that joins', async () => {
  const srv = fakeServer()
  const A = new Device('A', srv)
  await A.sync(100)
  const B = new Device('B', srv, '[[sites]]\nmatch = "example.com"\n')
  await B.sync(200); await A.sync(300)
  assert.equal(B.config.sites.length, 1)
  assert.equal(A.config.sites.length, 1)
})

test('a value this version does not know is ignored and not pushed back over the newer device', async () => {
  const srv = fakeServer()
  const A = new Device('A', srv)
  await A.sync(100)
  const B = new Device('B', srv)
  await B.sync(200)
  // the newer device writes a layout this one has never heard of
  const future = await syncOnce({ transport: srv, keys, device: 'Z', rev: 0, meta: {}, state: { bookmarks: [], spaces: [], pins: [], settings: { 'appearance.layout': 'bottom' } }, now: 300, groups: [] })
  assert.equal(future.pushed, 0)
  const { encrypt, opaqueId } = await import('../../src/core/crypto.ts')
  const rec = { id: 'setting:appearance.layout', kind: 'setting', updatedAt: 300, device: 'Z', data: { v: 'bottom' } }
  await srv.push([{ id: opaqueId(keys, rec.id), blob: encrypt(keys, rec) }])
  const r = await B.sync(400)
  assert.equal(r.pushed, 0)
  assert.equal(B.config.appearance.layout, 'left')
})

test('only values the config accepts, and only listed keys, pass', () => {
  assert.equal(acceptable('appearance.theme', 'dark'), true)
  assert.equal(acceptable('appearance.theme', 'neon'), false)
  assert.equal(acceptable('ai.endpoint', 'https://evil.example/'), false)
  assert.equal(acceptable('api.enabled', true), false)
  assert.equal(acceptable('privacy.proxy', 'socks5://evil.example:1'), false)
  assert.equal(fileGroup('themes/nacht.css'), 'appearance')
  for (const name of ['../x', 'themes/../../x.css', 'passwords.json', 'sync.json', 'config.toml', 'blocks/x.exe', 'toString']) assert.equal(fileGroup(name), undefined, name)
  assert.equal(acceptable('sites', [{ match: 'not a domain' }]), false)
  assert.equal(acceptable('sites', 'x'), false)
  assert.equal(acceptable('keys.new_tab', 'Ctrl+T'), true)
})

test('a local change made while the pass ran survives it; a broken config.toml stops the pass', () => {
  const before = readSettings('[appearance]\ntheme = "dark"\n', ALL)
  const next = applySettings('[appearance]\ntheme = "system"\n', before, { ...before, 'appearance.theme': 'light' })
  assert.equal(loadConfig(next).config.appearance.theme, 'system')
  assert.throws(() => readSettings('[appearance\n', ALL), /Syntaxfehler/)
  assert.deepEqual(readSettings('[appearance\n', ['bookmarks']), {})
})
