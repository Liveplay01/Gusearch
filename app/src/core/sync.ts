// Sync model: records, local change detection, merge rules, and one sync pass. Pure over a Transport interface.
// Rules (from the Search reference): latest wins per record, pull before push, never mass-delete, unknown fields pass through,
// no echo of our own writes, no write over a version this device has not seen. An edit beats a deletion. What syncs: the groups of syncsettings.ts (never anything from private tabs). Each group can be switched off per device: it is then neither sent nor taken, and nothing is deleted for it.
// A note changed on two devices keeps both texts: the version that loses becomes a second note.
import { decrypt, encrypt, opaqueId, type Keys } from './crypto.ts'
import { parseWorkspace, type Pin, type Space } from './spaces.ts'
import type { Bookmark, Visit } from './history.ts'
import { loginOrigin } from './passwords.ts'
import { parseSnapshots, type Snapshot } from './snapshots.ts'
import { cleanNote, type Note } from './notes.ts'
import { acceptable, fileGroup, settingGroup, type SyncGroup } from './syncsettings.ts'
import { mergeJson, stable } from './merge.ts'
export { keepEdits } from './merge.ts'

type ContentKind = 'bookmark' | 'space' | 'pin' | 'snapshot' | 'note' | 'history' | 'password' | 'ext' | 'file'
export type RecordKind = ContentKind | 'setting' | 'order' // order: how spaces and pins are sorted
const GROUP_OF: Record<Exclude<ContentKind, 'file'> | 'order', SyncGroup> = { order: 'spaces', bookmark: 'bookmarks', space: 'spaces', pin: 'spaces', snapshot: 'sessions', note: 'notes', history: 'history', password: 'passwords', ext: 'extensions' }
/** A saved login, or (never: true) a site that must not be asked about. The password is plain only inside the encrypted record. */
export type SyncLogin = { origin: string; user?: string; password?: string; never?: boolean }

/** The switch a record id belongs to. */
export function groupOf(id: string): SyncGroup | undefined {
  const i = id.indexOf(':')
  const kind = id.slice(0, i) as RecordKind
  return kind === 'setting' ? settingGroup(id.slice(i + 1)) : kind === 'file' ? fileGroup(id.slice(i + 1)) : GROUP_OF[kind]
}
export type SyncRecord = { id: string; kind: RecordKind; updatedAt: number; device: string; deleted?: boolean; data?: Record<string, unknown> }
/** Per record, the version last synced. rev: the server's; base: the text of a JSON file, to merge two changes entry by entry. */
export type Meta = Record<string, { updatedAt: number; device: string; hash: string; deleted?: boolean; rev?: number; base?: string }>
/** Local changes not on the server yet, with the time they were first seen. */
export type Pending = Record<string, { hash: string; at: number }>
export type LocalState = { bookmarks: Bookmark[]; spaces: Space[]; pins: Pin[]; snapshots?: Snapshot[]; notes?: Note[]; settings?: Record<string, unknown>
  history?: Visit[]; passwords?: SyncLogin[]; exts?: Record<string, boolean>; files?: Record<string, string>
  keep?: string[] // records that exist here but cannot be read right now: never taken as deleted
}

export interface Transport {
  pull(since: number): Promise<{ records: { id: string; rev: number; blob: string }[]; rev: number; epoch?: number }>
  /** base: the server revision this write builds on. Outdated: the server refuses it (conflicts). */
  push(items: { id: string; blob: string; base?: number }[]): Promise<void | PushResult>
  wipe(): Promise<void>
}
export type PushResult = { refused?: string[]; conflicts?: string[]; revs?: Record<string, number> } // refused: too large

export class ServerReset extends Error { constructor() { super('Der Server wurde geleert') } }

type Current = Map<string, { kind: RecordKind; data: Record<string, unknown> }>

