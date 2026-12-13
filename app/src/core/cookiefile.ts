// Cookie files: reads the JSON that cookie extensions export (same shape Electron hands out) and Netscape cookies.txt. Pure.
export type Cookie = { domain: string; name: string; value: string; path: string; secure: boolean; httpOnly: boolean; sameSite?: 'unspecified' | 'no_restriction' | 'lax' | 'strict'; expirationDate?: number; space?: string }

const MAX_COOKIES = 50_000
const SESSION_KEPT_DAYS = 30

function fromJson(raw: unknown): Cookie | null {
  const c = raw as Record<string, unknown> | null
  if (!c || typeof c.domain !== 'string' || !c.domain || typeof c.name !== 'string' || typeof c.value !== 'string') return null
  const same = c.sameSite === 'unspecified' || c.sameSite === 'no_restriction' || c.sameSite === 'lax' || c.sameSite === 'strict' ? c.sameSite : undefined
  return {
    domain: c.domain, name: c.name, value: c.value, path: typeof c.path === 'string' ? c.path : '/', secure: c.secure === true, httpOnly: c.httpOnly === true,
    ...(same && { sameSite: same }), ...(typeof c.expirationDate === 'number' && { expirationDate: c.expirationDate }),
    ...(typeof c.space === 'string' && c.space && { space: c.space }),
  }
}

function fromTxt(line: string): Cookie | null {
  const httpOnly = line.startsWith('#HttpOnly_')
  if (!httpOnly && line.startsWith('#')) return null
  const [domain, , path, secure, expiry, name, ...value] = (httpOnly ? line.slice(10) : line).split('\t')
  if (!domain || name === undefined || !value.length) return null
  return { domain, name, value: value.join('\t'), path: path!, secure: secure === 'TRUE', httpOnly, ...(Number(expiry) > 0 && { expirationDate: Number(expiry) }) }
}

export function parseCookies(text: string): Cookie[] {
  const body = text.replace(/^\uFEFF/, '')
  let rows: (Cookie | null)[]
  if (/^\s*[[{]/.test(body)) { // a cookie editor's list, or a Gusearch logins file that carries one
    let json: unknown
    try { json = JSON.parse(body) } catch { throw new Error('JSON ist beschädigt') }
    const list = Array.isArray(json) ? json : (json as { cookies?: unknown } | null)?.cookies
    rows = Array.isArray(list) ? list.map(fromJson) : []
  } else rows = body.split(/\r?\n/).map(fromTxt)
  const out = rows.filter((c): c is Cookie => c !== null).slice(0, MAX_COOKIES)
  if (!out.length) throw new Error('Keine Cookies in der Datei')
  return out
}

/** What session.cookies.set wants, or null for an expired cookie. A domain without a leading dot is a host cookie and must not be passed on.
 *  SameSite stays as it was (Electron would make a missing one "lax" and break sign-in across sites). A session cookie gets an end date,
 *  otherwise the login is gone at the next restart. */
export function toSetDetails(c: Cookie, now: number) {
  if (c.expirationDate !== undefined && c.expirationDate * 1000 <= now) return null
  const { domain, space: _space, ...rest } = c
  return {
    url: `${c.secure ? 'https' : 'http'}://${domain.replace(/^\./, '')}${c.path}`, ...rest, ...(domain.startsWith('.') && { domain }),
    sameSite: c.sameSite ?? 'unspecified', expirationDate: c.expirationDate ?? Math.floor(now / 1000) + SESSION_KEPT_DAYS * 86_400,
  }
}
