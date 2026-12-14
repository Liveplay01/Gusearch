// The parts of a sync pass that live in other places than config.toml and the lists main holds in memory:
// history, saved logins, profile files and installed extensions. Only what a pass changed is written back.
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { safeStorage } from 'electron'
import { dropLogin, neverFor, parseVault, putLogin } from '../core/passwords.ts'
import type { LocalState, SyncLogin } from '../core/sync.ts'
import { fileGroup, SYNC_FILES, type SyncGroup } from '../core/syncsettings.ts'
import type { Data } from './data.ts'
import type { Extensions } from './extensions.ts'

export type FileHost = {
  data: () => Data
  ext: () => Extensions
  /** Profile files were replaced: read them into memory again. */
  filesChanged: (names: string[]) => void
  extensionsChanged: () => void
}

const LISTS = ['config.toml', 'history.jsonl', 'bookmarks.json', 'workspace.json', 'notes.json', 'snapshots.json', 'passwords.json']
/** A change to this file or folder of the profile is worth a sync pass. */
export const isSynced = (name: string): boolean => LISTS.includes(name) || /^extensions(-off)?([\\/]|$)/.test(name) || !!fileGroup(name)

const EXT_ID = /^[a-p]{32}$/
const PENDING = 'ext-pending.json' // wanted here but not installed yet (offline, store refused): not the same as removed
const MAX_FILE = 4_000_000
const isBinary = (name: string): boolean => name.endsWith('.jpg')

const pending = (d: Data): Record<string, boolean> => {
  try { return JSON.parse(d.read(PENDING) ?? '{}') as Record<string, boolean> } catch { return {} }
}
const ids = (d: Data, dir: string): string[] => { try { return readdirSync(d.path(dir)).filter((id) => EXT_ID.test(id)) } catch { return [] } }

// Read from the folders, not from the loaded list: that one is still empty right after the start.
function installed(d: Data): Record<string, boolean> {
  return Object.fromEntries([...ids(d, 'extensions-off').map((id) => [id, false] as const), ...ids(d, 'extensions').map((id) => [id, true] as const)])
}

function fileNames(d: Data): string[] {
  const own = ['blocks', 'themes'].flatMap((dir) => { try { return readdirSync(d.path(dir)).map((f) => `${dir}/${f}`) } catch { return [] } })
  return [...Object.keys(SYNC_FILES), ...own].filter((n) => fileGroup(n))
}

const fileText = (d: Data, name: string): string | undefined => {
  try { return readFileSync(d.path(name)).toString(isBinary(name) ? 'base64' : 'utf8') } catch { return undefined }
}

export async function readParts(h: FileHost, groups: readonly SyncGroup[]): Promise<Partial<LocalState>> {
  const d = h.data()
  const out: Partial<LocalState> = {}
  const keep: string[] = []
  if (groups.includes('history')) out.history = d.history.all().map((v) => ({ ...v })) // copies: a visit's title changes in place
  if (groups.includes('passwords')) {
    const vault = parseVault(d.read('passwords.json'))
    const logins: SyncLogin[] = vault.never.map((origin) => ({ origin, never: true }))
    for (const l of vault.logins) {
      try { logins.push({ origin: l.origin, user: l.user, password: (await safeStorage.decryptStringAsync(Buffer.from(l.secret, 'base64'))).result }) } catch { keep.push(`password:${l.origin}\n${l.user}`) }
    }
    out.passwords = logins
  }
  if (groups.includes('extensions')) {
    out.exts = { ...pending(d), ...installed(d) }
    void installPending(h)
  }
  out.files = {}
  for (const name of fileNames(d)) {
    if (!groups.includes(fileGroup(name)!)) continue
    const text = fileText(d, name)
    if (text === undefined) continue
    if (text.length > MAX_FILE) keep.push(`file:${name}`)
    else out.files[name] = text
  }
  return { ...out, keep }
}

export async function writeParts(h: FileHost, after: LocalState, before: LocalState): Promise<void> {
  const d = h.data()
  writeHistory(d, after, before)
  await writeLogins(d, after, before)
  writeFiles(h, after, before)
  await writeExtensions(h, after, before)
}