export function toRecords(s: LocalState): Current {
  const m: Current = new Map()
  for (const b of s.bookmarks) m.set(`bookmark:${b.u}`, { kind: 'bookmark', data: { ...b } })
  for (const sp of s.spaces) m.set(`space:${sp.id}`, { kind: 'space', data: { ...sp } })
  for (const p of s.pins) m.set(`pin:${p.id}`, { kind: 'pin', data: { ...p } })
  for (const [name, list] of [['spaces', s.spaces], ['pins', s.pins]] as const) if (list.length > 1) m.set(`order:${name}`, { kind: 'order', data: { ids: list.map((x) => x.id) } })
  for (const n of s.snapshots ?? []) m.set(`snapshot:${n.id}`, { kind: 'snapshot', data: { ...n } })
  for (const n of s.notes ?? []) if (!n.local) m.set(`note:${n.id}`, { kind: 'note', data: { ...n } })
  for (const [path, v] of Object.entries(s.settings ?? {})) m.set(`setting:${path}`, { kind: 'setting', data: { v } })
  for (const v of s.history ?? []) m.set(`history:${v.u}`, { kind: 'history', data: { ...v } })
  for (const l of s.passwords ?? []) m.set(l.never ? `password:never:${l.origin}` : `password:${l.origin}\n${l.user}`, { kind: 'password', data: { ...l } })
  for (const [id, v] of Object.entries(s.exts ?? {})) m.set(`ext:${id}`, { kind: 'ext', data: { v } })
  for (const [name, v] of Object.entries(s.files ?? {})) m.set(`file:${name}`, { kind: 'file', data: { v } })
  return m
}

// These describe how a device is set up: on joining, what the server holds wins over what was never synced here.
const SERVER_FIRST: RecordKind[] = ['setting', 'file', 'ext', 'order']

/** Trust boundary for the kinds that end up in files, the password store or the extension installer. */
function usable(r: SyncRecord): boolean {
  if (r.deleted) return true
  const d = r.data ?? {}
  const rest = r.id.slice(r.id.indexOf(':') + 1)
  if (r.kind === 'setting') return acceptable(rest, d.v)
  if (r.kind === 'order') return Array.isArray(d.ids) && d.ids.every((x) => typeof x === 'string')
  if (r.kind === 'file') return !!fileGroup(rest) && typeof d.v === 'string'
  if (r.kind === 'ext') return /^[a-p]{32}$/.test(rest) && typeof d.v === 'boolean'
  if (r.kind === 'history') return d.u === rest && /^(https?:|file:)/.test(rest) && typeof d.t === 'string' && Number.isFinite(d.ts) && Number.isFinite(d.n)
  if (r.kind === 'password') return typeof d.origin === 'string' && loginOrigin(d.origin) === d.origin && (d.never === true || (typeof d.user === 'string' && typeof d.password === 'string'))
  return true
}

const MASS_DELETE_MIN = 4

// Compares the current state with what we last synced. A kind that loses more than half of its records at once
// (and at least four) is treated as an accident: no tombstones are written for it.
export function localChanges(cur: Current, meta: Meta, now: number, device: string, allowMass: RecordKind[] = [], groups?: readonly SyncGroup[], hash: (s: string) => string = (s) => s, keep: readonly string[] = []): { records: SyncRecord[]; blocked: ContentKind[] } {
  const records: SyncRecord[] = []
  for (const [id, { kind, data }] of cur) {
    const m = meta[id]
    // An empty list that never synced is not news: it must not wipe the list of a device that joins.
    if (!m && kind === 'setting' && typeof data.v === 'object' && !Object.keys(data.v as object).length) continue
    const now_ = stable(data)
    if (!m || m.deleted || (m.hash !== hash(now_) && m.hash !== now_)) records.push({ id, kind, updatedAt: now, device, data })
  }
  const kinds: ContentKind[] = ['bookmark', 'space', 'pin', 'snapshot', 'note', 'history', 'password', 'ext', 'file'] // settings are never deleted
  const blocked: ContentKind[] = []
  for (const kind of kinds) {
    const known = Object.entries(meta).filter(([id, m]) => { const g = groupOf(id); return id.startsWith(kind + ':') && !m.deleted && (!groups || (!!g && groups.includes(g))) })
    const gone = known.filter(([id]) => !cur.has(id) && !keep.includes(id))
    if (gone.length >= MASS_DELETE_MIN && gone.length * 2 > known.length && !allowMass.includes(kind)) { blocked.push(kind); continue }
    for (const [id] of gone) records.push({ id, kind, updatedAt: now, device, deleted: true })
  }
  return { records, blocked }
}

