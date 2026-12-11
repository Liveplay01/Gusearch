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

// The first word picks the site, the rest is the query. A keyword alone (no query) is not a keyword search.
export function expandKeyword(input: string, keywords: Keyword[]): string | null {
  const m = /^(\S+)\s+([\s\S]+)$/.exec(input.trim())
  if (!m) return null
  const k = keywords.find((x) => x.key === m[1]!.toLowerCase())
  return k ? k.url.replace('%s', encodeURIComponent(m[2]!.trim())) : null
}
