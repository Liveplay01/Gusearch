// Bookmark import from the two formats every browser can export: Chrome-family "Bookmarks" JSON and Netscape HTML. Pure.
import type { Bookmark } from './history.ts'

const web = (u: unknown): u is string => typeof u === 'string' && /^https?:\/\//i.test(u)

// `f`: the folders a bookmark sat in, outermost first. The bookmarks bar itself is not one.
export type Found = Bookmark & { f?: string[] }
const ROOT_FOLDERS: Record<string, string[]> = { bookmark_bar: [], other: ['Weitere Lesezeichen'], synced: ['Mobile Lesezeichen'] }
const found = (u: string, t: string, ts: number, f: string[]): Found => ({ u, t, ts, ...(f.length ? { f } : {}) })

export function parseChromeBookmarks(text: string, now: number): Found[] {
  const out: Found[] = []
  const walk = (n: unknown, path: string[]): void => {
    if (!n || typeof n !== 'object') return
    const o = n as { type?: string; url?: unknown; name?: unknown; children?: unknown }
    if (o.type === 'url' && web(o.url)) out.push(found(o.url, typeof o.name === 'string' ? o.name : '', now, path))
    if (Array.isArray(o.children)) for (const c of o.children) walk(c, o.type === 'folder' && typeof o.name === 'string' && o.name ? [...path, o.name] : path)
  }
  const root = (JSON.parse(text) as { roots?: Record<string, { children?: unknown; name?: unknown }> }).roots ?? {}
  for (const [key, node] of Object.entries(root)) {
    const path = ROOT_FOLDERS[key] ?? (typeof node?.name === 'string' && node.name ? [node.name] : [])
    if (Array.isArray(node?.children)) for (const c of node.children) walk(c, path)
  }
  return out
}

const decode = (s: string) => s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'")
const plain = (s: string) => decode(s.replace(/<[^>]+>/g, '')).trim()

// Firefox, Zen, Edge, Brave and Safari all export this shape: <H3>Folder</H3><DL> … <A HREF="…">Title</A> … </DL>.
export function parseNetscapeHtml(text: string, now: number): Found[] {
  const out: Found[] = []
  const stack: (string | null)[] = []
  let pending: string | null = null
  for (const m of text.matchAll(/<h3\b([^>]*)>([\s\S]*?)<\/h3>|<dl\b|<\/dl>|<a\s[^>]*?href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi)) {
    const tag = m[0].slice(0, 3).toLowerCase()
    if (tag === '<h3') pending = /personal_toolbar_folder="true"/i.test(m[1] ?? '') ? null : plain(m[2] ?? '') || null
    else if (tag === '<dl') { stack.push(pending); pending = null }
    else if (tag === '</d') stack.pop()
    else {
      const u = decode(m[3] ?? '')
      if (web(u)) out.push(found(u, plain(m[4] ?? ''), now, stack.filter((x): x is string => !!x)))
    }
  }
  return out
}

export function parseBookmarks(text: string, now: number): Found[] {
  const t = text.trimStart()
  return t.startsWith('{') ? parseChromeBookmarks(text, now) : parseNetscapeHtml(text, now)
}

// Adds what is new, keeps what exists. Returns the merged list and how many were added.
export function mergeBookmarks(existing: Bookmark[], incoming: Found[]): { list: Bookmark[]; added: number } {
  const seen = new Set(existing.map((b) => b.u))
  const fresh = incoming.filter((b) => !seen.has(b.u) && seen.add(b.u)).map(({ f: _folder, ...b }) => b)
  return { list: [...existing, ...fresh], added: fresh.length }
}
