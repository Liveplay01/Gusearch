// Turns what the user typed into a URL or a search. Pure, no Electron.
import { expandKeyword, type Keyword } from './keywords.ts'

export type Resolved = { kind: 'url' | 'search'; url: string }

export const DEFAULT_ENGINE = 'https://duckduckgo.com/?q=%s'

const SCHEME = /^([a-z][a-z0-9+.-]*):/i
const HOST_PORT = /^[a-z0-9.-]+:\d{1,5}(\/|$)/i
const IPV4 = /^\d{1,3}(\.\d{1,3}){3}$/
const DOMAIN = /^([a-z0-9-]+\.)+[a-z]{2,}$/i

// Schemes we open when typed. javascript: and data: are never opened from the bar.
const ALLOWED = new Set(['http:', 'https:', 'file:', 'about:', 'view-source:'])

function isLocalHost(host: string): boolean {
  if (host === 'localhost' || host.endsWith('.localhost')) return true
  if (host.startsWith('[')) return true // IPv6 literal
  if (!IPV4.test(host)) return false
  const [a, b] = host.split('.').map(Number) as [number, number]
  return a === 10 || a === 127 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31)
}

function hostOf(rest: string): string {
  const m = /^(\[[^\]]*\]|[^/:?#]*)/.exec(rest)
  return (m?.[1] ?? '').toLowerCase()
}

function parse(candidate: string): string | null {
  try {
    return new URL(candidate).href
  } catch {
    return null
  }
}

export function search(query: string, engine: string): Resolved {
  const tpl = engine.includes('%s') ? engine : DEFAULT_ENGINE
  return { kind: 'search', url: tpl.replace('%s', encodeURIComponent(query)) }
}

export function resolveInput(raw: string, engine: string = DEFAULT_ENGINE, httpsUpgrade = true, keywords: Keyword[] = []): Resolved | null {
  const s = raw.trim()
  if (!s) return null

  const kw = expandKeyword(s, keywords)
  if (kw) return { kind: 'search', url: kw }

  const scheme = SCHEME.exec(s)
  if (scheme && !HOST_PORT.test(s)) {
    const proto = scheme[1]!.toLowerCase() + ':'
    if (!ALLOWED.has(proto)) return search(s, engine)
    const href = parse(s)
    if (!href) return search(s, engine)
    if (proto === 'http:' && httpsUpgrade && !isLocalHost(new URL(href).hostname)) {
      return { kind: 'url', url: href.replace(/^http:/, 'https:') }
    }
    return { kind: 'url', url: href }
  }

  if (/\s/.test(s)) return search(s, engine)

  const host = hostOf(s)
  const looksLikeHost = isLocalHost(host) || IPV4.test(host) || DOMAIN.test(host)
  if (looksLikeHost) {
    const href = parse((isLocalHost(host) || !httpsUpgrade ? 'http://' : 'https://') + s)
    if (href) return { kind: 'url', url: href }
  }
  return search(s, engine)
}

// Short form for the address pill: no scheme, no leading www.
export function displayUrl(url: string): string {
  if (url === 'about:blank' || url === '') return ''
  try {
    const u = new URL(url)
    if (u.protocol === 'file:') return decodeURIComponent(u.pathname)
    const path = u.pathname === '/' ? '' : u.pathname
    return u.host.replace(/^www\./, '') + path + u.search
  } catch {
    return url
  }
}

export function isSecure(url: string): boolean {
  return url.startsWith('https:')
}

// Local files and local-network addresses are not a warning even over http.
export function isLocal(url: string): boolean {
  if (url.startsWith('file:')) return true
  try { return isLocalHost(new URL(url).hostname) } catch { return false }
}
