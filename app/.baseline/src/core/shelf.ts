// The start page shelf: what the user parked "for later" and what they just closed. Pure.
import { displayUrl } from './address.ts'
import type { ReadItem } from './readlater.ts'

import type { ShelfItem } from '../shared/types.ts'
export type { ShelfItem }
const DAY = 86_400_000

/** "seit 3 Tagen", "heute": how long a link has been waiting. */
export function waiting(ts: number, now: number): string {
  const d = Math.floor((now - ts) / DAY)
  return d <= 0 ? 'heute' : d === 1 ? 'seit gestern' : `seit ${d} Tagen`
}

/** Reading list, longest waiting first: the thing most likely forgotten comes up first. */
export function laterItems(read: ReadItem[], now: number, n = 4): ShelfItem[] {
  return [...read].sort((a, b) => a.ts - b.ts).slice(0, n).map((r) => ({ title: r.t || displayUrl(r.u), url: r.u, note: waiting(r.ts, now) }))
}

export function closedItems(closed: { url: string; title: string }[], skip: Set<string>, n = 4): ShelfItem[] {
  const seen = new Set<string>()
  const out: ShelfItem[] = []
  for (const c of closed) {
    if (!/^https?:/i.test(c.url) || skip.has(c.url) || seen.has(c.url)) continue
    seen.add(c.url)
    out.push({ title: c.title || displayUrl(c.url), url: c.url, note: displayUrl(c.url) })
    if (out.length >= n) break
  }
  return out
}
