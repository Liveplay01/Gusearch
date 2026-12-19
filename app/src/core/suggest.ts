// Command-bar rows: calculator/conversions, what Enter would do, full-text tab search, bookmarks, history. Pure.
import { displayUrl, resolveInput } from './address.ts'
import { completeInline } from './autocomplete.ts'
import { evaluateCommandBar } from './calc.ts'
import { findCommands } from './commands.ts'
import { intentOf } from './calm.ts'
import type { Bookmarks, History } from './history.ts'
import { exactKeyword, expandAt, type Keyword } from './keywords.ts'
import type { ReadItem } from './readlater.ts'
import { dueLabel, type Snoozed } from './snooze.ts'
import { searchCollected, snippetOf, type CollectedRow } from './collected.ts'
import { foldAll, foldIncludes } from './fold.ts'
import type { Suggestion, TabInfo } from '../shared/types.ts'

/** History rows shown when the command bar opens with nothing typed. */
export const EMPTY_HISTORY_ROWS = 8

function extractSnippet(text: string, words: string[]): string | undefined {
  if (!text || !words.length) return undefined
  const lower = text.toLowerCase()
  const idx = lower.indexOf(words[0]!)
  if (idx < 0) return undefined
  const start = Math.max(0, idx - 22)
  const end = Math.min(text.length, idx + 56)
  return (start > 0 ? '…' : '') + text.slice(start, end).trim() + (end < text.length ? '…' : '')
}

const keptRow = (c: CollectedRow): Suggestion => ({ kind: 'note', title: c.title, url: c.url, snippet: snippetOf(c), ...(c.noteId ? { noteId: c.noteId } : {}) })

/** Finished downloads whose file name contains every word. Enter shows the file in its folder ("dl:<path>"). */
function matchDownloads(list: { name: string; path: string; ts: number }[] | undefined, words: string[], n: number): Suggestion[] {
  if (!list || !words.length) return []
  return list.filter((d) => foldAll(d.name, words)).slice(0, n)
    .map((d) => ({ kind: 'command' as const, title: d.name, url: `dl:${d.path}`, snippet: 'Download · Enter zeigt die Datei im Ordner' }))
}

/** "@laut", "@schlaf", "@doppelt" narrow the tab search to one kind of tab; more words filter further. */
type TabScope = 'loud' | 'asleep' | 'dupe'
const SCOPES: Record<string, TabScope> = { laut: 'loud', schlaf: 'asleep', schlafend: 'asleep', doppelt: 'dupe', dupliziert: 'dupe' }
const SCOPE_NOTE: Record<TabScope, string> = { loud: 'spielt Ton', asleep: 'schläft', dupe: 'doppelt geöffnet' }