export function shouldAccept(r: SyncRecord, meta: Meta): boolean {
  const m = meta[r.id]
  if (!m) return true
  if (r.updatedAt !== m.updatedAt) return r.updatedAt > m.updatedAt
  return r.device > m.device // identical timestamps: the higher device id wins, the same everywhere
}

export function applyRecords(s: LocalState, accepted: SyncRecord[]): LocalState {
  const cur = toRecords(s)
  for (const r of accepted) {
    if (r.deleted) cur.delete(r.id)
    else if (r.data) cur.set(r.id, { kind: r.kind, data: r.data }) // the whole object is kept, so fields from newer versions survive
  }
  const pick = (kind: RecordKind) => [...cur.values()].filter((x) => x.kind === kind).map((x) => x.data)
  const sorted = (name: 'spaces' | 'pins', list: Record<string, unknown>[]) => {
    const ids = cur.get(`order:${name}`)?.data.ids as string[] | undefined
    if (!ids) return list
    const at = new Map(ids.map((id, i) => [id, i]))
    return [...list].sort((a, b) => (at.get(a.id as string) ?? ids.length) - (at.get(b.id as string) ?? ids.length))
  }
  const spaces = sorted('spaces', pick('space'))
  const known = new Set(spaces.map((x) => x.id))
  // A pin whose space went away elsewhere moves to the first one: dropping it here would delete it everywhere.
  const pins = sorted('pins', pick('pin')).map((p) => (spaces[0] && !known.has(p.spaceId) ? { ...p, spaceId: spaces[0].id } : p))
  const ws = parseWorkspace({ spaces, pins })
  // Newest first before the cap, so it is the oldest that falls off.
  const snapshots = parseSnapshots(pick('snapshot').sort((a, b) => Number(b.ts) - Number(a.ts)))
  // Private notes never travelled, so they come from this device again. Unknown fields of newer versions survive.
  const notes = pick('note').flatMap((data) => {
    const n = cleanNote(data)
    return n ? [{ ...data, ...n } as Note] : []
  })
  const values = (kind: RecordKind) => Object.fromEntries([...cur].filter(([, x]) => x.kind === kind).map(([id, x]) => [id.slice(kind.length + 1), x.data.v]))
  const settings = values('setting')
  const rest = { history: pick('history') as unknown as Visit[], passwords: pick('password') as unknown as SyncLogin[], exts: values('ext') as Record<string, boolean>, files: values('file') as Record<string, string> }
  return { ...rest, settings, bookmarks: pick('bookmark').filter((b) => typeof b.u === 'string') as unknown as Bookmark[], spaces: ws.spaces, pins: ws.pins, snapshots, notes: [...notes, ...(s.notes ?? []).filter((n) => n.local)] }
}

export type SyncResult = { pulled: number; applied: number; pushed: number; conflicts: number; undecryptable: number; tooBig: number; blocked: ContentKind[]; epoch?: number }

export type SyncDeps = {
  transport: Transport
  keys: Keys
  device: string
  rev: number
  meta: Meta
  state: LocalState
  now: number
  groups?: readonly SyncGroup[] // the switched-on ones; without it, everything
  // After a blocked mass delete the user decides: write the deletions anyway, or bring the records back from the server.
  force?: { kind: RecordKind; action: 'delete' | 'restore' }[]
  takeover?: boolean // "this device is the template": everything here counts as changed now
  pending?: Pending // filled in before the server is asked, so the caller can keep it when the pass fails
  epoch?: number // the server's, from the last pass
}

// Old ids were counted per device (p1, p2): on a joining device the same id can be something else entirely.
const collides = (r: SyncRecord, own: Record<string, unknown>): boolean =>
  r.kind === 'pin' ? r.data?.url !== own.url : r.kind === 'space' && r.id !== 'space:s1' && r.data?.name !== own.name

