// Pinned tabs and their folders. A folder is a path on its pins (`folder`), so it lives, syncs and vanishes with them. Pure.
import { cleanLook, MAX_ESSENTIALS, nextId, type FolderLook, type Pin, type Workspace } from './spaces.ts'

export const MAX_FOLDER_DEPTH = 6
export const MAX_FOLDER_NAME = 60

export const cleanFolderName = (n: string): string => n.trim().replace(/\s+/g, ' ').slice(0, MAX_FOLDER_NAME)
export const cleanFolder = (path: unknown): string[] =>
  Array.isArray(path) ? path.flatMap((n) => (typeof n === 'string' && cleanFolderName(n) ? [cleanFolderName(n)] : [])).slice(0, MAX_FOLDER_DEPTH) : []

// Has the pin's tab left the pinned page? Scheme, "www.", a trailing slash and the part after # do not count: redirects and apps change those on their own.
const pageKey = (u: string): string => { try { const x = new URL(u); return x.host.replace(/^www\./, '') + x.pathname.replace(/\/+$/, '') + x.search } catch { return u } }
export const awayFromPin = (url: string, pinned: string): boolean => /^https?:/i.test(url) && pageKey(url) !== pageKey(pinned)

export const isUnder = (folder: string[] | undefined, path: string[]): boolean => path.every((n, i) => folder?.[i] === n)
const sameFolder = (a: string[], b: string[]): boolean => a.length === b.length && isUnder(a, b)
const inFolder = (p: Pin, spaceId: string, path: string[]): boolean => !p.essential && p.spaceId === spaceId && isUnder(p.folder, path)

// `looks` runs along the folder path (looks[i] belongs to folder[i]), so a folder's symbol and colour move, sync and vanish with its pins.
const looksOf = (p: Pin): FolderLook[] => (p.folder ?? []).map((_, i) => p.looks?.[i] ?? {})

export function folderLook(pins: Pin[], spaceId: string, path: string[]): FolderLook {
  for (const p of pins) {
    const look = inFolder(p, spaceId, path) ? p.looks?.[path.length - 1] : undefined
    if (look?.icon || look?.color) return look
  }
  return {}
}
const pathLooks = (pins: Pin[], spaceId: string, path: string[]): FolderLook[] => path.map((_, i) => folderLook(pins, spaceId, path.slice(0, i + 1)))

function withFolder(p: Pin, folder: string[], looks: FolderLook[] = []): Pin {
  const { folder: _old, looks: _looks, ...rest } = p
  if (!folder.length) return rest
  const kept = looks.slice(0, Math.min(folder.length, MAX_FOLDER_DEPTH))
  return { ...rest, folder: folder.slice(0, MAX_FOLDER_DEPTH), ...(kept.some((l) => l.icon || l.color) ? { looks: kept } : {}) }
}

export function setFolderLook(w: Workspace, spaceId: string, path: string[], look: FolderLook): Workspace {
  if (!path.length) return w
  const next = cleanLook(look)
  return { ...w, pins: w.pins.map((p) => (inFolder(p, spaceId, path) ? withFolder(p, p.folder!, looksOf(p).map((l, i) => (i === path.length - 1 ? next : l))) : p)) }
}

export type PinNode = { pin: Pin } | { name: string; path: string[]; items: PinNode[] }

/** The pins of one space as the list shows them: a folder sits where its first pin is. */
export function pinTree(pins: Pin[]): PinNode[] {
  const root: PinNode[] = []
  const folders = new Map<string, PinNode[]>([['[]', root]])
  for (const pin of pins) {
    let items = root
    const path = pin.folder ?? []
    for (let i = 1; i <= path.length; i++) {
      const sub = path.slice(0, i), key = JSON.stringify(sub)
      let next = folders.get(key)
      if (!next) { next = []; folders.set(key, next); items.push({ name: path[i - 1]!, path: sub, items: next }) }
      items = next
    }
    items.push({ pin })
  }
  return root
}

export const folderPins = (w: Workspace, spaceId: string, path: string[]): Pin[] => w.pins.filter((p) => inFolder(p, spaceId, path))

/** Every folder of a space, parents before their children. */
export function folderPaths(w: Workspace, spaceId: string): string[][] {
  const out: string[][] = []
  const walk = (nodes: PinNode[]): void => { for (const n of nodes) if (!('pin' in n)) { out.push(n.path); walk(n.items) } }
  walk(pinTree(w.pins.filter((p) => !p.essential && p.spaceId === spaceId)))
  return out
}