// Same page twice: the address without fragment and trailing slash, case-folded. Only real pages count.
const dupeKey = (u: string): string => u.replace(/#.*$/, '').replace(/\/+$/, '').toLowerCase()
export function duplicateTabIds(tabs: TabInfo[]): Set<number> {
  const by = new Map<string, number[]>()
  for (const t of tabs) {
    if (!/^https?:/i.test(t.url)) continue
    const k = dupeKey(t.url)
    by.set(k, [...(by.get(k) ?? []), t.id])
  }
  return new Set([...by.values()].filter((ids) => ids.length > 1).flat())
}

export function suggest(
  query: string,
  src: { tabs: TabInfo[]; history: History; bookmarks: Bookmarks; engine: string; httpsUpgrade: boolean; recent?: boolean; keywords?: Keyword[]; tabText?: Record<number, string>; readLater?: ReadItem[]; snoozed?: Snoozed[]; collected?: CollectedRow[]; pins?: { id: string; url: string; title: string }[]; downloads?: { name: string; path: string; ts: number }[]; memory?: Record<number, number>; now: number },
): Suggestion[] {
  const q = query.trim()
  const intent = intentOf(q) // "wozu: Steuer": one row, nothing is searched
  if (intent) return [{ kind: 'command', title: `Vorhaben beginnen: ${intent}`, url: `wozu: ${intent}` }]
  if (q.startsWith('>')) return findCommands(q.slice(1)).map((c) => ({ kind: 'command' as const, title: c.label, url: c.id }))

  // "+ <query>": the reading list. Enter opens the page and takes it off the list.
  if (q.startsWith('+')) {
    const words = q.slice(1).toLowerCase().split(/\s+/).filter(Boolean)
    return (src.readLater ?? [])
      .filter((r) => foldAll(`${r.t} ${r.u}`, words))
      .slice(0, 12)
      .map((r) => {
        const count = (src.collected ?? []).filter((c) => c.kind !== 'read' && c.url === r.u).length
        return { kind: 'command' as const, title: r.t || r.u, url: `read:${r.u}`, snippet: count ? `${displayUrl(r.u)} · ${count === 1 ? '1 Notiz' : `${count} Notizen`}` : displayUrl(r.u) }
      })
  }

  // "! <query>": snoozed tabs, soonest first. Enter brings the page back now.
  if (q.startsWith('!') && !/^![\w.-]+\s/.test(q)) { // "!w text" is a bang, not a look into the snoozed tabs
    const words = q.slice(1).toLowerCase().split(/\s+/).filter(Boolean)
    return (src.snoozed ?? [])
      .filter((r) => foldAll(`${r.title} ${r.url}`, words))
      .slice(0, 12)
      .map((r) => ({ kind: 'command' as const, title: r.title || r.url, url: `snz:${r.id}`, snippet: `kommt ${dueLabel(r.due, new Date(src.now))} · Enter holt die Seite jetzt` }))
  }

  // "% <query>": memory per tab, heaviest first. Enter puts the tab to sleep.
  if (q.startsWith('%')) {
    const words = q.slice(1).toLowerCase().split(/\s+/).filter(Boolean)
    return src.tabs
      .filter((t) => t.url !== 'about:blank' && foldAll(`${t.customTitle ?? ''} ${t.title} ${t.url}`, words))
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
  if ((q.startsWith('?') || q.startsWith('@')) && !expandAt(q, src.keywords ?? [])) {
    const tq = q.slice(1).trim().toLowerCase()
    let words = tq.split(/\s+/).filter(Boolean)
    if (q.startsWith('@') && words[0] === 'tabs') words = words.slice(1)
    const scope = words.length && Object.hasOwn(SCOPES, words[0]!) ? SCOPES[words[0]!] : undefined
    if (scope) words = words.slice(1)
    const dupes = scope === 'dupe' ? duplicateTabIds(src.tabs) : undefined
    const inScope = (t: TabInfo) => !scope || (scope === 'loud' ? t.audible : scope === 'asleep' ? t.sleeping : dupes!.has(t.id))
    const tabRows: Suggestion[] = src.tabs
      .filter((t) => t.url !== 'about:blank' && inScope(t))
      .flatMap((t) => {
        const meta = `${t.customTitle ?? ''} ${t.title} ${t.url}`
        const body = src.tabText?.[t.id] ?? ''
        const metaOk = foldAll(meta, words)
        const bodyOk = !metaOk && !!body && foldAll(body, words)
        if (!metaOk && !bodyOk) return []
        const snippet = bodyOk ? extractSnippet(body, words) : scope ? SCOPE_NOTE[scope] : undefined
        return [{ kind: 'tab' as const, title: t.customTitle || t.title || t.url, url: t.url, tabId: t.id, ...(snippet ? { snippet } : {}) }]
      })
      .slice(0, 12)
    // what the user kept on purpose (highlights, notes, reading list) is searched along with the open tabs
    const kept: Suggestion[] = searchCollected(src.collected ?? [], words, 6).map(keptRow)
    if (scope) return tabRows
    return [...tabRows, ...kept, ...matchDownloads(src.downloads, words, 4)]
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
      const meta = `${t.customTitle ?? ''} ${t.title} ${t.url}`
      const body = src.tabText?.[t.id] ?? ''
      const metaOk = foldAll(meta, words)
      const bodyOk = !metaOk && !!body && foldAll(body, words)
      if (!metaOk && !bodyOk) return null
      return { tab: t, snippet: bodyOk ? extractSnippet(body, words) : undefined, score: metaOk ? 2 : 1 }
    })
    .filter((x): x is NonNullable<typeof x> => x !== null)
    .sort((a, b) => b.score - a.score)

  if (!q) {
    for (const m of tabMatches.slice(0, 5)) push({ kind: 'tab', title: m.tab.customTitle || m.tab.title || m.tab.url, url: m.tab.url, tabId: m.tab.id })
    for (const b of src.bookmarks.all().slice(0, 3)) push({ kind: 'bookmark', title: b.t || b.u, url: b.u })
    if (src.recent !== false) for (const v of src.history.recent(EMPTY_HISTORY_ROWS)) push({ kind: 'history', title: v.t || v.u, url: v.u })
    return rows
  }

  const calc = evaluateCommandBar(q)
  if (calc) push({ kind: 'calc', title: calc.value, url: calc.value, snippet: calc.detail, swatch: calc.swatch })

  const kw = exactKeyword(q, src.keywords ?? [])
  if (kw) { try { push({ kind: 'go', title: new URL(kw.url).origin, url: new URL(kw.url).origin, snippet: `Tab: hier suchen (${new URL(kw.url).hostname.replace(/^www\./, '')})` }) } catch { /* bad template: no row */ } }

  // "appl" -> "apple.com": the field is filled in, so the first row is that address and Enter opens it
  const fill = query === query.trimEnd() && !kw ? completeInline(query, src) : null
  const fillTo = fill ? resolveInput(fill, src.engine, src.httpsUpgrade) : null
  if (fill && fillTo?.kind === 'url') push({ kind: 'go', title: fill, url: fillTo.url, fill })
  const r = resolveInput(q, src.engine, src.httpsUpgrade, src.keywords)
  if (r) push({ kind: r.kind === 'url' ? 'go' : 'search', title: q, url: r.url })
  for (const m of tabMatches.slice(0, 4)) push({ kind: 'tab', title: m.tab.customTitle || m.tab.title || m.tab.url, url: m.tab.url, tabId: m.tab.id, ...(m.snippet ? { snippet: m.snippet } : {}) })
  // pinned pages and essentials that are not open yet: open ones are already listed as tabs
  const openPins = new Set(src.tabs.map((t) => t.pinId))
  for (const p of (src.pins ?? []).filter((p) => !openPins.has(p.id) && foldAll(`${p.title} ${p.url}`, words)).slice(0, 3)) push({ kind: 'bookmark', title: p.title || p.url, url: p.url, pinId: p.id, snippet: `Angeheftet · ${displayUrl(p.url)}` })
  for (const b of src.bookmarks.search(q, 3)) push({ kind: 'bookmark', title: b.t || b.u, url: b.u })
  for (const v of src.history.search(q, 5, src.now)) push({ kind: 'history', title: v.t || v.u, url: v.u })
  for (const c of searchCollected(src.collected ?? [], words, 2)) push(keptRow(c))
  for (const d of matchDownloads(src.downloads, words, 2)) push(d)
  return rows.slice(0, 12)
}
