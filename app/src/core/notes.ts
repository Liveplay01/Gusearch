// Notes: one kind of note, its text in Markdown, optionally tied to a page and a passage on it. Pure data; persistence is main's job.
// Pictures are files in the profile's shots folder, written in the text as ![](gusimg:name.png); they stay on this device.
export type Note = {
  id: string
  text: string
  ts: number // created
  updated: number
  url?: string // page key
  title?: string // page title when the note was made
  quote?: string // the passage on the page, with the text around it to find it again
  prefix?: string
  suffix?: string
  area?: Area // a part of a picture, instead of a passage
  time?: number // seconds into the page's video
  print?: string // fingerprint of the document: its notes follow a downloaded or renamed copy
  folder?: string // a folder exists as long as a note is in it
  local?: boolean // made in a private tab: never synced
}
/** Left, top, width, height as parts of the picture, 0 to 1. */
export type Area = [number, number, number, number]
export type NotesStore = { notes: Note[] }
export type Passage = { quote: string; prefix?: string; suffix?: string }

const ID = /^[a-z0-9~-]{2,80}$/i
const IMAGE = /!\[[^\]]*\]\(gusimg:([a-z0-9~-]{2,80}\.png)\)/gi
const TEXT_MAX = 50_000
const QUOTE_MAX = 4000 // a few paragraphs: a shorter cut would mark only the start of what was selected

export const emptyNotes = (): NotesStore => ({ notes: [] })
export const newNoteId = (now: number): string => `n${now.toString(36)}${Math.random().toString(36).slice(2, 6)}`
export const isEmptyNote = (n: Note): boolean => !n.text.trim() && !n.quote && !n.area && n.time === undefined

export function cleanArea(raw: unknown): Area | undefined {
  if (!Array.isArray(raw) || raw.length !== 4 || !raw.every((v) => typeof v === 'number' && Number.isFinite(v))) return undefined
  const [x, y, w, h] = raw as Area
  const cut = (v: number) => Math.min(1, Math.max(0, v))
  const out: Area = [cut(x), cut(y), Math.min(cut(w), 1 - cut(x)), Math.min(cut(h), 1 - cut(y))]
  return out[2] > 0 && out[3] > 0 ? out : undefined
}
/** 754 → "12:34", 3754 → "1:02:34". */
export function clock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds))
  const mm = String(Math.floor(s / 60) % 60)
  const ss = String(s % 60).padStart(2, '0')
  return s >= 3600 ? `${Math.floor(s / 3600)}:${mm.padStart(2, '0')}:${ss}` : `${mm}:${ss}`
}
/** What a note without words is called after what it hangs on. */
export const anchorLabel = (n: Note): string => (n.time !== undefined ? `▶ ${clock(n.time)}` : n.area ? 'Bildstelle' : '')
export const imagesOf = (text: string): string[] => [...text.matchAll(IMAGE)].map((m) => m[1]!)
export const imageLine = (name: string): string => `![](gusimg:${name})`

// Boxes of the first version were characters; a screenshot was a field of its own.
function upgradeText(text: string, shot: unknown): string {
  const boxes = text.replace(/^☐ ?/gm, '- [ ] ').replace(/^☑ ?/gm, '- [x] ')
  return typeof shot === 'string' && /^[a-z0-9~-]{2,80}\.png$/i.test(shot) && !boxes.includes(shot) ? `${boxes}${boxes.trim() ? '\n\n' : ''}${imageLine(shot)}` : boxes
}

export function normalizePageKey(url: string): string {
  try {
    const u = new URL(url)
    if (u.protocol === 'file:') return `file://${u.host}${u.pathname}` // a PDF from the disk
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return ''
    return `${u.origin}${u.pathname}${u.search}`
  } catch {
    return ''
  }
}

/** Keeps only known, well-formed fields. null when it is no note. */
export function cleanNote(raw: unknown): Note | null {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  if (typeof o.id !== 'string' || !ID.test(o.id) || typeof o.text !== 'string') return null
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0)
  const str = (v: unknown, max: number) => (typeof v === 'string' && v ? v.slice(0, max) : undefined)
  const url = typeof o.url === 'string' ? normalizePageKey(o.url) : ''
  const quote = str(o.quote, QUOTE_MAX)
  const extra = {
    url: url || undefined,
    title: str(o.title, 300),
    quote,
    prefix: quote ? str(o.prefix, 40) : undefined,
    suffix: quote ? str(o.suffix, 40) : undefined,
    area: cleanArea(o.area),
    time: typeof o.time === 'number' && Number.isFinite(o.time) && o.time >= 0 ? Math.floor(o.time) : undefined,
    print: typeof o.print === 'string' && /^[a-z0-9]{16,64}$/i.test(o.print) ? o.print : undefined,
    folder: str(typeof o.folder === 'string' ? o.folder.trim() : '', 60),
    local: o.local === true || url.startsWith('file:') || undefined, // a path on this disk means nothing elsewhere, and says a lot
  }
  return { id: o.id, text: upgradeText(o.text, o.shot).slice(0, TEXT_MAX), ts: num(o.ts), updated: num(o.updated), ...Object.fromEntries(Object.entries(extra).filter(([, v]) => v !== undefined)) }
}

