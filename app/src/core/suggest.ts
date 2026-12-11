// Command-bar rows: calculator/conversions, what Enter would do, full-text tab search, bookmarks, history. Pure.
import { displayUrl, resolveInput } from './address.ts'
import { evaluateCommandBar } from './calc.ts'
import { findCommands } from './commands.ts'
import type { Bookmarks, History } from './history.ts'
import type { Keyword } from './keywords.ts'
import type { ReadItem } from './readlater.ts'
import type { Suggestion, TabInfo } from '../shared/types.ts'

function extractSnippet(text: string, words: string[]): string | undefined {
  if (!text || !words.length) return undefined
  const lower = text.toLowerCase()
  const idx = lower.indexOf(words[0]!)
  if (idx < 0) return undefined
  const start = Math.max(0, idx - 22)
  const end = Math.min(text.length, idx + 56)
  return (start > 0 ? '…' : '') + text.slice(start, end).trim() + (end < text.length ? '…' : '')
}

export function suggest(
  query: string,
  src: { tabs: TabInfo[]; history: History; bookmarks: Bookmarks; engine: string; httpsUpgrade: boolean; keywords?: Keyword[]; tabText?: Record<number, string>; readLater?: ReadItem[]; memory?: Record<number, number>; now: number },
): Suggestion[] {
  const q = query.trim()
  if (q.startsWith('>')) return findCommands(q.slice(1)).map((c) => ({ kind: 'command' as const, title: c.label, url: c.id }))

  // "+ <query>": the reading list. Enter opens the page and takes it off the list.
  if (q.startsWith('+')) {
    const words = q.slice(1).toLowerCase().split(/\s+/).filter(Boolean)
    return (src.readLater ?? [])
      .filter((r) => words.every((w) => `${r.t} ${r.u}`.toLowerCase().includes(w)))
      .slice(0, 12)
      .map((r) => ({ kind: 'command' as const, title: r.t || r.u, url: `read:${r.u}`, snippet: displayUrl(r.u) }))
  }

  // "% <query>": memory per tab, heaviest first. Enter puts the tab to sleep.
  if (q.startsWith('%')) {
    const words = q.slice(1).toLowerCase().split(/\s+/).filter(Boolean)
    return src.tabs
      .filter((t) => t.url !== 'about:blank' && words.every((w) => `${t.customTitle ?? ''} ${t.title} ${t.url}`.toLowerCase().includes(w)))
      .map((t) => ({ t, mb: src.memory?.[t.id] ?? 0 }))
      .sort((a, b) => b.mb - a.mb)
      .slice(0, 12)
      .map(({ t, mb }) => ({
        kind: 'command' as const,
        title: t.customTitle || t.title || t.url,
        url: t.sleeping ? `memory:${t.id}` : `sleep:${t.id}`,
        snippet: t.sleeping ? 'schläft, kostet nichts' : `${mb} MB · Enter legt den Tab schlafen`,
      }))
  }

  // "? <query>" or "@ <query>": dedicated full-text open tab search across all spaces
  if (q.startsWith('?') || q.startsWith('@')) {
    const tq = q.slice(1).trim().toLowerCase()
    const words = tq.split(/\s+/).filter(Boolean)
    return src.tabs
      .filter((t) => t.url !== 'about:blank')
      .map((t) => {
        const meta = `${t.customTitle ?? ''} ${t.title} ${t.url}`.toLowerCase()
        const body = src.tabText?.[t.id] ?? ''
        const metaOk = words.every((w) => meta.includes(w))
        const bodyOk = !metaOk && !!body && words.every((w) => body.toLowerCase().includes(w))
        if (!metaOk && !bodyOk) return null
        return {
          kind: 'tab' as const,
          title: t.customTitle || t.title || t.url,
          url: t.url,
          tabId: t.id,
          ...(bodyOk ? { snippet: extractSnippet(body, words) } : {}),
        }
      })
      .filter((x): x is NonNullable<typeof x> => x !== null)
      .slice(0, 12)
  }

  const rows: Suggestion[] = []
  const seen = new Set<string>()
  const push = (s: Suggestion) => {
    const key = (s.tabId ? 'tab:' : s.kind === 'calc' ? 'calc:' : '') + s.url
    if (seen.has(key)) return
    seen.add(key)
    rows.push(s)
  }

  const words = q.toLowerCase().split(/\s+/).filter(Boolean)
  const tabMatches = src.tabs
    .filter((t) => t.url !== 'about:blank')
    .map((t) => {
      const meta = `${t.customTitle ?? ''} ${t.title} ${t.url}`.toLowerCase()
      const body = src.tabText?.[t.id] ?? ''
      const metaOk = words.every((w) => meta.includes(w))
      const bodyOk = !metaOk && !!body && words.every((w) => body.toLowerCase().includes(w))
      if (!metaOk && !bodyOk) return null
      return { tab: t, snippet: bodyOk ? extractSnippet(body, words) : undefined, score: metaOk ? 2 : 1 }
    })
    .filter((x): x is NonNullable<typeof x> => x !== null)
    .sort((a, b) => b.score - a.score)

  if (!q) {
    for (const m of tabMatches.slice(0, 6)) push({ kind: 'tab', title: m.tab.customTitle || m.tab.title || m.tab.url, url: m.tab.url, tabId: m.tab.id })
    for (const b of src.bookmarks.all().slice(0, 4)) push({ kind: 'bookmark', title: b.t || b.u, url: b.u })
    for (const v of src.history.recent(5)) push({ kind: 'history', title: v.t || v.u, url: v.u })
    return rows
  }

  const calc = evaluateCommandBar(q)
  if (calc) push({ kind: 'calc', title: calc.value, url: calc.value, snippet: calc.detail, swatch: calc.swatch })

  const r = resolveInput(q, src.engine, src.httpsUpgrade, src.keywords)
  if (r) push({ kind: r.kind === 'url' ? 'go' : 'search', title: q, url: r.url })
  for (const m of tabMatches.slice(0, 4)) push({ kind: 'tab', title: m.tab.customTitle || m.tab.title || m.tab.url, url: m.tab.url, tabId: m.tab.id, ...(m.snippet ? { snippet: m.snippet } : {}) })
  for (const b of src.bookmarks.search(q, 3)) push({ kind: 'bookmark', title: b.t || b.u, url: b.u })
  for (const v of src.history.search(q, 5, src.now)) push({ kind: 'history', title: v.t || v.u, url: v.u })
  return rows.slice(0, 10)
}
