// Sync model: records, local change detection, merge rules, and one sync pass. Pure over a Transport interface.
// Rules (from the Search reference): latest wins per record, pull before push, never mass-delete, unknown fields pass through,
// no echo of our own writes. What syncs: the groups of syncsettings.ts (never anything from private tabs). Each group can be switched off per device: it is then neither sent nor taken, and nothing is deleted for it.
// A note changed on two devices keeps both texts: the version that loses becomes a second note.
import { decrypt, encrypt, opaqueId, type Keys } from './crypto.ts'
import { parseWorkspace, type Pin, type Space } from './spaces.ts'
import type { Bookmark, Visit } from './history.ts'
import { loginOrigin } from './passwords.ts'
import { parseSnapshots, type Snapshot } from './snapshots.ts'
import { cleanNote, type Note } from './notes.ts'
import { acceptable, fileGroup, settingGroup, type SyncGroup } from './syncsettings.ts'

type ContentKind = 'bookmark' | 'space' | 'pin' | 'snapshot' | 'note' | 'history' | 'password' | 'ext' | 'file'
export type RecordKind = ContentKind | 'setting'
const GROUP_OF: Record<Exclude<ContentKind, 'file'>, SyncGroup> = { bookmark: 'bookmarks', space: 'spaces', pin: 'spaces', snapshot: 'sessions', note: 'notes', history: 'history', password: 'passwords', ext: 'extensions' }
/** A saved login, or (never: true) a site that must not be asked about. The password is plain only inside the encrypted record. */
export type SyncLogin = { origin: string; user?: string; password?: string; never?: boolean }

/** The switch a record id belongs to. */
export function groupOf(id: string): SyncGroup | undefined {
  const i = id.indexOf(':')
  const kind = id.slice(0, i) as RecordKind
  return kind === 'setting' ? settingGroup(id.slice(i + 1)) : kind === 'file' ? fileGroup(id.slice(i + 1)) : GROUP_OF[kind]
}
export type SyncRecord = { id: string; kind: RecordKind; updatedAt: number; device: string; deleted?: boolean; data?: Record<string, unknown> }
export type Meta = Record<string, { updatedAt: number; device: string; hash: string; deleted?: boolean }>
export type LocalState = { bookmarks: Bookmark[]; spaces: Space[]; pins: Pin[]; snapshots?: Snapshot[]; notes?: Note[]; settings?: Record<string, unknown>
  history?: Visit[]; passwords?: SyncLogin[]; exts?: Record<string, boolean>; files?: Record<string, string>
  keep?: string[] // records that exist here but cannot be read right now: never taken as deleted
}

export interface Transport {
  pull(since: number): Promise<{ records: { id: string; rev: number; blob: string }[]; rev: number }>
  push(items: { id: string; blob: string }[]): Promise<void | string[]> // ids the server refused as too large
  wipe(): Promise<void>
}

const stable = (v: unknown): string =>
  JSON.stringify(v, (_k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x))

type Current = Map<string, { kind: RecordKind; data: Record<string, unknown> }>

