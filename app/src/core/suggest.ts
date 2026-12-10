// Command-bar rows: what Enter would do first, then open tabs, bookmarks, history. Pure.
import { resolveInput } from './address.ts'
import { findCommands } from './commands.ts'
import type { Bookmarks, History } from './history.ts'
import type { Suggestion, TabInfo } from '../shared/types.ts'

export function suggest(
  query: string,
  src: { tabs: TabInfo[]; history: History; bookmarks: Bookmarks; engine: string; httpsUpgrade: boolean; now: number },
): Suggestion[] {
  const q = query.trim()
  if (q.startsWith('>')) return findCommands(q.slice(1)).map((c) => ({ kind: 'command' as const, title: c.label, url: c.id }))
  const rows: Suggestion[] = []
  const seen = new Set<string>()
  const push = (s: Suggestion) => {
    const key = (s.tabId ? 'tab:' : '') + s.url
    if (seen.has(key)) return
    seen.add(key)
    rows.push(s)
  }

  const words = q.toLowerCase().split(/\s+/).filter(Boolean)
  const tabHits = src.tabs.filter((t) => t.url !== 'about:blank' && words.every((w) => `${t.title} ${t.url}`.toLowerCase().includes(w)))

  if (!q) {
    for (const t of tabHits.slice(0, 6)) push({ kind: 'tab', title: t.title || t.url, url: t.url, tabId: t.id })
    for (const b of src.bookmarks.all().slice(0, 4)) push({ kind: 'bookmark', title: b.t || b.u, url: b.u })
    for (const v of src.history.recent(5)) push({ kind: 'history', title: v.t || v.u, url: v.u })
    return rows
  }

  const r = resolveInput(q, src.engine, src.httpsUpgrade)
  if (r) push({ kind: r.kind === 'url' ? 'go' : 'search', title: q, url: r.url })
  for (const t of tabHits.slice(0, 3)) push({ kind: 'tab', title: t.title || t.url, url: t.url, tabId: t.id })
  for (const b of src.bookmarks.search(q, 3)) push({ kind: 'bookmark', title: b.t || b.u, url: b.u })
  for (const v of src.history.search(q, 5, src.now)) push({ kind: 'history', title: v.t || v.u, url: v.u })
  return rows.slice(0, 10)
}
