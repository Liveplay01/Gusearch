// Spaces and pins as plain data. Pure; persistence is main's job. Shaped for sync later: flat records with ids.
import { isAccent, PRESETS } from './color.ts'
export type Space = { id: string; name: string; isolated?: boolean; color?: string; sleepAfterMinutes?: number; searchEngine?: string } // color: preset name or #RRGGBB, overrides the accent while this space is open; sleepAfterMinutes: 0 disables idle sleeping, absent inherits the global rule; searchEngine: optional URL template (%s) used instead of the global search engine
export type FolderLook = { icon?: string; color?: string } // symbol and preset colour of a pin folder
export type Pin = { id: string; spaceId: string; url: string; title: string; url2?: string; essential?: boolean; folder?: string[]; looks?: FolderLook[] } // folder: path of the pin folder it sits in (core/pins.ts); url2: a pin of two pages: opens as a split view; essential: shown in every space
export type Workspace = { spaces: Space[]; pins: Pin[] }

export const MAX_NAME = 24
export const MAX_ESSENTIALS = 8
export const FOLDER_ICONS = ['star', 'heart', 'bolt', 'circle', 'play', 'flag', 'home', 'code']
export const cleanLook = (raw: unknown): FolderLook => {
  const o = (raw && typeof raw === 'object' ? raw : {}) as FolderLook
  return { ...(FOLDER_ICONS.includes(o.icon!) ? { icon: o.icon } : {}), ...(typeof o.color === 'string' && Object.hasOwn(PRESETS, o.color) ? { color: o.color } : {}) }
}

export function emptyWorkspace(): Workspace {
  return { spaces: [{ id: 's1', name: 'Alltag' }], pins: [] }
}

const cleanName = (n: string) => n.trim().replace(/\s+/g, ' ').slice(0, MAX_NAME)
// Random, not counted: two devices that add something before they sync must not make the same id.
export const nextId = (prefix: string) => prefix + Math.random().toString(36).slice(2, 10)
const cleanEngine = (v: string) => {
  const s = v.trim().slice(0, 512)
  if (!s) return ''
  try { const u = new URL(s.includes('%s') ? s.replace('%s', 'test') : s); return /^https?:$/.test(u.protocol) ? s : '' } catch { return '' }
}

export function addSpace(w: Workspace, name: string): { w: Workspace; id: string } | null {
  const n = cleanName(name)
  if (!n) return null
  const id = nextId('s')
  return { w: { ...w, spaces: [...w.spaces, { id, name: n }] }, id }
}

export function renameSpace(w: Workspace, id: string, name: string): Workspace {
  const n = cleanName(name)
  if (!n) return w
  return { ...w, spaces: w.spaces.map((s) => (s.id === id ? { ...s, name: n } : s)) }
}

export function toggleSpaceIsolation(w: Workspace, id: string): Workspace {
  return { ...w, spaces: w.spaces.map((s) => (s.id === id ? { ...s, isolated: !s.isolated } : s)) }
}

// Empty string clears the colour; anything that is not a preset or #RRGGBB is ignored.
export function setSpaceColor(w: Workspace, id: string, color: string): Workspace {
  if (color !== '' && !isAccent(color)) return w
  return { ...w, spaces: w.spaces.map((s) => { if (s.id !== id) return s; const { color: _old, ...rest } = s; return color ? { ...rest, color } : rest }) }
}

// Empty string clears the per-space search engine and falls back to the global one.
export function setSpaceSearchEngine(w: Workspace, id: string, engine: string): Workspace {
  const v = engine.trim() ? cleanEngine(engine) : ''
  if (engine.trim() && !v) return w
  return { ...w, spaces: w.spaces.map((s) => {
    if (s.id !== id) return s
    const { searchEngine: _old, ...rest } = s
    return v ? { ...rest, searchEngine: v } : rest
  }) }
}

export function setSpaceSleepAfter(w: Workspace, id: string, minutes: number | null): Workspace {
  if (!w.spaces.some((s) => s.id === id) || (minutes !== null && (!Number.isInteger(minutes) || minutes < 0 || minutes > 1440))) return w
  return {
    ...w,
    spaces: w.spaces.map((s) => {
      if (s.id !== id) return s
      const { sleepAfterMinutes: _old, ...rest } = s
      return minutes === null ? rest : { ...rest, sleepAfterMinutes: minutes }
    }),
  }
}

// The last space cannot be removed. Its pins move to the first remaining space.
export function removeSpace(w: Workspace, id: string): { w: Workspace; moveTo: string } | null {
  if (w.spaces.length < 2 || !w.spaces.some((s) => s.id === id)) return null
  const spaces = w.spaces.filter((s) => s.id !== id)
  const moveTo = spaces[0]!.id
  return { w: { spaces, pins: w.pins.map((p) => (p.spaceId === id ? { ...p, spaceId: moveTo } : p)) }, moveTo }
}

