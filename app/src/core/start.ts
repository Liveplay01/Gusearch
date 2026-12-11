// The start page's own data: quick links the user typed in. Pure; main reads and writes start.json.
export type StartLink = { title: string; url: string }

export const MAX_START_LINKS = 12

/** Keeps only well-formed http(s) links, trims titles, caps the list. Anything else is dropped without a word. */
export function parseStartLinks(raw: unknown): StartLink[] {
  const list = Array.isArray(raw) ? raw : []
  const out: StartLink[] = []
  for (const item of list) {
    if (out.length >= MAX_START_LINKS) break
    const o = (item && typeof item === 'object' ? item : {}) as { title?: unknown; url?: unknown }
    if (typeof o.url !== 'string') continue
    const url = normalizeLinkUrl(o.url)
    if (!url || out.some((x) => x.url === url)) continue // the same link twice is one
    const title = typeof o.title === 'string' ? o.title.trim().slice(0, 40) : ''
    out.push({ title: title || hostLabel(url), url })
  }
  return out
}

/** "example.org/x" becomes https://example.org/x; only http and https survive. */
export function normalizeLinkUrl(input: string): string | null {
  const t = input.trim().slice(0, 2000)
  if (!t) return null
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(t) ? t : `https://${t}`
  try {
    const u = new URL(withScheme)
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.href : null
  } catch { return null }
}

function hostLabel(url: string): string {
  try { return new URL(url).hostname.replace(/^www\./, '') } catch { return url }
}