function writeHistory(d: Data, after: LocalState, before: LocalState): void {
  if (!before.history || !after.history) return
  const old = new Map(before.history.map((v) => [v.u, v]))
  const next = new Set(after.history.map((v) => v.u))
  let changed = false
  for (const v of after.history) {
    const o = old.get(v.u)
    if (o && o.ts === v.ts && o.n === v.n && o.t === v.t) continue
    d.history.load([{ ...v }])
    changed = true
  }
  // Removed elsewhere, and not visited again here since the pass started.
  for (const [u, o] of old) if (!next.has(u) && d.history.get(u)?.ts === o.ts) { d.history.remove(u); changed = true }
  if (changed) d.saveHistory()
}

const loginKey = (l: SyncLogin): string => (l.never ? `never ${l.origin}` : `${l.origin}\n${l.user}`)

async function writeLogins(d: Data, after: LocalState, before: LocalState): Promise<void> {
  if (!before.passwords || !after.passwords) return
  const old = new Map(before.passwords.map((l) => [loginKey(l), l]))
  const next = new Set(after.passwords.map(loginKey))
  const put: { origin: string; user: string; secret: string }[] = []
  for (const l of after.passwords) {
    if (l.never || old.get(loginKey(l))?.password === l.password) continue
    put.push({ origin: l.origin, user: l.user!, secret: (await safeStorage.encryptStringAsync(l.password!)).toString('base64') })
  }
  const added = after.passwords.filter((l) => l.never && !old.has(loginKey(l)))
  const gone = [...old].filter(([k]) => !next.has(k)).map(([, l]) => l)
  if (!put.length && !added.length && !gone.length) return
  // Read again after the encrypting: a login saved meanwhile stays.
  let vault = parseVault(d.read('passwords.json'))
  for (const l of put) vault = putLogin(vault, l)
  for (const l of added) vault = neverFor(vault, l.origin)
  for (const l of gone) vault = l.never ? { ...vault, never: vault.never.filter((o) => o !== l.origin) } : dropLogin(vault, l.origin, l.user!)
  d.write('passwords.json', JSON.stringify(vault, null, 1))
}

function writeFiles(h: FileHost, after: LocalState, before: LocalState): void {
  const d = h.data()
  const old = before.files ?? {}, next = after.files ?? {}
  const changed: string[] = []
  for (const name of new Set([...Object.keys(old), ...Object.keys(next)])) {
    if (!fileGroup(name) || old[name] === next[name] || fileText(d, name) !== old[name]) continue // edited meanwhile: the local file stays
    const path = d.path(name)
    if (existsSync(path)) { // whatever sync replaces or removes can be fetched back from here
      const backup = d.path(join('sync-backup', name))
      mkdirSync(dirname(backup), { recursive: true })
      copyFileSync(path, backup)
    }
    if (next[name] === undefined) rmSync(path, { force: true })
    else {
      mkdirSync(dirname(path), { recursive: true })
      writeFileSync(path, Buffer.from(next[name], isBinary(name) ? 'base64' : 'utf8'))
    }
    changed.push(name)
  }
  if (changed.length) h.filesChanged(changed)
}

async function writeExtensions(h: FileHost, after: LocalState, before: LocalState): Promise<void> {
  if (!before.exts || !after.exts) return
  const d = h.data()
  const want = pending(d)
  const here = installed(d)
  let changed = false
  for (const [id, on] of Object.entries(after.exts)) {
    if (before.exts[id] === on) continue
    if (!(id in here)) want[id] = on
    else if (here[id] !== on) { await h.ext().setEnabled(id, on); changed = true }
  }
  for (const id of Object.keys(before.exts)) {
    if (id in after.exts) continue
    delete want[id]
    if (id in here) { await h.ext().remove(id); changed = true }
  }
  d.write(PENDING, JSON.stringify(want))
  if (changed) h.extensionsChanged()
  void installPending(h) // from the Web Store, without holding up the pass
}

let installing = false
async function installPending(h: FileHost): Promise<void> {
  if (installing) return
  installing = true
  try {
    const d = h.data()
    for (const [id, on] of Object.entries(pending(d))) {
      if (!EXT_ID.test(id)) continue
      if (!(id in installed(d))) {
        if (!(await h.ext().install(id)).ok) continue // stays pending: the next pass tries again
        if (!on) await h.ext().setEnabled(id, false)
      }
      const rest = pending(d)
      delete rest[id]
      d.write(PENDING, JSON.stringify(rest))
      h.extensionsChanged()
    }
  } catch (e) { console.error('sync extensions:', e) } finally { installing = false }
}