export function addPin(w: Workspace, spaceId: string, url: string, title: string): { w: Workspace; pin: Pin } | null {
  if (!/^https?:/.test(url) || !w.spaces.some((s) => s.id === spaceId)) return null
  const existing = w.pins.find((p) => !p.essential && p.spaceId === spaceId && p.url === url)
  return existing ? { w, pin: existing } : newPin(w, spaceId, url, title)
}

/** Like addPin, but always a pin of its own: a tab dragged to the pins must not fall onto another one. */
export function newPin(w: Workspace, spaceId: string, url: string, title: string): { w: Workspace; pin: Pin } | null {
  if (!/^https?:/.test(url) || !w.spaces.some((s) => s.id === spaceId)) return null
  const pin = { id: nextId('p'), spaceId, url, title: title.slice(0, 120) }
  return { w: { ...w, pins: [...w.pins, pin] }, pin }
}

/** A pin points to a new address (the page it was reset to). Unknown id or non-web address: unchanged. */
export function setPinUrl(w: Workspace, id: string, url: string, title: string): Workspace {
  if (!/^https?:/.test(url) || !w.pins.some((p) => p.id === id)) return w
  return { ...w, pins: w.pins.map((p) => (p.id === id ? { ...p, url, title: title.slice(0, 120) || p.title } : p)) }
}

/** Pin two pages as one: the first is the pin, the second opens beside it. Null when either is not a web page. */
export function addSplitPin(w: Workspace, spaceId: string, url: string, title: string, url2: string): { w: Workspace; pin: Pin } | null {
  if (!/^https?:/.test(url2)) return null
  const r = addPin(w, spaceId, url, title)
  if (!r) return null
  const pin = { ...r.pin, url2 }
  return { w: { ...r.w, pins: r.w.pins.map((p) => (p.id === pin.id ? pin : p)) }, pin }
}

export function removePin(w: Workspace, id: string): Workspace {
  return { ...w, pins: w.pins.filter((p) => p.id !== id) }
}

/** Turns a pin into an essential, or back into a pin of the given space. Null for an unknown pin or space, or when the essentials are full. */
export function setEssential(w: Workspace, id: string, on: boolean, spaceId: string): Workspace | null {
  const pin = w.pins.find((p) => p.id === id)
  if (!pin || !w.spaces.some((s) => s.id === spaceId)) return null
  if (on && !pin.essential && w.pins.filter((p) => p.essential).length >= MAX_ESSENTIALS) return null
  const { essential: _old, ...rest } = pin
  const next: Pin = on ? { ...rest, essential: true } : { ...rest, spaceId }
  return { ...w, pins: w.pins.map((p) => (p.id === id ? next : p)) }
}

export function neighbourSpace(w: Workspace, current: string, dir: 1 | -1): string {
  const i = Math.max(0, w.spaces.findIndex((s) => s.id === current))
  return w.spaces[(i + dir + w.spaces.length) % w.spaces.length]!.id
}

// Reads a file that may be hand-edited or damaged: keeps what is valid, never throws.
export function parseWorkspace(raw: unknown): Workspace {
  const o = (raw && typeof raw === 'object' ? raw : {}) as { spaces?: unknown; pins?: unknown }
  const spaces = (Array.isArray(o.spaces) ? o.spaces : []).flatMap((s: Partial<Space>) =>
    typeof s?.id === 'string' && typeof s?.name === 'string' && cleanName(s.name) ? [{
      id: s.id,
      name: cleanName(s.name),
      ...(s.isolated ? { isolated: true } : {}),
      ...(isAccent(s.color) ? { color: s.color } : {}),
      ...(typeof s.sleepAfterMinutes === 'number' && Number.isInteger(s.sleepAfterMinutes) && s.sleepAfterMinutes >= 0 && s.sleepAfterMinutes <= 1440 ? { sleepAfterMinutes: s.sleepAfterMinutes } : {}),
      ...(typeof s.searchEngine === 'string' && cleanEngine(s.searchEngine) ? { searchEngine: cleanEngine(s.searchEngine) } : {}),
    }] : [])
  if (!spaces.length) return emptyWorkspace()
  const ids = new Set(spaces.map((s) => s.id))
  const pins = (Array.isArray(o.pins) ? o.pins : []).flatMap((p: Partial<Pin>) =>
    typeof p?.id === 'string' && typeof p?.url === 'string' && /^https?:/.test(p.url) && typeof p?.spaceId === 'string' && ids.has(p.spaceId)
      ? [{ id: p.id, spaceId: p.spaceId, url: p.url, title: typeof p.title === 'string' ? p.title : '', ...(typeof p.url2 === 'string' && /^https?:/.test(p.url2) ? { url2: p.url2 } : {}), ...(p.essential === true ? { essential: true } : {}), ...(Array.isArray(p.folder) && p.folder.length && p.folder.every((n) => typeof n === 'string') ? { folder: p.folder.slice(0, 6), ...(Array.isArray(p.looks) ? { looks: p.looks.slice(0, 6).map(cleanLook) } : {}) } : {}) }] : [])
  return { spaces, pins }
}
