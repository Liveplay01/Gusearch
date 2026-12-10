// Bookmark import from the two formats every browser can export: Chrome-family "Bookmarks" JSON and Netscape HTML. Pure.
import type { Bookmark } from './history.ts'

const web = (u: unknown): u is string => typeof u === 'string' && /^https?:\/\//i.test(u)

export function parseChromeBookmarks(text: string, now: number): Bookmark[] {
  const out: Bookmark[] = []
  const walk = (n: unknown): void => {
    if (!n || typeof n !== 'object') return
    const o = n as { type?: string; url?: unknown; name?: unknown; children?: unknown }
    if (o.type === 'url' && web(o.url)) out.push({ u: o.url, t: typeof o.name === 'string' ? o.name : '', ts: now })
    if (Array.isArray(o.children)) o.children.forEach(walk)
  }
  const root = (JSON.parse(text) as { roots?: Record<string, unknown> }).roots ?? {}
  Object.values(root).forEach(walk)
  return out
}

const decode = (s: string) => s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'")

// Firefox, Zen, Edge, Brave and Safari all export this shape: <A HREF="…" …>Title</A>.
export function parseNetscapeHtml(text: string, now: number): Bookmark[] {
  const out: Bookmark[] = []
  for (const m of text.matchAll(/<a\s[^>]*?href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi)) {
    const u = decode(m[1] ?? '')
    if (web(u)) out.push({ u, t: decode((m[2] ?? '').replace(/<[^>]+>/g, '')).trim(), ts: now })
  }
  return out
}

export function parseBookmarks(text: string, now: number): Bookmark[] {
  const t = text.trimStart()
  return t.startsWith('{') ? parseChromeBookmarks(text, now) : parseNetscapeHtml(text, now)
}

// Adds what is new, keeps what exists. Returns the merged list and how many were added.
export function mergeBookmarks(existing: Bookmark[], incoming: Bookmark[]): { list: Bookmark[]; added: number } {
  const seen = new Set(existing.map((b) => b.u))
  const fresh = incoming.filter((b) => !seen.has(b.u) && seen.add(b.u))
  return { list: [...existing, ...fresh], added: fresh.length }
}
