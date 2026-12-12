// Cookie files: reads the JSON that cookie extensions export (same shape Electron hands out) and Netscape cookies.txt. Pure.
export type Cookie = { domain: string; name: string; value: string; path: string; secure: boolean; httpOnly: boolean; sameSite?: 'no_restriction' | 'lax' | 'strict'; expirationDate?: number }

const MAX_COOKIES = 20_000

function fromJson(raw: unknown): Cookie | null {
  const c = raw as Record<string, unknown> | null
  if (!c || typeof c.domain !== 'string' || !c.domain || typeof c.name !== 'string' || typeof c.value !== 'string') return null
  const same = c.sameSite === 'no_restriction' || c.sameSite === 'lax' || c.sameSite === 'strict' ? c.sameSite : undefined
  return {
    domain: c.domain, name: c.name, value: c.value, path: typeof c.path === 'string' ? c.path : '/', secure: c.secure === true, httpOnly: c.httpOnly === true,
    ...(same && { sameSite: same }), ...(typeof c.expirationDate === 'number' && { expirationDate: c.expirationDate }),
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
  if (body.trimStart().startsWith('[')) {
    let list: unknown[]
    try { list = JSON.parse(body) as unknown[] } catch { throw new Error('JSON ist beschädigt') }
    rows = list.map(fromJson)
  } else rows = body.split(/\r?\n/).map(fromTxt)
  const out = rows.filter((c): c is Cookie => c !== null).slice(0, MAX_COOKIES)
  if (!out.length) throw new Error('Keine Cookies in der Datei')
  return out
}

/** What session.cookies.set wants, or null for an expired cookie. A domain without a leading dot is a host cookie and must not be passed on. */
export function toSetDetails(c: Cookie, now: number) {
  if (c.expirationDate !== undefined && c.expirationDate * 1000 <= now) return null
  const { domain, ...rest } = c
  return { url: `${c.secure ? 'https' : 'http'}://${domain.replace(/^\./, '')}${c.path}`, ...rest, ...(domain.startsWith('.') && { domain }) }
}
