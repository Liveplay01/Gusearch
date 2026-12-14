// Import from browsers installed on this PC: bookmarks and history, read-only. Chrome-family browsers keep a JSON file and a SQLite
// "History"; Firefox and Zen keep one SQLite "places.sqlite". The running browser holds a lock, so we read a copy.
import { copyFileSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { parseChromeBookmarks, type Found } from '../core/importer.ts'
import type { Visit } from '../core/history.ts'
import type { Cookie } from '../core/cookiefile.ts'

export type Source = { id: string; name: string; kind: 'chromium' | 'firefox'; dir: string }
export type Imported = { bookmarks: Found[]; history: Visit[] }

const MAX_VISITS = 5000
const WEBKIT_EPOCH_MS = 11_644_473_600_000 // 1601-01-01 to 1970-01-01

/** Chrome stores microseconds since 1601. */
export const webkitToMs = (us: number): number => Math.floor(us / 1000) - WEBKIT_EPOCH_MS
/** Firefox stores microseconds since 1970. */
export const firefoxToMs = (us: number): number => Math.floor(us / 1000)

const CHROMIUM: [id: string, name: string, base: (e: NodeJS.ProcessEnv) => string | undefined][] = [
  ['chrome', 'Google Chrome', (e) => e.LOCALAPPDATA && join(e.LOCALAPPDATA, 'Google', 'Chrome', 'User Data')],
  ['edge', 'Microsoft Edge', (e) => e.LOCALAPPDATA && join(e.LOCALAPPDATA, 'Microsoft', 'Edge', 'User Data')],
  ['brave', 'Brave', (e) => e.LOCALAPPDATA && join(e.LOCALAPPDATA, 'BraveSoftware', 'Brave-Browser', 'User Data')],
  ['vivaldi', 'Vivaldi', (e) => e.LOCALAPPDATA && join(e.LOCALAPPDATA, 'Vivaldi', 'User Data')],
  ['helium', 'Helium', (e) => e.LOCALAPPDATA && join(e.LOCALAPPDATA, 'imput', 'Helium', 'User Data')],
]
const FIREFOX: [id: string, name: string, base: (e: NodeJS.ProcessEnv) => string | undefined][] = [
  ['firefox', 'Firefox', (e) => e.APPDATA && join(e.APPDATA, 'Mozilla', 'Firefox', 'Profiles')],
  ['zen', 'Zen', (e) => e.APPDATA && join(e.APPDATA, 'zen', 'Profiles')],
]

const mtime = (p: string): number => { try { return statSync(p).mtimeMs } catch { return 0 } }
const dirs = (p: string): string[] => { try { return readdirSync(p, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => join(p, d.name)) } catch { return [] } }

/** One entry per installed browser: the profile that was used most recently. */
export function detect(env: NodeJS.ProcessEnv = process.env): Source[] {
  const out: Source[] = []
  for (const [id, name, base] of CHROMIUM) {
    const b = base(env)
    if (!b || !existsSync(b)) continue
    const best = dirs(b).filter((d) => existsSync(join(d, 'History')) || existsSync(join(d, 'Bookmarks'))).sort((x, y) => mtime(join(y, 'History')) - mtime(join(x, 'History')))[0]
    if (best) out.push({ id, name, kind: 'chromium', dir: best })
  }
  const foxes: Source[] = []
  for (const [id, name, base] of FIREFOX) {
    const b = base(env)
    if (!b || !existsSync(b)) continue
    const best = dirs(b).filter((d) => existsSync(join(d, 'places.sqlite'))).sort((x, y) => mtime(join(y, 'places.sqlite')) - mtime(join(x, 'places.sqlite')))[0]
    if (best) foxes.push({ id, name, kind: 'firefox', dir: best })
  }
  // Newest first: an old, unused Firefox must not win over the Zen someone works in.
  return [...out, ...foxes.sort((x, y) => mtime(join(y.dir, 'places.sqlite')) - mtime(join(x.dir, 'places.sqlite')))]
}

/** Copies a database (and its write-ahead log) to a temp folder and queries the copy. Throws a readable message if the copy is locked. */
function query<T>(dir: string, file: string, sql: string): T[] {
  const tmp = mkdtempSync(join(tmpdir(), 'gus-imp-'))
  try {
    for (const ext of ['', '-wal']) {
      const src = join(dir, file + ext)
      if (!existsSync(src)) continue
      try { copyFileSync(src, join(tmp, file + ext)) } catch { throw new Error('Schließe den Browser und versuche es noch einmal') }
    }
    const db = new DatabaseSync(join(tmp, file), { readOnly: true })
    try { return db.prepare(sql).all() as T[] } finally { db.close() }
  } finally { rmSync(tmp, { recursive: true, force: true }) }
}

const web = (u: unknown): u is string => typeof u === 'string' && /^https?:\/\//i.test(u)

export function read(src: Source, now: number): Imported {
  const bookmarks: Found[] = []
  const history: Visit[] = []
  if (src.kind === 'chromium') {
    try { bookmarks.push(...parseChromeBookmarks(readFileSync(join(src.dir, 'Bookmarks'), 'utf8'), now)) } catch { /* no bookmarks file */ }
    if (existsSync(join(src.dir, 'History'))) {
      const rows = query<{ url: string; title: string; visit_count: number; last_visit_time: number }>(src.dir, 'History', `SELECT url, title, visit_count, CAST(last_visit_time AS REAL) AS last_visit_time FROM urls WHERE hidden = 0 ORDER BY last_visit_time DESC LIMIT ${MAX_VISITS}`)
      for (const r of rows) if (web(r.url)) history.push({ u: r.url, t: r.title ?? '', ts: webkitToMs(Number(r.last_visit_time)), n: Math.max(1, Number(r.visit_count)) })
    }
  } else {
    const folders = new Map(query<{ id: number; parent: number; title: string | null; guid: string }>(src.dir, 'places.sqlite', 'SELECT id, parent, title, guid FROM moz_bookmarks WHERE type = 2').map((r) => [Number(r.id), r]))
    // The toolbar itself is not a folder; the other roots get a name, tags are not bookmarks of their own.
    const roots: Record<string, string[]> = { toolbar_____: [], menu________: ['Lesezeichen-Menü'], unfiled_____: ['Weitere Lesezeichen'], mobile______: ['Mobile Lesezeichen'] }
    const pathOf = (id: number): string[] | null => {
      const path: string[] = []
      for (let f = folders.get(id), i = 0; f && i < 20; f = folders.get(Number(f.parent)), i++) {
        if (f.guid === 'tags________') return null
        const root = roots[f.guid]
        if (root) return [...root, ...path]
        if (f.title) path.unshift(f.title)
      }
      return path
    }
    const bm = query<{ url: string; title: string | null; parent: number }>(src.dir, 'places.sqlite', `SELECT p.url AS url, b.title AS title, b.parent AS parent FROM moz_bookmarks b JOIN moz_places p ON p.id = b.fk WHERE b.type = 1 AND p.url LIKE 'http%' ORDER BY b.parent, b.position`)
    for (const r of bm) {
      const f = pathOf(Number(r.parent))
      if (f && web(r.url)) bookmarks.push({ u: r.url, t: r.title ?? '', ts: now, ...(f.length ? { f } : {}) })
    }
    const rows = query<{ url: string; title: string | null; visit_count: number; last_visit_date: number }>(src.dir, 'places.sqlite', `SELECT url, title, visit_count, last_visit_date FROM moz_places WHERE visit_count > 0 AND last_visit_date IS NOT NULL AND hidden = 0 ORDER BY last_visit_date DESC LIMIT ${MAX_VISITS}`)
    for (const r of rows) if (web(r.url)) history.push({ u: r.url, t: r.title ?? '', ts: firefoxToMs(Number(r.last_visit_date)), n: Math.max(1, Number(r.visit_count)) })
  }
  return { bookmarks, history: history.filter((v) => v.ts > 0 && v.ts <= now + 86_400_000) }
}

// Parts Chrome ships with itself; they are in the folder but nobody chose them.
const BUILT_IN = new Set(['nmmhkkegccagdldgiimedpiccmgmieda', 'ghbmnnjooekpmoecnnnilnnbdlolhkhi'])

const json = (p: string): Record<string, unknown> | null => { try { return JSON.parse(readFileSync(p, 'utf8').replace(/^\uFEFF/, '')) } catch { return null } }

/** The extensions of a Chrome-family profile that Gusearch can run (Manifest V3, no themes). Only ids and names are read. */
export function extensionsOf(src: Source): { id: string; name: string }[] {
  if (src.kind !== 'chromium') return []
  return dirs(join(src.dir, 'Extensions')).flatMap((folder) => {
    const id = basename(folder)
    const version = dirs(folder).sort().at(-1)
    const m = version ? json(join(version, 'manifest.json')) : null
    if (!/^[a-p]{32}$/.test(id) || BUILT_IN.has(id) || !m || m.manifest_version !== 3 || m.theme) return []
    let name = typeof m.name === 'string' ? m.name : id
    const key = /^__MSG_(.+)__$/.exec(name)?.[1]
    if (key) {
      const messages = json(join(version!, '_locales', String(m.default_locale ?? 'en'), 'messages.json')) as Record<string, { message?: string }> | null
      name = Object.entries(messages ?? {}).find(([k]) => k.toLowerCase() === key.toLowerCase())?.[1].message ?? id
    }
    return [{ id, name: name.slice(0, 60) }]
  })
}

/** Firefox and Zen only: Chrome-family browsers bind their cookie encryption to their own program. Container and partitioned cookies stay behind. */
export function readCookies(src: Source): Cookie[] {
  type Row = { host: string; name: string; value: string; path: string; expiry: number; isSecure: number; isHttpOnly: number; sameSite: number }
  const rows = query<Row>(src.dir, 'cookies.sqlite', "SELECT host, name, value, path, expiry, isSecure, isHttpOnly, sameSite FROM moz_cookies WHERE originAttributes = ''")
  return rows.map((r) => {
    const same = r.sameSite === 2 ? 'strict' : r.sameSite === 1 ? 'lax' : r.sameSite === 0 && r.isSecure ? 'no_restriction' : undefined
    const expiry = Number(r.expiry)
    return { domain: r.host, name: r.name, value: r.value, path: r.path, secure: !!r.isSecure, httpOnly: !!r.isHttpOnly, ...(same && { sameSite: same }), expirationDate: expiry > 1e11 ? Math.floor(expiry / 1000) : expiry } // Firefox 142 moved from seconds to milliseconds
  })
}