export function toRecords(s: LocalState): Current {
  const m: Current = new Map()
  for (const b of s.bookmarks) m.set(`bookmark:${b.u}`, { kind: 'bookmark', data: { ...b } })
  for (const sp of s.spaces) m.set(`space:${sp.id}`, { kind: 'space', data: { ...sp } })
  for (const p of s.pins) m.set(`pin:${p.id}`, { kind: 'pin', data: { ...p } })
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
const SERVER_FIRST: RecordKind[] = ['setting', 'file', 'ext']

/** Trust boundary for the kinds that end up in files, the password store or the extension installer. */
function usable(r: SyncRecord): boolean {
  if (r.deleted) return true
  const d = r.data ?? {}
  const rest = r.id.slice(r.id.indexOf(':') + 1)
  if (r.kind === 'setting') return acceptable(rest, d.v)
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
  const ws = parseWorkspace({ spaces: pick('space'), pins: pick('pin') })
  const snapshots = parseSnapshots(pick('snapshot')).sort((a, b) => b.ts - a.ts)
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

export type SyncResult = { pulled: number; applied: number; pushed: number; undecryptable: number; tooBig: number; blocked: ContentKind[] }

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
}

// One pass: pull, merge, apply, then push what changed locally. Returns the new state, cursor and meta; the caller persists them.
export async function syncOnce(d: SyncDeps): Promise<SyncResult & { state: LocalState; rev: number; meta: Meta }> {
  const meta: Meta = { ...d.meta }
  const restore = (d.force ?? []).filter((f) => f.action === 'restore').map((f) => f.kind)
  for (const id of Object.keys(meta)) if (restore.some((k) => id.startsWith(k + ':'))) delete meta[id] // forget them, so the server copies are accepted again
  const allowMass = (d.force ?? []).filter((f) => f.action === 'delete').map((f) => f.kind)
  // A local edit that is not synced yet counts as made now. Remote versions of the same record lose against it.
  const on = (id: string) => { const g = groupOf(id); return !d.groups || (!!g && d.groups.includes(g)) }
  const mine = (s: LocalState): Current => new Map([...toRecords(s)].filter(([id]) => on(id)))
  const here = mine(d.state)
  const hash = (s: string) => opaqueId(d.keys, s) // keyed, so sync.json holds no guessable hash of a password
  if (d.takeover) for (const id of here.keys()) meta[id] = { updatedAt: 0, device: '', hash: '' }
  // A setting that never synced here is not a local edit: on joining, the server's state wins over this device's defaults.
  const dirty = new Set(localChanges(here, meta, d.now, d.device, allowMass, d.groups, hash, d.state.keep).records.filter((r) => !SERVER_FIRST.includes(r.kind) || meta[r.id]).map((r) => r.id))
  const copies: SyncRecord[] = []
  const pulled = await d.transport.pull(restore.length ? 0 : d.rev)
  const accepted: SyncRecord[] = []
  let undecryptable = 0
  for (const item of pulled.records) {
    let r: SyncRecord
    try { r = decrypt<SyncRecord>(d.keys, item.blob) } catch { undecryptable++; continue }
    if (typeof r?.id !== 'string' || opaqueId(d.keys, r.id) !== item.id) { undecryptable++; continue } // record id must match its opaque id
    if (!on(r.id)) continue
    if (!usable(r)) {
      // Not for this version: keep our value and do not push it back over the newer one.
      meta[r.id] = { updatedAt: r.updatedAt, device: r.device, hash: hash(stable(here.get(r.id)?.data) ?? '') }
      continue
    }
    if (shouldAccept(r, meta) && !dirty.has(r.id)) accepted.push(r)
    else if (r.kind === 'note' && dirty.has(r.id) && r.data && !r.deleted && hash(stable(r.data)) !== meta[r.id]?.hash && stable(r.data) !== meta[r.id]?.hash) {
      // Changed here and there: this device's text stays on the note, the other one becomes a copy.
      const own = here.get(r.id)?.data
      const id = `${String(r.data.id)}~${r.updatedAt.toString(36)}`
      if (r.data.text !== own?.text && !meta[`note:${id}`] && !here.has(`note:${id}`)) copies.push({ id: `note:${id}`, kind: 'note', updatedAt: d.now, device: d.device, data: { ...r.data, id } })
    }
  }
  // Several versions of one record in one pull: keep the winner.
  const best = new Map<string, SyncRecord>()
  for (const r of accepted) { const o = best.get(r.id); if (!o || shouldAccept(r, { [r.id]: { updatedAt: o.updatedAt, device: o.device, hash: '' } })) best.set(r.id, r) }
  const winners = [...best.values()]
  const state = applyRecords(d.state, [...winners, ...copies]) // copies are new here, so the push below sends them on
  const applied = mine(state)
  for (const r of winners) {
    meta[r.id] = { updatedAt: r.updatedAt, device: r.device, deleted: r.deleted, hash: r.deleted ? '' : hash(stable(applied.get(r.id)?.data ?? r.data)) }
  }
  const { records, blocked } = localChanges(applied, meta, d.now, d.device, allowMass, d.groups, hash, d.state.keep)
  let tooBig = 0
  if (records.length) {
    const refused = new Set((await d.transport.push(records.map((r) => ({ id: opaqueId(d.keys, r.id), blob: encrypt(d.keys, r) })))) || [])
    for (const r of records) {
      if (refused.has(opaqueId(d.keys, r.id))) { tooBig++; continue }
      meta[r.id] = { updatedAt: r.updatedAt, device: r.device, deleted: r.deleted, hash: r.deleted ? '' : hash(stable(r.data)) }
    }
  }
  return { pulled: pulled.records.length, applied: winners.length + copies.length, pushed: records.length - tooBig, undecryptable, tooBig, blocked, state, rev: pulled.rev, meta }
}