export const removeNote = (s: NotesStore, id: string): NotesStore => ({ notes: s.notes.filter((n) => n.id !== id) })

/**
 * Creates or changes a note; one that ends up empty is removed. `was` is the text the editor started from:
 * text that changed behind its back (another window, sync) is kept as a second note instead of being overwritten.
 */
export function putNote(s: NotesStore, input: Partial<Note> & { id: string; text: string }, now: number, was?: string): { store: NotesStore; note: Note | null } {
  const prev = s.notes.find((n) => n.id === input.id)
  const note = cleanNote({ ...prev, ...input, ts: prev?.ts ?? now, updated: now })
  if (!note) return { store: s, note: null }
  const clash = !!prev && was !== undefined && prev.text !== was && prev.text !== note.text && !!prev.text.trim()
  const kept: Note[] = clash ? [{ ...prev!, id: newNoteId(now) }] : []
  const rest = s.notes.filter((n) => n.id !== note.id)
  if (isEmptyNote(note)) return { store: { notes: [...rest, ...kept] }, note: null }
  return { store: { notes: [...rest, note, ...kept] }, note }
}

export function addQuote(s: NotesStore, url: string, title: string, p: Passage, now: number, local = false): { store: NotesStore; note: Note } | null {
  const key = normalizePageKey(url)
  const quote = p.quote.trim().replace(/\s+/g, ' ').slice(0, QUOTE_MAX)
  if (!key || quote.length < 2) return null
  const same = s.notes.find((n) => n.url === key && n.quote === quote)
  if (same) return { store: s, note: same }
  const r = putNote(s, { id: newNoteId(now), text: '', url: key, title, quote, prefix: p.prefix, suffix: p.suffix, local }, now)
  return r.note ? { store: r.store, note: r.note } : null
}

export function pageNotes(s: NotesStore, url: string, print?: string): Note[] {
  const key = normalizePageKey(url)
  return key ? s.notes.filter((n) => n.url === key || (!!print && n.print === print)).sort((a, b) => a.ts - b.ts) : []
}

/** Gives the notes of a document its fingerprint. Not a change of the note: `updated` stays. */
export function stampPrint(s: NotesStore, url: string, print: string): NotesStore {
  const key = normalizePageKey(url)
  if (!key || !s.notes.some((n) => n.url === key && !n.print)) return s
  return { notes: s.notes.map((n) => (n.url === key && !n.print ? cleanNote({ ...n, print })! : n)) }
}

/** A note on a part of a picture or a moment of a video. */
export function addAnchored(s: NotesStore, url: string, title: string, at: { area?: Area; time?: number; print?: string }, now: number, local = false): { store: NotesStore; note: Note } | null {
  const key = normalizePageKey(url)
  if (!key) return null
  const r = putNote(s, { id: newNoteId(now), text: '', url: key, title, ...at, local }, now)
  return r.note ? { store: r.store, note: r.note } : null
}

const BOX = /^(\s*[-*+]\s+\[)( |x|X)(\]\s+)(.*)$/
export type NoteTask = { noteId: string; line: number; text: string }
/** The open check boxes of all notes, the note changed last first. */
export function openTasks(s: NotesStore, limit = 50): NoteTask[] {
  const out: NoteTask[] = []
  for (const n of [...s.notes].sort((a, b) => b.updated - a.updated)) {
    n.text.split('\n').forEach((l, line) => {
      const m = BOX.exec(l)
      const text = m && m[2] === ' ' ? plainLines(l)[0] : undefined
      if (text && out.length < limit) out.push({ noteId: n.id, line, text })
    })
  }
  return out
}
/** Ticks one box. The line number must still hold that task: the note may have changed since the list was drawn. */
export function tickTask(s: NotesStore, task: NoteTask, now: number): NotesStore {
  return { notes: s.notes.map((n) => {
    if (n.id !== task.noteId) return n
    const lines = n.text.split('\n')
    const at = plainLines(lines[task.line] ?? '')[0] === task.text && BOX.test(lines[task.line]!) ? task.line : lines.findIndex((l) => BOX.test(l) && plainLines(l)[0] === task.text)
    if (at < 0) return n
    lines[at] = lines[at]!.replace(BOX, '$1x$3$4')
    return { ...n, text: lines.join('\n'), updated: now }
  }) }
}

