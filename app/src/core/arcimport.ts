// Arc import: reads Arc's StorableSidebar.json and returns its spaces with pinned and open tabs. Pure; main finds and reads the file.
// Arc keeps spaces and items as arrays that alternate id strings and objects. A tab points to its parent (a folder or a container) by id.
import { addPin, addSpace, type Workspace } from './spaces.ts'
export type ArcSpace = { name: string; pinned: ArcPage[]; open: ArcPage[] }
export type ArcPage = { url: string; title: string }
export type ArcImportSummary = { spaces: number; pins: number; openTabs: number }

type Item = { id?: string; parentID?: string | null; title?: string | null; data?: { tab?: { savedURL?: string; savedTitle?: string } } }
type Raw = { id?: string; title?: string; containerIDs?: unknown[] }

const objects = <T>(a: unknown): T[] => (Array.isArray(a) ? a.filter((x): x is T => !!x && typeof x === 'object') : [])
const web = (u: unknown): u is string => typeof u === 'string' && /^https?:\/\//i.test(u)

/** Container id after the marker word in Arc's containerIDs list: ["pinned", "<id>", "unpinned", "<id>"]. */
const after = (ids: unknown[], marker: string): string | undefined => {
  const i = ids.indexOf(marker)
  return i >= 0 && typeof ids[i + 1] === 'string' ? (ids[i + 1] as string) : undefined
}

export function parseArcSidebar(text: string): ArcSpace[] {
  const root = JSON.parse(text) as { sidebar?: { containers?: unknown[] } }
  const containers = objects<{ spaces?: unknown; items?: unknown }>(root.sidebar?.containers)
  const rawSpaces = containers.flatMap((c) => objects<Raw>(c.spaces))
  const items = new Map<string, Item>()
  for (const c of containers) for (const it of objects<Item>(c.items)) if (typeof it.id === 'string') items.set(it.id, it)

  // Which container a tab ends up in, found by following parents up through folders.
  const rootOf = (it: Item): string | undefined => {
    let cur: Item | undefined = it
    for (let i = 0; i < 20 && cur; i++) {
      const p: string | null | undefined = cur.parentID
      if (!p) return undefined
      const up = items.get(p)
      if (!up) return p
      cur = up
    }
    return undefined
  }

  const out: ArcSpace[] = []
  for (const s of rawSpaces) {
    const ids = Array.isArray(s.containerIDs) ? s.containerIDs : []
    const pinnedId = after(ids, 'pinned')
    const openId = after(ids, 'unpinned')
    if (!pinnedId && !openId) continue
    const space: ArcSpace = { name: (typeof s.title === 'string' && s.title.trim()) || `Arc ${out.length + 1}`, pinned: [], open: [] }
    const seen = new Set<string>()
    for (const it of items.values()) {
      const url = it.data?.tab?.savedURL
      if (!web(url)) continue
      const r = rootOf(it)
      const list = r && r === pinnedId ? space.pinned : r && r === openId ? space.open : undefined
      if (!list || seen.has(`${r}|${url}`)) continue
      seen.add(`${r}|${url}`)
      list.push({ url, title: (it.title || it.data?.tab?.savedTitle || '').toString().slice(0, 120) })
    }
    if (space.pinned.length || space.open.length) out.push(space)
  }
  return out
}

export function summarizeArcImport(arc: ArcSpace[]): ArcImportSummary {
  return arc.reduce((sum, space) => ({
    spaces: sum.spaces + 1,
    pins: sum.pins + space.pinned.length,
    openTabs: sum.openTabs + space.open.length,
  }), { spaces: 0, pins: 0, openTabs: 0 })
}

/** Pins go into a space of the same name (created when missing); open tabs are returned for bookmark import, not reopened. Existing pins stay. */
export function applyArc(w: Workspace, arc: ArcSpace[]): { w: Workspace; spaces: number; pins: number; open: ArcPage[] } {
  let cur = w
  let spaces = 0
  let pins = 0
  const open: ArcPage[] = []
  for (const a of arc) {
    let sp = cur.spaces.find((s) => s.name.toLowerCase() === a.name.toLowerCase())
    if (!sp) {
      const r = addSpace(cur, a.name)
      if (!r) continue
      cur = r.w
      sp = cur.spaces.find((s) => s.id === r.id)!
      spaces++
    }
    for (const p of a.pinned) {
      const before = cur.pins.length
      const r = addPin(cur, sp.id, p.url, p.title)
      if (r) { cur = r.w; if (cur.pins.length > before) pins++ }
    }
    open.push(...a.open)
  }
  return { w: cur, spaces, pins, open }
}
