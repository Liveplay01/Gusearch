// The part of a logins file that is not cookies: many sites keep their token in localStorage or IndexedDB.
// Both live as folders in the partition. They are read as files and swapped in at the next start, before Chromium opens them.
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

/** Path inside the partition folder -> base64. */
export type StorageFiles = Record<string, string>

const LOCAL = 'Local Storage'
const IDB = 'IndexedDB'
const STAGING = 'login-import'
const ALLOWED = /^(Local Storage\/leveldb\/[\w.-]+|IndexedDB\/https?_[\w.-]+\.indexeddb\.(leveldb|blob)(\/[\w.-]+)+)$/
const PARTITION = /^(main|space-[\w-]+)$/
const MB = 1024 * 1024

/** A file from elsewhere must not be able to write anywhere but into these two folders. */
export const safePath = (p: string): boolean => ALLOWED.test(p) && !p.split('/').some((s) => /^\.+$/.test(s))

const list = (dir: string): string[] => { try { return readdirSync(dir) } catch { return [] } }
/** Every file below root/rel, as slash paths relative to root. */
function walk(root: string, rel: string): string[] {
  return list(join(root, rel)).flatMap((name) => {
    const child = `${rel}/${name}`
    try { return statSync(join(root, child)).isDirectory() ? walk(root, child) : [child] } catch { return [] }
  })
}
const sizeOf = (root: string, files: string[]): number => files.reduce((n, f) => { try { return n + statSync(join(root, f)).size } catch { return n } }, 0)

/** A site whose database is larger than maxOrigin is offline data rather than a login and stays behind; so does anything past the total budget. */
export function readStorage(partition: string, budget = 200 * MB, maxOrigin = 20 * MB): { files: StorageFiles; skipped: number } {
  const files: StorageFiles = {}
  let left = budget
  let skipped = 0
  const take = (group: string[], max: number): void => {
    const size = sizeOf(partition, group)
    if (size > max || size > left) { skipped++; return }
    try {
      const read = group.filter(safePath).map((f) => [f, readFileSync(join(partition, f)).toString('base64')] as const)
      for (const [f, body] of read) files[f] = body
      left -= size
    } catch { skipped++ } // Chromium was just rewriting it
  }
  take(walk(partition, `${LOCAL}/leveldb`).filter((f) => !/\/(LOCK|LOG|LOG\.old)$/.test(f)), budget)
  const origins = new Map<string, string[]>()
  for (const dir of list(join(partition, IDB))) {
    const origin = /^(https?_.+)\.indexeddb\.(leveldb|blob)$/.exec(dir)?.[1]
    if (!origin) continue
    origins.set(origin, [...(origins.get(origin) ?? []), ...walk(partition, `${IDB}/${dir}`).filter((f) => !/\/(LOCK|LOG|LOG\.old)$/.test(f))])
  }
  const smallFirst = [...origins.values()].sort((a, b) => sizeOf(partition, a) - sizeOf(partition, b))
  for (const group of smallFirst) take(group, maxOrigin)
  return { files, skipped }
}

/** Writes the files next to the profile; applyStaged puts them in place at the next start. Returns how many partitions are waiting. */
export function stageStorage(userData: string, parts: { partition: string; files: StorageFiles }[]): number {
  const root = join(userData, STAGING)
  rmSync(root, { recursive: true, force: true })
  const staged: string[] = []
  for (const { partition, files } of parts) {
    if (!PARTITION.test(partition) || staged.includes(partition)) continue
    const names = Object.keys(files).filter((f) => safePath(f) && typeof files[f] === 'string')
    if (!names.length) continue
    for (const f of names) {
      const to = join(root, partition, f)
      mkdirSync(dirname(to), { recursive: true })
      writeFileSync(to, Buffer.from(files[f]!, 'base64'))
    }
    staged.push(partition)
  }
  if (staged.length) writeFileSync(join(root, 'ready.json'), JSON.stringify(staged))
  return staged.length
}

/** Call before any session exists. localStorage is one database and is replaced as a whole (the old one stays as "Local Storage.bak"); IndexedDB per site. */
export function applyStaged(userData: string): void {
  const root = join(userData, STAGING)
  if (!existsSync(root)) return
  try {
    if (existsSync(join(root, 'ready.json'))) {
      for (const partition of JSON.parse(readFileSync(join(root, 'ready.json'), 'utf8')) as string[]) {
        if (!PARTITION.test(partition)) continue
        const from = join(root, partition)
        const to = join(userData, 'Partitions', partition)
        mkdirSync(join(to, IDB), { recursive: true })
        if (existsSync(join(from, LOCAL))) {
          rmSync(join(to, `${LOCAL}.bak`), { recursive: true, force: true })
          if (existsSync(join(to, LOCAL))) renameSync(join(to, LOCAL), join(to, `${LOCAL}.bak`))
          renameSync(join(from, LOCAL), join(to, LOCAL))
        }
        const dirs = list(join(from, IDB))
        for (const origin of new Set(dirs.map((d) => d.replace(/\.(leveldb|blob)$/, '')))) {
          for (const kind of ['leveldb', 'blob']) rmSync(join(to, IDB, `${origin}.${kind}`), { recursive: true, force: true })
        }
        for (const d of dirs) renameSync(join(from, IDB, d), join(to, IDB, d))
      }
    }
  } catch (e) { console.warn('login import:', e) }
  rmSync(root, { recursive: true, force: true }) // tokens do not stay lying around, and a broken import is not retried at every start
}
