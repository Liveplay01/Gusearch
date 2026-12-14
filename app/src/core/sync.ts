// Sync model: records, local change detection, merge rules, and one sync pass. Pure over a Transport interface.
// Rules (from the Search reference): latest wins per record, pull before push, never mass-delete, unknown fields pass through,
// no echo of our own writes, and only bookmarks, spaces, pins, saved sessions, notes and the settings of syncsettings.ts ever sync (no history, no passwords,
// nothing from private tabs). Each group can be switched off per device: it is then neither sent nor taken, and nothing is deleted for it.
// A note changed on two devices keeps both texts: the version that loses becomes a second note.
import { decrypt, encrypt, opaqueId, type Keys } from './crypto.ts'
import { parseWorkspace, type Pin, type Space } from './spaces.ts'
import type { Bookmark } from './history.ts'
import { parseSnapshots, type Snapshot } from './snapshots.ts'
import { cleanNote, type Note } from './notes.ts'
import { acceptable, settingGroup, type SyncGroup } from './syncsettings.ts'

type ContentKind = 'bookmark' | 'space' | 'pin' | 'snapshot' | 'note'
export type RecordKind = ContentKind | 'setting'
const GROUP_OF: Record<ContentKind, SyncGroup> = { bookmark: 'bookmarks', space: 'spaces', pin: 'spaces', snapshot: 'sessions', note: 'notes' }

/** The switch a record id belongs to. */
export function groupOf(id: string): SyncGroup | undefined {
  const i = id.indexOf(':')
  const kind = id.slice(0, i) as RecordKind
  return kind === 'setting' ? settingGroup(id.slice(i + 1)) : GROUP_OF[kind]
}
export type SyncRecord = { id: string; kind: RecordKind; updatedAt: number; device: string; deleted?: boolean; data?: Record<string, unknown> }
export type Meta = Record<string, { updatedAt: number; device: string; hash: string; deleted?: boolean }>
export type LocalState = { bookmarks: Bookmark[]; spaces: Space[]; pins: Pin[]; snapshots?: Snapshot[]; notes?: Note[]; settings?: Record<string, unknown> } // sessions and notes sync too; a state without them keeps working

export interface Transport {
  pull(since: number): Promise<{ records: { id: string; rev: number; blob: string }[]; rev: number }>
  push(items: { id: string; blob: string }[]): Promise<void>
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
  return m
}

const MASS_DELETE_MIN = 4

// Compares the current state with what we last synced. A kind that loses more than half of its records at once
// (and at least four) is treated as an accident: no tombstones are written for it.
export function localChanges(cur: Current, meta: Meta, now: number, device: string, allowMass: RecordKind[] = [], groups?: readonly SyncGroup[]): { records: SyncRecord[]; blocked: ContentKind[] } {
  const records: SyncRecord[] = []
  for (const [id, { kind, data }] of cur) {
    const m = meta[id]
    // An empty list that never synced is not news: it must not wipe the list of a device that joins.
    if (!m && kind === 'setting' && typeof data.v === 'object' && !Object.keys(data.v as object).length) continue
    if (!m || m.deleted || m.hash !== stable(data)) records.push({ id, kind, updatedAt: now, device, data })
  }
  const kinds: ContentKind[] = ['bookmark', 'space', 'pin', 'snapshot', 'note'] // settings are never deleted
  const blocked: ContentKind[] = []
  for (const kind of kinds) {
    if (groups && !groups.includes(GROUP_OF[kind])) continue
    const known = Object.entries(meta).filter(([id, m]) => id.startsWith(kind + ':') && !m.deleted)
    const gone = known.filter(([id]) => !cur.has(id))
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
  const settings = Object.fromEntries([...cur].filter(([, x]) => x.kind === 'setting').map(([id, x]) => [id.slice('setting:'.length), x.data.v]))
  return { settings, bookmarks: pick('bookmark').filter((b) => typeof b.u === 'string') as unknown as Bookmark[], spaces: ws.spaces, pins: ws.pins, snapshots, notes: [...notes, ...(s.notes ?? []).filter((n) => n.local)] }
}

export type SyncResult = { pulled: number; applied: number; pushed: number; undecryptable: number; blocked: ContentKind[] }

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
  // A setting that never synced here is not a local edit: on joining, the server's state wins over this device's defaults.
  const dirty = new Set(localChanges(here, meta, d.now, d.device, allowMass, d.groups).records.filter((r) => r.kind !== 'setting' || meta[r.id]).map((r) => r.id))
  const copies: SyncRecord[] = []
  const pulled = await d.transport.pull(restore.length ? 0 : d.rev)
  const accepted: SyncRecord[] = []
  let undecryptable = 0
  for (const item of pulled.records) {
    let r: SyncRecord
    try { r = decrypt<SyncRecord>(d.keys, item.blob) } catch { undecryptable++; continue }
    if (typeof r?.id !== 'string' || opaqueId(d.keys, r.id) !== item.id) { undecryptable++; continue } // record id must match its opaque id
    if (!on(r.id)) continue
    if (r.kind === 'setting' && !acceptable(r.id.slice('setting:'.length), r.data?.v)) {
      // Not for this version: keep our value and do not push it back over the newer one.
      meta[r.id] = { updatedAt: r.updatedAt, device: r.device, hash: stable(here.get(r.id)?.data) }
      continue
    }
    if (shouldAccept(r, meta) && !dirty.has(r.id)) accepted.push(r)
    else if (r.kind === 'note' && dirty.has(r.id) && r.data && !r.deleted && stable(r.data) !== meta[r.id]?.hash) {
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
    meta[r.id] = { updatedAt: r.updatedAt, device: r.device, deleted: r.deleted, hash: r.deleted ? '' : stable(applied.get(r.id)?.data ?? r.data) }
  }
  const { records, blocked } = localChanges(applied, meta, d.now, d.device, allowMass, d.groups)
  if (records.length) {
    await d.transport.push(records.map((r) => ({ id: opaqueId(d.keys, r.id), blob: encrypt(d.keys, r) })))
    for (const r of records) meta[r.id] = { updatedAt: r.updatedAt, device: r.device, deleted: r.deleted, hash: r.deleted ? '' : stable(r.data) }
  }
  return { pulled: pulled.records.length, applied: winners.length + copies.length, pushed: records.length, undecryptable, blocked, state, rev: pulled.rev, meta }
}
