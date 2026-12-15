// Local history and bookmarks as plain in-memory models. Persistence lives in main/store. Pure.
import { foldAll, foldAllPrepared, prepare, prepareQuery, words, type Prepared } from './fold.ts'

export type Visit = { u: string; t: string; ts: number; n: number; typedCount?: number }

/** The most pages kept. Past it the oldest, least visited go: an unbounded list slows every keystroke in the command bar. */
export const MAX_VISITS = 20_000

/** A page is one entry whatever #section is open ("#/route" and "#!/route" of one-page apps are real pages and stay). */
export function visitKey(url: string): string {
  const i = url.indexOf('#')
  return i < 0 || /^#[/!]/.test(url.slice(i)) ? url : url.slice(0, i)
}

export class History {
  private map = new Map<string, Visit>()
  private inlinePrefixes = new Map<string, Map<Visit, string>>()
  // Lowercase copy of title + address per visit, made once instead of on every keystroke. A changed visit is a new object, so its entry is simply not found.
  private prepared = new WeakMap<Visit, Prepared>()

  add(url: string, title: string, ts: number, typed = false): Visit | null {
    if (!/^https?:|^file:/.test(url)) return null
    const key = visitKey(url)
    const prev = this.map.get(key)
    if (prev) this.removeInlineVisit(prev)
    const typedCount = (prev?.typedCount ?? 0) + (typed ? 1 : 0)
    const v: Visit = { u: key, t: title || prev?.t || '', ts, n: (prev?.n ?? 0) + 1, ...(typedCount ? { typedCount } : {}) }
    this.map.set(key, v)
    this.indexInlineVisit(v)
    if (this.map.size > MAX_VISITS + 1000) this.trim()
    return v
  }

  get(url: string): Visit | undefined {
    return this.map.get(visitKey(url))
  }

  setTitle(url: string, title: string): void {
    const v = this.map.get(visitKey(url))
    if (v && title) { v.t = title; this.prepared.delete(v) } // the title changed in place: its prepared copy is stale
  }

  load(visits: Visit[]): void {
    for (const v of visits) {
      const key = visitKey(v.u)
      const prev = this.map.get(key)
      const newer = !prev || v.ts >= prev.ts ? v : prev
      const typedCount = Math.max(prev?.typedCount ?? 0, v.typedCount ?? 0)
      this.map.set(key, { ...newer, u: key, n: Math.max(prev?.n ?? 0, v.n), ...(typedCount ? { typedCount } : {}) })
    }
    if (this.map.size > MAX_VISITS) this.trim()
    else this.rebuildInlineIndex()
  }

  // Keep the newest MAX_VISITS; among old pages the ones visited often outlive the ones seen once.
  private trim(): void {
    const keep = [...this.map.values()].sort((a, b) => (b.ts + Math.min(b.n, 50) * 86_400_000) - (a.ts + Math.min(a.n, 50) * 86_400_000)).slice(0, MAX_VISITS)
    this.map = new Map(keep.map((v) => [v.u, v]))
    this.rebuildInlineIndex()
  }

  private inlineAddress(v: Visit): string | undefined {
    try {
      const url = new URL(v.u)
      if (url.protocol !== 'http:' && url.protocol !== 'https:') return
      const path = `${url.pathname === '/' ? '' : url.pathname}${url.search}${url.hash}`
      return `${url.hostname}${path && v.n > 1 ? path : ''}`.toLowerCase().replace(/^www\./, '')
    } catch { return }
  }

  private indexInlineVisit(v: Visit): void {
    const address = this.inlineAddress(v)
    if (!address) return
    for (const prefix of [address.slice(0, 1), address.slice(0, 2)]) {
      if (!prefix) continue
      let bucket = this.inlinePrefixes.get(prefix)
      if (!bucket) { bucket = new Map(); this.inlinePrefixes.set(prefix, bucket) }
      bucket.set(v, address)
    }
  }

