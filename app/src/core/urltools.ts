// Small address tricks for the command palette: one level up, the site's root, next/previous page number, links to a passage, wrappers. Pure.

function parse(url: string): URL | null {
  try {
    const u = new URL(url)
    return u.protocol === 'http:' || u.protocol === 'https:' ? u : null
  } catch { return null }
}

// "https://a.org/x/y/z?q=1#h" -> "https://a.org/x/y/". Null when already at the root.
export function parentUrl(url: string): string | null {
  const u = parse(url)
  if (!u) return null
  const parts = u.pathname.split('/').filter(Boolean)
  if (!parts.length) return null
  // Without a trailing slash the last part is a page: drop it. With one it is a folder: drop that.
  parts.pop()
  return `${u.origin}/${parts.length ? parts.join('/') + '/' : ''}`
}

export function rootUrl(url: string): string | null {
  const u = parse(url)
  return u ? u.origin + '/' : null
}

// The last number in the path (or, failing that, in the query) moves by delta: /page/7 -> /page/8, img009 -> img010.
export function incrementUrl(url: string, delta: number): string | null {
  const u = parse(url)
  if (!u) return null
  const bump = (s: string): string | null => {
    let hit: RegExpExecArray | null = null
    for (const m of s.matchAll(/\d{1,9}/g)) hit = m
    if (!hit) return null
    const next = Number(hit[0]) + delta
    if (next < 0) return null
    const text = String(next).padStart(hit[0].length, '0')
    return s.slice(0, hit.index) + text + s.slice(hit.index + hit[0].length)
  }
  const p = bump(u.pathname)
  if (p !== null) { u.pathname = p; return u.href }
  const q = bump(u.search)
  if (q !== null) { u.search = q; return u.href }
  return null
}

// Text fragment (#:~:text=): the browser scrolls to and highlights the passage. Long passages use start,end.
export function textFragmentUrl(url: string, selection: string): string | null {
  const u = parse(url)
  const text = selection.replace(/\s+/g, ' ').trim()
  if (!u || !text) return null
  const enc = (s: string) => encodeURIComponent(s).replace(/-/g, '%2D')
  const words = text.split(' ')
  const part = words.length > 12 ? `${enc(words.slice(0, 4).join(' '))},${enc(words.slice(-4).join(' '))}` : enc(text)
  u.hash = ''
  return `${u.href.replace(/#$/, '')}#:~:text=${part}`
}

// "https://translate.example/?u=%s" + page address.
export function wrapUrl(template: string, url: string): string {
  return template.replace('%s', encodeURIComponent(url))
}

export function translatedPageUrl(template: string, url: string, language: 'de' | 'en'): string {
  const wrapped = wrapUrl(template, url)
  try {
    const translated = new URL(wrapped)
    if (translated.searchParams.has('tl')) translated.searchParams.set('tl', language)
    return translated.href
  } catch {
    return wrapped
  }
}

export function shouldTranslatePage(pageLanguage: string, targetLanguage: 'de' | 'en'): boolean {
  const source = pageLanguage.trim().toLowerCase().split(/[-_]/, 1)[0]
  return !source || source !== targetLanguage
}

export function archiveUrl(url: string): string | null {
  return parse(url) ? `https://web.archive.org/web/${url}` : null
}

const SECOND_LEVEL = new Set(['co', 'com', 'org', 'net', 'gov', 'edu', 'ac'])

// Good enough without a public suffix list: the last two labels, three after co.uk and friends.
export function siteOf(host: string): string {
  const h = host.toLowerCase().replace(/^\[|\]$/g, '')
  if (/^\d+(\.\d+){3}$/.test(h) || h.includes(':')) return h
  const l = h.split('.')
  if (l.length <= 2) return h
  const tld = l[l.length - 1]!
  const sld = l[l.length - 2]!
  return (tld.length === 2 && SECOND_LEVEL.has(sld) ? l.slice(-3) : l.slice(-2)).join('.')
}

// Sites of one company that embed each other and stop working without cookies (claude.ai shows artifacts in a
// claudeusercontent.com frame). Only well-known pairs belong here: within a group, the cookie blocker stands down.
const SAME_OWNER: readonly (readonly string[])[] = [
  ['claude.ai', 'claudeusercontent.com', 'anthropic.com'],
  ['chatgpt.com', 'openai.com', 'oaiusercontent.com'],
  ['google.com', 'googleusercontent.com', 'youtube.com'],
  ['microsoft.com', 'microsoftonline.com', 'live.com', 'office.com', 'office.net', 'office365.com', 'sharepoint.com', 'cloud.microsoft'],
  ['github.com', 'githubusercontent.com'],
  ['atlassian.com', 'atlassian.net'],
  ['apple.com', 'icloud.com', 'icloud-content.com'],
]

// A request is third-party when its site differs from the page's and belongs to someone else. Unknown page: never.
export function isThirdParty(requestUrl: string, pageUrl: string): boolean {
  const r = parse(requestUrl)
  const p = parse(pageUrl)
  if (!r || !p) return false
  const a = siteOf(r.hostname), b = siteOf(p.hostname)
  return a !== b && !SAME_OWNER.some((g) => g.includes(a) && g.includes(b))
}