// One pass: pull, merge, apply, then push what changed locally. Returns the new state, cursor and meta; the caller persists them.
export async function syncOnce(d: SyncDeps): Promise<SyncResult & { state: LocalState; rev: number; meta: Meta }> {
  const meta: Meta = Object.fromEntries(Object.entries(d.meta).map(([id, m]) => [id, { ...m }]))
  const restore = (d.force ?? []).filter((f) => f.action === 'restore').map((f) => f.kind)
  for (const id of Object.keys(meta)) if (restore.some((k) => id.startsWith(k + ':'))) delete meta[id] // forget them, so the server copies are accepted again
  const allowMass = (d.force ?? []).filter((f) => f.action === 'delete').map((f) => f.kind)
  const on = (id: string) => { const g = groupOf(id); return !d.groups || (!!g && d.groups.includes(g)) }
  const mine = (s: LocalState): Current => new Map([...toRecords(s)].filter(([id]) => on(id)))
  const here = mine(d.state)
  const hash = (s: string) => opaqueId(d.keys, s) // keyed, so sync.json holds no guessable hash of a password
  const entry = (r: SyncRecord, data = r.data): Meta[string] => ({ updatedAt: r.updatedAt, device: r.device, deleted: r.deleted, hash: r.deleted ? '' : hash(stable(data)),
    ...(!r.deleted && r.kind === 'file' && r.id.endsWith('.json') ? { base: data?.v as string } : {}) })
  if (d.takeover) for (const id of here.keys()) meta[id] = { updatedAt: meta[id]?.updatedAt ?? 0, device: '', hash: '' }

  // What changed here since the last pass, and since when. Noted before the server is asked: that holds offline too.
  const pending = d.pending ?? {}
  const dirty = new Map<string, number>()
  const first = localChanges(here, meta, d.now, d.device, allowMass, d.groups, hash, d.state.keep)
  for (const r of first.records) {
    // A setting that never synced here is not a local edit: on joining, the server's state wins over this device's defaults.
    if (SERVER_FIRST.includes(r.kind) && !meta[r.id]) continue
    const h = r.deleted ? '' : hash(stable(r.data))
    if (pending[r.id]?.hash !== h) pending[r.id] = { hash: h, at: d.now }
    dirty.set(r.id, pending[r.id]!.at)
  }
  for (const id of Object.keys(pending)) if (!dirty.has(id)) delete pending[id]

  const pulled = await d.transport.pull(restore.length ? 0 : d.rev)
  if (d.epoch && pulled.epoch !== undefined && pulled.epoch !== d.epoch) throw new ServerReset()
  const accepted: SyncRecord[] = []
  const copies: SyncRecord[] = []
  const collisions: SyncRecord[] = []
  const merged = new Map<string, string>() // file id → the server's text, before merging
  const seen = new Map<string, number>() // record id → server revision
  const newest = new Map<string, number>() // record id → latest time the server holds
  let undecryptable = 0, newer = 0
  for (const item of pulled.records) {
    let r: SyncRecord
    try { r = decrypt<SyncRecord>(d.keys, item.blob) } catch { undecryptable++; continue }
    if (typeof r?.id !== 'string' || opaqueId(d.keys, r.id) !== item.id) { undecryptable++; continue } // record id must match its opaque id
    if (!on(r.id)) continue
    seen.set(r.id, item.rev)
    newest.set(r.id, Math.max(newest.get(r.id) ?? 0, r.updatedAt))
    if (!usable(r)) {
      newer++
      // Not for this version: keep our value and do not push it back over the newer one.
      meta[r.id] = { updatedAt: r.updatedAt, device: r.device, hash: hash(stable(here.get(r.id)?.data) ?? '') }
      continue
    }
    const m = meta[r.id]
    const news = shouldAccept(r, meta) // newer than the version this device built on
    const at = dirty.get(r.id)
    if (at === undefined) { if (news) accepted.push(r); continue }
    // Changed here too.
    const own = here.get(r.id)?.data
    if (!m && own && !r.deleted && collides(r, own)) { collisions.push(r); accepted.push(r); continue }
    if (m && news && !d.takeover && own && !r.deleted && r.kind === 'file' && r.id.endsWith('.json')) {
      const theirs = String(r.data!.v)
      const v = r.updatedAt > at ? mergeJson(m.base, theirs, String(own.v)) : mergeJson(m.base, String(own.v), theirs)
      if (v !== undefined) { accepted.push({ ...r, data: { v } }); merged.set(r.id, theirs); continue }
    }
    // The later change wins, an edit beats a deletion. Joining or taking over, this device's version stays.
    const ours = d.takeover || !m || !news || (r.deleted ? !!own : !!own && r.updatedAt <= at)
    if (!ours) accepted.push(r)
    if (r.kind === 'note' && own && r.data && !r.deleted && r.data.text !== own.text && hash(stable(r.data)) !== m?.hash && stable(r.data) !== m?.hash) {
      // Changed on both: the winner stays on the note, the other text becomes a copy.
      const loser = ours ? r.data : own
      const id = `${String(loser.id)}~${(ours ? r.updatedAt : at).toString(36)}`
      if (!meta[`note:${id}`] && !here.has(`note:${id}`)) copies.push({ id: `note:${id}`, kind: 'note', updatedAt: d.now, device: d.device, data: { ...loser, id } })
    }
  }
  // Several versions of one record in one pull: keep the winner.
  const best = new Map<string, SyncRecord>()
  for (const r of accepted) { const o = best.get(r.id); if (!o || shouldAccept(r, { [r.id]: { updatedAt: o.updatedAt, device: o.device, hash: '' } })) best.set(r.id, r) }
  const winners = [...best.values()]
  let local = d.state
  if (collisions.length) {
    // Both are kept: this device's one gets an id of its own.
    const renamed = new Set(collisions.map((r) => r.id))
    const to = (kind: 'space' | 'pin', id: string) => (renamed.has(`${kind}:${id}`) ? `${id}-${d.device}` : id)
    local = { ...local, spaces: local.spaces.map((x) => ({ ...x, id: to('space', x.id) })), pins: local.pins.map((p) => ({ ...p, id: to('pin', p.id), spaceId: to('space', p.spaceId) })) }
  }
  // Nothing came in: what changed here is already known, no need to go through everything (20,000 visits) a second time.
  const idle = !winners.length && !copies.length && !newer
  const state = idle ? d.state : applyRecords(local, [...winners, ...copies]) // copies are new here, so the push below sends them on
  const applied = idle ? here : mine(state)
  for (const r of winners) {
    const theirs = merged.get(r.id)
    let data = theirs !== undefined ? { v: theirs } : applied.get(r.id)?.data ?? r.data
    // An order that gained entries here goes out again. One that only lacks some stays quiet, or two devices would answer each other forever.
    if (r.kind === 'order' && (data?.ids as string[]).some((id) => !(r.data!.ids as string[]).includes(id))) data = r.data
    meta[r.id] = entry(r, data)
  }
  for (const [id, rev] of seen) if (meta[id]) meta[id].rev = rev
  const { records, blocked } = idle ? first : localChanges(applied, meta, d.now, d.device, allowMass, d.groups, hash, d.state.keep)
  let tooBig = 0, conflicts = 0
  if (records.length) {
    const items = records.map((r) => {
      // When the change was made, and always after the version it builds on: a fast clock elsewhere cannot freeze a record.
      r.updatedAt = Math.max(dirty.get(r.id) ?? d.now, (meta[r.id]?.updatedAt ?? 0) + 1, (newest.get(r.id) ?? 0) + 1)
      const base = d.takeover ? undefined : seen.get(r.id) ?? meta[r.id]?.rev ?? (meta[r.id] ? undefined : 0)
      return { id: opaqueId(d.keys, r.id), blob: encrypt(d.keys, r), ...(base === undefined ? {} : { base }) }
    })
    const res = (await d.transport.push(items)) || {}
    const refused = new Set(res.refused), stale = new Set(res.conflicts)
    records.forEach((r, i) => {
      const { id } = items[i]!
      if (refused.has(id)) { tooBig++; return }
      if (stale.has(id)) { conflicts++; return } // written elsewhere meanwhile: the next pass pulls and merges it
      meta[r.id] = { ...entry(r), ...(res.revs?.[id] === undefined ? {} : { rev: res.revs[id] }) }
      delete pending[r.id]
    })
  }
  for (const r of winners) if (!merged.has(r.id)) delete pending[r.id]
  return { pulled: pulled.records.length, applied: winners.length + copies.length, pushed: records.length - tooBig - conflicts, conflicts, undecryptable, tooBig, blocked, epoch: pulled.epoch, state, rev: pulled.rev, meta }
}