/** Moving counts as a change, so it reaches other devices. */
export function setFolder(s: NotesStore, id: string, folder: string, now: number): NotesStore {
  return { notes: s.notes.map((n) => (n.id === id ? cleanNote({ ...n, folder, updated: now })! : n)) }
}

/** The Markdown of one line as a person reads it. */
const plainLine = (l: string): string => l
  .replace(IMAGE, '')
  .replace(/^\s*(#{1,6}\s+|>\s?|[-*+]\s+(\[[ xX]\]\s*)?|\d+\.\s+)/, '')
  .replace(/^\s*\|?[\s:|-]+\|\s*$/, '') // the rule under a table head
  .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
  .replace(/\*\*|~~|\+\+|`|\*|\|/g, '')
  .replace(/&nbsp;/g, ' ')
  .trim()

export const plainLines = (text: string): string[] => text.split('\n').map(plainLine).filter(Boolean)
export const noteTitle = (n: Note): string => (plainLines(n.text)[0] ?? n.quote ?? anchorLabel(n)).slice(0, 80)

/** A note as a Markdown file of its own: passage as a quote, the text, the page it belongs to. `picture` gives the link for an image, without it images are left out. */
export function noteMarkdown(n: Note, picture?: (name: string) => string): string {
  const text = n.text.replace(IMAGE, (_, name: string) => (picture ? `![](${picture(name)})` : '')).trim()
  const source = n.url ? `[${(n.title || n.url).replace(/[[\]]/g, '')}](<${n.url}>)` : ''
  return [n.quote ? `> ${n.quote}` : anchorLabel(n), text, source].filter(Boolean).join('\n\n') + '\n'
}

/** The note's first line as a file name Windows accepts, without extension. */
export function noteFileName(n: Note): string {
  const name = noteTitle(n).replace(/[<>:"/\\|?*\x00-\x1f]+/g, ' ').replace(/\s+/g, ' ').replace(/^[. ]+|[. ]+$/g, '').slice(0, 60).trim()
  return !name ? 'Notiz' : /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(name) ? `Notiz ${name}` : name
}

/** Takes the result of a sync pass without losing what was typed while it ran. */
export function reconcile(before: Note[], current: Note[], synced: Note[]): Note[] {
  const was = new Map(before.map((n) => [n.id, n]))
  const cur = new Map(current.map((n) => [n.id, n]))
  const out = new Map(synced.map((n) => [n.id, n]))
  for (const [id, n] of cur) {
    const old = was.get(id)
    if (old === n || (old && old.updated === n.updated && old.text === n.text)) continue // untouched during the pass: the synced version stands
    const theirs = out.get(id)
    if (theirs && theirs.text !== n.text && theirs.text !== old?.text) out.set(`${id}~${theirs.updated}`, { ...theirs, id: `${id}~${theirs.updated}` })
    out.set(id, n)
  }
  for (const id of was.keys()) if (!cur.has(id)) out.delete(id) // deleted during the pass
  return [...out.values()]
}

// The old file had one scratchpad and, per page, one note and a list of highlights.
function migrate(o: { scratchpad?: unknown; pages?: unknown }, now: number): Note[] {
  const out: unknown[] = []
  if (typeof o.scratchpad === 'string' && o.scratchpad.trim()) out.push({ id: 'scratch', text: o.scratchpad, ts: now, updated: now })
  let i = 0
  for (const [url, v] of Object.entries((o.pages && typeof o.pages === 'object' ? o.pages : {}) as Record<string, unknown>)) {
    const p = (v && typeof v === 'object' ? v : {}) as { note?: unknown; highlights?: unknown; updated?: unknown }
    if (!normalizePageKey(url)) continue
    const updated = typeof p.updated === 'number' ? p.updated : 0
    if (typeof p.note === 'string' && p.note.trim()) out.push({ id: `page-${updated.toString(36)}-${i++}`, text: p.note, url, ts: updated, updated })
    for (const h of (Array.isArray(p.highlights) ? p.highlights : []) as { id?: unknown; text?: unknown; note?: unknown; ts?: unknown }[]) {
      if (typeof h?.text !== 'string' || !h.text.trim()) continue
      out.push({ id: h.id, text: typeof h.note === 'string' ? h.note : '', url, quote: h.text, ts: h.ts, updated: h.ts })
    }
  }
  return out.map(cleanNote).filter((n): n is Note => !!n)
}

export function parseNotes(raw: unknown, now = Date.now()): NotesStore {
  const o = (raw && typeof raw === 'object' ? raw : {}) as { notes?: unknown; scratchpad?: unknown; pages?: unknown }
  if (!Array.isArray(o.notes)) return { notes: migrate(o, now) }
  // test builds had a recycle bin: what was put there stays gone
  return { notes: o.notes.filter((n) => !(n as { deleted?: unknown } | null)?.deleted).map(cleanNote).filter((n): n is Note => !!n && !isEmptyNote(n)) }
}
