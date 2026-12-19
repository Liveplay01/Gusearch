// "Gesammelt": everything the user kept on purpose, in one place: highlights, page notes and the reading list.
// Pure. Used by the command bar search and by the Markdown export.
import { displayUrl, isOwnPage, noteUrl } from './address.ts'
import { anchorLabel, noteTitle, plainLines, type NotesStore } from './notes.ts'
import type { ReadItem } from './readlater.ts'
import { foldAll } from './fold.ts'

export type CollectedRow = { kind: 'highlight' | 'note' | 'read' | 'kept' | 'later'; url: string; title: string; text: string; ts: number; noteId?: string }

const clip = (s: string, n: number): string => (s.length > n ? `${s.slice(0, n - 1)}…` : s)

/** All kept items, newest first. `titleOf` gives a page its title (from the reading list or bookmarks) when it is known. */
export function collected(notes: NotesStore, read: ReadItem[], titleOf: (url: string) => string = () => '', bookmarks: { u: string; t: string; ts: number }[] = [], snoozed: { url: string; title: string; due: number }[] = []): CollectedRow[] {
  const rows: CollectedRow[] = []
  for (const n of notes.notes) {
    const url = n.url ?? noteUrl(n.id)
    const title = n.url ? titleOf(n.url) || n.title || displayUrl(n.url) : noteTitle(n) || 'Notiz'
    const own = plainLines(n.text).join(' ')
    const of = n.url ? { noteId: n.id } : {}
    if (n.quote) rows.push({ ...of, kind: 'highlight', url, title, text: own ? `${n.quote} — ${own}` : n.quote, ts: n.updated })
    else {
      const said = [anchorLabel(n), own].filter(Boolean).join(' — ')
      if (said) rows.push({ ...of, kind: 'note', url, title, text: said, ts: n.updated })
    }
  }
  for (const r of read) rows.push({ kind: 'read', url: r.u, title: r.t || displayUrl(r.u), text: '', ts: r.ts })
  for (const b of bookmarks) rows.push({ kind: 'kept', url: b.u, title: b.t || displayUrl(b.u), text: '', ts: b.ts })
  for (const s of snoozed) rows.push({ kind: 'later', url: s.url, title: s.title || displayUrl(s.url), text: '', ts: s.due })
  return rows.sort((a, b) => b.ts - a.ts)
}

/** Rows whose text, title or address contain every word. */
export function searchCollected(rows: CollectedRow[], words: string[], limit = 6): CollectedRow[] {
  const ws = words.map((w) => w.toLowerCase()).filter(Boolean)
  if (!ws.length) return []
  return rows.filter((r) => foldAll(`${r.title} ${r.url} ${r.text}`, ws)).slice(0, limit)
}

/** The whole collection as Markdown, grouped by page. Notes and quotes only; the reading list is a list of links at the end. */
export function collectedMarkdown(rows: CollectedRow[]): string {
  const byPage = new Map<string, CollectedRow[]>()
  for (const r of rows.filter((x) => x.kind === 'highlight' || x.kind === 'note')) byPage.set(r.url, [...(byPage.get(r.url) ?? []), r])
  const out: string[] = ['# Gesammelt', '']
  for (const [url, list] of byPage) {
    const head = list[0]!.title.replace(/[[\]]/g, '')
    out.push(isOwnPage(url) ? `## ${head}` : `## [${head}](${url})`, '')
    for (const r of list.filter((x) => x.kind === 'highlight').reverse()) out.push(`> ${r.text.replace(/\n+/g, ' ')}`, '')
    for (const r of list.filter((x) => x.kind === 'note')) out.push(r.text, '')
  }
  for (const [kind, head] of [['kept', 'Behalten'], ['later', 'Kommt wieder'], ['read', 'Leseliste']] as const) {
    const list = rows.filter((x) => x.kind === kind)
    if (!list.length) continue
    out.push(`## ${head}`, '')
    for (const r of list) out.push(`- [${r.title.replace(/[[\]]/g, '')}](${r.url})`)
    out.push('')
  }
  return out.join('\n')
}

export const snippetOf = (r: CollectedRow): string => (r.text ? clip(r.text, 90) : displayUrl(r.url))