export function freeFolderName(w: Workspace, spaceId: string, parent: string[], base = 'Ordner'): string {
  const taken = new Set(folderPaths(w, spaceId).filter((p) => p.length === parent.length + 1 && isUnder(p, parent)).map((p) => p[parent.length]))
  const name = cleanFolderName(base) || 'Ordner'
  for (let i = 1; ; i++) { const n = i === 1 ? name : `${name} ${i}`; if (!taken.has(n)) return n }
}

// Puts `moved` in front of the pin `before`, else behind the last pin of the target folder, else at the end.
function insert(pins: Pin[], moved: Pin[], spaceId: string, folder: string[], before?: string): Pin[] {
  let at = before === undefined ? -1 : pins.findIndex((p) => p.id === before)
  if (at < 0) {
    for (let i = pins.length - 1; i >= 0 && at < 0; i--) if (folder.length && inFolder(pins[i]!, spaceId, folder)) at = i + 1
    if (at < 0) at = pins.length
  }
  return [...pins.slice(0, at), ...moved, ...pins.slice(at)]
}

export type PinPlace = { essential?: boolean; spaceId: string; folder?: string[]; before?: string }

/** Moves a pin: to another place in the list, into a folder or space, to the essentials and back. Null: unknown, or the essentials are full. */
export function placePin(w: Workspace, id: string, to: PinPlace): Workspace | null {
  const pin = w.pins.find((p) => p.id === id)
  if (!pin || !w.spaces.some((s) => s.id === to.spaceId)) return null
  if (to.before === id) return w
  if (to.essential && !pin.essential && w.pins.filter((p) => p.essential).length >= MAX_ESSENTIALS) return null
  const folder = to.essential ? [] : cleanFolder(to.folder)
  const { essential: _old, ...rest } = pin
  const next = withFolder(to.essential ? { ...rest, essential: true } : { ...rest, spaceId: to.spaceId }, folder, pathLooks(w.pins, to.spaceId, folder))
  return { ...w, pins: insert(w.pins.filter((p) => p.id !== id), [next], to.spaceId, folder, to.before) }
}

/** Moves a folder with everything in it under `parent`. A folder cannot go into itself. */
export function moveFolder(w: Workspace, spaceId: string, path: string[], parent: string[], before?: string): Workspace {
  if (!path.length || isUnder(parent, path)) return w
  const members = folderPins(w, spaceId, path)
  if (!members.length || members.some((p) => p.id === before)) return w
  const name = path[path.length - 1]!
  const target = [...parent, sameFolder(parent, path.slice(0, -1)) ? name : freeFolderName(w, spaceId, parent, name)]
  const above = pathLooks(w.pins, spaceId, parent)
  const moved = members.map((p) => withFolder(p, [...target, ...p.folder!.slice(path.length)], [...above, ...looksOf(p).slice(path.length - 1)]))
  return { ...w, pins: insert(w.pins.filter((p) => !members.includes(p)), moved, spaceId, parent, before) }
}

export function renameFolder(w: Workspace, spaceId: string, path: string[], name: string): Workspace {
  const n = cleanFolderName(name)
  if (!n || !path.length || n === path[path.length - 1]) return w
  const target = [...path.slice(0, -1), freeFolderName(w, spaceId, path.slice(0, -1), n)]
  return { ...w, pins: w.pins.map((p) => (inFolder(p, spaceId, path) ? withFolder(p, [...target, ...p.folder!.slice(path.length)], looksOf(p)) : p)) }
}

export const removeFolder = (w: Workspace, spaceId: string, path: string[]): Workspace =>
  path.length ? { ...w, pins: w.pins.filter((p) => !inFolder(p, spaceId, path)) } : w

/** Imported bookmarks as pinned tabs of a space, folders kept. What is already pinned at the same place stays single. */
export function importPins(w: Workspace, spaceId: string, list: { u: string; t: string; f?: string[] }[]): { w: Workspace; added: number } {
  if (!w.spaces.some((s) => s.id === spaceId)) return { w, added: 0 }
  const key = (url: string, folder: string[] = []) => JSON.stringify([url, folder])
  const seen = new Set(w.pins.filter((p) => p.spaceId === spaceId && !p.essential).map((p) => key(p.url, p.folder)))
  const fresh: Pin[] = []
  for (const b of list) {
    const folder = cleanFolder(b.f)
    if (!/^https?:/i.test(b.u) || seen.has(key(b.u, folder))) continue
    seen.add(key(b.u, folder))
    fresh.push(withFolder({ id: nextId('p'), spaceId, url: b.u, title: b.t.slice(0, 120) }, folder))
  }
  return { w: { ...w, pins: [...w.pins, ...fresh] }, added: fresh.length }
}
