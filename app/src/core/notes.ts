// Page marginalia: highlights & per-page/global notes. Pure data; persistence is main's job.
export type Highlight = { id: string; text: string; note?: string; ts: number }
export type NotesStore = {
  scratchpad: string
  pages: Record<string, { note: string; highlights: Highlight[]; updated: number }>
}

export function emptyNotes(): NotesStore {
  return { scratchpad: '', pages: {} }
}

export function normalizePageKey(url: string): string {
  try {
    const u = new URL(url)
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return ''
    return `${u.origin}${u.pathname}${u.search}`
  } catch {
    return ''
  }
}

export function addHighlight(store: NotesStore, url: string, text: string, ts: number): { store: NotesStore; highlight: Highlight } | null {
  const key = normalizePageKey(url)
  const clean = text.trim().replace(/\s+/g, ' ').slice(0, 600)
  if (!key || clean.length < 2) return null
  const prev = store.pages[key] ?? { note: '', highlights: [], updated: ts }
  if (prev.highlights.some((h) => h.text === clean)) return null
  const highlight: Highlight = { id: 'h' + ts + Math.random().toString(36).slice(2, 6), text: clean, ts }
  const nextPage = { ...prev, highlights: [...prev.highlights, highlight].slice(-100), updated: ts }
  return { store: { ...store, pages: { ...store.pages, [key]: nextPage } }, highlight }
}

export function removeHighlight(store: NotesStore, url: string, id: string): NotesStore {
  const key = normalizePageKey(url)
  const prev = store.pages[key]
  if (!prev) return store
  const highlights = prev.highlights.filter((h) => h.id !== id)
  const pages = { ...store.pages }
  if (!highlights.length && !prev.note.trim()) delete pages[key]
  else pages[key] = { ...prev, highlights }
  return { ...store, pages }
}

export function setPageNote(store: NotesStore, url: string, note: string, ts: number): NotesStore {
  const key = normalizePageKey(url)
  if (!key) return store
  const clean = note.slice(0, 20_000)
  const prev = store.pages[key] ?? { note: '', highlights: [], updated: ts }
  const pages = { ...store.pages }
  if (!clean.trim() && !prev.highlights.length) delete pages[key]
  else pages[key] = { ...prev, note: clean, updated: ts }
  return { ...store, pages }
}

export function parseNotes(raw: unknown): NotesStore {
  const o = (raw && typeof raw === 'object' ? raw : {}) as { scratchpad?: unknown; pages?: unknown }
  const scratchpad = typeof o.scratchpad === 'string' ? o.scratchpad.slice(0, 50_000) : ''
  const pages: NotesStore['pages'] = {}
  if (o.pages && typeof o.pages === 'object') {
    for (const [k, v] of Object.entries(o.pages as Record<string, unknown>)) {
      if (!/^https?:\/\//i.test(k) || !v || typeof v !== 'object') continue
      const p = v as { note?: unknown; highlights?: unknown; updated?: unknown }
      const highlights = (Array.isArray(p.highlights) ? p.highlights : []).flatMap((h: Partial<Highlight>) =>
        typeof h?.id === 'string' && typeof h?.text === 'string' && h.text.trim()
          ? [{ id: h.id, text: h.text.slice(0, 600), ...(typeof h.note === 'string' ? { note: h.note.slice(0, 1000) } : {}), ts: typeof h.ts === 'number' ? h.ts : 0 }]
          : [])
      const note = typeof p.note === 'string' ? p.note.slice(0, 20_000) : ''
      if (note.trim() || highlights.length) pages[k] = { note, highlights, updated: typeof p.updated === 'number' ? p.updated : 0 }
    }
  }
  return { scratchpad, pages }
}
