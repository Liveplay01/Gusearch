// Keyword searches: "yt cats" goes to the search of the site behind "yt", whatever the default engine is. Pure.
export type Keyword = { key: string; url: string }

export function validateKeyword(raw: unknown): { keyword?: Keyword; error?: string } {
  const o = raw as Record<string, unknown>
  if (!o || typeof o !== 'object') return { error: 'erwartet einen Eintrag mit key und url' }
  if (typeof o.key !== 'string' || !/^[a-z0-9]{1,12}$/i.test(o.key)) return { error: 'key: 1 bis 12 Buchstaben oder Ziffern' }
  if (typeof o.url !== 'string' || !o.url.startsWith('https://') || !o.url.includes('%s') || o.url.length > 500) return { error: 'url: erwartet eine https-Adresse mit %s' }
  for (const k of Object.keys(o)) if (k !== 'key' && k !== 'url') return { error: `Unbekannter Schlüssel ${k}` }
  return { keyword: { key: o.key.toLowerCase(), url: o.url } }
}

/** The keyword the whole input is, nothing else ("yt" alone): Tab then completes it to "yt ". */
export function exactKeyword(input: string, keywords: Keyword[]): Keyword | null {
  const q = input.trim().toLowerCase()
  if (!q || /\s/.test(q)) return null
  return keywords.find((x) => x.key === q) ?? null
}

/** A short key for a new keyword from a host: "www.youtube.com" gives "youtube", cut to 12 characters and not one that exists. */
export function suggestKey(host: string, keywords: Keyword[]): string {
  const base = (host.replace(/^www\./, '').split('.')[0] ?? '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 12) || 'suche'
  const taken = new Set(keywords.map((k) => k.key))
  for (const cand of [base.slice(0, 2), base.slice(0, 3), base]) if (cand.length >= 2 && !taken.has(cand)) return cand
  for (let i = 2; i < 100; i++) { const c = `${base.slice(0, 10)}${i}`; if (!taken.has(c)) return c }
  return base
}

/** The search address of an OpenSearch description: the text/html template with {searchTerms} turned into %s. Null if it is not https. */
export function templateFromOpenSearch(tpl: string): string | null {
  const t = tpl.replace(/\{searchTerms\??\}/g, '%s').replace(/\{[^}]*\?\}/g, '').replace(/[&?]\w+=\{[^}]*\}/g, '')
  return t.startsWith('https://') && t.includes('%s') && t.length <= 500 ? t : null
}

const AT_NAMES: Record<string, string> = { youtube: 'yt', wikipedia: 'wp', github: 'gh', maps: 'osm', openstreetmap: 'osm' }
/** "@youtube cats" or "@yt cats": a keyword search written with the site's name. Null for anything else ("@laut", "@tabs x"). */
export function expandAt(input: string, keywords: Keyword[]): string | null {
  const m = /^@([a-z0-9]+)\s+([\s\S]+)$/i.exec(input.trim())
  if (!m) return null
  const name = m[1]!.toLowerCase()
  const k = keywords.find((x) => x.key === name) ?? keywords.find((x) => x.key === AT_NAMES[name])
  return k ? k.url.replace('%s', encodeURIComponent(m[2]!.trim())) : null
}

// The first word picks the site, the rest is the query. A keyword alone (no query) is not a keyword search.
export function expandKeyword(input: string, keywords: Keyword[]): string | null {
  const m = /^(\S+)\s+([\s\S]+)$/.exec(input.trim())
  if (!m) return null
  const k = keywords.find((x) => x.key === m[1]!.toLowerCase())
  return k ? k.url.replace('%s', encodeURIComponent(m[2]!.trim())) : null
}

// "!w katzen" or "katzen !w": DuckDuckGo's bang list (over 13,000 sites), whatever the default engine is. A keyword of
// the same name is answered directly. "!w" alone and "! text" stay what they were (the snoozed tabs).
export function expandBang(input: string, keywords: Keyword[]): string | null {
  const s = input.trim()
  const front = /^!([\w.-]{1,30})\s+(\S[\s\S]*)$/.exec(s)
  const back = front ? null : /^([^!\s][\s\S]*?)\s+!([\w.-]{1,30})$/.exec(s)
  if (!front && !back) return null
  const bang = (front ? front[1]! : back![2]!).toLowerCase()
  const query = (front ? front[2]! : back![1]!).trim()
  const own = keywords.find((k) => k.key === bang)
  return own ? own.url.replace('%s', encodeURIComponent(query)) : `https://duckduckgo.com/?q=${encodeURIComponent(`!${bang} ${query}`)}`
}

/** Keywords that work out of the box. Two or more letters and no everyday word, so a normal search never lands on one by accident. */
export const BUILTIN_KEYWORDS: Keyword[] = [
  { key: 'yt', url: 'https://www.youtube.com/results?search_query=%s' },
  { key: 'wp', url: 'https://de.wikipedia.org/w/index.php?search=%s' },
  { key: 'wpen', url: 'https://en.wikipedia.org/w/index.php?search=%s' },
  { key: 'gh', url: 'https://github.com/search?q=%s' },
  { key: 'osm', url: 'https://www.openstreetmap.org/search?query=%s' },
  { key: 'mdn', url: 'https://developer.mozilla.org/de/search?q=%s' },
  { key: 'npm', url: 'https://www.npmjs.com/search?q=%s' },
  { key: 'dict', url: 'https://dict.leo.org/englisch-deutsch/%s' },
]

/** The user's keywords first (they win on the same key), then the built-in ones that are still free. */
export function withBuiltinKeywords(user: Keyword[], on: boolean): Keyword[] {
  if (!on) return user
  const taken = new Set(user.map((k) => k.key))
  return [...user, ...BUILTIN_KEYWORDS.filter((k) => !taken.has(k.key))]
}
