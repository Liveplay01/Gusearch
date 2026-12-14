// Turns what the user typed into a URL or a search. Pure, no Electron.
import { expandAt, expandBang, expandKeyword, type Keyword } from './keywords.ts'

export type Resolved = { kind: 'url' | 'search'; url: string }

export const DEFAULT_ENGINE = 'https://duckduckgo.com/?q=%s'

const SCHEME = /^([a-z][a-z0-9+.-]*):/i
const HOST_PORT = /^[a-z0-9.-]+:\d{1,5}(\/|$)/i
const IPV4 = /^\d{1,3}(\.\d{1,3}){3}$/
// Letters of any language in the labels (münchen.de), but an ASCII top-level domain: "Dr.Müller" stays a search.
const DOMAIN = /^([\p{L}\p{N}-]+\.)+([a-z]{2,}|xn--[a-z0-9-]{2,})$/iu
// C:\x\a.html, C:/x/a.html and \\server\share\a.pdf
const WIN_PATH = /^(?:[a-z]:[\\/]|\\\\[^\\/]+[\\/])/i
// ":3000" is short for localhost:3000
const PORT_ONLY = /^:(\d{2,5})(\/\S*)?$/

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

/** A Windows path as a file: address. Spaces and # ? % are encoded, the rest stays readable. */
export function fileUrlFromPath(p: string): string | null {
  if (!WIN_PATH.test(p)) return null
  const unc = p.startsWith('\\\\')
  const body = p.replace(/\\/g, '/').replace(/^\/\//, '')
  const enc = encodeURI(body).replace(/[#?]/g, (c) => encodeURIComponent(c))
  return parse(unc ? `file://${enc}` : `file:///${enc}`)
}

// What a paste often carries around a link: <https://…>, "https://…", (https://…). Only taken off when a scheme is inside.
function unwrapPasted(s: string): string {
  const m = /^[<"'“‘«(\[]+(\S+?)[>"'”’»)\]]+$/.exec(s)
  return m && /^[a-z][a-z0-9+.-]*:\/\//i.test(m[1]!) ? m[1]! : s
}

export function resolveInput(raw: string, engine: string = DEFAULT_ENGINE, httpsUpgrade = true, keywords: Keyword[] = []): Resolved | null {
  const s = unwrapPasted(raw.trim())
  if (!s) return null

  const file = fileUrlFromPath(s)
  if (file) return { kind: 'url', url: file }
  const port = PORT_ONLY.exec(s)
  if (port && Number(port[1]) <= 65535) { const href = parse(`http://localhost${s}`); if (href) return { kind: 'url', url: href } }

  const kw = expandBang(s, keywords) ?? expandAt(s, keywords) ?? expandKeyword(s, keywords)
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

/** Ctrl+Enter, the old habit: "gustaff" becomes www.gustaff.com. Only for one plain word. */
export function completeDomain(input: string): string | null {
  const s = input.trim()
  if (!/^[a-z0-9-]{2,63}$/i.test(s) || /^-|-$/.test(s) || isLocalHost(s.toLowerCase())) return null
  return `https://www.${s.toLowerCase()}.com/`
}

// Short form for the address pill: no scheme, no leading www.
// The settings are a tab like any other, but the shell draws them itself: the tab has this address and never gets a page of its own.
export const SETTINGS_URL = 'gusearch://settings'
// A note tab is the same kind of tab, one per open note.
const NOTE_PREFIX = 'gusearch://note/'
/** What the page of a note tab is served as when Claude for Chrome is installed (main/notepage.ts); it never reaches the network. */
export const NOTE_PAGE = 'https://notes.gusearch.invalid/'
export const noteUrl = (id: string): string => NOTE_PREFIX + id
export const noteIdOf = (url: string): string | null => (url.startsWith(NOTE_PREFIX) ? url.slice(NOTE_PREFIX.length) : null)
/** Pages the shell draws itself: no renderer, nothing to copy, bookmark or split. */
export const isOwnPage = (url: string): boolean => url === SETTINGS_URL || url.startsWith(NOTE_PREFIX)

export function displayUrl(url: string): string {
  if (url === 'about:blank' || url === '') return ''
  if (url === SETTINGS_URL) return 'Einstellungen'
  if (url.startsWith(NOTE_PREFIX)) return 'Notiz'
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
