// Local history and bookmarks as plain in-memory models. Persistence lives in main/store. Pure.
export type Visit = { u: string; t: string; ts: number; n: number }

export class History {
  private map = new Map<string, Visit>()

  add(url: string, title: string, ts: number): Visit | null {
    if (!/^https?:|^file:/.test(url)) return null
    const prev = this.map.get(url)
    const v: Visit = { u: url, t: title || prev?.t || '', ts, n: (prev?.n ?? 0) + 1 }
    this.map.set(url, v)
    return v
  }

  get(url: string): Visit | undefined {
    return this.map.get(url)
  }

  setTitle(url: string, title: string): void {
    const v = this.map.get(url)
    if (v && title) v.t = title
  }

  load(visits: Visit[]): void {
    for (const v of visits) this.map.set(v.u, v)
  }

  all(): Visit[] {
    return [...this.map.values()]
  }

  clear(): void {
    this.map.clear()
  }

  remove(url: string): void {
    this.map.delete(url)
  }

  // Forget everything seen at or after `ts` ("the last hour"). Returns how many entries went.
  removeSince(ts: number): number {
    let n = 0
    for (const [u, v] of this.map) if (v.ts >= ts) { this.map.delete(u); n++ }
    return n
  }

  // Forget one site: the host and all its subdomains.
  removeHost(host: string): number {
    const h = host.toLowerCase().replace(/^www\./, '')
    let n = 0
    for (const [u, v] of this.map) {
      let vh = ''
      try { vh = new URL(v.u).hostname.toLowerCase() } catch { /* not a URL: keep */ }
      if (vh && (vh === h || vh.endsWith('.' + h))) { this.map.delete(u); n++ }
    }
    return n
  }

  // Every query word must appear in title or url. Score: visit count, recency, prefix hits.
  search(query: string, limit: number, now: number): Visit[] {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean)
    const scored: { v: Visit; s: number }[] = []
    for (const v of this.map.values()) {
      const hay = `${v.t} ${v.u}`.toLowerCase()
      if (!words.every((w) => hay.includes(w))) continue
      const days = (now - v.ts) / 86_400_000
      const host = v.u.replace(/^\w+:\/\/(www\.)?/, '').toLowerCase()
      const prefix = words.some((w) => host.startsWith(w)) ? 3 : 0
      scored.push({ v, s: Math.log2(v.n + 1) + prefix + 2 / (1 + days) })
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
    const words = query.toLowerCase().split(/\s+/).filter(Boolean)
    return this.list.filter((b) => words.every((w) => `${b.t} ${b.u}`.toLowerCase().includes(w))).slice(0, limit)
  }
}