  private removeInlineVisit(v: Visit): void {
    const address = this.inlineAddress(v)
    if (!address) return
    for (const prefix of [address.slice(0, 1), address.slice(0, 2)]) {
      const bucket = this.inlinePrefixes.get(prefix)
      bucket?.delete(v)
      if (bucket?.size === 0) this.inlinePrefixes.delete(prefix)
    }
  }

  private rebuildInlineIndex(): void {
    this.inlinePrefixes.clear()
    for (const v of this.map.values()) this.indexInlineVisit(v)
  }

  /** Matching URLs for address-bar completion, narrowed by a one- or two-character prefix. */
  autocompleteMatches(prefix: string): { visit: Visit; address: string }[] {
    const p = prefix.toLowerCase()
    if (!p) return []
    const bucket = this.inlinePrefixes.get(p.slice(0, Math.min(2, p.length)))
    if (!bucket) return []
    return [...bucket].flatMap(([visit, address]) => address.startsWith(p) ? [{ visit, address }] : [])
  }

  all(): Visit[] {
    return [...this.map.values()]
  }

  clear(): void {
    this.map.clear()
    this.inlinePrefixes.clear()
  }

  remove(url: string): void {
    const key = visitKey(url)
    const visit = this.map.get(key)
    if (visit) this.removeInlineVisit(visit)
    this.map.delete(key)
  }

  // Forget everything seen at or after `ts` ("the last hour"). Returns how many entries went.
  removeSince(ts: number): number {
    let n = 0
    for (const [u, v] of this.map) if (v.ts >= ts) { this.removeInlineVisit(v); this.map.delete(u); n++ }
    return n
  }

  // Forget one site: the host and all its subdomains.
  removeHost(host: string): number {
    const h = host.toLowerCase().replace(/^www\./, '')
    let n = 0
    for (const [u, v] of this.map) {
      let vh = ''
      try { vh = new URL(v.u).hostname.toLowerCase() } catch { /* not a URL: keep */ }
      if (vh && (vh === h || vh.endsWith('.' + h))) { this.removeInlineVisit(v); this.map.delete(u); n++ }
    }
    return n
  }

  // Every query word must appear in title or url. Score: typed frequency, visit count, recency, prefix hits.
  search(query: string, limit: number, now: number): Visit[] {
    const ws = words(query)
    const q = prepareQuery(ws)
    const scored: { v: Visit; s: number }[] = []
    for (const v of this.map.values()) {
      let p = this.prepared.get(v)
      if (!p) { p = prepare(`${v.t} ${v.u}`); this.prepared.set(v, p) }
      if (!foldAllPrepared(p, q)) continue
      const days = (now - v.ts) / 86_400_000
      const host = v.u.replace(/^\w+:\/\/(www\.)?/, '').toLowerCase()
      const prefix = ws.some((w) => host.startsWith(w)) ? 3 : 0
      const typed = Math.log2((v.typedCount ?? 0) + 1) * 1.5
      scored.push({ v, s: typed + Math.log2(v.n + 1) + prefix + 2 / (1 + days) })
    }
    return scored.sort((a, b) => b.s - a.s).slice(0, limit).map((x) => x.v)
  }

  recent(limit: number): Visit[] {
    return this.all().sort((a, b) => b.ts - a.ts).slice(0, limit)
  }
}

export type Bookmark = { u: string; t: string; ts: number }

export class Bookmarks {
  private list: Bookmark[] = []

  load(items: Bookmark[]): void {
    this.list = items.filter((b) => typeof b?.u === 'string')
  }

  all(): Bookmark[] {
    return this.list
  }

  remove(url: string): void {
    this.list = this.list.filter((b) => b.u !== url)
  }

  has(url: string): boolean {
    return this.list.some((b) => b.u === url)
  }

  toggle(url: string, title: string, ts: number): boolean {
    const i = this.list.findIndex((b) => b.u === url)
    if (i >= 0) { this.list.splice(i, 1); return false }
    this.list.unshift({ u: url, t: title, ts })
    return true
  }

  search(query: string, limit: number): Bookmark[] {
    const ws = words(query)
    return this.list.filter((b) => foldAll(`${b.t} ${b.u}`, ws)).slice(0, limit)
  }
}
